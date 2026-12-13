import { statfs } from 'node:fs/promises';
import { channel } from 'node:diagnostics_channel';
import { performance } from 'node:perf_hooks';
import type { ProjectRoot } from '../infrastructure/paths';
import type { OperationBudget } from '../resources/budget';
import { candidateJournalBytes, candidateJournalEntries, isCandidatePolicy,
  resourceRegistry, type ResourceId } from '../resources/policy';
import type { RecoveryPlan } from './contracts';
import { limit } from './intake';
import { BOOTSTRAP_DIRECTORIES, HARNESS, STATE, STAGING } from './paths';
import { legacyTransactionDirectoryEntries, RECOVERY_LOCK, type TransactionFiles } from './transaction-fs';

const topic = channel('codexagentharness.candidate.phase');
export function recordCandidatePhase(name: string, started: number): void {
  if (topic.hasSubscribers) topic.publish({name, elapsedMs:performance.now() - started});
}
export async function candidatePhase<T>(name: string, operation: () => T | Promise<T>): Promise<T> {
  const started = performance.now();
  try { return await operation(); }
  finally { recordCandidatePhase(name, started); }
}

const cumulative = (Object.keys(resourceRegistry) as ResourceId[]).filter(id => resourceRegistry[id].enforcement === 'cumulative');
const ledgerTopic = channel('codexagentharness.candidate.ledger');
export function recordCandidateLedger(phase: string, budget: OperationBudget, forecast?: ReadonlyMap<ResourceId, number>): void {
  if (!ledgerTopic.hasSubscribers || !isCandidatePolicy(budget.policy)) return;
  ledgerTopic.publish({phase, policy:budget.policy.identity, mutationState:budget.mutationState,
    usage:Object.fromEntries(cumulative.map(id => [id, {used:budget.usage(id).used, limit:budget.limit(id)}])),
    ...(forecast ? {completeRecovery:Object.fromEntries(forecast)} : {})});
}
export type WorkSample = ReadonlyMap<ResourceId, number>;
export function measureWork(budget: OperationBudget): () => WorkSample {
  const before = cumulative.map(id => budget.usage(id).used);
  return () => new Map(cumulative.map((id, i) => [id, budget.usage(id).used - before[i]]));
}

interface AdmissionEvidence {
  readonly source?: WorkSample;
  readonly model?: WorkSample;
  readonly review?: WorkSample;
  readonly oldModel?: WorkSample;
  readonly validatesExactPublishedBytes?: true;
}

function checked(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) return limit('Candidate admission arithmetic.');
  return value;
}

/** The unversioned prefix and journal-free cleanup start with the pinned directory limits. */
export function checkV2RecoveryLayout(fs: TransactionFiles, plan: RecoveryPlan): void {
  const root = fs.names('');
  const harness = new Set(fs.names(HARNESS).keys());
  for (const path of [STATE, STAGING, RECOVERY_LOCK]) harness.add(path.slice(HARNESS.length + 1));
  let oldLeaves = 0;
  let newLeaves = 0;
  for (const {path, before, after} of plan.entries) {
    if (path.startsWith(HARNESS + '/')) harness.add(path.slice(HARNESS.length + 1));
    else {
      oldLeaves += Number(!!before);
      newLeaves += Number(!!after);
    }
  }
  const prefix = harness.size + 5; // PLAN, NEXT, OLD, NEW and WITNESS.
  const terminal = harness.size + BOOTSTRAP_DIRECTORIES.length - 2 + Math.max(oldLeaves, newLeaves);
  const observed = Math.max(root.size + Number(!root.has('project-knowledge')), prefix, terminal);
  fs.budget.account.checkCeiling('work.transaction_visits', legacyTransactionDirectoryEntries, observed, 'exact', 'SYNC_LIMIT',
    'Forecast recovery directory entries exceed the pinned pre-version or terminal directory envelope.');
}

/**
 * Budget admission precedes staging. Raw originals and witness hard links
 * retain existing blocks; the estimate also counts independent backup copies.
 */
export async function admitV2Transaction(root: ProjectRoot, budget: OperationBudget, plan: RecoveryPlan,
    journalBytes: number, auxiliaryBytes = 0, evidence: AdmissionEvidence = {}): Promise<void> {
  if (plan.schema_version !== 2 || plan.policy_identity !== budget.policy.identity ||
      !isCandidatePolicy(budget.policy)) return limit('Candidate recovery policy.');
  if (plan.entries.length > candidateJournalEntries) return limit('Recovery slot count.');
  if (checked(journalBytes) > candidateJournalBytes) return limit('Recovery journal bytes.');
  let oldBytes = checked(auxiliaryBytes);
  let newBytes = 0;
  // The optional derived index is an old-only effective entry. Historical
  // state is not a slot, so counting one for either auxiliary image is safe.
  const entries = checked(plan.entries.length + Number(auxiliaryBytes > 0));
  let changed = Number(auxiliaryBytes > 0);
  let pathBytes = auxiliaryBytes > 0 ? 256 : 0;
  // Auxiliary index and historical marker are separate allocations and can each
  // have a partial final chunk.
  let chunks = checked(Math.ceil(auxiliaryBytes / 65536) + Number(auxiliaryBytes > 0));
  for (const {before, after} of plan.entries) {
    oldBytes = checked(oldBytes + (before?.size_bytes ?? 0));
    newBytes = checked(newBytes + (after?.size_bytes ?? 0));
    if (before?.sha256 !== after?.sha256) changed++;
    chunks = checked(chunks + Math.ceil((before?.size_bytes ?? 0) / 65536) + Math.ceil((after?.size_bytes ?? 0) / 65536));
  }
  for (const {path} of [...plan.entries, ...plan.directories]) pathBytes = checked(pathBytes + Buffer.byteLength(path));
  budget.check('transaction.image_set_bytes', Math.max(oldBytes, newBytes), 'exact', 'SYNC_LIMIT', 'Candidate image set.');
  const imageBytes = checked(oldBytes + newBytes);
  // Old/raw + proposed + readback sides and two live per-image scratch buffers.
  const retained = checked(2 * imageBytes + 2 * budget.limit('storage.transaction_image.bytes') + 4 * journalBytes);
  if (retained > 160 * 1024 * 1024) return limit('Concurrent transaction image bytes.');
  const fingerprint = checked(65536 + 6 * pathBytes + 1500 * entries);
  if (fingerprint > 4 * 1024 * 1024) return limit('Recovery fingerprint bytes.');
  const work = new Map<ResourceId, number>([
    ['work.transaction_actions', checked(16000 + 720 * entries + 3500 * (changed + 1) + 1600 * (chunks + Math.ceil(journalBytes / 65536)))],
    ['work.transaction_visits', checked(64000 + 192 * entries)],
    ['work.transaction_read_bytes', checked(16 * imageBytes + 12 * journalBytes + 8 * 1024 * 1024)],
    ['work.transaction_hash_bytes', checked(16 * imageBytes + 12 * journalBytes + fingerprint + 8 * 1024 * 1024)],
    ['work.structured_visits', checked(24 * journalBytes)],
    ['work.parser_tokens', checked(12 * journalBytes)],
    ['work.codec_bytes', checked(32 * journalBytes + 16 * fingerprint)],
  ]);
  // Repeated fresh comparisons use the same scan/validation path. Count all
  // remaining source barriers, including the post-cleanup barrier.
  for (const [sample, repeats] of [[evidence.source, 5], [evidence.model, 1]] as const) {
    for (const [id, amount] of sample ?? []) {
      work.set(id, checked((work.get(id) ?? 0) + repeats * amount));
    }
  }
  const recoveryIds = new Set([...work.keys(), ...evidence.review?.keys() ?? [], ...evidence.oldModel?.keys() ?? []]);
  const completeRecovery = new Map<ResourceId, number>();
  for (const id of recoveryIds) {
    const amount = work.get(id) ?? 0;
    // Independent ledger for inspection plus one explicitly chosen action.
    // Finish can validate both managed models and replay review/lifecycle work.
    const newModel = evidence.model?.get(id) ?? 0;
    const oldModel = evidence.oldModel?.get(id) ?? 0;
    // An exact live readback of an already validated image does not parse the
    // model again during publication. Recovery still validates its own images.
    budget.requireHeadroom(id, evidence.validatesExactPublishedBytes ? amount - newModel : amount,
      'SYNC_LIMIT', 'Candidate transaction processing headroom.');
    // Terminal cleanup can validate the surviving model both during inspection
    // and under the recovery lease. After rollback that model is the old one.
    const recovery = id.startsWith('work.transaction_') ? amount : checked(Math.max(
      amount + newModel + oldModel + (evidence.review?.get(id) ?? 0),
      amount - newModel + 2 * oldModel));
    if (recovery > budget.limit(id)) return limit('Compiled recovery processing envelope.');
    completeRecovery.set(id, recovery);
  }
  const stats = await statfs(root.canonical, {bigint: true});
  const slots = BigInt(checked(entries * 3 + plan.directories.length + 16));
  const required = BigInt(imageBytes + journalBytes + 1024 * 1024) + slots * stats.bsize;
  if (stats.bsize <= 0n || stats.bavail * stats.bsize < required) return limit('Candidate staging filesystem bytes.');
  recordCandidateLedger('publication.admission', budget, completeRecovery);
}

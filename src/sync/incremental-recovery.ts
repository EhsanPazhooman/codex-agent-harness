import { isDeepStrictEqual } from 'node:util';
import { reason, exact } from '../bootstrap/intake';
import type { ProjectContext } from '../contracts/snapshot';
import { workRefused } from '../context/selection-work';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { canonicalJson } from '../infrastructure/yaml';
import type { ProjectRoot } from '../infrastructure/paths';
import { validateProjectContext } from '../source/snapshot';
import type { Diagnostic } from '../types';
import { verifyManagedArtifacts } from './bootstrap-transaction';
import { validateSyncLock, validateSyncState, type SyncState } from './contracts';
import { assertSyncReadable, hasLocalSyncOwner } from './index';
import { capture, captureRootInput, invalid, limit } from './intake';
import { effectiveEntries, validateIncrementalRecoveryPlan, type IncrementalEnvelope } from './incremental-envelope';
import { afterProved, beforeProved, clearIncrementalStage, incrementalImages, incrementalState, reverseEntries,
  verifyMarker, type EntryState, type JournalPhase } from './incremental-journal';
import { discoverSlots, incrementalFramework, incrementalStageDirectories, incrementalTargets, originalImages } from './incremental-layout';
import { compatible, digest, evaluateProposal, imageFingerprint, proposedBytes, reportBytes } from './incremental-model';
import { observeIncrementalSource, recheckIncrementalSource } from './incremental-source';
import { binding, publishState, recoveryLeaseToken } from './journal';
import { sameStamp, uncertain } from './observation';
import { HARNESS, INVENTORY, LOCK, PLAN, STATE, STAGING } from './paths';
import { INDEX, NEW, NEXT, OLD, RECOVERY_LOCK, WITNESS, TransactionBudget, TransactionFiles, decodeYaml, equalStamp } from './transaction-fs';
import { OperationBudget } from '../resources/budget';
import { withCandidateResources, withoutCandidateResources } from '../resources/transaction-admission';
import { decodeRecoveryJournal } from './recovery-codec';
import { candidateRecoveryPolicy, expandedCandidateRecoveryPolicy, ResourceLimitError, type EffectivePolicy } from '../resources/policy';
import { recordCandidateLedger } from './transaction-admission';

type Action = 'rollback' | 'finish' | 'cleanup';
export interface SyncRecoveryDecision {
  fingerprint: string;
  action: Action;
  reason: string;
  confirmQuiescent: true;
  projectContext?: ProjectContext;
}
export interface SyncRecoveryReport {
  fingerprint: string;
  status: 'blocked' | JournalPhase | 'cleanup_only';
  transaction_id: string | null;
  plan_hash: string | null;
  state: SyncState | null;
  counts: Partial<Record<EntryState, number>>;
  actions: Action[];
  diagnostics: Diagnostic[];
  journalVersion?: 2;
}
declare const inspectBrand: unique symbol;
export interface SyncRecoveryInspection {
  readonly [inspectBrand]: true;
  report(): SyncRecoveryReport;
}
export interface SyncRecoveryResult {
  transaction_id: string;
  plan_hash: string | null;
  outcome: 'committed' | 'rolled_back' | 'cleanup_only';
  baselineAccepted: boolean;
  synced: false;
  historicalState: SyncState | null;
}

interface Observation {
  fs: TransactionFiles;
  envelope: IncrementalEnvelope | null;
  phase: JournalPhase | 'cleanup_only';
  states: EntryState[];
  actions: Action[];
  transaction: string;
  hash: string | null;
  state: SyncState | null;
  stateBytes: Buffer | null;
  nextBytes: Buffer | null;
  lockHash: string;
  cleanupWithCandidateReader?: EffectivePolicy;
}
const inspections = new WeakMap<SyncRecoveryInspection, {facts?: Observation; report: SyncRecoveryReport; spent: boolean}>();

function classifyState(fs: TransactionFiles, envelope: IncrementalEnvelope, hash: string, state: SyncState | null,
    stateBytes: Buffer | null): JournalPhase {
  const {plan, historical} = envelope;
  if (state?.transaction_id !== plan.transaction_id) {
    if (historical) {
      const observed = fs.fact(STATE);
      if (!state || state.phase !== 'completed' || !observed || observed.nlink !== 1n ||
          !binding(historical.identity, observed) || !stateBytes ||
          historical.image.size_bytes !== stateBytes.length || historical.image.sha256 !== fs.budget.hash(stateBytes)) return uncertain();
    } else if (state) return uncertain();
    return 'prestage';
  }
  if (state.plan_hash !== hash) return uncertain();
  if (state.phase !== 'completed') return state.phase;
  if (state.outcome === 'committed' && state.status === 'synced' && envelope.desired_status !== 'synced') return uncertain();
  return state.outcome === 'committed' ? 'committed' : 'rolled_back';
}

function pendingDowngrade(state: SyncState | null, next: SyncState): boolean {
  return state?.phase === 'completed' && state.outcome === 'committed' && state.status === 'synced' &&
    isDeepStrictEqual(next, canonicalJson({...state, status: 'pending'}));
}

function checkTemporary(fs: TransactionFiles, observation: Observation, next: SyncState | null): void {
  const {state, envelope, phase, hash, states} = observation;
  const marker = fs.fact(STATE);
  const temp = fs.fact(NEXT);
  if (!temp || !next) {
    if (marker && marker.nlink !== 1n) return uncertain();
    return;
  }
  if (!envelope) {
    if (marker?.nlink !== 1n || temp.nlink !== 1n || state?.transaction_id !== observation.transaction ||
        !pendingDowngrade(state, next)) return uncertain();
    return;
  }
  if (next.transaction_id !== envelope.plan.transaction_id || next.plan_hash !== hash) return uncertain();
  if (temp.nlink === 2n || marker?.nlink === 2n) {
    if (!marker || !sameStamp(marker, temp) || phase !== 'prepared' || envelope.historical || !isDeepStrictEqual(state, next)) return uncertain();
    return;
  }
  if (phase === 'committed' && pendingDowngrade(state, next)) return;
  if (phase === 'prestage' && next.phase === 'prepared') return;
  if (phase === 'prepared' && next.phase === 'applying' && next.status === 'pending') return;
  if ((phase === 'prepared' || phase === 'applying') && next.phase === 'completed') {
    const entries = effectiveEntries(envelope);
    if (next.outcome === 'rolled_back' && entries.every((entry, index) => beforeProved(entry, states[index]))) return;
    if (phase === 'applying' && next.outcome === 'committed' &&
        (next.status !== 'synced' || envelope.desired_status === 'synced') &&
        entries.every((entry, index) => afterProved(entry, states[index]))) return;
  }
  return uncertain();
}

async function observe(fs: TransactionFiles, owned?: {before: Observation; token: Buffer}): Promise<Observation> {
  await incrementalFramework(fs, owned?.before.fs.fact('') ?? undefined, true);
  if (owned) {
    if (!equalStamp(owned.before.fs.fact(HARNESS), fs.fact(HARNESS)) ||
        !equalStamp(owned.before.fs.fact(RECOVERY_LOCK), fs.fact(RECOVERY_LOCK)) ||
        !(await fs.read(RECOVERY_LOCK)).equals(owned.token)) return uncertain();
  } else if (fs.fact(RECOVERY_LOCK)) return uncertain();
  const rawLock = await fs.read(LOCK);
  const lock = validateSyncLock(decodeYaml(rawLock));
  if (!binding(lock.root_identity, fs.fact('') ?? uncertain())) return uncertain();
  const rawPlan = fs.fact(PLAN) ? await fs.read(PLAN) : null;
  const stateBytes = fs.fact(STATE) ? await fs.read(STATE) : null;
  const state = stateBytes ? validateSyncState(decodeYaml(stateBytes)) : null;
  const nextBytes = fs.fact(NEXT) ? await fs.read(NEXT) : null;
  const next = nextBytes ? validateSyncState(decodeYaml(nextBytes)) : null;
  const common = {fs, transaction: lock.transaction_id, state, stateBytes, nextBytes, lockHash: fs.budget.hash(rawLock)};
  let observed: Observation;
  if (rawPlan) {
    const parsed = decodeRecoveryJournal(rawPlan, fs.budget.account);
    if (parsed.policy) fs.budget.enableV2(parsed.policy);
    const envelope = validateIncrementalRecoveryPlan(parsed.value, parsed.version, fs.budget.account);
    if (parsed.version === 2) {
      fs.enableV2();
    }
    await incrementalStageDirectories(fs);
    if (envelope.plan.transaction_id !== lock.transaction_id || !binding(envelope.plan.root_identity, fs.fact('')!)) return uncertain();
    const hash = fs.budget.hash(rawPlan);
    const phase = classifyState(fs, envelope, hash, state, stateBytes);
    await incrementalTargets(fs, envelope);
    await discoverSlots(fs, envelope);
    const {states} = await incrementalImages(fs, envelope, phase);
    if (phase === 'prestage' && next?.phase === 'prepared') await incrementalImages(fs, envelope, 'prepared');
    const actions: Action[] = phase === 'committed' || phase === 'rolled_back' ? ['cleanup'] :
      phase === 'applying' && effectiveEntries(envelope).every((entry, index) => afterProved(entry, states[index]))
        ? ['rollback', 'finish'] : ['rollback'];
    observed = {...common, envelope, hash, phase, states, actions};
  } else {
    await incrementalStageDirectories(fs);
    if ([NEW, OLD, WITNESS].some(path => fs.fact(path)) || (state && state.phase !== 'completed')) return uncertain();
    const paths = await incrementalTargets(fs);
    // The durable terminal marker can outlive the journal during cleanup.
    // A validated stored model allows cleanup only, with no plan-driven publication authority.
    const readCandidateTerminal = async (policy: EffectivePolicy) => {
      fs.budget.enableV2(policy);
      fs.enableV2();
      await withCandidateResources(fs.budget.account, () => originalImages(fs, paths));
      return policy;
    };
    const capacityRefusal = (error: unknown) => error instanceof ResourceLimitError ||
      error instanceof InfrastructureError && ['SYNC_LIMIT','NOT_PERSISTABLE','GRAPH_LIMIT'].includes(error.code);
    let cleanupWithCandidateReader = owned?.before.cleanupWithCandidateReader;
    if (cleanupWithCandidateReader) await readCandidateTerminal(cleanupWithCandidateReader);
    else {
      try { await withoutCandidateResources(() => originalImages(fs, paths)); }
      catch (error) {
        if (!state || !capacityRefusal(error)) throw error;
        const standard = candidateRecoveryPolicy();
        const oversized = [...paths, INDEX].some(path =>
          (fs.fact(path)?.size ?? 0n) > BigInt(standard.limits['storage.transaction_image.bytes']));
        cleanupWithCandidateReader = await readCandidateTerminal(oversized ? expandedCandidateRecoveryPolicy() : standard);
      }
    }
    observed = {...common, envelope: null, hash: state?.transaction_id === lock.transaction_id ? state.plan_hash : null,
      phase: 'cleanup_only', states: [], actions: ['cleanup'], ...(cleanupWithCandidateReader ? {cleanupWithCandidateReader} : {})};
  }
  checkTemporary(fs, observed, next);
  await fs.verify();
  return observed;
}

function stampFacts(facts: Observation) {
  return [...facts.fs.snapshot()].sort(([a], [b]) => a < b ? -1 : a === b ? 0 : 1)
    .map(([name, stat]) => [name, stat ? [
      stat.dev, stat.ino, stat.nlink, stat.size, stat.mode, stat.mtimeNs, stat.ctimeNs, stat.birthtimeNs,
    ].map(String) : null]);
}

export async function inspectIncrementalRecovery(input: ProjectRoot): Promise<SyncRecoveryInspection> {
  const root = captureRootInput(input);
  const budget = new TransactionBudget(new OperationBudget('transaction.io', undefined, 'unknown'));
  let report: SyncRecoveryReport;
  let facts: Observation | undefined;
  try {
    facts = await observe(new TransactionFiles(root, budget, true));
    const counts: SyncRecoveryReport['counts'] = {};
    for (const kind of facts.states) counts[kind] = (counts[kind] ?? 0) + 1;
    const version = facts.envelope?.schema_version ?? (facts.cleanupWithCandidateReader ? 2 : 1);
    const partial = {status: facts.phase, transaction_id: facts.transaction, plan_hash: facts.hash,
      state: facts.state, counts, actions: facts.actions, diagnostics: [], ...(version === 2 ? {journalVersion: 2 as const} : {})};
    const payload = [version, partial, stampFacts(facts), facts.lockHash,
      facts.stateBytes ? budget.hash(facts.stateBytes) : null, facts.nextBytes ? budget.hash(facts.nextBytes) : null, facts.states];
    const bytes = version === 2
      ? withCandidateResources(budget.account, () => reportBytes(payload))
      : reportBytes(payload);
    if (bytes.length > (version === 2 ? 4 : 1) * 1024 * 1024) return limit('Incremental recovery fingerprint bytes.');
    report = {...partial, fingerprint: budget.hash(bytes)};
    recordCandidateLedger('incremental.recovery.inspected', budget.account);
  } catch (error) {
    facts = undefined;
    report = {status: 'blocked', transaction_id: null, plan_hash: null, state: null, counts: {}, actions: [],
      diagnostics: [{code: error instanceof InfrastructureError &&
        ['SYNC_LIMIT', 'UNSUPPORTED_SCHEMA_VERSION'].includes(error.code) ? error.code : 'RECOVERY_REQUIRED',
        message: 'No safe incremental recovery action could be proved.'}],
      fingerprint: hashBytes(Buffer.from('incremental recovery blocked'))};
  }
  const handle = Object.freeze({report: () => structuredClone(report)}) as SyncRecoveryInspection;
  inspections.set(handle, {facts, report, spent: false});
  return handle;
}

function compareObservations(before: Observation, after: Observation): void {
  if (!isDeepStrictEqual(stampFacts(before), stampFacts(after)) || before.lockHash !== after.lockHash ||
      before.hash !== after.hash || before.phase !== after.phase || before.cleanupWithCandidateReader !== after.cleanupWithCandidateReader ||
      !isDeepStrictEqual(before.states, after.states) ||
      !isDeepStrictEqual(before.stateBytes, after.stateBytes) || !isDeepStrictEqual(before.nextBytes, after.nextBytes)) return uncertain();
}

async function finishProof(facts: Observation) {
  const {fs, envelope} = facts;
  if (!envelope) return uncertain();
  const {plan, review, prior_context} = envelope;
  const images = await incrementalImages(fs, envelope, 'applying', true);
  if (effectiveEntries(envelope).some((entry, index) => !afterProved(entry, images.states[index]))) return uncertain();
  const old = verifyManagedArtifacts(images.before);
  const proposed = verifyManagedArtifacts(images.after);
  if (!isDeepStrictEqual(old.snapshot.project_context, prior_context) ||
      !isDeepStrictEqual(proposed.snapshot.project_context, plan.project_context) ||
      proposed.inventory.scope_fingerprint !== plan.scope_fingerprint ||
      fs.budget.hash(images.after.get(INVENTORY) ?? uncertain()) !== plan.inventory_hash) return uncertain();
  const source = await observeIncrementalSource(fs, {
    baseline: old.snapshot, projectContext: plan.project_context, inventory: proposed.inventory, configHash: plan.config_hash,
  });
  if (!compatible(old.snapshot, proposed.inventory, plan.project_context) && review.rereviewReason === undefined) return invalid();
  const hashes = envelope.schema_version === 2
    ? imageFingerprint(images.before, bytes => fs.budget.hash(bytes))
    : imageFingerprint(images.before);
  const factsAfter = evaluateProposal(old, hashes, proposed.records, proposed.semantic, proposed.structural,
    proposed.nodes, proposed.inventory, plan.project_context, review, source.comparison);
  if (!isDeepStrictEqual(factsAfter.snapshot, proposed.snapshot) ||
      !isDeepStrictEqual(factsAfter.projectedCoverage, proposed.coverage) ||
      (envelope.desired_status === 'synced' && !factsAfter.syncedEligible)) return uncertain();
  const expected = proposedBytes(images.before, old, proposed);
  for (const [path, body] of expected) if (!body.equals(images.after.get(path) ?? uncertain())) return uncertain();
  await recheckIncrementalSource(fs, source);
  await fs.verify();
  return source;
}

async function recover(before: Observation, action: Action): Promise<SyncRecoveryResult> {
  const original = before.fs;
  let owned: Observation | undefined;
  let mutated = false;
  try {
    if (before.envelope?.schema_version === 2 || before.cleanupWithCandidateReader) {
      original.budget.account.markMutation('recovery_required');
    }
    const token = recoveryLeaseToken(original.fact('') ?? uncertain());
    await original.verify();
    await original.create(RECOVERY_LOCK, token);
    const current = await observe(new TransactionFiles(original.root, original.budget, true), {before, token});
    compareObservations(before, current);
    owned = current;
    const {fs, envelope, hash, phase} = current;
    const source = action === 'finish' ? await finishProof(current) : null;
    let {state} = current;
    let markerBytes = current.stateBytes;
    let outcome: SyncRecoveryResult['outcome'] = 'cleanup_only';
    let cleanupPhase = phase === 'cleanup_only' ? 'prestage' : phase;
    mutated = true;
    const temp = fs.fact(NEXT);
    if (temp) {
      await fs.remove(NEXT, temp.nlink === 2n ? STATE : undefined);
      if (source) {
        await recheckIncrementalSource(fs, source);
        await fs.verify();
      }
    }
    if (envelope && hash && action === 'rollback') {
      if (phase === 'applying') {
        await reverseEntries(fs, envelope, [...current.states]);
        const restored = await incrementalImages(fs, envelope, 'applying');
        if (effectiveEntries(envelope).some((entry, index) => !beforeProved(entry, restored.states[index]))) return uncertain();
      }
      if (phase !== 'prestage') {
        state = incrementalState(envelope.plan, hash, 'completed', 'rolled_back');
        markerBytes = await publishState(fs, state, markerBytes);
        cleanupPhase = 'rolled_back';
      }
      outcome = 'rolled_back';
    } else if (envelope && hash && action === 'finish') {
      state = incrementalState(envelope.plan, hash, 'completed', 'committed');
      markerBytes = await publishState(fs, state, markerBytes);
      cleanupPhase = 'committed';
      outcome = 'committed';
    } else if (state?.transaction_id === current.transaction && state.phase === 'completed' &&
        state.outcome === 'committed' && state.status === 'synced') {
      if (!fs.fact(STAGING)) await fs.mkdir(STAGING);
      state = validateSyncState({...state, status: 'pending'});
      markerBytes = await publishState(fs, state, markerBytes);
    }
    if (envelope) await incrementalImages(fs, envelope, cleanupPhase);
    await clearIncrementalStage(fs, envelope, cleanupPhase);
    if (envelope && (cleanupPhase === 'committed' || cleanupPhase === 'rolled_back')) {
      await incrementalImages(fs, envelope, cleanupPhase);
    }
    if (source) await recheckIncrementalSource(fs, source);
    if (state) await verifyMarker(fs, state);
    if (markerBytes && !(await fs.read(STATE)).equals(markerBytes)) return uncertain();
    await fs.verify();
    if (fs.budget.hash(await fs.read(LOCK)) !== current.lockHash) return uncertain();
    await fs.remove(LOCK);
    if (!(await fs.read(RECOVERY_LOCK)).equals(token)) return uncertain();
    await fs.verify();
    await fs.remove(RECOVERY_LOCK);
    await assertSyncReadable(fs.root);
    if (envelope?.schema_version === 2 || current.cleanupWithCandidateReader) {
      const terminal = outcome === 'cleanup_only' ? state?.outcome : outcome;
      if (terminal) fs.budget.account.markMutation(terminal);
    }
    recordCandidateLedger(`incremental.recovery.${action}.executed`, fs.budget.account);
    return {transaction_id: current.transaction, plan_hash: hash, outcome, baselineAccepted: outcome === 'committed',
      synced: false, historicalState: state};
  } catch (error) {
    if (!mutated && owned) {
      try { await owned.fs.verify(); await owned.fs.remove(RECOVERY_LOCK); }
      catch { return uncertain(); }
    }
    if (error === workRefused) return limit('Recovery evidence work.');
    if (error instanceof InfrastructureError && ['PREPARATION_CHANGED', 'SYNC_LIMIT'].includes(error.code)) throw error;
    return uncertain();
  }
}

export async function recoverIncrementalSync(inspection: SyncRecoveryInspection, input: SyncRecoveryDecision): Promise<SyncRecoveryResult> {
  const owner = inspections.get(inspection);
  if (!owner || owner.spent || !owner.facts) return invalid();
  const value = capture(input);
  const fields = exact(value, ['fingerprint', 'action', 'reason', 'confirmQuiescent',
    ...(value && Object.hasOwn(value, 'projectContext') ? ['projectContext'] : [])]);
  const {fingerprint, action, confirmQuiescent, projectContext} = fields;
  reason(fields.reason);
  if (!digest(fingerprint) || fingerprint !== owner.report.fingerprint ||
      !owner.facts.actions.some(allowed => allowed === action) || confirmQuiescent !== true ||
      (action === 'finish' ? !isDeepStrictEqual(validateProjectContext(projectContext), owner.facts.envelope?.plan.project_context) :
        Object.hasOwn(fields, 'projectContext'))) return invalid();
  if (hasLocalSyncOwner(owner.facts.fs.root)) throw new InfrastructureError('SYNC_LOCKED', 'A local sync owner is active.');
  owner.spent = true;
  const facts = owner.facts;
  return facts.envelope?.schema_version === 2 || facts.cleanupWithCandidateReader
    ? withCandidateResources(facts.fs.budget.account, () => recover(facts, action as Action))
    : recover(facts, action as Action);
}

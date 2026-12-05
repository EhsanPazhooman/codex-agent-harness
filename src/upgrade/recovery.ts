import type { BigIntStats } from 'node:fs';
import { join } from 'node:path';
import { hashBytes } from '../infrastructure/hashing';
import type { ProjectRoot } from '../infrastructure/paths';
import { MANIFEST_PATH } from '../installer/catalog';
import { decodeUtf8, ObservationBudget, resolveInstallerRoot } from '../installer/observation';
import { parseYaml } from '../infrastructure/yaml';
import { definitionHash } from '../migration/registry';
import { abandonUpgradeLease, acquireUpgradeRecoveryLease, hasLocalSyncOwner, inspectSyncState, inspectUpgradeSync,
  releaseUpgradeLease, validateSyncLock } from '../sync';
import { probeUpgradeStage, sameStamp } from '../sync/observation';
import { LOCK } from '../sync/paths';
import type { CompatibilityRegistry } from './compatibility';
import { readReview } from './executor';
import { equal, fail, parseJournal, JOURNAL, stamp, UpgradeRefusal } from './journal';
import { actualSource, inspectJournal, testSource, UpgradeTransaction, type JournalSnapshot, type UpgradeSource } from './transaction';
import { inspectPath, UpgradeFiles } from './transaction-fs';
import type { UpgradeRecoveryDecision, UpgradeRecoveryReport, UpgradeRecoveryResult } from './types';

interface RecoveryInspection {
  readonly report: UpgradeRecoveryReport;
  readonly files?: UpgradeFiles;
  readonly snapshot?: JournalSnapshot;
}

function blank(status: 'none' | 'blocked', code?: string, transaction: string | null = null,
  journalHash: string | null = null): RecoveryInspection {
  return {report: Object.freeze({status, diagnostics: Object.freeze(code ? [Object.freeze({code})] : []),
    confirmQuiescentRequired: status === 'blocked', actions: Object.freeze([]), entries: Object.freeze([]), transaction,
    journalHash, reviewFingerprint: null})};
}

function recoveryFingerprint(files: UpgradeFiles, snapshot: JournalSnapshot, stage: BigIntStats): string {
  return definitionHash('harness-core-upgrade-recovery-v1', [files.root.canonical, stamp(stage),
    snapshot.hash, snapshot.journal.stateHash, snapshot.action, snapshot.phase, snapshot.current,
    [...snapshot.slots].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)]);
}

async function inspect(root: string, source: UpgradeSource, budget = new ObservationBudget()): Promise<RecoveryInspection> {
  try {
    const selected = await resolveInstallerRoot(root);
    const before = await probeUpgradeStage(selected);
    if (!before.stage) {
      const state = await inspectSyncState(selected);
      const after = await probeUpgradeStage(selected);
      if (after.stage || !sameStamp(before.root, after.root) ||
          (before.harness && after.harness ? !sameStamp(before.harness, after.harness) : before.harness !== after.harness)) {
        return blank('blocked', 'UPGRADE_OBSERVATION_CHANGED');
      }
      return state.readable ? blank('none') : blank('blocked', state.diagnostics[0]?.code ?? 'RECOVERY_REQUIRED');
    }
    if (!before.harness || hasLocalSyncOwner(selected)) return blank('blocked', 'SYNC_LOCKED');
    const files = new UpgradeFiles(selected, before.root, before.harness, before.stage);
    const primary = await inspectPath(join(selected.canonical, LOCK), false);
    if (primary) {
      const raw = await files.read(JOURNAL);
      const journal = parseJournal(raw.bytes);
      const lock = await files.readPrimaryLock();
      const metadata = validateSyncLock(parseYaml(decodeUtf8(lock.bytes)));
      const exact = journal.registry === source.registry.identity && journal.lockHash === hashBytes(lock.bytes) &&
        equal(stamp(lock.stat), journal.lock) && journal.transaction === metadata.transaction_id && metadata.root_identity.dev === String(before.root.dev) &&
        metadata.root_identity.ino === String(before.root.ino) &&
        [0, 1, 2, 5].every(i => stamp(before.stage!)[i] === journal.stage[i] && stamp(before.root)[i] === journal.root[i] &&
          stamp(before.harness!)[i] === journal.harness[i]) && sameStamp(primary, lock.stat);
      return blank('blocked', exact ? 'UPGRADE_OFFLINE_LEASE_RESOLUTION_REQUIRED' : 'UPGRADE_LOCK_UNPROVED',
        journal.transaction, raw.fact.hash);
    }
    const sync = await inspectUpgradeSync(selected, before.stage);
    if (sync.status !== 'clear' || !sync.observed || sync.localOwner || sync.observed.lockFile) {
      return blank('blocked', 'RECOVERY_REQUIRED');
    }
    const observation = await source.observe({stage: before.stage}, budget);
    const snapshot = await inspectJournal(files, observation, source);
    const after = await probeUpgradeStage(selected);
    if (!after.stage || !after.harness || hasLocalSyncOwner(selected) ||
        !sameStamp(before.root, after.root) || !sameStamp(before.harness, after.harness) || !sameStamp(before.stage, after.stage)) {
      return blank('blocked', 'UPGRADE_OBSERVATION_CHANGED');
    }
    const report: UpgradeRecoveryReport = Object.freeze({
      status: snapshot.action === 'rollback' ? 'rollback_available' : 'committed_cleanup_available',
      actions: Object.freeze([snapshot.action]), reviewFingerprint: recoveryFingerprint(files, snapshot, before.stage),
      diagnostics: Object.freeze([]), confirmQuiescentRequired: true, transaction: snapshot.journal.transaction,
      journalHash: snapshot.hash, entries: Object.freeze(snapshot.journal.entries.map((entry, index) => Object.freeze({
        path: entry.path, state: snapshot.states[index], originalHash: entry.original.hash,
        candidateHash: entry.candidate.hash, backupHash: entry.backup.hash,
      }))),
    });
    return {report, files, snapshot};
  } catch (error) {
    return blank('blocked', error instanceof UpgradeRefusal ? error.code : 'RECOVERY_REQUIRED');
  }
}

const admissions = new WeakMap<object, {root: string; source: UpgradeSource; fingerprint: string; budget: ObservationBudget}>();

/** Single-use private admission consumed by genuine Sync acquisition. */
export async function readUpgradeRecoveryAdmission(token: object) {
  const claim = admissions.get(token);
  if (!claim) return fail('INVALID_UPGRADE_RECOVERY_ADMISSION');
  admissions.delete(token);
  const fresh = await inspect(claim.root, claim.source, claim.budget);
  if (!fresh.files || !fresh.snapshot || fresh.report.reviewFingerprint !== claim.fingerprint) {
    return fail('UPGRADE_RECOVERY_REVIEW_MISMATCH');
  }
  return {root: fresh.files.root, rootStat: fresh.files.rootStat, harnessStat: fresh.files.harnessStat,
    stage: fresh.files.stageStat, stateHash: fresh.snapshot.journal.stateHash};
}

async function recover(rootInput: string, source: UpgradeSource, input: UpgradeRecoveryDecision): Promise<UpgradeRecoveryResult> {
  const decision = readReview(input, true);
  const budget = new ObservationBudget(4);
  const current = await inspect(rootInput, source, budget);
  if (current.report.status === 'none') return Object.freeze({outcome: 'none', transaction: null, manifestHash: null});
  if (!current.files || !current.snapshot) return fail(current.report.diagnostics[0]?.code ?? 'RECOVERY_REQUIRED');
  if (!current.report.actions.includes(decision.action)) return fail('UPGRADE_ACTION_UNAVAILABLE');
  if (decision.fingerprint !== current.report.reviewFingerprint) return fail('UPGRADE_RECOVERY_REVIEW_MISMATCH');
  const token = Object.freeze({});
  admissions.set(token, {root: rootInput, source, fingerprint: decision.fingerprint, budget});
  const {files, snapshot} = current;
  const root: ProjectRoot = files.root;
  let lease;
  try { lease = await acquireUpgradeRecoveryLease(token); }
  catch (error) { return fail(error instanceof UpgradeRefusal ? error.code : 'UPGRADE_RECOVERY_LEASE_UNAVAILABLE'); }
  const transaction = new UpgradeTransaction(root, lease, source);
  let terminal = false;
  try {
    const underLease = await transaction.inspect(files, snapshot);
    if (recoveryFingerprint(files, underLease, files.stageStat) !== decision.fingerprint ||
        !equal(underLease.states, snapshot.states)) return fail('UPGRADE_RECOVERY_REVIEW_MISMATCH');
    const verified = await transaction.finish(files, underLease, decision.action);
    terminal = true;
    await releaseUpgradeLease(root, lease);
    const manifest = verified.journal.entries.find(entry => entry.path === MANIFEST_PATH)!;
    return Object.freeze({outcome: decision.action === 'rollback' ? 'rolled_back' : 'finished',
      transaction: verified.journal.transaction,
      manifestHash: decision.action === 'rollback' ? manifest.original.hash : manifest.candidate.hash});
  } catch (error) {
    abandonUpgradeLease(root, lease);
    return fail('UPGRADE_RECOVERY_REQUIRED', terminal ? 'UPGRADE_LOCK_RELEASE_FAILED' :
      error instanceof UpgradeRefusal ? error.code : 'UPGRADE_RECOVERY_IO_FAILURE');
  }
}

export async function inspectUpgradeRecovery(root: string): Promise<UpgradeRecoveryReport> {
  return (await inspect(root, actualSource(root))).report;
}

export function recoverUpgrade(root: string, decision: UpgradeRecoveryDecision): Promise<UpgradeRecoveryResult> {
  return recover(root, actualSource(root), decision);
}

export async function inspectUpgradeRecoveryFixture(root: string, directory: string,
  registry: CompatibilityRegistry): Promise<UpgradeRecoveryReport> {
  return (await inspect(root, testSource(root, directory, registry))).report;
}

export function recoverUpgradeFixture(root: string, directory: string, registry: CompatibilityRegistry,
  decision: UpgradeRecoveryDecision): Promise<UpgradeRecoveryResult> {
  return recover(root, testSource(root, directory, registry), decision);
}

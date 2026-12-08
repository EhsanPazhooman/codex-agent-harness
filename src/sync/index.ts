import { randomBytes } from 'node:crypto';
import type { BigIntStats } from 'node:fs';
import * as fs from 'node:fs/promises';
import { approvedBootstrapHandoff, type ApprovedBootstrapCandidate } from '../bootstrap';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes as installerHash } from '../infrastructure/hashing';
import type { ProjectRoot } from '../infrastructure/paths';
import { serializeYaml } from '../infrastructure/yaml';
import { validateSyncLock } from './contracts';
import { captureRootInput, guardPrototypes, invalid } from './intake';
import { Observation, assertClear, localIdentity, sameIdentity, sameMetadata, sameStamp, uncertain, type SyncInspection } from './observation';
import { HARNESS, LOCK, SNAPSHOT, UPGRADE_STAGING } from './paths';
import { bootstrapFailure, bootstrapProposal, publishBootstrap, type BootstrapApplyResult } from './bootstrap-transaction';
import { beginRecovery, type BootstrapRecoveryDecision, type BootstrapRecoveryInspection, type BootstrapRecoveryResult } from './recovery';
import { TransactionBudget, TransactionFiles } from './transaction-fs';

export { validateSyncState, validateSyncLock, validateRecoveryPlan } from './contracts';
export type { SyncState, SyncLockDocument, RecoveryPlan } from './contracts';
export type { SyncInspection } from './observation';
export { inspectBootstrapRecovery } from './recovery';
export type { BootstrapRecoveryDecision, BootstrapRecoveryInspection, BootstrapRecoveryReport, BootstrapRecoveryResult } from './recovery';
export type { BootstrapApplyResult } from './bootstrap-transaction';
export { applySync, authorizeSyncCandidate, cancelSync, prepareSync, validateSyncCandidate } from './incremental';
export type { ApprovedSyncCandidate, SyncApplyResult, SyncCandidate, SyncCandidateReport, SyncPreparation, SyncPreparationReport } from './incremental';
export type { SyncApprovalDecision, SyncCandidateInput } from './incremental-model';
export { validateIncrementalRecoveryPlan } from './incremental-envelope';
export { inspectIncrementalRecovery, recoverIncrementalSync } from './incremental-recovery';
export type { SyncRecoveryDecision, SyncRecoveryInspection, SyncRecoveryReport, SyncRecoveryResult } from './incremental-recovery';

declare const lockBrand: unique symbol;
interface LockReport { transaction_id: string; pid: number }
export interface SyncLock {
  readonly [lockBrand]: true;
  report(): LockReport;
}

interface Owner {
  root: ProjectRoot;
  rootStat: BigIntStats;
  harnessStat: BigIntStats;
  stat: BigIntStats;
  bytes: Buffer;
  createdHarness: boolean;
  releasing: boolean;
  transaction?: ReturnType<typeof bootstrapProposal>;
}
const owners = new WeakMap<SyncLock, Owner>();
const liveLocks = new Map<string, SyncLock>();
const acquiring = new Map<string, number>();
const attempted = new WeakSet<ApprovedBootstrapCandidate>();
const incrementalLeases = new WeakSet<SyncLock>();
const installerLeases = new WeakSet<SyncLock>();
type UpgradeDomain = 'core-upgrade' | 'data-migration';
const upgradeLeases = new WeakMap<SyncLock, {kind: UpgradeDomain; stage?: BigIntStats}>();
const upgradeAcquiring = new Set<string>();

function localUpgrade(root: ProjectRoot): boolean {
  const live = liveLocks.get(root.canonical);
  return upgradeAcquiring.has(root.canonical) || !!live && upgradeLeases.has(live);
}

function upgradeOwner(root: ProjectRoot, lock: SyncLock, kind: UpgradeDomain = 'core-upgrade') {
  const domain = upgradeLeases.get(lock);
  const owner = owners.get(lock);
  if (!domain || domain.kind !== kind || !owner || owner.releasing || owner.transaction || owner.createdHarness ||
      owner.root.canonical !== root.canonical || liveLocks.get(root.canonical) !== lock) return invalid();
  return {domain, owner};
}

/** Recovery inspection may observe the one exact fixed stage, without acquiring any owner. */
export async function inspectUpgradeSync(input: ProjectRoot, stage: BigIntStats) {
  const root = captureRootInput(input);
  const observation = new Observation(root);
  const result = await observation.surveyUpgrade(stage);
  return {status: result.inspection.status, observed: result.observed,
    stateHash: result.observed?.stateBytes ? installerHash(result.observed.stateBytes) : null,
    localOwner: hasLocalSyncOwner(root)};
}

export async function acquireUpgradeLease(input: ProjectRoot): Promise<SyncLock> {
  const root = captureRootInput(input);
  return acquireUpgrade(root);
}

interface UpgradeRecoveryProof {
  readonly root: ProjectRoot;
  readonly rootStat: BigIntStats;
  readonly harnessStat: BigIntStats;
  readonly stage: BigIntStats;
  readonly stateHash: string | null;
}

export async function acquireUpgradeRecoveryLease(admission: object): Promise<SyncLock> {
  const {readUpgradeRecoveryAdmission}: typeof import('../upgrade/recovery') = require('../upgrade/recovery');
  const proof: UpgradeRecoveryProof = await readUpgradeRecoveryAdmission(admission);
  return acquireUpgrade(proof.root, proof);
}

async function acquireUpgrade(root: ProjectRoot, proof?: UpgradeRecoveryProof, kind: UpgradeDomain = 'core-upgrade'): Promise<SyncLock> {
  if (hasLocalSyncOwner(root)) throw new InfrastructureError('SYNC_LOCKED', 'A local Sync operation is active.');
  upgradeAcquiring.add(root.canonical);
  acquiring.set(root.canonical, 1);
  try { return await acquire(root, proof, kind); }
  finally {
    upgradeAcquiring.delete(root.canonical);
    const remaining = (acquiring.get(root.canonical) ?? 1) - 1;
    if (remaining) acquiring.set(root.canonical, remaining);
    else acquiring.delete(root.canonical);
  }
}

export async function bindUpgradeStage(root: ProjectRoot, lock: SyncLock, stage: BigIntStats): Promise<void> {
  return bindStage(root, lock, stage, 'core-upgrade');
}

async function bindStage(root: ProjectRoot, lock: SyncLock, stage: BigIntStats, kind: UpgradeDomain): Promise<void> {
  const {domain, owner} = upgradeOwner(root, lock, kind);
  if (domain.stage) return invalid();
  const observation = new Observation(owner.root);
  const result = await observation.surveyUpgrade(stage, {rootStat: owner.rootStat, harnessStat: owner.harnessStat, lock: owner});
  if (!result.inspection.readable || upgradeOwner(root, lock, kind).owner !== owner) return uncertain();
  domain.stage = structuredClone(stage);
}

export async function verifyUpgradeStageRemoved(root: ProjectRoot, lock: SyncLock): Promise<void> {
  return verifyStageRemoved(root, lock, 'core-upgrade');
}

async function verifyStageRemoved(root: ProjectRoot, lock: SyncLock, kind: UpgradeDomain): Promise<void> {
  const {domain, owner} = upgradeOwner(root, lock, kind);
  if (!domain.stage) return invalid();
  const observation = new Observation(owner.root);
  const result = await observation.survey({rootStat: owner.rootStat, harnessStat: owner.harnessStat, lock: owner});
  if (!result.inspection.readable || upgradeOwner(root, lock, kind).owner !== owner) return uncertain();
  delete domain.stage;
}

export function upgradeLeaseObserver(input: ProjectRoot, lock: SyncLock) {
  return leaseObserver(input, lock, 'core-upgrade');
}

function leaseObserver(input: ProjectRoot, lock: SyncLock, kind: UpgradeDomain) {
  const root = captureRootInput(input);
  const observation = new Observation(root);
  upgradeOwner(root, lock, kind);
  return async () => {
    const {domain, owner} = upgradeOwner(root, lock, kind);
    const expected = {rootStat: owner.rootStat, harnessStat: owner.harnessStat, lock: owner};
    const result = domain.stage ? await observation.surveyUpgrade(domain.stage, expected) : await observation.survey(expected);
    if (!result.inspection.readable || upgradeOwner(root, lock, kind).owner !== owner) return uncertain();
    return {status: 'clear' as const, stateHash: result.observed?.stateBytes ? installerHash(result.observed.stateBytes) : null,
      createdHarness: false, staged: !!domain.stage};
  };
}

export function readUpgradeLease(root: ProjectRoot, lock: SyncLock) {
  return readLease(root, lock, 'core-upgrade');
}

function readLease(root: ProjectRoot, lock: SyncLock, kind: UpgradeDomain) {
  const {owner} = upgradeOwner(root, lock, kind);
  return {bytes: Buffer.from(owner.bytes), stat: structuredClone(owner.stat), transaction: lock.report().transaction_id};
}

export async function releaseUpgradeLease(root: ProjectRoot, lock: SyncLock): Promise<void> {
  return releaseStageLease(root, lock, 'core-upgrade');
}

async function releaseStageLease(root: ProjectRoot, lock: SyncLock, kind: UpgradeDomain): Promise<void> {
  const {domain} = upgradeOwner(root, lock, kind);
  if (kind === 'data-migration' && domain.stage) return invalid();
  await release(lock);
  upgradeLeases.delete(lock);
}

export function abandonUpgradeLease(root: ProjectRoot, lock: SyncLock): void {
  return abandonStageLease(root, lock, 'core-upgrade');
}

function abandonStageLease(root: ProjectRoot, lock: SyncLock, kind: UpgradeDomain): void {
  const owner = owners.get(lock);
  if (upgradeLeases.get(lock)?.kind !== kind || owner?.root.canonical !== root.canonical ||
      liveLocks.get(root.canonical) !== lock) return invalid();
  upgradeLeases.delete(lock);
  liveLocks.delete(root.canonical);
  owners.delete(lock);
}

/** Fixture-only migration domain. Neither Core operations nor ordinary release accept this owner. */
export const migrationLease = Object.freeze({
  async acquire(input: ProjectRoot) {
    const root = captureRootInput(input);
    const {assertFixtureRoot}: typeof import('../migration/fixture-observation') = require('../migration/fixture-observation');
    await assertFixtureRoot(root.canonical);
    return acquireUpgrade(root, undefined, 'data-migration');
  },
  async recover(admission: object) {
    const {readMigrationRecoveryAdmission}: typeof import('../migration/fixture-transaction') = require('../migration/fixture-transaction');
    const proof: UpgradeRecoveryProof = await readMigrationRecoveryAdmission(admission);
    return acquireUpgrade(proof.root, proof, 'data-migration');
  },
  bind: (root: ProjectRoot, lock: SyncLock, stage: BigIntStats) => bindStage(root, lock, stage, 'data-migration'),
  observe: (root: ProjectRoot, lock: SyncLock) => leaseObserver(root, lock, 'data-migration'),
  witness: (root: ProjectRoot, lock: SyncLock) => readLease(root, lock, 'data-migration'),
  stageRemoved: (root: ProjectRoot, lock: SyncLock) => verifyStageRemoved(root, lock, 'data-migration'),
  release: (root: ProjectRoot, lock: SyncLock) => releaseStageLease(root, lock, 'data-migration'),
  abandon: (root: ProjectRoot, lock: SyncLock) => abandonStageLease(root, lock, 'data-migration'),
});

/** Internal installer domain. Acquisition and release use the normal Sync lease. */
export async function acquireInstallerLease(root: ProjectRoot): Promise<SyncLock> {
  const lock = await acquireSyncLock(root);
  installerLeases.add(lock);
  return lock;
}

export function installerSyncObserver(input: ProjectRoot, lock?: SyncLock) {
  const root = captureRootInput(input);
  const observation = new Observation(root);
  return async () => {
    const owner = lock && owners.get(lock);
    if (lock && (!owner || !installerLeases.has(lock) || owner.releasing ||
        owner.root.canonical !== root.canonical || liveLocks.get(root.canonical) !== lock)) return invalid();
    const result = await observation.survey(owner && {rootStat: owner.rootStat, harnessStat: owner.harnessStat, lock: owner});
    if (owner && (!result.inspection.readable || owners.get(lock!) !== owner || owner.releasing)) return uncertain();
    const {observed, inspection} = result;
    return {
      status: !owner && inspection.status === 'clear' && hasLocalSyncOwner(root) ? 'locked' as const : inspection.status,
      stateHash: observed?.stateBytes ? installerHash(observed.stateBytes) : null,
      createdHarness: owner?.createdHarness ?? false,
    };
  };
}

/** Internal detached proof for the exact bootstrap transaction associated with a live lease. */
export function readBootstrapLease(lock: SyncLock, proposal: ReturnType<typeof bootstrapProposal>) {
  const owner = owners.get(lock);
  if (!owner || !owner.transaction || owner.transaction !== proposal || owner.releasing) return invalid();
  return {rootStat: structuredClone(owner.rootStat), harnessStat: structuredClone(owner.harnessStat),
    stat: structuredClone(owner.stat), bytes: Buffer.from(owner.bytes), createdHarness: owner.createdHarness};
}

export function hasLocalSyncOwner(root: ProjectRoot): boolean {
  return liveLocks.has(root.canonical) || acquiring.has(root.canonical);
}

/** Internal acquisition for incremental sessions, which never expose the genuine lock. */
export async function acquireIncrementalLease(root: ProjectRoot): Promise<SyncLock> {
  const lock = await acquireSyncLock(root);
  incrementalLeases.add(lock);
  return lock;
}

/** Internal lease view scoped to the incremental acquisition domain. */
export function readIncrementalLease(lock: SyncLock) {
  const owner = owners.get(lock);
  if (!owner || !incrementalLeases.has(lock) || owner.releasing || owner.transaction) return invalid();
  return {rootStat: structuredClone(owner.rootStat), harnessStat: structuredClone(owner.harnessStat),
    stat: structuredClone(owner.stat), bytes: Buffer.from(owner.bytes), createdHarness: owner.createdHarness};
}

/** Stop an incremental session while preserving its on-disk recovery evidence. */
export function abandonIncrementalLease(lock: SyncLock): void {
  const owner = owners.get(lock);
  if (!owner || !incrementalLeases.has(lock) || owner.transaction) return invalid();
  incrementalLeases.delete(lock);
  if (liveLocks.get(owner.root.canonical) === lock) liveLocks.delete(owner.root.canonical);
  owners.delete(lock);
}

export async function inspectSyncState(root: ProjectRoot): Promise<SyncInspection> {
  const selected = captureRootInput(root);
  const inspected = (await new Observation(selected).survey()).inspection;
  return inspected.readable && localUpgrade(selected) ? {status: 'locked', readable: false, state: inspected.state,
    diagnostics: [{code: 'SYNC_LOCKED', message: 'A local upgrade owner is active.'}]} : inspected;
}

export async function assertSyncReadable(root: ProjectRoot): Promise<void> {
  assertClear(await inspectSyncState(root));
}

/** Rebuild the fixed cache using an owner acquired and spent in this call. */
export async function rebuildDerivedIndex(input: ProjectRoot, expected?: BigIntStats) {
  const root = captureRootInput(input);
  await assertSyncReadable(root);
  const preflight = new TransactionFiles(root,new TransactionBudget());
  await preflight.directory('',expected);
  await preflight.directory(HARNESS);
  if (!await preflight.discover(SNAPSHOT)) {
    throw new InfrastructureError('BOOTSTRAP_REQUIRED','An accepted source snapshot is required.');
  }
  await preflight.verify();
  const lock = await acquireIncrementalLease(root);
  try {
    const lease = readIncrementalLease(lock);
    if (!sameIdentity(lease.rootStat,preflight.fact('') ?? uncertain()) ||
        !sameIdentity(lease.harnessStat,preflight.fact(HARNESS) ?? uncertain())) return uncertain();
    const {publishIndexUnderLease}: typeof import('./derived-index') = require('./derived-index');
    return await publishIndexUnderLease(root,lock);
  } finally {
    try { await releaseSyncLock(lock); }
    catch { abandonIncrementalLease(lock); return uncertain(); }
  }
}

function isConflict(error: unknown): boolean {
  return (error as NodeJS.ErrnoException)?.code === 'EEXIST';
}

export async function acquireSyncLock(caller: ProjectRoot): Promise<SyncLock> {
  const root = captureRootInput(caller);
  const path = root.canonical;
  if (localUpgrade(root)) {
    await new Observation(root).assertUpgradeAbsent();
    throw new InfrastructureError('SYNC_LOCKED', 'A local upgrade owner is active.');
  }
  acquiring.set(path, (acquiring.get(path) ?? 0) + 1);
  try { return await acquire(root); }
  finally {
    const remaining = (acquiring.get(path) ?? 1) - 1;
    if (remaining) acquiring.set(path, remaining);
    else acquiring.delete(path);
  }
}

async function acquire(root: ProjectRoot, proof?: UpgradeRecoveryProof, upgrade: UpgradeDomain | false = false): Promise<SyncLock> {
  const observation = new Observation(root);
  const survey = (expected?: Parameters<Observation['survey']>[0]) => proof ?
    observation.surveyUpgrade(proof.stage, expected) : observation.survey(expected);
  const initial = await survey();
  assertClear(initial.inspection);
  const before = initial.observed ?? uncertain();
  let harness = before.harness;
  if (upgrade && !harness) return uncertain();
  if (proof && (!harness || !sameStamp(proof.rootStat, before.root) || !sameStamp(proof.harnessStat, harness) ||
      (before.stateBytes ? installerHash(before.stateBytes) : null) !== proof.stateHash)) return uncertain();
  let createdHarness = false;
  const doc = validateSyncLock({
    schema_version: 1, transaction_id: randomBytes(16).toString('hex'),
    root_identity: localIdentity(before.root), pid: process.pid,
  });
  const bytes = Buffer.from(serializeYaml(doc), 'utf8');

  if (!harness) {
    try {
      const current = await observation.stat('', true);
      if (!current || !sameStamp(before.root, current)) return uncertain();
      try {
        await fs.mkdir(observation.absolute(HARNESS), {mode: 0o700});
        createdHarness = true;
      }
      catch (error) { if (!isConflict(error)) throw error; }
    } catch { return uncertain(); }
    const created = await observation.survey({rootStat: before.root});
    assertClear(created.inspection);
    harness = created.observed?.harness ?? null;
    if (!harness || !created.observed || !sameIdentity(before.root, created.observed.root) ||
        !sameMetadata(before, created.observed)) return uncertain();
  }
  const harnessStat = harness;
  const absolute = observation.absolute(LOCK);
  let handle: fs.FileHandle;
  try {
    await observation.checkParents(before.root, harnessStat);
    if (proof) {
      const currentStage = await observation.stat(UPGRADE_STAGING, true);
      if (!currentStage || !sameStamp(currentStage, proof.stage)) return uncertain();
    } else if (upgrade) await observation.assertUpgradeAbsent();
    handle = await fs.open(absolute, 'wx', 0o600);
  } catch (error) {
    if (isConflict(error)) assertClear((await survey({rootStat: before.root, harnessStat})).inspection);
    return uncertain();
  }
  let stat: BigIntStats;
  try {
    try {
      const opened = await handle.stat({bigint: true});
      if (opened.size !== 0n) return uncertain();
      await observation.checkParents(before.root, harnessStat);
      const leaf = await observation.stat(LOCK, false);
      if (!leaf || !sameStamp(opened, leaf)) return uncertain();
      await observation.checkParents(before.root, harnessStat);
      await handle.writeFile(bytes);
      await handle.sync();
      stat = await handle.stat({bigint: true});
      if (!sameIdentity(opened, stat) || stat.size !== BigInt(bytes.length)) return uncertain();
    } finally { await handle.close(); }
    const after = await survey({rootStat: before.root, harnessStat, lock: {stat, bytes}});
    const published = after.observed;
    if (!after.inspection.readable || !published?.harness ||
        !sameIdentity(before.root, published.root) || !sameIdentity(harnessStat, published.harness) ||
        !sameMetadata(before, published)) return uncertain();
  } catch { return uncertain(); }

  const report: LockReport = {transaction_id: doc.transaction_id, pid: doc.pid};
  const lock = Object.freeze({report: () => ({...report})}) as SyncLock;
  owners.set(lock, {root, rootStat: before.root, harnessStat, stat, bytes, createdHarness, releasing: false});
  if (upgrade) upgradeLeases.set(lock, {kind: upgrade, stage: proof?.stage});
  liveLocks.set(root.canonical, lock);
  return lock;
}

export async function releaseSyncLock(lock: SyncLock): Promise<void> {
  if (upgradeLeases.has(lock)) return invalid();
  return release(lock);
}

async function release(lock: SyncLock): Promise<void> {
  const owner = owners.get(lock);
  if (!owner || owner.releasing || owner.transaction) return invalid();
  owner.releasing = true;
  const observation = new Observation(owner.root);
  try {
    await observation.checkParents(owner.rootStat, owner.harnessStat);
    const result = await observation.survey({rootStat: owner.rootStat, harnessStat: owner.harnessStat, lock: owner});
    const before = result.observed;
    if (!result.inspection.readable || !before?.harness ||
        !sameIdentity(owner.rootStat, before.root) || !sameIdentity(owner.harnessStat, before.harness)) return uncertain();
    await observation.checkSurvey(before);
    await fs.unlink(observation.absolute(LOCK));
    const resultAfter = await observation.survey({rootStat: owner.rootStat, harnessStat: owner.harnessStat});
    const after = resultAfter.observed;
    if (!resultAfter.inspection.readable || !after?.harness ||
        !sameIdentity(owner.rootStat, after.root) || !sameIdentity(owner.harnessStat, after.harness) ||
        !sameMetadata(before, after)) return uncertain();
    owners.delete(lock);
    incrementalLeases.delete(lock);
    if (liveLocks.get(owner.root.canonical) === lock) liveLocks.delete(owner.root.canonical);
  } catch { return uncertain(); }
}

export async function applyBootstrap(candidate: ApprovedBootstrapCandidate): Promise<BootstrapApplyResult> {
  guardPrototypes();
  if (attempted.has(candidate)) return invalid();
  const handoff = approvedBootstrapHandoff(candidate);
  const budget = new TransactionBudget();
  const proposal = bootstrapProposal(handoff, budget);
  attempted.add(candidate);
  if (proposal.plan.schema_version === 2) {
    await admitV2Transaction(handoff.root, budget.account, proposal.plan, proposal.plannedManifestBytes);
  }
  let lock: SyncLock | undefined;
  let staged = false;
  try {
    lock = await acquireSyncLock(handoff.root);
    const lease = owners.get(lock) ?? invalid();
    lease.transaction = proposal;
    const result = await publishBootstrap(proposal, lock, budget, () => { staged = true; });
    delete lease.transaction;
    await releaseSyncLock(lock);
    if (proposal.plan.schema_version === 2) budget.account.markMutation('committed');
    return result;
  } catch (error) {
    if (lock) {
      if (!staged) {
        const lease = owners.get(lock);
        if (lease) delete lease.transaction;
        try { await releaseSyncLock(lock); }
        catch { return uncertain(); }
        finally {
          if (liveLocks.get(handoff.root.canonical) === lock) liveLocks.delete(handoff.root.canonical);
          owners.delete(lock);
        }
      } else {
        // The on-disk lease remains as evidence. This operation has stopped.
        if (liveLocks.get(handoff.root.canonical) === lock) liveLocks.delete(handoff.root.canonical);
        owners.delete(lock);
      }
    }
    return bootstrapFailure(error);
  }
}

export async function recoverBootstrap(inspection: BootstrapRecoveryInspection,
    decision: BootstrapRecoveryDecision): Promise<BootstrapRecoveryResult> {
  return beginRecovery(inspection, decision);
}
import { admitV2Transaction } from './transaction-admission';

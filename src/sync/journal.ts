import { randomBytes } from 'node:crypto';
import type { BigIntStats } from 'node:fs';
import { serializeYaml, YAML_MAX_BYTES } from '../infrastructure/yaml';
import type { OperationBudget } from '../resources/budget';
import { encodeRecoveryJournal, recordsHarnessCreation } from './recovery-codec';
import { validateRecoveryPlan, validateSyncLock, validateSyncState, type LocalIdentity, type RecoveryPlan, type SyncState } from './contracts';
import { BOOTSTRAP_DIRECTORIES, HARNESS, LOCK, PLAN, REQUIRED_OUTPUTS, STATE, STAGING, parentOf } from './paths';
import { localIdentity, sameStamp, uncertain } from './observation';
import { limit } from './intake';
import { INDEX, NEW, NEXT, OLD, RECOVERY_LOCK, TransactionFiles, decodeYaml, slot } from './transaction-fs';

const createdHarnessComment = Buffer.from('# bootstrap-created-harness\n');

export function manifestBytes(plan: RecoveryPlan, createdHarness: boolean, budget?: OperationBudget): Buffer {
  if (plan.schema_version === 2) return encodeRecoveryJournal(plan, 2, createdHarness, budget);
  const yaml = Buffer.from(serializeYaml(plan));
  if (!createdHarness) return yaml;
  if (yaml.length + createdHarnessComment.length > YAML_MAX_BYTES) return limit('Serialized bootstrap manifest bytes.');
  return Buffer.concat([createdHarnessComment, yaml]);
}

export { recordsHarnessCreation };

export function binding(identity: LocalIdentity, stat: BigIntStats): boolean {
  const actual = localIdentity(stat);
  return identity.dev === actual.dev && identity.ino === actual.ino;
}

export function recoveryLeaseToken(root: BigIntStats): Buffer {
  return Buffer.from(serializeYaml(validateSyncLock({
    schema_version: 1, transaction_id: randomBytes(16).toString('hex'),
    root_identity: localIdentity(root), pid: process.pid,
  })));
}

export function bootstrapPlan(value: unknown, version: 1 | 2 = 1, budget?: OperationBudget): RecoveryPlan {
  const plan = validateRecoveryPlan(value, version, budget);
  if (plan.mode !== 'bootstrap' || plan.directories.length !== BOOTSTRAP_DIRECTORIES.length ||
      plan.directories.some(({path}, index) => path !== BOOTSTRAP_DIRECTORIES[index])) return uncertain();
  return plan;
}

export async function framework(fs: TransactionFiles, expected?: BigIntStats, deferSlots = false): Promise<void> {
  await fs.directory('', expected);
  const names = await fs.directory(HARNESS);
  if ([...names.keys()].some(name => /^sync-state(?:\.|$)/.test(name) &&
      ![LOCK, STATE, RECOVERY_LOCK].some(path => path === HARNESS + '/' + name))) return uncertain();
  await fs.discover(LOCK);
  await fs.discover(RECOVERY_LOCK);
  await fs.discover(STATE, 'pair');
  await fs.discover(INDEX);
  const staged = await fs.directory(STAGING);
  if ([...staged.values()].some(name => ![PLAN, NEXT, NEW, OLD].includes(STAGING + '/' + name))) return uncertain();
  await fs.discover(PLAN);
  await fs.discover(NEXT, 'pair');
  if (!deferSlots) await bootstrapSlots(fs);
}

export async function bootstrapSlots(fs: TransactionFiles): Promise<void> {
  await fs.directory(NEW);
  if ((await fs.directory(OLD)).size) return uncertain();
}

export async function targetLayout(fs: TransactionFiles, plan: RecoveryPlan | null): Promise<void> {
  const targets = plan?.entries.map(entry => entry.path) ?? [...REQUIRED_OUTPUTS];
  const children = new Map<string, Set<string>>();
  for (const name of [...BOOTSTRAP_DIRECTORIES, ...targets]) {
    const parent = parentOf(name);
    if (!children.has(parent)) children.set(parent, new Set());
    children.get(parent)!.add(name);
  }
  for (const directory of BOOTSTRAP_DIRECTORIES) {
    if (directory === HARNESS) continue;
    const names = await fs.directory(directory);
    if ([...names.values()].some(name => !children.get(directory)?.has(directory + '/' + name))) return uncertain();
  }
  for (const name of targets) await fs.discover(name, 'pair');
  if (fs.fact(INDEX)) return uncertain();
  for (const {path, before_identity} of plan?.directories ?? []) {
    const actual = fs.fact(path);
    if (before_identity && (!actual || !binding(before_identity, actual))) return uncertain();
  }
}

export async function slotLayout(fs: TransactionFiles, plan: RecoveryPlan | null): Promise<void> {
  const known = new Set((plan?.entries ?? []).map((_, i) => slot(i)));
  if ([...fs.names(NEW).values()].some(name => !known.has(NEW + '/' + name))) return uncertain();
  for (const name of known) await fs.discover(name, 'pair');
}

export function stateFor(plan: RecoveryPlan, hash: string, phase: SyncState['phase'],
    outcome: SyncState['outcome'] = null): SyncState {
  return validateSyncState({
    schema_version: 1, transaction_id: plan.transaction_id, plan_hash: hash, phase, outcome,
    status: outcome === 'rolled_back' ? 'failed' : 'pending', recovery_required: phase === 'applying',
  });
}

export async function publishState(fs: TransactionFiles, state: SyncState, previous: Buffer | null): Promise<Buffer> {
  const bytes = Buffer.from(serializeYaml(validateSyncState(state)));
  if (previous && !(await fs.read(STATE)).equals(previous)) return uncertain();
  if (!previous && fs.fact(STATE)) return uncertain();
  await fs.create(NEXT, bytes, 'pair');
  if (!previous) {
    // This first no-clobber state publication also proves hardlink support on the journal device.
    await fs.link(NEXT, STATE);
    await fs.remove(NEXT, STATE);
  } else {
    if (!(await fs.read(STATE)).equals(previous)) return uncertain();
    await fs.replaceState();
  }
  if (!(await fs.read(STATE)).equals(bytes)) return uncertain();
  return bytes;
}

export async function exactImage(fs: TransactionFiles, path: string, image: NonNullable<RecoveryPlan['entries'][number]['after']>) {
  const observed = fs.fact(path);
  if (!observed || observed.size !== BigInt(image.size_bytes)) return uncertain();
  const bytes = await fs.read(path);
  if (fs.budget.hash(bytes) !== image.sha256) return uncertain();
  return bytes;
}

type EntryKind = 'absent' | 'staged' | 'published' | 'terminal';
export interface Images {
  kinds: EntryKind[];
  targets: Map<string, Buffer>;
}

export async function images(fs: TransactionFiles, plan: RecoveryPlan, state: SyncState | null,
    keepTargets = false): Promise<Images> {
  const kinds: EntryKind[] = [];
  const targets = new Map<string, Buffer>();
  const committed = state?.outcome === 'committed';
  const applying = state?.phase === 'applying';
  for (const [index, entry] of plan.entries.entries()) {
    const staged = fs.fact(slot(index));
    const target = fs.fact(entry.path);
    if (target) {
      if ((!applying && !committed) || (committed && state?.status !== 'pending')) return uncertain();
      if (staged ? target.nlink !== 2n || !sameStamp(staged, target) : !committed || target.nlink !== 1n) return uncertain();
      const bytes = await exactImage(fs, entry.path, entry.after!);
      if (keepTargets) targets.set(entry.path, bytes);
      kinds.push(staged ? 'published' : 'terminal');
    } else {
      if (committed || (applying && !staged) || (staged && staged.nlink !== 1n)) return uncertain();
      if (staged) await exactImage(fs, slot(index), entry.after!);
      kinds.push(staged ? 'staged' : 'absent');
    }
  }
  if (committed && BOOTSTRAP_DIRECTORIES.some(path => !fs.fact(path))) return uncertain();
  if (kinds.at(-1) === 'published' && kinds.some(kind => kind !== 'published' && kind !== 'terminal')) return uncertain();
  return {kinds, targets};
}

export interface ReadyLease {
  readonly rootStat: BigIntStats;
  readonly harnessStat: BigIntStats;
  readonly stat: BigIntStats;
  readonly bytes: Buffer;
  readonly createdHarness: boolean;
}

export async function checkLock(fs: TransactionFiles, lease: ReadyLease) {
  if (!sameStamp(fs.fact(LOCK) ?? uncertain(), lease.stat) || !(await fs.read(LOCK)).equals(lease.bytes)) return uncertain();
  const lock = validateSyncLock(decodeYaml(lease.bytes));
  if (!binding(lock.root_identity, lease.rootStat)) return uncertain();
  return lock;
}

export async function cleanup(fs: TransactionFiles, plan: RecoveryPlan | null): Promise<void> {
  for (const [index, entry] of (plan?.entries ?? []).entries()) {
    const name = slot(index);
    const current = fs.fact(name);
    if (current) await fs.remove(name, current.nlink === 2n ? entry.path : undefined);
  }
  if (fs.fact(NEXT)) return uncertain();
  for (const directory of [NEW, OLD]) if (fs.fact(directory)) await fs.rmdir(directory);
  if (fs.fact(PLAN)) await fs.remove(PLAN);
  if (fs.fact(STAGING)) await fs.rmdir(STAGING);
  await fs.verify();
}

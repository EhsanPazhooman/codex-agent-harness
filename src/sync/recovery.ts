import { isDeepStrictEqual } from 'node:util';
import { recheckBootstrapSource } from '../bootstrap';
import type { ProjectContext } from '../contracts/snapshot';
import { InfrastructureError } from '../infrastructure/errors';
import { canonicalJson, serializeYaml, YAML_MAX_BYTES } from '../infrastructure/yaml';
import type { ProjectRoot } from '../infrastructure/paths';
import { validateProjectContext } from '../source/snapshot';
import type { Diagnostic } from '../types';
import { verifyBootstrapArtifacts } from './bootstrap-transaction';
import { validateSyncLock, validateSyncState, type RecoveryPlan, type SyncState } from './contracts';
import { capture, captureRootInput, invalid, limit } from './intake';
import { binding, bootstrapPlan, bootstrapSlots, cleanup, framework, images, publishState, recordsHarnessCreation, recoveryLeaseToken, slotLayout, stateFor, targetLayout } from './journal';
import { localIdentity, sameIdentity, sameStamp, uncertain } from './observation';
import { HARNESS, LOCK, PLAN, STATE, STAGING, BOOTSTRAP_DIRECTORIES, REQUIRED_OUTPUTS } from './paths';
import { INDEX, NEW, NEXT, OLD, RECOVERY_LOCK, TransactionBudget, TransactionFiles, decodeYaml, equalStamp, slot } from './transaction-fs';
import { assertSyncReadable, hasLocalSyncOwner } from './index';
import { OperationBudget } from '../resources/budget';
import { withCandidateResources } from '../resources/transaction-admission';
import { decodeRecoveryJournal } from './recovery-codec';
import { recordCandidateLedger } from './transaction-admission';

type Action = 'rollback' | 'finish' | 'cleanup';
export interface BootstrapRecoveryDecision {
  fingerprint: string;
  action: Action;
  reason: string;
  confirmQuiescent: true;
  projectContext?: ProjectContext;
}
export interface BootstrapRecoveryReport {
  schema_version: 1;
  fingerprint: string;
  transaction_id: string | null;
  plan_hash: string | null;
  lock_hash: string | null;
  state_hash: string | null;
  next_state_hash: string | null;
  root_bound: boolean;
  state: SyncState | null;
  counts: {absent: number; staged: number; published: number; terminal: number};
  status: 'blocked' | 'nonterminal' | 'terminal' | 'cleanup_only';
  source_recheck: 'deferred' | 'unavailable';
  actions: Action[];
  diagnostics: Diagnostic[];
  journalVersion?: 2;
}
declare const recoveryBrand: unique symbol;
export interface BootstrapRecoveryInspection {
  readonly [recoveryBrand]: true;
  report(): BootstrapRecoveryReport;
}
export interface BootstrapRecoveryResult {
  transaction_id: string | null;
  plan_hash: string | null;
  project_context: ProjectContext | null;
  outcome: 'committed' | 'rolled_back' | 'cleanup_only';
  baselineAccepted: boolean;
  synced: false;
  status: 'pending';
}
interface Evidence {
  fs: TransactionFiles;
  plan: RecoveryPlan | null;
  plan_hash: string | null;
  state: SyncState | null;
  stateBytes: Buffer | null;
  lockHash: string | null;
  nextHash: string | null;
  transaction: string | null;
  createdHarness: boolean;
  kinds: Awaited<ReturnType<typeof images>>['kinds'];
  actions: Action[];
}
type Metadata = Partial<Pick<Evidence, 'transaction' | 'plan_hash' | 'state' | 'stateBytes' | 'lockHash' | 'nextHash'>> &
  {rootBound?: boolean};
type RecoveryOwner = {root: ProjectRoot; report: BootstrapRecoveryReport; data?: Evidence; consumed: boolean};
const owners = new WeakMap<BootstrapRecoveryInspection, RecoveryOwner>();

function choose(input: unknown, report: BootstrapRecoveryReport): BootstrapRecoveryDecision {
  const candidate = capture(input);
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return invalid();
  const {fingerprint, action, reason, confirmQuiescent, projectContext} = candidate as Record<string, unknown>;
  if (!report.actions.some(allowed => allowed === action) || typeof fingerprint !== 'string' ||
      fingerprint.length !== 71 || fingerprint !== report.fingerprint ||
      typeof reason !== 'string' || reason.length > 4096 || Buffer.byteLength(reason) > 4096 || !reason.trim() ||
      confirmQuiescent !== true || Object.keys(candidate).length !== (action === 'finish' ? 5 : 4) ||
      (action === 'finish' ? !Object.hasOwn(candidate, 'projectContext') : Object.hasOwn(candidate, 'projectContext'))) return invalid();
  const context = action === 'finish' ? validateProjectContext(projectContext) : undefined;
  return {fingerprint, action: action as Action, reason, confirmQuiescent, projectContext: context};
}

function verifyTemp(fs: TransactionFiles, plan: RecoveryPlan, hash: string, state: SyncState | null,
    next: SyncState | null, kinds: Evidence['kinds']): void {
  const temp = fs.fact(NEXT);
  const marker = fs.fact(STATE);
  if (!temp || !next) {
    if (marker && marker.nlink !== 1n) return uncertain();
    return;
  }
  if (next.transaction_id !== plan.transaction_id || next.plan_hash !== hash || next.status === 'synced') return uncertain();
  if (temp.nlink === 2n || marker?.nlink === 2n) {
    if (!marker || !sameStamp(temp, marker) || state?.phase !== 'prepared' || !isDeepStrictEqual(state, next)) return uncertain();
    return;
  }
  if (!state && next.phase === 'prepared' && kinds.every(kind => kind === 'staged')) return;
  if (state?.phase === 'prepared' && next.phase === 'applying' && next.status === 'pending' &&
      kinds.every(kind => kind === 'staged')) return;
  if (state?.phase === 'applying' && next.phase === 'completed' &&
      (next.outcome === 'committed' && kinds.every(kind => kind === 'published') ||
       next.outcome === 'rolled_back' && kinds.every(kind => kind === 'staged'))) return;
  if (state?.phase === 'prepared' && next.phase === 'completed' && next.outcome === 'rolled_back') return;
  return uncertain();
}

async function observe(fs: TransactionFiles, lease?: {bytes: Buffer; before: Evidence}, safe: Metadata = {}): Promise<Evidence> {
  await framework(fs, lease?.before.fs.fact('') ?? undefined, true);
  if (lease) {
    const previousHarness = lease.before.fs.fact(HARNESS);
    const harness = fs.fact(HARNESS);
    if (!previousHarness || !harness || !sameIdentity(previousHarness, harness) ||
        !equalStamp(lease.before.fs.fact(RECOVERY_LOCK), fs.fact(RECOVERY_LOCK)) ||
        !fs.fact(RECOVERY_LOCK) || !(await fs.read(RECOVERY_LOCK)).equals(lease.bytes)) return uncertain();
  } else if (fs.fact(RECOVERY_LOCK)) return uncertain();
  const root = fs.fact('') ?? uncertain();
  const harness = fs.fact(HARNESS);
  if (!harness) return uncertain();
  const lockBytes = fs.fact(LOCK) ? await fs.read(LOCK) : null;
  const lockHash = lockBytes ? fs.budget.hash(lockBytes) : null;
  safe.lockHash = lockHash;
  let lock = null;
  if (lockBytes) {
    try { lock = validateSyncLock(decodeYaml(lockBytes)); } catch (error) {
      if (error instanceof InfrastructureError &&
          ['UNSUPPORTED_SCHEMA_VERSION', 'SYNC_LIMIT', 'YAML_LIMIT', 'SCHEMA_ASSET_ERROR'].includes(error.code)) throw error;
    }
    if (lock && !binding(lock.root_identity, root)) return uncertain();
    safe.transaction = lock?.transaction_id;
  }
  const stateBytes = fs.fact(STATE) ? await fs.read(STATE) : null;
  const state = stateBytes ? validateSyncState(decodeYaml(stateBytes)) : null;
  safe.stateBytes = stateBytes;
  safe.state = state;
  safe.transaction ??= state?.transaction_id;
  safe.plan_hash = state?.plan_hash;
  const planBytes = fs.fact(PLAN) ? await fs.read(PLAN) : null;
  const parsed = planBytes ? decodeRecoveryJournal(planBytes, fs.budget.account, true) : null;
  if (parsed?.policy) fs.budget.enableV2(parsed.policy);
  const plan = parsed ? bootstrapPlan(parsed.value, parsed.version, fs.budget.account) : null;
  if (plan?.schema_version === 2) {
    fs.enableV2();
  }
  await bootstrapSlots(fs);
  const plan_hash = planBytes ? fs.budget.hash(planBytes) : state?.plan_hash ?? null;
  safe.plan_hash = plan_hash;
  safe.rootBound = !!plan && binding(plan.root_identity, root);
  const nextBytes = fs.fact(NEXT) ? await fs.read(NEXT) : null;
  const next = nextBytes ? validateSyncState(decodeYaml(nextBytes)) : null;
  const nextHash = nextBytes ? fs.budget.hash(nextBytes) : null;
  safe.nextHash = nextHash;
  const transaction = plan?.transaction_id ?? lock?.transaction_id ?? state?.transaction_id ?? null;
  const common = {fs, plan, plan_hash, state, stateBytes, lockHash, nextHash, transaction,
    createdHarness: !!planBytes && recordsHarnessCreation(planBytes)};
  if (!plan) {
    if (next || fs.fact(NEW) || fs.fact(OLD) || fs.fact(STATE)?.nlink === 2n ||
        (state && state.phase !== 'completed') || (!lockBytes && !state) || (state && lockBytes && !lock)) return uncertain();
    // Bootstrap cannot publish synced. Incremental recovery must handle this
    // current terminal marker, including its guarded downgrade.
    if (state?.status === 'synced' && lock?.transaction_id === state.transaction_id) return uncertain();
    if (state?.outcome !== 'committed') {
      await targetLayout(fs, null);
      if (REQUIRED_OUTPUTS.some(path => fs.fact(path)) ||
          (state && lock && state.transaction_id !== lock.transaction_id)) return uncertain();
    } else if (!lockBytes && !fs.fact(STAGING)) {
      // Completed history alone already admits ordinary fresh validation.
      return uncertain();
    }
    await fs.verify();
    return {...common, kinds: [], actions: ['cleanup']};
  }
  if (!plan_hash || !lock || lock.transaction_id !== plan.transaction_id ||
      !binding(plan.root_identity, root) || (state && (state.transaction_id !== plan.transaction_id || state.plan_hash !== plan_hash))) return uncertain();
  await targetLayout(fs, plan);
  await slotLayout(fs, plan);
  const {kinds} = await images(fs, plan, state);
  verifyTemp(fs, plan, plan_hash, state, next, kinds);
  await fs.verify();
  const actions: Action[] = state?.phase === 'completed' ? ['cleanup'] :
    state?.phase === 'applying' && kinds.every(kind => kind === 'published') ? ['rollback', 'finish'] : ['rollback'];
  return {...common, kinds, actions};
}

function reportFor(budget: TransactionBudget, data?: Evidence, diagnostic?: string, safe: Metadata = {}): BootstrapRecoveryReport {
  const counts = {absent: 0, staged: 0, published: 0, terminal: 0};
  for (const kind of data?.kinds ?? []) counts[kind]++;
  const fields: Omit<BootstrapRecoveryReport, 'fingerprint'> = {
    schema_version: 1, transaction_id: data?.transaction ?? safe.transaction ?? null,
    plan_hash: data?.plan_hash ?? safe.plan_hash ?? null, lock_hash: data?.lockHash ?? safe.lockHash ?? null,
    state_hash: safe.stateBytes ? budget.hash(safe.stateBytes) : data?.stateBytes ? budget.hash(data.stateBytes) : null,
    next_state_hash: data?.nextHash ?? safe.nextHash ?? null, root_bound: !!data?.plan || safe.rootBound === true,
    state: data?.state ?? safe.state ?? null, counts,
    status: !data ? 'blocked' : !data.plan ? 'cleanup_only' : data.state?.phase === 'completed' ? 'terminal' : 'nonterminal',
    source_recheck: data?.actions.includes('finish') ? 'deferred' : 'unavailable',
    actions: data?.actions ?? [],
    diagnostics: diagnostic ? [{code: diagnostic, message: 'Bootstrap recovery could not prove a safe action.'}] : [],
    ...(data?.plan?.schema_version === 2 ? {journalVersion: 2 as const} : {}),
  };
  const facts = [...(data?.fs.snapshot() ?? [])].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([path, stat]) => [path, stat ? [
      stat.dev, stat.ino, stat.mode, stat.size, stat.nlink, stat.mtimeNs, stat.ctimeNs, stat.birthtimeNs,
    ].map(String) : null]);
  const payload = [canonicalJson(fields), facts, data?.kinds ?? []];
  const encoded = Buffer.from(JSON.stringify(fields.journalVersion === 2 ? ['ip20-bootstrap-recovery-v2', ...payload] : payload));
  if (encoded.length > (fields.journalVersion === 2 ? 4 : 1) * YAML_MAX_BYTES) return limit('Recovery fingerprint bytes.');
  if (fields.journalVersion === 2) budget.account.charge('work.codec_bytes', 16 * encoded.length, 'SYNC_LIMIT', 'Recovery fingerprint processing.');
  const fingerprint = budget.hash(encoded);
  return {...fields, fingerprint};
}

export async function inspectBootstrapRecovery(input: ProjectRoot): Promise<BootstrapRecoveryInspection> {
  const root = captureRootInput(input);
  const budget = new TransactionBudget(new OperationBudget('transaction.io', undefined, 'unknown'));
  let data: Evidence | undefined;
  let report: BootstrapRecoveryReport;
  const safe: Metadata = {};
  try {
    data = await observe(new TransactionFiles(root, budget), undefined, safe);
    report = reportFor(budget, data);
    recordCandidateLedger('bootstrap.recovery.inspected', budget.account);
  } catch (error) {
    data = undefined;
    report = reportFor(new TransactionBudget(), undefined, error instanceof InfrastructureError &&
      ['SYNC_LIMIT', 'UNSUPPORTED_SCHEMA_VERSION'].includes(error.code) ? error.code : 'RECOVERY_REQUIRED', safe);
  }
  const handle = Object.freeze({report: () => structuredClone(report)}) as BootstrapRecoveryInspection;
  owners.set(handle, {root, report, data, consumed: false});
  return handle;
}

function compareObservations(before: Evidence, after: Evidence): void {
  const original = before.fs.snapshot();
  const actual = after.fs.snapshot();
  if (original.size !== actual.size || before.plan_hash !== after.plan_hash || before.lockHash !== after.lockHash ||
      before.nextHash !== after.nextHash || !isDeepStrictEqual(before.kinds, after.kinds) ||
      !isDeepStrictEqual(before.stateBytes, after.stateBytes) || !isDeepStrictEqual(before.actions, after.actions)) return uncertain();
  for (const [name, stamp] of original) {
    if (!actual.has(name) || !equalStamp(stamp, actual.get(name)!)) return uncertain();
  }
  for (const directory of ['', HARNESS, STAGING, NEW, OLD, ...BOOTSTRAP_DIRECTORIES.slice(1)]) {
    if (before.fs.has(directory) && after.fs.has(directory) &&
        !isDeepStrictEqual(before.fs.names(directory), after.fs.names(directory))) return uncertain();
  }
}

export function beginRecovery(handle: BootstrapRecoveryInspection, decision: unknown) {
  const owner = owners.get(handle);
  if (!owner || owner.consumed || !owner.data) return invalid();
  const selected = choose(decision, owner.report);
  if (selected.action === 'finish' && (!owner.data.plan ||
      !isDeepStrictEqual(selected.projectContext, owner.data.plan.project_context))) return invalid();
  if (hasLocalSyncOwner(owner.root)) throw new InfrastructureError('SYNC_LOCKED', 'A local sync owner is active.');
  owner.consumed = true;
  return owner.data.plan?.schema_version === 2
    ? withCandidateResources(owner.data.fs.budget.account, () => execute(owner.data!, selected))
    : execute(owner.data, selected);
}

async function execute(before: Evidence, decision: BootstrapRecoveryDecision): Promise<BootstrapRecoveryResult> {
  const original = before.fs;
  const root = original.root;
  const budget = original.budget;
  let token: Buffer;
  try {
    token = recoveryLeaseToken(original.fact('') ?? uncertain());
  } catch { return uncertain(); }
  let fs: TransactionFiles | undefined;
  let started = false;
  try {
    // Admission budgets the complete recovery. This owner already paid for
    // inspection, and execution pays only for the work it actually performs.
    if (before.plan?.schema_version === 2) budget.account.markMutation('recovery_required');
    await original.verify();
    await original.create(RECOVERY_LOCK, token);
    const checked = await observe(new TransactionFiles(root, budget), {bytes: token, before});
    compareObservations(before, checked);
    fs = checked.fs;
    const {plan, plan_hash, transaction} = checked;
    let {state, stateBytes} = checked;
    let accepted = false;
    let outcome: BootstrapRecoveryResult['outcome'] = 'cleanup_only';
    const fresh = async () => {
      if (!plan || !plan_hash) return uncertain();
      const observed = await images(fs!, plan, state, true);
      if (observed.kinds.some(kind => kind !== 'published')) return uncertain();
      const inventory = verifyBootstrapArtifacts(plan, observed.targets);
      const knowledgeWasAbsent = plan.directories.find(item => item.path === 'project-knowledge')?.before_identity === null;
      const extra = inventory.scope.include.length ? Number(knowledgeWasAbsent) + Number(checked.createdHarness) : 0;
      await recheckBootstrapSource(root, undefined,
        plan.config_hash, inventory, extra, () => fs!.guard(), budget);
      await fs!.verify();
    };
    if (decision.action === 'finish') await fresh();
    started = true;
    const temp = fs.fact(NEXT);
    if (temp) await fs.remove(NEXT, temp.nlink === 2n ? STATE : undefined);
    if (decision.action === 'rollback' && plan && plan_hash) {
      for (let index = plan.entries.length - 1; index >= 0; index--) {
        const {path} = plan.entries[index];
        if (checked.kinds[index] === 'published') await fs.remove(path, slot(index));
      }
      await images(fs, plan, state);
      await fs.verify();
      if (state) {
        state = stateFor(plan, plan_hash, 'completed', 'rolled_back');
        stateBytes = await publishState(fs, state, stateBytes);
      }
      outcome = 'rolled_back';
    } else if (decision.action === 'finish' && plan && plan_hash) {
      state = stateFor(plan, plan_hash, 'completed', 'committed');
      stateBytes = await publishState(fs, state, stateBytes);
      outcome = 'committed';
      accepted = true;
    }
    if (plan && state?.phase === 'completed') await images(fs, plan, state);
    await cleanup(fs, plan);
    if (plan && accepted) {
      const observed = await images(fs, plan, state, true);
      const inventory = verifyBootstrapArtifacts(plan, observed.targets);
      const knowledgeWasAbsent = plan.directories.find(item => item.path === 'project-knowledge')?.before_identity === null;
      await recheckBootstrapSource(root, undefined, plan.config_hash, inventory,
        inventory.scope.include.length ? Number(knowledgeWasAbsent) + Number(checked.createdHarness) : 0, () => fs!.guard(), budget);
    }
    if (stateBytes && !(await fs.read(STATE)).equals(stateBytes)) return uncertain();
    if (state?.outcome === 'rolled_back') {
      if (plan ? plan.entries.some(entry => fs!.fact(entry.path)) : REQUIRED_OUTPUTS.some(path => fs!.fact(path))) return uncertain();
      await fs.remove(STATE);
      outcome = 'rolled_back';
    }
    await fs.verify();
    if (fs.fact(LOCK)) {
      if (budget.hash(await fs.read(LOCK)) !== checked.lockHash) return uncertain();
      await fs.remove(LOCK);
    }
    await fs.verify();
    if (!(await fs.read(RECOVERY_LOCK)).equals(token)) return uncertain();
    await fs.remove(RECOVERY_LOCK);
    await assertSyncReadable(root);
    if (plan?.schema_version === 2) {
      const terminal = outcome === 'cleanup_only' ? state?.outcome : outcome;
      if (terminal) budget.account.markMutation(terminal);
    }
    recordCandidateLedger(`bootstrap.recovery.${decision.action}.executed`, budget.account);
    return {
      transaction_id: transaction, plan_hash, project_context: plan?.project_context ?? null,
      outcome, baselineAccepted: accepted, synced: false, status: 'pending',
    };
  } catch (error) {
    if (!started && fs) {
      try {
        await fs.verify();
        if ((await fs.read(RECOVERY_LOCK)).equals(token)) await fs.remove(RECOVERY_LOCK);
      } catch { return uncertain(); }
    }
    if (error instanceof InfrastructureError && ['PREPARATION_CHANGED', 'SYNC_LIMIT'].includes(error.code)) throw error;
    return uncertain();
  }
}

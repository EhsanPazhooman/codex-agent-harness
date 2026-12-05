import { constants, type BigIntStats } from 'node:fs';
import * as fs from 'node:fs/promises';
import { isAbsolute, join, normalize } from 'node:path';
import { types } from 'node:util';
import { InfrastructureError } from '../infrastructure/errors';
import { MAX_FILE_BYTES } from '../infrastructure/filesystem';
import { hashBytes } from '../infrastructure/hashing';
import { validPortableComponent, type ProjectRoot } from '../infrastructure/paths';
import { parseYaml } from '../infrastructure/yaml';
import { KNOWLEDGE_MAX_ENTRIES, KNOWLEDGE_MAX_PATH_ENTRIES } from '../knowledge/repository';
import type { Diagnostic } from '../types';
import { UINT64_MAX, validateRecoveryPlan, validateSyncLock, validateSyncState, type LocalIdentity, type SyncState } from './contracts';
import { captureRootInput, guardPrototypes, limit } from './intake';
import { HARNESS, LOCK, PLAN, STAGING, STATE, UPGRADE_MARKER, UPGRADE_STAGING } from './paths';

export interface SyncInspection {
  status: 'clear' | 'locked' | 'recovery_required';
  readable: boolean;
  state: SyncState | null;
  diagnostics: Diagnostic[];
}

export function uncertain(): never {
  throw new InfrastructureError('RECOVERY_REQUIRED', 'Sync metadata is unsafe, incomplete, or changed during observation.');
}

/** Distinguishes observed marker entries from a failed absence proof for direct readers. */
export class UpgradeMarkerError extends InfrastructureError {
  constructor(readonly presence: 'present' | 'uncertain') {
    super('RECOVERY_REQUIRED', 'Upgrade staging is present or its absence could not be verified.');
  }
}

export function sameIdentity(a: BigIntStats, b: BigIntStats): boolean {
  return a.dev === b.dev && a.ino === b.ino;
}

export function sameStamp(a: BigIntStats, b: BigIntStats): boolean {
  return sameIdentity(a, b) && a.mode === b.mode && a.size === b.size && a.nlink === b.nlink &&
    a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs && a.birthtimeNs === b.birthtimeNs;
}

export function localIdentity(stat: BigIntStats): LocalIdentity {
  if (stat.dev < 0n || stat.dev > UINT64_MAX || stat.ino <= 0n || stat.ino > UINT64_MAX) return uncertain();
  return {dev: String(stat.dev), ino: String(stat.ino)};
}

function matchesIdentity(value: LocalIdentity, stat: BigIntStats): boolean {
  const actual = localIdentity(stat);
  return actual.dev === value.dev && actual.ino === value.ino;
}

function decode(bytes: Buffer): string {
  return new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes);
}

function yaml(bytes: Buffer): unknown {
  guardPrototypes();
  return parseYaml(decode(bytes));
}

export function missing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException)?.code === 'ENOENT';
}

export interface Survey {
  root: BigIntStats;
  harness: BigIntStats | null;
  staging: BigIntStats | null;
  stateFile: BigIntStats | null;
  stateBytes: Buffer | null;
  lockFile: BigIntStats | null;
  lockBytes: Buffer | null;
}

export function sameMetadata(a: Survey, b: Survey): boolean {
  const same = (left: BigIntStats | null, right: BigIntStats | null) =>
    left && right ? sameStamp(left, right) : left === right;
  return same(a.staging, b.staging) && same(a.stateFile, b.stateFile) &&
    (a.stateBytes && b.stateBytes ? a.stateBytes.equals(b.stateBytes) : a.stateBytes === b.stateBytes);
}

type Directory = {name: string; stat: BigIntStats};
type SurveyOwner = {rootStat: BigIntStats; harnessStat?: BigIntStats;
  lock?: {stat: BigIntStats; bytes: Buffer}};

/** One operation owns its enumeration budgets across all repeated observations. */
export class Observation {
  #visits = 0;
  #managed = 0;
  constructor(private readonly root: ProjectRoot) {}

  absolute(name: string): string {
    return name ? join(this.root.canonical, name) : this.root.canonical;
  }

  async stat(name: string, directory: boolean): Promise<BigIntStats | null> {
    const absolute = this.absolute(name);
    let stat: BigIntStats;
    try { stat = await fs.lstat(absolute, {bigint: true}); }
    catch (error) { if (missing(error)) return null; throw error; }
    if (stat.isSymbolicLink() || (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1n)) return uncertain();
    localIdentity(stat);
    if (await fs.realpath(absolute) !== absolute) return uncertain();
    const repeated = await fs.lstat(absolute, {bigint: true});
    if (!sameStamp(stat, repeated)) return uncertain();
    return repeated;
  }

  async checkParents(root: BigIntStats, harness: BigIntStats): Promise<void> {
    const currentRoot = await this.stat('', true);
    if (!currentRoot || !sameIdentity(root, currentRoot)) return uncertain();
    const currentHarness = await this.stat(HARNESS, true);
    if (!currentHarness || !sameIdentity(harness, currentHarness)) return uncertain();
  }

  async #check(directories: readonly Directory[]): Promise<void> {
    for (const {name, stat} of directories) {
      const current = await this.stat(name, true);
      if (!current || !sameStamp(current, stat)) return uncertain();
    }
  }

  async #names(directories: readonly Directory[], only?: string): Promise<Map<string, string>> {
    await this.#check(directories);
    const {name} = directories[directories.length - 1];
    const dir = await fs.opendir(this.absolute(name), {encoding: 'buffer'} as unknown as Parameters<typeof fs.opendir>[1]);
    const names = new Map<string, string>();
    try {
      await this.#check(directories);
      for (;;) {
        const entry = await dir.read();
        if (!entry) break;
        if (++this.#visits > KNOWLEDGE_MAX_PATH_ENTRIES) return limit('Directory visits.');
        if (name && ++this.#managed > KNOWLEDGE_MAX_ENTRIES) return limit('Managed directory visits.');
        const bytes: unknown = entry.name;
        if (!Buffer.isBuffer(bytes)) return uncertain();
        if (only && bytes.toString('utf8').toLowerCase() !== only) continue;
        const spelling = decode(bytes);
        const folded = spelling.toLowerCase();
        if (only === UPGRADE_MARKER && names.has(folded)) throw new UpgradeMarkerError('present');
        if (!validPortableComponent(spelling) || !Buffer.from(spelling).equals(bytes) || names.has(folded)) return uncertain();
        names.set(folded, spelling);
      }
    } finally { await dir.close(); }
    await this.#check(directories);
    return names;
  }

  /** Fixed marker probe for direct readers that may run under a genuine Sync lease. */
  async assertUpgradeAbsent(): Promise<void> {
    if ((await this.upgradeStage()).stage) throw new UpgradeMarkerError('present');
  }

  async upgradeStage(): Promise<{root: BigIntStats; harness: BigIntStats | null; stage: BigIntStats | null}> {
    let markerListed = false;
    try {
      const root = await this.stat('', true);
      if (!root) return uncertain();
      const parents = [{name: '', stat: root}];
      const harness = await this.#lookup(HARNESS, await this.#names(parents, HARNESS), true);
      let stage: BigIntStats | null = null;
      if (harness) {
        parents.push({name: HARNESS, stat: harness});
        const names = await this.#names(parents, UPGRADE_MARKER);
        markerListed = names.has(UPGRADE_MARKER);
        stage = await this.#lookup(UPGRADE_STAGING, names, true);
      }
      await this.#check(parents);
      return {root, harness, stage};
    } catch (error) {
      if (error instanceof UpgradeMarkerError) throw error;
      throw new UpgradeMarkerError(markerListed ? 'present' : 'uncertain');
    }
  }

  async #checkUpgradeMarker(parents: readonly Directory[], names: Map<string, string>): Promise<void> {
    if (names.has(UPGRADE_MARKER) || await this.stat(UPGRADE_STAGING, true)) return uncertain();
    await this.#check(parents);
  }

  async #lookup(name: string, names: Map<string, string>, directory: boolean): Promise<BigIntStats | null> {
    const leaf = name.slice(name.lastIndexOf('/') + 1);
    const spelling = names.get(leaf.toLowerCase());
    if (spelling !== undefined && spelling !== leaf) return uncertain();
    const stat = await this.stat(name, directory);
    if (Boolean(stat) !== (spelling !== undefined)) return uncertain();
    return stat;
  }

  async #expect(name: string, expected: BigIntStats | null): Promise<void> {
    const current = await this.stat(name, false);
    if (expected && current ? !sameStamp(expected, current) : expected !== current) return uncertain();
  }

  async #read(name: string, expected: BigIntStats, directories: readonly Directory[]): Promise<Buffer> {
    if (expected.size < 0n || expected.size > BigInt(MAX_FILE_BYTES)) return limit('Metadata file bytes.');
    await this.#check(directories);
    const flags = constants.O_RDONLY | (process.platform === 'win32' ? 0 : (constants.O_NONBLOCK | (constants.O_NOFOLLOW ?? 0)));
    const handle = await fs.open(this.absolute(name), flags);
    try {
      const checkHandle = async () => {
        if (!sameStamp(expected, await handle.stat({bigint: true}))) return uncertain();
        await this.#check(directories);
        await this.#expect(name, expected);
        await this.#check(directories);
      };
      await checkHandle();
      const bytes = Buffer.alloc(Number(expected.size));
      for (let offset = 0; offset < bytes.length;) {
        const {bytesRead} = await handle.read(bytes, offset, bytes.length - offset, offset);
        if (!bytesRead) return uncertain();
        offset += bytesRead;
        if (offset < bytes.length) await checkHandle();
      }
      await checkHandle();
      return bytes;
    } finally { await handle.close(); }
  }

  async checkSurvey(observed: Survey): Promise<void> {
    const {root, harness, staging, lockFile, stateFile} = observed;
    if (!harness) return uncertain();
    const directories = [{name: '', stat: root}, {name: HARNESS, stat: harness}];
    await this.#checkUpgradeMarker(directories, await this.#names(directories, UPGRADE_MARKER));
    if (staging) directories.push({name: STAGING, stat: staging});
    else if (await this.stat(STAGING, true)) return uncertain();
    await this.#expect(STATE, stateFile);
    await this.#check(directories);
    await this.#expect(LOCK, lockFile);
    await this.#check(directories);
  }

  survey(expected?: SurveyOwner) {
    return this.#survey(expected);
  }

  /** Upgrade-specific observation of the exact stage; no other marker or Sync rule is relaxed. */
  surveyUpgrade(stage: BigIntStats, expected?: SurveyOwner) {
    return this.#survey(expected, stage);
  }

  async #survey(expected?: SurveyOwner, upgrade?: BigIntStats): Promise<{inspection: SyncInspection; observed?: Survey}> {
    let state: SyncState | null = null;
    try {
      const root = await this.stat('', true);
      if (!root || (expected && !sameIdentity(root, expected.rootStat))) return uncertain();
      const directories: Directory[] = [{name: '', stat: root}];
      const rootNames = await this.#names(directories);
      const harness = await this.#lookup(HARNESS, rootNames, true);
      if (expected?.harnessStat && (!harness || !sameIdentity(harness, expected.harnessStat))) return uncertain();
      await this.#check(directories);
      const observed: Survey = {root, harness, staging: null, stateFile: null, stateBytes: null, lockFile: null, lockBytes: null};
      if (!harness) return upgrade ? uncertain() : {inspection: inspection('clear', state), observed};

      directories.push({name: HARNESS, stat: harness});
      const names = await this.#names(directories);
      const upgradeStage = upgrade ? await this.#lookup(UPGRADE_STAGING, names, true) : null;
      if (upgrade) {
        if (!upgradeStage || !sameIdentity(upgrade, upgradeStage)) return uncertain();
      } else await this.#checkUpgradeMarker(directories, names);
      for (const spelling of names.keys()) {
        if (/^sync-state(?:\.|$)/.test(spelling) && spelling !== 'sync-state.yaml' && spelling !== 'sync-state.lock.yaml') {
          return uncertain();
        }
      }
      observed.stateFile = await this.#lookup(STATE, names, false);
      if (observed.stateFile) {
        observed.stateBytes = await this.#read(STATE, observed.stateFile, directories);
        state = validateSyncState(yaml(observed.stateBytes));
      }
      observed.lockFile = await this.#lookup(LOCK, names, false);
      const owned = expected?.lock;
      if (owned && (!observed.lockFile || !sameStamp(observed.lockFile, owned.stat))) return uncertain();
      const lockBytes = observed.lockFile ? await this.#read(LOCK, observed.lockFile, directories) : null;
      observed.lockBytes = lockBytes;
      const lock = lockBytes ? validateSyncLock(yaml(lockBytes)) : null;
      if (owned && (!lockBytes || !lockBytes.equals(owned.bytes))) {
        return uncertain();
      }
      if (lock && (!matchesIdentity(lock.root_identity, root) || (!owned && state && lock.transaction_id !== state.transaction_id))) {
        return uncertain();
      }

      const staging = await this.#lookup(STAGING, names, true);
      observed.staging = staging;
      if (staging) {
        const chain = [...directories, {name: STAGING, stat: staging}];
        const staged = await this.#names(chain);
        const manifest = await this.#lookup(PLAN, staged, false);
        if (upgrade && (manifest || staged.size)) return uncertain();
        if (manifest) {
          const bytes = await this.#read(PLAN, manifest, chain);
          const plan = validateRecoveryPlan(yaml(bytes));
          const priorHarness = plan.directories.find(directory => directory.path === HARNESS)?.before_identity;
          if (!matchesIdentity(plan.root_identity, root) || !priorHarness || !matchesIdentity(priorHarness, harness) ||
              (lock && plan.transaction_id !== lock.transaction_id) ||
              (state && (plan.transaction_id !== state.transaction_id || hashBytes(bytes) !== state.plan_hash))) {
            return {inspection: inspection('recovery_required', state, 'SYNC_PLAN_MISMATCH')};
          }
        }
        if (staged.size) return uncertain();
        await this.#check(chain);
      }
      await this.#expect(LOCK, observed.lockFile);
      await this.#expect(STATE, observed.stateFile);
      const repeatedStaging = await this.stat(STAGING, true);
      if (staging && repeatedStaging ? !sameStamp(staging, repeatedStaging) : staging !== repeatedStaging) return uncertain();
      if (upgradeStage) await this.#check([...directories, {name: UPGRADE_STAGING, stat: upgradeStage}]);
      else await this.#checkUpgradeMarker(directories, names);
      await this.#check(directories);
      if (state && state.phase !== 'completed') return uncertain();
      return {inspection: inspection(lock && !owned ? 'locked' : 'clear', state), observed};
    } catch (error) {
      const code = error instanceof InfrastructureError &&
        ['SYNC_LIMIT', 'YAML_LIMIT', 'INVALID_CONTRACT', 'INVALID_YAML', 'DUPLICATE_YAML_KEY',
          'UNSUPPORTED_SCHEMA_VERSION', 'NOT_PERSISTABLE', 'SCHEMA_ASSET_ERROR'].includes(error.code)
        ? error.code : 'RECOVERY_REQUIRED';
      return {inspection: inspection('recovery_required', state, code)};
    }
  }
}

export function guardUpgradeMarker(root: ProjectRoot): () => Promise<void> {
  // Direct readers already admit the root before this narrow fixed-path probe.
  if (!root || typeof root !== 'object' || types.isProxy(root)) return uncertain();
  const descriptor = Object.getOwnPropertyDescriptor(root, 'canonical');
  const canonical: unknown = descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : null;
  if (typeof canonical !== 'string' || Buffer.byteLength(canonical) > 4096 ||
      canonical.includes('\0') || !isAbsolute(canonical) || normalize(canonical) !== canonical) return uncertain();
  const observation = new Observation({canonical});
  return () => observation.assertUpgradeAbsent();
}

export function probeUpgradeStage(root: ProjectRoot) {
  return new Observation(captureRootInput(root)).upgradeStage();
}

function inspection(status: SyncInspection['status'], state: SyncState | null, code = 'RECOVERY_REQUIRED'): SyncInspection {
  const diagnostics = status === 'clear' ? [] : status === 'locked' ?
    [{code: 'SYNC_LOCKED', message: 'A sync lock is present.'}] :
    [{code, message: 'Sync metadata could not establish a readable state.'}];
  return {status, readable: status === 'clear', state, diagnostics};
}

export function assertClear(result: SyncInspection): void {
  if (result.status === 'locked') throw new InfrastructureError('SYNC_LOCKED', 'A sync lock is present.');
  if (!result.readable) return uncertain();
}

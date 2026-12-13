import { constants, type BigIntStats } from 'node:fs';
import * as fs from 'node:fs/promises';
import { join } from 'node:path';
import { MAX_FILE_BYTES } from '../infrastructure/filesystem';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { validPortableComponent, type ProjectRoot } from '../infrastructure/paths';
import { parseYaml } from '../infrastructure/yaml';
import { parseCanonicalBatches } from '../infrastructure/yaml-batches';
import { OperationBudget } from '../resources/budget';
import { candidateJournalEntries, isCandidatePolicy, type EffectivePolicy, type YamlArtifact } from '../resources/policy';
import { activeCandidateBudget } from '../resources/transaction-admission';
import { guardPrototypes, limit } from './intake';
import { localIdentity, missing, sameIdentity, sameStamp, uncertain } from './observation';
import { BOOTSTRAP_DIRECTORIES, HARNESS, LOCK, PLAN, STATE, STAGING, UPGRADE_MARKER, UPGRADE_STAGING, parentOf, recordLeaf } from './paths';
import type { SyncLock } from './index';

export const RECOVERY_LOCK = HARNESS + '/sync-state.recovery.lock.yaml';
export const NEXT = STAGING + '/state-next.yaml';
export const NEW = STAGING + '/new';
export const OLD = STAGING + '/old';
export const INDEX = HARNESS + '/index.yaml';
const INDEX_TEMP = HARNESS + '/index-next.yaml';
export const WITNESS = STAGING + '/witness';
export const PROBE = NEW + '/probe.bin';
export const PROBE_LINK = WITNESS + '/probe.bin';
export const slot = (index: number) => NEW + '/' + String(index).padStart(4, '0') + '.bin';
export const oldSlot = (index: number) => OLD + '/' + String(index).padStart(4, '0') + '.bin';
export const witnessSlot = (index: number) => WITNESS + '/' + String(index).padStart(4, '0') + '.bin';
const anchors = [LOCK, RECOVERY_LOCK, STATE, PLAN];
const fixedFiles = new Set([LOCK, RECOVERY_LOCK, PLAN, STATE, NEXT, INDEX]);
const slotName = (name: string) => /^\.harness\/sync-staging\/new\/[0-9]{4}\.bin$/.test(name);
const originalSlot = (name: string) => /^\.harness\/sync-staging\/old\/[0-9]{4}\.bin$/.test(name);
const witnessName = (name: string) => /^\.harness\/sync-staging\/witness\/[0-9]{4}\.bin$/.test(name);
function incrementalTarget(name: string): void { if (name !== INDEX) recordLeaf(name); }
const fixedDirectories = new Set([...BOOTSTRAP_DIRECTORIES, STAGING, NEW, OLD]);
const noFollow = process.platform === 'win32' ? 0 : (constants.O_NOFOLLOW ?? 0) | constants.O_NONBLOCK;
type Stamp = BigIntStats | null;
type Kind = 'directory' | 'file' | 'pair';
export const legacyTransactionDirectoryEntries = 2000;

export function decodeYaml(bytes: Buffer, artifact: YamlArtifact = 'transaction_metadata',
  budget = new OperationBudget('artifact.parse')): unknown {
  guardPrototypes();
  const text = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes);
  const codec = {artifact, budget};
  if (isCandidatePolicy(budget.policy)) {
    try {
      if (['inventory', 'snapshot', 'semantic_graph', 'structural_graph', 'knowledge_index'].includes(artifact)) {
        return parseCanonicalBatches(text, codec);
      }
      return parseYaml(text, codec);
    } catch (error) {
      if (bytes.length > MAX_FILE_BYTES || !(error instanceof InfrastructureError) || error.code !== 'INVALID_YAML') throw error;
      // Carried-forward v1 documents may use the pinned Legacy grammar.
      const legacy = new OperationBudget('artifact.parse');
      return parseYaml(text, {artifact, budget:budget.withPolicy('artifact.parse', legacy.policy)});
    }
  }
  return parseYaml(text, codec);
}

export function equalStamp(a: Stamp, b: Stamp): boolean {
  return a && b ? sameStamp(a, b) : a === b;
}

/** A single budget is shared by inspection and any ensuing operation. */
export class TransactionBudget {
  #account: OperationBudget;
  constructor(account = activeCandidateBudget() ?? new OperationBudget('transaction.io', undefined, 'unknown')) {
    this.#account = account;
  }
  get account(): OperationBudget { return this.#account; }
  enableV2(policy: EffectivePolicy): void {
    if (!isCandidatePolicy(policy)) return uncertain();
    this.#account = this.#account.withPolicy('transaction.io', policy);
  }
  action(): void {
    this.account.charge('work.transaction_actions', 1, 'SYNC_LIMIT', 'Sync limit exceeded. Transaction filesystem actions.');
  }
  visit(): void {
    this.account.charge('work.transaction_visits', 1, 'SYNC_LIMIT', 'Sync limit exceeded. Transaction directory visits.');
  }
  read(length: number): void {
    this.account.charge('work.transaction_read_bytes', length, 'SYNC_LIMIT', 'Sync limit exceeded. Transaction read bytes.');
  }
  hash(bytes: Buffer): string {
    this.account.charge('work.transaction_hash_bytes', bytes.length, 'SYNC_LIMIT', 'Sync limit exceeded. Transaction hash bytes.');
    return hashBytes(bytes);
  }
}

interface Fact {kind: Kind; stat: Stamp}

/**
 * Internal guarded filesystem for bootstrap. Only discovered paths can be
 * mutated. The orchestrator supplies the fixed layout or validated plan paths.
 */
export class TransactionFiles {
  readonly #facts = new Map<string, Fact>();
  readonly #names = new Map<string, Map<string, string>>();
  #managedEntries = 0;
  #v2 = false;
  constructor(readonly root: ProjectRoot, readonly budget: TransactionBudget, private readonly incremental = false) {}

  enableV2(): void {
    if (!isCandidatePolicy(this.budget.account.policy)) return uncertain();
    this.#v2 = true;
  }

  get imageLimit(): number { return this.#v2 ? this.budget.account.limit('storage.transaction_image.bytes') : MAX_FILE_BYTES; }
  get chunkLimit(): number { return this.#v2 ? 64 * 1024 : MAX_FILE_BYTES; }

  #imageLimit(name: string): number {
    return anchors.includes(name) || name === NEXT ? MAX_FILE_BYTES : this.imageLimit;
  }

  #slot(name: string): boolean {
    return slotName(name) || (this.incremental && (originalSlot(name) || witnessName(name) || [PROBE, PROBE_LINK].includes(name)));
  }

  #absolute(name: string): string {
    return name ? join(this.root.canonical, name) : this.root.canonical;
  }

  async #stat(name: string, kind: Kind): Promise<Stamp> {
    const absolute = this.#absolute(name);
    this.budget.action();
    let stat: BigIntStats;
    try { stat = await fs.lstat(absolute, {bigint: true}); }
    catch (error) { if (missing(error)) return null; throw error; }
    if (stat.isSymbolicLink() || (kind === 'directory' ? !stat.isDirectory() :
        !stat.isFile() || stat.nlink < 1n || stat.nlink > (kind === 'pair' ? 2n : 1n))) return uncertain();
    localIdentity(stat);
    this.budget.action();
    if (await fs.realpath(absolute) !== absolute) return uncertain();
    this.budget.action();
    if (!sameStamp(stat, await fs.lstat(absolute, {bigint: true}))) return uncertain();
    return stat;
  }

  has(name: string): boolean { return this.#facts.has(name); }
  fact(name: string): Stamp { return (this.#facts.get(name) ?? uncertain()).stat; }
  names(name: string): Map<string, string> { return this.#names.get(name) ?? uncertain(); }
  snapshot(): Map<string, Stamp> {
    return new Map([...this.#facts].map(([name, value]) => [name, value.stat]));
  }

  async #expect(name: string): Promise<void> {
    const fact = this.#facts.get(name) ?? uncertain();
    if (name && !this.fact(parentOf(name))) {
      if (fact.stat) return uncertain();
      return;
    }
    if (!equalStamp(fact.stat, await this.#stat(name, fact.kind))) return uncertain();
  }

  async #chain(name: string): Promise<void> {
    if (name) await this.#chain(parentOf(name));
    await this.#expect(name);
  }

  async guard(...names: string[]): Promise<void> {
    guardPrototypes();
    const directories = new Set(['', HARNESS, STAGING]);
    for (const name of names) {
      for (let parent = parentOf(name); parent; parent = parentOf(parent)) directories.add(parent);
    }
    for (const directory of [...directories].sort()) {
      if (this.has(directory)) await this.#expect(directory);
    }
    if (this.has(HARNESS) && this.fact(HARNESS)) {
      if (this.#names.get(HARNESS)?.has(UPGRADE_MARKER) || await this.#stat(UPGRADE_STAGING, 'directory')) return uncertain();
      await this.#chain(HARNESS);
    }
    for (const name of new Set([...anchors, ...names])) {
      if (this.has(name)) await this.#expect(name);
    }
  }

  async #list(name: string, initial: boolean): Promise<Map<string, string>> {
    await this.#chain(name);
    const found = new Map<string, string>();
    if (!this.fact(name)) return found;
    this.budget.action();
    const directory = await fs.opendir(this.#absolute(name), {encoding: 'buffer'} as unknown as Parameters<typeof fs.opendir>[1]);
    try {
      await this.#chain(name);
      for (;;) {
        this.budget.action();
        const entry = await directory.read();
        if (!entry) break;
        this.budget.visit();
        const directoryLimit = this.#v2 ? candidateJournalEntries + 32 : legacyTransactionDirectoryEntries;
        const aggregateLimit = this.#v2 ? 4 * directoryLimit : legacyTransactionDirectoryEntries;
        if (found.size >= directoryLimit || (name && initial && ++this.#managedEntries > aggregateLimit)) limit('Managed directory entries.');
        const raw: unknown = entry.name;
        if (!Buffer.isBuffer(raw)) return uncertain();
        const spelling = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(raw);
        const folded = spelling.toLowerCase();
        if (!validPortableComponent(spelling) || !Buffer.from(spelling).equals(raw) || found.has(folded)) return uncertain();
        found.set(folded, spelling);
      }
    } finally { await directory.close(); }
    await this.#chain(name);
    if (name === HARNESS && (found.has(UPGRADE_MARKER) || await this.#stat(UPGRADE_STAGING, 'directory'))) return uncertain();
    if (name === HARNESS) await this.#chain(name);
    return found;
  }

  async directory(name: string, expected?: BigIntStats): Promise<Map<string, string>> {
    if (name) await this.discover(name, 'directory');
    else {
      const current = await this.#stat('', 'directory');
      if (!current || (expected && !sameIdentity(expected, current))) return uncertain();
      this.#facts.set('', {kind: 'directory', stat: current});
    }
    const names = await this.#list(name, true);
    this.#names.set(name, names);
    return names;
  }

  async discover(name: string, kind: Kind = 'file'): Promise<Stamp> {
    if (kind === 'directory') {
      if (!fixedDirectories.has(name) && !(this.incremental && name === WITNESS)) return uncertain();
    } else if (!fixedFiles.has(name) && !this.#slot(name)) {
      recordLeaf(name);
    }
    return this.#discover(name, kind);
  }

  async #discover(name: string, kind: Kind): Promise<Stamp> {
    const parent = parentOf(name);
    const names = this.#names.get(parent) ?? uncertain();
    const leaf = name.slice(parent ? parent.length + 1 : 0);
    const listed = names.get(leaf.toLowerCase());
    if (listed !== undefined && listed !== leaf) return uncertain();
    await this.#chain(parent);
    const stat = this.fact(parent) ? await this.#stat(name, kind) : null;
    if (Boolean(stat) !== (listed !== undefined)) return uncertain();
    await this.#chain(parent);
    this.#facts.set(name, {kind, stat});
    return stat;
  }

  async verify(): Promise<void> {
    for (const [directory, expected] of this.#names) {
      const names = await this.#list(directory, false);
      if (names.size !== expected.size) return uncertain();
      for (const [folded, name] of names) if (expected.get(folded) !== name) return uncertain();
    }
    for (const name of this.#facts.keys()) await this.#expect(name);
    await this.guard();
  }

  async read(name: string): Promise<Buffer> {
    const expected = this.fact(name) ?? uncertain();
    if (expected.size < 0n || expected.size > BigInt(this.#imageLimit(name))) {
      if (this.#v2 && this.#imageLimit(name) === this.imageLimit && expected.size >= 0n) {
        const exact = expected.size <= BigInt(Number.MAX_SAFE_INTEGER);
        this.budget.account.check('storage.transaction_image.bytes', exact ? Number(expected.size) : Number.MAX_SAFE_INTEGER,
          exact ? 'exact' : 'lower_bound', 'SYNC_LIMIT', 'Transaction file bytes.');
      }
      return limit('Transaction file bytes.');
    }
    this.budget.read(Number(expected.size));
    await this.guard(name);
    this.budget.action();
    const handle = await fs.open(this.#absolute(name), constants.O_RDONLY | noFollow);
    let bytes: Buffer;
    try {
      const check = async () => {
        this.budget.action();
        if (!sameStamp(expected, await handle.stat({bigint: true}))) return uncertain();
        await this.guard(name);
        await this.#chain(parentOf(name));
      };
      await check();
      bytes = Buffer.alloc(Number(expected.size));
      for (let at = 0; at < bytes.length;) {
        this.budget.action();
        const {bytesRead} = await handle.read(bytes, at, Math.min(this.chunkLimit, bytes.length - at), at);
        if (!bytesRead) return uncertain();
        at += bytesRead;
        if (at < bytes.length) await check();
      }
      await check();
    } finally { await handle.close(); }
    await this.guard(name);
    return bytes;
  }

  async #parentChanged(name: string, present: boolean): Promise<void> {
    const parent = parentOf(name);
    const before = this.fact(parent) ?? uncertain();
    const current = await this.#stat(parent, 'directory');
    if (!current || !sameIdentity(before, current)) return uncertain();
    this.#facts.set(parent, {kind: 'directory', stat: current});
    const names = this.#names.get(parent) ?? uncertain();
    const leaf = name.slice(parent ? parent.length + 1 : 0);
    if (present) names.set(leaf.toLowerCase(), leaf);
    else names.delete(leaf.toLowerCase());
  }

  async flushDirectory(name: string): Promise<void> {
    if (process.platform === 'win32') return;
    await this.#chain(name);
    this.budget.action();
    try {
      const handle = await fs.open(this.#absolute(name), constants.O_RDONLY | constants.O_DIRECTORY | noFollow);
      try {
        const expected = this.fact(name) ?? uncertain();
        if (!sameStamp(expected, await handle.stat({bigint: true}))) return uncertain();
        await this.#chain(name);
        await handle.sync();
      } finally { await handle.close(); }
    } catch (error) {
      if (!['EINVAL', 'ENOSYS', 'ENOTSUP', 'EOPNOTSUPP'].includes((error as NodeJS.ErrnoException)?.code ?? '')) throw error;
    }
    await this.#chain(name);
  }

  async mkdir(name: string): Promise<void> {
    if (name === HARNESS || (!this.incremental && name === OLD) ||
        (!fixedDirectories.has(name) && !(this.incremental && name === WITNESS))) return uncertain();
    if (this.fact(name) || !this.fact(parentOf(name))) return uncertain();
    await this.guard(name);
    this.budget.action();
    await fs.mkdir(this.#absolute(name), {mode: 0o700});
    await this.#parentChanged(name, true);
    const created = await this.#stat(name, 'directory') ?? uncertain();
    this.#facts.set(name, {kind: 'directory', stat: created});
    this.#names.set(name, new Map());
    await this.guard(name);
    await this.flushDirectory(parentOf(name));
  }

  async create(name: string, bytes: Buffer, kind: Kind = 'file'): Promise<void> {
    if (![PLAN, NEXT, RECOVERY_LOCK].includes(name) && !slotName(name) &&
        !(this.incremental && (name === PROBE || originalSlot(name)))) return uncertain();
    return this.#create(name,bytes,kind);
  }

  async #create(name: string, bytes: Buffer, kind: Kind): Promise<void> {
    if (bytes.length > this.#imageLimit(name)) return limit('Transaction file bytes.');
    if (this.fact(name) || !this.fact(parentOf(name))) return uncertain();
    await this.guard(name);
    this.budget.action();
    const handle = await fs.open(this.#absolute(name), 'wx', 0o600);
    try {
      const opened = await handle.stat({bigint: true});
      if (opened.size !== 0n || opened.nlink !== 1n) return uncertain();
      await this.#parentChanged(name, true);
      this.#facts.set(name, {kind, stat: opened});
      await this.guard(name);
      if (!this.#v2) await handle.writeFile(bytes);
      else for (let offset = 0; offset < bytes.length;) {
        this.budget.action();
        const {bytesWritten} = await handle.write(bytes, offset, Math.min(this.chunkLimit, bytes.length - offset), offset);
        if (!bytesWritten) return uncertain();
        offset += bytesWritten;
      }
      await handle.sync();
      const written = await handle.stat({bigint: true});
      if (!sameIdentity(opened, written) || written.nlink !== 1n || written.size !== BigInt(bytes.length)) return uncertain();
      this.#facts.set(name, {kind, stat: written});
      await this.guard(name);
    } finally { await handle.close(); }
    if (!(await this.read(name)).equals(bytes)) return uncertain();
    await this.flushDirectory(parentOf(name));
  }

  async derivedIndexTempAbsent(): Promise<boolean> {
    return !(await this.#discover(INDEX_TEMP,'file'));
  }

  async publishDerivedIndex(lock: SyncLock, bytes: Buffer, verifyInputs: () => Promise<void>): Promise<void> {
    const {readIncrementalLease}: typeof import('./index') = require('./index');
    const {checkLock}: typeof import('./journal') = require('./journal');
    const lease = readIncrementalLease(lock);
    if (!sameIdentity(this.fact('') ?? uncertain(),lease.rootStat) ||
        !sameIdentity(this.fact(HARNESS) ?? uncertain(),lease.harnessStat)) return uncertain();
    await checkLock(this,lease);
    if (!this.has(INDEX_TEMP) || this.fact(INDEX_TEMP)) return uncertain();
    const prior = this.fact(INDEX);
    let created = false;
    try {
      await this.#create(INDEX_TEMP,bytes,'file');
      created = true;
      const source = this.fact(INDEX_TEMP) ?? uncertain();
      if (source.dev !== this.fact(HARNESS)?.dev || (prior && prior.dev !== source.dev)) return uncertain();
      await verifyInputs();
      if (!(await this.read(INDEX_TEMP)).equals(bytes)) return uncertain();
      await checkLock(this,lease);
      await this.guard(INDEX_TEMP,INDEX);
      this.budget.action();
      if (prior) {
        await fs.rename(this.#absolute(INDEX_TEMP),this.#absolute(INDEX));
        await this.#parentChanged(INDEX_TEMP,false);
        this.#facts.set(INDEX_TEMP,{kind:'file',stat:null});
      } else {
        await fs.link(this.#absolute(INDEX_TEMP),this.#absolute(INDEX));
      }
      await this.#parentChanged(INDEX,true);
      const target = await this.#stat(INDEX,prior ? 'file' : 'pair');
      if (!target || !sameIdentity(source,target) || target.size !== source.size ||
          target.mtimeNs !== source.mtimeNs || target.nlink !== (prior ? 1n : 2n)) return uncertain();
      this.#facts.set(INDEX,{kind:prior ? 'file' : 'pair',stat:target});
      if (!prior) {
        const alias = await this.#stat(INDEX_TEMP,'pair');
        if (!alias || !sameStamp(alias,target)) return uncertain();
        this.#facts.set(INDEX_TEMP,{kind:'pair',stat:alias});
        if (!(await this.read(INDEX_TEMP)).equals(bytes)) return uncertain();
        await checkLock(this,lease);
        await this.guard(INDEX_TEMP,INDEX);
        this.budget.action();
        await fs.unlink(this.#absolute(INDEX_TEMP));
        await this.#parentChanged(INDEX_TEMP,false);
        this.#facts.set(INDEX_TEMP,{kind:'file',stat:null});
        const final = await this.#stat(INDEX,'file');
        if (!final || !sameIdentity(source,final) || final.mtimeNs !== source.mtimeNs ||
            final.size !== source.size) return uncertain();
        this.#facts.set(INDEX,{kind:'file',stat:final});
      }
      await this.flushDirectory(HARNESS);
      if (!(await this.read(INDEX)).equals(bytes)) return uncertain();
      await checkLock(this,lease);
    } catch (error) {
      // Remove only a complete, still-owned single-link temp with the original inputs intact.
      if (created && this.fact(INDEX_TEMP)?.nlink === 1n) {
        await verifyInputs();
        if (!(await this.read(INDEX_TEMP)).equals(bytes)) return uncertain();
        await checkLock(this,lease);
        await this.guard(INDEX_TEMP,INDEX);
        this.budget.action();
        await fs.unlink(this.#absolute(INDEX_TEMP));
        await this.#parentChanged(INDEX_TEMP,false);
        this.#facts.set(INDEX_TEMP,{kind:'file',stat:null});
        await this.flushDirectory(HARNESS);
      }
      throw error;
    }
  }

  async link(from: string, to: string): Promise<void> {
    if (this.incremental && from === PROBE && to === PROBE_LINK) {
      // Same-device capability probe confined to staging.
    } else if (this.incremental && witnessName(to)) incrementalTarget(from);
    else if (this.incremental && originalSlot(from)) incrementalTarget(to);
    else if (slotName(from)) recordLeaf(to);
    else if (from !== NEXT || to !== STATE) return uncertain();
    const source = this.fact(from);
    if (!source || source.nlink !== 1n || this.fact(to) || this.fact(parentOf(to))?.dev !== source.dev) return uncertain();
    await this.guard(from, to);
    this.budget.action();
    await fs.link(this.#absolute(from), this.#absolute(to));
    await this.#parentChanged(to, true);
    const target = await this.#stat(to, 'pair');
    const linked = await this.#stat(from, 'pair');
    if (!target || !linked || !sameIdentity(source, target) || !sameStamp(target, linked) || linked.nlink !== 2n ||
        linked.size !== source.size || linked.mtimeNs !== source.mtimeNs) return uncertain();
    this.#facts.set(from, {kind: 'pair', stat: linked});
    this.#facts.set(to, {kind: 'pair', stat: target});
    await this.guard(from, to);
    await this.flushDirectory(parentOf(to));
  }

  async replaceState(): Promise<void> {
    const source = this.fact(NEXT);
    const old = this.fact(STATE);
    if (!source || source.nlink !== 1n || !old || old.nlink !== 1n || source.dev !== old.dev) return uncertain();
    await this.guard(NEXT, STATE);
    this.budget.action();
    await fs.rename(this.#absolute(NEXT), this.#absolute(STATE));
    await this.#parentChanged(NEXT, false);
    await this.#parentChanged(STATE, true);
    const next = await this.#stat(STATE, 'file');
    if (!next || !sameIdentity(source, next) || next.size !== source.size || next.mtimeNs !== source.mtimeNs) return uncertain();
    this.#facts.set(NEXT, {kind: 'pair', stat: null});
    this.#facts.set(STATE, {kind: 'file', stat: next});
    await this.guard(NEXT, STATE);
    await this.flushDirectory(HARNESS);
    await this.flushDirectory(STAGING);
  }

  async remove(name: string, partner?: string): Promise<void> {
    if (this.#slot(name)) {
      if (partner && !(this.incremental && name === PROBE_LINK && partner === PROBE)) {
        if (this.incremental) incrementalTarget(partner);
        else recordLeaf(partner);
      }
    } else if (name === NEXT) {
      if (partner && partner !== STATE) return uncertain();
    } else if (![PLAN, STATE, LOCK, RECOVERY_LOCK].includes(name)) {
      if (this.incremental) incrementalTarget(name);
      else recordLeaf(name);
      if (!partner || !(slotName(partner) || (this.incremental && witnessName(partner)))) return uncertain();
    } else if (partner) return uncertain();
    const before = this.fact(name) ?? uncertain();
    const paired = partner ? this.fact(partner) ?? uncertain() : null;
    if (paired ? before.nlink !== 2n || !sameStamp(before, paired) : before.nlink !== 1n) return uncertain();
    await this.guard(name, ...(partner ? [partner] : []));
    this.budget.action();
    await fs.unlink(this.#absolute(name));
    await this.#parentChanged(name, false);
    this.#facts.get(name)!.stat = null;
    if (partner && paired) {
      const retained = await this.#stat(partner, 'file');
      if (!retained || !sameIdentity(retained, paired) || retained.size !== paired.size ||
          retained.mtimeNs !== paired.mtimeNs) return uncertain();
      this.#facts.set(partner, {kind: 'file', stat: retained});
    }
    await this.guard(name, ...(partner ? [partner] : []));
    await this.flushDirectory(parentOf(name));
  }

  async rmdir(name: string): Promise<void> {
    if ((![STAGING, NEW, OLD].includes(name) && !(this.incremental && name === WITNESS)) ||
        !this.fact(name) || (await this.#list(name, false)).size) return uncertain();
    await this.guard(name);
    this.budget.action();
    await fs.rmdir(this.#absolute(name));
    await this.#parentChanged(name, false);
    this.#facts.get(name)!.stat = null;
    await this.guard(name);
    await this.flushDirectory(parentOf(name));
  }
}

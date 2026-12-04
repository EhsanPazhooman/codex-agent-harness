import { randomBytes } from 'node:crypto';
import { constants, type BigIntStats } from 'node:fs';
import * as fs from 'node:fs/promises';
import { join } from 'node:path';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { sameIdentity, sameStamp } from '../sync/observation';
import { CATALOG, MANIFEST_PATH } from './catalog';
import { decodeUtf8, type InstallerFacts, ObservationBudget } from './observation';

export const STAGE_PREFIX = '.harness-install-';
const leaf = (name: string) => name.slice(name.lastIndexOf('/') + 1);
const parent = (name: string) => name.slice(0, Math.max(0, name.lastIndexOf('/')));
const destinations = new Set([MANIFEST_PATH, ...CATALOG.filter(asset => asset.group === 'core').map(asset => asset.path)]);
const directories = new Set<string>();
for (const name of destinations) {
  for (let path = parent(name); path; path = parent(path)) directories.add(path);
}
const noFollow = process.platform === 'win32' ? 0 : (constants.O_NOFOLLOW ?? 0) | constants.O_NONBLOCK;
export function changed(): never {
  throw new InfrastructureError('INSTALL_OBSERVATION_CHANGED', 'Installation observations changed. Review a fresh preview.');
}
export function remnants(facts: InstallerFacts): boolean {
  return [...(facts.listings.get('')?.keys() ?? [])].some(name => name.startsWith(STAGE_PREFIX));
}

interface Created { name: string; identity: BigIntStats; hash?: string; expected?: Buffer; }

/** Private create-only publication journal. No journal entry can come from the caller or manifest. */
export class Publication {
  readonly #directories: Created[] = [];
  readonly #files = new Map<string, Created>();
  readonly #stage = STAGE_PREFIX + randomBytes(16).toString('hex');
  readonly #cleanupBudget = new ObservationBudget(4);
  #uncertain = false;
  committed = false;

  constructor(private readonly root: string, private readonly facts: InstallerFacts,
    private readonly budget: ObservationBudget, private readonly gate: () => Promise<void>,
    private readonly verifyPackage: () => Promise<void>) {}

  #absolute(name: string): string {
    const path = name ? join(this.root, name) : this.root;
    if (Buffer.byteLength(path) > 4096) return changed();
    return path;
  }

  async #stat(name: string, directory: boolean, links = 1n): Promise<BigIntStats> {
    const path = this.#absolute(name);
    const stat = await fs.lstat(path, {bigint: true});
    if (stat.ino <= 0n || stat.isSymbolicLink() ||
        (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== links) ||
        await fs.realpath(path) !== path || !sameStamp(stat, await fs.lstat(path, {bigint: true}))) return changed();
    return stat;
  }

  async #parents(name: string): Promise<void> {
    const path = parent(name);
    if (path) await this.#parents(path);
    const expected = this.facts.stamps.get(path);
    if (!expected || !sameIdentity(expected, await this.#stat(path, true))) return changed();
  }

  async #listing(name: string, budget = this.budget): Promise<Map<string, string | null>> {
    const names = new Map<string, string | null>();
    let count = 0;
    const absolute = this.#absolute(name);
    const dir = await fs.opendir(absolute, {encoding: 'buffer'} as unknown as Parameters<typeof fs.opendir>[1]);
    try {
      for (;;) {
        const entry = await dir.read();
        if (!entry) break;
        budget.visit();
        if (++count > 8192) return changed();
        const raw: unknown = entry.name;
        if (!Buffer.isBuffer(raw)) return changed();
        const spelling = decodeUtf8(raw);
        const key = spelling.toLowerCase();
        names.set(key, names.has(key) ? null : spelling);
      }
    } finally { await dir.close(); }
    return names;
  }

  async #checkListing(name: string, expected: Map<string, string | null>, budget = this.budget): Promise<void> {
    const found = await this.#listing(name, budget);
    if (found.size !== expected.size || [...expected].some(([key, value]) => found.get(key) !== value)) return changed();
  }

  async verify(): Promise<void> {
    await this.gate();
    await this.verifyPackage();
    // Ancestors are checked before their descendants. Directory listings catch
    // case aliases and changes beyond the fixed destination leaves.
    for (const [name, expected] of this.facts.stamps) {
      const directory = expected.isDirectory();
      await this.#parents(name);
      if (!sameStamp(expected, await this.#stat(name, directory))) return changed();
      const listing = this.facts.listings.get(name);
      if (listing) await this.#checkListing(name, listing);
      if (!sameStamp(expected, await this.#stat(name, directory))) return changed();
    }
  }

  async #absent(name: string): Promise<void> {
    const listing = this.facts.listings.get(parent(name));
    if (!listing || listing.has(leaf(name).toLowerCase())) return changed();
    try { await fs.lstat(this.#absolute(name)); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error; }
    return changed();
  }

  async #refreshParent(name: string, adding: boolean): Promise<void> {
    const path = parent(name);
    const listing = this.facts.listings.get(path)!;
    const key = leaf(name).toLowerCase();
    if (adding) listing.set(key, leaf(name));
    else listing.delete(key);
    const stat = await this.#stat(path, true);
    if (!sameIdentity(this.facts.stamps.get(path)!, stat)) return changed();
    await this.#checkListing(path, listing);
    if (!sameStamp(stat, await this.#stat(path, true))) return changed();
    this.facts.stamps.set(path, stat);
  }

  async #mkdir(name: string): Promise<void> {
    if (name !== this.#stage && !directories.has(name)) return changed();
    await this.verify();
    await this.#absent(name);
    await fs.mkdir(this.#absolute(name), {mode: 0o700});
    const identity = await this.#stat(name, true).catch(error => { this.#uncertain = true; throw error; });
    this.#directories.push({name, identity});
    this.facts.stamps.set(name, identity);
    this.facts.listings.set(name, new Map());
    await this.#checkListing(name, new Map());
    await this.#refreshParent(name, true);
  }

  async #proof(file: Created, links: bigint, budget: ObservationBudget): Promise<BigIntStats> {
    await this.#parents(file.name);
    const before = await this.#stat(file.name, false, links);
    if (!sameIdentity(file.identity, before) || before.size > 1048576n) return changed();
    const handle = await fs.open(this.#absolute(file.name), constants.O_RDONLY | noFollow);
    try {
      if (!sameStamp(before, await handle.stat({bigint: true}))) return changed();
      const length = Number(before.size);
      budget.reserve(length);
      const bytes = Buffer.alloc(length);
      for (let offset = 0; offset < length;) {
        budget.read();
        const {bytesRead} = await handle.read(bytes, offset, length - offset, offset);
        if (!bytesRead) return changed();
        offset += bytesRead;
      }
      if (!sameStamp(before, await handle.stat({bigint: true})) ||
          !sameStamp(before, await this.#stat(file.name, false, links)) ||
          (file.hash !== undefined ? file.hash !== hashBytes(bytes) :
            !file.expected || !bytes.equals(file.expected.subarray(0, length)))) return changed();
      await this.#parents(file.name);
      return before;
    } finally { await handle.close(); }
  }

  async #stageFile(name: string, bytes: Buffer, index: number): Promise<Created> {
    const slot = this.#stage + '/' + index + '.bin';
    await this.verify();
    await this.#absent(slot);
    const handle = await fs.open(this.#absolute(slot), 'wx', 0o600);
    let file: Created;
    try {
      const identity = await handle.stat({bigint: true}).catch(error => { this.#uncertain = true; throw error; });
      file = {name: slot, identity, expected: bytes};
      this.#files.set(slot, file);
      if (identity.size !== 0n || identity.nlink !== 1n ||
          !sameStamp(identity, await this.#stat(slot, false))) return changed();
      await handle.writeFile(bytes);
      await handle.sync();
      file.hash = hashBytes(bytes);
    } finally { await handle.close(); }
    this.facts.stamps.set(slot, await this.#proof(file, 1n, this.budget));
    await this.#refreshParent(slot, true);
    if (!destinations.has(name)) return changed();
    return file;
  }

  async #publish(name: string, file: Created): Promise<void> {
    await this.verify();
    await this.#absent(name);
    const expected = await this.#proof(file, 1n, this.budget);
    if (this.facts.stamps.get(parent(name))?.dev !== expected.dev) {
      throw new InfrastructureError('INSTALL_PUBLICATION_UNSUPPORTED', 'Create-only publication requires same-device hardlinks.');
    }
    try { await fs.link(this.#absolute(file.name), this.#absolute(name)); }
    catch (error) {
      try {
        await this.#parents(name);
        const found = await fs.lstat(this.#absolute(name), {bigint: true});
        if (sameIdentity(file.identity, found)) {
          this.#files.set(name, {...file, name});
          if (name === MANIFEST_PATH) this.committed = true;
        }
      } catch (inspection) {
        if ((inspection as NodeJS.ErrnoException).code !== 'ENOENT') {
          this.#uncertain = true;
          if (name === MANIFEST_PATH) this.committed = true;
        }
      }
      if (['ENOTSUP', 'EOPNOTSUPP', 'EXDEV', 'ENOSYS', 'EPERM', 'EMLINK'].includes((error as NodeJS.ErrnoException).code ?? '')) {
        throw new InfrastructureError('INSTALL_PUBLICATION_UNSUPPORTED', 'Create-only hardlink publication is unavailable.');
      }
      throw error;
    }
    // From this point onward a manifest may be visible to observers.
    if (name === MANIFEST_PATH) this.committed = true;
    const installed = {...file, name};
    this.#files.set(name, installed);
    await this.#proof(installed, 2n, this.budget);
    await this.#proof(file, 2n, this.budget);
    await fs.unlink(this.#absolute(file.name));
    this.#files.delete(file.name);
    this.facts.stamps.delete(file.name);
    this.facts.stamps.set(name, await this.#proof(installed, 1n, this.budget));
    await this.#refreshParent(file.name, false);
    await this.#refreshParent(name, true);
  }

  async apply(candidates: ReadonlyMap<string, Buffer>): Promise<void> {
    if ([...candidates.keys()].at(-1) !== MANIFEST_PATH ||
        [...candidates.keys()].some(name => !destinations.has(name))) return changed();
    await this.#mkdir(this.#stage);
    const staged = new Map<string, Created>();
    for (const [name, bytes] of candidates) staged.set(name, await this.#stageFile(name, bytes, staged.size));
    for (const [name, file] of staged) {
      const absent: string[] = [];
      for (let path = parent(name); path && !this.facts.stamps.has(path); path = parent(path)) absent.unshift(path);
      for (const path of absent) await this.#mkdir(path);
      await this.#publish(name, file);
    }
    await this.verify();
    await fs.rmdir(this.#absolute(this.#stage));
    this.facts.stamps.delete(this.#stage);
    this.facts.listings.delete(this.#stage);
    await this.#refreshParent(this.#stage, false);
    await this.verify();
    for (const file of this.#files.values()) await this.#proof(file, 1n, this.budget);
    await this.verify();
  }

  async rollback(): Promise<boolean> {
    let safe = !this.#uncertain;
    try { await this.gate(); } catch { return false; }
    for (const file of [...this.#files.values()].reverse()) {
      try {
        const paired = [...this.#files.values()].find(other => other !== file && sameIdentity(other.identity, file.identity));
        if (paired) await this.#proof(paired, 2n, this.#cleanupBudget);
        await this.#proof(file, paired ? 2n : 1n, this.#cleanupBudget);
        await fs.unlink(this.#absolute(file.name));
        this.#files.delete(file.name);
      } catch { safe = false; }
    }
    for (const {name, identity} of [...this.#directories].reverse()) {
      try {
        await this.#parents(name);
        if (!sameIdentity(identity, await this.#stat(name, true))) return changed();
        if ((await this.#listing(name, this.#cleanupBudget)).size) return changed();
        await fs.rmdir(this.#absolute(name));
      } catch { safe = false; }
    }
    try { await this.gate(); } catch { safe = false; }
    return safe;
  }
}

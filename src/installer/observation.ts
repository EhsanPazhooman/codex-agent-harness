import { constants, type BigIntStats } from 'node:fs';
import * as fs from 'node:fs/promises';
import { isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { InfrastructureError } from '../infrastructure/errors';
import { MAX_FILE_BYTES } from '../infrastructure/filesystem';
import { isContained, resolveProjectRoot, validPortableComponent, type ProjectRoot } from '../infrastructure/paths';
import { sameStamp } from '../sync/observation';
import { CATALOG, MANIFEST_PATH, MARKERS, PACKAGE_DIRECTORY } from './catalog';

const MAX_PATH_BYTES = 4096;
const MAX_DIRECTORY_ENTRIES = 8192;
const MAX_VISITS = 32768;
const MAX_BYTES = 10 * MAX_FILE_BYTES;
const MAX_READS = 8192;
const CHUNK_BYTES = 16 * 1024;
const targetPaths = new Map<string, boolean>([
  ...CATALOG.map(({path}) => [path, false] as const),
  [MANIFEST_PATH, false],
  ...MARKERS.map(({path, directory}) => [path, directory] as const),
]);
const packagePaths = new Map<string, boolean>([['package.json', false]]);
for (const {source} of CATALOG) if (source) packagePaths.set(source, false);

function unsafe(): never {
  throw new InfrastructureError('UNSAFE_INSTALL_PATH', 'Installation path is unsafe or its observation is uncertain.');
}

function limit(): never {
  throw new InfrastructureError('INSTALL_OBSERVATION_LIMIT', 'Installation observation exceeded its work limit.');
}

export class ObservationBudget {
  #visits = 0;
  #bytes = 0;
  #reads = 0;
  constructor(private readonly multiplier = 1) {}
  visit(): void { if (++this.#visits > MAX_VISITS * this.multiplier) limit(); }
  reserve(bytes: number): void { if ((this.#bytes += bytes) > MAX_BYTES * this.multiplier) limit(); }
  read(): void { if (++this.#reads > MAX_READS * this.multiplier) limit(); }
}

export function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes);
}

function checkedAbsolute(input: string): string {
  if (typeof input !== 'string' || input.length > MAX_PATH_BYTES ||
      Buffer.byteLength(input) > MAX_PATH_BYTES || !isAbsolute(input)) return unsafe();
  const {root} = parse(input);
  if (input === root || resolve(input) !== input ||
      (process.platform === 'win32' && !/^[a-z]:\\$/i.test(root)) ||
      !input.slice(root.length).split(sep).every(part => validPortableComponent(part))) return unsafe();
  return input;
}

export async function resolveInstallerRoot(input: string): Promise<ProjectRoot> {
  try {
    const absolute = checkedAbsolute(input);
    const initial = await stamp(absolute, true);
    const root = await resolveProjectRoot(absolute);
    if (root.canonical !== absolute || isContained(await fs.realpath(PACKAGE_DIRECTORY), absolute) ||
        !sameStamp(initial, await stamp(absolute, true))) return unsafe();
    return root;
  } catch { return unsafe(); }
}

async function stamp(absolute: string, directory: boolean): Promise<BigIntStats> {
  const before = await fs.lstat(absolute, {bigint: true});
  if (before.isSymbolicLink() || before.ino <= 0n ||
      (directory ? !before.isDirectory() : !before.isFile() || before.nlink !== 1n) ||
      await fs.realpath(absolute) !== absolute) return unsafe();
  const after = await fs.lstat(absolute, {bigint: true});
  if (!sameStamp(before, after)) return unsafe();
  return after;
}

type Fact = {absolute: string; directory: boolean; stat: BigIntStats};
export interface InstallerFacts {
  readonly stamps: Map<string, BigIntStats>;
  readonly listings: Map<string, Map<string, string | null>>;
}
type Locate = {
  fact: Fact | null; parents: readonly Fact[]; missingParents: readonly string[]; absent?: string;
};

async function check(fact: Fact): Promise<void> {
  if (!sameStamp(fact.stat, await stamp(fact.absolute, fact.directory))) return unsafe();
}

async function checkParents(parents: readonly Fact[]): Promise<void> {
  for (const fact of parents) await check(fact);
}

async function expectAbsent(absolute: string): Promise<void> {
  try { await fs.lstat(absolute); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error; }
  return unsafe();
}

/** Private fixed-path reader. Each cached listing is tied to a checked directory stamp. */
export class InstallerObserver {
  readonly #listings = new Map<string, {stat: BigIntStats; names: Map<string, string | null>}>();
  readonly #observations: Locate[] = [];
  readonly #root: Promise<Fact>;
  readonly #allowed: ReadonlyMap<string, boolean>;

  constructor(private readonly root: ProjectRoot, domain: 'package' | 'target', private readonly budget: ObservationBudget) {
    this.#allowed = domain === 'package' ? packagePaths : targetPaths;
    this.#root = this.#captureRoot();
  }

  async #captureRoot(): Promise<Fact> {
    try {
      const absolute = checkedAbsolute(this.root.canonical);
      return {absolute, directory: true, stat: await stamp(absolute, true)};
    } catch { return unsafe(); }
  }

  async #names(parents: readonly Fact[]): Promise<Map<string, string | null>> {
    await checkParents(parents);
    const {absolute, stat} = parents[parents.length - 1];
    const cached = this.#listings.get(absolute);
    if (cached) {
      if (!sameStamp(cached.stat, stat)) return unsafe();
      return cached.names;
    }
    const names = new Map<string, string | null>();
    let entries = 0;
    const dir = await fs.opendir(absolute, {encoding: 'buffer'} as unknown as Parameters<typeof fs.opendir>[1]);
    try {
      await checkParents(parents);
      for (;;) {
        const entry = await dir.read();
        if (!entry) break;
        this.budget.visit();
        if (++entries > MAX_DIRECTORY_ENTRIES) return limit();
        const bytes: unknown = entry.name;
        if (!Buffer.isBuffer(bytes)) return unsafe();
        const name = decodeUtf8(bytes);
        const folded = name.toLowerCase();
        names.set(folded, names.has(folded) ? null : name);
      }
    } finally { await dir.close(); }
    await checkParents(parents);
    this.#listings.set(absolute, {stat, names});
    return names;
  }

  async #locate(path: string): Promise<Locate> {
    const leafDirectory = this.#allowed.get(path);
    if (leafDirectory === undefined) return unsafe();
    const parts = path.split('/');
    const parents = [await this.#root];
    for (const [index, part] of parts.entries()) {
      const names = await this.#names(parents);
      const absolute = join(parents[parents.length - 1].absolute, part);
      if (Buffer.byteLength(absolute) > MAX_PATH_BYTES) return limit();
      const match = names.get(part.toLowerCase());
      const leaf = index === parts.length - 1;
      if (match === undefined) {
        await expectAbsent(absolute);
        await checkParents(parents);
        const missingParents = parts.slice(index, -1).map((_, i) => parts.slice(0, index + i + 1).join('/'));
        return {fact: null, parents, missingParents, absent: absolute};
      }
      if (match !== part) return unsafe();
      const directory = !leaf || leafDirectory;
      const fact = {absolute, directory, stat: await stamp(absolute, directory)};
      await checkParents(parents);
      if (leaf) return {fact, parents, missingParents: []};
      parents.push(fact);
    }
    return unsafe();
  }

  async observe(path: string, readBytes: boolean): Promise<{
    present: boolean; bytes: Buffer | null; missingParents: readonly string[];
  }> {
    try {
      const located = await this.#locate(path);
      this.#observations.push(located);
      const {fact, missingParents} = located;
      const bytes = fact && readBytes ? await this.#readTwice(fact, located.parents) : null;
      return {present: !!fact, bytes, missingParents};
    } catch (error) {
      if (error instanceof InfrastructureError) throw error;
      return unsafe();
    }
  }

  async #readTwice(fact: Fact, parents: readonly Fact[]): Promise<Buffer> {
    if (fact.directory) return unsafe();
    if (fact.stat.size < 0n || fact.stat.size > BigInt(MAX_FILE_BYTES)) return limit();
    const size = Number(fact.stat.size);
    this.budget.reserve(2 * size);
    await checkParents(parents);
    await check(fact);
    const flags = constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NONBLOCK | (constants.O_NOFOLLOW ?? 0));
    const handle = await fs.open(fact.absolute, flags);
    try {
      const verify = async () => {
        await checkParents(parents);
        if (!sameStamp(fact.stat, await handle.stat({bigint: true}))) return unsafe();
        await check(fact);
        await checkParents(parents);
      };
      const read = async () => {
        const chunks: Buffer[] = [];
        await verify();
        for (let offset = 0; offset < size;) {
          this.budget.read();
          const chunk = Buffer.alloc(CHUNK_BYTES);
          const {bytesRead} = await handle.read(chunk, 0, Math.min(size - offset, CHUNK_BYTES), offset);
          if (!bytesRead) return unsafe();
          chunks.push(chunk.subarray(0, bytesRead));
          offset += bytesRead;
          await verify();
        }
        return Buffer.concat(chunks);
      };
      const bytes = await read();
      if (!bytes.equals(await read())) return unsafe();
      return bytes;
    } finally { await handle.close(); }
  }

  async verify(): Promise<void> {
    try {
      await check(await this.#root);
      for (const {fact, parents, absent} of this.#observations) {
        await checkParents(parents);
        if (fact) await check(fact);
        if (absent) await expectAbsent(absent);
        await checkParents(parents);
      }
    } catch { return unsafe(); }
  }

  /** Private transaction evidence, never included in the public planner result. */
  async facts(): Promise<InstallerFacts> {
    await this.verify();
    const key = (absolute: string) => relative(this.root.canonical, absolute).split(sep).join('/');
    const stamps = new Map<string, BigIntStats>([['', (await this.#root).stat]]);
    for (const {fact, parents} of this.#observations) {
      for (const item of fact ? [...parents, fact] : parents) stamps.set(key(item.absolute), item.stat);
    }
    return {stamps, listings: new Map([...this.#listings].map(([absolute, {names}]) => [key(absolute), new Map(names)]))};
  }
}

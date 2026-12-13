import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { OperationBudget } from '../resources/budget';
import { InfrastructureError } from './errors';

export interface ProjectRoot { readonly canonical: string }

export async function resolveProjectRoot(root: string): Promise<ProjectRoot> {
  try {
    const canonical = await fs.realpath(root);
    if (!(await fs.stat(canonical)).isDirectory()) throw new Error();
    return { canonical };
  } catch { throw new InfrastructureError('INVALID_PROJECT_ROOT', 'Project root is missing, inaccessible, or not a directory.'); }
}

/** Search upwards from an existing directory; the first configuration is a boundary. */
export async function discoverProjectRoot(start: string): Promise<ProjectRoot> {
  let current = (await resolveProjectRoot(start)).canonical;
  for (;;) {
    const candidate = path.join(current, 'harness.yaml');
    try {
      const stat = await fs.lstat(candidate);
      if (stat.isSymbolicLink()) throw new InfrastructureError('SYMLINK_REJECTED', 'Configuration cannot be a link.');
      if (!stat.isFile()) throw new InfrastructureError('INVALID_CONFIG', 'Configuration is not a regular file.');
      return { canonical: current };
    } catch (e) {
      if (e instanceof InfrastructureError) throw e;
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw new InfrastructureError('FILE_READ_FAILURE', 'Unable to inspect configuration.');
    }
    const parent = path.dirname(current);
    if (parent === current) throw new InfrastructureError('MISSING_CONFIG', 'No harness.yaml was found.');
    current = parent;
  }
}

/** Identities use slash separators. Backslashes are rejected even on Unix for portability. */
export function validPortableComponent(part: string, glob = false): boolean {
  if (!part || part === '.' || part === '..' || /[. ]$/.test(part) || /[\x00-\x1f\x7f<>"|\\:]/.test(part) || (!glob && /[?*]/.test(part))) return false;
  const stem = part.split('.')[0].trimEnd();
  return !/^(?:con|prn|aux|nul|conin\$|conout\$|com[1-9¹²³]|lpt[1-9¹²³])$/i.test(stem);
}
export function normalizeRelative(input: string): string {
  if (!input || /[\x00-\x1f<>"|?*]/.test(input) || input.includes('\\') || input.includes(':') || path.posix.isAbsolute(input) || path.win32.isAbsolute(input) || /^[A-Za-z]:/.test(input))
    throw new InfrastructureError('UNSAFE_RELATIVE_PATH', 'Path is not a portable project-relative path.');
  const parts = input.split('/');
  if (parts.some(p => !validPortableComponent(p)))
    throw new InfrastructureError('UNSAFE_RELATIVE_PATH', 'Path contains an unsafe or ambiguous component.');
  return parts.join('/');
}

export function isContained(root: string, candidate: string): boolean {
  const rel = path.relative(root, candidate);
  return rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${path.sep}`));
}

export function matchingCaseEntries(entries: readonly string[], name: string): string[] {
  return entries.filter(e => e.toLowerCase() === name.toLowerCase());
}

type DirectoryStamp = {dev: bigint; ino: bigint; mtimeNs: bigint; ctimeNs: bigint};
type DirectoryListing = {count: number; stamp: DirectoryStamp; folded: Map<string, string[]>; release: () => void};
type DirectoryNames = {names: string[]; count: number; invalid: number};
type DirectoryAccounting = {budget: OperationBudget; phase: 'discovery' | 'analysis'};
const directoryLimitMessage = 'Directory observation exceeds its resource limit.';

/** Operation-local hint. Lab mode explicitly meters physical enumeration, lookup work and retention. */
export class DirectoryObservationIndex {
  #directories = new Map<string, DirectoryListing>();
  #accounting?: DirectoryAccounting;
  constructor(accounting?: DirectoryAccounting) {
    if (accounting && !accounting.budget.policy.scaled) {
      throw new InfrastructureError('INVALID_RESOURCE_POLICY', 'Directory accounting requires a laboratory policy.');
    }
    this.#accounting = accounting && {...accounting};
  }
  get laboratory(): boolean { return this.#accounting !== undefined; }

  chargeLookup(): void {
    this.#accounting?.budget.charge('work.directory_lookups', 1, 'DIRECTORY_LIMIT', directoryLimitMessage);
  }
  checkCardinality(count: number, callerLimit: number): void {
    this.#accounting?.budget.check('directory.entries', count, 'lower_bound', 'DIRECTORY_LIMIT', directoryLimitMessage);
    if (count > callerLimit) throw new InfrastructureError('DIRECTORY_LIMIT', 'Directory exceeds the entry limit.');
  }
  /** Reads raw names in bounded batches. Invalid names count as physical entries. */
  async enumerate(absolute: string, limit = Infinity, onEntry?: () => void): Promise<DirectoryNames> {
    const accounting = this.#accounting;
    if (!accounting) throw new InfrastructureError('INVALID_RESOURCE_POLICY', 'Directory enumeration requires a laboratory policy.');
    const {budget,phase} = accounting;
    const resource = phase === 'discovery' ? 'discovery.directory_entries' : 'analysis.directory_entries';
    const decoder = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true});
    const names: string[] = [];
    let count = 0, invalid = 0;
    // Node 24 supports raw buffer names here, while its declarations only list text encodings.
    const dir = await fs.opendir(absolute, {encoding:'buffer' as BufferEncoding});
    for await (const entry of dir) {
      budget.charge(resource, 1, 'DIRECTORY_LIMIT', directoryLimitMessage);
      onEntry?.();
      this.checkCardinality(++count, limit);
      // Node's types declare Dirent.name as string even with buffer encoding.
      if (!Buffer.isBuffer(entry.name)) throw new InfrastructureError('DIRECTORY_READ_FAILURE', 'Unable to verify raw directory names.');
      try { names.push(decoder.decode(entry.name)); }
      catch { invalid++; }
    }
    return {names,count,invalid};
  }
  remember(identity: string, stat: import('node:fs').BigIntStats, names: readonly string[], count = names.length): void {
    this.checkCardinality(count, Infinity);
    this.invalidate(identity);
    const releases: Array<() => void> = [];
    const release = () => { for (const free of releases) free(); };
    try {
      const budget = this.#accounting?.budget;
      if (budget) {
        const nameBytes = names.reduce((bytes,name) => bytes + Buffer.byteLength(name) + Buffer.byteLength(name.toLowerCase()), Buffer.byteLength(identity));
        releases.push(budget.reserve('retained.directory_listings',1,'DIRECTORY_LIMIT',directoryLimitMessage));
        releases.push(budget.reserve('retained.directory_entries',names.length,'DIRECTORY_LIMIT',directoryLimitMessage));
        releases.push(budget.reserve('retained.directory_name_bytes',nameBytes,'DIRECTORY_LIMIT',directoryLimitMessage));
      }
      const folded = new Map<string, string[]>();
      for (const name of names) {
        const key = name.toLowerCase();
        const values = folded.get(key) ?? [];
        values.push(name);
        folded.set(key,values);
      }
      this.#directories.set(identity,{stamp:stamp(stat),folded,count,release});
    } catch (error) {
      release();
      throw error;
    }
  }
  match(identity: string, stat: import('node:fs').BigIntStats, name: string, limit: number): string | undefined {
    const listing = this.#directories.get(identity);
    if (!listing) return undefined;
    if (!sameStamp(listing.stamp, stamp(stat))) {
      this.invalidate(identity);
      return undefined;
    }
    const matches = listing.folded.get(name.toLowerCase());
    // An unchanged stamp does not prove that a missing or differently cased name is still absent.
    if (matches?.length !== 1 || matches[0] !== name) {
      this.invalidate(identity);
      return undefined;
    }
    this.checkCardinality(listing.count,limit);
    return name;
  }
  invalidate(identity: string): void {
    this.#directories.get(identity)?.release();
    this.#directories.delete(identity);
  }
  clear(): void {
    for (const listing of this.#directories.values()) listing.release();
    this.#directories.clear();
  }
}
function stamp(stat: import('node:fs').BigIntStats): DirectoryStamp {
  return {dev:stat.dev, ino:stat.ino, mtimeNs:stat.mtimeNs, ctimeNs:stat.ctimeNs};
}
function sameStamp(a: DirectoryStamp, b: DirectoryStamp): boolean {
  return a.dev===b.dev && a.ino===b.ino && a.mtimeNs===b.mtimeNs && a.ctimeNs===b.ctimeNs;
}

function exactEntry(matches: readonly string[], name: string): string | null {
  if (matches.length > 1) throw new InfrastructureError('PATH_CASE_COLLISION', 'Path has ambiguous case variants.');
  if (!matches.length) return null;
  if (matches[0] !== name) throw new InfrastructureError('PATH_CASE_MISMATCH', 'Path casing does not match the filesystem.');
  return matches[0];
}

/** Finite Legacy callbacks count returned entries. Only explicit lab caches count physical work on misses. */
/** Reject links and case ambiguity at every existing component. Missing leaf is optional. */
export async function resolveRelative(root: ProjectRoot, identity: string, allowMissingLeaf = false, maxDirectoryEntries = Infinity, onEntry?: () => void, index?: DirectoryObservationIndex,
  onComponent?: (identity: string, stat: import('node:fs').Stats) => void): Promise<string> {
  const parts = normalizeRelative(identity).split('/');
  let current = root.canonical;
  // Finite Legacy callers observe every entry through the refusal boundary.
  const cache = index?.laboratory || maxDirectoryEntries === Infinity ? index : undefined;
  for (let i = 0; i < parts.length; i++) {
    const directory = cache ? parts.slice(0,i).join('/') : '';
    const leaf = parts[i];
    cache?.chargeLookup();
    let match: string | null | undefined;
    try {
      const before = cache ? await fs.lstat(current, {bigint:true}) : undefined;
      if (before && (before.isSymbolicLink() || !before.isDirectory())) {
        throw new InfrastructureError('DIRECTORY_CHANGED', 'Directory changed during path resolution.');
      }
      match = before && cache?.match(directory,before,leaf,maxDirectoryEntries);
      if (match === undefined) {
        let entries: string[];
        let count: number | undefined;
        if (cache?.laboratory) {
          ({names:entries,count} = await cache.enumerate(current,maxDirectoryEntries,onEntry));
        } else if (maxDirectoryEntries === Infinity) {
          entries = await fs.readdir(current);
        } else {
          entries = [];
          const dir = await fs.opendir(current);
          for await (const entry of dir) {
            onEntry?.();
            if (entries.length >= maxDirectoryEntries) throw new InfrastructureError('DIRECTORY_LIMIT', 'Directory exceeds the entry limit.');
            entries.push(entry.name);
          }
        }
        if (cache && before) {
          const after = await fs.lstat(current, {bigint:true});
          if (!after.isDirectory() || after.isSymbolicLink()) throw new InfrastructureError('SYMLINK_REJECTED', 'Symbolic links and junctions are not permitted.');
          if (!sameStamp(stamp(before), stamp(after))) throw new InfrastructureError('DIRECTORY_CHANGED', 'Directory changed during path resolution.');
          cache.remember(directory,after,entries,count);
        }
        match = exactEntry(matchingCaseEntries(entries,leaf),leaf);
      }
    } catch (e) {
      if (e instanceof InfrastructureError) throw e;
      throw new InfrastructureError('FILE_NOT_FOUND', 'Path parent is missing or inaccessible.');
    }
    if (match === null) {
      if (allowMissingLeaf && i === parts.length - 1) return path.join(current,leaf);
      throw new InfrastructureError('FILE_NOT_FOUND', 'Path does not exist.');
    }
    current = path.join(current, match);
    let stat;
    try { stat = await fs.lstat(current); } catch { throw new InfrastructureError('FILE_READ_FAILURE', 'Unable to inspect path.'); }
    if (stat.isSymbolicLink()) throw new InfrastructureError('SYMLINK_REJECTED', 'Symbolic links and junctions are not permitted.');
    const canonical = await fs.realpath(current).catch(() => { throw new InfrastructureError('FILE_READ_FAILURE', 'Unable to resolve path.'); });
    if (!isContained(root.canonical, canonical)) throw new InfrastructureError('PATH_OUTSIDE_ROOT', 'Path resolves outside the project root.');
    const actualName = path.basename(canonical);
    if (actualName !== match && actualName.toLowerCase() === match.toLowerCase()) {
      throw new InfrastructureError('PATH_CASE_MISMATCH', 'Path casing does not match the filesystem.');
    }
    onComponent?.(parts.slice(0, i + 1).join('/'), stat);
  }
  return current;
}

import * as fs from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { checkRoot, type RootIdentity } from '../source/absence';
import { validPortableComponent, type ProjectRoot } from '../infrastructure/paths';
import { InfrastructureError } from '../infrastructure/errors';
import { KNOWLEDGE_MAX_ENTRIES, KNOWLEDGE_MAX_PATH_ENTRIES } from '../knowledge/repository';
import { changed, compare, limit } from './intake';

const knowledge = 'project-knowledge';
const harness = '.harness';
const staging = harness + '/sync-staging';
export const SNAPSHOT = harness + '/source-snapshot.yaml';
export const SEMANTIC = knowledge + '/graph/relationships.yaml';
const outputs = [SNAPSHOT, harness + '/source-inventory.yaml', harness + '/source-graph.yaml',
 harness + '/coverage.yaml', harness + '/index.yaml', harness + '/sync-state.yaml'];
const layout: Record<string, string[]> = {
 [knowledge]: ['architecture', 'capabilities', 'features', 'requirements', 'decisions', 'apis', 'database', 'graph'],
 [knowledge + '/database']: ['entities', 'tables', 'mappings', 'migrations', 'procedures']
};
export interface ManagedObservation {
 directories: {path: string; state: 'absent' | 'empty_scaffold' | 'present'}[];
 expectedAbsent: string[];
}
function ineligible(reason: string): never {
 throw new InfrastructureError('BOOTSTRAP_INELIGIBLE', reason);
}

export async function observeManaged(root: ProjectRoot, identity: RootIdentity, targets: string[]) {
 const stamps: Record<string, readonly number[]> = Object.create(null);
 const exactStamps: Record<string, readonly [bigint, bigint, bigint, bigint]> = Object.create(null);
 const directories: ManagedObservation['directories'] = [];
 let entries = 0, managedEntries = 0;
 const absolute = (name: string) => join(root.canonical, name);
 async function stamp(name: string) {
  const stat = await fs.lstat(absolute(name));
  if (stat.isSymbolicLink() || !stat.isDirectory()) return ineligible('Managed directory is unavailable or unsafe.');
  return [stat.dev, stat.ino, stat.mtimeMs, stat.ctimeMs] as const;
 }
 async function exactStamp(name: string) {
  const stat = await fs.lstat(absolute(name), {bigint: true});
  if (stat.isSymbolicLink() || !stat.isDirectory()) return ineligible('Managed directory is unavailable or unsafe.');
  return [stat.dev, stat.ino, stat.mtimeNs, stat.ctimeNs] as const;
 }
 async function checked() {
  try { await checkRoot(root, identity); } catch { changed(); }
  for (const name of Object.keys(stamps)) {
   if (!isDeepStrictEqual(await stamp(name), stamps[name]) ||
       !isDeepStrictEqual(await exactStamp(name), exactStamps[name])) changed();
  }
 }
 async function names(parent: string) {
  await checked();
  stamps[parent] ??= await stamp(parent);
  exactStamps[parent] ??= await exactStamp(parent);
  const found = new Map<string, string>();
  const dir = await fs.opendir(absolute(parent), {encoding: 'buffer'} as unknown as Parameters<typeof fs.opendir>[1]);
  try {
   await checked();
   for (;;) {
    const entry = await dir.read();
    if (!entry) break;
    if (++entries > KNOWLEDGE_MAX_PATH_ENTRIES || (parent && ++managedEntries > KNOWLEDGE_MAX_ENTRIES)) limit();
    const raw = entry.name as unknown;
    if (!Buffer.isBuffer(raw)) return ineligible('Directory name encoding is unavailable.');
    const name = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(raw);
    const folded = name.toLowerCase();
    if (!Buffer.from(name).equals(raw) || !validPortableComponent(name) || found.has(folded)) {
     return ineligible('Managed directory names are unsafe or ambiguous.');
    }
    found.set(folded, name);
   }
  } finally { await dir.close(); }
  await checked();
  return found;
 }
 async function present(name: string, parentNames: Map<string, string>): Promise<boolean> {
  const leaf = name.slice(name.lastIndexOf('/') + 1);
  const observed = parentNames.get(leaf.toLowerCase());
  if (observed !== undefined && observed !== leaf) return ineligible('Managed name casing is ambiguous.');
  await checked();
  let exists = true;
  try { await fs.lstat(absolute(name)); }
  catch (error) {
   if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
   exists = false;
  }
  await checked();
  if (exists !== (observed !== undefined)) changed();
  return exists;
 }
 async function scaffold(name: string, exists: boolean): Promise<void> {
  directories.push({path: name, state: exists ? 'empty_scaffold' : 'absent'});
  const allowed = layout[name] ?? [];
  const found = exists ? await names(name) : undefined;
  if (found && [...found.values()].some(entry => !allowed.includes(entry))) ineligible('Existing or unsafe Knowledge state.');
  for (const child of allowed) {
   const next = name + '/' + child;
   await scaffold(next, found ? await present(next, found) : false);
  }
  if (found) {
   for (const target of targets) {
    if (target.slice(0, target.lastIndexOf('/')) === name && await present(target, found)) ineligible('Existing Knowledge artifact.');
   }
  }
 }
 try {
  const rootNames = await names('');
  const harnessExists = await present(harness, rootNames);
  directories.push({path: harness, state: harnessExists ? 'present' : 'absent'});
  const harnessNames = harnessExists ? await names(harness) : undefined;
  if (harnessNames) {
   if ([...harnessNames.keys()].some(name => /^sync-state(?:\.|$)/.test(name) && name !== 'sync-state.yaml')) {
    ineligible('Existing or unsafe sync state.');
   }
   for (const output of outputs) {
    if (await present(output, harnessNames)) ineligible(output === SNAPSHOT ? 'Source baseline path already exists.' : 'Existing derived or sync state.');
   }
  }
  const stagingExists = harnessNames ? await present(staging, harnessNames) : false;
  directories.push({path: staging, state: stagingExists ? 'empty_scaffold' : 'absent'});
  if (stagingExists && (await names(staging)).size) ineligible('Existing sync staging state.');
  await scaffold(knowledge, await present(knowledge, rootNames));
  await checked();
  directories.sort((a, b) => compare(a.path, b.path));
  const observation: ManagedObservation = {directories, expectedAbsent: [...new Set([...targets, ...outputs])].sort(compare)};
  return {observation, stamps, exactStamps, harnessNames: harnessNames ? [...harnessNames.values()].sort(compare) : null};
 } catch (error) {
  try { await checkRoot(root, identity); } catch { changed(); }
  if (error instanceof InfrastructureError) throw error;
  return ineligible('Managed state is unavailable or unsafe.');
 }
}

import * as fs from 'node:fs/promises';
import type { OperationBudget } from '../resources/budget';
import { isCandidatePolicy, ResourceLimitError, type ResourceId } from '../resources/policy';
import { InfrastructureError } from '../infrastructure/errors';
import type { Stats } from 'node:fs';
import { resolveProjectRoot, resolveRelative, normalizeRelative, DirectoryObservationIndex, type ProjectRoot } from '../infrastructure/paths';
import { isBinary, sourceDecision, type SourceScope } from '../infrastructure/scope';
import { hashSourceFile } from '../infrastructure/filesystem';
import { classifySource } from './classification';
import { isWellFormedText } from '../contracts/identities';
import { canonicalSourceScope, sourceScopeFingerprint } from './scope-identity';
import type { DiscoveryIssue, ExclusionSummary, SourceFileObservation, SourceInventory } from '../contracts/source';
import { compareIssues } from './issue-order';

/** Test hooks run immediately before operations; they cannot replace authorization. */
export interface InventoryHooks { beforeEnumerate?: (identity: string) => void | Promise<void>; beforeRead?: (identity: string) => void | Promise<void> }
const compare = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
function issueFor(error: unknown): DiscoveryIssue['code'] {
  const code = (error as NodeJS.ErrnoException)?.code;
  return code === 'ENOENT' ? 'directory_disappeared' : code === 'EACCES' || code === 'EPERM' ? 'directory_inaccessible' : 'directory_failure';
}
function validName(bytes: Buffer): string | undefined {
  try { const name = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); return Buffer.from(name, 'utf8').equals(bytes) && isWellFormedText(name) ? name : undefined; } catch { return undefined; }
}
async function rootDirectory(root: ProjectRoot, expected?: {dev: number; ino: number}): Promise<void> {
  try {
    const stat = await fs.lstat(root.canonical);
    if (stat.isSymbolicLink() || !stat.isDirectory() || (expected && (stat.dev !== expected.dev || stat.ino !== expected.ino)) || (await fs.realpath(root.canonical)) !== root.canonical) throw new Error();
  } catch { throw new InfrastructureError('INVALID_PROJECT_ROOT', 'Project root changed or is inaccessible.'); }
}
/** Absence is established only by successfully listing a securely resolved parent. */
async function confirmedMissing(root: ProjectRoot, identity: string, rootIdentity: {dev: number; ino: number}, directoryIndex?: DirectoryObservationIndex): Promise<boolean> {
  try {
    await rootDirectory(root, rootIdentity);
    const parts = identity.split('/'); const name = parts.pop()!; const parent = parts.join('/');
    const dir = parent ? await resolveRelative(root, parent, false, Infinity, undefined, directoryIndex) : root.canonical;
    const stat = await fs.lstat(dir,{bigint:true});
    if (stat.isSymbolicLink() || !stat.isDirectory()) return false;
    if (directoryIndex) {
      const {names} = await directoryIndex.enumerate(dir);
      const after = await fs.lstat(dir,{bigint:true});
      if (after.isSymbolicLink() || !after.isDirectory() || stat.dev !== after.dev || stat.ino !== after.ino ||
          stat.mtimeNs !== after.mtimeNs || stat.ctimeNs !== after.ctimeNs) return false;
      return !names.includes(name);
    }
    const entries = await fs.readdir(dir, { encoding: 'buffer' });
    return !entries.some(entry => entry.equals(Buffer.from(name, 'utf8')));
  } catch (error) {
    if (error instanceof ResourceLimitError || (error instanceof InfrastructureError && error.code === 'INVALID_PROJECT_ROOT')) throw error;
    return false;
  } finally {
    await rootDirectory(root, rootIdentity);
  }
}
/** Read-only scan. A failed root enumeration is fatal; other gaps are represented. */
export async function scanSourceInventory(callerRoot: ProjectRoot, inputScope: SourceScope, hooks: InventoryHooks = {}, budget?: OperationBudget): Promise<SourceInventory> {
  if (!callerRoot) throw new InfrastructureError('INVALID_PROJECT_ROOT', 'Invalid project root.');
  const capturedRoot = callerRoot.canonical;
  if (typeof capturedRoot !== 'string') throw new InfrastructureError('INVALID_PROJECT_ROOT', 'Invalid project root.');
  const scope = canonicalSourceScope(inputScope);
  const resolvedRoot = await resolveProjectRoot(capturedRoot);
  if (resolvedRoot.canonical !== capturedRoot) throw new InfrastructureError('INVALID_PROJECT_ROOT', 'Project root is no longer canonical.');
  const root: ProjectRoot = Object.freeze({ canonical: resolvedRoot.canonical });
  await rootDirectory(root).catch(() => { throw new InfrastructureError('INVALID_PROJECT_ROOT', 'Project root changed or is inaccessible.'); });
  const rootIdentity = await fs.lstat(root.canonical).catch(() => { throw new InfrastructureError('INVALID_PROJECT_ROOT', 'Project root changed or is inaccessible.'); });
  await rootDirectory(root, rootIdentity);
  const directoryIndex = new DirectoryObservationIndex(budget?.policy.scaled ? {budget,phase:'discovery'} : undefined);
  try {
    return await scanDirectories(root,scope,rootIdentity,hooks,directoryIndex,budget);
  } finally {
    directoryIndex.clear();
  }
}

async function scanDirectories(root: ProjectRoot, scope: ReturnType<typeof canonicalSourceScope>, rootIdentity: Stats,
  hooks: InventoryHooks, directoryIndex: DirectoryObservationIndex, budget?: OperationBudget): Promise<SourceInventory> {
  const charge = (id: ResourceId, amount: number) => {
    if (budget?.policy.scaled) budget.charge(id, amount, 'INVENTORY_LIMIT', 'Laboratory discovery exceeds its resource limit.');
  };
  const exclusions: ExclusionSummary = { mandatory: 0, development: 0, configured: 0, not_included: 0, binary: 0, unsafe: 0, linked: 0, nonregular: 0 };
  const files: SourceFileObservation[] = []; const issues: DiscoveryIssue[] = [];
  const pending = [''];
  if (scope.include.length === 0) pending.pop();
  while (pending.length) {
    const dir = pending.pop()!;
    let names: string[];
    let parent: {absolute:string;dev:bigint;ino:bigint};
    try {
      await rootDirectory(root, rootIdentity);
      const absolute = dir ? await resolveRelative(root, dir, false, Infinity, undefined, directoryIndex) : root.canonical;
      const before = await fs.lstat(absolute, {bigint:true});
      if (before.isSymbolicLink() || !before.isDirectory()) throw new InfrastructureError('DIRECTORY_CHANGED', 'Directory changed during traversal.');
      await hooks.beforeEnumerate?.(dir);
      await rootDirectory(root, rootIdentity);
      const after = await fs.lstat(absolute, {bigint:true});
      if (after.isSymbolicLink() || !after.isDirectory() || before.dev !== after.dev || before.ino !== after.ino || before.mtimeNs !== after.mtimeNs || before.ctimeNs !== after.ctimeNs) throw new InfrastructureError('DIRECTORY_CHANGED', 'Directory changed during traversal.');
      const checked = dir ? await resolveRelative(root, dir, false, Infinity, undefined, directoryIndex) : root.canonical;
      if (checked !== absolute) throw new InfrastructureError('DIRECTORY_CHANGED', 'Directory changed during traversal.');
      let cardinality: number;
      let unsafe: number;
      if (directoryIndex.laboratory) {
        ({names,count:cardinality,invalid:unsafe} = await directoryIndex.enumerate(absolute));
      } else {
        const entries = await fs.readdir(absolute, {encoding:'buffer'});
        cardinality = entries.length;
        unsafe = 0;
        names = [];
        for (const entry of entries) {
          const name = validName(entry);
          if (name === undefined) unsafe++;
          else names.push(name);
        }
      }
      exclusions.unsafe += unsafe;
      for (let i=0;i<unsafe;i++) issues.push({code:'unsafe_path',...(dir ? {path:dir} : {})});
      const listed = await fs.lstat(absolute, {bigint:true});
      if (!listed.isDirectory() || listed.isSymbolicLink() || listed.dev !== after.dev || listed.ino !== after.ino || listed.mtimeNs !== after.mtimeNs || listed.ctimeNs !== after.ctimeNs) throw new InfrastructureError('DIRECTORY_CHANGED', 'Directory changed during traversal.');
      directoryIndex.remember(dir, listed, names, cardinality);
      parent={absolute,dev:listed.dev,ino:listed.ino};
      names.sort(compare);
    } catch (error) {
      await rootDirectory(root, rootIdentity);
      if (error instanceof ResourceLimitError) throw error;
      if (!dir) throw new InfrastructureError('DIRECTORY_READ_FAILURE', 'Unable to enumerate project root.');
      if (error instanceof InfrastructureError && error.code === 'INVALID_PROJECT_ROOT') throw error;
      issues.push({code:issueFor(error), path:dir}); continue;
    }
    const foldedCounts = new Map<string, number>();
    for (const name of names) foldedCounts.set(name.toLowerCase(), (foldedCounts.get(name.toLowerCase()) ?? 0) + 1);
    async function visit(name: string): Promise<string | undefined> {
      const identity = dir ? `${dir}/${name}` : name;
      try { normalizeRelative(identity); if (!isWellFormedText(identity)) throw new Error(); }
      catch { exclusions.unsafe++; issues.push({code:'unsafe_path', ...(dir ? {path:dir} : {})}); return; }
      const decision = sourceDecision(identity, scope);
      if (decision.reason === 'mandatory security exclusion') { exclusions.mandatory++; return; }
      if (decision.reason === 'development exclusion') { exclusions.development++; return; }
      if ((foldedCounts.get(name.toLowerCase()) ?? 0) > 1) { issues.push({code:'case_collision', ...(dir ? {path:dir} : {})}); return; }
      let stat;
      try {
        await rootDirectory(root, rootIdentity);
        const parentNow=await fs.lstat(parent.absolute,{bigint:true});
        if(parentNow.isSymbolicLink()||!parentNow.isDirectory()||parentNow.dev!==parent.dev||parentNow.ino!==parent.ino)throw new InfrastructureError('DIRECTORY_CHANGED','Directory changed during traversal.');
        stat = await fs.lstat(path.join(parent.absolute,name));
      }
      catch (error) {
        await rootDirectory(root, rootIdentity);
        if (error instanceof InfrastructureError && error.code === 'INVALID_PROJECT_ROOT') throw error;
        if (error instanceof InfrastructureError && error.code === 'SYMLINK_REJECTED') { exclusions.linked++; return; }
        issues.push({code:'entry_unresolved', path:identity}); return;
      }
      if (stat.isSymbolicLink()) { exclusions.linked++; return; }
      if (stat.isDirectory()) { return identity; }
      if (!stat.isFile()) { exclusions.nonregular++; return; }
      if (!decision.allowed) { if (decision.reason === 'configured exclusion') exclusions.configured++; else exclusions.not_included++; return; }
      if (isBinary(Buffer.alloc(0), identity)) { exclusions.binary++; return; }
      const entry: SourceFileObservation = {path:identity, language:classifySource(identity), read_status:'unresolved'};
      if (Number.isSafeInteger(stat.size) && stat.size >= 0) entry.size_bytes = stat.size;
      try {
        await hooks.beforeRead?.(identity);
        // A test hook models an intervening actor at the read boundary; force a fresh lookup afterward.
        if (hooks.beforeRead) directoryIndex.invalidate(dir);
        await rootDirectory(root, rootIdentity);
        const observed = await hashSourceFile(root, identity, scope, {dev:stat.dev, ino:stat.ino}, directoryIndex, budget ? bytes => charge('discovery.hash_bytes',bytes) : undefined);
        entry.read_status = 'hashed'; entry.size_bytes = observed.size; entry.hash = observed.hash;
      } catch (error) {
        await rootDirectory(root, rootIdentity);
        if (error instanceof ResourceLimitError) throw error;
        const code = (error as NodeJS.ErrnoException)?.code;
        if (code === 'INVALID_PROJECT_ROOT') throw error;
        if (code === 'BINARY_SOURCE') { exclusions.binary++; return; }
        if (code === 'PATH_CASE_COLLISION') issues.push({code:'case_collision',...(dir ? {path:dir} : {})});
        else if (code === 'FILE_TOO_LARGE') entry.read_status = 'oversized';
        else if (code === 'FILE_NOT_FOUND' || code === 'ENOENT') entry.read_status = (await confirmedMissing(root, identity, rootIdentity, directoryIndex.laboratory ? directoryIndex : undefined)) ? 'disappeared' : 'unresolved';
        else if (code === 'FILE_READ_FAILURE' || code === 'EACCES' || code === 'EPERM') entry.read_status = 'unreadable';
        else entry.read_status = 'unresolved';
      }
      charge('discovery.rows',1);
      files.push(entry);
    }

    // Keep every guard and content read. Pipeline independent entries within
    // this directory, and drain the batch before propagating a failure.
    const width = budget && isCandidatePolicy(budget.policy) && !hooks.beforeRead && !hooks.beforeEnumerate ? 4 : 1;
    for (let offset = 0; offset < names.length; offset += width) {
      if (width === 1) {
        const child = await visit(names[offset]);
        if (child) pending.push(child);
      } else {
        const results = await Promise.allSettled(names.slice(offset, offset + width).map(visit));
        for (const result of results) {
          if (result.status === 'rejected') throw result.reason;
          if (result.value) pending.push(result.value);
        }
      }
    }
  }
  files.sort((a,b) => compare(a.path,b.path));
  issues.sort(compareIssues);
  await rootDirectory(root, rootIdentity);
  return {schema_version:1, scope, scope_fingerprint:sourceScopeFingerprint(scope), complete:issues.length === 0, files, exclusions, issues};
}

import * as path from 'node:path';

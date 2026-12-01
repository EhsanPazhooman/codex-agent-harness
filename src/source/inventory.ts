import * as fs from 'node:fs/promises';
import { InfrastructureError } from '../infrastructure/errors';
import { resolveProjectRoot, resolveRelative, normalizeRelative, matchingCaseEntries, type ProjectRoot } from '../infrastructure/paths';
import { isBinary, sourceDecision, type SourceScope } from '../infrastructure/scope';
import { readBytes } from '../infrastructure/filesystem';
import { hashBytes } from '../infrastructure/hashing';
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
async function confirmedMissing(root: ProjectRoot, identity: string, rootIdentity: {dev: number; ino: number}): Promise<boolean> {
  try {
    await rootDirectory(root, rootIdentity);
    const parts = identity.split('/'); const name = parts.pop()!; const parent = parts.join('/');
    const dir = parent ? await resolveRelative(root, parent) : root.canonical;
    const stat = await fs.lstat(dir);
    if (stat.isSymbolicLink() || !stat.isDirectory()) return false;
    const entries = await fs.readdir(dir, { encoding: 'buffer' });
    return !entries.some(entry => entry.equals(Buffer.from(name, 'utf8')));
  } catch (error) {
    if (error instanceof InfrastructureError && error.code === 'INVALID_PROJECT_ROOT') throw error;
    return false;
  } finally {
    await rootDirectory(root, rootIdentity);
  }
}
/** Read-only scan. A failed root enumeration is fatal; other gaps are represented. */
export async function scanSourceInventory(callerRoot: ProjectRoot, inputScope: SourceScope, hooks: InventoryHooks = {}): Promise<SourceInventory> {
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
  const exclusions: ExclusionSummary = { mandatory: 0, development: 0, configured: 0, not_included: 0, binary: 0, unsafe: 0, linked: 0, nonregular: 0 };
  const files: SourceFileObservation[] = []; const issues: DiscoveryIssue[] = [];
  const pending = [''];
  if (scope.include.length === 0) pending.pop();
  while (pending.length) {
    const dir = pending.pop()!;
    let names: string[];
    try {
      await rootDirectory(root, rootIdentity);
      const absolute = dir ? await resolveRelative(root, dir) : root.canonical;
      const before = await fs.lstat(absolute);
      if (before.isSymbolicLink() || !before.isDirectory()) throw new InfrastructureError('DIRECTORY_CHANGED', 'Directory changed during traversal.');
      await hooks.beforeEnumerate?.(dir);
      await rootDirectory(root, rootIdentity);
      const after = await fs.lstat(absolute);
      if (after.isSymbolicLink() || !after.isDirectory() || before.dev !== after.dev || before.ino !== after.ino) throw new InfrastructureError('DIRECTORY_CHANGED', 'Directory changed during traversal.');
      const checked = dir ? await resolveRelative(root, dir) : root.canonical;
      if (checked !== absolute) throw new InfrastructureError('DIRECTORY_CHANGED', 'Directory changed during traversal.');
      const entries = await fs.readdir(absolute, { encoding: 'buffer' });
      names = [];
      for (const entry of entries) { const name = validName(entry); if (name === undefined) { exclusions.unsafe++; issues.push({code:'unsafe_path', ...(dir ? {path:dir} : {})}); } else names.push(name); }
      names.sort(compare);
    } catch (error) {
      await rootDirectory(root, rootIdentity);
      if (!dir) throw new InfrastructureError('DIRECTORY_READ_FAILURE', 'Unable to enumerate project root.');
      if (error instanceof InfrastructureError && error.code === 'INVALID_PROJECT_ROOT') throw error;
      issues.push({code:issueFor(error), path:dir}); continue;
    }
    for (const name of names) {
      const identity = dir ? `${dir}/${name}` : name;
      try { normalizeRelative(identity); if (!isWellFormedText(identity)) throw new Error(); }
      catch { exclusions.unsafe++; issues.push({code:'unsafe_path', ...(dir ? {path:dir} : {})}); continue; }
      const decision = sourceDecision(identity, scope);
      if (decision.reason === 'mandatory security exclusion') { exclusions.mandatory++; continue; }
      if (decision.reason === 'development exclusion') { exclusions.development++; continue; }
      if (matchingCaseEntries(names, name).length > 1) { issues.push({code:'case_collision', ...(dir ? {path:dir} : {})}); continue; }
      let stat;
      try { await rootDirectory(root, rootIdentity); const absolute = await resolveRelative(root, identity); stat = await fs.lstat(absolute); }
      catch (error) {
        await rootDirectory(root, rootIdentity);
        if (error instanceof InfrastructureError && error.code === 'INVALID_PROJECT_ROOT') throw error;
        if (error instanceof InfrastructureError && error.code === 'SYMLINK_REJECTED') { exclusions.linked++; continue; }
        issues.push({code:'entry_unresolved', path:identity}); continue;
      }
      if (stat.isSymbolicLink()) { exclusions.linked++; continue; }
      if (stat.isDirectory()) { pending.push(identity); continue; }
      if (!stat.isFile()) { exclusions.nonregular++; continue; }
      if (!decision.allowed) { if (decision.reason === 'configured exclusion') exclusions.configured++; else exclusions.not_included++; continue; }
      if (isBinary(Buffer.alloc(0), identity)) { exclusions.binary++; continue; }
      const entry: SourceFileObservation = {path:identity, language:classifySource(identity), read_status:'unresolved'};
      if (Number.isSafeInteger(stat.size) && stat.size >= 0) entry.size_bytes = stat.size;
      try {
        await hooks.beforeRead?.(identity);
        await rootDirectory(root, rootIdentity);
        const bytes = await readBytes(root, identity, {kind:'source', scope});
        entry.read_status = 'hashed'; entry.size_bytes = bytes.length; entry.hash = hashBytes(bytes);
      } catch (error) {
        await rootDirectory(root, rootIdentity);
        const code = (error as NodeJS.ErrnoException)?.code;
        if (code === 'INVALID_PROJECT_ROOT') throw error;
        if (code === 'BINARY_SOURCE') { exclusions.binary++; continue; }
        if (code === 'FILE_TOO_LARGE') entry.read_status = 'oversized';
        else if (code === 'FILE_NOT_FOUND' || code === 'ENOENT') entry.read_status = (await confirmedMissing(root, identity, rootIdentity)) ? 'disappeared' : 'unresolved';
        else if (code === 'FILE_READ_FAILURE' || code === 'EACCES' || code === 'EPERM') entry.read_status = 'unreadable';
        else entry.read_status = 'unresolved';
      }
      files.push(entry);
    }
  }
  files.sort((a,b) => compare(a.path,b.path));
  issues.sort(compareIssues);
  await rootDirectory(root, rootIdentity);
  return {schema_version:1, scope, scope_fingerprint:sourceScopeFingerprint(scope), complete:issues.length === 0, files, exclusions, issues};
}


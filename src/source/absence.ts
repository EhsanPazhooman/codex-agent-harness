import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { InfrastructureError } from '../infrastructure/errors';
import { normalizeRelative, resolveProjectRoot, resolveRelative, isContained, type ProjectRoot } from '../infrastructure/paths';
import { sourceDecision, type SourceScope } from '../infrastructure/scope';
import { isWellFormedText } from '../contracts/identities';
import { canonicalSourceScope } from './scope-identity';
import { activeCandidateBudget } from '../resources/transaction-admission';
import { ResourceLimitError } from '../resources/policy';

export interface RootIdentity { dev: number; ino: number }
export async function captureRoot(caller: ProjectRoot): Promise<{ root: ProjectRoot; identity: RootIdentity }> {
 if (!caller || typeof caller.canonical !== 'string') throw new InfrastructureError('INVALID_PROJECT_ROOT', 'Invalid project root.');
 const root = await resolveProjectRoot(caller.canonical);
 if (root.canonical !== caller.canonical) throw new InfrastructureError('INVALID_PROJECT_ROOT', 'Project root is no longer canonical.');
 const stat = await fs.lstat(root.canonical).catch(() => { throw new InfrastructureError('INVALID_PROJECT_ROOT', 'Project root changed or is inaccessible.'); });
 const identity = {dev:stat.dev, ino:stat.ino}; await checkRoot(root, identity); return {root:Object.freeze(root), identity};
}
export async function checkRoot(root: ProjectRoot, identity: RootIdentity): Promise<void> {
 try { const s = await fs.lstat(root.canonical); if (s.isSymbolicLink() || !s.isDirectory() || s.dev !== identity.dev || s.ino !== identity.ino || await fs.realpath(root.canonical) !== root.canonical) throw new Error(); }
 catch { throw new InfrastructureError('INVALID_PROJECT_ROOT', 'Project root changed or is inaccessible.'); }
}
/** Internal session probe. False includes every uncertain result; no path or OS diagnostics escape. */
export async function probeAbsence(root: ProjectRoot, rootIdentity: RootIdentity, inputScope: SourceScope, candidate: string): Promise<boolean> {
 const scope = canonicalSourceScope(inputScope);
 const budget = activeCandidateBudget();
 const entryLimit = budget?.limit('directory.entries');
 const charge = budget ? () => budget.charge('work.directory_lookups', 1, 'INVENTORY_LIMIT', 'Source absence lookup work.') : undefined;
 async function* candidateNames(directory: string) {
  const entries = await fs.opendir(directory,{encoding:'buffer'} as unknown as Parameters<typeof fs.opendir>[1]);
  let count = 0;
  for await (const entry of entries) {
   charge?.();
   budget?.check('directory.entries', ++count, 'lower_bound', 'INVENTORY_LIMIT', 'Source absence directory entries.');
   if (!Buffer.isBuffer(entry.name)) throw new Error();
   yield entry.name;
  }
 }
 try { if (!isWellFormedText(candidate) || normalizeRelative(candidate) !== candidate || !sourceDecision(candidate, scope).allowed) throw new Error(); }
 catch { throw new InfrastructureError('EXCLUDED_SOURCE_PATH', 'Source path is not authorized.'); }
 try {
  await checkRoot(root, rootIdentity);
  const parts = candidate.split('/'); const name = parts.pop()!; const parent = parts.join('/');
  const dir = parent ? await resolveRelative(root, parent, false, entryLimit, charge) : root.canonical;
  const before = await fs.lstat(dir); const real = await fs.realpath(dir);
  if (before.isSymbolicLink() || !before.isDirectory() || !isContained(root.canonical, real) || real !== dir) return false;
  const entries = budget ? candidateNames(dir) : await fs.readdir(dir, {encoding:'buffer'});
  let found = false; const seen = new Set<string>();
  for await (const entry of entries) {
   let text: string;
   try { text = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(entry); if (!Buffer.from(text, 'utf8').equals(entry) || !isWellFormedText(text) || normalizeRelative(text) !== text) return false; } catch { return false; }
   const folded = text.toLowerCase(); if (seen.has(folded)) return false; seen.add(folded);
   if (folded === name.toLowerCase()) found = true;
  }
  // Enumeration can succeed without directory search permission. A no-follow
  // lookup also detects filesystem aliases not represented by our case fold.
  let lookupMissing = false;
  if (!found) {
   try { await fs.lstat(path.join(dir, name)); }
   catch (error) { lookupMissing = (error as NodeJS.ErrnoException)?.code === 'ENOENT'; }
  }
  const after = await fs.lstat(dir); const resolved = parent ? await resolveRelative(root, parent, false, entryLimit, charge) : root.canonical;
  if (after.isSymbolicLink() || !after.isDirectory() || after.dev !== before.dev || after.ino !== before.ino || resolved !== dir || await fs.realpath(dir) !== real) return false;
  return !found && lookupMissing;
 } catch (e) { if (e instanceof ResourceLimitError || e instanceof InfrastructureError && e.code === 'INVALID_PROJECT_ROOT') throw e; return false; }
 finally { await checkRoot(root, rootIdentity); }
}

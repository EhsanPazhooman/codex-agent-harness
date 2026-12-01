import * as fs from 'node:fs/promises';
import * as path from 'node:path';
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

/** Reject links and case ambiguity at every existing component. Missing leaf is optional. */
export async function resolveRelative(root: ProjectRoot, identity: string, allowMissingLeaf = false, maxDirectoryEntries = Infinity, onEntry?: () => void): Promise<string> {
  const parts = normalizeRelative(identity).split('/');
  let current = root.canonical;
  for (let i = 0; i < parts.length; i++) {
    let entries: string[];
    try {
      if (maxDirectoryEntries === Infinity) entries = await fs.readdir(current);
      else {
        entries = [];
        const dir = await fs.opendir(current);
        for await (const entry of dir) {
          onEntry?.();
          if (entries.length >= maxDirectoryEntries) throw new InfrastructureError('DIRECTORY_LIMIT', 'Directory exceeds the entry limit.');
          entries.push(entry.name);
        }
      }
    } catch (e) { if (e instanceof InfrastructureError) throw e; throw new InfrastructureError('FILE_NOT_FOUND', 'Path parent is missing or inaccessible.'); }
    const matches = matchingCaseEntries(entries, parts[i]);
    if (matches.length > 1) throw new InfrastructureError('PATH_CASE_COLLISION', 'Path has ambiguous case variants.');
    if (!matches.length) {
      if (allowMissingLeaf && i === parts.length - 1) return path.join(current, parts[i]);
      throw new InfrastructureError('FILE_NOT_FOUND', 'Path does not exist.');
    }
    if (matches[0] !== parts[i]) throw new InfrastructureError('PATH_CASE_MISMATCH', 'Path casing does not match the filesystem.');
    current = path.join(current, matches[0]);
    let stat;
    try { stat = await fs.lstat(current); } catch { throw new InfrastructureError('FILE_READ_FAILURE', 'Unable to inspect path.'); }
    if (stat.isSymbolicLink()) throw new InfrastructureError('SYMLINK_REJECTED', 'Symbolic links and junctions are not permitted.');
    const canonical = await fs.realpath(current).catch(() => { throw new InfrastructureError('FILE_READ_FAILURE', 'Unable to resolve path.'); });
    if (!isContained(root.canonical, canonical)) throw new InfrastructureError('PATH_OUTSIDE_ROOT', 'Path resolves outside the project root.');
  }
  return current;
}

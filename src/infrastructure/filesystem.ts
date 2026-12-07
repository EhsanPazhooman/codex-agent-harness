import * as fs from 'node:fs/promises';
import { constants } from 'node:fs';
import * as path from 'node:path';
import { randomBytes } from 'node:crypto';
import { InfrastructureError } from './errors';
import { normalizeRelative, resolveRelative, type ProjectRoot } from './paths';
import { isBinary, sourceDecision, type SourceScope } from './scope';
import { resourceRegistry } from '../resources/policy';
import { OperationBudget } from '../resources/budget';

export const MAX_FILE_BYTES = resourceRegistry['storage.transaction_image.bytes'].legacy;
export type Access = { kind: 'source'; scope: SourceScope } | { kind: 'managed' } | { kind: 'configuration' };
function authorize(identity: string, access: Access): void {
  const p = normalizeRelative(identity);
  if (access.kind === 'source') {
    if (!sourceDecision(p, access.scope).allowed) throw new InfrastructureError('EXCLUDED_SOURCE_PATH', 'Source path is excluded by policy.');
  } else if (access.kind === 'configuration') {
    if (p !== 'harness.yaml') throw new InfrastructureError('UNAUTHORIZED_PATH', 'Configuration access is limited to harness.yaml.');
  } else if (!p.startsWith('.harness/') && !p.startsWith('project-knowledge/')) {
    throw new InfrastructureError('UNAUTHORIZED_PATH', 'Managed access is limited to Harness data directories.');
  }
}
const readLimit = {
  source: 'storage.source_file.bytes', managed: 'storage.transaction_image.bytes', configuration: 'storage.configuration.bytes',
} as const;
export async function readBytes(root: ProjectRoot, identity: string, access: Access, limit = resourceRegistry[readLimit[access.kind]].legacy, maxDirectoryEntries = Infinity, onEntry?: () => void, expected?: {readonly dev:number; readonly ino:number}, readBudget?: {readonly maxBytes:number; readonly onRead:(bytes:number)=>void; readonly distinguishInvalidUtf8?:boolean; readonly beforeContentRead?:()=>Promise<void>}): Promise<Buffer> {
  authorize(identity, access);
  if (readBudget && (!Number.isSafeInteger(readBudget.maxBytes) || readBudget.maxBytes < 0 || typeof readBudget.onRead !== 'function')) throw new InfrastructureError('INVALID_LIMIT', 'Invalid read budget.');
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > MAX_FILE_BYTES) throw new InfrastructureError('INVALID_LIMIT', 'Invalid file size limit.');
  const file = await resolveRelative(root, identity, false, maxDirectoryEntries, onEntry);
  let handle: fs.FileHandle | undefined;
  let failure: InfrastructureError | undefined;
  let result: Buffer | undefined;
  try {
    const before = await fs.lstat(file);
    if (before.isSymbolicLink()) throw new InfrastructureError('SYMLINK_REJECTED', 'Symbolic links and junctions are not permitted.');
    if (!before.isFile()) throw new InfrastructureError('FILE_READ_FAILURE', 'Path is not a regular file.');
    const flags = constants.O_RDONLY | (process.platform === 'win32' ? 0 : (constants.O_NONBLOCK | (constants.O_NOFOLLOW ?? 0)));
    handle = await fs.open(file, flags);
    const stat = await handle.stat();
    if (!stat.isFile() || stat.dev !== before.dev || stat.ino !== before.ino || (expected && (stat.dev !== expected.dev || stat.ino !== expected.ino))) throw new InfrastructureError('FILE_READ_FAILURE', 'Path changed or is not a regular file.');
    if (stat.size > limit) {
      if (Number.isSafeInteger(stat.size)) new OperationBudget('artifact.parse').check(readLimit[access.kind], stat.size,
        'exact', 'FILE_TOO_LARGE', 'File exceeds the size limit.');
      throw new InfrastructureError('FILE_TOO_LARGE', 'File exceeds the size limit.');
    }
    await readBudget?.beforeContentRead?.();
    const buf = Buffer.alloc(Math.min(limit + 1, readBudget?.maxBytes ?? limit + 1)); let used = 0;
    while (used < buf.length) { const { bytesRead } = await handle.read(buf, used, buf.length - used, null); if (!bytesRead) break; used += bytesRead; readBudget?.onRead(bytesRead); }
    if (readBudget && buf.length <= limit && used === buf.length && (await handle.stat()).size > used) throw new InfrastructureError('FILE_TOO_LARGE', 'File exceeds the size limit.');
    if (used > limit) throw new InfrastructureError('FILE_TOO_LARGE', 'File exceeds the size limit.');
    result = buf.subarray(0, used);
    if (access.kind === 'source' && isBinary(result, identity)) {
      if (readBudget?.distinguishInvalidUtf8) { try { new TextDecoder('utf-8', { fatal: true }).decode(result); } catch { throw new InfrastructureError('INVALID_UTF8', 'Source encoding is invalid.'); } }
      throw new InfrastructureError('BINARY_SOURCE', 'Binary source is excluded.');
    }
  } catch (error) {
    failure = error instanceof InfrastructureError ? error : new InfrastructureError('FILE_READ_FAILURE', 'Unable to read file.');
  } finally {
    try { await handle?.close(); } catch { failure ??= new InfrastructureError('FILE_READ_FAILURE', 'Unable to close file after reading.'); }
  }
  if (failure) throw failure;
  return result!;
}
export async function readText(root: ProjectRoot, identity: string, access: Access): Promise<string> {
  const bytes = await readBytes(root, identity, access);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new InfrastructureError('INVALID_UTF8', 'File is not valid UTF-8.'); }
}

/** Optional failure hooks are for deterministic testing; throwing aborts the write. */
export interface AtomicWriteHooks { beforeCreate?: () => void; beforeWrite?: () => void; beforeFlush?: () => void; beforeRename?: () => void }
/** Narrow test seam for simulated filesystem failures; production callers omit it. */
export interface AtomicWriteOperations {
  open: typeof fs.open;
  write: (handle: fs.FileHandle, bytes: Uint8Array) => Promise<void>;
  sync: (handle: fs.FileHandle) => Promise<void>;
  rename: typeof fs.rename;
  unlink: typeof fs.unlink;
}
const defaultWriteOperations: AtomicWriteOperations = {
  open: fs.open, write: (handle, bytes) => handle.writeFile(bytes), sync: handle => handle.sync(), rename: fs.rename, unlink: fs.unlink
};
/** Managed directories must already exist; no destination is removed before rename. */
export async function atomicWrite(root: ProjectRoot, identity: string, bytes: Uint8Array, hooks: AtomicWriteHooks = {}, operations: Partial<AtomicWriteOperations> = {}): Promise<void> {
  authorize(identity, { kind: 'managed' });
  if (bytes.byteLength > MAX_FILE_BYTES) throw new InfrastructureError('FILE_TOO_LARGE', 'File exceeds the size limit.');
  const ops = { ...defaultWriteOperations, ...operations };
  const destination = await resolveRelative(root, identity, true);
  const temp = path.join(path.dirname(destination), `.harness-tmp-${randomBytes(16).toString('hex')}`);
  let created = false;
  try {
    hooks.beforeCreate?.();
    const handle = await ops.open(temp, 'wx', 0o600); created = true;
    try { hooks.beforeWrite?.(); await ops.write(handle, bytes); hooks.beforeFlush?.(); await ops.sync(handle); } finally { await handle.close(); }
    hooks.beforeRename?.();
    await ops.rename(temp, destination); created = false;
  } catch {
    let cleanupFailed = false;
    if (created) { try { await ops.unlink(temp); } catch { cleanupFailed = true; } }
    throw new InfrastructureError('FILE_WRITE_FAILURE', cleanupFailed ? 'Write failed; temporary file cleanup also failed.' : 'Atomic write failed.');
  }
}

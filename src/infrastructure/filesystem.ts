import * as fs from 'node:fs/promises';
import { constants } from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { randomBytes } from 'node:crypto';
import { InfrastructureError } from './errors';
import { normalizeRelative, resolveRelative, type DirectoryObservationIndex, type ProjectRoot } from './paths';
import { isBinary, isKnownBinary, sourceDecision, type SourceScope } from './scope';
import { isCandidatePolicy, resourceRegistry } from '../resources/policy';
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
export async function readBytes(root: ProjectRoot, identity: string, access: Access, limit = resourceRegistry[readLimit[access.kind]].legacy, maxDirectoryEntries = Infinity, onEntry?: () => void, expected?: {readonly dev:number; readonly ino:number}, readBudget?: {readonly maxBytes:number; readonly onRead:(bytes:number)=>void; readonly distinguishInvalidUtf8?:boolean; readonly distinguishChanges?:boolean; readonly beforeContentRead?:()=>Promise<void>}, directoryIndex?: DirectoryObservationIndex, capacity?: OperationBudget): Promise<Buffer> {
  authorize(identity, access);
  const maximum = capacity && access.kind === 'managed' && isCandidatePolicy(capacity.policy)
    ? capacity.limit('storage.transaction_image.bytes') : MAX_FILE_BYTES;
  if (readBudget && (!Number.isSafeInteger(readBudget.maxBytes) || readBudget.maxBytes < 0 || typeof readBudget.onRead !== 'function')) throw new InfrastructureError('INVALID_LIMIT', 'Invalid read budget.');
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > maximum) throw new InfrastructureError('INVALID_LIMIT', 'Invalid file size limit.');
  const file = await resolveRelative(root, identity, false, maxDirectoryEntries, onEntry, directoryIndex);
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
      if (Number.isSafeInteger(stat.size)) (maximum > MAX_FILE_BYTES ? capacity! : new OperationBudget('artifact.parse')).check(readLimit[access.kind], stat.size,
        'exact', 'FILE_TOO_LARGE', 'File exceeds the size limit.');
      throw new InfrastructureError('FILE_TOO_LARGE', 'File exceeds the size limit.');
    }
    await readBudget?.beforeContentRead?.();
    const planned = Math.min(limit + 1, readBudget?.maxBytes ?? limit + 1, stat.size + 1);
    const buf = Buffer.alloc(planned); let used = 0;
    while (used < buf.length) { const { bytesRead } = await handle.read(buf, used, buf.length - used, null); if (!bytesRead) break; used += bytesRead; readBudget?.onRead(bytesRead); }
    const after = await handle.stat();
    if (!after.isFile() || after.dev !== stat.dev || after.ino !== stat.ino) throw new InfrastructureError('FILE_READ_FAILURE', 'File identity changed during reading.');
    if (used > limit || (used === buf.length && after.size > used)) throw new InfrastructureError('FILE_TOO_LARGE', 'File exceeds the size limit.');
    if (after.size !== stat.size || after.mtimeMs !== stat.mtimeMs || after.ctimeMs !== stat.ctimeMs) {
      throw new InfrastructureError(readBudget?.distinguishChanges ? 'FILE_CHANGED' : 'FILE_READ_FAILURE', 'File changed during reading.');
    }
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

/** Hash authorized source bytes incrementally without retaining the file image. */
export async function hashSourceFile(root: ProjectRoot, identity: string, scope: SourceScope, expected?: {readonly dev:number;readonly ino:number}, directoryIndex?: DirectoryObservationIndex, onRead?: (bytes:number)=>void): Promise<{hash:string;size:number}> {
  authorize(identity,{kind:'source',scope});
  const file=await resolveRelative(root,identity,false,Infinity,undefined,directoryIndex);
  let handle:fs.FileHandle|undefined, failure:InfrastructureError|undefined;
  let result:{hash:string;size:number}|undefined;
  try {
    const before=await fs.lstat(file);
    if(before.isSymbolicLink())throw new InfrastructureError('SYMLINK_REJECTED','Symbolic links and junctions are not permitted.');
    if(!before.isFile())throw new InfrastructureError('FILE_READ_FAILURE','Path is not a regular file.');
    const flags=constants.O_RDONLY|(process.platform==='win32'?0:(constants.O_NONBLOCK|(constants.O_NOFOLLOW??0)));
    handle=await fs.open(file,flags);
    const opened=await handle.stat();
    if(!opened.isFile()||opened.dev!==before.dev||opened.ino!==before.ino||(expected&&(opened.dev!==expected.dev||opened.ino!==expected.ino)))throw new InfrastructureError('FILE_READ_FAILURE','Path changed or is not a regular file.');
    if(opened.size>MAX_FILE_BYTES)throw new InfrastructureError('FILE_TOO_LARGE','File exceeds the size limit.');
    const digest=createHash('sha256'),decoder=new TextDecoder('utf-8',{fatal:true});
    const chunk=Buffer.alloc(64*1024),head=Buffer.alloc(12);let headBytes=0,total=0;
    if(isKnownBinary(head.subarray(0,0),identity))throw new InfrastructureError('BINARY_SOURCE','Binary source is excluded.');
    for(;;){
      const {bytesRead}=await handle.read(chunk,0,chunk.length,null);if(!bytesRead)break;
      onRead?.(bytesRead);
      total+=bytesRead;if(total>MAX_FILE_BYTES)throw new InfrastructureError('FILE_TOO_LARGE','File exceeds the size limit.');
      const part=chunk.subarray(0,bytesRead);
      if(part.includes(0))throw new InfrastructureError('BINARY_SOURCE','Binary source is excluded.');
      if(headBytes<head.length){const count=Math.min(head.length-headBytes,bytesRead);part.copy(head,headBytes,0,count);headBytes+=count;if(isKnownBinary(head.subarray(0,headBytes),identity))throw new InfrastructureError('BINARY_SOURCE','Binary source is excluded.');}
      try{decoder.decode(part,{stream:true});}catch{throw new InfrastructureError('BINARY_SOURCE','Binary source is excluded.');}
      digest.update(part);
    }
    try{decoder.decode();}catch{throw new InfrastructureError('BINARY_SOURCE','Binary source is excluded.');}
    const after=await handle.stat(),pathAfter=await fs.lstat(file);
    if(!after.isFile()||after.dev!==opened.dev||after.ino!==opened.ino||after.size!==opened.size||after.mtimeMs!==opened.mtimeMs||after.ctimeMs!==opened.ctimeMs||total!==opened.size||pathAfter.isSymbolicLink()||pathAfter.dev!==opened.dev||pathAfter.ino!==opened.ino||pathAfter.size!==opened.size||pathAfter.mtimeMs!==opened.mtimeMs||pathAfter.ctimeMs!==opened.ctimeMs)throw new InfrastructureError('FILE_READ_FAILURE','File changed during reading.');
    result={hash:`sha256:${digest.digest('hex')}`,size:total};
  }catch(error){failure=error instanceof InfrastructureError?error:new InfrastructureError('FILE_READ_FAILURE','Unable to hash source file.');}
  finally{try{await handle?.close();}catch{failure??=new InfrastructureError('FILE_READ_FAILURE','Unable to close file after hashing.');}}
  if(failure)throw failure;
  return result!;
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

import { lstat, open, realpath, unlink } from 'node:fs/promises';
import { basename, dirname, isAbsolute, normalize, relative, sep } from 'node:path';
import { compactJsonBytes } from '../context/compact-json';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import type { ProjectRoot } from '../infrastructure/paths';
import { activeCandidateBudget } from '../resources/transaction-admission';
import { ResourceLimitError } from '../resources/policy';
import type { CliResult } from '../types';

const unsafe = (): never => { throw new InfrastructureError('REPORT_FILE_UNAVAILABLE', 'Complete report destination is unavailable or unsafe.'); };

export function completeReportBytes(result: CliResult<unknown>, inlineLimit?: number): Buffer {
  const capacity = activeCandidateBudget() ?? unsafe();
  const amount = compactJsonBytes(result, work => {
    capacity.charge('work.codec_bytes', work, 'CLI_OUTPUT_LIMIT', 'Complete report processing work.');
    return true;
  });
  if (amount === null) return unsafe();
  capacity.check('review.report_bytes', amount + 1, 'exact', 'CLI_OUTPUT_LIMIT', 'Complete report bytes.');
  if (inlineLimit !== undefined && amount + 1 > inlineLimit) {
    throw new ResourceLimitError('CLI_OUTPUT_LIMIT','Complete report exceeds the inline CLI envelope.',Object.freeze({
      id:'review.report_bytes',subsystem:'review',operation:capacity.operation,limit:inlineLimit,observed:amount + 1,
      unit:'bytes',accuracy:'exact',remediation:'Request a new external file with --report-file and verify the complete report digest.',
      policyIdentity:capacity.policy.identity,mutationState:capacity.mutationState,
    }));
  }
  const bytes = Buffer.from(JSON.stringify(result) + '\n');
  if (bytes.length !== amount + 1) return unsafe();
  return bytes;
}

/** Exclusive creation in a caller-owned directory outside the project. */
export async function writeCompleteReport(root: ProjectRoot, destination: string, bytes: Buffer) {
  if (!isAbsolute(destination) || normalize(destination) !== destination || !basename(destination)) return unsafe();
  const beneath = relative(root.canonical, destination);
  if (!beneath || (beneath !== '..' && !beneath.startsWith('..' + sep) && !isAbsolute(beneath))) return unsafe();
  const parent = dirname(destination);
  async function parentIdentity() {
    const stat = await lstat(parent, {bigint: true});
    if (!stat.isDirectory() || stat.isSymbolicLink() || await realpath(parent) !== parent) return unsafe();
    return stat;
  }
  try {
    const expected = await parentIdentity();
    const handle = await open(destination, 'wx+', 0o600);
    try {
      const owner = await handle.stat({bigint: true});
      const ownedPath = async () => {
        const [file, current] = await Promise.all([lstat(destination, {bigint: true}), parentIdentity()]);
        return file.isFile() && !file.isSymbolicLink() && file.nlink === 1n && file.dev === owner.dev &&
          file.ino === owner.ino && current.dev === expected.dev && current.ino === expected.ino;
      };
      try {
        if (!await ownedPath()) return unsafe();
        await handle.writeFile(bytes);
        await handle.sync();
        const read = Buffer.alloc(Math.min(bytes.length, 64 * 1024));
        for (let at = 0; at < bytes.length;) {
          const {bytesRead} = await handle.read(read, 0, Math.min(read.length, bytes.length - at), at);
          if (!bytesRead || !read.subarray(0, bytesRead).equals(bytes.subarray(at, at + bytesRead))) return unsafe();
          at += bytesRead;
        }
        if ((await handle.stat()).size !== bytes.length || !await ownedPath()) return unsafe();
      } catch (error) {
        if (await ownedPath().catch(() => false)) {
          await handle.close();
          await unlink(destination);
        }
        throw error;
      }
    } finally { await handle.close(); }
  } catch { return unsafe(); }
  return {path:destination, sha256:hashBytes(bytes), sizeBytes:bytes.length};
}

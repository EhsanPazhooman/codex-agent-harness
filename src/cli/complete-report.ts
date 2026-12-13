import { lstat, open, realpath, unlink } from 'node:fs/promises';
import { basename, dirname, isAbsolute, normalize, relative, sep } from 'node:path';
import { compactJsonBytes, expandedReportSize } from '../context/compact-json';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import type { ProjectRoot } from '../infrastructure/paths';
import { activeCandidateBudget } from '../resources/transaction-admission';
import { ResourceLimitError, usesExpandedReportEnvelope } from '../resources/policy';
import type { CliResult } from '../types';

const unsafe = (): never => { throw new InfrastructureError('REPORT_FILE_UNAVAILABLE', 'Complete report destination is unavailable or unsafe.'); };

export function completeReportSize(result: CliResult<unknown>, inlineLimit?: number): number {
  const capacity = activeCandidateBudget() ?? unsafe();
  const amount = usesExpandedReportEnvelope(capacity.policy)
    ? expandedReportSize(result, capacity, 'CLI_OUTPUT_LIMIT') : compactJsonBytes(result, work => {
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
  return amount + 1;
}

function encode(result: CliResult<unknown>, size: number): Buffer {
  const bytes = Buffer.from(JSON.stringify(result) + '\n');
  if (bytes.length !== size) return unsafe();
  return bytes;
}

export function completeReportBytes(result: CliResult<unknown>, inlineLimit?: number): Buffer {
  const size = completeReportSize(result, inlineLimit);
  const budget = activeCandidateBudget() ?? unsafe();
  if (!usesExpandedReportEnvelope(budget.policy)) return encode(result, size);
  const release = budget.reserve('retained.codec_input_bytes', size, 'CLI_OUTPUT_LIMIT', 'Inline report bytes.');
  try { return encodeExpanded(result, size, budget); }
  finally { release(); }
}

function encodeExpanded(result: CliResult<unknown>, size: number, budget: NonNullable<ReturnType<typeof activeCandidateBudget>>): Buffer {
  const release = budget.reserve('retained.codec_emission_bytes', 2 * size, 'CLI_OUTPUT_LIMIT', 'Complete report string encoding.');
  try {
    budget.charge('work.codec_bytes', 2 * size, 'CLI_OUTPUT_LIMIT', 'Complete report encoding and output bytes.');
    return encode(result, size);
  } finally { release(); }
}

export async function deliverCompleteReport(root: ProjectRoot, destination: string, result: CliResult<unknown>) {
  const budget = activeCandidateBudget() ?? unsafe();
  if (!usesExpandedReportEnvelope(budget.policy)) return writeCompleteReport(root, destination, completeReportBytes(result));
  const size = completeReportSize(result);
  const release = budget.reserve('retained.codec_input_bytes', size + 64 * 1024, 'CLI_OUTPUT_LIMIT', 'Complete report buffer and readback.');
  try {
    const bytes = encodeExpanded(result, size, budget);
    budget.charge('work.transaction_read_bytes', size, 'CLI_OUTPUT_LIMIT', 'Complete report readback bytes.');
    budget.charge('work.transaction_hash_bytes', size, 'CLI_OUTPUT_LIMIT', 'Complete report digest bytes.');
    return await writeCompleteReport(root, destination, bytes);
  } finally { release(); }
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

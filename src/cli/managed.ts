import { lstat } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import type { ProjectRoot } from '../infrastructure/paths';
import { InfrastructureError } from '../infrastructure/errors';
import { MAX_FILE_BYTES, readBytes } from '../infrastructure/filesystem';
import { validateConfig } from '../config/validation';
import { INDEX_MAX_PATH_BYTES } from '../knowledge';
import { KNOWLEDGE_MAX_BYTES, KNOWLEDGE_MAX_RECORDS } from '../knowledge/repository';
import { inspectSyncState } from '../sync';
import { verifyManagedArtifacts } from '../sync/bootstrap-transaction';
import { IMAGE_LIMIT } from '../sync/incremental-model';
import { BOOTSTRAP_DIRECTORIES, HARNESS, REQUIRED_OUTPUTS, SNAPSHOT, STATE, recordLeaf } from '../sync/paths';
import { TransactionBudget, TransactionFiles, decodeYaml } from '../sync/transaction-fs';
import { validateSourceSnapshot, validateSourceSnapshotForPersistence } from '../source/snapshot';
import { activeCandidateBudget } from '../resources/transaction-admission';
import { candidateKnowledgeRecords } from '../resources/policy';

export function reject(code: string): never { throw new InfrastructureError(code, 'Project observation failed.'); }

export async function clearState(root: ProjectRoot) {
  const inspected = await inspectSyncState(root);
  if (!inspected.readable || inspected.status !== 'clear') {
    // Core provides one fixed diagnostic and no raw target details.
    const diagnostic = inspected.diagnostics[0];
    throw new GateError(diagnostic?.code ?? 'RECOVERY_REQUIRED', diagnostic?.message ?? 'Sync metadata is unreadable.');
  }
  return inspected.state;
}
export class GateError extends InfrastructureError {}

export async function observeProject(root: ProjectRoot) {
  const identity = await lstat(root.canonical, {bigint:true});
  const state = await clearState(root);
  const files = new TransactionFiles(root, new TransactionBudget());
  const capacity = activeCandidateBudget();
  if (capacity) files.enableV2();
  await files.directory('', identity);
  await files.directory(HARNESS);
  await files.discover(STATE);
  const snapshotFile = await files.discover(SNAPSHOT);
  async function check() {
    if (!isDeepStrictEqual(await clearState(root), state)) reject('PREPARATION_CHANGED');
    await files.guard();
  }
  await check();
  if (state && !snapshotFile) reject('INCOMPLETE_MODEL');
  const raw = new Map<string, Buffer>();
  if (snapshotFile) raw.set(SNAPSHOT, await files.read(SNAPSHOT));
  const snapshot = snapshotFile ? (capacity
    ? validateSourceSnapshot(decodeYaml(raw.get(SNAPSHOT)!, 'snapshot', capacity), capacity)
    : validateSourceSnapshotForPersistence(decodeYaml(raw.get(SNAPSHOT)!, 'snapshot'))) : null;
  await files.verify();
  async function readConfig() {
    await check();
    if (!files.names('').has('harness.yaml')) reject('MISSING_CONFIG');
    return readBytes(root, 'harness.yaml', {kind:'configuration'}, MAX_FILE_BYTES, 2000,
      () => files.budget.visit(), undefined, {maxBytes:MAX_FILE_BYTES + 1,
        onRead: n => files.budget.read(n), beforeContentRead:check});
  }
  const bytes = await readConfig();
  const config = validateConfig(decodeYaml(bytes, 'configuration'));
  async function model() {
    if (!snapshot) reject('BOOTSTRAP_REQUIRED');
    await check();
    const paths = new Set<string>(REQUIRED_OUTPUTS);
    let records = 1;
    let pathBytes = Buffer.byteLength('project-knowledge/global.yaml');
    for (const directory of BOOTSTRAP_DIRECTORIES) {
      if (directory === HARNESS) continue;
      const names = await files.directory(directory);
      if (!files.fact(directory)) reject('INCOMPLETE_MODEL');
      for (const name of names.values()) {
        const path = directory + '/' + name;
        if (BOOTSTRAP_DIRECTORIES.includes(path)) continue;
        if (recordLeaf(path)) {
          pathBytes += Buffer.byteLength(path);
          records++;
          if (capacity) {
            capacity.checkCeiling('knowledge.records', candidateKnowledgeRecords, records, 'lower_bound', 'KNOWLEDGE_LIMIT', 'Managed Knowledge model records.');
            capacity.requireHeadroom('knowledge.path_bytes', pathBytes, 'KNOWLEDGE_LIMIT', 'Managed Knowledge path bytes.');
          } else if (records > KNOWLEDGE_MAX_RECORDS || pathBytes > INDEX_MAX_PATH_BYTES) reject('KNOWLEDGE_LIMIT');
          paths.add(path);
        }
      }
    }
    let total = raw.get(SNAPSHOT)!.length;
    let knowledge = 0;
    for (const path of paths) {
      if (path === SNAPSHOT) continue;
      const stat = await files.discover(path);
      if (!stat) reject('INCOMPLETE_MODEL');
      if (capacity) capacity.check('storage.transaction_image.bytes', Number(stat.size > BigInt(Number.MAX_SAFE_INTEGER)
        ? BigInt(Number.MAX_SAFE_INTEGER) : stat.size), stat.size > BigInt(Number.MAX_SAFE_INTEGER) ? 'lower_bound' : 'exact',
        'FILE_TOO_LARGE', 'Managed image exceeds the selected resource profile.');
      else if (stat.size > BigInt(files.imageLimit)) reject('FILE_TOO_LARGE');
      total += Number(stat.size);
      if (capacity) capacity.check('transaction.image_set_bytes', total, 'lower_bound', 'SYNC_LIMIT', 'Managed image set bytes.');
      else if (total > IMAGE_LIMIT) reject('SYNC_LIMIT');
      if (path.startsWith('project-knowledge/') && path !== 'project-knowledge/graph/relationships.yaml') {
        knowledge += Number(stat.size);
        if (knowledge > KNOWLEDGE_MAX_BYTES) reject('KNOWLEDGE_LIMIT');
      }
      raw.set(path, await files.read(path));
    }
    await check();
    await files.verify();
    return verifyManagedArtifacts(raw);
  }
  async function finish() {
    await check();
    for (const [path, original] of raw) {
      if (!(await files.read(path)).equals(original)) reject('PREPARATION_CHANGED');
    }
    if (!(await readConfig()).equals(bytes)) reject('PREPARATION_CHANGED');
    await files.verify();
    await check();
  }
  return {config, bytes, snapshot, model, check, finish};
}

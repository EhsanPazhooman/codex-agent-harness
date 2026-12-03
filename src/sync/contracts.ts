import type { ProjectContext } from '../contracts/snapshot';
import { InfrastructureError } from '../infrastructure/errors';
import { MAX_FILE_BYTES } from '../infrastructure/filesystem';
import { serializeYaml } from '../infrastructure/yaml';
import { validateProjectContext } from '../source/snapshot';
import { schemaRegistry } from '../validation/registry';
import { capture, invalid, limit } from './intake';
import { BOOTSTRAP_DIRECTORIES, HARNESS, INVENTORY, REQUIRED_OUTPUTS, SNAPSHOT, parentOf, recordLeaf } from './paths';

export interface LocalIdentity { dev: string; ino: string }
export interface SyncLockDocument {
  schema_version: 1;
  transaction_id: string;
  root_identity: LocalIdentity;
  pid: number;
}
export interface SyncState {
  schema_version: 1;
  transaction_id: string;
  plan_hash: string;
  status: 'pending' | 'failed' | 'synced';
  phase: 'prepared' | 'applying' | 'completed';
  recovery_required: boolean;
  outcome: null | 'committed' | 'rolled_back';
}
interface FileImage { sha256: string; size_bytes: number }
interface PlanEntry { path: string; before: FileImage | null; after: FileImage | null }
interface PlanDirectory { path: string; before_identity: LocalIdentity | null }
export interface RecoveryPlan {
  schema_version: 1;
  transaction_id: string;
  mode: 'bootstrap' | 'sync';
  root_identity: LocalIdentity;
  project_context: ProjectContext;
  config_hash: string;
  scope_fingerprint: string;
  inventory_hash: string;
  approval_fingerprint: string;
  approval_reason: string;
  directories: PlanDirectory[];
  entries: PlanEntry[];
  acceptance_last: typeof SNAPSHOT;
}

export const UINT64_MAX = (1n << 64n) - 1n;
const IMAGE_TOTAL_MAX = 24 * 1024 * 1024;
type Asset = 'sync-lock' | 'sync-state' | 'recovery-plan';

function document<T>(name: Asset, input: unknown, preSchema?: (value: Record<string, unknown>) => void): T {
  const value = capture(input);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  const fields = value as Record<string, unknown>;
  preSchema?.(fields);
  const version = fields.schema_version;
  if (typeof version === 'number' && Number.isSafeInteger(version) && version !== 1) {
    fields.schema_version = 1;
    if (schemaRegistry().validateSchemaOnly(name, fields)) {
      throw new InfrastructureError('UNSUPPORTED_SCHEMA_VERSION', 'Unsupported sync metadata version.');
    }
    return invalid();
  }
  if (!schemaRegistry().validateSchemaOnly(name, fields)) return invalid();
  return fields as T;
}

function persistable<T>(value: T): T {
  try { serializeYaml(value); }
  catch (error) {
    if (error instanceof InfrastructureError && error.code === 'YAML_LIMIT') return limit('Serialized YAML bytes.');
    throw new InfrastructureError('NOT_PERSISTABLE', 'Sync metadata cannot be serialized.');
  }
  return value;
}

function identity(value: LocalIdentity): void {
  if (BigInt(value.dev) > UINT64_MAX || BigInt(value.ino) > UINT64_MAX) invalid();
}

export function validateSyncLock(input: unknown): SyncLockDocument {
  const value = document<SyncLockDocument>('sync-lock', input);
  identity(value.root_identity);
  return persistable(value);
}

export function validateSyncState(input: unknown): SyncState {
  const value = document<SyncState>('sync-state', input);
  const {phase, status, recovery_required, outcome} = value;
  const valid = phase === 'prepared' ? status === 'pending' && !recovery_required && outcome === null :
    phase === 'applying' ? status !== 'synced' && recovery_required && outcome === null :
      !recovery_required && ((outcome === 'committed' && status !== 'failed') ||
        (outcome === 'rolled_back' && status === 'failed'));
  if (!valid) return invalid();
  return persistable(value);
}

function checkImageBounds(fields: Record<string, unknown>): void {
  if (!Array.isArray(fields.entries)) return;
  for (const side of ['before', 'after'] as const) {
    let total = 0;
    for (const entry of fields.entries) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const image: unknown = entry[side];
      if (!image || typeof image !== 'object' || Array.isArray(image)) continue;
      const size = (image as Record<string, unknown>).size_bytes;
      if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) continue;
      if (size > MAX_FILE_BYTES) return limit('Plan file image bytes.');
      total += size;
      if (total > IMAGE_TOTAL_MAX) return limit(side === 'before' ? 'Total old image bytes.' : 'Total new image bytes.');
    }
  }
}

export function validateRecoveryPlan(input: unknown): RecoveryPlan {
  const value = document<RecoveryPlan>('recovery-plan', input, checkImageBounds);
  identity(value.root_identity);
  value.project_context = validateProjectContext(value.project_context);
  if (!value.approval_reason.trim()) return invalid();
  const directories = new Map<string, LocalIdentity | null>();
  const requiredDirectories = new Set<string>();
  const prefixes = new Map<string, string>();
  const required = new Set<string>(REQUIRED_OUTPUTS);

  let previous = '';
  for (const directory of value.directories) {
    if (directory.path <= previous) return invalid();
    previous = directory.path;
    if (directory.before_identity) {
      identity(directory.before_identity);
      if (directories.get(parentOf(directory.path)) === null) return invalid();
    }
    directories.set(directory.path, directory.before_identity);
  }
  if (!directories.get(HARNESS)) return invalid();
  if (value.entries.at(-1)?.path !== SNAPSHOT) return invalid();
  previous = '';
  for (let i = 0; i < value.entries.length; i++) {
    const {path, before, after} = value.entries[i];
    const leaf = recordLeaf(path);
    if (i < value.entries.length - 1) {
      if (path === SNAPSHOT || path <= previous) return invalid();
      previous = path;
    }
    if ((!before && !after) || (value.mode === 'bootstrap' && (before || !after)) ||
        (!after && !leaf) || (before && after && before.sha256 === after.sha256 && before.size_bytes !== after.size_bytes)) return invalid();
    if (path === INVENTORY && after?.sha256 !== value.inventory_hash) return invalid();
    required.delete(path);
    for (let prefix = path; prefix; prefix = parentOf(prefix)) {
      const folded = prefix.toLowerCase();
      const old = prefixes.get(folded);
      if (old !== undefined && old !== prefix) return invalid();
      prefixes.set(folded, prefix);
      if (prefix === path) continue;
      requiredDirectories.add(prefix);
      if (!directories.has(prefix) || (before && directories.get(prefix) === null)) return invalid();
    }
  }
  if (required.size) return invalid();
  for (const directory of directories.keys()) {
    if (requiredDirectories.has(directory)) continue;
    if (value.mode !== 'bootstrap' || !BOOTSTRAP_DIRECTORIES.includes(directory) ||
        (parentOf(directory) && !directories.has(parentOf(directory)))) return invalid();
  }
  return persistable(value);
}

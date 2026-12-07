import { normalizeRelative } from '../infrastructure/paths';
import { invalid } from './intake';
import type { YamlArtifact } from '../resources/policy';

export const HARNESS = '.harness';
export const LOCK = HARNESS + '/sync-state.lock.yaml';
export const STATE = HARNESS + '/sync-state.yaml';
export const STAGING = HARNESS + '/sync-staging';
export const UPGRADE_MARKER = 'upgrade-staging';
export const UPGRADE_STAGING = HARNESS + '/' + UPGRADE_MARKER;
export const PLAN = STAGING + '/recovery-plan.yaml';
export const SNAPSHOT = '.harness/source-snapshot.yaml';
export const INVENTORY = '.harness/source-inventory.yaml';
/** Storage classification only. Callers independently authorize and verify the full path. */
export function managedArtifact(path: string): YamlArtifact {
  switch (path) {
    case INVENTORY: return 'inventory';
    case SNAPSHOT: return 'snapshot';
    case '.harness/source-graph.yaml': return 'structural_graph';
    case 'project-knowledge/graph/relationships.yaml': return 'semantic_graph';
    case '.harness/index.yaml': return 'knowledge_index';
    case '.harness/manifest.yaml': return 'installation_metadata';
    case 'harness.yaml': return 'configuration';
    case PLAN: return 'recovery_metadata';
    case LOCK:
    case STATE:
    case '.harness/sync-state.recovery.lock.yaml':
    case STAGING + '/state-next.yaml': return 'transaction_metadata';
    default: return path.startsWith('project-knowledge/') ? 'knowledge_record' : 'yaml';
  }
}
export const REQUIRED_OUTPUTS = [
  'project-knowledge/global.yaml', 'project-knowledge/graph/relationships.yaml',
  '.harness/source-graph.yaml', INVENTORY, '.harness/coverage.yaml', SNAPSHOT,
] as const;
const recordDirectories = new Set([
  'architecture', 'capabilities', 'features', 'requirements', 'decisions', 'apis',
  'database/entities', 'database/tables', 'database/mappings', 'database/migrations', 'database/procedures',
]);
export const BOOTSTRAP_DIRECTORIES: readonly string[] = Object.freeze([
  HARNESS, 'project-knowledge', 'project-knowledge/database', 'project-knowledge/graph',
  ...[...recordDirectories].map(directory => 'project-knowledge/' + directory),
].sort());
const secret = /^(?:\.env.*|\.npmrc|\.netrc|\.pypirc|credentials(?:\..*)?|id_(?:rsa|dsa|ecdsa|ed25519)(?:\..*)?|.*\.(?:pem|key|p12|pfx))$/i;

/** Returns whether this allowed target is a deletable record leaf. */
export function recordLeaf(path: string): boolean {
  try { if (normalizeRelative(path) !== path) return invalid(); }
  catch { return invalid(); }
  if (REQUIRED_OUTPUTS.some(fixed => path === fixed)) return false;
  const record = /^project-knowledge\/(.+)\/([^/]+)$/.exec(path);
  if (!record || !recordDirectories.has(record[1]) || record[2].startsWith('.') ||
      !record[2].endsWith('.yaml') || secret.test(record[2])) return invalid();
  return true;
}

export function parentOf(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf('/')));
}

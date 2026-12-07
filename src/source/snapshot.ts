import { canonicalJson, parseYaml, serializeYaml, type ArtifactCodec } from '../infrastructure/yaml';
import { normalizeRelative } from '../infrastructure/paths';
import { InfrastructureError } from '../infrastructure/errors';
import { sourceDecision, isBinary } from '../infrastructure/scope';
import { isWellFormedText } from '../contracts/identities';
import { schemaRegistry } from '../validation/registry';
import { canonicalSourceScope, sourceScopeFingerprint } from './scope-identity';
import type { SourceSnapshot, ProjectContext } from '../contracts/snapshot';
import { OperationBudget } from '../resources/budget';
import { resourceFailure, ResourceLimitError } from '../resources/policy';

function invalid(error?: unknown): never { throw resourceFailure(error, 'INVALID_CONTRACT', 'Source snapshot validation failed.'); }
/** No filesystem access; a valid contract does not establish historical truth. */
export function validateSourceSnapshot(input: unknown, budget = new OperationBudget('artifact.validate')): SourceSnapshot {
 const codec = {artifact: 'snapshot', budget} as const;
 let value: unknown;
 try { value = canonicalJson(input, codec); }
 catch (error) {
  if (budget.policy.laboratory && error instanceof ResourceLimitError) throw error;
  return invalid(error);
 }
 return validateSnapshotData(value, codec);
}
function validateSnapshotData(value: unknown, codec: ArtifactCodec): SourceSnapshot {
 if (value && typeof value === 'object' && 'schema_version' in value && typeof value.schema_version === 'number' && value.schema_version !== 1) throw new InfrastructureError('UNSUPPORTED_SCHEMA_VERSION', 'Unsupported schema version.');
 if (!schemaRegistry().validateSchemaOnly('source-snapshot', value, codec)) return invalid();
 const data = value as SourceSnapshot;
 try {
  const scope = canonicalSourceScope(data.scope);
  if (JSON.stringify(data.scope) !== JSON.stringify(canonicalJson(scope)) || data.scope_fingerprint !== sourceScopeFingerprint(scope)) return invalid();
  const paths = new Set(data.files.map(f => f.path)); const components = new Map<string,string>(); let previous = '';
  for (const file of data.files) {
   if (!isWellFormedText(file.path) || normalizeRelative(file.path) !== file.path || (previous && previous >= file.path)) return invalid();
   previous = file.path;
   if (!sourceDecision(file.path, scope).allowed || isBinary(Buffer.alloc(0), file.path) || file.hash.length !== 71 || !/^sha256:[0-9a-f]{64}$/.test(file.hash)) return invalid();
   if (file.review_levels.some((level, i) => i > 0 && file.review_levels[i - 1] >= level)) return invalid();
   let prefix = ''; const parts = file.path.split('/');
   for (let i = 0; i < parts.length; i++) {
    prefix = prefix ? `${prefix}/${parts[i]}` : parts[i];
    if (i < parts.length - 1 && paths.has(prefix)) return invalid();
    const key = prefix.toLowerCase(); const old = components.get(key);
    if (old !== undefined && old !== prefix) return invalid(); components.set(key, prefix);
   }
  }
  const context = data.project_context;
  if (/[^A-Za-z0-9._-]/.test(context.project_id) || (context.git_commit !== undefined && (!/^[0-9a-f]+$/.test(context.git_commit) || ![40,64].includes(context.git_commit.length)))) return invalid();
  const branch = context.branch;
  if (branch !== null && /[^A-Za-z0-9._\/-]/.test(branch)) return invalid();
  if (branch !== null && (branch.includes('//') || branch.split('/').some(part => part === '.' || part === '..' || part.endsWith('.')))) return invalid();
 } catch (e) { if (e instanceof InfrastructureError && e.code === 'INVALID_CONTRACT') throw e; return invalid(); }
 return data;
}
export function validateProjectContext(input: unknown): ProjectContext {
 // Validate through the same strict schema without exposing a separate permissive context boundary.
 const scope = canonicalSourceScope({include:[], exclude:[]});
 return validateSourceSnapshot({schema_version:1, scope, scope_fingerprint:sourceScopeFingerprint(scope), project_context:input, files:[]}).project_context;
}
export function validateSourceSnapshotForPersistence(input: unknown, budget = new OperationBudget('artifact.validate')): SourceSnapshot {
 const codec = {artifact: 'snapshot', budget} as const;
 let value: unknown;
 try { value = canonicalJson(input, codec); }
 catch (error) {
  if (budget.policy.laboratory && !(error instanceof ResourceLimitError)) return invalid(error);
  throw resourceFailure(error, 'NOT_PERSISTABLE', 'Snapshot exceeds persistent structured-data limits or is unsupported.');
 }
 const snapshot = validateSnapshotData(value, codec);
 try { serializeYaml(snapshot, {...codec, budget: budget.child('artifact.serialize')}); }
 catch (error) { throw resourceFailure(error, 'NOT_PERSISTABLE', 'Snapshot exceeds persistent YAML limits.'); }
 return snapshot;
}

export function parseSourceSnapshotArtifact(text: string, budget = new OperationBudget('artifact.parse')): SourceSnapshot {
 const codec = {artifact: 'snapshot', budget} as const;
 return validateSnapshotData(parseYaml(text, codec), {...codec, budget: budget.child('artifact.validate')});
}

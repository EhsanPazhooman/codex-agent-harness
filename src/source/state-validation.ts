import { canonicalJson, parseYaml, serializeYaml, type ArtifactCodec } from '../infrastructure/yaml';
import { normalizeRelative } from '../infrastructure/paths';
import { InfrastructureError } from '../infrastructure/errors';
import { isWellFormedText } from '../contracts/identities';
import type { SourceInventory } from '../contracts/source';
import { schemaRegistry } from '../validation/registry';
import { canonicalSourceScope, sourceScopeFingerprint } from './scope-identity';
import { classifySource } from './classification';
import { isBinary, sourceDecision } from '../infrastructure/scope';
import { MAX_FILE_BYTES } from '../infrastructure/filesystem';
import { compareIssues } from './issue-order';
import { OperationBudget } from '../resources/budget';
import { resourceFailure, ResourceLimitError } from '../resources/policy';

function invalid(error?: unknown): never { throw resourceFailure(error, 'INVALID_CONTRACT', 'Source inventory validation failed.'); }
function pathCheck(path: string): void { if (!isWellFormedText(path)) invalid(); try { normalizeRelative(path); } catch { invalid(); } }
/** Validates a copy; this checks contract consistency, not current filesystem truth. */
export function validateSourceInventory(input: unknown, budget = new OperationBudget('artifact.validate')): SourceInventory {
  const codec = {artifact: 'inventory', budget} as const;
  let value: unknown;
  try { value = canonicalJson(input, codec); }
  catch (error) {
    if (budget.policy.laboratory && error instanceof ResourceLimitError) throw error;
    return invalid(error);
  }
  return validateInventoryData(value, codec);
}
function validateInventoryData(value: unknown, codec: ArtifactCodec): SourceInventory {
  if (value && typeof value === 'object' && 'schema_version' in value && typeof value.schema_version === 'number' && value.schema_version !== 1) throw new InfrastructureError('UNSUPPORTED_SCHEMA_VERSION', 'Unsupported schema version.');
  if (!schemaRegistry().validateSchemaOnly('source-inventory', value, codec)) return invalid();
  const data = value as SourceInventory;
  try {
    const effective = canonicalSourceScope(data.scope);
    if (JSON.stringify(data.scope) !== JSON.stringify(canonicalJson(effective)) || data.scope_fingerprint !== sourceScopeFingerprint(effective)) return invalid();
    const identities = new Map<string,string>(); const filePaths = new Set(data.files.map(file => file.path)); let previous = '';
    for (const file of data.files) {
      pathCheck(file.path);
      if (previous && previous >= file.path) return invalid(); previous = file.path;
      if (!sourceDecision(file.path, effective).allowed || file.language !== classifySource(file.path) || isBinary(Buffer.alloc(0), file.path)) return invalid();
      if (file.read_status === 'hashed' && file.size_bytes! > MAX_FILE_BYTES) return invalid();
      let prefix = '';
      const components = file.path.split('/');
      for (let index = 0; index < components.length; index++) {
        const component = components[index];
        prefix = prefix ? `${prefix}/${component}` : component;
        if (index < components.length - 1 && filePaths.has(prefix)) return invalid();
        const key = prefix.toLowerCase(); const old = identities.get(key);
        if (old !== undefined && old !== prefix) return invalid(); identities.set(key, prefix);
      }
    }
    for (let i = 0; i < data.issues.length; i++) {
      const issue = data.issues[i];
      if (issue.path !== undefined) pathCheck(issue.path);
      if (i > 0 && compareIssues(data.issues[i - 1], issue) > 0) return invalid();
    }
    if (data.complete !== (data.issues.length === 0)) return invalid();
    if (data.exclusions.unsafe !== data.issues.filter(i => i.code === 'unsafe_path').length) return invalid();
  } catch (e) { if (e instanceof InfrastructureError && e.code === 'INVALID_CONTRACT') throw e; return invalid(); }
  return data;
}
export function validateSourceInventoryForPersistence(input: unknown, budget = new OperationBudget('artifact.validate')): SourceInventory {
  const codec = {artifact: 'inventory', budget} as const;
  let value: unknown;
  try { value = canonicalJson(input, codec); }
  catch (error) {
    if (budget.policy.laboratory && !(error instanceof ResourceLimitError)) return invalid(error);
    throw resourceFailure(error, 'NOT_PERSISTABLE', 'Inventory exceeds persistent structured-data limits or is unsupported.');
  }
  const inventory = validateInventoryData(value, codec);
  try { serializeYaml(inventory, {...codec, budget: budget.child('artifact.serialize')}); }
  catch (error) { throw resourceFailure(error, 'NOT_PERSISTABLE', 'Inventory exceeds persistent YAML limits.'); }
  return inventory;
}

export function parseSourceInventoryArtifact(text: string, budget = new OperationBudget('artifact.parse')): SourceInventory {
  const codec = {artifact: 'inventory', budget} as const;
  return validateInventoryData(parseYaml(text, codec), {...codec, budget: budget.child('artifact.validate')});
}

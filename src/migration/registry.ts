import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { capture } from '../sync/intake';
import { DATA_DOMAINS, type DataDomain, type MigrationRegistry, type MigrationStep, type SchemaIdentity } from './types';

const MAX_STEPS_PER_DOMAIN = 16;
const MAX_VERSION = 65535;
const validated = new WeakSet<MigrationRegistry>();

export function descriptorId(input: unknown): input is string {
  return typeof input === 'string' && input.length <= 64 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?![\s\S])/.test(input);
}

export function dataDomain(input: unknown): input is DataDomain {
  return DATA_DOMAINS.some(domain => domain === input);
}

export function schemaVersion(input: unknown): input is number {
  return typeof input === 'number' && Number.isInteger(input) && input >= 1 && input <= MAX_VERSION;
}

// Used only with trees detached by the accepted structured intake.
export function fields(input: unknown, ...keys: string[]): input is Record<string, unknown> {
  return !!input && typeof input === 'object' && !Array.isArray(input) &&
    Object.keys(input).length === keys.length && keys.every(key => Object.hasOwn(input, key));
}

export function definitionHash(domain: string, value: unknown): string {
  return hashBytes(Buffer.from(JSON.stringify([domain, value])));
}

function invalid(code = 'INVALID_MIGRATION_REGISTRY'): never {
  throw new InfrastructureError(code, 'Migration registry definition is invalid.');
}

export function isMigrationRegistry(value: MigrationRegistry): boolean {
  return validated.has(value);
}

/** Step definitions refer to declared identities in one domain. Each domain has at most one contiguous chain. */
export function validateMigrationRegistry(input: unknown): MigrationRegistry {
  let value: unknown;
  try { value = capture(input); } catch { return invalid(); }
  const maxSteps = DATA_DOMAINS.length * MAX_STEPS_PER_DOMAIN;
  if (!fields(value, 'id', 'schemas', 'steps') || !descriptorId(value.id) ||
      !Array.isArray(value.schemas) || value.schemas.length < 1 || value.schemas.length > maxSteps + DATA_DOMAINS.length ||
      !Array.isArray(value.steps) || value.steps.length > maxSteps) return invalid();

  const schemas: SchemaIdentity[] = [];
  const order = (a: SchemaIdentity, b: SchemaIdentity) =>
    DATA_DOMAINS.indexOf(a.domain) - DATA_DOMAINS.indexOf(b.domain) || a.version - b.version;
  for (const entry of value.schemas as unknown[]) {
    if (!fields(entry, 'domain', 'version', 'contract', 'validator') || !dataDomain(entry.domain) ||
        !schemaVersion(entry.version) || !descriptorId(entry.contract) || !descriptorId(entry.validator)) return invalid();
    const {domain, version, contract, validator} = entry;
    if (schemas.some(item => item.domain === domain && item.version === version)) return invalid('DUPLICATE_DATA_SCHEMA');
    schemas.push(Object.freeze({domain, version, contract, validator}));
  }
  schemas.sort(order);
  const steps: MigrationStep[] = [];
  for (const entry of value.steps as unknown[]) {
    if (!fields(entry, 'id', 'domain', 'from', 'to', 'transformation', 'preservation') ||
        !descriptorId(entry.id) || !dataDomain(entry.domain) || !schemaVersion(entry.from) ||
        !schemaVersion(entry.to) || !descriptorId(entry.transformation) || !descriptorId(entry.preservation)) return invalid();
    const {id, domain, transformation, preservation} = entry;
    const from = schemas.find(item => item.domain === domain && item.version === entry.from);
    const to = schemas.find(item => item.domain === domain && item.version === entry.to);
    if (!from || !to) return invalid('UNKNOWN_MIGRATION_ENDPOINT');
    if (to.version <= from.version) return invalid('MIGRATION_NOT_FORWARD');
    if (to.version !== from.version + 1) return invalid('MIGRATION_CHAIN_GAP');
    if (steps.some(step => step.id === id)) return invalid('DUPLICATE_MIGRATION_STEP');
    if (steps.some(step => step.from === from)) return invalid('AMBIGUOUS_MIGRATION_ROUTE');
    steps.push(Object.freeze({id, domain, from, to, transformation, preservation}));
  }
  steps.sort((a, b) => order(a.from, b.from));
  for (const domain of DATA_DOMAINS) {
    const chain = steps.filter(step => step.domain === domain);
    if (chain.length > MAX_STEPS_PER_DOMAIN) return invalid('MIGRATION_ROUTE_LIMIT');
    if (chain.some((step, index) => index > 0 && step.from !== chain[index - 1].to)) return invalid('MIGRATION_CHAIN_GAP');
  }
  const definition = {id: value.id, schemas: Object.freeze(schemas), steps: Object.freeze(steps)};
  const registry = Object.freeze({...definition, identity: definitionHash('harness-migration-registry-v1', definition)});
  validated.add(registry);
  return registry;
}

export const MIGRATION_REGISTRY = validateMigrationRegistry({
  id: 'harness-data-contracts',
  schemas: [
    {domain: 'configuration', version: 1, contract: 'harness-config-v1', validator: 'config-validation-v1'},
    {domain: 'knowledge-records', version: 1, contract: 'knowledge-records-v1', validator: 'knowledge-persistence-v1'},
    {domain: 'semantic-graph', version: 1, contract: 'semantic-graph-v1', validator: 'semantic-graph-validation-v1'},
    {domain: 'derived-source', version: 1, contract: 'source-inventory-snapshot-coverage-graph-v1',
      validator: 'derived-source-validation-v1'},
    {domain: 'derived-index', version: 1, contract: 'derived-knowledge-index-v1', validator: 'derived-index-rebuild-v1'},
    {domain: 'sync-metadata', version: 1, contract: 'sync-state-lock-recovery-v1', validator: 'sync-metadata-validation-v1'},
  ],
  steps: [],
});

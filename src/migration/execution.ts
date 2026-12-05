import { isKnownExotic } from '../context/exotic';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { normalizeRelative } from '../infrastructure/paths';
import { canonicalJson, parseYaml, serializeYaml, YAML_MAX_DEPTH, YAML_MAX_NODES, type JsonValue } from '../infrastructure/yaml';
import { capture, guardPrototypes } from '../sync/intake';
import { resolveMigrationRoute } from './planner';
import { definitionHash, fields, isMigrationRegistry } from './registry';
import type { DataDomain, MigrationRegistry, MigrationStep, SchemaIdentity } from './types';

export const DATA_IMAGE_LIMIT = 64 * 1024;
const MAX_FILES = 3;
const MAX_WORK = DATA_IMAGE_LIMIT * 24;

export type Dataset = Readonly<Record<string, JsonValue>>;
type Projection = (data: Dataset) => JsonValue;
export interface ValidatorBinding {
  readonly schema: SchemaIdentity;
  readonly id: string;
  readonly validate: (data: Dataset) => void;
}
export interface StepBinding {
  readonly step: MigrationStep;
  readonly transformation: string;
  readonly preservation: string;
  readonly transform: (data: Dataset) => unknown;
  readonly before: Projection;
  readonly after: Projection;
}
interface Bindings {
  readonly registry: MigrationRegistry;
  readonly identity: string;
  readonly validators: ReadonlyMap<SchemaIdentity, ValidatorBinding>;
  readonly steps: ReadonlyMap<MigrationStep, StepBinding>;
}
export interface ExecutionBinding { readonly identity: string }
const owned = new WeakMap<ExecutionBinding, Bindings>();

export function refuseMigration(code: string): never {
  throw new InfrastructureError(code, 'Data migration evidence is invalid, unsupported, or uncertain.');
}

/** Internal use by static, trusted implementations. Binding IDs describe reviewed code. */
export function bindMigration(registry: MigrationRegistry, validators: readonly ValidatorBinding[],
  implementation: readonly StepBinding[]): ExecutionBinding {
  if (!isMigrationRegistry(registry) || validators.length !== registry.schemas.length ||
      implementation.length !== registry.steps.length) return refuseMigration('MIGRATION_BINDINGS_INVALID');
  const bySchema = new Map<SchemaIdentity, ValidatorBinding>();
  const byStep = new Map<MigrationStep, StepBinding>();
  const validatorIds = new Set<string>();
  const transformationIds = new Set<string>();
  const preservationIds = new Set<string>();
  for (const {schema, id, validate} of validators) {
    if (!registry.schemas.includes(schema) || bySchema.has(schema) || schema.validator !== id ||
        validatorIds.has(id) || typeof validate !== 'function') return refuseMigration('MIGRATION_BINDINGS_INVALID');
    validatorIds.add(id);
    bySchema.set(schema, {schema, id, validate});
  }
  for (const {step, transformation, preservation, transform, before, after} of implementation) {
    if (!registry.steps.includes(step) || byStep.has(step) || transformation !== step.transformation ||
        preservation !== step.preservation || transformationIds.has(transformation) ||
        preservationIds.has(preservation) || typeof transform !== 'function' ||
        typeof before !== 'function' || typeof after !== 'function') return refuseMigration('MIGRATION_BINDINGS_INVALID');
    transformationIds.add(transformation);
    preservationIds.add(preservation);
    byStep.set(step, {step, transformation, preservation, transform, before, after});
  }
  const identity = definitionHash('harness-migration-bindings-v1', registry.identity);
  const binding = Object.freeze({identity});
  owned.set(binding, {registry, identity, validators: bySchema, steps: byStep});
  return binding;
}

/** Accepted detached Sync intake, with a stricter no-alias and serialization-work preflight. */
function dataTree(input: unknown, limit: number, charge: (bytes: number) => void): JsonValue {
  guardPrototypes();
  const seen = new Set<object>();
  let cost = 0;
  let nodes = 0;
  const spend = (size: number) => {
    cost += size;
    if (cost > limit) return refuseMigration('MIGRATION_DATA_LIMIT');
  };
  function visit(value: unknown, depth: number): void {
    if (++nodes > YAML_MAX_NODES || depth > YAML_MAX_DEPTH) return refuseMigration('MIGRATION_DATA_LIMIT');
    spend(16 + depth * 2);
    if (typeof value === 'string') spend(value.length * 6);
    if (value === null || typeof value !== 'object') return;
    if (isKnownExotic(value) || seen.has(value)) return refuseMigration('MIGRATION_DATA_INVALID');
    seen.add(value);
    const keys = Object.getOwnPropertyNames(value);
    if (keys.length > YAML_MAX_NODES - nodes) return refuseMigration('MIGRATION_DATA_LIMIT');
    for (const key of keys) {
      if (key === 'length' && Array.isArray(value)) continue;
      spend(key.length * 6);
      const property = Object.getOwnPropertyDescriptor(value, key);
      if (!property?.enumerable || !Object.hasOwn(property, 'value')) return refuseMigration('MIGRATION_DATA_INVALID');
      visit(property.value, depth + 1);
    }
  }
  visit(input, 0);
  charge(cost);
  try { return canonicalJson(capture(input)); }
  catch { return refuseMigration('MIGRATION_DATA_INVALID'); }
}

function freezeTree<T extends JsonValue>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeTree(child);
    Object.freeze(value);
  }
  return value;
}

export interface ExecutionResult {
  readonly from: SchemaIdentity;
  readonly to: SchemaIdentity;
  readonly stepIds: readonly string[];
  readonly preservation: readonly string[];
  readonly documents: readonly {readonly path: string; readonly yaml: string; readonly hash: string}[];
}

/** Synchronous and detached. An identity route validates but returns no publication images. */
export function executeMigration(binding: ExecutionBinding, question: unknown, input: unknown): ExecutionResult {
  const state = owned.get(binding) ?? refuseMigration('MIGRATION_BINDINGS_INVALID');
  let work = 0;
  const charge = (bytes: number) => {
    work += bytes;
    if (work > MAX_WORK) return refuseMigration('MIGRATION_DATA_LIMIT');
  };
  const query = dataTree(question, 4096, charge);
  if (!fields(query, 'domain', 'from', 'to')) return refuseMigration('MIGRATION_ROUTE_INVALID');
  const route = resolveMigrationRoute(state.registry, query.domain, query.from, query.to);
  if ('code' in route) return refuseMigration(route.code);
  if (!executableDomain(route.from.domain)) return refuseMigration('MIGRATION_DOMAIN_UNAVAILABLE');
  let paths: string[] | undefined;
  function dataset(inputTree: unknown): Dataset {
    const tree = dataTree(inputTree, DATA_IMAGE_LIMIT, charge);
    if (!tree || typeof tree !== 'object' || Array.isArray(tree)) return refuseMigration('MIGRATION_DATA_INVALID');
    const names = Object.keys(tree);
    if (!names.length || names.length > MAX_FILES || names.some(name =>
      Buffer.byteLength(name) > 256 || normalizeRelative(name) !== name || !name.endsWith('.yaml')) ||
      new Set(names.map(name => name.toLowerCase())).size !== names.length ||
      paths && (names.length !== paths.length || names.some((name, i) => name !== paths![i]))) {
      return refuseMigration('MIGRATION_PATH_SET_INVALID');
    }
    paths ??= names;
    return freezeTree(tree);
  }
  function validate(schema: SchemaIdentity, value: Dataset): void {
    try { state.validators.get(schema)!.validate(value); }
    catch { return refuseMigration('MIGRATION_VALIDATION_FAILED'); }
  }
  let current = dataset(input);
  validate(route.from, current);
  const preservation: string[] = [];
  for (const step of route.steps) {
    const implementation = state.steps.get(step)!;
    validate(step.from, current);
    let output: unknown;
    try { output = implementation.transform(current); }
    catch { return refuseMigration('MIGRATION_TRANSFORMATION_FAILED'); }
    const next = dataset(output);
    validate(step.to, next);
    let original: JsonValue;
    let destination: JsonValue;
    try {
      original = implementation.before(current);
      destination = implementation.after(next);
    } catch { return refuseMigration('MIGRATION_PRESERVATION_FAILED'); }
    const prior = dataTree(original, DATA_IMAGE_LIMIT, charge);
    const projected = dataTree(destination, DATA_IMAGE_LIMIT, charge);
    if (JSON.stringify(prior) !== JSON.stringify(projected)) return refuseMigration('MIGRATION_PRESERVATION_FAILED');
    preservation.push(definitionHash('harness-migration-semantics-v1', prior));
    current = next;
  }
  validate(route.to, current);
  const documents = route.steps.length ? Object.entries(current).map(([path, value]) => {
    const yaml = serializeYaml(value);
    const bytes = Buffer.byteLength(yaml);
    charge(bytes);
    if (bytes > DATA_IMAGE_LIMIT || JSON.stringify(parseYaml(yaml)) !== JSON.stringify(value)) {
      return refuseMigration('MIGRATION_ROUND_TRIP_FAILED');
    }
    return Object.freeze({path, yaml, hash: hashBytes(Buffer.from(yaml))});
  }) : [];
  if (documents.length) {
    const roundTrip = dataset(Object.fromEntries(documents.map(({path, yaml}) => [path, parseYaml(yaml)])));
    validate(route.to, roundTrip);
  }
  return Object.freeze({from: route.from, to: route.to, stepIds: Object.freeze(route.steps.map(step => step.id)),
    preservation: Object.freeze(preservation), documents: Object.freeze(documents)});
}

function executableDomain(domain: DataDomain): boolean {
  return domain === 'knowledge-records' || domain === 'semantic-graph';
}

import { InfrastructureError } from '../infrastructure/errors';
import { pathOrder } from '../installer/catalog';
import { resolveMigrationRoute } from '../migration/planner';
import { dataDomain, definitionHash, descriptorId, fields, isMigrationRegistry, MIGRATION_REGISTRY,
  schemaVersion } from '../migration/registry';
import { DATA_DOMAINS, type DataDomain, type MigrationRegistry, type SchemaIdentity } from '../migration/types';
import { capture } from '../sync/intake';
import { compareReleaseVersions, parseReleaseVersion } from './versions';

export interface DataProfile {
  readonly id: string;
  readonly contracts: readonly SchemaIdentity[];
}

export interface ReleaseDefinition {
  readonly version: string;
  readonly manifestSchema: 1;
  readonly profile: DataProfile;
}

export interface UpgradeEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly sourceManifestSchema: 1;
  readonly targetManifestSchema: 1;
  readonly sourceProfile: string;
  readonly targetProfile: string;
  readonly review: string;
  readonly dataCompatibility: 'same_profile' | 'migration_required';
  readonly migrations: readonly DataDomain[];
}

export interface CompatibilityRegistry {
  readonly id: string;
  readonly identity: string;
  readonly migrations: MigrationRegistry;
  readonly profiles: readonly DataProfile[];
  readonly releases: readonly ReleaseDefinition[];
  readonly edges: readonly UpgradeEdge[];
}

const validated = new WeakSet<CompatibilityRegistry>();
const MAX_RELEASES = 32;
const MAX_EDGES = 64;

function invalid(code = 'INVALID_COMPATIBILITY_REGISTRY'): never {
  throw new InfrastructureError(code, 'Compatibility registry definition is invalid.');
}

export function isCompatibilityRegistry(value: CompatibilityRegistry): boolean {
  return validated.has(value);
}

/** Validates exact package-owned definitions. This does not register them with the production planner. */
export function validateCompatibilityRegistry(input: unknown, migrations: MigrationRegistry): CompatibilityRegistry {
  if (!isMigrationRegistry(migrations)) return invalid();
  let value: unknown;
  try { value = capture(input); } catch { return invalid(); }
  if (!fields(value, 'id', 'profiles', 'releases', 'edges') || !descriptorId(value.id) ||
      !Array.isArray(value.profiles) || !value.profiles.length || value.profiles.length > MAX_RELEASES ||
      !Array.isArray(value.releases) || !value.releases.length || value.releases.length > MAX_RELEASES ||
      !Array.isArray(value.edges) || value.edges.length > MAX_EDGES) return invalid();

  const profiles: DataProfile[] = [];
  for (const entry of value.profiles as unknown[]) {
    if (!fields(entry, 'id', 'contracts') || !descriptorId(entry.id) ||
        !Array.isArray(entry.contracts) || entry.contracts.length !== DATA_DOMAINS.length) return invalid();
    const contracts: SchemaIdentity[] = [];
    for (const reference of entry.contracts as unknown[]) {
      if (!fields(reference, 'domain', 'version') || !dataDomain(reference.domain) || !schemaVersion(reference.version)) return invalid();
      const contract = migrations.schemas.find(s => s.domain === reference.domain && s.version === reference.version);
      if (!contract) return invalid('UNKNOWN_PROFILE_CONTRACT');
      if (contracts.some(s => s.domain === contract.domain)) return invalid('AMBIGUOUS_DATA_PROFILE');
      contracts.push(contract);
    }
    contracts.sort((a, b) => DATA_DOMAINS.indexOf(a.domain) - DATA_DOMAINS.indexOf(b.domain));
    if (profiles.some(profile => profile.id === entry.id || profile.contracts.every((s, i) => s === contracts[i]))) {
      return invalid('AMBIGUOUS_DATA_PROFILE');
    }
    profiles.push(Object.freeze({id: entry.id, contracts: Object.freeze(contracts)}));
  }
  profiles.sort((a, b) => pathOrder(a.id, b.id));
  const releases: ReleaseDefinition[] = [];
  for (const entry of value.releases as unknown[]) {
    if (!fields(entry, 'version', 'manifestSchema', 'profile') || entry.manifestSchema !== 1 ||
        !descriptorId(entry.profile)) return invalid();
    const version = parseReleaseVersion(entry.version).identity;
    const profile = profiles.find(candidate => candidate.id === entry.profile);
    if (!profile) return invalid('UNKNOWN_RELEASE_PROFILE');
    if (releases.some(release => release.version === version)) return invalid('DUPLICATE_RELEASE');
    releases.push(Object.freeze({version, manifestSchema: 1, profile}));
  }
  releases.sort((a, b) => pathOrder(a.version, b.version));
  const edges: UpgradeEdge[] = [];
  for (const entry of value.edges as unknown[]) {
    if (!fields(entry, 'id', 'from', 'to', 'sourceManifestSchema', 'targetManifestSchema', 'sourceProfile',
      'targetProfile', 'review', 'dataCompatibility', 'migrations') ||
      !descriptorId(entry.id) || !descriptorId(entry.review) ||
      (entry.dataCompatibility !== 'same_profile' && entry.dataCompatibility !== 'migration_required') ||
      !Array.isArray(entry.migrations) || entry.migrations.length > DATA_DOMAINS.length ||
      !entry.migrations.every(dataDomain)) return invalid();
    const from = releases.find(r => r.version === entry.from);
    const to = releases.find(r => r.version === entry.to);
    if (!from || !to) return invalid('UNKNOWN_UPGRADE_RELEASE');
    if (compareReleaseVersions(from.version, to.version).precedence !== -1) return invalid('UPGRADE_EDGE_NOT_FORWARD');
    if (edges.some(edge => edge.id === entry.id || (edge.from === from.version && edge.to === to.version))) {
      return invalid('AMBIGUOUS_UPGRADE_EDGE');
    }
    if (from.manifestSchema !== entry.sourceManifestSchema || to.manifestSchema !== entry.targetManifestSchema ||
        from.profile.id !== entry.sourceProfile || to.profile.id !== entry.targetProfile) return invalid('UPGRADE_EDGE_CONTRACT_MISMATCH');
    const changed = DATA_DOMAINS.filter((_, i) => from.profile.contracts[i] !== to.profile.contracts[i]);
    if (entry.migrations.length !== changed.length || changed.some(domain => !(entry.migrations as unknown[]).includes(domain)) ||
        entry.dataCompatibility !== (changed.length ? 'migration_required' : 'same_profile')) {
      return invalid('INCONSISTENT_MIGRATION_REQUIREMENTS');
    }
    for (const domain of changed) {
      const i = DATA_DOMAINS.indexOf(domain);
      if (resolveMigrationRoute(migrations, domain, from.profile.contracts[i].version, to.profile.contracts[i].version)
        .status !== 'available') return invalid('REQUIRED_MIGRATION_ROUTE_UNAVAILABLE');
    }
    edges.push(Object.freeze({id: entry.id, from: from.version, to: to.version,
      sourceManifestSchema: from.manifestSchema, targetManifestSchema: to.manifestSchema, sourceProfile: from.profile.id,
      targetProfile: to.profile.id, review: entry.review, dataCompatibility: entry.dataCompatibility,
      migrations: Object.freeze(changed)}));
  }
  edges.sort((a, b) => pathOrder(a.from, b.from) || pathOrder(a.to, b.to));
  const definition = {id: value.id, profiles: Object.freeze(profiles), releases: Object.freeze(releases), edges: Object.freeze(edges)};
  const registry = Object.freeze({...definition, migrations,
    identity: definitionHash('harness-compatibility-registry-v1', [definition, migrations.identity])});
  validated.add(registry);
  return registry;
}

export const COMPATIBILITY_REGISTRY = validateCompatibilityRegistry({
  id: 'harness-core-compatibility',
  profiles: [{id: 'accepted-v1-contracts', contracts: DATA_DOMAINS.map(domain => ({domain, version: 1}))}],
  releases: ['0.1.0', '0.2.0'].map(version => ({version, manifestSchema: 1, profile: 'accepted-v1-contracts'})),
  edges: [{id: 'core-0-1-0-to-0-2-0', from: '0.1.0', to: '0.2.0', sourceManifestSchema: 1, targetManifestSchema: 1,
    sourceProfile: 'accepted-v1-contracts', targetProfile: 'accepted-v1-contracts', review: 'ip-20-e',
    dataCompatibility: 'same_profile', migrations: []}],
}, MIGRATION_REGISTRY);

export type ReleaseRelation = 'identity' | 'forward' | 'downgrade' | 'equal_precedence_distinct' | 'unknown';
type CompatibilityCode = 'INVALID_COMPATIBILITY_REGISTRY' | 'PACKAGE_VERSION_UNAVAILABLE' | 'UNSUPPORTED_SCHEMA_VERSION' |
  'INVALID_RELEASE_VERSION' | 'SOURCE_RELEASE_UNKNOWN' | 'TARGET_RELEASE_UNKNOWN' | 'RELEASE_DOWNGRADE' |
  'DISTINCT_BUILD_IDENTITY' | 'UPGRADE_EDGE_UNAVAILABLE' | 'DATA_MIGRATION_REQUIRED' | 'RECOGNIZED_IDENTITY' |
  'SUPPORTED_RESOURCE_TRANSITION';

export interface CompatibilityDecision {
  readonly relation: ReleaseRelation;
  readonly code: CompatibilityCode;
  readonly sourceProfile: string | null;
  readonly targetProfile: string | null;
  readonly edge: UpgradeEdge | null;
  readonly migration: 'unknown' | 'none_declared' | 'required';
}

export function assessCompatibility(registry: CompatibilityRegistry, source: unknown, target: unknown,
  manifestSchema: unknown): CompatibilityDecision {
  let relation: ReleaseRelation = 'unknown';
  let from: ReleaseDefinition | undefined;
  let to: ReleaseDefinition | undefined;
  const decision = (code: CompatibilityCode, migration: CompatibilityDecision['migration'] = 'unknown',
    edge: UpgradeEdge | null = null): CompatibilityDecision => Object.freeze({
    relation, code, sourceProfile: from?.profile.id ?? null, targetProfile: to?.profile.id ?? null, edge, migration,
  });
  if (!isCompatibilityRegistry(registry)) return decision('INVALID_COMPATIBILITY_REGISTRY');
  if (manifestSchema !== 1) return decision('UNSUPPORTED_SCHEMA_VERSION');
  if (target === null) return decision('PACKAGE_VERSION_UNAVAILABLE');
  try {
    const comparison = compareReleaseVersions(source, target);
    relation = comparison.exact ? 'identity' : comparison.precedence === 0 ? 'equal_precedence_distinct' :
      comparison.precedence === -1 ? 'forward' : 'downgrade';
  } catch (error) {
    if (error instanceof InfrastructureError && error.code === 'INVALID_RELEASE_VERSION') return decision(error.code);
    throw error;
  }
  from = registry.releases.find(r => r.version === source);
  to = registry.releases.find(r => r.version === target);
  if (relation === 'downgrade') return decision('RELEASE_DOWNGRADE');
  if (relation === 'equal_precedence_distinct') return decision('DISTINCT_BUILD_IDENTITY');
  if (!from) return decision('SOURCE_RELEASE_UNKNOWN');
  if (!to) return decision('TARGET_RELEASE_UNKNOWN');
  if (relation === 'identity') return decision('RECOGNIZED_IDENTITY', 'none_declared');
  const edge = registry.edges.find(e => e.from === from.version && e.to === to.version);
  if (!edge) return decision('UPGRADE_EDGE_UNAVAILABLE');
  return edge.dataCompatibility === 'same_profile' ? decision('SUPPORTED_RESOURCE_TRANSITION', 'none_declared', edge) :
    decision('DATA_MIGRATION_REQUIRED', 'required', edge);
}

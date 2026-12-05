import { dataDomain, isMigrationRegistry, MIGRATION_REGISTRY, schemaVersion } from './registry';
import type { MigrationRegistry, MigrationRoute } from './types';

/** Pure registry routing. The supplied numbers describe a question about contracts, not inspected data. */
export function resolveMigrationRoute(registry: MigrationRegistry, domain: unknown, fromVersion: unknown,
  toVersion: unknown): MigrationRoute {
  if (!isMigrationRegistry(registry)) return Object.freeze({status: 'incompatible', code: 'INVALID_MIGRATION_REGISTRY'});
  if (!dataDomain(domain) || !registry.schemas.some(schema => schema.domain === domain)) {
    return Object.freeze({status: 'unsupported', code: 'UNKNOWN_DATA_DOMAIN'});
  }
  const from = schemaVersion(fromVersion) && registry.schemas.find(s => s.domain === domain && s.version === fromVersion);
  const to = schemaVersion(toVersion) && registry.schemas.find(s => s.domain === domain && s.version === toVersion);
  if (!from || !to) return Object.freeze({status: 'unsupported', code: 'UNSUPPORTED_DATA_VERSION'});
  if (from.version > to.version) return Object.freeze({status: 'unavailable', code: 'MIGRATION_DOWNGRADE'});
  const steps = registry.steps.filter(step => step.domain === domain && step.from.version >= from.version &&
    step.to.version <= to.version);
  if (steps.length !== to.version - from.version) {
    return Object.freeze({status: 'unavailable', code: 'MIGRATION_ROUTE_UNAVAILABLE'});
  }
  return Object.freeze({status: steps.length ? 'available' : 'unchanged', registry: registry.identity,
    from, to, steps: Object.freeze(steps)});
}

export function planMigrationRoute(domain: unknown, fromVersion: unknown, toVersion: unknown): MigrationRoute {
  return resolveMigrationRoute(MIGRATION_REGISTRY, domain, fromVersion, toVersion);
}

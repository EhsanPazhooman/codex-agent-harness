export const DATA_DOMAINS = Object.freeze([
  'configuration', 'knowledge-records', 'semantic-graph', 'derived-source', 'derived-index', 'sync-metadata',
] as const);

export type DataDomain = typeof DATA_DOMAINS[number];

export interface SchemaIdentity {
  readonly domain: DataDomain;
  readonly version: number;
  readonly contract: string;
  readonly validator: string;
}

export interface MigrationStep {
  readonly id: string;
  readonly domain: DataDomain;
  readonly from: SchemaIdentity;
  readonly to: SchemaIdentity;
  readonly transformation: string;
  readonly preservation: string;
}

export interface MigrationRegistry {
  readonly id: string;
  readonly identity: string;
  readonly schemas: readonly SchemaIdentity[];
  readonly steps: readonly MigrationStep[];
}

export type MigrationRoute =
  | {readonly status: 'unchanged' | 'available'; readonly registry: string;
      readonly from: SchemaIdentity; readonly to: SchemaIdentity; readonly steps: readonly MigrationStep[]}
  | {readonly status: 'unsupported' | 'unavailable' | 'incompatible';
      readonly code: 'UNKNOWN_DATA_DOMAIN' | 'UNSUPPORTED_DATA_VERSION' | 'MIGRATION_ROUTE_UNAVAILABLE' |
        'MIGRATION_DOWNGRADE' | 'INVALID_MIGRATION_REGISTRY'};

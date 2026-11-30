import type { NodeKind, Origin, Evidence } from './models';
const raw = {
 CONTAINS: [['capability'], ['feature']], SPECIFIED_BY: [['feature'], ['requirement']], EXPOSED_BY: [['feature'], ['api']],
 IMPLEMENTED_AT: [['api','feature','requirement'], ['source_file','symbol']], DEFINED_AT: [['entity'], ['source_file','symbol']], DECLARED_IN: [['symbol','test'], ['source_file']], IMPORTS: [['source_file'], ['source_file']],
 DEPENDS_ON: [['source_file','symbol','entity','api','test'], ['source_file','symbol','entity','api']], MAPS_TO: [['entity'], ['database_table']], MAPPING_OF: [['database_mapping'], ['entity']], MAPS_COLUMN_IN: [['database_mapping'], ['database_table']], MODIFIES: [['migration'], ['database_table']], VERIFIED_BY: [['requirement'], ['test']], TESTED_BY: [['requirement','feature'], ['test']], READS: [['source_file','symbol','procedure'], ['database_table']], WRITES: [['source_file','symbol','procedure'], ['database_table']]
} as const satisfies Record<string, readonly [readonly NodeKind[], readonly NodeKind[]]>;
for (const value of Object.values(raw)) { Object.freeze(value[0]); Object.freeze(value[1]); Object.freeze(value); }
export const RELATIONS = Object.freeze(raw);
export type Relation = keyof typeof RELATIONS;
export const relationNames = (): readonly Relation[] => Object.freeze(Object.keys(RELATIONS) as Relation[]);
export function isRelation(value: unknown): value is Relation { return typeof value === 'string' && Object.hasOwn(RELATIONS, value); }
/** Unknown names return undefined, including inherited-property names. */
export function relationDefinition(relation: unknown): readonly [readonly NodeKind[], readonly NodeKind[]] | undefined { return isRelation(relation) ? RELATIONS[relation] : undefined; }
export function permitsEndpoints(relation: unknown, from: unknown, to: unknown): boolean { const d = relationDefinition(relation); return !!d && d[0].some(k => k === from) && d[1].some(k => k === to); }
export interface GraphEdge { from: string; relation: Relation; to: string; origin: Origin; evidence: Evidence[] }
export interface GraphDocument { schema_version: 1; edges: GraphEdge[] }

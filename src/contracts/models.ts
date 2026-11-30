export const PREFIXES = Object.freeze({ project: 'PRJ-', architecture: 'ARCH-', capability: 'CAP-', feature: 'FEAT-', requirement: 'REQ-', decision: 'DEC-', api: 'API-', entity: 'ENT-', database_table: 'TBL-', database_mapping: 'MAP-', migration: 'MIG-', procedure: 'PROC-' } as const);
export type RecordType = keyof typeof PREFIXES;
export const LIFECYCLE = Object.freeze(['draft', 'approved', 'implemented', 'verified', 'deprecated'] as const);
export type Lifecycle = typeof LIFECYCLE[number];
export const TRANSITIONS: Readonly<Record<Lifecycle, readonly Lifecycle[]>> = Object.freeze({ draft: Object.freeze(['approved'] as const), approved: Object.freeze(['implemented', 'deprecated'] as const), implemented: Object.freeze(['verified', 'approved', 'deprecated'] as const), verified: Object.freeze(['implemented', 'approved', 'deprecated'] as const), deprecated: Object.freeze([] as const) });
export const VERIFICATION = Object.freeze(['verified', 'partially_verified', 'unverified', 'stale', 'contradicted'] as const);
export type VerificationStatus = typeof VERIFICATION[number];
export const EVIDENCE_KINDS = Object.freeze(['source_review', 'ddl_review', 'test_run', 'runtime_observation'] as const);
export const EVIDENCE_RESULTS = Object.freeze(['supports', 'partial', 'refutes', 'inconclusive'] as const);
export const COVERAGE = Object.freeze(['reference_only', 'mapping_only', 'ddl_reviewed', 'deployed_metadata_reviewed'] as const);
export const CONSTRAINTS = Object.freeze(['primary_key', 'foreign_key', 'unique', 'check'] as const);
export type NonEmptyArray<T> = [T, ...T[]];
export interface EvidenceInput { path: string; hash: string }
interface EvidenceBase { path: string; hash: string; result: typeof EVIDENCE_RESULTS[number]; details: string; symbol?: string }
export type Evidence = EvidenceBase & ({ kind: 'source_review' | 'ddl_review'; inputs?: EvidenceInput[] } | { kind: 'test_run' | 'runtime_observation'; inputs: NonEmptyArray<EvidenceInput> });
interface Base<T extends RecordType> { schema_version: 1; id: string; type: T; title: string; description: string; evidence: Evidence[] }
export interface RecordModels {
  project: Base<'project'> & { scope_summary: string };
  architecture: Base<'architecture'> & { layers: string[] };
  capability: Base<'capability'>;
  feature: Base<'feature'>;
  requirement: Base<'requirement'> & { status: Lifecycle; acceptance_criteria: NonEmptyArray<string> };
  decision: Base<'decision'> & { rationale: string; consequences: string[] };
  api: Base<'api'> & { method: string; route: string; request?: string; response?: string };
  entity: Base<'entity'> & { properties: Array<{ name: string; type: string; nullable?: boolean }> };
  database_table: Base<'database_table'> & { schema?: string; name: string; schema_coverage: typeof COVERAGE[number]; columns: Array<{ name: string; type: string; nullable: boolean; default?: string }>; constraints: Array<{ type: typeof CONSTRAINTS[number]; columns: string[]; name?: string; details?: string }>; indexes: Array<{ columns: string[]; name?: string; unique?: boolean }> };
  database_mapping: Base<'database_mapping'> & { property: string; column: string; details?: string };
  migration: Base<'migration'> & { operation: string };
  procedure: Base<'procedure'> & { name: string; parameters: Array<{ name: string; type: string }> };
}
export type KnowledgeRecord = RecordModels[RecordType];
export type NodeKind = RecordType | 'source_file' | 'symbol' | 'test';
export type GraphNode = { kind: NodeKind; id: string };
export type Origin = 'structural_analysis' | 'semantic_review';

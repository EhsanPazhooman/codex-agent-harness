import type { NodeObservation } from '../graph/nodes';
import type { GraphEdge } from '../contracts/relations';

export type OccurrenceKind = 'import'|'import_type'|'import_side_effect'|'export_from'|'dynamic_import'|'import_equals'|'require_candidate';
export interface Unresolved { path:string; reason:string; position?:number; kind?:OccurrenceKind }
export interface FileOutcome { path:string; status:'parsed'|'partial'|'unavailable'|'unsupported'|'changed'|'error'; reason?:string }
export interface StructuralAnalysisResult {
 scope_fingerprint:string; inventory_complete:boolean; dependency_resolution:'not_attempted';
 files:FileOutcome[]; nodes:NodeObservation[]; edges:GraphEdge[]; unresolved:Unresolved[];
 counts:{attempts:number; bytes:number; read_chunks:number; parses:number; directory_entries:number; ast_nodes:number; occurrences:number};
}

import { canonicalJson, parseYaml, serializeYaml } from '../infrastructure/yaml';
import { normalizeRelative } from '../infrastructure/paths';
import { InfrastructureError } from '../infrastructure/errors';
import { PREFIXES, type Evidence, type KnowledgeRecord, type RecordModels, type RecordType, type Origin } from '../contracts/models';
import { parseIdentity, isWellFormedText } from '../contracts/identities';
import { permitsEndpoints, type GraphEdge, type GraphDocument } from '../contracts/relations';
import { schemaRegistry, SCHEMA_IDS } from './registry';

function invalid(): never { throw new InfrastructureError('INVALID_CONTRACT', 'Contract validation failed.'); }
function validated(name: string, input: unknown): any {
 let data; try { data = canonicalJson(input); } catch { return invalid(); }
 if (data && typeof data === 'object' && !Array.isArray(data) && typeof data.schema_version === 'number' && data.schema_version !== 1) throw new InfrastructureError('UNSUPPORTED_SCHEMA_VERSION', 'Unsupported schema version.');
 if (!schemaRegistry().validateSchemaOnly(name, data)) return invalid();
 return data;
}
function evidencePaths(e: Evidence): void { try { if (!isWellFormedText(e.path)) return invalid(); normalizeRelative(e.path); for (const i of e.inputs ?? []) { if (!isWellFormedText(i.path)) return invalid(); normalizeRelative(i.path); } } catch { invalid(); } }
export function validateEvidence(input: unknown): Evidence { const value: Evidence = validated('evidence', input); evidencePaths(value); return value; }
export function validateKnowledgeRecordType<T extends RecordType>(type: T, input: unknown): RecordModels[T] {
 if (typeof type !== 'string' || !Object.hasOwn(PREFIXES, type)) return invalid();
 const value: RecordModels[T] = validated(SCHEMA_IDS[type], input); for (const e of value.evidence) evidencePaths(e); return value;
}
export function validateKnowledgeRecord(input: unknown): KnowledgeRecord {
 let value; try { value = canonicalJson(input); } catch { return invalid(); }
 if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.type !== 'string' || !Object.hasOwn(PREFIXES, value.type)) return invalid();
 return validateKnowledgeRecordType(value.type as RecordType, value);
}
function edgeChecks(edge: GraphEdge, origin?: Origin): void { let from, to; try { from = parseIdentity(edge.from); to = parseIdentity(edge.to); } catch { return invalid(); } if (!permitsEndpoints(edge.relation, from.kind, to.kind)) throw new InfrastructureError('INVALID_RELATION_ENDPOINTS', 'Relation does not permit these endpoint kinds.'); if (origin !== undefined && edge.origin !== origin) invalid(); for (const e of edge.evidence) evidencePaths(e); }
export function validateGraphEdge(input: unknown, origin?: Origin): GraphEdge { const value: GraphEdge = validated('graph-edge', input); edgeChecks(value, origin); return value; }
export function validateGraphDocument(input: unknown, origin?: Origin): GraphDocument { if (origin !== undefined && origin !== 'structural_analysis' && origin !== 'semantic_review') return invalid(); const value: GraphDocument = validated('graph', input); for (const e of value.edges) edgeChecks(e, origin); return value; }
export function validateKnowledgeYaml(text: string): KnowledgeRecord { return validateKnowledgeRecord(parseYaml(text)); }
/** Internal distinction; the public diagnostic remains NOT_PERSISTABLE. */
export class PersistenceLimitError extends InfrastructureError {
 constructor() { super('NOT_PERSISTABLE', 'Data exceeds persistent YAML limits or cannot be serialized.'); }
}
function persistenceCheck(value: unknown): number { try { return Buffer.byteLength(serializeYaml(value), 'utf8'); } catch (e) { if (e instanceof InfrastructureError && e.code === 'YAML_LIMIT') throw new PersistenceLimitError(); throw new InfrastructureError('NOT_PERSISTABLE', 'Data exceeds persistent YAML limits or cannot be serialized.'); } }
/** Validated owned record and canonical size, for bounded collection builders. */
export function validateKnowledgeWithSerializedSize(input: unknown): {record: KnowledgeRecord; bytes: number} { const record = validateKnowledgeRecord(input); return {record, bytes:persistenceCheck(record)}; }
export function validateKnowledgeForPersistence(input: unknown): KnowledgeRecord { const value = validateKnowledgeRecord(input); persistenceCheck(value); return value; }
export function validateGraphForPersistence(input: unknown, origin?: Origin): GraphDocument { const value = validateGraphDocument(input, origin); persistenceCheck(value); return value; }

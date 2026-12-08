import { operationBudget } from '../resources/transaction-admission';
import { canonicalJson, parseYaml, serializeYaml, type ArtifactCodec } from '../infrastructure/yaml';
import { normalizeRelative } from '../infrastructure/paths';
import { InfrastructureError } from '../infrastructure/errors';
import { PREFIXES, type Evidence, type KnowledgeRecord, type RecordModels, type RecordType, type Origin } from '../contracts/models';
import { parseIdentity, isWellFormedText } from '../contracts/identities';
import { permitsEndpoints, type GraphEdge, type GraphDocument } from '../contracts/relations';
import { schemaRegistry, SCHEMA_IDS } from './registry';
import type { OperationBudget } from '../resources/budget';
import { ResourceLimitError, resourceFailure, type ResourceDiagnostic } from '../resources/policy';

function invalid(): never { throw new InfrastructureError('INVALID_CONTRACT', 'Contract validation failed.'); }
function checkedData(name: string, data: unknown, codec?: ArtifactCodec): any {
 if (data && typeof data === 'object' && !Array.isArray(data) && 'schema_version' in data &&
     typeof data.schema_version === 'number' && data.schema_version !== 1) throw new InfrastructureError('UNSUPPORTED_SCHEMA_VERSION', 'Unsupported schema version.');
 const registry = schemaRegistry();
 if (!(codec ? registry.validateOwnedSchema(name, data, codec) : registry.validateSchemaOnly(name, data))) return invalid();
 return data;
}
function capture(input: unknown, codec?: ArtifactCodec) {
 try { return canonicalJson(input, codec); }
 catch (error) {
  if (codec?.budget.policy.scaled && error instanceof ResourceLimitError) throw error;
  throw resourceFailure(error, 'INVALID_CONTRACT', 'Contract validation failed.');
 }
}
function validated(name: string, input: unknown, codec?: ArtifactCodec): any {
 const data = capture(input, codec);
 return checkedData(name, data, codec);
}
function evidencePaths(e: Evidence): void { try { if (!isWellFormedText(e.path)) return invalid(); normalizeRelative(e.path); for (const i of e.inputs ?? []) { if (!isWellFormedText(i.path)) return invalid(); normalizeRelative(i.path); } } catch { invalid(); } }
export function validateEvidence(input: unknown): Evidence { const value: Evidence = validated('evidence', input); evidencePaths(value); return value; }
export function validateKnowledgeRecordType<T extends RecordType>(type: T, input: unknown,
 budget = operationBudget('artifact.validate')): RecordModels[T] {
 if (typeof type !== 'string' || !Object.hasOwn(PREFIXES, type)) return invalid();
 return validateRecordData(type, capture(input, {artifact: 'knowledge_record', budget}), budget);
}
function validateRecordData<T extends RecordType>(type: T, data: unknown, budget: OperationBudget): RecordModels[T] {
 const value: RecordModels[T] = checkedData(SCHEMA_IDS[type], data, {artifact: 'knowledge_record', budget});
 for (const evidence of value.evidence) evidencePaths(evidence);
 return value;
}
function validateTypedKnowledge(value: unknown, budget: OperationBudget): KnowledgeRecord {
 if (!value || typeof value !== 'object' || Array.isArray(value) || !('type' in value) ||
     typeof value.type !== 'string' || !Object.hasOwn(PREFIXES, value.type)) return invalid();
 return validateRecordData(value.type as RecordType, value, budget);
}
export function validateKnowledgeRecord(input: unknown, budget = operationBudget('artifact.validate')): KnowledgeRecord {
 return validateTypedKnowledge(capture(input, {artifact: 'knowledge_record', budget}), budget);
}
function edgeChecks(edge: GraphEdge, origin?: Origin): void { let from, to; try { from = parseIdentity(edge.from); to = parseIdentity(edge.to); } catch { return invalid(); } if (!permitsEndpoints(edge.relation, from.kind, to.kind)) throw new InfrastructureError('INVALID_RELATION_ENDPOINTS', 'Relation does not permit these endpoint kinds.'); if (origin !== undefined && edge.origin !== origin) invalid(); for (const e of edge.evidence) evidencePaths(e); }
export function validateGraphEdge(input: unknown, origin?: Origin): GraphEdge { const value: GraphEdge = validated('graph-edge', input); edgeChecks(value, origin); return value; }
export function graphArtifact(origin?: Origin): 'structural_graph' | 'semantic_graph' {
 return origin === 'structural_analysis' ? 'structural_graph' : 'semantic_graph';
}
export function validateGraphDocument(input: unknown, origin?: Origin, budget = operationBudget('artifact.validate'), storageOrigin = origin): GraphDocument {
 if (origin !== undefined && origin !== 'structural_analysis' && origin !== 'semantic_review') return invalid();
 const codec = {artifact: graphArtifact(storageOrigin), budget};
 return validateGraphData(capture(input, codec), origin, codec);
}
function validateGraphData(data: unknown, origin: Origin | undefined, codec: ArtifactCodec): GraphDocument {
 const value: GraphDocument = checkedData('graph', data, codec);
 for (const edge of value.edges) edgeChecks(edge, origin);
 return value;
}
export function parseGraphArtifact(text: string, origin: Origin, budget = operationBudget('artifact.parse')): GraphDocument {
 if (origin !== 'structural_analysis' && origin !== 'semantic_review') return invalid();
 const codec = {artifact: graphArtifact(origin), budget};
 return validateGraphData(parseYaml(text, codec), origin, {...codec, budget: budget.child('artifact.validate')});
}
export function validateKnowledgeYaml(text: string, budget = operationBudget('artifact.parse')): KnowledgeRecord {
 return validateTypedKnowledge(parseYaml(text, {artifact: 'knowledge_record', budget}), budget.child('artifact.validate'));
}
/** Internal distinction; the public diagnostic remains NOT_PERSISTABLE. */
export class PersistenceLimitError extends InfrastructureError {
 constructor(public readonly resource?: Readonly<ResourceDiagnostic>) { super('NOT_PERSISTABLE', 'Data exceeds persistent YAML limits or cannot be serialized.'); }
}
function persistenceCheck(value: unknown, codec: ArtifactCodec): number {
 try { return Buffer.byteLength(serializeYaml(value, {...codec, budget: codec.budget.child('artifact.serialize')}), 'utf8'); }
 catch (error) {
  if (error instanceof InfrastructureError && error.code === 'YAML_LIMIT') {
   throw new PersistenceLimitError(error instanceof ResourceLimitError ? error.resource : undefined);
  }
  throw resourceFailure(error, 'NOT_PERSISTABLE', 'Data exceeds persistent YAML limits or cannot be serialized.');
 }
}
/** Validated owned record and canonical size, for bounded collection builders. */
export function validateKnowledgeWithSerializedSize(input: unknown, budget = operationBudget('artifact.validate')):
 {record: KnowledgeRecord; bytes: number} {
 const record = validateKnowledgeRecord(input, budget);
 return {record, bytes: persistenceCheck(record, {artifact: 'knowledge_record', budget})};
}
export function validateKnowledgeForPersistence(input: unknown, budget?: OperationBudget): KnowledgeRecord {
 return validateKnowledgeWithSerializedSize(input, budget).record;
}
export function validateGraphForPersistence(input: unknown, origin?: Origin, budget = operationBudget('artifact.validate'),
 storageOrigin = origin): GraphDocument {
 if (origin !== undefined && origin !== 'structural_analysis' && origin !== 'semantic_review') return invalid();
 const codec = {artifact: graphArtifact(storageOrigin), budget};
 const value = validateGraphData(capture(input, codec), origin, codec);
 persistenceCheck(value, codec);
 return value;
}

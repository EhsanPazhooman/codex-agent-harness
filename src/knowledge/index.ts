import { operationBudget } from '../resources/transaction-admission';
import { types } from 'node:util';
import { PREFIXES, type KnowledgeRecord, type RecordType } from '../contracts/models';
import { validateKnowledgeWithSerializedSize } from '../validation/validator';
import { normalizeRelative } from '../infrastructure/paths';
import { isWellFormedText } from '../contracts/identities';
import { InfrastructureError } from '../infrastructure/errors';
import { canonicalJson } from '../infrastructure/yaml';
import { compactJsonBytes } from '../context/compact-json';
import type { RecordProjectionData } from '../context/topology-types';
import { ownedEvidencePlan, type OwnedClaimPlan } from '../evidence/verification';
import type { QueryBudget } from '../context/budget';
import { reserve, reserveUnits } from '../context/selection-work';
import type { OperationBudget } from '../resources/budget';
import { resourceRegistry } from '../resources/policy';

export interface LocatedRecord { path: string; record: KnowledgeRecord }
export interface KnowledgeIndex { get(id: string): LocatedRecord | undefined; byType(type: RecordType): LocatedRecord[]; all(): LocatedRecord[] }

const projectionOwners = new WeakMap<KnowledgeIndex, {
 ids: ReadonlyMap<string, LocatedRecord>;
 ordered: readonly LocatedRecord[];
 projectId: string | undefined;
}>();

function projectionOwner(index: KnowledgeIndex) {
 return projectionOwners.get(index) ?? invalid();
}

export function indexedRecordEvidence(index: KnowledgeIndex, id: string, budget: QueryBudget): OwnedClaimPlan {
 const owner = projectionOwner(index);
 reserve(budget.charge(96));
 reserveUnits(budget, id.length, 12);
 const evidence = (owner.ids.get(id) ?? invalid()).record.evidence;
 let references = 0;
 for (const item of evidence) {
  reserve(budget.charge(16));
  references += 1 + (item.inputs?.length ?? 0);
 }
 return ownedEvidencePlan(evidence.length, references, i => evidence[i]);
}

export type DatabaseRecordView =
 {type: 'entity'; id: string; properties: {name: string}[]} |
 {type: 'database_table'; id: string; columns: {name: string}[]; constraints: {columns: string[]}[]; indexes: {columns: string[]}[]} |
 {type: 'database_mapping'; id: string; property: string; column: string} |
 {type: 'procedure'; parameters: {name: string}[]} | {type: 'migration'} | {type: 'other'};

/** Retains legacy record indices while projecting only data used by the IP-08 algorithm. */
export function ownedDatabaseRecords(index: KnowledgeIndex, budget: QueryBudget): DatabaseRecordView[] {
 function project<T, U>(values: readonly T[], cost: number, entry: (value: T) => U): U[] {
  reserve(budget.charge(32));
  const result: U[] = [];
  for (const value of values) {
   reserve(budget.charge(cost));
   result.push(entry(value));
  }
  return result;
 }
 const names = (values: readonly {name: string}[]) => project(values, 48, value => ({name: value.name}));
 const groups = (values: readonly {columns: readonly string[]}[]) =>
  project(values, 48, value => ({columns: project(value.columns, 16, column => column)}));
 return project(projectionOwner(index).ordered, 64, ({record}) => {
  switch (record.type) {
   case 'entity': return {type: record.type, id: record.id, properties: names(record.properties)};
   case 'database_table': return {type: record.type, id: record.id, columns: names(record.columns),
    constraints: groups(record.constraints), indexes: groups(record.indexes)};
   case 'database_mapping': return {type: record.type, id: record.id, property: record.property, column: record.column};
   case 'procedure': return {type: record.type, parameters: names(record.parameters)};
   case 'migration': return {type: record.type};
   default: return {type: 'other'};
  }
 });
}

/** Internal constant-size presence/identity lookup for the unique global record. */
export function ownedProjectId(index: KnowledgeIndex, reserve: (cost: number) => boolean): string | undefined | null {
 if (!reserve(32)) return null;
 return projectionOwner(index).projectId;
}

const projectionFields = Object.freeze({
 project: ['scope_summary'], architecture: ['layers'], capability: [], feature: [],
 requirement: ['status', 'acceptance_criteria'], decision: ['rationale', 'consequences'],
 api: ['method', 'route', 'request', 'response'], entity: ['properties'],
 database_table: ['schema', 'name', 'schema_coverage', 'columns', 'constraints', 'indexes'],
 database_mapping: ['property', 'column', 'details'], migration: ['operation'],
 procedure: ['name', 'parameters'],
} as const satisfies {[Kind in RecordType]: readonly (keyof Extract<RecordProjectionData, {type: Kind}>)[]});

const commonFields = ['id', 'type', 'title', 'description'] as const;

/** Fixed shallow view used exclusively inside this module. Nested schemas have no extra fields. */
function projectionView(index: KnowledgeIndex, id: string, reserve: (cost: number) => boolean): RecordProjectionData | null {
 if (id.length > Math.floor((Number.MAX_SAFE_INTEGER - 128) / 12) || !reserve(128 + 12 * id.length)) return null;
 const {record} = projectionOwner(index).ids.get(id) ?? invalid();
 const data: Record<string, unknown> = {};
 for (const field of [...commonFields, ...projectionFields[record.type]]) {
  if (!reserve(32)) return null;
  if (Object.hasOwn(record, field)) data[field] = record[field as keyof typeof record];
 }
 return data as RecordProjectionData;
}

/** Measures only the fixed projection. The one live plan owns a shallow bounded view. */
export function prepareOwnedProjection(index: KnowledgeIndex, id: string, reserve: (cost: number) => boolean):
 {bytes: number; copyWork: number; copy(): RecordProjectionData | null} | null {
 const view = projectionView(index, id, reserve);
 if (!view) return null;
 const bytes = compactJsonBytes(view, reserve);
 if (bytes === null || bytes > Math.floor(Number.MAX_SAFE_INTEGER / 24)) return null;
 // This covers cloning (including nested keys and containers) and final data serialization.
 const copyWork = 24 * bytes;
 return {bytes, copyWork, copy: () => reserve(copyWork) ? structuredClone(view) : null};
}
export const INDEX_MAX_RECORDS=resourceRegistry['knowledge.records'].legacy;
export const INDEX_MAX_BYTES=resourceRegistry['knowledge.canonical_bytes'].legacy;
export const INDEX_MAX_PATH_BYTES=resourceRegistry['knowledge.path_bytes'].legacy;
const dirs: Readonly<Record<string,RecordType>> = Object.freeze({architecture:'architecture',capabilities:'capability',features:'feature',requirements:'requirement',decisions:'decision',apis:'api','database/entities':'entity','database/tables':'database_table','database/mappings':'database_mapping','database/migrations':'migration','database/procedures':'procedure'});
const secret = /^(?:\.env.*|\.npmrc|\.netrc|\.pypirc|credentials(?:\..*)?|id_(?:rsa|dsa|ecdsa|ed25519)(?:\..*)?|.*\.(?:pem|key|p12|pfx))$/i;
const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;
function invalid():never {throw new InfrastructureError('INVALID_CONTRACT','Knowledge collection validation failed.');}
function location(input:unknown): {path:string; type:RecordType} {
 if(typeof input!=='string' || !isWellFormedText(input)) return invalid();
 try {if(normalizeRelative(input)!==input)return invalid();} catch {return invalid();}
 if(input==='project-knowledge/global.yaml')return {path:input,type:'project'};
 const match=/^project-knowledge\/(.+)\/([^/]+)$/.exec(input);
 if(!match || !Object.hasOwn(dirs,match[1]))return invalid();
 const name=match[2];if(name.startsWith('.') || !name.endsWith('.yaml') || secret.test(name))return invalid();
 return {path:input,type:dirs[match[1]]};
}
/** Indexes supplied records only; repository discovery completeness is established separately. */
export function createKnowledgeIndex(entries: readonly LocatedRecord[], budget?: OperationBudget): KnowledgeIndex {
 return createKnowledgeIndexWithPreflight(entries, undefined, budget);
}
/** Internal construction hook; the ordinary public index retains its existing behavior. */
export function createKnowledgeIndexWithPreflight(entries: readonly LocatedRecord[], preflight?: (record: unknown) => void,
 budget = operationBudget('knowledge.index')): KnowledgeIndex {
 if(!Array.isArray(entries) || types.isProxy(entries) || Object.getPrototypeOf(entries)!==Array.prototype)return invalid();
 const charge = (id: 'knowledge.records' | 'knowledge.canonical_bytes' | 'knowledge.path_bytes', amount: number) =>
  budget.charge(id, amount, 'KNOWLEDGE_LIMIT', 'Knowledge collection exceeds its limit.');
 charge('knowledge.records', entries.length);
 if(Object.getOwnPropertySymbols(entries).length || Object.getOwnPropertyNames(entries).length!==entries.length+1)return invalid();
 const records:LocatedRecord[]=[], ids=new Map<string,LocatedRecord>(), paths=new Set<string>();
 for(let i=0;i<entries.length;i++){
  const d=Object.getOwnPropertyDescriptor(entries,String(i));if(!d || !('value' in d) || !d.enumerable)return invalid();
  const entry=d.value;
  if(!entry || typeof entry!=='object' || types.isProxy(entry) || Array.isArray(entry) || (Object.getPrototypeOf(entry)!==Object.prototype && Object.getPrototypeOf(entry)!==null) || Object.getOwnPropertySymbols(entry).length)return invalid();
  const names=Object.getOwnPropertyNames(entry);if(names.length!==2 || !names.includes('path') || !names.includes('record'))return invalid();
  const pd=Object.getOwnPropertyDescriptor(entry,'path'),rd=Object.getOwnPropertyDescriptor(entry,'record');
  if(!pd || !rd || !pd.enumerable || !rd.enumerable || !('value' in pd) || !('value' in rd) || typeof pd.value!=='string')return invalid();
  charge('knowledge.path_bytes', Buffer.byteLength(pd.value,'utf8'));
  const loc=location(pd.value);
  if (preflight) preflight(rd.value);
  const {record,bytes:recordBytes}=validateKnowledgeWithSerializedSize(rd.value, budget.child('artifact.validate'));
  if(record.type!==loc.type)return invalid();
  charge('knowledge.canonical_bytes', recordBytes);
  const folded=loc.path.toLowerCase();if(ids.has(record.id) || paths.has(folded))throw new InfrastructureError('DUPLICATE_KNOWLEDGE','Duplicate Knowledge identity or location.');
  const owned={path:loc.path,record};ids.set(record.id,owned);paths.add(folded);records.push(owned);
 }
 records.sort((a,b)=>compare(a.record.id,b.record.id));
 const byType=new Map<RecordType,LocatedRecord[]>();for(const e of records){const group=byType.get(e.record.type)??[];group.push(e);byType.set(e.record.type,group);}
 const copy=(e:LocatedRecord):LocatedRecord=>({path:e.path,record:canonicalJson(e.record, {
  artifact: 'knowledge_record', budget: budget.child('knowledge.index'),
 }) as unknown as KnowledgeRecord});
 const index=Object.freeze({get(id:string){if(typeof id!=='string')return invalid();const e=ids.get(id);return e&&copy(e);},byType(type:RecordType){if(typeof type!=='string'||!Object.hasOwn(PREFIXES,type))return invalid();return (byType.get(type)??[]).map(copy);},all(){return records.map(copy);}});
 projectionOwners.set(index,{ids,ordered:records,projectId:byType.get('project')?.[0].record.id});
 return index;
}

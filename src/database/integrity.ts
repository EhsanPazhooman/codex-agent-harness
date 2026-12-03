import { ownedDatabaseEdges, ownedUnifiedGraph, unifiedContext, type UnifiedEdge, type UnifiedGraph } from '../graph/merge';
import { ownedKnowledge } from '../graph/nodes';
import { isWellFormedText } from '../contracts/identities';
import type { KnowledgeRecord, Origin } from '../contracts/models';
import { InfrastructureError } from '../infrastructure/errors';
import { ownedDatabaseRecords, type DatabaseRecordView } from '../knowledge/index';
import type { QueryBudget } from '../context/budget';
import { compactJsonBytes } from '../context/compact-json';
import { reserve, reserveUnits } from '../context/selection-work';

export interface DatabaseDiagnostic {code:string;record:number;field:string;index?:number;reference?:number}
export interface ResolvedMapping {mapping:string;entity:string;property:string;table:string;column:string;entityOrigins:Origin[];tableOrigins:Origin[]}
export interface DatabaseModel {mappings:ResolvedMapping[];counts:{entities:number;tables:number;mappings:number;migrations:number;procedures:number}}
export type DatabaseIntegrityResult = {ok:true;model:DatabaseModel}|{ok:false;diagnostics:DatabaseDiagnostic[]};
const MAX_WORK=100000,MAX_DIAGNOSTICS=1000,MAX_OUTPUT=1048576;
function limit():never{throw new InfrastructureError('DATABASE_LIMIT','Database validation exceeds its resource limit.');}
function invalid():never{throw new InfrastructureError('INVALID_CONTRACT','Invalid database validation context.');}
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
/** Validates recorded database references within the graph's exact owned context. */
export function validateDatabaseIntegrity(graph:UnifiedGraph):DatabaseIntegrityResult {
 const state=ownedUnifiedGraph(graph);if(!state)return invalid();const knowledge=ownedKnowledge(state.nodes);if(!knowledge)return invalid();
 return validate(knowledge.all().map(x=>x.record),state.edges);
}

type Summary = {ok:true} | {ok:false; diagnosticCount:number};
export function summarizeDatabaseIntegrity(graph: UnifiedGraph, budget: QueryBudget): Summary {
 const nodes = unifiedContext(graph) ?? invalid();
 const knowledge = ownedKnowledge(nodes) ?? invalid();
 const records = ownedDatabaseRecords(knowledge, budget);
 return validate(records, ownedDatabaseEdges(graph, budget), budget);
}

type RecordView = DatabaseRecordView | KnowledgeRecord;
type EdgeView = Pick<UnifiedEdge,'from'|'relation'|'to'|'origins'>;
function validate(records: readonly RecordView[], edges: readonly EdgeView[]): DatabaseIntegrityResult;
function validate(records: readonly RecordView[], edges: readonly EdgeView[], budget: QueryBudget): Summary;
function validate(records: readonly RecordView[], edges: readonly EdgeView[], budget?: QueryBudget): DatabaseIntegrityResult | Summary {
 const diagnostics: DatabaseDiagnostic[] = [];
 let work=0,diagnosticBytes=0;
 const charge = (amount: number) => {if (budget) reserve(budget.charge(amount));};
 const text = (value: string, rate = 24) => {if (budget) reserveUnits(budget,value.length,rate);};
 const size = (value: object): number => {
  if (!budget) return Buffer.byteLength(JSON.stringify(value));
  const measured=compactJsonBytes(value, amount => budget.charge(amount));
  reserve(measured !== null);
  return measured!;
 };
 const visit=()=>{if(++work>MAX_WORK)limit();charge(64);};
 function add(code:string,record:number,field:string,index?:number,reference?:number):void{
  charge(192);
  if(diagnostics.length>=MAX_DIAGNOSTICS)limit();const d:DatabaseDiagnostic={code,record,field};if(index!==undefined)d.index=index;if(reference!==undefined)d.reference=reference;
  diagnosticBytes+=size(d)+1;if(Buffer.byteLength('{"ok":false,"diagnostics":[]}')+diagnosticBytes-1>MAX_OUTPUT)limit();diagnostics.push(d);
 }
 function name(value:string,record:number,field:string,index?:number,reference?:number):boolean{
  text(value,48);
  if(!isWellFormedText(value)||value.trim().length===0){add('INVALID_NAME',record,field,index,reference);return false;}return true;
 }
 const entities=new Map<string,Set<string>>(),tables=new Map<string,Set<string>>();
 const counts={entities:0,tables:0,mappings:0,migrations:0,procedures:0};
 for(let r=0;r<records.length;r++){
  const item=records[r];visit();
  if(item.type==='entity'){
   counts.entities++;const members=new Set<string>();text(item.id);entities.set(item.id,members);
   item.properties.forEach((v,i)=>{visit();if(name(v.name,r,'properties',i)){if(members.has(v.name))add('DUPLICATE_MEMBER',r,'properties',i);members.add(v.name);}});
  }else if(item.type==='database_table'){
   counts.tables++;const members=new Set<string>();text(item.id);tables.set(item.id,members);
   item.columns.forEach((v,i)=>{visit();if(name(v.name,r,'columns',i)){if(members.has(v.name))add('DUPLICATE_MEMBER',r,'columns',i);members.add(v.name);}});
   for(const field of ['constraints','indexes'] as const)item[field].forEach((part,i)=>{visit();const seen=new Set<string>();part.columns.forEach((column,j)=>{visit();if(!name(column,r,field,i,j))return;if(seen.has(column))add('DUPLICATE_REFERENCE',r,field,i,j);seen.add(column);if(!members.has(column))add('UNRESOLVED_COLUMN',r,field,i,j);});});
  }else if(item.type==='procedure'){
   counts.procedures++;const names=new Set<string>();item.parameters.forEach((v,i)=>{visit();if(name(v.name,r,'parameters',i)){if(names.has(v.name))add('DUPLICATE_MEMBER',r,'parameters',i);names.add(v.name);}});
  }else if(item.type==='migration')counts.migrations++;
  else if(item.type==='database_mapping'){counts.mappings++;name(item.property,r,'property');name(item.column,r,'column');}
 }
 const links=new Map<string,{entity:{id:string;origins:Origin[]}[];table:{id:string;origins:Origin[]}[]}>();
 for(const e of edges){visit();if(e.relation!=='MAPPING_OF'&&e.relation!=='MAPS_COLUMN_IN')continue;text(e.from);let group=links.get(e.from);if(!group)links.set(e.from,group={entity:[],table:[]});group[e.relation==='MAPPING_OF'?'entity':'table'].push({id:e.to,origins:[...e.origins]});}
 for(let r=0;r<records.length;r++){
  const item=records[r];if(item.type!=='database_mapping')continue;visit();text(item.id);const targets=links.get(item.id);
  const a=targets?.entity??[],b=targets?.table??[];
  if(a.length!==1)add(a.length?'AMBIGUOUS_MAPPING_ENDPOINT':'MISSING_MAPPING_ENDPOINT',r,'entity');
  if(b.length!==1)add(b.length?'AMBIGUOUS_MAPPING_ENDPOINT':'MISSING_MAPPING_ENDPOINT',r,'table');
  if (a.length===1){text(a[0].id);text(item.property);}
  if (b.length===1){text(b[0].id);text(item.column);}
  if(a.length===1 && isWellFormedText(item.property) && item.property.trim() && !entities.get(a[0].id)?.has(item.property))add('UNRESOLVED_PROPERTY',r,'property');
  if(b.length===1 && isWellFormedText(item.column) && item.column.trim() && !tables.get(b[0].id)?.has(item.column))add('UNRESOLVED_COLUMN',r,'column');
 }
 if (budget && diagnostics.length) return {ok:false, diagnosticCount:diagnostics.length};
 diagnostics.sort((a,b)=>a.record-b.record||cmp(a.field,b.field)||(a.index??-1)-(b.index??-1)||(a.reference??-1)-(b.reference??-1)||cmp(a.code,b.code));
 if(diagnostics.length){
  const result:DatabaseIntegrityResult={ok:false,diagnostics};
  if(Buffer.byteLength(JSON.stringify(result),'utf8')>MAX_OUTPUT)limit();return result;
 }
 // A second pass projects only the selected successful result. The first pass
 // already charged each mapping visit and established exactly one target each.
 const mappings:ResolvedMapping[]=[];let metadata=0;
 const resultBase=size({ok:true,model:{mappings:[],counts}});
 for(const item of records){
  charge(32);
  if(item.type!=='database_mapping')continue;
  text(item.id);
  const targets=links.get(item.id)!;const a=targets.entity[0],b=targets.table[0];
  const resolved={mapping:item.id,entity:a.id,property:item.property,table:b.id,column:item.column,entityOrigins:a.origins,tableOrigins:b.origins};
  metadata+=size(resolved)+1;if(resultBase+metadata-1>MAX_OUTPUT)limit();
  if (!budget) mappings.push(resolved);
 }
 if (budget) return {ok:true};
 const result:DatabaseIntegrityResult={ok:true,model:{mappings,counts}};
 if(Buffer.byteLength(JSON.stringify(result),'utf8')>MAX_OUTPUT)limit();return result;
}

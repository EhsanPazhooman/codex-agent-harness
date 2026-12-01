import { PREFIXES, type KnowledgeRecord, type RecordType } from '../contracts/models';
import { validateKnowledgeWithSerializedSize } from '../validation/validator';
import { normalizeRelative } from '../infrastructure/paths';
import { isWellFormedText } from '../contracts/identities';
import { InfrastructureError } from '../infrastructure/errors';
import { canonicalJson } from '../infrastructure/yaml';

export interface LocatedRecord { path: string; record: KnowledgeRecord }
export interface KnowledgeIndex { get(id: string): LocatedRecord | undefined; byType(type: RecordType): LocatedRecord[]; all(): LocatedRecord[] }
export const INDEX_MAX_RECORDS=1000, INDEX_MAX_BYTES=16*1024*1024, INDEX_MAX_PATH_BYTES=1024*1024;
const dirs: Readonly<Record<string,RecordType>> = Object.freeze({architecture:'architecture',capabilities:'capability',features:'feature',requirements:'requirement',decisions:'decision',apis:'api','database/entities':'entity','database/tables':'database_table','database/mappings':'database_mapping','database/migrations':'migration','database/procedures':'procedure'});
const secret = /^(?:\.env.*|\.npmrc|\.netrc|\.pypirc|credentials(?:\..*)?|id_(?:rsa|dsa|ecdsa|ed25519)(?:\..*)?|.*\.(?:pem|key|p12|pfx))$/i;
const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;
function invalid():never {throw new InfrastructureError('INVALID_CONTRACT','Knowledge collection validation failed.');}
function limit():never {throw new InfrastructureError('KNOWLEDGE_LIMIT','Knowledge collection exceeds its limit.');}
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
export function createKnowledgeIndex(entries: readonly LocatedRecord[]): KnowledgeIndex { return createKnowledgeIndexWithPreflight(entries); }
/** Internal construction hook; the ordinary public index retains its existing behavior. */
export function createKnowledgeIndexWithPreflight(entries: readonly LocatedRecord[], preflight?: (record: unknown) => void): KnowledgeIndex {
 if(!Array.isArray(entries) || Object.getPrototypeOf(entries)!==Array.prototype)return invalid();
 if(entries.length>INDEX_MAX_RECORDS)return limit();
 if(Object.getOwnPropertySymbols(entries).length || Object.getOwnPropertyNames(entries).length!==entries.length+1)return invalid();
 const records:LocatedRecord[]=[], ids=new Map<string,LocatedRecord>(), paths=new Set<string>(); let bytes=0,pathBytes=0;
 for(let i=0;i<entries.length;i++){
  const d=Object.getOwnPropertyDescriptor(entries,String(i));if(!d || !('value' in d) || !d.enumerable)return invalid();
  const entry=d.value;
  if(!entry || typeof entry!=='object' || Array.isArray(entry) || (Object.getPrototypeOf(entry)!==Object.prototype && Object.getPrototypeOf(entry)!==null) || Object.getOwnPropertySymbols(entry).length)return invalid();
  const names=Object.getOwnPropertyNames(entry);if(names.length!==2 || !names.includes('path') || !names.includes('record'))return invalid();
  const pd=Object.getOwnPropertyDescriptor(entry,'path'),rd=Object.getOwnPropertyDescriptor(entry,'record');
  if(!pd || !rd || !pd.enumerable || !rd.enumerable || !('value' in pd) || !('value' in rd) || typeof pd.value!=='string')return invalid();
  pathBytes+=Buffer.byteLength(pd.value,'utf8');if(pathBytes>INDEX_MAX_PATH_BYTES)return limit();
  const loc=location(pd.value);
  if (preflight) preflight(rd.value);
  const {record,bytes:recordBytes}=validateKnowledgeWithSerializedSize(rd.value);
  if(record.type!==loc.type)return invalid();bytes+=recordBytes;if(bytes>INDEX_MAX_BYTES)return limit();
  const folded=loc.path.toLowerCase();if(ids.has(record.id) || paths.has(folded))throw new InfrastructureError('DUPLICATE_KNOWLEDGE','Duplicate Knowledge identity or location.');
  const owned={path:loc.path,record};ids.set(record.id,owned);paths.add(folded);records.push(owned);
 }
 records.sort((a,b)=>compare(a.record.id,b.record.id));
 const byType=new Map<RecordType,LocatedRecord[]>();for(const e of records){const group=byType.get(e.record.type)??[];group.push(e);byType.set(e.record.type,group);}
 const copy=(e:LocatedRecord):LocatedRecord=>({path:e.path,record:canonicalJson(e.record) as unknown as KnowledgeRecord});
 return Object.freeze({get(id:string){if(typeof id!=='string')return invalid();const e=ids.get(id);return e&&copy(e);},byType(type:RecordType){if(typeof type!=='string'||!Object.hasOwn(PREFIXES,type))return invalid();return (byType.get(type)??[]).map(copy);},all(){return records.map(copy);}});
}

import { operationBudget } from '../resources/transaction-admission';
import * as fs from 'node:fs/promises';
import { DirectoryObservationIndex, resolveProjectRoot, resolveRelative, type ProjectRoot } from '../infrastructure/paths';
import { readBytes, MAX_FILE_BYTES } from '../infrastructure/filesystem';
import { hashBytes } from '../infrastructure/hashing';
import { performance } from 'node:perf_hooks';
import { scanSourceInventory } from '../source/inventory';
import { InfrastructureError } from '../infrastructure/errors';
import { preflightStructure } from '../graph/preflight';
import { validateSourceInventory, validateSourceInventoryForPersistence } from '../source/state-validation';
import { serializeYaml } from '../infrastructure/yaml';
import { buildNodeIndex } from '../graph/nodes';
import { validateGraphReferences, isGraphPersistenceLimit, graphResourceDiagnostic } from '../graph/validation';
import { parseStructure, limit, type Budget, type PrivateOccurrence } from './typescript';
import { parseSfc, type SfcBudget } from './vue';
import { makeIdentity } from '../contracts/identities';
import type { StructuralAnalysisResult } from './types';
import type { SourceInventory } from '../contracts/source';
import type { NodeObservation } from '../graph/nodes';
import type { GraphEdge } from '../contracts/relations';
import { OperationBudget } from '../resources/budget';
import { resourceRegistry, ResourceLimitError, type EffectivePolicy } from '../resources/policy';

const MAX_OUTPUT=resourceRegistry['analysis.result_bytes'].legacy;
const cmp=(a:string,b:string):number => a < b ? -1 : a > b ? 1 : 0;
interface OwnedContext {operation:OperationBudget; directoryIndex?:DirectoryObservationIndex;mixed:boolean; sfcWork:SfcBudget; testWork:{bindings:number;calls:number;fact_bytes:number}; root:ProjectRoot; rootIdentity:Identity; inventory:SourceInventory; occurrences:readonly PrivateOccurrence[]; eligible:ReadonlySet<string>; nodes:readonly NodeObservation[]; edges:readonly GraphEdge[]}
const retained=new WeakMap<object, OwnedContext>();
/** Internal detached inspection only; literal import targets remain private. */
export function ownedAnalyzerContext(input:unknown): {root:ProjectRoot; rootIdentity:Identity; inventory:SourceInventory; occurrence_count:number} {
 const state=typeof input==='object' && input!==null ? retained.get(input) : undefined;
 if(!state) throw new InfrastructureError('INVALID_CONTRACT','Invalid analyzer context.');
 return {root:{...state.root},rootIdentity:{...state.rootIdentity},inventory:structuredClone(state.inventory),occurrence_count:state.occurrences.length};
}
function invalid():never { throw new InfrastructureError('INVALID_CONTRACT','Invalid analyzer input.'); }
function analyzerLimit(error?:unknown):never {
 if(error instanceof ResourceLimitError)throw error.withCode('ANALYZER_LIMIT','Analyzer resource limit exceeded.');
 return limit();
}
function graphLimit(result:ReturnType<typeof validateGraphReferences>, operation:OperationBudget):never {
 const resource=graphResourceDiagnostic(result);
 if(resource&&operation.policy.scaled)throw new ResourceLimitError('ANALYZER_LIMIT','Analyzer resource limit exceeded.',resource);
 return limit();
}
function isLimit(e:unknown):boolean {return e instanceof InfrastructureError && ['ANALYZER_LIMIT','DIRECTORY_LIMIT','GRAPH_LIMIT','YAML_LIMIT'].includes(e.code);}
type Identity={dev:number;ino:number;mtimeMs:number;ctimeMs:number;size:number};
function same(a:Identity,b:Identity):boolean {return a.dev===b.dev && a.ino===b.ino && a.mtimeMs===b.mtimeMs && a.ctimeMs===b.ctimeMs && a.size===b.size;}
/** Caller is responsible for associating the inventory with this project; v1 does not authenticate that association. */
export async function analyzeTypeScriptSources(inputRoot:ProjectRoot,inputInventory:unknown):Promise<StructuralAnalysisResult> { return analyzeSources(inputRoot,inputInventory,false); }
/** Analyze JS, TS and Vue in one owned intake and shared budget. */
export async function analyzeStructuralSources(inputRoot:ProjectRoot,inputInventory:unknown):Promise<StructuralAnalysisResult> { return analyzeSources(inputRoot,inputInventory,true); }
async function analyzeSources(inputRoot:ProjectRoot,inputInventory:unknown,mixed:boolean,recognizeTests=false,operation=operationBudget('analysis.structure'),directoryIndex?:DirectoryObservationIndex):Promise<StructuralAnalysisResult> {
 const MAX_BYTES=operation.limit('analysis.source_bytes'), MAX_ENTRIES=operation.limit('analysis.directory_entries');
 const MAX_OUTPUT=operation.limit('analysis.result_bytes');
 try {
  preflightStructure(inputRoot,MAX_OUTPUT);
  if(!operation.policy.scaled){preflightStructure(inputInventory,MAX_OUTPUT);serializeYaml(inputInventory);}
 } catch(e) { if(isLimit(e)) limit(); return invalid(); }
 if(!inputRoot || typeof inputRoot!=='object' || Object.keys(inputRoot).length!==1 || typeof inputRoot.canonical!=='string') return invalid();
 const captured=inputRoot.canonical;
 const inventory=operation.policy.scaled ? validateSourceInventory(inputInventory,operation) : validateSourceInventoryForPersistence(inputInventory);
 const selected=inventory.files.filter(file => (file.language==='javascript'||file.language==='typescript'||(mixed&&file.language==='vue')) && file.read_status==='hashed');
 chargeAnalysis('analysis.files',0,selected.length,operation);
 const selectedBytes=selected.reduce((sum,file)=>sum+file.size_bytes!,0);
 if(selectedBytes>MAX_BYTES)chargeAnalysis('analysis.source_bytes',0,selectedBytes,operation);
 const resolved=await resolveProjectRoot(captured); if(resolved.canonical!==captured) return invalid();
 const root=Object.freeze({canonical:captured});
 let directoryEntries=0, bytes=0, attempts=0, readCalls=0, parses=0;
 const budget:Budget={operation,ast:0,occurrences:0,symbols:0,diagnostics:0};
 const sfcBudget:SfcBudget={units:0,blocks:0,characters:0};
 const result:StructuralAnalysisResult={scope_fingerprint:inventory.scope_fingerprint,inventory_complete:inventory.complete,dependency_resolution:'not_attempted',files:[],nodes:[],edges:[],unresolved:[],counts:{attempts:0,bytes:0,read_chunks:0,parses:0,directory_entries:0,ast_nodes:0,occurrences:0}};
 const privateOccurrences:PrivateOccurrence[]=[]; const eligible=new Set<string>();
 let outputBytes=chargeAnalysis('analysis.result_bytes',0,Buffer.byteLength(JSON.stringify(result),'utf8'),operation);
 const charge=(value:unknown, previous:number):void=>{outputBytes=chargeAnalysis('analysis.result_bytes',outputBytes,Buffer.byteLength(JSON.stringify(value),'utf8')+(previous ? 1 : 0),operation);};
 const countEntry=()=>{directoryEntries=directoryIndex?directoryEntries+1:chargeAnalysis('analysis.directory_entries',directoryEntries,1,operation);};
 async function pathOf(p:string):Promise<string> {return p ? resolveRelative(root,p,false,MAX_ENTRIES,countEntry,directoryIndex) : root.canonical;}
 async function dirIdentity(p:string):Promise<Identity> {
  const abs=await pathOf(p); const stat=await fs.lstat(abs);
  if(stat.isSymbolicLink()||!stat.isDirectory()||(!p && await fs.realpath(abs)!==root.canonical)) throw new InfrastructureError('DIRECTORY_CHANGED','Directory changed.');
  return stat;
 }
 const rootIdentity=await dirIdentity('');
 function checkDirectory(known: Identity | undefined, current: Identity): void {
  if(!known || !same(known,current))throw new InfrastructureError('DIRECTORY_CHANGED','Directory changed.');
 }
 async function checkedParentWalk(parent:string, observe:(p:string,identity:Identity)=>void):Promise<void> {
  if(!parent)return;
  await resolveRelative(root,parent,false,MAX_ENTRIES,countEntry,directoryIndex,(p,stat)=>{
   if(!stat.isDirectory())throw new InfrastructureError('DIRECTORY_CHANGED','Directory changed.');
   observe(p,stat);
  });
 }
 async function checkDirs(dirs:Map<string,Identity>,parent:string):Promise<void> {
  if(directoryIndex){
   checkDirectory(rootIdentity,await dirIdentity(''));
   await checkedParentWalk(parent,(p,stat)=>checkDirectory(dirs.get(p),stat));
  } else {
   for(const [p,identity] of dirs)checkDirectory(identity,await dirIdentity(p));
  }
 }
 for(const file of inventory.files) {
  const outcome:StructuralAnalysisResult['files'][number]={path:file.path,status:'unsupported'};
  if(file.language!=='javascript'&&file.language!=='typescript'&&!(mixed&&file.language==='vue')) {charge(outcome,result.files.length);result.files.push(outcome);continue;}
  if(file.read_status!=='hashed') {outcome.status='unavailable';outcome.reason=file.read_status;charge(outcome,result.files.length);result.files.push(outcome);continue;}
  attempts++;
  if(file.size_bytes! > MAX_BYTES-bytes) chargeAnalysis('analysis.source_bytes',bytes,file.size_bytes!,operation);
  try {
   const dirs=new Map<string,Identity>([['',rootIdentity]]); const segments=file.path.split('/'); segments.pop();
   const parent=segments.join('/');
   if(directoryIndex)await checkedParentWalk(parent,(p,stat)=>dirs.set(p,stat));
   else {
    let p='';
    for(const segment of segments) {p=p?`${p}/${segment}`:segment;dirs.set(p,await dirIdentity(p));}
   }
   await checkDirs(dirs,parent);
   const absolute=await pathOf(file.path); const before=await fs.lstat(absolute);
   if(before.isSymbolicLink()||!before.isFile()) throw new InfrastructureError('FILE_READ_FAILURE','Invalid source.');
   await checkDirs(dirs,parent);
   const data=await readBytes(root,file.path,{kind:'source',scope:inventory.scope},Math.min(MAX_FILE_BYTES,MAX_BYTES-bytes),MAX_ENTRIES,countEntry,{dev:before.dev,ino:before.ino},{maxBytes:MAX_BYTES-bytes,onRead:n=>{bytes=chargeAnalysis('analysis.source_bytes',bytes,n,operation);readCalls++;},distinguishInvalidUtf8:true,distinguishChanges:true,beforeContentRead:()=>checkDirs(dirs,parent)},directoryIndex);
   const after=await fs.lstat(absolute); await checkDirs(dirs,parent);
   if(!after.isFile()||after.isSymbolicLink()||!same(before,after)||data.length!==file.size_bytes||hashBytes(data)!==file.hash) {outcome.status='changed';outcome.reason='observation_changed';}
   else {
    let source:string;
    try {source=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data);} catch {throw new InfrastructureError('INVALID_UTF8','Invalid source encoding.');}
    parses++; const parsed=file.language==='vue'?parseSfc(file.path,file.hash!,source,budget,sfcBudget,MAX_OUTPUT-outputBytes,recognizeTests):parseStructure(file.path,file.hash!,source,budget,MAX_OUTPUT-outputBytes,recognizeTests?{recognizeTests:true}:undefined);
    outcome.status=parsed.failed?'error':parsed.unresolved.length?'partial':'parsed'; if(parsed.failed) outcome.reason=parsed.unresolved[0]?.reason ?? 'syntax_error'; else eligible.add(file.path);
    for(const detail of parsed.details){
     const id=makeIdentity('symbol',file.path,detail);
     const node={id,kind:'symbol' as const,source_hash:file.hash!};
     const edge={from:id,relation:'DECLARED_IN' as const,to:makeIdentity('source_file',file.path),origin:'structural_analysis' as const,evidence:[]};
     charge(node,result.nodes.length);result.nodes.push(node);charge(edge,result.edges.length);result.edges.push(edge);
    }
    for(const detail of parsed.testDetails??[]){
     const id=makeIdentity('test',file.path,detail);
     const node={id,kind:'test' as const,source_hash:file.hash!};
     const edge={from:id,relation:'DECLARED_IN' as const,to:makeIdentity('source_file',file.path),origin:'structural_analysis' as const,evidence:[]};
     charge(node,result.nodes.length);result.nodes.push(node);charge(edge,result.edges.length);result.edges.push(edge);
    }
    for(const diag of parsed.unresolved){charge(diag,result.unresolved.length);result.unresolved.push(diag);}
    privateOccurrences.push(...parsed.occurrences);
   }
  } catch(e) {
   if(isLimit(e)) analyzerLimit(e);
   try { if(!same(rootIdentity,await dirIdentity(''))) throw new Error(); } catch(rootError) { if(isLimit(rootError)) analyzerLimit(rootError); throw new InfrastructureError('INVALID_PROJECT_ROOT','Project root changed or is inaccessible.'); }
   if (!(e instanceof InfrastructureError) && !(e instanceof Error && 'code' in e)) throw e;
   if(e instanceof InfrastructureError && e.code==='ANALYZER_PARSER') throw e;
   const changed=e instanceof InfrastructureError&&e.code==='FILE_CHANGED';
   outcome.status=changed?'changed':'unavailable';
   const reasons:Record<string,string>={FILE_CHANGED:'observation_changed',INVALID_UTF8:'invalid_utf8',BINARY_SOURCE:'binary',FILE_TOO_LARGE:'oversized',FILE_NOT_FOUND:'source_missing',SYMLINK_REJECTED:'link_rejected',PATH_CASE_COLLISION:'case_collision',PATH_CASE_MISMATCH:'case_mismatch',DIRECTORY_CHANGED:'directory_changed'};
   outcome.reason=e instanceof InfrastructureError ? reasons[e.code] ?? 'source_unavailable' : 'source_unavailable';
  }
  charge(outcome,result.files.length);result.files.push(outcome);
 }
 result.nodes.sort((a,b)=>cmp(a.id,b.id)); result.edges.sort((a,b)=>cmp(a.from,b.from)||cmp(a.relation,b.relation)||cmp(a.to,b.to));
 result.unresolved.sort((a,b)=>cmp(a.path,b.path)||(a.position??-1)-(b.position??-1)||cmp(a.reason,b.reason)||cmp(a.kind??'',b.kind??''));
 result.counts={attempts,bytes,read_chunks:readCalls,parses,directory_entries:directoryEntries,ast_nodes:budget.ast,occurrences:budget.occurrences};
 chargeAnalysis('analysis.result_bytes',outputBytes,Buffer.byteLength(JSON.stringify(result),'utf8')-outputBytes,operation);
 try {const index=buildNodeIndex([],inventory,result.nodes,operation.child('analysis.graph')); const validation=validateGraphReferences({schema_version:1,edges:result.edges},'structural_analysis',index);if(!validation.ok) {if(isGraphPersistenceLimit(validation) || (operation.policy.scaled&&graphResourceDiagnostic(validation)) || validation.diagnostics.some(d=>d.code==='GRAPH_LIMIT')) graphLimit(validation,operation); if(validation.diagnostics.some(d=>d.code==='NOT_PERSISTABLE')) throw new InfrastructureError('NOT_PERSISTABLE','Graph cannot be persisted.'); return invalid();}} catch(e) {if(isLimit(e)) analyzerLimit(e);throw e;}
 retained.set(result,{operation,directoryIndex,mixed,sfcWork:{...sfcBudget},testWork:{bindings:budget.testBindings??0,calls:budget.testCalls??0,fact_bytes:budget.testFactBytes??0},root,rootIdentity:{dev:rootIdentity.dev,ino:rootIdentity.ino,size:rootIdentity.size,mtimeMs:rootIdentity.mtimeMs,ctimeMs:rootIdentity.ctimeMs},inventory,occurrences:privateOccurrences,eligible,nodes:result.nodes.map(n=>({...n})),edges:result.edges.map(e=>({...e,evidence:[]}))}); return result;
}
import * as ts from 'typescript';
import { posix as virtualPath } from 'node:path';
import { normalizeRelative } from '../infrastructure/paths';
import { sourceDecision, type SourceScope } from '../infrastructure/scope';
import { parseObservedConfig } from './config';
import { chargeAnalysis, chargeLogical, admitImportEdge } from './work-budget';

export interface ModuleResolutionOutcome { path:string; kind:string; position:number; target?:string; reason?:string }
export interface ModuleResolutionResult { dependency_resolution:'attempted'|'config_unavailable'; profile:'node10'|'bundler'|'none'; outcomes:ModuleResolutionOutcome[]; edges:GraphEdge[]; counts:{callbacks:number; logical_bytes:number; resolutions:number; config_bytes:number; config_read_chunks:number; config_directory_entries:number} }
/** Resolve only against the exact, privately owned analysis snapshot. */
export async function resolveTypeScriptImports(analysis:unknown, options?:{configPath?:string}):Promise<ModuleResolutionResult> {
 const state=typeof analysis==='object'&&analysis!==null ? retained.get(analysis) : undefined;
 if(!state) throw new InfrastructureError('INVALID_CONTRACT','Invalid analyzer context.');
 const ownedState=state;
 const operation=state.operation.child('analysis.resolve');
 const MAX_ENTRIES=operation.limit('analysis.directory_entries');
 const directoryIndex=state.directoryIndex;
 let configPath:string|undefined;
 if(options!==undefined){
  if(!options||typeof options!=='object'||Array.isArray(options)||(Object.getPrototypeOf(options)!==Object.prototype&&Object.getPrototypeOf(options)!==null)||Object.getOwnPropertySymbols(options).length) return invalid();
  const names=Object.getOwnPropertyNames(options);if(names.some(n=>n!=='configPath')) return invalid();
  for(const name of names){const d=Object.getOwnPropertyDescriptor(options,name);if(!d||!d.enumerable||!('value'in d)||typeof d.value!=='string'||d.value.length>4096||Buffer.byteLength(d.value,'utf8')>4096) return invalid();}
  if(names.length){configPath=Object.getOwnPropertyDescriptor(options,'configPath')!.value;try{normalizeRelative(configPath!)}catch{return invalid()}if(!['tsconfig.json','jsconfig.json'].includes(virtualPath.basename(configPath!))||configPath!.split('/').some(x=>x.toLowerCase()==='node_modules'))return invalid();}
 }
 const prefix='/__harness__/';let callbacks=0,logical=0,resolutions=0;
 const chargeKey=(value:string)=>{if(value.length>4096)limit();const size=Buffer.byteLength(value,'utf8');if(size>4096)limit();logical=chargeLogical(logical,size,operation);};
 const rawSafe=(value:string):boolean=>{if(value.length>4096||Buffer.byteLength(value,'utf8')>4096||value.includes('\\')||value.includes(':')||value.includes('//')||value.startsWith('/'))return false;for(const part of value.split('/')){if(!part||part==='.'||part==='..')continue;const component=part.replace(/\*/g,'x');try{normalizeRelative(component);}catch{return false;}if(component.toLowerCase()==='node_modules'||sourceDecision(component,ownedState.inventory.scope).reason==='mandatory security exclusion')return false;}return true;};
 let profile:'node10'|'bundler'='node10'; let explicitBaseUrl=false;let configBytes=0,configReadChunks=0,configDirectoryEntries=0; let compilerOptions:ts.CompilerOptions={moduleResolution:ts.ModuleResolutionKind.Node10,noLib:true};
 if(configPath!==undefined){
  chargeKey(configPath);
  const entry=ownedState.inventory.files.find(f=>f.path===configPath&&f.language==='json'&&f.read_status==='hashed');
  let failure='config_unavailable';let data:Buffer|undefined;
  if(entry&&sourceDecision(configPath,ownedState.inventory.scope).allowed){
   const count=()=>{configDirectoryEntries=directoryIndex?configDirectoryEntries+1:chargeAnalysis('analysis.directory_entries',configDirectoryEntries,1,operation);};
   const directory=async(p:string)=>{const a=p?await resolveRelative(ownedState.root,p,false,MAX_ENTRIES,count,directoryIndex):ownedState.root.canonical;const st=await fs.lstat(a);if(st.isSymbolicLink()||!st.isDirectory()||(!p&&await fs.realpath(a)!==ownedState.root.canonical))throw new Error();return st;};
   try{
    if(!same(ownedState.rootIdentity,await directory('')))throw new Error();
    const dirs=new Map<string,Identity>([['',ownedState.rootIdentity]]);const parts=configPath.split('/');parts.pop();let cur='';for(const part of parts){cur=cur?`${cur}/${part}`:part;dirs.set(cur,await directory(cur));}
    const check=async()=>{for(const [p,id] of dirs)if(!same(id,await directory(p)))throw new Error()};await check();
    const absolute=await resolveRelative(ownedState.root,configPath,false,MAX_ENTRIES,count,directoryIndex),before=await fs.lstat(absolute);if(before.isSymbolicLink()||!before.isFile())throw new Error();
    data=await readBytes(ownedState.root,configPath,{kind:'source',scope:ownedState.inventory.scope},MAX_FILE_BYTES,MAX_ENTRIES,count,{dev:before.dev,ino:before.ino},{maxBytes:MAX_FILE_BYTES+1,onRead:n=>{configBytes+=n;if(operation.policy.scaled)chargeAnalysis('analysis.source_bytes',0,n,operation);configReadChunks++;},distinguishInvalidUtf8:true,distinguishChanges:true,beforeContentRead:check},directoryIndex);
    const after=await fs.lstat(absolute);await check();if(!same(before,after)||data.length!==entry.size_bytes||hashBytes(data)!==entry.hash){failure='config_changed';data=undefined;}
   }catch(e){if(isLimit(e))analyzerLimit(e);if(e instanceof InfrastructureError&&e.code==='FILE_CHANGED')failure='config_changed';data=undefined;}
  }
  if(data){
   let text:string;try{text=new TextDecoder('utf-8',{fatal:true}).decode(data);}catch{text='';data=undefined;failure='invalid_config';}
   if(data){const parsed=parseObservedConfig(text!);if(!parsed.ok){failure=parsed.reason;data=undefined;}else{
    const raw=parsed.compilerOptions;const baseDir=virtualPath.dirname(prefix+configPath);const mode=typeof raw.moduleResolution==='string'?raw.moduleResolution.toLowerCase():'node10';profile=mode==='bundler'?'bundler':'node10';
    const safe=(v:string,origin=baseDir):string|undefined=>{if(!rawSafe(v))return;const value=virtualPath.resolve(origin,v);if(value!=='/__harness__'&&!value.startsWith(prefix))return;const rel=value.slice(prefix.length);if(rel){try{normalizeRelative(rel.replace(/\*/g,'x'));}catch{return}if(rel.split('/').some(x=>x.toLowerCase()==='node_modules'))return;if(sourceDecision(rel.replace(/\*/g,'x'),ownedState.inventory.scope).reason==='mandatory security exclusion')return;}return value;};
    explicitBaseUrl=raw.baseUrl!==undefined;if(explicitBaseUrl)chargeKey(raw.baseUrl as string);const base=raw.baseUrl===undefined?baseDir:safe(raw.baseUrl as string);if(!base){failure='unsupported_config';data=undefined;}else{
     const paths=raw.paths as Record<string,string[]>|undefined;let valid=true;if(paths)for(const [key,targets] of Object.entries(paths)){chargeKey(key);for(const target of targets)chargeKey(target);if(key.length>4096||key.includes('\\')||key.includes(':')||key.startsWith('/'))valid=false;try{normalizeRelative(key.replace(/\*/g,'x'));}catch{valid=false;}for(const target of targets)if(!safe(target,base))valid=false;}
     if(!valid){failure='unsupported_config';data=undefined;}else{compilerOptions={moduleResolution:profile==='bundler'?ts.ModuleResolutionKind.Bundler:ts.ModuleResolutionKind.Node10,module:typeof raw.module==='string'?(raw.module.toLowerCase()==='preserve'?ts.ModuleKind.Preserve:raw.module.toLowerCase()==='esnext'?ts.ModuleKind.ESNext:ts.ModuleKind.CommonJS):(profile==='bundler'?ts.ModuleKind.ESNext:ts.ModuleKind.CommonJS),noLib:true,baseUrl:base,...(paths?{paths}: {})};}
    }
   }}
  }
  if(!data){const outcomes:ModuleResolutionOutcome[]=[];let size=0;for(const o of ownedState.occurrences){const item={path:o.path,kind:o.kind,position:o.position,reason:failure};size=chargeAnalysis('analysis.result_bytes',size,Buffer.byteLength(JSON.stringify(item),'utf8')+1,operation);if(operation.policy.scaled)chargeAnalysis('analysis.resolutions',outcomes.length,1,operation);outcomes.push(item);}const failed:ModuleResolutionResult={dependency_resolution:'config_unavailable',profile:'none',outcomes,edges:[],counts:{callbacks:0,logical_bytes:logical,resolutions:0,config_bytes:configBytes,config_read_chunks:configReadChunks,config_directory_entries:configDirectoryEntries}};chargeAnalysis('analysis.result_bytes',size,Buffer.byteLength(JSON.stringify(failed),'utf8')-size,operation);return failed;}
 }
 const files=new Map<string,string>();const observed=new Map<string,string>();const folded=new Map<string,string>();const dirs=new Set<string>(['/__harness__']);const foldedDirs=new Map<string,string>([['/__harness__','/__harness__']]);
 function charge(v:string):boolean {callbacks=chargeAnalysis('analysis.resolver_callbacks',callbacks,1,operation);if(v.length>4096)limit();const n=Buffer.byteLength(v,'utf8');logical=chargeLogical(logical,n,operation);if(n>4096)limit();return true;}
 for(const f of ownedState.inventory.files){chargeKey(f.path);chargeKey(f.path.toLowerCase());const virtual=prefix+f.path;chargeKey(virtual);observed.set(f.path,f.read_status);folded.set(f.path.toLowerCase(),f.path);if(ownedState.eligible.has(f.path)&&f.language!=='vue'&&!f.path.split('/').some(x=>x.toLowerCase()==='node_modules'))files.set(virtual,f.path);let d=virtualPath.dirname(virtual);while(d.startsWith('/__harness__')){chargeKey(d);if(dirs.has(d))break;chargeKey(d.toLowerCase());dirs.add(d);foldedDirs.set(d.toLowerCase(),d);d=virtualPath.dirname(d);}}
 const pathPatterns=Object.keys(compilerOptions.paths??{});
 // Match TypeScript 5.9.3: exact first, then longest nonoverlapping wildcard prefix;
 // equal-length prefixes keep their first insertion order. Both passes are charged.
 function patternMatches(pattern:string,spec:string):boolean {
  const star=pattern.indexOf('*');if(star<0)return pattern===spec;
  const prefix=pattern.slice(0,star),suffix=pattern.slice(star+1);
  return spec.length>=prefix.length+suffix.length&&spec.startsWith(prefix)&&spec.endsWith(suffix);
 }
 function selectAlias(spec:string,checkEligibility:boolean):string|undefined {
  if(checkEligibility){let found=false;for(const pattern of pathPatterns){chargeKey(pattern);chargeKey(spec);if(patternMatches(pattern,spec)){found=true;break;}}if(!found)return;}
  let selected:string|undefined,rank=-1;
  for(const pattern of pathPatterns){chargeKey(pattern);chargeKey(spec);if(patternMatches(pattern,spec)){const star=pattern.indexOf('*'),priority=star<0?Number.MAX_SAFE_INTEGER:star;if(priority>rank){rank=priority;selected=pattern;}}}
  return selected;
 }
 const outcomes:ModuleResolutionOutcome[]=[];const edgeMap=new Map<string,GraphEdge>();let projectedBytes=0;
 const chargeOutput=(v:unknown)=>{projectedBytes=chargeAnalysis('analysis.result_bytes',projectedBytes,Buffer.byteLength(JSON.stringify(v),'utf8')+1,operation);};
 for(const occ of ownedState.occurrences){
  const out:ModuleResolutionOutcome={path:occ.path,kind:occ.kind,position:occ.position};const spec=occ.specifier;let selectedAlias:string|undefined;
  let specBytes=0;if(spec!==undefined&&spec.length<=4096){specBytes=Buffer.byteLength(spec,'utf8');if(specBytes<=4096){logical=chargeLogical(logical,specBytes,operation);}}
  if(!ownedState.eligible.has(occ.path)||occ.path.split('/').some(x=>x.toLowerCase()==='node_modules')){out.reason='importer_unavailable';}
  else if(occ.kind==='require_candidate')out.reason='shadowable_require';
  else if(occ.kind==='import_equals'&&profile==='bundler')out.reason='unsupported_syntax';
  else if(spec===undefined)out.reason='nonliteral_target';
  else if(spec.length>4096||specBytes>4096)out.reason='specifier_limit';
  else if(spec.startsWith('node:'))out.reason='external_reference';
  else if(spec.split('/').some(part=>part.toLowerCase()==='node_modules'))out.reason='excluded_target';
  else if(!rawSafe(spec))out.reason='unsafe_target';
  else if(ownedState.mixed&&spec.toLowerCase().endsWith('.vue'))out.reason='unsupported_vue_target';
  else if(!spec.startsWith('./')&&!spec.startsWith('../')&&!explicitBaseUrl&&!(selectedAlias=selectAlias(spec,true)))out.reason='external_reference';
  else {
   let unsafeAlias=false,aliasLimit=false,unsupportedSubstitution=false,matchedAlias=false,vueAlias=false;
   if(!spec.startsWith('./')&&!spec.startsWith('../')&&compilerOptions.paths){
    const selected=selectedAlias??selectAlias(spec,false);
    if(selected){matchedAlias=true;const i=selected.indexOf('*'),capture=i<0?'':spec.slice(i,spec.length-(selected.length-i-1));
     for(const target of compilerOptions.paths[selected]){
      chargeKey(target);chargeKey(capture);
      // TypeScript uses replacement-string semantics. Reject its special tokens before
      // expansion rather than materializing an arbitrarily larger substituted string.
      if(capture&&target.includes('*')&&/\$(?:\$|&|`|')/.test(capture)){unsupportedSubstitution=true;break;}
      const replaces=!!capture&&target.includes('*');
      if((replaces?target.length+capture.length-1:target.length)>4096||(replaces?Buffer.byteLength(target,'utf8')+Buffer.byteLength(capture,'utf8')-1:Buffer.byteLength(target,'utf8'))>4096){aliasLimit=true;break;}
      const expanded=replaces?target.replace('*',capture):target;chargeKey(expanded);
      if(ownedState.mixed&&expanded.toLowerCase().endsWith('.vue'))vueAlias=true;
      if(!rawSafe(expanded)){unsafeAlias=true;break;}
      const resolved=virtualPath.resolve(compilerOptions.baseUrl??'/__harness__',expanded);if(resolved!=='/__harness__'&&!resolved.startsWith(prefix)){unsafeAlias=true;break;}
     }
    }
   }
   const attempted=spec.startsWith('.')?virtualPath.resolve(virtualPath.dirname(prefix+occ.path),spec):prefix+spec;
   if(unsupportedSubstitution)out.reason='unsupported_substitution';
   else if(aliasLimit)out.reason='candidate_limit';
   else if(unsafeAlias||!attempted.startsWith(prefix))out.reason='unsafe_target';
   else if(vueAlias)out.reason='unsupported_vue_target';
   else {
    let hazard:string|undefined;
    function candidate(p:string,isDirectory=false,alreadyCharged=false):string|undefined {if(!alreadyCharged)charge(p);if(p==='/__harness__'&&isDirectory)return '';if(!p.startsWith(prefix)||!rawSafe(p.slice(prefix.length))){hazard??='unsafe_target';return;}const normalized=virtualPath.normalize(p);if(!normalized.startsWith(prefix)){hazard??='unsafe_target';return;}const relative=normalized.slice(prefix.length);try{normalizeRelative(relative);}catch{hazard??='unsafe_target';return;}if(relative.split('/').some(x=>x.toLowerCase()==='node_modules')){hazard??='excluded_target';return;}if(relative==='package.json'||relative.endsWith('/package.json'))return relative;const decision=sourceDecision(relative,ownedState.inventory.scope);if(!decision.allowed&&(!isDirectory||decision.reason!=='not included')){hazard??='excluded_target';return;}return relative;}
   const host:ts.ModuleResolutionHost={
     fileExists(p){const rel=candidate(p);if(!rel)return false;if(rel.endsWith('/package.json')||rel==='package.json'){if(observed.has(rel))hazard??='unsupported_package_metadata';return false;}if(files.has(prefix+rel))return true;if(observed.has(rel))hazard??='target_unavailable';else if(folded.has(rel.toLowerCase()))hazard??='case_mismatch';return false;},
     directoryExists(p){charge(p);if(p==='/'||p.split('/').some(part=>part.toLowerCase()==='node_modules'))return false;const rel=candidate(p,true,true);if(rel===undefined)return false;const n=rel?prefix+rel:'/__harness__';if(!dirs.has(n)&&foldedDirs.has(n.toLowerCase()))hazard??='case_mismatch';return dirs.has(n);},
     readFile(p){candidate(p);return undefined;},realpath(p){return candidate(p)!==undefined?p:'/__harness__';},getCurrentDirectory(){charge('/__harness__');return '/__harness__';},useCaseSensitiveFileNames:true
    };
    resolutions++;const found=ts.resolveModuleName(spec,prefix+occ.path,compilerOptions,host).resolvedModule;
    const resolvedName=found?.resolvedFileName;if(resolvedName)chargeKey(resolvedName);if(resolvedName&&(!resolvedName.startsWith(prefix)||!rawSafe(resolvedName.slice(prefix.length))||virtualPath.normalize(resolvedName)!==resolvedName))hazard??='unsafe_target';
    const target=resolvedName&&!hazard?files.get(resolvedName):undefined;
    if(hazard)out.reason=hazard;
    else if(!target)out.reason=matchedAlias?'unresolved_alias':'missing_observation';
    else {out.target=makeIdentity('source_file',target);const from=makeIdentity('source_file',occ.path);const key=JSON.stringify([from,out.target]);if(!edgeMap.has(key)){admitImportEdge(edgeMap.size,operation);const edge:GraphEdge={from,relation:'IMPORTS',to:out.target,origin:'structural_analysis',evidence:[]};chargeOutput(edge);edgeMap.set(key,edge);}}
   }
  }
  chargeAnalysis('analysis.resolutions',outcomes.length,1,operation);chargeOutput(out);outcomes.push(out);
 }
 outcomes.sort((a,b)=>cmp(a.path,b.path)||a.position-b.position||cmp(a.kind,b.kind));const edges=[...edgeMap.values()].sort((a,b)=>cmp(a.from,b.from)||cmp(a.to,b.to));
 const index=buildNodeIndex([],ownedState.inventory,ownedState.nodes,operation.child('analysis.graph'));const validation=validateGraphReferences({schema_version:1,edges:[...ownedState.edges,...edges]},'structural_analysis',index);
 if(!validation.ok){if(isGraphPersistenceLimit(validation)||(operation.policy.scaled&&graphResourceDiagnostic(validation))||validation.diagnostics.some(x=>x.code==='GRAPH_LIMIT'))graphLimit(validation,operation);if(validation.diagnostics.some(x=>x.code==='NOT_PERSISTABLE'))throw new InfrastructureError('NOT_PERSISTABLE','Graph cannot be persisted.');return invalid();}
 const result:ModuleResolutionResult={dependency_resolution:'attempted',profile,outcomes,edges,counts:{callbacks,logical_bytes:logical,resolutions,config_bytes:configBytes,config_read_chunks:configReadChunks,config_directory_entries:configDirectoryEntries}};chargeAnalysis('analysis.result_bytes',projectedBytes,Buffer.byteLength(JSON.stringify(result),'utf8')-projectedBytes,operation);return result;
}
import { mergeGraphDocuments } from '../graph/merge';
import { createGraphIndex } from '../graph/index';
import { calculateSourceCoverage } from '../source/coverage';
import type { LocatedRecord } from '../knowledge/index';

export interface ProjectStructuralResult {
 scope_fingerprint:string; inventory_complete:boolean; files:StructuralAnalysisResult['files'];
 nodes:NodeObservation[]; edges:GraphEdge[]; diagnostics:StructuralAnalysisResult['unresolved'];
 dependency_resolution:ModuleResolutionResult['dependency_resolution']; profile:ModuleResolutionResult['profile']; outcomes:ModuleResolutionOutcome[];
 counts:StructuralAnalysisResult['counts']; sfc_work:SfcBudget; test_work:{bindings:number;calls:number;fact_bytes:number}; resolution_counts:ModuleResolutionResult['counts'];
 candidates:{path:string;hash:string;levels:('structural'|'dependency')[];reason?:string;dependency_reason?:string}[];
 capability_counts:{recognized_tests:number;test_gaps:number;unsupported_tests:number;ambiguous_tests:number;parsed:number;partial:number;unsupported:number;changed:number;error:number;unavailable:number};
}
interface ProjectOwned {operation:OperationBudget;inventory:SourceInventory;nodes:NodeObservation[];edges:GraphEdge[]}
const projectContexts=new WeakMap<object,ProjectOwned>();
function projectState(result:unknown):ProjectOwned {const state=typeof result==='object'&&result!==null?projectContexts.get(result):undefined;if(!state)return invalid();return state;}
/** Mixed structural analysis with narrow static test recognition. */
export async function analyzeProjectStructure(root:ProjectRoot,inventory:unknown,options?:{configPath?:string}):Promise<ProjectStructuralResult> {
 return analyzeProject(root,inventory,options,operationBudget('analysis.structure'));
}
async function analyzeProject(root:ProjectRoot,inventory:unknown,options:{configPath?:string}|undefined,operation:OperationBudget):Promise<ProjectStructuralResult> {
 let configPath:string|undefined;
 if(options!==undefined){
  if(!options||typeof options!=='object'||Array.isArray(options)||(Object.getPrototypeOf(options)!==Object.prototype&&Object.getPrototypeOf(options)!==null)||Object.getOwnPropertySymbols(options).length)return invalid();
  const keys=Object.getOwnPropertyNames(options);if(keys.some(k=>k!=='configPath'))return invalid();
  if(keys.length){const d=Object.getOwnPropertyDescriptor(options,'configPath');if(!d||!d.enumerable||!('value'in d)||typeof d.value!=='string'||d.value.length>4096||Buffer.byteLength(d.value,'utf8')>4096)return invalid();configPath=d.value;try{normalizeRelative(configPath!)}catch{return invalid()}if(!['tsconfig.json','jsconfig.json'].includes(virtualPath.basename(configPath!))||configPath!.split('/').some(x=>x.toLowerCase()==='node_modules'))return invalid();}
 }
 const directoryIndex=operation.policy.scaled?new DirectoryObservationIndex({budget:operation,phase:'analysis'}):undefined;
 let analysis:StructuralAnalysisResult;
 let resolved:ModuleResolutionResult;
 try {
  analysis=await analyzeSources(root,inventory,true,true,operation,directoryIndex);
  resolved=await resolveTypeScriptImports(analysis,configPath===undefined?undefined:{configPath});
 } finally {
  directoryIndex?.clear();
 }
 const state=retained.get(analysis)!;
 let projectionLowerBound=0;
 for(const list of [state.nodes,state.edges,resolved.edges,analysis.files,analysis.unresolved,resolved.outcomes])for(const value of list){projectionLowerBound=chargeAnalysis('analysis.result_bytes',projectionLowerBound,Buffer.byteLength(JSON.stringify(value),'utf8')+1,operation);}
 const nodes=state.nodes.map(n=>({...n})),edges=[...state.edges,...resolved.edges].map(e=>({...e,evidence:[]}));
 edges.sort((a,b)=>cmp(a.from,b.from)||cmp(a.relation,b.relation)||cmp(a.to,b.to));
 const candidates:ProjectStructuralResult['candidates']=[];
 const filesByPath=new Map(analysis.files.map(f=>[f.path,f]));
 const gapPaths=new Set(analysis.unresolved.filter(x=>!['resolution_not_attempted','nonliteral_target','shadowable_require_not_attempted'].includes(x.reason)).map(x=>x.path));
 const importSummary=new Map<string,{count:number;allResolved:boolean}>();
 for(const item of resolved.outcomes){let summary=importSummary.get(item.path);if(!summary)importSummary.set(item.path,summary={count:0,allResolved:true});summary.count++;if(item.target===undefined)summary.allResolved=false;}
 for(const file of state.inventory.files){if(file.read_status!=='hashed')continue;const outcome=filesByPath.get(file.path);
  const levels:('structural'|'dependency')[]=[];
  if((file.language==='javascript'||file.language==='typescript')&&outcome&&(outcome.status==='parsed'||outcome.status==='partial')&&!gapPaths.has(file.path)){levels.push('structural');const imports=importSummary.get(file.path);if(resolved.dependency_resolution==='attempted'&&imports&&imports.count>0&&imports.allResolved)levels.push('dependency');}
  const summary=importSummary.get(file.path);const dependencyReason=resolved.dependency_resolution!=='attempted'?'config_unavailable':!summary?'no_imports':!summary.allResolved?'unresolved_imports':undefined;
  const candidate={path:file.path,hash:file.hash!,levels,...(levels.length?{}:{reason:file.language==='csharp'?'agent_needed':file.language==='vue'?'vue_semantics_unsupported':file.language!=='javascript'&&file.language!=='typescript'?'unsupported_language':'analysis_gap'}),...(!levels.includes('dependency')?{dependency_reason:levels.includes('structural')?(dependencyReason??'analysis_gap'):'structural_gap'}:{})};projectionLowerBound=chargeAnalysis('analysis.result_bytes',projectionLowerBound,Buffer.byteLength(JSON.stringify(candidate),'utf8')+1,operation);candidates.push(candidate);
 }
 const capability_counts={recognized_tests:nodes.filter(n=>n.kind==='test').length,test_gaps:analysis.unresolved.filter(x=>x.reason.includes('test_')).length,unsupported_tests:analysis.unresolved.filter(x=>x.reason.startsWith('unsupported_test_')).length,ambiguous_tests:analysis.unresolved.filter(x=>x.reason.startsWith('ambiguous_test_')).length,parsed:0,partial:0,unsupported:0,changed:0,error:0,unavailable:0};
 for(const file of analysis.files)capability_counts[file.status]++;
 const result:ProjectStructuralResult={scope_fingerprint:analysis.scope_fingerprint,inventory_complete:analysis.inventory_complete,files:analysis.files.map(f=>({...f})),nodes,edges,diagnostics:analysis.unresolved.map(d=>({...d})),dependency_resolution:resolved.dependency_resolution,profile:resolved.profile,outcomes:resolved.outcomes.map(o=>({...o})),counts:{...analysis.counts},sfc_work:{...state.sfcWork},test_work:{...state.testWork},resolution_counts:{...resolved.counts},candidates,capability_counts};
 chargeAnalysis('analysis.result_bytes',projectionLowerBound,Buffer.byteLength(JSON.stringify(result),'utf8')-projectionLowerBound,operation);
 projectContexts.set(result,{operation,inventory:state.inventory,nodes:state.nodes.map(n=>({...n})),edges:edges.map(e=>({...e,evidence:[]}))});return result;
}
/** Build a graph using only the exact privately owned analysis snapshot. */
export function buildAnalyzedGraph(result:unknown,records:unknown,semanticDocument?:unknown) {
 const state=projectState(result);const index=buildNodeIndex(records as readonly LocatedRecord[],state.inventory,state.nodes,state.operation.child('analysis.graph'));
 const structural=validateGraphReferences({schema_version:1,edges:state.edges},'structural_analysis',index);
 if(!structural.ok){if(isGraphPersistenceLimit(structural)||(state.operation.policy.scaled&&graphResourceDiagnostic(structural))||structural.diagnostics.some(x=>x.code==='GRAPH_LIMIT'))graphLimit(structural,state.operation);if(structural.diagnostics.some(x=>x.code==='NOT_PERSISTABLE'))throw new InfrastructureError('NOT_PERSISTABLE','Graph cannot be persisted.');throw new InfrastructureError('INVALID_CONTRACT','Structural graph validation failed.');}
 const semantic=validateGraphReferences(semanticDocument===undefined?{schema_version:1,edges:[]}:semanticDocument,'semantic_review',index);
 if(!semantic.ok){if(isGraphPersistenceLimit(semantic)||(state.operation.policy.scaled&&graphResourceDiagnostic(semantic))||semantic.diagnostics.some(x=>x.code==='GRAPH_LIMIT'))graphLimit(semantic,state.operation);if(semantic.diagnostics.some(x=>x.code==='NOT_PERSISTABLE'))throw new InfrastructureError('NOT_PERSISTABLE','Graph cannot be persisted.');throw new InfrastructureError('INVALID_CONTRACT','Semantic graph validation failed.');}
 const graph=mergeGraphDocuments(structural.graph,semantic.graph);return {nodes:index,graph,index:createGraphIndex(index,graph)};
}
/** Accepted review coverage uses only an explicit accepted baseline. */
export function calculateAnalyzedCoverage(result:unknown,context:unknown,baseline:unknown|null){const state=projectState(result);try{preflightStructure(context,MAX_OUTPUT);if(baseline!==null)preflightStructure(baseline,MAX_OUTPUT)}catch(e){if(isLimit(e))limit();return invalid()}return calculateSourceCoverage(state.inventory,context,baseline);}

/** Read-only laboratory pipeline. Policy is an explicit trusted capability, never project configuration. */
export async function analyzeLaboratoryProject(root:ProjectRoot,scope:SourceScope,policy:EffectivePolicy,
 options?:{configPath?:string},records:readonly LocatedRecord[]=[],semanticDocument?:unknown) {
 const operation=new OperationBudget('analysis.structure',policy);
 if(!policy.laboratory)throw new InfrastructureError('INVALID_RESOURCE_POLICY','A laboratory policy is required.');
 const started=performance.now();
 const inventory=await scanSourceInventory(root,scope,{},operation);
 const discovered=performance.now();
 const analysis=await analyzeProject(root,inventory,options,operation);
 const analyzed=performance.now();
 const graph=buildAnalyzedGraph(analysis,records,semanticDocument);
 return {inventory,analysis,graph,budget:operation,
  timings:{discovery_ms:discovered-started,analysis_ms:analyzed-discovered,graph_ms:performance.now()-analyzed}};
}

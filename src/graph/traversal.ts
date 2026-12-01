import { relationNames, isRelation, type Relation } from '../contracts/relations';
import type { GraphNode, Origin } from '../contracts/models';
import { InfrastructureError } from '../infrastructure/errors';
import { verifyUnifiedEdge } from './verification';
import type { VerificationStatus } from '../contracts/models';
import type { VerificationWarning } from '../contracts/verification';
import { graphIndexContext, traversalCursor, type GraphIndex } from './index';

export interface TraversalOptions {direction?:'forward'|'reverse'|'both';relations?:readonly Relation[];maxDepth?:number;maxNodes?:number;maxExaminedEdges?:number;maxReturnedEdges?:number;maxResultBytes?:number;includeVerification?:boolean;maxVerificationAttempts?:number;maxVerificationReferences?:number}
export interface TraversalNode extends GraphNode {depth:number;parent?:{id:string;from:string;relation:Relation;to:string;direction:'forward'|'reverse'}}
export type TraversalVerification = {available:true;status:VerificationStatus;warnings:readonly VerificationWarning[];evidenceOrigins:readonly {evidence_index:number;origins:readonly Origin[]}[]} | {available:false;reason:'verification_attempts'|'verification_references'|'evidence_limit'|'result_bytes'};
export interface TraversalEdge {from:string;relation:Relation;to:string;origins:readonly Origin[]; discovery:boolean; verification?:TraversalVerification}
export interface GraphTraversalResult {start:string;nodes:TraversalNode[];edges:TraversalEdge[];examinedEdges:number;verificationAttempts:number;verificationReferences:number;topologyComplete:boolean;verificationComplete:boolean|null;complete:boolean;reasons:string[];limits:Required<Omit<TraversalOptions,'relations'>> & {relations:readonly Relation[]|null}}
function invalid():never {throw new InfrastructureError('INVALID_CONTRACT','Invalid traversal query.');}
function limit():never {throw new InfrastructureError('GRAPH_LIMIT','Traversal exceeds its resource limit.');}
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
function options(input:unknown): GraphTraversalResult['limits'] {
 const defaults={direction:'forward' as const,maxDepth:8,maxNodes:250,maxExaminedEdges:5000,maxReturnedEdges:1000,maxResultBytes:1048576,includeVerification:false,maxVerificationAttempts:8,maxVerificationReferences:2000};
 const ranges:Record<string,[number,number]>={maxDepth:[0,64],maxNodes:[1,1000],maxExaminedEdges:[0,10000],maxReturnedEdges:[0,2000],maxResultBytes:[0,1048576],maxVerificationAttempts:[0,32],maxVerificationReferences:[0,10000]};
 if(input===undefined)return {...defaults,relations:null};
 if(!input||typeof input!=='object'||Array.isArray(input)||(Object.getPrototypeOf(input)!==Object.prototype&&Object.getPrototypeOf(input)!==null)||Object.getOwnPropertySymbols(input).length)return invalid();
 const names=Object.getOwnPropertyNames(input);if(names.length>10)return invalid();
 const out:Record<string,unknown>={...defaults,relations:null};
 for(const name of names){if(!Object.hasOwn(out,name))return invalid();const d=Object.getOwnPropertyDescriptor(input,name);if(!d||!d.enumerable||!('value'in d))return invalid();const v=d.value;
  if(Object.hasOwn(ranges,name)){const [lo,hi]=ranges[name];if(typeof v!=='number'||!Number.isSafeInteger(v)||v<lo||v>hi)return invalid();}
  else if(name==='direction'){if(v!=='forward'&&v!=='reverse'&&v!=='both')return invalid();}
  else if(name==='includeVerification'){if(typeof v!=='boolean')return invalid();}
  else {if(!Array.isArray(v)||Object.getPrototypeOf(v)!==Array.prototype||v.length>relationNames().length||Object.getOwnPropertySymbols(v).length||Object.getOwnPropertyNames(v).length!==v.length+1)return invalid();const set=new Set<Relation>();for(let i=0;i<v.length;i++){const e=Object.getOwnPropertyDescriptor(v,String(i));if(!e||!e.enumerable||!('value'in e)||!isRelation(e.value)||set.has(e.value))return invalid();set.add(e.value);}out[name]=[...set].sort(cmp);continue;}
  out[name]=v;
 }
 return out as unknown as GraphTraversalResult['limits'];
}
/** Iterative graph-relative breadth-first traversal. */
export function traverseGraph(index:GraphIndex,start:string,input?:TraversalOptions):GraphTraversalResult {
 if(!graphIndexContext(index))return invalid();
 const limits=options(input),root=index.node(start);
 if(!root)throw new InfrastructureError('NODE_NOT_FOUND','Traversal start node is not present.');
 const cursor=traversalCursor(index)!;
 const nodes:TraversalNode[]=[{...root,depth:0}],edges:TraversalEdge[]=[],seen=new Map<string,TraversalNode>([[root.id,nodes[0]]]);
 const edgeSet=new Map<string,Map<Relation,Set<string>>>(), reasons=new Set<string>();
 const events:{added:boolean;edgeBytes:number;nodeBytes:number}[]=[];
 const refs:number[]=[];
 let examined=0,attempts=0,referenceCount=0,unavailable=0,topology=true;
 const verificationComplete=():boolean|null=>limits.includeVerification ? unavailable===0 : null;
 const bytes=(v:unknown)=>Buffer.byteLength(JSON.stringify(v),'utf8');
 let nodeBytes=bytes(nodes[0]),edgeBytes=0;
 const base=bytes({start:root.id,nodes:[],edges:[],examinedEdges:0,verificationAttempts:0,verificationReferences:0,topologyComplete:true,verificationComplete:verificationComplete(),complete:true,reasons:[],limits});
 function currentBytes(extraNodes=0,extraEdges=0,extraNodeCount=0,extraEdgeCount=0):number {
  const complete=topology && verificationComplete()!==false;
  return base + String(examined).length-1 + String(attempts).length-1 + String(referenceCount).length-1 + (topology?0:1) + (limits.includeVerification&&verificationComplete()===false?1:0) + (complete?0:1) + bytes([...reasons].sort(cmp))-2 + nodeBytes+edgeBytes+extraNodes+extraEdges + Math.max(0,nodes.length+extraNodeCount-1) + Math.max(0,edges.length+extraEdgeCount-1);
 }
 function trimToFit():void {
  while(currentBytes()>limits.maxResultBytes && events.length){
   const last=events.pop()!, removed=edges.pop()!;refs.pop();edgeBytes-=last.edgeBytes;
   if(removed.verification?.available===false){unavailable--;}
   if(last.added){const dropped=nodes.pop()!;seen.delete(dropped.id);nodeBytes-=last.nodeBytes;}
  }
  if(currentBytes()>limits.maxResultBytes)limit();
 }
 if(currentBytes()>limits.maxResultBytes)limit();
 function already(from:string,rel:Relation,to:string):boolean{return edgeSet.get(from)?.get(rel)?.has(to)??false;}
 function remember(from:string,rel:Relation,to:string):void {let r=edgeSet.get(from);if(!r)edgeSet.set(from,r=new Map());let t=r.get(rel);if(!t)r.set(rel,t=new Set());t.add(to);}
 let halted=false;
 for(let q=0;q<nodes.length&&!halted;q++) {
  const current=nodes[q];const dirs:('forward'|'reverse')[]=limits.direction==='both'?['forward','reverse']:[limits.direction];
  for(const direction of dirs){const count=cursor.count(current.id,direction);for(let i=0;i<count;i++){
   if(examined>=limits.maxExaminedEdges){reasons.add('examined_edges');topology=false;halted=true;break;}
   const e=cursor.entry(current.id,direction,i)!;examined++;
   if(limits.relations && !limits.relations.includes(e.relation))continue;
   const target=direction==='forward'?e.to:e.from,known=seen.has(target),duplicate=already(e.from,e.relation,e.to);
   if(!known&&current.depth>=limits.maxDepth){reasons.add('depth');topology=false;continue;}
   if(!known&&nodes.length>=limits.maxNodes){reasons.add('nodes');topology=false;halted=true;break;}
   if(!duplicate&&edges.length>=limits.maxReturnedEdges){reasons.add('returned_edges');topology=false;halted=true;break;}
   let added:TraversalNode|undefined;
   if(!known){const node=index.node(target);if(!node)return invalid();added={...node,depth:current.depth+1,parent:{id:current.id,from:e.from,relation:e.relation,to:e.to,direction}};}
   const edge:TraversalEdge|undefined=duplicate?undefined:{from:e.from,relation:e.relation,to:e.to,origins:[...e.origins],discovery:!known};
   const nb=added?bytes(added):0,eb=edge?bytes(edge):0;
   if(currentBytes(nb,eb,added?1:0,edge?1:0)>limits.maxResultBytes){reasons.add('result_bytes');topology=false;halted=true;break;}
   if(added){seen.set(target,added);nodes.push(added);nodeBytes+=nb;}
   if(edge){remember(e.from,e.relation,e.to);edges.push(edge);refs.push(e.references);edgeBytes+=eb;events.push({added:!!added,edgeBytes:eb,nodeBytes:nb});}
  }if(halted)break;}
 }
 if(currentBytes()>limits.maxResultBytes){reasons.add('result_bytes');topology=false;trimToFit();}
 if(limits.includeVerification){
  function setVerification(i:number,summary:TraversalVerification):void {
   const edge=edges[i], previous=bytes(edge);
   if(edge.verification?.available===false)unavailable--;
   if(!summary.available)unavailable++;
   edge.verification=summary;
   const delta=bytes(edge)-previous;edgeBytes+=delta;events[i].edgeBytes+=delta;
  }
  let budgetStopped:'verification_attempts'|'verification_references'|undefined;
  for(let i=0;i<edges.length;i++){
   const edge=edges[i];let summary:TraversalVerification;
   if(budgetStopped)summary={available:false,reason:budgetStopped};
   else if(attempts>=limits.maxVerificationAttempts){budgetStopped='verification_attempts';summary={available:false,reason:budgetStopped};}
   else if(refs[i]>limits.maxVerificationReferences-referenceCount){budgetStopped='verification_references';summary={available:false,reason:budgetStopped};}
   else {
    attempts++;referenceCount+=refs[i];
    try {const value=verifyUnifiedEdge(index,edge.from,edge.relation,edge.to);if(!value)return invalid();summary={available:true,status:value.verification.status,warnings:value.verification.warnings,evidenceOrigins:value.evidenceOrigins};}
    catch(e){if(e instanceof InfrastructureError&&e.code==='EVIDENCE_LIMIT')summary={available:false,reason:'evidence_limit'};else throw e;}
   }
   if(!summary.available)reasons.add(summary.reason);
   setVerification(i,summary);
   if(currentBytes()>limits.maxResultBytes){
    setVerification(i,{available:false,reason:'result_bytes'});
    reasons.add('result_bytes');
    // Remaining selected edges cannot be silently omitted from verification accounting.
    for(let j=i+1;j<edges.length;j++)setVerification(j,{available:false,reason:'result_bytes'});
    break;
   }
  }
 }
 if(currentBytes()>limits.maxResultBytes){reasons.add('result_bytes');topology=false;trimToFit();}
 const complete=topology&&verificationComplete()!==false;
 const result:GraphTraversalResult={start:root.id,nodes,edges,examinedEdges:examined,verificationAttempts:attempts,verificationReferences:referenceCount,topologyComplete:topology,verificationComplete:verificationComplete(),complete,reasons:[...reasons].sort(cmp),limits};
 if(bytes(result)>limits.maxResultBytes)return limit();return result;
}

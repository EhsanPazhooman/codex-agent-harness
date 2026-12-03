import { isRelation, type Relation } from '../contracts/relations';
import { parseIdentity } from '../contracts/identities';
import type { GraphNode } from '../contracts/models';
import { InfrastructureError } from '../infrastructure/errors';
import { isOwnedNodeIndex, type NodeIndex } from './nodes';
import { unifiedContext, ownedUnifiedGraph, type UnifiedEdge, type UnifiedGraph } from './merge';
import { ownedEvidencePlan, type OwnedClaimPlan } from '../evidence/verification';
import type { QueryBudget } from '../context/budget';
import { reserve, reserveUnits } from '../context/selection-work';
interface CursorEntry {from:string; relation:Relation; to:string; origins:readonly import('../contracts/models').Origin[]; references:number}
interface CursorState {count(id:string,direction:'forward'|'reverse'):number; entry(id:string,direction:'forward'|'reverse',offset:number):CursorEntry | undefined}
const cursors = new WeakMap<object, CursorState>();
/** Internal per-entry access; returned metadata is detached and carries no evidence bodies. */
export function traversalCursor(index:unknown): CursorState | undefined {return typeof index === 'object' && index !== null ? cursors.get(index) : undefined;}
const contexts = new WeakMap<object, NodeIndex>();
export function graphIndexContext(index: unknown): NodeIndex | undefined { return typeof index === 'object' && index !== null ? contexts.get(index) : undefined; }
const unifiedOwners = new WeakMap<GraphIndex, UnifiedGraph>();
const claimReaders = new WeakMap<GraphIndex, (from: string, relation: Relation, to: string) => OwnedClaimPlan>();
export function indexedUnifiedGraph(index: GraphIndex): UnifiedGraph {
 const graph = unifiedOwners.get(index);
 if (!graph || unifiedContext(graph) !== graphIndexContext(index))
  throw new InfrastructureError('INVALID_CONTRACT', 'Invalid graph index.');
 return graph;
}
export function indexedEdgeEvidence(index: GraphIndex, from: string, relation: Relation, to: string, budget: QueryBudget): OwnedClaimPlan {
 const reader = claimReaders.get(index);
 if (!reader) throw new InfrastructureError('INVALID_CONTRACT', 'Invalid graph index.');
 reserve(budget.charge(96));
 reserveUnits(budget, from.length, 12);
 reserveUnits(budget, to.length, 12);
 return reader(from, relation, to);
}
export const GRAPH_LOOKUP_MAX_IDENTITY_BYTES = 1024 * 1024;
export interface GraphIndex { node(id:string):GraphNode|undefined; edge(from:string,relation:Relation,to:string):UnifiedEdge|undefined; outgoing(id:string,relation?:Relation):UnifiedEdge[]; incoming(id:string,relation?:Relation):UnifiedEdge[] }
export function createGraphIndex(nodes:NodeIndex, graph:UnifiedGraph):GraphIndex {
 if (!isOwnedNodeIndex(nodes) || unifiedContext(graph)!==nodes) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph index input.');
 const state=ownedUnifiedGraph(graph);
 if (!state) throw new InfrastructureError('INVALID_CONTRACT','Invalid graph index input.');
 const references=new WeakMap<UnifiedEdge,number>();
 const out=new Map<string,UnifiedEdge[]>(), incoming=new Map<string,UnifiedEdge[]>(), exact=new Map<string,Map<Relation,Map<string,UnifiedEdge>>>();
 for (const edge of state.edges) {
  references.set(edge,edge.evidence.reduce((total,c)=>total+1+(c.evidence.inputs?.length??0),0));
  if (!nodes.get(edge.from) || !nodes.get(edge.to)) throw new InfrastructureError('INVALID_CONTRACT','Graph index endpoints are unresolved.');
  let relations=exact.get(edge.from);if(!relations)exact.set(edge.from,relations=new Map());
  let targets=relations.get(edge.relation);if(!targets)relations.set(edge.relation,targets=new Map());
  targets.set(edge.to,edge);
  for (const [map,key] of [[out,edge.from],[incoming,edge.to]] as const) { let a=map.get(key); if (!a) map.set(key,a=[]); a.push(edge); }
 }
 function bound(id:unknown): asserts id is string {
  if(typeof id!=='string')throw new InfrastructureError('INVALID_CONTRACT','Invalid graph lookup.');
  if(id.length>GRAPH_LOOKUP_MAX_IDENTITY_BYTES || Buffer.byteLength(id,'utf8')>GRAPH_LOOKUP_MAX_IDENTITY_BYTES)throw new InfrastructureError('GRAPH_LIMIT','Graph lookup exceeds its resource limit.');
 }
 function parse(id:string):void {try {parseIdentity(id);}catch{throw new InfrastructureError('INVALID_CONTRACT','Invalid graph lookup.');}}
 function check(id:string,relation?:Relation):void {bound(id);parse(id);if(relation!==undefined&&!isRelation(relation))throw new InfrastructureError('INVALID_CONTRACT','Invalid graph lookup.');}
 function list(map:Map<string,UnifiedEdge[]>,id:string,relation?:Relation):UnifiedEdge[] { check(id,relation); return structuredClone((map.get(id)??[]).filter(e=>relation===undefined||e.relation===relation)); }
 const api: GraphIndex = Object.freeze({node(id:string){check(id);return nodes.get(id);},edge(from:string,relation:Relation,to:string){bound(from);bound(to);parse(from);parse(to);if(!isRelation(relation))throw new InfrastructureError('INVALID_CONTRACT','Invalid graph lookup.');const edge=exact.get(from)?.get(relation)?.get(to);return edge&&structuredClone(edge);},outgoing(id:string,relation?:Relation){return list(out,id,relation);},incoming(id:string,relation?:Relation){return list(incoming,id,relation);}});
 contexts.set(api,nodes);
 unifiedOwners.set(api, graph);
 claimReaders.set(api, (from, relation, to) => {
  const edge = exact.get(from)?.get(relation)?.get(to);
  if (!edge) throw new InfrastructureError('INVALID_CONTRACT', 'Invalid graph claim.');
  return ownedEvidencePlan(edge.evidence.length, references.get(edge)!, i => edge.evidence[i].evidence, i => edge.evidence[i].origins);
 });
 cursors.set(api,Object.freeze({count(id:string,direction:'forward'|'reverse'){return (direction==='forward'?out:incoming).get(id)?.length??0;},entry(id:string,direction:'forward'|'reverse',offset:number){const edge=(direction==='forward'?out:incoming).get(id)?.[offset];return edge&&{from:edge.from,relation:edge.relation,to:edge.to,origins:[...edge.origins],references:references.get(edge)!};}}));
 return api;
}

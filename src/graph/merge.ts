import type { Evidence, Origin } from '../contracts/models';
import type { Relation } from '../contracts/relations';
import { canonicalJson, serializeYaml } from '../infrastructure/yaml';
import { InfrastructureError } from '../infrastructure/errors';
import { graphContext, ownedGraph, type ValidatedGraph } from './validation';
import { MergeBudget } from './merge-budget';
import { preflightStructure } from './preflight';
import { nodeIndexBudget, type NodeIndex } from './nodes';
import type { QueryBudget } from '../context/budget';
import { reserve } from '../context/selection-work';

export interface EvidenceContribution { evidence: Evidence; origins: Origin[] }
export interface UnifiedEdge { from: string; relation: Relation; to: string; origins: Origin[]; evidence: EvidenceContribution[] }
export interface UnifiedGraph { edges(): UnifiedEdge[] }
interface State {nodes:NodeIndex; edges:UnifiedEdge[]}
const store = new WeakMap<object, State>();
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
export function unifiedContext(graph: unknown): NodeIndex | undefined { return typeof graph === 'object' && graph !== null ? store.get(graph)?.nodes : undefined; }
export function ownedUnifiedGraph(graph: unknown): State | undefined { if(typeof graph!=='object'||graph===null)return undefined;const state=store.get(graph);return state&&{nodes:state.nodes,edges:structuredClone(state.edges)}; }
export function ownedDatabaseEdges(graph: UnifiedGraph, budget: QueryBudget): Pick<UnifiedEdge, 'from' | 'to' | 'relation' | 'origins'>[] {
 const state = store.get(graph) ?? invalid();
 reserve(budget.charge(32));
 const edges: Pick<UnifiedEdge, 'from' | 'to' | 'relation' | 'origins'>[] = [];
 for (const edge of state.edges) {
  reserve(budget.charge(64));
  edges.push({from:edge.from, to:edge.to, relation:edge.relation, origins:[...edge.origins]});
 }
 return edges;
}
function invalid():never {throw new InfrastructureError('INVALID_CONTRACT','Invalid graph inputs.');}
function limit():never {throw new InfrastructureError('GRAPH_LIMIT','Combined graph exceeds its resource limit.');}
/** The two documents must share the exact validated Node Index context. */
export function mergeGraphDocuments(source: ValidatedGraph, semantic: ValidatedGraph): UnifiedGraph {
 const sc=graphContext(source), kc=graphContext(semantic);
 if (!sc || !kc || sc.origin !== 'structural_analysis' || kc.origin !== 'semantic_review' || sc.nodes!==kc.nodes) return invalid();
 const s=ownedGraph(source)!, k=ownedGraph(semantic)!;
 const operation=nodeIndexBudget(s.nodes);
 type Work={edge:UnifiedEdge; evidence:Map<string,EvidenceContribution>};
 const map = new Map<string,Work>(); const budget=new MergeBudget(operation);
 for (const document of [s.document,k.document]) for (const edge of document.edges) {
  budget.identity(Buffer.byteLength(edge.from)+Buffer.byteLength(edge.relation)+Buffer.byteLength(edge.to));
  const key=JSON.stringify([edge.from,edge.relation,edge.to]);
  let work=map.get(key);
  if (!work) { budget.edge(); work={edge:{from:edge.from,relation:edge.relation,to:edge.to,origins:[],evidence:[]},evidence:new Map()};map.set(key,work); }
  if (!work.edge.origins.includes(edge.origin)) work.edge.origins.push(edge.origin);
  for (const evidence of edge.evidence) {
   budget.evidence();
   const identity=JSON.stringify(canonicalJson(evidence, operation ? {artifact:'evidence',budget:operation} : undefined));budget.key(Buffer.byteLength(identity));
   let contribution=work.evidence.get(identity);
   if (!contribution) { contribution={evidence,origins:[]}; work.evidence.set(identity,contribution); }
   if (!contribution.origins.includes(edge.origin)) contribution.origins.push(edge.origin);
  }
 }
 const edges:UnifiedEdge[]=[];
 for(const work of map.values()) {
  work.edge.origins.sort(cmp);
  work.edge.evidence=[...work.evidence.entries()].sort((a,b)=>cmp(a[0],b[0])).map(([,value])=>{value.origins.sort(cmp);return value;});
  edges.push(work.edge);
 }
 edges.sort((a,b)=>cmp(a.from,b.from)||cmp(a.relation,b.relation)||cmp(a.to,b.to));
 if (operation) canonicalJson(edges,{artifact:'structural_graph',budget:operation});
 else try { preflightStructure(edges); serializeYaml(edges); } catch(e) { if(e instanceof InfrastructureError && (e.code==='YAML_LIMIT' || e.code==='GRAPH_LIMIT'))return limit();throw new InfrastructureError('NOT_PERSISTABLE','Combined graph cannot be represented.'); }
 const api: UnifiedGraph=Object.freeze({edges:()=>structuredClone(edges)});store.set(api,{nodes:s.nodes,edges});return api;
}

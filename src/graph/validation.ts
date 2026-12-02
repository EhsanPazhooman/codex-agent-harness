import { validateGraphForPersistence, PersistenceLimitError } from '../validation/validator';
import { makeIdentity, parseIdentity } from '../contracts/identities';
import { permitsEndpoints, type GraphDocument } from '../contracts/relations';
import type { Origin } from '../contracts/models';
import { preflightStructure } from './preflight';
import { serializeYaml } from '../infrastructure/yaml';
import { InfrastructureError } from '../infrastructure/errors';
import { isOwnedNodeIndex, type NodeIndex } from './nodes';

export type GraphValidationResult = { ok: true; graph: ValidatedGraph } | { ok: false; diagnostics: readonly { code: string }[] };
export interface ValidatedGraph { readonly origin: Origin; document(): GraphDocument }
const owned = new WeakMap<object, {document: GraphDocument; nodes: NodeIndex; origin: Origin}>();
// Internal classification preserves the public NOT_PERSISTABLE diagnostic unchanged.
const persistenceLimits = new WeakSet<object>();
export function isGraphPersistenceLimit(result:GraphValidationResult):boolean { return persistenceLimits.has(result); }
export function graphContext(input: unknown): {nodes: NodeIndex; origin: Origin} | undefined { if (typeof input !== 'object' || input === null) return undefined; const state=owned.get(input); return state && {nodes:state.nodes, origin:state.origin}; }
export function ownedGraph(input: unknown): {document: GraphDocument; nodes: NodeIndex; origin: Origin} | undefined {
 if (typeof input !== 'object' || input === null) return undefined;
 const state=owned.get(input); return state && {document:structuredClone(state.document),nodes:state.nodes,origin:state.origin};
}
/** Fail closed: no graph is returned if any edge cannot be resolved. */
export function validateGraphReferences(input: unknown, origin: Origin, nodes: NodeIndex): GraphValidationResult {
 if (!isOwnedNodeIndex(nodes) || (origin !== 'semantic_review' && origin !== 'structural_analysis')) return {ok:false,diagnostics:[{code:'INVALID_CONTRACT'}]};
 let document: GraphDocument;
 try { preflightStructure(input); serializeYaml(input); }
 catch (e) { return {ok:false,diagnostics:[{code:e instanceof InfrastructureError && (e.code === 'YAML_LIMIT' || e.code === 'GRAPH_LIMIT') ? 'GRAPH_LIMIT' : 'INVALID_CONTRACT'}]}; }
 try { document = validateGraphForPersistence(input); }
 catch (e) { const result:GraphValidationResult={ok:false,diagnostics:[{code:e instanceof InfrastructureError ? e.code : 'INVALID_CONTRACT'}]}; if(e instanceof PersistenceLimitError) persistenceLimits.add(result); return result; }
 if (document.edges.some(edge => edge.origin !== origin)) return {ok:false,diagnostics:[{code:'INVALID_ORIGIN'}]};
 const diagnostics: {code:string}[] = [];
 const seen = new Map<string, Map<string, Set<string>>>();
 for (const edge of document.edges) {
  let byRelation=seen.get(edge.from); if (!byRelation) seen.set(edge.from,byRelation=new Map());
  let targets=byRelation.get(edge.relation); if (!targets) byRelation.set(edge.relation,targets=new Set());
  if (targets.has(edge.to)) diagnostics.push({code:'DUPLICATE_EDGE'}); else targets.add(edge.to);
  for (const id of [edge.from,edge.to]) {
   const node=nodes.get(id); if (node) continue;
   const parsed=parseIdentity(id);
   diagnostics.push({code:parsed.kind === 'source_file' ? 'UNAVAILABLE_SOURCE' : parsed.kind === 'symbol' || parsed.kind === 'test' ? 'UNRESOLVED_OBSERVATION' : 'UNRESOLVED_KNOWLEDGE'});
  }
  if (edge.relation === 'DECLARED_IN') {
   const parent = parseIdentity(edge.from).path;
   if (parent === undefined || makeIdentity('source_file', parent) !== edge.to) diagnostics.push({code:'DECLARATION_PARENT_MISMATCH'});
  }
  const from=nodes.get(edge.from), to=nodes.get(edge.to);
  if (from && to && !permitsEndpoints(edge.relation,from.kind,to.kind)) diagnostics.push({code:'INVALID_RELATION_ENDPOINTS'});
 }
 if (diagnostics.length) return {ok:false,diagnostics:diagnostics.sort((a,b)=>a.code < b.code ? -1 : a.code > b.code ? 1 : 0)};
 const copy=(): GraphDocument => structuredClone(document);
 const graph: ValidatedGraph=Object.freeze({origin,document:copy}); owned.set(graph,{document,nodes,origin});
 return {ok:true,graph};
}

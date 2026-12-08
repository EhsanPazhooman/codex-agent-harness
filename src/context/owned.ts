import { graphIndexContext, type GraphIndex } from '../graph/index';
import { ownedInventory, ownedKnowledge, type NodeIndex } from '../graph/nodes';
import { preflightContextInput } from './preflight';
import { validateProjectContext, validateSourceSnapshotForPersistence } from '../source/snapshot';
import { calculateSourceCoverage } from '../source/coverage';
import { parseIdentity } from '../contracts/identities';
import type { KnowledgeRecord, Lifecycle, NodeKind } from '../contracts/models';
import type { BaselineState, CoverageMetric, CoverageMetricName } from '../contracts/coverage';
import type { EffectiveSourceScope } from '../source/scope-identity';
import type { ProjectContext } from '../contracts/snapshot';
import { InfrastructureError } from '../infrastructure/errors';
import { sourceDecision, type ScopeDecision } from '../infrastructure/scope';
import type { QueryBudget } from './budget';
import { reserve, reserveUnits } from './selection-work';
import { chargeConstructionText as add, constructionLimit as limit, constructionLimits, ownerCopyLimits } from './construction';
import { activeCandidateBudget } from '../resources/transaction-admission';
import { candidateKnowledgeRecords } from '../resources/policy';

declare const brand: unique symbol;
export interface QueryContext { readonly [brand]: never }
interface Entry { id:string; kind:NodeKind; title?:string; description?:string; lifecycle?:Lifecycle; path?:string; detail?:string }
interface Counts {
 nodes: number; knowledge: number; files: number; observations: number;
 identityBytes: number; decodedBytes: number; textBytes: number; scopeBytes: number; projectBytes: number;
 kindAndLifecycleBytes: number; utf8ScanUnits: number; parseWork: number;
 ownerCopies: { nodeEntries: number; knowledgeEntries: number; inventoryFiles: number; inventoryIssues: number; limits: typeof ownerCopyLimits };
}
interface State { graph:GraphIndex; nodes:NodeIndex; entries:readonly Entry[]; scope:EffectiveSourceScope; projectContext:ProjectContext; coverage:{baseline_state:BaselineState;discovery_complete:boolean;metrics:Record<CoverageMetricName,CoverageMetric>}; counts:Counts }
const states=new WeakMap<object,State>();
function invalid():never { throw new InfrastructureError('INVALID_CONTRACT','Invalid query context input.'); }
/** Construct from the exact privately owned graph snapshot. */
export function createQueryContext(index:GraphIndex, projectContext:unknown, acceptedBaseline:unknown|null):QueryContext {
 const nodes=graphIndexContext(index); if(!nodes) return invalid();
 if(projectContext===null || acceptedBaseline===undefined) return invalid();
 const budget = activeCandidateBudget();
 const limits = budget ? {
  ...constructionLimits, nodes:budget.limit('graph.nodes'), observations:budget.limit('graph.observations'),
  knowledge:candidateKnowledgeRecords, identityBytes:budget.limit('graph.node_identity_bytes'), decodedBytes:budget.limit('graph.node_identity_bytes'),
  titleDescriptionBytes:budget.limit('knowledge.canonical_bytes'),
 } : constructionLimits;
 preflightContextInput(projectContext); if(!budget && acceptedBaseline!==null) preflightContextInput(acceptedBaseline);
 const context=validateProjectContext(projectContext);
 const baseline=acceptedBaseline===null?null:validateSourceSnapshotForPersistence(acceptedBaseline);
 const inventory=ownedInventory(nodes), knowledge=ownedKnowledge(nodes); if(!inventory||!knowledge) return invalid();
 const sourceCoverage=calculateSourceCoverage(inventory,context,baseline);
 const ownedNodes=nodes.all(), ownedRecords=knowledge.all();
 if(ownedNodes.length>limits.nodes||ownedRecords.length>limits.knowledge) return limit();
 const records = new Map<string, KnowledgeRecord>();
 for (const {record} of ownedRecords) records.set(record.id, record);
 let identityBytes=0,decodedBytes=0,textBytes=0,scopeBytes=0,projectBytes=0;
 let observations=0,files=0,utf8ScanUnits=0,parseWork=0,kindAndLifecycleBytes=0;
 function measure(value: string, used: number, ceiling: number): number {
  const updated = add(value, used, ceiling);
  // Every measured field belongs to one of the separately capped aggregates.
  utf8ScanUnits += value.length;
  return updated;
 }
 const entries:Entry[]=[];
 for(const node of ownedNodes){
  identityBytes=measure(node.id,identityBytes,limits.identityBytes);
  const entry:Entry={id:node.id,kind:node.kind};
  kindAndLifecycleBytes += node.kind.length;
  if(node.kind==='symbol'||node.kind==='test'){
   if(observations>=limits.observations) return limit();
   observations++;
   // Canonical decoding cannot exceed the encoded ID's UTF-8 bytes.
   // Reserve for validation, decoding, path checks and canonical re-encoding.
   if(node.id.length>(64*limits.identityBytes-parseWork)/64) return limit();
   parseWork+=64*node.id.length;
   const parsed=parseIdentity(node.id);
   if(parsed.kind!==node.kind||parsed.path===undefined) return invalid();
   decodedBytes=measure(parsed.path,decodedBytes,limits.decodedBytes); entry.path=parsed.path;
   if(parsed.detail!==undefined){decodedBytes=measure(parsed.detail,decodedBytes,limits.decodedBytes);entry.detail=parsed.detail;}
  } else if(node.kind!=='source_file') {
   const record=records.get(node.id);if(!record||record.type!==node.kind)return invalid();
   textBytes=measure(record.title,textBytes,limits.titleDescriptionBytes);textBytes=measure(record.description,textBytes,limits.titleDescriptionBytes);
   entry.title=record.title;entry.description=record.description;
   if(record.type==='requirement'){
    entry.lifecycle=record.status;
    kindAndLifecycleBytes+=record.status.length;
   }
   records.delete(node.id);
  } else files++;
  entries.push(Object.freeze(entry));
 }
 if(records.size) return invalid();
 for(const group of [inventory.scope.include,inventory.scope.exclude,inventory.scope.development_exclusions])
  for(const item of group) scopeBytes=measure(item,scopeBytes,limits.scopeBytes);
 for(const item of [context.project_id,context.branch,context.git_commit])
  if(typeof item==='string') projectBytes=measure(item,projectBytes,limits.projectBytes);
 const scope=inventory.scope;
 const coverage={baseline_state:sourceCoverage.baseline_state,discovery_complete:sourceCoverage.discovery_complete,metrics:sourceCoverage.metrics};
 const counts:Counts = {
  nodes:ownedNodes.length,knowledge:ownedRecords.length,files,observations,
  identityBytes,decodedBytes,textBytes,scopeBytes,projectBytes,kindAndLifecycleBytes,utf8ScanUnits,parseWork,
  ownerCopies:{nodeEntries:ownedNodes.length,knowledgeEntries:ownedRecords.length,
   inventoryFiles:inventory.files.length,inventoryIssues:inventory.issues.length,limits:budget ? {
    nodeIdentityBytes:limits.identityBytes, knowledgeCanonicalBytes:limits.titleDescriptionBytes,
    knowledgePathBytes:budget.limit('knowledge.path_bytes'), inventoryYamlBytes:budget.limit('storage.inventory.bytes'),
    inventoryTreeNodes:budget.limit('storage.inventory.structured_nodes'),
   } : ownerCopyLimits},
 };
 const handle=Object.freeze({}) as QueryContext;
 states.set(handle,{graph:index,nodes,entries,scope,projectContext:context,coverage,counts});
 return handle;
}
/** Internal checked bounded access for subsequent phases. */
export function contextCatalogEntry(handle:unknown, offset:number):Readonly<Entry>|undefined {
 const state=typeof handle==='object'&&handle!==null?states.get(handle):undefined;
 if(!state||!Number.isSafeInteger(offset)||offset<0) return invalid();
 const entry=state.entries[offset];return entry&&{...entry};
}
export function contextSummary(handle:unknown):{coverage:State['coverage'];counts:State['counts']} {
 const state=typeof handle==='object'&&handle!==null?states.get(handle):undefined;if(!state)return invalid();
 return structuredClone({coverage:state.coverage,counts:state.counts});
}

function selectionOwner(handle: unknown): State {
 const owner = typeof handle === 'object' && handle !== null ? states.get(handle) : undefined;
 return owner ?? invalid();
}

/** Fixed coverage projection for the public resolver. */
export function contextCoverage(handle: unknown): State['coverage'] {
 return structuredClone(selectionOwner(handle).coverage);
}

export function selectionCatalogSize(handle: unknown): number {
 return selectionOwner(handle).entries.length;
}

/** Checked internal policy call. The original scope never leaves its owner. */
export function selectionSourceDecision(handle: unknown, path: string, budget: QueryBudget): ScopeDecision {
 const {scope} = selectionOwner(handle);
 reserve(budget.charge(128));
 reserveUnits(budget, path.length, 128 + 32 * scope.development_exclusions.length);
 for (const patterns of [scope.include, scope.exclude]) {
  for (const pattern of patterns) {
   reserve(budget.charge(32));
   reserveUnits(budget, pattern.length, 32);
   reserveUnits(budget, path.length, 12);
  }
 }
 return sourceDecision(path, scope);
}

export function selectionAvailability(handle: unknown, id: string, budget: QueryBudget) {
 const owner = selectionOwner(handle);
 reserve(budget.charge(16));
 reserveUnits(budget, id.length, 80);
 return owner.nodes.sourceAvailability(id);
}

export function selectionNode(handle: unknown, id: string, budget: QueryBudget) {
 const owner = selectionOwner(handle);
 reserve(budget.charge(16));
 reserveUnits(budget, id.length, 80);
 return owner.nodes.get(id);
}

/** The owner binding is checked before either index can take part in traversal. */
export function topologyOwner(handle: unknown) {
 const {graph, nodes} = selectionOwner(handle);
 if (graphIndexContext(graph) !== nodes) return invalid();
 return {graph, knowledge: ownedKnowledge(nodes) ?? invalid()};
}

/** Binary search over the existing code-unit ordered private catalog. */
export function topologyNode(handle: unknown, id: string, budget: QueryBudget):
 {id: string; kind: NodeKind; lifecycle?: Lifecycle} | null {
 const {entries} = selectionOwner(handle);
 let low = 0;
 let high = entries.length;
 while (low < high) {
  if (!budget.charge(32)) return null;
  const middle = Math.floor((low + high) / 2);
  const entry = entries[middle];
  if (!budget.comparison(id.length, entry.id.length) || !budget.comparison(id.length, entry.id.length)) return null;
  if (entry.id < id) low = middle + 1;
  else if (entry.id > id) high = middle;
  else return entry.lifecycle === undefined ? {id: entry.id, kind: entry.kind} :
   {id: entry.id, kind: entry.kind, lifecycle: entry.lifecycle};
 }
 return invalid();
}

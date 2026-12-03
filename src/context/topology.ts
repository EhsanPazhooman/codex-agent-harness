import { traversalCursor } from '../graph/index';
import { walkTopology } from '../graph/traversal-core';
import { ownedProjectId, prepareOwnedProjection } from '../knowledge/index';
import { InfrastructureError } from '../infrastructure/errors';
import { QueryBudget, QUERY_WORK_LIMIT } from './budget';
import { compactJsonBytes } from './compact-json';
import { topologyNode, topologyOwner } from './owned';
import { candidateBytes } from './result-admission';
import { resolveWithBudget } from './resolution';
import {
 absentBytes, B_ENVELOPE_WORK, byteMarker, contextLimit, includedWrapperBytes, notRequestedBytes,
 omission, serializationRate, TopologyAdmission, workMarker, type BResult, type TopologyExtension,
} from './topology-admission';
import { classifyRelation, readContextOptions } from './topology-policy';
import type {
 BEdge, ContextNode, OmissionReason, ProjectProjection, TopologyOptions,
} from './topology-types';

const directions = ['forward', 'reverse'] as const;
const isKnowledge = (node: ContextNode) => node.kind !== 'source_file' && node.kind !== 'symbol' && node.kind !== 'test';

function invalid(): never {
 throw new InfrastructureError('INVALID_CONTRACT', 'Context owner is inconsistent.');
}

/** Legacy B continuation over one genuine budget. */
export function queryTopology(mode: 'context' | 'impact', context: unknown, query: unknown,
 input: unknown, budget: QueryBudget): BResult {
 return buildTopology(mode, context, query, budget, () => readContextOptions(input)).result;
}

export function buildTopology(mode: 'context' | 'impact', context: unknown, query: unknown, budget: QueryBudget,
 readOptions: () => Required<TopologyOptions>, extension?: TopologyExtension): TopologyAdmission {
 const owner = topologyOwner(context);
 const options = readOptions();
 const reserve = (amount: number) => budget.charge(amount);
 if (!reserve(B_ENVELOPE_WORK)) return contextLimit();
 const resolved = resolveWithBudget(context, query, budget);
 const {status, totalMatches, selectionComplete, reasons} = resolved;
 const {queryTextCodeUnits, queryTextBytes, candidates, work} = resolved.limits;
 const nodes: ContextNode[] = [];
 const common = {
  selection: {status, totalMatches, selectionComplete, reasons}, alternatives: [],
  alternativesComplete: null, seed: null, nodes, edges: [], coverage: resolved.coverage,
  examinedEdges: 0, policySkipped: {direction: 0, draft: 0}, topologyComplete: false,
  projectionComplete: null, reasons: [], work: 0,
  limits: {...options, queryTextCodeUnits, queryTextBytes, candidates, work},
 };
 const result: BResult = mode === 'context' ? {...common, mode, project: {status: 'not_requested'}} : {...common, mode};
 const admission = new TopologyAdmission(result, budget, extension);
 const measure = (value: unknown) => compactJsonBytes(value, reserve);
 const refuse = (reason: OmissionReason): undefined => {
  admission.reasons.add(reason);
  result.topologyComplete = false;
  return undefined;
 };

 if (status !== 'resolved') {
  admission.reasons.add('selection_unresolved');
  result.alternativesComplete = selectionComplete;
  const increments: number[] = [];
  for (const candidate of resolved.candidates) {
   const bytes = candidateBytes(candidate, budget);
   if (bytes === null) {
    refuse('work_limit');
    break;
   }
   const addition = bytes + Number(result.alternatives.length !== 0);
   const cost = addition * serializationRate;
   if (cost > QUERY_WORK_LIMIT - budget.work) {
    refuse('work_limit');
    break;
   }
   if (!admission.fits(addition, cost)) {
    refuse('result_bytes');
    break;
   }
   reserve(cost);
   admission.payload += addition;
   increments.push(addition);
   result.alternatives.push(candidate);
  }
  if (result.alternatives.length !== resolved.candidates.length) result.alternativesComplete = false;
  while (!admission.fits() && increments.length > 0) {
   refuse('result_bytes');
   result.alternativesComplete = false;
   result.alternatives.pop();
   admission.payload -= increments.pop()!;
  }
  admission.finish();
  return admission;
 }
 if (!selectionComplete || totalMatches !== 1 || resolved.candidates.length !== 1) return invalid();

 const seed = resolved.candidates[0];
 const root: ContextNode = {
  id: seed.id, kind: seed.kind, depth: 0,
  ...(seed.lifecycle === undefined ? {} : {lifecycle: seed.lifecycle}),
  historical: seed.lifecycle === 'deprecated', classification: 'seed',
 };
 const events: Array<{edgeBytes: number; nodeBytes: number; added: boolean}> = [];
 const history = new Map<ContextNode, number>();
 const contextResult = result.mode === 'context' ? result : null;

 function projectStatus(projection: ProjectProjection, bytes: number): void {
  if (!contextResult) return invalid();
  contextResult.project = projection;
  admission.projectDelta = bytes - notRequestedBytes;
 }
 function finish(): TopologyAdmission {
  admission.finish();
  return admission;
 }
 function rejectSeed(reason: OmissionReason): TopologyAdmission {
  refuse(reason);
  result.seed = null;
  result.nodes.length = 0;
  result.edges.length = 0;
  result.projectionComplete = null;
  admission.payload = 0;
  admission.byteOmissions = 0;
  admission.workOmissions = 0;
  admission.reasons.delete('project_absent');
  if (contextResult) projectStatus({status: 'not_requested'}, notRequestedBytes);
  return finish();
 }

 // Charge construction of root, later trimming bookkeeping and the initial visited-set insertion.
 if (!reserve(512) || !budget.inspection(seed.id.length)) return rejectSeed('work_limit');
 if (contextResult) {
  result.projectionComplete = false;
  if (isKnowledge(root)) {
   root.projection = omission('result_bytes');
   admission.byteOmissions++;
  }
 }
 const seedBytes = candidateBytes(seed, budget);
 const rootBytes = seedBytes === null ? null : measure(root);
 if (seedBytes === null || rootBytes === null) return rejectSeed('work_limit');
 const rootAddition = seedBytes - 4 + rootBytes;
 const rootCost = rootAddition * serializationRate;
 result.topologyComplete = true;
 if (rootCost > QUERY_WORK_LIMIT - budget.work) return rejectSeed('work_limit');
 result.seed = seed;
 if (!admission.fits(rootAddition, rootCost)) return rejectSeed('result_bytes');
 reserve(rootCost);
 nodes.push(root);
 admission.payload += rootAddition;

 const cursor = traversalCursor(owner.graph) ?? invalid();
 walkTopology(cursor, nodes, directions, options, result, {
  beforeCount(id) {
   return (reserve(48) && budget.inspection(id.length)) || !!refuse('work_limit');
  },
  beforeEntry(id) {
   // Covers the cursor's fixed wrapper and bounded origins array before the entry call.
   return (reserve(128) && budget.inspection(id.length)) || !!refuse('work_limit');
  },
  eligible(edge, target, direction) {
   const classification = classifyRelation(mode, edge.relation, direction);
   if (classification === undefined) {
    result.policySkipped.direction++;
    return 'skip';
   }
   // Tuple map operations (3 from, 2 to), visited lookup and insertion, and a seed equality.
   if (!budget.comparison(edge.from.length, edge.to.length) ||
       !budget.comparison(edge.from.length, edge.to.length) ||
       !budget.comparison(edge.from.length, target.length) ||
       !budget.inspection(target.length) ||
       !budget.comparison(seed.id.length, target.length)) {
    refuse('work_limit');
    return 'stop';
   }
   const node = topologyNode(context, target, budget);
   if (node === null) {
    refuse('work_limit');
    return 'stop';
   }
   if (!options.includeDrafts && node.lifecycle === 'draft' && node.id !== seed.id) {
    result.policySkipped.draft++;
    return 'skip';
   }
   return {node, classification};
  },
  limited(reason) {
   admission.reasons.add(reason);
   result.topologyComplete = false;
  },
  admit(current, edge, direction, _target, {node, classification}, known, duplicate) {
   if (duplicate) return {};
   // Fixed wrapper construction, commit, event/marker bookkeeping and possible tail removal.
   if (!reserve(512)) return refuse('work_limit');
   let added: ContextNode | undefined;
   if (!known) {
    const historical = node.lifecycle === 'deprecated';
    added = {
     ...node, depth: current.depth + 1, historical,
     classification: mode === 'context' ? 'related_context' :
      classification === 'traceability_review' || historical || current.historical ||
      current.classification === 'traceability_review' ? 'traceability_review' : 'dependency_candidate',
     parent: {id: current.id, from: edge.from, relation: edge.relation, to: edge.to, direction, classification},
    };
    if (contextResult && isKnowledge(added)) added.projection = omission('result_bytes');
   }
   const output: BEdge = {from: edge.from, relation: edge.relation, to: edge.to, origins: edge.origins, discovery: !known};
   const eb = measure(output);
   const nb = added && eb !== null ? measure(added) : 0;
   if (eb === null || nb === null) return refuse('work_limit');
   const edgeBytes = eb + Number(result.edges.length !== 0);
   const nodeBytes = added ? nb + 1 : 0;
   const addition = edgeBytes + nodeBytes;
   const cost = addition * serializationRate;
   if (cost > QUERY_WORK_LIMIT - budget.work) return refuse('work_limit');
   if (added?.projection) admission.byteOmissions++;
   if (!admission.fits(addition, cost)) {
    if (added?.projection) admission.byteOmissions--;
    return refuse('result_bytes');
   }
   reserve(cost);
   admission.payload += addition;
   if (added) history.set(added, events.length);
   events.push({edgeBytes, nodeBytes, added: !!added});
   result.edges.push(output);
   return {added};
  },
 });

 function trimTopology(): boolean {
  if (admission.fits()) return true;
  refuse('result_bytes');
  while (!admission.fits() && events.length > 0) {
   const event = events.pop()!;
   if (event.added) {
    const node = nodes.pop()!;
    if (node.projection?.status === 'omitted') {
     if (node.projection.reason === 'work_limit') admission.workOmissions--;
     else admission.byteOmissions--;
    }
   }
   admission.payload -= event.edgeBytes + event.nodeBytes;
   result.edges.pop();
  }
  return admission.fits();
 }

 if (!trimTopology()) return rejectSeed('result_bytes');
 if (!contextResult) return finish();

 const projectId = ownedProjectId(owner.knowledge, reserve);
 if (projectId === undefined) {
  admission.reasons.add('project_absent');
  projectStatus({status: 'absent'}, absentBytes);
 } else {
  admission.byteOmissions++;
  projectStatus(omission('result_bytes'), byteMarker);
 }
 if (!trimTopology()) return rejectSeed('result_bytes');

 // Each optional receipt can be undone if a later refusal grows the mandatory envelope.
 const undo: Array<() => void> = [];
 function refreshProjectionComplete() {
  contextResult!.projectionComplete = admission.byteOmissions === 0 && admission.workOmissions === 0 &&
   !admission.reasons.has('project_absent');
 }
 function tryProjection(delta: number, cost: number): OmissionReason | undefined {
  if (cost > QUERY_WORK_LIMIT - budget.work) return 'work_limit';
  admission.byteOmissions--;
  refreshProjectionComplete();
  if (admission.fits(delta, cost)) return undefined;
  admission.byteOmissions++;
  refreshProjectionComplete();
  return 'result_bytes';
 }
 function changeNodeBytes(node: ContextNode, delta: number): void {
  admission.payload += delta;
  const event = history.get(node);
  if (event !== undefined) events[event].nodeBytes += delta;
 }
 function workOmitted(node?: ContextNode): void {
  admission.reasons.add('work_limit');
  admission.byteOmissions--;
  admission.workOmissions++;
  const delta = workMarker - byteMarker;
  if (node) {
   node.projection = omission('work_limit');
   changeNodeBytes(node, delta);
  } else projectStatus(omission('work_limit'), workMarker);
 }

 let stopped = projectId === null;
 if (typeof projectId === 'string') {
  const plan = prepareOwnedProjection(owner.knowledge, projectId, reserve);
  if (plan === null) stopped = true;
  else {
   const bytes = includedWrapperBytes + plan.bytes;
   const wrapperWork = includedWrapperBytes * serializationRate;
   const reason = tryProjection(bytes - byteMarker, plan.copyWork + wrapperWork);
   stopped = reason === 'work_limit';
   if (reason === undefined) {
    reserve(wrapperWork);
    const data = plan.copy();
    if (data?.type !== 'project') return invalid();
    projectStatus({status: 'included', data}, bytes);
    undo.push(() => {
     admission.byteOmissions++;
     projectStatus(omission('result_bytes'), byteMarker);
    });
   }
  }
 }
 if (stopped) workOmitted();

 for (const node of nodes) {
  if (!node.projection) continue;
  if (!stopped && node.kind === 'project') {
   if (contextResult.project.status === 'included') {
    const reference = {status: 'project_reference', id: contextResult.project.data.id} as const;
    const bytes = measure(reference);
    if (bytes === null) stopped = true;
    else {
     const delta = bytes - byteMarker;
     const cost = bytes * serializationRate;
     const reason = tryProjection(delta, cost);
     stopped = reason === 'work_limit';
     if (reason === undefined) {
      reserve(cost);
      node.projection = reference;
      changeNodeBytes(node, delta);
      undo.push(() => {
       admission.byteOmissions++;
       node.projection = omission('result_bytes');
       changeNodeBytes(node, -delta);
      });
     }
    }
   }
  } else if (!stopped) {
   const plan = prepareOwnedProjection(owner.knowledge, node.id, reserve);
   if (plan === null) stopped = true;
   else {
    const delta = includedWrapperBytes + plan.bytes - byteMarker;
    const wrapperWork = includedWrapperBytes * serializationRate;
    const reason = tryProjection(delta, plan.copyWork + wrapperWork);
    stopped = reason === 'work_limit';
    if (reason === undefined) {
     reserve(wrapperWork);
     const data = plan.copy();
     if (data === null || data.type !== node.kind) return invalid();
     node.projection = {status: 'included', data};
     changeNodeBytes(node, delta);
     undo.push(() => {
      admission.byteOmissions++;
      node.projection = omission('result_bytes');
      changeNodeBytes(node, -delta);
     });
    }
   }
  }
  if (stopped) workOmitted(node);
 }
 refreshProjectionComplete();
 while (!admission.fits() && undo.length > 0) {
  undo.pop()!();
  refreshProjectionComplete();
 }
 if (!trimTopology()) return rejectSeed('result_bytes');
 refreshProjectionComplete();
 return finish();
}

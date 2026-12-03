import { graphIndexContext, indexedEdgeEvidence, indexedUnifiedGraph } from '../graph/index';
import { prepareOwnedObservations } from '../graph/nodes';
import { indexedRecordEvidence } from '../knowledge/index';
import { summarizeDatabaseIntegrity } from '../database/integrity';
import { admitsAggregateReferences, MAX_EVIDENCE_REFERENCES } from '../evidence/budget';
import type { OwnedClaimPlan, PreparedObservation } from '../evidence/verification';
import { InfrastructureError } from '../infrastructure/errors';
import type { CoverageMetricName } from '../contracts/coverage';
import { QueryBudget, QUERY_WORK_LIMIT, jsonStringBytes } from './budget';
import {
 limitationOrder, type ClaimEvaluation, type ClaimRef, type ClaimResult, type ContextLimitation,
 type DatabaseIntegrityStatus, type VerificationEntry, type VerificationOptions, type VerificationUnavailableReason,
} from './claim-types';
import { compactJsonBytes } from './compact-json';
import { topologyOwner } from './owned';
import { workRefused } from './selection-work';
import { buildTopology } from './topology';
import {
 accountingError, contextLimit, digits, serializationRate, type BResult, type HasTopologyReason, type TopologyAdmission,
} from './topology-admission';
import { readContextOptions } from './topology-policy';
import type { ContextOptions, ContextResult, ImpactResult } from './topology-types';

const coverageOrder = ['discovery', 'hashing', 'structural', 'dependency', 'semantic', 'traceability'] as const;
const databaseKinds = new Set(['entity', 'database_table', 'database_mapping', 'migration', 'procedure']);
const databaseRelations = new Set(['MAPS_TO', 'MAPPING_OF', 'MAPS_COLUMN_IN', 'MODIFIES', 'READS', 'WRITES']);
const observations = new Set(['source_file', 'symbol', 'test']);
const DB_NO_SEED = {status: 'unavailable', reason: 'selection_unresolved'} as const;
const fixedBytes = (value: object) => Buffer.byteLength(JSON.stringify(value), 'utf8');
const stringSize = (value: string | null) => value === null ? 4 : value.length + 2;
const boolSize = (value: boolean | null) => value === false ? 5 : 4;
const databaseInitial = {status: 'valid'} as const;
export const C_ENVELOPE_WORK = 262144;
const referenceBase = '{"reference_index":,"freshness":,"reason":}'.length;
const evidenceBase = '{"evidence_index":,"freshness":,"kind":,"result":,"paths":[]}'.length;
const evaluationBase = '{"available":true,"status":,"warnings":[],"evidence":[]}'.length;
const entryBase = '{"claim":,"evaluation":}'.length;

function invalid(): never {
 throw new InfrastructureError('INVALID_CONTRACT', 'Invalid context claim owner.');
}

function initialFields(enabled: boolean, gaps: CoverageMetricName[]): ClaimResult {
 return {
  complete: false, verificationComplete: enabled ? false : null, verificationOutputComplete: enabled ? false : null,
  verification: {selected: 0, attempts: 0, references: 0, evaluated: 0, entries: [], remainingReason: null},
  databaseIntegrity: databaseInitial, limitations: [], coverageGaps: gaps, observationAdequacy: 'unknown',
 };
}

function baseLimitations(result: BResult): Set<ContextLimitation> {
 const set = new Set<ContextLimitation>(['observation_adequacy_unknown']);
 const coverage = result.coverage;
 if (coverage.baseline_state === 'absent') set.add('baseline_absent');
 if (coverage.baseline_state === 'scope_mismatch') set.add('baseline_scope_mismatch');
 if (coverage.baseline_state === 'context_mismatch') set.add('baseline_context_mismatch');
 if (!coverage.discovery_complete) set.add('discovery_incomplete');
 return set;
}

function limitationsBytes(has: (value: ContextLimitation) => boolean): number {
 let count = 0;
 let bytes = 0;
 for (const code of limitationOrder) if (has(code)) bytes += code.length + 2 + Number(count++ > 0);
 return bytes;
}

/** Counts small schema literals arithmetically and only scans variable paths. */
function entrySize(entry: VerificationEntry, budget: QueryBudget): number | null {
 const measure = (value: unknown) => compactJsonBytes(value, amount => budget.charge(amount));
 const claim = measure(entry.claim);
 if (claim === null) return null;
 const {evaluation} = entry;
 if (!evaluation.available) {
  const unavailable = measure(evaluation);
  return unavailable === null ? null : entryBase + claim + unavailable;
 }
 const warnings = measure(evaluation.warnings);
 if (warnings === null || !budget.charge(96)) return null;
 let bytes = entryBase + claim + evaluationBase + stringSize(evaluation.status) + warnings - 2;
 for (const [i, summary] of evaluation.evidence.entries()) {
  if (!budget.charge(96)) return null;
  bytes += evidenceBase + digits(summary.evidence_index) + stringSize(summary.freshness) +
   stringSize(summary.kind) + stringSize(summary.result) + Number(i > 0);
  for (const [j, ref] of summary.paths.entries()) {
   if (!budget.charge(64)) return null;
   bytes += referenceBase + digits(ref.reference_index) + stringSize(ref.freshness) + stringSize(ref.reason) + Number(j > 0);
   if (ref.path !== undefined && ref.hash !== undefined) {
    const path = jsonStringBytes(ref.path, budget);
    if (path === null) return null;
    // Hashes are validated fixed-length ASCII digests.
    bytes += ',"path":,"hash":'.length + path + stringSize(ref.hash);
   }
  }
  if (summary.origins) {
   const origins = measure(summary.origins);
   if (origins === null) return null;
   bytes += ',"origins":'.length + origins;
  }
 }
 return bytes;
}

export function retrieveContext(context: unknown, query: unknown, options?: ContextOptions): ContextResult {
 return queryClaims('context', context, query, options, new QueryBudget()) as ContextResult;
}

export function analyzeImpact(context: unknown, query: unknown, options?: ContextOptions): ImpactResult {
 return queryClaims('impact', context, query, options, new QueryBudget()) as ImpactResult;
}

/** Private genuine-budget continuation. B's legacy admission remains separately callable. */
export function queryClaims(mode: 'context' | 'impact', handle: unknown, query: unknown,
 input: unknown, budget: QueryBudget): ContextResult | ImpactResult {
 let settings: Required<VerificationOptions>;
 let fields: ClaimResult;
 let flags: Set<ContextLimitation>;
 let metadataBase: number;
 const admission = buildTopology(mode, handle, query, budget, () => {
  const {includeVerification, maxVerificationAttempts, maxVerificationReferences, ...topology} = readContextOptions(input, true);
  settings = {includeVerification, maxVerificationAttempts, maxVerificationReferences};
  if (!budget.charge(C_ENVELOPE_WORK)) return contextLimit();
  return topology;
 }, {
  prepare(result) {
   const gaps = coverageOrder.filter(key => result.coverage.metrics[key].state !== 'complete' ||
    result.coverage.metrics[key].denominator === null);
   fields = initialFields(settings.includeVerification, gaps);
   flags = baseLimitations(result);
   if (gaps.length > 0 || coverageOrder.some(key => {
    const metric = result.coverage.metrics[key];
    return metric.denominator !== null && metric.numerator < metric.denominator;
   })) flags.add('coverage_incomplete');
   metadataBase = fixedBytes(fields) - 1 + fixedBytes(settings) - 1;
   const seedless = metadataBase + fixedBytes(DB_NO_SEED) - fixedBytes(databaseInitial);
   // Only fallback metadata is reserved. Known coverage facts and disabled verification
   // cannot grow into unrelated limitation codes after topology is frozen.
   const canEvaluate = settings.includeVerification && settings.maxVerificationAttempts > 0;
   const continuationBytes = settings.includeVerification ?
    9 + stringSize('verification_references') - 4 : 3 + stringSize('disabled') - 4;
   const seeded = metadataBase + continuationBytes + 48 + limitationsBytes(code => {
    if (flags.has(code)) return true;
    switch (code) {
     case 'topology_incomplete': case 'database_invalid': case 'database_unavailable':
     case 'result_bytes': case 'work_limit': return true;
     case 'projection_incomplete': return result.mode === 'context';
     case 'verification_incomplete': case 'verification_output_incomplete': return settings.includeVerification;
     case 'verification_disabled': return !settings.includeVerification;
     case 'unverified_evidence': case 'partial_evidence': case 'stale_evidence': case 'unknown_evidence':
     case 'contradicted_evidence': case 'inconclusive_evidence': case 'conflicting_evidence': return canEvaluate;
     default: return false;
    }
   });
   return (has: HasTopologyReason) => result.seed ? seeded : seedless + limitationsBytes(code =>
    flags.has(code) || code === 'selection_unresolved' || code === 'topology_incomplete' || code === 'database_unavailable' ||
    (settings.includeVerification && (code === 'verification_incomplete' || code === 'verification_output_incomplete')) ||
    ((code === 'result_bytes' || code === 'work_limit') && has(code)));
  },
 });
 return completeClaims(admission, handle, settings!, fields!, flags!, metadataBase!);
}

function completeClaims(admission: TopologyAdmission, handle: unknown, settings: Required<VerificationOptions>,
 fields: ClaimResult, flags: Set<ContextLimitation>, metadataBase: number): ContextResult | ImpactResult {
 const {result, budget} = admission;
 const verification = fields.verification;
 let entryBytes = 0;
 const increments: number[] = [];
 const set = (value: ContextLimitation) => flags.add(value);
 const maxBytes = result.limits.maxResultBytes;
 let databaseDelta = 0;
 const database = (status: DatabaseIntegrityStatus) => {
  fields.databaseIntegrity = status;
  databaseDelta = fixedBytes(status) - fixedBytes(databaseInitial);
 };
 const metadataSize = () => metadataBase + databaseDelta + limitationsBytes(code => flags.has(code)) +
  digits(verification.selected) + digits(verification.attempts) + digits(verification.references) + digits(verification.evaluated) - 4 +
  stringSize(verification.remainingReason) - 4 +
  boolSize(fields.verificationComplete) + boolSize(fields.verificationOutputComplete) - (settings.includeVerification ? 10 : 8);
 const size = (addition = 0, work = 0) => admission.baseSize(0, work) + metadataSize() + entryBytes + addition;

 if (!result.topologyComplete) set('topology_incomplete');
 if (result.projectionComplete === false) set('projection_incomplete');
 if (result.reasons.includes('result_bytes')) set('result_bytes');
 if (result.reasons.includes('work_limit')) set('work_limit');

 const suffix = (reason: VerificationUnavailableReason) => {
  verification.remainingReason = reason;
  if (reason === 'result_bytes' || reason === 'work_limit') set(reason);
 };
 function outputFlags(): void {
  if (!settings.includeVerification) return;
  fields.verificationComplete = !!result.seed && verification.evaluated === verification.selected;
  fields.verificationOutputComplete = fields.verificationComplete && verification.entries.length === verification.selected;
  if (fields.verificationComplete) flags.delete('verification_incomplete'); else set('verification_incomplete');
  if (fields.verificationOutputComplete) flags.delete('verification_output_incomplete'); else set('verification_output_incomplete');
 }
 function finish(): ContextResult | ImpactResult {
  fields.limitations = limitationOrder.filter(code => flags.has(code));
  const predicted = size();
  if (predicted > maxBytes) return contextLimit();
  const final = {...result, ...fields, work: budget.work, limits: {...result.limits, ...settings}} as ContextResult | ImpactResult;
  if (fixedBytes(final) !== predicted) return accountingError();
  return final;
 }
 if (!result.seed) {
  set('selection_unresolved');
  set('database_unavailable');
  database(DB_NO_SEED);
  outputFlags();
  return finish();
 }

 const queue: ({claim: ClaimRef; id: string} | {claim: ClaimRef; edge: BResult['edges'][number]})[] = [];
 let relevant = false;
 let projectNode = false;
 for (const [index, node] of result.nodes.entries()) {
  if (databaseKinds.has(node.kind)) relevant = true;
  if (node.kind === 'project') projectNode = true;
  if (!observations.has(node.kind)) queue.push({claim: {kind: 'node', index}, id: node.id});
 }
 if (result.mode === 'context' && result.project.status === 'included' && !projectNode)
  queue.push({claim: {kind: 'project'}, id: result.project.data.id});
 for (const [index, edge] of result.edges.entries()) {
  if (databaseRelations.has(edge.relation)) relevant = true;
  queue.push({claim: {kind: 'edge', index}, edge});
 }
 verification.selected = queue.length;
 database(relevant ? databaseInitial : {status: 'not_applicable'});
 if (!settings.includeVerification && queue.length > 0) {
  set('verification_disabled');
  suffix('disabled');
 }

 function noteEvaluation(evaluation: Extract<ClaimEvaluation, {available: true}>): void {
  if (evaluation.status === 'unverified') set('unverified_evidence');
  if (evaluation.status === 'partially_verified') set('partial_evidence');
  if (evaluation.status === 'stale') set('stale_evidence');
  if (evaluation.status === 'contradicted') set('contradicted_evidence');
  for (const warning of evaluation.warnings) if (warning.code !== 'local_bytes_only') set(warning.code);
  if (evaluation.evidence.some(item => item.result === 'partial' && item.paths.some(path => path.freshness === 'fresh')))
   set('partial_evidence');
 }
 function publish(entry: VerificationEntry): boolean {
  const bytes = entrySize(entry, budget);
  if (bytes === null) {suffix('work_limit'); return false;}
  const addition = bytes + Number(verification.entries.length > 0);
  const cost = addition * serializationRate;
  if (cost > QUERY_WORK_LIMIT - budget.work) {suffix('work_limit'); return false;}
  verification.entries.push(entry);
  outputFlags();
  if (size(addition, cost) > maxBytes) {
   verification.entries.pop();
   suffix('result_bytes');
   return false;
  }
  budget.charge(cost);
  entryBytes += addition;
  increments.push(addition);
  return true;
 }

 if (settings.includeVerification && queue.length > 0) {
  let owned: ReturnType<typeof topologyOwner> | undefined;
  let prepared: PreparedObservation | undefined;
  const observation = () => {
   const nodes = graphIndexContext(owned?.graph) ?? invalid();
   return prepared ??= prepareOwnedObservations(nodes, budget);
  };
  for (const item of queue) {
   if (verification.attempts >= settings.maxVerificationAttempts) {suffix('verification_attempts'); break;}
   let evaluation: ClaimEvaluation;
   try {
    owned ??= topologyOwner(handle);
    const plan: OwnedClaimPlan = 'id' in item ? indexedRecordEvidence(owned.knowledge, item.id, budget) :
     indexedEdgeEvidence(owned.graph, item.edge.from, item.edge.relation, item.edge.to, budget);
    if (!admitsAggregateReferences(verification.references, plan.references, settings.maxVerificationReferences)) {
     suffix('verification_references');
     break;
    }
    if (plan.references > MAX_EVIDENCE_REFERENCES) evaluation = {available: false, reason: 'evidence_limit'};
    else {
     const evaluate = plan.prepare(budget, observation);
     verification.references += plan.references;
     verification.attempts++;
     evaluation = evaluate();
     verification.evaluated++;
     noteEvaluation(evaluation);
    }
   } catch (error) {
    if (error === workRefused) {suffix('work_limit'); break;}
    if (!(error instanceof InfrastructureError) || error.code !== 'EVIDENCE_LIMIT') throw error;
    evaluation = {available: false, reason: 'evidence_limit'};
   }
   if (!publish({claim: item.claim, evaluation})) break;
  }
 }

 if (relevant) {
  try {
   const graph = indexedUnifiedGraph(topologyOwner(handle).graph);
   const check = summarizeDatabaseIntegrity(graph, budget);
   if (!check.ok) set('database_invalid');
   database(check.ok ? {status: 'valid'} : {status: 'invalid', diagnosticCount: check.diagnosticCount});
  } catch (error) {
   if (error === workRefused) {
    database({status: 'unavailable', reason: 'work_limit'});
    set('work_limit');
   } else if (error instanceof InfrastructureError && error.code === 'DATABASE_LIMIT')
    database({status: 'unavailable', reason: 'database_limit'});
   else throw error;
   set('database_unavailable');
  }
 }
 outputFlags();
 while (size() > maxBytes && verification.entries.length > 0) {
  verification.entries.pop();
  entryBytes -= increments.pop()!;
  suffix('result_bytes');
  outputFlags();
 }
 return finish();
}

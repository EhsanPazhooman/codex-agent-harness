import type { SourceCoverage } from '../contracts/coverage';
import { admitsBytes, CANDIDATE_LIMIT, QueryBudget, QUERY_WORK_LIMIT, RESULT_BYTE_LIMIT } from './budget';
import { InfrastructureError } from '../infrastructure/errors';
import { contextCoverage, selectionCatalogSize } from './owned';
import { candidateBytes, checkResolutionBytes, mandatoryEnvelope } from './result-admission';
import { selectContextTarget, type SelectionCandidate, type SelectionOutcome } from './selection';

export type TargetCandidate = SelectionCandidate;
export type ResolutionReason = SelectionOutcome['reasons'][number] | 'result_bytes';
export type CoverageSummary = Pick<SourceCoverage, 'baseline_state' | 'discovery_complete' | 'metrics'>;
export interface ResolutionLimits {
 queryTextCodeUnits: number;
 queryTextBytes: number;
 candidates: number;
 work: number;
 resultBytes: number;
}
export interface TargetResolution {
 status: SelectionOutcome['status'];
 candidates: TargetCandidate[];
 selectionComplete: boolean;
 totalMatches: number | null;
 reasons: ResolutionReason[];
 coverage: CoverageSummary;
 work: number;
 limits: ResolutionLimits;
}

const QUERY_TEXT_LIMIT = 4096;
// Three possible empty envelope measurements plus the envelope portion of the final check.
const ENVELOPE_UNITS = 1024;
const SERIALIZATION_RATE = 12;
export const FIXED_ENVELOPE_WORK = 4 * ENVELOPE_UNITS * SERIALIZATION_RATE + 2048;

function decimalDigits(value: number): number {
 let digits = 1;
 while (value >= 10) {
  value = Math.floor(value / 10);
  digits++;
 }
 return digits;
}

/** Private continuation path, also exercised with a precharged genuine budget in boundary tests. */
export function resolveWithBudget(context: unknown, query: unknown, budget: QueryBudget): TargetResolution {
 selectionCatalogSize(context);
 if (!budget.charge(FIXED_ENVELOPE_WORK)) {
  // A fresh public budget always admits the fixed envelope reservation.
  throw new InfrastructureError('CONTEXT_LIMIT', 'Target resolution envelope work exceeds its limit.');
 }
 const selection = selectContextTarget(context, query, budget);
 return admitSelection(selection, contextCoverage(context), budget);
}

/** Trusted bounded A3 projection. Caller has already reserved fixed envelope work. */
export function admitSelection(selection: SelectionOutcome, coverage: CoverageSummary, budget: QueryBudget): TargetResolution {
 const limits = {queryTextCodeUnits:QUERY_TEXT_LIMIT,queryTextBytes:QUERY_TEXT_LIMIT,
  candidates:CANDIDATE_LIMIT,work:QUERY_WORK_LIMIT,resultBytes:RESULT_BYTE_LIMIT};
 const initial: TargetResolution = {
  status:selection.status,candidates:[],selectionComplete:selection.selectionComplete,
  totalMatches:selection.totalMatches,reasons:selection.reasons,coverage,work:0,limits,
 };
 const measureEnvelope = (envelope: TargetResolution): number => {
  const bytes = Buffer.byteLength(JSON.stringify(envelope), 'utf8');
  mandatoryEnvelope(bytes + decimalDigits(budget.work) - 1);
  if (bytes - 1 + decimalDigits(QUERY_WORK_LIMIT) > ENVELOPE_UNITS)
   throw new InfrastructureError('CONTEXT_ACCOUNTING', 'Target resolution envelope accounting mismatch.');
  return bytes - 1; // Remove the single digit for work:0.
 };
 const fallback = (): TargetResolution => {
  const result:TargetResolution = {...initial,status:'unavailable',selectionComplete:false,
   reasons:selection.reasons.includes('candidate_limit') ? ['candidate_limit','work_limit'] : ['work_limit']};
  const fixedBytes = measureEnvelope(result);
  result.work = budget.work;
  checkResolutionBytes(result, fixedBytes + decimalDigits(result.work));
  return result;
 };
 const completeBytes = measureEnvelope(initial);
 if (!selection.candidates.length) {
  initial.work = budget.work;
  checkResolutionBytes(initial, completeBytes + decimalDigits(initial.work));
  return initial;
 }

 const payloads = [0];
 for (const candidate of selection.candidates) {
  const bytes = candidateBytes(candidate, budget);
  if (bytes === null) return fallback();
  const next = payloads[payloads.length - 1] + bytes + (payloads.length > 1 ? 1 : 0);
  payloads.push(next);
  // Even the shorter hypothetical envelope cannot admit any longer prefix.
  if (!admitsBytes(completeBytes + decimalDigits(budget.work), next)) break;
 }

 let count = payloads.length - 1;
 let envelope = initial;
 let fixedBytes = completeBytes;
 const fits = () => {
  const payload = payloads[count];
  const finalWork = budget.work + SERIALIZATION_RATE * payload;
  return admitsBytes(fixedBytes + decimalDigits(finalWork), payload);
 };
 if (count < selection.candidates.length || !fits()) {
  envelope = {...initial,status:initial.totalMatches === 1 ? 'unavailable' : 'ambiguous',
   selectionComplete:false,reasons:[...initial.reasons,'result_bytes']};
  fixedBytes = measureEnvelope(envelope);
  // Omission changes the envelope even when the remaining candidates fit.
  count = Math.min(count, selection.candidates.length - 1);
  while (count > 0 && !fits()) count--;
 }
 const payload = payloads[count];
 if (!budget.charge(SERIALIZATION_RATE * payload)) return fallback();
 envelope.work = budget.work;
 envelope.candidates = selection.candidates.slice(0, count);
 const predicted = fixedBytes + decimalDigits(envelope.work) + payload;
 mandatoryEnvelope(predicted);
 checkResolutionBytes(envelope, predicted);
 return envelope;
}

export function resolveContextTarget(context: unknown, query: unknown): TargetResolution {
 return resolveWithBudget(context, query, new QueryBudget());
}

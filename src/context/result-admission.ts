import { InfrastructureError } from '../infrastructure/errors';
import { admitsBytes, jsonStringBytes, type QueryBudget } from './budget';
import type { SelectionCandidate } from './selection';

// Property names, colons, commas, braces and the empty matchedBy brackets.
const CANDIDATE_PUNCTUATION = '{"id":,"kind":,"matchedBy":[],"idSelectable":}'.length;

export function candidateBytes(candidate: SelectionCandidate, budget: QueryBudget): number | null {
 // Includes bounded field collection, arithmetic, prefix bookkeeping and eventual slice.
 if (!budget.charge(128)) return null;
 let bytes = CANDIDATE_PUNCTUATION + (candidate.idSelectable ? 4 : 5);
 const values = [candidate.id, candidate.kind, ...candidate.matchedBy];
 bytes += Math.max(0, candidate.matchedBy.length - 1);
 if (candidate.lifecycle !== undefined) {
  bytes += ',"lifecycle":'.length;
  values.push(candidate.lifecycle);
 }
 for (const value of values) {
  const size = jsonStringBytes(value, budget);
  if (size === null) return null;
  bytes += size;
 }
 return bytes;
}

export function mandatoryEnvelope(bytes: number): void {
 if (!admitsBytes(0, bytes)) throw new InfrastructureError('CONTEXT_LIMIT', 'Target resolution envelope exceeds its limit.');
}

export function checkResolutionBytes(result: object, expected?: number): void {
 const actual = Buffer.byteLength(JSON.stringify(result), 'utf8');
 if (expected !== undefined && actual !== expected)
  throw new InfrastructureError('CONTEXT_ACCOUNTING', 'Target resolution byte accounting mismatch.');
 mandatoryEnvelope(actual);
}

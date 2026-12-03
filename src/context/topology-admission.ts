import { InfrastructureError } from '../infrastructure/errors';
import type { QueryBudget } from './budget';
import type { BReason, ContextTopology, ImpactTopology, OmissionReason } from './topology-types';

export type BResult = ContextTopology | ImpactTopology;
export type HasTopologyReason = (reason: BReason) => boolean;
export interface TopologyExtension {
 prepare(result: BResult): (has: HasTopologyReason) => number;
}
const reasonOrder: readonly BReason[] = Object.freeze([
 'selection_unresolved', 'depth', 'nodes', 'examined_edges', 'returned_edges',
 'result_bytes', 'work_limit', 'project_absent', 'projection_omitted',
]);
export const omission = (reason: OmissionReason) => ({status: 'omitted', reason} as const);
export const byteMarker = '{"status":"omitted","reason":"result_bytes"}'.length;
export const workMarker = '{"status":"omitted","reason":"work_limit"}'.length;
export const notRequestedBytes = '{"status":"not_requested"}'.length;
export const includedWrapperBytes = '{"status":"included","data":}'.length;
export const absentBytes = '{"status":"absent"}'.length;
const fixedEnvelopeBytes = 2048;
export const B_ENVELOPE_WORK = 65536;
export const serializationRate = 12;

export function digits(input: number): number {
 let count = 1;
 for (let value = input; value >= 10; value = Math.floor(value / 10)) count++;
 return count;
}

export function accountingError(): never {
 throw new InfrastructureError('CONTEXT_ACCOUNTING', 'Context result byte accounting mismatch.');
}

export function contextLimit(): never {
 throw new InfrastructureError('CONTEXT_LIMIT', 'Context result exceeds its limit.');
}

/** Counts payload (with separators) separately from bounded, scalar-only metadata. */
export class TopologyAdmission {
 readonly reasons = new Set<BReason>();
 private readonly base: number;
 private readonly extra: ((has: HasTopologyReason) => number) | undefined;
 payload = 0;
 projectDelta = 0;
 byteOmissions = 0;
 workOmissions = 0;

 constructor(readonly result: BResult, readonly budget: QueryBudget, extension?: TopologyExtension) {
  // The result is initially empty, with work/counters zero, false topology and null projection.
  this.base = Buffer.byteLength(JSON.stringify(result), 'utf8');
  if (this.base + 200 > fixedEnvelopeBytes) accountingError();
  this.extra = extension?.prepare(result);
 }

 private has(reason: BReason): boolean {
  return this.reasons.has(reason) ||
   (reason === 'result_bytes' && this.byteOmissions > 0) ||
   (reason === 'work_limit' && this.workOmissions > 0) ||
   (reason === 'projection_omitted' && (this.byteOmissions > 0 || this.workOmissions > 0));
 }

 baseSize(delta = 0, additionalWork = 0): number {
  const {result} = this;
  let bytes = this.base + this.payload + this.projectDelta + delta;
  bytes += digits(this.budget.work + additionalWork) + digits(result.examinedEdges) +
   digits(result.policySkipped.direction) + digits(result.policySkipped.draft) - 4;
  bytes += Number(result.projectionComplete === false) + Number(result.alternativesComplete === false) -
   Number(result.topologyComplete);
  let count = 0;
  for (const reason of reasonOrder) {
   if (this.has(reason)) bytes += reason.length + 2 + (count++ === 0 ? 0 : 1);
  }
  return bytes;
 }

 fits(delta = 0, additionalWork = 0): boolean {
  return this.baseSize(delta, additionalWork) + (this.extra?.(reason => this.has(reason)) ?? 0) <= this.result.limits.maxResultBytes;
 }

 finish(): BResult {
  const predicted = this.baseSize();
  if (!this.fits()) return contextLimit();
  this.result.reasons = reasonOrder.filter(reason => this.has(reason));
  this.result.work = this.budget.work;
  if (!this.extra && Buffer.byteLength(JSON.stringify(this.result), 'utf8') !== predicted) return accountingError();
  return this.result;
 }
}

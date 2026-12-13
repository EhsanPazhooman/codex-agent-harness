import { isKnownExotic } from '../context/exotic';
import { isWellFormedText } from '../contracts/identities';
import { InfrastructureError } from '../infrastructure/errors';
import { activeCandidateBudget } from '../resources/transaction-admission';
import { candidateKnowledgeRecords } from '../resources/policy';

export const invalid = (): never => { throw new InfrastructureError('INVALID_CONTRACT', 'Invalid bootstrap candidate input.'); };
export const limit = (): never => { throw new InfrastructureError('BOOTSTRAP_LIMIT', 'Bootstrap candidate exceeds a resource limit.'); };
export const changed = (): never => { throw new InfrastructureError('PREPARATION_CHANGED', 'Project observation changed during preparation.'); };
export const compare = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
const forbidden = new Set(['__proto__', 'prototype', 'constructor']);

function guardArrayPrototype(): void {
 // This guard verifies the standard prototype chain and rejects inherited
 // symbol accessors before any downstream validator can iterate arrays.
 if (isKnownExotic([])) return invalid();
 for (let prototype = Array.prototype; prototype !== null; prototype = Object.getPrototypeOf(prototype)) {
  const keys = Object.getOwnPropertyNames(prototype);
  for (let i = 0; i < keys.length; i++) {
   const key = keys[i];
   const index = Number(key);
   if (!Number.isInteger(index) || index < 0 || index >= 0xffffffff || String(index) !== key) continue;
   const descriptor = Object.getOwnPropertyDescriptor(prototype, key)!;
   if (!Object.hasOwn(descriptor, 'value')) return invalid();
  }
 }
}

export function capture(input: unknown, maximumBytes = 24 * 1024 * 1024, maximumVisits = 250000, maximumReviews = 10_000): unknown {
 guardArrayPrototype();
 let bytes = 0, visits = 0;
 const ancestors = new Set<object>();
 function text(value: string): string {
  if (value.length > maximumBytes - bytes) return limit();
  bytes += Buffer.byteLength(value, 'utf8');
  if (bytes > maximumBytes) return limit();
  if (!isWellFormedText(value)) return invalid();
  return value;
 }
 function visit(value: unknown, depth: number, listLimit = maximumVisits): unknown {
  if (++visits > maximumVisits || depth > 67) return limit();
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'string') return text(value);
  if (typeof value === 'number') {
   if (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))) return invalid();
   return value;
  }
  if (!value || typeof value !== 'object' || isKnownExotic(value) || ancestors.has(value)) return invalid();
  const array = Array.isArray(value);
  const length = array ? Object.getOwnPropertyDescriptor(value, 'length')!.value as number : 0;
  if (array && (length > maximumVisits - visits || length > listLimit)) return limit();
  const keys = Object.getOwnPropertyNames(value);
  if (keys.length - Number(array) > maximumVisits - visits) return limit();
  if (array && keys.length !== length + 1) return invalid();
  const out: any = array ? [] : Object.create(null);
  ancestors.add(value);
  for (let i = 0; i < (array ? length : keys.length); i++) {
   const key = array ? String(i) : keys[i];
   if (!array && (++visits > maximumVisits || forbidden.has(text(key)))) {
    if (visits > maximumVisits) return limit();
    return invalid();
   }
   const descriptor = Object.getOwnPropertyDescriptor(value, key);
   if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) return invalid();
   if (depth === 0 && key === 'records' && Array.isArray(descriptor.value) && !isKnownExotic(descriptor.value)) {
    activeCandidateBudget()?.checkCeiling('knowledge.records', candidateKnowledgeRecords, descriptor.value.length,
     'exact', 'KNOWLEDGE_LIMIT', 'Candidate Knowledge model records.');
   }
   const nextLimit = depth === 0 && (key === 'records' || key === 'requirementApprovals') ? candidateKnowledgeRecords :
    depth === 0 && key === 'reviews' ? maximumReviews : depth === 2 && key === 'decisions' ? 10 : maximumVisits;
   const child = visit(descriptor.value, depth + 1, nextLimit);
   if (array) {
    const element = {__proto__: null, value: child, enumerable: true, writable: true, configurable: true};
    Object.defineProperty(out, key, element);
   } else {
    out[key] = child;
   }
  }
  ancestors.delete(value);
  return out;
 }
 return visit(input, 0);
}

export function exact(value: unknown, keys: string[]): Record<string, unknown> {
 if (!value || typeof value !== 'object' || Array.isArray(value) ||
     Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) return invalid();
 return value as Record<string, unknown>;
}
export function reason(value: unknown): string {
 if (typeof value !== 'string' || value.length > 4096 ||
     Buffer.byteLength(value, 'utf8') > 4096 || !value.trim()) return invalid();
 return value;
}

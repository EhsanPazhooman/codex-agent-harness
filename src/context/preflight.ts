import { types } from 'node:util';
import { InfrastructureError } from '../infrastructure/errors';
import { isWellFormedText } from '../contracts/identities';
import { isKnownExotic } from './exotic';

const MAX_BYTES = 1024 * 1024;
const MAX_NODES = 10000;
const MAX_DEPTH = 64;
const forbidden = new Set(['__proto__', 'prototype', 'constructor']);
function invalid(): never { throw new InfrastructureError('INVALID_CONTRACT', 'Invalid query context input.'); }
function limit(): never { throw new InfrastructureError('CONTEXT_LIMIT', 'Query context input exceeds its resource limit.'); }

/** Validate an untrusted JSON tree before any validator can clone or inspect it. */
export function preflightContextInput(input: unknown): void {
 let nodes = 0, bytes = 0;
 const ancestors = new Set<object>();
 function charge(text: string): void {
  // Every UTF-16 code unit requires at least one UTF-8 byte, including pairs.
  if (text.length > MAX_BYTES - bytes) return limit();
  bytes += Buffer.byteLength(text, 'utf8');
  if (bytes > MAX_BYTES) return limit();
  if (!isWellFormedText(text)) return invalid();
 }
 function visit(value: unknown, depth: number): void {
  if (++nodes > MAX_NODES || depth > MAX_DEPTH) return limit();
  if (value === null || typeof value === 'boolean') return;
  if (typeof value === 'string') { charge(value); return; }
  if (typeof value === 'number') {
   if (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))) return invalid();
   return;
  }
  if (typeof value !== 'object' || types.isProxy(value)) return invalid();
  const array = Array.isArray(value);
  const proto = Object.getPrototypeOf(value);
  if (array ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) return invalid();
  if (Object.getOwnPropertySymbols(value).length) return invalid();
  if (isKnownExotic(value)) return invalid();
  if (ancestors.has(value)) return invalid();
  const names = Object.getOwnPropertyNames(value);
  const length = array ? Object.getOwnPropertyDescriptor(value, 'length')?.value : undefined;
  if (array && (typeof length !== 'number' || names.length !== length + 1)) return invalid();
  ancestors.add(value);
  for (const name of names) {
   if (array && name === 'length') continue;
   if (array && (name.length > 10 || !/^(0|[1-9]\d*)$/.test(name) || Number(name) >= length)) return invalid();
   if (!array) {
    if (++nodes > MAX_NODES || depth + 1 > MAX_DEPTH) return limit();
    if (forbidden.has(name)) return invalid();
    charge(name);
   }
   const descriptor = Object.getOwnPropertyDescriptor(value, name);
   if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) return invalid();
   visit(descriptor.value, depth + 1);
  }
  ancestors.delete(value);
 }
 visit(input, 0);
}

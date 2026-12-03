import { isAbsolute, normalize } from 'node:path';
import { isKnownExotic } from '../context/exotic';
import { isWellFormedText } from '../contracts/identities';
import { InfrastructureError } from '../infrastructure/errors';
import type { ProjectRoot } from '../infrastructure/paths';
import { YAML_MAX_BYTES, YAML_MAX_DEPTH, YAML_MAX_NODES } from '../infrastructure/yaml';

export function invalid(): never {
  throw new InfrastructureError('INVALID_CONTRACT', 'Invalid sync metadata contract.');
}

export function limit(boundary: string): never {
  throw new InfrastructureError('SYNC_LIMIT', 'Sync limit exceeded. ' + boundary);
}

const prototypes = [Array.prototype, Object.prototype];
const standard = prototypes.map(prototype => Object.getOwnPropertyDescriptors(prototype));
const forbidden = new Set(['__proto__', 'prototype', 'constructor']);

// Downstream YAML and schema code uses ordinary arrays. Check both standard
// prototypes before it can encounter inherited descriptor or iterator hooks.
export function guardPrototypes(): void {
  for (let i = prototypes.length - 1; i >= 0; i--) {
    const prototype = prototypes[i];
    if (Object.getPrototypeOf(prototype) !== (i === 0 ? Object.prototype : null)) return invalid();
    const keys = Reflect.ownKeys(prototype);
    if (keys.length !== Reflect.ownKeys(standard[i]).length) return invalid();
    for (let j = 0; j < keys.length; j++) {
      const key = keys[j];
      if (!Object.hasOwn(standard[i], key)) return invalid();
      const expected = Reflect.get(standard[i], key) as PropertyDescriptor;
      const current = Object.getOwnPropertyDescriptor(prototype, key)!;
      if (current.enumerable !== expected.enumerable || current.configurable !== expected.configurable) return invalid();
      if (Object.hasOwn(expected, 'value')) {
        if (!Object.hasOwn(current, 'value') || current.value !== expected.value || current.writable !== expected.writable) return invalid();
      } else if (!Object.hasOwn(current, 'get') || !Object.hasOwn(current, 'set') ||
                 current.get !== expected.get || current.set !== expected.set) return invalid();
    }
  }
}

const entriesMax = 2048;
const directoriesMax = 32;
const shortTextMax = 4096;

/** Counts logical occurrences before passing a detached tree to legacy validators. */
export function capture(input: unknown): unknown {
  guardPrototypes();
  let visits = 0;
  let bytes = 0;
  const ancestors = new Set<object>();
  function chargeVisit(depth: number): void {
    if (++visits > YAML_MAX_NODES || depth > YAML_MAX_DEPTH) limit('Structured nodes or depth.');
  }
  function text(value: string, maximum = YAML_MAX_BYTES): string {
    if (value.length > maximum || value.length > YAML_MAX_BYTES - bytes) return limit('Metadata text.');
    const size = Buffer.byteLength(value, 'utf8');
    bytes += size;
    if (size > maximum || bytes > YAML_MAX_BYTES) return limit('Metadata text.');
    if (!isWellFormedText(value)) return invalid();
    return value;
  }
  function copy(value: unknown, depth: number, field = ''): unknown {
    chargeVisit(depth);
    if (typeof value === 'string') {
      const short = field === 'path' || field === 'acceptance_last' || field === 'approval_reason' || field === 'reason';
      return text(value, short ? shortTextMax : YAML_MAX_BYTES);
    }
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number') {
      if (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))) return invalid();
      return value;
    }
    if (!value || typeof value !== 'object' || isKnownExotic(value) || ancestors.has(value)) return invalid();
    ancestors.add(value);
    const array = Array.isArray(value);
    const length = array ? Object.getOwnPropertyDescriptor(value, 'length')!.value as number : 0;
    if (array && depth === 1 && field === 'entries' && length > entriesMax) return limit('Plan entries.');
    if (array && depth === 1 && field === 'directories' && length > directoriesMax) return limit('Plan directories.');
    if (length > YAML_MAX_NODES - visits) return limit('Structured nodes.');
    const keys = Object.getOwnPropertyNames(value);
    if (array && keys.length !== length + 1) return invalid();
    if (!array && keys.length * 2 > YAML_MAX_NODES - visits) return limit('Structured nodes.');
    const out: Record<string, unknown> | unknown[] = array ? [] : Object.create(null);
    for (let i = 0; i < (array ? length : keys.length); i++) {
      const key = array ? String(i) : keys[i];
      if (!array) {
        chargeVisit(depth + 1);
        if (forbidden.has(text(key))) return invalid();
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) return invalid();
      const child = copy(descriptor.value, depth + 1, key);
      if (Array.isArray(out)) out.push(child);
      else out[key] = child;
    }
    ancestors.delete(value);
    return out;
  }
  return copy(input, 0);
}

export function captureRootInput(input: unknown): ProjectRoot {
  guardPrototypes();
  if (!input || typeof input !== 'object' || isKnownExotic(input) || Array.isArray(input) ||
      Object.getOwnPropertyNames(input).length !== 1) return invalid();
  const descriptor = Object.getOwnPropertyDescriptor(input, 'canonical');
  if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) return invalid();
  const canonical: unknown = descriptor.value;
  if (typeof canonical !== 'string' || canonical.length > shortTextMax ||
      Buffer.byteLength(canonical, 'utf8') > shortTextMax || !isWellFormedText(canonical) ||
      canonical.includes('\0') || !isAbsolute(canonical) || normalize(canonical) !== canonical) return invalid();
  return Object.freeze({canonical});
}

import { parseAllDocuments, stringify, isAlias, isMap, isScalar, isSeq } from 'yaml';
import { InfrastructureError } from './errors';
import { readText, type Access } from './filesystem';
import type { ProjectRoot } from './paths';

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export const YAML_MAX_BYTES = 1024 * 1024;
export const YAML_MAX_DEPTH = 64;
export const YAML_MAX_NODES = 10000;
const badKey = (key: string): boolean => ['__proto__', 'prototype', 'constructor'].includes(key);
function invalid(): never { throw new InfrastructureError('INVALID_YAML', 'YAML contains unsupported or invalid structured data.'); }

/** Validates and clones JSON data without invoking getters or accepting exotic objects. */
export function canonicalJson(value: unknown): JsonValue { return cloneJson(value, false); }

// The serialization budget is internal: callers cannot configure or bypass it.
function cloneJson(value: unknown, bounded: boolean): JsonValue {
  let count = 0;
  let bytes = 0;
  function charge(s: string): void {
    if (!bounded) return;
    bytes += Buffer.byteLength(s, 'utf8');
    if (bytes > YAML_MAX_BYTES) throw new InfrastructureError('YAML_LIMIT', 'YAML exceeds the output size limit.');
  }
  const ancestors = new Set<object>();
  function copy(v: unknown, depth: number): JsonValue {
    if (++count > YAML_MAX_NODES || depth > YAML_MAX_DEPTH) return invalid();
    if (typeof v === 'string') { charge(v); return v; }
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number') { if (!Number.isFinite(v) || (Number.isInteger(v) && !Number.isSafeInteger(v))) return invalid(); return v; }
    if (typeof v !== 'object') return invalid();
    if (ancestors.has(v)) return invalid();
    const proto = Object.getPrototypeOf(v);
    if (Array.isArray(v) ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) return invalid();
    ancestors.add(v);
    let result: JsonValue;
    if (Array.isArray(v)) {
      if (Object.keys(v).length !== v.length || Object.getOwnPropertyNames(v).length !== v.length + 1 || Object.getOwnPropertySymbols(v).length) return invalid();
      const out: JsonValue[] = [];
      for (let i = 0; i < v.length; i++) {
        const d = Object.getOwnPropertyDescriptor(v, String(i));
        if (!d || !('value' in d)) return invalid();
        out.push(copy(d.value, depth + 1));
      }
      result = out;
    } else {
      if (Object.getOwnPropertySymbols(v).length) return invalid();
      const out: { [key: string]: JsonValue } = Object.create(null);
      for (const key of Object.getOwnPropertyNames(v).sort()) {
        if (++count > YAML_MAX_NODES || depth + 1 > YAML_MAX_DEPTH) return invalid();
        charge(key);
        const d = Object.getOwnPropertyDescriptor(v, key);
        if (badKey(key) || !d || !d.enumerable || !('value' in d)) return invalid();
        out[key] = copy(d.value, depth + 1);
      }
      result = out;
    }
    ancestors.delete(v); return result;
  }
  return copy(value, 0);
}

export function parseYaml(text: string): JsonValue {
  if (Buffer.byteLength(text, 'utf8') > YAML_MAX_BYTES) throw new InfrastructureError('YAML_LIMIT', 'YAML exceeds the input size limit.');
  let docs;
  try { docs = parseAllDocuments(text, { version: '1.2', schema: 'core', uniqueKeys: true, strict: true }); }
  catch { return invalid(); }
  if (docs.length !== 1) return invalid();
  const doc = docs[0];
  if (doc.errors.length || doc.warnings.length) {
    if (doc.errors.some(e => e.code === 'DUPLICATE_KEY')) throw new InfrastructureError('DUPLICATE_YAML_KEY', 'YAML mapping contains a duplicate key.');
    return invalid();
  }
  if (doc.directives?.yaml.explicit && doc.directives.yaml.version !== '1.2') return invalid();
  if (doc.directives && Object.keys(doc.directives.tags).some(tag => tag !== '!!')) return invalid();
  const stack: Array<{ node: any; depth: number }> = [{ node: doc.contents, depth: 0 }];
  let count = 0;
  while (stack.length) {
    const { node, depth } = stack.pop()!;
    if (++count > YAML_MAX_NODES || depth > YAML_MAX_DEPTH) throw new InfrastructureError('YAML_LIMIT', 'YAML structural limit exceeded.');
    if (node === null) continue;
    if (isAlias(node) || node.anchor || node.tag) return invalid();
    if (isMap(node)) {
      for (const pair of node.items) {
        if (!isScalar(pair.key) || typeof pair.key.value !== 'string' || badKey(pair.key.value) || (pair.key.value === '<<' && pair.key.type === 'PLAIN')) return invalid();
        stack.push({ node: pair.key, depth: depth + 1 }, { node: pair.value, depth: depth + 1 });
      }
    } else if (isSeq(node)) {
      for (const item of node.items) stack.push({ node: item, depth: depth + 1 });
    } else if (!isScalar(node)) return invalid();
  }
  try { return canonicalJson(doc.toJS({ maxAliasCount: 0 })); } catch (e) { if (e instanceof InfrastructureError) throw e; return invalid(); }
}

export function serializeYaml(value: unknown): string {
  const data = cloneJson(value, true);
  const output = stringify(data, { lineWidth: 0, indent: 2, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'QUOTE_DOUBLE' }).replace(/\r\n/g, '\n');
  if (Buffer.byteLength(output, 'utf8') > YAML_MAX_BYTES) throw new InfrastructureError('YAML_LIMIT', 'YAML exceeds the output size limit.');
  return output;
}
export async function readYaml(root: ProjectRoot, identity: string, access: Access): Promise<JsonValue> { return parseYaml(await readText(root, identity, access)); }

import { parseAllDocuments, stringify, isAlias, isMap, isScalar, isSeq } from 'yaml';
import { types } from 'node:util';
import { InfrastructureError } from './errors';
import { readText, type Access } from './filesystem';
import type { ProjectRoot } from './paths';
import { OperationBudget } from '../resources/budget';
import { artifactResource, assertPublicationPolicy, isCandidatePolicy, resourceRegistry, usesBoundedArtifact, type YamlArtifact } from '../resources/policy';
import { hasCandidateWriter, operationBudget } from '../resources/transaction-admission';
import { preflightLaboratoryYaml } from './yaml-preflight';

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export const YAML_MAX_BYTES = resourceRegistry['storage.yaml.bytes'].legacy;
export const YAML_MAX_DEPTH = resourceRegistry['storage.yaml.depth'].legacy;
export const YAML_MAX_NODES = resourceRegistry['storage.yaml.structured_nodes'].legacy;
const badKey = (key: string): boolean => ['__proto__', 'prototype', 'constructor'].includes(key);
function invalid(): never { throw new InfrastructureError('INVALID_YAML', 'YAML contains unsupported or invalid structured data.'); }

export interface ArtifactCodec {
  readonly artifact: YamlArtifact;
  readonly budget: OperationBudget;
}
const outputMessage = 'YAML exceeds the output size limit.';
const structureMessage = 'YAML structural limit exceeded.';
const invalidMessage = 'YAML contains unsupported or invalid structured data.';

/** Validates and clones JSON data without invoking getters or accepting exotic objects. */
export function canonicalJson(value: unknown, codec?: ArtifactCodec): JsonValue {
  return cloneJson(value, false, codec?.artifact ?? 'yaml', codec?.budget ?? new OperationBudget('artifact.validate'));
}

function cloneJson(value: unknown, bounded: boolean, artifact: YamlArtifact, budget: OperationBudget,
 emission?: {bytes: number}): JsonValue {
  const nodeId = artifactResource(artifact, 'structured_nodes');
  const parserNodeId = artifactResource(artifact, 'parser_nodes');
  const depthId = artifactResource(artifact, 'depth');
  const bytesId = artifactResource(artifact, 'bytes');
  const scalarId = artifactResource(artifact, 'scalar_bytes');
  const entriesId = artifactResource(artifact, 'entries');
  const mappingId = artifactResource(artifact, 'mapping_entries');
  // The legacy structural refusal code is part of the existing contract.
  const structureCode = usesBoundedArtifact(budget.policy, artifact) ? 'YAML_LIMIT' : 'INVALID_YAML';
  const message = usesBoundedArtifact(budget.policy, artifact) ? structureMessage : invalidMessage;
  let count = 0;
  let bytes = 0;
  function charge(s: string, depth: number): void {
    if (!bounded && !usesBoundedArtifact(budget.policy, artifact)) return;
    const amount = Buffer.byteLength(s, 'utf8');
    if (usesBoundedArtifact(budget.policy, artifact)) budget.check(scalarId, amount, 'exact', 'YAML_LIMIT', structureMessage);
    bytes += amount;
    budget.check(bytesId, bytes, 'lower_bound', 'YAML_LIMIT', outputMessage);
    budget.charge('work.codec_bytes', amount, 'YAML_LIMIT', outputMessage);
    if (emission) {
      emission.bytes += amount;
      // yaml's double-quoted output can expand newlines to indented physical lines.
      for (let i = 0; i < s.length; i++) {
        const unit = s.charCodeAt(i);
        if (unit === 10) emission.bytes += 4 * depth + 16;
        else if (unit === 34 || unit === 92) emission.bytes++;
        else if (unit < 32 || (unit >= 0xd800 && unit <= 0xdfff)) emission.bytes += 5;
      }
    }
  }
  function visit(depth: number): void {
    budget.check(nodeId, ++count, 'lower_bound', structureCode, message);
    if (emission) budget.check(parserNodeId, count, 'lower_bound', 'YAML_LIMIT', structureMessage);
    budget.check(depthId, depth, 'lower_bound', structureCode, message);
    budget.charge('work.structured_visits', 1, structureCode, message);
    if (emission) emission.bytes += 32 + 4 * depth;
  }
  const ancestors = new Set<object>();
  function copy(v: unknown, depth: number): JsonValue {
    visit(depth);
    if (typeof v === 'string') { charge(v, depth); return v; }
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number') { if (!Number.isFinite(v) || (Number.isInteger(v) && !Number.isSafeInteger(v))) return invalid(); return v; }
    if (typeof v !== 'object') return invalid();
    if (types.isProxy(v) || ancestors.has(v)) return invalid();
    const proto = Object.getPrototypeOf(v);
    if (Array.isArray(v) ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) return invalid();
    ancestors.add(v);
    let result: JsonValue;
    if (Array.isArray(v)) {
      if (usesBoundedArtifact(budget.policy, artifact)) budget.check(entriesId, v.length, 'exact', structureCode, message);
      budget.check(nodeId, count + v.length, 'lower_bound', structureCode, message);
      if (Object.getOwnPropertyNames(v).length !== v.length + 1 || Object.getOwnPropertySymbols(v).length) return invalid();
      const out: JsonValue[] = [];
      for (let i = 0; i < v.length; i++) {
        const d = Object.getOwnPropertyDescriptor(v, String(i));
        if (!d?.enumerable || !('value' in d)) return invalid();
        out.push(copy(d.value, depth + 1));
      }
      result = out;
    } else {
      if (Object.getOwnPropertySymbols(v).length) return invalid();
      const out: { [key: string]: JsonValue } = Object.create(null);
      const keys = Object.getOwnPropertyNames(v);
      if (usesBoundedArtifact(budget.policy, artifact)) budget.check(mappingId, keys.length, 'exact', structureCode, message);
      budget.check(nodeId, count + keys.length * 2, 'lower_bound', structureCode, message);
      for (const key of keys.sort()) {
        visit(depth + 1);
        charge(key, depth + 1);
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

export function parseYaml(text: string, codec?: ArtifactCodec): JsonValue {
  const artifact = codec?.artifact ?? 'yaml';
  const budget = codec?.budget ?? new OperationBudget('artifact.parse');
  const bytes = Buffer.byteLength(text, 'utf8');
  const message = 'YAML exceeds the input size limit.';
  budget.check(artifactResource(artifact, 'bytes'), bytes, 'exact', 'YAML_LIMIT', message);
  budget.charge('work.codec_bytes', bytes, 'YAML_LIMIT', message);
  const release = budget.reserve('retained.codec_input_bytes', bytes, 'YAML_LIMIT', message);
  try {
    if (usesBoundedArtifact(budget.policy, artifact)) preflightLaboratoryYaml(text, artifact, budget);
    return parseAdmittedYaml(text, artifact, budget);
  } finally { release(); }
}

function parseAdmittedYaml(text: string, artifact: YamlArtifact, budget: OperationBudget): JsonValue {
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
    budget.check(artifactResource(artifact, 'structured_nodes'), ++count, 'lower_bound', 'YAML_LIMIT', structureMessage);
    budget.check(artifactResource(artifact, 'depth'), depth, 'lower_bound', 'YAML_LIMIT', structureMessage);
    budget.charge('work.structured_visits', 1, 'YAML_LIMIT', structureMessage);
    if (node === null) continue;
    if (isAlias(node) || node.anchor || node.tag) return invalid();
    if (usesBoundedArtifact(budget.policy, artifact) && isScalar(node) && typeof node.value === 'string') {
      budget.check(artifactResource(artifact, 'scalar_bytes'), Buffer.byteLength(node.value), 'exact',
        'YAML_LIMIT', structureMessage);
    }
    if (isMap(node)) {
      for (const pair of node.items) {
        if (!isScalar(pair.key) || typeof pair.key.value !== 'string' || badKey(pair.key.value) || (pair.key.value === '<<' && pair.key.type === 'PLAIN')) return invalid();
        stack.push({ node: pair.key, depth: depth + 1 }, { node: pair.value, depth: depth + 1 });
      }
    } else if (isSeq(node)) {
      for (const item of node.items) stack.push({ node: item, depth: depth + 1 });
    } else if (!isScalar(node)) return invalid();
  }
  try { return cloneJson(doc.toJS({ maxAliasCount: 0 }), false, artifact, budget); }
  catch (e) { if (e instanceof InfrastructureError) throw e; return invalid(); }
}

export function serializeYaml(value: unknown, codec?: ArtifactCodec): string {
  const artifact = codec?.artifact ?? 'yaml';
  const budget = codec?.budget ?? new OperationBudget('artifact.serialize');
  const emission = usesBoundedArtifact(budget.policy, artifact) ? {bytes: 0} : undefined;
  const data = cloneJson(value, true, artifact, budget, emission);
  const release = budget.reserve('retained.codec_emission_bytes', emission?.bytes ?? 0, 'YAML_LIMIT', outputMessage);
  try {
    const output = stringify(data, { lineWidth: 0, indent: 2, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'QUOTE_DOUBLE' }).replace(/\r\n/g, '\n');
    const bytes = Buffer.byteLength(output, 'utf8');
    budget.check(artifactResource(artifact, 'bytes'), bytes, 'exact', 'YAML_LIMIT', outputMessage);
    budget.charge('work.codec_bytes', bytes, 'YAML_LIMIT', outputMessage);
    if (usesBoundedArtifact(budget.policy, artifact)) preflightLaboratoryYaml(output, artifact, budget);
    return output;
  } finally { release(); }
}
export function serializePublishedYaml(value: unknown, artifact: YamlArtifact, budget = operationBudget('artifact.publish')): string {
  if (!isCandidatePolicy(budget.policy) || !hasCandidateWriter()) assertPublicationPolicy(budget.policy);
  return serializeYaml(value, {artifact, budget});
}
export async function readYaml(root: ProjectRoot, identity: string, access: Access): Promise<JsonValue> {
  const artifact = access.kind === 'configuration' ? 'configuration' : 'yaml';
  return parseYaml(await readText(root, identity, access), {artifact, budget: new OperationBudget('artifact.parse')});
}

import { validateConfig } from '../config/validation';
import { buildNodeIndex } from '../graph/nodes';
import { validateGraphReferences } from '../graph/validation';
import { hashBytes } from '../infrastructure/hashing';
import { canonicalJson, parseYaml, type JsonValue } from '../infrastructure/yaml';
import { createKnowledgeIndex } from '../knowledge';
import { validateRequirementChange } from '../knowledge/lifecycle';
import { canonicalSourceScope, sourceScopeFingerprint } from '../source/scope-identity';
import { validateKnowledgeRecordType } from '../validation/validator';
import { bindMigration, executeMigration, refuseMigration, type Dataset } from './execution';
import { definitionHash, fields, MIGRATION_REGISTRY, validateMigrationRegistry } from './registry';
import type { DataDomain } from './types';

export const FIXTURE_ID = 'ip17-c-knowledge-fixture-v1';
export const FIXTURE_MARKER = '.harness/ip17-c-fixture';
export const FIXTURE_SOURCE = 'synthetic/example.txt';
export const FIXTURE_SOURCE_TEXT = 'IP-17-C synthetic requirement implementation reference.\n';
export const FIXTURE_TARGETS = Object.freeze([
  'project-knowledge/global.yaml', 'project-knowledge/requirements/example.yaml',
  'project-knowledge/graph/relationships.yaml',
] as const);
const [project, requirement, graph] = FIXTURE_TARGETS;
const knowledge = 'knowledge-records';
const semantic = 'semantic-graph';
const schemas = MIGRATION_REGISTRY.schemas.filter(schema => schema.domain === knowledge || schema.domain === semantic);
const rows = [[knowledge, 2], [knowledge, 3], [semantic, 2]] as const;
const registry = validateMigrationRegistry({
  id: FIXTURE_ID,
  schemas: [...schemas, ...rows.map(([domain, version]) => ({domain, version,
    contract: `fixture-${domain}-v${version}`, validator: `fixture-validate-${domain}-v${version}`}))],
  steps: rows.map(([domain, to]) => ({id: `fixture-${domain}-to-${to}`, domain, from: to - 1, to,
    transformation: `fixture-transform-${domain}-to-${to}`, preservation: `fixture-preserve-${domain}-to-${to}`})),
});

function invalid(): never { return refuseMigration('MIGRATION_FIXTURE_DATA_INVALID'); }

function object(value: JsonValue | undefined): Record<string, JsonValue> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  return value;
}

function entries(data: Dataset, domain: DataDomain, version: number): Dataset {
  const paths = domain === knowledge ? [project, requirement] : [graph];
  if (Object.keys(data).length !== paths.length || paths.some(path => !Object.hasOwn(data, path))) return invalid();
  const result: Record<string, JsonValue> = {};
  for (const path of paths) {
    const doc = object(data[path]);
    if (version === 1) result[path] = doc;
    else if (domain === knowledge && version === 2) {
      if (!fields(doc, 'version', 'record') || doc.version !== 2) return invalid();
      const body = object(doc.record as JsonValue);
      if (Object.hasOwn(body, 'schema_version')) return invalid();
      result[path] = {schema_version: 1, ...body};
    } else if (domain === knowledge && version === 3) {
      if (!fields(doc, 'version', 'identity', 'claims') || doc.version !== 3 ||
          !fields(doc.identity, 'id', 'type')) return invalid();
      const claims = object(doc.claims as JsonValue);
      if (['schema_version', 'id', 'type'].some(key => Object.hasOwn(claims, key))) return invalid();
      result[path] = {schema_version: 1, ...doc.identity, ...claims} as JsonValue;
    } else {
      if (!fields(doc, 'version', 'links') || doc.version !== 2 || !Array.isArray(doc.links)) return invalid();
      result[path] = {schema_version: 1, edges: doc.links.map((link: JsonValue) => {
        if (!Array.isArray(link) || link.length !== 5) return invalid();
        const [from, to, relation, origin, evidence] = link;
        return {from, to, relation, origin, evidence};
      })};
    }
  }
  return result;
}

const sourceHash = hashBytes(Buffer.from(FIXTURE_SOURCE_TEXT));
const scope = canonicalSourceScope({include: [FIXTURE_SOURCE], exclude: []});
const inventory = {
  schema_version: 1, scope, scope_fingerprint: sourceScopeFingerprint(scope), complete: true, issues: [],
  files: [{path: FIXTURE_SOURCE, language: 'text', read_status: 'hashed',
    size_bytes: Buffer.byteLength(FIXTURE_SOURCE_TEXT), hash: sourceHash}],
  exclusions: {mandatory: 0, development: 0, configured: 0, not_included: 0, binary: 0, unsafe: 0, linked: 0, nonregular: 0},
};

function records(values: Dataset) {
  const summary = validateKnowledgeRecordType('project', values[project]);
  const claim = validateKnowledgeRecordType('requirement', values[requirement]);
  if (!validateRequirementChange(claim, claim, []).ok || !claim.evidence.length ||
      claim.evidence.some(item => item.path !== FIXTURE_SOURCE || item.hash !== sourceHash ||
        item.inputs?.some(input => input.path !== FIXTURE_SOURCE || input.hash !== sourceHash))) return invalid();
  return [{path: project, record: summary}, {path: requirement, record: claim}];
}

function complete(recordsV1: Dataset, graphV1: Dataset): string {
  const locations = records(recordsV1);
  const index = createKnowledgeIndex(locations);
  const nodes = buildNodeIndex(locations, inventory);
  const result = validateGraphReferences(graphV1[graph], 'semantic_review', nodes);
  if (!result.ok) return invalid();
  const document = result.graph.document();
  if (document.edges.length !== 1 || document.edges[0].from !== locations[1].record.id ||
      document.edges[0].to !== 'FILE:' + FIXTURE_SOURCE || document.edges[0].relation !== 'IMPLEMENTED_AT' ||
      !document.edges[0].evidence.length || document.edges[0].evidence.some(item => item.path !== FIXTURE_SOURCE ||
        item.hash !== sourceHash || item.inputs?.some(input => input.path !== FIXTURE_SOURCE || input.hash !== sourceHash))) return invalid();
  return definitionHash('harness-fixture-semantics-v1', canonicalJson([index.all(), nodes.all(), document]));
}

function transform(data: Dataset, domain: DataDomain, version: number): unknown {
  if (domain === semantic) {
    const doc = object(data[graph]);
    const links = (doc.edges as JsonValue[]).map(edge => {
      const relation = object(edge);
      return [relation.from, relation.to, relation.relation, relation.origin, relation.evidence];
    });
    return {[graph]: {version: 2, links}};
  }
  return Object.fromEntries(Object.entries(data).map(([path, value]) => {
    if (version === 2) {
      const {schema_version: _, ...record} = object(value);
      return [path, {version, record}];
    }
    const {id, type, ...claims} = object(object(value).record);
    return [path, {version, identity: {id, type}, claims}];
  }));
}

const binding = bindMigration(registry, registry.schemas.map(schema => ({
  schema, id: schema.validator, validate(data) {
    const projection = entries(data, schema.domain, schema.version);
    if (schema.domain === knowledge) createKnowledgeIndex(records(projection));
    else validateGraphShape(projection);
  },
})), registry.steps.map(step => ({
  step, transformation: step.transformation, preservation: step.preservation,
  transform: data => transform(data, step.domain, step.to.version),
  before: data => entries(data, step.domain, step.from.version),
  after: data => entries(data, step.domain, step.to.version),
})));

function validateGraphShape(data: Dataset): void {
  const {validateGraphDocument}: typeof import('../validation/validator') = require('../validation/validator');
  validateGraphDocument(data[graph], 'semantic_review');
}

export const fixtureContract = Object.freeze({id: FIXTURE_ID, registry: registry.identity, bindings: binding.identity,
  routes: Object.freeze(registry.steps.map(({id, domain, from, to}) => Object.freeze({id, domain, from, to})))});

export function fixtureCandidates(values: Dataset) {
  if (Object.keys(values).length !== FIXTURE_TARGETS.length || FIXTURE_TARGETS.some(path => !Object.hasOwn(values, path))) {
    return invalid();
  }
  const oldRecords = entries({[project]: values[project], [requirement]: values[requirement]}, knowledge, 1);
  const oldGraph = entries({[graph]: values[graph]}, semantic, 1);
  const before = complete(oldRecords, oldGraph);
  const recordResult = executeMigration(binding, {domain: knowledge, from: 1, to: 3}, oldRecords);
  const graphResult = executeMigration(binding, {domain: semantic, from: 1, to: 2}, oldGraph);
  const documents = [...recordResult.documents, ...graphResult.documents];
  const candidates = Object.fromEntries(documents.map(row => [row.path, parseYaml(row.yaml)]));
  const after = fixtureCandidateMeaning(candidates);
  if (before !== after) return refuseMigration('MIGRATION_PRESERVATION_FAILED');
  return {documents, semanticHash: before,
    preservation: [...recordResult.preservation, ...graphResult.preservation]};
}

export function fixtureCandidateMeaning(values: Dataset): string {
  if (Object.keys(values).length !== FIXTURE_TARGETS.length || FIXTURE_TARGETS.some(path => !Object.hasOwn(values, path))) {
    return invalid();
  }
  return complete(entries({[project]: values[project], [requirement]: values[requirement]}, knowledge, 3),
    entries({[graph]: values[graph]}, semantic, 2));
}

export function verifyFixtureSource(text: string, config: string): void {
  if (text !== FIXTURE_SOURCE_TEXT) return invalid();
  const value = validateConfig(parseYaml(config));
  if (sourceScopeFingerprint(value.source) !== inventory.scope_fingerprint) return invalid();
}

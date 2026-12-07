'use strict';

const path = require('node:path');
const {generate, scope} = require('./fixtures.cjs');

const [packageDir, project, groupText] = process.argv.slice(2);
const groups = Number(groupText);
const load = name => require(path.join(packageDir, 'dist', name));
const projectContext = {project_id: 'ip20-domain', branch: 'review'};
const jsonBytes = value => Buffer.byteLength(JSON.stringify(value));

function buildModel(inventory) {
  const records = [];
  const edges = [];
  const evidence = [];
  function record(type, directory, id, fields, refs = []) {
    const identity = type === 'project' ? 'project-knowledge/global.yaml' : `project-knowledge/${directory}/${id.toLowerCase()}.yaml`;
    const item = {schema_version: 1, id, type, title: `Synthetic ${id}`, description: 'Deterministic capacity observation.', evidence: refs, ...fields};
    records.push({path: identity, record: item});
    return item;
  }
  function edge(from, relation, to, refs = []) {
    edges.push({from, relation, to, origin: 'semantic_review', evidence: refs});
  }
  record('project', '', 'PRJ-CAPACITY', {scope_summary: 'Generated mixed fixture.'});
  for (let n = 0; n < groups; n++) {
    const file = inventory.files[n % inventory.files.length];
    const auxiliary = inventory.files[(n + 1) % inventory.files.length];
    const review = {kind: 'source_review', path: file.path, hash: file.hash, result: 'supports',
      details: 'Synthetic evidence reference.', inputs: [{path: auxiliary.path, hash: auxiliary.hash}]};
    evidence.push(review);
    const suffix = String(n).padStart(4, '0');
    const req = record('requirement', 'requirements', 'REQ-' + suffix, {status: 'draft', acceptance_criteria: ['Review the fixture output.']}, [review]);
    const feature = record('feature', 'features', 'FEAT-' + suffix, {});
    const entity = record('entity', 'database/entities', 'ENT-' + suffix, {properties: [{name: 'value', type: 'string'}]});
    const table = record('database_table', 'database/tables', 'TBL-' + suffix, {
      name: 'row_' + suffix, schema_coverage: 'reference_only',
      columns: [{name: 'value', type: 'text', nullable: false}], constraints: [], indexes: []
    });
    const mapping = record('database_mapping', 'database/mappings', 'MAP-' + suffix, {property: 'value', column: 'value'});
    edge(feature.id, 'SPECIFIED_BY', req.id, [review]);
    edge(feature.id, 'IMPLEMENTED_AT', load('contracts/identities').makeIdentity('source_file', file.path));
    edge(mapping.id, 'MAPPING_OF', entity.id);
    edge(mapping.id, 'MAPS_COLUMN_IN', table.id);
  }
  return {records, edges, evidence};
}

async function main() {
  await generate(project, 'distributed', 40);
  const root = await load('infrastructure/paths').resolveProjectRoot(project);
  const inventory = await load('source/inventory').scanSourceInventory(root, scope);
  const {records, edges, evidence} = buildModel(inventory);
  const graph = {schema_version: 1, edges};
  const emptyGraph = {schema_version: 1, edges: []};
  const outcomes = {};
  async function step(name, work) {
    const start = performance.now();
    try {
      const {value, summary} = await work();
      outcomes[name] = {elapsed_ms: performance.now() - start, ...summary};
      return value;
    } catch (error) {
      outcomes[name] = {elapsed_ms: performance.now() - start, ok: false, code: error.code ?? error.name, message: error.message};
      return undefined;
    }
  }
  await step('knowledge_index', () => {
    const value = load('knowledge/index').createKnowledgeIndex(records);
    return {value, summary: {ok: true, indexed: value.all().length}};
  });
  await step('evidence_collection', () => {
    const value = load('evidence/freshness').evaluateEvidenceCollection(evidence, inventory);
    return {value, summary: {ok: true, items: value.length, all_fresh: value.every(item => item.freshness === 'fresh'), bytes: jsonBytes(value)}};
  });
  await step('requirement_verification', () => {
    const value = load('evidence/verification').verifyKnowledgeRecord(records[1].record, inventory);
    return {value, summary: {ok: true, result: value, bytes: jsonBytes(value)}};
  });
  await step('requirement_fingerprint', () => {
    const value = load('knowledge/lifecycle').requirementFingerprint(records[1].record);
    return {value, summary: {ok: true, digest: value}};
  });
  const preparation = await step('bootstrap_prepare', async () => {
    const value = await load('bootstrap').prepareBootstrap(root, projectContext);
    const report = value.report();
    return {value, summary: {ok: true, structural_edges: report.structuralGraph.edges.length, bytes: jsonBytes(report)}};
  });
  if (preparation) await step('candidate_preview', async () => {
    const value = await load('bootstrap').validateBootstrapCandidate(preparation, {
      records, semanticGraph: graph, reviews: [], requirementApprovals: []
    });
    const report = value.report();
    return {value, summary: {ok: true, approval_required: report.approvalRequired,
      bytes: jsonBytes(report), artifacts: value.artifacts().map(({path, sizeBytes}) => ({path, sizeBytes}))}};
  });
  const nodes = await step('graph_nodes', () => {
    const value = load('graph/nodes').buildNodeIndex(records, inventory);
    return {value, summary: {ok: true, known_input_nodes: records.length + inventory.files.length}};
  });
  let unified;
  if (nodes) {
    const validated = await step('graph_validate', () => {
      const value = load('graph/validation').validateGraphReferences(graph, 'semantic_review', nodes);
      return {value, summary: value.ok ? {ok: true, yaml_bytes: Buffer.byteLength(load('infrastructure/yaml').serializeYaml(value.graph.document()))}
        : {ok: false, diagnostics: value.diagnostics}};
    });
    if (validated?.ok) unified = await step('graph_merge', () => {
      const empty = load('graph/validation').validateGraphReferences(emptyGraph, 'structural_analysis', nodes);
      const value = load('graph/merge').mergeGraphDocuments(empty.graph, validated.graph);
      return {value, summary: {ok: true, edges: value.edges().length, bytes: jsonBytes(value.edges())}};
    });
  }
  await step('coverage', () => {
    const value = load('source/coverage').calculateSourceCoverage(inventory, projectContext, null);
    return {value, summary: {ok: true, metrics: value.metrics, bytes: jsonBytes(value)}};
  });
  if (unified) {
    await step('database_integrity', () => {
      const value = load('database/integrity').validateDatabaseIntegrity(unified);
      return {value, summary: value.ok ? {ok: true, counts: value.model.counts, bytes: jsonBytes(value)} : value};
    });
    const index = await step('graph_index', () => {
      const value = load('graph/index').createGraphIndex(nodes, unified);
      return {value, summary: {ok: true}};
    });
    await step('graph_traversal', () => {
      const value = load('graph/traversal').traverseGraph(index, 'FEAT-0000');
      return {value, summary: {ok: true, nodes: value.nodes.length, edges: value.edges.length,
        complete: value.complete, examined_edges: value.examinedEdges, bytes: jsonBytes(value)}};
    });
    const queries = load('context');
    const handle = await step('context_construction', () => {
      const value = queries.createQueryContext(index, projectContext, null);
      return {value, summary: {ok: true}};
    });
    if (handle) for (const [label, operation] of [['context', queries.retrieveContext], ['impact', queries.analyzeImpact]]) {
      await step(label, () => {
        const value = operation(handle, {kind: 'id', id: 'FEAT-0000'});
        return {value, summary: {ok: true, result: value, bytes: jsonBytes(value)}};
      });
    }
  }
  return {groups, records: records.length, graph_edges: edges.length, evidence_references: 2 * groups,
    graph_json_bytes: jsonBytes(graph), proposal_json_bytes: jsonBytes({records, semanticGraph: graph, reviews: [], requirementApprovals: []}), outcomes};
}

main().then(result => console.log(JSON.stringify(result))).catch(error => {
  console.log(JSON.stringify({uncaught: {code: error.code ?? error.name, message: error.message}}));
  process.exitCode = 1;
});

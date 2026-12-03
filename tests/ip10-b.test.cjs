const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const api = require('../dist/context');
const traversal = require('../dist/graph/traversal');
const graph = require('../dist/graph');
const {RELATIONS} = require('../dist/contracts/relations');
const {makeIdentity} = require('../dist/contracts/identities');
const nodes = require('../dist/graph/nodes');
const knowledge = require('../dist/knowledge');
const {validateGraphReferences} = require('../dist/graph/validation');
const {mergeGraphDocuments} = require('../dist/graph/merge');
const {canonicalSourceScope, sourceScopeFingerprint} = require('../dist/source/scope-identity');
const {classifySource} = require('../dist/source/classification');
const {parseYaml} = require('../dist/infrastructure/yaml');
const {QueryBudget, QUERY_WORK_LIMIT} = require('../dist/context/budget');
const {B_ENVELOPE_WORK} = require('../dist/context/topology-admission');
const {queryTopology} = require('../dist/context/topology');
const retrieveContextB = (handle, query, options) => queryTopology('context', handle, query, options, new QueryBudget());
const analyzeImpactB = (handle, query, options) => queryTopology('impact', handle, query, options, new QueryBudget());

const hash = 'sha256:' + '1'.repeat(64);
const projectContext = {project_id: 'project', branch: 'main'};
const semantic = 'semantic_review';
const structural = 'structural_analysis';
const bytes = value => Buffer.byteLength(JSON.stringify(value));
const id = id => ({kind: 'id', id});
const keyword = text => ({kind: 'keyword', text});
const file = name => makeIdentity('source_file', name + '.ts');
const edge = (from, relation, to, origin = semantic, evidence = []) => ({from, relation, to, origin, evidence});
const types = {
 project: 'global.yaml', architecture: 'architecture/a.yaml', capability: 'capabilities/a.yaml',
 feature: 'features/a.yaml', requirement: 'requirements/a.yaml', decision: 'decisions/a.yaml',
 api: 'apis/a.yaml', entity: 'database/entities/a.yaml', database_table: 'database/tables/a.yaml',
 database_mapping: 'database/mappings/a.yaml', migration: 'database/migrations/a.yaml',
 procedure: 'database/procedures/a.yaml',
};
function located(type, suffix, fields = {}) {
 const record = parseYaml(fs.readFileSync(path.join(__dirname, 'fixtures', 'valid', type + '.yaml'), 'utf8'));
 const location = suffix && type !== 'project' ? types[type].replace('a.yaml', suffix + '.yaml') : types[type];
 return {path: 'project-knowledge/' + location, record: {...record, ...fields}};
}
function fixture({records = [], files = [], observations = [], edges = [], issues = [], baseline = null} = {}) {
 const scope = canonicalSourceScope({include: ['**'], exclude: []});
 const inventory = {
  schema_version: 1, scope, scope_fingerprint: sourceScopeFingerprint(scope), complete: issues.length === 0, issues,
  exclusions: {mandatory: 0, development: 0, configured: 0, not_included: 0, binary: 0, unsafe: 0, linked: 0, nonregular: 0},
  files: [...files].sort().map(path => ({path, read_status: 'hashed', language: classifySource(path), hash, size_bytes: 1})),
 };
 const nodeIndex = nodes.buildNodeIndex(records, inventory, observations);
 const docs = [structural, semantic].map(origin => {
  const document = {schema_version: 1, edges: edges.filter(edge => edge.origin === origin)};
  const validated = validateGraphReferences(document, origin, nodeIndex);
  assert.ok(validated.ok, JSON.stringify(validated.diagnostics));
  return validated.graph;
 });
 const index = graph.createGraphIndex(nodeIndex, mergeGraphDocuments(...docs));
 return {index, nodeIndex, context: api.createQueryContext(index, projectContext, baseline)};
}
function result(owner, mode, seed, options) {
 return (mode === 'impact' ? analyzeImpactB : retrieveContextB)(owner.context, id(seed), options);
}
function assertConnected(value) {
 const known = new Map(value.nodes.map(node => [node.id, node]));
 assert.equal(known.size, value.nodes.length);
 if (value.seed) assert.equal(value.nodes[0].id, value.seed.id);
 else assert.equal(known.size, 0);
 for (const e of value.edges) assert.ok(known.has(e.from) && known.has(e.to));
 for (const node of value.nodes.slice(1)) {
  const p = node.parent;
  assert.equal(known.get(p.id).depth + 1, node.depth);
  assert.equal(p.direction === 'forward' ? p.to : p.from, node.id);
  assert.equal(p.direction === 'forward' ? p.from : p.to, p.id);
  assert.equal(value.edges.filter(e => e.discovery && e.from === p.from && e.relation === p.relation && e.to === p.to).length, 1);
 }
 assert.ok(bytes(value) <= value.limits.maxResultBytes);
}

test('B rejects forged owners and hostile options before selectors or traversal', () => {
 const owner = fixture({files: ['a.ts']});
 const genuine = graph.traversalCursor;
 let reflections = 0, cursorReads = 0;
 const proxy = new Proxy({}, {ownKeys() { reflections++; throw Error('control'); }});
 const revoked = Proxy.revocable({}, {});
 revoked.revoke();
 const query = {get kind() { reflections++; throw Error('control'); }};
 const date = Object.setPrototypeOf(new Date(), null);
 graph.traversalCursor = index => { cursorReads++; return genuine(index); };
 try {
  for (const fake of [{}, structuredClone(owner.context), JSON.parse(JSON.stringify(owner.context)), {...owner.context},
   owner.index, owner.nodeIndex, proxy, revoked.proxy]) {
   assert.throws(() => retrieveContextB(fake, query, proxy), {code: 'INVALID_CONTRACT', message: 'Invalid query context input.'});
  }
  for (const options of [null, [], proxy, revoked.proxy, date, {get maxDepth() { return query.kind; }},
   Object.defineProperty({}, 'maxNodes', {value: 1}), {[Symbol()]: 0}, {maxDepth: undefined},
   {maxDepth: 100}, {maxDepth: 65}, {maxNodes: 10000}, {maxNodes: 1001}, {maxNodes: 0}, {maxNodes: 1.2},
   {maxResultBytes: 1048577}, {maxExaminedEdges: 10001}, {maxReturnedEdges: 2001}, {maxDepth: -1},
   {includeDrafts: 1}, {maxDepth: '3'}, {maxDepth: NaN}, {work: 1}, {direction: 'reverse'}]) {
   assert.throws(() => analyzeImpactB(owner.context, query, options), {code: 'INVALID_CONTRACT', message: 'Invalid context options.'});
  }
  assert.throws(() => analyzeImpactB(owner.context, {kind: 'id', id: proxy}), {code: 'INVALID_CONTRACT'});
  assert.deepEqual([reflections, cursorReads], [0, 0]);
  assert.throws(() => Reflect.ownKeys(proxy), /control/);
  assert.throws(() => analyzeImpactB(owner.context, id(file('a')), {maxResultBytes: 0}), {code: 'CONTEXT_LIMIT'});
  const limits = Object.assign(Object.create(null), {maxDepth: 64, maxNodes: 1000, maxExaminedEdges: 10000,
   maxReturnedEdges: 2000, maxResultBytes: 1048576, includeDrafts: true});
  assert.deepEqual(result(owner, 'impact', file('a'), limits).limits, {...limits,
   queryTextCodeUnits: 4096, queryTextBytes: 4096, candidates: 100, work: QUERY_WORK_LIMIT});
  assert.deepEqual([reflections, cursorReads], [1, 1]);
 } finally { graph.traversalCursor = genuine; }
});

test('B preserves A facts and an ordered alternatives prefix without reading the graph or records', () => {
 const records = Array.from({length: 101}, (_, n) =>
  located('feature', 'r' + n, {id: 'FEAT-' + String(n).padStart(3, '0'), title: 'Several matches'}));
 const owner = fixture({records});
 const originalCursor = graph.traversalCursor;
 const originalProject = knowledge.ownedProjectId;
 let calls = 0;
 graph.traversalCursor = knowledge.ownedProjectId = () => { calls++; throw Error('control'); };
 try {
  for (const query of [keyword('Several'), keyword('absent'), keyword('x'.repeat(4097))]) {
   const {status, totalMatches, selectionComplete, reasons, coverage, candidates} = api.resolveContextTarget(owner.context, query);
   const actual = retrieveContextB(owner.context, query);
   assert.deepEqual(actual.selection, {status, totalMatches, selectionComplete, reasons});
   assert.deepEqual(actual.coverage, coverage);
   assert.deepEqual(actual.alternatives, candidates);
   assert.equal(actual.alternativesComplete, selectionComplete);
   assert.deepEqual(actual.reasons, ['selection_unresolved']);
   assert.deepEqual(actual.project, {status: 'not_requested'});
   assert.equal(actual.topologyComplete, false);
   assert.equal(actual.projectionComplete, null);
   assertConnected(actual);
  }
  const query = keyword('Several');
  const full = analyzeImpactB(owner.context, query);
  const short = analyzeImpactB(owner.context, query, {
   maxResultBytes: bytes(full) - bytes(full.alternatives) + 230,
  });
  assert.ok(short.alternatives.length > 0 && short.alternatives.length < full.alternatives.length);
  assert.deepEqual(short.alternatives, full.alternatives.slice(0, short.alternatives.length));
  assert.deepEqual(short.reasons, ['selection_unresolved', 'result_bytes']);
  for (let cap = short.limits.maxResultBytes; cap < short.limits.maxResultBytes + 300; cap += 11) {
   const prefix = analyzeImpactB(owner.context, query, {maxResultBytes: cap});
   const oneMore = full.alternatives[prefix.alternatives.length];
   assert.ok(bytes(prefix) <= cap);
   assert.ok(bytes({...prefix, alternatives: [...prefix.alternatives, oneMore]}) > cap);
  }
  const budget = new QueryBudget();
  assert.ok(budget.charge(QUERY_WORK_LIMIT - B_ENVELOPE_WORK - 51200));
  const exhausted = queryTopology('context', owner.context, query, undefined, budget);
  assert.deepEqual(exhausted.selection.reasons, ['work_limit']);
  assert.equal(exhausted.selection.totalMatches, null);
  assert.equal(calls, 0);
  assert.throws(() => graph.traversalCursor(), /control/);
  assert.throws(() => knowledge.ownedProjectId(), /control/);
  assert.equal(calls, 2);
 } finally { graph.traversalCursor = originalCursor; knowledge.ownedProjectId = originalProject; }
});

test('B applies all 16 registry relations independently in both directions and modes', () => {
 const records = Object.keys(types).map(type => located(type, '', {evidence: []}));
 const recordIds = Object.fromEntries(records.map(({record}) => [record.type, record.id]));
 const symbols = [
  {id: makeIdentity('symbol', 'a.ts', 'member'), kind: 'symbol', source_hash: hash},
  {id: makeIdentity('test', 'a.ts', 'test'), kind: 'test', source_hash: hash},
 ];
 const fixtures = {...recordIds, source_file: file('a'), symbol: symbols[0].id, test: symbols[1].id};
 const relations = ['CONTAINS', 'SPECIFIED_BY', 'EXPOSED_BY', 'IMPLEMENTED_AT', 'DEFINED_AT', 'DECLARED_IN',
  'IMPORTS', 'DEPENDS_ON', 'MAPS_TO', 'MAPPING_OF', 'MAPS_COLUMN_IN', 'MODIFIES', 'VERIFIED_BY', 'TESTED_BY', 'READS', 'WRITES'];
 assert.deepEqual(Object.keys(RELATIONS), relations);
 for (const relation of relations) {
  const [[fromKind], [toKind]] = RELATIONS[relation];
  const from = fixtures[fromKind], to = fromKind === toKind ? file('b') : fixtures[toKind];
  const owner = fixture({records, observations: symbols, files: ['a.ts', 'b.ts'],
   edges: [edge(from, relation, to), edge(from, relation, to, structural)]});
  const technical = ['IMPORTS', 'DEPENDS_ON'].includes(relation);
  for (const mode of ['context', 'impact']) for (const direction of ['forward', 'reverse']) {
   const seed = direction === 'forward' ? from : to;
   const actual = result(owner, mode, seed, {includeDrafts: true});
   assertConnected(actual);
   assert.equal(actual.topologyComplete, true, relation);
   if (mode === 'impact' && technical && direction === 'forward') {
    assert.equal(actual.nodes.length, 1, relation);
    assert.deepEqual(actual.policySkipped, {direction: 1, draft: 0});
    continue;
   }
   assert.deepEqual(actual.edges, [{from, relation, to, origins: [semantic, structural], discovery: true}], relation);
   assert.equal(actual.nodes[1].parent.direction, direction, relation);
   assert.equal(actual.nodes[1].parent.classification, technical ?
    (mode === 'impact' ? 'dependency_candidate' : 'dependency_context') : 'traceability_review', relation);
   assert.equal(actual.examinedEdges, 2, relation);
  }
 }
});

test('B impact follows shortest reverse-dependency paths and treats draft and historical links explicitly', () => {
 const records = [
  located('feature', '', {evidence: []}),
  located('requirement', 'draft', {id: 'REQ-HIDDEN', title: 'Hidden title', status: 'draft', evidence: []}),
  located('requirement', 'old', {id: 'REQ-OLD', status: 'deprecated', evidence: []}),
  located('requirement', 'sibling', {id: 'REQ-SIBLING', status: 'approved', evidence: []}),
 ];
 const f = records[0].record.id;
 const edges = [
  edge(file('b'), 'IMPORTS', file('a'), structural), edge(file('c'), 'DEPENDS_ON', file('b')),
  edge(f, 'IMPLEMENTED_AT', file('a')), edge(f, 'SPECIFIED_BY', 'REQ-SIBLING'),
  edge(f, 'SPECIFIED_BY', 'REQ-OLD'), edge(f, 'SPECIFIED_BY', 'REQ-HIDDEN'),
  edge('REQ-HIDDEN', 'IMPLEMENTED_AT', file('secret')), edge('REQ-OLD', 'IMPLEMENTED_AT', file('historic')),
  edge(file('related'), 'IMPORTS', file('historic')), edge(file('historic'), 'IMPORTS', file('wrong')),
  edge(file('wrong'), 'DEPENDS_ON', file('wrong')),
 ];
 const files = ['a', 'b', 'c', 'secret', 'historic', 'related', 'wrong'].map(name => name + '.ts');
 const owner = fixture({records, edges, files});
 const expected = result(owner, 'impact', file('a'), {maxDepth: 8});
 const map = new Map(expected.nodes.map(node => [node.id, node]));
 assert.equal(map.get(file('b')).classification, 'dependency_candidate');
 assert.equal(map.get(file('c')).classification, 'dependency_candidate');
 assert.equal(map.get(file('c')).depth, 2);
 assert.equal(map.get('REQ-OLD').historical, true);
 assert.equal(map.get('REQ-OLD').lifecycle, 'deprecated');
 assert.equal(map.get(file('related')).classification, 'traceability_review');
 assert.equal(map.get(file('related')).parent.classification, 'dependency_candidate');
 assert.equal(map.get('REQ-SIBLING').classification, 'traceability_review');
 assert.equal(map.has(file('secret')), false);
 assert.equal(map.has(file('wrong')), false);
 assert.equal(JSON.stringify(expected).includes('REQ-HIDDEN'), false);
 assert.ok(expected.policySkipped.direction > 0 && expected.policySkipped.draft > 0);
 assert.equal(expected.topologyComplete, true);
 assertConnected(expected);
 assert.deepEqual(expected, result(fixture({records: records.toReversed(), edges: edges.toReversed(), files}),
  'impact', file('a'), {maxDepth: 8}));
 const selectedDraft = result(owner, 'context', 'REQ-HIDDEN', {maxDepth: 8});
 assert.equal(selectedDraft.seed.lifecycle, 'draft');
 assert.ok(selectedDraft.nodes.some(node => node.id === file('secret')));
 assert.ok(result(owner, 'impact', file('a'), {maxDepth: 8, includeDrafts: true}).nodes.some(node => node.id === file('secret')));
 const oldSeed = result(owner, 'impact', 'REQ-OLD', {maxDepth: 8});
 assert.equal(oldSeed.nodes.find(node => node.id === file('related')).classification, 'traceability_review');
});

test('B charges each examined occurrence and keeps connected prefixes across topology and byte caps', () => {
 const connections = [['a', 'a'], ['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd'], ['d', 'a']];
 const files = ['a.ts', 'b.ts', 'c.ts', 'd.ts'];
 const owner = fixture({files, edges: connections.map(([a, b]) => edge(file(a), 'DEPENDS_ON', file(b)))});
 const complete = result(owner, 'context', file('a'));
 assert.equal(complete.examinedEdges, 12);
 assert.equal(complete.edges.length, 6);
 assert.equal(complete.topologyComplete, true);
 assert.equal(complete.projectionComplete, false);
 const atZero = result(owner, 'context', file('a'), {maxDepth: 0});
 assert.deepEqual(atZero.edges.map(e => [e.from, e.to, e.discovery]), [[file('a'), file('a'), false]]);
 assert.deepEqual(atZero.reasons, ['depth', 'project_absent']);
 const cursor = graph.traversalCursor;
 let entries = 0;
 graph.traversalCursor = index => {
  const actual = cursor(index);
  return {...actual, entry(...args) { entries++; return actual.entry(...args); }};
 };
 try {
  for (const cap of [0, 1, 11, 12]) {
   entries = 0;
   const value = result(owner, 'context', file('a'), {maxExaminedEdges: cap});
   assert.equal(entries, cap);
   assert.equal(value.examinedEdges, cap);
   assert.equal(value.topologyComplete, cap === 12);
   assertConnected(value);
  }
 } finally { graph.traversalCursor = cursor; }
 for (const options of [{maxNodes: 1}, {maxNodes: 3}, {maxReturnedEdges: 0}, {maxReturnedEdges: 5}, {maxDepth: 1}]) {
  const value = result(owner, 'context', file('a'), options);
  assertConnected(value);
  if (options.maxDepth === 1) assert.equal(value.topologyComplete, true);
  else assert.equal(value.topologyComplete, false);
 }
 for (let cap = 600; cap <= bytes(complete) + 32; cap += 7) {
  try { assertConnected(result(owner, 'context', file('a'), {maxResultBytes: cap})); }
  catch (error) { assert.equal(error.code, 'CONTEXT_LIMIT'); }
 }
 const skipped = fixture({files: ['a.ts', 'b.ts'], edges: [edge(file('a'), 'IMPORTS', file('b'))]});
 const filtered = result(skipped, 'impact', file('a'), {maxDepth: 0, maxNodes: 1, maxExaminedEdges: 1, maxReturnedEdges: 0});
 assert.equal(filtered.topologyComplete, true);
 assert.deepEqual(filtered.policySkipped, {direction: 1, draft: 0});
 assert.deepEqual(filtered.reasons, []);
});

test('B projects all twelve fixed Knowledge types and keeps bodies detached from both owners', () => {
 const scope = 'private evidence body '.repeat(19000);
 const records = Object.keys(types).map(type => located(type, '', {
  title: 'Title "quoted" 😀', description: 'Normal\nline	with accents é',
  evidence: type === 'requirement' ? [{kind: 'source_review', result: 'supports', path: 'a.ts', hash, details: scope}] : [],
 }));
 const owner = fixture({records, files: ['a.ts']});
 const other = fixture({records: records.map(entry => ({...entry, record: {...entry.record, title: 'New owner'}}))});
 const originalClone = global.structuredClone;
 const originalByteLength = Buffer.byteLength;
 const clones = [];
 let evidenceScans = 0;
 Buffer.byteLength = function(value, ...args) {
  if (value === scope) evidenceScans++;
  return originalByteLength.call(this, value, ...args);
 };
 global.structuredClone = value => {
  if (value?.type && value?.id) {
   assert.equal(Object.hasOwn(value, 'evidence'), false);
   assert.equal(Object.hasOwn(value, 'schema_version'), false);
   clones.push(value.type);
  }
  assert.notEqual(value?.record?.evidence?.[0]?.details, scope);
  return originalClone(value);
 };
 try {
  for (const {record} of records) {
   const {schema_version, evidence, ...expected} = record;
   const actual = result(owner, 'context', record.id);
   assert.equal(actual.projectionComplete, true);
   assert.equal(actual.project.data.id, 'PRJ-EXAMPLE');
   assert.deepEqual(actual.nodes[0].projection, record.type === 'project' ?
    {status: 'project_reference', id: record.id} : {status: 'included', data: originalClone(expected)});
   if (record.type === 'project') assert.deepEqual(actual.project.data, expected);
   assert.equal(JSON.stringify(actual).includes('project-knowledge/'), false);
   assert.equal(JSON.stringify(actual).includes('private evidence body'), false);
   const calls = clones.length;
   assert.equal(Object.hasOwn(result(owner, 'impact', record.id).nodes[0], 'projection'), false);
   assert.equal(clones.length, calls);
  }
 assert.equal(clones.length, 23);
  const r = result(owner, 'context', 'REQ-EXAMPLE');
  r.nodes[0].projection.data.acceptance_criteria.push('changed');
  r.project.data.title = 'changed';
  r.coverage.metrics.discovery.numerator = 88;
  assert.deepEqual(result(owner, 'context', 'REQ-EXAMPLE').nodes[0].projection.data.acceptance_criteria, ['Synthetic criterion']);
  assert.equal(result(other, 'context', 'REQ-EXAMPLE').project.data.title, 'New owner');
  assert.equal(result(other, 'context', 'REQ-EXAMPLE').coverage.metrics.discovery.numerator, 0);
  assert.equal(result(owner, 'context', 'REQ-EXAMPLE').coverage.metrics.discovery.numerator, 1);
  assert.equal(evidenceScans, 0);
  assert.ok(Buffer.byteLength(scope) > 350000);
  assert.equal(evidenceScans, 1);
 } finally { global.structuredClone = originalClone; Buffer.byteLength = originalByteLength; }
 const index = nodes.ownedKnowledge(owner.nodeIndex);
 let calls = 0;
 assert.equal(knowledge.prepareOwnedProjection(index, 'REQ-EXAMPLE', () => { calls++; return false; }), null);
 assert.equal(calls, 1);
 const plan = knowledge.prepareOwnedProjection(index, 'REQ-EXAMPLE', () => true);
 assert.equal(plan.bytes, bytes(plan.copy()));
 assert.throws(() => knowledge.prepareOwnedProjection({...index}, 'REQ-EXAMPLE', () => true), {code: 'INVALID_CONTRACT'});
});

test('B projects only whole records and continues after an oversized project and node', () => {
 const records = [
  located('project', '', {scope_summary: 'p'.repeat(22000)}),
  located('feature', '', {description: 'feature description '.repeat(1000)}),
  located('requirement', '', {status: 'approved', acceptance_criteria: ['keep this', 'and all of this']}),
 ];
 const [prj, f, r] = records.map(e => e.record.id);
 const owner = fixture({records, edges: [edge(f, 'SPECIFIED_BY', r)]});
 const limited = result(owner, 'context', f, {maxResultBytes: 2500});
 assert.equal(limited.topologyComplete, true);
 assert.equal(limited.projectionComplete, false);
 assert.deepEqual(limited.reasons, ['result_bytes', 'projection_omitted']);
 assert.deepEqual(limited.project, {status: 'omitted', reason: 'result_bytes'});
 assert.deepEqual(limited.nodes[0].projection, {status: 'omitted', reason: 'result_bytes'});
 assert.deepEqual(limited.nodes[1].projection.data.acceptance_criteria, records[2].record.acceptance_criteria);
 assertConnected(limited);
 const asSeed = result(owner, 'context', prj, {maxResultBytes: 1800});
 assert.deepEqual(asSeed.nodes[0].projection, asSeed.project);
});

test('B admits a genuine compact result at exactly one MiB and omits the indivisible one-over record', () => {
 const cap = 1048576;
 const p = located('project', '', {scope_summary: '漢'.repeat(174500)});
 const f = located('feature', '', {description: 'é"\\😀' + '字'.repeat(173500)});
 function run(extra) {
  const feature = {...f, record: {...f.record, description: f.record.description + 'x'.repeat(extra)}};
  return result(fixture({records: [p, feature]}), 'context', f.record.id);
 }
 const base = run(0);
 assert.equal(base.projectionComplete, true);
 const gap = cap - bytes(base);
 assert.ok(gap > 0 && gap < 5000);
 const exact = run(gap);
 assert.equal(bytes(exact), cap);
 assert.equal(exact.projectionComplete, true);
 assert.equal(exact.nodes[0].projection.status, 'included');
 const over = run(gap + 1);
 assert.equal(over.project.status, 'included');
 assert.deepEqual(over.nodes[0].projection, {status: 'omitted', reason: 'result_bytes'});
 assert.equal(over.topologyComplete, true);
 assertConnected(over);
 console.log('B genuine compact boundary', bytes(exact), exact.work, bytes(over), over.work);
});

test('B root and fixed envelope observe exact smaller caps and preserve long canonical IDs', () => {
 const owner = fixture({files: ['a.ts']});
 const q = id(file('a'));
 const run = maxResultBytes => analyzeImpactB(owner.context, q, {maxResultBytes});
 let cap = bytes(run(2000));
 cap = bytes(run(cap));
 assert.equal(bytes(run(cap)), cap);
 const short = run(cap - 1);
 assert.equal(short.seed, null);
 assert.equal(short.selection.status, 'resolved');
 assert.deepEqual(short.reasons, ['result_bytes']);
 let fixed = bytes(short);
 fixed = bytes(run(fixed));
 assert.equal(bytes(run(fixed)), fixed);
 assert.throws(() => run(fixed - 1), {code: 'CONTEXT_LIMIT'});
 const long = located('feature', '', {id: 'FEAT-' + 'A'.repeat(9000), title: 'Needle'});
 const other = fixture({records: [long], files: ['a.ts'],
  edges: [edge(long.record.id, 'IMPLEMENTED_AT', file('a'))]});
 const observed = analyzeImpactB(other.context, keyword('Needle'));
 assert.equal(observed.seed.idSelectable, false);
 assert.equal(observed.seed.id, long.record.id);
 assert.equal(observed.nodes[1].parent.id, long.record.id);
 assert.equal(observed.nodes[1].parent.from, long.record.id);
 assert.equal(observed.edges[0].from, long.record.id);
 assertConnected(observed);
});

test('B reserves its envelope before A and uses the same genuine work budget through cursor, lookup and projection', () => {
 const records = [located('project'), located('feature'), located('requirement', '', {status: 'approved'})];
 const [, f, r] = records.map(v => v.record.id);
 const owner = fixture({records, edges: [edge(f, 'SPECIFIED_BY', r)]});
 const query = id(f);
 const ordinary = retrieveContextB(owner.context, query);
 const precharge = QUERY_WORK_LIMIT - ordinary.work;
 const budget = new QueryBudget();
 assert.ok(budget.charge(precharge));
 const trace = [];
 const originalCharge = QueryBudget.prototype.charge;
 const originalCursor = graph.traversalCursor;
 const originalPrepare = knowledge.prepareOwnedProjection;
 const privateA = require('../dist/context/resolution');
 const originalResolve = privateA.resolveWithBudget;
 const originalStringify = JSON.stringify;
 const fullSerializations = [];
 let entries = 0, prepares = 0, resolutions = 0;
 QueryBudget.prototype.charge = function(amount) {
  assert.equal(this, budget);
  const completed = originalCharge.call(this, amount);
  trace.push({amount, completed});
  return completed;
 };
 privateA.resolveWithBudget = (c, q, b) => {
  assert.equal(b, budget);
  assert.equal(trace[0].amount, B_ENVELOPE_WORK);
  resolutions++;
  return originalResolve(c, q, b);
 };
 graph.traversalCursor = index => {
  const cursor = originalCursor(index);
  return {...cursor, entry(...args) { assert.ok(trace.at(-1).completed); entries++; return cursor.entry(...args); }};
 };
 knowledge.prepareOwnedProjection = (...args) => { prepares++; return originalPrepare(...args); };
 JSON.stringify = function(value, ...args) {
  if (value?.mode === 'context') fullSerializations.push(value.seed !== null);
  return originalStringify.call(this, value, ...args);
 };
 try {
  const exact = queryTopology('context', owner.context, query, undefined, budget);
  assert.equal(exact.work, QUERY_WORK_LIMIT);
  assert.equal(exact.projectionComplete, true);
  assert.deepEqual([entries, prepares, resolutions], [2, 3, 1]);
  assert.deepEqual(fullSerializations, [false, true]);
 } finally {
  QueryBudget.prototype.charge = originalCharge;
  graph.traversalCursor = originalCursor;
  knowledge.prepareOwnedProjection = originalPrepare;
  privateA.resolveWithBudget = originalResolve;
  JSON.stringify = originalStringify;
 }
 const short = new QueryBudget();
 assert.ok(short.charge(precharge + 1));
 const stopped = queryTopology('context', owner.context, query, undefined, short);
 assert.equal(stopped.topologyComplete, true);
 assert.equal(stopped.projectionComplete, false);
 assert.deepEqual(stopped.reasons, ['work_limit', 'projection_omitted']);
 assert.deepEqual(stopped.nodes[1].projection, {status: 'omitted', reason: 'work_limit'});
 assert.equal(stopped.work, short.work);
 assertConnected(stopped);
 const smaller = new QueryBudget();
 assert.ok(smaller.charge(QUERY_WORK_LIMIT - analyzeImpactB(owner.context, query, {maxExaminedEdges: 0}).work - 50));
 let refusedEntries = 0;
 graph.traversalCursor = index => {
  const cursor = originalCursor(index);
  return {...cursor, entry(...args) { refusedEntries++; return cursor.entry(...args); }};
 };
 let bounded;
 try {
  bounded = queryTopology('impact', owner.context, query, undefined, smaller);
  assert.equal(refusedEntries, 0);
  assertConnected(analyzeImpactB(owner.context, query));
  assert.ok(refusedEntries > 0);
 } finally { graph.traversalCursor = originalCursor; }
 assert.equal(bounded.seed.id, f);
 assert.equal(bounded.examinedEdges, 0);
 assert.equal(bounded.topologyComplete, false);
 assert.deepEqual(bounded.reasons, ['work_limit']);
 console.log('B work boundary', precharge + ordinary.work, stopped.work, bounded.work);
});

test('B reaches the owned graph edge and reachable node limits without bulk adjacency retrieval', () => {
 const filenames = Array.from({length: 31}, (_, n) => 's' + String(n).padStart(2, '0'));
 const edges = filenames.flatMap(from => filenames.map(to => [file(from), file(to)])).slice(0, 833)
  .map(([from, to], n) => edge(from, 'DEPENDS_ON', to, n < 500 ? semantic : structural));
 const owner = fixture({files: filenames.map(n => n + '.ts'), edges});
 const seed = file(filenames[0]);
 const full = result(owner, 'context', seed, {maxExaminedEdges: 1666, maxReturnedEdges: 2000});
 assert.equal(full.edges.length, 833);
 assert.equal(full.examinedEdges, 1666);
 assert.equal(full.nodes.length, 31);
 assert.equal(full.topologyComplete, true);
 assertConnected(full);
 const oneShort = result(owner, 'context', seed, {maxExaminedEdges: 1665, maxReturnedEdges: 2000});
 assert.equal(oneShort.edges.length, 833);
 assert.equal(oneShort.examinedEdges, 1665);
 assert.deepEqual(oneShort.reasons, ['examined_edges', 'project_absent']);
 const r = located('requirement', '', {status: 'approved'});
 const records = Array.from({length: 833}, (_, n) => ({...r,
  path: r.path.replace('a.yaml', 'n' + n + '.yaml'), record: {...r.record, id: 'REQ-' + n}}));
 const feature = located('feature');
 const all = fixture({records: [...records, feature],
  edges: records.map(({record}, i) => edge(feature.record.id, 'SPECIFIED_BY', record.id, i < 500 ? semantic : structural))});
 const at = result(all, 'impact', feature.record.id, {maxNodes: 1000});
 assert.equal(at.nodes.length, 834);
 assert.equal(at.topologyComplete, true);
 const under = result(all, 'impact', feature.record.id, {maxNodes: 833});
 assert.equal(under.nodes.length, 833);
 assert.deepEqual(under.reasons, ['nodes']);
 assertConnected(under);
 console.log('B maximum fixtures', full.edges.length, full.examinedEdges, bytes(full), full.work, at.nodes.length, bytes(at), at.work);
});

test('B shared loop preserves the accepted IP-07 result and error fingerprint across permutations', () => {
 const names = ['a', 'b', 'c', 'd'];
 const [a, b, c, d] = names.map(file);
 const evidence = {kind: 'source_review', result: 'supports', path: 'a.ts', hash, details: 'legacy provenance'};
 const edges = [edge(a, 'IMPORTS', b, structural, [evidence]), edge(a, 'IMPORTS', b, semantic, [evidence]),
  edge(a, 'DEPENDS_ON', c), edge(b, 'IMPORTS', d), edge(c, 'IMPORTS', d), edge(d, 'DEPENDS_ON', a), edge(b, 'DEPENDS_ON', b)];
 const files = names.map(n => n + '.ts');
 const owners = [fixture({files, edges}), fixture({files: files.toReversed(), edges: edges.toReversed()})];
 const matrix = [];
 for (const direction of ['forward', 'reverse', 'both']) {
  for (const relations of [[], ['IMPORTS'], ['DEPENDS_ON', 'IMPORTS'], undefined]) {
   for (const includeVerification of [false, true]) {
    const basic = {direction, includeVerification, ...(relations && {relations})};
    matrix.push(basic, {...basic, maxDepth: 0}, {...basic, maxDepth: 1}, {...basic, maxNodes: 1},
     {...basic, maxNodes: 2}, {...basic, maxExaminedEdges: 0}, {...basic, maxExaminedEdges: 3},
     {...basic, maxReturnedEdges: 0}, {...basic, maxReturnedEdges: 2},
     {...basic, maxVerificationAttempts: 0}, {...basic, maxVerificationReferences: 1});
    for (const cap of [0, 500, 741, 900, 1100, 1500, 1800, 2200, 3300]) matrix.push({...basic, maxResultBytes: cap});
   }
  }
 }
 // Optional direct differential run against the verified archive's extracted TypeScript.
 let archived;
 if (process.env.IP10_B_LEGACY_SOURCE) {
  const Module = require('node:module');
  const ts = require('typescript');
  const filename = path.join(__dirname, '../dist/graph/traversal-a4-baseline.cjs');
  const baseline = new Module(filename, module);
  baseline.filename = filename;
  const source = fs.readFileSync(process.env.IP10_B_LEGACY_SOURCE, 'utf8');
  baseline._compile(ts.transpileModule(source, {
   compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
  }).outputText, filename);
  archived = baseline.exports.traverseGraph;
 }
 function capture(fn, index, start, options) {
  try { return fn(index, start, options); }
  catch (error) {
   assert.equal(typeof error.code, 'string');
   return {error: error.code, message: error.message};
  }
 }
 const fingerprint = createHash('sha256');
 let comparisons = 0;
 for (const options of matrix) for (const start of [a, b, d]) {
  const expected = capture(archived ?? traversal.traverseGraph, owners[0].index, start, options);
  for (const {index} of owners) {
   const actual = capture(traversal.traverseGraph, index, start, options);
   assert.deepEqual(actual, expected);
   comparisons++;
  }
  fingerprint.update(JSON.stringify(expected) + '\n');
 }
 const digest = fingerprint.digest('hex');
 console.log('B IP-07 parity', comparisons, digest, archived ? 'archive differential' : 'retained fingerprint');
 assert.equal(digest, '19df4d84a7de5f11018feee511584525dafdcd6ce1ea3cca5c4725dea476488e');
});

test('B real analyzer graph preserves coverage, snapshot and monitored query isolation', async t => {
 const io = require('node:fs/promises');
 const os = require('node:os');
 const {resolveProjectRoot} = require('../dist/infrastructure/paths');
 const {scanSourceInventory} = require('../dist/source/inventory');
 const analyzer = require('../dist/analyzers');
 const rootPath = await io.mkdtemp(path.join(os.tmpdir(), 'ip10b-'));
 t.after(() => io.rm(rootPath, {recursive: true, force: true}));
 await io.writeFile(path.join(rootPath, 'base.ts'), 'export const value = 5;');
 await io.writeFile(path.join(rootPath, 'a.ts'), "import {value} from './base'; export const changed = value;");
 await io.writeFile(path.join(rootPath, 'v.vue'), "<script setup>import {value} from './base'; const view=value;</script>");
 await io.writeFile(path.join(rootPath, 'a.test.ts'), "import test from 'node:test'; test('actual',()=>{});");
 const root = await resolveProjectRoot(rootPath);
 const sourceScope = {include: ['**'], exclude: []};
 const inventory = await scanSourceInventory(root, sourceScope);
 const records = Object.keys(types).map(type => located(type, '', type === 'requirement' ? {status: 'deprecated'} : {}));
 const {index} = analyzer.buildAnalyzedGraph(await analyzer.analyzeProjectStructure(root, inventory), records, {
  schema_version: 1, edges: [
   edge('CAP-EXAMPLE', 'CONTAINS', 'FEAT-EXAMPLE'), edge('FEAT-EXAMPLE', 'SPECIFIED_BY', 'REQ-EXAMPLE'),
   edge('FEAT-EXAMPLE', 'EXPOSED_BY', 'API-EXAMPLE'), edge('API-EXAMPLE', 'IMPLEMENTED_AT', 'FILE:base.ts'),
   edge('ENT-EXAMPLE', 'DEFINED_AT', 'FILE:base.ts'), edge('ENT-EXAMPLE', 'MAPS_TO', 'TBL-EXAMPLE'),
   edge('MAP-EXAMPLE', 'MAPPING_OF', 'ENT-EXAMPLE'), edge('MAP-EXAMPLE', 'MAPS_COLUMN_IN', 'TBL-EXAMPLE'),
   edge('REQ-EXAMPLE', 'VERIFIED_BY', 'TEST:a.test.ts#actual'),
  ],
 });
 const baseline = {schema_version: 1, scope: inventory.scope, scope_fingerprint: inventory.scope_fingerprint,
  project_context: projectContext, files: [{path: 'base.ts', hash: inventory.files.find(file => file.path === 'base.ts').hash,
   review_levels: ['structural']}]};
 const handle = api.createQueryContext(index, projectContext, baseline);
 const query = id('FILE:base.ts');
 const expected = api.resolveContextTarget(handle, query);
 const impact = analyzeImpactB(handle, query, {maxDepth: 8});
 assert.ok(impact.nodes.some(node => node.id === 'FILE:a.ts' && node.classification === 'dependency_candidate'));
 assert.ok(impact.nodes.some(node => node.id === 'FILE:v.vue' && node.classification === 'dependency_candidate'));
 for (const observed of ['API-EXAMPLE', 'ENT-EXAMPLE', 'TBL-EXAMPLE', 'MAP-EXAMPLE', 'REQ-EXAMPLE', 'TEST:a.test.ts#actual']) {
  assert.ok(impact.nodes.some(node => node.id === observed && node.classification === 'traceability_review'), observed);
 }
 assert.deepEqual(impact.coverage, expected.coverage);
 assert.equal(impact.coverage.baseline_state, 'compatible');
 assert.equal(impact.coverage.metrics.structural.numerator, 1);
 await io.writeFile(path.join(rootPath, 'new.ts'), "import {value} from './base'; export const fresh=value;");
 const next = await scanSourceInventory(root, sourceScope);
 const rebuilt = analyzer.buildAnalyzedGraph(await analyzer.analyzeProjectStructure(root, next), records);
 const newImpact = analyzeImpactB(api.createQueryContext(rebuilt.index, projectContext, null), query);
 assert.ok(newImpact.nodes.some(node => node.id === 'FILE:new.ts'));
 assert.equal(impact.nodes.some(node => node.id === 'FILE:new.ts'), false);

 const observedModules = [
  [fs, ['readFile', 'readFileSync', 'writeFile', 'writeFileSync', 'open', 'openSync', 'readdirSync', 'realpathSync']],
  [io, ['readFile', 'writeFile', 'open', 'stat', 'readdir']],
  [require('node:child_process'), ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']],
  [require('node:net'), ['connect', 'createConnection']], [require('node:http'), ['request', 'get']],
  [require('node:https'), ['request', 'get']], [require('node:dns'), ['lookup', 'resolve']], [global, ['fetch']],
  [nodes, ['ownedInventory']], [require('../dist/graph/verification'), ['verifyUnifiedEdge']],
  [require('../dist/graph/merge'), ['ownedUnifiedGraph']], [require('../dist/source/coverage'), ['calculateSourceCoverage']],
  [require('../dist/evidence/verification'), ['verifyGraphEdge', 'verifyKnowledgeRecord']],
  [analyzer, ['analyzeProjectStructure', 'buildAnalyzedGraph']],
 ];
 let calls = 0;
 const undo = [];
 const originalWalk = require('../dist/graph/traversal-core').walkTopology;
 let walks = 0;
 try {
  const core = require('../dist/graph/traversal-core');
  core.walkTopology = (...args) => { walks++; return originalWalk(...args); };
  undo.push(() => { core.walkTopology = originalWalk; });
  for (const [module, names] of observedModules) for (const name of names) {
   const noCall = /isolation control/;
   const previous = module[name];
   assert.equal(typeof previous, 'function', name);
   module[name] = () => { calls++; throw Error('isolation control ' + name); };
   undo.push(() => { module[name] = previous; });
   assert.throws(() => module[name](), noCall);
  }
  const controls = calls;
  const context = retrieveContextB(handle, query, {maxDepth: 8});
  assert.deepEqual(context.coverage, expected.coverage);
  assert.deepEqual(analyzeImpactB(handle, query, {maxDepth: 8}), impact);
  assert.equal(walks, 2);
  // The legacy invocation enters the same implementation. Verification remains disabled.
  assert.equal(traversal.traverseGraph(index, 'FILE:base.ts', {maxDepth: 1}).nodes.length >= 1, true);
  assert.equal(walks, 3);
  assert.equal(calls, controls);
  console.log('B warmed isolation active controls', controls);
 } finally { undo.reverse().forEach(fn => fn()); }
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {readFileSync} = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
 prepareBootstrap, validateBootstrapCandidate, authorizeBootstrapCandidate
} = require('../dist/bootstrap');
const {resolveProjectRoot} = require('../dist/infrastructure/paths');
const {hashBytes} = require('../dist/infrastructure/hashing');
const {parseYaml, serializeYaml} = require('../dist/infrastructure/yaml');
const {calculateSourceCoverage} = require('../dist/source/coverage');
const {verifyKnowledgeRecord, verifyGraphEdge} = require('../dist/evidence/verification');
const {requirementFingerprint} = require('../dist/knowledge/lifecycle');
const {validateSourceSnapshotForPersistence} = require('../dist/source/snapshot');
const {createKnowledgeIndex} = require('../dist/knowledge');
const scanner = require('../dist/source/inventory');

const context = {project_id: 'logical-identity', branch: 'main'};
const stale = 'sha256:' + '0'.repeat(64);
const fixtureRecord = name => parseYaml(readFileSync(path.join(__dirname, 'fixtures', 'valid', name + '.yaml'), 'utf8'));
const plain = value => JSON.parse(JSON.stringify(value));
const input = () => ({
 records: [{path: 'project-knowledge/global.yaml', record: fixtureRecord('project')}],
 semanticGraph: {schema_version: 1, edges: []}, reviews: [], requirementApprovals: []
});
async function fixture(t, projectContext = context, files = {}) {
 const p = await fs.mkdtemp(path.join(os.tmpdir(), 'ip11-b-'));
 t.after(() => fs.rm(p, {recursive: true, force: true}));
 const put = async (name, value) => {
  const full = path.join(p, name);
  await fs.mkdir(path.dirname(full), {recursive: true});
  await fs.writeFile(full, value);
 };
 await put('harness.yaml', 'schema_version: 1\nsource: {include: ["**"]}\n');
 for (const [name, value] of Object.entries(files)) await put(name, value);
 const root = await resolveProjectRoot(p);
 return {p, root, put, prepare: () => prepareBootstrap(root, projectContext)};
}
const edge = (from, relation, to, evidence = []) => ({from, relation, to, origin: 'semantic_review', evidence});
const ev = (path, hash, result) => ({kind: 'source_review', path, hash, result, details: 'Review receipt.'});

test('B validates all record kinds and emits exact split graph and conditional coverage artifacts', async t => {
 const f = await fixture(t, context, {
  'a.ts': "import { x } from './b'; export const a=x;",
  'b.js': 'export const x=1; throw new Error("executed target");',
  'view.vue': '<template><p>Hello</p></template>',
  'app.cs': 'class App {}'
 });
 const prep = await f.prepare();
 const a = prep.report();
 const dto = input();
 const locations = {
  api:'apis', architecture:'architecture', capability:'capabilities', database_mapping:'database/mappings',
  database_table:'database/tables', decision:'decisions', entity:'database/entities', feature:'features',
  migration:'database/migrations', procedure:'database/procedures', requirement:'requirements'
 };
 for (const [name, dir] of Object.entries(locations)) {
  dto.records.push({path: 'project-knowledge/' + dir + '/' + name + '.yaml', record: fixtureRecord(name)});
 }
 dto.records.find(entry => entry.record.type === 'database_table').record.columns = [{name: 'value', type: 'text', nullable: false}];
 const id = name => fixtureRecord(name).id;
 const find = name => a.inventory.files.find(file => file.path === name);
 const items = [ev('a.ts', stale, 'supports'), ev('a.ts', find('a.ts').hash, 'refutes'), ev('.env', stale, 'inconclusive')];
 dto.records[0].record.evidence = items;
 dto.semanticGraph.edges = [
  edge(id('feature'), 'IMPLEMENTED_AT', 'FILE:a.ts', items),
  edge(id('database_mapping'), 'MAPPING_OF', id('entity')),
  edge(id('database_mapping'), 'MAPS_COLUMN_IN', id('database_table'))
 ];
 dto.reviews = [{path: 'app.cs', hash: find('app.cs').hash, review_levels: ['traceability', 'semantic'], reason: 'Reviewed separately.'}];
 const before = await fs.readdir(f.p);
 const candidate = await validateBootstrapCandidate(prep, dto);
 const report = candidate.report(), artifacts = candidate.artifacts();
 assert.ok(Object.isFrozen(candidate));
 assert.equal(report.counts.records, 12);
 assert.ok(report.counts.structuralEdges > 0);
 assert.equal(report.database.counts.mappings, 1);
 assert.equal(report.baselineState, 'absent');
 assert.equal(report.baselineAccepted, false);
 assert.equal(report.approvalRequired, true);
 assert.equal(report.synced, false);
 assert.equal(report.pending.adequacy, 'unknown');
 assert.equal(report.pending.unreviewedHashed, a.observationSummary.hashedCount - 1);
 const byPath = new Map(artifacts.map(artifact => [artifact.path, artifact]));
 assert.equal(byPath.size, 17);
 assert.deepEqual(artifacts.map(x => x.path), [...byPath.keys()].sort());
 for (const item of artifacts) {
  assert.equal(item.sizeBytes, Buffer.byteLength(item.content));
  assert.equal(item.sha256, hashBytes(Buffer.from(item.content)));
  assert.equal(serializeYaml(parseYaml(item.content)), item.content);
 }
 const records = dto.records.map(({path}) => ({path, record: parseYaml(byPath.get(path).content)}));
 assert.equal(createKnowledgeIndex(records).all().length, 12);
 const snapshot = validateSourceSnapshotForPersistence(parseYaml(byPath.get('.harness/source-snapshot.yaml').content));
 assert.deepEqual(plain(snapshot.files), [{path: 'app.cs', hash: find('app.cs').hash, review_levels: ['semantic', 'traceability']}]);
 assert.deepEqual(plain(report.currentCoverage), plain(calculateSourceCoverage(a.inventory, context, null)));
 assert.deepEqual(plain(report.projectedCoverage), plain(calculateSourceCoverage(a.inventory, context, snapshot)));
 assert.deepEqual(plain(parseYaml(byPath.get('.harness/source-graph.yaml').content)), plain(a.structuralGraph));
 assert.deepEqual(plain(parseYaml(byPath.get('project-knowledge/graph/relationships.yaml').content).edges),
  plain([...dto.semanticGraph.edges].sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : a.relation < b.relation ? -1 : 1)));
 for (const receipt of report.evidence) {
  if (receipt.origin === 'structural_analysis') assert.equal(receipt.evaluation.status, 'unverified');
 }
 const recordReceipt = report.evidence.find(x => x.recordId === dto.records[0].record.id).evaluation;
 const edgeReceipt = report.evidence.find(x => x.relation === 'IMPLEMENTED_AT').evaluation;
 for (const [receipt, oracle] of [[recordReceipt, verifyKnowledgeRecord(dto.records[0].record, a.inventory)],
  [edgeReceipt, verifyGraphEdge(dto.semanticGraph.edges[0], a.inventory)]]) {
  assert.equal(receipt.status, oracle.status);
  assert.deepEqual(receipt.warnings, oracle.warnings);
  assert.deepEqual(receipt.evidence.map(item => item.freshness), oracle.evidence.map(item => item.freshness));
  assert.equal(receipt.evidence[2].paths[0].reason, 'outside_scope');
  assert.equal(Object.hasOwn(receipt.evidence[2].paths[0], 'hash'), false);
  assert.equal(Object.hasOwn(receipt.evidence[2].paths[0], 'path'), false);
 }
 const reversed = {...dto, records: [...dto.records].reverse(), semanticGraph: {...dto.semanticGraph, edges: [...dto.semanticGraph.edges].reverse()}};
 assert.equal((await validateBootstrapCandidate(prep, reversed)).report().fingerprint, report.fingerprint);
 dto.reviews[0].reason = 'A different review explanation.';
 const different = await validateBootstrapCandidate(prep, dto);
 assert.notEqual(different.report().fingerprint, report.fingerprint);
 assert.throws(() => authorizeBootstrapCandidate(different, {fingerprint: report.fingerprint, reason: 'Review complete.'}), {code: 'APPROVAL_REQUIRED'});
 const approved = authorizeBootstrapCandidate(candidate, {fingerprint: report.fingerprint, reason: 'Review complete.'});
 assert.ok(Object.isFrozen(approved));
 const plan = approved.plan();
 assert.equal(plan.status, 'authorized_candidate');
 assert.equal(plan.baselineAccepted, false);
 assert.equal(plan.acceptanceLast, '.harness/source-snapshot.yaml');
 assert.deepEqual(plan.artifacts, artifacts);
 plan.artifacts[0].content = 'changed';
 artifacts[0].content = 'changed';
 report.fingerprint = stale;
 assert.notEqual(approved.plan().artifacts[0].content, 'changed');
 assert.notEqual(candidate.artifacts()[0].content, 'changed');
 assert.notEqual(candidate.report().fingerprint, stale);
 assert.deepEqual(await fs.readdir(f.p), before);
});

test('B rejects invalid knowledge, graph and database candidates before target I/O', async t => {
 const f = await fixture(t);
 const prep = await f.prepare();
 const calls = ['realpath', 'lstat', 'opendir', 'open'].map(name => t.mock.method(fs, name));
 const invalids = [
  dto => { dto.records = []; },
  dto => { dto.records.push({...dto.records[0]}); },
  dto => { dto.records[0].path = 'project-knowledge/features/project.yaml'; },
  dto => { dto.semanticGraph.edges = [{...edge('FEAT-X', 'IMPLEMENTED_AT', 'FILE:a.ts'), origin: 'structural_analysis'}]; },
  dto => { dto.semanticGraph.edges = [edge('FEAT-X', 'IMPLEMENTED_AT', 'FILE:a.ts')]; },
  dto => { dto.records.push({path:'project-knowledge/database/mappings/map.yaml', record:fixtureRecord('database_mapping')}); }
 ];
 for (const edit of invalids) {
  const dto = input();
  edit(dto);
  await assert.rejects(validateBootstrapCandidate(prep, dto), {name: 'InfrastructureError'});
 }
 const dto = input();
 dto.semanticGraph.schema_version = 2;
 await assert.rejects(validateBootstrapCandidate(prep, dto), {code: 'UNSUPPORTED_SCHEMA_VERSION'});
 assert.ok(calls.every(spy => spy.mock.callCount() === 0));
});

test('B requirement lifecycle requires an exact supplied draft and decision', async t => {
 const f = await fixture(t);
 const prep = await f.prepare();
 const draft = fixtureRecord('requirement');
 const make = status => {
  const dto = input();
  const record = {...draft, status};
  dto.records.push({path: 'project-knowledge/requirements/r.yaml', record});
  return {dto, record};
 };
 assert.equal((await validateBootstrapCandidate(prep, make('draft').dto)).report().requirementApprovals.length, 0);
 const {dto, record} = make('approved');
 await assert.rejects(validateBootstrapCandidate(prep, dto), {code: 'INVALID_CONTRACT'});
 const decision = {kind: 'approval', previous: requirementFingerprint(draft), proposed: requirementFingerprint(record), reason: 'Reviewed criteria.'};
 dto.requirementApprovals = [{draft, decisions: [decision]}];
 const candidate = await validateBootstrapCandidate(prep, dto);
 assert.deepEqual(candidate.report().requirementApprovals, [{id: record.id, decisions: [decision]}]);
 assert.equal(candidate.report().baselineAccepted, false);
 for (const mutate of [
  x => { x.requirementApprovals[0].decisions[0].proposed = stale; },
  x => { x.requirementApprovals[0].decisions.push(decision); },
  x => { x.requirementApprovals.push(x.requirementApprovals[0]); },
  x => { x.requirementApprovals[0].draft.title = 'Different claim'; },
  x => { x.requirementApprovals[0].draft.status = 'approved'; },
  x => { x.records.pop(); },
  x => { x.records[1].record.status = 'draft'; }
 ]) {
  const bad = structuredClone(dto);
  mutate(bad);
  await assert.rejects(validateBootstrapCandidate(prep, bad), {code: 'INVALID_CONTRACT'});
 }
 for (const status of ['implemented', 'verified', 'deprecated']) {
  await assert.rejects(validateBootstrapCandidate(prep, make(status).dto), {code: 'INVALID_CONTRACT'});
 }
 dto.requirementApprovals[0].decisions[0].reason += ' Revised.';
 assert.notEqual((await validateBootstrapCandidate(prep, dto)).report().fingerprint, candidate.report().fingerprint);
});

test('B permits empty scaffold and unrelated framework files without opening managed content', async t => {
 const f = await fixture(t);
 await f.put('.harness/manifest.yaml', 'private manifest');
 await f.put('.harness/contract/schema.yaml', 'installed contract');
 for (const dir of ['.harness/sync-staging', 'project-knowledge/database/entities', 'project-knowledge/graph']) {
  await fs.mkdir(path.join(f.p, dir), {recursive: true});
 }
 const prep = await f.prepare();
 const opened = [];
 const open = fs.open;
 t.mock.method(fs, 'open', (name, ...args) => {
  opened.push(path.relative(f.root.canonical, name));
  return open(name, ...args);
 });
 const forbidden = ['mkdir', 'writeFile', 'appendFile', 'unlink', 'rename', 'chmod', 'rm'].map(name =>
  t.mock.method(fs, name, () => { throw new Error('unexpected write'); }));
 const processes = require('node:child_process');
 const net = require('node:net');
 const external = ['spawn', 'exec', 'execFile', 'fork', 'spawnSync', 'execSync', 'execFileSync']
  .map(name => t.mock.method(processes, name, () => { throw new Error('unexpected process'); }));
 external.push(t.mock.method(net.Socket.prototype, 'connect', () => { throw new Error('unexpected network'); }));
 const candidate = await validateBootstrapCandidate(prep, input());
 const report = candidate.report();
 assert.ok(report.managed.directories.some(x => x.path === 'project-knowledge/database/entities' && x.state === 'empty_scaffold'));
 assert.ok(report.managed.expectedAbsent.includes('.harness/source-snapshot.yaml'));
 assert.ok(opened.every(name => name === 'harness.yaml'));
 const count = opened.length;
 const decision = {fingerprint: report.fingerprint, reason: 'Accept exact proposal.'};
 assert.equal(authorizeBootstrapCandidate(candidate, decision).plan().decision.reason, decision.reason);
 assert.equal(opened.length, count);
 assert.ok(forbidden.every(spy => spy.mock.callCount() === 0));
 assert.ok(external.every(spy => spy.mock.callCount() === 0));
 t.mock.restoreAll();
 assert.equal(await fs.readFile(path.join(f.p, '.harness', 'manifest.yaml'), 'utf8'), 'private manifest');
 assert.deepEqual(await fs.readdir(path.join(f.p, 'project-knowledge')), ['database', 'graph']);
});

for (const existing of [
 '.harness/source-snapshot.yaml', '.harness/source-inventory.yaml', '.harness/source-graph.yaml', '.harness/coverage.yaml',
 '.harness/index.yaml', '.harness/sync-state.yaml', '.harness/sync-staging/item', 'project-knowledge/global.yaml',
 'project-knowledge/graph/relationships.yaml', 'project-knowledge/Requirements/file', '.harness/Coverage.yaml',
 '.harness/sync-state', '.harness/sync-staging'
]) {
 test('B blocks existing managed state at ' + existing, async t => {
  const f = await fixture(t);
  await f.put(existing, 'private existing data');
  const prep = await f.prepare();
  const open = t.mock.method(fs, 'open');
  await assert.rejects(validateBootstrapCandidate(prep, input()), {code: 'BOOTSTRAP_INELIGIBLE'});
  assert.equal(open.mock.callCount(), 0);
 });
}
test('B blocks junctions and inaccessible metadata without reading contents', async t => {
 const f = await fixture(t);
 const prep = await f.prepare();
 const real = path.join(f.p, 'real');
 await fs.mkdir(real);
 const linked = path.join(f.p, '.harness');
 try { await fs.symlink(real, linked, process.platform === 'win32' ? 'junction' : 'dir'); }
 catch (error) {
  if (['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP'].includes(error.code)) return t.skip('directory link unavailable: ' + error.code);
  throw error;
 }
 const open = t.mock.method(fs, 'open');
 await assert.rejects(validateBootstrapCandidate(prep, input()), {code: 'BOOTSTRAP_INELIGIBLE'});
 assert.equal(open.mock.callCount(), 0);
 await fs.rmdir(linked).catch(async error => {
  if (error.code !== 'ENOTDIR') throw error;
  await fs.unlink(linked);
 });
 await fs.mkdir(linked);
 const opendir = fs.opendir;
 t.mock.method(fs, 'opendir', (name, ...args) => {
  if (name === path.join(f.root.canonical, '.harness')) throw Object.assign(new Error('private absolute path'), {code: 'EACCES'});
  return opendir(name, ...args);
 });
 await assert.rejects(validateBootstrapCandidate(prep, input()), {code: 'BOOTSTRAP_INELIGIBLE', message: 'Managed state is unavailable or unsafe.'});
 assert.equal(open.mock.callCount(), 0);
});

for (const change of ['source', 'config', 'managed', 'parent']) {
 test('B rejects ' + change + ' changes during re-observation', async t => {
  const f = await fixture(t, context, {'a.ts': 'export const a=1;'});
  await fs.mkdir(path.join(f.p, '.harness'));
  const prep = await f.prepare();
  const scan = scanner.scanSourceInventory;
  t.mock.method(scanner, 'scanSourceInventory', async (...args) => {
   if (change === 'source') await f.put('a.ts', 'export const a=2;');
   if (change === 'managed') await f.put('.harness/sync-state.yaml', 'private');
   if (change === 'parent') {
    await fs.rename(path.join(f.p, '.harness'), path.join(f.p, 'old-harness'));
    await fs.mkdir(path.join(f.p, '.harness'));
   }
   const result = await scan(...args);
   if (change === 'config') await fs.appendFile(path.join(f.p, 'harness.yaml'), '# changed\n');
   return result;
  });
  await assert.rejects(validateBootstrapCandidate(prep, input()), {code: change === 'managed' ? 'BOOTSTRAP_INELIGIBLE' : 'PREPARATION_CHANGED'});
 });
}

test('B reuses the A configuration handle guard against root replacement', async t => {
 const parent = await fixture(t);
 const p = path.join(parent.p, 'project');
 const replacement = path.join(parent.p, 'replacement');
 await fs.mkdir(p);
 await fs.mkdir(replacement);
 const cfg = 'schema_version: 1\nsource: {include: []}\n';
 await fs.writeFile(path.join(p, 'harness.yaml'), cfg);
 await fs.writeFile(path.join(replacement, 'harness.yaml'), cfg + '# replacement\n');
 const root = await resolveProjectRoot(p);
 const prep = await prepareBootstrap(root, context);
 const readdir = fs.readdir, open = fs.open;
 let swapped = false, opens = 0, reads = 0;
 t.mock.method(fs, 'readdir', async (name, ...args) => {
  if (!swapped && name === root.canonical) {
   await fs.rename(p, path.join(parent.p, 'original'));
   await fs.rename(replacement, p);
   swapped = true;
  }
  return readdir(name, ...args);
 });
 t.mock.method(fs, 'open', async (name, ...args) => {
  const handle = await open(name, ...args);
  if (swapped && name === path.join(root.canonical, 'harness.yaml')) {
   opens++;
   const read = handle.read.bind(handle);
   handle.read = (...args) => { reads++; return read(...args); };
  }
  return handle;
 });
 await assert.rejects(validateBootstrapCandidate(prep, input()), {code: 'PREPARATION_CHANGED'});
 assert.deepEqual([swapped, opens, reads], [true, 1, 0]);
});

test('B rejects forged owners and hostile DTOs without invoking getters or target I/O', async t => {
 const f = await fixture(t);
 const prep = await f.prepare();
 const calls = ['realpath', 'lstat', 'opendir', 'open'].map(name => t.mock.method(fs, name));
 let invoked = 0;
 const trap = () => { invoked++; throw new Error('private trap'); };
 const proxy = new Proxy({}, {getPrototypeOf: trap, ownKeys: trap});
 const revoked = Proxy.revocable({}, {});
 revoked.revoke();
 const exotic = Object.setPrototypeOf(require('node:crypto').createSecretKey(Buffer.alloc(16)), null);
 const accessor = Object.defineProperty(input(), 'records', {enumerable: true, get: trap});
 const nested = input();
 nested.records[0].record.evidence = [Object.defineProperty({}, 'path', {enumerable: true, get: trap})];
 const inherited = input();
 inherited.records = [Object.create({path: 'project-knowledge/global.yaml'})];
 const cyclic = input();
 cyclic.records = [cyclic];
 const forbidden = input();
 Object.defineProperty(forbidden.records[0].record, 'constructor', {enumerable: true, value: 'bad'});
 await assert.rejects(validateBootstrapCandidate({report: trap}, proxy), {code: 'INVALID_CONTRACT'});
 assert.throws(() => authorizeBootstrapCandidate({artifacts: trap}, proxy), {code: 'INVALID_CONTRACT'});
 for (const dto of [proxy, revoked.proxy, accessor, nested, inherited, cyclic, forbidden,
  {...input(), records: [proxy]}, {...input(), records: [exotic]}, {...input(), records: Array(1)},
  {...input(), extra: true}, {...input(), reviews: [Infinity]}, {...input(), reviews: ['\ud800']},
  {...input(), [Symbol('private')]: true}]) {
  await assert.rejects(validateBootstrapCandidate(prep, dto), {code: 'INVALID_CONTRACT', message: 'Invalid bootstrap candidate input.'});
 }
 const value = Object.getOwnPropertyDescriptor(Object.prototype, 'value');
 const iterator = Object.getOwnPropertyDescriptor(Array.prototype, Symbol.iterator);
 let poisoned;
 try {
  Object.defineProperty(Object.prototype, 'value', {configurable: true, get: trap});
  poisoned = validateBootstrapCandidate(prep, nested);
 } finally {
  if (value) Object.defineProperty(Object.prototype, 'value', value);
  else delete Object.prototype.value;
 }
 await assert.rejects(poisoned, {code: 'INVALID_CONTRACT'});
 const good = input();
 try {
  Object.defineProperty(Array.prototype, Symbol.iterator, {configurable: true, get: trap});
  poisoned = validateBootstrapCandidate(prep, good);
 } finally { Object.defineProperty(Array.prototype, Symbol.iterator, iterator); }
 await assert.rejects(poisoned, {code: 'INVALID_CONTRACT'});
 assert.equal(invoked, 0);
 assert.ok(calls.every(spy => spy.mock.callCount() === 0));
 const bare = Object.assign(Object.create(null), input());
 const candidate = await validateBootstrapCandidate(prep, bare);
 const report = candidate.report();
 assert.ok(calls.some(spy => spy.mock.callCount() > 0));
 assert.throws(() => authorizeBootstrapCandidate(candidate), {code: 'INVALID_CONTRACT'});
 assert.throws(() => authorizeBootstrapCandidate(candidate, {fingerprint: report.fingerprint, get reason() { return trap(); }}),
  {code: 'INVALID_CONTRACT'});
 const decision = Object.assign(Object.create(null), {fingerprint: report.fingerprint, reason: 'Reviewed.'});
 assert.equal(authorizeBootstrapCandidate(candidate, decision).plan().decision.reason, 'Reviewed.');
 assert.equal(invoked, 0);
});

test('B captures the proposal before suspension and admits independent review levels only by exact hash', async t => {
 const f = await fixture(t, {...context, branch: null}, {'a.ts': 'export const a=1;', 'big.ts': Buffer.alloc(1048577, 65)});
 const prep = await f.prepare();
 const a = prep.report();
 const file = a.inventory.files.find(file => file.path === 'a.ts');
 const claim = {path: file.path, hash: file.hash, review_levels: ['semantic'], reason: 'Explicit review.'};
 const dto = input();
 dto.reviews = [claim];
 const pending = validateBootstrapCandidate(prep, dto);
 claim.hash = stale;
 claim.review_levels.push('structural');
 dto.records[0].record.title = 'Mutation after entry.';
 const candidate = await pending;
 const report = candidate.report();
 assert.equal(report.reviews[0].hash, file.hash);
 assert.deepEqual(report.reviews[0].review_levels, ['semantic']);
 assert.equal(report.projectedCoverage.baseline_state, 'context_mismatch');
 assert.equal(report.projectedCoverage.metrics.semantic.numerator, 0);
 assert.equal(report.pending.unavailable, 1);
 assert.notEqual(parseYaml(candidate.artifacts().find(x => x.path.endsWith('/global.yaml')).content).title, 'Mutation after entry.');
 const valid = {...claim, hash: file.hash, review_levels: ['semantic']};
 for (const reviews of [[claim], [valid, valid], [{...valid, review_levels: ['semantic', 'semantic']}],
  [{...valid, review_levels: []}], [{...valid, path: 'big.ts'}], [{...valid, path: 'A.ts'}], [{...valid, path: '.env'}]]) {
  await assert.rejects(validateBootstrapCandidate(prep, {...input(), reviews}), {code: 'INVALID_CONTRACT'});
 }
 const omitted = await validateBootstrapCandidate(prep, input());
 assert.deepEqual(parseYaml(omitted.artifacts().find(x => x.path.endsWith('/source-snapshot.yaml')).content).files, []);
});

test('B preserves partial discovery, unknown denominator, and pending review', async t => {
 const f = await fixture(t, context, {'gap/a.ts':'export const a=1;'});
 const scan = scanner.scanSourceInventory;
 t.mock.method(scanner, 'scanSourceInventory', (root, scope) => scan(root, scope, {beforeEnumerate(name) {
  if (name === 'gap') throw Object.assign(new Error('private denied'), {code: 'EACCES'});
 }}));
 const prep = await f.prepare();
 const report = (await validateBootstrapCandidate(prep, input())).report();
 assert.equal(report.observationSummary.denominator, null);
 assert.equal(report.projectedCoverage.metrics.semantic.denominator, null);
 assert.equal(report.pending.incompleteDiscovery, true);
});

test('B logical input budgets count repeated occurrences and refuse oversized documents before target I/O', async t => {
 const {capture} = require('../dist/bootstrap/intake');
 assert.deepEqual(capture(['\u00e9', '\u00e9'], 4, 3), ['\u00e9', '\u00e9']);
 assert.throws(() => capture(['\u00e9', '\u00e9'], 3, 3), {code: 'BOOTSTRAP_LIMIT'});
 assert.throws(() => capture(['\u00e9', '\u00e9'], 4, 2), {code: 'BOOTSTRAP_LIMIT'});
 const f = await fixture(t);
 const prep = await f.prepare();
 const calls = ['realpath', 'lstat', 'opendir'].map(name => t.mock.method(fs, name));
 const dto = input();
 dto.records[0].record.description = 'x'.repeat(1024 * 1024);
 await assert.rejects(validateBootstrapCandidate(prep, dto), {code:'NOT_PERSISTABLE'});
 const large = {...input(), reviews: Array(10001)};
 await assert.rejects(validateBootstrapCandidate(prep, large), {code:'BOOTSTRAP_LIMIT'});
 const repeated = {large: 'x'.repeat(768 * 1024)};
 await assert.rejects(validateBootstrapCandidate(prep, {...input(), records: Array(34).fill(repeated)}), {code:'BOOTSTRAP_LIMIT'});
 assert.ok(calls.every(spy => spy.mock.callCount() === 0));
});

test('B counts primary and input evidence references across the complete proposal before graph construction', async t => {
 const f = await fixture(t);
 const prep = await f.prepare();
 const dto = input();
 const item = {...ev('harness.yaml', stale, 'supports'), inputs: [{path: 'harness.yaml', hash: stale}]};
 for (let i=0; i<21; i++) {
  dto.records.push({path:'project-knowledge/features/f' + i + '.yaml',
   record: {...fixtureRecord('feature'), id: 'FEAT-' + i, evidence: Array(250).fill(item)}});
 }
 const analyzer = require('../dist/analyzers');
 const build = t.mock.method(analyzer, 'buildAnalyzedGraph');
 await assert.rejects(validateBootstrapCandidate(prep, dto), {code: 'BOOTSTRAP_LIMIT'});
 assert.equal(build.mock.callCount(), 0);
});

test('B refuses exhausted owned evidence work without a partial candidate', async t => {
 const f = await fixture(t);
 const prep = await f.prepare();
 const dto = input();
 dto.records[0].record.evidence = [{...ev('harness.yaml', stale, 'supports'), details: 'x'.repeat(120000)}];
 const io = t.mock.method(fs, 'opendir');
 await assert.rejects(validateBootstrapCandidate(prep, dto), {code: 'BOOTSTRAP_LIMIT'});
 assert.equal(io.mock.callCount(), 0);
});

test('B separates provenance when a semantic edge shares the structural triple', async t => {
 const f = await fixture(t, context, {'a.ts':"import {b} from './b'; export const a=b;", 'b.ts':'export const b=1;'});
 const prep = await f.prepare();
 const a = prep.report();
 const structural = a.structuralGraph.edges.find(x => x.relation === 'IMPORTS');
 assert.ok(structural);
 const hash = a.inventory.files.find(file => file.path === 'a.ts').hash;
 const item = {...ev('a.ts', hash, 'supports'), kind:'test_run', inputs:[{path:'a.ts', hash}]};
 const dto = input();
 dto.semanticGraph.edges = [edge(structural.from, structural.relation, structural.to, [item])];
 const report = (await validateBootstrapCandidate(prep, dto)).report();
 const receipts = report.evidence.filter(x => x.relation === 'IMPORTS');
 assert.deepEqual(receipts.map(x => [x.origin, x.evaluation.status]), [
  ['structural_analysis', 'unverified'], ['semantic_review', 'verified']
 ]);
 assert.ok(receipts[1].evaluation.warnings.some(warning => warning.code === 'local_bytes_only'));
 assert.deepEqual(receipts[1].evaluation.evidence[0].origins, ['semantic_review']);
});

test('B public approval rejects candidates minted by an independent internal engine', async t => {
 const f = await fixture(t);
 const prep = await f.prepare();
 const report = prep.report();
 const {analyzeProjectStructure} = require('../dist/analyzers');
 const {captureRoot} = require('../dist/source/absence');
 const {createCandidateEngine} = require('../dist/bootstrap/candidate');
 const captured = await captureRoot(f.root);
 const analysis = await analyzeProjectStructure(f.root, report.inventory);
 const engine = createCandidateEngine();
 const candidate = await engine.build(prep, {...captured, report, analysis}, input(), async () => {});
 const decision = {fingerprint: candidate.report().fingerprint, reason: 'Reviewed.'};
 assert.throws(() => authorizeBootstrapCandidate(candidate, decision), {code: 'INVALID_CONTRACT'});
 assert.equal(engine.authorize(candidate, decision).plan().fingerprint, decision.fingerprint);
});

for (const [label, prototype, index] of [
 ['Array.prototype', Array.prototype, '0'],
 ['Object.prototype', Object.prototype, '1']
]) {
 test('B-R01 rejects inherited array-index accessors on ' + label + ' at both public boundaries', async t => {
  const f = await fixture(t, context, {'a.ts': 'export const a=1;'});
  const prep = await f.prepare();
  const file = prep.report().inventory.files.find(entry => entry.path === 'a.ts');
  const dto = input();
  dto.reviews = [{path: file.path, hash: file.hash, review_levels: ['semantic'], reason: 'Reviewed separately.'}];
  const candidate = await validateBootstrapCandidate(prep, dto);
  const decision = {fingerprint: candidate.report().fingerprint, reason: 'Approve exact proposal.'};
  const io = ['realpath', 'lstat', 'opendir', 'readdir', 'open'].map(name => t.mock.method(fs, name));
  const previous = Object.getOwnPropertyDescriptor(prototype, index);
  let getterCalls = 0, setterCalls = 0;
  let pending, approvalError, approved;
  try {
   Object.defineProperty(prototype, index, {
    configurable: true,
    get() { getterCalls++; throw new Error('private inherited index getter'); },
    set() { setterCalls++; throw new Error('private inherited index setter'); }
   });
   pending = validateBootstrapCandidate(prep, dto);
   try { approved = authorizeBootstrapCandidate(candidate, decision); }
   catch (error) { approvalError = error; }
  } finally {
   if (previous) Object.defineProperty(prototype, index, previous);
   else delete prototype[index];
  }
  const diagnostic = {code: 'INVALID_CONTRACT', message: 'Invalid bootstrap candidate input.'};
  await assert.rejects(pending, diagnostic);
  assert.throws(() => { if (approvalError) throw approvalError; }, diagnostic);
  assert.equal(approved, undefined);
  assert.deepEqual([getterCalls, setterCalls], [0, 0]);
  assert.ok(io.every(spy => spy.mock.callCount() === 0));
  const clean = await validateBootstrapCandidate(prep, dto);
  assert.deepEqual(clean.report().reviews[0].review_levels, ['semantic']);
  assert.ok(io.some(spy => spy.mock.callCount() > 0));
  assert.equal(authorizeBootstrapCandidate(clean, decision).plan().fingerprint, decision.fingerprint);
 });
}

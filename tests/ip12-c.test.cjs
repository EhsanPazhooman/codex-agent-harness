const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const sync = require('../dist/sync');
const bootstrap = require('../dist/bootstrap');
const { parseYaml, serializeYaml } = require('../dist/infrastructure/yaml');
const { hashBytes } = require('../dist/infrastructure/hashing');
const { requirementFingerprint } = require('../dist/knowledge/lifecycle');
const { loadKnowledgeRepository } = require('../dist/knowledge/repository');
const { calculateSourceCoverage } = require('../dist/source/coverage');
const { compareSourceSnapshot } = require('../dist/source/comparison');

const ctx = {project_id: 'incremental-fixture', branch: 'main'};
const H = '.harness/';
const STAGE = H + 'sync-staging/';
const LOCK = H + 'sync-state.lock.yaml';
const RECOVERY = H + 'sync-state.recovery.lock.yaml';
const PLAN = STAGE + 'recovery-plan.yaml';
const STATE = H + 'sync-state.yaml';
const NEXT = STAGE + 'state-next.yaml';
const SNAPSHOT = H + 'source-snapshot.yaml';
const INDEX = H + 'index.yaml';
const STRUCTURAL = H + 'source-graph.yaml';
const SEMANTIC = 'project-knowledge/graph/relationships.yaml';
const GLOBAL = 'project-knowledge/global.yaml';
const FEATURE = 'project-knowledge/features/fixture.yaml';
const MOVED = 'project-knowledge/features/moved.yaml';
const DECISION = 'project-knowledge/decisions/fixture.yaml';
const NEW = 'project-knowledge/capabilities/fixture.yaml';
const REQUIREMENT = 'project-knowledge/requirements/fixture.yaml';
const beforeSource = 'export function work() { return 1; }\n';
const afterSource = 'export function work() { return 2; }\n';
const levels = ['structural', 'dependency', 'semantic', 'traceability'];
const err = code => ({code});
const data = value => JSON.parse(JSON.stringify(value));
const review = (file, review_levels = levels) => ({path: file.path, hash: file.hash, review_levels, reason: 'Reviewed fixture bytes.'});
const edge = (from, relation, to, evidence = []) => ({from, relation, to, evidence, origin: 'semantic_review'});
const noEdges = () => ({schema_version: 1, edges: []});
const slotName = (dir, i) => STAGE + dir + '/' + String(i).padStart(4, '0') + '.bin';

function project(canonical) {
  const root = {canonical};
  const at = name => path.join(canonical, name);
  const read = name => fs.readFile(at(name));
  const put = (name, bytes) => fs.writeFile(at(name), bytes);
  const yaml = async name => parseYaml((await read(name)).toString());
  const absent = async name => assert.rejects(fs.lstat(at(name)), err('ENOENT'));
  return {root, at, read, put, yaml, absent};
}

async function fixture(t, options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ip12c-'));
  t.after(() => fs.rm(dir, {recursive: true, force: true}));
  const f = project(await fs.realpath(dir));
  await f.put('harness.yaml', 'schema_version: 1\nsource: {include: ["**"]}\n');
  await f.put('a.ts', beforeSource);
  if (options.mixed) {
    await f.put('b.js', 'export const js = 1;');
    await f.put('component.vue', '<template>Fixture</template><script setup>const value = 1;</script>');
    await f.put('unused.cs', 'class Fixture {}');
  }
  if (options.empty) return f;
  const records = [{path: GLOBAL, record: await model('project')}, {path: FEATURE, record: await model('feature')},
    {path: DECISION, record: await model('decision')}];
  if (options.requirement) records.push({path: REQUIREMENT, record: await model('requirement')});
  const semanticGraph = noEdges();
  if (options.rich) {
    const directories = {
      architecture: 'architecture', capability: 'capabilities', api: 'apis', entity: 'database/entities',
      database_table: 'database/tables', database_mapping: 'database/mappings', migration: 'database/migrations',
      procedure: 'database/procedures', requirement: 'requirements',
    };
    const byType = new Map();
    for (const [type, directory] of Object.entries(directories)) {
      const record = await model(type);
      if (type === 'database_table') record.columns = [{name: 'value', type: 'text', nullable: false}];
      byType.set(type, record.id);
      records.push({path: 'project-knowledge/' + directory + '/' + type + '.yaml', record});
    }
    semanticGraph.edges.push(edge(byType.get('database_mapping'), 'MAPPING_OF', byType.get('entity')),
      edge(byType.get('database_mapping'), 'MAPS_COLUMN_IN', byType.get('database_table')));
  }
  const preparation = await bootstrap.prepareBootstrap(f.root, ctx);
  const inventory = preparation.report().inventory;
  const candidate = await bootstrap.validateBootstrapCandidate(preparation, {
    records, semanticGraph,
    reviews: inventory.files.filter(file => file.path === 'a.ts' || file.path === 'b.js').map(file => review(file)),
    requirementApprovals: [],
  });
  await sync.applyBootstrap(bootstrap.authorizeBootstrapCandidate(candidate, {fingerprint: candidate.report().fingerprint, reason: 'Fixture bootstrap.'}));
  if (options.index) await f.put(INDEX, Buffer.from([0xff, 0x00, 0x0d, 0x0a]));
  if (options.raw) {
    const body = await f.read(GLOBAL);
    await f.put(GLOBAL, '\ufeff# Retain this managed record as raw bytes.\r\n' + body.toString().replaceAll('\n', '\r\n'));
  }
  return f;
}

async function model(name) {
  return parseYaml(await fs.readFile(path.join(__dirname, 'fixtures', 'valid', name + '.yaml'), 'utf8'));
}

function inputFor(preparation) {
  const report = preparation.report();
  return {records: report.records, semanticGraph: report.semanticGraph, reviews: [], recordRemovals: [], requirementChanges: []};
}

function approval(candidate, status = 'pending') {
  return sync.authorizeSyncCandidate(candidate, {fingerprint: candidate.report().fingerprint, status, reason: 'Reviewed sync fixture.'});
}

async function fixtureCandidate(f, status = 'pending') {
  const prepared = await sync.prepareSync(f.root, ctx);
  const input = inputFor(prepared);
  const report = prepared.report();
  const feature = input.records.find(entry => entry.path === FEATURE);
  const removal = input.records.find(entry => entry.path === DECISION);
  for (const entry of [feature, removal]) input.recordRemovals.push({
    path: entry.path, id: entry.record.id, beforeHash: report.originals.find(item => item.path === entry.path).sha256,
    reason: 'Explicit fixture move or removal.',
  });
  feature.path = MOVED;
  input.records = input.records.filter(entry => entry.path !== DECISION);
  input.records.push({path: NEW, record: await model('capability')});
  input.reviews = report.inventory.files.filter(file => file.read_status === 'hashed').map(file => review(file));
  const source = report.inventory.files.find(file => file.path === 'a.ts');
  const claim = {kind: 'source_review', path: source.path, hash: source.hash, result: 'supports', details: 'Reviewed fixture evidence.'};
  input.semanticGraph = {schema_version: 1, edges: [edge(feature.record.id, 'IMPLEMENTED_AT', 'SYM:a.ts#work',
    status === 'synced' ? [claim] : [])]};
  if (status === 'synced') {
    for (const {record} of input.records) record.evidence = [claim];
  }
  const validated = await sync.validateSyncCandidate(prepared, input);
  return {prepared, validated, owner: approval(validated, status)};
}

async function recover(f, action, context) {
  const inspection = await sync.inspectIncrementalRecovery(f.root);
  assert.ok(inspection.report().actions.includes(action), JSON.stringify(inspection.report()));
  return sync.recoverIncrementalSync(inspection, {
    fingerprint: inspection.report().fingerprint, action, reason: 'Reviewed crash fixture.', confirmQuiescent: true,
    ...(context ? {projectContext: context} : {}),
  });
}

async function runWorker() {
  const [canonical, checkpoint, action = '', status = 'pending'] = process.argv.slice(3);
  const f = project(canonical);
  const owner = action ? await sync.inspectIncrementalRecovery(f.root) : (await fixtureCandidate(f, status)).owner;
  process.on('message', async () => {
    const die = () => process.exit(72);
    const rel = name => path.relative(canonical, name).split(path.sep).join('/');
    const {open, link, unlink, rename} = fs;
    let linked = 0;
    fs.open = async (target, flags, ...options) => {
      const handle = await open(target, flags, ...options);
      if (flags !== 'wx') return handle;
      const name = rel(target);
      if (checkpoint === 'recovery-lease' && name === RECOVERY) die();
      if (checkpoint === 'manifest' && name === PLAN ||
          checkpoint === 'partial-slots' && name.startsWith(STAGE + 'old/')) {
        const close = handle.close.bind(handle);
        handle.close = async () => { await close(); die(); };
      }
      if (checkpoint === 'torn-slot' && name.startsWith(STAGE + 'old/')) {
        const write = handle.writeFile.bind(handle);
        handle.writeFile = async bytes => { await write(bytes.subarray(0, 7)); await handle.sync(); die(); };
      }
      return handle;
    };
    fs.rename = async (source, target) => {
      await rename(source, target);
      if (rel(target) === STATE) {
        const marker = await f.yaml(STATE);
        if (checkpoint === marker.phase || checkpoint === 'downgrade' && marker.phase === 'completed' && marker.status === 'pending') die();
      }
    };
    fs.link = async (source, target) => {
      await link(source, target);
      const from = rel(source), to = rel(target);
      if (from.startsWith(STAGE + 'new/') && !to.startsWith(STAGE)) linked++;
      if (checkpoint === 'witness' && to.startsWith(STAGE + 'witness/') && to !== STAGE + 'witness/probe.bin' ||
          checkpoint === 'first-state-pair' && from === NEXT && to === STATE ||
          checkpoint === 'new-link' && to === MOVED ||
          checkpoint === 'mixed' && linked === 2 ||
          checkpoint === 'snapshot' && to === SNAPSHOT ||
          checkpoint === 'restore' && from.startsWith(STAGE + 'old/')) die();
    };
    fs.unlink = async name => {
      await unlink(name);
      const target = rel(name);
      if (checkpoint === 'delete' && target === DECISION ||
          checkpoint === 'replacement-gap' && target === H + 'source-inventory.yaml' ||
          checkpoint === 'cleanup' && target.startsWith(STAGE + 'witness/') && !target.endsWith('/probe.bin') ||
          checkpoint === 'manifest-cleaned' && target === PLAN ||
          checkpoint === 'remove-snapshot' && target === SNAPSHOT) die();
    };
    if (checkpoint === 'review') die();
    try {
      const result = action ? await sync.recoverIncrementalSync(owner, {
        fingerprint: owner.report().fingerprint, action, reason: 'Reviewed child fixture.', confirmQuiescent: true,
        ...(action === 'finish' ? {projectContext: ctx} : {}),
      }) : await sync.applySync(owner);
      process.send({ok: true, outcome: result.outcome});
    } catch (error) { process.send({ok: false, code: error.code}); }
    process.disconnect();
  });
  process.send('ready');
}

function worker(t, f, checkpoint, action = '', status = 'pending') {
  const child = spawn(process.execPath, [__filename, '--incremental-child', f.root.canonical, checkpoint, action, status],
    {stdio: ['ignore', 'ignore', 'inherit', 'ipc']});
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill(); });
  return child;
}

async function crash(t, f, checkpoint, action, status) {
  const child = worker(t, f, checkpoint, action, status);
  const [ready] = await once(child, 'message');
  assert.equal(ready, 'ready');
  const exited = once(child, 'exit');
  const messages = [];
  child.on('message', message => messages.push(message));
  child.send('go');
  assert.deepEqual(await exited, [72, null], JSON.stringify(messages));
}

if (process.argv[2] === '--incremental-child') {
  runWorker().catch(error => { process.send({code: error.code, message: error.message}); process.disconnect(); });
} else {
  test('incremental sync preserves raw originals, requires exact moves/deletions and invalidates the derived index', {timeout: 30000}, async t => {
    const f = await fixture(t, {mixed: true, raw: true, index: true});
    const original = await f.read(GLOBAL);
    await f.put('a.ts', afterSource);
    await fs.unlink(f.at('b.js'));
    await f.put('new.ts', 'export const added = 1;');
    const {prepared, validated, owner} = await fixtureCandidate(f);
    const observed = prepared.report();
    assert.ok(observed.comparison.changes.some(change => change.path === 'a.ts' && change.kind === 'modified'));
    assert.ok(observed.comparison.changes.some(change => change.path === 'b.js' && change.kind === 'deleted'));
    assert.ok(observed.comparison.changes.some(change => change.path === 'new.ts' && change.kind === 'added'));
    assert.deepEqual(data(observed.comparison), data(await compareSourceSnapshot(f.root, observed.inventory.scope, ctx, observed.baseline)));
    assert.deepEqual(data(observed.coverage), data(calculateSourceCoverage(observed.inventory, ctx, observed.baseline)));
    assert.ok(validated.report().snapshot.files.some(file => file.path === 'unused.cs'));
    assert.ok(validated.report().impact.candidates.some(item => item.side === 'old'));
    await assert.rejects(sync.assertSyncReadable(f.root), err('RECOVERY_REQUIRED'));
    const nativeLink = fs.link;
    const targets = [];
    t.mock.method(fs, 'link', async (source, target) => {
      if (source.includes(path.sep + 'new' + path.sep) && !target.includes(path.sep + 'sync-staging' + path.sep)) {
        targets.push(path.relative(f.root.canonical, target).split(path.sep).join('/'));
        assert.equal((await f.yaml(STATE)).phase, 'applying');
      }
      return nativeLink(source, target);
    });
    const result = await sync.applySync(owner);
    assert.equal(result.outcome, 'committed');
    assert.equal(result.synced, false);
    assert.equal(targets.at(-1), SNAPSHOT);
    assert.deepEqual(await f.read(GLOBAL), original);
    for (const name of [FEATURE, DECISION, INDEX, LOCK, STAGE, RECOVERY]) await f.absent(name);
    assert.ok(await f.read(MOVED));
    assert.ok(await f.read(NEW));
    assert.equal((await loadKnowledgeRepository(f.root)).status, 'loaded');
    assert.equal((await f.read('a.ts')).toString(), afterSource);
    for (const entry of validated.report().entries.filter(entry => entry.after)) {
      assert.equal(hashBytes(await f.read(entry.path)), entry.after.sha256);
    }
    await assert.rejects(sync.applySync(owner), err('INVALID_CONTRACT'));
    const second = await sync.prepareSync(f.root, ctx);
    const next = await sync.validateSyncCandidate(second, inputFor(second));
    const secondResult = await sync.applySync(approval(next));
    assert.equal(secondResult.status, 'pending');
    await sync.assertSyncReadable(f.root);
  });

  test('explicit eligible synced approval retains audited status after cleanup', {timeout: 30000}, async t => {
    const f = await fixture(t);
    await f.put('a.ts', afterSource);
    const {validated, owner} = await fixtureCandidate(f, 'synced');
    assert.equal(validated.report().syncedEligible, true);
    const result = await sync.applySync(owner);
    assert.equal(result.synced, true);
    assert.equal((await f.yaml(STATE)).status, 'synced');
    assert.deepEqual((await sync.inspectIncrementalRecovery(f.root)).report().actions, []);
  });

  for (const [checkpoint, action, phase] of [
    ['review', 'cleanup', 'cleanup_only'],
    ['manifest', 'rollback', 'prestage'],
    ['partial-slots', 'rollback', 'prestage'],
    ['prepared', 'rollback', 'prepared'],
    ['applying', 'rollback', 'applying'],
    ['witness', 'rollback', 'applying'],
    ['replacement-gap', 'rollback', 'applying'],
    ['delete', 'rollback', 'applying'],
    ['new-link', 'rollback', 'applying'],
    ['mixed', 'rollback', 'applying'],
    ['snapshot', 'finish', 'applying'],
    ['completed', 'cleanup', 'committed'],
    ['cleanup', 'cleanup', 'committed'],
    ['manifest-cleaned', 'cleanup', 'cleanup_only'],
  ]) {
    test('incremental process crash at ' + checkpoint + ' supports ' + action, {timeout: 30000}, async t => {
      const f = await fixture(t, {raw: true, index: true});
      const originals = [GLOBAL, FEATURE, DECISION, INDEX, SNAPSHOT, STRUCTURAL, SEMANTIC, H + 'coverage.yaml', H + 'source-inventory.yaml'];
      const before = await Promise.all(originals.map(name => f.read(name)));
      const previousState = await f.read(STATE);
      await f.put('a.ts', afterSource);
      await crash(t, f, checkpoint);
      await assert.rejects(sync.assertSyncReadable(f.root), error => ['RECOVERY_REQUIRED', 'SYNC_LOCKED'].includes(error.code));
      const inspection = await sync.inspectIncrementalRecovery(f.root);
      assert.equal(inspection.report().status, phase, JSON.stringify(inspection.report()));
      assert.equal((await sync.inspectIncrementalRecovery(f.root)).report().fingerprint, inspection.report().fingerprint);
      if (action === 'rollback' || checkpoint === 'review') {
        await f.put('a.ts', '\n// Unrelated edit after interruption.\n');
      }
      const result = await recover(f, action, action === 'finish' ? ctx : undefined);
      assert.equal(result.baselineAccepted, action === 'finish');
      assert.equal(result.synced, false);
      await sync.assertSyncReadable(f.root);
      for (const name of [LOCK, RECOVERY, STAGE]) await f.absent(name);
      if (action === 'rollback' || checkpoint === 'review') {
        assert.deepEqual(await Promise.all(originals.map(name => f.read(name))), before);
        assert.match((await f.read('a.ts')).toString(), /Unrelated edit/);
        for (const name of [NEW, MOVED]) await f.absent(name);
        if (phase === 'prestage' || checkpoint === 'review') assert.deepEqual(await f.read(STATE), previousState);
        else assert.equal((await f.yaml(STATE)).outcome, 'rolled_back');
        const retry = await sync.prepareSync(f.root, ctx);
        await sync.cancelSync(retry);
      } else {
        assert.equal((await f.yaml(STATE)).outcome, 'committed');
        await f.absent(INDEX);
        assert.ok(await f.read(MOVED));
      }
    });
  }

  test('requirements use the actual prior record and retain lifecycle history', {timeout: 30000}, async t => {
    const f = await fixture(t, {requirement: true});
    const prepared = await sync.prepareSync(f.root, ctx);
    const candidate = inputFor(prepared);
    const requirement = candidate.records.find(item => item.path === REQUIREMENT);
    const draft = structuredClone(requirement.record);
    requirement.record.status = 'approved';
    const decision = {kind: 'approval', previous: requirementFingerprint(draft),
      proposed: requirementFingerprint(requirement.record), reason: 'Reviewed acceptance criteria.'};
    await assert.rejects(sync.validateSyncCandidate(prepared, candidate), err('INVALID_CONTRACT'));
    candidate.requirementChanges = [{id: requirement.record.id, draft, decisions: [decision]}];
    await assert.rejects(sync.validateSyncCandidate(prepared, candidate), err('INVALID_CONTRACT'));
    delete candidate.requirementChanges[0].draft;
    candidate.requirementChanges[0].decisions.push({...decision, kind: 'correction'});
    await assert.rejects(sync.validateSyncCandidate(prepared, candidate), err('INVALID_CONTRACT'));
    candidate.requirementChanges[0].decisions.pop();
    const valid = await sync.validateSyncCandidate(prepared, candidate);
    assert.throws(() => approval(valid, 'synced'), err('INVALID_CONTRACT'));
    await sync.applySync(approval(valid));
    const next = await sync.prepareSync(f.root, ctx);
    const deleting = inputFor(next);
    deleting.records = deleting.records.filter(item => item.path !== REQUIREMENT);
    deleting.recordRemovals.push({path: REQUIREMENT, id: draft.id, beforeHash: hashBytes(await f.read(REQUIREMENT)), reason: 'Explicit attempt.'});
    await assert.rejects(sync.validateSyncCandidate(next, deleting), err('INVALID_CONTRACT'));
    const deprecating = inputFor(next);
    const prior = await f.yaml(REQUIREMENT);
    const deprecated = {...prior, status: 'deprecated'};
    deprecating.records.find(item => item.path === REQUIREMENT).record = deprecated;
    deprecating.requirementChanges.push({id: draft.id, decisions: [{kind: 'deprecation',
      previous: requirementFingerprint(prior), proposed: requirementFingerprint(deprecated), reason: 'Superseded.'}]});
    await sync.applySync(approval(await sync.validateSyncCandidate(next, deprecating)));
    assert.equal((await f.yaml(REQUIREMENT)).status, 'deprecated');
  });

  for (const mode of ['revocation', 'branch', 'unknown branch', 'scope']) {
    test('incremental review credit handles ' + mode, {timeout: 30000}, async t => {
      const f = await fixture(t);
      if (mode === 'scope') await f.put('harness.yaml', 'schema_version: 1\nsource: {include: ["*.ts"]}\n');
      const projectContext = {...ctx, branch: mode === 'branch' ? 'topic' : mode === 'unknown branch' ? null : ctx.branch};
      const prepared = await sync.prepareSync(f.root, projectContext);
      const input = inputFor(prepared);
      const observed = prepared.report();
      const source = observed.inventory.files.find(file => file.path === 'a.ts');
      if (mode === 'revocation') {
        assert.ok((await sync.validateSyncCandidate(prepared, input)).report().snapshot.files.some(file => file.hash === source.hash));
        input.reviews.push(review(source, []));
      } else {
        assert.equal(observed.comparison.status, 'rereview_required');
        assert.deepEqual(observed.comparison.changes, []);
        await assert.rejects(sync.validateSyncCandidate(prepared, input), err('INVALID_CONTRACT'));
        input.rereviewReason = 'Explicit review for changed scope or context.';
      }
      const validated = await sync.validateSyncCandidate(prepared, input);
      assert.deepEqual(validated.report().snapshot.files, []);
      if (mode === 'unknown branch') assert.equal(validated.report().projectedCoverage.baseline_state, 'context_mismatch');
      await sync.cancelSync(prepared);
      assert.throws(() => approval(validated), err('INVALID_CONTRACT'));
      await sync.assertSyncReadable(f.root);
    });
  }

  test('incremental ownership rejects forgeries, getter DTOs and concurrent operations before I/O', async t => {
    const f = await fixture(t);
    const prepared = await sync.prepareSync(f.root, ctx);
    const open = t.mock.method(fs, 'open');
    let hooks = 0;
    const getter = () => { hooks++; throw new Error('inaccessible fixture getter'); };
    const revoke = Proxy.revocable(prepared, {});
    revoke.revoke();
    const report = prepared.report();
    for (const fake of [report, {...prepared}, new Proxy(prepared, {get: getter}), revoke.proxy]) {
      await assert.rejects(sync.validateSyncCandidate(fake, {get records() { return getter(); }}), err('INVALID_CONTRACT'));
    }
    await assert.rejects(sync.validateSyncCandidate(prepared, {get records() { return getter(); }}), err('INVALID_CONTRACT'));
    const initial = inputFor(prepared);
    const scalarDescriptor = Object.getOwnPropertyDescriptor(String.prototype, 'record');
    let malformed;
    try {
      Object.defineProperty(String.prototype, 'record', {configurable: true, get: getter});
      malformed = sync.validateSyncCandidate(prepared, {...initial, records: ['invalid entry']});
    } finally {
      if (scalarDescriptor) Object.defineProperty(String.prototype, 'record', scalarDescriptor);
      else Reflect.deleteProperty(String.prototype, 'record');
    }
    await assert.rejects(malformed, err('INVALID_CONTRACT'));
    const descriptor = Object.getOwnPropertyDescriptor(Array.prototype, '0');
    const length = Array.prototype.length;
    let validation;
    try {
      Object.defineProperty(Array.prototype, '0', {__proto__: null, configurable: true, get: getter, set: getter});
      validation = sync.validateSyncCandidate(prepared, initial);
    } finally {
      if (descriptor) Object.defineProperty(Array.prototype, '0', descriptor);
      else Reflect.deleteProperty(Array.prototype, '0');
      Array.prototype.length = length;
    }
    await assert.rejects(validation, err('INVALID_CONTRACT'));
    assert.equal(hooks, 0);
    assert.equal(open.mock.callCount(), 0);
    const liveValidation = sync.validateSyncCandidate(prepared, initial);
    await assert.rejects(sync.cancelSync(prepared), err('INVALID_CONTRACT'));
    const candidate = await liveValidation;
    const approved = approval(candidate);
    for (const fake of [approved.plan(), {...approved}, new Proxy(approved, {get: getter})]) {
      await assert.rejects(sync.applySync(fake), err('INVALID_CONTRACT'));
    }
    const inspection = await sync.inspectIncrementalRecovery(f.root);
    await assert.rejects(sync.recoverIncrementalSync(inspection, {fingerprint: inspection.report().fingerprint,
      action: 'cleanup', reason: 'Still local.', confirmQuiescent: true}), err('SYNC_LOCKED'));
    await sync.cancelSync(prepared);
    await assert.rejects(sync.applySync(approved), err('INVALID_CONTRACT'));
    assert.equal(hooks, 0);
  });

  for (const failure of ['baseline missing', 'old coverage', 'old graph', 'old knowledge', 'project identity']) {
    test('incremental prepare fails closed for ' + failure, async t => {
      const f = await fixture(t, {empty: failure === 'baseline missing'});
      if (failure === 'old coverage') await f.put(H + 'coverage.yaml', 'observed_candidates: -1');
      if (failure === 'old graph') await f.put(SEMANTIC, serializeYaml({schema_version: 1,
        edges: [edge((await model('feature')).id, 'IMPLEMENTED_AT', 'SYM:a.ts#missing')]}));
      if (failure === 'old knowledge') await f.put(GLOBAL, 'type: feature');
      const context = {...ctx, project_id: failure === 'project identity' ? 'other-project' : ctx.project_id};
      await assert.rejects(sync.prepareSync(f.root, context), error =>
        ['BOOTSTRAP_REQUIRED', 'INVALID_CONTRACT', 'RECOVERY_REQUIRED'].includes(error.code));
      for (const name of [LOCK, STAGE]) await f.absent(name);
    });
  }

  for (const conflict of ['original-inode', 'historical-state', 'index-edit', 'new-path', 'config']) {
    test('incremental apply detects post-approval ' + conflict + ' before staging', async t => {
      const f = await fixture(t, {index: true});
      const {owner} = await fixtureCandidate(f);
      if (conflict === 'original-inode') {
        await fs.rename(f.at(FEATURE), f.at('displaced'));
        await f.put(FEATURE, await f.read('displaced'));
      }
      if (conflict === 'historical-state') await fs.appendFile(f.at(STATE), '# external edit\n');
      if (conflict === 'index-edit') await fs.appendFile(f.at(INDEX), 'external edit');
      if (conflict === 'new-path') await f.put(MOVED, 'external content');
      if (conflict === 'config') await fs.appendFile(f.at('harness.yaml'), '# external edit\n');
      await assert.rejects(sync.applySync(owner), error => ['RECOVERY_REQUIRED', 'PREPARATION_CHANGED'].includes(error.code));
      await f.absent(STAGE);
      await f.absent(NEW);
      if (conflict === 'new-path') assert.equal((await f.read(MOVED)).toString(), 'external content');
    });
  }

  for (const checkpoint of ['completed', 'manifest-cleaned']) {
    test('incremental interrupted synced downgrade at ' + checkpoint + ' is conservative', {timeout: 30000}, async t => {
      const f = await fixture(t);
      await f.put('a.ts', afterSource);
      await crash(t, f, checkpoint, '', 'synced');
      const historical = await f.yaml(STATE);
      assert.equal(historical.status, 'synced');
      assert.deepEqual((await sync.inspectBootstrapRecovery(f.root)).report().actions, []);
      await f.put('a.ts', 'export function work() { return 100; }');
      await crash(t, f, 'downgrade', 'cleanup');
      const marker = await f.yaml(STATE);
      assert.equal(marker.status, 'pending');
      assert.equal(marker.plan_hash, historical.plan_hash);
      assert.equal(marker.transaction_id, historical.transaction_id);
      assert.equal((await sync.inspectIncrementalRecovery(f.root)).report().status, 'blocked');
      // Only the fixture's reviewed, abandoned recovery lease is removed offline.
      assert.equal((await fs.lstat(f.at(RECOVERY))).nlink, 1);
      await fs.unlink(f.at(RECOVERY));
      const result = await recover(f, 'cleanup');
      assert.equal(result.baselineAccepted, false);
      assert.equal((await f.yaml(STATE)).status, 'pending');
      await sync.assertSyncReadable(f.root);
    });
  }

  for (const checkpoint of ['recovery-lease', 'remove-snapshot', 'restore', 'completed']) {
    test('incremental interrupted rollback at ' + checkpoint + ' is repeatable after offline lease resolution', {timeout: 30000}, async t => {
      const f = await fixture(t, {raw: true, index: true});
      const paths = [GLOBAL, FEATURE, DECISION, INDEX, SNAPSHOT];
      const before = await Promise.all(paths.map(name => f.read(name)));
      await f.put('a.ts', afterSource);
      await crash(t, f, 'snapshot');
      await crash(t, f, checkpoint, 'rollback');
      assert.equal((await sync.inspectIncrementalRecovery(f.root)).report().status, 'blocked');
      await assert.rejects(sync.assertSyncReadable(f.root), err('RECOVERY_REQUIRED'));
      assert.equal((await fs.lstat(f.at(RECOVERY))).nlink, 1);
      await fs.unlink(f.at(RECOVERY));
      const result = await recover(f, checkpoint === 'completed' ? 'cleanup' : 'rollback');
      assert.equal(result.baselineAccepted, false);
      assert.equal((await f.yaml(STATE)).outcome, 'rolled_back');
      assert.deepEqual(await Promise.all(paths.map(name => f.read(name))), before);
      await sync.assertSyncReadable(f.root);
    });
  }

  test('incremental recovery blocks torn raw backups and keeps journal and originals untouched', {timeout: 30000}, async t => {
    const f = await fixture(t);
    await crash(t, f, 'torn-slot');
    const file = (await fs.readdir(f.at(STAGE + 'old')))[0];
    const bytes = await f.read(STAGE + 'old/' + file);
    assert.equal(bytes.length, 7);
    const result = await sync.inspectIncrementalRecovery(f.root);
    assert.equal(result.report().status, 'blocked');
    assert.deepEqual(await f.read(STAGE + 'old/' + file), bytes);
    await f.absent(NEW);
  });

  test('actual accepted predecessors cover all 25 lifecycle status pairs', {timeout: 60000}, async t => {
    const statuses = ['draft', 'approved', 'implemented', 'verified', 'deprecated'];
    const validDecisions = {
      'draft-approved': 'approval', 'approved-implemented': 'implementation', 'implemented-verified': 'verification',
      'implemented-approved': 'correction', 'verified-approved': 'correction', 'verified-implemented': 'correction',
      'approved-deprecated': 'deprecation', 'implemented-deprecated': 'deprecation', 'verified-deprecated': 'deprecation',
    };
    for (const status of statuses) {
      const f = await fixture(t, {requirement: true});
      const before = {...await f.yaml(REQUIREMENT), status, evidence: [{
        path: 'a.ts', hash: hashBytes(await f.read('a.ts')), kind: 'source_review', result: 'supports', details: 'Fixture evidence.',
      }]};
      await f.put(REQUIREMENT, serializeYaml(before));
      const prepared = await sync.prepareSync(f.root, ctx);
      for (const next of statuses) {
        const proposal = inputFor(prepared);
        const after = {...before, status: next};
        proposal.records.find(item => item.path === REQUIREMENT).record = after;
        const kind = validDecisions[status + '-' + next];
        if (kind) proposal.requirementChanges.push({id: before.id, decisions: [{
          kind, previous: requirementFingerprint(before), proposed: requirementFingerprint(after), reason: 'Reviewed transition.',
        }]});
        if (status === next || kind) await sync.validateSyncCandidate(prepared, proposal);
        else await assert.rejects(sync.validateSyncCandidate(prepared, proposal), err('INVALID_CONTRACT'));
      }
      await sync.cancelSync(prepared);
    }
  });

  for (const attack of ['symbol', 'test', 'semantic-declaration', 'review-carry', 'lifecycle', 'wrong-coverage', 'wrong-record']) {
    test('incremental finish rejects hash-consistent ' + attack + ' without consuming rollback proof', {timeout: 30000}, async t => {
      const f = await fixture(t, {index: true});
      await f.put('a.ts', afterSource);
      const originalSnapshot = await f.read(SNAPSHOT);
      await crash(t, f, 'snapshot');
      const envelope = await f.yaml(PLAN);
      async function rewrite(path, change) {
        const entry = envelope.plan.entries.find(item => item.path === path);
        assert.ok(entry?.after);
        const doc = await f.yaml(path);
        change(doc);
        const bytes = Buffer.from(serializeYaml(doc));
        assert.equal((await fs.lstat(f.at(path))).nlink, 2);
        await f.put(path, bytes);
        entry.after = {sha256: hashBytes(bytes), size_bytes: bytes.length};
      }
      if (attack === 'symbol') await rewrite(SEMANTIC, graph => { graph.edges[0].to = 'SYM:a.ts#missing'; });
      if (attack === 'test') await rewrite(SEMANTIC, graph => {
        graph.edges[0].relation = 'TESTED_BY';
        graph.edges[0].to = 'TEST:a.ts#missing';
      });
      if (attack === 'semantic-declaration') await rewrite(SEMANTIC, graph => {
        graph.edges.push(edge('SYM:a.ts#missing', 'DECLARED_IN', 'FILE:a.ts'));
      });
      if (attack === 'review-carry') envelope.review.reviews = [];
      if (attack === 'lifecycle') envelope.review.requirementChanges.push({id: 'REQ-UNKNOWN', decisions: [{
        kind: 'approval', previous: hashBytes(Buffer.from('old')), proposed: hashBytes(Buffer.from('new')), reason: 'Unattached decision.',
      }]});
      if (attack === 'wrong-coverage') await rewrite(H + 'coverage.yaml', coverage => { coverage.metrics.hashing.numerator = 0; });
      if (attack === 'wrong-record') await rewrite(NEW, record => { record.title = false; });
      const bytes = Buffer.from(serializeYaml(envelope));
      await f.put(PLAN, bytes);
      await f.put(STATE, serializeYaml({...await f.yaml(STATE), plan_hash: hashBytes(bytes)}));
      const before = await Promise.all([LOCK, STATE, PLAN, SNAPSHOT, SEMANTIC, NEW].map(name => f.read(name)));
      const inspection = await sync.inspectIncrementalRecovery(f.root);
      assert.deepEqual(inspection.report().actions, ['rollback', 'finish']);
      await assert.rejects(sync.recoverIncrementalSync(inspection, {fingerprint: inspection.report().fingerprint,
        action: 'finish', reason: 'Fixture adoption.', confirmQuiescent: true, projectContext: ctx}), err('RECOVERY_REQUIRED'));
      assert.deepEqual(await Promise.all([LOCK, STATE, PLAN, SNAPSHOT, SEMANTIC, NEW].map(name => f.read(name))), before);
      await f.absent(RECOVERY);
      await recover(f, 'rollback');
      assert.deepEqual(await f.read(SNAPSHOT), originalSnapshot);
      assert.equal((await f.yaml(STATE)).outcome, 'rolled_back');
    });
  }

  for (const corruption of ['foreign inode', 'edited witness', 'backup edit', 'backup missing', 'third link', 'gap without witness', 'unknown temp', 'bare plan']) {
    test('incremental recovery preserves ' + corruption + ' as a blocker', {timeout: 30000}, async t => {
      const f = await fixture(t, {index: true});
      await f.put('a.ts', afterSource);
      await crash(t, f, 'snapshot');
      const envelope = await f.yaml(PLAN);
      const paths = [...envelope.plan.entries.map(entry => entry.path), INDEX].sort();
      paths.splice(paths.indexOf(SNAPSHOT), 1);
      paths.push(SNAPSHOT);
      const index = paths.indexOf(FEATURE);
      const backup = slotName('old', index);
      const witness = slotName('witness', index);
      if (corruption === 'foreign inode') {
        const body = await f.read(MOVED);
        await fs.unlink(f.at(MOVED));
        await f.put(MOVED, body);
      }
      if (corruption === 'edited witness') {
        const before = await f.read(backup);
        await fs.appendFile(f.at(witness), '# user edited original alias\n');
        assert.deepEqual(await f.read(backup), before);
      }
      if (corruption === 'backup edit') await fs.appendFile(f.at(backup), '# external edit\n');
      if (corruption === 'backup missing') await fs.unlink(f.at(backup));
      if (corruption === 'third link') await fs.link(f.at(MOVED), f.at('third-link'));
      if (corruption === 'gap without witness') await fs.unlink(f.at(witness));
      if (corruption === 'unknown temp') await f.put(NEXT, 'torn transition');
      if (corruption === 'bare plan') {
        const bytes = Buffer.from(serializeYaml(envelope.plan));
        await f.put(PLAN, bytes);
        await f.put(STATE, serializeYaml({...await f.yaml(STATE), plan_hash: hashBytes(bytes)}));
      }
      const state = await f.read(STATE);
      const inspection = await sync.inspectIncrementalRecovery(f.root);
      assert.equal(inspection.report().status, 'blocked');
      assert.deepEqual((await sync.inspectBootstrapRecovery(f.root)).report().actions, []);
      assert.deepEqual(await f.read(STATE), state);
      await f.absent(RECOVERY);
    });
  }

  test('incremental real processes contend for distinct normal and recovery leases', {timeout: 30000}, async t => {
    const f = await fixture(t);
    const first = worker(t, f, 'review');
    assert.equal((await once(first, 'message'))[0], 'ready');
    const other = worker(t, f, 'review');
    const rejection = (await once(other, 'message'))[0];
    assert.ok(['SYNC_LOCKED', 'RECOVERY_REQUIRED'].includes(rejection.code));
    const exit = once(first, 'exit');
    first.send('go');
    assert.deepEqual(await exit, [72, null]);
    const recoveryWorkers = [worker(t, f, '', 'cleanup'), worker(t, f, '', 'cleanup')];
    assert.deepEqual(await Promise.all(recoveryWorkers.map(async child => (await once(child, 'message'))[0])), ['ready', 'ready']);
    const messages = recoveryWorkers.map(async child => (await once(child, 'message'))[0]);
    const exits = recoveryWorkers.map(child => once(child, 'exit'));
    for (const child of recoveryWorkers) child.send('go');
    const result = await Promise.all(messages);
    assert.equal(result.filter(item => item.ok).length, 1, JSON.stringify(result));
    assert.deepEqual(await Promise.all(exits), [[0, null], [0, null]]);
    await sync.assertSyncReadable(f.root);
  });

  test('incremental envelopes cannot exceed the effective structured limit or authorize oversized paths', {timeout: 30000}, async t => {
    const f = await fixture(t);
    await crash(t, f, 'manifest');
    const envelope = data(await f.yaml(PLAN));
    assert.throws(() => sync.validateIncrementalRecoveryPlan(envelope.plan), err('INVALID_CONTRACT'));
    const populate = count => {
      const attempt = structuredClone(envelope);
      const entries = attempt.plan.entries.map((entry, index) => ({entry, identity: attempt.originals[index]}));
      const file = attempt.plan.entries.find(entry => entry.path === NEW);
      for (let index = 0; index < count; index++) entries.push({
        entry: {path: 'project-knowledge/capabilities/extra-' + index + '.yaml', before: null, after: file.after}, identity: null,
      });
      const terminal = entries.findIndex(item => item.entry.path === SNAPSHOT);
      const last = entries.splice(terminal, 1)[0];
      entries.sort((a, b) => a.entry.path < b.entry.path ? -1 : 1);
      entries.push(last);
      attempt.plan.entries = entries.map(item => item.entry);
      attempt.originals = entries.map(item => item.identity);
      return attempt;
    };
    assert.doesNotThrow(() => sync.validateIncrementalRecoveryPlan(populate(500)));
    assert.throws(() => sync.validateIncrementalRecoveryPlan(populate(1000)), err('SYNC_LIMIT'));
    let low = 500, high = 1000;
    while (high - low > 1) {
      const middle = Math.floor((high + low) / 2);
      try { sync.validateIncrementalRecoveryPlan(populate(middle)); low = middle; }
      catch (error) { assert.equal(error.code, 'SYNC_LIMIT'); high = middle; }
    }
    assert.doesNotThrow(() => sync.validateIncrementalRecoveryPlan(populate(low)));
    assert.throws(() => sync.validateIncrementalRecoveryPlan(populate(high)), err('SYNC_LIMIT'));
    t.diagnostic('Envelope fixture ceiling: ' + populate(low).plan.entries.length + ' core entries.');
    await recover(f, 'rollback');
    const preparation = await sync.prepareSync(f.root, ctx);
    const next = inputFor(preparation);
    next.records.push({path: 'project-knowledge/capabilities/' + 'a'.repeat(4100) + '.yaml', record: await model('capability')});
    const owner = approval(await sync.validateSyncCandidate(preparation, next));
    await assert.rejects(sync.applySync(owner), err('SYNC_LIMIT'));
    await f.absent(STAGE);
  });

  for (const [checkpoint, method, selected, status] of [
    ['new staging directory', 'mkdir', {target: STAGE + 'witness'}, 'prestage'],
    ['exclusive old slot create', 'open', {prefix: STAGE + 'old/', kind: 'wx'}, 'prestage'],
    ['unsupported hardlink', 'link', {target: STAGE + 'witness/probe.bin'}, 'prestage'],
    ['prepared rename', 'rename', {target: STATE, phase: 'prepared'}, 'prestage'],
    ['applying rename', 'rename', {target: STATE, phase: 'applying'}, 'prepared'],
    ['witness link', 'link', {prefix: STAGE + 'witness/', except: STAGE + 'witness/probe.bin'}, 'applying'],
    ['original pathname unlink', 'unlink', {target: FEATURE}, 'applying'],
    ['replacement link', 'link', {target: H + 'source-inventory.yaml'}, 'applying'],
    ['snapshot publication', 'link', {target: SNAPSHOT}, 'applying'],
    ['terminal marker', 'rename', {target: STATE, phase: 'completed'}, 'applying'],
    ['cleanup', 'unlink', {prefix: STAGE + 'old/'}, 'committed'],
    ['release', 'unlink', {target: LOCK}, 'cleanup_only'],
  ]) {
    test('incremental injected failure at ' + checkpoint + ' is recoverable on the proved side of the commit point',
      {timeout: 30000}, async t => {
        const f = await fixture(t, {index: true});
        await f.put('a.ts', afterSource);
        const before = await Promise.all([FEATURE, DECISION, INDEX, SNAPSHOT].map(name => f.read(name)));
        const {owner} = await fixtureCandidate(f);
        const native = fs[method];
        let injected = false;
        const mock = t.mock.method(fs, method, async (...args) => {
          const parameter = method === 'link' || method === 'rename' ? args[1] : args[0];
          const name = path.relative(f.root.canonical, parameter).split(path.sep).join('/');
          if ((selected.target === name || selected.prefix && name.startsWith(selected.prefix)) && selected.except !== name &&
              (!selected.kind || selected.kind === args[1]) && (!selected.phase || (await f.yaml(NEXT)).phase === selected.phase)) {
            injected = true;
            throw Object.assign(new Error('private injected fixture error'), {code: checkpoint === 'unsupported hardlink' ? 'EXDEV' : 'EIO'});
          }
          return native(...args);
        });
        await assert.rejects(sync.applySync(owner), err('RECOVERY_REQUIRED'));
        mock.mock.restore();
        assert.ok(injected);
        const inspected = await sync.inspectIncrementalRecovery(f.root);
        assert.equal(inspected.report().status, status, JSON.stringify(inspected.report()));
        const terminal = ['committed', 'cleanup_only'].includes(status);
        const result = await recover(f, terminal ? 'cleanup' : 'rollback');
        assert.equal(result.baselineAccepted, false);
        if (!terminal) assert.deepEqual(await Promise.all([FEATURE, DECISION, INDEX, SNAPSHOT].map(name => f.read(name))), before);
        else assert.equal((await f.yaml(STATE)).outcome, 'committed');
        await sync.assertSyncReadable(f.root);
      });
  }

  for (const method of ['writeFile', 'sync', 'close']) {
    test('incremental old slot ' + method + ' failure leaves original bytes and no applying marker', async t => {
      const f = await fixture(t);
      await f.put('a.ts', afterSource);
      const {owner} = await fixtureCandidate(f);
      const before = await f.read(FEATURE);
      const historical = await f.read(STATE);
      const open = fs.open;
      let injected = false;
      const mock = t.mock.method(fs, 'open', async (name, flags, ...args) => {
        const handle = await open(name, flags, ...args);
        if (!injected && flags === 'wx' && name.startsWith(f.at(STAGE + 'old') + path.sep)) {
          const native = handle[method].bind(handle);
          handle[method] = async (...input) => {
            if (method === 'writeFile') await native(input[0].subarray(0, 7));
            if (method === 'close') await native(...input);
            injected = true;
            throw new Error('injected old slot failure');
          };
        }
        return handle;
      });
      await assert.rejects(sync.applySync(owner), err('RECOVERY_REQUIRED'));
      mock.mock.restore();
      assert.ok(injected);
      assert.deepEqual(await f.read(STATE), historical);
      assert.deepEqual(await f.read(FEATURE), before);
      assert.equal((await sync.inspectIncrementalRecovery(f.root)).report().status, method === 'writeFile' ? 'blocked' : 'prestage');
      if (method !== 'writeFile') await recover(f, 'rollback');
    });
  }

  for (const operation of ['publication', 'restore']) {
    test('incremental ' + operation + ' never clobbers a byte-identical new inode at the link boundary', {timeout: 30000}, async t => {
      const f = await fixture(t);
      await f.put('a.ts', afterSource);
      const {owner} = operation === 'publication' ? await fixtureCandidate(f) : {};
      if (operation === 'restore') await crash(t, f, 'snapshot');
      const target = operation === 'publication' ? MOVED : FEATURE;
      const native = fs.link;
      let injected = false;
      const mock = t.mock.method(fs, 'link', async (source, destination) => {
        if (destination === f.at(target)) {
          await fs.writeFile(destination, await fs.readFile(source), {flag: 'wx'});
          injected = true;
        }
        return native(source, destination);
      });
      await assert.rejects(operation === 'publication' ? sync.applySync(owner) : recover(f, 'rollback'), err('RECOVERY_REQUIRED'));
      mock.mock.restore();
      assert.ok(injected);
      assert.equal((await fs.lstat(f.at(target))).nlink, 1);
      assert.equal((await sync.inspectIncrementalRecovery(f.root)).report().status, 'blocked');
      assert.equal((await f.yaml(STATE)).phase, 'applying');
    });
  }

  for (const point of ['before snapshot', 'after snapshot']) {
    test('source drift ' + point + ' prevents terminal incremental acceptance', {timeout: 30000}, async t => {
      const f = await fixture(t);
      await f.put('a.ts', afterSource);
      const {owner} = await fixtureCandidate(f);
      const originalSnapshot = await f.read(SNAPSHOT);
      const native = fs.link;
      let injected = false;
      const mock = t.mock.method(fs, 'link', async (source, destination) => {
        await native(source, destination);
        if (destination === f.at(point === 'before snapshot' ? MOVED : SNAPSHOT)) {
          await f.put('a.ts', 'export function work() { return 100; }');
          injected = true;
        }
      });
      await assert.rejects(sync.applySync(owner), err('PREPARATION_CHANGED'));
      mock.mock.restore();
      assert.ok(injected);
      assert.equal((await f.yaml(STATE)).phase, 'applying');
      await recover(f, 'rollback');
      assert.deepEqual(await f.read(SNAPSHOT), originalSnapshot);
      assert.match((await f.read('a.ts')).toString(), /return 100/);
    });
  }

  test('incremental preparation uses real partial discovery and never credits unresolved source', async t => {
    const f = await fixture(t);
    await fs.mkdir(f.at('gap'));
    await f.put('gap/file.ts', 'export const guarded = 1;');
    const read = fs.readdir;
    let injected = false;
    t.mock.method(fs, 'readdir', async (name, ...args) => {
      if (name === f.at('gap')) {
        injected = true;
        throw Object.assign(new Error('private directory access fixture'), {code: 'EACCES'});
      }
      return read(name, ...args);
    });
    const prepared = await sync.prepareSync(f.root, ctx);
    assert.ok(injected);
    assert.equal(prepared.report().inventory.complete, false);
    assert.equal(prepared.report().comparison.discovery_incomplete, true);
    const candidate = await sync.validateSyncCandidate(prepared, inputFor(prepared));
    assert.equal(candidate.report().projectedCoverage.metrics.discovery.denominator, null);
    assert.equal(candidate.report().syncedEligible, false);
    await sync.cancelSync(prepared);
  });

  test('incremental evidence receipts agree with the accepted evaluator and retain origin boundaries', async t => {
    const f = await fixture(t);
    const {verifyKnowledgeRecord} = require('../dist/evidence/verification');
    const prepared = await sync.prepareSync(f.root, ctx);
    const current = prepared.report().inventory;
    const candidate = inputFor(prepared);
    const feature = candidate.records.find(item => item.path === FEATURE).record;
    const fresh = current.files.find(file => file.path === 'a.ts').hash;
    feature.evidence = [
      {kind: 'source_review', path: 'a.ts', hash: hashBytes(Buffer.from('stale fixture')), result: 'supports', details: 'Old bytes.'},
      {kind: 'source_review', path: 'a.ts', hash: fresh, result: 'refutes', details: 'Current bytes.'},
      {kind: 'source_review', path: '.env', hash: fresh, result: 'inconclusive', details: 'Out of scope.'},
    ];
    candidate.semanticGraph.edges = [edge(feature.id, 'IMPLEMENTED_AT', 'SYM:a.ts#work', feature.evidence)];
    const result = await sync.validateSyncCandidate(prepared, candidate);
    const receipt = result.report().evidence.find(item => item.recordId === feature.id).evaluation;
    const expected = verifyKnowledgeRecord(feature, current);
    assert.equal(receipt.status, expected.status);
    assert.deepEqual(data(receipt.warnings), data(expected.warnings));
    assert.equal(receipt.evidence[2].paths[0].reason, 'outside_scope');
    assert.equal(Object.hasOwn(receipt.evidence[2].paths[0], 'hash'), false);
    assert.equal(Object.hasOwn(receipt.evidence[2].paths[0], 'path'), false);
    assert.equal(result.report().evidence.find(item => item.origin === 'semantic_review').evaluation.status, 'contradicted');
    assert.equal(result.report().evidence.find(item => item.origin === 'structural_analysis').evaluation.status, 'unverified');
    assert.equal(result.report().syncedEligible, false);
    await sync.cancelSync(prepared);
  });

  test('incremental proposal admission charges repeated logical evidence before evaluation', async t => {
    const f = await fixture(t);
    const prepared = await sync.prepareSync(f.root, ctx);
    const entry = inputFor(prepared);
    const template = await model('feature');
    const hash = hashBytes(await f.read('a.ts'));
    const reference = {path: 'a.ts', hash};
    const occurrence = {kind: 'source_review', ...reference, result: 'supports', details: 'Count repeated inputs.',
      inputs: Array(90).fill(reference)};
    for (let i = 0; i < 12; i++) {
      entry.records.push({path: 'project-knowledge/features/evidence-' + i + '.yaml',
        record: {...template, id: 'FEAT-COUNT-' + i, evidence: Array(10).fill(occurrence)}});
    }
    await assert.rejects(sync.validateSyncCandidate(prepared, entry), err('SYNC_LIMIT'));
    await f.absent(STAGE);
    await sync.cancelSync(prepared);
  });

  test('incremental guarded raw read rejects replacement of an existing parent before consuming bytes', async t => {
    const f = await fixture(t);
    const original = fs.open;
    const feature = await f.read(FEATURE);
    let attempted = false;
    let reads = 0;
    t.mock.method(fs, 'open', async (name, flags, ...args) => {
      if (name !== f.at(FEATURE) || attempted) return original(name, flags, ...args);
      attempted = true;
      await fs.rename(f.at('project-knowledge/features'), f.at('displaced'));
      await fs.mkdir(f.at('project-knowledge/features'));
      await f.put(FEATURE, feature);
      const handle = await original(name, flags, ...args);
      const read = handle.read.bind(handle);
      handle.read = (...input) => { reads++; return read(...input); };
      return handle;
    });
    await assert.rejects(sync.prepareSync(f.root, ctx), err('RECOVERY_REQUIRED'));
    assert.ok(attempted);
    assert.equal(reads, 0);
    assert.deepEqual(await f.read(FEATURE), feature);
    await f.absent(STAGE);
  });

  for (const [problem, names] of [['ambiguous case', [Buffer.from('fixture.yaml'), Buffer.from('FIXTURE.yaml')]],
    ['invalid UTF-8', [Buffer.from([0xff])]]]) {
    test('incremental managed discovery rejects ' + problem + ' before reads', async t => {
      const f = await fixture(t);
      const native = fs.opendir;
      let visited = 0;
      t.mock.method(fs, 'opendir', async (name, ...args) => {
        if (name !== f.at('project-knowledge/features')) return native(name, ...args);
        return {async read() { return visited < names.length ? {name: names[visited++]} : null; }, async close() {}};
      });
      await assert.rejects(sync.prepareSync(f.root, ctx), err('RECOVERY_REQUIRED'));
      assert.equal(visited, names.length);
      await f.absent(STAGE);
    });
  }

  test('incremental rejects a POSIX FIFO before opening it',
    {skip: process.platform === 'win32' ? 'Windows has no POSIX FIFO fixture' : false}, async t => {
      const f = await fixture(t);
      await fs.unlink(f.at(FEATURE));
      const result = spawnSync('mkfifo', [f.at(FEATURE)], {timeout: 2000});
      if (result.error?.code === 'ENOENT') return t.skip('mkfifo is unavailable');
      assert.equal(result.status, 0, String(result.stderr));
      const opened = fs.open;
      let reads = 0;
      t.mock.method(fs, 'open', (name, ...args) => {
        if (name === f.at(FEATURE)) {
          reads++;
          throw new Error('unexpected FIFO open');
        }
        return opened(name, ...args);
      });
      await assert.rejects(sync.prepareSync(f.root, ctx), err('RECOVERY_REQUIRED'));
      assert.equal(reads, 0);
    });

  test('incremental rejects a real linked scaffold without reading the redirected records', async t => {
    const f = await fixture(t);
    await fs.rename(f.at('project-knowledge/features'), f.at('moved-directory'));
    try { await fs.symlink(f.at('moved-directory'), f.at('project-knowledge/features'), process.platform === 'win32' ? 'junction' : 'dir'); }
    catch (error) {
      if (['EACCES', 'EPERM', 'ENOSYS', 'ENOTSUP'].includes(error.code)) return t.skip('Directory links unavailable: ' + error.code);
      throw error;
    }
    await assert.rejects(sync.prepareSync(f.root, ctx), err('RECOVERY_REQUIRED'));
    assert.deepEqual(await fs.readdir(f.at('moved-directory')), ['fixture.yaml']);
  });

  test('incremental validates all twelve Knowledge kinds and blocks broken database references', {timeout: 30000}, async t => {
    const f = await fixture(t, {mixed: true, rich: true});
    const prepared = await sync.prepareSync(f.root, ctx);
    const invalid = inputFor(prepared);
    assert.equal(new Set(invalid.records.map(item => item.record.type)).size, 12);
    invalid.records.find(item => item.record.type === 'database_mapping').record.property = 'missing_fixture_property';
    await assert.rejects(sync.validateSyncCandidate(prepared, invalid), err('INVALID_CONTRACT'));
    const valid = inputFor(prepared);
    valid.records.find(item => item.record.type === 'feature').record.description = 'Updated all-kind fixture.';
    const candidate = await sync.validateSyncCandidate(prepared, valid);
    await sync.applySync(approval(candidate));
    const loaded = await loadKnowledgeRepository(f.root);
    assert.equal(loaded.status, 'loaded');
    assert.equal(new Set(loaded.index.all().map(item => item.record.type)).size, 12);
    await sync.assertSyncReadable(f.root);
  });

  test('an imported baseline without historical state recovers a first-state link pair', {timeout: 30000}, async t => {
    const f = await fixture(t);
    const original = await f.read(SNAPSHOT);
    await fs.unlink(f.at(STATE));
    await crash(t, f, 'first-state-pair');
    const marker = await fs.lstat(f.at(STATE), {bigint: true});
    const temp = await fs.lstat(f.at(NEXT), {bigint: true});
    assert.equal(marker.nlink, 2n);
    assert.equal(marker.ino, temp.ino);
    assert.equal((await sync.inspectIncrementalRecovery(f.root)).report().status, 'prepared');
    await recover(f, 'rollback');
    assert.deepEqual(await f.read(SNAPSHOT), original);
    assert.equal((await f.yaml(STATE)).outcome, 'rolled_back');
    await sync.assertSyncReadable(f.root);
  });

  async function deletionFixture(t) {
    const f = await fixture(t, {mixed: true, raw: true, index: true});
    const baseline = await f.yaml(SNAPSHOT);
    await f.put('a.ts', afterSource);
    await fs.unlink(f.at('b.js'));
    const {scanSourceInventory} = require('../dist/source/inventory');
    const inventory = await scanSourceInventory(f.root, baseline.scope);
    const native = fs.lstat;
    let denied = false;
    let afterNextProof = false;
    let probes = 0;
    t.mock.method(fs, 'lstat', async (name, ...options) => {
      if (name !== f.at('b.js')) return native(name, ...options);
      probes++;
      if (denied) throw Object.assign(new Error('Fixture denies the missing-path lookup'), {code: 'EACCES'});
      try { return await native(name, ...options); }
      catch (error) {
        if (error.code === 'ENOENT' && afterNextProof) denied = true;
        throw error;
      }
    });
    const assertSource = async kind => {
      const current = await scanSourceInventory(f.root, baseline.scope);
      assert.deepEqual(current, inventory);
      const comparison = await compareSourceSnapshot(f.root, baseline.scope, ctx, baseline);
      const row = comparison.changes.find(change => change.path === 'b.js');
      assert.equal(row.kind, kind);
      assert.equal(row.reason, kind === 'deleted' ? 'absent_at_probe' : 'absence_unproven');
      assert.equal((await f.read('a.ts')).toString(), afterSource);
    };
    return {...f, assertSource, probes: () => probes, deny: () => { denied = true; },
      denyAfterNextProof: () => { afterNextProof = true; }};
  }

  test('C-R01 stable confirmed deletion can commit explicitly synced', {timeout: 60000}, async t => {
    const f = await deletionFixture(t);
    await f.assertSource('deleted');
    const {prepared, validated, owner} = await fixtureCandidate(f, 'synced');
    assert.equal(prepared.report().comparison.changes.find(row => row.path === 'b.js').kind, 'deleted');
    assert.equal(validated.report().syncedEligible, true);
    const before = f.probes();
    const result = await sync.applySync(owner);
    assert.equal(f.probes() - before, 5);
    assert.equal(result.synced, true);
    assert.equal(result.baselineAccepted, true);
    assert.equal((await f.yaml(STATE)).status, 'synced');
    assert.ok(!(await f.yaml(SNAPSHOT)).files.some(file => file.path === 'b.js'));
    await sync.assertSyncReadable(f.root);
    await f.assertSource('deleted');
  });

  test('C-R01 stable unresolved comparison stays pending and branch rereview produces no rows', {timeout: 60000}, async t => {
    const f = await deletionFixture(t);
    f.deny();
    await f.assertSource('unresolved');
    const {validated, owner} = await fixtureCandidate(f);
    assert.equal(validated.report().pending.unresolvedSources, true);
    assert.throws(() => approval(validated, 'synced'), err('INVALID_CONTRACT'));
    assert.equal((await sync.applySync(owner)).status, 'pending');
    const rereview = await sync.prepareSync(f.root, {...ctx, branch: 'other'});
    assert.equal(rereview.report().comparison.status, 'rereview_required');
    assert.deepEqual(rereview.report().comparison.changes, []);
    await sync.cancelSync(rereview);
    await sync.assertSyncReadable(f.root);
  });

  for (const boundary of ['preparation', 'candidate review', 'apply preflight']) {
    test('C-R01 rejects a changed absence proof at ' + boundary + ' without staging', {timeout: 60000}, async t => {
      const f = await deletionFixture(t);
      const priorState = await f.read(STATE);
      const snapshot = await f.read(SNAPSHOT);
      if (boundary === 'preparation') {
        f.denyAfterNextProof();
        await assert.rejects(sync.prepareSync(f.root, ctx), err('PREPARATION_CHANGED'));
      } else if (boundary === 'candidate review') {
        const prepared = await sync.prepareSync(f.root, ctx);
        f.deny();
        await assert.rejects(sync.validateSyncCandidate(prepared, inputFor(prepared)), err('PREPARATION_CHANGED'));
        await assert.rejects(sync.cancelSync(prepared), err('INVALID_CONTRACT'));
      } else {
        const {owner} = await fixtureCandidate(f, 'synced');
        f.deny();
        await assert.rejects(sync.applySync(owner), err('PREPARATION_CHANGED'));
        await assert.rejects(sync.applySync(owner), err('INVALID_CONTRACT'));
      }
      await f.assertSource('unresolved');
      assert.deepEqual(await f.read(STATE), priorState);
      assert.deepEqual(await f.read(SNAPSHOT), snapshot);
      for (const name of [LOCK, STAGE, RECOVERY, MOVED]) await f.absent(name);
      await sync.assertSyncReadable(f.root);
    });
  }

  for (const boundary of ['before main mutation', 'before snapshot', 'before terminal', 'final post-check']) {
    test('C-R01 refuses synced apply when absence becomes uncertain ' + boundary, {timeout: 60000}, async t => {
      const f = await deletionFixture(t);
      const {prepared, owner} = await fixtureCandidate(f, 'synced');
      const paths = prepared.report().originals.map(item => item.path);
      const originals = await Promise.all(paths.map(name => f.read(name)));
      const final = boundary === 'final post-check';
      let injected = false;
      if (boundary === 'before main mutation') {
        const rename = fs.rename;
        t.mock.method(fs, 'rename', async (from, to) => {
          await rename(from, to);
          if (to === f.at(STATE) && (await f.yaml(STATE)).phase === 'applying') {
            injected = true;
            f.deny();
          }
        });
      } else if (final) {
        const unlink = fs.unlink;
        t.mock.method(fs, 'unlink', async name => {
          await unlink(name);
          if (name === f.at(PLAN)) {
            injected = true;
            f.deny();
          }
        });
      } else {
        const link = fs.link;
        t.mock.method(fs, 'link', async (from, to) => {
          await link(from, to);
          if (to === f.at(boundary === 'before snapshot' ? MOVED : SNAPSHOT)) {
            injected = true;
            f.deny();
          }
        });
      }
      await assert.rejects(sync.applySync(owner), err('PREPARATION_CHANGED'));
      assert.ok(injected);
      await f.assertSource('unresolved');
      const marker = await f.yaml(STATE);
      assert.equal(marker.phase, final ? 'completed' : 'applying');
      assert.equal(marker.status, final ? 'synced' : 'pending');
      await assert.rejects(sync.assertSyncReadable(f.root), error => ['SYNC_LOCKED', 'RECOVERY_REQUIRED'].includes(error.code));
      if (boundary === 'before main mutation') assert.deepEqual(await Promise.all(paths.map(name => f.read(name))), originals);
      if (boundary === 'before snapshot') assert.deepEqual(await f.read(SNAPSHOT), originals[paths.indexOf(SNAPSHOT)]);
      const committedSnapshot = final ? await f.read(SNAPSHOT) : null;
      const result = await recover(f, final ? 'cleanup' : 'rollback');
      assert.equal(result.baselineAccepted, false);
      assert.equal(result.synced, false);
      if (final) {
        assert.deepEqual(await f.read(SNAPSHOT), committedSnapshot);
        assert.equal((await f.yaml(STATE)).outcome, 'committed');
        assert.equal((await f.yaml(STATE)).status, 'pending');
      } else {
        assert.deepEqual(await Promise.all(paths.map(name => f.read(name))), originals);
        assert.equal((await f.yaml(STATE)).outcome, 'rolled_back');
      }
      await f.assertSource('unresolved');
      await sync.assertSyncReadable(f.root);
    });
  }

  for (const boundary of ['stable', 'before mutation', 'final post-check']) {
    test('C-R01 recovery finish preserves its absence proof ' + boundary, {timeout: 60000}, async t => {
      const f = await deletionFixture(t);
      const original = await f.read(SNAPSHOT);
      await crash(t, f, 'snapshot', '', 'synced');
      const published = await f.read(SNAPSHOT);
      assert.notDeepEqual(original, published);
      if (boundary === 'stable') {
        const result = await recover(f, 'finish', ctx);
        assert.equal(result.baselineAccepted, true);
        assert.equal(result.synced, false);
        assert.equal((await f.yaml(STATE)).status, 'pending');
        assert.deepEqual(await f.read(SNAPSHOT), published);
        await f.assertSource('deleted');
        await sync.assertSyncReadable(f.root);
        return;
      }
      if (boundary === 'before mutation') f.denyAfterNextProof();
      else {
        const unlink = fs.unlink;
        t.mock.method(fs, 'unlink', async name => {
          await unlink(name);
          if (name === f.at(PLAN)) f.deny();
        });
      }
      const before = await Promise.all([LOCK, STATE, PLAN].map(name => f.read(name)));
      await assert.rejects(recover(f, 'finish', ctx), err('PREPARATION_CHANGED'));
      await f.assertSource('unresolved');
      await assert.rejects(sync.assertSyncReadable(f.root), err('RECOVERY_REQUIRED'));
      assert.deepEqual(await f.read(SNAPSHOT), published);
      if (boundary === 'before mutation') {
        assert.deepEqual(await Promise.all([LOCK, STATE, PLAN].map(name => f.read(name))), before);
        await f.absent(RECOVERY);
        assert.equal((await f.yaml(STATE)).phase, 'applying');
        assert.equal((await recover(f, 'rollback')).outcome, 'rolled_back');
        assert.deepEqual(await f.read(SNAPSHOT), original);
      } else {
        assert.equal((await f.yaml(STATE)).outcome, 'committed');
        assert.equal((await f.yaml(STATE)).status, 'pending');
        // Simulate offline operator resolution of the exact fixture recovery lease.
        const nativeStat = await fs.lstat(f.at(RECOVERY));
        assert.equal(nativeStat.nlink, 1);
        await fs.unlink(f.at(RECOVERY));
        assert.equal((await recover(f, 'cleanup')).baselineAccepted, false);
        assert.deepEqual(await f.read(SNAPSHOT), published);
      }
      await f.assertSource('unresolved');
      await sync.assertSyncReadable(f.root);
    });
  }
}

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const native = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const sync = require('../dist/sync');
const bootstrap = require('../dist/bootstrap');
const { loadKnowledgeRepository } = require('../dist/knowledge/repository');
const { serializeYaml, parseYaml } = require('../dist/infrastructure/yaml');
const { hashBytes } = require('../dist/infrastructure/hashing');
const { requirementFingerprint } = require('../dist/knowledge/lifecycle');
const { BOOTSTRAP_DIRECTORIES: directories } = require('../dist/sync/paths');

const lock = '.harness/sync-state.lock.yaml';
const recovery = '.harness/sync-state.recovery.lock.yaml';
const staging = '.harness/sync-staging';
const manifest = staging + '/recovery-plan.yaml';
const next = staging + '/state-next.yaml';
const state = '.harness/sync-state.yaml';
const snapshot = '.harness/source-snapshot.yaml';
const global = 'project-knowledge/global.yaml';
const settings = 'schema_version: 1\nsource: {include: ["**"]}\n';
const context = {project_id: 'transaction-fixture', branch: 'main'};
const err = code => ({code});
const plain = data => JSON.parse(JSON.stringify(data));
const record = name => parseYaml(native.readFileSync(path.join(__dirname, 'fixtures', 'valid', name + '.yaml'), 'utf8'));

function dto() {
  return {
    records: [{path: global, record: record('project')}],
    semanticGraph: {schema_version: 1, edges: []}, reviews: [], requirementApprovals: [],
  };
}

async function fixture(t, options = {}) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'ip12-b-'));
  t.after(() => fs.rm(base, {recursive: true, force: true}));
  const root = {canonical: await fs.realpath(await fs.mkdtemp(path.join(base, 'project-')))};
  const at = relative => path.join(root.canonical, relative);
  for (const dir of options.scaffold ? [...directories, staging] : options.harness ? ['.harness'] : []) {
    await fs.mkdir(at(dir));
  }
  await fs.writeFile(at('harness.yaml'), settings);
  const sources = options.sources ?? {'a.ts': 'export const a = 1;\n'};
  for (const [name, content] of Object.entries(sources)) await fs.writeFile(at(name), content);
  return {root, at, projectContext: options.context ?? context};
}

async function approved(fixture, customize = () => {}) {
  const preparation = await bootstrap.prepareBootstrap(fixture.root, fixture.projectContext);
  const input = dto();
  customize(input, preparation.report());
  const candidate = await bootstrap.validateBootstrapCandidate(preparation, input);
  const owner = bootstrap.authorizeBootstrapCandidate(candidate, {fingerprint: candidate.report().fingerprint, reason: 'Reviewed fixture.'});
  return {owner, candidate};
}

const bytesAt = (f, name) => fs.readFile(f.at(name));
const yamlAt = async (f, name) => parseYaml((await bytesAt(f, name)).toString('utf8'));
const absent = async (f, name) => assert.rejects(fs.lstat(f.at(name)), err('ENOENT'));
const decision = (inspection, action, projectContext) => ({
  fingerprint: inspection.report().fingerprint, action, reason: 'Reviewed exact local recovery facts.', confirmQuiescent: true,
  ...(projectContext ? {projectContext} : {}),
});

async function complete(f, action, context) {
  const inspection = await sync.inspectBootstrapRecovery(f.root);
  assert.ok(inspection.report().actions.includes(action), JSON.stringify(inspection.report()));
  return sync.recoverBootstrap(inspection, decision(inspection, action, context));
}

test('genuine apply creates a full repository and publishes byte-identical artifacts, snapshot last', async t => {
  const f = await fixture(t, {context: {...context, branch: null}, sources: {
    'a.ts': "import { x } from './b'; export const a=x;",
    'b.js': 'export const x=1; throw new Error("source must not execute");',
    'view.vue': '<template><p>Hello</p></template>',
    'app.cs': 'class App {}',
  }});
  const {owner, candidate} = await approved(f, (input, preparation) => {
    input.records.push({path: 'project-knowledge/features/fixture.yaml', record: record('feature')});
    const source = preparation.inventory.files.find(file => file.path === 'app.cs');
    input.reviews.push({path: source.path, hash: source.hash, review_levels: ['semantic'], reason: 'Separate review.'});
    input.semanticGraph.edges.push({from: record('feature').id, relation: 'IMPLEMENTED_AT', to: 'FILE:a.ts', origin: 'semantic_review', evidence: []});
    const draft = record('requirement');
    const proposed = {...draft, status: 'approved'};
    const change = {
      kind: 'approval', previous: requirementFingerprint(draft), proposed: requirementFingerprint(proposed),
      reason: 'Explicit review.',
    };
    // Lifecycle field names use the existing accepted requirement contract.
    input.records.push({path: 'project-knowledge/requirements/fixture.yaml', record: proposed});
    input.requirementApprovals.push({draft, decisions: [change]});
  });
  const expected = owner.plan().artifacts;
  const original = fs.link;
  const publications = [];
  t.mock.method(fs, 'link', async (source, target) => {
    if (source.includes(path.sep + 'new' + path.sep)) {
      const applying = await yamlAt(f, state);
      assert.equal(applying.phase, 'applying');
      assert.equal((await sync.inspectSyncState(f.root)).readable, false);
      assert.equal((await yamlAt(f, manifest)).entries.length, expected.length);
      publications.push(path.relative(f.root.canonical, target).split(path.sep).join('/'));
    }
    return original(source, target);
  });
  const result = await sync.applyBootstrap(owner);
  assert.equal(result.phase, 'completed');
  assert.equal(result.status, 'pending');
  assert.equal(result.baselineAccepted, true);
  assert.equal(result.synced, false);
  assert.equal(result.approval_fingerprint, candidate.report().fingerprint);
  assert.deepEqual(publications, [...expected.map(item => item.path).filter(name => name !== snapshot), snapshot]);
  for (const artifact of expected) {
    const actual = await bytesAt(f, artifact.path);
    assert.equal(actual.toString('utf8'), artifact.content);
    assert.equal(hashBytes(actual), artifact.sha256);
    assert.equal((await fs.stat(f.at(artifact.path))).nlink, 1);
  }
  for (const directory of directories) assert.ok((await fs.stat(f.at(directory))).isDirectory());
  const loaded = await loadKnowledgeRepository(f.root);
  assert.equal(loaded.status, 'loaded');
  assert.equal(loaded.index.all().length, 3);
  assert.equal((await yamlAt(f, snapshot)).project_context.branch, null);
  assert.equal((await yamlAt(f, '.harness/coverage.yaml')).baseline_state, 'context_mismatch');
  for (const name of [lock, staging, recovery, '.harness/index.yaml']) await absent(f, name);
  await sync.assertSyncReadable(f.root);
  await assert.rejects(sync.applyBootstrap(owner), err('INVALID_CONTRACT'));
  await assert.rejects(approved(f), err('BOOTSTRAP_INELIGIBLE'));
});

test('proof set admits fixed scaffold, preserves preexisting directories and unrelated bytes', async t => {
  const f = await fixture(t, {scaffold: true});
  await fs.writeFile(f.at('.harness/manifest.yaml'), 'manifest fixture');
  await fs.writeFile(f.at('.harness/semantic-contract.yaml'), 'contract fixture');
  const original = await fs.stat(f.at('project-knowledge/features'), {bigint: true});
  const {owner} = await approved(f);
  const source = await bytesAt(f, 'a.ts');
  const config = await bytesAt(f, 'harness.yaml');
  const result = await sync.applyBootstrap(owner);
  assert.equal(result.outcome, 'committed');
  assert.equal((await fs.stat(f.at('project-knowledge/features'), {bigint: true})).ino, original.ino);
  assert.deepEqual(await bytesAt(f, 'a.ts'), source);
  assert.deepEqual(await bytesAt(f, 'harness.yaml'), config);
  assert.equal((await bytesAt(f, '.harness/manifest.yaml')).toString(), 'manifest fixture');
  assert.equal((await bytesAt(f, '.harness/semantic-contract.yaml')).toString(), 'contract fixture');
  await sync.assertSyncReadable(f.root);
});

const childProgram = String.raw`
const fs = require('node:fs/promises');
const path = require('node:path');
const sync = require('./dist/sync');
const bootstrap = require('./dist/bootstrap');
const {parseYaml} = require('./dist/infrastructure/yaml');
const [canonical, checkpoint, action] = process.argv.slice(1);
const root = {canonical};
const context = {project_id:'transaction-fixture',branch:'main'};
const asRelative = name => path.relative(canonical, name).split(path.sep).join('/');
const lock = '.harness/sync-state.lock.yaml';
const state = '.harness/sync-state.yaml';
const staging = '.harness/sync-staging/';
const next = staging + 'state-next.yaml';
const plan = staging + 'recovery-plan.yaml';
const snapshot = '.harness/source-snapshot.yaml';
function crash() { process.exit(72); }
function install() {
  const {open, link, rename, unlink} = fs;
  fs.open = async (name, flags, ...rest) => {
    const handle = await open(name, flags, ...rest);
    if (flags !== 'wx') return handle;
    const relative = asRelative(name);
    if (checkpoint === 'lock-create' && relative === lock) crash();
    if (checkpoint === 'recovery-lease' && relative === '.harness/sync-state.recovery.lock.yaml') crash();
    if ((checkpoint === 'torn-manifest' && relative === plan) ||
        (checkpoint === 'torn-slot' && relative === staging + 'new/0000.bin')) {
      const write = handle.writeFile.bind(handle);
      handle.writeFile = async bytes => { await write(bytes.subarray(0, 7)); await handle.sync(); crash(); };
    }
    if ((checkpoint === 'lock-complete' && relative === lock) ||
        (checkpoint === 'manifest' && relative === plan) ||
        (checkpoint === 'partial-staging' && relative === staging + 'new/0001.bin')) {
      const close = handle.close.bind(handle);
      handle.close = async () => { await close(); crash(); };
    }
    return handle;
  };
  let published = 0;
  fs.link = async (source, target) => {
    await link(source, target);
    const from = asRelative(source);
    const to = asRelative(target);
    if (checkpoint === 'first-pair' && from === next && to === state) crash();
    if (from.startsWith(staging + 'new/')) {
      published++;
      if (checkpoint === 'first-artifact' && published === 1 ||
          checkpoint === 'several-artifacts' && published === 3 ||
          (checkpoint === 'snapshot' || checkpoint === 'graph-snapshot') && to === snapshot) crash();
    }
  };
  fs.rename = async (source, target) => {
    await rename(source, target);
    if (asRelative(source) === next && asRelative(target) === state) {
      const data = parseYaml(await fs.readFile(target,'utf8'));
      if (checkpoint === data.phase || checkpoint === 'rolled-back' && data.outcome === 'rolled_back') crash();
    }
  };
  fs.unlink = async name => {
    await unlink(name);
    const relative = asRelative(name);
    if (checkpoint === 'prepared' && relative === next ||
        checkpoint === 'slot-cleanup' && relative === staging + 'new/0001.bin' ||
        checkpoint === 'manifest-cleanup' && relative === plan ||
        checkpoint === 'rollback-first' && relative === snapshot ||
        checkpoint === 'rollback-manifest' && relative === plan) crash();
  };
}
async function prepare() {
  const preparation = await bootstrap.prepareBootstrap(root, context);
  const record = parseYaml(await fs.readFile('tests/fixtures/valid/project.yaml','utf8'));
  const input = {
    records: [{path:'project-knowledge/global.yaml', record}],
    semanticGraph:{schema_version:1,edges:[]},reviews:[],requirementApprovals:[],
  };
  if (checkpoint === 'graph-snapshot') {
    const feature = parseYaml(await fs.readFile('tests/fixtures/valid/feature.yaml','utf8'));
    input.records.push({path:'project-knowledge/features/fixture.yaml', record:feature});
    for (const [relation, to] of [['IMPLEMENTED_AT', 'SYM:a.ts#work'], ['TESTED_BY', 'TEST:a.ts#works']]) {
      input.semanticGraph.edges.push({from:feature.id, relation, to, origin:'semantic_review', evidence:[]});
    }
  }
  const candidate = await bootstrap.validateBootstrapCandidate(preparation, input);
  return bootstrap.authorizeBootstrapCandidate(candidate, {fingerprint:candidate.report().fingerprint,reason:'Child fixture review.'});
}
(async () => {
  const owner = action ? await sync.inspectBootstrapRecovery(root) : await prepare();
  process.on('message', async () => {
    install();
    try {
      const result = action ? await sync.recoverBootstrap(owner, {
        fingerprint:owner.report().fingerprint, action, confirmQuiescent:true, reason:'Child recovery fixture.',
      }) : await sync.applyBootstrap(owner);
      process.send({ok:true,outcome:result.outcome});
    } catch (error) { process.send({ok:false,code:error.code}); }
    process.disconnect();
  });
  process.send('ready');
})().catch(error => { process.send({startup:error.code, message:error.message}); process.disconnect(); });
`;

function runChild(t, f, checkpoint = '', action = '') {
  const proc = spawn(process.execPath, ['-e', childProgram, f.root.canonical, checkpoint, action],
    {stdio: ['ignore', 'ignore', 'inherit', 'ipc']});
  t.after(() => { if (proc.exitCode === null && proc.signalCode === null) proc.kill(); });
  return proc;
}

async function crashAt(t, f, checkpoint, action) {
  const proc = runChild(t, f, checkpoint, action);
  const [ready] = await once(proc, 'message');
  assert.equal(ready, 'ready');
  const outcome = once(proc, 'exit');
  const messages = [];
  proc.on('message', message => messages.push(message));
  proc.send('go');
  assert.deepEqual(await outcome, [72, null], JSON.stringify(messages));
}

for (const [checkpoint, action, phase, published] of [
  ['lock-create', 'cleanup', null, 0],
  ['lock-complete', 'cleanup', null, 0],
  ['manifest', 'rollback', null, 0],
  ['partial-staging', 'rollback', null, 0],
  ['first-pair', 'rollback', 'prepared', 0],
  ['prepared', 'rollback', 'prepared', 0],
  ['applying', 'rollback', 'applying', 0],
  ['first-artifact', 'rollback', 'applying', 1],
  ['several-artifacts', 'rollback', 'applying', 3],
  ['snapshot', 'finish', 'applying', 6],
  ['completed', 'cleanup', 'completed', 6],
  ['slot-cleanup', 'cleanup', 'completed', 4],
  ['manifest-cleanup', 'cleanup', 'completed', 0],
]) {
  test('real process crash at ' + checkpoint + ' supports ' + action, {timeout: 30000}, async t => {
    const f = await fixture(t);
    await crashAt(t, f, checkpoint);
    await assert.rejects(sync.assertSyncReadable(f.root), error => ['SYNC_LOCKED', 'RECOVERY_REQUIRED'].includes(error.code));
    const original = await bytesAt(f, lock);
    const before = await sync.inspectBootstrapRecovery(f.root);
    const readOnly = before.report();
    assert.equal(readOnly.state?.phase ?? null, phase, JSON.stringify(readOnly));
    assert.equal(readOnly.counts.published, published);
    assert.equal((await sync.inspectBootstrapRecovery(f.root)).report().fingerprint, readOnly.fingerprint);
    assert.deepEqual(await bytesAt(f, lock), original);
    assert.ok(readOnly.actions.includes(action), JSON.stringify(readOnly));
    assert.ok(!JSON.stringify(readOnly).includes(f.root.canonical));
    const choice = decision(before, action, action === 'finish' ? context : undefined);
    const result = await sync.recoverBootstrap(before, choice);
    assert.equal(result.baselineAccepted, action === 'finish');
    assert.equal(result.synced, false);
    assert.equal(result.outcome, action === 'rollback' ? 'rolled_back' : action === 'finish' ? 'committed' : 'cleanup_only');
    await assert.rejects(sync.recoverBootstrap(before, choice), err('INVALID_CONTRACT'));
    for (const name of [lock, staging, recovery]) await absent(f, name);
    await sync.assertSyncReadable(f.root);
    if (action === 'finish' || phase === 'completed') {
      assert.equal((await yamlAt(f, state)).outcome, 'committed');
      assert.equal((await loadKnowledgeRepository(f.root)).status, 'loaded');
    } else {
      await absent(f, snapshot);
      await absent(f, global);
      await absent(f, state);
      await approved(f);
    }
  });
}

for (const [checkpoint, file] of [['torn-manifest', manifest], ['torn-slot', staging + '/new/0000.bin']]) {
  test('real process crash at ' + checkpoint + ' preserves unprovable bytes', {timeout: 30000}, async t => {
    const f = await fixture(t);
    await crashAt(t, f, checkpoint);
    const bytes = await bytesAt(f, file);
    assert.equal(bytes.length, 7);
    const inspection = await sync.inspectBootstrapRecovery(f.root);
    assert.equal(inspection.report().status, 'blocked');
    await assert.rejects(sync.recoverBootstrap(inspection, decision(inspection, 'cleanup')), err('INVALID_CONTRACT'));
    assert.deepEqual(await bytesAt(f, file), bytes);
    await absent(f, snapshot);
  });
}

for (const [checkpoint, statePhase] of [['recovery-lease', 'applying'], ['rollback-first', 'applying'],
  ['rolled-back', 'completed'], ['rollback-manifest', 'completed']]) {
  test('interrupted ' + checkpoint + ' blocks until explicit offline recovery lease resolution', {timeout: 30000}, async t => {
    const f = await fixture(t, {harness: true});
    await crashAt(t, f, 'snapshot');
    const unchanged = await bytesAt(f, global);
    await crashAt(t, f, checkpoint, 'rollback');
    const inspected = await sync.inspectBootstrapRecovery(f.root);
    assert.equal(inspected.report().status, 'blocked');
    await assert.rejects(sync.assertSyncReadable(f.root), err('RECOVERY_REQUIRED'));
    assert.equal((await yamlAt(f, state)).phase, statePhase);
    if (checkpoint === 'rollback-first') {
      await absent(f, snapshot);
      assert.deepEqual(await bytesAt(f, global), unchanged);
    }
    // Fixture owns the crashed writer and verifies the exact abandoned recovery lease before offline removal.
    const staleLease = await fs.lstat(f.at(recovery), {bigint: true});
    assert.equal(staleLease.nlink, 1n);
    await fs.unlink(f.at(recovery));
    if (statePhase === 'completed') {
      const result = await complete(f, 'cleanup');
      assert.equal(result.outcome, 'rolled_back');
    } else {
      const result = await complete(f, 'rollback');
      assert.equal(result.outcome, 'rolled_back');
    }
    await absent(f, state);
    await absent(f, snapshot);
    await absent(f, lock);
    await approved(f);
  });
}

test('genuine owners are authenticated before properties or I/O, and act once', async t => {
  const f = await fixture(t);
  const {owner, candidate} = await approved(f);
  const revoked = Proxy.revocable(owner, {});
  revoked.revoke();
  let properties = 0;
  const getter = () => { properties++; throw Error('private getter'); };
  const open = t.mock.method(fs, 'open');
  const lookup = t.mock.method(fs, 'lstat');
  for (const fake of [null, candidate, owner.plan(), {...owner}, {get plan() { return getter(); }},
    new Proxy(owner, {get: getter}), revoked.proxy]) {
    await assert.rejects(sync.applyBootstrap(fake), err('INVALID_CONTRACT'));
  }
  const entry = require.resolve('../dist/bootstrap');
  const firstModule = require.cache[entry];
  try {
    delete require.cache[entry];
    const independent = require(entry);
    const observed = await independent.prepareBootstrap(f.root, context);
    const minted = await independent.validateBootstrapCandidate(observed, dto());
    const foreign = independent.authorizeBootstrapCandidate(minted, {fingerprint: minted.report().fingerprint, reason: 'Separate domain.'});
    const count = lookup.mock.callCount();
    await assert.rejects(sync.applyBootstrap(foreign), err('INVALID_CONTRACT'));
    assert.equal(lookup.mock.callCount(), count);
  } finally { require.cache[entry] = firstModule; }
  assert.equal(properties, 0);
  assert.ok(open.mock.callCount() > 0);
  const detached = owner.plan();
  detached.artifacts[0].content = 'tampered report';
  const first = sync.applyBootstrap(owner);
  await assert.rejects(sync.applyBootstrap(owner), err('INVALID_CONTRACT'));
  await first;
  assert.notEqual((await bytesAt(f, detached.artifacts[0].path)).toString(), 'tampered report');
});

for (const race of ['apply', 'recover']) {
  test('two real processes contend for one ' + race + ' lease', {timeout: 30000}, async t => {
    const f = await fixture(t, {harness: true});
    if (race === 'recover') await crashAt(t, f, 'first-artifact');
    const processes = [runChild(t, f, '', race === 'recover' ? 'rollback' : ''), runChild(t, f, '', race === 'recover' ? 'rollback' : '')];
    const ready = await Promise.all(processes.map(async proc => (await once(proc, 'message'))[0]));
    assert.deepEqual(ready, ['ready', 'ready']);
    const returned = processes.map(async proc => (await once(proc, 'message'))[0]);
    const exited = processes.map(proc => once(proc, 'exit'));
    for (const proc of processes) proc.send('go');
    const outcomes = await Promise.all(returned);
    assert.equal(outcomes.filter(result => result.ok).length, 1, JSON.stringify(outcomes));
    assert.ok(outcomes.some(result => ['RECOVERY_REQUIRED', 'SYNC_LOCKED'].includes(result.code)), JSON.stringify(outcomes));
    assert.deepEqual(await Promise.all(exited), [[0, null], [0, null]]);
    await sync.assertSyncReadable(f.root);
    if (race === 'recover') await absent(f, state);
    else assert.equal((await yamlAt(f, state)).outcome, 'committed');
  });
}

test('recovery requires a genuine inspection, exact decision and inactive local owner', async t => {
  const f = await fixture(t);
  const live = await sync.acquireSyncLock(f.root);
  const inspection = await sync.inspectBootstrapRecovery(f.root);
  const choice = decision(inspection, 'cleanup');
  const methods = ['open', 'lstat', 'unlink'].map(method => t.mock.method(fs, method));
  let calls = 0;
  const getter = () => { calls++; throw Error('private'); };
  const revoked = Proxy.revocable(inspection, {});
  revoked.revoke();
  for (const fake of [inspection.report(), {...inspection}, new Proxy(inspection, {get: getter}), revoked.proxy]) {
    await assert.rejects(sync.recoverBootstrap(fake, choice), err('INVALID_CONTRACT'));
  }
  for (const bad of [null, {...choice, confirmQuiescent: false}, {...choice, action: 'force'}, {...choice, reason: ' '},
    {...choice, fingerprint: 'sha256:' + '0'.repeat(64)}, {...choice, projectContext: context},
    {...choice, get reason() { return getter(); }}, new Proxy(choice, {ownKeys: getter}),
    {...choice, reason: 'é'.repeat(2049)}, {...choice, extra: true}, {...choice, reason: '\ud800'}]) {
    await assert.rejects(sync.recoverBootstrap(inspection, bad), code => ['INVALID_CONTRACT', 'SYNC_LIMIT'].includes(code.code));
  }
  const descriptor = Object.getOwnPropertyDescriptor(Object.prototype, 'value');
  let pending;
  try {
    Object.defineProperty(Object.prototype, 'value', {__proto__: null, configurable: true, get: getter});
    pending = sync.recoverBootstrap(inspection, choice);
  } finally {
    if (descriptor) Object.defineProperty(Object.prototype, 'value', descriptor);
    else Reflect.deleteProperty(Object.prototype, 'value');
  }
  await assert.rejects(pending, err('INVALID_CONTRACT'));
  await assert.rejects(sync.recoverBootstrap(inspection, choice), err('SYNC_LOCKED'));
  assert.equal(calls, 0);
  for (const mock of methods) assert.equal(mock.mock.callCount(), 0);
  await sync.releaseSyncLock(live);
});

for (const drift of ['source', 'config', 'empty framework replacement', 'unexpected framework child', 'Knowledge', 'identity precision']) {
  test('apply refuses ' + drift + ' drift before staging', async t => {
    const f = await fixture(t, {harness: true});
    let replaced = false;
    if (drift === 'identity precision') {
      const stat = fs.lstat;
      const rounded = 1n << 54n;
      t.mock.method(fs, 'lstat', async (name, options) => {
        const current = await stat(name, options);
        if (name === f.root.canonical) current.ino = options?.bigint ? rounded + BigInt(replaced) : Number(rounded);
        return current;
      });
    }
    const {owner} = await approved(f);
    if (drift === 'source') await fs.writeFile(f.at('a.ts'), 'export const a = 2;');
    if (drift === 'config') await fs.appendFile(f.at('harness.yaml'), '# changed exact bytes\n');
    if (drift === 'empty framework replacement') {
      await fs.rename(f.at('.harness'), f.at('original'));
      await fs.mkdir(f.at('.harness'));
    }
    if (drift === 'unexpected framework child') await fs.writeFile(f.at('.harness/unrelated'), 'external addition');
    if (drift === 'Knowledge') {
      await fs.mkdir(f.at('project-knowledge'));
      await fs.writeFile(f.at(global), 'external record');
    }
    replaced = true;
    await assert.rejects(sync.applyBootstrap(owner), error => ['PREPARATION_CHANGED', 'RECOVERY_REQUIRED'].includes(error.code));
    for (const name of [staging, snapshot, state, lock]) await absent(f, name);
    await assert.rejects(sync.applyBootstrap(owner), err('INVALID_CONTRACT'));
  });
}

for (const phase of ['before snapshot', 'after snapshot']) {
  test('source/config drift ' + phase + ' blocks commitment and rollback preserves the edit', async t => {
    const f = await fixture(t);
    const {owner} = await approved(f);
    const link = fs.link;
    let injected = false;
    const edit = phase === 'before snapshot' ? 'a.ts' : 'harness.yaml';
    const changed = phase === 'before snapshot' ? 'export const changed = true;' : settings + '# edited\n';
    const instrument = t.mock.method(fs, 'link', async (source, target) => {
      await link(source, target);
      if (target === f.at(phase === 'before snapshot' ? global : snapshot)) {
        await fs.writeFile(f.at(edit), changed);
        injected = true;
      }
    });
    await assert.rejects(sync.applyBootstrap(owner), err('PREPARATION_CHANGED'));
    instrument.mock.restore();
    assert.ok(injected);
    assert.equal((await yamlAt(f, state)).phase, 'applying');
    if (phase === 'before snapshot') await absent(f, snapshot);
    const result = await complete(f, 'rollback');
    assert.equal(result.outcome, 'rolled_back');
    assert.equal(await fs.readFile(f.at(edit), 'utf8'), changed);
    await absent(f, snapshot);
  });
}

test('finish refuses changed context and stale config, leaving a fresh rollback decision possible', {timeout: 30000}, async t => {
  const f = await fixture(t);
  await crashAt(t, f, 'snapshot');
  const first = await sync.inspectBootstrapRecovery(f.root);
  await assert.rejects(sync.recoverBootstrap(first, decision(first, 'finish', {...context, branch: 'other'})), err('INVALID_CONTRACT'));
  await fs.appendFile(f.at('harness.yaml'), '# changed config\n');
  const current = await sync.inspectBootstrapRecovery(f.root);
  await assert.rejects(sync.recoverBootstrap(current, decision(current, 'finish', context)), err('PREPARATION_CHANGED'));
  await absent(f, recovery);
  assert.equal((await yamlAt(f, state)).phase, 'applying');
  const result = await complete(f, 'rollback');
  assert.equal(result.baselineAccepted, false);
  assert.match((await bytesAt(f, 'harness.yaml')).toString(), /changed config/);
});

test('terminal cleanup preserves stale committed state without a current acceptance claim', {timeout: 30000}, async t => {
  const f = await fixture(t);
  await crashAt(t, f, 'completed');
  const oldSnapshot = await bytesAt(f, snapshot);
  await fs.appendFile(f.at('a.ts'), '// external change\n');
  const report = await complete(f, 'cleanup');
  assert.equal(report.outcome, 'cleanup_only');
  assert.equal(report.baselineAccepted, false);
  assert.deepEqual(await bytesAt(f, snapshot), oldSnapshot);
  assert.equal((await yamlAt(f, state)).status, 'pending');
});

test('no-clobber link preserves external byte-identical creation at the actual syscall boundary', async t => {
  const f = await fixture(t);
  const {owner} = await approved(f);
  const link = fs.link;
  let injected = false;
  const open = t.mock.method(fs, 'link', async (source, target) => {
    if (target === f.at(global)) {
      await fs.writeFile(target, await fs.readFile(source), {flag: 'wx'});
      injected = true;
    }
    await link(source, target);
  });
  await assert.rejects(sync.applyBootstrap(owner), err('RECOVERY_REQUIRED'));
  open.mock.restore();
  assert.ok(injected);
  const observed = await sync.inspectBootstrapRecovery(f.root);
  assert.equal(observed.report().status, 'blocked');
  const item = owner.plan().artifacts.find(item => item.path === global);
  assert.equal(hashBytes(await bytesAt(f, global)), item.sha256);
  assert.equal((await fs.lstat(f.at(global))).nlink, 1);
  await absent(f, snapshot);
});

for (const conflict of ['third hardlink', 'different inode', 'edited alias', 'unexpected temp', 'wrong plan hash', 'missing original lock']) {
  test('recovery preserves ' + conflict + ' without guessing rollback', {timeout: 30000}, async t => {
    const f = await fixture(t);
    await crashAt(t, f, 'snapshot');
    const bytes = await bytesAt(f, global);
    if (conflict === 'third hardlink') await fs.link(f.at(global), f.at('third-link'));
    if (conflict === 'different inode') {
      await fs.unlink(f.at(global));
      await fs.writeFile(f.at(global), bytes);
    }
    if (conflict === 'edited alias') await fs.appendFile(f.at(global), '# external change');
    if (conflict === 'unexpected temp') await fs.writeFile(f.at(next), 'partial unsafe bytes');
    if (conflict === 'wrong plan hash') await fs.appendFile(f.at(manifest), '# formatting edit');
    if (conflict === 'missing original lock') await fs.unlink(f.at(lock));
    const observed = await sync.inspectBootstrapRecovery(f.root);
    assert.equal(observed.report().status, 'blocked');
    const unpublished = await bytesAt(f, global);
    await assert.rejects(sync.recoverBootstrap(observed, decision(observed, 'rollback')), err('INVALID_CONTRACT'));
    assert.deepEqual(await bytesAt(f, global), unpublished);
    assert.ok(await bytesAt(f, snapshot));
    await absent(f, recovery);
  });
}

test('approved recovery rechecks facts changed after inspection, before acquiring the recovery lease', {timeout: 30000}, async t => {
  const f = await fixture(t);
  await crashAt(t, f, 'snapshot');
  const inspected = await sync.inspectBootstrapRecovery(f.root);
  await fs.appendFile(f.at(global), '# after inspection');
  const bytes = await bytesAt(f, global);
  await assert.rejects(sync.recoverBootstrap(inspected, decision(inspected, 'rollback')), err('RECOVERY_REQUIRED'));
  await absent(f, recovery);
  assert.deepEqual(await bytesAt(f, global), bytes);
});

for (const [failure, method, relative, phase, action] of [
  ['staging mkdir', 'mkdir', staging, null, 'cleanup'],
  ['slot directory mkdir', 'mkdir', staging + '/new', null, 'rollback'],
  ['exclusive manifest create', 'open', manifest, null, 'cleanup'],
  ['first state no-clobber capability', 'link', state, null, 'rollback'],
  ['first artifact', 'link', '.harness/coverage.yaml', 'applying', 'rollback'],
  ['middle artifact', 'link', '.harness/source-inventory.yaml', 'applying', 'rollback'],
  ['snapshot artifact', 'link', snapshot, 'applying', 'rollback'],
  ['slot cleanup', 'unlink', staging + '/new/0001.bin', 'completed', 'cleanup'],
  ['manifest cleanup', 'unlink', manifest, 'completed', 'cleanup'],
  ['staging cleanup', 'rmdir', staging, 'completed', 'cleanup'],
  ['exclusive lock release', 'unlink', lock, 'completed', 'cleanup'],
]) {
  test('injected ' + failure + ' failure preserves a recognizable boundary', {timeout: 30000}, async t => {
    const f = await fixture(t);
    const {owner} = await approved(f);
    const operation = fs[method];
    let injected = false;
    const probe = t.mock.method(fs, method, async (...args) => {
      if ((method === 'link' ? args[1] : args[0]) === f.at(relative) &&
          (method !== 'open' || args[1] === 'wx')) {
        injected = true;
        throw Object.assign(Error('private \\system\\ path'), {code: method === 'link' ? 'EXDEV' : 'EIO'});
      }
      return operation(...args);
    });
    await assert.rejects(sync.applyBootstrap(owner), {code: 'RECOVERY_REQUIRED', message: /Sync metadata/});
    probe.mock.restore();
    assert.ok(injected);
    if (phase) assert.equal((await yamlAt(f, state)).phase, phase);
    else {
      await absent(f, state);
      await absent(f, 'project-knowledge');
    }
    if (phase !== 'completed') await absent(f, snapshot);
    const report = await complete(f, action);
    assert.equal(report.baselineAccepted, false);
    await sync.assertSyncReadable(f.root);
    assert.equal((await bytesAt(f, 'harness.yaml')).toString(), settings);
  });
}

for (const [failure, method, relative] of [
  ['partial write', 'writeFile', manifest],
  ['flush', 'sync', manifest],
  ['close', 'close', manifest],
  ['slot verification', 'read', staging + '/new/0000.bin'],
]) {
  test('injected ' + failure + ' failure cannot admit a final write', async t => {
    const f = await fixture(t);
    const {owner} = await approved(f);
    const open = fs.open;
    let injected = false;
    const setup = t.mock.method(fs, 'open', async (name, flags, ...args) => {
      const handle = await open(name, flags, ...args);
      if (!injected && name === f.at(relative) && (method === 'read' ? typeof flags === 'number' : flags === 'wx')) {
        const methodCall = handle[method].bind(handle);
        handle[method] = async (...args) => {
          if (method === 'writeFile') await methodCall(args[0].subarray(0, 7));
          if (method === 'close') await methodCall(...args);
          injected = true;
          throw Error('private injected failure');
        };
      }
      return handle;
    });
    await assert.rejects(sync.applyBootstrap(owner), err('RECOVERY_REQUIRED'));
    setup.mock.restore();
    assert.equal(injected, true);
    await absent(f, state);
    await absent(f, 'project-knowledge');
    assert.ok(await bytesAt(f, lock));
    const metadata = (await sync.inspectBootstrapRecovery(f.root)).report();
    assert.equal(metadata.status, method === 'writeFile' ? 'blocked' : 'nonterminal');
  });
}

for (const phase of ['applying', 'completed']) {
  test('state rename failure preserves distinct, legal next marker for ' + phase, {timeout: 30000}, async t => {
    const f = await fixture(t);
    const {owner} = await approved(f);
    const rename = fs.rename;
    let injected = false;
    const probe = t.mock.method(fs, 'rename', async (source, target) => {
      if (target === f.at(state) && (await yamlAt(f, next)).phase === phase) {
        injected = true;
        throw Error('private failure');
      }
      return rename(source, target);
    });
    await assert.rejects(sync.applyBootstrap(owner), err('RECOVERY_REQUIRED'));
    probe.mock.restore();
    assert.ok(injected);
    assert.equal((await yamlAt(f, state)).phase, phase === 'applying' ? 'prepared' : 'applying');
    assert.equal((await yamlAt(f, next)).phase, phase);
    if (phase === 'applying') await absent(f, 'project-knowledge');
    const recovered = await complete(f, phase === 'applying' ? 'rollback' : 'finish', phase === 'completed' ? context : undefined);
    assert.equal(recovered.baselineAccepted, phase === 'completed');
    await absent(f, next);
  });
}

test('B rejects genuine oversized paths before lock, and full scaffold changes the plan node ceiling', async t => {
  const f = await fixture(t);
  const feature = record('feature');
  const {owner} = await approved(f, input => {
    input.records.push({path: 'project-knowledge/features/' + 'a'.repeat(4100) + '.yaml', record: feature});
  });
  const open = t.mock.method(fs, 'open');
  await assert.rejects(sync.applyBootstrap(owner), err('SYNC_LIMIT'));
  assert.equal(open.mock.callCount(), 0);
  open.mock.restore();
  await absent(f, '.harness');
  await crashAt(t, f, 'manifest');
  const plan = plain(await yamlAt(f, manifest));
  assert.deepEqual(plan.directories.map(item => item.path), [...directories]);
  function sized(total) {
    const value = structuredClone(plan);
    const end = value.entries.pop();
    for (let i = value.entries.length + 1; i < total; i++) {
      value.entries.push({path: 'project-knowledge/features/' + i + '.yaml', before: null, after: {...end.after}});
    }
    value.entries.sort((a, b) => a.path < b.path ? -1 : 1);
    value.entries.push(end);
    return value;
  }
  assert.equal(sync.validateRecoveryPlan(sized(898)).entries.length, 898);
  assert.throws(() => sync.validateRecoveryPlan(sized(899)), err('SYNC_LIMIT'));
  const missingParent = structuredClone(plan);
  missingParent.directories = missingParent.directories.filter(item => item.path !== 'project-knowledge/database');
  assert.throws(() => sync.validateRecoveryPlan(missingParent), err('INVALID_CONTRACT'));
  const arbitrary = structuredClone(plan);
  arbitrary.directories.push({path: 'project-knowledge/other', before_identity: null});
  arbitrary.directories.sort((a, b) => a.path < b.path ? -1 : 1);
  assert.throws(() => sync.validateRecoveryPlan(arbitrary), err('INVALID_CONTRACT'));
});

test('transaction budget has inclusive limits without allocating or reading claimed bytes', () => {
  const {TransactionBudget} = require('../dist/sync/transaction-fs');
  const budget = new TransactionBudget();
  for (let i = 0; i < 250000; i++) budget.visit();
  assert.throws(() => budget.visit(), {code: 'SYNC_LIMIT', message: /directory visits/});
  for (let i = 0; i < 500000; i++) budget.action();
  assert.throws(() => budget.action(), {code: 'SYNC_LIMIT', message: /filesystem actions/});
  budget.read(256 * 1024 * 1024);
  assert.throws(() => budget.read(1), {code: 'SYNC_LIMIT', message: /read bytes/});
});

test('recovery of sync mode and plan/state ID disagreement remain blocked', {timeout: 30000}, async t => {
  const f = await fixture(t);
  await crashAt(t, f, 'applying');
  const original = await bytesAt(f, manifest);
  const originalState = await yamlAt(f, state);
  const raw = Buffer.from(serializeYaml({...parseYaml(original.toString()), mode: 'sync'}));
  await fs.writeFile(f.at(manifest), raw);
  await fs.writeFile(f.at(state), serializeYaml({...originalState, plan_hash: hashBytes(raw)}));
  assert.equal((await sync.inspectBootstrapRecovery(f.root)).report().status, 'blocked');
  await fs.writeFile(f.at(manifest), original);
  await fs.writeFile(f.at(state), serializeYaml({...originalState, transaction_id: 'fa'.repeat(16)}));
  assert.equal((await sync.inspectBootstrapRecovery(f.root)).report().status, 'blocked');
  await absent(f, 'project-knowledge');
});

test('partial discovery remains partial through publication', async t => {
  const f = await fixture(t);
  await fs.mkdir(f.at('gap'));
  await fs.writeFile(f.at('gap/hidden.ts'), 'export const inGap = 1;');
  const enumerate = fs.readdir;
  let gaps = 0;
  t.mock.method(fs, 'readdir', async (name, ...args) => {
    if (name === f.at('gap')) {
      gaps++;
      throw Object.assign(Error('fixture denied'), {code: 'EACCES'});
    }
    return enumerate(name, ...args);
  });
  const {owner, candidate} = await approved(f);
  assert.equal(candidate.report().currentCoverage.discovery_complete, false);
  const result = await sync.applyBootstrap(owner);
  assert.equal(result.status, 'pending');
  assert.equal(result.synced, false);
  assert.ok(gaps >= 6);
  const coverage = await yamlAt(f, '.harness/coverage.yaml');
  assert.equal(coverage.metrics.discovery.denominator, null);
  assert.equal(coverage.metrics.semantic.denominator, null);
});

test('recovery guarded open never reads replacement slot contents', {timeout: 30000}, async t => {
  const f = await fixture(t);
  await crashAt(t, f, 'prepared');
  const original = fs.open;
  let replaced = false;
  let reads = 0;
  const slot = staging + '/new/0000.bin';
  t.mock.method(fs, 'open', async (name, ...args) => {
    if (name !== f.at(slot) || replaced) return original(name, ...args);
    await fs.rename(f.at(slot), f.at('displaced-slot'));
    await fs.writeFile(f.at(slot), 'private replacement bytes');
    replaced = true;
    const handle = await original(name, ...args);
    const read = handle.read.bind(handle);
    handle.read = (...args) => { reads++; return read(...args); };
    return handle;
  });
  const inspection = await sync.inspectBootstrapRecovery(f.root);
  assert.equal(inspection.report().status, 'blocked');
  assert.ok(replaced);
  assert.equal(reads, 0);
  assert.equal((await bytesAt(f, slot)).toString(), 'private replacement bytes');
  await absent(f, global);
});

test('unexpected junction in staging is blocked without touching its external directory', {timeout: 30000}, async t => {
  const f = await fixture(t);
  await crashAt(t, f, 'prepared');
  const original = f.at(staging + '/new');
  const external = f.at('external-slots');
  await fs.rename(original, external);
  try { await fs.symlink(external, original, process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) {
    if (['ENOSYS', 'ENOTSUP', 'EPERM', 'EACCES'].includes(error.code)) return t.skip('Directory links unavailable: ' + error.code);
    throw error;
  }
  const inspection = await sync.inspectBootstrapRecovery(f.root);
  assert.equal(inspection.report().status, 'blocked');
  assert.equal((await fs.readdir(external)).length, 6);
  await absent(f, global);
});

test('bounded recovery discovery rejects folded collisions, unsafe byte names and oversized directories', async t => {
  const f = await fixture(t);
  const abandoned = await sync.acquireSyncLock(f.root);
  const original = fs.opendir;
  for (const [label, expected, limit] of [
    ['collision', 'RECOVERY_REQUIRED', 2],
    ['encoding', 'RECOVERY_REQUIRED', 1],
    ['volume', 'SYNC_LIMIT', 2001],
  ]) {
    let visited = 0;
    const enumeration = t.mock.method(fs, 'opendir', async (name, ...args) => {
      if (name !== f.at('.harness')) return original(name, ...args);
      return {
        async read() {
          visited++;
          if (label === 'encoding') return {name: Buffer.from([0xff])};
          if (label === 'collision') return {name: Buffer.from(visited === 1 ? 'state' : 'STATE')};
          return {name: Buffer.from('entry-' + visited)};
        },
        async close() {},
      };
    });
    const opened = t.mock.method(fs, 'open');
    try {
      const observed = (await sync.inspectBootstrapRecovery(f.root)).report();
      assert.equal(observed.status, 'blocked');
      assert.equal(observed.diagnostics[0].code, expected);
      assert.equal(opened.mock.callCount(), 0);
      assert.equal(visited, limit);
    } finally {
      enumeration.mock.restore();
      opened.mock.restore();
    }
  }
  await sync.releaseSyncLock(abandoned);
});

test('recovery distinguishes inaccessible metadata from confirmed absence', async t => {
  const f = await fixture(t);
  const abandoned = await sync.acquireSyncLock(f.root);
  const original = fs.lstat;
  let blocked = 0;
  const lookup = t.mock.method(fs, 'lstat', async (name, ...args) => {
    if (name === f.at(state)) {
      blocked++;
      throw Object.assign(Error('protected path'), {code: 'EACCES'});
    }
    return original(name, ...args);
  });
  const open = t.mock.method(fs, 'open');
  const report = (await sync.inspectBootstrapRecovery(f.root)).report();
  assert.equal(report.status, 'blocked');
  assert.equal(report.diagnostics[0].code, 'RECOVERY_REQUIRED');
  assert.equal(open.mock.callCount(), 0);
  assert.ok(blocked);
  lookup.mock.restore();
  open.mock.restore();
  await sync.releaseSyncLock(abandoned);
});

test('recovery rejects a POSIX FIFO before opening it',
  {skip: process.platform === 'win32' ? 'Windows has no POSIX FIFO fixture' : false}, async t => {
    const f = await fixture(t, {harness: true});
    const result = spawnSync('mkfifo', [f.at(state)], {timeout: 2000});
    if (result.error?.code === 'ENOENT') return t.skip('mkfifo is unavailable');
    assert.equal(result.status, 0, String(result.stderr));
    const open = t.mock.method(fs, 'open', () => { throw Error('unexpected content open'); });
    assert.equal((await sync.inspectBootstrapRecovery(f.root)).report().status, 'blocked');
    assert.equal(open.mock.callCount(), 0);
  });

const structuralPath = '.harness/source-graph.yaml';
const semanticPath = 'project-knowledge/graph/relationships.yaml';
const graphSources = {
  'a.ts': "import test from 'node:test'; export function work() {} test('works', () => {});",
  'b.ts': 'export const other = 1;',
};

async function rewritePublishedGraph(f, artifactPath, edit) {
  const original = await bytesAt(f, manifest);
  const comment = '# bootstrap-created-harness\n';
  assert.ok(original.toString().startsWith(comment));
  const plan = await yamlAt(f, manifest);
  const index = plan.entries.findIndex(entry => entry.path === artifactPath);
  assert.ok(index >= 0);
  const graph = await yamlAt(f, artifactPath);
  edit(graph.edges);
  const body = Buffer.from(serializeYaml(graph));
  const slot = staging + '/new/' + String(index).padStart(4, '0') + '.bin';
  // Rewrite the existing fixture inode, so the exact publication pair survives.
  await fs.writeFile(f.at(artifactPath), body);
  assert.deepEqual(await bytesAt(f, slot), body);
  plan.entries[index].after = {sha256: hashBytes(body), size_bytes: body.length};
  const rewritten = Buffer.from(comment + serializeYaml(plan));
  await fs.writeFile(f.at(manifest), rewritten);
  const marker = await yamlAt(f, state);
  await fs.writeFile(f.at(state), serializeYaml({...marker, plan_hash: hashBytes(rewritten)}));
  return {plan, slot};
}

for (const [scenario, artifact, edit] of [
  ['nonexistent semantic symbol', semanticPath, edges => {
    edges.find(edge => edge.relation === 'IMPLEMENTED_AT').to = 'SYM:a.ts#missingSymbol';
  }],
  ['nonexistent semantic test', semanticPath, edges => {
    edges.find(edge => edge.relation === 'TESTED_BY').to = 'TEST:a.ts#missingTest';
  }],
  ['semantic declaration authorizing itself', semanticPath, edges => {
    edges.push({from: 'SYM:a.ts#missingSymbol', relation: 'DECLARED_IN', to: 'FILE:a.ts',
      origin: 'semantic_review', evidence: []});
  }],
  ['missing structural declaration', structuralPath, edges => {
    const index = edges.findIndex(edge => edge.from === 'SYM:a.ts#work' && edge.relation === 'DECLARED_IN');
    assert.ok(index >= 0);
    edges.splice(index, 1);
  }],
  ['structural reference without a declaration', structuralPath, edges => {
    edges.find(edge => edge.from === 'SYM:a.ts#work' && edge.relation === 'DECLARED_IN').relation = 'DEPENDS_ON';
  }],
  ['mismatched declaration parent', structuralPath, edges => {
    edges.find(edge => edge.from === 'SYM:a.ts#work' && edge.relation === 'DECLARED_IN').to = 'FILE:b.ts';
  }],
]) {
  test('B-R01 recovery finish rejects ' + scenario + ' and preserves rollback', {timeout: 30000}, async t => {
    const f = await fixture(t, {sources: graphSources});
    await crashAt(t, f, 'graph-snapshot');
    const {plan, slot} = await rewritePublishedGraph(f, artifact, edit);
    const targets = plan.entries.map(entry => entry.path);
    const retained = [lock, state, manifest, ...targets, ...plan.entries.map((_, index) =>
      staging + '/new/' + String(index).padStart(4, '0') + '.bin'), 'a.ts', 'b.ts'];
    const before = await Promise.all(retained.map(name => bytesAt(f, name)));
    const originalIdentity = await fs.lstat(f.at(slot), {bigint: true});
    assert.equal(originalIdentity.nlink, 2n);
    const inspection = await sync.inspectBootstrapRecovery(f.root);
    assert.equal(inspection.report().state.phase, 'applying');
    assert.equal(inspection.report().counts.published, targets.length);
    assert.deepEqual(inspection.report().actions, ['rollback', 'finish']);

    await assert.rejects(sync.recoverBootstrap(inspection, decision(inspection, 'finish', context)), err('RECOVERY_REQUIRED'));
    assert.deepEqual(await Promise.all(retained.map(name => bytesAt(f, name))), before);
    const after = await fs.lstat(f.at(artifact), {bigint: true});
    assert.equal(after.ino, originalIdentity.ino);
    assert.equal(after.dev, originalIdentity.dev);
    assert.equal(after.nlink, 2n);
    await absent(f, recovery);
    await assert.rejects(sync.assertSyncReadable(f.root), err('RECOVERY_REQUIRED'));

    const result = await complete(f, 'rollback');
    assert.equal(result.outcome, 'rolled_back');
    assert.equal(result.baselineAccepted, false);
    for (const name of [...targets, lock, state, staging, recovery]) await absent(f, name);
    for (const [name, content] of Object.entries(graphSources)) {
      assert.equal((await bytesAt(f, name)).toString(), content);
    }
    await sync.assertSyncReadable(f.root);
  });
}

test('B-R01 recovery finishes genuine symbol and test references with exact structural declarations', {timeout: 30000}, async t => {
  const f = await fixture(t, {sources: graphSources});
  await crashAt(t, f, 'graph-snapshot');
  const declarations = (await yamlAt(f, structuralPath)).edges;
  const references = (await yamlAt(f, semanticPath)).edges;
  for (const [kind, id, relation] of [
    ['symbol', 'SYM:a.ts#work', 'IMPLEMENTED_AT'], ['test', 'TEST:a.ts#works', 'TESTED_BY'],
  ]) {
    assert.ok(declarations.some(edge => edge.from === id && edge.to === 'FILE:a.ts' &&
      edge.relation === 'DECLARED_IN' && edge.origin === 'structural_analysis'), kind);
    assert.ok(references.some(edge => edge.to === id && edge.relation === relation && edge.origin === 'semantic_review'), kind);
  }
  const targets = (await yamlAt(f, manifest)).entries.map(entry => entry.path);
  const before = await Promise.all(targets.map(name => bytesAt(f, name)));
  const result = await complete(f, 'finish', context);
  assert.equal(result.outcome, 'committed');
  assert.equal(result.baselineAccepted, true);
  assert.equal(result.synced, false);
  assert.deepEqual(await Promise.all(targets.map(name => bytesAt(f, name))), before);
  await sync.assertSyncReadable(f.root);
});

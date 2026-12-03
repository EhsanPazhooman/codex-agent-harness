const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { createSecretKey } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const sync = require('../dist/sync');
const yaml = require('../dist/infrastructure/yaml');
const { hashBytes } = require('../dist/infrastructure/hashing');
const { schemaRegistry } = require('../dist/validation/registry');

const MiB = 1024 ** 2;
const harness = '.harness';
const lockPath = '.harness/sync-state.lock.yaml';
const statePath = '.harness/sync-state.yaml';
const staging = '.harness/sync-staging';
const planPath = staging + '/recovery-plan.yaml';
const inventory = '.harness/source-inventory.yaml';
const snapshot = '.harness/source-snapshot.yaml';
const transaction_id = 'ab'.repeat(16);
const digest = 'sha256:' + 'cd'.repeat(32);
const otherDigest = 'sha256:' + 'ef'.repeat(32);
const identity = {dev: '1', ino: '2'};
const err = code => ({code});
const completed = {phase: 'completed', status: 'pending', recovery_required: false, outcome: 'committed'};
const prepared = {phase: 'prepared', status: 'pending', recovery_required: false, outcome: null};
const applying = {phase: 'applying', status: 'failed', recovery_required: true, outcome: null};
const state = (fields = completed) => ({schema_version: 1, transaction_id, plan_hash: digest, ...fields});
const lockDoc = (root_identity = identity) => ({schema_version: 1, transaction_id, root_identity, pid: 123});
const image = (size_bytes = 128, sha256 = digest) => ({sha256, size_bytes});
const global = 'project-knowledge/global.yaml';
const graph = 'project-knowledge/graph/relationships.yaml';
const required = ['.harness/coverage.yaml', '.harness/source-graph.yaml', inventory, global, graph].sort();
const copy = value => JSON.parse(JSON.stringify(value));

function plan(extra = [], mode = 'bootstrap') {
  const entries = [...required.map(path => ({path, before: null, after: image()})), ...extra]
    .sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  entries.push({path: snapshot, before: null, after: image()});
  const dirs = new Set();
  for (const {path} of entries) {
    const parts = path.split('/');
    while (parts.length > 1) {
      parts.pop();
      dirs.add(parts.join('/'));
    }
  }
  return {
    schema_version: 1, transaction_id, mode, root_identity: identity,
    project_context: {project_id: 'p', branch: 'feature/coverage'}, config_hash: digest,
    scope_fingerprint: digest, inventory_hash: digest, approval_fingerprint: digest, approval_reason: 'Reviewed fixture',
    directories: [...dirs].sort().map(path => ({path, before_identity: path === harness || mode === 'sync' ? identity : null})),
    entries, acceptance_last: snapshot,
  };
}

async function fixture(t, scaffold = true) {
  const canonical = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ip12-a-')));
  t.after(() => fs.rm(canonical, {recursive: true, force: true}));
  const at = name => path.join(canonical, name);
  if (scaffold) await fs.mkdir(at(harness));
  const write = (name, data) => fs.writeFile(at(name), yaml.serializeYaml(data));
  const root = {canonical};
  const statIdentity = async name => {
    const stat = await fs.lstat(at(name), {bigint: true});
    return {dev: String(stat.dev), ino: String(stat.ino)};
  };
  return {at, write, root, statIdentity};
}

async function blocked(root, code = 'RECOVERY_REQUIRED') {
  const observed = await sync.inspectSyncState(root);
  assert.equal(observed.status, code === 'SYNC_LOCKED' ? 'locked' : 'recovery_required');
  assert.equal(observed.readable, false);
  assert.equal(Object.keys(observed).sort().join(','), 'diagnostics,readable,state,status');
  assert.equal(observed.diagnostics.length, 1);
  assert.ok(!JSON.stringify(observed.diagnostics).includes(root.canonical));
  await assert.rejects(sync.assertSyncReadable(root), err(code));
  return observed;
}

test('all state tuples, detached YAML round trips and strict versioned schema boundaries', () => {
  const allowed = new Set([
    'prepared/pending/false/', 'applying/pending/true/', 'applying/failed/true/',
    'completed/pending/false/committed', 'completed/synced/false/committed', 'completed/failed/false/rolled_back',
  ]);
  let valid = 0;
  for (const phase of ['prepared', 'applying', 'completed']) {
    for (const status of ['pending', 'failed', 'synced']) {
      for (const recovery_required of [false, true]) {
        for (const outcome of [null, 'committed', 'rolled_back']) {
          const value = state({phase, status, recovery_required, outcome});
          assert.equal(schemaRegistry().validateSchemaOnly('sync-state', value), true);
          if (allowed.has([phase, status, recovery_required, outcome].join('/'))) {
            const detached = sync.validateSyncState(value);
            assert.notEqual(detached, value);
            assert.deepEqual(copy(yaml.parseYaml(yaml.serializeYaml(detached))), value);
            valid++;
          } else assert.throws(() => sync.validateSyncState(value), err('INVALID_CONTRACT'));
        }
      }
    }
  }
  assert.equal(valid, 6);
  for (const [validate, value] of [[sync.validateSyncState, state()], [sync.validateSyncLock, lockDoc()], [sync.validateRecoveryPlan, plan()]]) {
    assert.throws(() => validate({...value, schema_version: 2}), err('UNSUPPORTED_SCHEMA_VERSION'));
    assert.throws(() => validate({...value, schema_version: 2, extra: true}), err('INVALID_CONTRACT'));
    assert.throws(() => validate({...value, transaction_id: transaction_id + '\n'}), err('INVALID_CONTRACT'));
    assert.throws(() => validate({...value, transaction_id: transaction_id.toUpperCase()}), err('INVALID_CONTRACT'));
  }
  assert.throws(() => sync.validateSyncState({...state(), plan_hash: digest + '\n'}), err('INVALID_CONTRACT'));
  assert.throws(() => sync.validateSyncLock({...lockDoc(), pid: 0}), err('INVALID_CONTRACT'));
  assert.throws(() => sync.validateSyncLock(lockDoc({dev: '01', ino: '0'})), err('INVALID_CONTRACT'));
  assert.throws(() => sync.validateSyncLock(lockDoc({dev: '1\n', ino: '0'})), err('INVALID_CONTRACT'));
  assert.throws(() => sync.validateSyncLock(lockDoc({dev: '18446744073709551616', ino: '0'})), err('INVALID_CONTRACT'));
  assert.equal(sync.validateSyncLock(lockDoc({dev: '18446744073709551615', ino: '0'})).root_identity.ino, '0');
});

test('recovery plans validate file images, complete canonical order, and directory absence', () => {
  const leaf = 'project-knowledge/features/';
  const input = plan([
    {path: leaf + 'add.yaml', before: null, after: image()},
    {path: leaf + 'check.yaml', before: image(), after: image()},
    {path: leaf + 'delete.yaml', before: image(), after: null},
    {path: leaf + 'replace.yaml', before: image(), after: image(9, otherDigest)},
  ], 'sync');
  input.entries.at(-1).before = image();
  const validated = sync.validateRecoveryPlan(input);
  assert.equal(validated.entries.at(-1).path, snapshot);
  assert.deepEqual(copy(yaml.parseYaml(yaml.serializeYaml(validated))), input);
  assert.notEqual(validated.entries[0].after, input.entries[0].after);
  const invalidCases = [
    v => v.entries.reverse(),
    v => v.entries.unshift(v.entries[0]),
    v => { v.entries[0].path = 'Project-knowledge/global.yaml'; },
    v => { v.entries[0].after = null; },
    v => { v.entries.at(-1).before.size_bytes++; },
    v => { v.entries.at(-1).before.extra = 'nested'; },
    v => { v.directories[0].before_identity = null; },
    v => { v.directories.find(d => d.path === 'project-knowledge').before_identity = null; },
    v => { v.directories.find(d => d.path === leaf.slice(0, -1)).before_identity = null; },
    v => { v.directories.splice(1, 0, {path: 'other', before_identity: null}); },
    v => { v.inventory_hash = otherDigest; },
    v => { v.project_context.branch = 'branch//path'; },
    v => { v.approval_reason = ' \t'; },
    v => { v.acceptance_last = inventory; },
    v => { v.mode = 'bootstrap'; },
  ];
  for (const mutate of invalidCases) {
    const value = copy(input);
    mutate(value);
    assert.throws(() => sync.validateRecoveryPlan(value), err('INVALID_CONTRACT'));
  }
  for (const name of required) {
    const value = copy(input);
    const entry = value.entries.find(entry => entry.path === name);
    entry.before = image();
    entry.after = null;
    assert.throws(() => sync.validateRecoveryPlan(value), err('INVALID_CONTRACT'));
    value.entries.splice(value.entries.indexOf(entry), 1);
    assert.throws(() => sync.validateRecoveryPlan(value), err('INVALID_CONTRACT'));
  }
  const wrongHash = {...input, inventory_hash: otherDigest};
  assert.equal(schemaRegistry().validateSchemaOnly('recovery-plan', wrongHash), true);
  assert.throws(() => sync.validateRecoveryPlan(wrongHash), err('INVALID_CONTRACT'));
  for (const path of ['harness.yaml', '.harness/index.yaml', '.harness/manifest.yaml', '.git/config', planPath, lockPath,
    'src/source.yaml', '.codex/config.yaml', leaf + '../bad.yaml', leaf + '.hidden.yaml',
    leaf + 'credentials.yaml', leaf + 'id_RSA.yaml', leaf + 'nested/name.yaml', leaf + 'CON.yaml',
    leaf + 'a.yml', leaf + 'a.YAML', leaf + 'a.yaml ', '.harness/sync-staging/old/0000.bin']) {
    assert.throws(() => sync.validateRecoveryPlan(plan([{path, before: null, after: image()}])), err('INVALID_CONTRACT'));
  }
  assert.throws(() => sync.validateRecoveryPlan(plan(['A.yaml', 'a.yaml'].map(name =>
    ({path: leaf + name, before: null, after: image()})))), err('INVALID_CONTRACT'));
  const bothNull = plan([{path: leaf + 'absent.yaml', before: null, after: null}], 'sync');
  assert.throws(() => sync.validateRecoveryPlan(bothNull), err('INVALID_CONTRACT'));
  assert.doesNotThrow(() => sync.validateRecoveryPlan(plan()));
});

test('hostile DTOs trigger zero hooks and no target I/O before admission', async t => {
  let calls = 0;
  const hook = () => { calls++; throw Error('private probe'); };
  const revoked = Proxy.revocable({}, {});
  revoked.revoke();
  const crypto = createSecretKey(Buffer.from('test'));
  Object.setPrototypeOf(crypto, Object.prototype);
  const cycle = Object.create(null);
  cycle.self = cycle;
  const data = state();
  const adversarial = [
    new Proxy(data, {get: hook, ownKeys: hook, getPrototypeOf: hook}), revoked.proxy,
    {...data, get secret() { return hook(); }}, Object.defineProperty({...data}, 'schema_version', {enumerable: false}),
    {...data, [Symbol('extra')]: true}, {...data, malformed: '\ud800'}, {...data, f: hook},
    {...data, bigint: 1n}, {...data, missing: undefined}, {...data, cycle}, {...data, crypto},
    {...data, list: Array(2)}, {...data, list: Object.assign([], {extra: 1})},
    JSON.parse('{"__proto__":{}}'), JSON.parse('{"constructor":{}}'),
  ];
  const probe = t.mock.method(fs, 'lstat', hook);
  for (const value of adversarial) {
    assert.throws(() => sync.validateSyncState(value), err('INVALID_CONTRACT'));
    await assert.rejects(sync.inspectSyncState(value), err('INVALID_CONTRACT'));
    await assert.rejects(sync.acquireSyncLock(value), err('INVALID_CONTRACT'));
    await assert.rejects(sync.releaseSyncLock(value), err('INVALID_CONTRACT'));
  }
  for (const canonical of ['relative', 'C:relative', 'x'.repeat(4097), path.resolve('x') + '\0', path.resolve('x') + '\ud800']) {
    await assert.rejects(sync.inspectSyncState({canonical}), err('INVALID_CONTRACT'));
  }
  assert.equal(probe.mock.callCount(), 0);
  const nullProto = Object.assign(Object.create(null), lockDoc(Object.assign(Object.create(null), identity)));
  assert.deepEqual(copy(sync.validateSyncLock(nullProto)), lockDoc());
  assert.equal(calls, 0);
});

test('standard prototype guard detects inherited value, iterator and index hooks before invocation', () => {
  let calls = 0;
  const hook = () => { calls++; return undefined; };
  const input = state();
  for (const prototype of [Object.prototype, Array.prototype]) {
    for (const key of ['value', '0', '2', Symbol.iterator]) {
      const previous = Object.getOwnPropertyDescriptor(prototype, key);
      const length = Array.prototype.length;
      let caught;
      try {
        Object.defineProperty(prototype, key, {
          __proto__: null, configurable: true, get: hook, set: hook,
        });
        try { sync.validateSyncState(input); } catch (error) { caught = error; }
      } finally {
        if (previous) Object.defineProperty(prototype, key, previous);
        else Reflect.deleteProperty(prototype, key);
        Array.prototype.length = length;
      }
      assert.equal(caught?.code, 'INVALID_CONTRACT');
      assert.equal(calls, 0);
      assert.equal(sync.validateSyncState(input).phase, 'completed');
    }
  }
});

test('bounds reject logical repetition, oversized paths and claimed images before schema or YAML', t => {
  const schema = schemaRegistry();
  const check = t.mock.method(schema, 'validateSchemaOnly');
  const serialize = t.mock.method(yaml, 'serializeYaml');
  const alias = {child: 'x'.repeat(200_000)};
  const cases = [
    [() => sync.validateSyncState({...state(), extra: Array(6).fill(alias)}), 'Metadata text'],
    [() => sync.validateRecoveryPlan({...plan(), entries: Array(2049)}), 'Plan entries'],
    [() => sync.validateRecoveryPlan({...plan(), directories: Array(33)}), 'Plan directories'],
    [() => sync.validateRecoveryPlan({...plan(), entries: Array(2048).fill(plan().entries[0])}), 'Structured nodes'],
    [() => sync.validateRecoveryPlan({...plan(), directories: Array(32).fill({path: 'x', before_identity: null})}), null],
    [() => sync.validateRecoveryPlan({...plan(), approval_reason: 'é'.repeat(2049)}), 'Metadata text'],
    [() => sync.validateRecoveryPlan({...plan(), entries: [{path: 'x'.repeat(1_000_000)}]}), 'Metadata text'],
    [() => sync.validateSyncState({...state(), ['x'.repeat(MiB + 1)]: null}), 'Metadata text'],
  ];
  for (const [validate, boundary] of cases) {
    if (boundary) assert.throws(validate, {code: 'SYNC_LIMIT', message: new RegExp(boundary)});
  }
  assert.equal(check.mock.callCount(), 0);
  assert.equal(serialize.mock.callCount(), 0);
  assert.throws(cases[4][0], err('INVALID_CONTRACT'));
  const value = plan(Array.from({length: 24}, (_, i) => ({
    path: 'project-knowledge/features/file-' + i + '.yaml', before: image(MiB), after: image(MiB),
  })), 'sync');
  for (const entry of value.entries) if (!entry.before) entry.after.size_bytes = 0;
  assert.equal(sync.validateRecoveryPlan(value).entries.length, 30);
  const entry = value.entries.find(entry => entry.before);
  entry.before.size_bytes++;
  assert.throws(() => sync.validateRecoveryPlan(value), {code: 'SYNC_LIMIT', message: /Plan file image/});
  entry.before.size_bytes--;
  value.entries[0].before = image(1, otherDigest);
  assert.throws(() => sync.validateRecoveryPlan(value), {code: 'SYNC_LIMIT', message: /Total old/});
  value.entries[0].before = null;
  value.entries[0].after.size_bytes++;
  assert.throws(() => sync.validateRecoveryPlan(value), {code: 'SYNC_LIMIT', message: /Total new/});
});

test('effective structured ceiling is 903 minimal bootstrap entries and the actual serialized byte ceiling also applies', () => {
  function minimal(total) {
    return plan(Array.from({length: total - 6}, (_, i) => ({
      path: 'project-knowledge/features/' + i + '.yaml', before: null, after: image(0),
    })));
  }
  const low = minimal(903);
  assert.equal(sync.validateRecoveryPlan(low).entries.length, 903);
  assert.throws(() => sync.validateRecoveryPlan(minimal(904)), {code: 'SYNC_LIMIT', message: /Structured nodes/});
  const wide = minimal(450);
  let padding = MiB - Buffer.byteLength(yaml.serializeYaml(wide));
  const leaves = wide.entries.filter(entry => entry.path.startsWith('project-knowledge/features/'));
  for (let i = 0; i < leaves.length; i++) {
    const count = Math.floor(padding / (leaves.length - i));
    leaves[i].path = leaves[i].path.replace('.yaml', 'a'.repeat(count) + '.yaml');
    padding -= count;
  }
  const reorder = () => wide.entries.splice(0, wide.entries.length - 1, ...wide.entries.slice(0, -1).sort((a, b) => a.path < b.path ? -1 : 1));
  reorder();
  assert.equal(Buffer.byteLength(yaml.serializeYaml(sync.validateRecoveryPlan(wide))), MiB);
  leaves[0].path = leaves[0].path.replace('.yaml', 'a.yaml');
  reorder();
  assert.throws(() => sync.validateRecoveryPlan(wide), {code: 'SYNC_LIMIT', message: /Serialized YAML bytes/});
});

test('read-only gate permits fresh roots and completed history, leaving unrelated bytes untouched', async t => {
  const {root, at, write} = await fixture(t, false);
  assert.deepEqual(await sync.inspectSyncState(root), {status: 'clear', readable: true, state: null, diagnostics: []});
  assert.deepEqual(await fs.readdir(root.canonical), []);
  await fs.mkdir(at(staging), {recursive: true});
  await fs.mkdir(at('project-knowledge'));
  await fs.writeFile(at('project-knowledge/global.yaml'), 'private garbage');
  await fs.writeFile(at('.harness/manifest.yaml'), 'unread fixture');
  await fs.writeFile(at('.harness/source-snapshot.yaml'), 'baseline fixture');
  await fs.writeFile(at('source.ts'), 'throw Error("do not run");');
  await write(statePath, state());
  const original = fs.open;
  const opened = t.mock.method(fs, 'open', (name, ...args) => {
    assert.ok([at(statePath), at(lockPath)].includes(name));
    return original(name, ...args);
  });
  const first = await sync.inspectSyncState(root);
  assert.equal(first.status, 'clear');
  assert.deepEqual(copy(first.state), state());
  first.state.status = 'synced';
  await sync.assertSyncReadable(root);
  const owner = await sync.acquireSyncLock(root);
  // The new lease and historical state carry different IDs to an ordinary observer.
  await blocked(root);
  await sync.releaseSyncLock(owner);
  await sync.assertSyncReadable(root);
  assert.ok(opened.mock.callCount() > 0);
  assert.equal(await fs.readFile(at('project-knowledge/global.yaml'), 'utf8'), 'private garbage');
  assert.equal(await fs.readFile(at('.harness/manifest.yaml'), 'utf8'), 'unread fixture');
  assert.equal(await fs.readFile(at('.harness/source-snapshot.yaml'), 'utf8'), 'baseline fixture');
  assert.equal(await fs.readFile(at('source.ts'), 'utf8'), 'throw Error("do not run");');
  assert.deepEqual(copy(yaml.parseYaml(await fs.readFile(at(statePath), 'utf8'))), state());
});

test('inspector verifies real plan bytes and gives recovery precedence for incomplete metadata', async t => {
  const {root, at, write, statIdentity} = await fixture(t);
  const manifest = {...plan(), root_identity: await statIdentity('')};
  manifest.directories[0].before_identity = await statIdentity(harness);
  const bytes = Buffer.from(yaml.serializeYaml(manifest));
  await write(lockPath, lockDoc(manifest.root_identity));
  await blocked(root, 'SYNC_LOCKED');
  await write(statePath, state(prepared));
  assert.equal((await blocked(root)).state.phase, 'prepared');
  await fs.mkdir(at(staging));
  await fs.writeFile(at(planPath), bytes);
  assert.equal((await blocked(root)).diagnostics[0].code, 'SYNC_PLAN_MISMATCH');
  for (const fields of [prepared, applying, completed]) {
    await write(statePath, {...state(fields), plan_hash: hashBytes(bytes)});
    const inspection = await blocked(root);
    assert.equal(inspection.state.phase, fields.phase);
    assert.equal(inspection.diagnostics[0].code, 'RECOVERY_REQUIRED');
  }
  await fs.appendFile(at(planPath), '# formatting-only change\n');
  assert.equal((await blocked(root)).diagnostics[0].code, 'SYNC_PLAN_MISMATCH');
  await write(planPath, {...manifest, transaction_id: '00'.repeat(16)});
  assert.equal((await blocked(root)).diagnostics[0].code, 'SYNC_PLAN_MISMATCH');
  await write(planPath, {...manifest, root_identity: {...manifest.root_identity, ino: '0'}});
  assert.equal((await blocked(root)).diagnostics[0].code, 'SYNC_PLAN_MISMATCH');
  await write(lockPath, {...lockDoc(manifest.root_identity), transaction_id: '00'.repeat(16)});
  await blocked(root);
  await fs.unlink(at(lockPath));
  await fs.unlink(at(statePath));
  await blocked(root);
  await fs.unlink(at(planPath));
  await fs.mkdir(at(staging + '/old'));
  await fs.writeFile(at(staging + '/old/0000.bin'), 'private backup bytes');
  const readdir = fs.opendir;
  t.mock.method(fs, 'opendir', (name, ...args) => {
    assert.notEqual(name, at(staging + '/old'));
    return readdir(name, ...args);
  });
  await blocked(root);
});

test('malformed, unsupported, aliased or inaccessible sync metadata fails closed', async t => {
  const {root, at, write, statIdentity} = await fixture(t);
  for (const name of [lockPath, statePath]) {
    for (const bytes of ['', 'private garbage [', Buffer.from([0xff])]) {
      await fs.writeFile(at(name), bytes);
      const observed = await blocked(root);
      assert.equal(observed.state, null);
      assert.ok(!JSON.stringify(observed).includes('private garbage'));
    }
    await write(name, {...(name === lockPath ? lockDoc() : state()), schema_version: 9});
    assert.equal((await blocked(root)).diagnostics[0].code, 'UNSUPPORTED_SCHEMA_VERSION');
    await fs.unlink(at(name));
  }
  await write(lockPath, lockDoc({...await statIdentity(''), ino: '0'}));
  await blocked(root);
  await fs.unlink(at(lockPath));
  for (const name of ['.harness/SYNC-STATE.yaml', '.harness/SYNC-STATE.yaml.old', '.harness/sync-state.unknown']) {
    await write(name, state());
    await blocked(root);
    await fs.unlink(at(name));
  }
  await fs.mkdir(at(lockPath));
  await blocked(root);
  await fs.rmdir(at(lockPath));
  const stat = fs.lstat;
  const mock = t.mock.method(fs, 'lstat', (name, ...args) => {
    if (name === at(lockPath)) throw Object.assign(Error('private OS path'), {code: 'EACCES'});
    return stat(name, ...args);
  });
  await blocked(root);
  assert.ok(mock.mock.calls.some(call => call.arguments[0] === at(lockPath)));
  mock.mock.restore();
  await sync.assertSyncReadable(root);
});

test('raw metadata bytes are bounded inclusively before the content open', async t => {
  const {root, at} = await fixture(t);
  const body = yaml.serializeYaml(state()) + '#';
  await fs.writeFile(at(statePath), body + 'x'.repeat(MiB - Buffer.byteLength(body)));
  assert.equal((await sync.inspectSyncState(root)).status, 'clear');
  await fs.appendFile(at(statePath), 'x');
  const opened = t.mock.method(fs, 'open');
  const result = await blocked(root);
  assert.equal(result.diagnostics[0].code, 'SYNC_LIMIT');
  assert.equal(opened.mock.callCount(), 0);
});

test('byte-name enumeration rejects invalid UTF-8 and folded duplicates, and preserves a BOM', async t => {
  const {root, at} = await fixture(t);
  const opendir = fs.opendir;
  for (const [names, status] of [
    [[Buffer.from([0xff])], 'recovery_required'],
    [['sync-state.yaml', 'SYNC-STATE.YAML'].map(name => Buffer.from(name)), 'recovery_required'],
    [[Buffer.from('\ufeffsync-state.yaml')], 'clear'],
  ]) {
    let reads = 0;
    const mock = t.mock.method(fs, 'opendir', async (name, ...args) => {
      if (name !== at(harness)) return opendir(name, ...args);
      return {
        read: async () => reads < names.length ? {name: names[reads++]} : null,
        close: async () => {},
      };
    });
    try {
      assert.equal((await sync.inspectSyncState(root)).status, status);
      assert.equal(reads, names.length);
    } finally { mock.mock.restore(); }
  }
});

test('real case-colliding metadata names block on a case-sensitive filesystem', async t => {
  const {root, at, write} = await fixture(t);
  await write(statePath, state());
  try { await fs.writeFile(at('.harness/SYNC-STATE.YAML'), yaml.serializeYaml(state()), {flag: 'wx'}); }
  catch (error) {
    if (error.code === 'EEXIST') return t.skip('Fixture filesystem does not permit distinct case variants');
    throw error;
  }
  await blocked(root);
});

test('real hard-linked metadata is rejected before content I/O', async t => {
  const {root, at, write} = await fixture(t);
  await write('unrelated.yaml', state());
  try { await fs.link(at('unrelated.yaml'), at(statePath)); }
  catch (error) {
    if (['ENOSYS', 'EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) return t.skip('Filesystem cannot create hard links: ' + error.code);
    throw error;
  }
  const open = t.mock.method(fs, 'open');
  await blocked(root);
  assert.equal(open.mock.callCount(), 0);
});

test('real symlink or junction at a relevant ancestor is blocked', async t => {
  const {root, at} = await fixture(t, false);
  await fs.mkdir(at('unrelated'));
  try { await fs.symlink(at('unrelated'), at(harness), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) {
    if (['ENOSYS', 'EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) return t.skip('Filesystem cannot create directory links: ' + error.code);
    throw error;
  }
  await blocked(root);
  await assert.rejects(sync.acquireSyncLock(root), err('RECOVERY_REQUIRED'));
  assert.deepEqual(await fs.readdir(at('unrelated')), []);
});

test('real FIFO blocks inspection without opening the metadata leaf',
  {skip: process.platform === 'win32' ? 'Windows has no POSIX FIFO fixture' : false}, async t => {
    const {root, at} = await fixture(t);
    const result = spawnSync('mkfifo', [at(lockPath)], {timeout: 2000});
    if (result.error?.code === 'ENOENT') return t.skip('mkfifo is unavailable');
    assert.equal(result.status, 0, String(result.stderr));
    const open = t.mock.method(fs, 'open', () => { throw Error('unexpected content open'); });
    await blocked(root);
    assert.equal(open.mock.callCount(), 0);
  });

test('root and managed directory visits are bounded, including repeated scans', async t => {
  const {root, at} = await fixture(t);
  const realOpen = fs.opendir;
  let reads = 0;
  const instrumented = t.mock.method(fs, 'opendir', async (name, ...args) => {
    if (name !== root.canonical) return realOpen(name, ...args);
    return {read: async () => ({name: Buffer.from('file-' + ++reads)}), close: async () => {}};
  });
  const info = await sync.inspectSyncState(root);
  assert.equal(info.diagnostics[0].code, 'SYNC_LIMIT');
  assert.equal(reads, 250001);
  instrumented.mock.restore();
  const baseNames = await Promise.all(Array.from({length: 1000}, (_, i) =>
    fs.writeFile(at('.harness/unrelated-' + i), '').then(() => i)));
  assert.equal(baseNames.length, 1000);
  await sync.assertSyncReadable(root);
  await assert.rejects(sync.acquireSyncLock(root), err('RECOVERY_REQUIRED'));
  const observed = await blocked(root, 'SYNC_LOCKED');
  assert.equal(observed.state, null);
});

test('root DTO is detached before the first await and a genuine lock is the only releasable owner', async t => {
  const {root, at} = await fixture(t, false);
  const other = await fixture(t);
  const caller = {canonical: root.canonical};
  const original = fs.lstat;
  let mutated = false;
  t.mock.method(fs, 'lstat', (name, ...args) => {
    if (!mutated) {
      mutated = true;
      caller.canonical = other.root.canonical;
    }
    return original(name, ...args);
  });
  const lock = await sync.acquireSyncLock(caller);
  assert.ok(mutated);
  assert.ok(Object.isFrozen(lock));
  assert.deepEqual(Reflect.ownKeys(lock), ['report']);
  const report = lock.report();
  assert.deepEqual(Object.keys(report), ['transaction_id', 'pid']);
  assert.match(report.transaction_id, /^[0-9a-f]{32}$/);
  assert.equal(report.pid, process.pid);
  const bytes = await fs.readFile(at(lockPath));
  const parsed = yaml.parseYaml(bytes.toString('utf8'));
  assert.equal(parsed.transaction_id, report.transaction_id);
  assert.equal(yaml.serializeYaml(sync.validateSyncLock(parsed)), bytes.toString('utf8'));
  if (process.platform !== 'win32') assert.equal((await fs.stat(at(lockPath))).mode & 0o777, 0o600);
  assert.deepEqual(await fs.readdir(at(harness)), ['sync-state.lock.yaml']);
  assert.deepEqual(await fs.readdir(other.at(harness)), []);
  report.transaction_id = '00'.repeat(16);
  assert.notEqual(lock.report().transaction_id, report.transaction_id);
  const revoked = Proxy.revocable(lock, {});
  revoked.revoke();
  const competing = [report, {...lock}, new Proxy(lock, {}), revoked.proxy];
  const entry = require.resolve('../dist/sync');
  const module = require.cache[entry];
  let independent;
  try {
    delete require.cache[entry];
    independent = await require(entry).acquireSyncLock(other.root);
    competing.push(independent);
    for (const forged of competing) await assert.rejects(sync.releaseSyncLock(forged), err('INVALID_CONTRACT'));
    await require(entry).releaseSyncLock(independent);
  } finally { require.cache[entry] = module; }
  assert.deepEqual(await fs.readFile(at(lockPath)), bytes);
  const results = await Promise.allSettled([sync.releaseSyncLock(lock), sync.releaseSyncLock(lock)]);
  assert.equal(results[0].status, 'fulfilled');
  assert.equal(results[1].reason.code, 'INVALID_CONTRACT');
  await assert.rejects(sync.releaseSyncLock(lock), err('INVALID_CONTRACT'));
  assert.deepEqual(await fs.readdir(at(harness)), []);
});

test('two competing calls have exactly one winner', async t => {
  const {root, at} = await fixture(t);
  const calls = await Promise.allSettled([sync.acquireSyncLock(root), sync.acquireSyncLock(root)]);
  const winners = calls.filter(outcome => outcome.status === 'fulfilled');
  assert.equal(winners.length, 1);
  assert.ok(['SYNC_LOCKED', 'RECOVERY_REQUIRED'].includes(calls.find(outcome => outcome.status === 'rejected').reason.code));
  assert.equal(yaml.parseYaml(await fs.readFile(at(lockPath), 'utf8')).transaction_id, winners[0].value.report().transaction_id);
  await sync.releaseSyncLock(winners[0].value);
  await sync.assertSyncReadable(root);
});

test('normal operations mutate only the fixed scaffold and owned lock', async t => {
  const {root, at} = await fixture(t, false);
  const mutations = [];
  for (const method of ['mkdir', 'open', 'unlink', 'writeFile', 'rename', 'rmdir', 'rm']) {
    const original = fs[method];
    t.mock.method(fs, method, (...args) => {
      if (method !== 'open' || typeof args[1] !== 'number') mutations.push([method, args[0]]);
      return original(...args);
    });
  }
  await sync.assertSyncReadable(root);
  assert.deepEqual(mutations, []);
  const owner = await sync.acquireSyncLock(root);
  await blocked(root, 'SYNC_LOCKED');
  await sync.releaseSyncLock(owner);
  await sync.assertSyncReadable(root);
  assert.deepEqual(mutations, [['mkdir', at(harness)], ['open', at(lockPath)], ['unlink', at(lockPath)]]);
  assert.deepEqual(await fs.readdir(root.canonical), [harness]);
  assert.deepEqual(await fs.readdir(at(harness)), []);
});

const childProgram = `
const fs = require('node:fs/promises');
const sync = require(process.argv[1]);
const root = {canonical: process.argv[2]};
const mode = process.argv[3];
let owner;
process.on('message', async message => {
  if (message === 'release') {
    if (owner) await sync.releaseSyncLock(owner);
    process.disconnect();
    return;
  }
  if (mode === 'exclusive') {
    const real = fs.open;
    fs.open = async (...args) => {
      const handle = await real(...args);
      if (args[1] === 'wx') process.exit(0);
      return handle;
    };
  }
  try {
    owner = await sync.acquireSyncLock(root);
    if (mode === 'published') process.exit(0);
    process.send({transaction_id: owner.report().transaction_id});
  } catch (error) {
    process.send({code: error.code});
  }
});
process.send('ready');
`;

function child(t, root, mode) {
  const processChild = spawn(process.execPath, ['-e', childProgram, require.resolve('../dist/sync'), root.canonical, mode],
    {stdio: ['ignore', 'ignore', 'inherit', 'ipc']});
  t.after(() => { if (processChild.exitCode === null && processChild.signalCode === null) processChild.kill(); });
  return processChild;
}

test('two processes cross an IPC barrier and only the owner can release', {timeout: 15000}, async t => {
  const {root, at} = await fixture(t);
  const children = [child(t, root, 'race'), child(t, root, 'race')];
  assert.deepEqual((await Promise.all(children.map(proc => once(proc, 'message')))).map(([message]) => message), ['ready', 'ready']);
  const outcomes = children.map(proc => once(proc, 'message'));
  for (const proc of children) proc.send('go');
  const messages = (await Promise.all(outcomes)).map(([message]) => message);
  const winner = messages.findIndex(message => message.transaction_id);
  assert.notEqual(winner, -1);
  const loser = 1 - winner;
  assert.ok(['SYNC_LOCKED', 'RECOVERY_REQUIRED'].includes(messages[loser].code));
  const bytes = await fs.readFile(at(lockPath));
  assert.equal(yaml.parseYaml(bytes.toString('utf8')).transaction_id, messages[winner].transaction_id);
  const loserDone = once(children[loser], 'exit');
  children[loser].send('release');
  assert.deepEqual(await loserDone, [0, null]);
  assert.deepEqual(await fs.readFile(at(lockPath)), bytes);
  const winnerDone = once(children[winner], 'exit');
  children[winner].send('release');
  assert.deepEqual(await winnerDone, [0, null]);
  await sync.assertSyncReadable(root);
});

for (const mode of ['exclusive', 'published']) {
  test('abandoned child lock at ' + mode + ' remains blocking', {timeout: 15000}, async t => {
    const {root, at} = await fixture(t);
    const worker = child(t, root, mode);
    assert.equal((await once(worker, 'message'))[0], 'ready');
    const exit = once(worker, 'exit');
    worker.send('go');
    assert.deepEqual(await exit, [0, null]);
    const bytes = await fs.readFile(at(lockPath));
    assert.equal(bytes.length === 0, mode === 'exclusive');
    const code = mode === 'exclusive' ? 'RECOVERY_REQUIRED' : 'SYNC_LOCKED';
    await blocked(root, code);
    await assert.rejects(sync.acquireSyncLock(root), err(code));
    assert.deepEqual(await fs.readFile(at(lockPath)), bytes);
  });
}

for (const point of ['create', 'writeFile', 'sync', 'close']) {
  test('acquisition preserves lock uncertainty on injected ' + point + ' failure', async t => {
    const {root, at} = await fixture(t);
    await fs.writeFile(at('.harness/unrelated'), 'unchanged');
    const open = fs.open;
    let injected = false;
    t.mock.method(fs, 'open', async (...args) => {
      if (args[1] !== 'wx') return open(...args);
      if (point === 'create') {
        injected = true;
        throw Error('private injected error');
      }
      const handle = await open(...args);
      const operation = handle[point].bind(handle);
      handle[point] = async (...args) => {
        injected = true;
        if (point === 'close') await operation(...args);
        throw Error('private injected error');
      };
      return handle;
    });
    const unlink = t.mock.method(fs, 'unlink');
    await assert.rejects(sync.acquireSyncLock(root), err('RECOVERY_REQUIRED'));
    assert.ok(injected);
    assert.equal(unlink.mock.callCount(), 0);
    assert.equal(await fs.readFile(at('.harness/unrelated'), 'utf8'), 'unchanged');
    if (point === 'create') await assert.rejects(fs.lstat(at(lockPath)), err('ENOENT'));
    else {
      assert.equal((await fs.stat(at(lockPath))).size === 0, point === 'writeFile');
      await blocked(root, point === 'writeFile' ? 'RECOVERY_REQUIRED' : 'SYNC_LOCKED');
    }
  });
}

for (const boundary of ['root', 'parent', 'leaf']) {
  test('no content read after observable ' + boundary + ' replacement during guarded open', async t => {
    const {root, at, write} = await fixture(t);
    const displaced = await fixture(t);
    const inRoot = at('.spare');
    const moved = boundary === 'root' ? displaced.at('renamed') : inRoot;
    const selected = boundary === 'root' ? root.canonical : boundary === 'parent' ? at(harness) : at(statePath);
    await write(statePath, state());
    const open = fs.open;
    let injected = false;
    let contentReads = 0;
    t.mock.method(fs, 'open', async (name, ...args) => {
      if (name !== at(statePath) || injected) return open(name, ...args);
      injected = true;
      await fs.rename(selected, moved);
      await fs.mkdir(at(harness), {recursive: true});
      await write(statePath, state());
      const handle = await open(name, ...args);
      const read = handle.read.bind(handle);
      handle.read = (...args) => { contentReads++; return read(...args); };
      return handle;
    });
    assert.equal((await sync.inspectSyncState(root)).status, 'recovery_required');
    assert.equal(injected, true);
    assert.equal(contentReads, 0);
    assert.equal((await sync.inspectSyncState(root)).status, 'clear');
  });
}

for (const boundary of ['root', 'parent', 'leaf']) {
  test('exclusive open cannot publish or write after observable ' + boundary + ' replacement', async t => {
    const {root, at} = await fixture(t);
    const displaced = await fixture(t);
    const selected = boundary === 'root' ? root.canonical : boundary === 'parent' ? at(harness) : at(lockPath);
    const moved = displaced.at('renamed');
    const open = fs.open;
    let injected = false;
    let writes = 0;
    t.mock.method(fs, 'open', async (name, ...args) => {
      if (args[0] !== 'wx') return open(name, ...args);
      if (boundary !== 'leaf') {
        await fs.rename(selected, moved);
        await fs.mkdir(at(harness), {recursive: true});
      }
      const handle = await open(name, ...args);
      if (boundary === 'leaf') {
        await fs.rename(selected, moved);
        await fs.writeFile(at(lockPath), 'foreign');
      }
      injected = true;
      const write = handle.writeFile.bind(handle);
      handle.writeFile = (...args) => { writes++; return write(...args); };
      return handle;
    });
    await assert.rejects(sync.acquireSyncLock(root), err('RECOVERY_REQUIRED'));
    assert.equal(injected, true);
    assert.equal(writes, 0);
    assert.equal(await fs.readFile(at(lockPath), 'utf8'), boundary === 'leaf' ? 'foreign' : '');
  });
}

for (const update of ['lock edit', 'lock replacement', 'state', 'staging']) {
  test('release preserves external ' + update + ' and never unlinks on observed conflict', async t => {
    const {root, at, write} = await fixture(t);
    const owner = await sync.acquireSyncLock(root);
    const bytes = await fs.readFile(at(lockPath));
    if (update === 'lock edit') await fs.appendFile(at(lockPath), '# external change\n');
    if (update === 'lock replacement') {
      await fs.rename(at(lockPath), at('first'));
      await fs.writeFile(at(lockPath), bytes);
    }
    if (update === 'state') await write(statePath, state(prepared));
    if (update === 'staging') {
      await fs.mkdir(at(staging));
      await fs.writeFile(at(staging + '/unrelated'), 'untouched');
    }
    const expected = await fs.readFile(at(lockPath));
    const unlink = t.mock.method(fs, 'unlink');
    await assert.rejects(sync.releaseSyncLock(owner), err('RECOVERY_REQUIRED'));
    assert.equal(unlink.mock.callCount(), 0);
    assert.deepEqual(await fs.readFile(at(lockPath)), expected);
    if (update === 'staging') assert.equal(await fs.readFile(at(staging + '/unrelated'), 'utf8'), 'untouched');
  });
}

for (const phase of ['publication', 'release']) {
  for (const change of ['journal', 'staging']) {
    test('late ' + change + ' during ' + phase + ' blocks without cleanup', async t => {
      const {root, at, write} = await fixture(t);
      const owner = phase === 'release' ? await sync.acquireSyncLock(root) : undefined;
      const open = fs.open;
      let injected = false;
      t.mock.method(fs, 'open', async (name, flags, ...args) => {
        const handle = await open(name, flags, ...args);
        if (!injected && name === at(lockPath) && (phase === 'release' ? typeof flags === 'number' : flags === 'wx')) {
          const close = handle.close.bind(handle);
          handle.close = async () => {
            await close();
            if (change === 'journal') await write(statePath, state());
            else await fs.mkdir(at(staging));
            injected = true;
          };
        }
        return handle;
      });
      const unlink = t.mock.method(fs, 'unlink');
      const operation = owner ? sync.releaseSyncLock(owner) : sync.acquireSyncLock(root);
      await assert.rejects(operation, err('RECOVERY_REQUIRED'));
      assert.equal(injected, true);
      assert.equal(unlink.mock.callCount(), 0);
      assert.ok((await fs.stat(at(lockPath))).size > 0);
    });
  }
}

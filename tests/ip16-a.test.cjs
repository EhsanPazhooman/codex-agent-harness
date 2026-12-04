const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { spawnSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const {
  inspectInstallationAssets, parseManifest, planInstallation, readManifest, serializeManifest, validateManifest,
} = require('../dist/installer');
const { inspectPackage } = require('../dist/installer/assets');
const { ObservationBudget } = require('../dist/installer/observation');
const { hashBytes } = require('../dist/infrastructure/hashing');
const { serializeYaml, YAML_MAX_BYTES } = require('../dist/infrastructure/yaml');
const { validateConfig } = require('../dist/config/validation');
const { inspectSyncState } = require('../dist/sync');

const repo = path.join(__dirname, '..');
const version = require('../package.json').version;
const config = {schema_version: 1, source: {include: ['src/**']}};
const digest = 'sha256:' + 'a'.repeat(64);
const manifestPath = '.harness/manifest.yaml';
const contract = '.harness/semantic-contract.md';
const skill = '.agents/skills/project-sync/SKILL.md';
const assets = new Map([
  ['.gitignore', null], ['harness.yaml', null], ['AGENTS.md', 'templates/AGENTS.md'],
  [contract, 'docs/semantic-contract.md'],
  ...['bootstrap', 'develop', 'requirements', 'review', 'sync'].map(name => {
    const leaf = `.agents/skills/project-${name}/SKILL.md`;
    return [leaf, 'templates/' + leaf];
  }),
  ...['.codex/hooks.json', '.codex/hooks/io.cjs', '.codex/hooks/session-start.cjs', '.codex/hooks/stop.cjs',
    '.codex/rules/harness.rules'].map(leaf => [leaf, 'templates/' + leaf]),
]);
const ignore = '/.harness/coverage.yaml\n/.harness/index.yaml\n/.harness/source-graph.yaml\n' +
  '/.harness/source-inventory.yaml\n/.harness/source-snapshot.yaml\n/.harness/sync-staging/\n' +
  '/.harness/sync-state.lock.yaml\n/.harness/sync-state.yaml\n';
const entry = (path = skill, owner = 'framework', installed_hash = digest) => ({path, owner, installed_hash});
const record = (files = [], framework_version = version) => ({schema_version: 1, framework_version, files});

async function fixture(t) {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ip16 a-')));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  const at = relative => path.join(root, relative);
  const put = async (relative, bytes) => {
    await fs.mkdir(path.dirname(at(relative)), {recursive: true});
    await fs.writeFile(at(relative), bytes);
  };
  return {root, at, put};
}

async function inventory(root) {
  const facts = [];
  async function visit(relative) {
    const absolute = path.join(root, relative);
    const info = await fs.lstat(absolute);
    if (info.isSymbolicLink()) facts.push([relative, 'link', await fs.readlink(absolute)]);
    else if (info.isDirectory()) {
      facts.push([relative, 'dir']);
      for (const leaf of (await fs.readdir(absolute)).sort()) await visit(path.posix.join(relative, leaf));
    } else facts.push([relative, 'file', hashBytes(await fs.readFile(absolute))]);
  }
  await visit('');
  return facts;
}

async function preserved(f, run) {
  const before = await inventory(f.root);
  try { return await run(); }
  finally { assert.deepEqual(await inventory(f.root), before); }
}

const row = (plan, path) => plan.destinations.find(asset => asset.path === path);

test('IP-16-A manifest round-trips deterministically with detached sorted ownership records', async t => {
  const f = await fixture(t);
  const input = record([entry('harness.yaml', 'shared'), entry(contract)]);
  const expected = record([entry(contract), entry('harness.yaml', 'shared')]);
  const validated = validateManifest(input);
  assert.deepEqual(validated, expected);
  assert.equal(serializeManifest(input), serializeManifest(expected));
  assert.deepEqual(parseManifest(Buffer.from(serializeManifest(input))), expected);
  input.files[0].path = 'private';
  assert.deepEqual(validated, expected);
  assert.ok(Object.isFrozen(validated.files[0]));
  assert.equal(await readManifest(f.root), null);
  const yaml = serializeManifest(expected).replaceAll('\n', '\r\n');
  await f.put(manifestPath, yaml);
  assert.deepEqual(await preserved(f, () => readManifest(f.root)), {
    manifest: expected, hash: hashBytes(Buffer.from(yaml)),
  });
  for (const value of ['0.1.0', '99.12.0', '1.2.3-rc.2+001.build', '1.0.0-01x']) {
    assert.equal(validateManifest(record([], value)).framework_version, value);
  }
});

test('IP-16-A manifest rejects schema, version, path, owner, hash and catalog violations', () => {
  assert.throws(() => validateManifest({...record(), schema_version: 2}), {code: 'UNSUPPORTED_SCHEMA_VERSION'});
  const invalid = [
    { ...record(), schema_version: '1' }, {...record(), extra: true},
    ...['1.2', '01.2.3', '1.2.3-01', '1.2.3-rc..2', '1.2.3+', '1.2.3\n', '1.2.' + '1'.repeat(125)]
      .map(value => record([], value)),
    ...['/tmp/a', '../harness.yaml', 'C:/x', 'a:stream', 'CON', '.codex\\hooks.json', './AGENTS.md',
      '.agents//skills/project-sync/SKILL.md', manifestPath, '.codex/config.toml', '.harness/source-snapshot.yaml']
      .map(value => record([entry(value)])),
    ...['user', 'unknown', 'shared'].map(owner => record([entry(skill, owner)])),
    record([entry('AGENTS.md')]), record([entry(), entry()]), record([entry(), entry(skill.toUpperCase())]),
    record([entry(skill, 'framework', digest.toUpperCase())]), record([entry(skill, 'framework', digest + '\n')]),
    record([{...entry(), content: 'extra'}]), record(Array.from({length: 15}, () => entry())),
  ];
  for (const value of invalid) assert.throws(() => validateManifest(value), {code: 'INVALID_MANIFEST'});
});

test('IP-16-A manifest refuses exotic input, ambiguous YAML and invalid UTF-8 within fixed budgets', () => {
  let invoked = false;
  const getter = Object.defineProperty(record(), 'files', {get() { invoked = true; return []; }});
  const cycle = record();
  cycle.files.push(cycle);
  const sparse = record(Array(1));
  const proxy = new Proxy(entry(), {ownKeys() { invoked = true; return []; }});
  for (const value of [getter, cycle, sparse, new Date(), Object.create(record()), Buffer.from('data'), record([proxy])]) {
    assert.throws(() => serializeManifest(value), {code: 'INVALID_MANIFEST'});
  }
  assert.equal(invoked, false);
  for (const value of [
    'schema_version: 1\nschema_version: 1\n', 'files: &x []\ncopy: *x', 'files: !!seq []',
    '%YAML 1.1\n---\nfiles: []', '{}\n---\n{}', '# \ud800\n' + serializeManifest(record()), Buffer.from([0xc3, 0x28]),
  ]) assert.throws(() => parseManifest(value), {code: 'INVALID_MANIFEST'});
  assert.throws(() => parseManifest(Buffer.alloc(YAML_MAX_BYTES + 1)), {code: 'YAML_LIMIT'});
});

test('IP-16-A fixed asset catalog is module-relative, exact and based on raw bytes', async t => {
  const f = await fixture(t);
  await f.put('package.json', '{"version":"9.9.9","scripts":{"postinstall":"exit 42"}}');
  await f.put('templates/AGENTS.md', 'private target content');
  const installer = path.join(repo, 'dist', 'installer');
  const child = spawnSync(process.execPath, ['-e',
    'require(process.argv[1]).inspectInstallationAssets().then(x=>console.log(JSON.stringify(x)))', installer],
  {cwd: f.root, encoding: 'utf8', timeout: 10000});
  assert.equal(child.status, 0, child.stderr);
  const result = await inspectInstallationAssets();
  assert.deepEqual(JSON.parse(child.stdout), result);
  assert.equal(result.frameworkVersion, version);
  assert.deepEqual(result.assets.map(asset => asset.path), [...assets.keys()].sort());
  for (const asset of result.assets) {
    assert.equal(asset.source, assets.get(asset.path));
    assert.equal(asset.group, asset.path.startsWith('.codex/') ? 'native' : 'core');
    assert.equal(asset.owner, ['harness.yaml', 'AGENTS.md', '.gitignore'].includes(asset.path) ? 'shared' : 'framework');
    assert.equal(asset.hash, asset.source ? hashBytes(await fs.readFile(path.join(repo, asset.source))) : null);
    assert.equal(asset.issue, null);
  }
  assert.ok(Object.isFrozen(result.assets[0]));
});

test('IP-16-A synthetic package rejects missing, nonregular, oversized and invalid-byte resources', async t => {
  const f = await fixture(t);
  await f.put('package.json', '{"version":"0.1.0"}');
  await f.put('templates/AGENTS.md', 'line one\r\nline two\r\n');
  await f.put('templates/.codex/hooks.json', Buffer.from([0xff]));
  await f.put('templates/.codex/hooks/io.cjs', Buffer.alloc(YAML_MAX_BYTES + 1));
  await fs.mkdir(f.at('templates/.codex/hooks/stop.cjs'));
  const pkg = await preserved(f, () => inspectPackage(f.root, new ObservationBudget()));
  const find = leaf => pkg.assets.find(asset => asset.path === leaf);
  assert.equal(pkg.frameworkVersion, '0.1.0');
  assert.equal(find('AGENTS.md').hash, hashBytes(Buffer.from('line one\r\nline two\r\n')));
  for (const leaf of [contract, '.codex/hooks.json', '.codex/hooks/stop.cjs']) {
    assert.equal(find(leaf).issue, 'ASSET_UNAVAILABLE');
    assert.equal(find(leaf).hash, null);
  }
  assert.equal(find('.codex/hooks/io.cjs').issue, 'INSTALL_OBSERVATION_LIMIT');
});

test('IP-16-A fresh plan proposes only core creation and returns deterministic detached evidence', async t => {
  const f = await fixture(t);
  const input = structuredClone(config);
  const pending = planInstallation(f.root, input);
  input.source.include.push('private/**');
  const result = await pending;
  assert.deepEqual(await preserved(f, () => planInstallation(f.root, config)), result);
  assert.deepEqual(await fs.readdir(f.root), []);
  assert.deepEqual(result.manifest, {state: 'absent', frameworkVersion: null, currentHash: null, action: 'create'});
  assert.equal(result.coreEligible, true);
  assert.equal(result.completeInstallationVerified, false);
  assert.equal(result.syncState, 'clear');
  assert.deepEqual(result.blockers, []);
  assert.deepEqual(result.manualReview, []);
  assert.equal(result.suggestedIgnoreBlock, ignore);
  assert.equal(row(result, '.gitignore').candidateHash, hashBytes(Buffer.from(ignore)));
  assert.equal(row(result, 'harness.yaml').candidateHash, hashBytes(Buffer.from(serializeYaml(validateConfig(config)))));
  assert.equal(result.nativeDeferred.length, 5);
  assert.deepEqual(result.destinations.map(item => item.action), result.destinations.map(item =>
    item.group === 'native' ? 'deferred' : 'create'));
  assert.deepEqual(result.requiredDirectories, ['.agents', '.agents/skills',
    ...['bootstrap', 'develop', 'requirements', 'review', 'sync'].map(name => `.agents/skills/project-${name}`), '.harness']);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.destinations[0]));
  assert.equal(Reflect.set(result.destinations[0], 'candidateHash', digest), false);
  assert.ok(!JSON.stringify(result).includes(f.root));
});

test('IP-16-A explicit config policy distinguishes missing, invalid and empty scope', async t => {
  const f = await fixture(t);
  for (const [input, code, state] of [[undefined, 'MISSING_CONFIG', 'absent'],
    [{...config, source: {include: ['../private']}}, 'INVALID_CONFIG', 'invalid']]) {
    const result = await preserved(f, () => planInstallation(f.root, input));
    assert.deepEqual(result.blockers, [{path: 'harness.yaml', code}]);
    assert.equal(result.configuration.state, state);
    assert.equal(result.coreEligible, false);
  }
  const result = await preserved(f, () => planInstallation(f.root, {schema_version: 1, source: {include: []}}));
  assert.equal(result.coreEligible, true);
  assert.deepEqual(result.configuration, {state: 'provided', emptyScope: true});
  assert.deepEqual(result.warnings, [{path: 'harness.yaml', code: 'EMPTY_SOURCE_SCOPE'}]);
});

test('IP-16-A existing config and shared bytes are preserved and identical unowned framework files conflict', async t => {
  const f = await fixture(t);
  const yaml = Buffer.from('# developer comment\r\nschema_version: 1\r\nsource: {include: ["src/**"]}\r\n');
  await f.put('harness.yaml', yaml);
  await f.put('AGENTS.md', await fs.readFile(path.join(repo, 'templates/AGENTS.md')));
  await f.put('.gitignore', '# local\r\n/tmp/\r\n');
  await f.put(skill, await fs.readFile(path.join(repo, 'templates', skill)));
  await f.put('.codex/hooks.json', 'native developer data');
  await f.put('.codex/config.toml', 'private Native settings');
  await f.put('src/project.cjs', 'throw Error("must not execute");');
  await f.put('.env', 'PRIVATE_SENTINEL');
  await f.put('package.json', 'private target package');
  const open = fs.open;
  const spy = t.mock.method(fs, 'open', (absolute, ...args) => {
    if (absolute.startsWith(f.root + path.sep)) {
      assert.ok(['harness.yaml', 'AGENTS.md', '.gitignore', skill, '.codex/hooks.json']
        .some(leaf => absolute === f.at(leaf)), 'read outside the selected catalog');
      assert.equal(typeof args[0], 'number');
      assert.equal(args[0] & 3, 0);
    }
    return open(absolute, ...args);
  });
  const result = await preserved(f, () => planInstallation(f.root, config));
  assert.ok(spy.mock.callCount() > 0);
  assert.equal(result.coreEligible, false);
  assert.deepEqual(result.blockers, [{path: skill, code: 'OWNERSHIP_CONFLICT'}]);
  assert.deepEqual(result.manualReview, [
    {path: '.gitignore', code: 'REVIEW_IGNORE_BLOCK'}, {path: 'AGENTS.md', code: 'REVIEW_PROJECT_INSTRUCTIONS'},
  ]);
  assert.equal(row(result, 'AGENTS.md').ownership, 'unowned');
  assert.equal(row(result, 'AGENTS.md').action, 'preserve');
  assert.equal(row(result, skill).currentHash, row(result, skill).candidateHash);
  assert.equal(row(result, skill).installedHash, null);
  assert.equal(row(result, 'harness.yaml').currentHash, hashBytes(yaml));
  assert.equal(row(result, 'harness.yaml').candidateHash, hashBytes(yaml));
  assert.equal(row(result, '.codex/hooks.json').reason, 'OWNERSHIP_CONFLICT');
  assert.equal(row(result, '.codex/hooks.json').action, 'deferred');
  const conflicting = await preserved(f, () => planInstallation(f.root, {...config, source: {include: ['other/**']}}));
  assert.deepEqual(conflicting.blockers.at(-1), {path: 'harness.yaml', code: 'CONFIG_CONFLICT'});
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_SENTINEL|developer comment|Native settings|src\/\*\*/);
  await f.put('harness.yaml', 'schema_version: 1\nsource: &x {include: []}\n');
  const invalid = await preserved(f, () => planInstallation(f.root, config));
  assert.equal(invalid.configuration.state, 'invalid');
  assert.deepEqual(invalid.blockers.at(-1), {path: 'harness.yaml', code: 'INVALID_CONFIG'});
});

test('IP-16-A installed fixture distinguishes no-op, shared drift, missing and changed owned files', async t => {
  const f = await fixture(t);
  const records = [];
  for (const [leaf, source] of assets) {
    if (leaf.startsWith('.codex/')) continue;
    const shared = ['.gitignore', 'AGENTS.md', 'harness.yaml'].includes(leaf);
    const bytes = source ? await fs.readFile(path.join(repo, source)) :
      Buffer.from(leaf === '.gitignore' ? ignore : serializeYaml(config));
    await f.put(leaf, bytes);
    records.push(entry(leaf, shared ? 'shared' : 'framework', hashBytes(bytes)));
  }
  await f.put(manifestPath, serializeManifest(record(records)));
  const first = await preserved(f, () => planInstallation(f.root));
  assert.deepEqual(await preserved(f, () => planInstallation(f.root)), first);
  assert.equal(first.manifest.action, 'keep');
  assert.deepEqual(first.blockers, []);
  assert.deepEqual(first.requiredDirectories, []);
  assert.equal(row(first, skill).action, 'keep');
  assert.equal(row(first, skill).currentHash, row(first, skill).installedHash);
  assert.equal(row(first, skill).currentHash, row(first, skill).candidateHash);
  assert.equal(first.destinations.filter(item => item.action === 'create').length, 0);
  await f.put('harness.yaml', '# developer scope\n' + serializeYaml({...config, source: {include: []}}));
  await f.put(skill, 'changed framework');
  await fs.unlink(f.at(contract));
  await fs.unlink(f.at('.gitignore'));
  const changed = await preserved(f, () => planInstallation(f.root));
  assert.deepEqual(changed.blockers, [{path: skill, code: 'OWNED_FILE_CHANGED'},
    {path: '.gitignore', code: 'MISSING_OWNED_FILE'}, {path: contract, code: 'MISSING_OWNED_FILE'}]);
  assert.equal(row(changed, 'harness.yaml').reason, 'SHARED_DRIFT');
  assert.equal(row(changed, 'harness.yaml').action, 'preserve');
  assert.equal(row(changed, '.gitignore').ownership, 'shared');
  assert.equal(changed.configuration.emptyScope, true);
  assert.notDeepEqual(first, changed);
});

test('IP-16-A package hash mismatch, upgrade and bad manifest prevent init assumptions', async t => {
  const f = await fixture(t);
  await f.put(skill, 'old template');
  const actual = hashBytes(Buffer.from('old template'));
  await f.put(manifestPath, serializeManifest(record([entry(skill, 'framework', actual)])));
  const mismatch = await preserved(f, () => planInstallation(f.root, config));
  assert.equal(row(mismatch, skill).reason, 'PACKAGE_HASH_MISMATCH');
  assert.equal(mismatch.coreEligible, false);
  for (const [data, state, code] of [
    [serializeManifest(record([], '9.0.0')), 'upgrade_required', 'UPGRADE_REQUIRED'],
    [serializeYaml({...record(), schema_version: 2}), 'unsupported', 'UNSUPPORTED_SCHEMA_VERSION'],
    ['secret invalid data', 'invalid', 'INVALID_MANIFEST'],
  ]) {
    await f.put(manifestPath, data);
    const result = await preserved(f, () => planInstallation(f.root, config));
    assert.deepEqual(result.blockers, [{path: manifestPath, code}]);
    assert.equal(result.manifest.state, state);
    assert.equal(result.manifest.action, 'blocked');
    assert.equal(result.coreEligible, false);
    assert.equal(result.destinations.filter(item => item.action === 'create').length, 0);
  }
  await fs.unlink(f.at(skill));
  await f.put(manifestPath, serializeManifest(record()));
  const additions = await preserved(f, () => planInstallation(f.root, config));
  assert.equal(additions.coreEligible, true);
  assert.equal(additions.manifest.action, 'record_additions');
});

test('IP-16-A real Sync read gate observes history, lock and recovery alongside unread managed data', async t => {
  const f = await fixture(t);
  const {dev, ino} = await fs.stat(f.root, {bigint: true});
  const transaction_id = 'ab'.repeat(16);
  const state = {schema_version: 1, transaction_id, plan_hash: digest, status: 'pending', phase: 'completed',
    recovery_required: false, outcome: 'committed'};
  await f.put('.harness/sync-state.yaml', serializeYaml(state));
  await f.put('.harness/source-snapshot.yaml', 'unread baseline bytes');
  await f.put('project-knowledge/global.yaml', 'unread semantic bytes');
  const originalOpen = fs.open;
  t.mock.method(fs, 'open', (filename, flags, ...args) => {
    for (const leaf of ['project-knowledge/global.yaml', '.harness/source-snapshot.yaml']) assert.notEqual(filename, f.at(leaf));
    assert.equal(flags & 3, 0);
    return originalOpen(filename, flags, ...args);
  });
  const clear = await preserved(f, () => planInstallation(f.root, config));
  assert.deepEqual(clear.managedData.filter(item => item.state === 'present').map(item => item.path),
    ['.harness/source-snapshot.yaml', '.harness/sync-state.yaml', 'project-knowledge']);
  assert.equal(clear.syncState, 'clear');
  assert.equal(clear.coreEligible, true);
  await f.put('.harness/sync-state.lock.yaml', serializeYaml({
    schema_version: 1, transaction_id, root_identity: {dev: String(dev), ino: String(ino)}, pid: 123,
  }));
  assert.equal((await inspectSyncState({canonical: f.root})).status, 'locked');
  const locked = await preserved(f, () => planInstallation(f.root, config));
  assert.equal(locked.syncState, 'locked');
  assert.deepEqual(locked.blockers, [{code: 'SYNC_LOCKED'}]);
  await fs.unlink(f.at('.harness/sync-state.lock.yaml'));
  await f.put('.harness/sync-state.yaml', 'invalid recovery evidence');
  const recovery = await preserved(f, () => planInstallation(f.root, config));
  assert.equal(recovery.syncState, 'recovery_required');
  assert.deepEqual(recovery.blockers, [{code: 'RECOVERY_REQUIRED'}]);
  for (const result of [locked, recovery]) {
    assert.equal(result.coreEligible, false);
    assert.doesNotMatch(JSON.stringify(result), /unread|abababab/);
  }
});

test('IP-16-A rejects unsafe root and detects wrong-case, unsafe parent and nonregular leaf', async t => {
  const f = await fixture(t);
  for (const root of [path.parse(f.root).root, await fs.realpath(repo), '.', f.root + path.sep + '.', f.at('absent')]) {
    await assert.rejects(planInstallation(root, config), {code: 'UNSAFE_INSTALL_PATH'});
  }
  await f.put('.agents', 'wrong parent type');
  await f.put('agents.md', 'wrong spelling');
  await fs.mkdir(f.at('.gitignore'));
  await fs.mkdir(f.at(manifestPath), {recursive: true});
  const result = await preserved(f, () => planInstallation(f.root, config));
  for (const leaf of [skill, 'AGENTS.md', '.gitignore', manifestPath]) {
    assert.ok(result.blockers.some(item => item.path === leaf && item.code === 'UNSAFE_INSTALL_PATH'));
  }
  assert.equal(result.manifest.state, 'unreadable');
  await assert.rejects(readManifest(f.root), {code: 'UNSAFE_INSTALL_PATH'});
});

test('IP-16-A distinct case-fold collisions are rejected when the filesystem exposes both names', async t => {
  const f = await fixture(t);
  await f.put('AGENTS.md', 'one');
  await f.put('agents.md', 'two');
  if ((await fs.readdir(f.root)).length !== 2) return t.skip('filesystem stores the two spellings as one entry');
  const plan = await preserved(f, () => planInstallation(f.root, config));
  assert.ok(plan.blockers.some(item => item.path === 'AGENTS.md' && item.code === 'UNSAFE_INSTALL_PATH'));
  assert.equal(row(plan, 'AGENTS.md').currentHash, null);
});

test('IP-16-A linked destination leaves and parents never authorize access to sentinel bytes', async t => {
  const f = await fixture(t);
  await f.put('sentinel/private', 'private linked bytes');
  await fs.link(f.at('sentinel/private'), f.at('AGENTS.md'));
  const linked = [];
  for (const [target, leaf, kind] of [['sentinel', '.agents', process.platform === 'win32' ? 'junction' : 'dir'],
    ['sentinel/private', '.gitignore', 'file']]) {
    try { await fs.symlink(f.at(target), f.at(leaf), kind); linked.push(leaf); }
    catch (error) {
      if (!['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP'].includes(error.code)) throw error;
      t.diagnostic(`${kind} link subcase unavailable (${error.code})`);
    }
  }
  const result = await preserved(f, () => planInstallation(f.root, config));
  for (const leaf of ['AGENTS.md', ...linked.map(name => name === '.agents' ? skill : name)]) {
    assert.ok(result.blockers.some(item => item.path === leaf && item.code === 'UNSAFE_INSTALL_PATH'));
    assert.equal(row(result, leaf).currentHash, null);
  }
  if (linked.includes('.agents')) await assert.rejects(planInstallation(f.at('.agents'), config), {code: 'UNSAFE_INSTALL_PATH'});
});

test('IP-16-A denied metadata and bounded file/directory reads fail closed', async t => {
  const f = await fixture(t);
  await f.put(skill, 'not readable');
  await f.put('.gitignore', Buffer.alloc(YAML_MAX_BYTES + 1));
  const opendir = fs.opendir;
  const spy = t.mock.method(fs, 'opendir', async (absolute, ...args) => {
    if (absolute === f.at('.agents')) throw Object.assign(new Error('private error'), {code: 'EACCES'});
    return opendir(absolute, ...args);
  });
  const plan = await preserved(f, () => planInstallation(f.root, config));
  assert.ok(plan.blockers.some(item => item.path === skill && item.code === 'UNSAFE_INSTALL_PATH'));
  assert.deepEqual(plan.blockers.at(-1), {path: '.gitignore', code: 'INSTALL_OBSERVATION_LIMIT'});
  assert.doesNotMatch(JSON.stringify(plan), /private error/);
  spy.mock.restore();
  const over = t.mock.method(fs, 'opendir', async (absolute, ...args) => {
    if (absolute !== f.at('.agents')) return opendir(absolute, ...args);
    let remaining = 9000;
    return {read: async () => remaining-- > 0 ? {name: Buffer.from('bounded-probe')} : null, close: async () => {}};
  });
  const large = await preserved(f, () => planInstallation(f.root, config));
  assert.ok(large.blockers.some(item => item.path === skill && item.code === 'INSTALL_OBSERVATION_LIMIT'));
  assert.ok(over.mock.callCount() > 0);
  over.mock.restore();
  for (const leaf of [...assets.keys()].filter(name => name.startsWith('.codex/') || name.endsWith('/SKILL.md'))) {
    await f.put(leaf, Buffer.alloc(YAML_MAX_BYTES, 0x61));
  }
  const total = await preserved(f, () => planInstallation(f.root, config));
  assert.ok(total.blockers.some(item => item.path.startsWith('.codex/') && item.code === 'INSTALL_OBSERVATION_LIMIT'));
});

test('IP-16-A changing observed bytes during a plan yields safe refusal and a fresh plan observes replacement', async t => {
  const f = await fixture(t);
  await f.put('AGENTS.md', 'prior');
  const open = fs.open;
  let replaced = false;
  const spy = t.mock.method(fs, 'open', async (absolute, ...args) => {
    if (absolute === f.at('AGENTS.md') && !replaced) {
      replaced = true;
      await f.put('AGENTS.md', 'changed by fixture');
    }
    return open(absolute, ...args);
  });
  await assert.rejects(planInstallation(f.root, config), {code: 'UNSAFE_INSTALL_PATH'});
  assert.equal(replaced, true);
  spy.mock.restore();
  const next = await preserved(f, () => planInstallation(f.root, config));
  assert.equal(row(next, 'AGENTS.md').currentHash, hashBytes(Buffer.from('changed by fixture')));
});

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const childProcess = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const installer = require('../dist/installer');
const sync = require('../dist/sync');
const upgrade = require('../dist/upgrade');
const migration = require('../dist/migration');
const { observeUpgrade, observeUpgradeFixture } = require('../dist/upgrade/planner');
const { CATALOG, MANIFEST_PATH, PACKAGE_DIRECTORY } = require('../dist/installer/catalog');
const { hashBytes } = require('../dist/infrastructure/hashing');
const { serializeYaml } = require('../dist/infrastructure/yaml');

const config = {schema_version: 1, source: {include: []}};
const framework = CATALOG.filter(row => row.group === 'core' && row.owner === 'framework');
const native = CATALOG.filter(row => row.group === 'native');
const skill = framework[0].path;
const semantic = '.harness/semantic-contract.md';
const statePath = '.harness/sync-state.yaml';
const fixtureVersion = '0.2.1-fixture';
const digest = value => hashBytes(Buffer.from(value));
const has = (plan, code, name) => plan.blockers.some(item => item.code === code && (!name || item.path === name));
const row = (plan, name) => plan.resources.find(item => item.path === name);
const denied = () => Object.assign(new Error('private fixture error'), {code: 'EACCES'});
const state = label => serializeYaml({schema_version: 1, transaction_id: 'a'.repeat(32),
  plan_hash: digest(label), status: 'pending', phase: 'completed', recovery_required: false, outcome: 'committed'});

async function fixture(t) {
  const tmp = await fs.realpath(os.tmpdir());
  const root = await fs.realpath(await fs.mkdtemp(path.join(tmp, 'ip17-a-fixture-')));
  assert.equal(path.dirname(root), tmp);
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  const at = name => path.join(root, name);
  const put = async (name, bytes) => {
    await fs.mkdir(path.dirname(at(name)), {recursive: true});
    await fs.writeFile(at(name), bytes);
  };
  const read = name => fs.readFile(at(name));
  const remove = name => fs.unlink(at(name));
  return {root, at, put, read, remove};
}

async function installed(t, unowned = false) {
  const f = await fixture(t);
  if (unowned) await f.put('AGENTS.md', 'Fixture instructions\r\n');
  const preview = await installer.previewCoreInstallation(f.root, config);
  const review = unowned ? {fingerprint: preview.reviewFingerprint, reason: 'Fixture shared bytes reviewed.'} : undefined;
  assert.equal((await installer.installCore(f.root, config, review)).outcome, 'installed');
  return f;
}

async function packageFixture(t, version = fixtureVersion) {
  const f = await fixture(t);
  await f.put('package.json', JSON.stringify({version}));
  for (const {source} of CATALOG) {
    if (source) await f.put(source, await fs.readFile(path.join(PACKAGE_DIRECTORY, source)));
  }
  return f;
}

async function snapshot(f) {
  const facts = [];
  async function visit(name) {
    const stat = await fs.lstat(f.at(name), {bigint: true});
    const stamp = [stat.dev, stat.ino, stat.mode, stat.nlink, stat.mtimeNs, stat.ctimeNs].map(String);
    if (stat.isSymbolicLink()) facts.push([name, stamp, 'link', await fs.readlink(f.at(name))]);
    else if (stat.isDirectory()) {
      facts.push([name, stamp, 'directory']);
      for (const leaf of (await fs.readdir(f.at(name))).sort()) await visit(path.posix.join(name, leaf));
    } else facts.push([name, stamp, hashBytes(await f.read(name))]);
  }
  await visit('');
  return facts;
}

async function preserved(f, run = () => upgrade.planUpgrade(f.root)) {
  const before = await snapshot(f);
  const result = await run();
  assert.deepEqual(await snapshot(f), before);
  return result;
}

async function recordEvidence(name, data) {
  if (process.env.IP17_A_REVIEW_DIR) {
    await fs.writeFile(path.join(process.env.IP17_A_REVIEW_DIR, name + '.json'), JSON.stringify(data, null, 2) + '\n');
  }
}

function refused(plan, code, name) {
  assert.equal(plan.status, 'refused');
  assert.ok(has(plan, code, name), JSON.stringify(plan.blockers));
  assert.equal(plan.manifest.action, 'blocked');
  assert.equal(plan.manifest.candidateHash, null);
  assert.equal(plan.reviewFingerprint, null);
  assert.ok(plan.resources.every(item => item.action !== 'replace'));
}

async function changeManifest(f, change) {
  const manifest = structuredClone(installer.parseManifest(await f.read(MANIFEST_PATH)));
  change(manifest);
  await f.put(MANIFEST_PATH, installer.serializeManifest(manifest));
}

const sourceProfile = 'fixture-v1-contracts';
const targetProfile = 'fixture-changed-contracts';
const refs = () => migration.DATA_DOMAINS.map(domain => ({domain, version: 1}));
function compatibilityInput() {
  return {
    id: 'fixture-compatibility', profiles: [{id: sourceProfile, contracts: refs()}],
    releases: [{version: '0.2.0', manifestSchema: 1, profile: sourceProfile},
      {version: fixtureVersion, manifestSchema: 1, profile: sourceProfile}],
    edges: [{id: 'fixture-core-transition', from: '0.2.0', to: fixtureVersion, sourceManifestSchema: 1,
      targetManifestSchema: 1, sourceProfile, targetProfile: sourceProfile, review: 'fixture-review',
      dataCompatibility: 'same_profile', migrations: []}],
  };
}
const compatibility = (input = compatibilityInput(), routes = migration.MIGRATION_REGISTRY) =>
  upgrade.validateCompatibilityRegistry(input, routes);

function syntheticRoutes(count = 2) {
  const schemas = structuredClone(migration.MIGRATION_REGISTRY.schemas);
  const steps = [];
  for (let from = 1; from <= count; from++) {
    const to = from + 1;
    schemas.push({domain: 'configuration', version: to, contract: 'fixture-config-' + to, validator: 'fixture-validator-' + to});
    steps.push({id: 'fixture-step-' + from, domain: 'configuration', from, to,
      transformation: 'fixture-transform-' + from, preservation: 'fixture-preservation'});
  }
  return {id: 'fixture-routes', schemas, steps};
}

test('IP-17-A release identity and precedence share Manifest v1 admission', () => {
  const ordered = ['1.0.0-0', '1.0.0-2', '1.0.0-10', '1.0.0-99a', '1.0.0-alpha', '1.0.0-alpha.1',
    '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0'];
  for (const [i, version] of ordered.entries()) {
    assert.equal(upgrade.parseReleaseVersion(version).identity, version);
    assert.deepEqual(upgrade.compareReleaseVersions(version, version), {precedence: 0, exact: true});
    if (i) {
      assert.equal(upgrade.compareReleaseVersions(ordered[i - 1], version).precedence, -1);
      assert.equal(upgrade.compareReleaseVersions(version, ordered[i - 1]).precedence, 1);
    }
  }
  for (const [a, b] of [['9007199254740992.0.0', '9007199254740993.0.0'],
    ['1.0.0-9007199254740992', '1.0.0-9007199254740993'], ['9.0.0', '10.0.0']]) {
    assert.deepEqual(upgrade.compareReleaseVersions(a, b), {precedence: -1, exact: false});
  }
  assert.deepEqual(upgrade.compareReleaseVersions('1.0.0+00', '1.0.0+000'), {precedence: 0, exact: false});
  const max = '9'.repeat(124) + '.0.0';
  for (const value of [...ordered, max, '0.0.0-01a.-+001']) {
    assert.equal(installer.validateManifest({schema_version: 1, framework_version: value, files: []}).framework_version,
      upgrade.parseReleaseVersion(value).identity);
  }
  for (const value of [null, 1, {}, new String('1.0.0'), {identity: '1.0.0'}, '1.0.0\n', ' 1.0.0',
    '01.0.0', '1.00.0', '1.0.01', '1.0.0-01', '1.0.0-alpha..beta', '1.0.0+foo_bar', '1.0.0-',
    '1.0.0+', '1.0.0-Ã©', 'v1.0.0', '1.0', '9' + max]) {
    assert.throws(() => upgrade.parseReleaseVersion(value), {code: 'INVALID_RELEASE_VERSION'});
    assert.throws(() => installer.validateManifest({schema_version: 1, framework_version: value, files: []}), {code: 'INVALID_MANIFEST'});
  }
  assert.throws(() => upgrade.parseReleaseVersion('1.0.0+abc').build.push('edit'), TypeError);
});

test('IP-17-A production compatibility is exact and definitions reject ambiguous or inconsistent evidence', () => {
  const registry = upgrade.COMPATIBILITY_REGISTRY;
  assert.deepEqual(registry.releases.map(r => [r.version, r.manifestSchema, r.profile.id]), [['0.1.0', 1, 'accepted-v1-contracts'], ['0.2.0', 1, 'accepted-v1-contracts']]);
  assert.equal(registry.edges.length, 1);
  assert.equal(registry.migrations.steps.length, 0);
  const assess = (from, to, schema = 1, definition = registry) =>
    upgrade.assessCompatibility(definition, from, to, schema).code;
  assert.equal(assess('0.1.0', '0.2.0'), 'SUPPORTED_RESOURCE_TRANSITION');
  assert.equal(assess('0.2.0', '0.1.0'), 'RELEASE_DOWNGRADE');
  assert.equal(assess('0.2.0', '0.2.0'), 'RECOGNIZED_IDENTITY');
  assert.equal(assess(fixtureVersion, fixtureVersion), 'SOURCE_RELEASE_UNKNOWN');
  assert.equal(assess('0.2.0', fixtureVersion), 'TARGET_RELEASE_UNKNOWN');
  assert.equal(assess(fixtureVersion, '0.2.0'), 'RELEASE_DOWNGRADE');
  assert.equal(assess('0.2.0+fixture', '0.2.0'), 'DISTINCT_BUILD_IDENTITY');
  assert.equal(assess('0.2.0', null), 'PACKAGE_VERSION_UNAVAILABLE');
  assert.equal(assess('0.2.0', '0.2.0', 2), 'UNSUPPORTED_SCHEMA_VERSION');
  assert.equal(assess('0.2.0', '0.2.0', 1, {...registry}), 'INVALID_COMPATIBILITY_REGISTRY');
  const input = compatibilityInput();
  const valid = compatibility(input);
  input.profiles[0].contracts.reverse();
  input.releases.reverse();
  assert.deepEqual(compatibility(input), valid);
  input.edges[0].review = 'edited';
  assert.equal(valid.edges[0].review, 'fixture-review');
  assert.throws(() => { valid.releases[0].profile.contracts[0].version = 2; }, TypeError);
  assert.equal(assess('0.2.0', fixtureVersion, 1, valid), 'SUPPORTED_RESOURCE_TRANSITION');
  input.edges = [];
  assert.equal(assess('0.2.0', fixtureVersion, 1, compatibility(input)), 'UPGRADE_EDGE_UNAVAILABLE');
  for (const [edit, code] of [
    [d => d.releases.push(d.releases[0]), 'DUPLICATE_RELEASE'],
    [d => d.edges.push({...d.edges[0], id: 'duplicate'}), 'AMBIGUOUS_UPGRADE_EDGE'],
    [d => { d.edges[0].from = fixtureVersion; }, 'UPGRADE_EDGE_NOT_FORWARD'],
    [d => { [d.edges[0].from, d.edges[0].to] = [d.edges[0].to, d.edges[0].from]; }, 'UPGRADE_EDGE_NOT_FORWARD'],
    [d => { d.releases[1].version = d.edges[0].to = '0.2.0+fixture'; }, 'UPGRADE_EDGE_NOT_FORWARD'],
    [d => { d.edges[0].to = '3.0.0'; }, 'UNKNOWN_UPGRADE_RELEASE'],
    [d => { d.releases[1].profile = 'missing'; }, 'UNKNOWN_RELEASE_PROFILE'],
    [d => { d.edges[0].targetManifestSchema = 2; }, 'UPGRADE_EDGE_CONTRACT_MISMATCH'],
    [d => { d.edges[0].targetProfile = 'missing'; }, 'UPGRADE_EDGE_CONTRACT_MISMATCH'],
    [d => d.edges[0].migrations.push('configuration'), 'INCONSISTENT_MIGRATION_REQUIREMENTS'],
    [d => { d.profiles[0].contracts[0].version = 2; }, 'UNKNOWN_PROFILE_CONTRACT'],
    [d => d.profiles.push({...d.profiles[0], id: 'ambiguous'}), 'AMBIGUOUS_DATA_PROFILE'],
    [d => { d.edges[0].review = 'path/command'; }, 'INVALID_COMPATIBILITY_REGISTRY'],
    [d => Object.defineProperty(d.edges[0], 'review', {get: () => assert.fail('accessor executed')}), 'INVALID_COMPATIBILITY_REGISTRY'],
  ]) {
    const invalid = compatibilityInput();
    edit(invalid);
    assert.throws(() => compatibility(invalid), {code});
  }
});

test('IP-17-A migration routes compare bounded immutable descriptors without executing them', async () => {
  const current = migration.planMigrationRoute('knowledge-records', 1, 1);
  assert.equal(current.status, 'unchanged');
  assert.deepEqual(current.steps, []);
  assert.deepEqual(migration.MIGRATION_REGISTRY.schemas.map(s => [s.domain, s.version]),
    migration.DATA_DOMAINS.map(domain => [domain, 1]));
  for (const [domain, from, to, code] of [['manifest', 1, 1, 'UNKNOWN_DATA_DOMAIN'],
    ['configuration', 0, 0, 'UNSUPPORTED_DATA_VERSION'], ['configuration', 2, 2, 'UNSUPPORTED_DATA_VERSION'],
    ['configuration', '1', 1, 'UNSUPPORTED_DATA_VERSION'], ['configuration', 1, 65536, 'UNSUPPORTED_DATA_VERSION']]) {
    assert.deepEqual(migration.planMigrationRoute(domain, from, to), {status: 'unsupported', code});
  }
  const definition = syntheticRoutes();
  const trusted = migration.validateMigrationRegistry(definition);
  definition.steps.reverse();
  definition.schemas.reverse();
  assert.deepEqual(migration.validateMigrationRegistry(definition), trusted);
  definition.steps[0].transformation = 'changed-after-validation';
  const route = migration.resolveMigrationRoute(trusted, 'configuration', 1, 3);
  assert.equal(route.status, 'available');
  assert.deepEqual(route.steps.map(s => [s.id, s.from.version, s.to.version, s.transformation]), [
    ['fixture-step-1', 1, 2, 'fixture-transform-1'], ['fixture-step-2', 2, 3, 'fixture-transform-2'],
  ]);
  assert.throws(() => { route.steps[0].to.validator = 'changed'; }, TypeError);
  assert.deepEqual(migration.resolveMigrationRoute(trusted, 'configuration', 3, 1),
    {status: 'unavailable', code: 'MIGRATION_DOWNGRADE'});
  assert.deepEqual(migration.resolveMigrationRoute({...trusted}, 'configuration', 1, 1),
    {status: 'incompatible', code: 'INVALID_MIGRATION_REGISTRY'});
  const disconnected = syntheticRoutes();
  disconnected.steps.pop();
  assert.deepEqual(migration.resolveMigrationRoute(migration.validateMigrationRegistry(disconnected), 'configuration', 1, 3),
    {status: 'unavailable', code: 'MIGRATION_ROUTE_UNAVAILABLE'});
  for (const [edit, code] of [
    [d => d.steps.push({...d.steps[0], id: 'another'}), 'AMBIGUOUS_MIGRATION_ROUTE'],
    [d => { d.steps[1].id = d.steps[0].id; }, 'DUPLICATE_MIGRATION_STEP'],
    [d => { d.steps[1].to = 1; }, 'MIGRATION_NOT_FORWARD'],
    [d => { d.steps[0].to = 3; }, 'MIGRATION_CHAIN_GAP'],
    [d => { d.steps[0].domain = 'semantic-graph'; }, 'UNKNOWN_MIGRATION_ENDPOINT'],
    [d => d.schemas.push(d.schemas[0]), 'DUPLICATE_DATA_SCHEMA'],
    [d => { d.steps[0].transformation = () => assert.fail('transformation executed'); }, 'INVALID_MIGRATION_REGISTRY'],
    [d => { d.steps = new Proxy(d.steps, {ownKeys: () => assert.fail('proxy invoked')}); }, 'INVALID_MIGRATION_REGISTRY'],
    [d => { d.steps = [, d.steps[0]]; }, 'INVALID_MIGRATION_REGISTRY'],
  ]) {
    const invalid = syntheticRoutes();
    edit(invalid);
    assert.throws(() => migration.validateMigrationRegistry(invalid), {code});
  }
  const gap = syntheticRoutes(3);
  gap.steps.splice(1, 1);
  assert.throws(() => migration.validateMigrationRegistry(gap), {code: 'MIGRATION_CHAIN_GAP'});
  const max = migration.validateMigrationRegistry(syntheticRoutes(16));
  assert.equal(migration.resolveMigrationRoute(max, 'configuration', 1, 17).steps.length, 16);
  assert.throws(() => migration.validateMigrationRegistry(syntheticRoutes(17)), {code: 'MIGRATION_ROUTE_LIMIT'});
  await recordEvidence('synthetic-migration-route', {fixtureOnly: true, route});
});

test('IP-17-A production no-op preserves exact fixture bytes and ignores unrelated inputs', async t => {
  const f = await installed(t, true);
  const raw = Buffer.concat([Buffer.from('# Fixture raw CRLF comment\r\n'), await f.read(MANIFEST_PATH)]);
  await f.put(MANIFEST_PATH, raw);
  await f.put('.gitignore', '# Developer ignore policy\r\n');
  const fake = await packageFixture(t);
  for (const name of ['package.json', '.codex/config.toml', 'private.env', 'src/private.ts',
    '.git/config', 'node_modules/private/package.json', 'project-knowledge/private.yaml', '.harness/source-snapshot.yaml']) {
    await f.put(name, name === 'package.json' ? JSON.stringify({version: fixtureVersion}) : Buffer.from([255, 0, 128]));
  }
  const before = await snapshot(f);
  const unexpected = [];
  const watched = [];
  const denyPayload = ['package.json', '.codex/config.toml', 'private.env', 'src', '.git', 'node_modules',
    'project-knowledge/private.yaml', '.harness/source-snapshot.yaml'].map(f.at);
  function watch(target, method, forbidden) {
    const original = target[method];
    watched.push(t.mock.method(target, method, (...args) => {
      if (forbidden(...args)) {
        unexpected.push(method);
        throw denied();
      }
      return original(...args);
    }));
  }
  watch(fs, 'open', (name, flags) => Boolean(flags & 3) || denyPayload.some(leaf => name === leaf || name.startsWith(leaf + path.sep)));
  watch(fs, 'opendir', name => ['src', '.git', 'node_modules', 'project-knowledge'].map(f.at).includes(name));
  watch(fs, 'lstat', name => name === f.at('.codex/config.toml'));
  for (const method of ['writeFile', 'mkdir', 'rename', 'link', 'unlink', 'rm', 'readdir']) watch(fs, method, () => true);
  for (const method of ['spawn', 'execFile', 'spawnSync', 'execFileSync']) watch(childProcess, method, () => true);
  const cwd = process.cwd();
  let observed;
  try {
    process.chdir(fake.root);
    observed = await observeUpgrade(f.root);
    assert.deepEqual(await upgrade.planUpgrade(f.root, fake.root, compatibility()), observed.plan);
  } finally {
    process.chdir(cwd);
    for (const spy of watched) spy.mock.restore();
  }
  const {plan} = observed;
  assert.deepEqual(unexpected, []);
  assert.deepEqual(await snapshot(f), before);
  assert.equal(plan.status, 'unchanged');
  assert.equal(plan.sourceVersion, '0.2.0');
  assert.equal(plan.targetVersion, '0.2.0');
  assert.equal(plan.manifest.currentHash, hashBytes(raw));
  assert.equal(plan.manifest.action, 'keep');
  assert.deepEqual(observed.originalManifest, raw);
  assert.equal(observed.candidates.size, 0);
  assert.equal(plan.manifest.candidateHash, null);
  assert.equal(plan.reviewFingerprint, null);
  assert.equal(plan.nativeConfig, 'present');
  assert.equal(plan.state.upgradeStaging, 'absent');
  assert.equal(plan.state.installerRemnants, 'absent');
  assert.equal(plan.migration, 'none_declared');
  assert.equal(plan.datasetValidation, 'not_performed');
  assert.equal(row(plan, 'AGENTS.md').ownership, 'unowned');
  assert.equal(row(plan, '.gitignore').reason, 'SHARED_DRIFT');
  assert.deepEqual(plan.reviewItems.map(item => item.code), ['REVIEW_IGNORE_BLOCK', 'REVIEW_PROJECT_INSTRUCTIONS']);
  assert.deepEqual(plan.resources.map(item => item.path), CATALOG.map(item => item.path));
  assert.equal(plan.resources.filter(item => item.action === 'keep').length, 6);
  assert.throws(() => { plan.resources[0].action = 'replace'; }, TypeError);
  assert.doesNotMatch(JSON.stringify(plan), /private\.yaml|private\.env|fixture raw CRLF/);
  assert.ok(!JSON.stringify(plan).includes(JSON.stringify(f.root).slice(1, -1)));
  assert.equal(upgrade.observeUpgradeFixture, undefined);
  await recordEvidence('production-no-op', plan);
  await recordEvidence('fixture-preservation', {fixtureOnly: true, contentsAndMetadataUnchanged: true,
    snapshotEntryCount: before.length, unexpectedAccesses: unexpected, exactManifestHash: hashBytes(raw)});
});

test('IP-17-A manifest, config, ownership and package metadata refusals preserve the target', async t => {
  const f = await installed(t);
  const manifest = await f.read(MANIFEST_PATH);
  const configBytes = await f.read('harness.yaml');
  const skillBytes = await f.read(skill);
  const agentsBytes = await f.read('AGENTS.md');
  const check = async (code, name) => refused(await preserved(f), code, name);
  await f.remove(MANIFEST_PATH);
  await check('MISSING_MANIFEST', MANIFEST_PATH);
  await f.put(MANIFEST_PATH, 'schema_version: 1\nschema_version: 1\n');
  await check('INVALID_MANIFEST', MANIFEST_PATH);
  await f.put(MANIFEST_PATH, Buffer.from([255]));
  await check('INVALID_MANIFEST', MANIFEST_PATH);
  await f.put(MANIFEST_PATH, 'schema_version: 2\nframework_version: 0.2.0\nfiles: []\n');
  const unsupported = await preserved(f);
  refused(unsupported, 'UNSUPPORTED_SCHEMA_VERSION', MANIFEST_PATH);
  assert.equal(unsupported.manifest.schemaVersion, 2);
  await recordEvidence('production-refusal', unsupported);
  await f.put(MANIFEST_PATH, manifest);
  for (const [value, code] of [['0.0.9', 'SOURCE_RELEASE_UNKNOWN'], ['0.2.9', 'RELEASE_DOWNGRADE'],
    ['0.2.0+alternate', 'DISTINCT_BUILD_IDENTITY']]) {
    await changeManifest(f, m => { m.framework_version = value; });
    await check(code);
  }
  await f.put(MANIFEST_PATH, manifest);
  const open = fs.open;
  for (const [leaf, code] of [[f.at(MANIFEST_PATH), 'MANIFEST_UNREADABLE'], [f.at('harness.yaml'), 'CONFIG_UNREADABLE'],
    [path.join(PACKAGE_DIRECTORY, 'package.json'), 'PACKAGE_VERSION_UNAVAILABLE']]) {
    const spy = t.mock.method(fs, 'open', (name, ...args) => {
      if (name === leaf) throw denied();
      return open(name, ...args);
    });
    try { await check(code); } finally { spy.mock.restore(); }
  }
  await f.remove('harness.yaml');
  await check('MISSING_OWNED_FILE', 'harness.yaml');
  for (const invalid of ['schema_version: 1\nsource: {include: false}\n', Buffer.from([255])]) {
    await f.put('harness.yaml', invalid);
    await check('INVALID_CONFIG', 'harness.yaml');
  }
  await f.put('harness.yaml', configBytes);
  await f.remove('AGENTS.md');
  await check('MISSING_OWNED_FILE', 'AGENTS.md');
  await changeManifest(f, m => { m.files = m.files.filter(entry => entry.path !== 'AGENTS.md'); });
  await check('CORE_FILE_MISSING', 'AGENTS.md');
  await f.put('AGENTS.md', agentsBytes);
  await f.put(MANIFEST_PATH, manifest);
  await f.remove(skill);
  await check('MISSING_OWNED_FILE', skill);
  await changeManifest(f, m => { m.files = m.files.filter(entry => entry.path !== skill); });
  await check('CORE_FILE_MISSING', skill);
  await f.put(skill, skillBytes);
  await check('OWNERSHIP_CONFLICT', skill);
  await f.put(MANIFEST_PATH, manifest);
  await f.put(skill, '# altered bytes');
  await check('OWNED_FILE_CHANGED', skill);
  await changeManifest(f, m => { m.files.find(item => item.path === skill).installed_hash = digest('# altered bytes'); });
  await check('PACKAGE_HASH_MISMATCH', skill);
});

test('IP-17-A synthetic reviewed transition proposes exact replacements and preserves the record set', async t => {
  const f = await installed(t, true);
  const pkg = await packageFixture(t);
  const registry = compatibility();
  const run = () => observeUpgradeFixture(f.root, pkg.root, registry);
  const original = installer.parseManifest(await f.read(MANIFEST_PATH));
  const source = framework.find(item => item.path === skill).source;
  const replacement = Buffer.from('# Fixture replacement\r\n');
  await pkg.put(source, replacement);
  await f.put('.gitignore', '# Maintainer-owned ignore drift');
  const beforePackage = await snapshot(pkg);
  const result = await preserved(f, run);
  assert.deepEqual(await snapshot(pkg), beforePackage);
  assert.deepEqual((await run()).plan, result.plan);
  assert.equal(result.plan.status, 'review_required');
  assert.match(result.plan.reviewFingerprint, /^sha256:[a-f0-9]{64}$/);
  assert.equal(result.plan.manifest.action, 'replace');
  assert.equal(result.plan.compatibility.edge.id, 'fixture-core-transition');
  assert.equal(result.plan.migration, 'none_declared');
  assert.equal(result.plan.datasetValidation, 'not_performed');
  assert.equal(row(result.plan, skill).action, 'replace');
  assert.equal(row(result.plan, skill).candidateHash, hashBytes(replacement));
  assert.equal(row(result.plan, semantic).action, 'keep');
  assert.equal(row(result.plan, '.gitignore').reason, 'SHARED_DRIFT');
  assert.equal(row(result.plan, 'AGENTS.md').ownership, 'unowned');
  assert.deepEqual([...result.candidates.keys()], [skill, MANIFEST_PATH]);
  assert.deepEqual(result.candidates.get(skill), replacement);
  const candidate = result.candidates.get(MANIFEST_PATH);
  assert.equal(hashBytes(candidate), result.plan.manifest.candidateHash);
  const manifest = installer.parseManifest(candidate);
  assert.deepEqual(manifest, {...original, framework_version: fixtureVersion,
    files: original.files.map(entry => entry.path === skill ? {...entry, installed_hash: hashBytes(replacement)} : entry)});
  assert.equal(installer.serializeManifest(manifest), candidate.toString());
  result.candidates.get(skill).fill(0);
  result.facts.listings.clear();
  assert.deepEqual((await run()).candidates.get(skill), replacement);
  assert.equal((await upgrade.planUpgrade(f.root, pkg.root, registry)).status, 'unchanged');
  assert.equal((await upgrade.planUpgrade(f.root)).targetVersion, '0.2.0');
  const same = await packageFixture(t);
  const manifestOnly = await preserved(f, () => observeUpgradeFixture(f.root, same.root, registry));
  assert.equal(manifestOnly.plan.status, 'review_required');
  assert.deepEqual([...manifestOnly.candidates.keys()], [MANIFEST_PATH]);
  assert.deepEqual(installer.parseManifest(manifestOnly.candidates.get(MANIFEST_PATH)).files, original.files);
  await recordEvidence('synthetic-forward-transition', {fixtureOnly: true, plan: result.plan,
    manifestCandidate: manifest, physicalWrites: 0});
});

test('IP-17-A missing or stale package evidence, missing edge and required migration cannot yield candidates', async t => {
  const f = await installed(t);
  const pkg = await packageFixture(t);
  const run = registry => observeUpgradeFixture(f.root, pkg.root, registry);
  const check = async (code, registry = compatibility()) => {
    const result = await preserved(f, () => run(registry));
    refused(result.plan, code);
    assert.equal(result.candidates.size, 0);
    return result.plan;
  };
  const input = compatibilityInput();
  input.releases.push({version: '0.2.1-fixture.2', manifestSchema: 1, profile: sourceProfile});
  input.edges[0].to = '0.2.1-fixture.2';
  // A registered two-hop route cannot stand in for the direct edge.
  input.edges.push({...input.edges[0], id: 'fixture-other-edge', from: '0.2.1-fixture.2', to: '0.2.1'});
  input.releases.push({version: '0.2.1', manifestSchema: 1, profile: sourceProfile});
  await pkg.put('package.json', '{"version":"0.2.1"}');
  await check('UPGRADE_EDGE_UNAVAILABLE', compatibility(input));
  await pkg.put('package.json', JSON.stringify({version: fixtureVersion}));
  const required = compatibilityInput();
  required.profiles.push({id: targetProfile, contracts: refs().map(x => x.domain === 'configuration' ? {...x, version: 2} : x)});
  required.releases[1].profile = targetProfile;
  Object.assign(required.edges[0], {targetProfile, dataCompatibility: 'migration_required', migrations: ['configuration']});
  const routeDefinitions = syntheticRoutes(1);
  const routes = migration.validateMigrationRegistry(routeDefinitions);
  const plan = await check('DATA_MIGRATION_REQUIRED', compatibility(required, routes));
  assert.equal(plan.migration, 'required');
  assert.equal(plan.datasetValidation, 'not_performed');
  routeDefinitions.steps = [];
  assert.throws(() => compatibility(required, migration.validateMigrationRegistry(routeDefinitions)),
    {code: 'REQUIRED_MIGRATION_ROUTE_UNAVAILABLE'});
  await pkg.put('package.json', '{"version":"invalid"}');
  await check('PACKAGE_VERSION_UNAVAILABLE');
  await pkg.remove('package.json');
  await check('PACKAGE_VERSION_UNAVAILABLE');
  await pkg.put('package.json', JSON.stringify({version: fixtureVersion}));
  const source = framework.find(item => item.path === skill).source;
  const bytes = await pkg.read(source);
  await pkg.remove(source);
  await check('ASSET_UNAVAILABLE');
  await pkg.put(source, Buffer.from([255, 0]));
  await check('ASSET_UNAVAILABLE');
  await pkg.put(source, bytes);
  let changed = false;
  const open = fs.open;
  const spy = t.mock.method(fs, 'open', async (name, ...args) => {
    if (name === f.at(MANIFEST_PATH) && !changed) {
      changed = true;
      await pkg.put(source, '# Fixture race after package read');
    }
    return open(name, ...args);
  });
  try { await check('INSTALL_OBSERVATION_CHANGED'); } finally { spy.mock.restore(); }
  assert.ok(changed);
});

test('IP-17-A Native claims, unowned files and unsafe paths preserve deferral', async t => {
  const f = await installed(t);
  const raw = await f.read(MANIFEST_PATH);
  for (const count of [1, native.length]) {
    await f.put(MANIFEST_PATH, raw);
    await changeManifest(f, m => {
      for (const item of native.slice(0, count)) m.files.push({path: item.path, owner: 'framework', installed_hash: digest('fixture')});
    });
    const plan = await preserved(f);
    refused(plan, 'NATIVE_OWNERSHIP_CLAIM');
    assert.equal(plan.blockers.filter(item => item.code === 'NATIVE_OWNERSHIP_CLAIM').length, count);
    assert.equal(plan.native, 'NATIVE_DEFERRED');
    assert.equal(plan.nativeVerified, false);
    assert.equal(plan.completeInstallationVerified, false);
    assert.ok(native.every(item => row(plan, item.path).action === 'deferred' && row(plan, item.path).candidateHash === null));
  }
  await f.put(MANIFEST_PATH, raw);
  const leaf = native.find(item => item.path === '.codex/hooks.json');
  await f.put(leaf.path, await fs.readFile(path.join(PACKAGE_DIRECTORY, leaf.source)));
  refused(await preserved(f), 'NATIVE_UNOWNED_CONFLICT', leaf.path);
  await f.remove(leaf.path);
  await fs.mkdir(f.at(leaf.path));
  refused(await preserved(f), 'NATIVE_PATH_UNVERIFIED', leaf.path);
  const preview = await installer.previewNativeInstallation(f.root);
  assert.equal(preview.execution, 'blocked');
  assert.equal(preview.reviewFingerprint, null);
  assert.ok(has(preview, 'NATIVE_BINDING_UNVERIFIED'));
});

test('IP-17-A genuine Sync owner, recovery metadata and both staging markers refuse without writes', async t => {
  const f = await installed(t);
  const lease = await sync.acquireSyncLock({canonical: f.root});
  try {
    const plan = await preserved(f);
    refused(plan, 'SYNC_LOCKED');
    assert.equal(plan.state.sync, 'locked');
  } finally { await sync.releaseSyncLock(lease); }
  await f.put(statePath, 'incomplete and unreadable metadata');
  refused(await preserved(f), 'RECOVERY_REQUIRED');
  await f.remove(statePath);
  await f.put('.harness/sync-staging/private', 'interrupted fixture');
  refused(await preserved(f), 'RECOVERY_REQUIRED');
  await f.remove('.harness/sync-staging/private');
  await fs.rmdir(f.at('.harness/sync-staging'));
  await f.put('.Harness-Install-Interrupted/private', 'interrupted install fixture');
  refused(await preserved(f), 'INSTALL_STAGING_PRESENT');
  await f.remove('.Harness-Install-Interrupted/private');
  await fs.rmdir(f.at('.Harness-Install-Interrupted'));
  for (const [leaf, directory] of [['.harness/upgrade-staging', true], ['.harness/UPGRADE-STAGING', false]]) {
    if (directory) await f.put(leaf + '/private', 'unread recovery bytes');
    else await f.put(leaf, 'unsafe marker type');
    const opendir = fs.opendir;
    const spy = t.mock.method(fs, 'opendir', (name, ...args) => {
      if (name === f.at(leaf)) assert.fail('marker contents listed');
      return opendir(name, ...args);
    });
    try {
      const plan = await preserved(f);
      refused(plan, 'UPGRADE_STAGING_PRESENT');
      assert.equal(plan.state.upgradeStaging, 'present');
      assert.ok(!spy.mock.calls.some(call => call.arguments[0] === f.at(leaf)));
    } finally { spy.mock.restore(); }
    await f.remove(directory ? leaf + '/private' : leaf);
    if (directory) await fs.rmdir(f.at(leaf));
  }
  assert.equal((await upgrade.planUpgrade(f.root)).status, 'unchanged');
  assert.deepEqual((await fs.readdir(f.at('.harness'))).sort(), ['manifest.yaml', 'semantic-contract.md']);
});

test('IP-17-A forward fingerprint binds raw state, identity, registry and exact original and candidate evidence', async t => {
  const f = await installed(t);
  const other = await installed(t);
  const pkg = await packageFixture(t);
  const input = compatibilityInput();
  const registry = compatibility(input);
  const fingerprint = async (target = f, definition = registry) => {
    const {plan} = await observeUpgradeFixture(target.root, pkg.root, definition);
    assert.equal(plan.status, 'review_required', JSON.stringify(plan.blockers));
    assert.match(plan.reviewFingerprint, /^sha256:[a-f0-9]{64}$/);
    return plan.reviewFingerprint;
  };
  const first = await fingerprint();
  assert.equal(await fingerprint(), first);
  assert.notEqual(await fingerprint(other), first);
  input.edges[0].review = 'different-reviewed-evidence';
  assert.notEqual(await fingerprint(f, compatibility(input)), first);
  let last = first;
  const source = framework.find(item => item.path === semantic).source;
  const raw = await f.read(MANIFEST_PATH);
  for (const change of [
    () => f.put(MANIFEST_PATH, Buffer.concat([Buffer.from('# changed raw manifest\n'), raw])),
    () => f.put('AGENTS.md', 'Changed shared bytes'),
    () => f.put(statePath, state('accepted history fixture')),
    () => pkg.put(source, '# Fixture candidate changed'),
    async () => {
      const bytes = await f.read('AGENTS.md');
      await f.remove('AGENTS.md');
      await f.put('AGENTS.md', bytes);
    },
  ]) {
    await change();
    const next = await fingerprint();
    assert.notEqual(next, last);
    assert.equal(await fingerprint(), next);
    last = next;
  }
  const open = fs.open;
  let changed = false;
  const spy = t.mock.method(fs, 'open', async (name, ...args) => {
    if (name === f.at(MANIFEST_PATH) && !changed) {
      changed = true;
      await f.put(statePath, state('fixture changed between surveys'));
    }
    return open(name, ...args);
  });
  try {
    const result = await observeUpgradeFixture(f.root, pkg.root, registry);
    refused(result.plan, 'INSTALL_OBSERVATION_CHANGED');
    assert.equal(result.candidates.size, 0);
  } finally { spy.mock.restore(); }
  assert.equal(changed, true);
  assert.notEqual(await fingerprint(), last);
  changed = false;
  const resourceSpy = t.mock.method(fs, 'open', async (name, ...args) => {
    if (name === f.at('AGENTS.md') && !changed) {
      changed = true;
      await f.put('AGENTS.md', 'Fixture changed during double-read');
    }
    return open(name, ...args);
  });
  try {
    const result = await observeUpgradeFixture(f.root, pkg.root, registry);
    refused(result.plan, 'UNSAFE_INSTALL_PATH', 'AGENTS.md');
  } finally { resourceSpy.mock.restore(); }
  assert.ok(changed);
  assert.equal((await observeUpgradeFixture(f.root, pkg.root, registry)).plan.status, 'review_required');
});

test('IP-17-A path safety and bounded observation refuse without treating uncertain paths as absent', async t => {
  const f = await installed(t);
  for (const root of [path.parse(f.root).root, '.', f.root + path.sep + '.', f.at('missing'),
    await fs.realpath(PACKAGE_DIRECTORY), await fs.realpath(path.join(PACKAGE_DIRECTORY, 'docs'))]) {
    refused(await upgrade.planUpgrade(root), 'UNSAFE_INSTALL_PATH');
  }
  const raw = await f.read('AGENTS.md');
  await f.remove('AGENTS.md');
  await f.put('agents.md', raw);
  refused(await preserved(f), 'UNSAFE_INSTALL_PATH', 'AGENTS.md');
  await f.put('AGENTS.md', raw);
  if ((await fs.readdir(f.root)).filter(name => name.toLowerCase() === 'agents.md').length === 2) {
    refused(await preserved(f), 'UNSAFE_INSTALL_PATH', 'AGENTS.md');
    await f.remove('AGENTS.md');
  } else t.diagnostic('Distinct case-fold collision subcase unavailable on this filesystem.');
  await f.remove('agents.md');
  await f.put('sentinel/private', 'fixture sentinel');
  await fs.link(f.at('sentinel/private'), f.at('AGENTS.md'));
  refused(await preserved(f), 'UNSAFE_INSTALL_PATH', 'AGENTS.md');
  await f.remove('AGENTS.md');
  await f.put('AGENTS.md', raw);
  for (const [name, target, type] of [['.codex', 'sentinel', process.platform === 'win32' ? 'junction' : 'dir'],
    ['.harness/coverage.yaml', 'sentinel/private', 'file']]) {
    try { await fs.symlink(f.at(target), f.at(name), type); }
    catch (error) {
      if (!['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP'].includes(error.code)) throw error;
      t.diagnostic(type + ' subcase unavailable (' + error.code + ').');
      continue;
    }
    refused(await preserved(f), 'UNSAFE_INSTALL_PATH', name === '.codex' ? '.codex/hooks.json' : name);
    if (name === '.codex') refused(await upgrade.planUpgrade(f.at(name)), 'UNSAFE_INSTALL_PATH');
    await (type === 'junction' ? fs.rmdir(f.at(name)) : f.remove(name));
  }
  await f.put('.codex', 'unsafe fixed parent');
  refused(await preserved(f), 'UNSAFE_INSTALL_PATH', '.codex/hooks.json');
  await f.remove('.codex');
  const opendir = fs.opendir;
  const spy = t.mock.method(fs, 'opendir', (name, ...args) => {
    if (name === f.at('.harness')) throw denied();
    return opendir(name, ...args);
  });
  try { refused(await preserved(f), 'UPGRADE_STAGING_UNVERIFIED'); } finally { spy.mock.restore(); }
  await f.put(skill, Buffer.alloc(1024 * 1024 + 1, 97));
  refused(await preserved(f), 'INSTALL_OBSERVATION_LIMIT', skill);
  const bounded = t.mock.method(fs, 'opendir', (name, ...args) => {
    if (name !== f.at('.agents')) return opendir(name, ...args);
    let remaining = 8193;
    return {read: async () => remaining-- > 0 ? {name: Buffer.from('directory-budget-probe')} : null, close: async () => {}};
  });
  try { refused(await preserved(f), 'INSTALL_OBSERVATION_LIMIT', skill); } finally { bounded.mock.restore(); }
});

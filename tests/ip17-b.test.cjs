'use strict';

const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {once} = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {test} = require('node:test');
const bootstrap = require('../dist/bootstrap');
const installer = require('../dist/installer');
const sync = require('../dist/sync');
const upgrade = require('../dist/upgrade');
const {applyUpgradeFixture} = require('../dist/upgrade/executor');
const {observeUpgradeFixture} = require('../dist/upgrade/planner');
const {inspectUpgradeRecoveryFixture, recoverUpgradeFixture} = require('../dist/upgrade/recovery');
const {MIGRATION_REGISTRY, DATA_DOMAINS, validateMigrationRegistry} = require('../dist/migration');
const {parseYaml, serializeYaml} = require('../dist/infrastructure/yaml');
const {hashBytes} = require('../dist/infrastructure/hashing');
const {CATALOG, MANIFEST_PATH, PACKAGE_DIRECTORY} = require('../dist/installer/catalog');
const {clearState} = require('../dist/cli/managed');

const context = {project_id: 'p', branch: null};
const config = 'schema_version: 1\nsource: {include: []}\n';
const recovery = {code: 'RECOVERY_REQUIRED'};
const marker = '.harness/upgrade-staging';
const lock = '.harness/sync-state.lock.yaml';
const reviewFor = fingerprint => ({fingerprint, reason: 'Reviewed fixture transition.'});
const demoRelease = '0.1.1-fixture';
const framework = CATALOG.filter(row => row.group === 'core' && row.owner === 'framework');

async function fixture(t) {
  const tmp = await fs.realpath(os.tmpdir());
  const canonical = await fs.realpath(await fs.mkdtemp(path.join(tmp, 'ip17-b-fixture-')));
  assert.equal(path.dirname(canonical), tmp);
  t.after(() => fs.rm(canonical, {recursive: true, force: true}));
  const at = relative => path.join(canonical, relative);
  const root = {canonical};
  await fs.writeFile(at('harness.yaml'), config);
  return {canonical, root, at};
}

async function proposal() {
  const record = parseYaml(await fs.readFile(path.join(__dirname, 'fixtures/valid/project.yaml'), 'utf8'));
  return {records: [{path: 'project-knowledge/global.yaml', record}],
    semanticGraph: {schema_version: 1, edges: []}, reviews: [], requirementApprovals: []};
}

function definition(edges = true, review = 'fixture-review') {
  const profile = 'fixture-profile';
  return {
    id: 'fixture-compatibility', profiles: [{id: profile, contracts: DATA_DOMAINS.map(domain => ({domain, version: 1}))}],
    releases: ['0.1.0', demoRelease].map(version => ({version, manifestSchema: 1, profile})),
    edges: edges ? [{id: 'fixture-edge', from: '0.1.0', to: demoRelease, sourceManifestSchema: 1,
      targetManifestSchema: 1, sourceProfile: profile, targetProfile: profile, review,
      dataCompatibility: 'same_profile', migrations: []}] : [],
  };
}

function compatibility(edges = true, review = 'fixture-review') {
  return upgrade.validateCompatibilityRegistry(definition(edges, review), MIGRATION_REGISTRY);
}

async function setup(t, count = 2) {
  const target = await fixture(t);
  const pack = await fixture(t);
  await fs.writeFile(target.at('AGENTS.md'), 'Original unowned fixture instructions\r\n');
  const init = await installer.previewCoreInstallation(target.canonical);
  await installer.installCore(target.canonical, undefined, reviewFor(init.reviewFingerprint));
  const original = Buffer.concat([Buffer.from('\ufeff# Original raw fixture manifest\r\n'),
    Buffer.from((await fs.readFile(target.at(MANIFEST_PATH), 'utf8')).replaceAll('\n', '\r\n'))]);
  await fs.writeFile(target.at(MANIFEST_PATH), original);
  await fs.writeFile(target.at('.gitignore'), 'Preserved shared drift\r\n');
  await fs.mkdir(target.at('project-knowledge'));
  await fs.writeFile(target.at('project-knowledge/sentinel.yaml'), 'unread fixture Knowledge');
  await fs.writeFile(target.at('source.ts'), 'unread source');
  await fs.writeFile(target.at('.harness/source-snapshot.yaml'), 'unread derived marker');
  await fs.mkdir(target.at('.codex'));
  await fs.writeFile(target.at('.codex/config.toml'), Buffer.from([255, 0, 33]));
  await fs.writeFile(pack.at('package.json'), JSON.stringify({version: demoRelease}));
  for (const asset of CATALOG) {
    if (!asset.source) continue;
    await fs.mkdir(path.dirname(pack.at(asset.source)), {recursive: true});
    const bytes = framework.slice(0, count).includes(asset) ? Buffer.from('# Fixture upgrade: ' + asset.path + '\r\n') :
      await fs.readFile(path.join(PACKAGE_DIRECTORY, asset.source));
    await fs.writeFile(pack.at(asset.source), bytes);
  }
  const registry = compatibility();
  const preview = (await observeUpgradeFixture(target.canonical, pack.canonical, registry)).plan;
  assert.equal(preview.status, 'review_required', JSON.stringify(preview.blockers));
  return {target, pack, registry, preview, original, review: reviewFor(preview.reviewFingerprint)};
}

const applyFixture = ({target, pack, registry, review}) => applyUpgradeFixture(target.canonical, pack.canonical, registry, review);
const inspectFixture = ({target, pack, registry}) => inspectUpgradeRecoveryFixture(target.canonical, pack.canonical, registry);
const recoverFixture = ({target, pack, registry}, decision) => recoverUpgradeFixture(target.canonical, pack.canonical, registry, decision);

async function evidence(name, details) {
  if (process.env.IP17_B_EVIDENCE) {
    await fs.writeFile(path.join(process.env.IP17_B_EVIDENCE, name + '.json'), JSON.stringify(details, null, 2) + '\n');
  }
}

const preservedNames = ['harness.yaml', 'AGENTS.md', '.gitignore', 'source.ts', 'project-knowledge/sentinel.yaml',
  '.harness/source-snapshot.yaml', '.codex/config.toml'];
async function preservation(f, more = []) {
  return Promise.all([...preservedNames, ...more].map(async name => {
    const stat = await fs.lstat(f.at(name), {bigint: true});
    return {path: name, hash: hashBytes(await fs.readFile(f.at(name))), identity: String(stat.ino),
      mtime: String(stat.mtimeNs), ctime: String(stat.ctimeNs)};
  }));
}

test('IP-17-B fixed interruption marker blocks direct readers and ordinary transactions without opening its contents', async t => {
  const f = await fixture(t);
  assert.equal(await installer.readManifest(f.canonical), null);
  const prepared = await bootstrap.prepareBootstrap(f.root, context);
  const input = await proposal();
  assert.equal((await bootstrap.validateBootstrapCandidate(prepared, input)).report().status, 'validated');
  await fs.mkdir(f.at('.harness'));
  const opendir = fs.opendir;
  const lookups = [];
  t.mock.method(fs, 'opendir', (absolute, ...args) => {
    if (absolute.toLowerCase() === f.at(marker).toLowerCase()) lookups.push(absolute);
    return opendir(absolute, ...args);
  });
  const variants = [[marker, 'directory'], ['.harness/UPGRADE-STAGING', 'file']];
  for (const [name, kind] of variants) {
    if (kind === 'directory') await fs.mkdir(f.at(name));
    else await fs.writeFile(f.at(name), 'fixture marker');
    await assert.rejects(installer.readManifest(f.canonical), recovery);
    await assert.rejects(bootstrap.prepareBootstrap(f.root, context), recovery);
    const managedPath = f.at('project-knowledge');
    const managedObservation = t.mock.method(fs, 'lstat');
    try {
      await assert.rejects(bootstrap.validateBootstrapCandidate(prepared, input), recovery);
      assert.ok(managedObservation.mock.calls.every(({arguments: [name]}) => name !== managedPath));
    } finally { managedObservation.mock.restore(); }
    await assert.rejects(sync.acquireSyncLock(f.root), recovery);
    await assert.rejects(clearState(f.root), recovery);
    assert.equal((await sync.inspectSyncState(f.root)).status, 'recovery_required');
    assert.equal((await sync.inspectBootstrapRecovery(f.root)).report().actions.length, 0);
    assert.equal((await sync.inspectIncrementalRecovery(f.root)).report().actions.length, 0);
    const preview = await installer.previewCoreInstallation(f.canonical);
    assert.equal(preview.execution, 'refused');
    assert.ok(preview.blockers.some(d => d.code === 'RECOVERY_REQUIRED'));
    await assert.rejects(fs.lstat(f.at(lock)), {code: 'ENOENT'});
    if (kind === 'directory') await fs.rmdir(f.at(name));
    else {
      assert.equal(await fs.readFile(f.at(name), 'utf8'), 'fixture marker');
      await fs.unlink(f.at(name));
    }
  }
  assert.deepEqual(lookups, []);
  await fs.mkdir(f.at('sentinel'));
  try {
    await fs.symlink(f.at('sentinel'), f.at(marker), process.platform === 'win32' ? 'junction' : 'dir');
    await assert.rejects(bootstrap.prepareBootstrap(f.root, context), recovery);
    if (process.platform === 'win32') await fs.rmdir(f.at(marker));
    else await fs.unlink(f.at(marker));
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP'].includes(error.code)) throw error;
    t.diagnostic('Directory link subcase unavailable (' + error.code + ').');
  }
  const denied = t.mock.method(fs, 'opendir', (absolute, ...args) => {
    if (absolute === f.at('.harness')) throw Object.assign(new Error('fixture enumeration denied'), {code: 'EACCES'});
    return opendir(absolute, ...args);
  });
  try { await assert.rejects(installer.readManifest(f.canonical), recovery); }
  finally { denied.mock.restore(); }
  assert.equal(await installer.readManifest(f.canonical), null);
  assert.equal((await bootstrap.prepareBootstrap(f.root, context)).report().status, 'observed');
});

test('IP-17-B readers recheck the marker during observation and Bootstrap preserves genuine incremental ownership', async t => {
  const f = await fixture(t);
  const preparation = await bootstrap.prepareBootstrap(f.root, context);
  const candidate = await bootstrap.validateBootstrapCandidate(preparation, await proposal());
  await sync.applyBootstrap(bootstrap.authorizeBootstrapCandidate(candidate,
    {fingerprint: candidate.report().fingerprint, reason: 'Reviewed fixture.'}));
  const incremental = await sync.prepareSync(f.root, context);
  assert.equal(sync.hasLocalSyncOwner(f.root), true);
  assert.equal(sync.validateSyncLock(parseYaml(await fs.readFile(f.at(lock), 'utf8'))).pid, process.pid);
  assert.equal(incremental.report().projectContext.project_id, context.project_id);
  await sync.cancelSync(incremental);
  assert.equal((await sync.inspectSyncState(f.root)).status, 'clear');

  const other = await fixture(t);
  const prepared = await bootstrap.prepareBootstrap(other.root, context);
  const input = await proposal();
  await fs.mkdir(other.at('.harness'));
  const lstat = fs.lstat;
  let inserted = false;
  const inject = t.mock.method(fs, 'lstat', async (absolute, ...args) => {
    if (absolute === other.at('.harness/manifest.yaml') && !inserted) {
      inserted = true;
      await fs.mkdir(other.at(marker));
    }
    return lstat(absolute, ...args);
  });
  await assert.rejects(installer.readManifest(other.canonical), recovery);
  inject.mock.restore();
  assert.equal(inserted, true);
  await fs.rmdir(other.at(marker));
  const open = fs.open;
  inserted = false;
  const recheck = t.mock.method(fs, 'open', async (absolute, ...args) => {
    if (absolute === other.at('harness.yaml') && !inserted) {
      inserted = true;
      await fs.mkdir(other.at(marker));
    }
    return open(absolute, ...args);
  });
  await assert.rejects(bootstrap.validateBootstrapCandidate(prepared, input), recovery);
  recheck.mock.restore();
  assert.equal(inserted, true);
  assert.deepEqual(await fs.readdir(other.at(marker)), []);
});

test('IP-17-B production no-op and refusals do not acquire a lease or touch target bytes', async t => {
  const f = await setup(t);
  const before = await preservation(f.target, [...framework.map(row => row.path), MANIFEST_PATH]);
  const open = fs.open;
  const writes = [];
  t.mock.method(fs, 'open', (name, flags, ...rest) => {
    if (typeof flags !== 'number' || flags & 3) writes.push(name);
    return open(name, flags, ...rest);
  });
  const unchanged = await upgrade.applyUpgrade(f.target.canonical);
  assert.equal(unchanged.outcome, 'unchanged');
  assert.equal(unchanged.manifestHash, hashBytes(f.original));
  assert.equal(unchanged.targetVersion, '0.1.0');
  assert.deepEqual(unchanged.replaced, []);
  await assert.rejects(upgrade.applyUpgrade(f.target.canonical, f.review), {code: 'UPGRADE_REVIEW_NOT_APPLICABLE'});
  await assert.rejects(upgrade.applyUpgrade(f.target.canonical, {get fingerprint() { assert.fail(); }, reason: 'x'}),
    {code: 'INVALID_UPGRADE_REVIEW'});
  await assert.rejects(applyFixture({...f, review: undefined}), {code: 'UPGRADE_REVIEW_REQUIRED'});
  await assert.rejects(applyFixture({...f, review: reviewFor(hashBytes(Buffer.from('prior')))}), {code: 'UPGRADE_REVIEW_MISMATCH'});
  await assert.rejects(applyFixture({...f, registry: compatibility(false)}), {code: 'UPGRADE_EDGE_UNAVAILABLE'});
  const data = definition();
  const versions = validateMigrationRegistry({id: 'fixture-data', schemas: [...MIGRATION_REGISTRY.schemas,
    {domain: 'configuration', version: 2, contract: 'fixture-next-config', validator: 'fixture-config-validator'}],
  steps: [{id: 'fixture-config-change', domain: 'configuration', from: 1, to: 2,
    transformation: 'fixture-transform', preservation: 'fixture-preservation'}]});
  data.profiles.push({id: 'fixture-data-profile', contracts: DATA_DOMAINS.map(domain => ({domain,
    version: domain === 'configuration' ? 2 : 1}))});
  data.releases[1].profile = 'fixture-data-profile';
  Object.assign(data.edges[0], {targetProfile: 'fixture-data-profile', dataCompatibility: 'migration_required',
    migrations: ['configuration']});
  await assert.rejects(applyFixture({...f, registry: upgrade.validateCompatibilityRegistry(data, versions)}),
    {code: 'DATA_MIGRATION_REQUIRED'});
  assert.deepEqual(writes, []);
  assert.deepEqual(await preservation(f.target, [...framework.map(row => row.path), MANIFEST_PATH]), before);
  assert.equal(upgrade.applyUpgradeFixture, undefined);
  assert.equal((await upgrade.inspectUpgradeRecovery(f.target.canonical)).status, 'none');
  await fs.writeFile(f.target.at(MANIFEST_PATH), 'schema_version: 2\nframework_version: 0.1.0\nfiles: []\n');
  await assert.rejects(upgrade.applyUpgrade(f.target.canonical), {code: 'UNSUPPORTED_SCHEMA_VERSION'});
  for (const [framework_version, code] of [['0.0.1', 'SOURCE_RELEASE_UNKNOWN'], ['0.1.1', 'RELEASE_DOWNGRADE']]) {
    await fs.writeFile(f.target.at(MANIFEST_PATH), installer.serializeManifest({...installer.parseManifest(f.original), framework_version}));
    await assert.rejects(upgrade.applyUpgrade(f.target.canonical), {code});
  }
  await fs.writeFile(f.target.at(MANIFEST_PATH), f.original);
  await fs.writeFile(f.target.at('.codex/hooks.json'), 'Unowned fixture Native bytes');
  await assert.rejects(upgrade.applyUpgrade(f.target.canonical), {code: 'NATIVE_UNOWNED_CONFLICT'});
  await fs.unlink(f.target.at('.codex/hooks.json'));
  await fs.mkdir(f.target.at('.harness-install-earlier'));
  await assert.rejects(applyFixture(f), error => error.codes.includes('INSTALL_STAGING_PRESENT'));
  await fs.rmdir(f.target.at('.harness-install-earlier'));
  assert.deepEqual(writes, []);
  await assert.rejects(fs.lstat(f.target.at(lock)), {code: 'ENOENT'});
  await assert.rejects(fs.lstat(f.target.at(marker)), {code: 'ENOENT'});
  await evidence('production-no-op', unchanged);
  await evidence('production-refusal', {code: 'UNSUPPORTED_SCHEMA_VERSION', upgradeWrites: writes.length});
});

test('IP-17-B fixture publications use exact raw candidates, preserve ownership and support manifest-only transitions', async t => {
  for (const count of [2, 0]) {
    const f = await setup(t, count);
    const kept = framework.slice(count).map(row => row.path);
    const before = await preservation(f.target, kept);
    const old = installer.parseManifest(f.original);
    const order = [];
    const link = fs.link;
    const capture = t.mock.method(fs, 'link', async (source, destination) => {
      if (source.startsWith(f.target.at(marker) + path.sep) && !destination.startsWith(f.target.at(marker) + path.sep)) {
        order.push(path.relative(f.target.canonical, destination).split(path.sep).join('/'));
        const lease = sync.validateSyncLock(parseYaml(await fs.readFile(f.target.at(lock), 'utf8')));
        assert.equal(lease.pid, process.pid);
        assert.equal((await sync.inspectSyncState(f.target.root)).status, 'recovery_required');
        await assert.rejects(sync.acquireSyncLock(f.target.root), recovery);
        assert.deepEqual(await fs.readFile(f.target.at(marker + '/backup-' + count + '.bin')), f.original);
      }
      return link(source, destination);
    });
    let result;
    try { result = await applyFixture(f); } finally { capture.mock.restore(); }
    assert.equal(result.outcome, 'upgraded');
    assert.deepEqual(order, [...framework.slice(0, count).map(row => row.path), MANIFEST_PATH]);
    assert.deepEqual(result.replaced, order);
    assert.equal(result.manifestHash, (await installer.readManifest(f.target.canonical)).hash);
    assert.deepEqual(await preservation(f.target, kept), before);
    const updated = (await installer.readManifest(f.target.canonical)).manifest;
    assert.equal(updated.framework_version, demoRelease);
    assert.deepEqual(updated.files.map(({path, owner}) => ({path, owner})), old.files.map(({path, owner}) => ({path, owner})));
    for (const row of framework.slice(0, count)) {
      const current = await fs.readFile(f.target.at(row.path));
      assert.deepEqual(current, await fs.readFile(f.pack.at(row.source)));
      assert.equal(updated.files.find(item => item.path === row.path).installed_hash, hashBytes(current));
    }
    assert.deepEqual(updated.files.filter(item => item.owner === 'shared'), old.files.filter(item => item.owner === 'shared'));
    assert.equal((await applyFixture({...f, review: undefined})).outcome, 'unchanged');
    assert.equal((await inspectFixture(f)).status, 'none');
    await assert.rejects(fs.lstat(f.target.at(lock)), {code: 'ENOENT'});
    if (count) await evidence('synthetic-upgrade', {fixtureOnly: true, preview: f.preview, result, order,
      preserved: before.map(({path, hash}) => ({path, hash})), originalManifestHash: hashBytes(f.original)});
  }
});

test('IP-17-B changed pre-lease facts, staging faults and precommit rollback preserve originals and evidence', async t => {
  const race = await setup(t);
  const open = fs.open;
  const ready = t.mock.method(fs, 'open', async (name, flags, ...rest) => {
    if (name === race.target.at(lock) && flags === 'wx') {
      await fs.writeFile(race.target.at('.harness/unrelated'), 'late change');
    }
    return open(name, flags, ...rest);
  });
  try { await assert.rejects(applyFixture(race), {code: 'UPGRADE_OBSERVATION_CHANGED'}); }
  finally { ready.mock.restore(); }
  assert.equal(await fs.readFile(race.target.at('.harness/unrelated'), 'utf8'), 'late change');
  await assert.rejects(fs.lstat(race.target.at(marker)), {code: 'ENOENT'});
  await assert.rejects(fs.lstat(race.target.at(lock)), {code: 'ENOENT'});

  const partial = await setup(t);
  const before = await preservation(partial.target, framework.map(item => item.path));
  const stageDenied = t.mock.method(fs, 'open', (name, flags, ...rest) => {
    if (name === partial.target.at(marker + '/candidate-0.bin') && flags === 'wx') {
      throw Object.assign(new Error('fixture write denied'), {code: 'EIO'});
    }
    return open(name, flags, ...rest);
  });
  try { await assert.rejects(applyFixture(partial), {code: 'UPGRADE_RECOVERY_REQUIRED'}); }
  finally { stageDenied.mock.restore(); }
  assert.deepEqual(await preservation(partial.target, framework.map(item => item.path)), before);
  assert.deepEqual(await fs.readFile(partial.target.at(MANIFEST_PATH)), partial.original);
  assert.deepEqual(await fs.readdir(partial.target.at(marker)), ['backup-0.bin']);
  assert.equal((await inspectFixture(partial)).status, 'blocked');

  const f = await setup(t);
  const original = await fs.readFile(f.target.at(framework[0].path));
  const unchanged = await preservation(f.target, framework.slice(1).map(item => item.path));
  const unlink = fs.unlink;
  let fault = false;
  const denied = t.mock.method(fs, 'unlink', name => {
    if (name === f.target.at(framework[1].path) && !fault) {
      fault = true;
      throw Object.assign(new Error('fixture publication boundary denied'), {code: 'EIO'});
    }
    return unlink(name);
  });
  try { await assert.rejects(applyFixture(f), error => error.codes.includes('UPGRADE_ROLLED_BACK')); }
  finally { denied.mock.restore(); }
  assert.equal(fault, true);
  assert.deepEqual(await fs.readFile(f.target.at(framework[0].path)), original);
  assert.deepEqual(await fs.readFile(f.target.at(MANIFEST_PATH)), f.original);
  assert.deepEqual(await preservation(f.target, framework.slice(1).map(item => item.path)), unchanged);
  await assert.rejects(fs.lstat(f.target.at(marker)), {code: 'ENOENT'});
  await assert.rejects(fs.lstat(f.target.at(lock)), {code: 'ENOENT'});
});

test('IP-17-B a late destination is preserved and an ambiguous publication gap refuses automatic recovery', async t => {
  const f = await setup(t);
  const link = fs.link;
  const destination = f.target.at(framework[0].path);
  const spy = t.mock.method(fs, 'link', async (name, to) => {
    if (to === destination) await fs.writeFile(to, 'Late developer replacement', {flag: 'wx'});
    return link(name, to);
  });
  try {
    await assert.rejects(applyFixture(f), error => error.codes.includes('UPGRADE_RECOVERY_REQUIRED') &&
      error.codes.includes('UPGRADE_ROLLBACK_FAILED'));
  } finally { spy.mock.restore(); }
  assert.equal(await fs.readFile(destination, 'utf8'), 'Late developer replacement');
  assert.deepEqual(await fs.readFile(f.target.at(MANIFEST_PATH)), f.original);
  const held = await inspectFixture(f);
  assert.ok(held.diagnostics.some(item => item.code === 'UPGRADE_OFFLINE_LEASE_RESOLUTION_REQUIRED'));
  // The writer is stopped and this is the exact fixture-owned lease.
  await fs.unlink(f.target.at(lock));
  const edited = await inspectFixture(f);
  assert.equal(edited.status, 'blocked');
  assert.equal(edited.reviewFingerprint, null);
  await fs.unlink(destination);
  assert.equal((await inspectFixture(f)).status, 'blocked');
  assert.equal((await sync.inspectSyncState(f.target.root)).status, 'recovery_required');
  assert.ok((await fs.readdir(f.target.at(marker))).includes('recovery-plan.yaml'));
  await evidence('blocked-user-edit-and-gap', {fixtureOnly: true, edited, abandonedLease: held, editedBytesPreserved: true,
    absentDestinationWasNotInvented: true});
});

async function interrupt(t, f, index) {
  const child = fork(path.join(__dirname, 'fixtures/ip17-b/worker.cjs'), [], {stdio: ['ignore', 'ignore', 'inherit', 'ipc']});
  const exited = once(child, 'exit');
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  const message = once(child, 'message');
  child.send({root: f.target.canonical, directory: f.pack.canonical, definition: definition(), review: f.review, index});
  const signal = await Promise.race([message.then(([response]) => response),
    exited.then(([status]) => { throw new Error('fixture child exited before checkpoint: ' + status); })]);
  assert.deepEqual(signal, {checkpoint: index});
  assert.equal(child.kill('SIGKILL'), true);
  const [, killed] = await exited;
  assert.equal(killed, 'SIGKILL');
  const abandoned = await inspectFixture(f);
  assert.equal(abandoned.status, 'blocked');
  assert.equal(abandoned.diagnostics[0].code, 'UPGRADE_OFFLINE_LEASE_RESOLUTION_REQUIRED');
  assert.equal((await sync.inspectBootstrapRecovery(f.target.root)).report().actions.length, 0);
  assert.equal((await sync.inspectIncrementalRecovery(f.target.root)).report().actions.length, 0);
  await assert.rejects(installer.readManifest(f.target.canonical), recovery);
  const exact = sync.validateSyncLock(parseYaml(await fs.readFile(f.target.at(lock), 'utf8')));
  assert.equal(exact.transaction_id, abandoned.transaction);
  assert.equal(exact.pid, child.pid);
  // Simulate offline operator resolution only after the actual fixture child exited.
  await fs.unlink(f.target.at(lock));
  return abandoned;
}

test('IP-17-B real child interruption supports exact reviewed rollback and committed cleanup through the primary lease', {timeout: 180000}, async t => {
  for (const [phase, index] of [['rollback', 0], ['finish', 2]]) {
    const f = await setup(t);
    const statePath = '.harness/sync-state.yaml';
    const state = serializeYaml({schema_version: 1, transaction_id: 'a'.repeat(32),
      plan_hash: hashBytes(Buffer.from('fixture prior Sync baseline')), status: 'pending', phase: 'completed',
      recovery_required: false, outcome: 'committed'});
    await fs.writeFile(f.target.at(statePath), state);
    await fs.mkdir(f.target.at('.harness/sync-staging'));
    f.preview = (await observeUpgradeFixture(f.target.canonical, f.pack.canonical, f.registry)).plan;
    f.review = reviewFor(f.preview.reviewFingerprint);
    const original = await fs.readFile(f.target.at(framework[0].path));
    const preserved = [statePath, ...framework.slice(2).map(row => row.path)];
    const untouched = await preservation(f.target, preserved);
    const abandoned = await interrupt(t, f, index);
    const observed = await inspectFixture(f);
    assert.deepEqual(observed.actions, [phase], JSON.stringify(observed.diagnostics));
    assert.equal(observed.journalHash, abandoned.journalHash);
    assert.equal((await upgrade.inspectUpgradeRecovery(f.target.canonical)).status, 'blocked');
    const manifest = observed.entries.at(-1);
    assert.equal(manifest.originalHash, manifest.backupHash);
    assert.equal(manifest.backupHash, hashBytes(f.original));
    assert.deepEqual(await fs.readFile(f.target.at(marker + '/backup-2.bin')), f.original);
    assert.equal((await sync.inspectSyncState(f.target.root)).status, 'recovery_required');
    await assert.rejects(sync.acquireSyncLock(f.target.root), recovery);
    const decision = {...reviewFor(observed.reviewFingerprint), action: phase, confirmQuiescent: true};
    await assert.rejects(recoverFixture(f, {...decision, confirmQuiescent: false}), {code: 'INVALID_UPGRADE_RECOVERY_REVIEW'});
    await assert.rejects(recoverFixture(f, {...decision, fingerprint: hashBytes(Buffer.from('stale'))}),
      {code: 'UPGRADE_RECOVERY_REVIEW_MISMATCH'});
    const open = fs.open;
    let acquisition = 0;
    let contenderBlocked = false;
    const spy = t.mock.method(fs, 'open', async (name, flags, ...args) => {
      const handle = await open(name, flags, ...args);
      if (name === f.target.at(lock) && flags === 'wx') {
        acquisition++;
        if (phase === 'finish') {
          // Keep the genuine create-only primary path occupied while a separate process tries recovery.
          const worker = fork(path.join(__dirname, 'fixtures/ip17-b/worker.cjs'), [], {stdio: ['ignore', 'ignore', 'inherit', 'ipc']});
          t.after(() => { if (worker.exitCode === null && worker.signalCode === null) worker.kill('SIGKILL'); });
          const exited = once(worker, 'exit');
          const response = once(worker, 'message');
          worker.send({root: f.target.canonical, directory: f.pack.canonical, definition: definition(), decision});
          const [[refusal], [code]] = await Promise.all([response, exited]);
          assert.equal(code, 0);
          assert.deepEqual(refusal, {codes: ['RECOVERY_REQUIRED']});
          contenderBlocked = true;
        }
      }
      return handle;
    });
    let result;
    try { result = await recoverFixture(f, decision); } finally { spy.mock.restore(); }
    assert.equal(acquisition, 1);
    assert.equal(contenderBlocked, phase === 'finish');
    assert.equal(result.outcome, phase === 'rollback' ? 'rolled_back' : 'finished');
    assert.equal(result.manifestHash, phase === 'rollback' ? manifest.originalHash : manifest.candidateHash);
    const actual = await fs.readFile(f.target.at(MANIFEST_PATH));
    assert.equal(hashBytes(actual), result.manifestHash);
    if (phase === 'rollback') {
      assert.deepEqual(actual, f.original);
      assert.deepEqual(await fs.readFile(f.target.at(framework[0].path)), original);
    } else assert.equal(installer.parseManifest(actual).framework_version, demoRelease);
    assert.deepEqual(await preservation(f.target, preserved), untouched);
    assert.deepEqual(await fs.readdir(f.target.at('.harness/sync-staging')), []);
    assert.equal((await recoverFixture(f, decision)).outcome, 'none');
    assert.equal((await sync.inspectSyncState(f.target.root)).status, 'clear');
    await evidence('synthetic-recovery-' + phase, {fixtureOnly: true, abandoned, observed, result,
      rawBackupMatched: true, markerBlockedOrdinaryReads: true, newPrimaryLease: acquisition === 1, contenderBlocked});
  }
});

test('IP-17-B journal and slot admission refuse malformed, stale, linked and recreated evidence without mutation', {timeout: 120000}, async t => {
  const f = await setup(t);
  await interrupt(t, f, 0);
  const stage = name => f.target.at(marker + '/' + name);
  const read = async name => fs.readFile(stage(name));
  const journal = stage('recovery-plan.yaml');
  const raw = await fs.readFile(journal);
  const observeBlocked = async () => {
    const blocked = await inspectFixture(f);
    assert.equal(blocked.status, 'blocked', JSON.stringify(blocked));
    assert.equal(blocked.reviewFingerprint, null);
    await assert.rejects(fs.lstat(f.target.at(lock)), {code: 'ENOENT'});
  };
  const initial = await inspectFixture(f);
  assert.equal(initial.status, 'rollback_available');
  assert.equal((await inspectFixture({...f, registry: compatibility(true, 'different-review')})).status, 'blocked');
  const destination = f.target.at(framework[0].path);
  const data = await fs.readFile(destination);
  const prior = await fs.lstat(destination, {bigint: true});
  const retained = destination + '.fixture-retained';
  await fs.rename(destination, retained);
  await fs.writeFile(destination, data);
  const recreated = await fs.lstat(destination, {bigint: true});
  assert.notEqual(prior.ino, recreated.ino);
  assert.equal((await inspectFixture(f)).diagnostics[0].code, 'UPGRADE_TARGET_UNPROVED');
  await fs.unlink(destination);
  await fs.rename(retained, destination);
  assert.equal((await inspectFixture(f)).status, 'rollback_available');
  for (const edit of [
    plan => { plan.version = 2; },
    plan => { plan.entries[0].path = 'other/file'; },
    plan => { plan.entries[0].path = plan.entries[1].path; },
    plan => { plan.entries.reverse(); },
    plan => { plan.root[1] = '13'; },
    plan => { plan.entries[0].backup.hash = hashBytes(Buffer.from('wrong')); },
    plan => { plan.entries[0].backup.size = 1048577; },
    plan => { plan.extra = 'unsupported'; },
  ]) {
    const plan = parseYaml(raw.toString());
    edit(plan);
    await fs.writeFile(journal, serializeYaml(plan));
    await observeBlocked();
  }
  await fs.writeFile(journal, raw);
  await fs.writeFile(stage('unknown.bin'), 'keep unexpected bytes');
  await observeBlocked();
  assert.equal(await fs.readFile(stage('unknown.bin'), 'utf8'), 'keep unexpected bytes');
  await fs.unlink(stage('unknown.bin'));
  await fs.writeFile(stage('BACKUP-0.BIN'), Buffer.from('bad'), {flag: 'wx'}).then(async () => {
    await observeBlocked();
    await fs.unlink(stage('BACKUP-0.BIN'));
  }).catch(error => {
    if (error.code !== 'EEXIST') throw error;
    t.diagnostic('Distinct folded slot subcase unavailable on this filesystem.');
  });
  const applying = await read('applying.mark');
  await fs.writeFile(stage('applying.mark'), 'torn marker');
  await observeBlocked();
  await fs.writeFile(stage('applying.mark'), applying);
  const backup = await read('backup-0.bin');
  const linked = f.target.at('fixture-link');
  await fs.link(stage('backup-0.bin'), linked);
  await observeBlocked();
  assert.deepEqual(await fs.readFile(linked), backup);
  await fs.unlink(linked);
  await fs.writeFile(stage('backup-0.bin'), Buffer.alloc(1048577));
  await observeBlocked();
  // Recoverable state has no fallback to hash-only ownership after these changes.
  await fs.writeFile(stage('backup-0.bin'), backup);
  await assert.rejects(recoverFixture(f, {...reviewFor(initial.reviewFingerprint), action: 'rollback', confirmQuiescent: true}));
  assert.deepEqual(await fs.readFile(destination), data);
});

test('IP-17-B boundary failures retain safe evidence and reject wrong-domain leases', {timeout: 120000}, async t => {
  const f = await setup(t, 0);
  const baseline = await preservation(f.target, framework.map(item => item.path));
  const acquired = await sync.acquireInstallerLease(f.target.root);
  assert.throws(() => sync.readUpgradeLease(f.target.root, acquired), {code: 'INVALID_CONTRACT'});
  assert.throws(() => sync.readUpgradeLease(f.target.root, {...acquired}), {code: 'INVALID_CONTRACT'});
  await sync.releaseSyncLock(acquired);
  await assert.rejects(sync.acquireUpgradeRecoveryLease({}), {code: 'INVALID_UPGRADE_RECOVERY_ADMISSION'});
  f.preview = (await observeUpgradeFixture(f.target.canonical, f.pack.canonical, f.registry)).plan;
  f.review = reviewFor(f.preview.reviewFingerprint);
  const link = fs.link;
  const capability = t.mock.method(fs, 'link', (source, destination) => {
    if (destination === f.target.at(marker + '/link-check-peer.bin')) {
      throw Object.assign(new Error('fixture link unavailable'), {code: 'EXDEV'});
    }
    return link(source, destination);
  });
  try { await assert.rejects(applyFixture(f), {code: 'UPGRADE_RECOVERY_REQUIRED'}); }
  finally { capability.mock.restore(); }
  assert.deepEqual(await preservation(f.target, framework.map(item => item.path)), baseline);
  assert.deepEqual(await fs.readFile(f.target.at(MANIFEST_PATH)), f.original);
  assert.deepEqual(await fs.readdir(f.target.at(marker)), ['link-check.bin']);

  for (const boundary of ['cleanup', 'release']) {
    const g = await setup(t, 0);
    const unlink = fs.unlink;
    const path = boundary === 'cleanup' ? g.target.at(marker + '/candidate-0.bin') : g.target.at(lock);
    const fault = t.mock.method(fs, 'unlink', name => {
      if (name === path) throw Object.assign(new Error('fixture terminal fault'), {code: 'EIO'});
      return unlink(name);
    });
    try { await assert.rejects(applyFixture(g), error => error.codes.includes('UPGRADE_OUTCOME_UNCERTAIN') &&
      error.codes.includes(boundary === 'release' ? 'UPGRADE_LOCK_RELEASE_FAILED' : 'UPGRADE_CLEANUP_UNCERTAIN')); }
    finally { fault.mock.restore(); }
    assert.equal(installer.parseManifest(await fs.readFile(g.target.at(MANIFEST_PATH))).framework_version, demoRelease);
    assert.ok((await fs.lstat(g.target.at(lock))).isFile());
    if (boundary === 'cleanup') {
      assert.equal((await sync.inspectSyncState(g.target.root)).status, 'recovery_required');
      assert.ok((await fs.readdir(g.target.at(marker))).includes('recovery-plan.yaml'));
    }
  }
});

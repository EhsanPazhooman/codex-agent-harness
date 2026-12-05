'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {test} = require('node:test');
const {spawnSync, fork} = require('node:child_process');
const {once} = require('node:events');
const {loadKnowledgeRepository} = require('../dist/knowledge/repository');
const {acquireIncrementalLease, acquireSyncLock, releaseSyncLock} = require('../dist/sync');
const {BOOTSTRAP_DIRECTORIES} = require('../dist/sync/paths');
const {installCore, parseManifest, serializeManifest, readManifest} = require('../dist/installer');
const {hashBytes} = require('../dist/infrastructure/hashing');
const {parseYaml, serializeYaml} = require('../dist/infrastructure/yaml');
const {acquireUpgradeLease, abandonUpgradeLease, inspectBootstrapRecovery, inspectIncrementalRecovery, inspectSyncState,
  migrationLease, readUpgradeLease, acquireUpgradeRecoveryLease} = require('../dist/sync');
const {inspectUpgradeRecovery, recoverUpgrade, validateCompatibilityRegistry} = require('../dist/upgrade');
const {UpgradeTransaction, testSource} = require('../dist/upgrade/transaction');
const {parseJournal} = require('../dist/upgrade/journal');
const {CATALOG, PACKAGE_DIRECTORY} = require('../dist/installer/catalog');
const {previewCoreInstallation} = require('../dist/installer/executor');
const {prepareBootstrap} = require('../dist/bootstrap');
const {clearState} = require('../dist/cli/managed');
const {executeMigration, bindMigration} = require('../dist/migration/execution');
const {DATA_DOMAINS, MIGRATION_REGISTRY, validateMigrationRegistry} = require('../dist/migration');
const {runVersionCommand} = require('../dist/cli/version-command');
const {FIXTURE_ID, FIXTURE_MARKER, FIXTURE_SOURCE, FIXTURE_SOURCE_TEXT, FIXTURE_TARGETS,
  fixtureCandidates, fixtureCandidateMeaning} = require('../dist/migration/fixture-contract');
const {applyMigrationFixture, planMigrationFixture, inspectMigrationRecoveryFixture,
  recoverMigrationFixture} = require('../dist/migration/fixture-transaction');

const refusal = {status: 'inaccessible', code: 'RECOVERY_REQUIRED'};
const marker = '.harness/upgrade-staging';
const project = 'project-knowledge/global.yaml';
const requirement = 'project-knowledge/requirements/example.yaml';

async function fixture(t) {
  const tmp = await fs.realpath(os.tmpdir());
  const root = await fs.realpath(await fs.mkdtemp(path.join(tmp, 'harness-ip17-c-')));
  assert.equal(path.dirname(root), tmp);
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  const at = relative => path.join(root, relative);
  return {at, root: {canonical: root}};
}

async function repository(f) {
  for (const dir of BOOTSTRAP_DIRECTORIES) await fs.mkdir(f.at(dir), {recursive: true});
  for (const [source, target] of [['project.yaml', project], ['requirement.yaml', requirement]]) {
    await fs.copyFile(path.join(__dirname, 'fixtures', 'valid', source), f.at(target));
  }
}

test('IP-17-C Knowledge marker gate keeps clean results and permits genuine ordinary and incremental leases', async t => {
  const f = await fixture(t);
  assert.deepEqual(await loadKnowledgeRepository(f.root), {status: 'missing', code: 'repository_missing'});
  await fs.mkdir(f.at('project-knowledge'));
  assert.deepEqual(await loadKnowledgeRepository(f.root), {status: 'incomplete', code: 'missing_location'});
  await repository(f);
  const baseline = await loadKnowledgeRepository(f.root);
  assert.equal(baseline.status, 'loaded');
  assert.equal(baseline.index.all().length, 2);

  await fs.mkdir(f.at(marker));
  assert.deepEqual(await loadKnowledgeRepository(f.root, {beforeRead() { assert.fail('managed content read'); }}), refusal);
  await fs.rmdir(f.at(marker));
  for (const acquire of [acquireSyncLock, acquireIncrementalLease]) {
    const lease = await acquire(f.root);
    try {
      const observed = await loadKnowledgeRepository(f.root);
      assert.equal(observed.status, 'loaded');
      assert.deepEqual(observed.index.all(), baseline.index.all());
      await fs.mkdir(f.at(marker));
      try { assert.deepEqual(await loadKnowledgeRepository(f.root), refusal); }
      finally { await fs.rmdir(f.at(marker)); }
    } finally { await releaseSyncLock(lease); }
  }
});

const lockPath = '.harness/sync-state.lock.yaml';
const journalPath = marker + '/recovery-plan.yaml';
const manifestPath = '.harness/manifest.yaml';
const reason = 'Reviewed synthetic fixture';
const fakeFingerprint = 'sha256:' + '0'.repeat(64);
const fixtureWorker = path.join(__dirname, 'fixtures', 'ip17-c', 'worker.cjs');
const fixtureEvidence = {kind: 'source_review', path: FIXTURE_SOURCE,
  hash: hashBytes(Buffer.from(FIXTURE_SOURCE_TEXT)), result: 'supports', details: 'Synthetic review of the fixed reference.'};
const review = fingerprint => ({fingerprint, reason});
const recovery = (fingerprint, action) => ({...review(fingerprint), action, confirmQuiescent: true});
const codes = result => result.errors.map(issue => issue.code);

async function setup(t) {
  const f = await fixture(t);
  await installCore(f.root.canonical, {schema_version: 1, source: {include: [FIXTURE_SOURCE]}});
  await repository(f);
  await fs.mkdir(f.at('synthetic'));
  await fs.writeFile(f.at(FIXTURE_SOURCE), FIXTURE_SOURCE_TEXT);
  await fs.writeFile(f.at(FIXTURE_MARKER), FIXTURE_ID + '\n');
  const claim = parseYaml(await fs.readFile(f.at(requirement), 'utf8'));
  const fixtureClaim = {...claim, status: 'approved', evidence: [fixtureEvidence]};
  await fs.writeFile(f.at(requirement), Buffer.from('\uFEFF# Preserve this exact fixture input.\r\n' +
    serializeYaml(fixtureClaim).replace(/\n/g, '\r\n')));
  await fs.writeFile(f.at(FIXTURE_TARGETS[2]), serializeYaml({schema_version: 1, edges: [{
    from: claim.id, to: 'FILE:' + FIXTURE_SOURCE, relation: 'IMPLEMENTED_AT', origin: 'semantic_review', evidence: [fixtureEvidence],
  }]}));
  await fs.appendFile(f.at('AGENTS.md'), '\nDisposable fixture instructions.\n');
  const raw = await Promise.all(FIXTURE_TARGETS.map(name => fs.readFile(f.at(name))));
  const retained = [manifestPath, 'AGENTS.md', '.gitignore', 'harness.yaml', FIXTURE_MARKER, FIXTURE_SOURCE];
  return {...f, raw, retained};
}

async function files(f, names) {
  return Promise.all(names.map(async name => {
    const stat = await fs.lstat(f.at(name), {bigint: true});
    return [name, hashBytes(await fs.readFile(f.at(name))), String(stat.ino), String(stat.mtimeNs), String(stat.ctimeNs)];
  }));
}

async function data(f) {
  return Object.fromEntries(await Promise.all(FIXTURE_TARGETS.map(async name => [name, parseYaml(await fs.readFile(f.at(name), 'utf8'))])));
}

function cli(f, ...args) {
  const result = spawnSync(process.execPath, [path.join(__dirname, '..', 'dist', 'cli.js'), ...args.map(arg =>
    arg === '=root' ? f.root.canonical : arg)], {cwd: f.root.canonical, encoding: 'utf8', timeout: 20000});
  assert.ifError(result.error);
  if (!args.includes('--json')) return result;
  assert.equal(result.stderr, '');
  assert.ok(!result.stdout.includes(f.root.canonical));
  const body = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(body), ['ok', 'data', 'warnings', 'errors']);
  assert.equal(result.status, body.ok ? 0 : 1);
  return body;
}

function crash(f, mode, fingerprint) {
  const result = spawnSync(process.execPath, [fixtureWorker, mode, f.root.canonical, fingerprint], {encoding: 'utf8', timeout: 60000});
  assert.ifError(result.error);
  assert.equal(result.status, mode === 'partial' ? 79 : 80, result.stderr);
  assert.equal(result.stderr, '');
}

test('IP-17-C registered execution binds exact identities and rejects shape-valid semantic loss', async t => {
  const f = await setup(t);
  const source = await data(f);
  const fixtureResult = fixtureCandidates(source);
  assert.deepEqual(fixtureCandidates(source), fixtureResult);
  const candidate = Object.fromEntries(fixtureResult.documents.map(row => [row.path, parseYaml(row.yaml)]));
  assert.equal(fixtureCandidateMeaning(candidate), fixtureResult.semanticHash);
  const normalized = structuredClone(candidate);
  normalized[requirement].claims.status = 'draft';
  assert.notEqual(fixtureCandidateMeaning(normalized), fixtureResult.semanticHash);
  assert.equal(candidate[requirement].claims.evidence[0].hash, fixtureEvidence.hash);
  assert.equal(candidate[FIXTURE_TARGETS[2]].links[0][0], source[requirement].id);

  const domain = 'knowledge-records';
  const names = [1, 2, 3];
  const registry = validateMigrationRegistry({id: 'isolated-proof', schemas: names.map(version =>
    ({domain, version, contract: 'contract-' + version, validator: 'validate-' + version})),
  steps: [2, 3].map(to => ({id: 'step-' + to, domain, from: to - 1, to,
    transformation: 'transform-' + to, preservation: 'preserve-' + to}))});
  const record = 'reference.yaml';
  const validators = registry.schemas.map(schema => ({schema, id: schema.validator, validate(value) {
    assert.equal(value[record].version, schema.version);
    assert.equal(typeof value[record].provenance, 'string');
  }}));
  const steps = registry.steps.map(step => ({step, transformation: step.transformation, preservation: step.preservation,
    transform(value) { return {[record]: {...value[record], version: step.to.version}}; },
    before: value => value[record].provenance, after: value => value[record].provenance,
  }));
  const make = (vs = validators, bs = steps) => bindMigration(registry, vs, bs);
  for (const [vs, bs] of [[validators.slice(1), steps], [validators, steps.slice(1)],
    [validators, [steps[0], steps[0]]], [validators, [steps[0], {...steps[1], preservation: 'unknown'}]],
    [validators, [steps[0], {...steps[1], transformation: 'unknown'}]],
    [[validators[0], validators[0], validators[2]], steps],
    [[...validators, validators[0]], steps]]) {
    assert.throws(() => make(vs, bs), {code: 'MIGRATION_BINDINGS_INVALID'});
  }
  const binding = make();
  const query = {domain, from: 1, to: 3};
  const input = {[record]: {version: 1, provenance: 'reviewed evidence'}};
  const executed = executeMigration(binding, query, input);
  assert.deepEqual(executed.stepIds, ['step-2', 'step-3']);
  assert.equal(parseYaml(executed.documents[0].yaml).version, 3);
  assert.ok(Object.isFrozen(executed.documents[0]));
  assert.equal(input[record].version, 1);
  assert.deepEqual(executeMigration(binding, {...query, to: 1}, input).documents, []);
  for (const invalid of [{...query, from: 99}, {...query, to: 99}]) {
    assert.throws(() => executeMigration(binding, invalid, input), {code: 'UNSUPPORTED_DATA_VERSION'});
  }
  let called = false;
  const getter = {get version() { called = true; return 1; }};
  const proxy = new Proxy({}, {ownKeys() { called = true; return []; }});
  const cycle = {};
  cycle.self = cycle;
  const shared = [{}];
  for (const malformed of [getter, proxy, cycle, [shared, shared], new Date(), {version: 1, bad: Infinity},
    {version: 1, bad: '\uD800'}, JSON.parse('{"__proto__":{}}')]) {
    assert.throws(() => executeMigration(binding, query, {[record]: malformed}), {code: 'MIGRATION_DATA_INVALID'});
  }
  assert.equal(called, false);
  assert.throws(() => executeMigration(binding, query, {[record]: {version: 1, provenance: 'x'.repeat(65536)}}),
    {code: 'MIGRATION_DATA_LIMIT'});
  for (const [transform, code] of [
    [() => {[Symbol.iterator]();}, 'MIGRATION_TRANSFORMATION_FAILED'],
    [() => ({[record]: {version: 3, provenance: 'changed evidence'}}), 'MIGRATION_PRESERVATION_FAILED'],
    [() => ({'other.yaml': {version: 3, provenance: 'reviewed evidence'}}), 'MIGRATION_PATH_SET_INVALID'],
  ]) {
    assert.throws(() => executeMigration(make(validators, [steps[0], {...steps[1], transform}]), query, input), {code});
    assert.equal(input[record].version, 1);
  }
});

test('IP-17-C production CLI and installation Doctor use real release compatibility and preserve refused diagnostics', async t => {
  const f = await fixture(t);
  assert.equal(cli(f, 'doctor', '--installation', '--root', '=root', '--json').data.versions.availability, 'unknown');
  const missing = cli(f, '--json', 'update', '--root', '=root', '--preview');
  assert.equal(missing.data.status, 'refused');
  assert.ok(missing.data.blockers.some(issue => issue.code === 'MISSING_MANIFEST'));
  assert.ok(codes(cli(f, 'migrate', '--root', '=root', '--json')).includes('MISSING_MANIFEST'));
  await installCore(f.root.canonical, {schema_version: 1, source: {include: []}});
  const before = await files(f, [manifestPath, 'harness.yaml', 'AGENTS.md']);
  const update = cli(f, '--json', 'update', '--root', '=root', '--preview');
  assert.equal(update.data.status, 'unchanged');
  const updated = cli(f, 'update', '--root', '=root', '--json');
  assert.equal(updated.data.outcome, 'unchanged');
  const migrate = cli(f, '--json', 'migrate', '--root', '=root', '--preview');
  assert.equal(migrate.data.availability, 'none_declared');
  assert.deepEqual(migrate.data.routes.map(route => route.status), Array(6).fill('unchanged'));
  assert.equal(migrate.data.datasetValidationPerformed, false);
  const migrated = cli(f, 'migrate', '--root', '=root', '--json');
  assert.equal(migrated.data.outcome, 'unchanged');
  const flags = ['--review-fingerprint', fakeFingerprint, '--reason', reason];
  const refusedMigration = cli(f, 'migrate', '--root', '=root', ...flags, '--json');
  const refusedUpdate = cli(f, 'update', '--root', '=root', ...flags, '--json');
  assert.deepEqual(codes(refusedMigration), ['MIGRATION_REVIEW_NOT_APPLICABLE']);
  assert.deepEqual(codes(refusedUpdate), ['UPGRADE_REVIEW_NOT_APPLICABLE']);
  assert.match(cli(f, 'migrate', '--root', '=root').stdout, /No changes/);
  for (const args of [
    ['migrate', 'recover'], ['update', '--preview', ...flags], ['update', '--force'], ['migrate', '--migration-file', 'x'],
    ['update', 'recover', '--action', 'cleanup', ...flags, '--confirm-quiescent'], ['update', '--reason', 'only'],
    ['update', '--root', '=root'], ['update', '--reason', 'x'.repeat(4100)], ['update', '--json'],
  ]) assert.deepEqual(codes(cli(f, '--json', ...args, '--root', '=root')), ['INVALID_ARGUMENTS']);
  const lstat = t.mock.method(fs, 'lstat');
  try {
    for (const root of [f.root.canonical + '\0', f.root.canonical + '\uD800']) {
      const result = await runVersionCommand(['update', '--root', root, '--json']);
      assert.deepEqual(codes(JSON.parse(result.stdout)), ['INVALID_ARGUMENTS']);
    }
    assert.equal(lstat.mock.callCount(), 0);
  } finally { lstat.mock.restore(); }
  assert.deepEqual(codes(cli(f, '--json', 'update', '--root', f.at('absent'))), ['INVALID_PROJECT_ROOT']);
  const doctor = cli(f, 'doctor', '--installation', '--root', '=root', '--json');
  assert.equal(doctor.data.versions.compatibility.code, 'RECOGNIZED_IDENTITY');
  assert.equal(doctor.data.completeInstallationVerified, false);
  assert.equal(doctor.data.nativeVerified, false);
  assert.equal(doctor.data.versions.datasetValidationPerformed, false);
  const recoveryInspection = cli(f, 'update', 'recover', '--root', '=root', '--json');
  assert.equal(recoveryInspection.data.status, 'none');
  assert.deepEqual(await files(f, [manifestPath, 'harness.yaml', 'AGENTS.md']), before);
  assert.deepEqual(codes(cli(f, '--json', 'update', '--root', '=root', '--reason', '\n')), ['INVALID_ARGUMENTS']);
  assert.equal(cli(f, '--json', '--version').data.text, '0.1.0');
  assert.match(cli(f, '--help').stdout, /no registered forward production release or migration/);
  t.diagnostic('CLI controls ' + JSON.stringify({update, updated, migrate, migrated, doctor, refusedMigration,
    refusedUpdate, recoveryInspection, missing}));

  const raw = await fs.readFile(f.at(manifestPath));
  for (const [version, code] of [['0.0.9', 'SOURCE_RELEASE_UNKNOWN'], ['0.1.1', 'RELEASE_DOWNGRADE']]) {
    await fs.writeFile(f.at(manifestPath), serializeManifest({...parseManifest(raw), framework_version: version}));
    assert.ok(codes(cli(f, 'update', '--root', '=root', '--json')).includes(code));
    assert.ok(codes(cli(f, 'doctor', '--installation', '--root', '=root', '--json')).includes('UPGRADE_REQUIRED'));
  }
  await fs.writeFile(f.at(manifestPath), serializeYaml({...parseManifest(raw), schema_version: 2}));
  assert.ok(codes(cli(f, 'migrate', '--root', '=root', '--json')).includes('UNSUPPORTED_SCHEMA_VERSION'));
  await fs.writeFile(f.at(manifestPath), raw);
  const lease = await acquireSyncLock(f.root);
  try {
    assert.ok(codes(cli(f, 'update', '--root', '=root', '--json')).includes('SYNC_LOCKED'));
    assert.ok(codes(cli(f, 'doctor', '--installation', '--root', '=root', '--json')).includes('SYNC_LOCKED'));
  } finally { await releaseSyncLock(lease); }
  await fs.mkdir(f.at('.codex/hooks'), {recursive: true});
  await fs.writeFile(f.at('.codex/hooks/io.cjs'), 'unowned fixture');
  assert.ok(codes(cli(f, 'migrate', '--root', '=root', '--json')).includes('NATIVE_UNOWNED_CONFLICT'));
  await fs.unlink(f.at('.harness/semantic-contract.md'));
  assert.ok(codes(cli(f, 'update', '--root', '=root', '--json')).includes('MISSING_OWNED_FILE'));
});

test('IP-17-C fixture replacement reobserves review, preserves raw backups and commits only its fixed data', {timeout: 120000}, async t => {
  const f = await setup(t);
  const root = f.root.canonical;
  const kept = await files(f, f.retained);
  for (const [name, bytes] of [
    ['project-knowledge/requirements/unrelated.yaml', f.raw[1]], ['.harness/source-snapshot.yaml', 'x'],
    ['.harness/sync-state.yaml', 'x'], ['.harness/index.yaml', 'x'], ['project-knowledge/graph/Relationships.yaml', 'x'],
  ]) {
    try { await fs.writeFile(f.at(name), bytes, {flag: 'wx'}); }
    catch (error) {
      if (error.code === 'EEXIST' && name.endsWith('/Relationships.yaml')) {
        t.diagnostic('Distinct case-fold fixture path unavailable on this filesystem.');
        continue;
      }
      throw error;
    }
    try { await assert.rejects(planMigrationFixture(root)); }
    finally { await fs.unlink(f.at(name)); }
  }
  const old = await planMigrationFixture(root);
  assert.deepEqual(await planMigrationFixture(root), old);
  await fs.appendFile(f.at(requirement), '# reviewed bytes changed\n');
  await assert.rejects(applyMigrationFixture(root, review(old.reviewFingerprint)), {code: 'MIGRATION_REVIEW_MISMATCH'});
  await assert.rejects(fs.lstat(f.at(lockPath)), {code: 'ENOENT'});
  await fs.writeFile(f.at(requirement), f.raw[1]);
  const plan = await planMigrationFixture(root);
  const intercept = fs.unlink;
  let proved = 0;
  const hook = t.mock.method(fs, 'unlink', async name => {
    if (name === f.at(FIXTURE_TARGETS[0])) {
      assert.equal((await fs.lstat(f.at(lockPath))).isFile(), true);
      for (const [index, bytes] of f.raw.entries()) {
        const backup = f.at(marker + '/backup-' + index + '.bin');
        const candidate = f.at(marker + '/candidate-' + index + '.bin');
        assert.deepEqual(await fs.readFile(backup), bytes);
        assert.notEqual((await fs.lstat(backup, {bigint: true})).ino, (await fs.lstat(candidate, {bigint: true})).ino);
        proved++;
      }
    }
    return intercept(name);
  });
  let result;
  try { result = await applyMigrationFixture(root, review(plan.reviewFingerprint)); }
  finally { hook.mock.restore(); }
  assert.equal(proved, 3);
  assert.equal(result.outcome, 'committed');
  assert.equal(result.semanticHash, plan.semanticHash);
  assert.equal(fixtureCandidateMeaning(await data(f)), plan.semanticHash);
  for (const [index, row] of result.entries.entries()) {
    assert.equal(row.originalHash, row.backupHash);
    assert.equal(hashBytes(await fs.readFile(f.at(FIXTURE_TARGETS[index]))), row.candidateHash);
  }
  assert.deepEqual(await files(f, f.retained), kept);
  await assert.rejects(fs.lstat(f.at(marker)), {code: 'ENOENT'});
  await assert.rejects(fs.lstat(f.at(lockPath)), {code: 'ENOENT'});
  await assert.rejects(planMigrationFixture(root), {code: 'INVALID_CONTRACT'});
  t.diagnostic('Fixture commit ' + JSON.stringify({plan, result, rawBackupsProved: proved,
    unchanged: kept.map(([name, hash]) => ({name, hash})), stageRemoved: true, lockReleased: true}));
});

test('IP-17-C fixture publication preserves a late destination and retains uncertain stage evidence', {timeout: 120000}, async t => {
  const f = await setup(t);
  const root = f.root.canonical;
  const plan = await planMigrationFixture(root);
  const link = fs.link;
  const lateBytes = Buffer.from('Independent fixture edit\n');
  let inserted = false;
  const hook = t.mock.method(fs, 'link', async (source, target) => {
    if (source === f.at(marker + '/publish-0.bin')) {
      await fs.writeFile(target, lateBytes, {flag: 'wx'});
      inserted = true;
    }
    return link(source, target);
  });
  try { await assert.rejects(applyMigrationFixture(root, review(plan.reviewFingerprint)), {code: 'MIGRATION_RECOVERY_REQUIRED'}); }
  finally { hook.mock.restore(); }
  assert.equal(inserted, true);
  assert.deepEqual(await fs.readFile(f.at(FIXTURE_TARGETS[0])), lateBytes);
  assert.deepEqual(await fs.readFile(f.at(marker + '/backup-0.bin')), f.raw[0]);
  assert.equal((await inspectMigrationRecoveryFixture(root)).status, 'blocked');

  const terminal = await setup(t);
  const reviewed = await planMigrationFixture(terminal.root.canonical);
  const interrupted = spawnSync(process.execPath, [fixtureWorker, 'cleanup-fault', terminal.root.canonical,
    reviewed.reviewFingerprint], {encoding: 'utf8', timeout: 60000});
  assert.ifError(interrupted.error);
  assert.equal(interrupted.status, 1, interrupted.stderr);
  assert.equal(interrupted.stderr.trim(), 'MIGRATION_RECOVERY_REQUIRED');
  assert.equal((await fs.lstat(terminal.at(marker))).isDirectory(), true);
  assert.equal((await fs.lstat(terminal.at(lockPath))).isFile(), true);
  await fs.unlink(terminal.at(lockPath));
  const evidence = await inspectMigrationRecoveryFixture(terminal.root.canonical);
  assert.equal(evidence.status, 'blocked');
  assert.equal(fixtureCandidateMeaning(await data(terminal)), reviewed.semanticHash);
  t.diagnostic('Uncertain fixture evidence ' + JSON.stringify({lateDestinationPreserved: true,
    originalBackupRetained: true, terminalDataVerified: true, terminalStageRetained: true, cleanupInspection: evidence}));
});

test('IP-17-C child interruption before commit admits reviewed rollback under a fresh shared lease', {timeout: 180000}, async t => {
  const f = await setup(t);
  const root = f.root.canonical;
  const kept = await files(f, f.retained);
  const plan = await planMigrationFixture(root);
  crash(f, 'partial', plan.reviewFingerprint);
  const abandoned = await inspectMigrationRecoveryFixture(root);
  assert.equal(abandoned.status, 'blocked');
  assert.deepEqual(abandoned.diagnostics.map(item => item.code), ['MIGRATION_OFFLINE_LEASE_RESOLUTION_REQUIRED']);
  const fixtureControl = cli(f, '--json', 'update', 'recover', '--root', '=root');
  assert.equal(fixtureControl.data.status, 'blocked');
  assert.deepEqual(fixtureControl.data.diagnostics.map(item => item.code), ['DATA_MIGRATION_RECOVERY_UNAVAILABLE']);
  assert.ok(codes(cli(f, 'migrate', '--root', '=root', '--json')).includes('UPGRADE_STAGING_PRESENT'));
  const productionDecision = cli(f, '--json', 'update', 'recover', '--root', '=root', '--action', 'rollback',
    '--review-fingerprint', fakeFingerprint, '--reason', reason, '--confirm-quiescent');
  assert.deepEqual(codes(productionDecision), ['DATA_MIGRATION_RECOVERY_UNAVAILABLE']);
  const interruptedDoctor = cli(f, 'doctor', '--installation', '--root', '=root', '--json');
  assert.equal(interruptedDoctor.data, null);
  assert.ok(codes(interruptedDoctor).includes('RECOVERY_REQUIRED'));
  // The explicitly spawned process is dead and this is its known disposable lock.
  await fs.unlink(f.at(lockPath));
  await assert.rejects(clearState(f.root), {code: 'RECOVERY_REQUIRED'});
  await assert.rejects(readManifest(root), {code: 'RECOVERY_REQUIRED'});
  await assert.rejects(prepareBootstrap(f.root, {project_id: 'p', branch: null}), {code: 'RECOVERY_REQUIRED'});
  const installer = await previewCoreInstallation(root);
  assert.equal(installer.execution, 'refused');
  assert.ok(installer.blockers.some(item => item.code === 'RECOVERY_REQUIRED'));
  assert.deepEqual(await loadKnowledgeRepository(f.root), refusal);
  assert.equal((await inspectSyncState(f.root)).status, 'recovery_required');
  assert.equal((await inspectBootstrapRecovery(f.root)).report().actions.length, 0);
  assert.equal((await inspectIncrementalRecovery(f.root)).report().actions.length, 0);
  await assert.rejects(acquireSyncLock(f.root), {code: 'RECOVERY_REQUIRED'});
  await assert.rejects(recoverUpgrade(root, recovery(fakeFingerprint, 'rollback')), {code: 'DATA_MIGRATION_RECOVERY_UNAVAILABLE'});
  const ready = await inspectMigrationRecoveryFixture(root);
  assert.equal(ready.status, 'rollback_available');
  assert.deepEqual(ready.entries.map(row => row.state), ['published', 'original', 'original']);
  await assert.rejects(recoverMigrationFixture(root, recovery(fakeFingerprint, 'rollback')),
    {code: 'MIGRATION_RECOVERY_REVIEW_MISMATCH'});
  for (const [index, bytes] of f.raw.entries()) assert.deepEqual(await fs.readFile(f.at(marker + '/backup-' + index + '.bin')), bytes);

  const child = fork(fixtureWorker, ['hold-recovery', root, ready.reviewFingerprint], {silent: true});
  t.after(() => child.exitCode === null && child.kill());
  const output = [];
  const errors = [];
  child.stdout.on('data', chunk => output.push(chunk));
  child.stderr.on('data', chunk => errors.push(chunk));
  const closed = once(child, 'close');
  const wait = Promise.race([once(child, 'message'), closed.then(([code]) => { throw Error('Recovery worker exited ' + code + ' ' + errors.join('')); })]);
  const [message, handle] = await wait;
  assert.equal(message, 'ready');
  assert.equal(handle, undefined);
  const competing = await inspectMigrationRecoveryFixture(root);
  assert.deepEqual(competing.diagnostics.map(item => item.code), ['MIGRATION_LOCK_UNPROVED']);
  await assert.rejects(recoverMigrationFixture(root, recovery(ready.reviewFingerprint, 'rollback')),
    {code: 'MIGRATION_LOCK_UNPROVED'});
  child.send('resume');
  assert.deepEqual(await closed, [0, null], errors.join(''));
  const result = JSON.parse(Buffer.concat(output).toString('utf8'));
  assert.equal(result.outcome, 'rolled_back');
  for (const [index, bytes] of f.raw.entries()) assert.deepEqual(await fs.readFile(f.at(FIXTURE_TARGETS[index])), bytes);
  assert.equal(fixtureCandidates(await data(f)).semanticHash, plan.semanticHash);
  assert.deepEqual(await files(f, f.retained), kept);
  await assert.rejects(fs.lstat(f.at(marker)), {code: 'ENOENT'});
  await assert.rejects(fs.lstat(f.at(lockPath)), {code: 'ENOENT'});
  t.diagnostic('Fixture rollback ' + JSON.stringify({abandoned, competing, ready, result, fixtureControl,
    productionDecision, interruptedDoctor, rawRestored: true, stageRemoved: true, lockReleased: true}));
});

test('IP-17-C committed fixture recovery distinguishes terminal proof from tampering and later edits', {timeout: 180000}, async t => {
  const f = await setup(t);
  const root = f.root.canonical;
  const plan = await planMigrationFixture(root);
  crash(f, 'committed', plan.reviewFingerprint);
  assert.equal((await inspectMigrationRecoveryFixture(root)).status, 'blocked');
  await fs.unlink(f.at(lockPath));
  const ready = await inspectMigrationRecoveryFixture(root);
  assert.equal(ready.status, 'committed_cleanup_available');
  const after = await files(f, [...FIXTURE_TARGETS, ...f.retained]);
  const raw = await fs.readFile(f.at(journalPath));
  await fs.writeFile(f.at(journalPath), serializeYaml({...parseYaml(raw.toString()), kind: 'core-upgrade'}));
  const wrongKind = await inspectMigrationRecoveryFixture(root);
  assert.deepEqual(wrongKind.diagnostics.map(item => item.code), ['MIGRATION_WRONG_JOURNAL_KIND']);
  await fs.writeFile(f.at(journalPath), Buffer.alloc(65537));
  assert.equal((await inspectMigrationRecoveryFixture(root)).status, 'blocked');
  await fs.writeFile(f.at(journalPath), serializeYaml({...parseYaml(raw.toString()), bindings: fakeFingerprint}));
  assert.equal((await inspectMigrationRecoveryFixture(root)).status, 'blocked');
  await fs.writeFile(f.at(journalPath), raw);
  await fs.writeFile(f.at(marker + '/unknown.bin'), 'keep unknown bytes');
  assert.equal((await inspectMigrationRecoveryFixture(root)).status, 'blocked');
  await fs.unlink(f.at(marker + '/unknown.bin'));
  await assert.rejects(recoverMigrationFixture(root, recovery(ready.reviewFingerprint, 'finish')),
    {code: 'MIGRATION_RECOVERY_REVIEW_MISMATCH'});
  assert.deepEqual(await files(f, [...FIXTURE_TARGETS, ...f.retained]), after);
  const fresh = await inspectMigrationRecoveryFixture(root);
  const result = await recoverMigrationFixture(root, recovery(fresh.reviewFingerprint, 'finish'));
  assert.equal(result.outcome, 'finished');
  assert.equal(result.semanticHash, plan.semanticHash);
  assert.deepEqual(await files(f, [...FIXTURE_TARGETS, ...f.retained]), after);
  await assert.rejects(fs.lstat(f.at(marker)), {code: 'ENOENT'});
  await assert.rejects(fs.lstat(f.at(lockPath)), {code: 'ENOENT'});

  const edited = await setup(t);
  const editedPlan = await planMigrationFixture(edited.root.canonical);
  crash(edited, 'partial', editedPlan.reviewFingerprint);
  await fs.unlink(edited.at(lockPath));
  const eligible = await inspectMigrationRecoveryFixture(edited.root.canonical);
  const live = edited.at(FIXTURE_TARGETS[0]);
  const sameBytes = await fs.readFile(live);
  const originalOwner = await fs.lstat(live, {bigint: true});
  await fs.rename(live, edited.at(marker + '/operator-saved.bin'));
  assert.equal((await inspectMigrationRecoveryFixture(edited.root.canonical)).status, 'blocked');
  await fs.writeFile(live, sameBytes, {flag: 'wx'});
  assert.notEqual((await fs.lstat(live, {bigint: true})).ino, originalOwner.ino);
  await fs.unlink(edited.at(marker + '/operator-saved.bin'));
  const recreated = await inspectMigrationRecoveryFixture(edited.root.canonical);
  assert.equal(recreated.status, 'blocked');
  await fs.appendFile(live, '# operator edit\n');
  await assert.rejects(recoverMigrationFixture(edited.root.canonical, recovery(eligible.reviewFingerprint, 'rollback')));
  assert.match(await fs.readFile(live, 'utf8'), /operator edit/);
  assert.equal((await fs.lstat(edited.at(marker))).isDirectory(), true);
  t.diagnostic('Fixture finish and refusals ' + JSON.stringify({ready, result, wrongKind, recreated,
    committedDataKept: true, operatorEditKept: true, stageRemoved: true, lockReleased: true}));
});

test('IP-17-C fixture recovery rejects a genuine strict Core journal without consuming it', {timeout: 60000}, async t => {
  const f = await setup(t);
  const pack = await fixture(t);
  const version = '0.1.1-validation-fixture';
  await fs.writeFile(pack.at('package.json'), JSON.stringify({version}));
  for (const asset of CATALOG.filter(row => row.source)) {
    await fs.mkdir(path.dirname(pack.at(asset.source)), {recursive: true});
    const bytes = await fs.readFile(path.join(PACKAGE_DIRECTORY, asset.source));
    await fs.writeFile(pack.at(asset.source), asset.path === '.harness/semantic-contract.md' ?
      Buffer.concat([bytes, Buffer.from('\nSynthetic Core stage fixture.\n')]) : bytes);
  }
  const profile = 'validation-fixture-profile';
  const registry = validateCompatibilityRegistry({
    id: 'validation-fixture-core',
    profiles: [{id: profile, contracts: DATA_DOMAINS.map(domain => ({domain, version: 1}))}],
    releases: ['0.1.0', version].map(release => ({version: release, manifestSchema: 1, profile})),
    edges: [{id: 'fixture-edge', from: '0.1.0', to: version, sourceManifestSchema: 1, targetManifestSchema: 1,
      sourceProfile: profile, targetProfile: profile, review: 'fixture-core-review', dataCompatibility: 'same_profile', migrations: []}],
  }, MIGRATION_REGISTRY);
  const source = testSource(f.root.canonical, pack.root.canonical, registry);
  const preview = await source.observe();
  assert.equal(preview.plan.status, 'review_required');
  const lock = await acquireUpgradeLease(f.root);
  try {
    assert.throws(() => migrationLease.observe(f.root, lock), {code: 'INVALID_CONTRACT'});
    const op = new UpgradeTransaction(f.root, lock, source);
    await op.stage(await op.observe(), review(preview.plan.reviewFingerprint));
    const before = await files(f, [journalPath, lockPath, manifestPath]);
    assert.equal(parseJournal(await fs.readFile(f.at(journalPath))).kind, 'core-upgrade');
    const refused = await inspectMigrationRecoveryFixture(f.root.canonical);
    assert.deepEqual(refused.diagnostics.map(item => item.code), ['MIGRATION_WRONG_JOURNAL_KIND']);
    await assert.rejects(recoverMigrationFixture(f.root.canonical, recovery(fakeFingerprint, 'rollback')),
      {code: 'MIGRATION_WRONG_JOURNAL_KIND'});
    assert.deepEqual(await files(f, [journalPath, lockPath, manifestPath]), before);
    t.diagnostic('Wrong-kind refusal ' + JSON.stringify({refused, verifiedCoreJournal: true, evidenceUnchanged: true}));
  } finally { abandonUpgradeLease(f.root, lock); }
});

test('IP-17-C fixture admission refuses wrong roots, linked data, unproved leases and corrupted evidence', {timeout: 180000}, async t => {
  const f = await setup(t);
  const sibling = await fixture(t);
  const root = f.root.canonical;
  await assert.rejects(planMigrationFixture(sibling.root.canonical));
  await assert.rejects(migrationLease.recover(Object.freeze({})), {code: 'INVALID_MIGRATION_RECOVERY_ADMISSION'});
  await assert.rejects(acquireUpgradeRecoveryLease(Object.freeze({})), {code: 'INVALID_UPGRADE_RECOVERY_ADMISSION'});
  const owner = await migrationLease.acquire(f.root);
  try {
    assert.throws(() => readUpgradeLease(f.root, owner), {code: 'INVALID_CONTRACT'});
    assert.throws(() => migrationLease.observe(sibling.root, owner), {code: 'INVALID_CONTRACT'});
    await assert.rejects(releaseSyncLock(owner), {code: 'INVALID_CONTRACT'});
    await assert.rejects(acquireUpgradeLease(f.root), {code: 'SYNC_LOCKED'});
  } finally { await migrationLease.release(f.root, owner); }

  const external = sibling.at('fixture-file-link');
  await fs.link(f.at(requirement), external);
  try { await assert.rejects(planMigrationFixture(root)); }
  finally { await fs.unlink(external); }
  await fs.unlink(f.at(requirement));
  await fs.mkdir(f.at(requirement));
  try { await assert.rejects(planMigrationFixture(root)); }
  finally { await fs.rmdir(f.at(requirement)); }
  await fs.writeFile(f.at(requirement), Buffer.alloc(65537));
  await assert.rejects(planMigrationFixture(root));
  await fs.writeFile(f.at(requirement), f.raw[1]);
  const before = await files(f, FIXTURE_TARGETS);
  const plan = await planMigrationFixture(root);
  const link = fs.link;
  const capability = t.mock.method(fs, 'link', (source, target) => {
    if (target === f.at(marker + '/link-check-peer.bin')) {
      throw Object.assign(new Error('fixture hardlink unavailable'), {code: 'EXDEV'});
    }
    return link(source, target);
  });
  try { await assert.rejects(applyMigrationFixture(root, review(plan.reviewFingerprint)), {code: 'MIGRATION_RECOVERY_REQUIRED'}); }
  finally { capability.mock.restore(); }
  assert.deepEqual(await files(f, FIXTURE_TARGETS), before);
  assert.equal((await inspectMigrationRecoveryFixture(root)).status, 'blocked');

  const damaged = [];
  for (const [name, content] of [[marker + '/backup-1.bin', 'altered backup'], [FIXTURE_SOURCE, 'changed unchanged-reference']]) {
    const changed = await setup(t);
    const target = changed.root.canonical;
    const preview = await planMigrationFixture(target);
    crash(changed, 'partial', preview.reviewFingerprint);
    await fs.unlink(changed.at(lockPath));
    const ready = await inspectMigrationRecoveryFixture(target);
    assert.equal(ready.status, 'rollback_available');
    const targets = await files(changed, FIXTURE_TARGETS);
    await fs.writeFile(changed.at(name), content);
    const refusal = await inspectMigrationRecoveryFixture(target);
    assert.equal(refusal.status, 'blocked');
    await assert.rejects(recoverMigrationFixture(target, recovery(ready.reviewFingerprint, 'rollback')));
    assert.deepEqual(await files(changed, FIXTURE_TARGETS), targets);
    assert.equal(await fs.readFile(changed.at(name), 'utf8'), content);
    assert.equal((await fs.lstat(changed.at(marker))).isDirectory(), true);
    damaged.push({path: name, diagnostics: refusal.diagnostics});
  }
  t.diagnostic('Fixture admission refusals ' + JSON.stringify({damaged, hardlinkFailurePreservedTargets: true,
    wrongDomainOwnersRefused: true, wrongRootRefused: true, unsafeFileKindsRefused: true}));
});

test('IP-17-C Knowledge marker gate refuses mid-observation appearance, folded and unsafe paths, and uncertain absence', async t => {
  const f = await fixture(t);
  await repository(f);
  for (const hook of ['beforeRead', 'beforeFinish']) {
    assert.deepEqual(await loadKnowledgeRepository(f.root, {[hook]: () => fs.mkdir(f.at(marker))}), refusal);
    await fs.rmdir(f.at(marker));
  }
  const folded = f.at('.harness/UPGRADE-STAGING');
  await fs.mkdir(folded);
  assert.deepEqual(await loadKnowledgeRepository(f.root), refusal);
  await fs.rmdir(folded);
  await fs.writeFile(f.at(marker), 'unsafe marker path', {flag: 'wx'});
  assert.deepEqual(await loadKnowledgeRepository(f.root), refusal);
  await fs.unlink(f.at(marker));

  const open = fs.opendir;
  const deny = t.mock.method(fs, 'opendir', async (name, ...args) => {
    if (name === f.at('.harness')) throw Object.assign(new Error('fixture access fault'), {code: 'EACCES'});
    return open(name, ...args);
  });
  try { assert.deepEqual(await loadKnowledgeRepository(f.root), refusal); }
  finally { deny.mock.restore(); }
  assert.equal((await loadKnowledgeRepository(f.root)).status, 'loaded');
});

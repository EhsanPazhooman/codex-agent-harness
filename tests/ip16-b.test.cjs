const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const installer = require('../dist/installer');
const sync = require('../dist/sync');
const { hashBytes } = require('../dist/infrastructure/hashing');
const { serializeYaml } = require('../dist/infrastructure/yaml');
const { validateConfig } = require('../dist/config/validation');
const { MANIFEST_PATH, IGNORE_BLOCK } = require('../dist/installer/catalog');

const repo = path.join(__dirname, '..');
const cli = path.join(repo, 'dist', 'cli.js');
const config = {schema_version: 1, source: {include: []}};
const lockPath = '.harness/sync-state.lock.yaml';
const skill = '.agents/skills/project-sync/SKILL.md';
const eio = () => Object.assign(new Error('private injected failure'), {code: 'EIO'});

async function fixture(t) {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ip16 b-')));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  const at = relative => path.join(root, relative);
  const put = async (relative, bytes) => {
    await fs.mkdir(path.dirname(at(relative)), {recursive: true});
    await fs.writeFile(at(relative), bytes);
  };
  return {root, at, put};
}
async function listing(root, metadata = false) {
  const facts = [];
  async function visit(name) {
    const absolute = path.join(root, name);
    const stat = await fs.lstat(absolute, {bigint: true});
    if (stat.isSymbolicLink()) facts.push([name, 'link', await fs.readlink(absolute)]);
    else if (stat.isDirectory()) {
      facts.push([name, 'directory', ...(metadata ? [String(stat.ino), String(stat.mtimeNs)] : [])]);
      for (const leaf of (await fs.readdir(absolute)).sort()) await visit(path.posix.join(name, leaf));
    } else facts.push([name, hashBytes(await fs.readFile(absolute)),
      ...(metadata ? [String(stat.ino), String(stat.mtimeNs), String(stat.nlink)] : [])]);
  }
  await visit('');
  return facts;
}
function run(f, args, input) {
  const child = spawnSync(process.execPath, [cli, ...args], {cwd: f.root, input, encoding: 'utf8', timeout: 30000});
  assert.ifError(child.error);
  if (!args.includes('--json')) return child;
  assert.equal(child.stderr, '');
  const result = JSON.parse(child.stdout);
  assert.deepEqual(Object.keys(result), ['ok', 'data', 'warnings', 'errors']);
  assert.equal(child.status, result.ok ? 0 : 1);
  if (!result.ok) assert.equal(result.data, null);
  return result;
}
const args = f => ['--json', 'init', '--root', f.root];
const cfgText = JSON.stringify(config);
const codes = result => result.errors.map(item => item.code);
const review = preview => ({fingerprint: preview.reviewFingerprint, reason: 'Reviewed preservation for this fixture.'});
const rejected = (operation, ...expected) =>
  assert.rejects(operation, error => { assert.deepEqual(error.codes ?? [error.code], expected); return true; });
const absent = absolute => assert.rejects(fs.lstat(absolute), {code: 'ENOENT'});

test('IP-16-B CLI preview grammar and strict config stdin are read-only', async t => {
  const f = await fixture(t);
  const before = await listing(f.root);
  const preview = run(f, [...args(f), '--config-stdin', '--preview'], cfgText);
  assert.equal(preview.data.execution, 'create');
  assert.equal(preview.data.plan.completeInstallationVerified, false);
  assert.match(preview.data.reviewFingerprint, /^sha256:[0-9a-f]{64}$/);
  assert.deepEqual(preview.warnings.map(x => x.code), ['EMPTY_SOURCE_SCOPE']);
  for (const extra of [
    ['--preview', '--preview'], ['--root'], ['--reason', 'example'], ['--config-stdin', 'file.json'],
    ['--preview', '--review-fingerprint', preview.data.reviewFingerprint, '--reason', 'example'],
    ['--review-fingerprint', 'bad', '--reason', 'example'], ['--unknown'], ['--json'],
  ]) assert.deepEqual(codes(run(f, [...args(f), ...extra])), ['INVALID_ARGUMENTS']);
  assert.deepEqual(codes(run(f, ['--json', 'init', '--preview'])), ['INVALID_ARGUMENTS']);
  assert.deepEqual(codes(run(f, ['--json', 'init', '--root', '.', '--preview'])), ['UNSAFE_INSTALL_PATH']);
  assert.deepEqual(codes(run(f, args(f), cfgText)), ['MISSING_CONFIG']);
  for (const invalid of ['{"schema_version":1,"schema_version":1}', '[]', '{} {}', '{"x":"\\ud800"}',
    Buffer.from([0xff])]) {
    assert.deepEqual(codes(run(f, [...args(f), '--config-stdin', '--preview'], invalid)), ['INSTALL_CONFIG_INPUT_INVALID']);
  }
  assert.deepEqual(codes(run(f, [...args(f), '--config-stdin', '--preview'], ' '.repeat(1048577))), ['INSTALL_CONFIG_INPUT_LIMIT']);
  assert.match(run(f, ['--help']).stdout, /Init preview \(POSIX\)[\s\S]+Init preview \(CMD\)/);
  assert.deepEqual(await listing(f.root), before);
});

test('IP-16-B fresh CLI install publishes exact core bytes and manifest, then makes an exact no-op', async t => {
  const f = await fixture(t);
  const first = run(f, [...args(f), '--config-stdin'], cfgText);
  assert.equal(first.data.outcome, 'installed');
  assert.equal(first.data.created.length, 10);
  assert.equal(first.data.created.at(-1), MANIFEST_PATH);
  assert.equal(first.data.nativeDeferred.length, 5);
  assert.equal(first.data.nativeVerified, false);
  assert.equal(first.data.sourceFreshnessVerified, false);
  const {manifest, hash} = await installer.readManifest(f.root);
  assert.equal(first.data.manifestHash, hash);
  assert.equal(manifest.files.length, 9);
  const {assets} = await installer.inspectInstallationAssets();
  for (const item of manifest.files) {
    const asset = assets.find(x => x.path === item.path);
    assert.equal(asset.group, 'core');
    assert.equal(asset.owner, item.owner);
    const expected = asset.source ? await fs.readFile(path.join(repo, asset.source)) :
      Buffer.from(item.path === '.gitignore' ? IGNORE_BLOCK : serializeYaml(validateConfig(config)));
    assert.deepEqual(await fs.readFile(f.at(item.path)), expected);
    assert.equal(hashBytes(expected), item.installed_hash);
  }
  assert.deepEqual(await fs.readdir(f.at('.harness')), ['manifest.yaml', 'semantic-contract.md']);
  assert.deepEqual((await fs.readdir(f.root)).sort(), ['.agents', '.gitignore', '.harness', 'AGENTS.md', 'harness.yaml']);
  const before = await listing(f.root, true);
  const second = run(f, args(f));
  assert.equal(second.data.outcome, 'unchanged');
  assert.deepEqual(second.data.created, []);
  assert.equal(second.data.manifestHash, hash);
  assert.equal(second.data.manualReview.length, 2);
  assert.deepEqual(await listing(f.root, true), before);
});

test('IP-16-B review binds exact shared preservation, root identity and config', async t => {
  const f = await fixture(t);
  const other = await fixture(t);
  const shared = {'AGENTS.md': 'Private instructions\r\n', '.gitignore': '# Developer rules\r\n',
    'harness.yaml': 'schema_version: 1\r\nsource: {include: []}\r\n', '.codex/config.toml': '# Native sentinel\n',
    'project-knowledge/global.yaml': '# Knowledge sentinel\n', '.harness/source-snapshot.yaml': '# Baseline sentinel\n',
    '.harness/sync-state.yaml': serializeYaml({schema_version: 1, transaction_id: 'a'.repeat(32),
      plan_hash: hashBytes(Buffer.from('fixture plan')), status: 'pending', phase: 'completed',
      recovery_required: false, outcome: 'committed'})};
  for (const [name, text] of Object.entries(shared)) {
    await f.put(name, text);
    await other.put(name, text);
  }
  const initial = await installer.previewCoreInstallation(f.root);
  assert.equal(initial.execution, 'review_required');
  assert.equal(initial.plan.coreEligible, false);
  assert.equal(initial.plan.manualReview.length, 2);
  await rejected(installer.installCore(f.root), 'INSTALL_REVIEW_REQUIRED');
  await rejected(installer.installCore(other.root, undefined, review(initial)), 'INSTALL_REVIEW_MISMATCH');
  await f.put('AGENTS.md', 'Changed instructions\r\n');
  await rejected(installer.installCore(f.root, undefined, review(initial)), 'INSTALL_REVIEW_MISMATCH');
  const updated = await installer.previewCoreInstallation(f.root);
  await rejected(installer.installCore(f.root, {schema_version: 1, source: {include: ['other/**']}}, review(updated)), 'CONFIG_CONFLICT');
  const actual = await installer.installCore(f.root, undefined, review(updated));
  assert.equal(actual.sharedReviewAcknowledged, true);
  assert.equal(actual.manualReview.length, 2);
  assert.equal((await installer.readManifest(f.root)).manifest.files.length, 6);
  for (const [name, text] of Object.entries(shared)) {
    assert.equal(await fs.readFile(f.at(name), 'utf8'), name === 'AGENTS.md' ? 'Changed instructions\r\n' : text);
  }
  await rejected(installer.installCore(f.root, undefined, review(updated)), 'INSTALL_REVIEW_MISMATCH');
  assert.equal((await installer.installCore(f.root)).outcome, 'unchanged');
});

test('IP-16-B blocks additions, upgrade, bad manifest and identical unowned framework resources', async t => {
  const f = await fixture(t);
  const currentVersion = require('../package.json').version;
  const data = (version = currentVersion, files = []) => installer.serializeManifest({schema_version: 1, framework_version: version, files});
  for (const [bytes, reason] of [[data(), 'INSTALL_ADDITIONS_DEFERRED'], [data('0.1.0'), 'UPGRADE_REQUIRED'],
    [data('9.9.9'), 'UPGRADE_REQUIRED'],
    ['private invalid manifest', 'INVALID_MANIFEST']]) {
    await f.put(MANIFEST_PATH, bytes);
    const before = await listing(f.root, true);
    const plan = await installer.previewCoreInstallation(f.root, config);
    await rejected(installer.installCore(f.root, config, review(plan)), reason);
    assert.deepEqual(await listing(f.root, true), before);
  }
  await fs.unlink(f.at(MANIFEST_PATH));
  await f.put(skill, await fs.readFile(path.join(repo, 'templates', skill)));
  const plan = await installer.previewCoreInstallation(f.root, config);
  await rejected(installer.installCore(f.root, config, review(plan)), 'OWNERSHIP_CONFLICT');
  await absent(f.at(lockPath));
  await f.put(MANIFEST_PATH, data(currentVersion, [{path: skill, owner: 'framework',
    installed_hash: hashBytes(await fs.readFile(f.at(skill)))}]));
  await f.put(skill, 'modified owned resource');
  await rejected(installer.installCore(f.root, config), 'OWNED_FILE_CHANGED', 'INSTALL_ADDITIONS_DEFERRED');
  await fs.unlink(f.at(skill));
  await rejected(installer.installCore(f.root, config), 'MISSING_OWNED_FILE', 'INSTALL_ADDITIONS_DEFERRED');
});

test('IP-16-B a genuine Sync owner blocks init and cannot enter the installer domain', async t => {
  const f = await fixture(t);
  const owner = await sync.acquireSyncLock({canonical: f.root});
  try {
    const before = await listing(f.root, true);
    await assert.rejects(sync.installerSyncObserver({canonical: f.root}, owner)(), {code: 'INVALID_CONTRACT'});
    const observed = await installer.previewCoreInstallation(f.root, config);
    assert.equal(observed.plan.syncState, 'locked');
    await rejected(installer.installCore(f.root, config), 'SYNC_LOCKED');
    assert.deepEqual(await listing(f.root, true), before);
  } finally { await sync.releaseSyncLock(owner); }
  const other = await fixture(t);
  const installerLease = await sync.acquireInstallerLease({canonical: f.root});
  const view = sync.installerSyncObserver({canonical: f.root}, installerLease);
  assert.equal((await view()).status, 'clear');
  await assert.rejects(sync.installerSyncObserver({canonical: other.root}, installerLease)(), {code: 'INVALID_CONTRACT'});
  await sync.releaseSyncLock(installerLease);
  await assert.rejects(view(), {code: 'INVALID_CONTRACT'});
});

test('IP-16-B ordinary staging and create-only publication errors roll back proved paths', async t => {
  for (const failAt of ['stage', 'first', 'middle', 'manifest', 'unsupported']) {
    const f = await fixture(t);
    const open = fs.open;
    const link = fs.link;
    let attempts = 0;
    const openMock = t.mock.method(fs, 'open', async (...args) => {
      if (failAt === 'stage' && String(args[0]).includes('.harness-install-') && args[1] === 'wx') {
        const handle = await open(...args);
        handle.sync = async () => { throw eio(); };
        return handle;
      }
      return open(...args);
    });
    const linkMock = t.mock.method(fs, 'link', async (...args) => {
      attempts++;
      if (failAt === 'unsupported') throw Object.assign(eio(), {code: 'ENOTSUP'});
      if ((failAt === 'first' && attempts === 1) || (failAt === 'middle' && attempts === 5) ||
          (failAt === 'manifest' && args[1] === f.at(MANIFEST_PATH))) throw eio();
      return link(...args);
    });
    try {
      await rejected(installer.installCore(f.root, config),
        failAt === 'unsupported' ? 'INSTALL_PUBLICATION_UNSUPPORTED' : 'INSTALL_IO_FAILURE', 'INSTALL_ROLLED_BACK');
      assert.deepEqual(await listing(f.root), [['', 'directory'], ['.harness', 'directory']]);
    } finally { openMock.mock.restore(); linkMock.mock.restore(); }
  }
});

test('IP-16-B competing file and replacement identity survive no-clobber and incomplete rollback', async t => {
  const f = await fixture(t);
  const link = fs.link;
  const race = t.mock.method(fs, 'link', async (source, target) => {
    if (target === f.at('.gitignore')) await f.put('.gitignore', 'new user file during publication');
    return link(source, target);
  });
  try { await rejected(installer.installCore(f.root, config), 'INSTALL_IO_FAILURE', 'INSTALL_ROLLED_BACK'); }
  finally { race.mock.restore(); }
  assert.equal(await fs.readFile(f.at('.gitignore'), 'utf8'), 'new user file during publication');
  await absent(f.at(MANIFEST_PATH));
  const replacement = t.mock.method(fs, 'link', async (source, target) => {
    await link(source, target);
    if (target === f.at(skill)) {
      await fs.unlink(target);
      await f.put(skill, 'replacement identity');
    }
  });
  const preview = await installer.previewCoreInstallation(f.root, config);
  try { await rejected(installer.installCore(f.root, config, review(preview)), 'INSTALL_ROLLBACK_INCOMPLETE'); }
  finally { replacement.mock.restore(); }
  assert.equal(await fs.readFile(f.at(skill), 'utf8'), 'replacement identity');
  assert.ok((await fs.stat(f.at(lockPath))).isFile());
  await absent(f.at(MANIFEST_PATH));
});

test('IP-16-B manifest is last and post-publication proof or release failure reports uncertain outcome', async t => {
  for (const boundary of ['proof', 'release']) {
    const f = await fixture(t);
    const link = fs.link;
    const unlink = fs.unlink;
    const targets = [];
    const record = t.mock.method(fs, 'link', async (source, target) => {
      await link(source, target);
      targets.push(target);
      if (boundary === 'proof' && target === f.at(MANIFEST_PATH)) throw eio();
    });
    const release = t.mock.method(fs, 'unlink', async name => {
      if (boundary === 'release' && name === f.at(lockPath)) throw eio();
      return unlink(name);
    });
    try {
      await rejected(installer.installCore(f.root, config), 'INSTALL_OUTCOME_UNCERTAIN',
        ...(boundary === 'release' ? ['INSTALL_LOCK_RELEASE_FAILED'] : []));
    } finally { record.mock.restore(); release.mock.restore(); }
    assert.equal(targets.length, 10);
    assert.equal(targets.at(-1), f.at(MANIFEST_PATH));
    assert.ok((await fs.stat(f.at(lockPath))).isFile());
    assert.ok((await fs.stat(f.at(MANIFEST_PATH))).isFile());
  }
});

test('IP-16-B interrupted child holds genuine exclusion and restart refuses partial publication', {timeout: 30000}, async t => {
  const f = await fixture(t);
  const child = spawn(process.execPath, ['-e', `
    const fs = require('node:fs/promises');
    const link = fs.link;
    fs.link = async (...args) => {
      await link(...args);
      process.send('published');
      await new Promise(() => setInterval(() => {}, 1000));
    };
    require('./dist/installer').installCore(process.argv[1], ${cfgText}).catch(() => process.exit(19));
  `, f.root], {cwd: repo, stdio: ['ignore', 'ignore', 'ignore', 'ipc']});
  const exited = once(child, 'exit');
  t.after(async () => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); await exited; });
  const barrier = await Promise.race([once(child, 'message').then(([value]) => value), exited.then(() => 'exited')]);
  assert.equal(barrier, 'published');
  const lock = await fs.readFile(f.at(lockPath));
  assert.deepEqual(codes(run(f, [...args(f), '--config-stdin'], cfgText)),
    ['SYNC_LOCKED', 'UNSAFE_INSTALL_PATH', 'INSTALL_STAGING_PRESENT']);
  await assert.rejects(sync.acquireSyncLock({canonical: f.root}), {code: 'SYNC_LOCKED'});
  child.kill('SIGKILL');
  await exited;
  assert.deepEqual(await fs.readFile(f.at(lockPath)), lock);
  await absent(f.at(MANIFEST_PATH));
  assert.ok((await fs.readdir(f.root)).some(name => name.startsWith('.harness-install-')));
  const restart = await installer.previewCoreInstallation(f.root, config);
  assert.equal(restart.execution, 'refused');
  assert.ok(restart.blockers.some(item => item.code === 'INSTALL_STAGING_PRESENT'));
  assert.ok(restart.blockers.some(item => item.code === 'SYNC_LOCKED'));
});

test('IP-16-B unsafe parent, hardlinked leaf and installer remnants fail closed without adopting data', async t => {
  const f = await fixture(t);
  await f.put('sentinel', 'private fixture');
  await f.put('.agents', 'wrong parent type');
  await fs.link(f.at('sentinel'), f.at('AGENTS.md'));
  await f.put('.harness-install-unknown/extra', 'preserve extra');
  const before = await listing(f.root, true);
  const preview = await installer.previewCoreInstallation(f.root, config);
  assert.equal(preview.execution, 'refused');
  assert.ok(preview.blockers.some(x => x.code === 'UNSAFE_INSTALL_PATH' && x.path === skill));
  assert.ok(preview.blockers.some(x => x.code === 'UNSAFE_INSTALL_PATH' && x.path === 'AGENTS.md'));
  await rejected(installer.installCore(f.root, config), 'UNSAFE_INSTALL_PATH', 'INSTALL_STAGING_PRESENT');
  assert.deepEqual(await listing(f.root, true), before);
});

test('IP-16-B package asset access failure, oversized observations and junctions refuse before the lease', async t => {
  const f = await fixture(t);
  const before = await listing(f.root, true);
  const open = fs.open;
  const asset = path.join(repo, 'templates', skill);
  const denied = t.mock.method(fs, 'open', (name, ...args) =>
    name === asset ? Promise.reject(Object.assign(eio(), {code: 'EACCES'})) : open(name, ...args));
  try { await rejected(installer.installCore(f.root, config), 'ASSET_UNAVAILABLE'); }
  finally { denied.mock.restore(); }
  assert.deepEqual(await listing(f.root, true), before);
  await f.put('AGENTS.md', Buffer.alloc(1048577));
  await rejected(installer.installCore(f.root, config), 'INSTALL_OBSERVATION_LIMIT');
  await absent(f.at('.harness'));
  await fs.unlink(f.at('AGENTS.md'));
  await f.put('sentinel/owned-by-user', 'do not alter');
  try { await fs.symlink(f.at('sentinel'), f.at('.agents'), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) {
    if (!['EPERM', 'ENOTSUP', 'EACCES'].includes(error.code)) throw error;
    t.diagnostic('directory link subcase unavailable: ' + error.code);
    return;
  }
  const linked = await listing(f.root, true);
  await rejected(installer.installCore(f.root, config), 'UNSAFE_INSTALL_PATH');
  assert.deepEqual(await listing(f.root, true), linked);
});

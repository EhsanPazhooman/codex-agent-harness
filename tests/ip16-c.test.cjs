const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const { test } = require('node:test');
const { installCore, readManifest, serializeManifest } = require('../dist/installer');
const { runInstallationDoctor } = require('../dist/cli/installation-doctor');
const { runInit } = require('../dist/cli/init');
const { acquireSyncLock, releaseSyncLock } = require('../dist/sync');
const { hashBytes } = require('../dist/infrastructure/hashing');
const repo = path.join(__dirname, '..');
const config = {schema_version: 1, source: {include: []}};
const contract = '.harness/semantic-contract.md';
const manifestPath = '.harness/manifest.yaml';

async function fixture(t) {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ip16 c-')));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  const at = relative => path.join(root, relative);
  const put = async (relative, bytes) => {
    await fs.mkdir(path.dirname(at(relative)), {recursive: true});
    await fs.writeFile(at(relative), bytes);
  };
  const run = (command, ...args) => {
    const invocation = cp.spawnSync(process.execPath, [path.join(repo, 'dist/cli.js'), '--json', command, '--root', root, ...args],
      {cwd: root, timeout: 20000, encoding: 'utf8'});
    assert.ifError(invocation.error);
    assert.equal(invocation.stderr, '');
    assert.ok(!invocation.stdout.includes(root));
    const result = JSON.parse(invocation.stdout);
    assert.deepEqual(Object.keys(result), ['ok', 'data', 'warnings', 'errors']);
    assert.equal(invocation.status, result.ok ? 0 : 1);
    return result;
  };
  async function snapshot(relative = '') {
    const records = [];
    for (const leaf of (await fs.readdir(at(relative))).sort()) {
      const name = path.posix.join(relative, leaf);
      const stat = await fs.lstat(at(name), {bigint: true});
      records.push([name, stat.isDirectory() ? 'directory' : stat.isSymbolicLink() ? 'link' : hashBytes(await fs.readFile(at(name))),
        String(stat.ino), String(stat.mtimeNs)]);
      if (stat.isDirectory()) records.push(...await snapshot(name));
    }
    return records;
  }
  return {root, at, put, run, snapshot, doctor: () => run('doctor', '--installation')};
}
const codes = result => result.errors.map(issue => issue.code);

test('IP-16-C installation Doctor distinguishes an empty root and leaves ordinary Doctor intact', async t => {
  const f = await fixture(t);
  const result = f.doctor();
  assert.equal(result.ok, true);
  assert.equal(result.data.installationState, 'uninstalled');
  assert.equal(result.data.manifest.state, 'absent');
  assert.equal(result.data.checks.config, 'absent');
  assert.equal(result.data.coreInstalled, false);
  assert.equal(result.data.native.length, 5);
  assert.equal(result.data.activation, 'not_checked');
  assert.deepEqual(codes(f.run('doctor')), ['MISSING_CONFIG']);
  assert.deepEqual(codes(f.run('doctor', '--installation', '--installation')), ['INVALID_ARGUMENTS']);
  assert.deepEqual(codes(f.run('doctor', '--installation', '--json')), ['INVALID_ARGUMENTS']);
  assert.deepEqual(await f.snapshot(), []);
});

test('IP-16-C healthy Core Doctor and Native preview never probe or launch a local executable', async t => {
  const f = await fixture(t);
  await installCore(f.root, config);
  await f.put('codex.cmd', '@echo this fixture must never execute');
  await f.put('.codex/config.toml', '# private user config bytes');
  const before = await f.snapshot();
  const spies = ['spawn', 'execFile', 'spawnSync', 'execFileSync'].map(key =>
    t.mock.method(cp, key, () => { throw Error('unexpected child process'); }));
  try {
    const ordinary = await runInstallationDoctor(['doctor', '--root', f.root, '--installation', '--json']);
    assert.equal(ordinary.ok, true);
    const data = JSON.parse(ordinary.stdout).data;
    assert.equal(data.installationState, 'core_installed');
    assert.equal(data.checks.config, 'passed');
    assert.equal(data.semanticContractMatchesPackage, true);
    assert.equal(data.nativeConfig, 'present');
    assert.equal(data.nativeConfigCoexistence, 'not_checked');
    assert.equal(data.compatibility.hostProbe, 'not_checked');
    assert.equal(data.analyzer.readiness, 'not_checked');
    assert.equal(data.sourceFreshnessVerified, false);
    const operands = ['--json', 'init', '--root', f.root, '--native'];
    const plan = JSON.parse((await runInit([...operands, '--preview'])).stdout);
    assert.equal(plan.data.execution, 'blocked');
    assert.equal(plan.data.reviewFingerprint, null);
    assert.deepEqual(plan.data.blockers.map(issue => issue.code),
      ['NATIVE_CONFIG_COEXISTENCE_UNVERIFIED', 'NATIVE_BINDING_UNVERIFIED']);
    assert.equal(plan.data.native.find(row => row.path === '.codex/hooks.json').candidateHash, null);
    assert.deepEqual(JSON.parse((await runInit([...operands, '--preview'])).stdout), plan);
    for (const spy of spies) assert.equal(spy.mock.callCount(), 0);
  } finally { for (const spy of spies) spy.mock.restore(); }
  assert.deepEqual(await f.snapshot(), before);
});

test('IP-16-C Native opt-in rejects invalid arguments and refuses even a syntactically valid review', async t => {
  const f = await fixture(t);
  const fingerprint = 'sha256:' + '0'.repeat(64);
  assert.deepEqual(f.run('init', '--native', '--preview').data.blockers.map(issue => issue.code),
    ['NATIVE_CORE_REQUIRED', 'NATIVE_BINDING_UNVERIFIED']);
  for (const options of [['--native', '--config-stdin'], ['--native', '--native'], ['--native', '--reason', 'text'],
    ['--native', '--preview', '--review-fingerprint', fingerprint, '--reason', 'text']]) {
    assert.deepEqual(codes(f.run('init', ...options)), ['INVALID_ARGUMENTS']);
  }
  assert.equal(codes(f.run('init', '--native'))[0], 'INSTALL_REVIEW_REQUIRED');
  assert.deepEqual(codes(f.run('init', '--native', '--review-fingerprint', fingerprint, '--reason', 'Reviewed')),
    ['NATIVE_CORE_REQUIRED', 'NATIVE_BINDING_UNVERIFIED']);
  assert.deepEqual(await f.snapshot(), []);
});

test('IP-16-C Doctor distinguishes shared drift, changed and missing owned files, and invalid manifests', async t => {
  const f = await fixture(t);
  await installCore(f.root, config);
  await f.put('AGENTS.md', 'developer-owned edit');
  assert.ok(f.doctor().warnings.some(warning => warning.code === 'SHARED_DRIFT'));
  for (const [contents, code] of [['changed semantic contract', 'OWNED_FILE_CHANGED'], [null, 'MISSING_OWNED_FILE']]) {
    if (contents === null) await fs.unlink(f.at(contract));
    else await f.put(contract, contents);
    const before = await f.snapshot();
    assert.ok(codes(f.doctor()).includes(code));
    assert.deepEqual(await f.snapshot(), before);
  }
  await f.put(manifestPath, 'malformed: [');
  assert.ok(codes(f.doctor()).includes('INVALID_MANIFEST'));
  await f.put(manifestPath, JSON.stringify({schema_version: 9, framework_version: '0.1.0', files: []}));
  assert.ok(codes(f.doctor()).includes('UNSUPPORTED_SCHEMA_VERSION'));
});

test('IP-16-C Doctor rejects unowned Native bytes and partial Native claims without publishing', async t => {
  const f = await fixture(t);
  await installCore(f.root, config);
  const asset = '.codex/hooks/io.cjs';
  const bytes = await fs.readFile(path.join(repo, 'templates', asset));
  await f.put(asset, bytes);
  assert.ok(codes(f.doctor()).includes('OWNERSHIP_CONFLICT'));
  const {manifest} = await readManifest(f.root);
  await f.put(manifestPath, serializeManifest({...manifest, files: [...manifest.files,
    {path: asset, owner: 'framework', installed_hash: hashBytes(bytes)}]}));
  const before = await f.snapshot();
  assert.ok(codes(f.doctor()).includes('NATIVE_PARTIAL_OWNERSHIP'));
  assert.ok(codes(f.run('init', '--native')).includes('NATIVE_BINDING_UNVERIFIED'));
  assert.deepEqual(await f.snapshot(), before);
});

test('IP-16-C Doctor fails closed on genuine lock, recovery staging, invalid config and unsafe Native paths', async t => {
  const f = await fixture(t);
  await f.put('harness.yaml', JSON.stringify(config));
  const lease = await acquireSyncLock({canonical: f.root});
  try {
    const before = await f.snapshot();
    assert.ok(codes(f.doctor()).includes('SYNC_LOCKED'));
    assert.deepEqual(await f.snapshot(), before);
  } finally { await releaseSyncLock(lease); }
  await f.put('.harness/sync-staging/unexplained', '');
  assert.ok(codes(f.doctor()).includes('RECOVERY_REQUIRED'));
  await fs.unlink(f.at('.harness/sync-staging/unexplained'));
  await f.put('harness.yaml', '');
  await f.put('.codex', 'unsafe directory position');
  const before = await f.snapshot();
  const issues = codes(f.doctor());
  assert.ok(issues.includes('INVALID_CONFIG'));
  assert.ok(issues.includes('UNSAFE_INSTALL_PATH'));
  assert.deepEqual(await f.snapshot(), before);
});

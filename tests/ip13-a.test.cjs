const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { parseArguments } = require('../dist/cli/arguments');
const { render } = require('../dist/cli/results');
const { resolveProjectRoot } = require('../dist/infrastructure/paths');
const { serializeYaml } = require('../dist/infrastructure/yaml');
const sync = require('../dist/sync');
const metadata = require('../package.json');

const repo = path.resolve(__dirname, '..');
const cli = path.join(repo, 'dist', 'cli.js');
const settings = 'schema_version: 1\nsource: {include: ["**"]}\n';
const statePath = '.harness/sync-state.yaml';
const lockPath = '.harness/sync-state.lock.yaml';
const node24 = /^24\.\d+\.\d+$/.test(process.versions.node);

async function fixture(t, config = null) {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'ip13-a-')));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const cwd = path.join(dir, 'project');
  await fs.mkdir(cwd);
  const at = name => path.join(cwd, name);
  const write = (name, data) => fs.writeFile(at(name), data);
  if (config !== null) await write('harness.yaml', config);
  return { dir, cwd, at, write };
}

function run(cwd, args, { entry = cli, preload, env } = {}) {
  const flags = preload ? ['--require', preload] : [];
  const result = spawnSync(process.execPath, [...flags, entry, ...args], {
    cwd, env: { ...process.env, NODE_OPTIONS: '', ...env }, encoding: 'utf8', timeout: 15000,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

function envelope(result, code) {
  assert.equal(result.status, code ? 1 : 0, result.stderr || result.stdout);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /^.+\n$/);
  const body = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(body).sort(), ['data', 'errors', 'ok', 'warnings']);
  assert.equal(body.ok, !code);
  assert.ok(Array.isArray(body.warnings));
  if (code) {
    assert.equal(body.data, null);
    assert.equal(body.errors[0]?.code, code);
    for (const diagnostic of body.errors) assert.deepEqual(Object.keys(diagnostic).sort(), ['code', 'message']);
  } else {
    assert.deepEqual(body.errors, []);
  }
  return body;
}

async function bytesUnder(root) {
  const entries = new Map();
  async function visit(directory) {
    for (const entry of await fs.readdir(path.join(root, directory), { withFileTypes: true })) {
      const relative = path.join(directory, entry.name);
      entries.set(relative, entry.isDirectory() ? null : await fs.readFile(path.join(root, relative)));
      if (entry.isDirectory()) await visit(relative);
    }
  }
  await visit('');
  return entries;
}

// Use the accepted IP-12-A completed and prepared fixture shapes and the real validator.
async function record(f, fields) {
  const state = sync.validateSyncState({
    schema_version: 1, transaction_id: 'ab'.repeat(16), plan_hash: 'sha256:' + 'cd'.repeat(32),
    ...fields,
  });
  await fs.mkdir(f.at('.harness'), { recursive: true });
  await f.write(statePath, serializeYaml(state));
  return { ...state };
}

async function preload(f, source) {
  const entry = path.join(f.dir, 'preload.cjs');
  await fs.writeFile(entry, source);
  return entry;
}

test('IP-13-A help and version aliases work with no project or shipped schemas', async t => {
  const f = await fixture(t);
  // A package copy containing only the CLI modules and their lightweight dependencies.
  const isolated = path.join(f.dir, 'package');
  for (const name of ['cli.js', 'cli', 'contracts/identities.js', 'contracts/models.js',
    'infrastructure/paths.js', 'infrastructure/errors.js', 'resources/policy.js']) {
    const target = path.join(isolated, 'dist', name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.cp(path.join(repo, 'dist', name), target, { recursive: true });
  }
  await fs.copyFile(path.join(repo, 'package.json'), path.join(isolated, 'package.json'));
  const options = { entry: path.join(isolated, 'dist', 'cli.js') };
  for (const args of [['--json'], ['-h', '--json'], ['--json', '--help']]) {
    assert.match(envelope(run(f.cwd, args, options)).data.text, /Usage: codexagentharness/);
  }
  for (const args of [['--json', '-v'], ['--version', '--json']]) {
    assert.equal(envelope(run(f.cwd, args, options)).data.text, metadata.version);
  }
});

test('IP-13-A enforces JSON placement and exact grammar through the executable', async t => {
  const f = await fixture(t);
  const expected = { status: 'clear', readable: true, state: null };
  for (const args of [
    ['--json', 'status', '--root', '.'], ['status', '--json', '--root', '.'],
    ['status', '--root', '.', '--json'],
  ]) {
    assert.deepEqual(envelope(run(f.cwd, args)).data, expected);
  }
  for (const args of [
    ['--json', 'status', '--json'], ['status', '--root', '--json', '.'],
    ['status', '--root', '--json'], ['--json', 'status', '--root', ''],
    ['--json', 'status', '--root=.'], ['--json', 'status', '--roo', '.'],
    ['--json', 'status', '--root', '--help'], ['--json', 'status', '.'],
    ['--json', '--root', '.', 'status'], ['status', '--root', '.', '--root', '.'],
    ['--json', 'doctor', '-v'], ['--json', '-hv'], ['--json', 'private-command'],
    ['--json', 'status', '--root', 'a'.repeat(4097)],
  ]) {
    const result = run(f.cwd, args);
    if (args.includes('--json')) envelope(result, 'INVALID_ARGUMENTS');
    else {
      assert.equal(result.status, 1);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /^INVALID_ARGUMENTS:/);
    }
    assert.doesNotMatch(result.stdout + result.stderr, /private-command|aaaa/);
  }
});

test('IP-13-A parser rejects NUL and malformed Unicode and admits inclusive argv bounds', () => {
  for (const root of ['\0', '\ud800', '\udc00', 'x\ud800x', 'é'.repeat(2049), 'a'.repeat(4097)]) {
    assert.deepEqual(parseArguments(['status', '--root', root, '--json']), { json: true, command: null });
  }
  for (const root of ['a'.repeat(4096), 'é'.repeat(2048), '😀'.repeat(1024)]) {
    assert.deepEqual(parseArguments(['--json', 'doctor', '--root', root]), {
      json: true, command: { name: 'doctor', root },
    });
  }
  assert.equal(parseArguments(['--json', 'doctor', '--root', 'é'.repeat(2048) + 'a']).command, null);
  assert.deepEqual(parseArguments(['--json', 'doctor', '--root', '.', 'extra']), { json: true, command: null });
});

test('IP-13-A renderer keeps human warnings visible on either outcome', () => {
  const warnings = [{ code: 'NOTICE', message: 'A warning.' }];
  const describe = data => data.text;
  assert.deepEqual(render({ ok: true, data: { text: 'Ready\n' }, warnings, errors: [] }, false, describe),
    { stdout: 'Ready\n', stderr: 'Warning (NOTICE): A warning.\n' });
  assert.deepEqual(render({ ok: false, data: null, warnings, errors: [{ code: 'ERROR', message: 'Failed.' }] }, false, describe),
    { stdout: '', stderr: 'Warning (NOTICE): A warning.\nERROR: Failed.\n' });
});

test('IP-13-A discovers the nearest boundary and supports an isolated explicit root', async t => {
  const f = await fixture(t, settings);
  await record(f, { phase: 'prepared', status: 'pending', recovery_required: false, outcome: null });
  await fs.mkdir(f.at('inner/nested'), { recursive: true });
  await f.write('inner/harness.yaml', settings);
  assert.equal(envelope(run(f.at('inner/nested'), ['status', '--json'])).data.state, null);
  envelope(run(f.at('inner/nested'), ['status', '--root', '../..', '--json']), 'RECOVERY_REQUIRED');
  await fs.mkdir(f.at('other/nested'), { recursive: true });
  envelope(run(f.at('other/nested'), ['status', '--json']), 'RECOVERY_REQUIRED');
  assert.deepEqual(envelope(run(f.at('other/nested'), ['status', '--root', '..', '--json'])).data,
    { status: 'clear', readable: true, state: null });
  envelope(run(f.at('other/nested'), ['doctor', '--root', '..', '--json']), node24 ? 'MISSING_CONFIG' : 'UNSUPPORTED_NODE_VERSION');
  await fs.mkdir(f.at('other/harness.yaml'));
  envelope(run(f.at('other/nested'), ['status', '--json']), 'INVALID_CONFIG');
  const invalidRoot = run(f.cwd, ['status', '--root', f.at('private-missing-root')]);
  assert.equal(invalidRoot.status, 1);
  assert.equal(invalidRoot.stdout, '');
  assert.match(invalidRoot.stderr, /^INVALID_PROJECT_ROOT:/);
  assert.doesNotMatch(invalidRoot.stderr, /private-missing-root/);
});

test('IP-13-A distinguishes missing config, malformed YAML, and invalid config', async t => {
  const f = await fixture(t);
  envelope(run(f.cwd, ['status', '--json']), 'MISSING_CONFIG');
  envelope(run(f.cwd, ['doctor', '--json']), node24 ? 'MISSING_CONFIG' : 'UNSUPPORTED_NODE_VERSION');
  for (const [source, code] of [
    ['private-content: [\n', 'INVALID_YAML'],
    ['schema_version: 1\nprivate-content: true\n', 'INVALID_CONFIG'],
    ['schema_version: 2\nsource: {include: ["**"]}\n', 'UNSUPPORTED_SCHEMA_VERSION'],
  ]) {
    await f.write('harness.yaml', source);
    const before = await bytesUnder(f.cwd);
    assert.equal(envelope(run(f.cwd, ['status', '--json'])).data.state, null);
    const result = run(f.cwd, ['doctor', '--json']);
    envelope(result, node24 ? code : 'UNSUPPORTED_NODE_VERSION');
    assert.doesNotMatch(result.stdout, /private-content/);
    assert.deepEqual(await bytesUnder(f.cwd), before);
  }
});

test('IP-13-A reports clear recorded history without claiming source freshness', async t => {
  const f = await fixture(t, settings);
  const state = await record(f, { phase: 'completed', status: 'synced', recovery_required: false, outcome: 'committed' });
  const before = await bytesUnder(f.cwd);
  assert.deepEqual(envelope(run(f.cwd, ['status', '--json'])).data, { status: 'clear', readable: true, state });
  const human = run(f.cwd, ['status']);
  assert.equal(human.status, 0);
  assert.equal(human.stderr, '');
  assert.match(human.stdout, /Recorded sync status: synced/);
  assert.match(human.stdout, /does not establish current source freshness/);
  if (node24) {
    const result = envelope(run(f.cwd, ['doctor', '--json']));
    assert.deepEqual(result.warnings.map(x => x.code), ['DEFERRED_CHECKS', 'SOURCE_FRESHNESS_NOT_CHECKED']);
  } else {
    envelope(run(f.cwd, ['doctor', '--json']), 'UNSUPPORTED_NODE_VERSION');
  }
  assert.deepEqual(await bytesUnder(f.cwd), before);
});

test('IP-13-A doctor reports only performed checks and leaves target content alone', async t => {
  const f = await fixture(t, settings);
  await fs.mkdir(f.at('project-knowledge'));
  await f.write('project-knowledge/global.yaml', 'private invalid knowledge: [');
  await f.write('package.json', JSON.stringify({
    name: 'private-target-package', main: './source.cjs', scripts: { postinstall: 'node source.cjs' },
  }));
  await f.write('source.cjs', 'require("node:fs").writeFileSync("executed", "yes");');
  const hook = await preload(f, `
    const fs = require('node:fs/promises');
    const { basename } = require('node:path');
    const open = fs.open;
    fs.open = (file, ...args) => {
      if (['global.yaml', 'source.cjs', 'package.json'].includes(basename(file))) {
        process.stderr.write('Unexpected target content read\\n');
        throw new Error('Forbidden read');
      }
      return open(file, ...args);
    };
    const cp = require('node:child_process');
    for (const name of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) {
      cp[name] = () => { process.stderr.write('Unexpected child process\\n'); throw new Error('Forbidden execution'); };
    }
  `);
  const before = await bytesUnder(f.cwd);
  const status = run(f.cwd, ['status'], { preload: hook });
  assert.equal(status.status, 0, status.stderr);
  assert.match(status.stdout, /No recorded sync state/);
  assert.equal(status.stderr, '');
  const doctor = run(f.cwd, ['doctor', '--json'], { preload: hook });
  if (node24) {
    const body = envelope(doctor);
    assert.deepEqual(body.data, {
      checks: { node: 'passed', schema: 'passed', root: 'passed', sync: 'passed', config: 'passed' },
      not_checked: ['codex_compatibility', 'installed_manifest_ownership', 'installed_semantic_contract', 'analyzer_readiness'],
    });
    assert.deepEqual(body.warnings.map(x => x.code),
      ['DEFERRED_CHECKS', 'SOURCE_FRESHNESS_NOT_CHECKED', 'NO_RECORDED_SYNC_STATE']);
    const human = run(f.cwd, ['doctor'], { preload: hook });
    assert.equal(human.status, 0);
    assert.match(human.stdout, /Doctor checks passed/);
    assert.match(human.stderr, /Warning \(DEFERRED_CHECKS\)/);
    assert.match(human.stderr, /Warning \(SOURCE_FRESHNESS_NOT_CHECKED\)/);
    assert.match(human.stderr, /Warning \(NO_RECORDED_SYNC_STATE\)/);
  } else {
    envelope(doctor, 'UNSUPPORTED_NODE_VERSION');
  }
  assert.doesNotMatch(doctor.stdout, /private|installed successfully/);
  assert.deepEqual(await bytesUnder(f.cwd), before);
});

test('IP-13-A blocks configuration reads behind a genuine lock and recovery metadata', async t => {
  const f = await fixture(t, 'private malformed config: [');
  const root = await resolveProjectRoot(f.cwd);
  const hook = await preload(f, `
    const fs = require('node:fs/promises');
    const { basename } = require('node:path');
    const open = fs.open;
    fs.open = (file, ...args) => {
      if (basename(file) === 'harness.yaml') process.stderr.write('Config read\\n');
      return open(file, ...args);
    };
  `);
  const owner = await sync.acquireSyncLock(root);
  const beforeLock = await bytesUnder(f.cwd);
  envelope(run(f.cwd, ['status', '--json']), 'SYNC_LOCKED');
  envelope(run(f.cwd, ['doctor', '--json'], { preload: hook }), node24 ? 'SYNC_LOCKED' : 'UNSUPPORTED_NODE_VERSION');
  assert.deepEqual(await bytesUnder(f.cwd), beforeLock);
  await sync.releaseSyncLock(owner);
  await record(f, { phase: 'applying', status: 'failed', recovery_required: true, outcome: null });
  const beforeRecovery = await bytesUnder(f.cwd);
  envelope(run(f.cwd, ['status', '--json']), 'RECOVERY_REQUIRED');
  const blocked = run(f.cwd, ['doctor'], { preload: hook });
  assert.equal(blocked.status, 1);
  assert.equal(blocked.stdout, '');
  assert.match(blocked.stderr, node24 ? /^RECOVERY_REQUIRED:[^\n]+\n$/ : /^UNSUPPORTED_NODE_VERSION:[^\n]+\n$/);
  assert.deepEqual(await bytesUnder(f.cwd), beforeRecovery);
  if (node24) {
    await fs.unlink(f.at(statePath));
    const unblocked = run(f.cwd, ['doctor', '--json'], { preload: hook });
    assert.equal(unblocked.stderr, 'Config read\n');
    assert.equal(JSON.parse(unblocked.stdout).errors[0].code, 'INVALID_YAML');
  }
});

test('IP-13-A preserves the inspector distinction between missing, malformed, and unreadable metadata', async t => {
  const f = await fixture(t, settings);
  const root = await resolveProjectRoot(f.cwd);
  const state = await record(f, { phase: 'completed', status: 'pending', recovery_required: false, outcome: 'committed' });
  const before = await bytesUnder(f.cwd);
  const hook = await preload(f, `
    const fs = require('node:fs/promises');
    const { basename } = require('node:path');
    const open = fs.open;
    fs.open = async (file, ...args) => {
      if (basename(file) === 'sync-state.yaml') throw Object.assign(new Error('private disk failure'), { code: 'EACCES' });
      return open(file, ...args);
    };
  `);
  assert.deepEqual(envelope(run(f.cwd, ['status', '--json'])).data.state, state);
  const unreadable = run(f.cwd, ['status', '--json'], { preload: hook });
  envelope(unreadable, 'RECOVERY_REQUIRED');
  assert.doesNotMatch(unreadable.stdout, /private disk failure/);
  assert.deepEqual(await bytesUnder(f.cwd), before);
  await f.write(statePath, 'private metadata: [');
  const malformed = await sync.inspectSyncState(root);
  const malformedResult = run(f.cwd, ['status', '--json']);
  assert.deepEqual(envelope(malformedResult, 'INVALID_YAML').errors, malformed.diagnostics);
  assert.doesNotMatch(malformedResult.stdout, /private metadata/);
  await fs.unlink(f.at(statePath));
  assert.equal(envelope(run(f.cwd, ['status', '--json'], { preload: hook })).data.state, null);
});

test('IP-13-A doctor rechecks its gate after loading configuration', async t => {
  const f = await fixture(t, settings);
  const hook = await preload(f, `
    const fs = require('node:fs/promises');
    const { basename } = require('node:path');
    const open = fs.open;
    fs.open = async (file, ...args) => {
      if (basename(file) === 'harness.yaml') {
        const { acquireSyncLock } = require(${JSON.stringify(path.join(repo, 'dist', 'sync'))});
        await acquireSyncLock({ canonical: await fs.realpath(process.cwd()) });
      }
      return open(file, ...args);
    };
  `);
  envelope(run(f.cwd, ['doctor', '--json'], { preload: hook }), node24 ? 'SYNC_LOCKED' : 'UNSUPPORTED_NODE_VERSION');
  assert.equal(await fs.readFile(f.at('harness.yaml'), 'utf8'), settings);
  if (node24) assert.ok((await fs.stat(f.at(lockPath))).isFile());
});

test('IP-13-A classifies runtime, real registry, and unexpected failures safely', async t => {
  const f = await fixture(t, settings);
  const versionHook = await preload(f, `Object.defineProperty(process.versions, 'node', { value: '23.9.9' });`);
  envelope(run(f.cwd, ['doctor', '--json'], { preload: versionHook }), 'UNSUPPORTED_NODE_VERSION');
  envelope(run(f.cwd, ['status', '--json'], { preload: versionHook }));
  envelope(run(f.cwd, ['--version', '--json'], { preload: versionHook }));

  const brokenPackage = path.join(f.dir, 'broken-package');
  for (const name of ['dist', 'schemas']) {
    await fs.cp(path.join(repo, name), path.join(brokenPackage, name), { recursive: true });
  }
  await fs.copyFile(path.join(repo, 'package.json'), path.join(brokenPackage, 'package.json'));
  const brokenOptions = { entry: path.join(brokenPackage, 'dist', 'cli.js'), env: { NODE_PATH: path.join(repo, 'node_modules') } };
  const asset = path.join(brokenPackage, 'schemas', 'incremental-recovery-plan.schema.yaml');
  await fs.unlink(asset);
  envelope(run(f.cwd, ['doctor', '--json'], brokenOptions), node24 ? 'SCHEMA_ASSET_ERROR' : 'UNSUPPORTED_NODE_VERSION');
  await fs.copyFile(path.join(brokenPackage, 'schemas', 'harness-config.schema.yaml'), asset);
  envelope(run(f.cwd, ['doctor', '--json'], brokenOptions), node24 ? 'DUPLICATE_SCHEMA_ID' : 'UNSUPPORTED_NODE_VERSION');
  await fs.writeFile(path.join(brokenPackage, 'package.json'), JSON.stringify({ ...metadata, version: 'private invalid version' }));
  const unexpected = run(f.cwd, ['--version', '--json'], brokenOptions);
  assert.deepEqual(envelope(unexpected, 'INTERNAL_ERROR').errors,
    [{ code: 'INTERNAL_ERROR', message: 'Unable to execute the CLI.' }]);
  assert.doesNotMatch(unexpected.stdout, /private|broken-package/);
});

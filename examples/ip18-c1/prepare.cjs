const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createScenario } = require('../../tests/fixtures/ip18-c1/scenario.cjs');

async function prepare() {
  assert.equal(process.versions.node.split('.')[0], '24');
  const repo = await fs.realpath(path.join(__dirname, '../..'));
  const cli = await fs.realpath(path.join(repo, 'dist', 'cli.js'));
  const temp = await fs.realpath(os.tmpdir());
  const relative = path.relative(repo, temp);
  assert.ok(relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative),
    'The temporary directory must be outside the Harness checkout.');
  const parent = await fs.mkdtemp(path.join(temp, 'ip18-c1-smoke-'));
  const projects = {};
  const env = process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {};
  for (const name of ['backend', 'frontend', 'mixed']) {
    const root = path.join(parent, name);
    const input = JSON.stringify(await createScenario(root, name));
    function run(args) {
      const result = spawnSync(process.execPath, [cli, 'init', '--root', root, '--config-stdin', ...args, '--json'],
        { cwd: root, env, input, encoding: 'utf8', maxBuffer: 128 * 1024, timeout: 30000, windowsHide: true });
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stdout);
      assert.equal(result.stderr, '');
      const envelope = JSON.parse(result.stdout);
      assert.equal(envelope.ok, true);
      assert.deepEqual(envelope.errors, []);
      return envelope.data;
    }
    const preview = run(['--preview']);
    assert.equal(preview.execution, 'review_required');
    const installed = run(['--review-fingerprint', preview.reviewFingerprint,
      '--reason', 'Preserve the exact synthetic fixture instructions.']);
    assert.equal(installed.outcome, 'installed');
    projects[name] = { root, manifestHash: installed.manifestHash, nativeVerified: installed.nativeVerified };
  }
  // Keep the exact root mapping local. Share labels rather than these paths in review evidence.
  console.log(JSON.stringify({ node: process.execPath, cli, projects }, null, 2));
}

prepare().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

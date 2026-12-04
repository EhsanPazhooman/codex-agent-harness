const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const metadata = require('../package.json');
const cli = path.join(__dirname, '..', 'dist', 'cli.js');
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

test('help and its aliases exit successfully', () => {
  for (const args of [[], ['--help'], ['-h']]) {
    const result = run(...args);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /Usage: codexagentharness/);
    assert.equal(result.stderr, '');
  }
});

test('version flags use package metadata', () => {
  for (const flag of ['--version', '-v']) {
    const result = run(flag);
    assert.equal(result.status, 0);
    assert.equal(result.stdout.trim(), metadata.version);
    assert.equal(result.stderr, '');
  }
});

test('invalid commands and argument combinations fail', () => {
  for (const args of [['unsupported-command'], ['--unknown'], ['--help', '--version'], ['--json', '--json']]) {
    const result = run(...args);
    assert.equal(result.status, 1);
    if (!args.includes('--json')) {
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /INVALID_ARGUMENTS/);
    }
  }
});

test('JSON success contains one clean result envelope', () => {
  for (const args of [['--json'], ['--version', '--json'], ['--json', '--help']]) {
    const result = run(...args);
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    const body = JSON.parse(result.stdout);
    assert.deepEqual(Object.keys(body).sort(), ['data', 'errors', 'ok', 'warnings']);
    assert.equal(body.ok, true);
    assert.equal(typeof body.data.text, 'string');
    assert.deepEqual(body.warnings, []);
    assert.deepEqual(body.errors, []);
    if (args.includes('--version')) assert.equal(body.data.text, metadata.version);
  }
});

test('JSON failure contains a diagnostic and no logging', () => {
  const result = run('unsupported-command', '--json');
  assert.equal(result.status, 1);
  assert.equal(result.stderr, '');
  const body = JSON.parse(result.stdout);
  assert.deepEqual(body, { ok: false, data: null, warnings: [], errors: [{ code: 'INVALID_ARGUMENTS', message: 'Unsupported or invalid arguments. See --help for usage.' }] });
});

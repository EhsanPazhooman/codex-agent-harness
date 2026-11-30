const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { parseYaml, serializeYaml, YAML_MAX_BYTES } = require('../dist/infrastructure/yaml');
const { validateConfig } = require('../dist/config/validation');
const { loadConfig } = require('../dist/config/loader');
const { discoverProjectRoot, resolveProjectRoot } = require('../dist/infrastructure/paths');

test('YAML 1.2 values round-trip and formatting is deterministic', () => {
  const input = parseYaml('z: [yes, true, null, 2]\na: سلام\n');
  assert.equal(input.z[0], 'yes'); assert.equal(input.z[1], true);
  const output = serializeYaml(input);
  assert.equal(output, serializeYaml({ z: ['yes', true, null, 2], a: 'سلام' }));
  assert.deepEqual(parseYaml(output), input);
  assert.equal(output.includes('\r'), false); assert.equal(output.charCodeAt(0) === 0xfeff, false);
});
test('unsafe YAML documents and objects are rejected', () => {
  for (const text of ['a: [', 'a: 1\na: 2', 'a: 1\n---\nb: 2', 'a: !custom x', '? [a, b]\n: x', 'a: .inf', 'a: 9007199254740993', 'a: &anchor 1\nb: *anchor', '__proto__: x', 'constructor: x', '%YAML 1.1\n---\na: yes', '%TAG !e! tag:example.com,2020:\n---\na: x']) assert.throws(() => parseYaml(text), undefined, text);
  assert.throws(() => parseYaml('a: 1\na: 2'), { code: 'DUPLICATE_YAML_KEY' });
  for (const value of [undefined, 1n, NaN, Infinity, new Date(), { a: undefined }, { a: () => 1 }]) assert.throws(() => serializeYaml(value));
  const cyclic = {}; cyclic.self = cyclic; assert.throws(() => serializeYaml(cyclic));
  assert.throws(() => parseYaml('x'.repeat(YAML_MAX_BYTES + 1)), { code: 'YAML_LIMIT' });
  assert.throws(() => parseYaml('a: '.repeat(70) + 'x'));
  assert.throws(() => parseYaml(Array.from({ length: 11000 }, () => '- x').join('\n')), { code: 'YAML_LIMIT' });
});
test('configuration validates without mutating and applies explicit defaults', () => {
  const input = { schema_version: 1, source: { include: ['tests/**', 'migrations/*.sql'] } };
  const before = JSON.stringify(input); const result = validateConfig(input);
  assert.equal(JSON.stringify(input), before);
  assert.deepEqual(result.context, { max_depth: 3, max_nodes: 100, include_drafts: false });
  assert.deepEqual(result.source.exclude, []);
  for (const value of [ {}, { schema_version: 1 }, { ...input, extra: true }, { ...input, context: { max_depth: '3' } }, { ...input, context: { max_nodes: 0 } }, { schema_version: 1, source: { include: ['../**'] } }, { schema_version: 1, source: { include: ['[ab]'] } } ]) assert.throws(() => validateConfig(value), { code: 'INVALID_CONFIG' });
  assert.throws(() => validateConfig({ ...input, schema_version: 2 }), { code: 'UNSUPPORTED_SCHEMA_VERSION' });
});
test('root discovery finds nearest boundary and configuration loads from compiled schema', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'harness space سلام ')); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const nested = path.join(dir, 'child', 'nested'); await fs.mkdir(nested, { recursive: true });
  await fs.writeFile(path.join(dir, 'harness.yaml'), 'schema_version: 1\nsource:\n  include: ["**"]\n');
  let root = await discoverProjectRoot(nested); assert.equal(root.canonical, await fs.realpath(dir));
  assert.equal((await loadConfig(root)).source.include[0], '**');
  await fs.writeFile(path.join(dir, 'child', 'harness.yaml'), 'schema_version: 2\nsource: {include: []}\n');
  root = await discoverProjectRoot(nested); assert.equal(root.canonical, await fs.realpath(path.join(dir, 'child')));
  await assert.rejects(loadConfig(root), { code: 'UNSUPPORTED_SCHEMA_VERSION' });
  await assert.rejects(resolveProjectRoot(path.join(dir, 'harness.yaml')), { code: 'INVALID_PROJECT_ROOT' });
  await assert.rejects(loadConfig(await resolveProjectRoot(nested)), { code: 'MISSING_CONFIG' });
});
test('configuration symlink is rejected when creation is available', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-config-link-')); t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const target = path.join(dir, 'target'); await fs.writeFile(target, 'x');
  try { await fs.symlink(target, path.join(dir, 'harness.yaml'), 'file'); }
  catch (e) { if (['EPERM', 'EACCES', 'ENOSYS'].includes(e.code)) { t.skip(`configuration symlink creation unavailable: ${e.code}`); return; } throw e; }
  await assert.rejects(discoverProjectRoot(dir), { code: 'SYMLINK_REJECTED' });
});

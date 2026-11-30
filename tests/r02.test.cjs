const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { sourceDecision, validateGlob, isBinary } = require('../dist/infrastructure/scope');
const { normalizeRelative, resolveProjectRoot } = require('../dist/infrastructure/paths');
const { atomicWrite, readBytes, MAX_FILE_BYTES } = require('../dist/infrastructure/filesystem');
const { hashBytes, hashFile } = require('../dist/infrastructure/hashing');
const { validateConfig } = require('../dist/config/validation');
const { parseYaml, serializeYaml } = require('../dist/infrastructure/yaml');
const all = { include: ['**', '.npmrc', '**/.npmrc', '.env.local/**'], exclude: [], development_exclusions: [] };
async function setup(t) { const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ip02-r02-')); t.after(() => fs.rm(dir, { recursive: true, force: true })); await fs.mkdir(path.join(dir, '.harness')); return { dir, root: await resolveProjectRoot(dir) }; }

test('mandatory secret policy checks every component even under explicit inclusion and hashing', async t => {
  const { dir, root } = await setup(t);
  for (const p of ['.npmrc', 'nested/.npmrc', '.env.local', '.env.local/secret', 'Credentials/token', '.AWS/config', 'nested/.NPMRC', 'keys/private.pem']) assert.equal(sourceDecision(p, all).reason, 'mandatory security exclusion', p);
  assert.equal(sourceDecision('settings.json', all).allowed, true);
  await fs.writeFile(path.join(dir, '.npmrc'), 'synthetic');
  await assert.rejects(readBytes(root, '.npmrc', { kind: 'source', scope: all }), { code: 'EXCLUDED_SOURCE_PATH' });
  await assert.rejects(hashFile(root, '.npmrc', { kind: 'source', scope: all }), { code: 'EXCLUDED_SOURCE_PATH' });
});
test('development categories default safely and are independently configurable', () => {
  const base = { schema_version: 1, source: { include: ['**', 'dist/**'] } };
  const effective = validateConfig(base); assert.equal(effective.source.development_exclusions.length, 5);
  assert.equal(sourceDecision('dist/a.js', effective.source).allowed, false);
  const open = validateConfig({ ...base, source: { ...base.source, development_exclusions: [] } });
  assert.equal(sourceDecision('dist/a.js', open.source).allowed, true);
  assert.equal(sourceDecision('.npmrc', { ...open.source, include: ['.npmrc'] }).allowed, false);
  const selected = validateConfig({ ...base, source: { ...base.source, development_exclusions: ['bin'], exclude: ['dist/**'] } });
  assert.equal(sourceDecision('bin/a', selected.source).allowed, false);
  assert.equal(sourceDecision('dist/a', selected.source).reason, 'configured exclusion');
  for (const cats of [['nope'], ['bin', 'bin']]) assert.throws(() => validateConfig({ ...base, source: { ...base.source, development_exclusions: cats } }), { code: 'INVALID_CONFIG' });
  assert.throws(() => validateConfig(Object.assign(Object.create({ schema_version: 1 }), { source: { include: [] } })), { code: 'INVALID_CONFIG' });
});
test('portable globs and paths reject device variants and control characters', () => {
  for (const p of ['a<z', 'a|b', 'a\nb', 'COM¹.txt', 'CON .txt', 'CONIN$', 'x\u007f']) { assert.throws(() => validateGlob(p), { code: 'INVALID_GLOB' }); assert.throws(() => normalizeRelative(p), { code: 'UNSAFE_RELATIVE_PATH' }); }
  assert.equal(normalizeRelative('تست/فایل.txt'), 'تست/فایل.txt');
  assert.equal(sourceDecision('.visible', { include: ['.visible'], exclude: [] }).allowed, true);
  const expected = require('node:path').posix.matchesGlob('.visible', '**');
  assert.equal(sourceDecision('.visible', { include: ['**'], exclude: [] }).allowed, expected);
});
test('source binary formats rejected while managed binary is readable', async t => {
  const { dir, root } = await setup(t); const source = { kind: 'source', scope: all };
  for (const [name, bytes] of [['document', Buffer.from('%PDF-1.4\nsynthetic')], ['image', Buffer.from([0x89,0x50,0x4e,0x47,13,10,26,10])], ['archive', Buffer.from([0x50,0x4b,3,4])], ['text.pdf', Buffer.from('text')], ['invalid', Buffer.from([0xff])]]) {
    await fs.writeFile(path.join(dir, name), bytes); await assert.rejects(readBytes(root, name, source), { code: 'BINARY_SOURCE' }); await assert.rejects(hashFile(root, name, source), { code: 'BINARY_SOURCE' });
  }
  assert.equal(isBinary(Buffer.from('hello')), false);
  await fs.writeFile(path.join(dir, '.harness', 'data'), Buffer.from([0,255]));
  assert.deepEqual(await readBytes(root, '.harness/data', { kind: 'managed' }), Buffer.from([0,255]));
  await assert.rejects(readBytes(root, '.harness', source), { code: 'EXCLUDED_SOURCE_PATH' });
  await fs.mkdir(path.join(dir, 'directory')); await assert.rejects(readBytes(root, 'directory', source), { code: 'FILE_READ_FAILURE' });
});
test('managed write limit is consistent with reads and hashes', async t => {
  const { dir, root } = await setup(t); const access = { kind: 'managed' };
  for (const bytes of [Buffer.alloc(0), Buffer.alloc(MAX_FILE_BYTES, 65)]) { await atomicWrite(root, '.harness/file', bytes); assert.deepEqual(await readBytes(root, '.harness/file', access), bytes); assert.equal(await hashFile(root, '.harness/file', access), hashBytes(bytes)); }
  const before = await fs.readFile(path.join(dir, '.harness', 'file')); const large = Buffer.alloc(MAX_FILE_BYTES + 1);
  await assert.rejects(atomicWrite(root, '.harness/file', large), { code: 'FILE_TOO_LARGE' });
  await assert.rejects(atomicWrite(root, '.harness/new', large), { code: 'FILE_TOO_LARGE' });
  assert.deepEqual(await fs.readFile(path.join(dir, '.harness', 'file')), before); assert.deepEqual(await fs.readdir(path.join(dir, '.harness')), ['file']);
});
test('read close failures are structured and do not replace primary errors', async t => {
  const { dir, root } = await setup(t); await fs.writeFile(path.join(dir, '.harness', 'a'), 'abc');
  const originalOpen = fs.open; let closed = 0;
  fs.open = async (...args) => { const h = await originalOpen(...args); return { stat: () => h.stat(), read: (...readArgs) => h.read(...readArgs), close: async () => { await h.close(); closed++; throw Error('close'); } }; };
  t.after(() => { fs.open = originalOpen; });
  await assert.rejects(readBytes(root, '.harness/a', { kind: 'managed' }), { code: 'FILE_READ_FAILURE' });
  await assert.rejects(readBytes(root, '.harness/a', { kind: 'managed' }, 1), { code: 'FILE_TOO_LARGE' });
  assert.equal(closed, 2);
});
test('compiled validation locates schema outside caller working directory', () => {
  const modulePath = path.resolve(__dirname, '../dist/config/validation.js');
  const child = spawnSync(process.execPath, ['-e', `require(${JSON.stringify(modulePath)}).validateConfig({schema_version:1,source:{include:[]}})`], { cwd: os.tmpdir(), timeout: 5000, encoding: 'utf8' });
  assert.equal(child.error, undefined); assert.equal(child.status, 0, child.stderr);
});
test('operation failures clean temporary files and preserve original bytes', async t => {
  const { dir, root } = await setup(t); const dest = path.join(dir, '.harness', 'file'); const original = Buffer.from([1,2,3]); await fs.writeFile(dest, original);
  const cases = [ { open: async () => { throw Error('open'); } }, { write: async h => { await h.writeFile('partial'); throw Error('write'); } }, { sync: async () => { throw Error('sync'); } }, { rename: async () => { throw Error('rename'); } } ];
  for (const ops of cases) { await assert.rejects(atomicWrite(root, '.harness/file', Buffer.from('new'), {}, ops), { code: 'FILE_WRITE_FAILURE' }); assert.deepEqual(await fs.readFile(dest), original); assert.deepEqual(await fs.readdir(path.dirname(dest)), ['file']); }
  await assert.rejects(atomicWrite(root, '.harness/file', Buffer.from('x'), {}, { rename: async () => { throw Error('rename'); }, unlink: async () => { throw Error('unlink'); } }), e => e.code === 'FILE_WRITE_FAILURE' && /cleanup/.test(e.message));
  assert.deepEqual(await fs.readFile(dest), original);
});
test('YAML structural boundaries round-trip mapping keys and values consistently', () => {
  const input = Object.fromEntries(Array.from({ length: 4999 }, (_, i) => ['k' + i, i]));
  assert.equal(Object.keys(parseYaml(serializeYaml(input))).length, 4999);
  input.extra = 1; assert.throws(() => serializeYaml(input));
  for (const value of [{ nested: { values: ['سلام', 'a\nb', 'a\r\nb', -0, Number.MIN_VALUE, Number.MAX_SAFE_INTEGER] } }, Array(9999).fill('x')]) {
    const actual = parseYaml(serializeYaml(value)); assert.equal(JSON.stringify(actual), JSON.stringify(value));
  }
  let depth = 'x'; for (let i = 0; i < 64; i++) depth = [depth]; assert.deepEqual(parseYaml(serializeYaml(depth)), depth);
  depth = [depth]; assert.throws(() => serializeYaml(depth));
  for (const value of ['\ufefffirst', { '\ufeffkey': '\ufeffvalue' }]) assert.deepEqual(JSON.parse(JSON.stringify(parseYaml(serializeYaml(value)))), value);
});
test('POSIX FIFO read rejects promptly in a bounded child process', async t => {
  if (process.platform === 'win32') { t.skip('POSIX FIFO not applicable on Windows'); return; }
  const { dir } = await setup(t); const fifo = path.join(dir, 'fifo');
  const mk = spawnSync('mkfifo', [fifo], { timeout: 3000 }); assert.equal(mk.status, 0, String(mk.stderr));
  const code = `const p=require(${JSON.stringify(path.resolve(__dirname, '../dist/infrastructure/paths'))});const f=require(${JSON.stringify(path.resolve(__dirname, '../dist/infrastructure/filesystem'))});(async()=>{try{await f.readBytes(await p.resolveProjectRoot(process.argv[1]),'fifo',{kind:'source',scope:{include:['**'],exclude:[]}});process.exit(2)}catch(e){process.exit(e.code==='FILE_READ_FAILURE'?0:3)}})()`;
  const child = spawnSync(process.execPath, ['-e', code, dir], { timeout: 3000 }); assert.equal(child.error, undefined); assert.equal(child.status, 0, String(child.stderr));
});
test('bounded adversarial YAML probes complete with structured rejection', () => {
  for (const kind of ['flow', 'block', 'mapping', 'sequence', 'anchors', 'malformed']) {
    const child = spawnSync(process.execPath, [path.join(__dirname, 'yaml-resource-probe.cjs'), kind], { timeout: 8000, encoding: 'utf8' });
    assert.equal(child.error, undefined, `${kind} timed out`); assert.equal(child.status, 0, `${kind}: ${child.stderr}`);
    assert.match(child.stdout.trim(), /^(YAML_LIMIT|INVALID_YAML)$/);
  }
});

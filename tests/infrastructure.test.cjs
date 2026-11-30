const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { resolveProjectRoot, normalizeRelative, resolveRelative, isContained } = require('../dist/infrastructure/paths');
const { sourceDecision } = require('../dist/infrastructure/scope');
const { readBytes, readText, atomicWrite } = require('../dist/infrastructure/filesystem');
const { hashBytes, hashFile } = require('../dist/infrastructure/hashing');
const scope = { include: ['**'], exclude: ['**/dist/**'] };
async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-ip02-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.mkdir(path.join(dir, '.harness'));
  return { dir, root: await resolveProjectRoot(dir) };
}
test('portable paths and containment reject ambiguity', async t => {
  const { dir, root } = await fixture(t);
  for (const value of ['../x', '/x', 'C:x', 'C:/x', '//server/share', 'a\\b', 'a//b', 'x\0y']) assert.throws(() => normalizeRelative(value));
  assert.equal(normalizeRelative('space dir/نام.txt'), 'space dir/نام.txt');
  assert.equal(isContained(dir, `${dir}-sibling`), false);
  await fs.writeFile(path.join(dir, 'Hello'), 'x');
  await assert.rejects(resolveRelative(root, 'hello'), { code: 'PATH_CASE_MISMATCH' });
});
test('source policies enforce exclusions before inclusion', () => {
  for (const name of ['.git/config', '.harness/a', 'project-knowledge/a', 'foo/.env.local', 'foo/id_rsa', 'node_modules/a']) assert.equal(sourceDecision(name, scope).allowed, false, name);
  for (const name of ['tests/test.ts', 'migrations/a.sql', 'app/config.yaml']) assert.equal(sourceDecision(name, scope).allowed, true, name);
  assert.equal(sourceDecision('tests/a.ts', { include: ['**'], exclude: ['tests/**'] }).allowed, false);
});
test('authorized reads, byte hashes, and managed writes', async t => {
  const { dir, root } = await fixture(t);
  await fs.writeFile(path.join(dir, 'a.txt'), 'abc');
  const access = { kind: 'source', scope };
  assert.equal(await readText(root, 'a.txt', access), 'abc');
  assert.equal(hashBytes(Buffer.from('abc')), 'sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(await hashFile(root, 'a.txt', access), hashBytes(Buffer.from('abc')));
  assert.notEqual(hashBytes(Buffer.from('a\n')), hashBytes(Buffer.from('a\r\n')));
  assert.notEqual(hashBytes(Buffer.from('a')), hashBytes(Buffer.from('\ufeffa')));
  await assert.rejects(readBytes(root, '.harness/a', access), { code: 'EXCLUDED_SOURCE_PATH' });
  await assert.rejects(readBytes(root, 'a.txt', { kind: 'managed' }), { code: 'UNAUTHORIZED_PATH' });
  await atomicWrite(root, '.harness/data', Buffer.from('first'));
  await atomicWrite(root, '.harness/data', Buffer.from('second'));
  assert.equal(await fs.readFile(path.join(dir, '.harness', 'data'), 'utf8'), 'second');
  await fs.mkdir(path.join(dir, '.harness', 'existing-directory'));
  await assert.rejects(atomicWrite(root, '.harness/existing-directory', Buffer.from('x')), { code: 'FILE_WRITE_FAILURE' });
  assert.deepEqual((await fs.readdir(path.join(dir, '.harness'))).sort(), ['data', 'existing-directory']);
});
test('binary and oversized source files are rejected', async t => {
  const { dir, root } = await fixture(t);
  await fs.writeFile(path.join(dir, 'binary'), Buffer.from([0, 1]));
  await fs.writeFile(path.join(dir, 'large'), '12345');
  await assert.rejects(readBytes(root, 'binary', { kind: 'source', scope }), { code: 'BINARY_SOURCE' });
  await assert.rejects(readBytes(root, 'large', { kind: 'source', scope }, 4), { code: 'FILE_TOO_LARGE' });
});
test('symlink traversal is rejected when the platform permits creating one', async t => {
  const { dir, root } = await fixture(t);
  try { await fs.symlink(os.tmpdir(), path.join(dir, 'link'), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (e) { if (['EPERM', 'EACCES', 'ENOSYS'].includes(e.code)) { t.skip(`link creation unavailable: ${e.code}`); return; } throw e; }
  await assert.rejects(resolveRelative(root, 'link/file'), { code: 'SYMLINK_REJECTED' });
});

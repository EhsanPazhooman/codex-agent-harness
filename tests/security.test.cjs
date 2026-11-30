const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { resolveProjectRoot, resolveRelative, matchingCaseEntries } = require('../dist/infrastructure/paths');
const { validateGlob, sourceDecision } = require('../dist/infrastructure/scope');
const { atomicWrite, readBytes, readText } = require('../dist/infrastructure/filesystem');
const { hashBytes, hashFile } = require('../dist/infrastructure/hashing');
async function setup(t) { const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ip02-sec-')); t.after(() => fs.rm(dir, { recursive: true, force: true })); await fs.mkdir(path.join(dir, '.harness')); return { dir, root: await resolveProjectRoot(dir) }; }
test('atomic failure injection preserves existing bytes and cleans up', async t => {
  const { dir, root } = await setup(t); const target = path.join(dir, '.harness', 'record'); const original = Buffer.from([0, 255, 1]); await fs.writeFile(target, original);
  for (const stage of ['beforeCreate', 'beforeWrite', 'beforeFlush', 'beforeRename']) {
    await assert.rejects(atomicWrite(root, '.harness/record', Buffer.from('new'), { [stage]: () => { throw Error('injected'); } }), { code: 'FILE_WRITE_FAILURE' });
    assert.deepEqual(await fs.readFile(target), original); assert.deepEqual(await fs.readdir(path.dirname(target)), ['record']);
  }
  await assert.rejects(atomicWrite(root, 'record', Buffer.from('x')), { code: 'UNAUTHORIZED_PATH' });
});
test('collision checks and proposed destinations preserve casing', async t => {
  const { dir, root } = await setup(t);
  assert.deepEqual(matchingCaseEntries(['Name', 'name', 'other'], 'NAME'), ['Name', 'name']);
  await fs.writeFile(path.join(dir, '.harness', 'Name'), 'x');
  assert.ok(await resolveRelative(root, '.harness/Name'));
  await assert.rejects(resolveRelative(root, '.harness/name', true), { code: 'PATH_CASE_MISMATCH' });
  try { const h = await fs.open(path.join(dir, '.harness', 'name'), 'wx'); await h.close(); }
  catch (e) { if (e.code === 'EEXIST') { t.diagnostic('Filesystem does not allow case-only distinct names; synthetic collision checked.'); return; } throw e; }
  await assert.rejects(resolveRelative(root, '.harness/Name'), { code: 'PATH_CASE_COLLISION' });
});
test('glob validation, scope and byte hash limits', async t => {
  const { dir, root } = await setup(t); const source = { kind: 'source', scope: { include: ['**'], exclude: [] } };
  for (const pattern of ['/x', '../x', 'a\\b', '[x]', 'a**b', 'a/{x,y}']) assert.throws(() => validateGlob(pattern));
  assert.equal(sourceDecision('tests/سلام.ts', source.scope).allowed, true);
  assert.equal(sourceDecision('tests/a.ts', { include: [], exclude: [] }).allowed, false);
  assert.equal(sourceDecision('app/.envrc', source.scope).allowed, false);
  assert.equal(hashBytes(Buffer.alloc(0)), 'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  await fs.writeFile(path.join(dir, '.harness', 'empty'), Buffer.alloc(0));
  assert.equal(await hashFile(root, '.harness/empty', { kind: 'managed' }), hashBytes(Buffer.alloc(0)));
  await fs.writeFile(path.join(dir, '.harness', 'binary'), Buffer.from([0, 255]));
  assert.equal(await hashFile(root, '.harness/binary', { kind: 'managed' }), hashBytes(Buffer.from([0, 255])));
  await assert.rejects(hashFile(root, '.env', source), { code: 'EXCLUDED_SOURCE_PATH' });
  await fs.writeFile(path.join(dir, '.harness', 'big'), Buffer.alloc(1024 * 1024 + 1));
  await assert.rejects(hashFile(root, '.harness/big', { kind: 'managed' }), { code: 'FILE_TOO_LARGE' });
  await assert.rejects(readText(root, '.harness/binary', { kind: 'managed' }), { code: 'INVALID_UTF8' });
  await assert.rejects(readBytes(root, '.harness/missing', { kind: 'managed' }), { code: 'FILE_NOT_FOUND' });
});
test('atomic writes reject a linked parent when supported', async t => {
  const { dir, root } = await setup(t);
  try { await fs.symlink(os.tmpdir(), path.join(dir, '.harness', 'link'), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (e) { if (['EPERM', 'EACCES', 'ENOSYS'].includes(e.code)) { t.skip(`link creation unavailable: ${e.code}`); return; } throw e; }
  await assert.rejects(atomicWrite(root, '.harness/link/file', Buffer.from('x')), { code: 'SYMLINK_REJECTED' });
});

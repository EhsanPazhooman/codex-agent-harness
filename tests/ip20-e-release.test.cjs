'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const cli = join(__dirname, '..', 'dist', 'cli.js');

test('public selections share the exact approval domains of their engineering aliases', {timeout: 90_000}, async t => {
  const root = await fs.realpath(await fs.mkdtemp(join(tmpdir(), 'ip20-release-selector-')));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  await fs.writeFile(join(root, 'harness.yaml'), 'schema_version: 1\nsource: {include: ["*.ts"]}\n');
  await fs.writeFile(join(root, 'source.ts'), 'export const item = 1;\n');
  const body = JSON.stringify({records: [{path: 'project-knowledge/global.yaml', record: {
    schema_version: 1, type: 'project', id: 'PRJ-PROFILE', title: 'Profile fixture', description: 'Synthetic profile fixture.',
    scope_summary: 'One source file.', evidence: [],
  }}], semanticGraph: {schema_version: 1, edges: []}, reviews: [], requirementApprovals: []});
  function invoke(args, input, exit = 0) {
    const processResult = spawnSync(process.execPath, [cli, ...args, '--root', root, '--json'],
      {encoding: 'utf8', input, timeout: 30_000});
    assert.ifError(processResult.error);
    assert.equal(processResult.status, exit, processResult.stdout + processResult.stderr);
    const result = JSON.parse(processResult.stdout);
    assert.deepEqual(Object.keys(result), ['ok', 'data', 'warnings', 'errors']);
    return result;
  }
  const options = ['bootstrap', 'apply', '--project-id', 'PROFILE', '--branch', 'fixture'];
  const preview = (...flags) => invoke([...options, '--preview', ...flags], body).data;
  assert.equal(preview().approvalFingerprint, preview('--resource-profile', 'legacy').approvalFingerprint);
  const standard = preview('--resource-profile', 'standard');
  const large = preview('--resource-profile', 'large');
  assert.equal(standard.approvalFingerprint, preview('--candidate').approvalFingerprint);
  assert.equal(large.approvalFingerprint, preview('--expanded-candidate').approvalFingerprint);
  assert.notEqual(standard.approvalFingerprint, large.approvalFingerprint);
  assert.equal(standard.candidate.resourcePolicy.identity, 'sha256:2effd0b64ca45dd809b97388e479bea8525b6de4e8d3cc0c5cd16ca4e11c95b9');
  assert.equal(large.candidate.resourcePolicy.identity, 'sha256:d2a5fb27c70735d099e894d9ba9f8835d5e98fb698edc23d5a86fbc2a8bfeba1');
  assert.equal(invoke(['validate', '--resource-profile', 'extended'], undefined, 1).errors[0].code, 'INVALID_RESOURCE_PROFILE');
  assert.equal(invoke([...options, '--preview', '--candidate', '--resource-profile', 'standard'], body, 1).errors[0].code,
    'RESOURCE_PROFILE_CONFLICT');
  assert.equal(invoke(['sync', 'recover', '--mode', 'bootstrap', '--resource-profile', 'large'], undefined, 1).errors[0].code,
    'INVALID_ARGUMENTS');
  const approval = ['--fingerprint', standard.approvalFingerprint, '--reason', 'Approve isolated profile fixture.'];
  assert.equal(invoke([...options, ...approval, '--resource-profile', 'large'], body, 1).errors[0].code, 'APPROVAL_MISMATCH');
  assert.equal(invoke([...options, ...approval, '--resource-profile', 'standard'], body).data.outcome, 'committed');
  assert.equal(invoke(['graph', 'validate', '--resource-profile', 'large']).data.structuralEdges, 1);
  const inventory = join(root, '.harness', 'source-inventory.yaml');
  await fs.truncate(inventory, 8 * 1024 * 1024 + 1);
  const refusal = invoke(['validate', '--resource-profile', 'standard'], undefined, 1).errors[0];
  assert.equal(refusal.code, 'FILE_TOO_LARGE');
  assert.equal(refusal.resource.id, 'storage.transaction_image.bytes');
  assert.equal(refusal.resource.observed, 8 * 1024 * 1024 + 1);
  assert.equal(refusal.resource.policyIdentity, standard.candidate.resourcePolicy.identity);
  assert.equal(refusal.resource.mutationState, 'none');
});

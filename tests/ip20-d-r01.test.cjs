'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { test } = require('node:test');
const bootstrap = require('../dist/bootstrap');
const sync = require('../dist/sync');
const { withCandidateTransaction, activeCandidateBudget } = require('../dist/resources/transaction-admission');
const { hashBytes } = require('../dist/infrastructure/hashing');

const project = {project_id:'R01-FIXTURE',branch:'fixture'};
const cfg = 'schema_version: 1\nsource: {include: ["src/**"]}\n';
const projectRecord = {schema_version:1,type:'project',id:'PRJ-R01-FIXTURE',title:'R01 fixture',
  description:'Deterministic transaction boundary fixture.',scope_summary:'The configured synthetic scope.',evidence:[]};
const emptyGraph = {schema_version:1,edges:[]};
const records = [{path:'project-knowledge/global.yaml',record:projectRecord}];
const staging = '.harness/sync-staging';
const snapshot = '.harness/source-snapshot.yaml';

async function fixture(t) {
  const canonical = await fs.realpath(await fs.mkdtemp(join(tmpdir(),'ip20-d-r01-')));
  t.after(() => fs.rm(canonical,{recursive:true,force:true}));
  await fs.mkdir(join(canonical,'src'));
  await fs.writeFile(join(canonical,'harness.yaml'),cfg);
  await fs.writeFile(join(canonical,'src','row.txt'),'original\n');
  await fs.writeFile(join(canonical,'unrelated.txt'),'unrelated\n');
  return {canonical};
}

async function endpoints(root, prefix = '', found = {}) {
  for (const entry of await fs.readdir(join(root.canonical,prefix),{withFileTypes:true})) {
    const name = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      found[name] = null;
      await endpoints(root,name,found);
    } else {
      assert.equal(entry.isFile(),true);
      found[name] = hashBytes(await fs.readFile(join(root.canonical,name)));
    }
  }
  return found;
}

async function bootstrapApproval(root) {
  const prep = await bootstrap.prepareBootstrap(root,project);
  const candidate = await bootstrap.validateBootstrapCandidate(prep,
    {records,semanticGraph:emptyGraph,reviews:[],requirementApprovals:[]});
  return bootstrap.authorizeBootstrapCandidate(candidate,
    {fingerprint:candidate.report().fingerprint,reason:'Approved exact isolated R01 fixture.'});
}

async function initialize(root) {
  return withCandidateTransaction(root,project,'bootstrap',async()=>{
    const result = await sync.applyBootstrap(await bootstrapApproval(root));
    assert.equal(result.outcome,'committed');
    assert.equal(activeCandidateBudget().mutationState,'committed');
  });
}

async function incrementalApproval(root) {
  const prep = await sync.prepareSync(root,project);
  const candidate = await sync.validateSyncCandidate(prep,{records,semanticGraph:emptyGraph,
    reviews:[],recordRemovals:[],requirementChanges:[]});
  return sync.authorizeSyncCandidate(candidate,{fingerprint:candidate.report().fingerprint,
    status:'pending',reason:'Approved exact isolated incremental fixture.'});
}

function consume(id, leave) {
  const budget = activeCandidateBudget();
  budget.charge(id,budget.limit(id)-budget.usage(id).used-leave,'SYNC_LIMIT','Controlled budget setup.');
}

for (const [mode,id,leave] of [
  ['bootstrap','work.transaction_actions',1000],
  ['bootstrap','work.transaction_visits',1000],
  ['incremental','work.codec_bytes',800_000],
  ['incremental','work.transaction_visits',1200],
]) {
  test(`R01 ${mode} refuses insufficient ${id} before staging`,async t=>{
    const root = await fixture(t);
    if (mode === 'incremental') await initialize(root);
    const before = await endpoints(root);
    await withCandidateTransaction(root,project,mode,async()=>{
      const approval = await (mode === 'bootstrap' ? bootstrapApproval(root) : incrementalApproval(root));
      consume(id,leave);
      await assert.rejects(mode === 'bootstrap' ? sync.applyBootstrap(approval) : sync.applySync(approval), error =>
        error.resource?.id === id && error.resource?.mutationState === 'none');
    });
    assert.deepEqual(await endpoints(root),before);
  });
}

for (const name of ['src/row.txt','harness.yaml']) {
  test(`R01 candidate refuses stale approved bytes for ${name} before staging`,async t=>{
    const root = await fixture(t);
    await initialize(root);
    await withCandidateTransaction(root,project,'incremental',async()=>{
      const approval = await incrementalApproval(root);
      await fs.appendFile(join(root.canonical,name), name.endsWith('.yaml') ? '# drift\n' : 'drift\n');
      const before = await endpoints(root);
      delete before['.harness/sync-state.lock.yaml'];
      await assert.rejects(sync.applySync(approval),{code:'PREPARATION_CHANGED'});
      assert.deepEqual(await endpoints(root),before);
    });
  });
}

test('R01 unexpected post-staging work exhaustion preserves recoverable evidence',async t=>{
  const root = await fixture(t);
  const before = await endpoints(root);
  await withCandidateTransaction(root,project,'bootstrap',async()=>{
    const approval = await bootstrapApproval(root);
    const mkdir = fs.mkdir;
    fs.mkdir = async (target,...args) => {
      const result = await mkdir(target,...args);
      if (target === join(root.canonical,staging)) consume('work.transaction_actions',0);
      return result;
    };
    try {
      await assert.rejects(sync.applyBootstrap(approval),error =>
        error.code === 'SYNC_LIMIT' && error.resource?.mutationState === 'recovery_required');
    } finally { fs.mkdir = mkdir; }
  });
  const inspection = await sync.inspectBootstrapRecovery(root);
  const report = inspection.report();
  assert.ok(report.actions.includes('cleanup'));
  const recovered = await sync.recoverBootstrap(inspection,{action:'cleanup',fingerprint:report.fingerprint,
    reason:'Approved cleanup on the quiescent synthetic R01 fixture.',confirmQuiescent:true});
  assert.equal(recovered.synced,false);
  assert.equal(recovered.baselineAccepted,false);
  const after = await endpoints(root);
  delete after['.harness'];
  assert.equal(after[snapshot],undefined);
  assert.deepEqual(after,before);
});

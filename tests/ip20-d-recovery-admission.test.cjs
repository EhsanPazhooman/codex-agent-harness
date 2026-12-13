'use strict';

const assert = require('node:assert/strict');
const { writeFileSync } = require('node:fs');
const fs = require('node:fs/promises');
const { spawnSync } = require('node:child_process');
const { channel } = require('node:diagnostics_channel');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const bootstrap = require('../dist/bootstrap');
const sync = require('../dist/sync');
const { hashBytes } = require('../dist/infrastructure/hashing');
const { activeCandidateBudget, withCandidateTransaction } = require('../dist/resources/transaction-admission');
const { resolveEffectivePolicy } = require('../dist/resources/policy');

const project = {project_id:'F05-FIXTURE',branch:'fixture'};
const snapshot = '.harness/source-snapshot.yaml';
const ledger = channel('codexagentharness.candidate.ledger');
const actionId = 'work.transaction_actions';
const close = 672;
const receiptLimit = 2*1024*1024;

function writeReceipt(path, receipt) {
  const bytes = Buffer.from(JSON.stringify(receipt));
  assert.ok(bytes.length <= receiptLimit,'Worker receipt exceeds 2 MiB');
  writeFileSync(path,bytes,{flag:'wx',mode:0o600});
}

async function worker(root, count, receiptPath) {
  const trace = [];
  ledger.subscribe(event => trace.push(event));
  return withCandidateTransaction(root,project,'bootstrap',async()=>{
    const records = [{
      path:'project-knowledge/global.yaml', record:{schema_version:1,type:'project',id:'PRJ-F05-FIXTURE',
        title:'F05 fixture',description:'Boundary fixture for the compiled recovery envelope.',scope_summary:'The configured synthetic source directory.',evidence:[]},
    }];
    for (let i=0; i<count; i++) {
      records.push({path:`project-knowledge/features/fixture-${String(i).padStart(4,'0')}.yaml`,record:{
        schema_version:1,type:'feature',id:`FEAT-F05-${i}`,title:'Fixture feature',description:'Deterministic fixture document.',evidence:[],
      }});
    }
    const prep = await bootstrap.prepareBootstrap(root,project);
    const candidate = await bootstrap.validateBootstrapCandidate(prep,
      {records,semanticGraph:{schema_version:1,edges:[]},reviews:[],requirementApprovals:[]});
    const report = candidate.report();
    const approval = bootstrap.authorizeBootstrapCandidate(candidate,
      {fingerprint:report.fingerprint,reason:'Reviewed exact synthetic recovery-admission fixture.'});
    const link = fs.link;
    fs.link = async (target,path)=>{
      await link(target,path);
      if (path === join(root.canonical,snapshot)) {
        // The scratch receipt must be complete before the deliberate crash.
        writeReceipt(receiptPath,{event:'interrupted',trace,artifacts:report.artifacts});
        process.exit(72);
      }
    };
    try { await sync.applyBootstrap(approval); }
    catch (error) {
      writeReceipt(receiptPath,{event:'refused',trace,code:error.code,resource:error.resource});
      process.exitCode = 4;
    }
  });
}

async function fixture(t) {
  const canonical = await fs.realpath(await fs.mkdtemp(join(tmpdir(),'ip20-d-f05-')));
  t.after(() => fs.rm(canonical,{recursive:true,force:true}));
  await fs.mkdir(join(canonical,'src'));
  await fs.writeFile(join(canonical,'src','row.txt'),'Deterministic source content.\n');
  await fs.writeFile(join(canonical,'harness.yaml'),'schema_version: 1\nsource: {include: ["src/**"]}\n');
  await fs.writeFile(join(canonical,'unrelated.txt'),'Keep unrelated bytes.\n');
  return {canonical};
}

async function endpoints(root, prefix = '', found = {}) {
  for (const entry of await fs.readdir(join(root.canonical,prefix),{withFileTypes:true})) {
    const path = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      found[path] = 'directory';
      await endpoints(root,path,found);
    } else {
      assert.equal(entry.isFile(),true);
      found[path] = hashBytes(await fs.readFile(join(root.canonical,path)));
    }
  }
  return found;
}

async function runWorker(root,count) {
  const receiptDir = await fs.mkdtemp(join(tmpdir(),'ip20-d-f05-receipt-'));
  const receiptPath = join(receiptDir,'receipt.json');
  try {
    const proc = spawnSync(process.execPath,
      ['--max-old-space-size=384',__filename,'--worker',root.canonical,String(count),receiptPath],
      {timeout:300_000,encoding:'utf8',maxBuffer:receiptLimit});
    assert.ifError(proc.error);
    assert.equal(proc.stderr,'');
    assert.equal(proc.stdout,'');
    const {size} = await fs.stat(receiptPath);
    assert.ok(size > 0 && size <= receiptLimit,'Worker receipt is empty or exceeds 2 MiB');
    const bytes = await fs.readFile(receiptPath);
    assert.equal(bytes.length,size);
    return {exit:proc.status,receipt:JSON.parse(bytes.toString('utf8')),receiptBytes:size};
  } finally {
    await fs.rm(receiptPath,{force:true});
    await fs.rmdir(receiptDir);
  }
}

if (process.argv[2] === '--worker') {
  worker({canonical:process.argv[3]},Number(process.argv[4]),process.argv[5]).catch(error=>{console.error(error);process.exitCode=1;});
} else {
  test('F05 near-action-limit Bootstrap finishes on the one compiled ledger after real interruption',{timeout:360_000},async t=>{
    const root = await fixture(t);
    const before = await endpoints(root);
    const {exit,receipt,receiptBytes} = await runWorker(root,close);
    assert.equal(exit,72,JSON.stringify(receipt));
    const admission = receipt.trace.at(-1);
    const predicted = admission.completeRecovery[actionId];
    const limit = admission.usage[actionId].limit;
    assert.ok(predicted >= 0.98*limit && predicted <= limit,{predicted,limit});
    const evidence = await endpoints(root);
    const events = [];
    const listener = event => events.push(event);
    ledger.subscribe(listener);
    try {
      assert.equal(activeCandidateBudget(),undefined);
      assert.equal(resolveEffectivePolicy().profile,'Legacy');
      const owner = await sync.inspectBootstrapRecovery(root);
      const report = owner.report();
      assert.equal(report.journalVersion,2);
      assert.ok(report.actions.includes('finish'),JSON.stringify(report));
      assert.deepEqual(await endpoints(root),evidence);
      const inspected = events.at(-1);
      assert.ok(predicted + inspected.usage[actionId].used > limit,
        JSON.stringify({predicted,inspection:inspected.usage[actionId],limit}));
      const recovered = await sync.recoverBootstrap(owner,{action:'finish',fingerprint:report.fingerprint,
        confirmQuiescent:true,projectContext:project,reason:'Finish the verified quiescent synthetic transaction.'});
      assert.equal(recovered.outcome,'committed');
      assert.equal(recovered.baselineAccepted,true);
      assert.equal(recovered.synced,false);
      const executed = events.at(-1);
      assert.equal(executed.policy,admission.policy);
      assert.equal(executed.mutationState,'committed');
      for (const [id,entry] of Object.entries(executed.usage)) {
        assert.ok(entry.used >= inspected.usage[id].used,id);
        assert.ok(entry.used <= (admission.completeRecovery[id] ?? 0),
          JSON.stringify({id,actual:entry.used,forecast:admission.completeRecovery[id]}));
      }
      const after = await endpoints(root);
      for (const [path,value] of Object.entries(before)) assert.equal(after[path],value,path);
      for (const artifact of receipt.artifacts) assert.equal(after[artifact.path],artifact.sha256,artifact.path);
      assert.equal(after['.harness/sync-staging'],undefined);
      assert.equal(after['.harness/sync-state.lock.yaml'],undefined);
      assert.equal((await sync.inspectSyncState(root)).state.recovery_required,false);
      t.diagnostic(JSON.stringify({admission,inspected,executed,report,receiptBytes,artifactCount:receipt.artifacts.length,
        previousDoubleCount:predicted+inspected.usage[actionId].used,unrelated:after['unrelated.txt']}));
    } finally { ledger.unsubscribe(listener); }
  });

  test('F05 insufficient real action headroom refuses before staging with exact endpoints',{timeout:120_000},async t=>{
    const root = await fixture(t);
    const before = await endpoints(root);
    const {exit,receipt,receiptBytes} = await runWorker(root,close+15);
    assert.equal(exit,4,JSON.stringify(receipt));
    assert.equal(receipt.code,'SYNC_LIMIT');
    assert.equal(receipt.resource.id,actionId);
    assert.equal(receipt.resource.mutationState,'none');
    assert.ok(receipt.resource.observed > receipt.resource.limit);
    // The failed bootstrap is allowed to leave an empty scaffold directory.
    const after = await endpoints(root);
    if (after['.harness'] === 'directory') delete after['.harness'];
    assert.deepEqual(after,before);
    t.diagnostic(JSON.stringify({...receipt,receiptBytes}));
  });

  test('F05 pinned recovery prefix admits exactly 2,000 entries and refuses one over',()=>{
    const {checkV2RecoveryLayout} = require('../dist/sync/transaction-admission');
    const {OperationBudget} = require('../dist/resources/budget');
    const {candidateRecoveryPolicy} = require('../dist/resources/policy');
    const work = new OperationBudget('transaction.io',candidateRecoveryPolicy());
    const names = new Map(Array.from({length:1999},(_,i)=>['name'+i,'name'+i]));
    const fs = {names:path=>path ? new Map() : names,budget:{account:work}};
    checkV2RecoveryLayout(fs,{entries:[]});
    names.set('one-over','one-over');
    assert.throws(()=>checkV2RecoveryLayout(fs,{entries:[]}),error=>error.code==='SYNC_LIMIT' &&
      error.resource.id==='work.transaction_visits' && error.resource.limit===2000 && error.resource.observed===2001);
    assert.equal(work.usage('work.transaction_visits').used,0);
  });
}

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { spawnSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { channel } = require('node:diagnostics_channel');
const bootstrap = require('../dist/bootstrap');
const sync = require('../dist/sync');
const { activeCandidateBudget, withCandidateResources, withCandidateTransaction } = require('../dist/resources/transaction-admission');
const { candidateRecoveryPolicy, resolveLaboratoryPolicy } = require('../dist/resources/policy');
const { OperationBudget } = require('../dist/resources/budget');
const { serializePublishedYaml } = require('../dist/infrastructure/yaml');
const { hashBytes } = require('../dist/infrastructure/hashing');
const { decodeRecoveryJournal, encodeRecoveryJournal } = require('../dist/sync/recovery-codec');
const { loadKnowledgeRepository } = require('../dist/knowledge/repository');

const project = {project_id:'V2-FIXTURE',branch:'fixture'};
const global = 'project-knowledge/global.yaml';
const snapshot = '.harness/source-snapshot.yaml';
const staging = '.harness/sync-staging';
const manifest = staging + '/recovery-plan.yaml';
const state = '.harness/sync-state.yaml';
const lock = '.harness/sync-state.lock.yaml';
const ledger = channel('codexagentharness.candidate.ledger');
const trace = process.env.IP20_F05_LEDGER === '1';
const logLedger = event => console.log(JSON.stringify(event));

function proposal(revision, over = false) {
  const record = {schema_version:1,type:'project',id:'PRJ-V2-FIXTURE',title:'V2 recovery fixture',
    description:revision.repeat(over ? 1024 * 1024 + 1 : 550_000), scope_summary:'s'.repeat(550_000),evidence:[]};
  return {records:[{path:global,record}], semanticGraph:{schema_version:1,edges:[]},reviews:[],requirementApprovals:[]};
}

async function applyBootstrap(root, change, hook) {
  return withCandidateTransaction(root,project,'bootstrap',async()=>{
    const preparation = await bootstrap.prepareBootstrap(root,project);
    const candidate = await bootstrap.validateBootstrapCandidate(preparation,proposal(change));
    const report = candidate.report();
    const expected = report.artifacts.find(item => item.path === global);
    assert.ok(expected.sizeBytes > 1024 * 1024);
    const approved = bootstrap.authorizeBootstrapCandidate(candidate,{fingerprint:report.fingerprint,reason:'Reviewed recovery fixture.'});
    hook?.();
    const result = await sync.applyBootstrap(approved);
    assert.equal(hashBytes(await fs.readFile(join(root.canonical,global))), expected.sha256);
    return result;
  });
}

function injectCrash(root, checkpoint) {
  const target = name => join(root.canonical, name);
  const crash = () => process.exit(72);
  const mkdir = fs.mkdir;
  fs.mkdir = async (path,...args) => {
    const result = await mkdir(path,...args);
    if (checkpoint === 'staging' && path === target(staging)) crash();
    return result;
  };
  const open = fs.open;
  fs.open = async (path,...args) => {
    const handle = await open(path,...args);
    if (checkpoint === 'flush' && String(path).startsWith(target(staging + '/new') + require('node:path').sep) && args[0] === 'wx') {
      const flush = handle.sync.bind(handle);
      handle.sync = async () => {
        await flush();
        if ((await handle.stat()).size > 1024 * 1024) crash();
      };
    }
    return handle;
  };
  const link = fs.link;
  fs.link = async (from,to) => {
    await link(from,to);
    if (checkpoint === 'publication' && to === target(global) || checkpoint === 'acceptance' && to === target(snapshot)) crash();
  };
  const unlink = fs.unlink;
  fs.unlink = async path => {
    await unlink(path);
    if (checkpoint === 'cleanup' && path === target(staging + '/new/0000.bin')) crash();
    if (checkpoint === 'journal-cleanup' && path === target(manifest)) crash();
  };
}

async function worker() {
  const [canonical,mode,checkpoint] = process.argv.slice(3);
  const root = {canonical};
  if (mode === 'bootstrap') return applyBootstrap(root,'a',()=>injectCrash(root,checkpoint));
  return withCandidateTransaction(root,project,'incremental',async()=>{
    const preparation = await sync.prepareSync(root,project);
    const {requirementApprovals, ...input} = proposal('b');
    for (const observed of preparation.report().inventory.files) {
      input.reviews.push({path:observed.path, hash:observed.hash, review_levels:['structural'],
        reason:'Reviewed the fixed single-line text fixture.'});
    }
    const candidate = await sync.validateSyncCandidate(preparation,{...input,recordRemovals:[],requirementChanges:[]});
    const review = candidate.report();
    const entry = review.entries.find(item => item.path === global);
    assert.ok(entry.before.size_bytes > 1024 * 1024 && entry.after.size_bytes > 1024 * 1024);
    const approved = sync.authorizeSyncCandidate(candidate,{fingerprint:review.fingerprint,status:'pending',reason:'Reviewed incremental recovery fixture.'});
    injectCrash(root,checkpoint);
    return sync.applySync(approved);
  });
}

async function fixture(t) {
  const canonical = await fs.realpath(await fs.mkdtemp(join(tmpdir(),'ip20-d-recovery-')));
  const root = {canonical};
  t.after(() => fs.rm(canonical,{recursive:true,force:true}));
  await fs.writeFile(join(canonical,'harness.yaml'),'schema_version: 1\nsource: {include: ["src/**"]}\n');
  await fs.mkdir(join(canonical,'src'));
  await fs.writeFile(join(canonical,'src','a.txt'),'fixture\n');
  await fs.writeFile(join(canonical,'src','b.txt'),'second fixture\n');
  await fs.writeFile(join(canonical,'unrelated.txt'),'preserve exactly\n');
  return root;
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

function crash(root,mode,checkpoint) {
  const result = spawnSync(process.execPath,['--max-old-space-size=384',__filename,'--worker',root.canonical,mode,checkpoint],
    {timeout:60_000,encoding:'utf8'});
  assert.ifError(result.error);
  assert.equal(result.status,72,result.stderr + result.stdout);
  if (trace) console.log(result.stdout.trim());
}

async function assertLegacyRefusal(root,args) {
  const before = await endpoints(root);
  const result = spawnSync(process.execPath,[process.env.IP20_LEGACY_CLI,...args,'--root',root.canonical,'--json'],
    {timeout:20_000,encoding:'utf8'});
  assert.ifError(result.error);
  assert.equal(result.status,1,result.stderr + result.stdout);
  const body = JSON.parse(result.stdout);
  assert.equal(body.ok,false);
  assert.equal(body.data,null);
  assert.ok(['RECOVERY_REQUIRED','SYNC_LIMIT','UNSUPPORTED_SCHEMA_VERSION','FILE_TOO_LARGE'].includes(body.errors[0].code));
  assert.deepEqual(await endpoints(root),before);
}

async function readPlan(root,mode) {
  const bytes = await fs.readFile(join(root.canonical,manifest));
  const parsed = decodeRecoveryJournal(bytes,new OperationBudget('artifact.parse'),mode==='bootstrap');
  assert.equal(parsed.version,2);
  const plan = mode==='bootstrap' ? parsed.value : parsed.value.plan;
  assert.equal(plan.policy_identity,candidateRecoveryPolicy().identity);
  return {plan,document:parsed.value,bytes};
}

async function inspectAndRecover(root,mode,action) {
  if (trace) ledger.subscribe(logLedger);
  try { return await inspectAndRecoverOnLedger(root,mode,action); }
  finally { if (trace) ledger.unsubscribe(logLedger); }
}

async function inspectAndRecoverOnLedger(root,mode,action) {
  const inspect = mode === 'bootstrap' ? sync.inspectBootstrapRecovery : sync.inspectIncrementalRecovery;
  const recover = mode === 'bootstrap' ? sync.recoverBootstrap : sync.recoverIncrementalSync;
  const inspection = await inspect(root);
  const report = inspection.report();
  assert.ok(report.actions.includes(action),JSON.stringify(report));
  if (report.journalVersion !== undefined) assert.equal(report.journalVersion,2);
  const result = await recover(inspection,{fingerprint:report.fingerprint,action,confirmQuiescent:true,
    reason:'Approved exact isolated recovery.',...(action==='finish' ? {projectContext:project} : {})});
  assert.equal(result.synced,false);
  await assert.rejects(fs.stat(join(root.canonical,lock)),{code:'ENOENT'});
  await assert.rejects(fs.stat(join(root.canonical,staging)),{code:'ENOENT'});
  await sync.assertSyncReadable(root);
  return result;
}

if (process.argv[2] === '--worker') {
  if (trace) ledger.subscribe(logLedger);
  worker().catch(error=>{console.error(error);process.exitCode=1;});
} else {
  for (const [checkpoint,action] of [['staging','cleanup'],['flush','rollback'],
    ['publication','rollback'],['acceptance','finish'],['cleanup','cleanup']]) {
    test('v2 Bootstrap process interruption at ' + checkpoint + ' supports ' + action,{timeout:90_000},async t=>{
      const root = await fixture(t);
      const before = await endpoints(root);
      crash(root,'bootstrap',checkpoint);
      let expected;
      if (checkpoint !== 'staging') {
        const {plan} = await readPlan(root,'bootstrap');
        expected = plan.entries.find(item=>item.path===global).after;
        assert.ok(expected.size_bytes > 1024 * 1024);
      }
      const result = await inspectAndRecover(root,'bootstrap',action);
      const after = await endpoints(root);
      for (const [path,entry] of Object.entries(before)) assert.equal(after[path],entry);
      if (checkpoint === 'acceptance' || checkpoint === 'cleanup') {
        assert.equal(after[global],expected.sha256);
        assert.ok(after[snapshot]);
        assert.match((await fs.readFile(join(root.canonical,state),'utf8')), /"status": "pending"/);
      } else {
        assert.equal(after[global],undefined);
        assert.equal(after[snapshot],undefined);
        assert.equal(result.baselineAccepted,false);
      }
    });
  }

  test('v2 incremental recovery restores exact old images and can finish an exact new image',{timeout:150_000},async t=>{
    const root = await fixture(t);
    await applyBootstrap(root,'a');
    const before = await endpoints(root);
    crash(root,'incremental','publication');
    const interrupted = await readPlan(root,'incremental');
    if (process.env.IP20_LEGACY_CLI) await assertLegacyRefusal(root,['sync','recover','--mode','incremental']);
    const entry = interrupted.plan.entries.find(item=>item.path===global);
    assert.equal(entry.before.sha256,before[global]);
    assert.equal((await inspectAndRecover(root,'incremental','rollback')).outcome,'rolled_back');
    const rolledBack = await endpoints(root);
    for (const [path,entry] of Object.entries(before)) if (path !== state) assert.equal(rolledBack[path],entry);
    crash(root,'incremental','acceptance');
    const finished = await readPlan(root,'incremental');
    assert.equal((await inspectAndRecover(root,'incremental','finish')).outcome,'committed');
    const after = await endpoints(root);
    for (const {path,after:expected} of finished.plan.entries) assert.equal(after[path],expected?.sha256);
    assert.equal(after['unrelated.txt'],before['unrelated.txt']);
    const repository = await withCandidateResources(new OperationBudget('knowledge.load',candidateRecoveryPolicy()),
      () => loadKnowledgeRepository(root));
    assert.equal(repository.status,'loaded',JSON.stringify(repository));
    assert.equal(repository.index.get('PRJ-V2-FIXTURE').record.description.length,550_000);
    if (process.env.IP20_LEGACY_CLI) await assertLegacyRefusal(root,['graph','validate']);
    await fs.appendFile(join(root.canonical,'src','a.txt'),'modified\n');
    await fs.unlink(join(root.canonical,'src','b.txt'));
    await fs.writeFile(join(root.canonical,'src','c.txt'),'added\n');
    await withCandidateTransaction(root,project,'incremental',async()=>{
      const prep = await sync.prepareSync(root,project);
      try {
        assert.deepEqual(prep.report().comparison.changes.map(({path,kind})=>[path,kind]),
          [['src/a.txt','modified'],['src/b.txt','deleted'],['src/c.txt','added']]);
      } finally { await sync.cancelSync(prep); }
    });
  });

  test('v2 incremental cleanup can resume after the journal is removed',{timeout:90_000},async t=>{
    const root = await fixture(t);
    await applyBootstrap(root,'a');
    crash(root,'incremental','journal-cleanup');
    await assert.rejects(fs.stat(join(root.canonical,manifest)),{code:'ENOENT'});
    const before = await endpoints(root);
    const caller = new OperationBudget('transaction.io',candidateRecoveryPolicy());
    const codec = caller.limit('work.codec_bytes');
    caller.charge('work.codec_bytes',codec,'SYNC_LIMIT','Exhaust the caller ledger only.');
    const result = await withCandidateResources(caller,()=>inspectAndRecover(root,'incremental','cleanup'));
    assert.equal(caller.usage('work.codec_bytes').used,codec);
    assert.equal(result.outcome,'cleanup_only');
    const after = await endpoints(root);
    for (const [path,entry] of Object.entries(before)) {
      if (path !== lock && path !== staging) assert.equal(after[path],entry);
    }
  });

  test('v2 recovery refuses torn images, ambiguous or unknown versions and a different policy',{timeout:90_000},async t=>{
    const root = await fixture(t);
    crash(root,'bootstrap','flush');
    const {document,bytes,plan} = await readPlan(root,'bootstrap');
    const planFile = join(root.canonical,manifest);
    const inspect = async () => {
      const before = await endpoints(root);
      const blocked = await sync.inspectBootstrapRecovery(root);
      assert.deepEqual(blocked.report().actions,[]);
      await assert.rejects(sync.recoverBootstrap(blocked,{fingerprint:blocked.report().fingerprint,action:'rollback',
        confirmQuiescent:true,reason:'Must remain blocked.'}),{code:'INVALID_CONTRACT'});
      assert.deepEqual(await endpoints(root),before);
    };
    for (const malformed of [
      bytes.toString().replace('"schema_version": 2','"schema_version": 3'),
      bytes.toString().replace('"schema_version": 2','"schema_version": 2\n"schema_version": 1'),
      bytes.toString().replace('# ip20-recovery-v2\n',''),
      encodeRecoveryJournal({...document,policy_identity:'sha256:'+'1'.repeat(64)},2,true),
    ]) {
      await fs.writeFile(planFile,malformed);
      await inspect();
    }
    await fs.writeFile(planFile,bytes);
    const slot = join(root.canonical,staging,'new',String(plan.entries.findIndex(item=>item.path===global)).padStart(4,'0')+'.bin');
    await fs.truncate(slot,17);
    await inspect();
  });

  test('candidate capacity refusal precedes mutation and a laboratory budget cannot publish',{timeout:60_000},async t=>{
    const root = await fixture(t);
    const before = await endpoints(root);
    await withCandidateTransaction(root,project,'bootstrap',async()=>{
      const prep = await bootstrap.prepareBootstrap(root,project);
      await assert.rejects(bootstrap.validateBootstrapCandidate(prep,proposal('a',true)), error =>
        error.resource?.mutationState === 'none' && error.resource?.id === 'storage.knowledge_record.scalar_bytes');
    });
    assert.deepEqual(await endpoints(root),before);
    const lab = resolveLaboratoryPolicy({version:1,profile:'Large',overrides:{}});
    assert.throws(()=>serializePublishedYaml({},'inventory',new OperationBudget('artifact.publish',lab)),{code:'NOT_PERSISTABLE'});
    assert.throws(()=>serializePublishedYaml({},'inventory',new OperationBudget('artifact.publish',candidateRecoveryPolicy())),{code:'NOT_PERSISTABLE'});
  });

  test('v2 cumulative transaction reservation can refuse a genuine approved candidate before taking the lease',{timeout:60_000},async t=>{
    const root = await fixture(t);
    const before = await endpoints(root);
    await withCandidateTransaction(root,project,'bootstrap',async()=>{
      const prep = await bootstrap.prepareBootstrap(root,project);
      const candidate = await bootstrap.validateBootstrapCandidate(prep,proposal('a'));
      const approval = bootstrap.authorizeBootstrapCandidate(candidate,{fingerprint:candidate.report().fingerprint,reason:'Reviewed capacity fixture.'});
      const budget = activeCandidateBudget();
      const id = 'work.transaction_read_bytes';
      budget.charge(id,budget.limit(id)-budget.usage(id).used,'SYNC_LIMIT','Reserve fixture work.');
      await assert.rejects(sync.applyBootstrap(approval), error =>
        error.code === 'SYNC_LIMIT' && error.resource?.id === id && error.resource?.mutationState === 'none');
    });
    assert.deepEqual(await endpoints(root),before);
  });

  test('previous package refuses v2 recovery with identical endpoint bytes',{timeout:90_000,
    skip: !process.env.IP20_LEGACY_CLI && 'Set IP20_LEGACY_CLI to the extracted v0.1.0 entry point'},async t=>{
    const root = await fixture(t);
    crash(root,'bootstrap','flush');
    await assertLegacyRefusal(root,['sync','recover','--mode','bootstrap']);
  });
}

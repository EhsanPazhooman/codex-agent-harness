'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { spawnSync } = require('node:child_process');
const { channel } = require('node:diagnostics_channel');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const bootstrap = require('../dist/bootstrap');
const sync = require('../dist/sync');
const { hashBytes } = require('../dist/infrastructure/hashing');
const { OperationBudget } = require('../dist/resources/budget');
const { candidateRecoveryPolicy, expandedCandidateRecoveryPolicy, recoveryContract } = require('../dist/resources/policy');
const { withCandidateTransaction, withCandidateResources } = require('../dist/resources/transaction-admission');
const { decodeRecoveryJournal, encodeRecoveryJournal } = require('../dist/sync/recovery-codec');
const { validateRecoveryPlan } = require('../dist/sync/contracts');
const { parseTransactionArguments } = require('../dist/cli/transaction-arguments');
const { checkTerminalReader } = require('../dist/sync/incremental');
const { serializeYaml } = require('../dist/infrastructure/yaml');

const project = {project_id:'IP20E-EXPANDED',branch:'fixture'};
const global = 'project-knowledge/global.yaml';
const snapshot = '.harness/source-snapshot.yaml';
const source = Buffer.from('export const example = 1;\n');
const standardIdentity = 'sha256:2effd0b64ca45dd809b97388e479bea8525b6de4e8d3cc0c5cd16ca4e11c95b9';
const expanded = expandedCandidateRecoveryPolicy();

function proposal() {
  const evidence = [];
  return {records:[{path:global,record:{schema_version:1,type:'project',id:'PRJ-IP20E-EXPANDED',title:'Large recovery fixture',
    description:'Real expanded v2 recovery boundary.',scope_summary:'Static observations only.',evidence}}],
    semanticGraph:{schema_version:1,edges:[]},reviews:[],requirementApprovals:[]};
}

async function worker(root, point, large) {
  return withCandidateTransaction(root,project,'bootstrap',async()=>{
    const prep=await bootstrap.prepareBootstrap(root,project);
    const candidate=await bootstrap.validateBootstrapCandidate(prep,proposal());
    const report=candidate.report();
    const image=report.artifacts.find(x=>x.path==='.harness/source-inventory.yaml');
    assert.equal(image.sizeBytes>8*1024*1024,large);
    const approved=bootstrap.authorizeBootstrapCandidate(candidate,{fingerprint:report.fingerprint,reason:'Explicit E-R01 isolated synthetic recovery fixture approval.'});
    console.log(JSON.stringify({event:'plan',policy:report.resourcePolicy,artifacts:report.artifacts}));
    channel('codexagentharness.candidate.ledger').subscribe(row=>console.log(JSON.stringify({event:'admission',row})));
    const link=fs.link;
    fs.link=async(...args)=>{
      await link(...args);
      if (args[1]===join(root.canonical,point)) process.exit(72);
    };
    await sync.applyBootstrap(approved);
    assert.fail('Expected a real child-process interruption.');
  },'expanded-experiment');
}

async function endpoints(dir, prefix='') {
  const result={};
  for (const entry of await fs.readdir(join(dir,prefix),{withFileTypes:true})) {
    const path=prefix ? prefix+'/'+entry.name : entry.name;
    if (entry.isDirectory()) Object.assign(result,await endpoints(dir,path));
    else result[path]=hashBytes(await fs.readFile(join(dir,path)));
  }
  return result;
}

if (process.argv[2]==='--worker') {
  worker({canonical:process.argv[3]},process.argv[4],process.argv[5]==='large').catch(error=>{console.error(error);process.exitCode=1;});
} else {
  test('compiled v2 identity routing preserves Standard and rejects unknown encodings',()=>{
    assert.equal(candidateRecoveryPolicy().identity,standardIdentity);
    assert.notEqual(expanded.identity,standardIdentity);
    assert.equal(recoveryContract(expanded.identity),expanded);
    assert.equal(recoveryContract({...expanded}),undefined);
    assert.equal(Object.isFrozen(expanded.limits),true);
    const flags=['bootstrap','prepare','--root',process.cwd(),'--project-id',project.project_id];
    assert.equal(parseTransactionArguments([...flags,'--expanded-candidate']).candidate,'expanded');
    assert.equal(parseTransactionArguments([...flags,'--candidate','--expanded-candidate']),null);
    for (const identity of [standardIdentity,expanded.identity]) {
      const account=new OperationBudget('transaction.io',candidateRecoveryPolicy());
      const plan={schema_version:2,policy_identity:identity};
      assert.equal(decodeRecoveryJournal(encodeRecoveryJournal(plan,2),account,true).policy.identity,identity);
      assert.throws(()=>decodeRecoveryJournal(encodeRecoveryJournal({...plan,policy_identity:'sha256:'+'1'.repeat(64)},2),account,true));
      assert.throws(()=>decodeRecoveryJournal(Buffer.from(encodeRecoveryJournal(plan,2).toString().replace('"schema_version": 2','"schema_version": 1')),account,true));
    }
  });

  test('journal-free admission checks Standard parser and repeated graph work below eight MiB',()=>{
    const budget = new OperationBudget('transaction.io',expanded);
    const codec = {artifact:'inventory',budget};
    const rows = Array.from({length:14_000},(_,i)=>({path:'src/'+i+'.txt',hash:hashBytes(source),
      language:'text',size_bytes:source.length,read_status:'hashed'}));
    const image = Buffer.from(serializeYaml({files:rows},codec));
    assert.ok(image.length<8*1024*1024);
    assert.throws(()=>checkTerminalReader(new Map([['.harness/source-inventory.yaml',image]]),budget,new Map()),
      error=>error.resource?.id==='storage.inventory.parser_nodes');
    checkTerminalReader(new Map(),budget,new Map([['graph.merged_edges',60_000]]));
    assert.throws(()=>checkTerminalReader(new Map(),budget,new Map([['graph.merged_edges',60_001]])),
      error=>error.resource?.id==='graph.merged_edges' && error.resource.observed===120_002);
  });

  for (const [point,action,large] of [[global,'rollback',false],[global,'rollback',true],[snapshot,'finish',true]]) {
    test((large?'oversized':'small')+' expanded v2 interruption after '+point+' supports '+action,
      {timeout:650_000,skip:large && !process.env.IP20_EXPANDED_LARGE_FIXTURE},async t=>{
      const canonical=await fs.realpath(await fs.mkdtemp(join(tmpdir(),'ip20-expanded-recovery-')));
      t.after(()=>fs.rm(canonical,{recursive:true,force:true}));
      await fs.mkdir(join(canonical,'src'));
      await fs.writeFile(join(canonical,'src/example.ts'),source);
      for (let start=0; large && start<10_000; start+=64) {
        const batch=Array.from({length:Math.min(64,10_000-start)},(_,i)=>
          fs.writeFile(join(canonical,'src','界'.repeat(232)+String(start+i).padStart(5,'0')+'.txt'),'observed source\n'));
        await Promise.all(batch);
      }
      await fs.writeFile(join(canonical,'harness.yaml'),'schema_version: 1\nsource: {include: ["src/**"]}\n');
      await fs.writeFile(join(canonical,'unrelated.txt'),'preserve exactly\n');
      const original=await endpoints(canonical);
      const child=spawnSync(process.execPath,['--max-old-space-size=512',__filename,'--worker',canonical,point,large?'large':'small'],
        {timeout:500_000,encoding:'utf8',maxBuffer:2*1024*1024});
      assert.ifError(child.error);
      assert.equal(child.status,72,child.stderr+child.stdout);
      const receipts=child.stdout.trim().split('\n').map(JSON.parse);
      const plan=receipts[0];
      const admission=receipts.findLast(receipt=>receipt.event==='admission');
      assert.equal(plan.policy.identity,expanded.identity);
      const interrupted=await endpoints(canonical);
      const journal=await fs.readFile(join(canonical,'.harness/sync-staging/recovery-plan.yaml'));
      const expandedBudget=new OperationBudget('transaction.io',expanded);
      const decoded=decodeRecoveryJournal(journal,expandedBudget,true);
      const eligible=validateRecoveryPlan(decoded.value,2,expandedBudget);
      const inventory=eligible.entries.find(entry=>entry.path==='.harness/source-inventory.yaml');
      assert.equal(inventory.after.sha256,plan.artifacts.find(entry=>entry.path===inventory.path).sha256);
      inventory.after.size_bytes=expandedBudget.limit('storage.transaction_image.bytes')+1;
      assert.throws(()=>validateRecoveryPlan(eligible,2,expandedBudget),error=>
        error.code==='SYNC_LIMIT' && error.resource?.id==='storage.transaction_image.bytes');
      const refusals=[];
      for (const binary of [process.env.IP20_D_CLI,process.env.IP20_LEGACY_CLI].filter(Boolean)) {
        const refused=spawnSync(process.execPath,[binary,'sync','recover','--mode','bootstrap','--root',canonical,'--json'],
          {timeout:20_000,encoding:'utf8'});
        assert.ifError(refused.error);
        assert.equal(refused.status,1,refused.stderr+refused.stdout);
        const reply=JSON.parse(refused.stdout);
        assert.equal(reply.ok,false);
        refusals.push({binary,status:refused.status,reply});
        assert.deepEqual(await endpoints(canonical),interrupted);
      }
      const trace=[];
      const ledger=channel('codexagentharness.candidate.ledger');
      const listener=row=>trace.push(row);
      ledger.subscribe(listener);
      try {
        const root={canonical};
        const inspection=await withCandidateResources(new OperationBudget('transaction.io',candidateRecoveryPolicy()),()=>sync.inspectBootstrapRecovery(root));
        const report=inspection.report();
        assert.equal(report.journalVersion,2,JSON.stringify(report));
        assert.ok(report.actions.includes(action),JSON.stringify(report));
        assert.deepEqual(await endpoints(canonical),interrupted);
        const result=await sync.recoverBootstrap(inspection,{fingerprint:report.fingerprint,action,confirmQuiescent:true,
          reason:'Explicitly approved quiescent synthetic recovery.',...(action==='finish'?{projectContext:project}:{})});
        assert.equal(result.outcome,action==='finish'?'committed':'rolled_back');
        assert.equal(result.synced,false);
        assert.equal(trace.at(-1).policy,expanded.identity);
        for (const [id,entry] of Object.entries(trace.at(-1).usage))
          assert.ok(entry.used<=(admission.row.completeRecovery[id]??0),JSON.stringify({id,entry,forecast:admission.row.completeRecovery[id]}));
        const actual=await endpoints(canonical);
        for (const [path,hash] of Object.entries(original)) assert.equal(actual[path],hash);
        if (action==='finish') for (const artifact of plan.artifacts) assert.equal(actual[artifact.path],artifact.sha256);
        else assert.deepEqual(actual,original);
        assert.equal((await sync.inspectSyncState(root)).status,'clear');
        if (action==='finish') {
          const cli=join(__dirname,'../dist/cli.js');
          const args=['validate','--root',canonical,'--json'];
          for (const [binary,flags,expected] of [
            [cli,['--candidate'],1],
            [cli,['--expanded-candidate'],0],
            ...[process.env.IP20_D_CLI,process.env.IP20_LEGACY_CLI].filter(Boolean).map(path=>[path,[],1]),
          ]) {
            const read=spawnSync(process.execPath,[binary,...args,...flags],{timeout:30_000,encoding:'utf8'});
            assert.ifError(read.error);
            assert.equal(read.status,expected,read.stderr+read.stdout);
            refusals.push({binary,flags,status:read.status,reply:JSON.parse(read.stdout),terminalRead:true});
          }
          assert.deepEqual(await endpoints(canonical),actual);
        }
        t.diagnostic(JSON.stringify({plan,admission:admission.row,trace,refusals}));
      } finally { ledger.unsubscribe(listener); }
    });
  }
}

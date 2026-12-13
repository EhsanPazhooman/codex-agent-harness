'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {spawnSync}=require('node:child_process');
const {OperationBudget}=require('../dist/resources/budget');
const {candidateRecoveryPolicy,expandedCandidateRecoveryPolicy,recoveryContract,resolveEffectivePolicy}=require('../dist/resources/policy');
const {withCandidateResources}=require('../dist/resources/transaction-admission');
const {reportBytes,checkReportSize}=require('../dist/sync/incremental-model');
const {completeReportSize,completeReportBytes,deliverCompleteReport}=require('../dist/cli/complete-report');
const {expandedReportSize}=require('../dist/context/compact-json');
const {hashBytes}=require('../dist/infrastructure/hashing');

const standard=candidateRecoveryPolicy();
const expanded=expandedCandidateRecoveryPolicy();
const reviewed='sha256:6a630070a87de7f7921f9ead5700cd72229aa1b533f9bd10318444756dafad83';
const earlier='sha256:ad54cba9926bc31f40c93dbe8aaffc8fc526e3b5cd9f7690c4ff60037f8459dd';
const MiB=1024*1024;
const budget=(policy=expanded)=>new OperationBudget('transaction.io',policy);
const under=(policy,fn)=>withCandidateResources(budget(policy),fn);
const report=data=>({ok:true,data,warnings:[],errors:[]});
const resource=(id,policy=expanded)=>error=>{
 assert.equal(error.resource.id,id);
 assert.equal(error.resource.policyIdentity,policy.identity);
 assert.equal(error.resource.mutationState,'none');
 assert.ok(error.resource.observed>error.resource.limit);
 return true;
};

test('retains three earlier contracts and canonical fingerprint bytes',()=>{
 assert.equal(standard.identity,'sha256:2effd0b64ca45dd809b97388e479bea8525b6de4e8d3cc0c5cd16ca4e11c95b9');
 assert.equal(resolveEffectivePolicy().profile,'Legacy');
 assert.equal(recoveryContract(reviewed).limits['review.report_bytes'],32*MiB);
 assert.equal(recoveryContract(earlier).limits['graph.merged_edges'],120000);
 const dto=report({z:['é','🙂','\n"'],a:{z:true,a:0}});
 const canonical=reportBytes(dto);
 for(const policy of [standard,recoveryContract(earlier),recoveryContract(reviewed),expanded]){
  under(policy,()=>{
   assert.equal(checkReportSize(dto),canonical.length);
   assert.deepEqual(reportBytes(dto),canonical);
   assert.equal(hashBytes(reportBytes(dto)),hashBytes(canonical));
   assert.deepEqual(completeReportBytes(dto),Buffer.from(JSON.stringify(dto)+'\n'));
  });
 }
});

test('enforces exact expanded size, local work, cumulative and old byte boundaries',()=>{
 const overhead=Buffer.byteLength(JSON.stringify(report(''))+'\n');
 under(expanded,()=>{
  const text='a'.repeat(40*MiB-overhead);
  assert.equal(completeReportSize(report(text)),40*MiB);
  assert.throws(()=>completeReportSize(report(text+'a')),resource('review.report_bytes'));
  assert.throws(()=>completeReportSize(report(text),MiB),resource('review.report_bytes'));
  assert.throws(()=>completeReportSize(report('a'.repeat(44*MiB))),resource('work.codec_bytes'));
 });
 const localWork=512*MiB;
 const maxUnits=Math.floor((localWork-32)/12);
 const sized='a'.repeat(maxUnits);
 assert.equal(expandedReportSize(sized,budget(),'SYNC_LIMIT'),maxUnits+2);
 assert.throws(()=>expandedReportSize(sized+'a',budget(),'SYNC_LIMIT'),error=>{
  assert.equal(error.resource.observed,32+12*(maxUnits+1));
  assert.equal(error.resource.limit,localWork);
  return resource('work.codec_bytes')(error);
 });
 under(standard,()=>assert.throws(()=>completeReportSize(report('a'.repeat(32*MiB))),resource('review.report_bytes',standard)));
 const b=budget(); b.charge('work.codec_bytes',b.limit('work.codec_bytes')-32,'SYNC_LIMIT','Prior measured work.');
 withCandidateResources(b,()=>assert.throws(()=>completeReportSize(report('x')),resource('work.codec_bytes')));
});

test('delivers an expanded report exclusively and removes a partially written owned output',async t=>{
 const parent=await fs.realpath(await fs.mkdtemp(join(tmpdir(),'ip20-expanded-report-')));
 t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const root={canonical:join(parent,'project')}; await fs.mkdir(root.canonical);
 await fs.writeFile(join(root.canonical,'harness.yaml'),'original');
 const dto=report('a'.repeat(33*MiB));
 const b=budget();
 await withCandidateResources(b,async()=>{
  const complete=join(parent,'complete.json');
  const result=await deliverCompleteReport(root,complete,dto);
  const bytes=await fs.readFile(complete);
  assert.ok(result.sizeBytes>32*MiB);
  assert.equal(result.sizeBytes,bytes.length);
  assert.equal(result.sha256,hashBytes(bytes));
  assert.equal(JSON.parse(bytes).data.length,dto.data.length);
  assert.equal(b.usage('retained.codec_input_bytes').used,0);
  assert.equal(b.usage('retained.codec_emission_bytes').used,0);
  await assert.rejects(deliverCompleteReport(root,complete,report('replacement')),{code:'REPORT_FILE_UNAVAILABLE'});
  assert.equal(hashBytes(await fs.readFile(complete)),result.sha256);
  await assert.rejects(deliverCompleteReport(root,join(root.canonical,'unsafe.json'),report('x')),{code:'REPORT_FILE_UNAVAILABLE'});
  const partial=join(parent,'partial.json');
  const open=fs.open;
  fs.open=async(...args)=>{
   const handle=await open(...args);
   if(args[0]===partial) handle.writeFile=async()=>{await handle.write(Buffer.from('some bytes')); throw new Error('fixture partial write');};
   return handle;
  };
  try {await assert.rejects(deliverCompleteReport(root,partial,report('x')),{code:'REPORT_FILE_UNAVAILABLE'});}
  finally {fs.open=open;}
  await assert.rejects(fs.stat(partial),{code:'ENOENT'});
  assert.deepEqual(await fs.readdir(root.canonical),['harness.yaml']);
  assert.equal(await fs.readFile(join(root.canonical,'harness.yaml'),'utf8'),'original');
 });
});

test('expanded incremental replay commits the exact reviewed image set', {timeout:90_000}, async t=>{
 const parent=await fs.realpath(await fs.mkdtemp(join(tmpdir(),'ip20-expanded-readback-')));
 t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const root=join(parent,'project');
 await fs.mkdir(root);
 const file=join(root,'fixture.ts');
 await fs.writeFile(join(root,'harness.yaml'),'schema_version: 1\nsource: {include: ["*.ts"]}\n');
 await fs.writeFile(file,'export const item = 1;\n');
 const config=['--root',root,'--project-id','ReportReadback','--branch','fixture','--expanded-candidate'];
 const records=[{path:'project-knowledge/global.yaml',record:{schema_version:1,type:'project',id:'PRJ-REPORT-READBACK',
  title:'Report readback fixture',description:'Synthetic exact image readback.',scope_summary:'Fixture source only.',evidence:[]}}];
 const baseline={records,semanticGraph:{schema_version:1,edges:[]},reviews:[],requirementApprovals:[]};
 const incremental={records,semanticGraph:baseline.semanticGraph,reviews:[],recordRemovals:[],requirementChanges:[]};
 const cli=join(__dirname,'..','dist','cli.js');
 function run(args,input) {
  const child=spawnSync(process.execPath,[cli,...args,...config,'--json'],{encoding:'utf8',
   ...(input ? {input:JSON.stringify(input)} : {}),timeout:30_000});
  assert.ifError(child.error);
  assert.equal(child.status,0,child.stdout+child.stderr);
  return JSON.parse(child.stdout).data;
 }
 const bootstrap=run(['bootstrap','apply','--preview'],baseline);
 run(['bootstrap','apply','--fingerprint',bootstrap.approvalFingerprint,'--reason','Approve isolated fixture bootstrap.'],baseline);
 await fs.writeFile(file,'export const item = 2;\n');
 const prepareFile=join(parent,'prepare.json');
 const prepared=run(['sync','prepare','--report-file',prepareFile]);
 assert.equal(hashBytes(await fs.readFile(prepareFile)),prepared.reportFile.sha256);
 const reviewed=run(['sync','apply','--preview','--status','pending'],incremental);
 for(const {path,before} of reviewed.candidate.entries) assert.equal(hashBytes(await fs.readFile(join(root,path))),before.sha256);
 const result=run(['sync','apply','--status','pending','--fingerprint',reviewed.approvalFingerprint,
  '--reason','Approve the exact isolated incremental fixture.'],incremental);
 assert.equal(result.outcome,'committed');
 assert.equal(result.approval_fingerprint,reviewed.coreFingerprint);
 assert.equal(result.synced,false);
 assert.equal(reviewed.candidate.resourcePolicy.identity,expanded.identity);
 for(const {path,after} of reviewed.candidate.entries) assert.equal(hashBytes(await fs.readFile(join(root,path))),after.sha256);
 await assert.rejects(fs.stat(join(root,'.harness','sync-staging')),{code:'ENOENT'});
});

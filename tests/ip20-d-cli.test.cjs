'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { spawnSync } = require('node:child_process');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { hashBytes } = require('../dist/infrastructure/hashing');
const { requirementFingerprint } = require('../dist/knowledge/lifecycle');

const cli = join(__dirname,'..','dist','cli.js');

test('candidate CLI delivers exact complete reports and requires matching approval before publication',{timeout:90_000},async t=>{
  const folder = await fs.realpath(await fs.mkdtemp(join(tmpdir(),'ip20-d-cli-')));
  t.after(()=>fs.rm(folder,{recursive:true,force:true}));
  const root = join(folder,'project');
  await fs.mkdir(root);
  await fs.writeFile(join(root,'harness.yaml'),'schema_version: 1\nsource: {include: ["*.ts"]}\n');
  await fs.writeFile(join(root,'fixture.ts'),'export const item = 1;\n');
  const keys = ['--root',root,'--project-id','ReportFixture','--branch','fixture','--candidate'];
  const draft = {schema_version:1,type:'requirement',id:'REQ-REPORT-FIXTURE',title:'Retain the fixture',
    description:'Preserve the synthetic source fixture in the test scope.',evidence:[],status:'draft',
    acceptance_criteria:['The source fixture remains in the configured scope.']};
  const approved = {...draft,status:'approved'};
  const body = Buffer.from(JSON.stringify({records:[{path:'project-knowledge/global.yaml',record:{
    schema_version:1,type:'project',id:'PRJ-REPORT-FIXTURE',title:'Report fixture',description:'Synthetic CLI preview fixture.',
    evidence:[],scope_summary:'The fixture.ts source file.',
  }},{path:'project-knowledge/requirements/fixture.yaml',record:approved}],
  semanticGraph:{schema_version:1,edges:[]},reviews:[],requirementApprovals:[{draft,decisions:[{
    kind:'approval',previous:requirementFingerprint(draft),proposed:requirementFingerprint(approved),
    reason:'Approved the requirement for this isolated synthetic fixture.',
  }]}]}));
  function invoke(args,input,success=true) {
    const result = spawnSync(process.execPath,[cli,...args,'--json'],{encoding:'utf8',input,timeout:30_000});
    assert.ifError(result.error);
    assert.equal(result.status, success ? 0 : 1, result.stdout + result.stderr);
    assert.equal(result.stderr,'');
    const resultBody = JSON.parse(result.stdout);
    assert.deepEqual(Object.keys(resultBody),['ok','data','warnings','errors']);
    return resultBody;
  }
  const destination = join(folder,'complete.json');
  const ref = invoke(['bootstrap','apply','--preview',...keys,'--report-file',destination],body).data.reportFile;
  const reportBytes = await fs.readFile(destination);
  assert.equal(reportBytes.length,ref.sizeBytes);
  assert.equal(hashBytes(reportBytes),ref.sha256);
  const report = JSON.parse(reportBytes).data;
  assert.equal(report.proposalSha256,hashBytes(body));
  assert.equal(report.candidate.resourcePolicy.journalVersion,2);
  assert.equal(report.candidate.requirementApprovals[0].decisions[0].proposed,requirementFingerprint(approved));
  assert.equal(invoke(['bootstrap','apply','--preview',...keys,'--report-file',destination],body,false).errors[0].code,'REPORT_FILE_UNAVAILABLE');
  assert.deepEqual(await fs.readFile(destination),reportBytes);
  const apply = ['bootstrap','apply',...keys,'--fingerprint',report.approvalFingerprint,'--reason','Approved the isolated synthetic fixture.'];
  assert.equal(invoke(apply,Buffer.concat([body,Buffer.from('\n')]),false).errors[0].code,'APPROVAL_MISMATCH');
  await assert.rejects(fs.stat(join(root,'.harness')),{code:'ENOENT'});
  const applied = invoke(apply,body).data;
  assert.equal(applied.baselineAccepted,true);
  assert.equal(applied.synced,false);
  const candidateRead = ['--root',root,'--candidate'];
  assert.equal(invoke(['graph','validate',...candidateRead]).data.structuralEdges,1);
  for (const command of ['context','impact']) {
    const query = invoke([command,'FILE:fixture.ts',...keys]).data;
    assert.equal(query.seed.id,'FILE:fixture.ts');
    assert.ok(query.nodes.length <= 100);
  }
  const derived = invoke(['index',...keys]).data;
  assert.equal(derived.records,2);
  await assert.rejects(fs.stat(join(root,'.harness','sync-staging')),{code:'ENOENT'});
});

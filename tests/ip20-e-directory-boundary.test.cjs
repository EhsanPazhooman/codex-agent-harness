'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {test} = require('node:test');
const {scanSourceInventory} = require('../dist/source/inventory');
const {loadKnowledgeRepository} = require('../dist/knowledge/repository');
const {serializeYaml} = require('../dist/infrastructure/yaml');
const {OperationBudget} = require('../dist/resources/budget');
const {candidateRecoveryPolicy, resolveLaboratoryPolicy} = require('../dist/resources/policy');
const {withCandidateResources} = require('../dist/resources/transaction-admission');
const {TransactionBudget, TransactionFiles} = require('../dist/sync/transaction-fs');

const scope = {include:['src/**'],exclude:[]};
const upper = '\u{10400}';
const lower = '\u{10428}';

async function fixture(t) {
 const canonical = await fs.realpath(await fs.mkdtemp(join(tmpdir(),'ip20-cache-boundary-')));
 t.after(() => fs.rm(canonical,{recursive:true,force:true}));
 return {canonical};
}

async function distinctFold(t, dir) {
 assert.equal(upper.toLowerCase(),lower);
 await fs.writeFile(join(dir,upper),'',{flag:'wx'});
 try {
  await fs.writeFile(join(dir,lower),'',{flag:'wx'});
 } catch (error) {
  if (error.code !== 'EEXIST') throw error;
  t.skip('filesystem merges the Deseret case variants');
  return false;
 }
 await fs.unlink(join(dir,upper));
 await fs.unlink(join(dir,lower));
 return true;
}

async function holdTimes(t, absolute) {
 const lstat=fs.lstat;
 const big=await lstat(absolute,{bigint:true});
 const regular=await lstat(absolute);
 t.mock.method(fs,'lstat',async (path,options)=>{
  const stat=await lstat(path,options);
  if (path===absolute && stat) {
   if (options?.bigint) {
    stat.mtimeNs=big.mtimeNs;
    stat.ctimeNs=big.ctimeNs;
   } else {
    stat.mtimeMs=regular.mtimeMs;
    stat.ctimeMs=regular.ctimeMs;
   }
  }
  return stat;
 });
}

test('a same-stamp sibling found at the inventory read boundary makes discovery incomplete',async t=>{
 const root=await fixture(t);
 const dir=join(root.canonical,'src');
 await fs.mkdir(dir);
 if (!await distinctFold(t,dir)) return;
 const selected=upper+'.ts', inserted=lower+'.ts';
 await fs.writeFile(join(dir,selected),'export const value = 1;');
 await holdTimes(t,dir);
 const budget=new OperationBudget('analysis.structure',candidateRecoveryPolicy());
 const result=await scanSourceInventory(root,scope,{beforeRead:async identity=>{
  assert.equal(identity,'src/'+selected);
  await fs.writeFile(join(dir,inserted),'export const value = 2;',{flag:'wx'});
 }},budget);
 assert.deepEqual((await fs.readdir(dir)).sort(),[selected,inserted].sort());
 assert.equal(result.complete,false);
 assert.deepEqual(result.issues,[{code:'case_collision',path:'src'}]);
 assert.equal(result.files[0].read_status,'unresolved');
 assert.equal(budget.usage('discovery.hash_bytes').used,0);
 assert.equal(budget.usage('retained.directory_entries').used,0);
});

test('same-stamp cardinality growth is charged when inventory reobserves a parent',async t=>{
 const root=await fixture(t);
 const dir=join(root.canonical,'src');
 await fs.mkdir(dir);
 await fs.writeFile(join(dir,'a.ts'),'export {};');
 await holdTimes(t,dir);
 const policy=resolveLaboratoryPolicy({version:1,profile:'Large',overrides:{'directory.entries':1}});
 const budget=new OperationBudget('analysis.structure',policy);
 await assert.rejects(scanSourceInventory(root,scope,{beforeRead:async()=>{
  await fs.writeFile(join(dir,'b.ts'),'export {};',{flag:'wx'});
 }},budget),error=>error.code==='DIRECTORY_LIMIT' &&
  error.resource.id==='directory.entries' && error.resource.limit===1 && error.resource.observed===2);
 assert.equal(budget.usage('discovery.directory_entries').used,4);
 assert.equal(budget.usage('retained.directory_entries').used,0);
});

for (const mutation of ['collision','addition','same-count replacement']) {
 test('Knowledge finish detects same-stamp '+mutation+' without returning an index',async t=>{
  const root=await fixture(t);
  const repo=join(root.canonical,'project-knowledge');
  const feature=join(repo,'features');
  for (const dir of ['architecture','capabilities','features','requirements','decisions','apis',
   'database/entities','database/tables','database/mappings','database/migrations','database/procedures','graph'])
   await fs.mkdir(join(repo,dir),{recursive:true});
  if (mutation==='collision' && !await distinctFold(t,feature)) return;
  const original=join(feature,upper+'.yaml');
  const target=join(feature,(mutation==='collision'?lower:'another')+'.yaml');
  const policy=candidateRecoveryPolicy();
  const codec={artifact:'knowledge_record',budget:new OperationBudget('artifact.serialize',policy)};
  await fs.writeFile(join(repo,'global.yaml'),serializeYaml({
   schema_version:1,type:'project',id:'PRJ-BOUNDARY',title:'Boundary fixture',description:'Synthetic fixture.',
   scope_summary:'Synthetic scope.',evidence:[]
  },codec));
  await fs.writeFile(original,serializeYaml({
   schema_version:1,type:'feature',id:'FEAT-BOUNDARY',title:'Boundary feature',description:'Synthetic feature.',evidence:[]
  },codec));
  const stableBudget=new OperationBudget('knowledge.load',policy);
  const stable=await withCandidateResources(stableBudget,()=>loadKnowledgeRepository(root));
  assert.equal(stable.status,'loaded',JSON.stringify(stable));
  assert.equal(stable.index.all().length,2);
  await holdTimes(t,feature);
  const budget=new OperationBudget('knowledge.load',policy);
  const result=await withCandidateResources(budget,()=>loadKnowledgeRepository(root,{beforeFinish:async()=>{
   if (mutation==='same-count replacement') await fs.rename(original,target);
   else await fs.copyFile(original,target);
  }}));
  assert.deepEqual(result,mutation==='collision'?{status:'invalid',code:'case_collision'}:
   {status:'inaccessible',code:'directory_changed'});
  assert.equal(budget.usage('retained.directory_entries').used,0);
  t.diagnostic(JSON.stringify({mutation,stableEntries:stableBudget.usage('knowledge.directory_entries').used,
   mutationEntries:budget.usage('knowledge.directory_entries').used}));
 });
}

test('transaction namespace verification relists a same-stamp managed directory',async t=>{
 const root=await fixture(t);
 const dir=join(root.canonical,'project-knowledge');
 await fs.mkdir(dir);
 if (!await distinctFold(t,dir)) return;
 const selected=upper+'.yaml', inserted=lower+'.yaml';
 await fs.writeFile(join(dir,selected),'original');
 const budget=new OperationBudget('transaction.io',candidateRecoveryPolicy());
 const files=new TransactionFiles(root,new TransactionBudget(budget));
 files.enableV2();
 await holdTimes(t,dir);
 await files.directory('');
 await files.directory('project-knowledge');
 assert.deepEqual([...files.names('project-knowledge').values()],[selected]);
 const before=budget.usage('work.transaction_visits').used;
 await fs.writeFile(join(dir,inserted),'inserted',{flag:'wx'});
 await assert.rejects(files.verify(),{code:'RECOVERY_REQUIRED'});
 assert.equal(budget.usage('work.transaction_visits').used-before,3);
 assert.deepEqual((await fs.readdir(dir)).sort(),[selected,inserted].sort());
});

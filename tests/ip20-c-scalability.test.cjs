const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {resolveProjectRoot,resolveRelative,DirectoryObservationIndex}=require('../dist/infrastructure/paths');
const {scanSourceInventory}=require('../dist/source/inventory');
const {OperationBudget}=require('../dist/resources/budget');
const crypto=require('node:crypto');
const {candidateRecoveryPolicy,resourceRegistry,resolveEffectivePolicy}=require('../dist/resources/policy');
const scope={include:['**'],exclude:[]};
test('analyzer ceilings have explicit central Legacy admission values',()=>{
 const policy=resolveEffectivePolicy();
 for(const [id,value] of [['analysis.files',500],['analysis.source_bytes',16*1024*1024],['analysis.ast_nodes',250000],['analysis.symbols',1000],['analysis.occurrences',2000],['analysis.import_edges',1000],['analysis.result_bytes',1024*1024]]){
  assert.equal(resourceRegistry[id].legacy,value,id); assert.equal(policy.limits[id],value,id);
 }
 assert.equal(resourceRegistry['analysis.sfc_characters'].unit,'characters');
});
async function fixture(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'ip20-c-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));return root;}

function holdDirectoryTimes(t, absolute, original) {
 const lstat=fs.lstat;
 t.mock.method(fs,'lstat',async (name,...args)=>{
  const stat=await lstat(name,...args);
  if(name===absolute && args[0]?.bigint) {
   stat.mtimeNs=original.mtimeNs;
   stat.ctimeNs=original.ctimeNs;
  }
  return stat;
 });
}

test('directory observations are reused only while identity and change stamps match',async t=>{
 const dir=await fixture(t); await fs.mkdir(path.join(dir,'pkg')); await fs.writeFile(path.join(dir,'pkg','a.ts'),'a');
 const root=await resolveProjectRoot(dir),index=new DirectoryObservationIndex();
 const stat=await fs.lstat(path.join(dir,'pkg'),{bigint:true}); index.remember('pkg',stat,await fs.readdir(path.join(dir,'pkg')));
 assert.equal(await resolveRelative(root,'pkg/a.ts',false,Infinity,undefined,index),path.join(root.canonical,'pkg','a.ts'));
 await fs.writeFile(path.join(dir,'pkg','b.ts'),'B');
 assert.equal(await resolveRelative(root,'pkg/b.ts',false,Infinity,undefined,index),path.join(root.canonical,'pkg','b.ts'));
});

test('finite directory admission is enforced even when a cached observation exists',async t=>{
 const dir=await fixture(t); await fs.mkdir(path.join(dir,'pkg'));
 await fs.writeFile(path.join(dir,'pkg','a.ts'),'a'); await fs.writeFile(path.join(dir,'pkg','b.ts'),'b');
 const root=await resolveProjectRoot(dir),index=new DirectoryObservationIndex();
 index.remember('pkg',await fs.lstat(path.join(dir,'pkg'),{bigint:true}),await fs.readdir(path.join(dir,'pkg')));
 for(const cached of [undefined,index]){
  let charged=0;
  await assert.rejects(resolveRelative(root,'pkg/a.ts',false,1,()=>charged++,cached),{code:'DIRECTORY_LIMIT'});
  assert.equal(charged,3,'root enumeration plus both child entries are charged through the refusal');
 }
});

test('unbounded cached lookups reuse observations without hiding newly introduced names',async t=>{
 const dir=await fixture(t); await fs.mkdir(path.join(dir,'pkg')); await fs.writeFile(path.join(dir,'pkg','a.ts'),'a');
 const root=await resolveProjectRoot(dir),index=new DirectoryObservationIndex();
 const pkg=path.join(root.canonical,'pkg');
 const before=await fs.lstat(pkg,{bigint:true});
 index.remember('',await fs.lstat(root.canonical,{bigint:true}),['pkg']);
 index.remember('pkg',before,['a.ts']);
 holdDirectoryTimes(t,pkg,before);
 await fs.writeFile(path.join(pkg,'b.ts'),'b');
 assert.deepEqual((await fs.readdir(pkg)).sort(),['a.ts','b.ts']);
 const readdir=t.mock.method(fs,'readdir');
 assert.equal(await resolveRelative(root,'pkg/b.ts',false,Infinity,undefined,index),path.join(pkg,'b.ts'));
 assert.equal(readdir.mock.callCount(),1);
 assert.equal(await resolveRelative(root,'pkg/a.ts',false,Infinity,undefined,index),path.join(pkg,'a.ts'));
 assert.equal(await resolveRelative(root,'pkg/b.ts',false,Infinity,undefined,index),path.join(pkg,'b.ts'));
 assert.equal(readdir.mock.callCount(),1,'warm exact hits still reuse the listing');
 const candidate=await resolveRelative(root,'pkg/c.ts',true,Infinity,undefined,index);
 assert.equal(candidate,path.join(pkg,'c.ts'));
 assert.equal(readdir.mock.callCount(),2,'a cached miss must recheck absence before returning a missing leaf');
});

test('same-stamp candidate refresh charges real entries and keeps finite admission',async t=>{
 const dir=await fixture(t);
 const root=await resolveProjectRoot(dir);
 const pkg=path.join(root.canonical,'pkg');
 await fs.mkdir(pkg);
 await fs.writeFile(path.join(pkg,'a.ts'),'a');
 const before=await fs.lstat(pkg,{bigint:true});
 const budget=new OperationBudget('analysis.structure',candidateRecoveryPolicy());
 const index=new DirectoryObservationIndex({budget,phase:'analysis'});
 index.remember('',await fs.lstat(root.canonical,{bigint:true}),['pkg']);
 index.remember('pkg',before,['a.ts']);
 holdDirectoryTimes(t,pkg,before);
 await fs.writeFile(path.join(pkg,'b.ts'),'b');
 await assert.rejects(resolveRelative(root,'pkg/b.ts',false,1,undefined,index),{code:'DIRECTORY_LIMIT'});
 assert.equal(budget.usage('analysis.directory_entries').used,2);
 assert.equal(budget.usage('work.directory_lookups').used,2);
 assert.equal(budget.usage('retained.directory_entries').used,1);
 assert.equal(await resolveRelative(root,'pkg/b.ts',false,2,undefined,index),path.join(pkg,'b.ts'));
 assert.equal(await resolveRelative(root,'pkg/a.ts',false,2,undefined,index),path.join(pkg,'a.ts'));
 assert.equal(budget.usage('analysis.directory_entries').used,4);
 assert.equal(budget.usage('work.directory_lookups').used,6);
 assert.equal(budget.usage('retained.directory_entries').used,3);
 index.clear();
 assert.equal(budget.usage('retained.directory_entries').used,0);
});

test('same-stamp case-only rename resolves the new spelling and refuses the old one',async t=>{
 const dir=await fixture(t);
 const root=await resolveProjectRoot(dir);
 const pkg=path.join(root.canonical,'pkg');
 await fs.mkdir(pkg);
 const old=path.join(pkg,'a.ts'), renamed=path.join(pkg,'A.ts');
 await fs.writeFile(old,'a');
 const before=await fs.lstat(pkg,{bigint:true});
 const index=new DirectoryObservationIndex();
 index.remember('pkg',before,['a.ts']);
 holdDirectoryTimes(t,pkg,before);
 await fs.rename(old,path.join(pkg,'temporary.ts'));
 await fs.rename(path.join(pkg,'temporary.ts'),renamed);
 const oldStillResolves=await fs.realpath(old).then(()=>true,error=>{
  if(error.code!=='ENOENT') throw error;
  return false;
 });
 await assert.rejects(resolveRelative(root,'pkg/a.ts',false,Infinity,undefined,index),
  {code:oldStillResolves?'PATH_CASE_MISMATCH':'FILE_READ_FAILURE'});
 assert.equal(await resolveRelative(root,'pkg/A.ts',false,Infinity,undefined,index),renamed);
 await assert.rejects(resolveRelative(root,'pkg/a.ts',false,Infinity,undefined,index),{code:'PATH_CASE_MISMATCH'});
});

test('directory replacement invalidates an operation-scoped listing',async t=>{
 const dir=await fixture(t); await fs.mkdir(path.join(dir,'pkg')); await fs.writeFile(path.join(dir,'pkg','old.ts'),'x');
 const root=await resolveProjectRoot(dir),index=new DirectoryObservationIndex();
 index.remember('pkg',await fs.lstat(path.join(dir,'pkg'),{bigint:true}),await fs.readdir(path.join(dir,'pkg')));
 await fs.rename(path.join(dir,'pkg'),path.join(dir,'retired')); await fs.mkdir(path.join(dir,'pkg')); await fs.writeFile(path.join(dir,'pkg','new.ts'),'x');
 assert.equal(await resolveRelative(root,'pkg/new.ts',false,Infinity,undefined,index),path.join(root.canonical,'pkg','new.ts'));
 await assert.rejects(resolveRelative(root,'pkg/old.ts',false,Infinity,undefined,index),{code:'FILE_NOT_FOUND'});
});

test('new case collisions invalidate cached directory observations where supported',async t=>{
 const dir=await fixture(t); await fs.mkdir(path.join(dir,'pkg')); await fs.writeFile(path.join(dir,'pkg','Foo.ts'),'a');
 const root=await resolveProjectRoot(dir),index=new DirectoryObservationIndex();
 index.remember('pkg',await fs.lstat(path.join(dir,'pkg'),{bigint:true}),['Foo.ts']);
 try {await fs.writeFile(path.join(dir,'pkg','foo.ts'),'b');} catch(e) {if(['EEXIST','EPERM','EINVAL'].includes(e.code)){t.skip('filesystem does not permit case-only names');return;}throw e;}
 const names=await fs.readdir(path.join(dir,'pkg')); if(names.length!==2){t.skip('filesystem does not preserve case-only names');return;}
 await assert.rejects(resolveRelative(root,'pkg/Foo.ts',false,Infinity,undefined,index),{code:'PATH_CASE_COLLISION'});
});

test('inventory remains deterministic while large-directory collision work is linear',async t=>{
 const dir=await fixture(t); await fs.mkdir(path.join(dir,'dense'));
 for(let i=0;i<1200;i++) await fs.writeFile(path.join(dir,'dense',`f${String(i).padStart(4,'0')}.ts`),`export const n${i}=${i};`);
 const root=await resolveProjectRoot(dir); const first=await scanSourceInventory(root,scope),second=await scanSourceInventory(root,scope);
 assert.equal(first.complete,true); assert.equal(first.files.length,1200); assert.deepEqual(second,first);
});

test('incremental source hashing preserves raw-byte SHA-256 across a split UTF-8 code point',async t=>{
 const dir=await fixture(t); await fs.mkdir(path.join(dir,'src'));
 const bytes=Buffer.from('a'.repeat(65535)+'💩'+'z'.repeat(100)); await fs.writeFile(path.join(dir,'src','split.ts'),bytes);
 const inventory=await scanSourceInventory(await resolveProjectRoot(dir),scope);
 assert.equal(inventory.files[0].size_bytes,bytes.length);
 assert.equal(inventory.files[0].hash,'sha256:'+crypto.createHash('sha256').update(bytes).digest('hex'));
});

test('laboratory analysis admits 501 eligible files and preserves global dependency and graph ownership', async t => {
 const dir = await fixture(t);
 await fs.mkdir(path.join(dir,'first'));
 await fs.mkdir(path.join(dir,'last'));
 for (let i=0;i<500;i++) {
  await fs.writeFile(path.join(dir,'first',`unit-${i}.ts`),`export const n${i}=1;`);
 }
 await fs.writeFile(path.join(dir,'last','view.vue'),"<script setup lang='ts'>import { n499 } from '../first/unit-499'; const value=n499;</script>");
 const root = await resolveProjectRoot(dir);
 const {analyzeLaboratoryProject, analyzeProjectStructure} = require('../dist/analyzers');
 const {resolveLaboratoryPolicy} = require('../dist/resources/policy');
 const {serializePublishedYaml} = require('../dist/infrastructure/yaml');
 const makePolicy = overrides => resolveLaboratoryPolicy({version:1,profile:'Large',overrides:{
  'analysis.files':501,'graph.observations':1503,'storage.structural_graph.structured_nodes':20_000,...overrides
 }});
 const admitted = await analyzeLaboratoryProject(root,scope,makePolicy({}));
 assert.equal(admitted.analysis.counts.parses,501);
 assert.equal(admitted.graph.nodes.all().length,1002);
 assert.equal(admitted.graph.index.edge('FILE:last/view.vue','IMPORTS','FILE:first/unit-499.ts').origins[0],'structural_analysis');
 assert.equal(admitted.budget.usage('analysis.files').used,501);
 assert.equal(admitted.budget.usage('graph.nodes').used,3006);
 assert.equal(admitted.budget.usage('analysis.source_bytes').used,admitted.analysis.counts.bytes);
 assert.equal(admitted.budget.usage('discovery.rows').used,501);
 assert.throws(()=>serializePublishedYaml(admitted.inventory,'inventory',admitted.budget.child('artifact.publish')),{code:'NOT_PERSISTABLE'});
 await assert.rejects(analyzeProjectStructure(root,admitted.inventory),{code:'ANALYZER_LIMIT'});
 for (const [id,limit] of [['analysis.files',500],['graph.nodes',3005]]) {
  const policy = makePolicy({[id]:limit});
  await assert.rejects(analyzeLaboratoryProject(root,scope,policy),error => {
   assert.equal(error.resource.id,id);
   assert.equal(error.resource.limit,limit);
   assert.equal(error.resource.observed,limit+1);
   assert.equal(error.resource.policyIdentity,policy.identity);
   assert.equal(error.resource.mutationState,'none');
   return true;
  });
 }
});

test('laboratory recognition charges calls cumulatively across TypeScript and Vue blocks', async t => {
 const dir = await fixture(t);
 await fs.writeFile(path.join(dir,'a.ts'),"import {test} from 'node:test'; test('one',()=>{});");
 await fs.writeFile(path.join(dir,'b.vue'),"<script setup lang='ts'>import {test} from 'node:test'; test('two',()=>{});</script>");
 const root = await resolveProjectRoot(dir);
 const {analyzeLaboratoryProject} = require('../dist/analyzers');
 const {resolveLaboratoryPolicy} = require('../dist/resources/policy');
 const policy = calls => resolveLaboratoryPolicy({version:1,profile:'Large',overrides:{'analysis.test_calls':calls}});
 const accepted = await analyzeLaboratoryProject(root,scope,policy(2));
 assert.equal(accepted.analysis.capability_counts.recognized_tests,2);
 assert.equal(accepted.budget.usage('analysis.test_calls').used,2);
 assert.equal(accepted.budget.usage('analysis.test_bindings').used,2);
 assert.equal(accepted.budget.usage('analysis.result_bytes').used > Buffer.byteLength(JSON.stringify(accepted.analysis)),true);
 await assert.rejects(analyzeLaboratoryProject(root,scope,policy(1)), error => {
  assert.deepEqual([error.resource.id,error.resource.limit,error.resource.observed],['analysis.test_calls',1,2]);
  return true;
 });
});

test('laboratory parent walk refuses a replaced ancestor before parsing', async t => {
 const dir = await fixture(t);
 const parent = path.join(dir,'pkg');
 await fs.mkdir(path.join(parent,'nested'),{recursive:true});
 const source = path.join(parent,'nested','entry.ts');
 await fs.writeFile(source,'export const original=1;');
 const root = await resolveProjectRoot(dir);
 const parser = require('../dist/analyzers/typescript');
 const {analyzeLaboratoryProject} = require('../dist/analyzers');
 const {resolveLaboratoryPolicy} = require('../dist/resources/policy');
 const policy = resolveLaboratoryPolicy({version:1,profile:'Large',overrides:{}});
 const originalOpen = fs.open;
 const originalParse = parser.parseStructure;
 let sourceOpens = 0;
 let parses = 0;
 parser.parseStructure = (...args) => { parses++; return originalParse(...args); };
 fs.open = async (filename,...args) => {
  if (path.basename(String(filename)) === 'entry.ts' && ++sourceOpens === 2) {
   await fs.rename(parent,path.join(dir,'retired'));
   await fs.mkdir(path.dirname(source),{recursive:true});
   await fs.writeFile(source,'export const replacement=1;');
  }
  return originalOpen(filename,...args);
 };
 try {
  await assert.rejects(analyzeLaboratoryProject(root,scope,policy),{code:'INVALID_PROJECT_ROOT'});
  assert.equal(sourceOpens,2);
  assert.equal(parses,0);
 } finally {
  fs.open = originalOpen;
  parser.parseStructure = originalParse;
 }
});

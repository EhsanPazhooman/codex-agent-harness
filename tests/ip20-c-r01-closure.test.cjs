'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {DirectoryObservationIndex, normalizeRelative, resolveProjectRoot, resolveRelative} = require('../dist/infrastructure/paths');
const {OperationBudget} = require('../dist/resources/budget');
const {resolveEffectivePolicy, resolveLaboratoryPolicy} = require('../dist/resources/policy');
const {scanSourceInventory} = require('../dist/source/inventory');

const scope = {include:['**'],exclude:[]};
const budgetFor = overrides => new OperationBudget('analysis.structure',
 resolveLaboratoryPolicy({version:1,profile:'Large',overrides}));
const refusal = (id,limit,observed) => error => {
 assert.equal(error.code,'DIRECTORY_LIMIT');
 assert.deepEqual([error.resource.id,error.resource.limit,error.resource.observed,error.resource.mutationState],
  [id,limit,observed,'none']);
 return true;
};
async function fixture(t) {
 const directory = await fs.mkdtemp(path.join(os.tmpdir(),'ip20-closure-'));
 t.after(()=>fs.rm(directory,{recursive:true,force:true}));
 const root = await resolveProjectRoot(directory);
 await fs.mkdir(path.join(root.canonical,'pkg'));
 await fs.writeFile(path.join(root.canonical,'pkg','a.ts'),'export const a=1;');
 await fs.writeFile(path.join(root.canonical,'pkg','b.ts'),"import {a} from './a'; export const b=a;");
 return root;
}
async function remember(index,root,identity) {
 const absolute = path.join(root.canonical,identity);
 index.remember(identity,await fs.lstat(absolute,{bigint:true}),await fs.readdir(absolute));
}

test('finite Legacy callback totals match with both directories pre-cached', async t => {
 const root = await fixture(t);
 const cache = new DirectoryObservationIndex();
 await remember(cache,root,'');
 await remember(cache,root,'pkg');
 for (const index of [undefined,cache]) {
  for (const limit of [1,2]) {
   let charged = 0;
   const lookup = resolveRelative(root,'pkg/a.ts',false,limit,()=>charged++,index);
   if (limit === 1) await assert.rejects(lookup,{code:'DIRECTORY_LIMIT'});
   else assert.equal(await lookup,path.join(root.canonical,'pkg','a.ts'));
   assert.equal(charged,3);
  }
 }
 assert.equal(resolveEffectivePolicy().identity,'sha256:666c7258c76b7806e575e6a6cde592811447ff4597ac370dce7296c7680753da');
});

test('laboratory cold and warm paths distinguish cardinality, enumerations, lookups and retention', async t => {
 const root = await fixture(t);
 const budget = budgetFor({'directory.entries':2,'discovery.directory_entries':3,
  'work.directory_lookups':6,'retained.directory_listings':2,
  'retained.directory_entries':3,'retained.directory_name_bytes':25});
 const cache = new DirectoryObservationIndex({budget:budget.child('analysis.structure'),phase:'discovery'});
 let physical = 0;
 const lookup = limit => resolveRelative(root,'pkg/a.ts',false,limit,()=>physical++,cache);
 await lookup(2);
 assert.equal(physical,3);
 await lookup(2);
 await assert.rejects(lookup(1),{code:'DIRECTORY_LIMIT'});
 assert.equal(physical,3);
 assert.equal(budget.usage('discovery.directory_entries').used,3);
 assert.equal(budget.usage('work.directory_lookups').used,6);
 assert.equal(budget.usage('retained.directory_name_bytes').used,25);
 await assert.rejects(lookup(2),refusal('work.directory_lookups',6,7));
 cache.clear();
 assert.deepEqual(budget.usage('retained.directory_entries'),{used:0,peak:3});
 assert.deepEqual(budget.usage('retained.directory_listings'),{used:0,peak:2});
 assert.deepEqual(budget.usage('retained.directory_name_bytes'),{used:0,peak:25});
});

test('a stale observation releases retention and rechecks the physical cardinality boundary', async t => {
 const root = await fixture(t);
 const budget = budgetFor({'directory.entries':2,'discovery.directory_entries':6});
 const cache = new DirectoryObservationIndex({budget,phase:'discovery'});
 await resolveRelative(root,'pkg/a.ts',false,Infinity,undefined,cache);
 await fs.writeFile(path.join(root.canonical,'pkg','c.ts'),'export {};');
 await assert.rejects(resolveRelative(root,'pkg/c.ts',false,Infinity,undefined,cache),
  refusal('directory.entries',2,3));
 assert.equal(budget.usage('discovery.directory_entries').used,6);
 assert.deepEqual(budget.usage('retained.directory_entries'),{used:1,peak:3});
 cache.clear();
});

test('a failed cache reservation releases the partially reserved resources', async t => {
 const root = await fixture(t);
 for (const [id,limit,observed] of [
  ['retained.directory_listings',1,2], ['retained.directory_entries',2,3], ['retained.directory_name_bytes',24,25],
 ]) {
  const budget = budgetFor({[id]:limit});
  const cache = new DirectoryObservationIndex({budget,phase:'analysis'});
  await assert.rejects(resolveRelative(root,'pkg/b.ts',false,Infinity,undefined,cache),refusal(id,limit,observed));
  assert.equal(budget.usage('analysis.directory_entries').used,3);
  assert.equal(budget.usage('retained.directory_listings').used,1);
  assert.equal(budget.usage('retained.directory_entries').used,1);
  assert.equal(budget.usage('retained.directory_name_bytes').used,6);
  cache.clear();
 }
});

test('inventory re-enumerations during hashing and absence proof charge the discovery ledger', async t => {
 const root = await fixture(t);
 for (const limit of [3,4]) {
  const budget = budgetFor({'discovery.directory_entries':limit});
  await assert.rejects(scanSourceInventory(root,scope,{beforeRead:async identity=>{
   if (limit === 4) await fs.unlink(path.join(root.canonical,identity));
  }},budget),refusal('discovery.directory_entries',limit,limit+1));
  assert.equal(budget.usage('retained.directory_listings').used,0);
  assert.equal(budget.usage('retained.directory_entries').used,0);
  assert.equal(budget.usage('retained.directory_name_bytes').used,0);
 }
});

test('integrated discovery and analysis share the lookup cap and release both caches', async t => {
 const root = await fixture(t);
 const {analyzeLaboratoryProject} = require('../dist/analyzers');
 const {serializePublishedYaml} = require('../dist/infrastructure/yaml');
 const {policy} = budgetFor({});
 const admitted = await analyzeLaboratoryProject(root,scope,policy);
 assert.equal(admitted.budget.usage('discovery.directory_entries').used,3);
 assert.equal(admitted.budget.usage('analysis.directory_entries').used,3);
 assert.equal(admitted.budget.usage('retained.directory_entries').used,0);
 assert.equal(admitted.budget.usage('retained.directory_entries').peak,3);
 assert.equal(admitted.graph.nodes.all().length,4);
 assert.equal(admitted.graph.graph.edges().length,3);
 assert.deepEqual(admitted.graph.index.edge('FILE:pkg/b.ts','IMPORTS','FILE:pkg/a.ts').origins,['structural_analysis']);
 const lookups = admitted.budget.usage('work.directory_lookups').used;
 const tight = budgetFor({'work.directory_lookups':lookups-1}).policy;
 await assert.rejects(analyzeLaboratoryProject(root,scope,tight),error=>{
  assert.equal(error.code,'ANALYZER_LIMIT');
  assert.deepEqual([error.resource.id,error.resource.limit,error.resource.observed,error.resource.policyIdentity],
   ['work.directory_lookups',lookups-1,lookups,tight.identity]);
  return true;
 });
 assert.throws(()=>serializePublishedYaml(admitted.inventory,'inventory',admitted.budget.child('artifact.publish')),{code:'NOT_PERSISTABLE'});
});

test('portable components reject superscript COM and LPT devices and accept valid Unicode', async t => {
 for (const prefix of ['COM','lpt']) {
  for (const digit of ['\u00b9','\u00b2','\u00b3']) {
   assert.throws(()=>normalizeRelative(`src/${prefix}${digit}.txt`),{code:'UNSAFE_RELATIVE_PATH'});
  }
 }
 const root = await fixture(t);
 const identities = ['pkg/COM\u00c2.txt','pkg/lpt\u00c2.txt','pkg/COM\u2074.txt','pkg/\u0130ran-\u0645\u0642\u062f\u0627\u0631-\u{1f4a1}.ts'];
 for (const identity of identities) {
  assert.equal(normalizeRelative(identity),identity);
  await fs.writeFile(path.join(root.canonical,identity),'export {};');
  assert.equal(await resolveRelative(root,identity),path.join(root.canonical,identity));
 }
 const result = await scanSourceInventory(root,scope,{},budgetFor({}));
 assert.equal(result.complete,true);
 for (const identity of identities) assert.ok(result.files.some(file=>file.path===identity));
});

test('laboratory raw invalid names count toward cardinality and surface as discovery issues', async t => {
 if (process.platform === 'win32') {
  t.skip('Windows does not support raw invalid-byte names');
  return;
 }
 const root = await fixture(t);
 const invalid = Buffer.concat([Buffer.from(root.canonical + '/pkg/invalid-'),Buffer.from([0xff]),Buffer.from('.ts')]);
 try {
  await fs.writeFile(invalid,'export {};');
 } catch (error) {
  if (error.code !== 'EILSEQ') throw error;
  t.skip('filesystem rejects invalid UTF-8 filename bytes: EILSEQ');
  return;
 }
 const budget = budgetFor({'directory.entries':3});
 const result = await scanSourceInventory(root,scope,{},budget);
 assert.equal(result.complete,false);
 assert.equal(result.exclusions.unsafe,1);
 assert.deepEqual(result.issues,[{code:'unsafe_path',path:'pkg'}]);
 assert.equal(result.files.length,2);
 assert.equal(budget.usage('discovery.directory_entries').used,4);
 await assert.rejects(scanSourceInventory(root,scope,{},budgetFor({'directory.entries':2})),
  refusal('directory.entries',2,3));
});

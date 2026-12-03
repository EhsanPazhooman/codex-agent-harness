const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {scanSourceInventory}=require('../dist/source/inventory');const {resolveProjectRoot}=require('../dist/infrastructure/paths');
const {buildNodeIndex}=require('../dist/graph/nodes');const {validateGraphReferences}=require('../dist/graph/validation');const {mergeGraphDocuments}=require('../dist/graph/merge');const {createGraphIndex}=require('../dist/graph/index');
const {createQueryContext}=require('../dist/context');const {contextCatalogEntry,contextSummary}=require('../dist/context/owned');const {calculateSourceCoverage}=require('../dist/source/coverage');const {makeIdentity}=require('../dist/contracts/identities');
const pc={project_id:'example',branch:'main'};
function graph(inv,records=[],obs=[]){const nodes=buildNodeIndex(records,inv,obs);const doc={schema_version:1,edges:[]};const a=validateGraphReferences(doc,'structural_analysis',nodes).graph,b=validateGraphReferences(doc,'semantic_review',nodes).graph;return {nodes,index:createGraphIndex(nodes,mergeGraphDocuments(a,b))};}
async function fixture(t){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip10a2-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));await fs.writeFile(path.join(dir,'a.ts'),'export const x=1;');const inv=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]});return inv;}
test('A2 genuine ownership rejects substitutes without traps and produces frozen opaque snapshots',async t=>{
 const inv=await fixture(t),g=graph(inv),ctx=createQueryContext(g.index,pc,null);assert.deepEqual(Object.keys(ctx),[]);assert.ok(Object.isFrozen(ctx));
 let calls=0;const p=new Proxy(g.index,{get(){calls++;throw Error('trap')},getPrototypeOf(){calls++;throw Error('trap')}});const revoked=Proxy.revocable(g.index,{});revoked.revoke();
 for(const x of [{},{...g.index},g.nodes,JSON.parse(JSON.stringify(g.index)),p,revoked.proxy])assert.throws(()=>createQueryContext(x,pc,null),{code:'INVALID_CONTRACT'});assert.equal(calls,0);
 for(const x of [{},{...ctx},new Proxy(ctx,{get(){calls++;throw Error('trap')}})])assert.throws(()=>contextSummary(x),{code:'INVALID_CONTRACT'});assert.equal(calls,0);
 const previous=contextCatalogEntry(ctx,0);inv.files.length=0;const publicNodes=g.nodes.all();publicNodes.length=0;const detached=contextSummary(ctx);detached.coverage.metrics.hashing.numerator=999;assert.deepEqual(contextCatalogEntry(ctx,0),previous);assert.notEqual(contextSummary(ctx).coverage.metrics.hashing.numerator,999);
});
test('A2 catalog projects genuine observations and actual knowledge only',async t=>{
 const inv=await fixture(t),hash=inv.files[0].hash;const rec={schema_version:1,id:'REQ-ONE',type:'requirement',title:'Title',description:'Description',status:'draft',acceptance_criteria:['hidden'],evidence:[]};const records=[{path:'project-knowledge/requirements/a.yaml',record:rec}];const obs=[{kind:'symbol',id:makeIdentity('symbol','a.ts','setup.work'),source_hash:hash},{kind:'test',id:makeIdentity('test','a.ts'),source_hash:hash}];const g=graph(inv,records,obs),ctx=createQueryContext(g.index,pc,null);
 const entries=[];for(let i=0;;i++){const e=contextCatalogEntry(ctx,i);if(!e)break;entries.push(e)}assert.deepEqual(entries.map(e=>e.id),['FILE:a.ts','REQ-ONE','SYM:a.ts#setup.work','TEST:a.ts']);assert.equal(entries[1].lifecycle,'draft');assert.equal(entries[2].detail,'setup.work');assert.equal(entries[3].detail,undefined);assert.ok(!JSON.stringify(entries).includes('hidden'));rec.title='changed';obs[0].id='changed';entries[1].title='mutated';assert.equal(contextCatalogEntry(ctx,1).title,'Title');
});
test('A2 coverage uses owning inventory and baseline semantics',async t=>{
 const inv=await fixture(t),g=graph(inv),base={schema_version:1,scope:inv.scope,scope_fingerprint:inv.scope_fingerprint,project_context:pc,files:inv.files.map(f=>({path:f.path,hash:f.hash,review_levels:['structural']}))};
 for(const [context,baseline] of [[pc,null],[pc,base],[{project_id:'other',branch:'main'},base],[{...pc,git_commit:'a'.repeat(40)},base]]){const expected=calculateSourceCoverage(inv,context,baseline),actual=contextSummary(createQueryContext(g.index,context,baseline)).coverage;assert.deepEqual(actual,{baseline_state:expected.baseline_state,discovery_complete:expected.discovery_complete,metrics:structuredClone(expected.metrics)});}
 const c=createQueryContext(g.index,pc,base);base.files[0].review_levels.length=0;assert.equal(contextSummary(c).coverage.metrics.structural.numerator,1);
});
test('A2 preflight rejects hostile and invalid input before validators',async t=>{
 const inv=await fixture(t),g=graph(inv);let calls=0;const x={};Object.defineProperty(x,'project_id',{enumerable:true,get(){calls++;throw Error('hook')}});for(const v of [undefined,null,x,new Proxy({},{ownKeys(){calls++;throw Error('trap')}})])assert.throws(()=>createQueryContext(g.index,v,null));assert.equal(calls,0);assert.throws(()=>createQueryContext(g.index,pc,undefined),{code:'INVALID_CONTRACT'});assert.throws(()=>createQueryContext(g.index,pc,{schema_version:2}),{code:'UNSUPPORTED_SCHEMA_VERSION'});
});

test('A2 all twelve owned Knowledge types retain only approved fields in code-unit order',async t=>{
 const {parseYaml}=require('../dist/infrastructure/yaml'),sync=require('node:fs');const dirs={project:'global.yaml',architecture:'architecture/a.yaml',capability:'capabilities/a.yaml',feature:'features/a.yaml',requirement:'requirements/a.yaml',decision:'decisions/a.yaml',api:'apis/a.yaml',entity:'database/entities/a.yaml',database_table:'database/tables/a.yaml',database_mapping:'database/mappings/a.yaml',migration:'database/migrations/a.yaml',procedure:'database/procedures/a.yaml'};
 const records=Object.entries(dirs).map(([type,p])=>({path:'project-knowledge/'+p,record:parseYaml(sync.readFileSync('tests/fixtures/valid/'+type+'.yaml','utf8'))}));const inv=await fixture(t);const g=graph(inv,records);const c=createQueryContext(g.index,pc,null),ids=[];
 for(let i=0;;i++){const e=contextCatalogEntry(c,i);if(!e)break;ids.push(e.id);if(e.kind!=='requirement')assert.equal('lifecycle' in e,false);assert.ok(Object.keys(e).every(k=>['id','kind','title','description','lifecycle','path','detail'].includes(k)));}
 assert.equal(contextSummary(c).counts.knowledge,12);assert.deepEqual(ids,[...ids].sort());
});
test('A2 coverage uses scope mismatch incomplete discovery and old inventory snapshots',async t=>{
 const inv=await fixture(t),context={project_id:'example',branch:'main'},base={schema_version:1,scope:inv.scope,scope_fingerprint:inv.scope_fingerprint,project_context:context,files:inv.files.map(f=>({path:f.path,hash:f.hash,review_levels:['semantic','structural']}))};const g=graph(inv),old=createQueryContext(g.index,context,base);
 const incomplete=structuredClone(inv);incomplete.complete=false;incomplete.issues=[{code:'directory_failure'}];incomplete.files[0].hash='sha256:'+'1'.repeat(64);const newer=createQueryContext(graph(incomplete).index,context,base);assert.equal(contextSummary(newer).coverage.metrics.structural.numerator,0);assert.equal(contextSummary(newer).coverage.metrics.hashing.denominator,null);assert.equal(contextSummary(old).coverage.metrics.structural.numerator,1);
 const other=structuredClone(base);const {canonicalSourceScope,sourceScopeFingerprint}=require('../dist/source/scope-identity');other.scope=canonicalSourceScope({include:['a.ts'],exclude:[]});other.scope_fingerprint=sourceScopeFingerprint(other.scope);assert.equal(contextSummary(createQueryContext(g.index,context,other)).coverage.baseline_state,'scope_mismatch');assert.equal(contextSummary(createQueryContext(g.index,{...context,branch:null},base)).coverage.baseline_state,'context_mismatch');
});

test('A2 actual coverage and owned inventory are each acquired once with preflight before validators',async t=>{
 const inv=await fixture(t),g=graph(inv),nodesModule=require('../dist/graph/nodes'),coverageModule=require('../dist/source/coverage'),snapshotModule=require('../dist/source/snapshot');let inventories=0,all=0,coverages=0,validators=0;
 const oi=nodesModule.ownedInventory,ok=nodesModule.ownedKnowledge,oc=coverageModule.calculateSourceCoverage,ov=snapshotModule.validateProjectContext;
 nodesModule.ownedInventory=(...a)=>{inventories++;return oi(...a)};nodesModule.ownedKnowledge=(...a)=>{const k=ok(...a);return {all(){all++;return k.all()}}};coverageModule.calculateSourceCoverage=(...a)=>{coverages++;return oc(...a)};snapshotModule.validateProjectContext=(...a)=>{validators++;return ov(...a)};
 try {const c=createQueryContext(g.index,pc,null);assert.ok(c);assert.equal(inventories,1);assert.equal(all,1);assert.equal(coverages,1);assert.ok(validators>=1);const before=validators;assert.throws(()=>createQueryContext(g.index,{project_id:'x'.repeat(1048577),branch:'main'},null),{code:'CONTEXT_LIMIT'});assert.equal(validators,before);assert.equal(coverages,1);} finally {nodesModule.ownedInventory=oi;nodesModule.ownedKnowledge=ok;coverageModule.calculateSourceCoverage=oc;snapshotModule.validateProjectContext=ov;}
});
test('A2 context creation does not access target filesystem after schema initialization',async t=>{
 const inv=await fixture(t),g=graph(inv);calculateSourceCoverage(inv,pc,null);const sync=require('node:fs');let reads=0;const old=sync.readFileSync;sync.readFileSync=function(...args){reads++;throw Error('unexpected read')};
 try {createQueryContext(g.index,pc,null);assert.equal(reads,0);assert.throws(()=>sync.readFileSync('negative-control'),/unexpected read/);assert.equal(reads,1);} finally {sync.readFileSync=old;}
});

test('A2 genuine analyzer ownership ignores mutable public analyzer output',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip10a2-analyzer-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));await fs.writeFile(path.join(dir,'a.ts'),"import test from 'node:test'; test('one',()=>{});");const root=await resolveProjectRoot(dir),inv=await scanSourceInventory(root,{include:['**'],exclude:[]});const analyzer=require('../dist/analyzers'),result=await analyzer.analyzeProjectStructure(root,inv),built=analyzer.buildAnalyzedGraph(result,[]);const before=createQueryContext(built.index,pc,null);result.nodes.length=0;inv.files.length=0;const after=createQueryContext(built.index,pc,null);assert.deepEqual(contextSummary(after),contextSummary(before));let ids=[];for(let i=0;;i++){let e=contextCatalogEntry(after,i);if(!e)break;ids.push(e.id)}assert.ok(ids.includes('TEST:a.ts#one'));
});
test('A2 catalog retains an actual Knowledge ID longer than direct query limits',async t=>{
 const inv=await fixture(t),id='REQ-'+ 'A'.repeat(5000),record={schema_version:1,id,type:'requirement',title:'Long ID',description:'long',status:'deprecated',acceptance_criteria:['ok'],evidence:[]};const g=graph(inv,[{path:'project-knowledge/requirements/a.yaml',record}]);const c=createQueryContext(g.index,pc,null);const entry=contextCatalogEntry(c,1);assert.equal(entry.id,id);assert.equal(entry.lifecycle,'deprecated');assert.ok(contextSummary(c).counts.identityBytes>=5000);
});

function baselineFor(inv, context=pc) {
 return {schema_version:1,scope:inv.scope,scope_fingerprint:inv.scope_fingerprint,project_context:context,
  files:inv.files.map(f=>({path:f.path,hash:f.hash,review_levels:['dependency','structural']}))};
}
function catalog(context) {
 return Array.from({length:contextSummary(context).counts.nodes},(_,i)=>contextCatalogEntry(context,i));
}
function requirement(id,title='title',description='description') {
 return {path:'project-knowledge/requirements/'+id.slice(4,20)+'.yaml',
  record:{schema_version:1,id,type:'requirement',title,description,status:'draft',acceptance_criteria:['hidden criteria'],evidence:[]}};
}

test('A2 distinct owners preserve escaped Unicode observations and isolate overlapping records',async t=>{
 const inv=await fixture(t);
 inv.files[0].path='a%#é.vue';inv.files[0].language='vue';
 inv.files.push({path:'missing.ts',language:'typescript',read_status:'unreadable'});
 const base=baselineFor({...inv,files:inv.files.slice(0,1)});
 const project={...pc};
 const record=requirement('REQ-SAME','old title');
 record.record.evidence=[{kind:'source_review',path:inv.files[0].path,hash:inv.files[0].hash,result:'supports',details:'hidden evidence'}];
 const details=['script.É','script.é','script.e\u0301','setup.é'];
 const obs=details.map(detail=>({kind:'symbol',id:makeIdentity('symbol',inv.files[0].path,detail),source_hash:inv.files[0].hash}));
 obs.push({kind:'test',id:makeIdentity('test',inv.files[0].path,'setup.works#%'),source_hash:inv.files[0].hash});
 const first=graph(inv,[record],obs), ctx=createQueryContext(first.index,project,base);
 const before=catalog(ctx), summary=contextSummary(ctx);
 assert.deepEqual(before.filter(e=>e.kind==='symbol').map(e=>e.detail).sort(),details.sort());
 assert.ok(before.every(e=>e.kind!=='symbol'||e.path==='a%#é.vue'&&e.id.includes('%25%23')));
 assert.equal(before.find(e=>e.kind==='test').detail,'setup.works#%');
 assert.deepEqual(before.filter(e=>e.kind==='source_file').map(e=>e.id),['FILE:a%#é.vue']);
 assert.equal(first.nodes.sourceAvailability('FILE:missing.ts'),'unavailable');
 assert.ok(!JSON.stringify(before).includes('hidden'));
 project.project_id='changed';base.project_context={...project};record.record.title='new title';
 const detached=first.index.node('REQ-SAME');detached.id='REQ-CHANGED';
 const knowledge=require('../dist/graph/nodes').ownedKnowledge(first.nodes);knowledge.all()[0].record.title='escaped';
 const newer=graph({...inv,files:inv.files.slice(0,1)},[record],[]);
 const next=createQueryContext(newer.index,project,null);
 assert.equal(catalog(next).find(e=>e.id==='REQ-SAME').title,'new title');
 assert.equal(contextSummary(next).coverage.metrics.discovery.numerator,1);
 assert.deepEqual(catalog(ctx),before);assert.deepEqual(contextSummary(ctx),summary);
 for(const fake of [structuredClone(ctx),JSON.parse(JSON.stringify(ctx)),Proxy.revocable(ctx,{} )]){
  const handle=fake.revoke?(fake.revoke(),fake.proxy):fake;
  assert.throws(()=>contextCatalogEntry(handle,0),{code:'INVALID_CONTRACT'});
  assert.throws(()=>contextSummary(handle),{code:'INVALID_CONTRACT'});
 }
 let reads=0;const forged={get node(){reads++;throw Error('control')}};
 assert.throws(()=>createQueryContext(forged,pc,null),{code:'INVALID_CONTRACT'});
 assert.equal(reads,0);assert.throws(()=>forged.node,/control/);assert.equal(reads,1);
});

test('A2 all six coverage metrics agree for gaps freshness and compatibility with observations',async t=>{
 const inv=await fixture(t),base=baselineFor(inv);
 const changed=structuredClone(inv);changed.files[0].hash='sha256:'+'1'.repeat(64);changed.complete=false;changed.issues=[{code:'directory_failure'}];
 const {canonicalSourceScope,sourceScopeFingerprint}=require('../dist/source/scope-identity');
 const scope=canonicalSourceScope({include:['a.ts'],exclude:[]});
 const mismatched={...base,scope,scope_fingerprint:sourceScopeFingerprint(scope)};
 for(const [inventory,project,snapshot,state] of [
  [inv,pc,null,'absent'],[inv,pc,base,'compatible'],[inv,{...pc,git_commit:'f'.repeat(40)},base,'compatible'],
  [changed,pc,base,'compatible'],[inv,pc,mismatched,'scope_mismatch'],[inv,{...pc,branch:null},base,'context_mismatch'],
  [inv,pc,{...base,project_context:{...pc,branch:null}},'context_mismatch'],[inv,{...pc,project_id:'other'},base,'context_mismatch'],
 ]){
  const obs={kind:'test',id:'TEST:a.ts#observed',source_hash:inventory.files[0].hash};
  const owned=graph(inventory,[],[obs]);
  const actual=contextSummary(createQueryContext(owned.index,project,snapshot)).coverage;
  const expected=calculateSourceCoverage(inventory,project,snapshot);
  assert.equal(actual.baseline_state,state);
  assert.deepEqual(actual,{baseline_state:state,discovery_complete:expected.discovery_complete,metrics:structuredClone(expected.metrics)});
  assert.equal(actual.metrics.semantic.numerator,0);
  assert.equal(actual.metrics.structural.numerator,state==='compatible'&&inventory===inv?1:0);
  assert.equal(actual.metrics.discovery.denominator,inventory.complete?1:null);
 }
});

test('A2 external preflight prevents scans cloning and schema calls and preserves persistence errors',async t=>{
 const inv=await fixture(t),g=graph(inv),snap=require('../dist/source/snapshot');
 const over='x'.repeat(1048577); const cycle={};cycle.self=cycle;
 let hooks=0;const getter={get field(){hooks++;throw Error('control')}};const proxy=new Proxy({},{ownKeys(){hooks++;throw Error('control')}});
 const extra=[];extra.bad=0;
 const old=[snap.validateProjectContext,snap.validateSourceSnapshotForPersistence,global.structuredClone,Buffer.byteLength];
 let validatorCalls=0,clones=0,oversizedScans=0;
 snap.validateProjectContext=(...a)=>{validatorCalls++;return old[0](...a)};
 snap.validateSourceSnapshotForPersistence=(...a)=>{validatorCalls++;return old[1](...a)};
 global.structuredClone=(...a)=>{clones++;return old[2](...a)};
 Buffer.byteLength=(...a)=>{if(a[0]===over)oversizedScans++;return old[3](...a)};
 const rejects=(project,baseline,code)=>assert.throws(()=>createQueryContext(g.index,project,baseline),e=>e.code===code&&!e.message.includes('PRIVATE'));
 try{
  for(const bad of [{nested:getter},{nested:proxy},cycle,new Date(),{value:'\ud800'},Array(1),extra])rejects(pc,bad,'INVALID_CONTRACT');
  rejects({project_id:over,branch:'main'},null,'CONTEXT_LIMIT');
  rejects(pc,{files:[over]},'CONTEXT_LIMIT');
  rejects(pc,Array(10000).fill(null),'CONTEXT_LIMIT');
  let deep=null;for(let i=0;i<65;i++)deep=[deep];rejects(pc,deep,'CONTEXT_LIMIT');
  assert.deepEqual([hooks,validatorCalls,clones,oversizedScans],[0,0,0,0]);
  assert.throws(()=>getter.field,/control/);assert.throws(()=>Reflect.ownKeys(proxy),/control/);assert.equal(hooks,2);
  assert.ok(createQueryContext(g.index,pc,baselineFor(inv)));assert.ok(validatorCalls>=2&&clones>=1);
  rejects({project_id:'PRIVATE/'},null,'INVALID_CONTRACT');
  const base=baselineFor(inv);
  rejects(pc,{...base,schema_version:2},'UNSUPPORTED_SCHEMA_VERSION');
  rejects(pc,{...base,scope_fingerprint:'bad'},'INVALID_CONTRACT');
  rejects(pc,{...base,files:[{...base.files[0],hash:'bad'}]},'INVALID_CONTRACT');
  rejects(pc,{...base,files:[{...base.files[0],path:'z.ts'},base.files[0]]},'INVALID_CONTRACT');
  const oversized={...base,files:[{...base.files[0],path:'a'.repeat(1048200)+'.ts'}]};
  require('../dist/context/preflight').preflightContextInput(oversized);
  assert.doesNotThrow(()=>snap.validateSourceSnapshot(oversized));
  rejects(pc,oversized,'NOT_PERSISTABLE');
 }finally{[snap.validateProjectContext,snap.validateSourceSnapshotForPersistence,global.structuredClone,Buffer.byteLength]=old}
});

test('A2 genuine maximum owner counts and exact identity bytes survive projection',async t=>{
 const inv=await fixture(t),template=inv.files[0];
 inv.files=Array.from({length:905},(_,i)=>({...template,path:'f'+String(i).padStart(3,'0')+'.ts'}));
 const observations=Array.from({length:1000},(_,i)=>({kind:'symbol',id:makeIdentity('symbol',inv.files[0].path,'é'+i),source_hash:template.hash}));
 const records=Array.from({length:1000},(_,i)=>requirement('REQ-'+String(i).padStart(4,'0'),'t'.repeat(15500),'D'));
 const used=[...records.map(r=>r.record.id),...observations.map(o=>o.id),...inv.files.map(f=>'FILE:'+f.path)].reduce((a,s)=>a+Buffer.byteLength(s),0);
 records[0].record.id+='A'.repeat(1048576-used);
 const owner=graph(inv,records,observations);
 const counters={nodeCopies:0,inventoryCopies:0,knowledgeCopies:0,coverage:0,parses:0};
 const nodes=require('../dist/graph/nodes'),coverage=require('../dist/source/coverage'),identity=require('../dist/contracts/identities');
 const original=[Array.prototype.map,nodes.ownedInventory,nodes.ownedKnowledge,coverage.calculateSourceCoverage,identity.parseIdentity];
 let detached;
 Array.prototype.map=function(...args){
  if(this.length===2905&&this[0]?.kind&&this[0]?.id)counters.nodeCopies++;
  return original[0].apply(this,args);
 };
 nodes.ownedInventory=(index)=>{assert.equal(index,owner.nodes);counters.inventoryCopies++;return detached=original[1](index)};
 nodes.ownedKnowledge=(index)=>{assert.equal(index,owner.nodes);const k=original[2](index);return {all(){counters.knowledgeCopies++;return k.all()}}};
 coverage.calculateSourceCoverage=(inventory,...other)=>{assert.equal(inventory,detached);counters.coverage++;return original[3](inventory,...other)};
 identity.parseIdentity=(id)=>{counters.parses++;return original[4](id)};
 let context;
 try{context=createQueryContext(owner.index,pc,null)}
 finally{[Array.prototype.map,nodes.ownedInventory,nodes.ownedKnowledge,coverage.calculateSourceCoverage,identity.parseIdentity]=original}
 assert.deepEqual(counters,{nodeCopies:1,inventoryCopies:1,knowledgeCopies:1,coverage:1,parses:1000});
 const counts=contextSummary(context).counts;
 assert.deepEqual([counts.nodes,counts.knowledge,counts.files,counts.observations],[2905,1000,905,1000]);
 assert.equal(counts.identityBytes,1048576);assert.equal(counts.textBytes,15501000);
 assert.equal(counts.projectBytes,11);
 assert.equal(counts.decodedBytes,observations.reduce((n,o)=>{const d=identity.parseIdentity(o.id);return n+Buffer.byteLength(d.path)+Buffer.byteLength(d.detail)},0));
 assert.equal(counts.parseWork,64*observations.reduce((n,o)=>n+o.id.length,0));
 assert.ok(counts.utf8ScanUnits<=counts.identityBytes+counts.decodedBytes+counts.textBytes+counts.scopeBytes+counts.projectBytes);
 assert.deepEqual(counts.ownerCopies,{nodeEntries:2905,knowledgeEntries:1000,inventoryFiles:905,inventoryIssues:0,limits:require('../dist/context/construction').ownerCopyLimits});
 records[0].record.id+='A';assert.throws(()=>graph(inv,records,observations),{code:'GRAPH_LIMIT'});
 const extra={...inv,files:[...inv.files,{...template,path:'z.ts'}]};
 assert.throws(()=>graph(extra),{code:'GRAPH_LIMIT'});
 assert.throws(()=>graph(inv,[],[...observations,observations[0]]),{code:'GRAPH_LIMIT'});
 assert.throws(()=>graph(inv,[...records,requirement('REQ-EXTRA')]),{code:'KNOWLEDGE_LIMIT'});
 const boundary=require('../dist/context/construction').chargeConstructionText;
 const byteLength=Buffer.byteLength;let scans=0;
 Buffer.byteLength=(...args)=>{scans++;return byteLength(...args)};
 try{
  const maximum=1048576,used=maximum-2;
  assert.equal(boundary('é',used,maximum),maximum);
  assert.throws(()=>boundary('€',used,maximum),{code:'CONTEXT_LIMIT'});
  assert.equal(scans,2);
  assert.throws(()=>boundary('aaa',used,maximum),{code:'CONTEXT_LIMIT'});
  assert.equal(scans,2);
  assert.equal(boundary('aa',used,maximum),maximum);assert.equal(scans,3);
 }finally{Buffer.byteLength=byteLength}
});

test('A2 warmed construction performs no filesystem process network traversal or evidence operations',async t=>{
 const inv=await fixture(t),owner=graph(inv);createQueryContext(owner.index,pc,null);
 const targets=[
  [require('node:fs'),['open','openSync','readFile','readFileSync','writeFile','writeFileSync','readdir','readdirSync','stat','statSync','realpath','realpathSync']],
  [fs,['open','readFile','writeFile','readdir','stat','realpath']],
  [require('node:child_process'),['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork']],
  [require('node:net'),['connect','createConnection']],[require('node:http'),['request','get']],[require('node:https'),['request','get']],
  [require('node:dns'),['lookup','resolve']],[global,['fetch']],
  [require('../dist/graph/index'),['traversalCursor']],
  [require('../dist/graph/merge'),['ownedUnifiedGraph']],
  [require('../dist/evidence/verification'),['verifyKnowledgeRecord']],
 ];
 const restore=[];let calls=0;
 try{
  for(const [mod,methods] of targets)for(const method of methods){
   const old=mod[method];assert.equal(typeof old,'function',method);
   restore.push(()=>{mod[method]=old});
   mod[method]=()=>{calls++;throw Error('control '+method)};
   assert.throws(()=>mod[method](),/control/);
  }
  assert.equal(calls,37);
  createQueryContext(owner.index,pc,baselineFor(inv));assert.equal(calls,37);
 }finally{for(const undo of restore.reverse())undo()}
});

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const native=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {resolveProjectRoot}=require('../dist/infrastructure/paths');
const {scanSourceInventory}=require('../dist/source/inventory');
const {parseYaml}=require('../dist/infrastructure/yaml');
const {makeIdentity}=require('../dist/contracts/identities');
const {buildNodeIndex}=require('../dist/graph/nodes');
const {validateGraphReferences}=require('../dist/graph/validation');
const {mergeGraphDocuments}=require('../dist/graph/merge');
const {createGraphIndex}=require('../dist/graph/index');
const {verifyUnifiedEdge}=require('../dist/graph/verification');
const {traverseGraph}=require('../dist/graph/traversal');

test('IP-07 integrated: owned knowledge/source graph, merged conflicts, bounded traversal and rescan',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07-integrated-'));
 try {
  for(const [p,body] of [['a.ts','export const a=1;'],['b.ts','export const b=2;'],['a.test.ts','// synthetic test observation']])await fs.writeFile(path.join(dir,p),body);
  const root=await resolveProjectRoot(dir),scope={include:['**'],exclude:[]};
  const original=await scanSourceInventory(root,scope);
  const records=[];
  for(const [type,folder] of [['capability','capabilities'],['feature','features'],['requirement','requirements'],['api','apis']]){
   const record=parseYaml(await fs.readFile(path.join(__dirname,'fixtures','valid',`${type}.yaml`),'utf8'));
   records.push({path:`project-knowledge/${folder}/example.yaml`,record});
  }
  const cap='CAP-EXAMPLE',feat='FEAT-EXAMPLE',req='REQ-EXAMPLE',api='API-EXAMPLE',a='FILE:a.ts',b='FILE:b.ts',tfile='FILE:a.test.ts';
  const sym=makeIdentity('symbol','a.ts','a'),t=makeIdentity('test','a.test.ts','scenario');
  const hash=(inv,p)=>inv.files.find(f=>f.path===p).hash;
  const evidence={path:'a.ts',hash:hash(original,'a.ts'),kind:'source_review',result:'supports',details:'Synthetic supporting observation'};
  const refute={...evidence,result:'refutes',details:'Synthetic opposing observation'};
  const s='structural_analysis',k='semantic_review';
  const e=(from,relation,to,origin,evidence=[])=>({from,relation,to,origin,evidence});
  const sd={schema_version:1,edges:[e(feat,'IMPLEMENTED_AT',sym,s,[evidence]),e(sym,'DECLARED_IN',a,s),e(t,'DECLARED_IN',tfile,s),e(a,'IMPORTS',b,s),e(b,'DEPENDS_ON',a,s)]};
  const kd={schema_version:1,edges:[e(cap,'CONTAINS',feat,k),e(feat,'EXPOSED_BY',api,k),e(feat,'IMPLEMENTED_AT',sym,k,[evidence,refute]),e(feat,'SPECIFIED_BY',req,k),e(req,'VERIFIED_BY',t,k),e(api,'IMPLEMENTED_AT',a,k,[evidence])]};
  function build(inv,docs=[sd,kd]) {
   const n=buildNodeIndex(records,inv,[{id:sym,kind:'symbol',source_hash:hash(inv,'a.ts')},{id:t,kind:'test',source_hash:hash(inv,'a.test.ts')}]);
   const x=validateGraphReferences(docs[0],s,n),y=validateGraphReferences(docs[1],k,n);
   assert.ok(x.ok&&y.ok,JSON.stringify([x,y]));
   const g=mergeGraphDocuments(x.graph,y.graph);
   return {n,x:x.graph,y:y.graph,g,index:createGraphIndex(n,g)};
  }
  const old=build(original); const idx=old.index;
  assert.equal(old.n.all().length,9);assert.equal(old.g.edges().length,10);
  const shared=idx.edge(feat,'IMPLEMENTED_AT',sym);
  assert.deepEqual(shared.origins,[k,s]);assert.equal(shared.evidence.length,2);
  assert.deepEqual(shared.evidence.find(x=>x.evidence.result==='supports').origins,[k,s]);
  assert.deepEqual(shared.evidence.find(x=>x.evidence.result==='refutes').origins,[k]);
  const before=JSON.stringify(records),initialFile=await fs.readFile(path.join(dir,'a.ts'),'utf8');
  let reads=0,writes=0; const restore=[];
  const wrap=(obj,name,write)=>{if(typeof obj[name]!=='function')return; const originalFn=obj[name];obj[name]=function(first,...args){if(typeof first==='string'&&(first===dir||first.startsWith(dir+path.sep))){if(write)writes++;else reads++;}return originalFn.call(this,first,...args);};restore.push(()=>{obj[name]=originalFn;});};
  for(const name of ['readFile','open','stat','lstat','readdir','realpath','access']){wrap(native,name,false);wrap(fs,name,false);wrap(native,name+'Sync',false);}
  for(const name of ['writeFile','appendFile','rename','unlink','mkdir','rm']){wrap(native,name,true);wrap(fs,name,true);wrap(native,name+'Sync',true);}
  let result;
  try {
   const v=verifyUnifiedEdge(idx,feat,'IMPLEMENTED_AT',sym);
   assert.equal(v.verification.status,'contradicted');
   assert.ok(v.verification.warnings.some(w=>w.code==='conflicting_evidence'));
   for(const p of v.evidenceOrigins)assert.deepEqual(p.origins,shared.evidence[p.evidence_index].origins);
   assert.equal(verifyUnifiedEdge(idx,req,'VERIFIED_BY',t).verification.status,'unverified');
   result=traverseGraph(idx,cap,{includeVerification:true,maxVerificationAttempts:32});
   assert.equal(result.complete,true);assert.equal(result.edges.length,10);
   assert.deepEqual(result.nodes.map(n=>[n.id,n.depth]),[[cap,0],[feat,1],[api,2],[sym,2],[req,2],[a,3],[t,3],[b,4],[tfile,4]]);
   assert.equal(result.nodes.find(n=>n.id===a).parent.id,api);
   assert.equal(result.edges.find(e=>e.from===feat&&e.to===sym).verification.status,'contradicted');
   assert.equal(traverseGraph(idx,tfile,{direction:'reverse'}).nodes.at(-1).id,cap);
   assert.equal(traverseGraph(idx,a,{direction:'both'}).nodes.length,9);
   assert.deepEqual(traverseGraph(idx,cap,{relations:['CONTAINS','SPECIFIED_BY']}).nodes.map(n=>n.id),[cap,feat,req]);
   const bounded=traverseGraph(idx,cap,{maxNodes:2,includeVerification:true,maxVerificationAttempts:0});
   assert.equal(bounded.topologyComplete,false);assert.equal(bounded.verificationComplete,false);assert.equal(bounded.complete,false);
   assert.ok(bounded.reasons.includes('nodes'));assert.equal(bounded.nodes.length,2);
   const verificationBounded=traverseGraph(idx,cap,{includeVerification:true,maxVerificationAttempts:0});
   assert.equal(verificationBounded.topologyComplete,true);assert.equal(verificationBounded.verificationComplete,false);
   shared.evidence.length=0;v.evidenceOrigins[0].origins.length=0;result.nodes[1].id='MUTATED';result.edges[0].origins.length=0;
   assert.equal(idx.edge(feat,'IMPLEMENTED_AT',sym).evidence.length,2);
   assert.equal(traverseGraph(idx,cap).nodes[1].id,feat);
   assert.equal(verifyUnifiedEdge(idx,feat,'IMPLEMENTED_AT',sym).verification.status,'contradicted');
   const rebuilt=build(original,[{...sd,edges:[...sd.edges].reverse()},{...kd,edges:[...kd.edges].reverse()}]);
   assert.deepEqual(traverseGraph(rebuilt.index,cap),traverseGraph(idx,cap));
   assert.throws(()=>mergeGraphDocuments(old.x,rebuilt.y),{code:'INVALID_CONTRACT'});
   assert.throws(()=>createGraphIndex(rebuilt.n,old.g),{code:'INVALID_CONTRACT'});
   const dangling=validateGraphReferences({schema_version:1,edges:[e(a,'IMPORTS','FILE:absent.ts',s)]},s,old.n);
   assert.equal(dangling.ok,false);assert.equal(dangling.graph,undefined);
   assert.throws(()=>traverseGraph({node:()=>({id:cap})},cap),{code:'INVALID_CONTRACT'});
  } finally {for(const fn of restore.reverse())fn();}
  assert.equal(reads,0);assert.equal(writes,0);assert.equal(await fs.readFile(path.join(dir,'a.ts'),'utf8'),initialFile);
  await fs.writeFile(path.join(dir,'a.ts'),'export const a=3;');
  const next=build(await scanSourceInventory(root,scope));
  assert.equal(verifyUnifiedEdge(next.index,feat,'IMPLEMENTED_AT',sym).verification.status,'stale');
  assert.equal(verifyUnifiedEdge(old.index,feat,'IMPLEMENTED_AT',sym).verification.status,'contradicted');
  assert.equal(traverseGraph(next.index,cap,{includeVerification:true,maxVerificationAttempts:32}).edges.find(e=>e.from===feat&&e.to===sym).verification.status,'stale');
  assert.equal(JSON.stringify(records),before);assert.equal(records[2].record.status,'draft');
  console.log('Integrated: 9 nodes, 10 conceptual edges, cross-origin contradiction -> stale after rescan, old snapshot preserved, 0 instrumented target reads/writes.');
 } finally {await fs.rm(dir,{recursive:true,force:true});}
});

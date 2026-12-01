const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {resolveProjectRoot}=require('../dist/infrastructure/paths'),{scanSourceInventory}=require('../dist/source/inventory');
const {buildNodeIndex}=require('../dist/graph/nodes'),{validateGraphReferences}=require('../dist/graph/validation');
const {mergeGraphDocuments}=require('../dist/graph/merge'),{createGraphIndex}=require('../dist/graph/index');
const {verifyUnifiedEdge}=require('../dist/graph/verification'),{verifyGraphEdge}=require('../dist/evidence/verification');
const {makeIdentity}=require('../dist/contracts/identities');
async function fixture(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07c-'));try{await fs.writeFile(path.join(dir,'a.ts'),'a');await fs.writeFile(path.join(dir,'b.ts'),'b');const root=await resolveProjectRoot(dir),scope={include:['**'],exclude:[]};const inv=await scanSourceInventory(root,scope);await fn({dir,root,scope,inv});}finally{await fs.rm(dir,{recursive:true,force:true});}}
const edge=(origin,evidence)=>({from:'FILE:a.ts',relation:'IMPORTS',to:'FILE:b.ts',origin,evidence});
function graph(inv,a=[],b=[]){const n=buildNodeIndex([],inv),s=validateGraphReferences({schema_version:1,edges:[edge('structural_analysis',a)]},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[edge('semantic_review',b)]},'semantic_review',n);assert.ok(s.ok&&k.ok);return createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph));}
const query=idx=>verifyUnifiedEdge(idx,'FILE:a.ts','IMPORTS','FILE:b.ts');
const fail=(fn,code)=>assert.throws(fn,e=>e.code===code&&!e.message.includes('PRIVATE'));

test('IP-05 precedence, warning positions and origin provenance',async()=>fixture(async({inv})=>{
 const hash=inv.files[0].hash,fresh=(result,details=result)=>({kind:'source_review',path:'a.ts',hash,result,details}),stale=(result)=>({...fresh(result),hash:'sha256:'+'1'.repeat(64)}),unknown=(result)=>({...fresh(result),path:'missing.ts'});
 const cases=[ [[],[],'unverified',[]], [[fresh('supports')],[],'verified',[]],[[fresh('partial')],[],'partially_verified',[]],[[fresh('partial','one'),fresh('partial','two')],[],'partially_verified',[]],[[fresh('refutes')],[],'contradicted',[]],[[fresh('inconclusive')],[],'unverified',['inconclusive_evidence']],[[stale('supports')],[],'stale',['stale_evidence']],[[unknown('refutes')],[],'stale',['unknown_evidence']],[[fresh('supports')],[fresh('refutes')],'contradicted',['conflicting_evidence']],[[fresh('supports')],[stale('refutes')],'verified',['stale_evidence','conflicting_evidence']],[[fresh('partial')],[stale('supports')],'partially_verified',['stale_evidence']],[[fresh('refutes')],[stale('supports')],'contradicted',['stale_evidence','conflicting_evidence']]];
 for(const [a,b,status,warnings] of cases){const idx=graph(inv,a,b),got=query(idx);assert.equal(got.verification.status,status);assert.deepEqual(got.verification.warnings.map(x=>x.code).sort(),[...warnings].sort());
  const selected=idx.edge('FILE:a.ts','IMPORTS','FILE:b.ts');const direct=verifyGraphEdge({...edge(selected.origins[0],selected.evidence.map(x=>x.evidence))},inv);assert.deepEqual(got.verification,direct);
  assert.deepEqual(got.evidenceOrigins,selected.evidence.map((c,i)=>({evidence_index:i,origins:c.origins})));
 }
 const item=fresh('supports'),both=query(graph(inv,[item],[{...item}]));assert.equal(both.verification.evidence.length,1);assert.deepEqual(both.evidenceOrigins[0].origins,['semantic_review','structural_analysis']);
}));

test('owned snapshot, detached results, trusted handle and bounded lookup',async()=>fixture(async({inv})=>{
 const hash=inv.files[0].hash, evidence={kind:'source_review',path:'a.ts',hash,result:'supports',details:'D'},idx=graph(inv,[evidence]);inv.files[0].hash='sha256:'+'0'.repeat(64);evidence.result='refutes';
 const first=query(idx);assert.equal(first.verification.status,'verified');first.verification.evidence[0].paths[0].reason='changed';first.evidenceOrigins[0].origins.pop();first.origins.pop();assert.equal(query(idx).verification.evidence[0].paths[0].reason,'hash_match');assert.equal(query(idx).evidenceOrigins[0].origins.length,1);
 let calls=0;const forged={get edge(){calls++;throw Error('PRIVATE')}};for(const value of [forged,{...idx},null,undefined,3])fail(()=>query(value),'INVALID_CONTRACT');assert.equal(calls,0);
 fail(()=>verifyUnifiedEdge(idx,'FEAT-'+'A'.repeat(1048576),'IMPORTS','FILE:b.ts'),'GRAPH_LIMIT');fail(()=>verifyUnifiedEdge(idx,'FILE:a.ts','IMPORTS','FEAT-'+'A'.repeat(1048576)),'GRAPH_LIMIT');fail(()=>verifyUnifiedEdge(idx,'bad','IMPORTS','FILE:b.ts'),'INVALID_CONTRACT');fail(()=>verifyUnifiedEdge(idx,'FILE:a.ts',undefined,'FILE:b.ts'),'INVALID_CONTRACT');
 assert.equal(verifyUnifiedEdge(idx,'FILE:b.ts','IMPORTS','FILE:a.ts'),undefined);
}));

test('reference freshness and test/run warnings are preserved',async()=>fixture(async({inv})=>{
 const a=inv.files[0].hash,b=inv.files[1].hash;
 const base={kind:'test_run',path:'a.ts',hash:a,result:'supports',details:'D',inputs:[{path:'b.ts',hash:b}]};
 for(const [changes,status,reason] of [[{},'verified','hash_match'],[{inputs:[{path:'b.ts',hash:'sha256:'+'2'.repeat(64)}]},'stale','hash_mismatch'],[{inputs:[{path:'missing.ts',hash:b}]},'stale','not_observed']]){
  const result=query(graph(inv,[{...base,...changes}]));assert.equal(result.verification.status,status);assert.equal(result.verification.evidence[0].paths[1].reason,reason);assert.ok(result.verification.warnings.some(w=>w.code==='local_bytes_only'));
 }
}));

test('IP-05 reference limit is applied to merged selected evidence without truncation',async()=>fixture(async({inv})=>{
 const hash=inv.files[0].hash;
 const make=(count,inputs)=>Array.from({length:count},(_,i)=>({kind:'source_review',path:'a.ts',hash,result:'supports',details:`e${i}`,inputs:Array.from({length:inputs},()=>({path:'a.ts',hash}))}));
 const items=make(25,39),exact=graph(inv,items.slice(0,13),items.slice(13));assert.equal(query(exact).verification.status,'verified');
 const over=make(25,39);over[24].inputs.push({path:'a.ts',hash});const excess=graph(inv,over.slice(0,13),over.slice(13));let result;fail(()=>{result=query(excess)},'EVIDENCE_LIMIT');assert.equal(result,undefined);
}));

test('cross-module context rescan preserves old snapshot and reevaluates original evidence',async()=>fixture(async({dir,root,scope,inv})=>{
 const sync=require('node:fs'),{parseYaml}=require('../dist/infrastructure/yaml');const record=parseYaml(sync.readFileSync('tests/fixtures/valid/feature.yaml','utf8')), entries=[{path:'project-knowledge/features/a.yaml',record}];
 const hash=inv.files[0].hash,sym=makeIdentity('symbol','a.ts','x');const support={kind:'source_review',path:'a.ts',hash,result:'supports',details:'D'},refute={...support,result:'refutes'};
 function build(inventory){const current=inventory.files.find(f=>f.path==='a.ts').hash,n=buildNodeIndex(entries,inventory,[{id:sym,kind:'symbol',source_hash:current}]);
  const base={from:record.id,relation:'IMPLEMENTED_AT',to:sym};
  const s=validateGraphReferences({schema_version:1,edges:[{...base,origin:'structural_analysis',evidence:[support]}]},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[{...base,origin:'semantic_review',evidence:[support,refute]}]},'semantic_review',n);
  assert.ok(s.ok&&k.ok);return createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph));}
 const old=build(inv),verify=idx=>verifyUnifiedEdge(idx,record.id,'IMPLEMENTED_AT',sym);const first=verify(old);assert.equal(first.verification.status,'contradicted');assert.equal(first.evidenceOrigins.length,2);assert.ok(first.evidenceOrigins.some(x=>x.origins.length===2));
 await fs.writeFile(path.join(dir,'a.ts'),'changed');const next=await scanSourceInventory(root,scope),newIndex=build(next);assert.equal(verify(newIndex).verification.status,'stale');assert.equal(verify(old).verification.status,'contradicted');
 assert.equal(record.type,'feature');assert.equal(await fs.readFile(path.join(dir,'a.ts'),'utf8'),'changed');
}));

test('nonhashed and missing references remain unknown; partial discovery preserves hashes',async()=>fixture(async({inv})=>{
 const hash=inv.files[0].hash, ev={kind:'source_review',path:'a.ts',hash,result:'supports',details:'D'};
 for(const state of ['unreadable','oversized','disappeared','unresolved']){
  const changed=structuredClone(inv);changed.files[0].read_status=state;delete changed.files[0].hash;delete changed.files[0].size_bytes;
  // Use b.ts as the endpoints so the graph remains resolvable.
  const n=buildNodeIndex([],changed),e={from:'FILE:b.ts',relation:'IMPORTS',to:'FILE:b.ts',origin:'structural_analysis',evidence:[ev]};
  const s=validateGraphReferences({schema_version:1,edges:[e]},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[]},'semantic_review',n);assert.ok(s.ok&&k.ok);
  const v=verifyUnifiedEdge(createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph)),'FILE:b.ts','IMPORTS','FILE:b.ts');assert.equal(v.verification.status,'stale');assert.equal(v.verification.evidence[0].paths[0].reason,state);assert.equal(v.verification.warnings[0].code,'unknown_evidence');
 }
 const incomplete=structuredClone(inv);incomplete.complete=false;incomplete.issues=[{code:'directory_failure'}];assert.equal(query(graph(incomplete,[ev])).verification.status,'verified');
}));

test('verification selects once on demand and performs no target project I/O',async()=>fixture(async({dir,inv})=>{
 const idx=graph(inv,[{kind:'source_review',path:'a.ts',hash:inv.files[0].hash,result:'supports',details:'D'}]);
 const native=require('node:fs'),evalApi=require('../dist/evidence/verification'),orig=evalApi.verifyGraphEdge,resets=[];let calls=0,reads=0,writes=0,clones=0;const oldClone=global.structuredClone;
 function wrap(obj,name,write){const old=obj[name];if(typeof old!=='function')return;obj[name]=function(first,...args){if(typeof first==='string'&&path.resolve(first).startsWith(dir+path.sep)){if(write)writes++;else reads++;}return old.call(this,first,...args);};resets.push(()=>obj[name]=old);}
 for(const name of ['readFile','open','stat','lstat','readdir','opendir','realpath']){wrap(native,name,false);wrap(fs,name,false);}for(const name of ['readFileSync','openSync','statSync','lstatSync','readdirSync','realpathSync'])wrap(native,name,false);
 for(const name of ['writeFile','appendFile','rename','unlink','mkdir','rm']){wrap(native,name,true);wrap(fs,name,true);}for(const name of ['writeFileSync','appendFileSync','renameSync','unlinkSync','mkdirSync','rmSync'])wrap(native,name,true);
 evalApi.verifyGraphEdge=(...args)=>{calls++;return orig(...args);};global.structuredClone=(...args)=>{clones++;return oldClone(...args);};
 try{assert.equal(verifyUnifiedEdge(idx,'FILE:b.ts','IMPORTS','FILE:a.ts'),undefined);assert.equal(calls,0);assert.equal(clones,0);fail(()=>verifyUnifiedEdge(idx,'FEAT-'+'A'.repeat(1048576),'IMPORTS','FILE:b.ts'),'GRAPH_LIMIT');assert.equal(calls,0);assert.equal(clones,0);assert.equal(query(idx).verification.status,'verified');assert.equal(calls,1);}finally{global.structuredClone=oldClone;evalApi.verifyGraphEdge=orig;for(const undo of resets.reverse())undo();}
 assert.equal(reads,0);assert.equal(writes,0);
}));

test('VERIFIED_BY and TESTED_BY do not imply evidence or execution',async()=>fixture(async({inv})=>{
 const sync=require('node:fs'),{parseYaml}=require('../dist/infrastructure/yaml');const req=parseYaml(sync.readFileSync('tests/fixtures/valid/requirement.yaml','utf8')),entries=[{path:'project-knowledge/requirements/r.yaml',record:req}];
 const id=makeIdentity('test','a.ts','test'),n=buildNodeIndex(entries,inv,[{id,kind:'test',source_hash:inv.files[0].hash}]);
 for(const relation of ['VERIFIED_BY','TESTED_BY'])for(const origin of ['semantic_review','structural_analysis']){
  const item={from:req.id,relation,to:id,origin,evidence:[]},s=validateGraphReferences({schema_version:1,edges:origin==='structural_analysis'?[item]:[]},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:origin==='semantic_review'?[item]:[]},'semantic_review',n);
  assert.ok(s.ok&&k.ok);const value=verifyUnifiedEdge(createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph)),req.id,relation,id);assert.equal(value.verification.status,'unverified');assert.deepEqual(value.verification.warnings,[]);
 }
 assert.equal(req.status,'draft');
}));

test('freshness matrices preserve reference positions and inconclusive warnings',async()=>fixture(async({inv})=>{
 const h=inv.files[0].hash,b=inv.files[1].hash,bad='sha256:'+'1'.repeat(64),base={kind:'source_review',path:'a.ts',hash:h,result:'supports',details:'D'};
 const cases=[
  [{...base,hash:bad,inputs:[{path:'b.ts',hash:b}]},'stale',['hash_mismatch','hash_match']],
  [{...base,inputs:[{path:'b.ts',hash:bad},{path:'missing.ts',hash:h}]},'stale',['hash_match','hash_mismatch','not_observed']],
  [{...base,inputs:[{path:'a.ts',hash:h},{path:'a.ts',hash:bad}]},'stale',['hash_match','hash_match','hash_mismatch']],
  [{...base,result:'inconclusive',hash:bad},'unverified',['hash_mismatch']],
  [{...base,result:'inconclusive',path:'missing.ts'},'unverified',['not_observed']]
 ];
 for(const [item,status,reasons] of cases){const result=query(graph(inv,[item]));assert.equal(result.verification.status,status);assert.deepEqual(result.verification.evidence[0].paths.map(x=>x.reason),reasons);if(item.result==='inconclusive')assert.ok(result.verification.warnings.some(x=>x.code==='inconclusive_evidence'&&x.evidence_index===0));}
}));

test('test and runtime bytes preserve local-only warning and outside-scope uncertainty',async()=>fixture(async({inv})=>{
 const hash=inv.files[0].hash;
 for(const kind of ['test_run','runtime_observation']){const ev={kind,path:'a.ts',hash,result:'supports',details:'D',inputs:[{path:'b.ts',hash:inv.files[1].hash}]};const v=query(graph(inv,[ev]));assert.equal(v.verification.status,'verified');assert.ok(v.verification.warnings.some(w=>w.code==='local_bytes_only'&&w.evidence_index===0));}
 const outside={kind:'source_review',path:'.env',hash,result:'supports',details:'D'};const v=query(graph(inv,[outside]));assert.equal(v.verification.status,'stale');assert.equal(v.verification.evidence[0].paths[0].reason,'outside_scope');
}));

test('VERIFIED_BY with fresh refutation is contradicted',async()=>fixture(async({inv})=>{
 const sync=require('node:fs'),{parseYaml}=require('../dist/infrastructure/yaml');const req=parseYaml(sync.readFileSync('tests/fixtures/valid/requirement.yaml','utf8')),id=makeIdentity('test','a.ts','test');
 const n=buildNodeIndex([{path:'project-knowledge/requirements/r.yaml',record:req}],inv,[{id,kind:'test',source_hash:inv.files[0].hash}]);
 const e={from:req.id,relation:'VERIFIED_BY',to:id,origin:'semantic_review',evidence:[{kind:'source_review',path:'a.ts',hash:inv.files[0].hash,result:'refutes',details:'D'}]};
 const s=validateGraphReferences({schema_version:1,edges:[]},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[e]},'semantic_review',n);assert.ok(s.ok&&k.ok);
 assert.equal(verifyUnifiedEdge(createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph)),req.id,'VERIFIED_BY',id).verification.status,'contradicted');assert.equal(req.status,'draft');
}));

test('remaining non-fresh outcome and warning matrix',async()=>fixture(async({inv})=>{
 const hash=inv.files[0].hash, bad='sha256:'+'1'.repeat(64),base={kind:'source_review',path:'a.ts',hash,result:'supports',details:'D'};
 for(const [result,patch,status,codes] of [
  ['partial',{hash:bad},'stale',['stale_evidence']],['refutes',{hash:bad},'stale',['stale_evidence']],
  ['supports',{path:'missing.ts'},'stale',['unknown_evidence']],['refutes',{path:'missing.ts'},'stale',['unknown_evidence']],
  ['inconclusive',{hash:bad},'unverified',['stale_evidence','inconclusive_evidence']],['inconclusive',{path:'missing.ts'},'unverified',['unknown_evidence','inconclusive_evidence']]
 ]){const v=query(graph(inv,[{...base,...patch,result}]));assert.equal(v.verification.status,status);assert.deepEqual(v.verification.warnings.map(x=>x.code).sort(),codes.sort());assert.ok(v.verification.warnings.every(x=>x.evidence_index===0));}
}));

test('IP-05 logical byte budget is inclusive and graph output limits bind earlier',async()=>fixture(async({inv})=>{
 const {checkEvidenceBudget}=require('../dist/evidence/budget'),hash=inv.files[0].hash;
 const base={kind:'source_review',path:'a.ts',hash,result:'supports',details:''};
 const count=(o)=>Object.entries(o).reduce((n,[k,v])=>n+Buffer.byteLength(k)+Buffer.byteLength(v),0);
 const ev={...base,details:'x'.repeat(1048576-count(base))};checkEvidenceBudget([ev]);fail(()=>checkEvidenceBudget([{...ev,details:ev.details+'x'}]),'EVIDENCE_LIMIT');
 const n=buildNodeIndex([],inv),e=edge('structural_analysis',[ev]),s=validateGraphReferences({schema_version:1,edges:[e]},'structural_analysis',n);
 assert.equal(s.ok,false);assert.ok(['GRAPH_LIMIT','NOT_PERSISTABLE'].includes(s.diagnostics[0].code));
}));

const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {resolveProjectRoot}=require('../dist/infrastructure/paths'),{scanSourceInventory}=require('../dist/source/inventory');
const {buildNodeIndex}=require('../dist/graph/nodes'),{validateGraphReferences}=require('../dist/graph/validation');
const {mergeGraphDocuments}=require('../dist/graph/merge'),{createGraphIndex}=require('../dist/graph/index'),{traverseGraph}=require('../dist/graph/traversal');
async function fixture(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07d-'));try{for(const x of ['a','b','c','d','isolated'])await fs.writeFile(path.join(dir,`${x}.ts`),x);const inv=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]}),n=buildNodeIndex([],inv);
 const pairs=[['a','b'],['a','c'],['b','d'],['c','d'],['d','a'],['b','b']];const edges=pairs.map(([a,b])=>({from:`FILE:${a}.ts`,relation:'DEPENDS_ON',to:`FILE:${b}.ts`,origin:'structural_analysis',evidence:[]}));
 const s=validateGraphReferences({schema_version:1,edges},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[]},'semantic_review',n);assert.ok(s.ok&&k.ok);await fn(createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph)));}finally{await fs.rm(dir,{recursive:true,force:true});}}

test('iterative BFS preserves shortest deterministic parents, cycles and edge direction',async()=>fixture(async idx=>{
 const result=traverseGraph(idx,'FILE:a.ts');assert.equal(result.complete,true);assert.deepEqual(result.nodes.map(x=>[x.id,x.depth]),[['FILE:a.ts',0],['FILE:b.ts',1],['FILE:c.ts',1],['FILE:d.ts',2]]);assert.equal(result.nodes[3].parent.id,'FILE:b.ts');assert.equal(result.edges.length,6);
 const rev=traverseGraph(idx,'FILE:d.ts',{direction:'reverse'});assert.deepEqual(rev.nodes.map(x=>x.id),['FILE:d.ts','FILE:b.ts','FILE:c.ts','FILE:a.ts']);assert.equal(rev.edges[0].from,'FILE:b.ts');
 const both=traverseGraph(idx,'FILE:a.ts',{direction:'both'});assert.equal(both.nodes.find(x=>x.id==='FILE:d.ts').depth,1);assert.equal(both.edges.length,6);
 assert.equal(traverseGraph(idx,'FILE:isolated.ts',{maxDepth:0}).complete,true);
}));

test('bounds and options fail closed without getter invocation',async()=>fixture(async idx=>{
 assert.deepEqual(traverseGraph(idx,'FILE:a.ts',{maxDepth:0}).reasons,['depth']);
 assert.deepEqual(traverseGraph(idx,'FILE:a.ts',{maxNodes:1}).reasons,['nodes']);
 assert.deepEqual(traverseGraph(idx,'FILE:a.ts',{maxExaminedEdges:0}).reasons,['examined_edges']);
 assert.deepEqual(traverseGraph(idx,'FILE:a.ts',{maxReturnedEdges:0}).reasons,['returned_edges']);
 assert.equal(traverseGraph(idx,'FILE:a.ts',{relations:[]}).nodes.length,1);
 let calls=0;const bad={};Object.defineProperty(bad,'maxDepth',{enumerable:true,get(){calls++;throw Error('secret')}});assert.throws(()=>traverseGraph(idx,'FILE:a.ts',bad),{code:'INVALID_CONTRACT'});assert.equal(calls,0);
 for(const v of [-1,Infinity,NaN,1.2,65])assert.throws(()=>traverseGraph(idx,'FILE:a.ts',{maxDepth:v}),{code:'INVALID_CONTRACT'});
 assert.throws(()=>traverseGraph({},'FILE:a.ts'),{code:'INVALID_CONTRACT'});assert.throws(()=>traverseGraph(idx,'FILE:missing.ts'),{code:'NODE_NOT_FOUND'});assert.equal(traverseGraph(idx,'FILE:a.ts',{includeVerification:true}).verificationComplete,true);
}));

test('exact topology boundaries and filtered adjacency accounting',async()=>fixture(async idx=>{
 const full=traverseGraph(idx,'FILE:a.ts');assert.equal(full.nodes.length,4);assert.equal(full.edges.length,6);assert.equal(full.examinedEdges,6);
 assert.equal(traverseGraph(idx,'FILE:a.ts',{maxNodes:4,maxReturnedEdges:6,maxExaminedEdges:6}).complete,true);
 assert.ok(traverseGraph(idx,'FILE:a.ts',{maxNodes:3}).reasons.includes('nodes'));
 assert.ok(traverseGraph(idx,'FILE:a.ts',{maxReturnedEdges:5}).reasons.includes('returned_edges'));
 assert.ok(traverseGraph(idx,'FILE:a.ts',{maxExaminedEdges:5}).reasons.includes('examined_edges'));
 assert.equal(traverseGraph(idx,'FILE:a.ts',{maxDepth:2}).complete,true);assert.ok(traverseGraph(idx,'FILE:a.ts',{maxDepth:1}).reasons.includes('depth'));
 const filtered=traverseGraph(idx,'FILE:a.ts',{relations:[],maxExaminedEdges:2});assert.equal(filtered.examinedEdges,2);assert.equal(filtered.complete,true);
 const both=traverseGraph(idx,'FILE:b.ts',{direction:'both'});assert.equal(both.edges.length,6);assert.equal(both.examinedEdges,12);
 for(const r of [traverseGraph(idx,'FILE:a.ts',{maxNodes:2}),traverseGraph(idx,'FILE:a.ts',{maxReturnedEdges:1})]){const ids=new Set(r.nodes.map(n=>n.id));for(const e of r.edges){assert.ok(ids.has(e.from));assert.ok(ids.has(e.to));}for(const n of r.nodes)if(n.parent)assert.ok(ids.has(n.parent.id));}
}));

test('result bytes enforce exact inclusive boundary for isolated graph',async()=>fixture(async idx=>{
 let max=1000;for(let i=0;i<5;i++){const r=traverseGraph(idx,'FILE:isolated.ts',{maxResultBytes:max});const length=Buffer.byteLength(JSON.stringify(r));if(length===max)break;max=length;}
 const exact=traverseGraph(idx,'FILE:isolated.ts',{maxResultBytes:max});assert.equal(Buffer.byteLength(JSON.stringify(exact)),max);assert.throws(()=>traverseGraph(idx,'FILE:isolated.ts',{maxResultBytes:max-1}),{code:'GRAPH_LIMIT'});
 assert.throws(()=>traverseGraph(idx,'FILE:a.ts',{maxResultBytes:0}),{code:'GRAPH_LIMIT'});
}));

test('invalid options, limits, and start identities are controlled',async()=>fixture(async idx=>{
 for(const key of ['maxDepth','maxNodes','maxExaminedEdges','maxReturnedEdges','maxResultBytes','maxVerificationAttempts','maxVerificationReferences'])for(const v of [-1,NaN,Infinity,1.5,'1',null])assert.throws(()=>traverseGraph(idx,'FILE:a.ts',{[key]:v}),{code:'INVALID_CONTRACT'});
 for(const x of [{direction:'up'},{relations:['IMPORTS','IMPORTS']},{relations:['BAD']},{includeVerification:1},{unused:1},{maxNodes:0},{maxDepth:65},{maxNodes:1001},{maxExaminedEdges:10001},{maxReturnedEdges:2001},{maxResultBytes:1048577},{maxVerificationAttempts:33},{maxVerificationReferences:10001}])assert.throws(()=>traverseGraph(idx,'FILE:a.ts',x),{code:'INVALID_CONTRACT'});
 const sparse=new Array(1),extra=['IMPORTS'];extra.other=true;for(const relations of [sparse,extra])assert.throws(()=>traverseGraph(idx,'FILE:a.ts',{relations}),{code:'INVALID_CONTRACT'});
 const tooLarge='FEAT-'+'A'.repeat(1048576);assert.throws(()=>traverseGraph(idx,tooLarge),{code:'GRAPH_LIMIT'});assert.throws(()=>traverseGraph(idx,'FILE:../x'),{code:'INVALID_CONTRACT'});
 const ascii='FEAT-'+'A'.repeat(1048571);assert.throws(()=>traverseGraph(idx,ascii),{code:'NODE_NOT_FOUND'});
 const multi='FILE:'+'\u00e9'.repeat(524285)+'a';assert.throws(()=>traverseGraph(idx,multi),{code:'NODE_NOT_FOUND'});
}));

async function evidenceFixture(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07d-e-'));try{
 for(const x of ['a','b','c'])await fs.writeFile(path.join(dir,`${x}.ts`),x);const root=await resolveProjectRoot(dir),scope={include:['**'],exclude:[]},inv=await scanSourceInventory(root,scope),n=buildNodeIndex([],inv),hash=inv.files[0].hash;
 const support={kind:'source_review',path:'a.ts',hash,result:'supports',details:'D'},refute={...support,result:'refutes'};
 const source=[{from:'FILE:a.ts',relation:'IMPORTS',to:'FILE:b.ts',origin:'structural_analysis',evidence:[support]},{from:'FILE:b.ts',relation:'IMPORTS',to:'FILE:c.ts',origin:'structural_analysis',evidence:[]}];
 const semantic=[{from:'FILE:a.ts',relation:'IMPORTS',to:'FILE:b.ts',origin:'semantic_review',evidence:[support,refute]}];
 const s=validateGraphReferences({schema_version:1,edges:source},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:semantic},'semantic_review',n);assert.ok(s.ok&&k.ok);await fn({idx:createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph)),dir,root,scope,inv});
 }finally{await fs.rm(dir,{recursive:true,force:true});}}

test('verification is on-demand, once per selected edge, with independent budgets',async()=>evidenceFixture(async({idx})=>{
 const api=require('../dist/graph/verification'),orig=api.verifyUnifiedEdge;let calls=0;api.verifyUnifiedEdge=(...args)=>{calls++;return orig(...args);};
 try{
  const plain=traverseGraph(idx,'FILE:a.ts');assert.equal(calls,0);assert.equal(plain.verificationComplete,null);
  const verified=traverseGraph(idx,'FILE:a.ts',{includeVerification:true,direction:'both'});assert.equal(verified.complete,true);assert.equal(calls,2);assert.equal(verified.verificationAttempts,2);assert.equal(verified.verificationReferences,2);
  const first=verified.edges.find(e=>e.from==='FILE:a.ts');assert.equal(first.verification.status,'contradicted');assert.equal(first.verification.evidenceOrigins.length,2);assert.ok(first.verification.warnings.some(w=>w.code==='conflicting_evidence'));
  calls=0;const attempts=traverseGraph(idx,'FILE:a.ts',{includeVerification:true,maxVerificationAttempts:1});assert.equal(attempts.topologyComplete,true);assert.equal(attempts.verificationComplete,false);assert.equal(attempts.complete,false);assert.equal(calls,1);assert.equal(attempts.edges[1].verification.reason,'verification_attempts');
  calls=0;const references=traverseGraph(idx,'FILE:a.ts',{includeVerification:true,maxVerificationReferences:1});assert.equal(references.topologyComplete,true);assert.equal(references.verificationComplete,false);assert.equal(calls,0);assert.equal(references.edges[0].verification.reason,'verification_references');
  calls=0;const zero=traverseGraph(idx,'FILE:a.ts',{includeVerification:true,maxVerificationAttempts:0});assert.equal(calls,0);assert.equal(zero.edges[0].verification.reason,'verification_attempts');
 }finally{api.verifyUnifiedEdge=orig;}
}));

test('bounded traversal does not clone full adjacency before work guard',async()=>fixture(async idx=>{
 const api=require('../dist/graph/index'),original=api.traversalCursor,clone=global.structuredClone;let entries=0,clones=0;
 api.traversalCursor=(...args)=>{const cursor=original(...args);return {...cursor,entry(...a){entries++;return cursor.entry(...a);}};};global.structuredClone=(...args)=>{clones++;return clone(...args);};
 try{const r=traverseGraph(idx,'FILE:a.ts',{maxExaminedEdges:1});assert.equal(r.examinedEdges,1);assert.equal(entries,1);assert.equal(clones,0);assert.equal(r.complete,false);}finally{api.traversalCursor=original;global.structuredClone=clone;}
}));

test('result-byte-limited prefixes preserve graph integrity',async()=>fixture(async idx=>{
 for(let max=400;max<1800;max+=19){try{const r=traverseGraph(idx,'FILE:a.ts',{maxResultBytes:max});assert.ok(Buffer.byteLength(JSON.stringify(r))<=max);const ids=new Set(r.nodes.map(n=>n.id));for(const e of r.edges){assert.ok(ids.has(e.from));assert.ok(ids.has(e.to));}for(const n of r.nodes)if(n.parent)assert.ok(ids.has(n.parent.id));if(r.reasons.length)assert.equal(r.complete,false);}catch(e){assert.equal(e.code,'GRAPH_LIMIT');}}
}));

test('individual evidence limits remain distinct from traversal verification budgets',async()=>evidenceFixture(async({inv})=>{
 const n=buildNodeIndex([],inv),hash=inv.files[0].hash;
 const evidence=Array.from({length:25},(_,i)=>({kind:'source_review',path:'a.ts',hash,result:'supports',details:`D${i}`,inputs:Array.from({length:40},()=>({path:'a.ts',hash}))}));
 const edge={from:'FILE:a.ts',relation:'IMPORTS',to:'FILE:b.ts',origin:'structural_analysis',evidence};
 const s=validateGraphReferences({schema_version:1,edges:[edge]},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[]},'semantic_review',n);assert.ok(s.ok&&k.ok);
 const idx=createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph));const result=traverseGraph(idx,'FILE:a.ts',{includeVerification:true});
 assert.equal(result.topologyComplete,true);assert.equal(result.verificationComplete,false);assert.equal(result.complete,false);assert.equal(result.verificationAttempts,1);assert.equal(result.verificationReferences,1025);assert.equal(result.edges[0].verification.reason,'evidence_limit');assert.equal(result.edges[0].verification.status,undefined);
}));

test('result construction serializes no accumulated result per admission and outputs detached data',async()=>fixture(async idx=>{
 const old=JSON.stringify;let full=0;JSON.stringify=(...args)=>{const a=args[0];if(a&&typeof a==='object'&&Object.hasOwn(a,'nodes')&&Object.hasOwn(a,'edges')&&Object.hasOwn(a,'start'))full++;return old(...args);};
 const options={direction:'both',relations:['IMPORTS','DEPENDS_ON']};let result;
 try{result=traverseGraph(idx,'FILE:a.ts',options);assert.equal(full,2);}finally{JSON.stringify=old;}
 assert.deepEqual(options,{direction:'both',relations:['IMPORTS','DEPENDS_ON']});result.nodes[1].parent.id='modified';result.edges[0].origins.pop();result.limits.relations.pop();result.nodes.length=0;result.reasons.push('fake');
 const next=traverseGraph(idx,'FILE:a.ts',options);assert.equal(next.nodes[1].parent.id,'FILE:a.ts');assert.equal(next.edges[0].origins.length,1);assert.equal(next.reasons.length,0);
}));

test('real project traversal preserves verification provenance and snapshot semantics',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07d-integration-'));try{
  const native=require('node:fs'),{parseYaml}=require('../dist/infrastructure/yaml'),{makeIdentity}=require('../dist/contracts/identities');
  const record=parseYaml(native.readFileSync('tests/fixtures/valid/feature.yaml','utf8')), entries=[{path:'project-knowledge/features/a.yaml',record}];
  await fs.writeFile(path.join(dir,'a.ts'),'a');await fs.writeFile(path.join(dir,'b.ts'),'b');const root=await resolveProjectRoot(dir),scope={include:['**'],exclude:[]};
  const initial=await scanSourceInventory(root,scope),hash=initial.files.find(x=>x.path==='a.ts').hash,symbol=makeIdentity('symbol','a.ts','x');
  const support={kind:'source_review',path:'a.ts',hash,result:'supports',details:'D'},refutes={...support,result:'refutes'};
  function build(inv){const n=buildNodeIndex(entries,inv,[{id:symbol,kind:'symbol',source_hash:inv.files.find(x=>x.path==='a.ts').hash}]);const feature={from:record.id,relation:'IMPLEMENTED_AT',to:symbol};
   const s=validateGraphReferences({schema_version:1,edges:[{...feature,origin:'structural_analysis',evidence:[support]},{from:symbol,relation:'DECLARED_IN',to:'FILE:a.ts',origin:'structural_analysis',evidence:[]},{from:'FILE:a.ts',relation:'IMPORTS',to:'FILE:b.ts',origin:'structural_analysis',evidence:[]}]},'structural_analysis',n);
   const k=validateGraphReferences({schema_version:1,edges:[{...feature,origin:'semantic_review',evidence:[support,refutes]}]},'semantic_review',n);assert.ok(s.ok&&k.ok);return createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph));}
  const old=build(initial), before=await fs.readFile(path.join(dir,'a.ts'),'utf8');const restores=[];let reads=0,writes=0;
  function wrap(obj,name,write){const original=obj[name];if(typeof original!=='function')return;obj[name]=function(first,...args){if(typeof first==='string'&&path.resolve(first).startsWith(dir+path.sep)){if(write)writes++;else reads++;}return original.call(this,first,...args);};restores.push(()=>obj[name]=original);}
  for(const name of ['readFile','open','stat','lstat','readdir','opendir','realpath']){wrap(native,name,false);wrap(fs,name,false);}for(const name of ['readFileSync','openSync','statSync','lstatSync','readdirSync','realpathSync'])wrap(native,name,false);
  for(const name of ['writeFile','appendFile','rename','unlink','mkdir','rm']){wrap(native,name,true);wrap(fs,name,true);}for(const name of ['writeFileSync','appendFileSync','renameSync','unlinkSync','mkdirSync','rmSync'])wrap(native,name,true);
  try{const r=traverseGraph(old,record.id,{includeVerification:true});assert.deepEqual(r.nodes.map(x=>x.depth),[0,1,2,3]);assert.equal(r.edges[0].verification.status,'contradicted');assert.ok(r.edges[0].verification.evidenceOrigins.some(x=>x.origins.length===2));
   assert.equal(traverseGraph(old,'FILE:b.ts',{direction:'reverse'}).nodes.at(-1).id,record.id);assert.equal(traverseGraph(old,symbol,{direction:'both'}).nodes.length,4);
   assert.equal(traverseGraph(old,record.id,{relations:['IMPLEMENTED_AT']}).nodes.length,2);assert.equal(traverseGraph(old,record.id,{maxDepth:1}).topologyComplete,false);
   const v=traverseGraph(old,record.id,{includeVerification:true,maxVerificationAttempts:0});assert.equal(v.topologyComplete,true);assert.equal(v.verificationComplete,false);
  }finally{for(const restore of restores.reverse())restore();}
  assert.equal(reads,0);assert.equal(writes,0);assert.equal(await fs.readFile(path.join(dir,'a.ts'),'utf8'),before);
  await fs.writeFile(path.join(dir,'a.ts'),'changed');const next=build(await scanSourceInventory(root,scope));
  assert.equal(traverseGraph(next,record.id,{includeVerification:true}).edges[0].verification.status,'stale');assert.equal(traverseGraph(old,record.id,{includeVerification:true}).edges[0].verification.status,'contradicted');assert.equal(record.type,'feature');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('verification freshness matrix and explicit budget boundaries',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07d-matrix-'));try{
  for(const name of ['a','b','c','d','e','f','g'])await fs.writeFile(path.join(dir,`${name}.ts`),name);
  const inv=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]}),n=buildNodeIndex([],inv),hash=inv.files[0].hash,bad='sha256:'+'1'.repeat(64);
  const ev=(result,h=hash,p='a.ts')=>({kind:'source_review',path:p,hash:h,result,details:result});
  const inputs=[['b',[ev('supports')]],['c',[ev('refutes')]],['d',[ev('partial')]],['e',[ev('supports',bad)]],['f',[ev('supports',hash,'missing.ts')]],['g',[ev('inconclusive')]]];
  const items=inputs.map(([to,evidence])=>({from:'FILE:a.ts',relation:'IMPORTS',to:`FILE:${to}.ts`,origin:'structural_analysis',evidence}));
  const s=validateGraphReferences({schema_version:1,edges:items},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[]},'semantic_review',n);assert.ok(s.ok&&k.ok);const idx=createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph));
  const result=traverseGraph(idx,'FILE:a.ts',{includeVerification:true,maxVerificationAttempts:6,maxVerificationReferences:6});
  assert.equal(result.complete,true);assert.equal(result.verificationAttempts,6);assert.equal(result.verificationReferences,6);
  assert.deepEqual(result.edges.map(x=>x.verification.status),['verified','contradicted','partially_verified','stale','stale','unverified']);
  for(const [i,code] of [[3,'stale_evidence'],[4,'unknown_evidence'],[5,'inconclusive_evidence']])assert.ok(result.edges[i].verification.warnings.some(w=>w.code===code&&w.evidence_index===0));
  assert.equal(traverseGraph(idx,'FILE:a.ts',{includeVerification:true,maxVerificationAttempts:5,maxVerificationReferences:6}).verificationComplete,false);
  assert.equal(traverseGraph(idx,'FILE:a.ts',{includeVerification:true,maxVerificationAttempts:6,maxVerificationReferences:5}).edges[5].verification.reason,'verification_references');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('hostile option wrappers and permutation determinism',async()=>fixture(async idx=>{
 let calls=0;const badArray=['IMPORTS'];Object.defineProperty(badArray,'0',{enumerable:true,get(){calls++;throw Error('PRIVATE');}});const symbolic={};symbolic[Symbol('secret')]=1;
 for(const input of [null,[],Object.create({x:1}),symbolic,{relations:badArray},{relations:[new String('IMPORTS')]}])assert.throws(()=>traverseGraph(idx,'FILE:a.ts',input),{code:'INVALID_CONTRACT'});assert.equal(calls,0);
 const a=traverseGraph(idx,'FILE:a.ts',{relations:['IMPORTS','DEPENDS_ON']}),b=traverseGraph(idx,'FILE:a.ts',{relations:['DEPENDS_ON','IMPORTS']});assert.deepEqual(a,b);
 const forged={get node(){calls++;throw Error('PRIVATE')}};assert.throws(()=>traverseGraph(forged,'FILE:a.ts'),{code:'INVALID_CONTRACT'});assert.equal(calls,0);
}));

test('verification output byte limits remain explicit and bounded',async()=>evidenceFixture(async({idx})=>{
 for(let max=500;max<2400;max+=23){try{const r=traverseGraph(idx,'FILE:a.ts',{includeVerification:true,maxResultBytes:max});assert.ok(Buffer.byteLength(JSON.stringify(r))<=max);const ids=new Set(r.nodes.map(n=>n.id));for(const e of r.edges){assert.ok(ids.has(e.from)&&ids.has(e.to));assert.ok(e.verification);}if(r.verificationComplete===false||r.topologyComplete===false)assert.equal(r.complete,false);}catch(e){assert.equal(e.code,'GRAPH_LIMIT');}}
}));

test('exact byte budget preserves full reachable graph and a smaller budget is explicit',async()=>fixture(async idx=>{
 let max=10000;for(let i=0;i<5;i++){const r=traverseGraph(idx,'FILE:a.ts',{maxResultBytes:max});const size=Buffer.byteLength(JSON.stringify(r));if(size===max)break;max=size;}
 const exact=traverseGraph(idx,'FILE:a.ts',{maxResultBytes:max});assert.equal(Buffer.byteLength(JSON.stringify(exact)),max);assert.equal(exact.complete,true);
 const smaller=traverseGraph(idx,'FILE:a.ts',{maxResultBytes:max-1});assert.equal(smaller.complete,false);assert.ok(smaller.reasons.includes('result_bytes'));assert.ok(Buffer.byteLength(JSON.stringify(smaller))<=max-1);
}));

test('edge and relation filter permutations do not change BFS results',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07d-order-'));try{
  for(const x of ['a','b','c'])await fs.writeFile(path.join(dir,`${x}.ts`),x);const inv=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]}),n=buildNodeIndex([],inv);
  const edges=[{from:'FILE:a.ts',relation:'IMPORTS',to:'FILE:b.ts',origin:'structural_analysis',evidence:[]},{from:'FILE:a.ts',relation:'DEPENDS_ON',to:'FILE:b.ts',origin:'structural_analysis',evidence:[]},{from:'FILE:a.ts',relation:'DEPENDS_ON',to:'FILE:c.ts',origin:'structural_analysis',evidence:[]}];
  function build(items){const s=validateGraphReferences({schema_version:1,edges:items},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[]},'semantic_review',n);assert.ok(s.ok&&k.ok);return createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph));}
  const a=traverseGraph(build(edges),'FILE:a.ts',{relations:['IMPORTS','DEPENDS_ON']}), b=traverseGraph(build([...edges].reverse()),'FILE:a.ts',{relations:['DEPENDS_ON','IMPORTS']});
  assert.deepEqual(a,b);assert.equal(a.edges.length,3);assert.deepEqual(a.nodes.map(x=>x.id),['FILE:a.ts','FILE:b.ts','FILE:c.ts']);assert.equal(a.nodes[1].parent.relation,'DEPENDS_ON');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

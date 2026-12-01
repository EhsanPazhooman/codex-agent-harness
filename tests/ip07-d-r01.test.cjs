const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {resolveProjectRoot}=require('../dist/infrastructure/paths'),{scanSourceInventory}=require('../dist/source/inventory');
const {buildNodeIndex}=require('../dist/graph/nodes'),{validateGraphReferences}=require('../dist/graph/validation');
const {mergeGraphDocuments}=require('../dist/graph/merge'),{createGraphIndex}=require('../dist/graph/index'),{traverseGraph}=require('../dist/graph/traversal');
async function fixture(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07d-r01-'));try{
 for(let i=0;i<70;i++)await fs.writeFile(path.join(dir,`f${String(i).padStart(2,'0')}.ts`),String(i));
 const inv=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]}),n=buildNodeIndex([],inv);
 const edges=[['f00','f01'],['f01','f02']].map(([a,b])=>({from:`FILE:${a}.ts`,relation:'IMPORTS',to:`FILE:${b}.ts`,origin:'structural_analysis',evidence:[]}));
 const s=validateGraphReferences({schema_version:1,edges},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[]},'semantic_review',n);assert.ok(s.ok&&k.ok);await fn(createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph)),inv);
 }finally{await fs.rm(dir,{recursive:true,force:true});}}
function invariant(result,max){const expected=result.edges.every(e=>e.verification?.available===true);assert.equal(result.verificationComplete,expected);assert.equal(result.complete,result.topologyComplete&&expected);assert.ok(Buffer.byteLength(JSON.stringify(result))<=max);const ids=new Set(result.nodes.map(n=>n.id));for(const e of result.edges){assert.ok(e.verification);assert.ok(ids.has(e.from)&&ids.has(e.to));}for(const n of result.nodes)if(n.parent){assert.ok(ids.has(n.parent.id));assert.ok(result.edges.some(e=>e.discovery&&e.from===n.parent.from&&e.relation===n.parent.relation&&e.to===n.parent.to));}}
const run=(idx,max)=>traverseGraph(idx,'FILE:f00.ts',{includeVerification:true,maxVerificationAttempts:1,maxResultBytes:max});

test('D-F01 reproductions reconcile retained-edge completeness without refunding work',async()=>fixture(async idx=>{
 const a=run(idx,1223),b=run(idx,776);invariant(a,1223);invariant(b,776);
 assert.equal(a.edges.length,1);assert.equal(a.edges[0].verification.available,true);assert.equal(a.edges[0].verification.status,'unverified');assert.equal(a.verificationAttempts,1);assert.equal(a.verificationReferences,0);assert.equal(a.verificationComplete,true);assert.equal(a.topologyComplete,false);assert.equal(a.complete,false);
 assert.equal(b.edges.length,0);assert.equal(b.verificationAttempts,1);assert.equal(b.verificationReferences,0);assert.equal(b.verificationComplete,true);assert.equal(b.topologyComplete,false);assert.equal(b.complete,false);
 console.log(`D-F01 after A ${Buffer.byteLength(JSON.stringify(a))} bytes; B ${Buffer.byteLength(JSON.stringify(b))} bytes`);
}));

test('1400 byte budgets preserve independent completeness and graph integrity invariants',async()=>fixture(async idx=>{
 let passed=0,limited=0,violations=0;const old=JSON.stringify;let full=0;
 JSON.stringify=(...args)=>{const a=args[0];if(a&&typeof a==='object'&&Object.hasOwn(a,'nodes')&&Object.hasOwn(a,'edges')&&Object.hasOwn(a,'start'))full++;return old(...args);};
 try{for(let max=400;max<1800;max++){try{const before=full,result=run(idx,max);assert.ok(full-before<=2);const expected=result.edges.every(e=>e.verification?.available===true);if(result.verificationComplete!==expected)violations++;invariant(result,max);passed++;}catch(e){if(e.code!=='GRAPH_LIMIT')throw e;limited++;}}}finally{JSON.stringify=old;}
 assert.equal(violations,0);assert.equal(passed+limited,1400);assert.ok(passed>0&&limited>0);assert.ok(full<=2800+passed);
 console.log(`D-F01 sweep ${passed} results, ${limited} controlled limits, ${violations} violations, ${full} whole-result serializations`);
}));

test('retained verification completeness is independent of topology and budget reasons',async()=>fixture(async idx=>{
 const completed=traverseGraph(idx,'FILE:f00.ts',{includeVerification:true});assert.equal(completed.topologyComplete,true);assert.equal(completed.verificationComplete,true);assert.equal(completed.edges[0].verification.status,'unverified');
 const attempts=traverseGraph(idx,'FILE:f00.ts',{includeVerification:true,maxVerificationAttempts:1});assert.equal(attempts.topologyComplete,true);assert.equal(attempts.verificationComplete,false);assert.equal(attempts.edges[1].verification.reason,'verification_attempts');
 const incomplete=traverseGraph(idx,'FILE:f00.ts',{includeVerification:true,maxDepth:1,maxVerificationAttempts:0});assert.equal(incomplete.topologyComplete,false);assert.equal(incomplete.verificationComplete,false);assert.equal(incomplete.edges[0].verification.reason,'verification_attempts');
 const isolated=traverseGraph(idx,'FILE:f69.ts',{includeVerification:true});assert.equal(isolated.verificationComplete,true);assert.equal(isolated.complete,true);assert.equal(isolated.edges.length,0);
 const disabled=traverseGraph(idx,'FILE:f00.ts');assert.equal(disabled.verificationComplete,null);assert.ok(disabled.edges.every(e=>e.verification===undefined));
}));

test('retained evidence-limit, reference-limit and provenance outcomes remain distinct',async()=>fixture(async(idx,inv)=>{
 const n=buildNodeIndex([],inv),hash=inv.files[0].hash,base={kind:'source_review',path:'f00.ts',hash,result:'supports',details:'D'},refute={...base,result:'refutes'};
 const edge={from:'FILE:f00.ts',relation:'IMPORTS',to:'FILE:f01.ts'},structural={...edge,origin:'structural_analysis',evidence:[base]},semantic={...edge,origin:'semantic_review',evidence:[base,refute]};
 const s=validateGraphReferences({schema_version:1,edges:[structural]},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[semantic]},'semantic_review',n);assert.ok(s.ok&&k.ok);const graph=createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph));
 const selected=traverseGraph(graph,edge.from,{includeVerification:true});assert.equal(selected.verificationComplete,true);assert.equal(selected.edges[0].verification.status,'contradicted');assert.ok(selected.edges[0].verification.warnings.some(w=>w.code==='conflicting_evidence'));assert.ok(selected.edges[0].verification.evidenceOrigins.some(x=>x.origins.length===2));
 const refs=traverseGraph(graph,edge.from,{includeVerification:true,maxVerificationReferences:1});assert.equal(refs.topologyComplete,true);assert.equal(refs.verificationComplete,false);assert.equal(refs.edges[0].verification.reason,'verification_references');assert.equal(refs.verificationAttempts,0);
 const evidence=Array.from({length:25},(_,i)=>({...base,details:`D${i}`,inputs:Array.from({length:40},()=>({path:'f00.ts',hash}))}));
 const large=validateGraphReferences({schema_version:1,edges:[{...structural,evidence}]},'structural_analysis',n),empty=validateGraphReferences({schema_version:1,edges:[]},'semantic_review',n);assert.ok(large.ok&&empty.ok);
 const exhausted=traverseGraph(createGraphIndex(n,mergeGraphDocuments(large.graph,empty.graph)),edge.from,{includeVerification:true});assert.equal(exhausted.topologyComplete,true);assert.equal(exhausted.verificationComplete,false);assert.equal(exhausted.edges[0].verification.reason,'evidence_limit');assert.equal(exhausted.verificationAttempts,1);assert.equal(exhausted.verificationReferences,1025);
}));

test('edge-removal work is linear and previously performed references are not refunded',async()=>fixture(async(idx,inv)=>{
 const n=buildNodeIndex([],inv),hash=inv.files[0].hash,evidence={kind:'source_review',path:'f00.ts',hash,result:'supports',details:'D'};
 const edges=Array.from({length:69},(_,i)=>({from:`FILE:f${String(i).padStart(2,'0')}.ts`,relation:'IMPORTS',to:`FILE:f${String(i+1).padStart(2,'0')}.ts`,origin:'structural_analysis',evidence:[evidence]}));
 const s=validateGraphReferences({schema_version:1,edges},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[]},'semantic_review',n);assert.ok(s.ok&&k.ok);const graph=createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph));
 let found=false;for(let max=400;max<1300;max++){try{const r=traverseGraph(graph,'FILE:f00.ts',{includeVerification:true,maxResultBytes:max});invariant(r,max);if(r.edges.length===0&&r.verificationAttempts>0){assert.equal(r.verificationReferences,1);found=true;break;}}catch(e){if(e.code!=='GRAPH_LIMIT')throw e;}}assert.equal(found,true);
 const original=JSON.stringify;let full=0,individual=0;JSON.stringify=(...args)=>{const a=args[0];if(a&&typeof a==='object'&&Object.hasOwn(a,'start')&&Object.hasOwn(a,'edges'))full++;if(a&&typeof a==='object'&&Object.hasOwn(a,'discovery')&&Object.hasOwn(a,'origins'))individual++;return original(...args);};
 try{const r=traverseGraph(graph,'FILE:f00.ts',{includeVerification:true,maxResultBytes:5000,maxVerificationAttempts:32});assert.ok(r.edges.length>0);assert.equal(full,2);assert.ok(individual<8*69);console.log(`D-F01 long-chain output ${r.edges.length} edges, ${full} whole-result and ${individual} individual-edge serializations`);}finally{JSON.stringify=original;}
}));

const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),yaml=require('yaml');
const {resolveProjectRoot}=require('../dist/infrastructure/paths');
const {scanSourceInventory}=require('../dist/source/inventory');
const {buildNodeIndex}=require('../dist/graph/nodes');
const {validateGraphReferences}=require('../dist/graph/validation');
const {makeIdentity}=require('../dist/contracts/identities');
const {createKnowledgeIndex}=require('../dist/knowledge/index');
async function fixture(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07-r01-'));try{for(const p of ['a.ts','b.ts','x#y.ts'])await fs.writeFile(path.join(dir,p),'source');const inv=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]});await fn(inv);}finally{await fs.rm(dir,{recursive:true,force:true});}}
const entry=(i,description='D')=>({path:`project-knowledge/features/${i}.yaml`,record:{schema_version:1,id:`FEAT-${i}`,type:'feature',title:'T',description,evidence:[]}});
function measure(fn){const old=yaml.stringify;let calls=0,bytes=0;yaml.stringify=(...args)=>{calls++;const result=old(...args);bytes+=Buffer.byteLength(result);return result;};try{fn();}finally{yaml.stringify=old;}return {calls,bytes};}
const fails=(fn,code)=>assert.throws(fn,e=>e.code===code&&!e.message.includes('PRIVATE'));

test('A-F01: early aggregate accounting bounds serialization and preserves index behavior',async()=>fixture(async inv=>{
 const shared='A'.repeat(500000),many=Array.from({length:40},(_,i)=>entry(i,shared));
 let result;const direct=measure(()=>fails(()=>createKnowledgeIndex(many),'KNOWLEDGE_LIMIT'));
 const graph=measure(()=>fails(()=>{result=buildNodeIndex(many,inv)},'KNOWLEDGE_LIMIT'));
 assert.equal(result,undefined);assert.equal(direct.calls,34);assert.equal(graph.calls,36);assert.ok(graph.bytes < direct.bytes+10000);assert.ok(graph.bytes<18000000);
 const small=measure(()=>assert.equal(buildNodeIndex([entry(0),entry(1)],inv).all().length,5));assert.equal(small.calls,5);
 const bad={...entry(0),extra:1};const invalid=measure(()=>fails(()=>buildNodeIndex([bad],inv),'INVALID_CONTRACT'));assert.equal(invalid.calls,2);
 console.log(`A-F01 direct ${direct.calls} calls ${direct.bytes} bytes; graph ${graph.calls} calls ${graph.bytes} bytes`);
}));

test('A-F02: confirmed structural and byte limits differ from malformed data',async()=>fixture(async inv=>{
 const req={path:'project-knowledge/requirements/a.yaml',record:{schema_version:1,id:'REQ-A',type:'requirement',title:'T',description:'D',evidence:[],status:'draft',acceptance_criteria:['ok']}};
 const nodes=structuredClone(req);nodes.record.acceptance_criteria=Array(10001).fill('x');let returned;
 fails(()=>{returned=buildNodeIndex([nodes],inv)},'GRAPH_LIMIT');assert.equal(returned,undefined);
 const deep=structuredClone(req);let current=deep.record;for(let i=0;i<65;i++)current=current.extra={};fails(()=>buildNodeIndex([deep],inv),'GRAPH_LIMIT');
 const malformed=structuredClone(req);malformed.record.acceptance_criteria='x';fails(()=>buildNodeIndex([malformed],inv),'INVALID_CONTRACT');
 let getterCalls=0;const accessor=structuredClone(req);Object.defineProperty(accessor.record,'title',{enumerable:true,get(){getterCalls++;return 'PRIVATE';}});fails(()=>buildNodeIndex([accessor],inv),'INVALID_CONTRACT');assert.equal(getterCalls,0);
 const large=structuredClone(req);large.record.description='X'.repeat(1048577);fails(()=>buildNodeIndex([large],inv),'NOT_PERSISTABLE');
 assert.ok(buildNodeIndex([req],inv).get('REQ-A'));
 const original=yaml.stringify;let attempts=0;yaml.stringify=(...args)=>{if (++attempts===3)throw Error('PRIVATE');return original(...args);};try{fails(()=>buildNodeIndex([req],inv),'NOT_PERSISTABLE');}finally{yaml.stringify=original;}
}));

test('A-F03: declared location must equal the encoded parent for symbols and tests',async()=>fixture(async inv=>{
 const observations=[];for(const [kind,p,detail] of [['symbol','a.ts','x'],['test','a.ts','test'],['test','a.ts',undefined],['symbol','x#y.ts','x']]) observations.push({kind,id:makeIdentity(kind,p,detail),source_hash:inv.files.find(f=>f.path===p).hash});
 const idx=buildNodeIndex([],inv,observations);
 for(const origin of ['semantic_review','structural_analysis'])for(const o of observations){
  const parsed=require('../dist/contracts/identities').parseIdentity(o.id), expected=makeIdentity('source_file',parsed.path);
  const edge={from:o.id,relation:'DECLARED_IN',to:expected,origin,evidence:[]};
  assert.equal(validateGraphReferences({schema_version:1,edges:[edge]},origin,idx).ok,true);
  for(const wrong of ['FILE:b.ts','FILE:A.ts']){const result=validateGraphReferences({schema_version:1,edges:[{...edge,to:wrong}]},origin,idx);assert.equal(result.ok,false);assert.equal(result.graph,undefined);assert.ok(result.diagnostics.some(x=>x.code==='DECLARATION_PARENT_MISMATCH'));assert.ok(!JSON.stringify(result).includes(o.id));}
 }
 const allowed={from:'FILE:a.ts',relation:'IMPORTS',to:'FILE:b.ts',origin:'structural_analysis',evidence:[]};assert.equal(validateGraphReferences({schema_version:1,edges:[allowed]},'structural_analysis',idx).ok,true);
}));

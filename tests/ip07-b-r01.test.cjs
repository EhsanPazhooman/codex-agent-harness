const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),yaml=require('yaml');
const identities=require('../dist/contracts/identities');
const {resolveProjectRoot}=require('../dist/infrastructure/paths'),{scanSourceInventory}=require('../dist/source/inventory');
const {buildNodeIndex}=require('../dist/graph/nodes'),{validateGraphReferences}=require('../dist/graph/validation');
const {mergeGraphDocuments}=require('../dist/graph/merge'),{createGraphIndex}=require('../dist/graph/index');
async function fixture(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07-b-r01-'));try{
 await fs.writeFile(path.join(dir,'a.ts'),'a');await fs.writeFile(path.join(dir,'b.ts'),'b');
 const inv=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]}),n=buildNodeIndex([],inv);
 const edge={from:'FILE:a.ts',relation:'IMPORTS',to:'FILE:b.ts',origin:'structural_analysis',evidence:[]};
 const s=validateGraphReferences({schema_version:1,edges:[edge]},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:[]},'semantic_review',n);
 assert.ok(s.ok&&k.ok);await fn(createGraphIndex(n,mergeGraphDocuments(s.graph,k.graph)));
}finally{await fs.rm(dir,{recursive:true,force:true});}}
const fails=(fn,code)=>assert.throws(fn,e=>e.code===code&&!e.message.includes('PRIVATE'));

test('oversized lookup fails before parse, tuple serialization or cloning',async()=>fixture(async idx=>{
 const huge='FEAT-'+'A'.repeat(8*1024*1024);assert.equal(Buffer.byteLength(huge),8388613);
 const origParse=identities.parseIdentity,origJson=JSON.stringify,origClone=global.structuredClone,origYaml=yaml.stringify;
 let parses=0,tuples=0,tupleBytes=0,clones=0,yamls=0;
 identities.parseIdentity=(...args)=>{parses++;return origParse(...args);};
 JSON.stringify=(...args)=>{const result=origJson(...args);if(Array.isArray(args[0])){tuples++;tupleBytes+=Buffer.byteLength(result);}return result;};
 global.structuredClone=(...args)=>{clones++;return origClone(...args);};yaml.stringify=(...args)=>{yamls++;return origYaml(...args);};
 try{
  for(const fn of [()=>idx.edge(huge,'IMPLEMENTED_AT','FILE:a.ts'),()=>idx.edge('FILE:a.ts','IMPORTS',huge),()=>idx.node(huge),()=>idx.outgoing(huge),()=>idx.incoming(huge)])fails(fn,'GRAPH_LIMIT');
  assert.deepEqual({parses,tuples,tupleBytes,clones,yamls},{parses:0,tuples:0,tupleBytes:0,clones:0,yamls:0});
  assert.equal(idx.edge('FILE:a.ts','IMPORTS','FILE:absent.ts'),undefined);assert.ok(parses>0);assert.equal(tuples,0);assert.equal(clones,0);
  parses=0;assert.equal(idx.edge('FILE:a.ts','IMPORTS','FILE:b.ts').to,'FILE:b.ts');assert.equal(parses,2);assert.equal(clones,1);assert.equal(tuples,0);assert.equal(yamls,0);
 }finally{identities.parseIdentity=origParse;JSON.stringify=origJson;global.structuredClone=origClone;yaml.stringify=origYaml;}
}));

test('inclusive UTF-8 boundaries and valid absent identities',async()=>fixture(async idx=>{
 const ascii='FEAT-'+'A'.repeat(1048576-5), over=ascii+'A';assert.equal(Buffer.byteLength(ascii),1048576);
 assert.equal(idx.node(ascii),undefined);assert.equal(idx.edge(ascii,'IMPLEMENTED_AT','FILE:a.ts'),undefined);assert.deepEqual(idx.outgoing(ascii),[]);assert.deepEqual(idx.incoming(ascii),[]);
 for(const fn of [()=>idx.node(over),()=>idx.edge(over,'IMPLEMENTED_AT','FILE:a.ts'),()=>idx.edge('FILE:a.ts','IMPORTS',over),()=>idx.outgoing(over),()=>idx.incoming(over)])fails(fn,'GRAPH_LIMIT');
 const multi='FILE:'+'\u00e9'.repeat(524285)+'a';assert.equal(Buffer.byteLength(multi),1048576);
 assert.equal(idx.node(multi),undefined);assert.equal(idx.edge('FILE:a.ts','IMPORTS',multi),undefined);fails(()=>idx.incoming(multi+'a'),'GRAPH_LIMIT');
}));

test('runtime types, malformed identities and relation semantics remain controlled',async()=>fixture(async idx=>{
 let calls=0;const bad={get [Symbol.toPrimitive](){calls++;throw Error('PRIVATE');},get toString(){calls++;throw Error('PRIVATE');}};
 for(const value of [null,undefined,123,bad,Symbol('x')])for(const fn of [()=>idx.node(value),()=>idx.edge(value,'IMPORTS','FILE:b.ts'),()=>idx.edge('FILE:a.ts','IMPORTS',value),()=>idx.outgoing(value),()=>idx.incoming(value)])fails(fn,'INVALID_CONTRACT');
 assert.equal(calls,0);fails(()=>idx.node('FILE:../private'),'INVALID_CONTRACT');fails(()=>idx.edge('FILE:a.ts',undefined,'FILE:b.ts'),'INVALID_CONTRACT');fails(()=>idx.edge('FILE:a.ts','BAD','FILE:b.ts'),'INVALID_CONTRACT');
 assert.equal(idx.node('FILE:a.ts').id,'FILE:a.ts');assert.equal(idx.edge('FILE:a.ts','IMPORTS','FILE:b.ts').to,'FILE:b.ts');
 assert.deepEqual(idx.outgoing('FILE:a.ts','IMPORTS').map(x=>x.to),['FILE:b.ts']);assert.equal(idx.incoming('FILE:b.ts','IMPORTS')[0].from,'FILE:a.ts');
 const edge=idx.edge('FILE:a.ts','IMPORTS','FILE:b.ts');edge.from='FILE:b.ts';edge.origins.pop();assert.equal(idx.edge('FILE:a.ts','IMPORTS','FILE:b.ts').from,'FILE:a.ts');
 const arr=idx.outgoing('FILE:a.ts');arr.length=0;assert.equal(idx.outgoing('FILE:a.ts').length,1);
}));

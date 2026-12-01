const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {resolveProjectRoot}=require('../dist/infrastructure/paths');
const {scanSourceInventory}=require('../dist/source/inventory');
const {buildNodeIndex}=require('../dist/graph/nodes');
const {validateGraphReferences}=require('../dist/graph/validation');
const {makeIdentity}=require('../dist/contracts/identities');

test('owned graph nodes and reference validation use real hashed observations',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07-'));
 try {
  await fs.writeFile(path.join(dir,'a.ts'),'export const a=1;');
  const inventory=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]});
  const file=makeIdentity('source_file','a.ts'), sym=makeIdentity('symbol','a.ts','a');
  const nodes=buildNodeIndex([],inventory,[{id:sym,kind:'symbol',source_hash:inventory.files[0].hash}]);
  assert.deepEqual(nodes.all().map(n=>n.id),[file,sym]);
  nodes.get(file).id='modified'; assert.equal(nodes.get(file).id,file);
  const edge={from:sym,relation:'DECLARED_IN',to:file,origin:'structural_analysis',evidence:[]};
  const doc={schema_version:1,edges:[edge]};
  const valid=validateGraphReferences(doc,'structural_analysis',nodes); assert.equal(valid.ok,true);
  edge.to='FILE:other.ts'; assert.equal(valid.graph.document().edges[0].to,file);
  const duplicate=validateGraphReferences({schema_version:1,edges:[valid.graph.document().edges[0],valid.graph.document().edges[0]]},'structural_analysis',nodes);
  assert.equal(duplicate.ok,false); assert.ok(duplicate.diagnostics.some(x=>x.code==='DUPLICATE_EDGE'));
  assert.equal(validateGraphReferences(doc,'semantic_review',nodes).ok,false);
  assert.throws(()=>buildNodeIndex([],inventory,[{id:sym,kind:'symbol',source_hash:'wrong'}]));
  assert.throws(()=>buildNodeIndex([],inventory,[{id:sym,kind:'symbol'},{id:sym,kind:'symbol'}]));
  assert.equal(validateGraphReferences({schema_version:1,edges:[{...edge,to:'FILE:missing.ts'}]},'structural_analysis',nodes).ok,false);
 } finally {await fs.rm(dir,{recursive:true,force:true});}
});

test('merge preserves both origins and detached evidence',async()=>{
 const {mergeGraphDocuments}=require('../dist/graph/merge');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07-merge-'));
 try {
  await fs.writeFile(path.join(dir,'a.ts'),'a');
  const inventory=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]});
  const nodes=buildNodeIndex([],inventory);
  const evidence={kind:'source_review',path:'a.ts',hash:inventory.files[0].hash,result:'supports',details:'review'};
  const edge={from:'FILE:a.ts',relation:'IMPORTS',to:'FILE:a.ts',origin:'structural_analysis',evidence:[evidence]};
  const a=validateGraphReferences({schema_version:1,edges:[edge]},'structural_analysis',nodes);
  const b=validateGraphReferences({schema_version:1,edges:[{...edge,origin:'semantic_review'}]},'semantic_review',nodes);
  assert.ok(a.ok && b.ok);
  const merged=mergeGraphDocuments(a.graph,b.graph), edges=merged.edges();
  assert.equal(edges.length,1); assert.deepEqual(edges[0].origins,['semantic_review','structural_analysis']);
  assert.equal(edges[0].evidence.length,1); assert.equal(edges[0].evidence[0].origins.length,2);
  edges[0].evidence[0].evidence.details='changed'; assert.equal(merged.edges()[0].evidence[0].evidence.details,'review');
 } finally {await fs.rm(dir,{recursive:true,force:true});}
});

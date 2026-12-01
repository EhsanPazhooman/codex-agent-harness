const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),yaml=require('yaml');
const {resolveProjectRoot}=require('../dist/infrastructure/paths'),{scanSourceInventory}=require('../dist/source/inventory');
const {buildNodeIndex}=require('../dist/graph/nodes'),{validateGraphReferences}=require('../dist/graph/validation');
const {mergeGraphDocuments}=require('../dist/graph/merge'),{createGraphIndex}=require('../dist/graph/index');
const edge=(from,relation,to,origin,evidence=[])=>({from,relation,to,origin,evidence});
function validate(edges,origin,nodes){const result=validateGraphReferences({schema_version:1,edges},origin,nodes);assert.equal(result.ok,true,JSON.stringify(result));return result.graph;}
const failure=fn=>assert.throws(fn,{code:'INVALID_CONTRACT'});
async function fixture(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07-b-'));try{await fs.writeFile(path.join(dir,'a.ts'),'a');await fs.writeFile(path.join(dir,'b.ts'),'b');const root=await resolveProjectRoot(dir), scope={include:['**'],exclude:[]};let inv=await scanSourceInventory(root,scope);await fn({dir,root,scope,inv});}finally{await fs.rm(dir,{recursive:true,force:true});}}

test('B-F01: exact validated context survives merge and indexing',async()=>fixture(async({dir,root,scope,inv})=>{
 const a=buildNodeIndex([],inv),equal=buildNodeIndex([],inv),structural=edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis');
 const s=validate([structural],'structural_analysis',a),same=validate([],'semantic_review',a),other=validate([],'semantic_review',equal);
 assert.equal(createGraphIndex(a,mergeGraphDocuments(s,same)).outgoing('FILE:a.ts').length,1);
 failure(()=>mergeGraphDocuments(s,other));failure(()=>createGraphIndex(equal,mergeGraphDocuments(s,same)));
 await fs.writeFile(path.join(dir,'a.ts'),'changed');const updated=await scanSourceInventory(root,scope), b=buildNodeIndex([],updated);
 const fresh=validate([],'semantic_review',b);failure(()=>mergeGraphDocuments(s,fresh));
 let getter=0;const forged={};Object.defineProperty(forged,'origin',{get(){getter++;throw Error('PRIVATE')}});
 for(const fn of [()=>mergeGraphDocuments(forged,same),()=>mergeGraphDocuments(s,undefined),()=>mergeGraphDocuments(same,s),()=>createGraphIndex(a,forged),()=>createGraphIndex(forged,mergeGraphDocuments(s,same))])failure(fn);
 assert.equal(getter,0);
}));

test('merge evidence and private adjacency are deterministic and detached',async()=>fixture(async({inv})=>{
 const nodes=buildNodeIndex([],inv);const h=inv.files[0].hash;
 const support={kind:'source_review',path:'a.ts',hash:h,result:'supports',details:'D'};
 const reorder={details:'D',result:'supports',hash:h,path:'a.ts',kind:'source_review'};
 const refute={...support,result:'refutes'},partial={...support,result:'partial'},inconclusive={...support,result:'inconclusive'};
 const one=edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis',[support,refute,partial]);
 const two=edge('FILE:a.ts','IMPORTS','FILE:b.ts','semantic_review',[reorder,inconclusive]);
 const cycle=edge('FILE:b.ts','DEPENDS_ON','FILE:a.ts','structural_analysis'), loop=edge('FILE:a.ts','DEPENDS_ON','FILE:a.ts','semantic_review');
 const s=validate([one,cycle],'structural_analysis',nodes), k=validate([two,loop],'semantic_review',nodes);
 const graph=mergeGraphDocuments(s,k),out=graph.edges();assert.equal(out.length,3);
 const shared=out.find(x=>x.relation==='IMPORTS');assert.deepEqual(shared.origins,['semantic_review','structural_analysis']);assert.equal(shared.evidence.length,4);
 assert.deepEqual(shared.evidence.find(x=>x.evidence.result==='supports').origins,['semantic_review','structural_analysis']);
 assert.deepEqual(graph.edges(),mergeGraphDocuments(validate([cycle,one],'structural_analysis',nodes),validate([loop,two],'semantic_review',nodes)).edges());
 const idx=createGraphIndex(nodes,graph);assert.equal(idx.node('FILE:a.ts').kind,'source_file');assert.equal(idx.node('FILE:unknown.ts'),undefined);
 assert.equal(idx.outgoing('FILE:a.ts').length,2);assert.equal(idx.incoming('FILE:a.ts').length,2);assert.equal(idx.outgoing('FILE:a.ts','IMPORTS').length,1);
 assert.equal(idx.edge('FILE:a.ts','IMPORTS','FILE:b.ts').from,'FILE:a.ts');assert.equal(idx.edge('FILE:b.ts','IMPORTS','FILE:a.ts'),undefined);
 failure(()=>idx.edge('FILE:a.ts',undefined,'FILE:b.ts'));failure(()=>idx.node('FILE:../bad'));failure(()=>idx.outgoing('FILE:a.ts','BAD'));
 shared.evidence[0].evidence.details='changed';shared.origins.pop();out.length=0;const a=idx.outgoing('FILE:a.ts');a[0].origins.pop();a.pop();
 assert.equal(graph.edges().length,3);assert.equal(idx.outgoing('FILE:a.ts').length,2);assert.equal(idx.edge('FILE:a.ts','IMPORTS','FILE:b.ts').origins.length,2);assert.ok(Object.isFrozen(idx));
 const old=yaml.stringify;yaml.stringify=()=>{throw Error('unexpected');};try{idx.edge('FILE:a.ts','IMPORTS','FILE:b.ts');idx.outgoing('FILE:a.ts');idx.incoming('FILE:a.ts');}finally{yaml.stringify=old;}
}));

test('all evidence fields and input order retain distinct contributions',async()=>fixture(async({inv})=>{
 const n=buildNodeIndex([],inv), h=inv.files[0].hash, h2='sha256:'+'1'.repeat(64);
 const base={kind:'source_review',path:'a.ts',hash:h,result:'supports',details:'D'};
 const variants=[base,{...base,path:'b.ts'},{...base,hash:h2},{...base,kind:'ddl_review'},{...base,result:'partial'},{...base,details:'other'},{...base,symbol:'x'}, {...base,inputs:[{path:'a.ts',hash:h},{path:'b.ts',hash:h2}]},{...base,inputs:[{path:'b.ts',hash:h2},{path:'a.ts',hash:h}]}];
 const s=validate([edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis',variants)],'structural_analysis',n),k=validate([],'semantic_review',n);
 const g=mergeGraphDocuments(s,k), list=g.edges()[0].evidence;assert.equal(list.length,9);assert.ok(list.every(v=>v.origins.length===1));
 assert.deepEqual(g.edges(),mergeGraphDocuments(validate([edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis',[...variants].reverse())],'structural_analysis',n),k).edges());
 const inputs=list.find(x=>x.evidence.inputs)?.evidence.inputs;inputs[0].path='changed';assert.ok(g.edges()[0].evidence.some(x=>x.evidence.inputs?.[0].path==='a.ts'));
}));

test('individually valid large documents fail combined limit without partial output',async()=>fixture(async({inv})=>{
 const n=buildNodeIndex([],inv), h=inv.files[0].hash;
 const ev={kind:'source_review',path:'a.ts',hash:h,result:'supports',details:'x'.repeat(600000)};
 const s=validate([edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis',[ev])],'structural_analysis',n);
 const k=validate([edge('FILE:b.ts','IMPORTS','FILE:a.ts','semantic_review',[ev])],'semantic_review',n);
 let result;assert.throws(()=>{result=mergeGraphDocuments(s,k)},{code:'GRAPH_LIMIT'});assert.equal(result,undefined);
}));

test('pure merge and adjacency perform no target project reads or writes',async()=>fixture(async({dir,inv})=>{
 const n=buildNodeIndex([],inv), h=inv.files[0].hash, ev={kind:'source_review',path:'a.ts',hash:h,result:'refutes',details:'D'};
 const s=validate([edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis',[ev])],'structural_analysis',n),k=validate([],'semantic_review',n);
 const native=require('node:fs'), restore=[];let reads=0,writes=0;
 function wrap(obj,name,write){const original=obj[name];if(typeof original!=='function')return;obj[name]=function(first,...args){if(typeof first==='string'&&path.resolve(first).startsWith(dir+path.sep)){if(write)writes++;else reads++;}return original.call(this,first,...args);};restore.push(()=>{obj[name]=original;});}
 for(const name of ['readFile','open','stat','lstat','readdir','opendir','realpath']){wrap(native,name,false);wrap(fs,name,false);}
 for(const name of ['readFileSync','openSync','statSync','lstatSync','readdirSync','realpathSync'])wrap(native,name,false);
 for(const name of ['writeFile','appendFile','rename','unlink','mkdir','rm']){wrap(native,name,true);wrap(fs,name,true);}
 for(const name of ['writeFileSync','appendFileSync','renameSync','unlinkSync','mkdirSync','rmSync'])wrap(native,name,true);
 try{const graph=mergeGraphDocuments(s,k),idx=createGraphIndex(n,graph);assert.equal(idx.edge('FILE:a.ts','IMPORTS','FILE:b.ts').evidence[0].evidence.result,'refutes');assert.equal(idx.incoming('FILE:b.ts').length,1);}
 finally{for(const undo of restore.reverse())undo();}
 assert.equal(reads,0);assert.equal(writes,0);
}));

test('canonical evidence processing occurs once per occurrence',async()=>fixture(async({inv})=>{
 const n=buildNodeIndex([],inv), h=inv.files[0].hash;
 const values=Array.from({length:80},(_,i)=>({kind:'source_review',path:'a.ts',hash:h,result:'supports',details:`review ${i}`}));
 const s=validate([edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis',values)],'structural_analysis',n),k=validate([],'semantic_review',n);
 const api=require('../dist/infrastructure/yaml'),original=api.canonicalJson;let count=0;api.canonicalJson=(...args)=>{count++;return original(...args);};
 try{const graph=mergeGraphDocuments(s,k);assert.equal(count,80);assert.equal(graph.edges()[0].evidence.length,80);}finally{api.canonicalJson=original;}
}));

test('isolated combined accounting boundaries are inclusive',()=>{
 const {MergeBudget}=require('../dist/graph/merge-budget');
 const edgeBudget=new MergeBudget();for(let i=0;i<2000;i++)edgeBudget.edge();assert.throws(()=>edgeBudget.edge(),{code:'GRAPH_LIMIT'});
 const evidenceBudget=new MergeBudget();for(let i=0;i<5000;i++)evidenceBudget.evidence();assert.throws(()=>evidenceBudget.evidence(),{code:'GRAPH_LIMIT'});
 for(const field of ['identity','key']){const b=new MergeBudget();b[field](1048576);b[field](1048576);assert.throws(()=>b[field](1),{code:'GRAPH_LIMIT'});}
});

test('combined serialized byte boundary is inclusive for validated documents',async()=>fixture(async({inv})=>{
 const n=buildNodeIndex([],inv), h=inv.files[0].hash, ev={kind:'source_review',path:'a.ts',hash:h,result:'supports',details:'x'};
 const empty=validate([],'semantic_review',n);
 const source=(value)=>validate([edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis',[{...ev,details:value}])],'structural_analysis',n);
 const {serializeYaml}=require('../dist/infrastructure/yaml');const sample=mergeGraphDocuments(source('x'),empty).edges();
 const overhead=Buffer.byteLength(serializeYaml(sample))-1, exact=1048576-overhead;
 const graph=mergeGraphDocuments(source('x'.repeat(exact)),empty);
 assert.equal(Buffer.byteLength(serializeYaml(graph.edges())),1048576);assert.equal(graph.edges()[0].evidence[0].evidence.details.length,exact);
 let result;assert.throws(()=>{result=mergeGraphDocuments(source('x'.repeat(exact+1)),empty)},{code:'GRAPH_LIMIT'});assert.equal(result,undefined);
}));

test('earlier document structural limits constrain repeated evidence occurrences',async()=>fixture(async({inv})=>{
 const n=buildNodeIndex([],inv), h=inv.files[0].hash, ev={kind:'source_review',path:'a.ts',hash:h,result:'supports',details:'D'};
 const e=edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis',Array(1000).fill(ev));
 const result=validateGraphReferences({schema_version:1,edges:[e]},'structural_analysis',n);
 assert.equal(result.ok,false);assert.equal(result.diagnostics[0].code,'GRAPH_LIMIT');assert.equal(result.graph,undefined);
}));

test('cross-module integration retains context, provenance, isolation and real observation',async()=>fixture(async({dir,inv})=>{
 const native=require('node:fs'),{parseYaml}=require('../dist/infrastructure/yaml'),{createKnowledgeIndex}=require('../dist/knowledge/index'),{makeIdentity}=require('../dist/contracts/identities');
 const record=parseYaml(native.readFileSync('tests/fixtures/valid/feature.yaml','utf8')), entries=[{path:'project-knowledge/features/a.yaml',record}];
 assert.equal(createKnowledgeIndex(entries).get(record.id).record.type,'feature');
 const hash=inv.files.find(x=>x.path==='a.ts').hash, sym=makeIdentity('symbol','a.ts','x');
 const observation={kind:'symbol',id:sym,source_hash:hash};
 const evidence={kind:'source_review',path:'a.ts',hash,result:'supports',details:'D',inputs:[{path:'b.ts',hash:inv.files.find(x=>x.path==='b.ts').hash}]};
 const conflict={...evidence,result:'refutes'};
 const source=edge(record.id,'IMPLEMENTED_AT',sym,'structural_analysis',[evidence,evidence]);
 const semantic=edge(record.id,'IMPLEMENTED_AT',sym,'semantic_review',[{...evidence},conflict]);
 const before=await Promise.all(['a.ts','b.ts'].map(p=>fs.readFile(path.join(dir,p),'utf8')));
 const resets=[];let reads=0,writes=0;
 function wrap(obj,name,write){const original=obj[name];if(typeof original!=='function')return;obj[name]=function(first,...args){if(typeof first==='string'&&path.resolve(first).startsWith(dir+path.sep)){if(write)writes++;else reads++;}return original.call(this,first,...args);};resets.push(()=>obj[name]=original);}
 for(const name of ['readFile','open','stat','lstat','readdir','opendir','realpath']){wrap(native,name,false);wrap(fs,name,false);}for(const name of ['readFileSync','openSync','statSync','lstatSync','readdirSync','realpathSync'])wrap(native,name,false);
 for(const name of ['writeFile','appendFile','rename','unlink','mkdir','rm']){wrap(native,name,true);wrap(fs,name,true);}for(const name of ['writeFileSync','appendFileSync','renameSync','unlinkSync','mkdirSync','rmSync'])wrap(native,name,true);
 try{
  const n=buildNodeIndex(entries,inv,[observation]), s=validate([source],'structural_analysis',n),k=validate([semantic],'semantic_review',n);
  const graph=mergeGraphDocuments(s,k),idx=createGraphIndex(n,graph),result=idx.edge(record.id,'IMPLEMENTED_AT',sym);
  assert.equal(idx.node(record.id).kind,'feature');assert.equal(idx.node(sym).kind,'symbol');assert.equal(result.evidence.length,2);
  assert.deepEqual(result.evidence.find(x=>x.evidence.result==='supports').origins,['semantic_review','structural_analysis']);
  assert.deepEqual(result.evidence.find(x=>x.evidence.result==='refutes').origins,['semantic_review']);
  assert.equal(idx.outgoing(record.id,'IMPLEMENTED_AT').length,1);assert.equal(idx.incoming(sym)[0].from,record.id);assert.equal(idx.incoming(sym,'READS').length,0);
  result.evidence[0].evidence.inputs[0].path='changed';result.origins.pop();assert.equal(idx.edge(record.id,'IMPLEMENTED_AT',sym).origins.length,2);
  const rebuilt=buildNodeIndex(entries,inv,[observation]);failure(()=>mergeGraphDocuments(s,validate([],'semantic_review',rebuilt)));failure(()=>createGraphIndex(rebuilt,graph));
  assert.equal(Object.isFrozen(entries),false);assert.equal(Object.isFrozen(source),false);assert.equal(evidence.inputs[0].path,'b.ts');
 }finally{for(const undo of resets.reverse())undo();}
 assert.equal(reads,0);assert.equal(writes,0);assert.deepEqual(await Promise.all(['a.ts','b.ts'].map(p=>fs.readFile(path.join(dir,p),'utf8'))),before);
}));

test('evidence provenance distinguishes referenced paths and hashes while deduplicating same-origin copies',async()=>fixture(async({inv})=>{
 const n=buildNodeIndex([],inv), h=inv.files[0].hash, h2='sha256:'+'1'.repeat(64), h3='sha256:'+'2'.repeat(64);
 const a={kind:'source_review',path:'a.ts',hash:h,result:'supports',details:'D',inputs:[{path:'a.ts',hash:h2}]};
 const pathChanged={...a,inputs:[{path:'b.ts',hash:h2}]},hashChanged={...a,inputs:[{path:'a.ts',hash:h3}]};
 const s=validate([edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis',[a,a,pathChanged,hashChanged])],'structural_analysis',n);
 const copy={inputs:[{hash:h2,path:'a.ts'}],details:'D',result:'supports',hash:h,path:'a.ts',kind:'source_review'};
 const k=validate([edge('FILE:a.ts','IMPORTS','FILE:b.ts','semantic_review',[copy])],'semantic_review',n);
 const all=mergeGraphDocuments(s,k).edges()[0].evidence;assert.equal(all.length,3);
 assert.deepEqual(all.find(x=>x.evidence.inputs[0].path==='a.ts'&&x.evidence.inputs[0].hash===h2).origins,['semantic_review','structural_analysis']);
 for(const c of all.filter(x=>x.evidence.inputs[0].path==='b.ts'||x.evidence.inputs[0].hash===h3))assert.deepEqual(c.origins,['structural_analysis']);
}));

test('trusted handles, single-edge cloning, distinct tuples and ordinary serialization failure',async()=>fixture(async({inv})=>{
 const n=buildNodeIndex([],inv), s=validate([edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis'),edge('FILE:a.ts','DEPENDS_ON','FILE:b.ts','structural_analysis'),edge('FILE:a.ts','DEPENDS_ON','FILE:a.ts','structural_analysis')],'structural_analysis',n), k=validate([],'semantic_review',n);
 const graph=mergeGraphDocuments(s,k), idx=createGraphIndex(n,graph);assert.equal(graph.edges().length,3);assert.deepEqual(idx.outgoing('FILE:a.ts','DEPENDS_ON').map(e=>e.to),['FILE:a.ts','FILE:b.ts']);
 let reads=0;const forged={get edges(){reads++;throw Error('PRIVATE')}};failure(()=>createGraphIndex(n,forged));failure(()=>mergeGraphDocuments({...s},k));failure(()=>createGraphIndex({...n},graph));assert.equal(reads,0);
 const old=global.structuredClone;const copies=[];global.structuredClone=(value,...args)=>{copies.push(value);return old(value,...args);};
 try{idx.edge('FILE:a.ts','IMPORTS','FILE:b.ts');assert.equal(copies.length,1);assert.equal(Array.isArray(copies[0]),false);}finally{global.structuredClone=old;}
 const previous=yaml.stringify;yaml.stringify=()=>{throw Error('PRIVATE');};try{assert.throws(()=>mergeGraphDocuments(s,k),e=>e.code==='NOT_PERSISTABLE'&&!e.message.includes('PRIVATE'));}finally{yaml.stringify=previous;}
}));

test('structured output guard has inclusive node and depth boundaries',()=>{
 const {preflightStructure}=require('../dist/graph/preflight');
 preflightStructure(Array(9999).fill('x'));assert.throws(()=>preflightStructure(Array(10000).fill('x')),{code:'GRAPH_LIMIT'});
 let root='x';for(let i=0;i<64;i++)root=[root];preflightStructure(root);assert.throws(()=>preflightStructure([root]),{code:'GRAPH_LIMIT'});
});

test('same IDs with different Knowledge records cannot share graph context',async()=>fixture(async({inv})=>{
 const record={schema_version:1,id:'FEAT-SAME',type:'feature',title:'A',description:'D',evidence:[]};
 const entry={path:'project-knowledge/features/a.yaml',record};const a=buildNodeIndex([entry],inv),b=buildNodeIndex([{...entry,record:{...record,title:'B'}}],inv);
 const s=validate([],'structural_analysis',a),k=validate([],'semantic_review',b);failure(()=>mergeGraphDocuments(s,k));
 const g=mergeGraphDocuments(s,validate([],'semantic_review',a));const old=global.structuredClone;let clones=0;global.structuredClone=(...args)=>{clones++;return old(...args);};
 try{failure(()=>createGraphIndex(b,g));assert.equal(clones,0);}finally{global.structuredClone=old;}
}));

test('tuple identity remains distinct for delimiter-like file characters',async()=>fixture(async({dir,root,scope})=>{
 await fs.writeFile(path.join(dir,'a#b.ts'),'hash');await fs.writeFile(path.join(dir,'a%b.ts'),'percent');
 const inv=await scanSourceInventory(root,scope), n=buildNodeIndex([],inv);
 const x=edge('FILE:a#b.ts','IMPORTS','FILE:a%b.ts','structural_analysis');
 const y=edge('FILE:a%b.ts','IMPORTS','FILE:a#b.ts','semantic_review');
 const g=mergeGraphDocuments(validate([x],'structural_analysis',n),validate([y],'semantic_review',n)),idx=createGraphIndex(n,g);
 assert.equal(g.edges().length,2);assert.equal(idx.edge(x.from,x.relation,x.to).to,x.to);assert.equal(idx.edge(y.from,y.relation,y.to).to,y.to);
}));

test('original and returned nested data cannot mutate validated graph or adjacency',async()=>fixture(async({inv})=>{
 const n=buildNodeIndex([],inv), h=inv.files[0].hash, ev={kind:'source_review',path:'a.ts',hash:h,result:'supports',details:'D',inputs:[{path:'b.ts',hash:h}]};
 const input=edge('FILE:a.ts','IMPORTS','FILE:b.ts','structural_analysis',[ev]), s=validate([input],'structural_analysis',n),k=validate([],'semantic_review',n);
 const graph=mergeGraphDocuments(s,k),idx=createGraphIndex(n,graph);input.to='FILE:a.ts';ev.details='changed';ev.inputs[0].path='a.ts';input.evidence.length=0;
 let v=graph.edges();v[0].evidence[0].evidence.inputs[0].path='changed';v[0].evidence.length=0;v[0].origins.length=0;v.length=0;
 const node=idx.node('FILE:a.ts');node.id='FILE:b.ts';const incoming=idx.incoming('FILE:b.ts');incoming[0].evidence[0].origins.length=0;incoming.length=0;
 const got=idx.edge('FILE:a.ts','IMPORTS','FILE:b.ts');assert.equal(got.evidence[0].evidence.details,'D');assert.equal(got.evidence[0].evidence.inputs[0].path,'b.ts');assert.deepEqual(got.origins,['structural_analysis']);
 assert.equal(idx.node('FILE:a.ts').id,'FILE:a.ts');assert.equal(idx.incoming('FILE:b.ts').length,1);assert.ok(Object.isFrozen(graph)&&Object.isFrozen(idx));
}));

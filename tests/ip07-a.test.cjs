const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'), sync=require('node:fs'), path=require('node:path'),os=require('node:os');
const {parseYaml}=require('../dist/infrastructure/yaml');
const {resolveProjectRoot}=require('../dist/infrastructure/paths');
const {scanSourceInventory}=require('../dist/source/inventory');
const {makeIdentity}=require('../dist/contracts/identities');
const {buildNodeIndex}=require('../dist/graph/nodes');
const {validateGraphReferences}=require('../dist/graph/validation');
const dirs={project:'global.yaml',architecture:'architecture/a.yaml',capability:'capabilities/a.yaml',feature:'features/a.yaml',requirement:'requirements/a.yaml',decision:'decisions/a.yaml',api:'apis/a.yaml',entity:'database/entities/a.yaml',database_table:'database/tables/a.yaml',database_mapping:'database/mappings/a.yaml',migration:'database/migrations/a.yaml',procedure:'database/procedures/a.yaml'};
const records=()=>Object.entries(dirs).map(([type,p])=>({path:`project-knowledge/${p}`,record:parseYaml(sync.readFileSync(`tests/fixtures/valid/${type}.yaml`,'utf8'))}));
const edge=(from,relation,to,origin='semantic_review',evidence=[])=>({from,relation,to,origin,evidence});
const doc=edges=>({schema_version:1,edges});
const fail=(fn,code)=>assert.throws(fn,e=>e.code===code&&!e.message.includes('PRIVATE'));
async function fixture(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip07a-'));try{await fs.writeFile(path.join(dir,'A.ts'),'export const x=1;');await fs.writeFile(path.join(dir,'b.ts'),'export const y=2;');const inv=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]});await fn(dir,inv);}finally{await fs.rm(dir,{recursive:true,force:true});}}
const observation=(inv,kind,detail='x')=>({kind,id:makeIdentity(kind,'A.ts',detail),source_hash:inv.files.find(x=>x.path==='A.ts').hash});

test('all Knowledge kinds, source observations and owned state',async()=>fixture(async(dir,inv)=>{
 const entries=records(), obs=[observation(inv,'symbol'),observation(inv,'test')], idx=buildNodeIndex(entries,inv,obs);
 for(const {record} of entries) assert.deepEqual(idx.get(record.id),{id:record.id,kind:record.type});
 assert.equal(idx.get('FILE:A.ts').kind,'source_file'); assert.equal(idx.get('FILE:a.ts'),undefined);
 for(const o of obs)assert.deepEqual(idx.get(o.id),{id:o.id,kind:o.kind});
 const renamed=records();renamed.find(x=>x.record.type==='feature').path='project-knowledge/features/renamed.yaml';assert.deepEqual(buildNodeIndex(renamed,inv).get('FEAT-EXAMPLE'),idx.get('FEAT-EXAMPLE'));
 assert.equal(buildNodeIndex([],inv).all().length,2);
 const ids=idx.all().map(x=>x.id);assert.deepEqual(ids,[...ids].sort());
 entries[0].record.id='PRJ-MUTATED'; inv.files[0].path='changed'; obs[0].id='changed';
 const first=idx.all();first[0].id='changed';first.pop();assert.deepEqual(idx.all().map(x=>x.id),ids);assert.ok(Object.isFrozen(idx));
 assert.equal(idx.sourceAvailability('FILE:missing.ts'),'unknown');
}));

test('source availability and observation validation',async()=>fixture(async(dir,inv)=>{
 for(const status of ['unreadable','oversized','disappeared','unresolved']){
  const changed=structuredClone(inv); const f=changed.files[0];f.read_status=status;delete f.hash;delete f.size_bytes;
  const idx=buildNodeIndex([],changed); assert.equal(idx.get('FILE:A.ts'),undefined);assert.equal(idx.sourceAvailability('FILE:A.ts'),'unavailable');
  fail(()=>buildNodeIndex([],changed,[observation(inv,'symbol')]),'INVALID_CONTRACT');
 }
 const incomplete=structuredClone(inv);incomplete.complete=false;incomplete.issues=[{code:'directory_failure'}];assert.ok(buildNodeIndex([],incomplete).get('FILE:A.ts'));
 const good=observation(inv,'symbol');
 for(const item of [{...good,source_hash:'sha256:'+'0'.repeat(64)},{...good,source_hash:'bad'},{...good,source_hash:undefined},{...good,kind:'test'},{...good,id:'SYM:A.ts#%78'},{...good,id:'SYM:missing.ts#x'},{...good,extra:1}])fail(()=>buildNodeIndex([],inv,[item]),'INVALID_CONTRACT');
 fail(()=>buildNodeIndex([],inv,[good,good]),'DUPLICATE_NODE');
 fail(()=>buildNodeIndex([records()[0],records()[0]],inv),'DUPLICATE_KNOWLEDGE');
}));

test('all relations, origin, resolution, duplicates and cycle policy',async()=>fixture(async(dir,inv)=>{
 const idx=buildNodeIndex(records(),inv,[observation(inv,'symbol'),observation(inv,'test')]);
 const sym=observation(inv,'symbol').id, tst=observation(inv,'test').id;
 const rows=[['CAP-EXAMPLE','CONTAINS','FEAT-EXAMPLE'],['FEAT-EXAMPLE','SPECIFIED_BY','REQ-EXAMPLE'],['FEAT-EXAMPLE','EXPOSED_BY','API-EXAMPLE'],['REQ-EXAMPLE','IMPLEMENTED_AT',sym],['ENT-EXAMPLE','DEFINED_AT','FILE:A.ts'],[sym,'DECLARED_IN','FILE:A.ts'],['FILE:A.ts','IMPORTS','FILE:b.ts'],['FILE:b.ts','DEPENDS_ON','FILE:A.ts'],['ENT-EXAMPLE','MAPS_TO','TBL-EXAMPLE'],['MAP-EXAMPLE','MAPPING_OF','ENT-EXAMPLE'],['MAP-EXAMPLE','MAPS_COLUMN_IN','TBL-EXAMPLE'],['MIG-EXAMPLE','MODIFIES','TBL-EXAMPLE'],['REQ-EXAMPLE','VERIFIED_BY',tst],['FEAT-EXAMPLE','TESTED_BY',tst],['PROC-EXAMPLE','READS','TBL-EXAMPLE'],['FILE:A.ts','WRITES','TBL-EXAMPLE']];
 const edges=rows.map(r=>edge(...r));assert.equal(validateGraphReferences(doc(edges),'semantic_review',idx).ok,true);
 assert.equal(validateGraphReferences(doc([]),'semantic_review',idx).ok,true);
 const e=edge('FILE:A.ts','IMPORTS','FILE:A.ts','structural_analysis');assert.equal(validateGraphReferences(doc([e,edge('FILE:A.ts','DEPENDS_ON','FILE:b.ts','structural_analysis'),edge('FILE:b.ts','DEPENDS_ON','FILE:A.ts','structural_analysis')]),'structural_analysis',idx).ok,true);
 const check=(d,code,origin='semantic_review')=>{const r=validateGraphReferences(d,origin,idx);assert.equal(r.ok,false);assert.equal(r.graph,undefined);assert.ok(r.diagnostics.some(x=>x.code===code),JSON.stringify(r));};
 check(doc([edge('CAP-MISSING','CONTAINS','FEAT-EXAMPLE')]),'UNRESOLVED_KNOWLEDGE');
 check(doc([edge('CAP-EXAMPLE','CONTAINS','FEAT-MISSING')]),'UNRESOLVED_KNOWLEDGE');
 check(doc([edge('REQ-EXAMPLE','IMPLEMENTED_AT','FILE:missing.ts')]),'UNAVAILABLE_SOURCE');
 check(doc([edge('REQ-EXAMPLE','VERIFIED_BY',makeIdentity('test','A.ts','missing'))]),'UNRESOLVED_OBSERVATION');
 check(doc([edge('REQ-EXAMPLE','IMPLEMENTED_AT',makeIdentity('symbol','A.ts','missing'))]),'UNRESOLVED_OBSERVATION');
 check(doc([edge('FEAT-EXAMPLE','CONTAINS','CAP-EXAMPLE')]),'INVALID_RELATION_ENDPOINTS');
 check(doc([edge('CAP-EXAMPLE','UNKNOWN','FEAT-EXAMPLE')]),'INVALID_CONTRACT');
 check(doc([edge('bad','CONTAINS','FEAT-EXAMPLE')]),'INVALID_CONTRACT');
 check(doc([edges[0]]),'INVALID_ORIGIN','structural_analysis');
 check({schema_version:2,edges:[]},'UNSUPPORTED_SCHEMA_VERSION');
 check(doc([edges[0],edges[0]]),'DUPLICATE_EDGE');
 const ev={kind:'source_review',path:'A.ts',hash:inv.files[0].hash,result:'supports',details:'review'};
 check(doc([edges[0],{...edges[0],evidence:[ev]}]),'DUPLICATE_EDGE');
 assert.equal(validateGraphReferences(doc([e]),'structural_analysis',{}).ok,false);
}));

test('strict observation wrappers, resource limits and sanitized errors',async()=>fixture(async(dir,inv)=>{
 let calls=0;const g=observation(inv,'symbol');const accessor={...g};Object.defineProperty(accessor,'id',{enumerable:true,get(){calls++;return 'PRIVATE';}});
 const dangerous=Object.create(null);dangerous.__proto__='PRIVATE';
 const sparse=new Array(1), symbol=[g];symbol[Symbol('x')]=1;
 for(const v of [[accessor],[dangerous],sparse,symbol,[new Date()],[{...g,id:'PRIVATE'.repeat(300000)}]]) {try{buildNodeIndex([],inv,v);assert.fail();}catch(e){assert.ok(['INVALID_CONTRACT','GRAPH_LIMIT'].includes(e.code));assert.ok(!e.message.includes('PRIVATE'));}}
 assert.equal(calls,0);
 const many=Array.from({length:1000},(_,i)=>observation(inv,'symbol',String(i)));
 assert.equal(buildNodeIndex([],inv,many).all().length,1002);fail(()=>buildNodeIndex([],inv,[...many,many[0]]),'GRAPH_LIMIT');
 const over=validateGraphReferences({schema_version:1,edges:[],extra:'PRIVATE'.repeat(300000)},'semantic_review',buildNodeIndex([],inv));assert.equal(over.ok,false);assert.equal(over.diagnostics[0].code,'GRAPH_LIMIT');assert.ok(!JSON.stringify(over).includes('PRIVATE'));
}));

test('integration: real files and records remain unchanged during graph operations',async()=>fixture(async(dir,inv)=>{
 const entries=records(), before=await Promise.all(['A.ts','b.ts'].map(p=>fs.readFile(path.join(dir,p),'utf8')));
 const symbol=observation(inv,'symbol'); const idx=buildNodeIndex(entries,inv,[symbol]);
 const semantic=validateGraphReferences(doc([edge('FEAT-EXAMPLE','IMPLEMENTED_AT',symbol.id)]),'semantic_review',idx);
 const structural=validateGraphReferences(doc([edge(symbol.id,'DECLARED_IN','FILE:A.ts','structural_analysis')]),'structural_analysis',idx);
 assert.equal(semantic.ok,true);assert.equal(structural.ok,true);
 assert.equal(validateGraphReferences(doc([edge('REQ-EXAMPLE','IMPLEMENTED_AT','FILE:absent.ts')]),'semantic_review',idx).ok,false);
 const yaml=require('yaml'), previous=yaml.stringify;yaml.stringify=()=>{throw Error('lookup must not serialize');};
 try{assert.equal(idx.get(symbol.id).kind,'symbol');assert.ok(idx.all().length>0);assert.equal(idx.sourceAvailability('FILE:A.ts'),'available');}finally{yaml.stringify=previous;}
 assert.deepEqual(await Promise.all(['A.ts','b.ts'].map(p=>fs.readFile(path.join(dir,p),'utf8'))),before);
}));

test('hostile graph inputs cannot invoke accessors and never return a graph',async()=>fixture(async(dir,inv)=>{
 const idx=buildNodeIndex([],inv);let invoked=0; const input={schema_version:1};Object.defineProperty(input,'edges',{enumerable:true,get(){invoked++;throw Error('PRIVATE');}});
 const result=validateGraphReferences(input,'semantic_review',idx);assert.equal(result.ok,false);assert.equal(result.diagnostics[0].code,'INVALID_CONTRACT');assert.equal(invoked,0);assert.equal(result.graph,undefined);
}));

test('node budget inclusive byte and count boundaries count UTF-8 logical occurrences',()=>{
 const {NodeBudget}=require('../dist/graph/node-budget');
 const unicode=makeIdentity('source_file','é.ts'); assert.equal(Buffer.byteLength(unicode),10);
 const budget=new NodeBudget();budget.charge(unicode);
 const rest=makeIdentity('source_file','A'.repeat(1048576-Buffer.byteLength(unicode)-5));
 assert.equal(Buffer.byteLength(unicode)+Buffer.byteLength(rest),1048576);budget.charge(rest);
 fail(()=>budget.charge(makeIdentity('source_file','x')),'GRAPH_LIMIT');
 const plus=new NodeBudget();plus.charge(unicode);fail(()=>plus.charge(rest+'A'),'GRAPH_LIMIT');
 const count=new NodeBudget();const shared='FILE:x';for(let i=0;i<10000;i++)count.charge(shared);fail(()=>count.charge(shared),'GRAPH_LIMIT');
});

test('public node aggregate identity boundary is inclusive',async()=>fixture(async(dir,inv)=>{
 const fixed=Buffer.byteLength('FILE:A.ts')+Buffer.byteLength('FILE:b.ts');
 let remaining=1048576-fixed;
 const list=Array.from({length:1000},(_,i)=>{
  const left=1000-i, size=Math.floor(remaining/left);remaining-=size;
  const prefix=`FEAT-${i}-`;return {path:`project-knowledge/features/${i}.yaml`,record:{schema_version:1,id:prefix+'A'.repeat(size-prefix.length),type:'feature',title:'T',description:'D',evidence:[]}};
 });
 assert.equal(remaining,0);assert.equal(list.reduce((n,x)=>n+Buffer.byteLength(x.record.id),fixed),1048576);
 assert.equal(buildNodeIndex(list,inv).all().length,1002);
 list[999].record.id+='A';let result;fail(()=>{result=buildNodeIndex(list,inv)},'GRAPH_LIMIT');assert.equal(result,undefined);
}));

test('repeated logical observations and evidence remain bounded before stringification',async()=>fixture(async(dir,inv)=>{
 const yaml=require('yaml'), previous=yaml.stringify;const same=observation(inv,'symbol');
 fail(()=>buildNodeIndex([],inv,[same,same]),'DUPLICATE_NODE');
 let calls=0;yaml.stringify=(...args)=>{calls++;return previous(...args);};
 try { fail(()=>buildNodeIndex([],inv,Array(1001).fill(same)),'GRAPH_LIMIT'); assert.equal(calls,0); } finally {yaml.stringify=previous;}
 const long='X'.repeat(550000), a={...same,id:makeIdentity('symbol','A.ts',long)}, b={...same,id:makeIdentity('test','A.ts',long)};
 fail(()=>buildNodeIndex([],inv,[a,b]),'GRAPH_LIMIT');
 const idx=buildNodeIndex([],inv);const ev={kind:'source_review',path:'A.ts',hash:inv.files[0].hash,result:'supports',details:'X'.repeat(200000)};
 const e=edge('FILE:A.ts','IMPORTS','FILE:b.ts','structural_analysis',[ev,ev,ev,ev,ev,ev]);
 calls=0;yaml.stringify=(...args)=>{calls++;return previous(...args);};
 try {const result=validateGraphReferences(doc([e]),'structural_analysis',idx);assert.equal(result.ok,false);assert.equal(result.diagnostics[0].code,'GRAPH_LIMIT');assert.equal(result.graph,undefined);assert.equal(calls,0);}finally{yaml.stringify=previous;}
 const short={...ev,details:'review'};const duplicate=edge('FILE:A.ts','IMPORTS','FILE:b.ts','structural_analysis',[short]);
 assert.equal(validateGraphReferences(doc([duplicate,duplicate]),'structural_analysis',idx).diagnostics[0].code,'DUPLICATE_EDGE');
}));

test('pure graph operations perform zero target-project reads or writes',async()=>fixture(async(dir,inv)=>{
 const entries=records(),before=await Promise.all(['A.ts','b.ts'].map(p=>fs.readFile(path.join(dir,p),'utf8'))), obs=observation(inv,'symbol');
 const restore=[];let reads=0,writes=0;
 function wrap(obj,name,write){const original=obj[name];if(typeof original!=='function')return;obj[name]=function(first,...args){if(typeof first==='string'||Buffer.isBuffer(first)||first instanceof URL){let p;try{p=path.resolve(first instanceof URL?require('node:url').fileURLToPath(first):String(first));}catch{}if(p&&(p===dir||p.startsWith(dir+path.sep))){if(write)writes++;else reads++;}}return original.call(this,first,...args);};restore.push(()=>{obj[name]=original;});}
 for(const name of ['readFile','open','stat','lstat','readdir','opendir','realpath','access','readlink']){wrap(sync,name,false);wrap(fs,name,false);}
 for(const name of ['readFileSync','openSync','statSync','lstatSync','readdirSync','opendirSync','realpathSync','accessSync','readlinkSync'])wrap(sync,name,false);
 for(const name of ['writeFile','appendFile','rename','unlink','mkdir','rm','copyFile','truncate']){wrap(sync,name,true);wrap(fs,name,true);}
 for(const name of ['writeFileSync','appendFileSync','renameSync','unlinkSync','mkdirSync','rmSync','copyFileSync','truncateSync'])wrap(sync,name,true);
 try{
  const idx=buildNodeIndex(entries,inv,[obs]);assert.ok(idx.get(obs.id));assert.ok(idx.all().length);assert.equal(idx.sourceAvailability('FILE:A.ts'),'available');
  assert.equal(validateGraphReferences(doc([edge('FEAT-EXAMPLE','IMPLEMENTED_AT',obs.id)]),'semantic_review',idx).ok,true);
  assert.equal(validateGraphReferences(doc([edge(obs.id,'DECLARED_IN','FILE:A.ts','structural_analysis')]),'structural_analysis',idx).ok,true);
  assert.equal(validateGraphReferences(doc([edge('REQ-EXAMPLE','IMPLEMENTED_AT','FILE:absent.ts')]),'semantic_review',idx).ok,false);
 } finally {for(const reset of restore.reverse())reset();}
 assert.equal(reads,0);assert.equal(writes,0);
 assert.deepEqual(await Promise.all(['A.ts','b.ts'].map(p=>fs.readFile(path.join(dir,p),'utf8'))),before);
}));

test('inventory structured-node budget limits hashed files before the 10000 node ceiling',async()=>fixture(async(dir,inv)=>{
 function inventory(n){const data=structuredClone(inv), sample=data.files[0];data.files=Array.from({length:n},(_,i)=>({...sample,path:`f${String(i).padStart(4,'0')}.ts`}));return data;}
 assert.equal(buildNodeIndex([],inventory(905)).all().length,905);
 // The inventory wrapper and each five-field file together reach the structural limit.
 fail(()=>buildNodeIndex([],inventory(906)),'GRAPH_LIMIT');
}));


test('canonical multibyte file and observation identities remain exact',async()=>fixture(async(dir,inv)=>{
 const data=structuredClone(inv);data.files=[{...data.files[0],path:'\u00e9.ts'}];
 const file=makeIdentity('source_file','\u00e9.ts'), sym=makeIdentity('symbol','\u00e9.ts','\u0646\u0645\u0627\u062f');
 const idx=buildNodeIndex([],data,[{kind:'symbol',id:sym,source_hash:data.files[0].hash}]);
 assert.equal(idx.get(file).id,file);assert.equal(idx.get(sym).kind,'symbol');
 assert.ok(Buffer.byteLength(file)>file.length);
}));

test('malformed wrappers, graph persistence and detached validated documents',async()=>fixture(async(dir,inv)=>{
 const good=observation(inv,'test');let invoked=0;
 const getter=[];Object.defineProperty(getter,'0',{enumerable:true,get(){invoked++;return good;}});
 const proto=Object.assign(Object.create({unexpected:true}),good), cyclic={...good};cyclic.extra=cyclic;
 for(const input of [getter,[proto],[cyclic],[{...good,source_hash:'sha256:'+'A'.repeat(64)}]])fail(()=>buildNodeIndex([],inv,input),'INVALID_CONTRACT');
 const bad=records();bad[0].record.id='PRIVATE';fail(()=>buildNodeIndex(bad,inv),'INVALID_CONTRACT');assert.equal(invoked,0);
 const nodes=buildNodeIndex(records(),inv,[good]);const valid=doc([edge('REQ-EXAMPLE','VERIFIED_BY',good.id)]);
 const result=validateGraphReferences(valid,'semantic_review',nodes);assert.equal(result.ok,true);
 valid.edges[0].to='TEST:missing.ts';const detached=result.graph.document();detached.edges[0].to='TEST:other.ts';assert.equal(result.graph.document().edges[0].to,good.id);
 const evidence={kind:'source_review',path:'A.ts',hash:inv.files[0].hash,result:'supports',details:'\\'.repeat(600000)};
 const over=validateGraphReferences(doc([edge('REQ-EXAMPLE','VERIFIED_BY',good.id,'semantic_review',[evidence])]),'semantic_review',nodes);
 assert.equal(over.ok,false);assert.equal(over.graph,undefined);assert.equal(over.diagnostics[0].code,'GRAPH_LIMIT');
 const malformed=validateGraphReferences({schema_version:1,edges:'bad'},'semantic_review',nodes);assert.equal(malformed.diagnostics[0].code,'INVALID_CONTRACT');
}));

test('protected and unsafe graph references are sanitized and never create nodes',async()=>fixture(async(dir,inv)=>{
 const idx=buildNodeIndex(records(),inv), privateId='FILE:.env';
 const missing=validateGraphReferences(doc([edge('REQ-EXAMPLE','IMPLEMENTED_AT',privateId)]),'semantic_review',idx);
 assert.equal(missing.ok,false);assert.equal(missing.diagnostics[0].code,'UNAVAILABLE_SOURCE');assert.ok(!JSON.stringify(missing).includes('.env'));assert.equal(idx.get(privateId),undefined);
 for(const id of ['FILE:../private','FILE:C:/private','SYM:A.ts#%78']){
  const result=validateGraphReferences(doc([edge('REQ-EXAMPLE','IMPLEMENTED_AT',id)]),'semantic_review',idx);
  assert.equal(result.ok,false);assert.equal(result.graph,undefined);assert.ok(!JSON.stringify(result).includes(id));
 }
}));

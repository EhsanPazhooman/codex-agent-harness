const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),native=require('node:fs'),path=require('node:path'),os=require('node:os');
const {resolveProjectRoot}=require('../dist/infrastructure/paths'),{scanSourceInventory}=require('../dist/source/inventory');
const {buildNodeIndex}=require('../dist/graph/nodes'),{validateGraphReferences}=require('../dist/graph/validation'),{mergeGraphDocuments}=require('../dist/graph/merge');
const {validateDatabaseIntegrity}=require('../dist/database/integrity');
const base=(id,type)=>({schema_version:1,id,type,title:'T',description:'D',evidence:[]});
const entity=(id,name)=>({...base(id,'entity'),properties:[{name,type:'text'}]});
const table=(id,columns)=>({...base(id,'database_table'),name:'t',schema_coverage:'reference_only',columns:columns.map(name=>({name,type:'text',nullable:false})),constraints:[],indexes:[]});
const mapping=(id,property)=>({...base(id,'database_mapping'),property,column:'y'});
const dirs={entity:'database/entities',database_table:'database/tables',database_mapping:'database/mappings'};
const edge=(from,relation,to)=>({from,relation,to,origin:'semantic_review',evidence:[]});
async function fixture(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip08-r01-'));try{await fs.writeFile(path.join(dir,'source.ts'),'code');const inv=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]});await fn(inv,dir);}finally{await fs.rm(dir,{recursive:true,force:true});}}
function make(inv,records,links){const entries=records.map((record,i)=>({path:`project-knowledge/${dirs[record.type]}/${i}.yaml`,record})),n=buildNodeIndex(entries,inv),s=validateGraphReferences({schema_version:1,edges:[]},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:links},'semantic_review',n);assert.ok(s.ok&&k.ok);return mergeGraphDocuments(s.graph,k.graph);}
function observe(fn){const stringify=JSON.stringify,clone=global.structuredClone,api=require('../dist/infrastructure/yaml'),canonical=api.canonicalJson;let candidates=0,candidateBytes=0,whole=0,clones=0,copies=0;
 JSON.stringify=(...args)=>{const v=args[0],result=stringify(...args);if(v&&typeof v==='object'&&Object.hasOwn(v,'mapping')&&Object.hasOwn(v,'entityOrigins')){candidates++;candidateBytes+=Buffer.byteLength(result);}if(v&&typeof v==='object'&&Object.hasOwn(v,'ok'))whole++;return result;};
 global.structuredClone=(...args)=>{clones++;return clone(...args);};api.canonicalJson=(...args)=>{copies++;return canonical(...args);};
 try{return {value:fn(),stats:()=>({candidates,candidateBytes,whole,clones,copies})};}finally{JSON.stringify=stringify;global.structuredClone=clone;api.canonicalJson=canonical;}}
const links=[edge('MAP-A','MAPPING_OF','ENT-A'),edge('MAP-A','MAPS_COLUMN_IN','TBL-A'),edge('MAP-B','MAPPING_OF','ENT-A'),edge('MAP-B','MAPS_COLUMN_IN','TBL-A')];
const expected={ok:false,diagnostics:[{code:'UNRESOLVED_PROPERTY',record:1,field:'property'},{code:'UNRESOLVED_PROPERTY',record:2,field:'property'}]};

test('DB-F01 A: diagnostic branch excludes discarded large candidate projection',async()=>fixture(async inv=>{
 const records=[entity('ENT-A','x'),table('TBL-A',['y']),mapping('MAP-A','x'.repeat(530000)),mapping('MAP-B','z'.repeat(530000))],g=make(inv,records,links);
 const result=observe(()=>validateDatabaseIntegrity(g));assert.deepEqual(result.value,expected);assert.equal(Buffer.byteLength(JSON.stringify(result.value)),150);assert.deepEqual(result.stats(),{candidates:0,candidateBytes:0,whole:1,clones:1,copies:4});assert.equal(result.value.model,undefined);
 const small=make(inv,[entity('ENT-A','x'),table('TBL-A',['y']),mapping('MAP-A','xx'),mapping('MAP-B','zz')],links);assert.deepEqual(validateDatabaseIntegrity(small),expected);
 const permuted=make(inv,[...records].reverse(),[...links].reverse());assert.deepEqual(validateDatabaseIntegrity(permuted),expected);
}));

test('DB-F01 B: unrelated local error suppresses all success projection but valid large model remains limited',async()=>fixture(async inv=>{
 const a='x'.repeat(530000),b='z'.repeat(530000),records=[entity('ENT-A',a),entity('ENT-B',b),table('TBL-A',['y']),mapping('MAP-A',a),mapping('MAP-B',b)];
 const l=[edge('MAP-A','MAPPING_OF','ENT-A'),edge('MAP-A','MAPS_COLUMN_IN','TBL-A'),edge('MAP-B','MAPPING_OF','ENT-B'),edge('MAP-B','MAPS_COLUMN_IN','TBL-A')],valid=make(inv,records,l);
 const control=observe(()=>{try{validateDatabaseIntegrity(valid);return 'unexpected';}catch(e){if(e.code!=='DATABASE_LIMIT')throw e;return e.code;}});assert.equal(control.value,'DATABASE_LIMIT');assert.equal(control.stats().candidates,2);console.log(`valid-large: ${control.stats().candidates} candidate serializations, ${control.stats().candidateBytes} bytes, ${control.stats().clones} graph clone, ${control.stats().copies} record copies`);
 const invalid=make(inv,[...records,table('TBL-B',['dup','dup'])],l),out=observe(()=>validateDatabaseIntegrity(invalid));assert.deepEqual(out.value,{ok:false,diagnostics:[{code:'DUPLICATE_MEMBER',record:5,field:'columns',index:1}]});assert.equal(out.stats().candidates,0);assert.equal(out.stats().clones,1);assert.equal(out.stats().copies,6);assert.equal(out.value.model,undefined);
}));

test('mixed mappings, success serialization, trusted isolation and no target I/O',async()=>fixture(async(inv,dir)=>{
 const records=[entity('ENT-A','x'),table('TBL-A',['y']),mapping('MAP-A','x'),mapping('MAP-B','bad')],g=make(inv,records,links),out=observe(()=>validateDatabaseIntegrity(g));assert.equal(out.value.ok,false);assert.equal(out.stats().candidates,0);assert.equal(out.value.diagnostics[0].code,'UNRESOLVED_PROPERTY');
 const success=make(inv,[entity('ENT-A','x'),table('TBL-A',['y']),mapping('MAP-A','x')],links.slice(0,2)),ok=observe(()=>validateDatabaseIntegrity(success));assert.equal(ok.value.ok,true);assert.equal(ok.stats().candidates,1);assert.equal(ok.stats().clones,1);assert.equal(ok.stats().copies,3);assert.equal(ok.stats().whole,2);
 const first=validateDatabaseIntegrity(success);first.model.mappings[0].property='changed';records[0].properties[0].name='changed';assert.equal(validateDatabaseIntegrity(success).model.mappings[0].property,'x');assert.throws(()=>validateDatabaseIntegrity({...success}),{code:'INVALID_CONTRACT'});
 let reads=0,writes=0;const restore=[];function wrap(obj,name,write){const orig=obj[name];if(typeof orig!=='function')return;obj[name]=function(first,...args){if(typeof first==='string'&&path.resolve(first).startsWith(dir+path.sep)){if(write)writes++;else reads++;}return orig.call(this,first,...args);};restore.push(()=>obj[name]=orig);}
 for(const name of ['readFile','open','stat','lstat','readdir','opendir','realpath']){wrap(native,name,false);wrap(fs,name,false);}for(const name of ['readFileSync','openSync','statSync','lstatSync','readdirSync'])wrap(native,name,false);
 for(const name of ['writeFile','appendFile','rename','unlink','mkdir','rm']){wrap(native,name,true);wrap(fs,name,true);}for(const name of ['writeFileSync','appendFileSync','renameSync','unlinkSync','mkdirSync','rmSync'])wrap(native,name,true);
 try{assert.equal(validateDatabaseIntegrity(g).ok,false);assert.equal(validateDatabaseIntegrity(success).ok,true);}finally{for(const r of restore.reverse())r();}assert.equal(reads,0);assert.equal(writes,0);
}));

test('genuine work and diagnostic exhaustion remain failures after an error is known',async()=>fixture(async inv=>{
 const columns=Array.from({length:1388},(_,i)=>({name:`c${i}`,type:'t',nullable:false}));
 const records=Array.from({length:72},(_,i)=>({...base(`TBL-${i}`,'database_table'),name:'t',schema_coverage:'reference_only',columns:i===71?columns.slice(0,1380):columns,constraints:[],indexes:[]}));
 records[0].columns=[...columns];records[0].columns[1]=records[0].columns[0];
 const exact=validateDatabaseIntegrity(make(inv,records,[]));assert.equal(exact.ok,false);assert.equal(exact.diagnostics.length,1);assert.equal(exact.diagnostics[0].code,'DUPLICATE_MEMBER');
 records[71].columns=columns.slice(0,1381);assert.throws(()=>validateDatabaseIntegrity(make(inv,records,[])),{code:'DATABASE_LIMIT'});
 const repeated=table('TBL-A',Array(1001).fill('dup'));const at=validateDatabaseIntegrity(make(inv,[repeated],[]));assert.equal(at.diagnostics.length,1000);
 repeated.columns.push({...repeated.columns[0]});assert.throws(()=>validateDatabaseIntegrity(make(inv,[repeated],[])),{code:'DATABASE_LIMIT'});
}));

test('success output remains inclusive at 1 MiB and rejects one additional byte',async()=>fixture(async inv=>{
 const e={...base('ENT-A','entity'),properties:[{name:'p',type:'text'},{name:'q',type:'text'}]},t=table('TBL-A',['y']),a=mapping('MAP-A','p'),b=mapping('MAP-B','q');
 const build=()=>make(inv,[e,t,a,b],links),small=validateDatabaseIntegrity(build());assert.equal(small.ok,true);const overhead=Buffer.byteLength(JSON.stringify(small))-2,total=1048576-overhead;
 const first='p'+'x'.repeat(Math.floor(total/2)-1),second='q'+'z'.repeat(total-Math.floor(total/2)-1);e.properties[0].name=first;e.properties[1].name=second;a.property=first;b.property=second;
 const exact=observe(()=>validateDatabaseIntegrity(build()));assert.equal(exact.value.ok,true);assert.equal(Buffer.byteLength(JSON.stringify(exact.value)),1048576);assert.ok(exact.stats().candidates>=2);
 e.properties[1].name+='z';b.property+='z';assert.throws(()=>validateDatabaseIntegrity(build()),{code:'DATABASE_LIMIT'});
}));

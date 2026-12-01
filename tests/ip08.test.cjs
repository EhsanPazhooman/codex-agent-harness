const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),sync=require('node:fs'),path=require('node:path'),os=require('node:os');
const {parseYaml}=require('../dist/infrastructure/yaml'),{resolveProjectRoot}=require('../dist/infrastructure/paths'),{scanSourceInventory}=require('../dist/source/inventory');
const {buildNodeIndex}=require('../dist/graph/nodes'),{validateGraphReferences}=require('../dist/graph/validation'),{mergeGraphDocuments}=require('../dist/graph/merge'),{validateDatabaseIntegrity}=require('../dist/database/integrity');
const load=type=>parseYaml(sync.readFileSync(`tests/fixtures/valid/${type}.yaml`,'utf8'));
const paths={entity:'database/entities',database_table:'database/tables',database_mapping:'database/mappings',migration:'database/migrations',procedure:'database/procedures'};
const located=(record,i=0)=>({path:`project-knowledge/${paths[record.type]}/${i}.yaml`,record});
const edge=(from,relation,to,origin='semantic_review')=>({from,relation,to,origin,evidence:[]});
async function fixture(fn){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ip08-'));try{await fs.writeFile(path.join(dir,'source.ts'),'code');const inv=await scanSourceInventory(await resolveProjectRoot(dir),{include:['**'],exclude:[]});await fn({inv,dir});}finally{await fs.rm(dir,{recursive:true,force:true});}}
function graph(inv,entries=[],edges=[]){const n=buildNodeIndex(entries,inv);const s=validateGraphReferences({schema_version:1,edges:edges.filter(x=>x.origin==='structural_analysis')},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:edges.filter(x=>x.origin==='semantic_review')},'semantic_review',n);assert.ok(s.ok&&k.ok,JSON.stringify([s,k]));return mergeGraphDocuments(s.graph,k.graph);}
const diag=(r,c)=>assert.ok(!r.ok&&r.diagnostics.some(x=>x.code===c),JSON.stringify(r));
function fixtureRecords(){const entity=load('entity'),table=load('database_table'),mapping=load('database_mapping'),migration=load('migration'),procedure=load('procedure');table.columns=[{name:'value',type:'text',nullable:false}];table.constraints=[{type:'primary_key',columns:['value']}];table.indexes=[{columns:['value'],unique:true}];return [entity,table,mapping,migration,procedure];}

test('valid graph resolves mappings, origin provenance and all five record kinds',async()=>fixture(async({inv})=>{
 const records=fixtureRecords(),entries=records.map((r,i)=>located(r,i)),[ent,tbl,map,mig,proc]=records;
 const links=[edge(map.id,'MAPPING_OF',ent.id),edge(map.id,'MAPPING_OF',ent.id,'structural_analysis'),edge(map.id,'MAPS_COLUMN_IN',tbl.id),edge(ent.id,'MAPS_TO',tbl.id),edge(mig.id,'MODIFIES',tbl.id),edge(proc.id,'READS',tbl.id),edge(proc.id,'WRITES',tbl.id)];
 const g=graph(inv,entries,links),result=validateDatabaseIntegrity(g);assert.equal(result.ok,true);assert.deepEqual(result.model.counts,{entities:1,tables:1,mappings:1,migrations:1,procedures:1});
 assert.deepEqual(result.model.mappings,[{mapping:map.id,entity:ent.id,property:'value',table:tbl.id,column:'value',entityOrigins:['semantic_review','structural_analysis'],tableOrigins:['semantic_review']}]);
 result.model.mappings[0].entityOrigins.pop();records[0].properties[0].name='changed';assert.equal(validateDatabaseIntegrity(g).model.mappings[0].entityOrigins.length,2);
 const empty=validateDatabaseIntegrity(graph(inv));assert.equal(empty.ok,true);assert.equal(empty.model.mappings.length,0);
}));

test('isolated records, coverage and local member/reference rules',async()=>fixture(async({inv})=>{
 for(const coverage of ['reference_only','mapping_only','ddl_reviewed','deployed_metadata_reviewed']){const table=load('database_table');table.schema_coverage=coverage;assert.equal(validateDatabaseIntegrity(graph(inv,[located(table)])).ok,true);}
 const entity=load('entity'),table=load('database_table'),proc=load('procedure');entity.properties.push({...entity.properties[0]});table.columns=[{name:'x',type:'t',nullable:true},{name:'x',type:'t',nullable:false}];table.constraints=[{type:'check',columns:['x','x','missing']}];proc.parameters=[{name:'p',type:'t'},{name:'p',type:'t'}];
 const r=validateDatabaseIntegrity(graph(inv,[located(entity),located(table),located(proc)]));diag(r,'DUPLICATE_MEMBER');diag(r,'DUPLICATE_REFERENCE');diag(r,'UNRESOLVED_COLUMN');assert.equal(r.model,undefined);
 for(const code of ['primary_key','foreign_key','unique','check']){const t=load('database_table');t.columns=[{name:'A',type:'x',nullable:true},{name:'a',type:'x',nullable:true}];t.constraints=[{type:code,columns:['A','a']}];t.indexes=[{columns:[]},{columns:['a'],name:'i',unique:false}];assert.equal(validateDatabaseIntegrity(graph(inv,[located(t)])).ok,true);}
 const t=load('database_table');t.columns=[{name:' ',type:'x',nullable:true}];diag(validateDatabaseIntegrity(graph(inv,[located(t)])),'INVALID_NAME');
}));

test('mapping links and members must resolve in the exact targets',async()=>fixture(async({inv})=>{
 const [ent,tbl,map]=fixtureRecords(), entries=[ent,tbl,map].map((r,i)=>located(r,i));
 diag(validateDatabaseIntegrity(graph(inv,entries)), 'MISSING_MAPPING_ENDPOINT');
 diag(validateDatabaseIntegrity(graph(inv,entries,[edge(map.id,'MAPPING_OF',ent.id)])),'MISSING_MAPPING_ENDPOINT');
 const wrong={...map,property:'missing',column:'missing'};const links=[edge(map.id,'MAPPING_OF',ent.id),edge(map.id,'MAPS_COLUMN_IN',tbl.id)];const r=validateDatabaseIntegrity(graph(inv,[located(ent,0),located(tbl,1),located(wrong,2)],links));diag(r,'UNRESOLVED_PROPERTY');diag(r,'UNRESOLVED_COLUMN');
 const ent2={...ent,id:'ENT-OTHER'};diag(validateDatabaseIntegrity(graph(inv,[...entries,located(ent2,3)],[...links,edge(map.id,'MAPPING_OF',ent2.id)])),'AMBIGUOUS_MAPPING_ENDPOINT');
 const onlyMap=graph(inv,[located(ent,0),located(tbl,1)],[edge(ent.id,'MAPS_TO',tbl.id)]);assert.equal(validateDatabaseIntegrity(onlyMap).ok,true);
}));

test('handles, diagnostics and source data remain isolated',async()=>fixture(async({inv})=>{
 let calls=0;const forged={get edges(){calls++;throw Error('SECRET')}};for(const value of [forged,{},null,undefined])assert.throws(()=>validateDatabaseIntegrity(value),{code:'INVALID_CONTRACT'});assert.equal(calls,0);
 const table=load('database_table');table.columns=[{name:'SECRET-VALUE',type:'t',nullable:false},{name:'SECRET-VALUE',type:'t',nullable:false}];const g=graph(inv,[located(table)]),a=validateDatabaseIntegrity(g);assert.equal(a.ok,false);a.diagnostics[0].code='CHANGED';assert.equal(validateDatabaseIntegrity(g).diagnostics[0].code,'DUPLICATE_MEMBER');assert.ok(!JSON.stringify(validateDatabaseIntegrity(g)).includes('SECRET-VALUE'));
}));

test('diagnostic boundary is inclusive and duplicate occurrences are counted',async()=>fixture(async({inv})=>{
 function create(count){const t=load('database_table');t.columns=Array.from({length:count},()=>({name:'same',type:'text',nullable:false}));return graph(inv,[located(t)]);}
 const exact=validateDatabaseIntegrity(create(1001));assert.equal(exact.ok,false);assert.equal(exact.diagnostics.length,1000);
 assert.throws(()=>validateDatabaseIntegrity(create(1002)),{code:'DATABASE_LIMIT'});
}));

test('real inventory integration, many-to-many, immutable context and pure operations',async()=>fixture(async({inv,dir})=>{
 const {createGraphIndex}=require('../dist/graph/index'),{traverseGraph}=require('../dist/graph/traversal'),{verifyUnifiedEdge}=require('../dist/graph/verification');
 const [ent,tbl,map,mig,proc]=fixtureRecords(), ent2={...ent,id:'ENT-OTHER'},tbl2={...tbl,id:'TBL-OTHER'},map2={...map,id:'MAP-OTHER'};
 const entries=[ent,tbl,map,mig,proc,ent2,tbl2,map2].map((r,i)=>located(r,i));
 const support={kind:'source_review',path:'source.ts',hash:inv.files[0].hash,result:'supports',details:'D'},refute={...support,result:'refutes'};
 const links=[{...edge(map.id,'MAPPING_OF',ent.id),evidence:[support]},{...edge(map.id,'MAPPING_OF',ent.id,'structural_analysis'),evidence:[refute]},edge(map.id,'MAPS_COLUMN_IN',tbl.id),edge(map2.id,'MAPPING_OF',ent.id),edge(map2.id,'MAPS_COLUMN_IN',tbl2.id),edge(ent.id,'MAPS_TO',tbl2.id),edge(mig.id,'MODIFIES',tbl.id),edge(proc.id,'READS',tbl.id),edge(ent.id,'DEFINED_AT','FILE:source.ts','structural_analysis')];
 const original=await fs.readFile(path.join(dir,'source.ts'),'utf8'),restore=[];let reads=0,writes=0;
 function wrap(obj,name,write){const old=obj[name];if(typeof old!=='function')return;obj[name]=function(first,...args){if(typeof first==='string'&&path.resolve(first).startsWith(dir+path.sep)){if(write)writes++;else reads++;}return old.call(this,first,...args);};restore.push(()=>obj[name]=old);}
 for(const name of ['readFile','open','stat','lstat','readdir','opendir','realpath']){wrap(sync,name,false);wrap(fs,name,false);}for(const name of ['readFileSync','openSync','statSync','lstatSync','readdirSync','realpathSync'])wrap(sync,name,false);
 for(const name of ['writeFile','appendFile','rename','unlink','mkdir','rm']){wrap(sync,name,true);wrap(fs,name,true);}for(const name of ['writeFileSync','appendFileSync','renameSync','unlinkSync','mkdirSync','rmSync'])wrap(sync,name,true);
 try{
  const n=buildNodeIndex(entries,inv);const s=validateGraphReferences({schema_version:1,edges:links.filter(e=>e.origin==='structural_analysis')},'structural_analysis',n),k=validateGraphReferences({schema_version:1,edges:links.filter(e=>e.origin==='semantic_review')},'semantic_review',n);assert.ok(s.ok&&k.ok);const g=mergeGraphDocuments(s.graph,k.graph),r=validateDatabaseIntegrity(g);assert.equal(r.ok,true);assert.equal(r.model.mappings.length,2);
  assert.equal(g.edges().find(e=>e.from===map.id&&e.relation==='MAPPING_OF').evidence.length,2);const idx=createGraphIndex(n,g);assert.equal(verifyUnifiedEdge(idx,map.id,'MAPPING_OF',ent.id).verification.status,'contradicted');assert.ok(traverseGraph(idx,ent.id).nodes.some(v=>v.id==='FILE:source.ts'));assert.equal(verifyUnifiedEdge(idx,ent.id,'DEFINED_AT','FILE:source.ts').verification.status,'unverified');
  const changed=entries.map(e=>e.record.id===ent.id?{...e,record:{...e.record,properties:[]}}:e),n2=buildNodeIndex(changed,inv);
  const s2=validateGraphReferences({schema_version:1,edges:links.filter(e=>e.origin==='structural_analysis')},'structural_analysis',n2),k2=validateGraphReferences({schema_version:1,edges:links.filter(e=>e.origin==='semantic_review')},'semantic_review',n2);assert.ok(s2.ok&&k2.ok);assert.throws(()=>mergeGraphDocuments(s.graph,k2.graph),{code:'INVALID_CONTRACT'});diag(validateDatabaseIntegrity(mergeGraphDocuments(s2.graph,k2.graph)),'UNRESOLVED_PROPERTY');assert.equal(validateDatabaseIntegrity(g).ok,true);
 }finally{for(const r of restore.reverse())r();}
 assert.equal(reads,0);assert.equal(writes,0);assert.equal(await fs.readFile(path.join(dir,'source.ts'),'utf8'),original);
}));

test('database work budget counts repeated logical members at the inclusive boundary',async()=>fixture(async({inv})=>{
 const columns=Array.from({length:1388},(_,i)=>({name:`c${i}`,type:'t',nullable:false})),template=load('database_table');
 const records=Array.from({length:72},(_,i)=>located({...template,id:`TBL-${i}`,columns:i===71?columns.slice(0,1380):columns},i));
 assert.equal(validateDatabaseIntegrity(graph(inv,records)).ok,true);
 records[71].record.columns=columns.slice(0,1381);assert.throws(()=>validateDatabaseIntegrity(graph(inv,records)),{code:'DATABASE_LIMIT'});
}));

test('member spelling is exact and composite reference order stays untouched',async()=>fixture(async({inv})=>{
 const t=load('database_table');t.columns=[{name:'Name',type:'x',nullable:true},{name:'name',type:'x',nullable:false},{name:'\u00e9',type:'x',nullable:true},{name:'e\u0301',type:'x',nullable:true}];
 t.constraints=[{type:'foreign_key',columns:['name','Name'],details:'no target inferred'}];t.indexes=[{columns:['e\u0301','\u00e9']}];const before=JSON.stringify(t),result=validateDatabaseIntegrity(graph(inv,[located(t)]));assert.equal(result.ok,true);assert.equal(JSON.stringify(t),before);
 const t2=structuredClone(t);t2.constraints[0].columns=['NAME'];diag(validateDatabaseIntegrity(graph(inv,[located(t2)])),'UNRESOLVED_COLUMN');
}));

test('mapping ambiguity, wrong context and irrelevant edge ordering are deterministic',async()=>fixture(async({inv})=>{
 const [ent,tbl,map]=fixtureRecords(),tbl2={...tbl,id:'TBL-OTHER',columns:[{name:'other',type:'x',nullable:false}]};
 const entries=[ent,tbl,map,tbl2].map((r,i)=>located(r,i)),a=edge(map.id,'MAPPING_OF',ent.id),b=edge(map.id,'MAPS_COLUMN_IN',tbl.id),c=edge(map.id,'MAPS_COLUMN_IN',tbl2.id);
 const first=validateDatabaseIntegrity(graph(inv,entries,[a,b,c])),second=validateDatabaseIntegrity(graph(inv,[...entries].reverse(),[c,b,a]));assert.deepEqual(first,second);diag(first,'AMBIGUOUS_MAPPING_ENDPOINT');
 const wrong=validateDatabaseIntegrity(graph(inv,entries,[a,c]));diag(wrong,'UNRESOLVED_COLUMN');
 const n=buildNodeIndex(entries,inv),invalid=validateGraphReferences({schema_version:1,edges:[edge(map.id,'MAPPING_OF',tbl.id)]},'semantic_review',n);assert.equal(invalid.ok,false);
}));

test('compact result metadata byte limit is inclusive',async()=>fixture(async({inv})=>{
 const [ent,tbl,map]=fixtureRecords(),other={...map,id:'MAP-OTHER',property:'q'};ent.properties=[{name:'p',type:'x'},{name:'q',type:'x'}];map.property='p';
 const links=[edge(map.id,'MAPPING_OF',ent.id),edge(map.id,'MAPS_COLUMN_IN',tbl.id),edge(other.id,'MAPPING_OF',ent.id),edge(other.id,'MAPS_COLUMN_IN',tbl.id)];
 const make=()=>graph(inv,[ent,tbl,map,other].map((r,i)=>located(r,i)),links);
 const small=validateDatabaseIntegrity(make());assert.equal(small.ok,true);const overhead=Buffer.byteLength(JSON.stringify(small))-2,total=1048576-overhead;
 const first='p'+'x'.repeat(Math.floor(total/2)-1),second='q'+'y'.repeat(total-Math.floor(total/2)-1);
 ent.properties[0].name=first;ent.properties[1].name=second;map.property=first;other.property=second;
 const exact=validateDatabaseIntegrity(make());assert.equal(exact.ok,true);assert.equal(Buffer.byteLength(JSON.stringify(exact)),1048576);
 ent.properties[1].name+='y';other.property+='y';assert.throws(()=>validateDatabaseIntegrity(make()),{code:'DATABASE_LIMIT'});
}));

test('validation clones owned graph once, Knowledge once per record, and performs no YAML serialization',async()=>fixture(async({inv})=>{
 const [ent,tbl,map]=fixtureRecords(),g=graph(inv,[ent,tbl,map].map((x,i)=>located(x,i)),[edge(map.id,'MAPPING_OF',ent.id),edge(map.id,'MAPS_COLUMN_IN',tbl.id)]);
 const api=require('../dist/infrastructure/yaml'),yaml=require('yaml'),original=api.canonicalJson,oldStringify=yaml.stringify,oldClone=global.structuredClone;let clones=0,canon=0;
 api.canonicalJson=(...args)=>{canon++;return original(...args);};yaml.stringify=()=>{throw Error('unexpected');};global.structuredClone=(...args)=>{clones++;return oldClone(...args);};
 try{assert.equal(validateDatabaseIntegrity(g).ok,true);assert.equal(clones,1);assert.equal(canon,3);}finally{api.canonicalJson=original;yaml.stringify=oldStringify;global.structuredClone=oldClone;}
}));

test('missing entity link, blank references and malformed Unicode fail without exposing values',async()=>fixture(async({inv})=>{
 const [ent,tbl,map]=fixtureRecords(),entries=[ent,tbl,map].map((r,i)=>located(r,i));diag(validateDatabaseIntegrity(graph(inv,entries,[edge(map.id,'MAPS_COLUMN_IN',tbl.id)])),'MISSING_MAPPING_ENDPOINT');
 const bad={...map,property:'  ',column:'\ud800'},g=graph(inv,[located(ent,0),located(tbl,1),located(bad,2)],[edge(map.id,'MAPPING_OF',ent.id),edge(map.id,'MAPS_COLUMN_IN',tbl.id)]);
 const result=validateDatabaseIntegrity(g);assert.equal(result.ok,false);assert.equal(result.diagnostics.filter(x=>x.code==='INVALID_NAME').length,2);assert.equal(result.model,undefined);
}));

test('many-to-many member mappings need no inferred pairing or MAPS_TO',async()=>fixture(async({inv})=>{
 const [ent,tbl,map]=fixtureRecords();ent.properties.push({name:'second',type:'text'});tbl.columns.push({name:'second',type:'text',nullable:true});
 const m2={...map,id:'MAP-TWO',column:'second'},m3={...map,id:'MAP-THREE',property:'second'};
 const records=[ent,tbl,map,m2,m3],links=records.slice(2).flatMap(m=>[edge(m.id,'MAPPING_OF',ent.id),edge(m.id,'MAPS_COLUMN_IN',tbl.id)]);
 const result=validateDatabaseIntegrity(graph(inv,records.map((r,i)=>located(r,i)),links));assert.equal(result.ok,true);assert.equal(result.model.mappings.length,3);
 assert.deepEqual(result.model.mappings.map(m=>[m.property,m.column]).sort(),[['second','value'],['value','second'],['value','value']]);
}));

test('a property existing on another entity does not satisfy the selected target',async()=>fixture(async({inv})=>{
 const [ent,tbl,map]=fixtureRecords(),other={...ent,id:'ENT-OTHER',properties:[{name:'other',type:'x'}]};const entries=[ent,tbl,map,other].map((r,i)=>located(r,i));
 const r=validateDatabaseIntegrity(graph(inv,entries,[edge(map.id,'MAPPING_OF',other.id),edge(map.id,'MAPS_COLUMN_IN',tbl.id)]));diag(r,'UNRESOLVED_PROPERTY');
}));

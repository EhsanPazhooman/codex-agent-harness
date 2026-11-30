const {test}=require('node:test'); const assert=require('node:assert/strict'); const fs=require('node:fs'); const path=require('node:path');
const {parseYaml,serializeYaml}=require('../dist/infrastructure/yaml'); const m=require('../dist/contracts/models'); const rel=require('../dist/contracts/relations'); const ids=require('../dist/contracts/identities'); const v=require('../dist/validation/validator'); const {SchemaRegistry,ASSETS,SCHEMA_IDS}=require('../dist/validation/registry');
const fixture=(name,dir='valid')=>parseYaml(fs.readFileSync(path.join(__dirname,'fixtures',dir,name+'.yaml'),'utf8'));
test('all record schemas and fixtures, discriminator, identity, strictness and version',()=>{
 for(const type of Object.keys(m.PREFIXES)){const x=fixture(type); assert.equal(v.validateKnowledgeRecord(x).type,type); assert.deepEqual(v.validateKnowledgeRecordType(type,parseYaml(serializeYaml(x))),x); for(const patch of [{id:'BAD-X'},{type:'unknown'},{extra:true},{title:4},{schema_version:2}])assert.throws(()=>v.validateKnowledgeRecordType(type,{...x,...patch})); for(const key of ['id','title','description','evidence','schema_version','type']){const copy={...x}; delete copy[key]; assert.throws(()=>v.validateKnowledgeRecordType(type,copy));}}
 for(const f of ['version','discriminator','lifecycle','identity','database']) assert.throws(()=>v.validateKnowledgeRecord(fixture(f,'invalid')));
 const req=fixture('requirement'); for(const patch of [{acceptance_criteria:[]},{feature_id:'FEAT-X'},{status:'unknown'}]) assert.throws(()=>v.validateKnowledgeRecord({...req,...patch})); assert.throws(()=>v.validateKnowledgeRecord({...req,schema_version:2}),{code:'UNSUPPORTED_SCHEMA_VERSION'});
});
test('evidence kinds, results, paths, hashes and conditional inputs',()=>{
 for(const kind of m.EVIDENCE_KINDS) for(const result of m.EVIDENCE_RESULTS){const e=fixture('evidence-'+kind); e.result=result; assert.equal(v.validateEvidence(e).result,result);}
 const e=fixture('evidence-test_run'); for(const patch of [{hash:'placeholder'},{hash:'sha256:'+ 'A'.repeat(64)},{hash:'sha256:abcd'},{path:'../x'},{inputs:[]},{inputs:[{path:'/root',hash:e.hash}]},{inputs:[{path:'ok',hash:e.hash,extra:1}]},{extra:1}]) assert.throws(()=>v.validateEvidence({...e,...patch}));
 for(const kind of ['test_run','runtime_observation']) {const x=fixture('evidence-'+kind);delete x.inputs;assert.throws(()=>v.validateEvidence(x));} assert.throws(()=>v.validateEvidence(fixture('evidence','invalid')));
});
test('identity encoding is canonical and portable',()=>{
 for(const [kind,p,d] of [['symbol','src/نام #%.cs','A::M(string, int)#%'],['test','tests/a b.cs','case #1'],['test','tests/a.cs',undefined]]){const id=ids.makeIdentity(kind,p,d);const parsed=ids.parseIdentity(id);assert.equal(parsed.path,p);assert.equal(parsed.detail,d);}
 for(const id of ['FILE:backend/Models/User.cs','TEST:tests/RegistrationTests.cs','ENT-USER','REQ-AUTH-001']) assert.ok(ids.parseIdentity(id));
 for(const id of ['FILE:../x','FILE:/tmp/a','SYM:a','TEST:../x','REQ-lower','TEST:a#%41']) assert.throws(()=>ids.parseIdentity(id));
});
test('relation registry and graph shapes',()=>{
 assert.equal(rel.relationNames().length,16); const edge=fixture('edge'); assert.equal(v.validateGraphEdge(edge).relation,'SPECIFIED_BY'); assert.equal(v.validateGraphDocument(fixture('graph'),'semantic_review').edges.length,1); assert.throws(()=>v.validateGraphDocument(fixture('graph'),'structural_analysis'));
 for(const name of rel.relationNames()){const [from,to]=rel.relationDefinition(name); assert.ok(rel.permitsEndpoints(name,from[0],to[0])); assert.equal(rel.permitsEndpoints(name,'project','project'),false);}
 for(const patch of [{relation:'UNKNOWN'},{origin:'unknown'},{from:'../x'},{extra:1}])assert.throws(()=>v.validateGraphEdge({...edge,...patch})); assert.equal(v.validateGraphEdge({...edge,origin:'structural_analysis'}).origin,'structural_analysis');
});
test('registry compiles, reuses validators, and schema vocabularies agree',()=>{
 const r=new SchemaRegistry(); for(const name of ASSETS)assert.equal(typeof r.validateSchemaOnly(name,{}),'boolean'); assert.throws(()=>r.validateSchemaOnly('../x',{}),{code:'UNKNOWN_SCHEMA'});
 const schema=n=>parseYaml(fs.readFileSync(path.join(__dirname,'..','schemas',n+'.schema.yaml'),'utf8'));
 assert.deepEqual(schema('graph-edge').properties.relation.enum,rel.relationNames()); assert.deepEqual(schema('requirement').properties.status.enum,m.LIFECYCLE); assert.deepEqual(schema('evidence').properties.kind.enum,m.EVIDENCE_KINDS); assert.deepEqual(schema('evidence').properties.result.enum,m.EVIDENCE_RESULTS); assert.deepEqual(schema('database-table').properties.schema_coverage.enum,m.COVERAGE); assert.deepEqual(schema('database-table').properties.constraints.items.properties.type.enum,m.CONSTRAINTS);
 for(const type of Object.keys(m.PREFIXES)){const s=schema(SCHEMA_IDS[type]); assert.equal(s.properties.type.const,type); assert.ok(new RegExp(s.properties.id.pattern).test(m.PREFIXES[type]+'X'));}
});
test('safe boundary rejects hostile values without exposing data or invoking getters',()=>{
 let invoked=false; const getter={}; Object.defineProperty(getter,'type',{enumerable:true,get(){invoked=true;throw Error('secret')}}); const cycle={};cycle.self=cycle;
 for(const x of [getter,cycle,Object.create({type:'feature'}),new Date(),{type:'feature',secret:123n},JSON.parse('{"__proto__":1}')])assert.throws(()=>v.validateKnowledgeRecord(x),e=>!e.message.includes('secret')); assert.equal(invoked,false);
 const x=fixture('feature');const before=JSON.stringify(x);v.validateKnowledgeRecord(x);assert.equal(JSON.stringify(x),before);
});
test('database nested fields and coverage are structurally enforced',()=>{
 const table=fixture('database_table');
 for(const coverage of m.COVERAGE) assert.equal(v.validateKnowledgeRecord({...table,schema_coverage:coverage}).schema_coverage,coverage);
 const populated={...table,columns:[{name:'id',type:'int',nullable:false,default:'0'}],constraints:[{type:'primary_key',columns:['id']}],indexes:[{columns:['id'],unique:true}]}; v.validateKnowledgeRecord(populated);
 for(const patch of [{columns:[{name:'id',type:'int',nullable:'false'}]},{constraints:[{type:'unknown',columns:[]}]},{indexes:[{columns:[],extra:true}]}]) assert.throws(()=>v.validateKnowledgeRecord({...populated,...patch}));
 const entity=fixture('entity');assert.throws(()=>v.validateKnowledgeRecord({...entity,properties:[{name:'x',type:'s',extra:true}]}));
 const procedure=fixture('procedure');assert.throws(()=>v.validateKnowledgeRecord({...procedure,parameters:[{name:'x',type:'s',extra:true}]}));
});
test('registry reports duplicate, missing and malformed trusted assets without network',t=>{
 const os=require('node:os'), cp=require('node:child_process'); const root=fs.mkdtempSync(path.join(os.tmpdir(),'contract-assets-')); t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.cpSync(path.join(__dirname,'..','dist'),path.join(root,'dist'),{recursive:true}); fs.cpSync(path.join(__dirname,'..','schemas'),path.join(root,'schemas'),{recursive:true});
 const run=()=>{const result=cp.spawnSync(process.execPath,['-e',`try {new (require(${JSON.stringify(path.join(root,'dist','validation','registry'))}).SchemaRegistry)(); process.stdout.write('ok')} catch(e) {process.stdout.write(e.code)}`],{cwd:os.tmpdir(),encoding:'utf8',timeout:10000,env:{...process.env,NODE_PATH:path.join(__dirname,'..','node_modules')}});assert.equal(result.status,0,result.stderr);return result.stdout;};
 assert.equal(run(),'ok'); const target=path.join(root,'schemas','project.schema.yaml'); const original=fs.readFileSync(target,'utf8');
 fs.writeFileSync(target,original.replace('project.schema.yaml','evidence.schema.yaml')); assert.equal(run(),'DUPLICATE_SCHEMA_ID');
 fs.writeFileSync(target,original.replace('project.schema.yaml','wrong.schema.yaml')); assert.equal(run(),'SCHEMA_ASSET_ERROR');
 fs.writeFileSync(target,original.replace('https://codexagentharness.local/schemas/evidence.schema.yaml','https://invalid.example/unavailable.schema.yaml')); assert.equal(run(),'SCHEMA_ASSET_ERROR');
 fs.writeFileSync(target,'not: [valid'); assert.equal(run(),'SCHEMA_ASSET_ERROR'); fs.rmSync(target); assert.equal(run(),'SCHEMA_ASSET_ERROR');
});

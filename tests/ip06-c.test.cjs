const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const yaml=require('yaml');const {parseYaml}=require('../dist/infrastructure/yaml');const {createKnowledgeIndex}=require('../dist/knowledge/index');
const req=id=>({schema_version:1,id:`REQ-${id}`,type:'requirement',title:'T',description:'D',evidence:[],status:'draft',acceptance_criteria:['C']});
const entry=(id='A',name=id)=>({path:`project-knowledge/requirements/${name}.yaml`,record:req(id)});
const error=(fn,code='INVALID_CONTRACT')=>assert.throws(fn,e=>e.code===code&&!e.message.includes('PRIVATE'));
test('rejects all five independently observed malformed inputs without invoking accessors',()=>{
 const a=entry(),b=entry('B','a');let called=0;const array=[a];Object.defineProperty(array,'extra',{get(){called++;throw Error('PRIVATE')}});
 for(const x of [[{...a,extra:1}],[{...a,path:'project-knowledge/features/a.yaml'}],[{...a,path:'src/r.yaml'}],[a,{...b,path:'project-knowledge/requirements/A.yaml'}],array])assert.throws(()=>createKnowledgeIndex(x));
 assert.equal(called,0);
});
test('strict collection and wrapper shapes reject getters, holes, symbols and exotic prototypes',()=>{
 let called=0;const getter=[];Object.defineProperty(getter,'0',{get(){called++;throw Error('PRIVATE')},enumerable:true});
 const exotic=[entry()];Object.setPrototypeOf(exotic,{});const symbol=[entry()];symbol[Symbol('x')]=1;
 const wrapper={path:entry().path};Object.defineProperty(wrapper,'record',{enumerable:true,get(){called++;throw Error('PRIVATE')}});
 const cycle={};cycle.x=cycle;
 const dangerous=Object.create(null);dangerous.__proto__='PRIVATE';
 for(const value of [null,{},new Array(1),getter,exotic,symbol,[wrapper],[{path:entry().path}], [{...entry(),x:1}], [{...entry(),record:cycle}], [{...entry(),record:dangerous}], [{...entry(),record:new Date()}]])error(()=>createKnowledgeIndex(value));
 assert.equal(called,0);
 for(const record of [{...req('A'),schema_version:2},{...req('A'),type:'feature'},{...req('A'),id:'CAP-A'}])assert.throws(()=>createKnowledgeIndex([{...entry(),record}]));
});
test('all twelve types require their authorized single-level managed paths',()=>{
 const types={project:'global.yaml',architecture:'architecture/a.yaml',capability:'capabilities/a.yaml',feature:'features/a.yaml',requirement:'requirements/a.yaml',decision:'decisions/a.yaml',api:'apis/a.yaml',entity:'database/entities/a.yaml',database_table:'database/tables/a.yaml',database_mapping:'database/mappings/a.yaml',migration:'database/migrations/a.yaml',procedure:'database/procedures/a.yaml'};
 const records=Object.entries(types).map(([type,p])=>({path:`project-knowledge/${p}`,record:parseYaml(fs.readFileSync(`tests/fixtures/valid/${type}.yaml`,'utf8'))}));
 const index=createKnowledgeIndex(records);assert.equal(index.all().length,12);
 const a=entry();for(const path of ['project-knowledge/requirements/sub/a.yaml','project-knowledge/graph/relationships.yaml','project-knowledge/Requirements/a.yaml','project-knowledge/requirements/.env.yaml','project-knowledge/requirements/credentials.yaml','project-knowledge/requirements/../a.yaml','project-knowledge/requirements/a.yml','project-knowledge/requirements/\ud800.yaml'])error(()=>createKnowledgeIndex([{...a,path}]));
});
test('uniqueness, exact lookup, deterministic ordering and detached ownership',()=>{
 const a=entry('A'),b=entry('B'),input=[b,a];const before=JSON.stringify([a,b]);const x=createKnowledgeIndex(input);input.push(entry('C'));
 assert.deepEqual(x.all().map(v=>v.record.id),['REQ-A','REQ-B']);assert.deepEqual(x.all(),createKnowledgeIndex([a,b]).all());
 assert.equal(x.get('req-a'),undefined);assert.equal(x.get('REQ-A').record.id,'REQ-A');assert.deepEqual(x.byType('feature'),[]);assert.equal(createKnowledgeIndex([]).all().length,0);
 error(()=>x.get(null));error(()=>x.byType('nonsense'));assert.equal(JSON.stringify([a,b]),before);
 const returned=x.get('REQ-A');returned.record.acceptance_criteria.push('changed');returned.record.title='changed';x.all().splice(0);x.byType('requirement').pop();a.record.title='changed';a.path='changed';
 assert.equal(x.get('REQ-A').record.title,'T');assert.deepEqual(x.get('REQ-A').record.acceptance_criteria,['C']);assert.equal(Object.isFrozen(x),true);
 for(const entries of [[entry(),entry('A','other')],[entry(),{...entry('A','other'),record:{...req('A'),title:'different'}}],[entry(),entry('B','A')],[entry(),entry('B','a')]])error(()=>createKnowledgeIndex(entries),'DUPLICATE_KNOWLEDGE');
});
test('lookup does not invoke YAML serialization and protects nested evidence',()=>{
 const a=entry();a.record.evidence=[{kind:'test_run',path:'a.txt',hash:'sha256:'+'a'.repeat(64),result:'supports',details:'D',inputs:[{path:'b.txt',hash:'sha256:'+'b'.repeat(64)}]}];
 const x=createKnowledgeIndex([a]),old=yaml.stringify;yaml.stringify=()=>{throw Error('unexpected');};
 try {const e=x.get('REQ-A');e.record.evidence[0].inputs[0].path='changed';assert.equal(x.all()[0].record.evidence[0].inputs[0].path,'b.txt');assert.equal(x.byType('requirement').length,1);}
 finally {yaml.stringify=old;}
});
test('record and aggregate resource ceilings, and serializer error distinctions',()=>{
 const many=Array.from({length:1000},(_,i)=>entry(String(i)));assert.equal(createKnowledgeIndex(many).all().length,1000);error(()=>createKnowledgeIndex([...many,entry('OVER')]),'KNOWLEDGE_LIMIT');
 error(()=>createKnowledgeIndex([{...entry(),path:'x'.repeat(1048577)}]),'KNOWLEDGE_LIMIT');
 assert.throws(()=>createKnowledgeIndex([{...entry(),record:{...req('A'),description:'x'.repeat(1048577)}}]),{code:'NOT_PERSISTABLE'});
 const old=yaml.stringify;yaml.stringify=()=> 'x'.repeat(1048576);
 try {assert.equal(createKnowledgeIndex(many.slice(0,16)).all().length,16);error(()=>createKnowledgeIndex(many.slice(0,17)),'KNOWLEDGE_LIMIT');} finally {yaml.stringify=old;}
 yaml.stringify=()=>{throw Error('PRIVATE')};try{assert.throws(()=>createKnowledgeIndex([entry()]),e=>e.code==='NOT_PERSISTABLE'&&!e.message.includes('PRIVATE'));}finally{yaml.stringify=old;}
});
test('location metadata budget is inclusive at the exact UTF-8 byte limit',()=>{
 const prefix='project-knowledge/requirements/',suffix='.yaml';const name='x'.repeat(1048576-Buffer.byteLength(prefix+suffix));
 const a={path:prefix+name+suffix,record:req('A')};assert.equal(createKnowledgeIndex([a]).get('REQ-A').path.length,1048576);
 error(()=>createKnowledgeIndex([{...a,path:prefix+name+'x'+suffix}]),'KNOWLEDGE_LIMIT');
});

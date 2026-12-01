const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {serializeYaml,YAML_MAX_BYTES}=require('../dist/infrastructure/yaml');
const {resolveProjectRoot}=require('../dist/infrastructure/paths');
const {loadKnowledgeRepository}=require('../dist/knowledge/repository');
const {createKnowledgeIndex}=require('../dist/knowledge/index');
const {validateRequirementChange:change,requirementFingerprint:fp}=require('../dist/knowledge/lifecycle');
const {LIFECYCLE,TRANSITIONS}=require('../dist/contracts/models');
const {validateKnowledgeForPersistence}=require('../dist/validation/validator');
const {canonicalSourceScope,sourceScopeFingerprint}=require('../dist/source/scope-identity');
const req=(status='draft')=>({schema_version:1,id:'REQ-ONE',type:'requirement',title:'T',description:'D',evidence:[],status,acceptance_criteria:['C']});
const decision=(a,b,kind)=>({kind,previous:fp(a),proposed:fp(b),reason:'Reviewed'});
const dirs=['architecture','capabilities','features','requirements','decisions','apis','database/entities','database/tables','database/mappings','database/migrations','database/procedures','graph'];
async function fixture(t) { const root=await fs.mkdtemp(path.join(os.tmpdir(),'ip06-')); t.after(()=>fs.rm(root,{recursive:true,force:true})); return root; }
async function layout(root) { for(const d of dirs) await fs.mkdir(path.join(root,'project-knowledge',d),{recursive:true}); await fs.copyFile('tests/fixtures/valid/project.yaml',path.join(root,'project-knowledge/global.yaml')); }

test('TD-001 shared logical data is bounded before YAML output, escaping retains final limit',()=>{
 const child=spawnSync(process.execPath,['--max-old-space-size=64','-e',`const {serializeYaml}=require('./dist/infrastructure/yaml'); const s='x'.repeat(131072); const o={s}; try { serializeYaml(Array(1024).fill(o)); process.exit(2); } catch(e) { if(e.code!=='YAML_LIMIT') process.exit(3); }`],{cwd:process.cwd(),timeout:10000});
 assert.equal(child.status,0,child.stderr.toString());
 for(const x of ['x'.repeat(YAML_MAX_BYTES+1),'é'.repeat(YAML_MAX_BYTES/2+1),'\0'.repeat(600000)]) assert.throws(()=>serializeYaml(x),{code:'YAML_LIMIT'});
 assert.equal(serializeYaml({b:2,a:'x'}),'"a": "x"\n"b": 2\n');
 assert.throws(()=>serializeYaml({get x(){throw Error('getter');}})); const cycle={}; cycle.self=cycle; assert.throws(()=>serializeYaml(cycle)); assert.throws(()=>serializeYaml(new Date()));
 assert.throws(()=>validateKnowledgeForPersistence({...req(),description:'x'.repeat(YAML_MAX_BYTES+1)}),{code:'NOT_PERSISTABLE'});
});
test('collection requires fixed complete layout and validates all supported record types',async t=>{
 const root=await fixture(t); const project=await resolveProjectRoot(root);
 assert.equal((await loadKnowledgeRepository(project)).status,'missing');
 await fs.mkdir(path.join(root,'project-knowledge')); assert.equal((await loadKnowledgeRepository(project)).status,'incomplete');
 await layout(root);
 const pairs={architecture:'architecture',capabilities:'capability',features:'feature',requirements:'requirement',decisions:'decision',apis:'api','database/entities':'entity','database/tables':'database_table','database/mappings':'database_mapping','database/migrations':'migration','database/procedures':'procedure'};
 for(const [dir,type] of Object.entries(pairs)) await fs.copyFile(`tests/fixtures/valid/${type}.yaml`,path.join(root,'project-knowledge',dir,'record.yaml'));
 let result=await loadKnowledgeRepository(project); assert.equal(result.status,'loaded',JSON.stringify(result)); assert.equal(result.index.all().length,12);
 const reqEntry=result.index.byType('requirement')[0]; assert.equal(result.index.get(reqEntry.record.id).path,reqEntry.path);
 reqEntry.record.title='mutated'; assert.notEqual(result.index.get(reqEntry.record.id).record.title,'mutated');
 await fs.copyFile('tests/fixtures/valid/requirement.yaml',path.join(root,'project-knowledge/requirements/duplicate.yaml'));
 assert.equal((await loadKnowledgeRepository(project)).status,'invalid');
});
test('unexpected, nested, wrong type, and unsafe locations fail without a partial index',async t=>{
 const root=await fixture(t); await layout(root); const p=await resolveProjectRoot(root); const dir=path.join(root,'project-knowledge/requirements');
 await fs.mkdir(path.join(dir,'nested')); assert.equal((await loadKnowledgeRepository(p)).status,'invalid'); await fs.rm(path.join(dir,'nested'),{recursive:true});
 await fs.copyFile('tests/fixtures/valid/feature.yaml',path.join(dir,'a.yaml')); assert.equal((await loadKnowledgeRepository(p)).status,'invalid');
 await fs.rm(path.join(dir,'a.yaml')); await fs.writeFile(path.join(dir,'credentials.yaml'),'sensitive'); assert.equal((await loadKnowledgeRepository(p)).status,'invalid');
});
test('missing, incomplete, invalid YAML and oversized file have distinct failures',async t=>{
 const root=await fixture(t), p=await resolveProjectRoot(root);
 assert.equal((await loadKnowledgeRepository(p)).status,'missing');
 await fs.mkdir(path.join(root,'project-knowledge')); assert.equal((await loadKnowledgeRepository(p)).status,'incomplete');
 await layout(root); const global=path.join(root,'project-knowledge/global.yaml'); await fs.rm(global);
 assert.equal((await loadKnowledgeRepository(p)).status,'incomplete');
 await fs.copyFile('tests/fixtures/valid/project.yaml',global);
 const f=path.join(root,'project-knowledge/requirements/a.yaml'); await fs.writeFile(f,'a: ['); assert.equal((await loadKnowledgeRepository(p)).status,'invalid');
 await fs.writeFile(f,'x'.repeat(YAML_MAX_BYTES+1)); assert.equal((await loadKnowledgeRepository(p)).status,'limit');
});
test('file symlink is rejected when platform permits it',async t=>{
 const root=await fixture(t); await layout(root); const f=path.join(root,'project-knowledge/requirements/a.yaml');
 try { await fs.symlink(path.resolve('tests/fixtures/valid/requirement.yaml'),f); } catch(e) { if(['EPERM','EACCES','ENOSYS'].includes(e.code)) return t.skip(`symlink creation unavailable: ${e.code}`); throw e; }
 assert.notEqual((await loadKnowledgeRepository(await resolveProjectRoot(root))).status,'loaded');
});
test('index rejects duplicates and is independent of enumeration and caller mutation',()=>{
 const a=req(),b={...req(),id:'REQ-TWO'}; const x=createKnowledgeIndex([{path:'project-knowledge/requirements/a.yaml',record:b},{path:'project-knowledge/requirements/b.yaml',record:a}]);
 assert.deepEqual(x.all().map(x=>x.record.id),['REQ-ONE','REQ-TWO']); a.title='changed'; assert.equal(x.get('REQ-ONE').record.title,'T');
 assert.throws(()=>createKnowledgeIndex([{path:'project-knowledge/requirements/a.yaml',record:b},{path:'project-knowledge/requirements/b.yaml',record:b}]));
});
test('lifecycle matrix denies unauthorized transitions and protects claim and decisions',()=>{
 for(const from of LIFECYCLE) for(const to of LIFECYCLE) {
  const a=req(from),b=req(to); const result=change(a,b,[]);
  assert.equal(result.ok,from===to,`${from} -> ${to}`);
  if(from!==to && !TRANSITIONS[from].includes(to)) assert.equal(result.reason,'invalid_transition');
 }
 const a=req(),b=req('approved'); assert.equal(change(a,b,[decision(a,b,'approval')]).ok,true);
 assert.equal(change(a,b,[decision(req('approved'),b,'approval')]).ok,false);
 const revised={...b,title:'New'}; assert.equal(change(b,revised,[]).ok,false); assert.equal(change(b,revised,[decision(b,revised,'approval')]).ok,true);
 assert.equal(change(b,{...b,id:'REQ-TWO'},[]).ok,false);
 const verified=req('verified'), edited={...verified,status:'verified',title:'New'}; assert.equal(change(verified,edited,[decision(verified,edited,'approval')]).ok,false);
});
test('transitions require reviewed fresh claim evidence, and refutation blocks verification',()=>{
 const hash='sha256:'+'a'.repeat(64),scope=canonicalSourceScope({include:['**'],exclude:[]});
 const inventory={schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),complete:true,files:[{path:'a.txt',language:'text',read_status:'hashed',size_bytes:1,hash}],exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0},issues:[]};
 const evidence={kind:'source_review',path:'a.txt',hash,result:'supports',details:'review'};
 const a={...req('approved'),evidence:[evidence]}, b={...a,status:'implemented'};
 assert.equal(change(a,b,[decision(a,b,'implementation')],inventory).ok,true);
 assert.equal(change(a,b,[decision(a,b,'implementation')],{...inventory,files:[]}).ok,false);
 const c={...b,status:'verified'}; assert.equal(change(b,c,[decision(b,c,'verification')],inventory).ok,true);
 const refuted={...c,evidence:[evidence,{...evidence,result:'refutes'}]}; assert.equal(change(b,refuted,[decision(b,refuted,'verification')],inventory).ok,false);
 const partial={...c,evidence:[{...evidence,result:'partial'}]}; assert.equal(change(b,partial,[decision(b,partial,'verification')],inventory).ok,false);
 const back={...c,status:'approved'}; assert.equal(change(c,back,[decision(c,back,'correction')]).ok,true);
 const retired={...c,status:'deprecated'}; assert.equal(change(c,retired,[decision(c,retired,'deprecation')]).ok,true);
});
test('persistence wrapper retains controlled error for large valid record',()=>{
 assert.throws(()=>validateKnowledgeForPersistence({...req(),description:'x'.repeat(YAML_MAX_BYTES+1)}),{code:'NOT_PERSISTABLE'});
});
test('decisions bind both versions and protect every claim field without mutating inputs',()=>{
 const previous=req('approved'),before=JSON.stringify(previous);
 for(const field of ['title','description','acceptance_criteria']) {
  const candidate={...previous,[field]:field==='acceptance_criteria'?['different']:'different'}; const saved=JSON.stringify(candidate);
  assert.equal(change(previous,candidate,[]).ok,false);
  assert.equal(change(previous,candidate,[decision(previous,candidate,'approval')]).ok,true);
  const other={...candidate,title:'other'}; assert.equal(change(previous,other,[decision(previous,candidate,'approval')]).ok,false);
  assert.equal(JSON.stringify(candidate),saved);
 }
 assert.equal(JSON.stringify(previous),before);
 const x={...previous,status:'deprecated'}; assert.equal(change(previous,x,[decision({...previous,description:'old'},x,'deprecation')]).ok,false);
});
test('filename rename preserves ID and loading leaves repository bytes untouched',async t=>{
 const root=await fixture(t); await layout(root); const p=await resolveProjectRoot(root),d=path.join(root,'project-knowledge/requirements');
 await fs.copyFile('tests/fixtures/valid/requirement.yaml',path.join(d,'one.yaml'));
 const first=await loadKnowledgeRepository(p); assert.equal(first.status,'loaded'); const id=first.index.byType('requirement')[0].record.id;
 const data=await fs.readFile(path.join(d,'one.yaml')); await fs.rename(path.join(d,'one.yaml'),path.join(d,'two.yaml'));
 const second=await loadKnowledgeRepository(p); assert.equal(second.status,'loaded'); assert.equal(second.index.get(id).path,'project-knowledge/requirements/two.yaml'); assert.deepEqual(await fs.readFile(path.join(d,'two.yaml')),data);
});

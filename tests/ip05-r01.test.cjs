const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const yaml=require('../dist/infrastructure/yaml');
const state=require('../dist/source/state-validation');
const {evaluateEvidenceFreshness:one,evaluateEvidenceCollection:many}=require('../dist/evidence/freshness');
const {verifyKnowledgeRecord:record,verifyGraphEdge:edge}=require('../dist/evidence/verification');
const {canonicalSourceScope,sourceScopeFingerprint}=require('../dist/source/scope-identity');
const hash='sha256:'+'a'.repeat(64);
const ev=details=>({kind:'source_review',path:'a.txt',hash,result:'supports',details});
const req=evidence=>({schema_version:1,id:'REQ-A',type:'requirement',title:'t',description:'d',status:'draft',acceptance_criteria:['c'],evidence});
const graph=evidence=>({from:'REQ-A',relation:'VERIFIED_BY',to:'TEST:a.txt',origin:'structural_analysis',evidence});
const scope=canonicalSourceScope({include:['**'],exclude:[]});
const inv={schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),complete:true,files:[],exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0},issues:[]};
const operations=(items,inventory=inv)=>[()=>one(items[0],inventory),()=>many(items,inventory),()=>record(req(items),inventory),()=>edge(graph(items),inventory)];
const limit=fn=>assert.throws(fn,e=>e.code==='EVIDENCE_LIMIT' && !/secret|\.env|sha256|[A-Z]:\\/.test(e.message));

test('all APIs reject oversized UTF-8 evidence and accept ordinary evidence',()=>{
 for(const details of ['x'.repeat(1048577),'😀'.repeat(262145)]) for(const fn of operations([ev(details)])) limit(fn);
 for(const fn of operations([ev('normal')])) assert.doesNotThrow(fn);
});
test('aggregate budget counts repeated objects and string values',()=>{
 const shared=ev('x'.repeat(400000));
 for(const items of [[shared,shared,shared],[ev(shared.details),ev(shared.details),ev(shared.details)]])
  for(const fn of operations(items).slice(1)) limit(fn);
});
test('final YAML byte check still rejects escaping expansion',()=>{
 const item=ev('\0'.repeat(600000));
 for(const fn of operations([item])) limit(fn);
});
test('reference boundary counts duplicates and rejects before serializer or inventory',()=>{
 const item={...ev('x'),inputs:Array.from({length:999},()=>({path:'a.txt',hash}))};
 for(const fn of operations([item])) assert.doesNotThrow(fn);
 const over={...item,inputs:[...item.inputs,{path:'a.txt',hash}]};
 const oldYaml=yaml.serializeYaml,oldInventory=state.validateSourceInventory;
 let writes=0,validations=0;
 yaml.serializeYaml=(...args)=>{writes++; return oldYaml(...args)};
 state.validateSourceInventory=(...args)=>{validations++; return oldInventory(...args)};
 try {
  for(const fn of operations([over],{})) limit(fn);
  const across=[{...ev('x'),inputs:item.inputs},ev('x')];
  for(const fn of operations(across,{}).slice(1)) limit(fn);
  assert.equal(writes,0); assert.equal(validations,0);
 } finally { yaml.serializeYaml=oldYaml; state.validateSourceInventory=oldInventory; }
});
test('hostile shapes remain rejected without accessing getters',()=>{
 let called=false; const item=ev('secret'); Object.defineProperty(item,'details',{enumerable:true,get(){called=true; throw Error('secret')}});
 for(const fn of operations([item])) assert.throws(fn);
 assert.equal(called,false);
 const cyclic=ev('x'); cyclic.extra=cyclic;
 for(const fn of operations([cyclic])) assert.throws(fn);
 const exotic=Object.assign(Object.create({}),ev('x'));
 for(const fn of operations([exotic])) assert.throws(fn);
 let deep={}; for(let i=0;i<70;i++) deep={x:deep};
 for(const fn of operations([{...ev('x'),extra:deep}])) assert.throws(fn);
});
test('shared 128 MiB logical payload rejected in bounded subprocesses',()=>{
 const script=String.raw`
 const f=require('./dist/evidence/freshness'),v=require('./dist/evidence/verification');
 const hash='sha256:'+'a'.repeat(64),e={kind:'source_review',path:'a.txt',hash,result:'supports',details:'x'.repeat(512*1024)},items=Array(256).fill(e);
 const r={schema_version:1,id:'REQ-A',type:'requirement',title:'t',description:'d',status:'draft',acceptance_criteria:['c'],evidence:items};
 const g={from:'REQ-A',relation:'VERIFIED_BY',to:'TEST:a.txt',origin:'structural_analysis',evidence:items};
 try { ({collection:()=>f.evaluateEvidenceCollection(items,{}),record:()=>v.verifyKnowledgeRecord(r,{}),edge:()=>v.verifyGraphEdge(g,{})})[process.argv[1]](); process.exitCode=2; }
 catch(e) { if(e.code!=='EVIDENCE_LIMIT') {console.error(e.code);process.exitCode=3} }
 `;
 for(const mode of ['collection','record','edge']) {
  const child=spawnSync(process.execPath,['--max-old-space-size=96','-e',script,mode],{cwd:process.cwd(),timeout:15000,encoding:'utf8',windowsHide:true,env:{...process.env,NODE_OPTIONS:''}});
  assert.equal(child.error,undefined,mode); assert.equal(child.status,0,`${mode}: ${child.stderr}`); assert.equal(child.signal,null);
 }
});

const {test}=require('node:test');const assert=require('node:assert/strict');
const {requirementFingerprint:fp,validateRequirementChange:change}=require('../dist/knowledge/lifecycle');
const {LIFECYCLE,TRANSITIONS}=require('../dist/contracts/models');
const {canonicalSourceScope,sourceScopeFingerprint}=require('../dist/source/scope-identity');
const h=c=>'sha256:'+c.repeat(64),scope=canonicalSourceScope({include:['**'],exclude:[]});
const obs=(path,hash=h('a'))=>({path,language:'text',read_status:'hashed',size_bytes:1,hash});
const inventory=(files=[obs('a.txt')])=>({schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),complete:true,files,exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0},issues:[]});
const ev=(result='supports',path='a.txt')=>({kind:'source_review',path,hash:h('a'),result,details:'review'});
const req=(status='draft',evidence=[])=>({schema_version:1,id:'REQ-A',type:'requirement',title:'T',description:'D',evidence,status,acceptance_criteria:['C']});
const decision=(a,b,kind,reason='reviewed')=>({kind,previous:fp(a),proposed:fp(b),reason});
const all=(a,b)=>['approval','implementation','verification','correction','deprecation'].map(k=>decision(a,b,k));
test('D-F01 rejects array-valued and other malformed decision kinds, even with valid decisions',()=>{
 const a=req(),b=req();const good=decision(a,b,'approval');for(const kind of [['approval'],1,null,{},true]) {const malformed={...good,kind};assert.equal(change(a,b,[malformed]).ok,false);assert.equal(change(a,b,[good,malformed]).ok,false);}
});
test('decision validation rejects malformed shapes, duplicates and over-budget values without getters',()=>{
 const a=req(),b=req(),good=decision(a,b,'approval');let called=0;const accessor={...good};Object.defineProperty(accessor,'reason',{enumerable:true,get(){called++;throw Error('SECRET')}});
 const arr=[good];Object.defineProperty(arr,'other',{get(){called++;throw Error('SECRET')}});const sparse=new Array(1),cycle={};cycle.self=cycle;
 const exotic=[good];Object.setPrototypeOf(exotic,{});const symbol=[good];symbol[Symbol('x')]=1;
 for(const input of [null,{},sparse,arr,exotic,symbol,[accessor],[cycle],[{...good,reason:''}],[{...good,reason:' '.repeat(2)}],[{...good,reason:'x'.repeat(4097)}],[{...good,previous:'bad'}],[{...good,proposed:h('A')}],[{...good,extra:true}],[{kind:'approval'}],Array(11).fill(good),[good,good]])assert.equal(change(a,b,input).ok,false);
 assert.equal(called,0);assert.equal(change(a,b,[{...good,reason:'x'.repeat(4096)}]).ok,true);
 const large=all(a,b).map(d=>({...d,reason:'é'.repeat(4096)}));assert.equal(change(a,b,large).ok,true);assert.equal(change(a,b,[{...good,kind:'x'.repeat(1048577)}]).ok,false);
});
test('fingerprints bind both complete versions while ignoring object key insertion order',()=>{
 const a=req(),reordered={acceptance_criteria:['C'],status:'draft',evidence:[],description:'D',title:'T',type:'requirement',id:'REQ-A',schema_version:1};
 assert.equal(fp(a),fp(reordered));for(const b of [{...a,title:'X'},{...a,status:'approved'},{...a,evidence:[ev()]},{...a,acceptance_criteria:['C','D']},{...a,id:'REQ-B'}])assert.notEqual(fp(a),fp(b));
 const b={...a,status:'approved'},d=decision(a,b,'approval');assert.equal(change(a,b,[d]).ok,true);
 for(const [old,next] of [[{...a,description:'old'},b],[a,{...b,title:'other'}],[{...a,id:'REQ-B'},{...b,id:'REQ-B'}]])assert.equal(change(old,next,[d]).ok,false);
});
test('all 25 lifecycle combinations with and without matching decisions and fresh evidence',()=>{
 for(const from of LIFECYCLE)for(const to of LIFECYCLE){const a=req(from,[ev()]),b=req(to,[ev()]);const allowed=from===to||TRANSITIONS[from].includes(to);
  assert.equal(change(a,b,[],inventory()).ok,from===to,`${from} -> ${to} without decisions`);
  assert.equal(change(a,b,all(a,b),inventory()).ok,allowed,`${from} -> ${to} with decisions`);
 }
});
test('approved claim revisions require bound approval, correction where needed and cleared evidence',()=>{
 for(const status of ['approved','implemented','verified'])for(const field of ['title','description','acceptance_criteria']){
  const a=req(status,[ev()]),b={...a,status:'approved',evidence:[],[field]:field==='acceptance_criteria'?['new']:'new'};
  assert.equal(change(a,b,[]).ok,false);assert.equal(change(a,b,[decision(a,b,'approval')]).ok,status==='approved');
  const decisions=[decision(a,b,'approval'),...(status==='approved'?[]:[decision(a,b,'correction')])];assert.equal(change(a,b,decisions).ok,true);
  const advanced={...b,status:'verified'};assert.equal(change(a,advanced,all(a,advanced)).ok,false);
  const carried={...b,evidence:[ev()]};assert.equal(change(a,carried,all(a,carried)).ok,false);
 }
 const a=req('deprecated'),b={...a,status:'approved',title:'new'};assert.equal(change(a,b,all(a,b)).ok,false);
 assert.equal(change(req('approved'),{...req('approved'),id:'REQ-B'},[]).ok,false);
});
test('forward transitions use reviewed fresh evidence and IP-05 refutation precedence',()=>{
 const inv=inventory([obs('a.txt'),obs('b.txt')]);
 const ddl={...ev(),kind:'ddl_review'}, da=req('approved',[ddl]), db=req('implemented',[ddl]);assert.equal(change(da,db,[decision(da,db,'implementation')],inv).ok,true);
 for(const [from,to,kind] of [['approved','implemented','implementation'],['implemented','verified','verification']]) {
  for(const [evidence,ok] of [[[ev()],true],[[ev('partial')],false],[[ev('partial'),ev('partial')],false],[[ev('inconclusive')],false],[[ev('supports','missing.txt')],false],[[ev(),ev('refutes')],false],[[ev(),{...ev('refutes','b.txt'),hash:h('b')}],true]]) {
   const a=req(from,evidence),b=req(to,evidence);assert.equal(change(a,b,[decision(a,b,kind)],inv).ok,ok,`${from} ${JSON.stringify(evidence)}`);
   assert.equal(change(a,b,[],inv).ok,false);
  }
  const a=req(from,[ev()]),b=req(to,[ev()]);assert.equal(change(a,b,[decision(a,b,kind)],inventory([obs('a.txt',h('b'))])).ok,false);
 }
 for(const kind of ['test_run','runtime_observation']){const item={...ev(),kind,inputs:[{path:'b.txt',hash:h('a')}]};const a=req('approved',[item]),b=req('implemented',[item]);assert.equal(change(a,b,[decision(a,b,'implementation')],inv).ok,false);
 const x=req('implemented',[item]),y=req('verified',[item]);assert.equal(change(x,y,[decision(x,y,'verification')],inv).ok,true);assert.equal(change(x,y,[decision(x,y,'verification')],inventory([obs('a.txt')])).ok,false);}
});
test('same-status evidence changes preserve recorded status without asserting current verification',()=>{
 const a=req('verified',[ev()]),b=req('verified',[ev('refutes')]);const result=change(a,b,[],inventory());
 assert.equal(result.ok,true);assert.equal(result.candidate.status,'verified');assert.equal(result.candidate.evidence[0].result,'refutes');assert.equal('verification' in result,false);
 const stale=change(a,a,[],inventory([obs('a.txt',h('b'))]));assert.equal(stale.ok,true);assert.equal(stale.candidate.status,'verified');
});
test('all evidence inputs and incomplete observations are evaluated without scans',()=>{
 const e={...ev(),kind:'test_run',inputs:[{path:'b.txt',hash:h('a')},{path:'c.txt',hash:h('a')}]};const a=req('implemented',[e]),b=req('verified',[e]),d=[decision(a,b,'verification')];
 const complete=inventory([obs('a.txt'),obs('b.txt'),obs('c.txt')]);assert.equal(change(a,b,d,complete).ok,true);
 assert.equal(change(a,b,d,inventory([obs('a.txt'),obs('b.txt')])).ok,false);
 assert.equal(change(a,b,d,inventory([obs('a.txt'),obs('b.txt'),obs('c.txt',h('b'))])).ok,false);
 const partial={...complete,complete:false,issues:[{code:'directory_failure'}]};assert.equal(change(a,b,d,partial).ok,true);
 const fs=require('node:fs');const old=fs.readFileSync;fs.readFileSync=()=>{throw Error('unexpected project read')};try{assert.equal(change(a,b,d,complete).ok,true);}finally{fs.readFileSync=old;}
});
test('inputs and successful results are isolated, deterministic and reject non-persistable candidates',()=>{
 const a=req('draft'),b=req('approved'),d=[decision(a,b,'approval')],inv=inventory(),before=JSON.stringify([a,b,d,inv]);const result=change(a,b,d,inv);
 assert.equal(result.ok,true);assert.deepEqual(change(a,b,d,inv),result);result.candidate.acceptance_criteria.push('changed');result.decisions[0].reason='changed';assert.equal(JSON.stringify([a,b,d,inv]),before);
 const huge={...b,description:'x'.repeat(1048577)};const failure=change(a,huge,[]);assert.equal(failure.ok,false);assert.equal('candidate' in failure,false);
});

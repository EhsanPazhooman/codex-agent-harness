const {test}=require('node:test');
const assert=require('node:assert/strict');
const {canonicalSourceScope,sourceScopeFingerprint}=require('../dist/source/scope-identity');
const {evaluateEvidenceFreshness:one,evaluateEvidenceCollection:many}=require('../dist/evidence/freshness');
const {verifyKnowledgeRecord:record,verifyGraphEdge:edge}=require('../dist/evidence/verification');
const h=c=>'sha256:'+c.repeat(64);
const scope=canonicalSourceScope({include:['**'],exclude:[]});
const obs=(path,hash=h('a'))=>({path,language:'text',read_status:'hashed',size_bytes:1,hash});
const inv=(files=[],complete=true)=>({schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),complete,files,exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0},issues:complete?[]:[{code:'directory_failure'}]});
const ev=(result='supports',path='a.txt',hash=h('a'))=>({kind:'source_review',path,hash,result,details:'claim'});
const req=evidence=>({schema_version:1,id:'REQ-ONE',type:'requirement',title:'T',description:'D',status:'verified',acceptance_criteria:['C'],evidence});
const graph=evidence=>({from:'REQ-ONE',relation:'VERIFIED_BY',to:'TEST:tests/a.txt',origin:'structural_analysis',evidence});
const clone=x=>JSON.parse(JSON.stringify(x));

test('primary bytes, non-hashed statuses, absent and scope',()=>{
 assert.equal(one(ev(),inv([obs('a.txt')])).freshness,'fresh');
 assert.equal(one(ev(),inv([obs('a.txt',h('b'))])).paths[0].reason,'hash_mismatch');
 for(const status of ['unreadable','oversized','disappeared','unresolved']) {
  const o={path:'a.txt',language:'text',read_status:status}; if(status==='oversized') o.size_bytes=1048577;
  const f=one(ev(),inv([o])); assert.equal(f.freshness,'unknown'); assert.equal(f.paths[0].reason,status);
 }
 for(const complete of [true,false]) assert.equal(one(ev(),inv([],complete)).paths[0].reason,'not_observed');
 assert.equal(one(ev('supports','.env'),inv()).paths[0].reason,'outside_scope');
 assert.equal(one(ev('supports','A.txt'),inv([obs('a.txt')])).paths[0].reason,'not_observed');
 assert.equal(one(ev(),inv([obs('a.txt')],false)).freshness,'fresh');
});
test('all inputs, mixed observations, duplicate and conflicting references',()=>{
 const e={...ev(),kind:'test_run',inputs:[{path:'b.txt',hash:h('a')},{path:'c.txt',hash:h('a')},{path:'d.txt',hash:h('a')}]};
 let f=one(e,inv([obs('a.txt'),obs('b.txt'),obs('c.txt',h('b'))]));
 assert.equal(f.freshness,'stale'); assert.deepEqual(f.paths.map(p=>p.reason),['hash_match','hash_match','hash_mismatch','not_observed']);
 f=one(e,inv([obs('a.txt'),obs('b.txt'),obs('c.txt')])); assert.equal(f.freshness,'unknown');
 const dup={...ev(),inputs:[{path:'a.txt',hash:h('a')},{path:'a.txt',hash:h('a')}]};
 assert.equal(one(dup,inv([obs('a.txt')])).paths.length,3); assert.equal(one(dup,inv([obs('a.txt')])).freshness,'fresh');
 dup.inputs[1].hash=h('b'); assert.equal(one(dup,inv([obs('a.txt')])).freshness,'stale');
});
test('verification precedence, uncertainty, warnings and order',()=>{
 const i=inv([obs('a.txt'),obs('b.txt',h('b'))]);
 const run=es=>record(req(es),i);
 assert.equal(run([]).status,'unverified');
 assert.equal(run([ev('inconclusive')]).status,'unverified');
 assert.equal(run([ev('supports','missing.txt')]).status,'stale');
 assert.equal(run([ev('supports','b.txt')]).status,'stale');
 assert.equal(run([ev('partial'),ev('partial')]).status,'partially_verified');
 assert.equal(run([ev()]).status,'verified');
 assert.equal(run([ev(),ev('refutes')]).status,'contradicted');
 const a=run([ev(),ev('refutes','b.txt')]); assert.equal(a.status,'verified');
 assert.deepEqual(a.warnings.map(x=>x.code),['stale_evidence','conflicting_evidence']);
 const b=run([ev('partial'),ev('supports','b.txt')]); assert.equal(b.status,'partially_verified'); assert.equal(b.warnings[0].code,'stale_evidence');
 assert.deepEqual(many([ev(),ev('refutes')],i).map(x=>x.evidence_index),[0,1]);
 assert.deepEqual(run([ev(),ev()]),run([ev(),ev()]));
 assert.equal(run([ev('inconclusive','b.txt')]).status,'unverified');
});
test('record and edge validation, immutability and lifecycle independence',()=>{
 const r=req([ev('refutes')]), i=inv([obs('a.txt')]), before=clone([r,i]);
 assert.equal(record(r,i).status,'contradicted'); assert.deepEqual([r,i],before); assert.equal(r.status,'verified');
 assert.equal(edge(graph([ev()]),i).status,'verified'); assert.equal(edge(graph([]),i).status,'unverified');
 assert.throws(()=>record({...r,evidence:[{...ev(),hash:h('A')}]},i));
 assert.throws(()=>one({...ev(),path:'../private'},i));
 assert.throws(()=>one({...ev(),extra:true},i));
 for(const kind of ['test_run','runtime_observation']) assert.throws(()=>one({...ev(),kind,inputs:[]},i));
 assert.throws(()=>one(ev(),{...i,complete:false}));
 assert.throws(()=>edge({...graph([]),to:'REQ-TWO'},i));
});
test('test and runtime bytes do not claim execution or environment freshness',()=>{
 for(const kind of ['test_run','runtime_observation']) {
  const e={...ev(),kind,inputs:[{path:'b.txt',hash:h('a')}]};
  const result=record(req([e]),inv([obs('a.txt'),obs('b.txt')]));
  assert.equal(result.status,'verified'); assert.ok(result.warnings.some(w=>w.code==='local_bytes_only'));
  assert.equal(JSON.stringify(result).includes('execution'),false); assert.equal(JSON.stringify(result).includes('environment'),false);
 }
});
test('bounded and sanitized output and no filesystem access after schema initialization',()=>{
 const i=inv([obs('a.txt')]); one(ev(),i); // initialize trusted registry
 const fs=require('node:fs'); const old=fs.readFileSync; fs.readFileSync=()=>{throw Error('unexpected filesystem read')};
 try { assert.equal(one(ev(),i).freshness,'fresh'); } finally { fs.readFileSync=old; }
 const secret='.env'; const output=JSON.stringify(one(ev('supports',secret),i)); assert.equal(output.includes(secret),false);
 assert.throws(()=>many(Array.from({length:1001},()=>ev()),i), e=>['EVIDENCE_LIMIT','INVALID_CONTRACT'].includes(e.code) && !e.message.includes('a.txt'));
 const large={...ev(),inputs:Array.from({length:1000},()=>({path:'a.txt',hash:h('a')}))};
 assert.throws(()=>one(large,i),{code:'EVIDENCE_LIMIT'});
 assert.throws(()=>many([{...ev(),details:'x'.repeat(1024*1024+1)}],i),{code:'EVIDENCE_LIMIT'});
});

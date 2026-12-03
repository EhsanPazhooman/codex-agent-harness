const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateTargetQuery } = require('../dist/context/query');
const { QueryBudget, QUERY_WORK_LIMIT, RESULT_BYTE_LIMIT, jsonStringBytes, ResultAdmission } = require('../dist/context/budget');
const { preflightContextInput: preflight } = require('../dist/context/preflight');
const validate = q => validateTargetQuery(q, new QueryBudget());
const invalid = fn => assert.throws(fn, { code:'INVALID_CONTRACT' });

test('all query shapes are detached and exact', () => {
 for (const q of [{kind:'id',id:'REQ-X'}, {kind:'path',path:'x'}, {kind:'symbol',name:'x'}, {kind:'symbol',name:'x',path:'a'}, {kind:'keyword',text:' text '}]) {
  const r=validate(q); assert.equal(r.available,true); assert.deepEqual(r.query,q); assert.notEqual(r.query,q);
 }
 for (const q of [{kind:'x',text:'x'}, {kind:'id',id:'x',extra:1}, {kind:'symbol',name:'x',path:undefined}, {kind:'keyword',text:'  '}, {kind:'path',path:''}, {kind:'id',id:'\u0000'}, {kind:'id',id:'\ud800'}, {kind:'id'}, null, []]) invalid(()=>validate(q));
});

test('query validation rejects hooks and proxies without invoking them', () => {
 let calls=0; const getter={kind:'id'}; Object.defineProperty(getter,'id',{enumerable:true,get(){calls++;return 'x'}});
 const proxy=new Proxy({}, {ownKeys(){calls++;throw Error()}});
 invalid(()=>validate(getter)); invalid(()=>validate(proxy)); invalid(()=>validate(Object.assign(Object.create({x:1}),{kind:'id',id:'x'})));
 invalid(()=>validate({kind:'id',id:'x',[Symbol()]:1})); assert.equal(calls,0);
});

test('query text limits are inclusive in code units and UTF-8 bytes', () => {
 assert.equal(validate({kind:'keyword',text:'x'.repeat(4096)}).available,true);
 assert.equal(validate({kind:'keyword',text:'x'.repeat(4097)}).reason,'query_limit');
 assert.equal(validate({kind:'keyword',text:'é'.repeat(2048)}).available,true);
 assert.equal(validate({kind:'keyword',text:'é'.repeat(2049)}).reason,'query_limit');
 assert.equal(validate({kind:'keyword',text:'😀'.repeat(1024)}).available,true);
 assert.equal(validate({kind:'keyword',text:'😀'.repeat(1025)}).reason,'query_limit');
});

test('structured preflight rejects hostile descriptors and unsupported JSON values', () => {
 let calls=0; const p=new Proxy({}, {getPrototypeOf(){calls++; throw Error()}}); invalid(()=>preflight({p}));
 const a=[1]; a.extra=1; invalid(()=>preflight(a)); invalid(()=>preflight(Object.create({a:1})));
 const obj=Object.create(null); Object.defineProperty(obj,'__proto__',{value:1,enumerable:true}); invalid(()=>preflight(obj));
 for (const x of [undefined,1n,Symbol(),()=>{},NaN,Infinity,Number.MAX_SAFE_INTEGER+1,'\ud800']) invalid(()=>preflight(x));
 const hidden={}; Object.defineProperty(hidden,'x',{value:1}); invalid(()=>preflight(hidden));
 assert.equal(calls,0); assert.doesNotThrow(()=>preflight(Object.assign(Object.create(null),{x:1})));
});

test('structured preflight depth and node limits are inclusive', () => {
 const chain=n=>{let v=null; for(let i=0;i<n;i++) v=[v]; return v};
 assert.doesNotThrow(()=>preflight(chain(64))); assert.throws(()=>preflight(chain(65)),{code:'CONTEXT_LIMIT'});
 assert.doesNotThrow(()=>preflight(Array(9999).fill(null))); assert.throws(()=>preflight(Array(10000).fill(null)),{code:'CONTEXT_LIMIT'});
});

test('operation reservations refuse before callbacks and account lowercase expansion', () => {
 const b=new QueryBudget(); assert.equal(b.charge(QUERY_WORK_LIMIT-23),true); let calls=0;
 if(b.lowercase(1)) { calls++; 'İ'.toLowerCase(); }
 assert.equal(calls,0); assert.equal(b.work,QUERY_WORK_LIMIT-23);
 const c=new QueryBudget(); assert.equal(c.lowercase(1),true); assert.equal(c.work,24); assert.equal('İ'.toLowerCase().length,2);
 assert.equal(c.comparison(2,3),true); assert.equal(c.work,54); assert.equal(c.inspection(1),true); assert.equal(c.work,60);
 assert.throws(()=>c.charge(Number.MAX_SAFE_INTEGER+1),{code:'INVALID_CONTRACT'});
});

test('escaped JSON accounting equals native compact JSON for bounded strings', () => {
 for(const s of ['', 'a"\\\n\u0001', 'é😀', '\ud800', '\udc00', 'x'.repeat(100)]) {
  const b=new QueryBudget(); assert.equal(jsonStringBytes(s,b),Buffer.byteLength(JSON.stringify(s))); assert.equal(b.work,s.length*6);
 }
 const b=new QueryBudget(); b.charge(QUERY_WORK_LIMIT); assert.equal(jsonStringBytes('x',b),null); assert.equal(b.work,QUERY_WORK_LIMIT);
});

test('candidate and output admission are inclusive, atomic and count separators', () => {
 const c=new ResultAdmission(2); for(let i=0;i<100;i++) assert.equal(c.admit(1),'admitted');
 assert.equal(c.count,100); assert.equal(c.bytes,201); assert.equal(c.admit(1),'candidate_limit'); assert.equal(c.bytes,201);
 const d=new ResultAdmission(2); assert.equal(d.admit(RESULT_BYTE_LIMIT-2),'admitted'); assert.equal(d.bytes,RESULT_BYTE_LIMIT);
 assert.equal(d.admit(0),'result_bytes'); assert.equal(d.count,1); assert.equal(d.bytes,RESULT_BYTE_LIMIT);
 const e=new ResultAdmission(2); assert.equal(e.admit(RESULT_BYTE_LIMIT-1),'result_bytes'); assert.equal(e.count,0); assert.equal(e.bytes,2);
 assert.throws(()=>new ResultAdmission(RESULT_BYTE_LIMIT+1),{code:'CONTEXT_LIMIT'});
 const metadata='"id":'+JSON.stringify('a"b'); const bytes=Buffer.byteLength('{'+metadata+','+metadata+'}');
 const m=new ResultAdmission(2); assert.equal(m.admit(bytes),'admitted'); assert.equal(m.bytes,2+bytes);
});

test('oversize query rejects before UTF-8 measurement and search refuses before execution', () => {
 const old=Buffer.byteLength; let measured=0, searched=0;
 Buffer.byteLength=function(...args){measured++;return old.apply(this,args)};
 try { assert.equal(validate({kind:'id',id:'x'.repeat(4097)}).reason,'query_limit'); assert.equal(measured,0); assert.equal(validate({kind:'id',id:'x'}).available,true); assert.equal(measured,1); } finally { Buffer.byteLength=old; }
 const b=new QueryBudget(); if(b.search(100000,100000)) searched++; assert.equal(searched,1);
 const c=new QueryBudget(); if(c.search(100000,50000)) searched++; assert.equal(searched,1); assert.equal(c.work,0);
 const exhausted=new QueryBudget(); exhausted.charge(QUERY_WORK_LIMIT);
 assert.deepEqual(validateTargetQuery({kind:'id',id:'x'},exhausted),{available:false,reason:'work_limit'});
});

test('compact envelope accounting includes repeated fields and array separators', () => {
 const pieces=['{"id":"a\\\"b"}','{"id":"a\\\"b"}'];
 const full='{"candidates":['+pieces.join(',')+'],"reason":"x"}';
 const empty='{"candidates":[],"reason":"x"}';
 const a=new ResultAdmission(Buffer.byteLength(empty));
 for(const p of pieces) assert.equal(a.admit(Buffer.byteLength(p)),'admitted');
 assert.equal(a.bytes,Buffer.byteLength(full));
});

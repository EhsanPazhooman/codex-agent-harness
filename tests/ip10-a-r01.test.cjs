const {test}=require('node:test');
const assert=require('node:assert/strict');
const {preflightContextInput:preflight}=require('../dist/context/preflight');
const {validateTargetQuery:validate}=require('../dist/context/query');
const {QueryBudget,QUERY_WORK_LIMIT}=require('../dist/context/budget');
const bad=fn=>assert.throws(fn,{code:'INVALID_CONTRACT'});

test('R01 F01 rejects large query shapes before descriptor inspection',()=>{
 const q={kind:'id',id:'REQ-X'}; for(let i=0;i<20000;i++)q['extra'+i]=0;
 let calls=0; const old=Object.getOwnPropertyDescriptor;
 Object.getOwnPropertyDescriptor=function(...a){calls++;return old.apply(this,a)};
 try {
  const b=new QueryBudget(); b.charge(QUERY_WORK_LIMIT); bad(()=>validate(q,b)); assert.equal(calls,0);
  bad(()=>validate({kind:'id',id:'REQ-X',name:'unexpected'},new QueryBudget())); assert.equal(calls,1);
  calls=0; assert.equal(validate({kind:'id',id:'REQ-X'},new QueryBudget()).available,true); assert.equal(calls,2);
 } finally {Object.getOwnPropertyDescriptor=old;}
});

test('R01 F02 rejects altered-prototype exotics without hooks and accepts plain records',()=>{
 let calls=0; const factories=[()=>new Date(),()=>new Map(),()=>new Set(),()=>new Uint8Array(2),()=>new Number(1),()=>new String('x'),()=>new Boolean(false),()=>Object(Symbol()),()=>Object(1n),()=>/x/,()=>new ArrayBuffer(4),()=>new DataView(new ArrayBuffer(2)),()=>new Error(),()=>Promise.resolve(),()=>new WeakMap(),()=>new WeakSet(),()=>new Map().entries()];
 for(const make of factories){
  for(const nested of [false,true]){
   const x=make(); Object.setPrototypeOf(x,null); Object.defineProperty(x,Symbol.toStringTag,{get(){calls++;throw Error('tag')}});
   bad(()=>preflight(nested?{x}:x));
  }
  const x=make(); Object.setPrototypeOf(x,null); Object.assign(x,{kind:'id',id:'REQ-X'}); bad(()=>validate(x,new QueryBudget()));
 }
 const p=new Proxy({}, {getPrototypeOf(){calls++;throw Error('trap')}}); bad(()=>preflight({p})); bad(()=>validate(p,new QueryBudget()));
 const ordinary=Object.assign(Object.create(null),{kind:'id',id:'REQ-X'}); assert.equal(validate(ordinary,new QueryBudget()).available,true); assert.doesNotThrow(()=>preflight({ordinary,arr:[1]})); assert.equal(calls,0);
});

test('R01 F03 invalid scalar shape precedes query and work limits',()=>{
 for(const path of [undefined,null,3,{},'']) {
  bad(()=>validate({kind:'symbol',name:'x'.repeat(4097),path},new QueryBudget()));
  const b=new QueryBudget(); b.charge(QUERY_WORK_LIMIT); bad(()=>validate({kind:'symbol',name:'x',path},b));
 }
 assert.equal(validate({kind:'symbol',name:'x'.repeat(4097),path:'ok'},new QueryBudget()).reason,'query_limit');
 const b=new QueryBudget(); b.charge(QUERY_WORK_LIMIT); assert.equal(validate({kind:'symbol',name:'x',path:'ok'},b).reason,'work_limit');
});

test('R01 F04 search reserves needle and comparisons without overflow',()=>{
 for(const [h,n,cost] of [[1,4096,24582],[3,3,54],[4,2,72],[4,0,24],[0,0,0]]) {const b=new QueryBudget();assert.equal(b.search(h,n),true);assert.equal(b.work,cost);}
 const cost=24582, exact=new QueryBudget(); exact.charge(QUERY_WORK_LIMIT-cost); assert.equal(exact.search(1,4096),true); assert.equal(exact.work,QUERY_WORK_LIMIT);
 const over=new QueryBudget(); over.charge(QUERY_WORK_LIMIT-cost+1); let executions=0; if(over.search(1,4096))executions++; assert.equal(executions,0); assert.equal(over.work,QUERY_WORK_LIMIT-cost+1);
 for(const [h,n] of [[Number.MAX_SAFE_INTEGER,0],[0,Number.MAX_SAFE_INTEGER],[Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER],[100000,50000]]) {const b=new QueryBudget();assert.equal(b.search(h,n),false);assert.equal(b.work,0);}
 assert.throws(()=>new QueryBudget().search(Number.MAX_SAFE_INTEGER+1,0),{code:'INVALID_CONTRACT'});
});

test('R01 F05 avoids byte measurement for known oversized strings and keys',()=>{
 const original=Buffer.byteLength;let calls=0;Buffer.byteLength=function(...a){calls++;return original.apply(this,a)};
 try {
  assert.throws(()=>preflight('x'.repeat(1048577)),{code:'CONTEXT_LIMIT'});assert.equal(calls,0);
  const obj=Object.create(null);obj['k'.repeat(1048577)]=null;assert.throws(()=>preflight(obj),{code:'CONTEXT_LIMIT'});assert.equal(calls,0);
  assert.throws(()=>preflight(['a'.repeat(1048576),'b']),{code:'CONTEXT_LIMIT'});assert.equal(calls,1);
  assert.doesNotThrow(()=>preflight('a'.repeat(1048576)));assert.equal(calls,2);
  assert.doesNotThrow(()=>preflight('é'.repeat(524288)));assert.equal(calls,3);
  assert.throws(()=>preflight('é'.repeat(524289)),{code:'CONTEXT_LIMIT'});assert.equal(calls,4);
 } finally {Buffer.byteLength=original;}
});

test('R01 one-over UTF-8 byte limit below code-unit limit',()=>{
 const s='é'.repeat(2048)+'a';assert.equal(s.length,2049);assert.equal(Buffer.byteLength(s),4097);
 assert.equal(validate({kind:'keyword',text:s},new QueryBudget()).reason,'query_limit');
 assert.equal(validate({kind:'keyword',text:'é'.repeat(2048)},new QueryBudget()).available,true);
});

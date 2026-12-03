const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createSecretKey,webcrypto}=require('node:crypto');
const {preflightContextInput:preflight}=require('../dist/context/preflight');
const {validateTargetQuery:validate}=require('../dist/context/query');
const {QueryBudget}=require('../dist/context/budget');
const bad=fn=>assert.throws(fn,{code:'INVALID_CONTRACT'});

test('R02 F06 rejects crypto symbol hooks and proxy prototypes without invoking them',async()=>{
 const key=createSecretKey(Buffer.alloc(16)); const cryptoKey=await webcrypto.subtle.generateKey({name:'AES-GCM',length:128},true,['encrypt']);
 const symbols=[Object.getOwnPropertySymbols(key).find(s=>s.description==='kKeyType'),Object.getOwnPropertySymbols(cryptoKey).find(s=>s.description==='kKeyObject')];
 assert.ok(symbols.every(Boolean)); let calls=0;
 for(const symbol of symbols){
  const make=()=>{const x={kind:'id',id:'REQ-X'};Object.defineProperty(x,symbol,{get(){calls++;throw Error('hook')}});return x};
  bad(()=>preflight(make())); bad(()=>preflight({nested:make()})); bad(()=>validate(make(),new QueryBudget()));
  assert.equal(calls,0); assert.throws(()=>make()[symbol],/hook/); calls=0;
 }
 for(const mode of ['direct','nested','query']){
  const proto=new Proxy({}, {get(){calls++;throw Error('prototype hook')}});const x=Object.assign(Object.create(proto),{kind:'id',id:'REQ-X'});
  bad(()=>mode==='query'?validate(x,new QueryBudget()):preflight(mode==='nested'?{x}:x)); assert.equal(calls,0);
  assert.throws(()=>x.probe,/prototype hook/); assert.equal(calls,1);calls=0;
 }
 for(const make of [()=>createSecretKey(Buffer.alloc(16)),()=>cryptoKey]) {
  const original=make(); bad(()=>preflight(original));bad(()=>validate(original,new QueryBudget()));
  Object.setPrototypeOf(original,null);bad(()=>preflight(original));bad(()=>preflight({original}));bad(()=>validate(original,new QueryBudget()));
 }
 for(const make of [()=>new Date(),()=>new Map(),()=>new Set(),()=>new Uint8Array(1),()=>new Number(1),()=>new String('x'),()=>new Boolean(false),()=>Object(Symbol()),()=>Object(1n),()=>/x/,()=>new ArrayBuffer(4),()=>new DataView(new ArrayBuffer(2)),()=>new Error(),()=>new WeakMap(),()=>new WeakSet(),()=>new Map().entries()]){
  const x=make();Object.setPrototypeOf(x,null);assert.equal(Object.getOwnPropertySymbols(x).length,0);bad(()=>preflight(x));bad(()=>preflight({x}));bad(()=>validate(x,new QueryBudget()));
 }
 const plain={kind:'id',id:'REQ-X'}, bare=Object.assign(Object.create(null),plain);
 assert.equal(validate(plain,new QueryBudget()).available,true);assert.equal(validate(bare,new QueryBudget()).available,true);assert.doesNotThrow(()=>preflight([plain,bare]));
});

test('R02 F07 bounds array key regex and numeric conversion before inspection',()=>{
 const oldTest=RegExp.prototype.test, OldNumber=global.Number;let scans=[],conversions=[];
 RegExp.prototype.test=function(s){scans.push(s.length);return oldTest.call(this,s)};
 function number(value){if(typeof value==='string')conversions.push(value.length);return OldNumber(value)};Object.setPrototypeOf(number,OldNumber);global.Number=number;
 try {
  for(const key of ['9'.repeat(1048577),'x'.repeat(1048577),'01','00','-1','1.0']) {const x=new Array(1);x[key]=null;bad(()=>preflight(x));}
  assert.ok(scans.every(n=>n<=10));assert.ok(conversions.every(n=>n<=10));
  assert.equal(scans.some(n=>n>10),false);assert.equal(conversions.some(n=>n>10),false);
  scans=[];conversions=[];assert.doesNotThrow(()=>preflight([null,null]));assert.deepEqual(scans,[1,1]);assert.deepEqual(conversions,[1,1]);
 } finally {RegExp.prototype.test=oldTest;global.Number=OldNumber;}
});

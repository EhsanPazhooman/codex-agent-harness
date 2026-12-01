const {test}=require('node:test');const assert=require('node:assert/strict');const yaml=require('yaml');
const {requirementFingerprint:fp,validateRequirementChange:change}=require('../dist/knowledge/lifecycle');
const {canonicalSourceScope,sourceScopeFingerprint}=require('../dist/source/scope-identity');
const hash='sha256:'+'a'.repeat(64),scope=canonicalSourceScope({include:['**'],exclude:[]});
const ev={kind:'source_review',path:'a.txt',hash,result:'supports',details:'review'};
const inventory={schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),complete:true,files:[{path:'a.txt',language:'text',read_status:'hashed',size_bytes:1,hash}],exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0},issues:[]};
const req=status=>({schema_version:1,id:'REQ-A',type:'requirement',title:'T',description:'D',evidence:[ev],status,acceptance_criteria:['C']});
const decision=(a,b,kind='approval')=>({kind,previous:fp(a),proposed:fp(b),reason:'review'});

test('oversized unexpected keys and malformed values reject before stringify or large joins',()=>{
 const a=req('draft'),b=req('approved'),good=decision(a,b),large='x'.repeat(262144),multi={...good};
 for(let i=0;i<32;i++)multi[`${i}-${large}`]=true;
 const single={...good,[large]:true},shared={nested:'x'.repeat(262144)},repeated=Array(10).fill({...good,reason:shared});
 const cases=[[single],[multi],repeated,[{...good,kind:'x'.repeat(1048576)}],[{...good,previous:'x'.repeat(1048576)}],[{...good,proposed:'x'.repeat(1048576)}],[{...good,reason:'x'.repeat(4097)}]];
 const originalStringify=yaml.stringify, originalJoin=Array.prototype.join;let calls=0,maxJoin=0;
 yaml.stringify=(...args)=>{calls++;return originalStringify(...args)};
 Array.prototype.join=function(...args){const result=originalJoin.apply(this,args);maxJoin=Math.max(maxJoin,Buffer.byteLength(result));return result;};
 try {for(const item of cases){const result=change(a,b,item,inventory);assert.deepEqual(result,{ok:false,reason:'invalid_decisions'});}assert.equal(calls,0);assert.ok(maxJoin<65536,`unexpected join size ${maxJoin}`);
 const ok=change(a,b,[good],inventory);assert.equal(ok.ok,true);assert.ok(calls>0);}
 finally {yaml.stringify=originalStringify;Array.prototype.join=originalJoin;}
});

test('decision descriptors are strict, bounded and owned',()=>{
 const a=req('draft'),b=req('approved'),d=decision(a,b);let hits=0;const accessor={...d};Object.defineProperty(accessor,'reason',{enumerable:true,get(){hits++;return 'review'}});
 const extra=[d];Object.defineProperty(extra,'extra',{get(){hits++;return 1}});const sparse=new Array(1),sym=[d];sym[Symbol('x')]=1;
 const exotic=[d];Object.setPrototypeOf(exotic,{});const wrapper=Object.assign(Object.create({}),d),cycle={...d};cycle.reason=cycle;
 for(const x of [[accessor],extra,sparse,sym,exotic,[wrapper],[cycle],[d,d],Array(11).fill(d)])assert.equal(change(a,b,x).ok,false);
 assert.equal(hits,0);assert.equal(change(a,b,[{...d,reason:'é'.repeat(4097)}]).ok,false);
 const ordered={reason:'é'.repeat(4096),proposed:d.proposed,previous:d.previous,kind:d.kind};const result=change(a,b,[ordered]);assert.equal(result.ok,true);result.decisions[0].reason='modified';assert.equal(ordered.reason.length,4096);
});

test('independent transition matrix uses explicit expected transitions and individual decisions',()=>{
 const statuses=['draft','approved','implemented','verified','deprecated'];const needed={'draft>approved':'approval','approved>implemented':'implementation','approved>deprecated':'deprecation','implemented>verified':'verification','implemented>approved':'correction','implemented>deprecated':'deprecation','verified>implemented':'correction','verified>approved':'correction','verified>deprecated':'deprecation'};
 const kinds=['approval','implementation','verification','correction','deprecation'];
 for(const from of statuses)for(const to of statuses){const a=req(from),b=req(to),required=needed[`${from}>${to}`],same=from===to;
  assert.equal(change(a,b,[],inventory).ok,same,`${from}>${to} empty`);
  for(const kind of kinds)assert.equal(change(a,b,[decision(a,b,kind)],inventory).ok,same || kind===required,`${from}>${to} ${kind}`);
 }
});

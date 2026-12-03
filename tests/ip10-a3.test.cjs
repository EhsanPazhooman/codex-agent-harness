const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {canonicalSourceScope,sourceScopeFingerprint}=require('../dist/source/scope-identity');
const {buildNodeIndex}=require('../dist/graph/nodes');
const {validateGraphReferences}=require('../dist/graph/validation');
const {mergeGraphDocuments}=require('../dist/graph/merge');
const {createGraphIndex}=require('../dist/graph');
const {createQueryContext}=require('../dist/context');
const {selectContextTarget}=require('../dist/context/selection');
const {QueryBudget,QUERY_WORK_LIMIT}=require('../dist/context/budget');
const {classifySource}=require('../dist/source/classification');
const {makeIdentity}=require('../dist/contracts/identities');
const hash='sha256:'+'1'.repeat(64);
const project={project_id:'project',branch:'main'};
function fixture({files=[],records=[],observations=[],scope={include:['**'],exclude:[]},issues=[]}={}){
 scope=canonicalSourceScope(scope);
 const inventory={schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),complete:!issues.length,
  exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0},issues,
  files:files.map(item=>{const [path,read_status='hashed']=Array.isArray(item)?item:[item];return {path,read_status,language:classifySource(path),...(read_status==='hashed'?{hash,size_bytes:1}:{})}}).sort((a,b)=>a.path<b.path?-1:1)};
 const nodes=buildNodeIndex(records,inventory,observations);
 const doc={schema_version:1,edges:[]};
 const index=createGraphIndex(nodes,mergeGraphDocuments(validateGraphReferences(doc,'structural_analysis',nodes).graph,validateGraphReferences(doc,'semantic_review',nodes).graph));
 return {context:createQueryContext(index,project,null),nodes,index,inventory};
}
const run=(owner,query,budget=new QueryBudget())=>selectContextTarget(owner.context,query,budget);
const ids=result=>result.candidates.map(c=>c.id);
const obs=(kind,path,detail)=>({kind,id:makeIdentity(kind,path,detail),source_hash:hash});
const bad=fn=>assert.throws(fn,{code:'INVALID_CONTRACT',message:'Invalid target query.'});
const requirement=(n,title='match',description='irrelevant',status='draft')=>({path:'project-knowledge/requirements/'+n.slice(0,12)+'.yaml',record:{id:'REQ-'+n,type:'requirement',schema_version:1,title,description,status,acceptance_criteria:['hiddenCriteria'],evidence:[]}});
const keyword=text=>({kind:'keyword',text});
const pathQuery=path=>({kind:'path',path});
const idQuery=id=>({kind:'id',id});
const symbol=(name,path)=>({kind:'symbol',name,...(path===undefined?{}:{path})});
function allRecords(){
 const dirs={project:'global.yaml',architecture:'architecture/a.yaml',capability:'capabilities/a.yaml',feature:'features/a.yaml',requirement:'requirements/a.yaml',decision:'decisions/a.yaml',api:'apis/a.yaml',entity:'database/entities/a.yaml',database_table:'database/tables/a.yaml',database_mapping:'database/mappings/a.yaml',migration:'database/migrations/a.yaml',procedure:'database/procedures/a.yaml'};
 const {parseYaml}=require('../dist/infrastructure/yaml');
 return Object.entries(dirs).map(([type,p])=>({path:'project-knowledge/'+p,record:parseYaml(fs.readFileSync('tests/fixtures/valid/'+type+'.yaml','utf8'))}));
}
test('A3 authenticates before query hooks and keeps overlapping snapshots detached',()=>{
 const record=requirement('SAME','old');
 const old=fixture({records:[record],files:['a.ts']});
 record.record.title='new';
 const next=fixture({records:[record],files:['b.ts'],scope:{include:['b.ts'],exclude:[]}});
 old.nodes.all()[0].id='changed';
 old.index.node('REQ-SAME').id='changed';
 assert.equal(run(old,keyword('old')).status,'resolved');
 assert.equal(run(next,keyword('old')).status,'not_found');
 assert.equal(run(next,pathQuery('a.ts')).reasons[0],'outside_scope');
 const found=run(old,idQuery('REQ-SAME'));found.candidates[0].matchedBy.push('changed');found.candidates[0].id='changed';found.candidates.pop();
 assert.deepEqual(run(old,idQuery('REQ-SAME')).candidates,[{id:'REQ-SAME',kind:'requirement',lifecycle:'draft',matchedBy:['id'],idSelectable:true}]);
 let hooks=0;
 const hostile=new Proxy({},{ownKeys(){hooks++;throw Error('control')},get(){hooks++;throw Error('control')}});
 const wrapped=new Proxy(old.context,{getPrototypeOf(){hooks++;throw Error('control')}});
 const revoked=Proxy.revocable(old.context,{});revoked.revoke();
 for(const fake of [{},{...old.context},structuredClone(old.context),JSON.parse(JSON.stringify(old.context)),wrapped,revoked.proxy,old.nodes,old.index])
  assert.throws(()=>selectContextTarget(fake,hostile,new QueryBudget()),{code:'INVALID_CONTRACT'});
 assert.equal(hooks,0);assert.throws(()=>Object.keys(hostile),/control/);assert.equal(hooks,1);
});

test('A3 exact ID covers all Knowledge kinds and canonical source identities without fallback',()=>{
 const records=allRecords(),path='a%#é.vue';
 const observations=[obs('symbol',path,'script.x#%'),obs('test',path),obs('test',path,'setup.works')];
 const owner=fixture({records,files:[path],observations});
 for(const {record} of records){
  const r=run(owner,idQuery(record.id));assert.equal(r.status,'resolved');
  assert.deepEqual(r.candidates,[{id:record.id,kind:record.type,matchedBy:['id'],idSelectable:true,...(record.type==='requirement'?{lifecycle:record.status}:{})}]);
 }
 for(const id of ['FILE:'+path,...observations.map(o=>o.id)])assert.deepEqual(ids(run(owner,idQuery(id))),[id]);
 for(const id of ['FEAT-ABSENT','TEST:a%25%23é.vue#script.x%23%25','SYM:a%25%23é.vue#missing'])assert.equal(run(owner,idQuery(id)).status,'not_found');
 for(const id of ['FEAT-example','SYM:a%25%23é.vue#%78','a.ts','SYM:a.ts'])bad(()=>run(owner,idQuery(id)));
 assert.deepEqual(ids(run(owner,pathQuery(path))),['FILE:'+path]);
 assert.equal(run(owner,pathQuery('a%#e\u0301.vue')).status,'not_found');
 assert.equal(run(owner,pathQuery('A%#é.vue')).status,'not_found');
});

test('A3 source policy rejects protected paths and distinguishes every availability state',()=>{
 const owner=fixture({files:['src/a.ts',...['unreadable','oversized','disappeared','unresolved'].map(s=>['src/'+s+'.ts',s])],
 scope:{include:['src/**'],exclude:['src/excluded/**']}});
 for(const p of ['.git/a.ts','src/.env.local','project-knowledge/requirements/a.yaml','src/%#/secrets/a.ts']){
  for(const q of [pathQuery(p),idQuery('FILE:'+p),idQuery(makeIdentity('symbol',p,'x')),idQuery(makeIdentity('test',p)),symbol('x',p)])bad(()=>run(owner,q));
 }
 for(const p of ['../a.ts','/a.ts','x\\a.ts','src/CON.ts','src/a.','C:/x.ts','src//a.ts'])for(const q of [pathQuery(p),idQuery('FILE:'+p),symbol('x',p)])bad(()=>run(owner,q));
 for(const [p,reason] of [['src/bin/a.png','outside_scope'],['src/excluded/a.png','outside_scope'],['other/a.png','outside_scope'],['src/a.png','unsupported_source'],
 ...['unreadable','oversized','disappeared','unresolved'].map(s=>['src/'+s+'.ts','source_unavailable']),['src/absent.ts','not_observed']]){
  for(const q of [pathQuery(p),idQuery(makeIdentity('test',p)),symbol('x',p)]){
   const result=run(owner,q);assert.deepEqual(result.reasons,[reason]);assert.deepEqual(result.candidates,[]);
   assert.equal(result.totalMatches,reason==='not_observed'?0:null);assert.ok(!JSON.stringify(result).includes(p));
  }
 }
 const incomplete=fixture({issues:[{code:'directory_failure'}]});
 const result=run(incomplete,pathQuery('missing.ts'));assert.equal(result.status,'not_found');assert.equal(result.selectionComplete,true);
});

test('A3 symbol matching is case sensitive and preserves Vue Unicode and complete long identities',()=>{
 const big='a'.repeat(5000)+'.ts', bytesWide='é'.repeat(2100)+'.ts', control='src/\u0085.ts', files=['a.vue','b.ts',big,bytesWide,control];
 const observations=[obs('symbol','a.vue','script.same'),obs('symbol','b.ts','script.same'),obs('symbol','a.vue','setup.é#%'),
 obs('symbol','a.vue','setup.e\u0301#%'),obs('test','a.vue','setup.only-test'),obs('symbol',big,'long'),obs('symbol',bytesWide,'wide'),obs('symbol',control,'control')];
 const owner=fixture({files,observations});
 assert.deepEqual(ids(run(owner,symbol('script.same'))),observations.slice(0,2).map(o=>o.id));
 assert.deepEqual(ids(run(owner,symbol('script.same','b.ts'))),[observations[1].id]);
 assert.equal(run(owner,symbol('script.same','a.vue')).status,'resolved');
 for(const name of ['same','script.Same','setup.only-test','setup.É#%','invented'])assert.equal(run(owner,symbol(name)).status,'not_found');
 assert.notDeepEqual(ids(run(owner,symbol('setup.é#%'))),ids(run(owner,symbol('setup.e\u0301#%'))));
 for(const [index,name] of [[5,'long'],[6,'wide'],[7,'control']]){
  const result=run(owner,symbol(name));assert.deepEqual(ids(result),[observations[index].id]);assert.equal(result.candidates[0].idSelectable,false);
 }
});

function oracle(records,text){
 const needle=text.toLowerCase(),order=['id_exact','title_exact','title_substring','description_substring'];
 return records.flatMap(({record:r})=>{
  const reasons=[],title=r.title.toLowerCase();
  if(r.id.toLowerCase()===needle)reasons.push(order[0]);
  if(title===needle)reasons.push(order[1]);else if(title.includes(needle))reasons.push(order[2]);
  if(r.description.toLowerCase().includes(needle))reasons.push(order[3]);
  return reasons.length?[{id:r.id,kind:r.type,matchedBy:reasons,idSelectable:r.id.length<=4096,...(r.type==='requirement'?{lifecycle:r.status}:{})}]:[];
 }).sort((a,b)=>order.indexOf(a.matchedBy[0])-order.indexOf(b.matchedBy[0])||(a.id<b.id?-1:a.id>b.id?1:0));
}
test('A3 keyword ranking matches an exhaustive oracle and only indexes approved fields',()=>{
 const records=allRecords();
 for(const {record} of records){record.title='base TITLE';record.description='base description';}
 records[0].record.scope_summary='hiddenScope';
 const exact=requirement('NEEDLE','Req-Needle','look REQ-NEEDLE','deprecated');
 exact.record.evidence=[{kind:'source_review',path:'x.ts',hash,result:'supports',details:'hiddenEvidence'}];
 records.push(exact,requirement('AA','req-needle','REQ-NEEDLE'),requirement('B','part req-needle title','REQ-NEEDLE'),
 requirement('C','title','REQ-NEEDLE'),requirement('D','İ [x]','café'),requirement('E','needle other','ordinary'));
 const owner=fixture({records,files:['x.ts'],observations:[obs('symbol','x.ts','hiddenSource')]});
 for(const text of ['REQ-needle','base title','[x]','i\u0307','caf\u00e9','cafe\u0301','[X] ','hiddenScope','hiddenCriteria','hiddenEvidence','hiddenSource','.*','needle','req-',' title']){
  const expected=oracle(records,text),result=run(owner,keyword(text));assert.deepEqual(result.candidates,expected,text);assert.equal(result.totalMatches,expected.length);
 }
 const top=run(owner,keyword('REQ-needle'));assert.equal(top.status,'ambiguous');assert.equal(top.candidates[0].id,'REQ-NEEDLE');
 assert.deepEqual(top.candidates[0].matchedBy,['id_exact','title_exact','description_substring']);
 const long=requirement('L'.repeat(5000),'little');
 const longOwner=fixture({records:[long]});
 const result=run(longOwner,keyword('little'));
 assert.equal(result.status,'resolved');assert.equal(result.candidates[0].id,long.record.id);assert.equal(result.candidates[0].idSelectable,false);
 assert.deepEqual(run(longOwner,idQuery(long.record.id)).reasons,['query_limit']);
});

test('A3 top K keeps the exact best prefix with no transient 101st candidate',()=>{
 for(const size of [100,101,350]){
  const records=Array.from({length:size},(_,i)=>requirement('N'+String(i).padStart(4,'0'),i>size-12?'match':'pre match','match'));
  const expected=oracle(records,'match').slice(0,100);
  for(const order of [records,[...records].reverse()]){
   const owner=fixture({records:order});let peak=0,insertions=0,replacements=0;
   const splice=Array.prototype.splice,pop=Array.prototype.pop;
   Array.prototype.splice=function(...args){
    const value=splice.apply(this,args);if(args[2]?.matchedBy){insertions++;peak=Math.max(peak,this.length)}return value;
   };
   Array.prototype.pop=function(){if(this[0]?.matchedBy)replacements++;return pop.call(this)};
   let result;
   try{result=run(owner,keyword('match'));}finally{Array.prototype.splice=splice;Array.prototype.pop=pop}
   assert.equal(peak,100);assert.ok(insertions>=100);assert.equal(replacements>0,size>100);
   assert.equal(result.status,'ambiguous');assert.equal(result.totalMatches,size);
   assert.equal(result.selectionComplete,size===100);assert.deepEqual(result.reasons,size===100?[]:['candidate_limit']);
   assert.deepEqual(result.candidates,expected);
  }
 }
 const observations=Array.from({length:101},(_,i)=>obs('symbol','s'+String(i).padStart(3,'0')+'.ts','same'));
 const owner=fixture({files:observations.map((_,i)=>'s'+String(i).padStart(3,'0')+'.ts'),observations});
 const symbols=run(owner,symbol('same'));assert.equal(symbols.totalMatches,101);assert.equal(symbols.selectionComplete,false);
 assert.deepEqual(ids(symbols),observations.slice(0,100).map(o=>o.id));
});

test('A3 input boundaries precede parser scope lowercasing and encoding',()=>{
 const owner=fixture({files:['a.ts']});
 const identity=require('../dist/contracts/identities'),scope=require('../dist/infrastructure/scope');
 const before=[identity.parseIdentity,identity.makeIdentity,scope.sourceDecision,String.prototype.toLowerCase,Buffer.byteLength];
 let calls=[0,0,0,0,0],hooks=0;
 const getter={kind:'id',get id(){hooks++;throw Error('control')}};
 const proxy=new Proxy({kind:'id',id:'REQ-X'},{ownKeys(){hooks++;throw Error('control')}});
 for(const q of [getter,proxy,{kind:'id',id:'REQ-X',extra:0},{kind:'symbol',name:'x',path:undefined},keyword(''),keyword('  '),keyword('\ud800'),keyword('\u0085'),idQuery('REQ-\u0000')])bad(()=>run(owner,q));
 assert.equal(hooks,0);assert.throws(()=>getter.id,/control/);assert.throws(()=>Reflect.ownKeys(proxy),/control/);assert.equal(hooks,2);
 identity.parseIdentity=(...a)=>{calls[0]++;return before[0](...a)};
 identity.makeIdentity=(...a)=>{calls[1]++;return before[1](...a)};
 scope.sourceDecision=(...a)=>{calls[2]++;return before[2](...a)};
 String.prototype.toLowerCase=function(){calls[3]++;return before[3].call(this)};
 Buffer.byteLength=(...a)=>{calls[4]++;return before[4](...a)};
 try{
  for(const make of [idQuery,pathQuery,keyword]){
   calls.fill(0);assert.deepEqual(run(owner,make('A'.repeat(4097))).reasons,['query_limit']);assert.deepEqual(calls,[0,0,0,0,0]);
   calls.fill(0);assert.deepEqual(run(owner,make('é'.repeat(2048)+'a')).reasons,['query_limit']);assert.deepEqual(calls,[0,0,0,0,1]);
  }
  assert.equal(run(owner,idQuery('REQ-'+'A'.repeat(4092))).status,'not_found');assert.ok(calls[0]>0);
  assert.equal(run(owner,keyword('é'.repeat(2048))).status,'not_found');assert.ok(calls[3]>0);
  assert.equal(run(owner,pathQuery('a.ts')).status,'resolved');assert.ok(calls[1]>0&&calls[2]>0);
 }finally{[identity.parseIdentity,identity.makeIdentity,scope.sourceDecision,String.prototype.toLowerCase,Buffer.byteLength]=before}
});

test('A3 shared budget admits the exact ceiling and atomically discards partial matches on refusal',t=>{
 const owner=fixture({records:[requirement('A'),requirement('B','match','x'.repeat(5000))]});
 const query=keyword('match'),ok=run(owner,query),measured=ok.work;
 assert.equal(ok.totalMatches,2);assert.equal(run(owner,query).work,measured);
 const exact=new QueryBudget();exact.charge(QUERY_WORK_LIMIT-measured);
 assert.equal(run(owner,query,exact).work,QUERY_WORK_LIMIT);
 const short=new QueryBudget();short.charge(QUERY_WORK_LIMIT-measured+1);
 const splice=Array.prototype.splice;let admitted=0;
 Array.prototype.splice=function(...args){if(args[2]?.matchedBy)admitted++;return splice.apply(this,args)};
 let result;
 try{result=run(owner,query,short)}finally{Array.prototype.splice=splice}
 assert.equal(admitted,1);
 assert.deepEqual({...result,work:0},{status:'unavailable',candidates:[],totalMatches:null,selectionComplete:false,reasons:['work_limit'],work:0});
 assert.ok(result.work>QUERY_WORK_LIMIT-measured+1&&result.work<=QUERY_WORK_LIMIT);
 t.diagnostic('two-match work '+measured+'; one-short work '+result.work+'; retained before refusal '+admitted);
 const large='x'.repeat(700000), expensive=fixture({records:[requirement('A'),requirement('Z','match',large)]});
 const longNeedle='y'.repeat(4096);
 let searches=0,lowered=0;
 const includes=String.prototype.includes,lower=String.prototype.toLowerCase;
 String.prototype.includes=function(...a){if(this.length===large.length)searches++;return includes.apply(this,a)};
 String.prototype.toLowerCase=function(){if(this.length===large.length)lowered++;return lower.call(this)};
 try{
  assert.deepEqual(run(expensive,keyword(longNeedle)).reasons,['work_limit']);assert.equal(lowered,1);assert.equal(searches,0);
  const low=new QueryBudget();low.charge(QUERY_WORK_LIMIT-10000);
  assert.deepEqual(run(expensive,query,low).reasons,['work_limit']);assert.equal(lowered,1);assert.equal(searches,0);
 }finally{String.prototype.includes=includes;String.prototype.toLowerCase=lower}
});

test('A3 scope reserves every pattern and repeated path before calling actual policy or glob',t=>{
 const owner=fixture({files:['a.ts'],scope:{include:['**',...Array.from({length:850},(_,i)=>'x'+i+'/**')],exclude:['unused/**']}});
 const scope=require('../dist/infrastructure/scope'),posix=require('node:path').posix;
 const previous=scope.sourceDecision,glob=posix.matchesGlob;let decisions=0,globs=0;
 scope.sourceDecision=(...a)=>{decisions++;return previous(...a)};
 posix.matchesGlob=(...a)=>{globs++;return glob(...a)};
 try{
  const blocked=run(owner,pathQuery('a'.repeat(4093)+'.ts'));
  assert.deepEqual(blocked.reasons,['work_limit']);assert.equal(decisions,0);assert.equal(globs,0);
  const good=run(owner,pathQuery('a.ts'));assert.equal(good.status,'resolved');assert.equal(decisions,1);assert.ok(globs>=2);
  assert.equal(good.work,4*24+32+4*64+128+4*288+
   [...owner.inventory.scope.include,...owner.inventory.scope.exclude].reduce((n,p)=>n+32+32*p.length+12*4,0)
   +64+8*4+64*9+2*(16+80*9)+40+12*9);
  t.diagnostic('852 patterns; long-path refusal work '+blocked.work+'; short-path work '+good.work+'; scope/glob calls '+decisions+'/'+globs);
 }finally{scope.sourceDecision=previous;posix.matchesGlob=glob}
});

test('A3 genuine analyzer graph selects TypeScript Vue and recognized test observations',async t=>{
 const io=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
 const {resolveProjectRoot}=require('../dist/infrastructure/paths'),{scanSourceInventory}=require('../dist/source/inventory');
 const analyzer=require('../dist/analyzers');
 const dir=await io.mkdtemp(path.join(os.tmpdir(),'ip10a3-'));t.after(()=>io.rm(dir,{recursive:true,force:true}));
 await io.writeFile(path.join(dir,'a.ts'),"import test from 'node:test'; export function sample(){}; test('actual',()=>{});");
 await io.writeFile(path.join(dir,'v.vue'),'<script setup>const sample=1;</script>');
 const root=await resolveProjectRoot(dir),inventory=await scanSourceInventory(root,{include:['**'],exclude:[]});
 const result=await analyzer.analyzeProjectStructure(root,inventory),graph=analyzer.buildAnalyzedGraph(result,[]);
 const owner={context:createQueryContext(graph.index,project,null)};
 result.nodes.length=0;inventory.files.length=0;
 assert.deepEqual(ids(run(owner,symbol('sample'))),['SYM:a.ts#sample']);
 assert.deepEqual(ids(run(owner,symbol('setup.sample'))),['SYM:v.vue#setup.sample']);
 assert.deepEqual(ids(run(owner,idQuery('TEST:a.ts#actual'))),['TEST:a.ts#actual']);
 assert.equal(run(owner,symbol('actual')).status,'not_found');
});

test('A3 direct selectability scans the byte boundary and skips huge owner IDs before measurement',()=>{
 const exact='é'.repeat(2043)+'a.ts', over='é'.repeat(2043)+'aa.ts',huge='u'.repeat(8000)+'.ts';
 const observations=[obs('symbol',exact,'x'),obs('symbol',over,'y'),obs('symbol',huge,'z')];
 const owner=fixture({files:[exact,over,huge],observations});
 assert.equal(Buffer.byteLength(observations[0].id),4096);assert.equal(Buffer.byteLength(observations[1].id),4097);
 const byteLength=Buffer.byteLength,scans=[];
 Buffer.byteLength=(value,...rest)=>{if(observations.some(o=>o.id===value))scans.push(value.length);return byteLength(value,...rest)};
 try{
  for(const [name,index] of [['x',0],['y',1],['z',2]]){
   const result=run(owner,symbol(name));assert.deepEqual(ids(result),[observations[index].id]);assert.equal(result.candidates[0].idSelectable,index===0);
  }
  assert.deepEqual(scans,observations.slice(0,2).map(o=>o.id.length));
 }finally{Buffer.byteLength=byteLength}
});

test('A3 maximum Knowledge count charges misses and preserves the exhaustive top prefix',t=>{
 const records=Array.from({length:1000},(_,i)=>requirement('M'+String(i).padStart(4,'0'),i>985?'q':'prefix q','x'.repeat(800)));
 const owner=fixture({records});const result=run(owner,keyword('q'));
 assert.equal(result.totalMatches,1000);assert.deepEqual(result.candidates,oracle(records,'q').slice(0,100));
 const misses=run(owner,keyword('z'));assert.equal(misses.status,'not_found');assert.equal(misses.totalMatches,0);assert.ok(misses.work>10000000);
 const costly=run(owner,keyword('z'.repeat(100)));assert.deepEqual(costly.reasons,['work_limit']);assert.equal(costly.totalMatches,null);
 t.diagnostic('1000 records: match work '+result.work+', exhaustive miss work '+misses.work+', refused miss work '+costly.work);
 const visit=require('../dist/context/owned'),prev=visit.contextCatalogEntry;let visited=0;
 visit.contextCatalogEntry=(...args)=>{visited++;return prev(...args)};
 try{assert.deepEqual(run(owner,keyword('z')),misses);assert.equal(visited,1000);}
 finally{visit.contextCatalogEntry=prev}
});

test('A3 warmed selectors perform no monitored IO graph traversal copies or coverage work',()=>{
 const owner=fixture({files:['a.ts'],records:[requirement('WARM')],observations:[obs('symbol','a.ts','actual')]});
 const {contextSummary}=require('../dist/context/owned'),summary=contextSummary(owner.context);
 const records=[
  [fs,['open','openSync','readFile','readFileSync','writeFile','writeFileSync','readdir','readdirSync','realpath','realpathSync']],
  [require('node:fs/promises'),['open','readFile','writeFile','readdir','stat']],
  [require('node:child_process'),['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork']],
  [require('node:net'),['connect','createConnection']],[require('node:http'),['request','get']],[require('node:https'),['request','get']],
  [require('node:dns'),['lookup','resolve']],[global,['fetch','structuredClone']],
  [require('../dist/graph'),['traversalCursor']],
  [require('../dist/graph/merge'),['ownedUnifiedGraph']],
  [require('../dist/graph/nodes'),['ownedInventory','ownedKnowledge']],
  [require('../dist/evidence/verification'),['verifyKnowledgeRecord']],
  [require('../dist/source/coverage'),['calculateSourceCoverage']],
 ];
 const restore=[];let calls=0;
 try{
  for(const [mod,methods] of records)for(const method of methods){
   const previous=mod[method];assert.equal(typeof previous,'function',method);
   restore.push(()=>{mod[method]=previous});
   mod[method]=()=>{calls++;throw Error('control '+method)};
   assert.throws(()=>mod[method](),/control/);
  }
  const controls=calls;assert.equal(controls,38);
  for(const q of [pathQuery('a.ts'),idQuery('REQ-WARM'),symbol('actual'),keyword('match')])assert.equal(run(owner,q).status,'resolved');
  assert.equal(calls,controls);
 }finally{for(const undo of restore.reverse())undo()}
 assert.deepEqual(contextSummary(owner.context),summary);
});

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
function fixture({files=[],records=[],observations=[],scope={include:['**'],exclude:[]},issues=[],baseline=null,contextProject=project}={}){
 scope=canonicalSourceScope(scope);
 const inventory={schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),complete:!issues.length,
  exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0},issues,
  files:files.map(item=>{const [path,read_status='hashed']=Array.isArray(item)?item:[item];return {path,read_status,language:classifySource(path),...(read_status==='hashed'?{hash,size_bytes:1}:{})}}).sort((a,b)=>a.path<b.path?-1:1)};
 const nodes=buildNodeIndex(records,inventory,observations);
 const doc={schema_version:1,edges:[]};
 const index=createGraphIndex(nodes,mergeGraphDocuments(validateGraphReferences(doc,'structural_analysis',nodes).graph,validateGraphReferences(doc,'semantic_review',nodes).graph));
 return {context:createQueryContext(index,contextProject,baseline),nodes,index,inventory};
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

const api=require('../dist/context');
const {resolveWithBudget,admitSelection,FIXED_ENVELOPE_WORK}=require('../dist/context/resolution');
const {candidateBytes,mandatoryEnvelope,checkResolutionBytes}=require('../dist/context/result-admission');
const resolve=(owner,query)=>api.resolveContextTarget(owner.context,query);
const size=result=>Buffer.byteLength(JSON.stringify(result),'utf8');

test('A4 public exports authenticate before hooks and detach results across owners',()=>{
 assert.deepEqual(Object.keys(api).sort(),['analyzeImpact','createQueryContext','resolveContextTarget','retrieveContext']);
 const first=fixture({records:[requirement('SAME')],files:['a.ts']});
 const second=fixture({records:[requirement('SAME','other')],files:['b.ts','c.ts']});
 let hooks=0;
 const query={get kind(){hooks++;throw Error('control')}};
 const wrapped=new Proxy(first.context,{get(){hooks++;throw Error('trap')}});
 const revoked=Proxy.revocable(first.context,{});revoked.revoke();
 for(const fake of [{},{...first.context},structuredClone(first.context),JSON.parse(JSON.stringify(first.context)),wrapped,revoked.proxy,first.nodes,first.index])
  assert.throws(()=>api.resolveContextTarget(fake,query),{code:'INVALID_CONTRACT'});
 assert.equal(hooks,0);assert.throws(()=>query.kind,/control/);assert.equal(hooks,1);
 const q=idQuery('REQ-SAME'),expected=resolve(first,q),mutated=resolve(first,q);
 assert.deepEqual(Object.keys(expected).sort(),['candidates','coverage','limits','reasons','selectionComplete','status','totalMatches','work']);
 assert.deepEqual(expected.limits,{queryTextCodeUnits:4096,queryTextBytes:4096,candidates:100,work:33554432,resultBytes:1048576});
 assert.equal(expected.coverage.metrics.discovery.numerator,1);assert.equal(resolve(second,q).coverage.metrics.discovery.numerator,2);
 mutated.candidates[0].matchedBy.push('changed');mutated.candidates[0].lifecycle='deprecated';mutated.candidates.length=0;
 mutated.reasons.push('work_limit');mutated.coverage.metrics.discovery.numerator=99;mutated.limits.candidates=0;mutated.status='not_found';
 first.inventory.files.length=0;first.nodes.all()[0].id='changed';
 assert.deepEqual(resolve(first,q),expected);
});

test('A4 public selector status and candidate rank agree with the accepted selection seam',()=>{
 const path='a%#é.vue',records=allRecords(), observations=[obs('symbol',path,'setup.é'),obs('test',path),obs('test',path,'setup.works')];
 records.push(requirement('MATCH','REQ-MATCH','Req-Match','deprecated'),requirement('TIEA','req-match'),requirement('TIEB','req-match'));
 const owner=fixture({files:[path,'empty.vue'],records,observations});
 const queries=[...records.map(r=>idQuery(r.record.id)),...observations.map(o=>idQuery(o.id)),pathQuery(path),pathQuery('empty.vue'),
 pathQuery('missing.ts'),symbol('setup.é',path),symbol('setup.e\u0301'),symbol('setup.É'),keyword('Req-Match'),keyword('TIE')];
 const coverage=resolve(owner,queries[0]).coverage;
 for(const q of queries){
  const result=resolve(owner,q),reference=run(owner,q);
  for(const key of ['status','totalMatches','selectionComplete','candidates','reasons'])assert.deepEqual(result[key],reference[key],q.kind);
  assert.deepEqual(result.coverage,coverage);assert.ok(result.work>reference.work);
  assert.ok(size(result)<=result.limits.resultBytes);
 }
 assert.deepEqual(ids(resolve(owner,keyword('Req-Match'))),['REQ-MATCH','REQ-TIEA','REQ-TIEB']);
 assert.deepEqual(resolve(owner,keyword('Req-Match')).candidates[0].matchedBy,['id_exact','title_exact','description_substring']);
 for(const count of [100,101]){
  const many=fixture({records:Array.from({length:count},(_,i)=>requirement('A'+String(i).padStart(3,'0')))});
  const result=resolve(many,keyword('match'));
  assert.equal(result.status,'ambiguous');assert.equal(result.totalMatches,count);assert.equal(result.candidates.length,100);
  assert.equal(result.selectionComplete,count===100);assert.deepEqual(result.reasons,count===100?[]:['candidate_limit']);
  assert.deepEqual(ids(result),Array.from({length:100},(_,i)=>'REQ-A'+String(i).padStart(3,'0')));
 }
 const long=fixture({records:[requirement('A'.repeat(5000),'little')]});
 assert.equal(resolve(long,keyword('little')).candidates[0].idSelectable,false);
 assert.equal(resolve(long,keyword('little')).candidates[0].id.length,5004);
});

test('A4 invalid and unavailable paths preserve sanitation and input boundaries',()=>{
 const owner=fixture({files:['src/a.ts',...['unreadable','oversized','disappeared','unresolved'].map(s=>['src/'+s+'.ts',s])],
 scope:{include:['src/**'],exclude:['src/excluded/**']},issues:[{code:'directory_failure',path:'src/hidden-gap'}]});
 let calls=0;
 const badQuery={kind:'id',get id(){calls++;throw Error('control')}};
 for(const query of [[],new Date(),badQuery,new Proxy({kind:'id',id:'REQ-A'},{ownKeys(){calls++;throw Error('control')}}),
 {...idQuery('REQ-A'),extra:true},{kind:'symbol',name:'x',path:undefined},keyword(''),keyword('  '),keyword('\ud800'),keyword('\u0085')])bad(()=>resolve(owner,query));
 assert.equal(calls,0);assert.throws(()=>badQuery.id,/control/);assert.equal(calls,1);
 for(const p of ['.git/PRIVATE.ts','src/%#/secrets/PRIVATE.ts','project-knowledge/global.yaml']){
  for(const q of [pathQuery(p),idQuery(makeIdentity('symbol',p,'x')),symbol('x',p)])bad(()=>resolve(owner,q));
 }
 for(const p of ['../PRIVATE.ts','/PRIVATE.ts','src\\PRIVATE.ts','src/CON.ts'])bad(()=>resolve(owner,pathQuery(p)));
 for(const [p,reason] of [['outside/a.ts','outside_scope'],['src/bin/a.ts','outside_scope'],['src/excluded/a.ts','outside_scope'],['src/a.png','unsupported_source'],
 ...['unreadable','oversized','disappeared','unresolved'].map(s=>['src/'+s+'.ts','source_unavailable']),['src/absent.ts','not_observed']]){
  const result=resolve(owner,pathQuery(p));
  assert.deepEqual(result.reasons,[reason]);assert.equal(result.totalMatches,reason==='not_observed'?0:null);
  assert.equal(result.selectionComplete,reason==='not_observed');assert.equal(result.coverage.metrics.discovery.denominator,null);
  assert.ok(!JSON.stringify(result).includes(p)&&!JSON.stringify(result).includes('hidden-gap'));
 }
 const identity=require('../dist/contracts/identities'),scope=require('../dist/infrastructure/scope'),parser=identity.parseIdentity,policy=scope.sourceDecision;
 let parsed=0,decisions=0;
 identity.parseIdentity=(...args)=>{parsed++;return parser(...args)};
 scope.sourceDecision=(...args)=>{decisions++;return policy(...args)};
 try{
  for(const text of ['A'.repeat(4097),'é'.repeat(2048)+'a'])assert.deepEqual(resolve(owner,idQuery(text)).reasons,['query_limit']);
  assert.deepEqual([parsed,decisions],[0,0]);assert.equal(resolve(owner,idQuery('REQ-'+'A'.repeat(4092))).status,'not_found');
  assert.equal(resolve(owner,keyword('é'.repeat(2048))).status,'not_found');
  assert.equal(resolve(owner,pathQuery('src/a.ts')).status,'resolved');assert.deepEqual([parsed,decisions],[4,1]);
  scope.sourceDecision=()=>{throw Error('scope sentinel')};
  assert.throws(()=>resolve(owner,pathQuery('src/a.ts')),/scope sentinel/);
 }finally{identity.parseIdentity=parser;scope.sourceDecision=policy}
});

test('A4 public coverage matches actual coverage without recalculation or observation promotion',()=>{
 const seed=fixture({files:['a.ts']});
 const coverageModule=require('../dist/source/coverage'),calculate=coverageModule.calculateSourceCoverage;
 const inv=seed.inventory;
 const baseline={schema_version:1,scope:inv.scope,scope_fingerprint:inv.scope_fingerprint,project_context:project,files:[{path:'a.ts',hash,review_levels:['dependency','structural']}]};
 const otherScope=canonicalSourceScope({include:['a.ts'],exclude:[]});
 const changed=structuredClone(baseline);changed.files[0].hash='sha256:'+'5'.repeat(64);
 const cases=[
  [null,project,[]],[baseline,project,[]],[baseline,{...project,git_commit:'f'.repeat(40)},[]],
  [{...baseline,scope:otherScope,scope_fingerprint:sourceScopeFingerprint(otherScope)},project,[]],
  [baseline,{...project,branch:null},[]],[baseline,{...project,project_id:'other'},[]],
  [{...baseline,project_context:{...project,branch:'other'}},project,[]],
  [changed,project,[{code:'directory_failure'}]],
 ];
 for(const [base,ctx,issues] of cases){
  let calculations=0;coverageModule.calculateSourceCoverage=(...args)=>{calculations++;return calculate(...args)};
  try{
   const owner=fixture({files:['a.ts'],observations:[obs('test','a.ts','test')],baseline:base,contextProject:ctx,issues});
   assert.equal(calculations,1);
   const actual=resolve(owner,idQuery('TEST:a.ts#test')).coverage,expected=calculate(owner.inventory,ctx,base);
   assert.deepEqual(actual,structuredClone({baseline_state:expected.baseline_state,discovery_complete:expected.discovery_complete,metrics:expected.metrics}));
   assert.equal(calculations,1);assert.equal(actual.metrics.semantic.numerator,0);
  }finally{coverageModule.calculateSourceCoverage=calculate}
 }
 assert.throws(()=>createQueryContext(seed.index,project,{schema_version:2}),{code:'UNSUPPORTED_SCHEMA_VERSION'});
 assert.throws(()=>createQueryContext(seed.index,{project_id:'/'},null),{code:'INVALID_CONTRACT'});
});

const syntheticCandidate=id=>({id,kind:'requirement',matchedBy:['title_exact','description_substring'],idSelectable:false,lifecycle:'draft'});
const syntheticCoverage=()=>({baseline_state:'absent',discovery_complete:false,
 metrics:Object.fromEntries(['discovery','hashing','structural','dependency','semantic','traceability'].map(k=>[k,{numerator:0,denominator:null,state:'unavailable'}]))});
function trusted(candidates,total=candidates.length){
 return {status:total===1?'resolved':'ambiguous',candidates,selectionComplete:total<=100,totalMatches:total,reasons:total>100?['candidate_limit']:[],work:0};
}
function admit(selection){
 const budget=new QueryBudget();budget.charge(FIXED_ENVELOPE_WORK);
 const result=admitSelection(selection,syntheticCoverage(),budget);
 assert.equal(result.work,budget.work);assert.ok(size(result)<=1048576);
 return result;
}

test('A4 candidate escaped accounting matches native compact JSON for all fields',()=>{
 for(const id of ['REQ-a','quotes" slash\\ controls\n\u0001\u0085','éΩ😀','\ud800','']){
  for(const candidate of [syntheticCandidate(id),{id,kind:'symbol',idSelectable:true,matchedBy:[]},{id,kind:'test',idSelectable:false,matchedBy:['id']}]){
   const budget=new QueryBudget();
   assert.equal(candidateBytes(candidate,budget),size(candidate));
   const strings=[candidate.id,candidate.kind,...candidate.matchedBy,...(candidate.lifecycle?[candidate.lifecycle]:[])];
   assert.equal(budget.work,128+6*strings.reduce((sum,s)=>sum+s.length,0));
  }
 }
 mandatoryEnvelope(1048576);
 assert.throws(()=>mandatoryEnvelope(1048577),{code:'CONTEXT_LIMIT',message:'Target resolution envelope exceeds its limit.'});
 assert.throws(()=>checkResolutionBytes({candidates:[]},1),{code:'CONTEXT_ACCOUNTING',message:'Target resolution byte accounting mismatch.'});
});

test('A4 exact byte boundary includes final work digits and keeps byte omissions ambiguous',t=>{
 const small=syntheticCandidate('REQ-X');
 // Use independent native JSON to derive padding with an eight-digit final counter.
 const tiny=admit(trusted([small]));
 const base=size({...tiny,work:33554432});
 const exactId=small.id+'X'.repeat(1048576-base);
 const at=admit(trusted([syntheticCandidate(exactId)]));
 assert.equal(at.status,'resolved');assert.deepEqual(at.reasons,[]);assert.equal(size(at),1048576);
 assert.equal(String(at.work).length,8);assert.ok(at.work>10000000);
 const over=admit(trusted([syntheticCandidate(exactId+'X')]));
 assert.deepEqual([over.status,over.totalMatches,over.selectionComplete,over.candidates.length,over.reasons],['unavailable',1,false,0,['result_bytes']]);
 const none=admit(trusted([syntheticCandidate(exactId+'X'),small]));
 assert.equal(none.status,'ambiguous');assert.equal(none.totalMatches,2);assert.equal(none.candidates.length,0);
 assert.deepEqual(none.reasons,['result_bytes']);
 const one=admit(trusted([small,syntheticCandidate(exactId),small]));
 assert.equal(one.status,'ambiguous');assert.equal(one.totalMatches,3);assert.deepEqual(one.candidates,[small]);
 assert.deepEqual(one.reasons,['result_bytes']);
 const twoBig=admit(trusted([syntheticCandidate('a'.repeat(550000)),syntheticCandidate('b'.repeat(550000))]));
 assert.equal(twoBig.candidates.length,1);assert.equal(twoBig.totalMatches,2);
 const capped=admit(trusted([small,syntheticCandidate(exactId),...Array(98).fill(small)],101));
 assert.deepEqual(capped.reasons,['candidate_limit','result_bytes']);assert.equal(capped.totalMatches,101);assert.equal(capped.candidates.length,1);
 t.diagnostic('exact bytes '+size(at)+' at work '+at.work+'; one-over fallback bytes '+size(over)+'; combined limits '+size(capped)+' bytes');
});

test('A4 genuine maximum identity fixture returns a large canonical ID and literal control IDs',t=>{
 const path='%'.repeat(262139)+'.ts', observation=obs('symbol',path,'x');
 const owner=fixture({files:[path],observations:[observation]});
 const result=resolve(owner,symbol('x'));
 assert.equal(result.status,'resolved');assert.deepEqual(ids(result),[observation.id]);
 assert.equal(result.candidates[0].idSelectable,false);
 const identityBytes=Buffer.byteLength(observation.id)+Buffer.byteLength('FILE:'+path);
 assert.equal(identityBytes,1048573);
 assert.ok(size(result)>786000&&size(result)<1048576);
 const controlled='src/\u0085.ts', u=fixture({files:[controlled],observations:[obs('symbol',controlled,'control')]});
 const real=resolve(u,symbol('control'));assert.equal(real.candidates[0].id,'SYM:'+controlled+'#control');
 assert.equal(real.candidates[0].idSelectable,false);assert.equal(real.status,'resolved');
 t.diagnostic('large owner identity bytes '+identityBytes+'; result bytes '+size(result)+'; work '+result.work);
});

test('A4 uses one monotonic budget and reserves envelope work before selection',t=>{
 const owner=fixture({records:[requirement('A'),requirement('B','match','x'.repeat(5000))]});
 const q=keyword('match'),selector=require('../dist/context/selection'),owned=require('../dist/context/owned');
 const select=selector.selectContextTarget,coverage=owned.contextCoverage,charge=QueryBudget.prototype.charge,stringify=JSON.stringify;
 const budgets=new Set(),charges=[];let entered,coverageCalls=0,finals=0,empty=0;
 selector.selectContextTarget=(handle,input,budget)=>{entered=budget.work;budgets.add(budget);return select(handle,input,budget)};
 owned.contextCoverage=(...args)=>{coverageCalls++;return coverage(...args)};
 QueryBudget.prototype.charge=function(amount){budgets.add(this);const before=this.work;const accepted=charge.call(this,amount);charges.push([before,this.work,amount,accepted]);return accepted};
 JSON.stringify=function(value,...args){if(value?.limits&&value?.coverage){if(value.work)finals++;else empty++;}return stringify(value,...args)};
 let result;
 try{result=resolve(owner,q)}finally{selector.selectContextTarget=select;owned.contextCoverage=coverage;QueryBudget.prototype.charge=charge;JSON.stringify=stringify}
 assert.equal(budgets.size,1);assert.equal(entered,FIXED_ENVELOPE_WORK);assert.equal(coverageCalls,1);assert.deepEqual([empty,finals],[1,1]);
 assert.equal(charges[0][2],FIXED_ENVELOPE_WORK);assert.equal(charges.at(-1)[1],result.work);
 for(let i=0;i<charges.length;i++){const [before,after,amount,accepted]=charges[i];assert.equal(after-before,accepted?amount:0);if(i)assert.equal(before,charges[i-1][1])}
 const exact=new QueryBudget();exact.charge(QUERY_WORK_LIMIT-result.work);
 const fit=resolveWithBudget(owner.context,q,exact);assert.equal(fit.work,QUERY_WORK_LIMIT);assert.equal(fit.totalMatches,2);
 const short=new QueryBudget();short.charge(QUERY_WORK_LIMIT-result.work+1);
 const fallback=resolveWithBudget(owner.context,q,short);
 assert.deepEqual([fallback.status,fallback.totalMatches,fallback.candidates.length,fallback.reasons],['unavailable',2,0,['work_limit']]);
 const selected=run(owner,q),scanShort=new QueryBudget();
 scanShort.charge(QUERY_WORK_LIMIT-FIXED_ENVELOPE_WORK-selected.work+1);
 const scanFailure=resolveWithBudget(owner.context,q,scanShort);
 assert.deepEqual([scanFailure.status,scanFailure.totalMatches,scanFailure.candidates.length,scanFailure.reasons],['unavailable',null,0,['work_limit']]);
 assert.deepEqual(resolve(owner,q),result);
 t.diagnostic('fixed work '+entered+'; normal work '+result.work+'; exact boundary '+fit.work+'; output fallback work '+fallback.work);
});

test('A4 refused measurement never scans the large ID and preserves established count reasons',()=>{
 const candidate=syntheticCandidate('L'.repeat(100000));
 const budget=new QueryBudget();budget.charge(QUERY_WORK_LIMIT-200);
 let codeUnits=0,payloadStrings=0;
 const charAt=String.prototype.charCodeAt,stringify=JSON.stringify;
 String.prototype.charCodeAt=function(i){if(this.length===candidate.id.length)codeUnits++;return charAt.call(this,i)};
 JSON.stringify=function(value,...args){if(value?.candidates?.length)payloadStrings++;return stringify(value,...args)};
 try{
  const fallback=admitSelection(trusted([candidate,...Array(99).fill(syntheticCandidate('x'))],101),syntheticCoverage(),budget);
  assert.deepEqual([fallback.status,fallback.totalMatches,fallback.candidates.length,fallback.reasons],['unavailable',101,0,['candidate_limit','work_limit']]);
  assert.deepEqual([codeUnits,payloadStrings],[0,0]);
  const control=admit(trusted([candidate]));assert.equal(control.status,'resolved');
  assert.equal(codeUnits,100000);assert.equal(payloadStrings,2); // Resolver final check plus independent test measurement.
 }finally{String.prototype.charCodeAt=charAt;JSON.stringify=stringify}
});

test('A4 large genuine symbol prefix reaches the observation YAML ceiling',t=>{
 const {serializeYaml}=require('../dist/infrastructure/yaml');
 const detail='%'.repeat(4096);
 const paths=Array.from({length:84},(_,i)=>'n'+String(i).padStart(2,'0')+'.ts');
 const observations=paths.map(p=>obs('symbol',p,detail));
 const capacity=1048576-Buffer.byteLength(serializeYaml(observations));
 paths[0]='%'.repeat(Math.floor(capacity/3))+paths[0];
 observations[0]=obs('symbol',paths[0],detail);
 const yamlBytes=Buffer.byteLength(serializeYaml(observations));
 assert.ok(yamlBytes>=1048574&&yamlBytes<=1048576);
 const result=resolve(fixture({files:paths,observations}),symbol(detail));
 assert.equal(result.status,'ambiguous');assert.equal(result.totalMatches,84);assert.equal(result.selectionComplete,true);
 assert.deepEqual(ids(result),observations.map(o=>o.id).sort());
 assert.ok(size(result)>1043000&&size(result)<=1048576);
 t.diagnostic('84 observations at '+yamlBytes+' YAML bytes; result '+size(result)+' bytes; work '+result.work);
});

test('A4 genuine analyzer graph retains public TS Vue and TEST resolutions',async t=>{
 const io=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
 const {resolveProjectRoot}=require('../dist/infrastructure/paths'),{scanSourceInventory}=require('../dist/source/inventory');
 const analyzer=require('../dist/analyzers');
 const dir=await io.mkdtemp(path.join(os.tmpdir(),'ip10a4-'));t.after(()=>io.rm(dir,{recursive:true,force:true}));
 await io.writeFile(path.join(dir,'a.ts'),"import test from 'node:test'; export function sample(){}; test('actual',()=>{});");
 await io.writeFile(path.join(dir,'v.vue'),'<script setup>const sample=1;</script>');
 const root=await resolveProjectRoot(dir),inventory=await scanSourceInventory(root,{include:['**'],exclude:[]});
 const result=await analyzer.analyzeProjectStructure(root,inventory),graph=analyzer.buildAnalyzedGraph(result,[]);
 const owner={context:createQueryContext(graph.index,project,null)};
 result.nodes.length=0;inventory.files.length=0;
 for(const [query,id] of [[symbol('sample'),'SYM:a.ts#sample'],[symbol('setup.sample'),'SYM:v.vue#setup.sample'],[idQuery('TEST:a.ts#actual'),'TEST:a.ts#actual']]){
  const resolution=resolve(owner,query);assert.deepEqual(ids(resolution),[id]);assert.equal(resolution.status,'resolved');
  assert.equal(resolution.coverage.metrics.discovery.numerator,2);
 }
});

test('A4 warmed creation and resolution isolate monitored IO and preserve owner copy boundaries',()=>{
 const owner=fixture({files:['a.ts'],records:[requirement('WARM')]});
 const nodes=require('../dist/graph/nodes'),coverage=require('../dist/source/coverage');
 const records=[
  [fs,['open','openSync','readFile','readFileSync','writeFile','writeFileSync','readdir','readdirSync','realpath','realpathSync']],
  [require('node:fs/promises'),['open','readFile','writeFile','readdir','stat']],
  [require('node:child_process'),['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork']],
  [require('node:net'),['connect','createConnection']],[require('node:http'),['request','get']],[require('node:https'),['request','get']],
  [require('node:dns'),['lookup','resolve']],[global,['fetch']],
  [require('../dist/graph'),['traversalCursor']],
  [require('../dist/graph/merge'),['ownedUnifiedGraph']],
  [require('../dist/evidence/verification'),['verifyKnowledgeRecord']],
 ];
 let calls=0;const restore=[];
 const counts=[0,0,0];
 try{
  for(const [mod,methods] of records)for(const method of methods){
   const previous=mod[method];assert.equal(typeof previous,'function',method);
   restore.push(()=>{mod[method]=previous});
   mod[method]=()=>{calls++;throw Error('control '+method)};
   assert.throws(()=>mod[method](),/control/);
  }
  for(const [i,[mod,method]] of [[nodes,'ownedInventory'],[nodes,'ownedKnowledge'],[coverage,'calculateSourceCoverage']].entries()){
   const previous=mod[method];restore.push(()=>{mod[method]=previous});
   mod[method]=(...args)=>{counts[i]++;return previous(...args)};
  }
  assert.equal(calls,34);
  const context=createQueryContext(owner.index,project,null);
  assert.deepEqual(counts,[1,1,1]);
  const result=api.resolveContextTarget(context,keyword('match'));
  assert.equal(result.status,'resolved');assert.deepEqual(counts,[1,1,1]);assert.equal(calls,34);
 }finally{for(const undo of restore.reverse())undo()}
});

test('A4 public TypeScript surface permits typed queries and forbids private budgets and options',()=>{
 const ts=require('typescript');
 const program=ts.createProgram(['tests/ip10-a4-types.ts'],{strict:true,noEmit:true,skipLibCheck:true,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS});
 const diagnostics=ts.getPreEmitDiagnostics(program);
 assert.deepEqual(diagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,'\n')),[]);
});

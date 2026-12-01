const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {canonicalSourceScope,sourceScopeFingerprint}=require('../dist/source/scope-identity');
const {calculateSourceCoverage,validateSourceCoverage,validateSourceCoverageForPersistence}=require('../dist/source/coverage');
const {schemaRegistry}=require('../dist/validation/registry');
const {serializeYaml,parseYaml}=require('../dist/infrastructure/yaml');
const scope=canonicalSourceScope({include:['**'],exclude:[]});
const context={project_id:'project',branch:'main'};
const hash=s=>'sha256:'+crypto.createHash('sha256').update(s).digest('hex');
const exclusions=()=>({mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0});
const obs=(path,content='x')=>({path,language:'text',read_status:'hashed',size_bytes:Buffer.byteLength(content),hash:hash(content)});
const inventory=files=>({schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),complete:true,files,exclusions:exclusions(),issues:[]});
const reviewed=(path,levels,content='x')=>({path,hash:hash(content),review_levels:levels});
const snapshot=files=>({schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),project_context:context,files});
const json=x=>JSON.parse(JSON.stringify(x));

test('complete metrics count only independently reviewed matching bytes',()=>{
 const inv=inventory([obs('a.txt'),obs('added.txt'),obs('changed.txt','new'),{path:'denied.txt',language:'text',read_status:'unreadable'},{path:'large.txt',language:'text',read_status:'oversized',size_bytes:1048577},obs('z.txt')]);
 const base=snapshot([reviewed('a.txt',['dependency','semantic']),reviewed('baseline.txt',['structural']),reviewed('changed.txt',['semantic'],'old'),reviewed('denied.txt',['traceability']),reviewed('z.txt',['structural','traceability'])]);
 const before=JSON.stringify([inv,context,base]);const r=calculateSourceCoverage(inv,context,base);
 assert.deepEqual(Object.fromEntries(Object.entries(r.metrics).map(([k,v])=>[k,v.numerator])),{discovery:6,hashing:4,structural:1,dependency:1,semantic:1,traceability:1});
 for(const m of Object.values(r.metrics))assert.deepEqual([m.denominator,m.state],[6,'complete']);
 assert.equal(JSON.stringify([inv,context,base]),before);assert.deepEqual(calculateSourceCoverage(inv,context,base),r);
});
test('missing and incompatible baselines cannot make review claims',()=>{
 const inv=inventory([obs('a.txt')]), base=snapshot([reviewed('a.txt',['semantic'])]);
 let r=calculateSourceCoverage(inv,context,null);assert.equal(r.baseline_state,'absent');assert.deepEqual(json(r.metrics.semantic),{numerator:0,denominator:1,state:'unavailable'});assert.equal(r.metrics.hashing.numerator,1);
 const otherScope=canonicalSourceScope({include:['*.txt'],exclude:[]});const scoped={...base,scope:otherScope,scope_fingerprint:sourceScopeFingerprint(otherScope)};
 for(const [b,c,state] of [[scoped,context,'scope_mismatch'],[base,{...context,project_id:'other'},'context_mismatch'],[base,{...context,branch:'dev'},'context_mismatch'],[base,{...context,branch:null},'context_mismatch'],[{...base,project_context:{...context,branch:null}},context,'context_mismatch']]){
  r=calculateSourceCoverage(inv,c,b);assert.equal(r.baseline_state,state);assert.equal(r.metrics.semantic.state,'rereview_required');assert.equal(r.metrics.semantic.numerator,0);assert.equal(r.metrics.hashing.numerator,1);
 }
 r=calculateSourceCoverage(inv,{...context,git_commit:'a'.repeat(40)},{...base,project_context:{...context,git_commit:'b'.repeat(40)}});assert.equal(r.baseline_state,'compatible');assert.equal(r.metrics.semantic.numerator,1);
 assert.throws(()=>calculateSourceCoverage(inv,context,{}),{code:'INVALID_CONTRACT'});
});
test('partial discovery preserves observations with unknown total and issues',()=>{
 const inv=inventory([obs('a.txt'),{path:'b.txt',language:'text',read_status:'disappeared'},{path:'c.txt',language:'text',read_status:'unresolved'}]);
 inv.complete=false;inv.issues=[{code:'directory_inaccessible',path:'missing'}];inv.exclusions.mandatory=20;inv.exclusions.binary=7;
 const r=calculateSourceCoverage(inv,context,snapshot([reviewed('a.txt',['semantic'])]));
 assert.equal(r.observed_candidates,3);assert.equal(r.metrics.semantic.numerator,1);assert.equal(r.metrics.hashing.numerator,1);assert.deepEqual(json(r.issues),inv.issues);assert.deepEqual(json(r.exclusions),inv.exclusions);
 for(const m of Object.values(r.metrics)){assert.equal(m.denominator,null);assert.equal(m.state,'partial');}
 const noBaseline=calculateSourceCoverage(inv,context,null);assert.equal(noBaseline.metrics.semantic.denominator,null);assert.equal(noBaseline.metrics.semantic.state,'unavailable');
});
test('empty scope has zero denominator and no manufactured percentage',()=>{
 const s=canonicalSourceScope({include:[],exclude:[]});const inv={...inventory([]),scope:s,scope_fingerprint:sourceScopeFingerprint(s)};
 const r=calculateSourceCoverage(inv,context,null);for(const m of Object.values(r.metrics)){assert.equal(m.denominator,0);assert.equal(m.numerator,0);assert.equal('percentage' in m,false);}
});
for (const [label, selected] of [
 ['empty include', {include:[],exclude:[]}],
 ['identical include and exclude', {include:['**'],exclude:['**']}],
 ['each include explicitly excluded', {include:['*.txt','src/**'],exclude:['*.txt','other/**','src/**']}]
]) test(`reject impossible observed candidates for ${label}`,()=>{
 const s=canonicalSourceScope(selected);
 for(const complete of [true,false]) {
  const inv={...inventory([]),scope:s,scope_fingerprint:sourceScopeFingerprint(s),complete,issues:complete?[]:[{code:'directory_failure'}]};
  const valid=json(calculateSourceCoverage(inv,context,null));
  assert.equal(validateSourceCoverage(valid).observed_candidates,0);
  assert.equal(valid.metrics.discovery.denominator,complete?0:null);
  const compatible={...snapshot([]),scope:s,scope_fingerprint:sourceScopeFingerprint(s)};
  const withBaseline=calculateSourceCoverage(inv,context,compatible);
  assert.equal(withBaseline.baseline_state,'compatible');
  assert.equal(withBaseline.metrics.semantic.state,complete?'complete':'partial');
  assert.equal(validateSourceCoverageForPersistence(withBaseline).metrics.semantic.denominator,complete?0:null);
  const forged=structuredClone(valid);forged.observed_candidates=2;forged.metrics.discovery.numerator=2;forged.metrics.hashing.numerator=2;
  if(complete)for(const m of Object.values(forged.metrics))m.denominator=2;
  const codes=[validateSourceCoverage,validateSourceCoverageForPersistence].map(validate=>{try {validate(forged);return 'accepted';} catch(e){return e.code;}});
  assert.deepEqual(codes,['INVALID_CONTRACT','INVALID_CONTRACT']);
 }
});
test('nonempty and explicitly included hidden scopes remain valid',()=>{
 for(const [selected,file] of [[{include:['**'],exclude:[]},'a.txt'],[{include:['.visible.txt'],exclude:['**']},'.visible.txt']]){
  const s=canonicalSourceScope(selected);const inv={...inventory([obs(file)]),scope:s,scope_fingerprint:sourceScopeFingerprint(s)};
  const report=calculateSourceCoverage(inv,context,null);assert.equal(report.observed_candidates,1);
  assert.equal(validateSourceCoverageForPersistence(report).metrics.hashing.numerator,1);
 }
});
test('standalone validator rejects inconsistent reports and schema-only is narrower',()=>{
 const base=json(calculateSourceCoverage(inventory([obs('a.txt')]),context,snapshot([reviewed('a.txt',['semantic'])])));
 for(const mutate of [r=>r.schema_version=2,r=>r.scope_fingerprint=hash('bad'),r=>r.project_context.branch='../secret',r=>r.metrics.hashing.numerator=2,r=>r.metrics.semantic.numerator=2,r=>r.metrics.discovery.numerator=0,r=>r.metrics.semantic.denominator=null,r=>r.metrics.semantic.state='partial',r=>r.metrics.semantic.percentage=100,r=>r.extra='secret',r=>r.observed_candidates=Number.MAX_SAFE_INTEGER+1,r=>r.discovery_complete=false,r=>r.baseline_state='absent',r=>r.exclusions.unsafe=1,r=>r.issues.push({code:'unsafe_path'})]){
  const r=structuredClone(base);mutate(r);assert.throws(()=>validateSourceCoverage(r),e=>['INVALID_CONTRACT','UNSUPPORTED_SCHEMA_VERSION'].includes(e.code)&&!e.message.includes('secret'));
 }
 const inconsistent=structuredClone(base);inconsistent.metrics.hashing.numerator=2;assert.equal(schemaRegistry().validateSchemaOnly('coverage',inconsistent),true);assert.throws(()=>validateSourceCoverage(inconsistent),{code:'INVALID_CONTRACT'});
});
test('YAML round trip and persistence limits preserve inputs',()=>{
 const base=json(calculateSourceCoverage(inventory([obs('a.txt')]),context,null));const original=JSON.stringify(base);
 assert.deepEqual(json(validateSourceCoverageForPersistence(parseYaml(serializeYaml(base)))),base);assert.equal(JSON.stringify(base),original);
 const big=structuredClone(base);big.discovery_complete=false;big.issues=[{code:'directory_failure',path:'a'.repeat(1048576)}];for(const m of Object.values(big.metrics)){m.denominator=null;if(m.state==='complete')m.state='partial';}
 assert.throws(()=>validateSourceCoverageForPersistence(big),{code:'NOT_PERSISTABLE'});assert.equal(big.issues[0].path.length,1048576);
 const many=structuredClone(base);many.discovery_complete=false;many.issues=Array.from({length:3500},()=>({code:'directory_failure'}));for(const m of Object.values(many.metrics)){m.denominator=null;if(m.state==='complete')m.state='partial';}
 assert.throws(()=>validateSourceCoverageForPersistence(many),{code:'NOT_PERSISTABLE'});assert.equal(many.issues.length,3500);
});

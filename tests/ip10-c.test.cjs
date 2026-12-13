const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const context = require('../dist/context');
const graph = require('../dist/graph');
const nodes = require('../dist/graph/nodes');
const knowledge = require('../dist/knowledge');
const database = require('../dist/database/integrity');
const merge = require('../dist/graph/merge');
const evidence = require('../dist/evidence/verification');
const unified = require('../dist/graph/verification');
const {validateGraphReferences} = require('../dist/graph/validation');
const {parseYaml} = require('../dist/infrastructure/yaml');
const scopeApi = require('../dist/source/scope-identity');
const {QueryBudget, QUERY_WORK_LIMIT} = require('../dist/context/budget');
const {queryClaims, C_ENVELOPE_WORK} = require('../dist/context/claims');
const {queryTopology} = require('../dist/context/topology');
const {limitationOrder} = require('../dist/context/claim-types');
const {RELATIONS} = require('../dist/contracts/relations');
const H = 'sha256:' + '1'.repeat(64), changed = 'sha256:' + '2'.repeat(64);
const projectContext = {project_id: 'context', branch: 'main'};
const semantic = 'semantic_review', structural = 'structural_analysis';
const id = id => ({kind: 'id', id});
const bytes = value => Buffer.byteLength(JSON.stringify(value));
const file = name => 'FILE:' + name + '.ts';
const item = (result = 'supports', extras = {}) => ({kind: 'source_review', result, path: 'a.ts', hash: H, details: 'details omitted', ...extras});
const edge = (from, relation, to, origin = semantic, evidence = []) => ({from, relation, to, origin, evidence});
const dirs = {project: '', architecture: 'architecture/', capability: 'capabilities/', feature: 'features/',
 requirement: 'requirements/', decision: 'decisions/', api: 'apis/', entity: 'database/entities/',
 database_table: 'database/tables/', database_mapping: 'database/mappings/', migration: 'database/migrations/', procedure: 'database/procedures/'};
function record(type, suffix = '', data = {}) {
 const raw = parseYaml(fs.readFileSync(path.join(__dirname, 'fixtures', 'valid', type + '.yaml'), 'utf8'));
 return {path: 'project-knowledge/' + dirs[type] + (type === 'project' ? 'global' : 'fixture' + suffix) + '.yaml',
  record: {...raw, ...data}};
}
function fixture({records = [], edges = [], files = ['a.ts', 'b.ts'], observations = [], issues = [], baseline, scopeInput} = {}) {
 const scope = scopeApi.canonicalSourceScope(scopeInput ?? {include: ['**'], exclude: []});
 const inventory = {schema_version: 1, scope, scope_fingerprint: scopeApi.sourceScopeFingerprint(scope),
  complete: issues.length === 0, issues,
  exclusions: {mandatory: 0, development: 0, configured: 0, not_included: 0, binary: 0, unsafe: 0, linked: 0, nonregular: 0},
  files: files.map(value => {
   const [path, status = 'hashed', hash = H] = Array.isArray(value) ? value : [value];
   return {path, language: 'typescript', read_status: status, ...(status === 'hashed' ? {hash, size_bytes: 1} : {})};
  }).sort((a,b) => a.path < b.path ? -1 : 1)};
 const node = nodes.buildNodeIndex(records, inventory, observations);
 const docs = [structural, semantic].map(origin => {
  const validation = validateGraphReferences({schema_version: 1, edges: edges.filter(e => e.origin === origin)}, origin, node);
  assert.ok(validation.ok, JSON.stringify(validation.diagnostics));
  return validation.graph;
 });
 const merged = merge.mergeGraphDocuments(...docs);
 const index = graph.createGraphIndex(node, merged);
 const accepted = typeof baseline === 'function' ? baseline(inventory) : baseline ?? null;
 const handle = context.createQueryContext(index, projectContext, accepted);
 return {handle, index, node, merged, inventory};
}
const run = (owner, target, options, mode = 'impact') =>
 (mode === 'impact' ? context.analyzeImpact : context.retrieveContext)(owner.handle, id(target), options);

function assertContract(value) {
 const v = value.verification;
 assert.equal(value.complete, false);
 assert.equal(value.observationAdequacy, 'unknown');
 assert.deepEqual(value.limitations, limitationOrder.filter(x => value.limitations.includes(x)));
 assert.ok(value.limitations.includes('observation_adequacy_unknown'));
 assert.equal(v.remainingReason === null, v.entries.length === v.selected);
 assert.ok(v.references <= value.limits.maxVerificationReferences);
 assert.ok(v.evaluated <= v.attempts && v.attempts <= value.limits.maxVerificationAttempts);
 assert.ok(value.work <= QUERY_WORK_LIMIT);
 const known = new Set(value.nodes.map(n => n.id));
 for (const e of value.edges) assert.ok(known.has(e.from) && known.has(e.to));
 for (const n of value.nodes.slice(1)) assert.ok(known.has(n.parent.id));
 for (const {claim} of v.entries) {
  if (claim.kind === 'node') assert.ok(value.nodes[claim.index]);
  if (claim.kind === 'edge') assert.ok(value.edges[claim.index]);
  if (claim.kind === 'project') assert.equal(value.project.status, 'included');
 }
 assert.ok(bytes(value) <= value.limits.maxResultBytes);
}

test('C public authentication, option ceilings and skipped owner acquisition', () => {
 const r = record('feature', '', {evidence: [item()]});
 const owner = fixture({records: [r]});
 const second = fixture({records: [record('feature', '', {evidence: [item('refutes')]})]});
 const query = id(r.record.id);
 assert.deepEqual(Object.keys(context).sort(), ['analyzeImpact', 'createQueryContext', 'resolveContextTarget', 'retrieveContext']);
 const revoked = Proxy.revocable({}, {}); revoked.revoke();
 let traps = 0;
 const hostile = new Proxy({}, {ownKeys() { traps++; throw Error('control'); }});
 const queryGetter = {get kind() { traps++; throw Error('control'); }};
 for (const fake of [{}, structuredClone(owner.handle), {...owner.handle}, JSON.parse(JSON.stringify(owner.handle)),
  owner.index, owner.node, revoked.proxy, hostile, new Proxy(owner.handle, {})]) {
  assert.throws(() => context.analyzeImpact(fake, queryGetter, hostile), {code: 'INVALID_CONTRACT', message: 'Invalid query context input.'});
 }
 for (const bad of [hostile, revoked.proxy, Object.setPrototypeOf(new Map(), null), {get includeVerification() {return queryGetter.kind;}},
  Object.defineProperty({}, 'maxVerificationAttempts', {value: 1}), {[Symbol()]: 0}]) {
  assert.throws(() => context.retrieveContext(owner.handle, queryGetter, bad), {code: 'INVALID_CONTRACT'});
 }
 for (const bad of [{['x'.repeat(4000)]: true}, {maxVerificationAttempts: 33}, {maxVerificationAttempts: -1},
  {maxVerificationReferences: 10001}, {maxVerificationReferences: 1.1}, {maxVerificationReferences: undefined},
  {includeVerification: 1}, {maxDepth: 100}, {maxNodes: 10000}, {direction: 'reverse'}, {budget: true}]) {
  assert.throws(() => context.retrieveContext(owner.handle, queryGetter, bad), {code: 'INVALID_CONTRACT'});
 }
 assert.equal(traps, 0);
 assert.throws(() => Reflect.ownKeys(hostile), /control/);
 assert.equal(traps, 1);
 const max = context.analyzeImpact(owner.handle, query, Object.assign(Object.create(null),
  {maxVerificationAttempts: 32, maxVerificationReferences: 10000}));
 assert.equal(max.limits.maxVerificationAttempts, 32);
 assert.equal(max.limits.maxVerificationReferences, 10000);
 assert.equal(max.verification.entries[0].evaluation.status, 'verified');
 assert.equal(run(second, r.record.id).verification.entries[0].evaluation.status, 'contradicted');
 const disabled = run(owner, r.record.id, {includeVerification: false});
 assert.equal(disabled.verificationComplete, null);
 assert.equal(disabled.verification.remainingReason, 'disabled');
 assertContract(disabled);
 const before = [nodes.prepareOwnedObservations, knowledge.indexedRecordEvidence, graph.indexedUnifiedGraph];
 let monitored = 0;
 nodes.prepareOwnedObservations = knowledge.indexedRecordEvidence = graph.indexedUnifiedGraph = () => {monitored++; throw Error('control');};
 try {
  const noSeed = run(owner, 'FEAT-NOTFOUND');
  assert.equal(noSeed.verificationComplete, false);
  assert.deepEqual(noSeed.databaseIntegrity, {status: 'unavailable', reason: 'selection_unresolved'});
  assertContract(noSeed);
  assert.deepEqual(run(owner, r.record.id, {includeVerification: false}), disabled);
  let minimum;
  for (let cap = 600; cap < bytes(max); cap++) {
   try {
    const value = run(owner, r.record.id, {maxResultBytes: cap});
    minimum ??= cap;
    assert.equal(value.seed, null);
    if (minimum === cap) assert.throws(() => run(owner, r.record.id, {maxResultBytes: cap - 1}), {code: 'CONTEXT_LIMIT'});
    break;
   } catch (error) {assert.equal(error.code, 'CONTEXT_LIMIT');}
  }
  assert.ok(minimum > 0);
  assert.equal(monitored, 0);
  assert.throws(nodes.prepareOwnedObservations, /control/);
  assert.equal(monitored, 1);
 } finally {[nodes.prepareOwnedObservations, knowledge.indexedRecordEvidence, graph.indexedUnifiedGraph] = before;}
});

function legacyEvaluation(value) {
 return {status: value.status, warnings: value.warnings, evidence: value.evidence.map(({evidence_index, freshness, paths}) =>
  ({evidence_index, freshness, paths: paths.map(({reference_index, freshness, reason}) => ({reference_index, freshness, reason}))}))};
}

test('C contributions preserve IP-05/IP-07 judgments, paths, index order and redaction', () => {
 const files = ['a.ts', 'b.ts', ['u.ts', 'unreadable'], ['o.ts', 'oversized'], ['d.ts', 'disappeared'], ['n.ts', 'unresolved']];
 const all = [item(), item('refutes', {hash: changed}), item('partial'), item('inconclusive', {path: 'missing.ts'}),
  item('supports', {path: '.git/private.ts'}), item('supports', {kind: 'test_run', inputs: [{path: 'a.ts', hash: H}, {path: 'b.ts', hash: changed}]})];
 for (const p of ['u.ts','o.ts','d.ts','n.ts']) all.push(item('supports', {path: p}));
 const feature = record('feature', '', {evidence: all});
 const owner = fixture({records: [feature], files, edges: [
  edge(feature.record.id, 'IMPLEMENTED_AT', file('a'), structural, [all[0]]),
  edge(feature.record.id, 'IMPLEMENTED_AT', file('a'), semantic, [all[0], all[1]]),
 ]});
 const actual = run(owner, feature.record.id);
 assertContract(actual);
 assert.deepEqual(actual.verification.entries.map(e => e.claim), [{kind:'node',index:0}, {kind:'edge',index:0}]);
 const [recordClaim, edgeClaim] = actual.verification.entries.map(e => e.evaluation);
 assert.deepEqual(legacyEvaluation(recordClaim), evidence.verifyKnowledgeRecord(feature.record, owner.inventory));
 const comparison = unified.verifyUnifiedEdge(owner.index, feature.record.id, 'IMPLEMENTED_AT', file('a'));
 assert.deepEqual(legacyEvaluation(edgeClaim), comparison.verification);
 assert.deepEqual(edgeClaim.evidence.map(({evidence_index,origins}) => ({evidence_index,origins})), comparison.evidenceOrigins);
 assert.deepEqual(recordClaim.evidence[4].paths[0], {reference_index:0, freshness:'unknown', reason:'outside_scope'});
 for (const i of [6,7,8,9]) assert.equal(recordClaim.evidence[i].paths[0].path, all[i].path);
 for (const warning of ['partial_evidence','stale_evidence','unknown_evidence','inconclusive_evidence','conflicting_evidence'])
  assert.ok(actual.limitations.includes(warning));
 assert.equal(recordClaim.status, 'verified');
 assert.equal(actual.verificationComplete, true);
 assert.equal(actual.verificationOutputComplete, true);
 assert.equal(JSON.stringify(actual).includes('private.ts'), false);
 assert.equal(JSON.stringify(actual).includes('details omitted'), false);
 recordClaim.evidence[0].paths[0].reason = 'not_observed';
 assert.equal(run(owner, feature.record.id).verification.entries[0].evaluation.evidence[0].paths[0].reason, 'hash_match');
});

test('C required claims keep induced order and never promote draft history or bare edges', () => {
 const records = [record('project'), record('feature'), record('requirement', 'hidden', {id:'REQ-HIDDEN', status:'draft'}),
  record('requirement', 'old', {id:'REQ-OLD', status:'deprecated', evidence:[item('refutes')]})];
 const f = 'FEAT-EXAMPLE';
 const owner = fixture({records, edges: [edge(f,'SPECIFIED_BY','REQ-HIDDEN'), edge(f,'SPECIFIED_BY','REQ-OLD')]});
 const value = run(owner, f, undefined, 'context');
 assert.deepEqual(value.verification.entries.map(e => e.claim), [
  {kind:'node',index:0}, {kind:'node',index:1}, {kind:'project'}, {kind:'edge',index:0},
 ]);
 assert.equal(value.verification.entries[0].evaluation.status,'unverified');
 assert.equal(value.verification.entries[1].evaluation.status,'contradicted');
 assert.equal(value.nodes[1].historical,true);
 assert.ok(value.limitations.includes('unverified_evidence') && value.limitations.includes('contradicted_evidence'));
 assert.equal(value.verificationComplete,true);
 assertContract(value);
 const project = run(owner, 'PRJ-EXAMPLE', undefined, 'context');
 assert.deepEqual(project.verification.entries.map(e=>e.claim),[{kind:'node',index:0}]);
 assert.equal(project.nodes[0].projection.status,'project_reference');
 assert.equal(run(owner, 'REQ-HIDDEN').nodes[0].lifecycle, 'draft');
 assert.ok(run(owner,f,{includeDrafts:true}).nodes.some(n => n.id === 'REQ-HIDDEN'));
 const source = run(owner,file('a'),{includeVerification:false});
 assert.equal(source.verification.selected,0);
 assert.equal(source.limitations.includes('verification_disabled'),false);
});

test('C all registered directional policies survive public augmentation', () => {
 const records = Object.keys(dirs).map(type => record(type));
 const symbol = {id:'SYM:a.ts#named',kind:'symbol',source_hash:H};
 const testNode = {id:'TEST:a.ts#observed',kind:'test',source_hash:H};
 const ids = {...Object.fromEntries(records.map(x=>[x.record.type,x.record.id])),
  source_file:file('a'),symbol:symbol.id,test:testNode.id};
 let cases=0;
 for (const [relation,[[a],[b]]] of Object.entries(RELATIONS)) {
  const from=ids[a],to=a===b?file('b'):ids[b];
  const owner=fixture({records,observations:[symbol,testNode],edges:[edge(from,relation,to),edge(from,relation,to,structural)]});
  for(const mode of ['context','impact']) for(const seed of [from,to]){
   const options={includeDrafts:true};
   const res=run(owner,seed,options,mode);
   const legacy=queryTopology(mode,owner.handle,id(seed),options,new QueryBudget());
   assert.deepEqual(res.nodes,legacy.nodes);
   assert.deepEqual(res.edges,legacy.edges);
   assert.deepEqual(res.policySkipped,legacy.policySkipped);
   assert.deepEqual(res.selection,legacy.selection);
   assertContract(res);
   cases++;
  }
 }
 assert.equal(cases,64);
});

test('C enforces aggregate attempts and references with real record and edge claims', () => {
 const feature = record('feature');
 const many = Array.from({length: 33}, (_, i) => record('requirement', String(i),
  {id: 'REQ-' + i, status: 'approved', evidence: []}));
 const owner = fixture({records: [feature, ...many], edges: many.map(x => edge('FEAT-EXAMPLE','SPECIFIED_BY',x.record.id))});
 for (const [options, attempts] of [[{},8],[{maxVerificationAttempts:0},0],[{maxVerificationAttempts:1},1],[{maxVerificationAttempts:32},32]]) {
  const actual = run(owner,'FEAT-EXAMPLE',options);
  assert.equal(actual.verification.selected,67);
  assert.equal(actual.verification.attempts,attempts);
  assert.equal(actual.verification.remainingReason,'verification_attempts');
  assertContract(actual);
 }
 const references = (n, prefix) => [item('supports',{path:'z',details:prefix,inputs:Array.from({length:n-1},()=>({path:'z',hash:H}))})];
 const rdf = record('feature', '', {evidence:references(1000,'seed')});
 const more = Array.from({length: 9}, (_, i) => record('requirement', String(i),
  {id:'REQ-' + i,status:'approved', evidence: references(i === 8 ? 999 : 1000,'record ' + i)}));
 const g = fixture({records:[rdf,...more],scopeInput:{include:['**'],exclude:['z']},edges:more.map((x,i)=>edge('FEAT-EXAMPLE','SPECIFIED_BY',x.record.id,semantic,
  i===0 ? references(1,'edge') : []))});
 for (const [cap, expected, attempts, stop] of [[0,0,0,'verification_references'],[2000,2000,2,'verification_references'],
  [3999,3000,3,'verification_references'],[4000,4000,4,'verification_references'],
  [9999,5000,5,'work_limit'],[10000,5000,5,'work_limit']]) {
  const result=run(g,'FEAT-EXAMPLE',{maxVerificationReferences:cap,maxVerificationAttempts:32});
  assert.equal(result.verification.references,expected);
  assert.equal(result.verification.attempts,attempts);
  assert.equal(result.verification.remainingReason,stop);
  if(cap>=9999) {
   assert.equal(result.verification.evaluated,attempts);
   assert.equal(result.verificationComplete,false);
   assert.equal(result.verification.entries.length,attempts-1);
   assert.equal(result.topologyComplete,true);
   console.log('C corrected aggregate fixture',cap,result.verification.references,result.work,result.verification.entries.length,stop);
  }
  assertContract(result);
 }
 const minimal = fixture({records:[rdf,...more],files:[],scopeInput:{include:[],exclude:[],development_exclusions:[]},
  edges:more.map((x,i)=>edge('FEAT-EXAMPLE','SPECIFIED_BY',x.record.id,semantic,i===0 ? references(1,'edge') : []))});
 const workBound = run(minimal,'FEAT-EXAMPLE',{maxVerificationReferences:10000,maxVerificationAttempts:32});
 assert.equal(workBound.verification.remainingReason,'work_limit');
 assert.equal(workBound.verification.references,5000);
 assertContract(workBound);
 console.log('C minimal redacted aggregate fixture',workBound.verification.references,workBound.work);
 const excessive = record('feature','',{evidence:references(1001,'exceeds an IP-05 evaluation')});
 const over = fixture({records:[excessive],edges:[edge('FEAT-EXAMPLE','IMPLEMENTED_AT',file('a'))]});
 const actual = run(over,'FEAT-EXAMPLE',{maxVerificationReferences:2000});
 assert.deepEqual(actual.verification.entries[0].evaluation,{available:false,reason:'evidence_limit'});
 assert.equal(actual.verification.attempts,1);
 assert.equal(actual.verification.evaluated,1);
 assert.equal(actual.verification.references,0);
 assert.equal(actual.verificationComplete,false);
 assert.equal(actual.verification.entries[1].evaluation.status,'unverified');
 assertContract(actual);
 // Fault-inject the existing exact YAML guard after a real claim has started.
 const yaml = require('../dist/infrastructure/yaml');
 const {InfrastructureError} = require('../dist/infrastructure/errors');
 const failing = fixture({records:[record('feature','',{evidence:[item()]})],
  edges:[edge('FEAT-EXAMPLE','IMPLEMENTED_AT',file('a'))]});
 const serialize = yaml.serializeYaml;
 let failed = 0;
 yaml.serializeYaml = value => {
  if (Array.isArray(value) && value[0]?.kind === 'source_review') {
   failed++;
   throw new InfrastructureError('YAML_LIMIT','controlled YAML guard refusal');
  }
  return serialize(value);
 };
 try {
  const injected = run(failing,'FEAT-EXAMPLE');
  assert.equal(failed,1);
  assert.equal(injected.verification.attempts,2);
  assert.equal(injected.verification.references,1);
  assert.equal(injected.verification.evaluated,1);
  assert.deepEqual(injected.verification.entries[0].evaluation,{available:false,reason:'evidence_limit'});
  assert.equal(injected.verification.entries[1].evaluation.status,'unverified');
 } finally {yaml.serializeYaml=serialize;}
 console.log('C reached 32 attempts and 1,000 references in one evaluation');
});

test('C query byte boundaries preserve connected topology and verification publication states', () => {
 const f = record('feature','',{title:'escapes "\\😀', evidence:[item('supports',{inputs:Array.from({length:80},()=>({path:'a.ts',hash:H}))})]});
 const owner=fixture({records:[f,record('project')],edges:[edge('FEAT-EXAMPLE','IMPLEMENTED_AT',file('a'))]});
 let refusals=0, rootless=0, suffixes=0, successes=0;
 for (const mode of ['context','impact']) for(const target of ['FEAT-EXAMPLE','FEAT-MISSING']) for(const includeVerification of [false,true]) {
  for(let cap=1000;cap<2900;cap+=13) {
   let result;
   try {result=run(owner,target,{includeVerification,maxResultBytes:cap},mode);}
   catch(error) {assert.equal(error.code,'CONTEXT_LIMIT');refusals++;continue;}
   if (!result.seed) rootless++;
   if (result.verification.remainingReason==='result_bytes') suffixes++;
   successes++;
   assertContract(result);
  }
 }
 assert.ok(refusals>0 && rootless>0 && suffixes>0 && successes>0);
 const full=run(owner,'FEAT-EXAMPLE',{});
 assert.equal(full.verificationOutputComplete,true);
 const exactBytes=bytes(full);
 const exact=run(owner,'FEAT-EXAMPLE',{maxResultBytes:exactBytes-2});
 const cap=bytes(exact);
 const next=run(owner,'FEAT-EXAMPLE',{maxResultBytes:cap});
 assert.equal(bytes(next),cap);
 const short=run(owner,'FEAT-EXAMPLE',{maxResultBytes:cap-1});
 assert.ok(short.verification.evaluated>short.verification.entries.length);
 assert.equal(short.verification.remainingReason,'result_bytes');
 assert.deepEqual(short.nodes,next.nodes);
 assert.deepEqual(short.edges,next.edges);
 const repeated=Array.from({length:12},(_,i)=>record('feature',String(i),{id:'FEAT-OPTION-'+i,title:'Shared keyword'}));
 const ambiguity=fixture({records:repeated});
 const query={kind:'keyword',text:'Shared keyword'};
 const selected=context.resolveContextTarget(ambiguity.handle,query);
 for(let bound=1500;bound<2400;bound+=19){
  let value;
  try {value=context.retrieveContext(ambiguity.handle,query,{maxResultBytes:bound});}
  catch(error) {assert.equal(error.code,'CONTEXT_LIMIT');continue;}
  assertContract(value);
  assert.equal(value.selection.totalMatches,selected.totalMatches);
  assert.equal(value.selection.status,'ambiguous');
  assert.deepEqual(value.alternatives,selected.candidates.slice(0,value.alternatives.length));
  if(value.alternatives.length<selected.candidates.length) {
   const next=selected.candidates[value.alternatives.length];
   assert.ok(bytes({...value,alternatives:[...value.alternatives,next]})>bound);
  }
 }
 console.log('C byte sweep', {refusals,rootless,suffixes,successes,cap,short:bytes(short)});
});

test('C shared work ceiling charges the real A/B/C continuation and refuses before observation lookups', () => {
 const feature=record('feature','',{evidence:[item('supports',{inputs:[{path:'b.ts',hash:H}]})]});
 const owner=fixture({records:[feature],edges:[edge('FEAT-EXAMPLE','IMPLEMENTED_AT',file('a'))],
  scopeInput:{include:['**',...Array.from({length:25},(_,i)=>'directory'+i+'/**')],exclude:[]}});
 const query=id('FEAT-EXAMPLE');
 const full=context.analyzeImpact(owner.handle,query);
 const budget=new QueryBudget();
 budget.charge(QUERY_WORK_LIMIT-full.work);
 const original=QueryBudget.prototype.charge;
 const originalResolve=require('../dist/context/resolution').resolveWithBudget;
 const resolution=require('../dist/context/resolution');
 let first, calls=0;
 QueryBudget.prototype.charge=function(cost){assert.equal(this,budget);first??=cost;return original.call(this,cost);};
 resolution.resolveWithBudget=(handle,query,genuine)=>{assert.equal(genuine,budget);calls++;return originalResolve(handle,query,genuine);};
 try{
  const exact=queryClaims('impact',owner.handle,query,undefined,budget);
  assert.equal(exact.work,QUERY_WORK_LIMIT);
  assert.equal(exact.verificationOutputComplete,true);
  assert.equal(first,C_ENVELOPE_WORK);
  assert.equal(calls,1);
 } finally {QueryBudget.prototype.charge=original;resolution.resolveWithBudget=originalResolve;}
 const oneShort=new QueryBudget();
 oneShort.charge(QUERY_WORK_LIMIT-full.work+1);
 const short=queryClaims('impact',owner.handle,query,undefined,oneShort);
 assertContract(short);
 assert.equal(short.verificationOutputComplete,false);
 assert.equal(short.verificationComplete,true);
 assert.equal(short.verification.remainingReason,'work_limit');
 const legacy=queryTopology('impact',owner.handle,query,undefined,new QueryBudget());
 const tight=new QueryBudget();
 tight.charge(QUERY_WORK_LIMIT-legacy.work-C_ENVELOPE_WORK-500);
 const scopeModule=require('../dist/infrastructure/scope');
 const scope=scopeModule.sourceDecision;
 let scopeCalls=0;
 scopeModule.sourceDecision=(...args)=>{scopeCalls++;return scope(...args);};
 try {
  const stopped=queryClaims('impact',owner.handle,query,undefined,tight);
  assert.equal(stopped.verification.attempts,0);
  assert.equal(stopped.verification.remainingReason,'work_limit');
  assert.equal(scopeCalls,0);
  run(owner,'FEAT-EXAMPLE');
  assert.ok(scopeCalls>0);
 } finally {scopeModule.sourceDecision=scope;}
 console.log('C shared exact work', budget.work, 'one short', short.work);
});

function dbFixture({wrong = false, unrelated = false, absent = false, ambiguous = false, huge = false} = {}) {
 const e=record('entity'), t=record('database_table','',{columns:[{name:'value',type:'text',nullable:true}]}),
  m=record('database_mapping','',{column:wrong?'no_such_member':'value'}),
  migration=record('migration'), proc=record('procedure');
 const records=[e,t,m,migration,proc];
 if(unrelated)records.push(record('database_mapping','bad',{id:'MAP-UNRELATED'}));
 if(ambiguous)records.push(record('entity','extra',{id:'ENT-EXTRA'}));
 if(huge)for(let i=0;i<24;i++) records.push(record('entity',String(i),{id:'ENT-LIMIT-'+i,
  properties:Array.from({length:60},()=>({name:'same',type:'string'}))}));
 return fixture({records,edges:[edge('MAP-EXAMPLE','MAPPING_OF','ENT-EXAMPLE'),
  ...(absent?[]:[edge('MAP-EXAMPLE','MAPS_COLUMN_IN','TBL-EXAMPLE')]),
  ...(ambiguous?[edge('MAP-EXAMPLE','MAPPING_OF','ENT-EXTRA')]:[]),
  edge('ENT-EXAMPLE','MAPS_TO','TBL-EXAMPLE'),edge('MIG-EXAMPLE','MODIFIES','TBL-EXAMPLE'),
  edge('PROC-EXAMPLE','READS','TBL-EXAMPLE')]});
}

test('C delegates graph-local database outcomes and limits to the owning IP-08 algorithm', () => {
 for(const options of [{},{wrong:true},{unrelated:true},{absent:true},{ambiguous:true}]){
  const owner=dbFixture(options);
  const expected=database.validateDatabaseIntegrity(owner.merged);
  for(const mode of ['context','impact']){
   const actual=run(owner,'MAP-EXAMPLE',{includeVerification:false},mode);
   assert.deepEqual(actual.databaseIntegrity,expected.ok?{status:'valid'}:{status:'invalid',diagnosticCount:expected.diagnostics.length});
   assert.equal(actual.verification.attempts,0);
   assert.equal(JSON.stringify(actual.databaseIntegrity).includes('no_such_member'),false);
   assertContract(actual);
   for(let cap=1000;cap<2500;cap+=51) {
    try {
     const bounded=run(owner,'MAP-EXAMPLE',{includeVerification:false,maxResultBytes:cap},mode);
     assertContract(bounded);
     if(bounded.seed)assert.deepEqual(bounded.databaseIntegrity,actual.databaseIntegrity);
    } catch(error) {assert.equal(error.code,'CONTEXT_LIMIT');}
   }
  }
 }
 const large=dbFixture({huge:true});
 assert.throws(()=>database.validateDatabaseIntegrity(large.merged),{code:'DATABASE_LIMIT'});
 const outcome=run(large,'MAP-EXAMPLE',{includeVerification:false});
 assert.deepEqual(outcome.databaseIntegrity,{status:'unavailable',reason:'database_limit'});
 const normal=dbFixture();
 const query=id('MAP-EXAMPLE');
 const full=context.analyzeImpact(normal.handle,query,{includeVerification:false});
 const budget=new QueryBudget();
 budget.charge(QUERY_WORK_LIMIT-full.work+1);
 const refused=queryClaims('impact',normal.handle,query,{includeVerification:false},budget);
 assert.deepEqual(refused.databaseIntegrity,{status:'unavailable',reason:'work_limit'});
 assertContract(refused);
 const original=database.summarizeDatabaseIntegrity;
 let calls=0;
 database.summarizeDatabaseIntegrity=(...args)=>{calls++;return original(...args);};
 try{
  assert.equal(run(normal,file('a')).databaseIntegrity.status,'not_applicable');
  assert.equal(calls,0);
  assert.equal(run(normal,'ENT-EXAMPLE').databaseIntegrity.status,'valid');
  assert.equal(calls,1);
 } finally{database.summarizeDatabaseIntegrity=original;}
});

test('C keeps all accepted coverage gaps and unknown observation adequacy', () => {
 const complete = inv=>({schema_version:1,scope:inv.scope,scope_fingerprint:inv.scope_fingerprint,project_context:projectContext,
  files:inv.files.map(({path,hash})=>({path,hash,review_levels:['dependency','semantic','structural','traceability']}))});
 const alternateScope=scopeApi.canonicalSourceScope({include:['*.ts'],exclude:[]});
 const options=[
  [{},'baseline_absent'],
  [{baseline:inv=>({...complete(inv),project_context:{...projectContext,branch:'other'}})},'baseline_context_mismatch'],
  [{baseline:inv=>({...complete(inv),scope:alternateScope,scope_fingerprint:scopeApi.sourceScopeFingerprint(alternateScope)})},'baseline_scope_mismatch'],
  [{baseline:complete,issues:[{code:'directory_failure',path:'observation-gap'}]},'discovery_incomplete'],
  [{baseline:inv=>({...complete(inv),files:complete(inv).files.map(row=>({...row,hash:changed}))})},'coverage_incomplete'],
  [{baseline:complete},'observation_adequacy_unknown'],
 ];
 for(const [fixtureOptions,flag] of options){
  const owner=fixture(fixtureOptions);
  const a=context.resolveContextTarget(owner.handle,id(file('a')));
  const c=run(owner,file('a'));
  assert.deepEqual(c.coverage,a.coverage);
  assert.deepEqual(c.coverageGaps,['discovery','hashing','structural','dependency','semantic','traceability']
   .filter(k=>a.coverage.metrics[k].state!=='complete'||a.coverage.metrics[k].denominator===null));
  assert.ok(c.limitations.includes(flag), flag + ' versus ' + c.limitations.join(','));
  assertContract(c);
 }
 const completeResult=run(fixture({baseline:complete}),file('a'));
 assert.deepEqual(completeResult.coverageGaps,[]);
 assert.deepEqual(completeResult.limitations,['observation_adequacy_unknown']);
 const positive=fixture({baseline:complete,records:[record('feature','',{evidence:[item()]}),
  record('project','',{evidence:[item()]})]});
 const allVerified=run(positive,'FEAT-EXAMPLE',undefined,'context');
 assert.equal(allVerified.verificationOutputComplete,true);
 assert.ok(allVerified.verification.entries.every(e=>e.evaluation.status==='verified'));
 assert.deepEqual(allVerified.limitations,['observation_adequacy_unknown']);
 assert.equal(allVerified.complete,false);
});

test('C real display-name analyzer snapshot retains old findings and validates the whole graph without target I/O', async t => {
 const io=require('node:fs/promises'),os=require('node:os');
 const analyzer=require('../dist/analyzers');
 const {resolveProjectRoot}=require('../dist/infrastructure/paths');
 const {scanSourceInventory}=require('../dist/source/inventory');
 const folder=await io.mkdtemp(path.join(os.tmpdir(),'ip10c-'));
 t.after(()=>io.rm(folder,{recursive:true,force:true}));
 const write=(file,source)=>io.writeFile(path.join(folder,file),source);
 await write('base.ts','export interface User { displayName?: string }; export const base=1;');
 await write('api.ts',"import {base} from './base'; export const api=base;");
 await write('register.vue',"<script setup>import {base} from './base'; const view=base;</script>");
 await write('register.test.ts',"import test from 'node:test'; test('optional name',()=>{});");
 const root=await resolveProjectRoot(folder);
 const scope={include:['**'],exclude:[]};
 const inventory=await scanSourceInventory(root,scope);
 const originalHash=(name)=>inventory.files.find(f=>f.path===name).hash;
 const baseline={schema_version:1,scope:inventory.scope,scope_fingerprint:inventory.scope_fingerprint,project_context:projectContext,
  files:[{path:'base.ts',hash:originalHash('base.ts'),review_levels:['structural']}]};
 const records=[
  record('project'),record('feature'),record('requirement','',{status:'verified',evidence:[
   item('supports',{path:'base.ts',hash:originalHash('base.ts'),kind:'source_review'}),
   item('refutes',{path:'api.ts',hash:originalHash('api.ts'),kind:'test_run',
    inputs:[{path:'base.ts',hash:originalHash('base.ts')}]}),
  ]}),
  record('api'),record('entity','',{properties:[{name:'displayName',type:'text',nullable:true}]}),
  record('database_table','',{columns:[{name:'display_name',type:'text',nullable:true}]}),
  record('database_mapping','',{property:'displayName',column:'display_name'}),
  record('migration'),record('procedure'),
 ];
 let testId;
 function build(analysis,currentRecords){
  testId=analysis.nodes.find(node=>node.kind==='test')?.id;
  assert.ok(testId?.startsWith('TEST:register.test.ts#'));
  const found=analyzer.buildAnalyzedGraph(analysis,currentRecords,{schema_version:1,edges:[
   edge('FEAT-EXAMPLE','SPECIFIED_BY','REQ-EXAMPLE'),edge('FEAT-EXAMPLE','EXPOSED_BY','API-EXAMPLE'),
   edge('API-EXAMPLE','IMPLEMENTED_AT',file('base')),edge('ENT-EXAMPLE','DEFINED_AT',file('base')),
   edge('ENT-EXAMPLE','MAPS_TO','TBL-EXAMPLE'),edge('MAP-EXAMPLE','MAPPING_OF','ENT-EXAMPLE'),
   edge('MAP-EXAMPLE','MAPS_COLUMN_IN','TBL-EXAMPLE'),edge('MIG-EXAMPLE','MODIFIES','TBL-EXAMPLE'),
   edge('PROC-EXAMPLE','WRITES','TBL-EXAMPLE'),edge('REQ-EXAMPLE','TESTED_BY',testId),
  ]});
  return {handle:context.createQueryContext(found.index,projectContext,baseline),...found};
 }
 const analysis=await analyzer.analyzeProjectStructure(root,inventory);
 const old=build(analysis,records);
 const opts={maxDepth:12,maxVerificationAttempts:32};
 const getRequirement=(value)=>value.verification.entries.find(({claim})=>claim.kind==='node' && value.nodes[claim.index].id==='REQ-EXAMPLE').evaluation;
 const first=run(old,file('base'),opts);
 assert.ok(first.nodes.some(n=>n.id===file('api')&&n.classification==='dependency_candidate'));
 assert.ok(first.nodes.some(n=>n.id==='FILE:register.vue'&&n.classification==='dependency_candidate'));
 assert.ok(first.nodes.some(n=>n.id===testId));
 assert.equal(first.databaseIntegrity.status,'valid');
 assert.equal(getRequirement(first).status,'contradicted');
 assert.ok(first.limitations.includes('coverage_incomplete'));
 assert.equal(first.nodes.find(n=>n.id==='REQ-EXAMPLE').lifecycle,'verified');
 await write('base.ts','export interface User { displayName?: string }; export const base=2;');
 await write('api.ts',"import {base} from './base'; export const api=base+1;");
 const updated=await scanSourceInventory(root,scope);
 const newAnalysis=await analyzer.analyzeProjectStructure(root,updated);
 const next=build(newAnalysis,records.map(entry=>entry.record.type==='database_mapping'?
  {...entry,record:{...entry.record,column:'other'}}:entry));
 const fresh=run(next,file('base'),opts,'context');
 assert.deepEqual(fresh.databaseIntegrity,{status:'invalid',diagnosticCount:1});
 const current=getRequirement(fresh);
 assert.equal(current.status,'stale');
 assert.ok(current.evidence.some(x=>x.paths.some(p=>p.reference_index===1&&p.reason==='hash_mismatch')));
 assert.equal(fresh.coverage.metrics.structural.numerator,0);
 assert.deepEqual(run(old,file('base'),opts),first);
 const limited=run(next,file('base'),{...opts,maxNodes:2},'context');
 assert.equal(limited.topologyComplete,false);
 assertContract(limited);

 const monitored=[
  [fs,['readFile','readFileSync','writeFile','writeFileSync','open','openSync','stat','statSync','readdir','readdirSync']],
  [io,['readFile','writeFile','open','stat','readdir']],
  [require('node:child_process'),['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork']],
  [require('node:net'),['connect','createConnection']],[require('node:http'),['request','get']],
  [require('node:https'),['request','get']],[require('node:dns'),['lookup','resolve']],[global,['fetch']],
  [analyzer,['analyzeProjectStructure','buildAnalyzedGraph']],
  [require('../dist/source/coverage'),['calculateSourceCoverage']],[merge,['ownedUnifiedGraph']],[nodes,['ownedInventory']],
 ];
 let calls=0, prepared=0, databaseCalls=0;
 const serializedEvidence=[];
 const undo=[];
 function wrap(module,key,body) {
  const original=module[key];assert.equal(typeof original,'function');
  module[key]=(...args)=>body(original,args);
  undo.push(()=>{module[key]=original;});
 }
 try{
  for(const [module,keys] of monitored)for(const key of keys){
   wrap(module,key,()=>{calls++;throw Error('control '+key);});
   assert.throws(()=>module[key](),/control/);
  }
  const controls=calls;
  wrap(nodes,'prepareOwnedObservations',(fn,args)=>{prepared++;return fn(...args);});
  wrap(require('../dist/infrastructure/yaml'),'serializeYaml',(fn,args)=>{
   serializedEvidence.push(structuredClone(args[0]));
   return fn(...args);
  });
  wrap(database,'summarizeDatabaseIntegrity',(fn,args)=>{databaseCalls++;return fn(...args);});
  assert.deepEqual(run(old,file('base'),opts),first);
  assert.equal(prepared,1);
  // Empty claims still receive verification outcomes, but only nonempty
  // evidence is serialized for admission. Check the exact admitted refs.
  const nonempty=first.verification.entries.filter(({evaluation})=>evaluation.evidence?.length);
  assert.ok(nonempty.length>0 && nonempty.length<first.verification.attempts);
  assert.equal(serializedEvidence.length,nonempty.length);
  assert.deepEqual(serializedEvidence,[records.find(({record})=>record.id==='REQ-EXAMPLE').record.evidence]);
  assert.equal(databaseCalls,1);
  assert.equal(calls,controls);
  console.log('C warmed isolation controls',controls,'observation lookup preparations',prepared,'nonempty YAML evaluations',serializedEvidence.length);
 } finally {undo.reverse().forEach(fn=>fn());}
});

test('C legacy B query and public evaluators match verified archive source outcomes', () => {
 const archive = process.env.IP10_C_ARCHIVE_SOURCE;
 const Module=require('node:module'), ts=require('typescript');
 const fingerprint=require('node:crypto').createHash('sha256');
 function load(relative) {
  const filename=path.join(__dirname,'../dist',relative.replace(/\.ts$/,'-archived.cjs'));
  const module=new Module(filename);
  module.filename=filename;
  const source=fs.readFileSync(path.join(archive,relative),'utf8');
  module._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
  return module.exports;
 }
 const oldB=archive?load('context/topology.ts'):null, oldEvidence=archive?load('evidence/verification.ts'):null;
 const oldDb=archive?load('database/integrity.ts'):null, oldResolution=archive?load('context/resolution.ts'):null;
 const owner=dbFixture();
 const r=record('requirement','',{evidence:[item(),item('refutes',{hash:changed}),item('inconclusive',{path:'missing.ts'})]});
 const scenarios=[owner,fixture({records:[r],edges:[edge('REQ-EXAMPLE','IMPLEMENTED_AT',file('a'))]})];
 const sameError=(fn)=>{try{return fn();}catch(error){return {code:error.code,message:error.message};}};
 let probes=0;
 for (const fixture of scenarios) for (const query of [id('REQ-EXAMPLE'),id('MAP-EXAMPLE'),id(file('a')),{kind:'keyword',text:'fixture'}]){
  const resolved=context.resolveContextTarget(fixture.handle,query);
  if(oldResolution)assert.deepEqual(resolved,oldResolution.resolveContextTarget(fixture.handle,query));
  fingerprint.update(JSON.stringify(resolved)+'\n');
  for(const mode of ['context','impact']) for(const maxDepth of [0,1,3,7]) for(const includeDrafts of [true,false]){
   for(const maxResultBytes of [0,800,1100,1500,2000,3000,6000,1048576]){
    const options={maxDepth,maxResultBytes,includeDrafts};
    const actual=sameError(()=>queryTopology(mode,fixture.handle,query,options,new QueryBudget()));
    if(oldB)assert.deepEqual(actual,sameError(()=>oldB.queryTopology(mode,fixture.handle,query,options,new QueryBudget())));
    fingerprint.update(JSON.stringify(actual)+'\n');
    probes++;
   }
  }
 }
 for(const r0 of [r.record,{...r.record,evidence:[]}, {...r.record,evidence:[item('supports',{details:'"'.repeat(560000)})]}]){
  const actual=sameError(()=>evidence.verifyKnowledgeRecord(r0,owner.inventory));
  if(oldEvidence)assert.deepEqual(actual,sameError(()=>oldEvidence.verifyKnowledgeRecord(r0,owner.inventory)));
  fingerprint.update(JSON.stringify(actual)+'\n');
 }
 for(const owned of [owner,dbFixture({wrong:true}),dbFixture({unrelated:true}),dbFixture({huge:true})]){
  const actual=sameError(()=>database.validateDatabaseIntegrity(owned.merged));
  if(oldDb)assert.deepEqual(actual,sameError(()=>oldDb.validateDatabaseIntegrity(owned.merged)));
  fingerprint.update(JSON.stringify(actual)+'\n');
 }
 assert.equal(probes,1024);
 const digest=fingerprint.digest('hex');
 console.log('C archived baseline B topology differential',probes,digest);
 assert.equal(digest,'0a1a443a24cc3cef737fbfbce7fa81b67d2314a72a9d82288c103241ddfb1a8b');
});

test('C real C result reaches one MiB exactly and omits the one-over verification suffix', () => {
 const project=record('project','',{scope_summary:'漢'.repeat(174000)});
 const f=record('feature','',{description:'é"\\😀'+'字'.repeat(174000),
  evidence:[item('supports',{inputs:Array.from({length:9},()=>({path:'a.ts',hash:H}))})]});
 const runSize=(extra)=>run(fixture({records:[project,{...f,record:{...f.record,description:f.record.description+'x'.repeat(extra)}}]}),
  'FEAT-EXAMPLE',undefined,'context');
 const small=runSize(0);
 assert.equal(small.projectionComplete,true);
 assert.equal(small.verificationOutputComplete,true);
 const gap=1048576-bytes(small);
 assert.ok(gap>=0&&gap<5000);
 const exact=runSize(gap);
 assert.equal(bytes(exact),1048576);
 assert.equal(exact.verificationOutputComplete,true);
 const over=runSize(gap+1);
 assert.equal(over.projectionComplete,true);
 assert.equal(over.verification.remainingReason,'result_bytes');
 assert.equal(over.verificationComplete,true);
 assert.equal(over.verificationOutputComplete,false);
 assertContract(over);
 console.log('C genuine one MiB result',bytes(exact),exact.work,'one over retains',bytes(over),over.work);
});

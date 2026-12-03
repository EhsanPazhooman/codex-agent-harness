const {test} = require('node:test');
const assert = require('node:assert/strict');
const {posix} = require('node:path');
const api = require('../dist/context');
const nodes = require('../dist/graph/nodes');
const graph = require('../dist/graph');
const merge = require('../dist/graph/merge');
const {validateGraphReferences} = require('../dist/graph/validation');
const {QueryBudget, QUERY_WORK_LIMIT} = require('../dist/context/budget');
const {workRefused} = require('../dist/context/selection-work');
const {queryClaims, C_ENVELOPE_WORK} = require('../dist/context/claims');
const resolution = require('../dist/context/resolution');
const scopeApi = require('../dist/infrastructure/scope');
const yaml = require('../dist/infrastructure/yaml');
const {canonicalSourceScope, sourceScopeFingerprint} = require('../dist/source/scope-identity');
const {verifyKnowledgeRecord} = require('../dist/evidence/verification');
const {verifyUnifiedEdge} = require('../dist/graph/verification');
const evidenceBudget = require('../dist/evidence/budget');

const hash = 'sha256:' + '1'.repeat(64);
const otherHash = 'sha256:' + '2'.repeat(64);
const target = {kind: 'id', id: 'FEAT-EXAMPLE'};
const options = {maxVerificationReferences: 1000};
const digestPreparation = hash.length * 48;
const digestComparison = (hash.length + otherHash.length) * 6;
const ref = (path = 'a.ts', digest = hash) => ({path, hash: digest});
const source = (extra = {}) => ({kind: 'source_review', result: 'supports', ...ref(), details: 'digest probe', ...extra});

test('R01 aggregate reference admission is inclusive and leaves counters unchanged on refusal', () => {
 const owner = fixture([source()]);
 let calls = 0;
 const original = evidenceBudget.admitsAggregateReferences;
 try {
  evidenceBudget.admitsAggregateReferences = (...args) => {calls++;return original(...args);};
  assert.equal(api.analyzeImpact(owner.handle,target).verification.references,1);
  assert.equal(calls,1);
 } finally {evidenceBudget.admitsAggregateReferences = original;}
 for (const [current, addition, expected] of [[8999,1000,true],[9000,1000,true],[9001,1000,false],
  [9999,1,true],[10000,0,true],[10000,1,false]]) {
  const counter = {references:current};
  const admitted = original(counter.references,addition,10000);
  assert.equal(admitted,expected);
  assert.equal(counter.references,current);
  if (admitted) counter.references += addition;
  assert.equal(counter.references,expected ? current+addition : current);
 }
});

function fixture(evidence, edges = [], files = ['a.ts']) {
 const scope = canonicalSourceScope({include: ['**'], exclude: []});
 const inventory = {
  schema_version: 1, scope, scope_fingerprint: sourceScopeFingerprint(scope), complete: true, issues: [],
  exclusions: {mandatory: 0, development: 0, configured: 0, not_included: 0, binary: 0, unsafe: 0, linked: 0, nonregular: 0},
  files: files.map(file => typeof file === 'string' ?
   {path: file, language: 'typescript', read_status: 'hashed', hash, size_bytes: 1} :
   {path: file.path, language: 'typescript', read_status: file.status}),
 };
 const record = {schema_version: 1, type: 'feature', id: target.id, title: 'Synthetic fixture',
  description: 'Synthetic test data only.', evidence};
 const node = nodes.buildNodeIndex([{path: 'project-knowledge/features/fixture.yaml', record}], inventory);
 const docs = ['structural_analysis', 'semantic_review'].map(origin => {
  const result = validateGraphReferences({schema_version: 1, edges: edges.filter(e => e.origin === origin)}, origin, node);
  assert.ok(result.ok);
  return result.graph;
 });
 const index = graph.createGraphIndex(node, merge.mergeGraphDocuments(...docs));
 return {record, inventory, node, index, handle: api.createQueryContext(index, {project_id: 'context', branch: 'main'}, null)};
}

function withMethods(spec, run) {
 const restore = [];
 try {
  for (const [module, key, wrapper] of spec) {
   const original = module[key];
   module[key] = function(...args) {return wrapper.call(this, original, args);};
   restore.push(() => {module[key] = original;});
  }
  return run();
 } finally {restore.reverse().forEach(fn => fn());}
}

function legacyProjection({status, warnings, evidence}) {
 return {status, warnings, evidence: evidence.map(({evidence_index, freshness, paths}) => ({
  evidence_index, freshness, paths: paths.map(({reference_index, freshness, reason}) => ({reference_index, freshness, reason})),
 }))};
}

test('R01 reserves the full two-digest comparison before the reference lookup and policy', () => {
 const owner = fixture([source()], [], ['a.ts', {path: 'u.ts', status: 'unreadable'}]);
 const budget = new QueryBudget();
 const prepared = nodes.prepareOwnedObservations(owner.node, budget);
 const charges = [];
 let scopeCalls = 0, globCalls = 0, comparisons = 0;
 withMethods([
  [budget, 'charge', (original, [cost]) => {charges.push(cost);return original.call(budget, cost);}],
  [budget, 'comparison', (original, [left, right]) => {
   comparisons++;
   assert.deepEqual([left,right], [71,71]);
   return original.call(budget,left,right);
  }],
  [scopeApi, 'sourceDecision', (original, args) => {scopeCalls++;return original(...args);}],
  [posix, 'matchesGlob', (original, args) => {globCalls++;return original(...args);}],
 ], () => {
  const initial = budget.work;
  prepared.reserveReference('a.ts', hash);
  assert.deepEqual(charges, [192,1216,32,48,64,852]);
  assert.equal(budget.work - initial, 2404);
  assert.equal(scopeCalls, 0);
  assert.equal(globCalls, 0);
  assert.equal(prepared.lookup('a.ts',hash,0).reason, 'hash_match');
  for (const [path, digest, reason] of [['a.ts',otherHash,'hash_mismatch'],['u.ts',hash,'unreadable'],
   ['x.ts',hash,'not_observed'],['.git/withheld.ts',hash,'outside_scope'],['a.ts',hash,'hash_match']]) {
   prepared.reserveReference(path,digest);
   assert.equal(prepared.lookup(path,digest,0).reason,reason);
  }
  assert.deepEqual([scopeCalls,globCalls,comparisons], [6,5,6]);
  for (const available of [1978,2403,2404]) {
   const bounded = new QueryBudget();
   const lookup = nodes.prepareOwnedObservations(owner.node,bounded);
   assert.ok(bounded.charge(QUERY_WORK_LIMIT-bounded.work-available));
   const operation = () => {
    lookup.reserveReference('a.ts',hash);
    return lookup.lookup('a.ts',hash,0);
   };
   if (available < 2404) {
    assert.throws(operation,error=>error===workRefused);
    assert.deepEqual([scopeCalls,globCalls], [6,5]);
   } else {
    assert.equal(operation().freshness,'fresh');
    assert.equal(bounded.work,QUERY_WORK_LIMIT);
    assert.deepEqual([scopeCalls,globCalls], [7,6]);
   }
  }
 });
 console.log('R01 reference work',1978,'->',2404,'comparison',426,'->',digestComparison);
});

test('R01 charges each primary and input digest on real retained records and merged edges', () => {
 const evidence = [source({inputs:[ref(),ref('a.ts',otherHash),ref('u.ts'),ref('missing.ts'),ref('.git/withheld.ts')]}),source({details:'fresh'})];
 const shared = source({details:'shared',inputs:[ref(),ref()]});
 const tuple = {from:target.id,relation:'IMPLEMENTED_AT',to:'FILE:a.ts'};
 const owner = fixture(evidence, [
  {...tuple,origin:'structural_analysis',evidence:[shared,source({details:'structural'})]},
  {...tuple,origin:'semantic_review',evidence:[shared,source({details:'refute',result:'refutes',inputs:[ref()]})]},
 ], ['a.ts',{path:'u.ts',status:'unreadable'}]);
 const expected = [verifyKnowledgeRecord(owner.record,owner.inventory),verifyUnifiedEdge(owner.index,tuple.from,tuple.relation,tuple.to)];
 const expectedReferences = [7,6];
 let segment = 0, prepared = 0, pendingCosts = 0, scopeCalls = 0, pendingScans = 0, pendingComparisons = 0;
 const actual = withMethods([
  [QueryBudget.prototype,'charge',function(original,[cost]) {
   if (cost === digestPreparation) pendingCosts++;
   return original.call(this,cost);
  }],
  [QueryBudget.prototype,'comparison',function(original,[left,right]) {
   if (left === 71 && right === 71) pendingComparisons++;
   return original.call(this,left,right);
  }],
  [Buffer,'byteLength',(original,args) => {
   if (args[0] === hash || args[0] === otherHash) {
    assert.equal(pendingCosts,expectedReferences[segment]);
    assert.equal(pendingComparisons,expectedReferences[segment]);
    pendingScans++;
   }
   return original(...args);
  }],
  [nodes,'prepareOwnedObservations',(original,args) => {prepared++;return original(...args);}],
  [scopeApi,'sourceDecision',(original,args) => {
   scopeCalls++;
   assert.equal(pendingScans,2*expectedReferences[segment]);
   if (scopeCalls === expectedReferences.slice(0,segment+1).reduce((a,b)=>a+b,0)) {
    segment++;
    pendingCosts=0;pendingComparisons=0;pendingScans=0;
   }
   return original(...args);
  }],
 ], () => api.analyzeImpact(owner.handle,target));
 assert.deepEqual([segment,prepared,scopeCalls], [2,1,13]);
 assert.equal(actual.verification.references,13);
 const [record,merged] = actual.verification.entries.map(item=>item.evaluation);
 assert.deepEqual(legacyProjection(record),expected[0]);
 assert.deepEqual(legacyProjection(merged),expected[1].verification);
 assert.deepEqual(merged.evidence.map(({evidence_index,origins})=>({evidence_index,origins})),expected[1].evidenceOrigins);
 assert.deepEqual(record.evidence[0].paths.at(-1),{reference_index:5,freshness:'unknown',reason:'outside_scope'});
 assert.ok(!JSON.stringify(actual).includes('withheld.ts'));
 assert.equal(actual.verificationOutputComplete,true);
});

test('R01 exact query work and one-short refusal cover both repeated scans and final publication', () => {
 const owner = fixture([source({inputs:Array.from({length:999},()=>ref())})]);
 const baseline = api.analyzeImpact(owner.handle,target,options);
 let sharedBudget, beforeLastDigest, firstScanAt, firstCharge, scans=0, policyCalls=0, digestCharges=0;
 const trace = new QueryBudget();
 withMethods([
  [QueryBudget.prototype,'charge',function(original,[cost]) {
   assert.equal(this,trace);
   firstCharge ??= cost;
   if (cost === digestPreparation) {digestCharges++;beforeLastDigest=this.work;}
   return original.call(this,cost);
  }],
  [resolution,'resolveWithBudget',(original,args)=>{sharedBudget=args[2];return original(...args);}],
  [nodes,'prepareOwnedObservations',(original,args)=>{assert.equal(args[1],trace);return original(...args);}],
  [Buffer,'byteLength',(original,args)=>{
   if (args[0]===hash) {firstScanAt ??= trace.work;assert.equal(digestCharges,1000);scans++;}
   return original(...args);
  }],
  [scopeApi,'sourceDecision',(original,args)=>{policyCalls++;return original(...args);}],
 ],()=>{
  assert.deepEqual(queryClaims('impact',owner.handle,target,options,trace),baseline);
 });
 assert.equal(sharedBudget,trace);
 assert.equal(firstCharge,C_ENVELOPE_WORK);
 assert.deepEqual([digestCharges,scans,policyCalls],[1000,2000,1000]);
 assert.equal(baseline.verification.entries[0].evaluation.status,'verified');
 for (const [allowance, expectedScans, expectedCalls, expectedAttempts] of [
  [baseline.work,2000,1000,1],[baseline.work-1,2000,1000,1],
  [firstScanAt-1,0,0,0],[beforeLastDigest+digestPreparation-1,0,0,0],
 ]) {
  const prepaid=new QueryBudget();
  assert.ok(prepaid.charge(QUERY_WORK_LIMIT-allowance));
  scans=0;policyCalls=0;
  const result=withMethods([
   [Buffer,'byteLength',(original,args)=>{if(args[0]===hash)scans++;return original(...args);}],
   [scopeApi,'sourceDecision',(original,args)=>{policyCalls++;return original(...args);}],
  ],()=>queryClaims('impact',owner.handle,target,options,prepaid));
  assert.deepEqual([scans,policyCalls,result.verification.attempts],[expectedScans,expectedCalls,expectedAttempts]);
  assert.equal(result.verification.references,1000*expectedAttempts);
  assert.equal(result.verification.evaluated,expectedAttempts);
  assert.deepEqual(result.nodes,baseline.nodes);
  assert.equal(result.complete,false);
  assert.equal(result.observationAdequacy,'unknown');
  if(allowance===baseline.work) {
   assert.equal(result.work,QUERY_WORK_LIMIT);
   assert.deepEqual(result.verification,baseline.verification);
   assert.equal(result.verificationOutputComplete,true);
  } else {
   assert.equal(result.verification.remainingReason,'work_limit');
   assert.equal(result.verification.entries.length,0);
   assert.equal(result.verificationComplete,expectedAttempts===1);
   assert.equal(result.verificationOutputComplete,false);
   assert.ok(result.work<=QUERY_WORK_LIMIT);
  }
 }
 console.log('R01 matching workload',baseline.work,'digest scans',2000,'last digest starts',beforeLastDigest,'first scan work',firstScanAt);
});

test('R01 warmed lookup evaluates real references once without prohibited work', () => {
 const owner = fixture([source({inputs:[ref(),ref(),ref('a.ts',otherHash)]})]);
 let blocked=0, decisions=0, lookups=0, serializations=0;
 const monitored=[
  [require('node:fs'),['readFile','readFileSync','stat','statSync','open','openSync','writeFile','writeFileSync']],
  [require('node:fs/promises'),['readFile','writeFile','stat','open']],
  [require('node:child_process'),['spawn','spawnSync','exec','execSync']],
  [require('node:net'),['connect','createConnection']],[global,['fetch']],
  [require('../dist/analyzers'),['analyzeProjectStructure','buildAnalyzedGraph']],
  [require('../dist/source/coverage'),['calculateSourceCoverage']],[merge,['ownedUnifiedGraph']],
  [nodes,['ownedInventory']],
 ];
 // The result may use one detached scalar-only coverage clone. Monitor only
 // bulk shapes rather than blocking that established A behavior.
 const block=monitored.flatMap(([module,keys])=>keys.map(key=>[module,key,()=>{blocked++;throw Error('control '+key);}]));
 withMethods([
  ...block,
  [global,'structuredClone',(original,args)=>{
   const [input]=args;
   if (Array.isArray(input) || input?.files || input?.record || input?.edges || input?.evidence) {
    blocked++;
    throw Error('control bulk clone');
   }
   return original(...args);
  }],
  [nodes,'prepareOwnedObservations',(original,args)=>{lookups++;return original(...args);}],
  [scopeApi,'sourceDecision',(original,args)=>{decisions++;return original(...args);}],
  [yaml,'serializeYaml',(original,args)=>{serializations++;return original(...args);}],
 ],()=>{
  for(const [module,key] of block)assert.throws(()=>module[key](),/control/);
  assert.throws(()=>structuredClone({evidence:[]}),/control bulk clone/);
  assert.equal(blocked,block.length+1);
  const actual=api.analyzeImpact(owner.handle,target);
  assert.equal(actual.verification.entries[0].evaluation.status,'stale');
  assert.equal(actual.verification.references,4);
  assert.deepEqual([lookups,decisions,serializations,blocked],[1,4,1,block.length+1]);
  console.log('R01 warmed reference and isolation controls',decisions,blocked);
 });
});

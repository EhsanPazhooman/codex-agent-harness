'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const yamlLibrary = require('yaml');
const yaml = require('../dist/infrastructure/yaml');
const {resolveEffectivePolicy, resolveLaboratoryPolicy, resourceRegistry, ResourceLimitError} = require('../dist/resources/policy');
const {OperationBudget} = require('../dist/resources/budget');
const {validateConfig} = require('../dist/config/validation');
const {canonicalSourceScope, sourceScopeFingerprint} = require('../dist/source/scope-identity');
const {validateSourceInventoryForPersistence, parseSourceInventoryArtifact} = require('../dist/source/state-validation');
const {validateSourceSnapshotForPersistence, parseSourceSnapshotArtifact} = require('../dist/source/snapshot');
const {createKnowledgeIndex} = require('../dist/knowledge/index');
const {buildNodeIndex} = require('../dist/graph/nodes');
const {validateGraphReferences, graphResourceDiagnostic} = require('../dist/graph/validation');
const {parseGraphArtifact, validateKnowledgeYaml} = require('../dist/validation/validator');
const {TransactionBudget, decodeYaml} = require('../dist/sync/transaction-fs');

const lab = (overrides = {}, profile = 'Standard') => resolveLaboratoryPolicy({version:1,profile,overrides});
const budget = overrides => new OperationBudget('storage.experiment', lab(overrides));
const codec = (artifact, overrides) => ({artifact, budget:budget(overrides)});
const plain = value => JSON.parse(JSON.stringify(value));
const contentHash = 'sha256:' + 'c'.repeat(64);
const scope = canonicalSourceScope({include:['src/**'],exclude:[]});
const inventory = count => ({
  schema_version:1, complete:true, scope, scope_fingerprint:sourceScopeFingerprint(scope),
  files:Array.from({length:count}, (_, index) => ({
    path:`src/f${String(index).padStart(4,'0')}.ts`, hash:contentHash, size_bytes:4,
    language:'typescript', read_status:'hashed',
  })),
  exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0},
  issues:[],
});
const record = id => ({
  id:'REQ-' + id, schema_version:1, type:'requirement', status:'draft', title:'Résumé آزمایش',
  description:'Quoted "phrase" and escaped newline\nSecond line.',
  acceptance_criteria:['explicit'], evidence:[],
});

test('effective settings are immutable, deterministic and separate from project configuration', () => {
  const legacy = resolveEffectivePolicy();
  assert.equal(legacy.profile,'Legacy');
  assert.equal(resolveEffectivePolicy({profile:'Large'}),legacy);
  assert.equal(legacy.limits['storage.inventory.structured_nodes'],10000);
  assert.equal(legacy.limits['storage.source_file.bytes'],1048576);
  assert.throws(() => { legacy.limits['storage.inventory.structured_nodes']=20000; }, TypeError);
  assert.throws(() => { resourceRegistry['storage.inventory.bytes'].consumers.push('extra'); }, TypeError);
  for (const definition of Object.values(resourceRegistry)) {
    assert.ok(definition.consumers.length);
    assert.ok(definition.dependencies.every(id => Object.hasOwn(resourceRegistry,id)));
  }
  const fields = {'storage.inventory.structured_nodes':11000,'storage.inventory.bytes':2000000};
  const reordered = Object.fromEntries(Object.entries(fields).reverse());
  assert.equal(lab(fields).identity,lab(reordered).identity);
  assert.notEqual(lab(fields,'Large').identity,lab(fields).identity);
  assert.notEqual(lab({...fields,'storage.inventory.bytes':2000001}).identity,lab(fields).identity);
  assert.equal(lab().limits['storage.inventory.structured_nodes'],10000);
  assert.throws(() => validateConfig({schema_version:1,source:{include:['**']},resources:{profile:'Large'}}), {code:'INVALID_CONFIG'});
  assert.throws(() => new OperationBudget('artifact.parse',{...legacy}), {code:'INVALID_RESOURCE_POLICY'});
  for (const request of [{version:1,profile:'Legacy',overrides:{}},{version:1,profile:'unknown',overrides:{}},
    {version:2,profile:'Standard',overrides:{}},{version:1,profile:'Large'}, {version:1,profile:'Large',overrides:{},root:'unsafe'}]) {
    assert.throws(() => resolveLaboratoryPolicy(request), {code:'INVALID_RESOURCE_POLICY'});
  }
  let invoked = false;
  const getter = {get overrides() { invoked=true; }, version:1, profile:'Large'};
  assert.throws(() => resolveLaboratoryPolicy(getter), {code:'INVALID_RESOURCE_POLICY'});
  assert.equal(invoked,false);
  for (const value of [-1,0,1.2,Infinity,NaN,Number.MAX_SAFE_INTEGER+1,'5000']) {
    assert.throws(() => lab({'storage.inventory.bytes':value}), {code:'INVALID_RESOURCE_POLICY'});
  }
  for (const override of [{'storage.inventory.bytes':33*1048576}, {'storage.source_file.bytes':1048577},
    {'storage.inventory.depth':65}, {'storage.unrecognized.bytes':1048577},
    {'retained.codec_input_bytes':100},{'storage.inventory.parser_nodes':150001},
    {'storage.inventory.structured_nodes':20,'storage.inventory.entries':21}]) {
    assert.throws(() => lab(override), {code:'INVALID_RESOURCE_POLICY'});
  }
});

test('child and sibling work shares a checked cumulative ledger; reservations release once', () => {
  const owner = budget({'knowledge.records':2,'retained.codec_emission_bytes':32});
  const first = owner.child('knowledge.index');
  const second = owner.child('artifact.validate');
  first.charge('knowledge.records',1,'KNOWLEDGE_LIMIT','Limit.');
  second.charge('knowledge.records',1,'KNOWLEDGE_LIMIT','Limit.');
  for (const session of [owner,first,second]) {
    assert.throws(() => session.charge('knowledge.records',1,'KNOWLEDGE_LIMIT','Limit.'), error => {
      assert.equal(error.resource.operation,session.operation);
      assert.equal(error.resource.id,'knowledge.records');
      assert.equal(error.resource.limit,2);
      assert.equal(error.resource.observed,3);
      assert.equal(error.resource.accuracy,'exact');
      assert.equal(error.resource.mutationState,'none');
      assert.deepEqual(error.toDiagnostic(), {code:'KNOWLEDGE_LIMIT',message:'Limit.'});
      return true;
    });
  }
  assert.deepEqual(owner.usage('knowledge.records'),{used:2,peak:2});
  const release = first.reserve('retained.codec_emission_bytes',24,'YAML_LIMIT','Limit.');
  const releaseOther = second.reserve('retained.codec_emission_bytes',8,'YAML_LIMIT','Limit.');
  assert.throws(() => second.reserve('retained.codec_emission_bytes',1,'YAML_LIMIT','Limit.'), {code:'YAML_LIMIT'});
  release();
  release();
  releaseOther();
  assert.deepEqual(owner.usage('retained.codec_emission_bytes'),{used:0,peak:32});
  assert.throws(() => owner.charge('knowledge.records',-1,'X','X'),{code:'INVALID_LIMIT'});
  assert.throws(() => owner.charge('knowledge.records',Number.MAX_SAFE_INTEGER+1,'X','X'),{code:'INVALID_LIMIT'});
  const large = new OperationBudget('artifact.validate');
  large.charge('work.codec_bytes',large.limit('work.codec_bytes'),'YAML_LIMIT','Limit.');
  assert.throws(() => large.charge('work.codec_bytes',2,'YAML_LIMIT','Limit.'), error =>
    error.resource.accuracy === 'lower_bound' && error.resource.observed === Number.MAX_SAFE_INTEGER);
  const transaction = new TransactionBudget();
  transaction.read(256 * 1048576);
  assert.throws(() => transaction.read(1), error => error.code === 'SYNC_LIMIT' &&
    error.resource.id === 'work.transaction_read_bytes' && error.resource.mutationState === 'unknown');
});

test('legacy inventory boundary retains its code and lab inventory/snapshot share matching readers', () => {
  assert.equal(validateSourceInventoryForPersistence(inventory(905)).files.length,905);
  assert.throws(() => validateSourceInventoryForPersistence(inventory(906)), error => {
    assert.ok(error instanceof ResourceLimitError);
    assert.equal(error.code,'NOT_PERSISTABLE');
    assert.equal(error.resource.id,'storage.inventory.structured_nodes');
    assert.equal(error.resource.limit,10000);
    assert.ok(error.resource.observed >= 10001);
    assert.equal(error.resource.accuracy,'lower_bound');
    return true;
  });
  const settings = {'storage.inventory.structured_nodes':12000, 'storage.snapshot.structured_nodes':12000};
  const owner = budget(settings);
  const source = inventory(1000);
  const approved = validateSourceInventoryForPersistence(source,owner);
  const text = yaml.serializeYaml(approved,{artifact:'inventory',budget:owner.child('artifact.serialize')});
  source.files[0].path='outside/not-owned.ts';
  const parsedInventory = parseSourceInventoryArtifact(text,owner.child('artifact.parse'));
  assert.equal(parsedInventory.files[0].path,'src/f0000.ts');
  assert.equal(yaml.serializeYaml(parsedInventory,{artifact:'inventory',budget:owner.child('artifact.serialize')}),text);
  assert.throws(() => parseSourceInventoryArtifact(text), {code:'YAML_LIMIT'});
  const snapshot = {schema_version:1, scope, scope_fingerprint:sourceScopeFingerprint(scope),
    project_context:{project_id:'project',branch:'main'},
    files:approved.files.map(({path,hash}) => ({path,hash,review_levels:['dependency','semantic','structural','traceability']}))};
  const accepted = validateSourceSnapshotForPersistence(snapshot,owner);
  const snapshotText = yaml.serializeYaml(accepted,{artifact:'snapshot',budget:owner.child('artifact.serialize')});
  const parsedSnapshot = parseSourceSnapshotArtifact(snapshotText,owner.child('artifact.parse'));
  assert.deepEqual(plain(parsedSnapshot),plain(snapshot));
  assert.equal(yaml.serializeYaml(parsedSnapshot,{artifact:'snapshot',budget:owner.child('artifact.serialize')}),snapshotText);
  assert.throws(() => validateSourceInventoryForPersistence({...inventory(2), files:['wrong']},owner), error =>
    error.code === 'INVALID_CONTRACT' && !error.resource);
  let read = false;
  const value = {get content() {read=true;}};
  assert.throws(() => yaml.serializePublishedYaml(value,'inventory',owner), {code:'NOT_PERSISTABLE'});
  assert.equal(read,false);
  const legacySource = inventory(2);
  const legacyText = yaml.serializePublishedYaml(legacySource,'inventory');
  const expected = yamlLibrary.stringify(yaml.canonicalJson(legacySource),{
    lineWidth:0,indent:2,defaultStringType:'QUOTE_DOUBLE',defaultKeyType:'QUOTE_DOUBLE'
  });
  assert.equal(legacyText,expected);
  assert.deepEqual(decodeYaml(Buffer.from(legacyText),'inventory'),yaml.canonicalJson(legacySource));
});

test('codec refuses unsafe input before composer and independently accounts exact wire limits', () => {
  const capacity = codec('inventory',{'storage.inventory.bytes':6});
  assert.equal(yaml.serializeYaml('fó',capacity).length,5);
  assert.equal(yaml.parseYaml('"fó"\n',capacity),'fó');
  assert.throws(() => yaml.parseYaml('"foó"\n',capacity), error =>
    error.resource.id === 'storage.inventory.bytes' && error.resource.observed === 7 && error.resource.accuracy === 'exact');
  const confined = codec('inventory',{'storage.inventory.parser_nodes':9});
  const original = yamlLibrary.parseAllDocuments;
  let calls = 0;
  yamlLibrary.parseAllDocuments = (...args) => { calls++; return original(...args); };
  try {
    assert.equal(yaml.parseYaml('- true\n'.repeat(8),confined).length,8);
    assert.throws(() => yaml.parseYaml('- true\n'.repeat(9),confined), error =>
      error.resource.id === 'storage.inventory.parser_nodes' && error.resource.observed === 10);
    assert.throws(() => yaml.serializeYaml(Array(9).fill(true),confined), {code:'YAML_LIMIT'});
    for (const text of ['"a": &a []\n','"a": *a\n','"a": !!str x\n',
      '---\n"a": 1\n---\n"b": 2\n','- '.repeat(65)+'null\n']) {
      assert.throws(() => yaml.parseYaml(text,confined));
    }
    assert.equal(calls,1);
    assert.throws(() => yaml.parseYaml('"x": 1\n"\\x78": 2\n',confined),{code:'DUPLICATE_YAML_KEY'});
    assert.throws(() => yaml.parseYaml('"__proto__": []\n',confined),{code:'INVALID_YAML'});
  } finally { yamlLibrary.parseAllDocuments=original; }
  const cycle = {}; cycle.value=cycle;
  assert.throws(() => yaml.serializeYaml(cycle,confined),{code:'INVALID_YAML'});
  const proxy = new Proxy({}, {ownKeys() {assert.fail('proxy trap called');}});
  assert.throws(() => yaml.canonicalJson(proxy,confined),{code:'INVALID_YAML'});
  const heavy = ('a\n \u0000').repeat(400);
  let emitted = 0;
  const stringify = yamlLibrary.stringify;
  yamlLibrary.stringify = (...args) => {emitted++;return stringify(...args);};
  try {
    assert.throws(() => yaml.serializeYaml({text:heavy},codec('inventory',{'retained.codec_emission_bytes':128})),
      error => error.resource.id === 'retained.codec_emission_bytes');
    assert.equal(emitted,0);
  } finally { yamlLibrary.stringify=stringify; }
});

test('Knowledge ownership is detached and graph diagnostics retain provenance and artifact identity', () => {
  const entries = Array.from({length:2}, (_, index) => ({
    path:`project-knowledge/requirements/${index}.yaml`, record:record(index),
  }));
  const owner = budget({'knowledge.records':2});
  const index = createKnowledgeIndex(entries,owner);
  entries[0].record.description='changed';
  index.get('REQ-0').record.description='changed again';
  assert.match(index.get('REQ-0').record.description,/Quoted/);
  assert.throws(() => createKnowledgeIndex(entries,owner.child('knowledge.index')), {code:'KNOWLEDGE_LIMIT'});
  const recordText = yaml.serializeYaml(index.get('REQ-0').record,codec('knowledge_record'));
  assert.equal(validateKnowledgeYaml(recordText,owner).id,'REQ-0');
  const nodes = buildNodeIndex([],inventory(2));
  const edge = {from:'FILE:src/f0000.ts',to:'FILE:src/f0001.ts',relation:'IMPORTS',
    origin:'structural_analysis',evidence:[]};
  const graph = {schema_version:1,edges:[edge]};
  const graphText = yaml.serializeYaml(graph,codec('structural_graph'));
  assert.deepEqual(plain(parseGraphArtifact(graphText,'structural_analysis',owner)),graph);
  const failed = validateGraphReferences(graph,'structural_analysis',nodes,budget({'storage.structural_graph.structured_nodes':9}));
  assert.deepEqual(failed,{ok:false,diagnostics:[{code:'GRAPH_LIMIT'}]});
  assert.equal(graphResourceDiagnostic(failed).id,'storage.structural_graph.structured_nodes');
  const valid = validateGraphReferences(graph,'structural_analysis',nodes);
  assert.equal(valid.ok,true);
  valid.graph.document().edges[0].origin='semantic_review';
  assert.equal(valid.graph.document().edges[0].origin,'structural_analysis');
});

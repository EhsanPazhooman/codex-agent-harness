'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const library = require('yaml');
const yaml = require('../dist/infrastructure/yaml');
const {parseCanonicalBatches} = require('../dist/infrastructure/yaml-batches');
const {resolveEffectivePolicy,resolveLaboratoryPolicy,resolveSupervisedComposerPolicy,resourceRegistry} = require('../dist/resources/policy');
const {OperationBudget} = require('../dist/resources/budget');
const {validateGraphReferences} = require('../dist/graph/validation');
const {buildNodeIndex} = require('../dist/graph/nodes');
const {validateSourceInventory} = require('../dist/source/state-validation');
const {canonicalSourceScope,sourceScopeFingerprint} = require('../dist/source/scope-identity');
const plain = x => JSON.parse(JSON.stringify(x));
const hash='sha256:' + 'a'.repeat(64);
const scope=canonicalSourceScope({include:['src/**'],exclude:[]});
const settings = overrides => ({version:1,profile:'Large',overrides});
const codec = (artifact, overrides={}, supervised=false) => ({artifact,budget:new OperationBudget('storage.experiment',
  (supervised ? resolveSupervisedComposerPolicy : resolveLaboratoryPolicy)(settings(overrides)))});
const emit = value => library.stringify(yaml.canonicalJson(value),{
  lineWidth:0,indent:2,defaultStringType:'QUOTE_DOUBLE',defaultKeyType:'QUOTE_DOUBLE'
});
const row = index => ({hash,language:'typescript',path:`src/مورد-${String(index).padStart(4,'0')}.ts`,read_status:'hashed',size_bytes:23});
const inventory = n => ({schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),complete:true,
  files:Array.from({length:n},(_,i)=>row(i)),issues:[],
  exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0}});

test('batch and supervised policies share structure protections and retain the Legacy publication gate', () => {
  const overrides={'storage.inventory.parser_nodes':3700};
  const value=inventory(650);
  const text=emit(value);
  const batched=codec('inventory',overrides);
  assert.throws(()=>yaml.parseYaml(text,batched),error=>error.resource.id==='storage.inventory.parser_nodes');
  const decoded=parseCanonicalBatches(text,batched);
  assert.deepEqual(plain(validateSourceInventory(decoded,batched.budget)),value);
  assert.equal(emit(decoded),text);
  const a=codec('inventory',{},true);
  assert.equal(yaml.serializeYaml(yaml.parseYaml(text,a),a),text);
  assert.equal(resolveEffectivePolicy().limits['storage.inventory.parser_nodes'],10000);
  assert.equal(codec('inventory',overrides,true).budget.limit('storage.inventory.parser_nodes'),3700);
  const larger=codec('inventory',{'storage.inventory.structured_nodes':1600000},true);
  assert.equal(larger.budget.limit('storage.inventory.parser_nodes'),resourceRegistry['storage.inventory.parser_nodes'].ceiling);
  for (const session of [batched,a]) assert.throws(()=>yaml.serializePublishedYaml(value,'inventory',session.budget),{code:'NOT_PERSISTABLE'});
  const original=decoded.files[0].path;
  const clone=validateSourceInventory(decoded,batched.budget);
  clone.files[0].path='src/change.ts';
  assert.equal(decoded.files[0].path,original);
  assert.equal(batched.budget.usage('retained.codec_input_bytes').used,0);
});

test('malformed tails, truncation, duplicate equivalent keys and unsafe YAML fail closed', () => {
  const text=emit(inventory(510));
  const bad=[
    [text+'"files": []\n','DUPLICATE_YAML_KEY'],
    [text+'"\\x66iles": []\n','DUPLICATE_YAML_KEY'],
    [text.substring(0,text.length-2),'INVALID_YAML'],
    [text+'"later": "unterminated\n','INVALID_YAML'],
    [text.replace('  - "hash":','  - "__proto__":'),'INVALID_YAML'],
    [text.replace('  - "hash":','  - "hash": &ref'),'INVALID_YAML'],
    [text.replace('  - "hash":','  - "hash": *ref'),'INVALID_YAML'],
    [text.replace('  - "hash":','  - "hash": !!str'),'INVALID_YAML'],
  ];
  for (const [invalid,code] of bad) assert.throws(()=>parseCanonicalBatches(invalid,codec('inventory')),{code});
  const limited=codec('inventory',{'storage.inventory.entries':509});
  assert.throws(()=>parseCanonicalBatches(text,limited),error=>error.resource.id==='storage.inventory.entries');
  const multipleWide='- null\n'.repeat(510);
  assert.throws(()=>parseCanonicalBatches(multipleWide,codec('evidence',{'storage.evidence.entries':509})),
    error=>error.resource.id==='storage.evidence.entries');
  const oversizedScalar='"'+ 'é'.repeat(524289) +'"\n';
  assert.throws(()=>yaml.parseYaml(oversizedScalar,codec('inventory',{'storage.inventory.bytes':2*1024*1024})),
    error=>error.resource.id==='storage.inventory.scalar_bytes' && error.resource.observed===1048578);
  const changes=inventory(520);
  changes.files.at(-1).language='csharp';
  const session=codec('inventory');
  let validated;
  assert.throws(()=>{validated=validateSourceInventory(parseCanonicalBatches(emit(changes),session),session.budget);},
    {code:'INVALID_CONTRACT'});
  assert.equal(validated,undefined);
  assert.equal(session.budget.usage('retained.codec_input_bytes').used,0);
  assert.deepEqual(plain(yaml.parseYaml("# old style\n'a': [1, 2]\n")),{a:[1,2]});
  assert.throws(()=>yaml.parseYaml('"a": 1\n"\\x61": 2\n'),{code:'DUPLICATE_YAML_KEY'});
});

test('multiline scalars and evidence provenance survive exact batch boundaries', () => {
  const evidence=Array.from({length:530},(_,i)=>({kind:'source_review',path:row(i).path,hash,result:'supports',
    details:'علامت 英文 "quotes"\\ '.repeat(6)+'\n   a YAML-looking - "edge": value\r\n'+ '🦊 données'.repeat(20)}));
  const text=emit(evidence);
  const actual=parseCanonicalBatches(text,codec('evidence'));
  assert.equal(emit(actual),text);
  assert.deepEqual(plain(actual),evidence);
  const nodes=buildNodeIndex([],inventory(2));
  const graph={schema_version:1,edges:[{from:'FILE:'+row(0).path,to:'FILE:'+row(1).path,relation:'IMPORTS',
    origin:'structural_analysis',evidence:[evidence[0]]}]};
  const decoded=parseCanonicalBatches(emit(graph),codec('structural_graph'));
  const good=validateGraphReferences(decoded,'structural_analysis',nodes);
  assert.equal(good.ok,true);
  assert.equal(good.graph.document().edges[0].evidence[0].hash,hash);
  decoded.edges[0].to='FILE:src/missing.ts';
  const bad=validateGraphReferences(decoded,'structural_analysis',nodes);
  assert.deepEqual(bad,{ok:false,diagnostics:[{code:'UNAVAILABLE_SOURCE'}]});
});

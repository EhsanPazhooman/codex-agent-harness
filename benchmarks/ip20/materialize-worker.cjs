'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const v8 = require('node:v8');
const [checkout, dir, artifact, countText, approach, ...inputs] = process.argv.slice(2);
const load = name => require(path.join(checkout,'dist',name));
const yaml = load('infrastructure/yaml');
const {parseCanonicalBatches} = load('infrastructure/yaml-batches');
const policy = load('resources/policy');
const {OperationBudget} = load('resources/budget');
const {validateSourceInventory} = load('source/state-validation');
const {validateSourceSnapshot} = load('source/snapshot');
const {validateGraphDocument, validateKnowledgeRecord} = load('validation/validator');
const {schemaRegistry} = load('validation/registry');
const {parseIdentity, makeIdentity} = load('contracts/identities');
const count = Number(countText);
const units = 1024 * 1024;
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const overrides = {};
if (artifact !== 'knowledge_record') {
  for (const [name,val] of Object.entries({bytes:32*units,structured_nodes:1250000,entries:110000,parser_tokens:8000000})) {
    overrides['storage.'+artifact+'.'+name] = val;
  }
}
const request = {version:1,profile:count>=50000?'Large':'Standard',overrides};
const effective = approach === 'A' ? policy.resolveSupervisedComposerPolicy(request) : policy.resolveLaboratoryPolicy(request);
const budget = new OperationBudget('storage.experiment', effective);
const codec = {artifact,budget};
const result = {approach,artifact,count,policy_identity:effective.identity,limits:overrides,stages:[],images:[]};
const progress = path.join(dir,'progress.json');
const release = [];
function stage(name, work) {
  const start = performance.now();
  try { return work(); }
  finally {
    const spaces = v8.getHeapSpaceStatistics();
    result.stages.push({name,ms:performance.now()-start,memory:process.memoryUsage(),
      old_space_used:spaces.find(s=>s.space_name==='old_space')?.space_used_size,
      large_object_space_used:spaces.find(s=>s.space_name==='large_object_space')?.space_used_size,
      peak_rss_bytes:process.resourceUsage().maxRSS*1024});
    fs.writeFileSync(progress,JSON.stringify(result));
  }
}
function checkData(value) {
  if (artifact === 'inventory') return validateSourceInventory(value,budget.child('artifact.validate'));
  if (artifact === 'snapshot') return validateSourceSnapshot(value,budget.child('artifact.validate'));
  if (artifact === 'knowledge_record') return validateKnowledgeRecord(value,budget.child('artifact.validate'));
  if (artifact === 'knowledge_index') {
    // Derived caches currently have no standalone schema. Compare the complete reviewed fixture projection.
    const shape = value?.schema_version === 1 && value.kind === 'derived_knowledge_index' &&
      value.basis === 'stored_model' && /^sha256:[a-f0-9]{64}$/.test(value.input_fingerprint) &&
      value.records?.length === count && value.records.every((item,i) => item.id === `REQ-WORK-${i}` &&
        item.type === 'requirement' && item.path === `project-knowledge/requirements/request-${i}.yaml`);
    if (!shape) throw Object.assign(new Error('Invalid fixture index.'),{code:'INVALID_CONTRACT'});
    return value;
  }
  if (artifact === 'evidence') {
    for (const item of value) if (!schemaRegistry().validateSchemaOnly('evidence',item,codec)) {
      throw Object.assign(new Error('Invalid evidence descriptor.'),{code:'INVALID_CONTRACT'});
    }
    return value;
  }
  const origin = artifact === 'structural_graph' ? 'structural_analysis' : 'semantic_review';
  return validateGraphDocument(value,origin,budget.child('artifact.validate'));
}
function checkEdges(graph) {
  // The benchmark catalog describes the expected complete synthetic fixture.
  // Production node-index admission remains separately gated.
  const expectedFiles = new Set(Array.from({length:50001},(_,index) => {
    const suffix=['ts','vue','cs','sql','txt'][index%5];
    return makeIdentity('source_file',`src/module-${String(Math.floor(index/100)).padStart(4,'0')}/domain-service/shared-resources/${index%3===0?'مشترک':'überblick'}/part-${String(index).padStart(5,'0')}-visibility-and-readback.${suffix}`);
  }));
  const keys = new Set();
  for (const edge of graph.edges) {
    const key = JSON.stringify([edge.from,edge.relation,edge.to]);
    const validFrom = artifact === 'semantic_graph' ? /^FEAT-WORK-[0-9]+$/.test(edge.from) : expectedFiles.has(edge.from);
    if (!validFrom || !expectedFiles.has(edge.to) || keys.has(key) || !parseIdentity(edge.from)) {
      throw Object.assign(new Error('Invalid fixture graph references.'),{code:'INVALID_CONTRACT'});
    }
    keys.add(key);
  }
  return keys.size;
}
try {
  const images = stage('read_and_hold_wire_images', () => inputs.map(name => {
    const n = fs.statSync(name).size;
    budget.check(policy.artifactResource(artifact,'bytes'),n,'exact','YAML_LIMIT','Artifact file exceeds its byte limit.');
    release.push(budget.reserve('retained.codec_input_bytes',n,'YAML_LIMIT','Retained image input exceeds its byte limit.'));
    const bytes=fs.readFileSync(name);
    return {bytes,sha256:hash(bytes)};
  }));
  for (const image of images) {
    let text = stage('decode_utf8', () => new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(image.bytes));
    let materialized = stage('materialize',() => approach === 'A' || artifact === 'knowledge_record' ?
      yaml.parseYaml(text,codec) : parseCanonicalBatches(text,codec));
    let model = stage('global_schema_domain', () => checkData(materialized));
    materialized = null;
    const edges = model.edges ? stage('global_fixture_references',() => checkEdges(model)) : null;
    if (approach === 'A' || artifact === 'knowledge_record') {
      const emitted = stage('canonical_match', () => yaml.serializeYaml(model,codec));
      if (emitted !== text) throw Object.assign(new Error('Canonical bytes differ.'),{code:'NOT_PERSISTABLE'});
    }
    result.images.push({bytes:image.bytes.length,sha256:image.sha256,canonical_equal:true,edges,
      count:model.files?.length ?? model.edges?.length ?? model.records?.length ?? model.length ?? 1});
    model = null;
    text = null;
  }
  // Return bytes only after both images have passed complete admission.
  stage('write_verified_wire',() => images.forEach((image,index) =>
    fs.writeFileSync(path.join(dir,`verified-${index+1}.yaml`),image.bytes,{flag:'wx'})));
  result.ok = true;
} catch (error) {
  result.ok = false;
  result.refusal={code:error.code ?? 'INVALID_YAML',resource:error.resource ?? null,mutation_state:'none'};
  result.images=[];
} finally {
  for (const done of release) done();
}
result.usage=Object.fromEntries(['work.codec_bytes','work.structured_visits','work.parser_tokens','retained.codec_input_bytes','retained.codec_emission_bytes'].map(id=>[id,budget.usage(id)]));
console.log(JSON.stringify(result));

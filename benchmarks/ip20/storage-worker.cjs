'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const [checkout, scratch, artifact, countText, mode] = process.argv.slice(2);
const load = name => require(path.join(checkout, 'dist', name));
const yaml = load('infrastructure/yaml');
const library = require('yaml');
const lexical = load('infrastructure/yaml-preflight');
const {resolveLaboratoryPolicy} = load('resources/policy');
const {OperationBudget} = load('resources/budget');
const {schemaRegistry, SCHEMA_IDS} = load('validation/registry');
const {canonicalSourceScope, sourceScopeFingerprint} = load('source/scope-identity');
const {makeIdentity} = load('contracts/identities');
const {classifySource} = load('source/classification');
const {validateSourceInventory, parseSourceInventoryArtifact} = load('source/state-validation');
const {validateSourceSnapshot, parseSourceSnapshotArtifact} = load('source/snapshot');
const {validateGraphDocument, parseGraphArtifact, validateKnowledgeYaml} = load('validation/validator');
const {createKnowledgeIndex} = load('knowledge/index');
const count = Number(countText);
const MiB = 1024 * 1024;
const hash = value => 'sha256:' + crypto.createHash('sha256').update(value).digest('hex');
const scope = canonicalSourceScope({include: ['src/**'], exclude: []});
const origins = {semantic_graph: 'semantic_review', structural_graph: 'structural_analysis'};
const words = 'سنجش داده Grüße İstanbul 𐐷 サイズ';

function fixturePath(index) {
  const suffix = ['ts', 'vue', 'cs', 'sql', 'txt'][index % 5];
  return `src/module-${String(Math.floor(index / 100)).padStart(4,'0')}/domain-service/shared-resources/${index % 3 === 0 ? 'مشترک' : 'überblick'}/part-${String(index).padStart(5, '0')}-visibility-and-readback.${suffix}`;
}
function evidence(index) {
  return {kind:'source_review', path:fixturePath(index), hash:hash(String(index)), result:'supports',
    details:`Known synthetic evidence ${words}. Line 2\nQuoted "value" and backslash \\.`,
    inputs:[{path:fixturePath(index+1), hash:hash(String(index+1))}]};
}
function knowledge(index) {
  return {path:`project-knowledge/requirements/request-${index}.yaml`, record:{
    id:`REQ-WORK-${index}`, schema_version:1, type:'requirement', status:'draft',
    title:`Storage review ${words}`,
    description:(`Synthetic long description with \n escaped "text" and \\\t ${words}. `).repeat(index%10 === 0 ? 30 : 4),
    acceptance_criteria:[`Round trip ${words}.`, 'Second criterion with \n and \t.'], evidence:[evidence(index)],
  }};
}
function fixture() {
  if (artifact === 'knowledge_collection') return Array.from({length:count}, (_, index) => knowledge(index));
  if (artifact === 'knowledge_record') return knowledge(0).record;
  if (artifact === 'evidence') return Array.from({length:count}, (_, index) => evidence(index));
  if (artifact === 'knowledge_index') return {schema_version:1, kind:'derived_knowledge_index',basis:'stored_model',
    input_fingerprint:hash('index'), records:Array.from({length:count}, (_, index) => ({
      id:`REQ-WORK-${index}`, type:'requirement', path:`project-knowledge/requirements/request-${index}.yaml`,
    }))};
  if (origins[artifact]) return {schema_version:1, edges:Array.from({length:count}, (_, index) => ({
    from: artifact === 'semantic_graph' ? `FEAT-WORK-${index}` : makeIdentity('source_file', fixturePath(index)),
    relation: artifact === 'semantic_graph' ? 'IMPLEMENTED_AT' : 'IMPORTS',
    to:makeIdentity('source_file', fixturePath(index+1)), origin:origins[artifact],
    evidence:artifact === 'semantic_graph' ? [evidence(index)] : [],
  }))};
  const files = Array.from({length:count}, (_, index) => {
    const file = fixturePath(index);
    return artifact === 'inventory' ?
      {path:file, hash:hash(String(index)), language:classifySource(file), read_status:'hashed', size_bytes:200 + index % 3700} :
      {path:file, hash:hash(String(index)), review_levels:['dependency','semantic','structural','traceability']};
  }).sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const common = {schema_version:1, scope, scope_fingerprint:sourceScopeFingerprint(scope), files};
  if (artifact === 'snapshot') return {...common, project_context:{project_id:'ip20b-storage',branch:'lab'}};
  if (artifact === 'inventory') return {...common, complete:true, issues:[],
    exclusions:{mandatory:0,development:0,configured:0,not_included:1,binary:0,unsafe:0,linked:0,nonregular:0}};
  throw new Error('Unsupported sizing workload');
}

const overrides = {};
if (artifact === 'knowledge_collection') {
  overrides['knowledge.records'] = 10000;
  overrides['knowledge.canonical_bytes'] = 48 * MiB;
  overrides['knowledge.path_bytes'] = 4 * MiB;
} else {
  const scale = count >= 50000 ? [32, 800000, 60000, 4500000] :
    count >= 10000 ? [16, 500000, 12000, 3200000] : [8, 320000, 6000, 1800000];
  for (const [index, metric] of ['bytes','structured_nodes','entries','parser_tokens'].entries()) {
    overrides[`storage.${artifact}.${metric}`] = index === 0 ? scale[index] * MiB : scale[index];
  }
}
const timings = {};
let emission;
let schemaPhase;
const schemaMeasurements = {};
const Ajv2020 = require('ajv/dist/2020').default;
const getSchema = Ajv2020.prototype.getSchema;
Ajv2020.prototype.getSchema = function (...args) {
  const validate = getSchema.apply(this, args);
  if (!validate) return validate;
  return new Proxy(validate, {apply(fn, receiver, values) {
    if (schemaPhase === undefined) return Reflect.apply(fn, receiver, values);
    const start = performance.now();
    try { return Reflect.apply(fn, receiver, values); }
    finally {
      const sample = schemaMeasurements[schemaPhase] ??= {calls:0,ms:0};
      sample.calls++;
      sample.ms += performance.now() - start;
    }
  }});
};
function timed(name, work) {
  const start = performance.now();
  const previous = schemaPhase;
  if (['schema_and_domain','readback','index'].includes(name)) schemaPhase = name;
  try { return work(); }
  finally {
    schemaPhase = previous;
    const memory = process.memoryUsage();
    const sample = {ms:performance.now()-start, memory, process_peak_rss_bytes:process.resourceUsage().maxRSS*1024};
    (timings[name] ??= []).push(sample);
  }
}
const policy = resolveLaboratoryPolicy({version:1,profile:count >= 50000 ? 'Large' : 'Standard', overrides});
const budget = new OperationBudget('storage.experiment', policy);
const codec = {artifact, budget};
const originalParse = library.parseAllDocuments;
const originalLex = lexical.preflightLaboratoryYaml;
const originalStringify = library.stringify;
let instrument = true;
library.parseAllDocuments = (...args) => instrument ? timed('yaml_composer', () => originalParse(...args)) : originalParse(...args);
lexical.preflightLaboratoryYaml = (...args) => instrument ? timed('lexer_pre_admission', () => originalLex(...args)) : originalLex(...args);
library.stringify = (...args) => {
  if (!instrument) return originalStringify(...args);
  const text = timed('yaml_emitter', () => originalStringify(...args));
  const canonical = text.replace(/\r\n/g, '\n');
  emission = {bytes:Buffer.byteLength(canonical), sha256:hash(canonical)};
  return text;
};

function classify(error) {
  return {code:error.code ?? error.name, message:error.message, resource:error.resource ?? null};
}
function validateData(data) {
  const child = budget.child('artifact.validate');
  if (artifact === 'inventory') return validateSourceInventory(data, child);
  if (artifact === 'snapshot') return validateSourceSnapshot(data, child);
  if (origins[artifact]) return validateGraphDocument(data, origins[artifact], child);
  const validate = schemaRegistry().validateSchemaOnly.bind(schemaRegistry());
  if (artifact === 'evidence') {
    for (const item of data) if (!validate('evidence', item, {artifact, budget:child})) throw new Error('Invalid evidence fixture');
  }
  if (artifact === 'knowledge_record' && !validate(SCHEMA_IDS.requirement, data, {artifact, budget:child})) {
    throw new Error('Invalid Knowledge fixture');
  }
}
function readback(text) {
  const child = budget.child('artifact.parse');
  if (artifact === 'inventory') return parseSourceInventoryArtifact(text, child);
  if (artifact === 'snapshot') return parseSourceSnapshotArtifact(text, child);
  if (artifact === 'knowledge_record') return validateKnowledgeYaml(text, child);
  if (origins[artifact]) return parseGraphArtifact(text, origins[artifact], child);
  const data = yaml.parseYaml(text, {artifact, budget:child});
  validateData(data);
  return data;
}

function execute() {
  const result = {artifact,count,mode,policy_identity:policy.identity,overrides,timings,schema_measurements:schemaMeasurements};
  try {
    if (mode === 'malformed') {
      const inputs = {
        alias:'"x": *unknown\n', anchor:'"x": &name []\n', tag:'"x": !!str a\n',
        duplicate:'"x": 1\n"\\x78": 2\n', unsafe:'"__proto__": []\n',
        one_over_width:Array.from({length:129}, (_, i) => `"key-${i}": null\n`).join(''),
        one_over_depth:'- '.repeat(65)+'null\n', scalar:'"value": "'+'x'.repeat(4 * MiB)+'"\n',
        tokens:'- null\n'.repeat(1500),
        malformed_tail:'- null\n'.repeat(900)+'- "unterminated\n'
      };
      for (const [name,text] of Object.entries(inputs)) {
        const one = new OperationBudget('artifact.parse', name === 'tokens' ? resolveLaboratoryPolicy({
          version:1,profile:'Standard',overrides:{'storage.inventory.parser_tokens':2000}
        }) : policy);
        result[name] = timed(name, () => {
          try { yaml.parseYaml(text,{artifact:'inventory',budget:one}); return {unexpected_success:true}; }
          catch (error) { return classify(error); }
        });
      }
      result.ok = !Object.values(result).some(item => item?.unexpected_success);
      return result;
    }
    // Warm both schema registries on small trusted data before the timed workload.
    instrument = false;
    schemaRegistry().validateSchemaOnly('evidence', evidence(0), {artifact:'evidence', budget});
    instrument = true;
    const file = path.join(scratch, 'ip20b-measurement.yaml');
    if (mode === 'read-wire') {
      const loaded = timed('scratch_read', () => new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file)));
      result.artifact_bytes = Buffer.byteLength(loaded);
      result.artifact_sha256 = hash(loaded);
      timed('readback', () => readback(loaded));
      result.ok = true;
      return result;
    }
    const input = timed('fixture', fixture);
    if (artifact === 'knowledge_collection') {
      instrument = false; // per-record stage arrays would dominate the output and memory measurement
      const index = timed('index', () => createKnowledgeIndex(input, budget.child('knowledge.index')));
      result.indexed = timed('index_detached_readback', () => index.all().length);
      result.artifact_bytes = budget.usage('knowledge.canonical_bytes').used;
      result.ok = true;
      return result;
    }
    const canonical = timed('canonical', () => yaml.canonicalJson(input, codec));
    timed('schema_and_domain', () => validateData(canonical));
    if (mode === 'make-wire') {
      // Generate a known-valid codec challenge for a separate, fresh reader.
      // The laboratory serializer and publisher are not used to admit this scratch file.
      const text = timed('fixture_wire', () => library.stringify(canonical, {
        lineWidth:0, indent:2, defaultStringType:'QUOTE_DOUBLE', defaultKeyType:'QUOTE_DOUBLE'
      }).replace(/\r\n/g, '\n'));
      result.artifact_bytes = Buffer.byteLength(text);
      result.artifact_sha256 = hash(text);
      timed('scratch_write', () => fs.writeFileSync(file, text, {flag:'wx'}));
      result.ok = true;
      return result;
    }
    const text = timed('serialize', () => yaml.serializeYaml(canonical,{artifact,budget:budget.child('artifact.serialize')}));
    result.artifact_bytes = Buffer.byteLength(text);
    result.artifact_sha256 = hash(text);
    timed('scratch_write', () => fs.writeFileSync(file, text, {flag:'wx'}));
    const loaded = timed('scratch_read', () => new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file)));
    fs.unlinkSync(file);
    const decoded = timed('readback', () => readback(loaded));
    result.canonical_equal = timed('canonical_compare', () => require('node:util').isDeepStrictEqual(decoded, canonical));
    result.wire_equal = text === loaded;
    result.ok = result.wire_equal && result.canonical_equal;
    result.composer_budget = policy.limits[`storage.${artifact}.parser_nodes`];
    try { yaml.serializePublishedYaml(canonical, artifact, budget.child('artifact.publish')); }
    catch (error) { result.publication = classify(error); }
  } catch (error) {
    result.ok = false;
    result.refusal = classify(error);
  } finally {
    if (emission) result.emission = emission;
    result.usage = Object.fromEntries(['work.structured_visits','work.parser_tokens','work.codec_bytes','retained.codec_input_bytes','retained.codec_emission_bytes']
      .map(id => [id, budget.usage(id)]));
  }
  return result;
}

console.log(JSON.stringify(execute()));

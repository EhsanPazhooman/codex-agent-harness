const {test} = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const yamlLibrary = require('yaml');
const {serializeYaml, parseYaml, canonicalJson, YAML_MAX_BYTES, YAML_MAX_DEPTH, YAML_MAX_NODES} = require('../dist/infrastructure/yaml');
const {validateKnowledgeForPersistence, validateGraphForPersistence} = require('../dist/validation/validator');

const plain = x => JSON.parse(JSON.stringify(x));
const limit = fn => assert.throws(fn, e => e.code === 'YAML_LIMIT' && !e.message.includes('SENSITIVE'));

test('ASCII, UTF-8, independent strings, shared strings, shared objects and keys are charged', () => {
 const shared = 'a'.repeat(270000);
 const inputs = [
  'x'.repeat(YAML_MAX_BYTES + 1),
  'é'.repeat(YAML_MAX_BYTES / 2 + 1),
  Array.from({length: 1100}, (_, i) => String(i).padStart(4,'0') + 'x'.repeat(950)),
  Array(4).fill(shared),
  Array(4).fill({payload:shared}),
  Object.fromEntries(Array.from({length: 4}, (_, i) => [String(i) + 'k'.repeat(270000), null]))
 ];
 for (const input of inputs) limit(() => serializeYaml(input));
});

test('exact early boundary is inclusive and rejection happens before stringify and later payload processing', () => {
 const originalStringify = yamlLibrary.stringify, originalByteLength = Buffer.byteLength;
 let calls = 0, later = 0;
 yamlLibrary.stringify = () => { calls++; return 'ok\n'; };
 Buffer.byteLength = function(value, ...rest) { if (value === 'LATER-SENTINEL') later++; return originalByteLength.call(this, value, ...rest); };
 try {
  assert.equal(serializeYaml('x'.repeat(YAML_MAX_BYTES)), 'ok\n');
  assert.equal(calls, 1);
  assert.equal(serializeYaml({k:'x'.repeat(YAML_MAX_BYTES-1)}), 'ok\n');
  assert.equal(calls, 2);
  limit(() => serializeYaml(['x'.repeat(YAML_MAX_BYTES + 1), 'LATER-SENTINEL']));
  assert.equal(calls, 2); assert.equal(later, 0);
  limit(() => serializeYaml({['k'.repeat(YAML_MAX_BYTES+1)]: null}));
  limit(() => serializeYaml({k:'x'.repeat(YAML_MAX_BYTES)}));
  assert.equal(calls, 2);
 } finally { yamlLibrary.stringify = originalStringify; Buffer.byteLength = originalByteLength; }
});

test('exact final byte boundary and escaping expansion are checked after stringify', () => {
 assert.equal(Buffer.byteLength(serializeYaml('x'.repeat(YAML_MAX_BYTES - 3))), YAML_MAX_BYTES);
 limit(() => serializeYaml('x'.repeat(YAML_MAX_BYTES - 2)));
 const escaped = '\0'.repeat(600000); assert.ok(Buffer.byteLength(escaped) < YAML_MAX_BYTES);
 let calls = 0; const original = yamlLibrary.stringify;
 yamlLibrary.stringify = (...args) => { calls++; return original(...args); };
 try { limit(() => serializeYaml(escaped)); assert.equal(calls, 1); }
 finally { yamlLibrary.stringify = original; }
});

test('depth and node limits keep their exact previous boundaries and error code', () => {
 let depth = 'x'; for (let i=0;i<YAML_MAX_DEPTH;i++) depth = [depth];
 assert.deepEqual(parseYaml(serializeYaml(depth)), depth);
 assert.throws(() => serializeYaml([depth]), {code:'INVALID_YAML'});
 assert.equal(parseYaml(serializeYaml(Array(YAML_MAX_NODES-1).fill(null))).length, YAML_MAX_NODES-1);
 assert.throws(() => serializeYaml(Array(YAML_MAX_NODES).fill(null)), {code:'INVALID_YAML'});
});

test('hostile structures are rejected without invoking accessors', () => {
 let invoked = 0; const accessor = {}; Object.defineProperty(accessor,'x',{enumerable:true,get(){invoked++; throw Error('SENSITIVE');}});
 const cyclic = {}; cyclic.self = cyclic;
 const dangerous = ['__proto__','prototype','constructor'].map(key => { const x=Object.create(null); Object.defineProperty(x,key,{value:'x',enumerable:true}); return x; });
 const arrayAccessor = [1]; Object.defineProperty(arrayAccessor,'0',{enumerable:true,get(){invoked++; throw Error('SENSITIVE');}});
 for (const value of [accessor, arrayAccessor, cyclic, ...dangerous, new Date(), Object.create({x:1}), {x:undefined}, {x:1n}, [,,], new Map()]) {
  assert.throws(() => serializeYaml(value), e => e.code === 'INVALID_YAML' && !e.message.includes('SENSITIVE'));
 }
 assert.equal(invoked,0);
});

test('canonical fixtures and round trips preserve serialization and cloning behavior', () => {
 const fixtures = [
  [{z:[true,null,2],a:'سلام'}, '"a": "سلام"\n"z":\n  - true\n  - null\n  - 2\n'],
  [{b:2,a:'x'}, '"a": "x"\n"b": 2\n'],
  [['a','b'], '- "a"\n- "b"\n']
 ];
 for (const [value, expected] of fixtures) {
  const before = JSON.stringify(value); assert.equal(serializeYaml(value),expected);
  assert.deepEqual(plain(parseYaml(expected)), plain(value)); assert.equal(JSON.stringify(value),before);
 }
 assert.equal(canonicalJson('x'.repeat(YAML_MAX_BYTES+1)).length,YAML_MAX_BYTES+1);
});

test('persistence wrappers retain NOT_PERSISTABLE and validation error contracts', () => {
 const req={schema_version:1,id:'REQ-A',type:'requirement',title:'t',description:'x'.repeat(YAML_MAX_BYTES+1),status:'draft',acceptance_criteria:['c'],evidence:[]};
 assert.throws(()=>validateKnowledgeForPersistence(req),{code:'NOT_PERSISTABLE'});
 const graph={schema_version:1,edges:[{from:'REQ-A',relation:'VERIFIED_BY',to:'TEST:a.txt',origin:'structural_analysis',evidence:[{kind:'source_review',path:'a.txt',hash:'sha256:'+'a'.repeat(64),result:'supports',details:'x'.repeat(YAML_MAX_BYTES+1)}]}]};
 assert.throws(()=>validateGraphForPersistence(graph),{code:'NOT_PERSISTABLE'});
 assert.throws(()=>validateKnowledgeForPersistence({...req,schema_version:2}),{code:'UNSUPPORTED_SCHEMA_VERSION'});
});

test('128 MiB shared logical payload rejects under a bounded heap without process failure', () => {
 const script = `const {serializeYaml}=require('./dist/infrastructure/yaml'); const shared={s:'x'.repeat(131072)}; try {serializeYaml(Array(1024).fill(shared)); process.exitCode=2} catch(e) {if(e.code!=='YAML_LIMIT'){console.error(e.code);process.exitCode=3}}`;
 const child = spawnSync(process.execPath,['--max-old-space-size=64','-e',script],{cwd:process.cwd(),timeout:10000,encoding:'utf8',windowsHide:true,env:{...process.env,NODE_OPTIONS:''}});
 assert.equal(child.error,undefined); assert.equal(child.signal,null); assert.equal(child.status,0,child.stderr);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { classifySource } = require('../dist/source/classification');
const { sourceScopeFingerprint, canonicalSourceScope } = require('../dist/source/scope-identity');
test('classifies representative source names without claiming syntax validity', () => {
  for (const [name, expected] of [['a.cs','csharp'], ['a.jsx','javascript'], ['a.mts','typescript'], ['a.vue','vue'], ['a.sql','sql'], ['a.json','json'], ['a.yml','yaml'], ['a.csproj','xml'], ['a.md','markdown'], ['a.sln','text'], ['a.custom','unknown']]) assert.equal(classifySource(name), expected);
});
test('scope identity ignores order and duplicates but reflects selection changes', () => {
  const a = { include:['src/**','test/**','src/**'], exclude:[] };
  const b = { include:['test/**','src/**'], exclude:[], development_exclusions:['cache','dist','obj','bin','node_modules'] };
  assert.equal(sourceScopeFingerprint(a), sourceScopeFingerprint(b));
  assert.notEqual(sourceScopeFingerprint(a), sourceScopeFingerprint({...b, development_exclusions:[]}));
  assert.deepEqual(canonicalSourceScope(a).include, ['src/**','test/**']);
  assert.match(sourceScopeFingerprint(a), /^sha256:[0-9a-f]{64}$/);
});
test('scope fingerprint responds to selection and rejects malformed runtime data', () => {
 const a={include:['src/**'],exclude:[]};
 assert.notEqual(sourceScopeFingerprint(a), sourceScopeFingerprint({...a, include:['tests/**']}));
 assert.notEqual(sourceScopeFingerprint(a), sourceScopeFingerprint({...a, exclude:['src/private/**']}));
 assert.throws(()=>sourceScopeFingerprint({include:[42],exclude:[]}));
 assert.throws(()=>sourceScopeFingerprint({include:['\ud800'],exclude:[]}));
 assert.equal(sourceScopeFingerprint({...a,context:{max_nodes:1}}),sourceScopeFingerprint(a));
});
test('scope boundary rejects sparse arrays, accessors and inherited data without invoking getters', () => {
 let invoked=0; const getter={get include(){invoked++; return ['**']},exclude:[]};
 for (const bad of [getter,{include:['**'],exclude:[],development_exclusions:new Array(1)},{include:['**'],exclude:[],development_exclusions:[undefined]},{include:['**'],exclude:[],development_exclusions:undefined},Object.assign(Object.create({include:['**']}),{exclude:[]}),{include:['**'],exclude:[],development_exclusions:['bad']}]) assert.throws(()=>canonicalSourceScope(bad),e=>e.code==='INVALID_CONFIG' || e.code==='INVALID_YAML');
 assert.equal(invoked,0);
});

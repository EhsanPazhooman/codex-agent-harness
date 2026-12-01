const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {parseYaml, serializeYaml} = require('../dist/infrastructure/yaml');
const {canonicalSourceScope, sourceScopeFingerprint} = require('../dist/source/scope-identity');
const {validateSourceInventory} = require('../dist/source/state-validation');
const {scanSourceInventory} = require('../dist/source/inventory');
const {resolveProjectRoot} = require('../dist/infrastructure/paths');
const plain = value => JSON.parse(JSON.stringify(value));
function inventory(issues) {
 const scope = canonicalSourceScope({include:['**'], exclude:[]});
 return {schema_version:1, scope, scope_fingerprint:sourceScopeFingerprint(scope), complete:false, files:[], exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0}, issues};
}
test('YAML rejects plain merge spelling at every mapping depth without leaking data', () => {
 for (const text of ['<<: {title: secret-marker}\n', 'outer:\n  <<: {title: secret-marker}\n', 'items:\n  - <<: secret-marker\n']) {
  assert.throws(() => parseYaml(text), e => e.code === 'INVALID_YAML' && !JSON.stringify(e.toDiagnostic()).includes('secret-marker'));
 }
});
test('YAML quoted literal merge spelling and ordinary keys round-trip', () => {
 for (const text of ['"<<": {title: test}\n', "'<<': value\n", 'outer: {"<<": value, ordinary: yes}\n']) {
  const value = parseYaml(text); assert.deepEqual(plain(parseYaml(serializeYaml(value))), plain(value));
 }
});
test('inventory issue ordering is validated without mutation and permits ties', () => {
 const issue = (code, path) => path === undefined ? {code} : {code,path};
 const a = issue('directory_failure','a'), z = issue('directory_failure','z');
 const first = issue('directory_disappeared','a'), last = issue('directory_failure','a');
 const missing = issue('directory_failure');
 for (const issues of [[z,a],[last,first],[a,missing]]) {
  const value = inventory(issues), before = JSON.stringify(value);
  assert.throws(() => validateSourceInventory(value), {code:'INVALID_CONTRACT'}); assert.equal(JSON.stringify(value),before);
 }
 for (const issues of [[missing,first,last,z],[a,a]]) {
  const value = inventory(issues), before = JSON.stringify(value);
  assert.deepEqual(plain(validateSourceInventory(value)),value); assert.equal(JSON.stringify(value),before);
 }
});
test('scanner issue ordering passes inventory validation', async t => {
 const root = await fs.mkdtemp(path.join(os.tmpdir(),'ip04-r03-')); t.after(() => fs.rm(root,{recursive:true,force:true}));
 await fs.mkdir(path.join(root,'a')); await fs.mkdir(path.join(root,'z'));
 const result = await scanSourceInventory(await resolveProjectRoot(root),{include:['**'],exclude:[]},{beforeEnumerate:dir => {if(dir) throw new Error('test');}});
 assert.deepEqual(result.issues.map(i=>i.path),['a','z']); assert.deepEqual(plain(validateSourceInventory(result)),result);
});

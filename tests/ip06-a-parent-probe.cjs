// Optional development probe: compares the approved Git parent with the working build.
const {execFileSync} = require('node:child_process');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const yaml = require('yaml');
const assert = require('node:assert/strict');
const source = execFileSync('git', ['show', 'd45de8f0cf411961d6979e4744be9e93f2c2eade:src/infrastructure/yaml.ts'], {encoding:'utf8'});
const filename = path.resolve('dist/infrastructure/parent-probe.js');
const parent = new Module(filename, module); parent.filename = filename; parent.paths = module.paths;
parent._compile(ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, filename);
let calls = 0;
yaml.stringify = () => { calls++; return 'ok\n'; };
const payload = Array(1024).fill({s:'x'.repeat(131072)});
for (const [label, api] of [['parent',parent.exports],['current',require('../dist/infrastructure/yaml')]]) {
 calls = 0;
 let code = 'returned';
 try { api.serializeYaml(payload); } catch (error) { code = error.code; }
 console.log(`${label}: ${code}; stringify calls: ${calls}`);
 if (label === 'parent') { assert.equal(code,'returned'); assert.equal(calls,1); }
 else { assert.equal(code,'YAML_LIMIT'); assert.equal(calls,0); }
}

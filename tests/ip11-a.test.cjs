const test=require('node:test'); const assert=require('node:assert/strict'); const fs=require('node:fs/promises'); const os=require('node:os'); const path=require('node:path');
const {prepareBootstrap}=require('../dist/bootstrap'); const {resolveProjectRoot}=require('../dist/infrastructure/paths');
async function fixture(t, include='["**"]'){const p=await fs.mkdtemp(path.join(os.tmpdir(),'ip11a-'));t.after(()=>fs.rm(p,{recursive:true,force:true}));await fs.writeFile(path.join(p,'harness.yaml'),`schema_version: 1\nsource:\n  include: ${include}\n`);return p;}
const ctx={project_id:'project',branch:null};
test('mixed observations retain candidates and detached structural graph',async t=>{const p=await fixture(t);for(const [n,v] of Object.entries({'a.ts':"import {x} from './b'; export const y=x;",'b.ts':'export const x=1;','view.vue':'<template><p>Hello</p></template>','a.cs':'class A {}','a.sql':'select 1','tsconfig.json':'{}'}))await fs.writeFile(path.join(p,n),v);await fs.mkdir(path.join(p,'.harness'));await fs.writeFile(path.join(p,'.harness','keep'),'secret');const root=await resolveProjectRoot(p);const owner=await prepareBootstrap(root,ctx,{configPath:'tsconfig.json'});const r=owner.report();assert.equal(r.status,'observed');assert.equal(r.baselineState,'not_checked');assert.equal(r.baselineAccepted,false);assert.equal(r.semanticReviewRequired,true);assert.ok(r.structuralGraph.edges.every(e=>e.origin==='structural_analysis' && e.evidence.length===0));assert.ok(r.analysis.candidates.some(c=>c.path==='a.cs'&&c.reason==='agent_needed'));assert.ok(!r.inventory.files.some(f=>f.path.startsWith('.harness/')));assert.ok(r.analysis.candidates.some(c=>c.path==='a.ts'&&c.levels.includes('dependency')));r.inventory.files.length=0;assert.ok(owner.report().inventory.files.length);assert.equal(await fs.readFile(path.join(p,'.harness','keep'),'utf8'),'secret');assert.deepEqual(owner.report(),(await prepareBootstrap(root,ctx,{configPath:'tsconfig.json'})).report());});
test('empty scope and missing explicit analyzer config',async t=>{const p=await fixture(t,'[]');const root=await resolveProjectRoot(p);const r=(await prepareBootstrap(root,ctx,{configPath:'tsconfig.json'})).report();assert.equal(r.observationSummary.denominator,0);assert.equal(r.analysis.dependency_resolution,'config_unavailable');assert.deepEqual(await fs.readdir(p),['harness.yaml']);});
test('untrusted DTOs reject without getters or traps',async t=>{let calls=0;const bad={get canonical(){calls++;return 'x'}};await assert.rejects(prepareBootstrap(bad,ctx),{code:'INVALID_CONTRACT'});const proxy=new Proxy({}, {ownKeys(){calls++;return []}});await assert.rejects(prepareBootstrap(proxy,ctx),{code:'INVALID_CONTRACT'});assert.equal(calls,0);const p=await fixture(t);const root=await resolveProjectRoot(p);await assert.rejects(prepareBootstrap(root,ctx,{configPath:'node_modules/tsconfig.json'}),{code:'INVALID_CONTRACT'});const input=Object.assign(Object.create(null),root);assert.equal((await prepareBootstrap(input,Object.assign(Object.create(null),ctx))).report().status,'observed');});

const analyzer = require('../dist/analyzers');
const scanner = require('../dist/source/inventory');
const {hashBytes} = require('../dist/infrastructure/hashing');
const {sourceScopeFingerprint} = require('../dist/source/scope-identity');
const {validateGraphReferences} = require('../dist/graph/validation');

for (const kind of ['source during analysis', 'source after analysis', 'configuration', 'root']) {
 test(`rejects observed ${kind} replacement with a stable diagnostic`, async t => {
  const parent = await fixture(t);
  const p = path.join(parent, 'project');
  await fs.mkdir(p);
  const config = await fs.readFile(path.join(parent, 'harness.yaml'));
  await fs.writeFile(path.join(p, 'harness.yaml'), config);
  const source = path.join(p, 'a.ts');
  await fs.writeFile(source, 'export const a=1;');
  const root = await resolveProjectRoot(p);
  const real = analyzer.analyzeProjectStructure;
  let called = false;
  t.mock.method(analyzer, 'analyzeProjectStructure', async (...args) => {
   called = true;
   const edit = async () => {
    const stat = await fs.stat(source);
    await fs.writeFile(source, 'export const a=2;');
    await fs.utimes(source, stat.atime, stat.mtime);
   };
   if (kind === 'source during analysis') await edit();
   const genuine = await real(...args);
   if (kind === 'source after analysis') await edit();
   if (kind === 'configuration') await fs.appendFile(path.join(p, 'harness.yaml'), '# same scope\n');
   if (kind === 'root') {
    await fs.rename(p, path.join(parent, 'old'));
    await fs.mkdir(p);
    await fs.writeFile(path.join(p, 'harness.yaml'), config);
    await fs.writeFile(source, 'export const a=1;');
   }
   return genuine;
  });
  await assert.rejects(prepareBootstrap(root, ctx), {
   code: 'PREPARATION_CHANGED', message: 'Project observation changed during preparation.'
  });
  assert.equal(called, true);
 });
}

test('stable scanner gaps preserve unreadable and oversized sources with an unknown denominator', async t => {
 const p = await fixture(t);
 await fs.mkdir(path.join(p, 'gap'));
 await fs.writeFile(path.join(p, 'gap', 'hidden.ts'), 'export const hidden=1;');
 await fs.writeFile(path.join(p, 'denied.ts'), 'export const denied=1;');
 await fs.writeFile(path.join(p, 'large.ts'), Buffer.alloc(1048577, 65));
 const root = await resolveProjectRoot(p);
 const real = scanner.scanSourceInventory;
 const denial = () => { throw Object.assign(new Error('private payload'), {code: 'EACCES'}); };
 t.mock.method(scanner, 'scanSourceInventory', (root, scope) => real(root, scope, {
  beforeEnumerate: name => { if (name === 'gap') denial(); },
  beforeRead: name => { if (name === 'denied.ts') denial(); }
 }));
 const owner = await prepareBootstrap(root, ctx);
 const r = owner.report();
 assert.deepEqual(r.inventory.issues, [{code: 'directory_inaccessible', path: 'gap'}]);
 assert.deepEqual(r.inventory.files.filter(f => f.path.endsWith('.ts')).map(f => [f.path, f.read_status, f.hash]), [
  ['denied.ts', 'unreadable', undefined], ['large.ts', 'oversized', undefined]
 ]);
 assert.deepEqual(r.analysis.files.filter(f => f.path.endsWith('.ts')).map(f => f.status), ['unavailable', 'unavailable']);
 assert.equal(r.observationSummary.denominator, null);
 assert.equal(r.observationSummary.discoveryComplete, false);
 assert.equal(r.observationSummary.eligibleCount, 3);
 assert.equal(r.observationSummary.hashedCount, 1);
 assert.ok(!JSON.stringify(r).includes('private payload'));
});

test('rejects hostile DTOs before filesystem access', async t => {
 const {webcrypto, createSecretKey} = require('node:crypto');
 const p = await fixture(t);
 const root = await resolveProjectRoot(p);
 let touches = 0;
 const trap = () => { touches++; throw new Error('caller trap'); };
 const realpath = fs.realpath;
 const io = t.mock.method(fs, 'realpath', realpath);
 const revoked = Proxy.revocable({}, {});
 revoked.revoke();
 const exotic = Object.setPrototypeOf(createSecretKey(Buffer.alloc(16)), null);
 Object.defineProperty(exotic, 'canonical', {value: root.canonical, enumerable: true});
 const cryptoKey = await webcrypto.subtle.generateKey({name: 'AES-GCM', length: 128}, false, ['encrypt']);
 Object.setPrototypeOf(cryptoKey, Object.prototype);
 cryptoKey.configPath = 'tsconfig.json';
 const wrong = [
  [root, ctx, cryptoKey],
  [exotic, ctx], [revoked.proxy, ctx], [new Proxy(root, {getPrototypeOf: trap}), ctx],
  [{get canonical() { return trap(); }}, ctx], [{canonical: 'relative'}, ctx],
  [{canonical: root.canonical, [Symbol()]: 1}, ctx], [{canonical: 'x'.repeat(4097)}, ctx],
  [{canonical: '\ud800'}, ctx],
  [root, {project_id: '/', branch: null}], [root, {...ctx, get branch() {return trap();}}],
  [root, ctx, {get configPath() {return trap();}}], [root, ctx, revoked.proxy],
  ...['', 7, '../tsconfig.json', 'node_modules/tsconfig.json', '/tsconfig.json', 'a\\tsconfig.json', 'config.json', 'a'.repeat(4097)].map(configPath => [root, ctx, {configPath}]),
  [root, ctx, {extra: true}], [root, ctx, Object.create({configPath: 'tsconfig.json'})]
 ];
 const widePath = path.join(path.parse(root.canonical).root, '\u00e9'.repeat(2049));
 assert.ok(path.isAbsolute(widePath));
 assert.equal(path.normalize(widePath), widePath);
 assert.ok(widePath.length <= 4096);
 assert.ok(Buffer.byteLength(widePath, 'utf8') > 4096);
 wrong.push([{canonical: widePath}, ctx]);
 for (const args of wrong) await assert.rejects(prepareBootstrap(...args), {code: 'INVALID_CONTRACT'});
 assert.equal(io.mock.callCount(), 0);
 assert.equal(touches, 0);
 const owner = await prepareBootstrap(Object.assign(Object.create(null), root), ctx, Object.create(null));
 assert.ok(Object.isFrozen(owner));
 assert.ok(io.mock.callCount() > 0);
 assert.equal(touches, 0);
});

test('async intake owns inputs and only genuine analysis can authorize graph building', async t => {
 const p = await fixture(t);
 await fs.writeFile(path.join(p, 'a.ts'), 'export const a=1;');
 const root = await resolveProjectRoot(p);
 const context = {...ctx, git_commit: 'a'.repeat(40)};
 const options = {configPath: 'tsconfig.json'};
 const expected = {...context};
 const build = analyzer.buildAnalyzedGraph;
 const buildSpy = t.mock.method(analyzer, 'buildAnalyzedGraph', build);
 const pending = prepareBootstrap(root, context, options);
 root.canonical = 'redirect';
 context.project_id = 'redirect';
 options.configPath = 'redirect';
 const owner = await pending;
 const report = owner.report();
 assert.deepEqual(report.projectContext, expected);
 assert.equal(report.analysis.dependency_resolution, 'config_unavailable');
 const [genuine] = buildSpy.mock.calls[0].arguments;
 assert.ok(build(genuine, []).graph.edges().length);
 for (const forged of [owner, report, report.analysis, structuredClone(genuine)]) {
  assert.throws(() => build(forged, []), {code: 'INVALID_CONTRACT'});
 }
 report.projectContext.project_id = 'rewritten';
 report.analysis.candidates[0].levels.length = 0;
 report.structuralGraph.edges.length = 0;
 assert.deepEqual(owner.report().projectContext, expected);
 assert.ok(owner.report().structuralGraph.edges.length);
 assert.ok(owner.report().analysis.candidates[0].levels.length);
});

test('configuration failures and inherited runtime limits are explicit', async t => {
 const p = await fixture(t);
 const root = await resolveProjectRoot(p);
 const file = path.join(p, 'harness.yaml');
 await fs.unlink(file);
 await assert.rejects(prepareBootstrap(root, ctx), {code: 'MISSING_CONFIG'});
 for (const [content, code] of [
  ['{', 'INVALID_YAML'], ['schema_version: 2', 'UNSUPPORTED_SCHEMA_VERSION'],
  ['schema_version: 1', 'INVALID_CONFIG'], [Buffer.from([255]), 'INVALID_UTF8'],
  [Buffer.alloc(1048577, 65), 'FILE_TOO_LARGE']
 ]) {
  await fs.writeFile(file, content);
  await assert.rejects(prepareBootstrap(root, ctx), {code});
 }
 await fs.writeFile(file, 'schema_version: 1\nsource: {include: ["**"]}\n');
 for (let i=0; i<17; i++) await fs.writeFile(path.join(p, i + '.ts'), Buffer.alloc(1048576, 32));
 await assert.rejects(prepareBootstrap(root, ctx), {code: 'ANALYZER_LIMIT'});
});

test('exact manifest, analyzer provenance, no target writes or execution', async t => {
 const p = await fixture(t);
 const content = {
  'app.ts': "import { x } from './lib'; import './missing'; export const app=x;",
  'lib.js': 'export const x=1; throw new Error("target executed");',
  'check.test.ts': "import test from 'node:test'; test('recognized', () => {});",
  'Widget.vue': '<script setup>const count=1;</script><template><p>{{count}}</p></template>',
  'App.cs': 'class App {}',
  'query.sql': 'SELECT 1;',
  'tsconfig.json': '{"compilerOptions":{"moduleResolution":"bundler"}}',
  '.env': 'token', '.git/config': 'git', '.harness/state.yaml': 'ignored',
  'project-knowledge/state.yaml': 'ignored', 'node_modules/x/index.js': 'ignored',
  '.agents/notes.md': 'agents', '.codex/config.toml': 'codex', 'AGENTS.md': 'instructions'
 };
 for (const [name, bytes] of Object.entries(content)) {
  const file = path.join(p, name);
  await fs.mkdir(path.dirname(file), {recursive: true});
  await fs.writeFile(file, bytes);
 }
 async function manifest() {
  const entries = await fs.readdir(p, {recursive: true, withFileTypes: true});
  return Promise.all(entries.map(async e => {
   const absolute = path.join(e.parentPath, e.name);
   return [path.relative(p, absolute), e.isDirectory() ? 'directory' : hashBytes(await fs.readFile(absolute))];
  }).sort());
 }
 const before = (await manifest()).sort();
 const root = await resolveProjectRoot(p);
 const writes = ['mkdir', 'writeFile', 'appendFile', 'rename', 'unlink', 'rm', 'copyFile', 'truncate', 'chmod'].map(name => t.mock.method(fs, name, () => { throw new Error('target write: ' + name); }));
 const realOpen = fs.open;
 const {O_RDONLY} = require('node:fs').constants;
 const opens = [];
 t.mock.method(fs, 'open', (name, flags, ...rest) => {
  assert.equal(typeof flags, 'number');
  assert.equal(flags & 3, O_RDONLY);
  opens.push(path.relative(p, name).split(path.sep).join('/'));
  return realOpen(name, flags, ...rest);
 });
 const r = (await prepareBootstrap(root, ctx)).report();
 const configured = (await prepareBootstrap(root, ctx, {configPath: 'tsconfig.json'})).report();
 assert.equal(configured.analysis.profile, 'bundler');
 assert.equal(r.analysis.profile, 'node10');
 assert.equal(r.configHash, hashBytes(await fs.readFile(path.join(p, 'harness.yaml'))));
 assert.equal(r.scopeFingerprint, sourceScopeFingerprint(r.inventory.scope));
 assert.equal(r.schema_version, 1);
 assert.deepEqual(r.projectContext, ctx);
 assert.deepEqual(r.inventory.files.map(f => f.path), [
  'AGENTS.md', 'App.cs', 'Widget.vue', 'app.ts', 'check.test.ts', 'harness.yaml', 'lib.js', 'query.sql', 'tsconfig.json'
 ]);
 assert.equal(r.inventory.exclusions.mandatory, 4);
 assert.equal(r.inventory.exclusions.development, 1);
 assert.equal(r.analysis.capability_counts.recognized_tests, 1);
 assert.ok(r.analysis.outcomes.some(o => o.path === 'app.ts' && o.reason === 'missing_observation'));
 assert.ok(r.structuralGraph.edges.some(e => e.relation === 'IMPORTS'));
 assert.ok(r.structuralGraph.edges.some(e => e.relation === 'DECLARED_IN'));
 assert.equal(r.analysis.candidates.find(c => c.path === 'Widget.vue').reason, 'vue_semantics_unsupported');
 assert.equal(r.analysis.candidates.find(c => c.path === 'query.sql').reason, 'unsupported_language');
 for (const candidate of r.analysis.candidates) {
  assert.equal(candidate.hash, r.inventory.files.find(f => f.path === candidate.path).hash);
  assert.ok(candidate.levels.every(level => ['structural', 'dependency'].includes(level)));
 }
 assert.deepEqual(r.observationSummary, {
  eligibleCount: 9, hashedCount: 9, denominator: 9, discoveryComplete: true,
  structuralCandidates: r.analysis.candidates.filter(c => c.levels.includes('structural')).length,
  dependencyCandidates: r.analysis.candidates.filter(c => c.levels.includes('dependency')).length
 });
 assert.deepEqual(Object.keys(r).sort(), ['analysis', 'baselineAccepted', 'baselineState', 'configHash', 'inventory',
  'observationSummary', 'projectContext', 'schema_version', 'scopeFingerprint', 'semanticReviewRequired', 'status', 'structuralGraph']);
 const genuine = await analyzer.analyzeProjectStructure(root, r.inventory);
 const {edges, ...projection} = genuine;
 assert.deepEqual(r.analysis, projection);
 const {nodes} = analyzer.buildAnalyzedGraph(genuine, []);
 const validation = validateGraphReferences(r.structuralGraph, 'structural_analysis', nodes);
 assert.ok(validation.ok);
 assert.deepEqual(validation.graph.document(), r.structuralGraph);
 assert.equal(r.structuralGraph.edges.length, edges.length);
 assert.ok(!opens.some(name => /^(?:\.git\/|\.harness\/|project-knowledge\/|node_modules\/|\.env$)/.test(name)));
 assert.ok(writes.every(spy => spy.mock.callCount() === 0));
 t.mock.restoreAll();
 assert.deepEqual((await manifest()).sort(), before);
});

test('inventory persistence limits refuse a real oversized document without analyzing', async t => {
 const p = await fixture(t);
 for (let d=0; d<20; d++) {
  const dir = path.join(p, 'dir' + d);
  await fs.mkdir(dir);
  await Promise.all(Array.from({length: 50}, (_, i) => fs.writeFile(path.join(dir, i + '.txt'), 'x')));
 }
 const spy = t.mock.method(analyzer, 'analyzeProjectStructure');
 await assert.rejects(prepareBootstrap(await resolveProjectRoot(p), ctx), {
  code: 'NOT_PERSISTABLE', message: 'Inventory exceeds persistent structured-data limits or is unsupported.'
 });
 assert.equal(spy.mock.callCount(), 0);
});

test('directory links are excluded by the existing scanner', async t => {
 const p = await fixture(t);
 const dir = path.join(p, 'real');
 await fs.mkdir(dir);
 await fs.writeFile(path.join(dir, 'a.ts'), 'export const a=1;');
 try { await fs.symlink(dir, path.join(p, 'alias'), process.platform === 'win32' ? 'junction' : 'dir'); }
 catch (error) {
  if (!['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP'].includes(error.code)) throw error;
  return t.skip('directory link creation unavailable: ' + error.code);
 }
 const r = (await prepareBootstrap(await resolveProjectRoot(p), ctx)).report();
 assert.equal(r.inventory.exclusions.linked, 1);
 assert.ok(r.inventory.files.some(f => f.path === 'real/a.ts'));
 assert.ok(!r.inventory.files.some(f => f.path.startsWith('alias/')));
});

test('case mismatches never promote a dependency candidate', async t => {
 const p = await fixture(t);
 await fs.writeFile(path.join(p, 'A.ts'), 'export const a=1;');
 await fs.writeFile(path.join(p, 'b.ts'), "import {a} from './a'; export const b=a;");
 const r = (await prepareBootstrap(await resolveProjectRoot(p), ctx)).report();
 assert.ok(r.analysis.outcomes.some(o => o.path === 'b.ts' && o.reason === 'case_mismatch'));
 assert.deepEqual(r.analysis.candidates.find(c => c.path === 'b.ts').levels, ['structural']);
});

test('inaccessible configuration is not reported missing', async t => {
 const p = await fixture(t);
 const root = await resolveProjectRoot(p);
 const readdir = fs.readdir;
 t.mock.method(fs, 'readdir', async (name, ...args) => {
  if (name === root.canonical) throw Object.assign(new Error('private payload'), {code: 'EACCES'});
  return readdir(name, ...args);
 });
 await assert.rejects(prepareBootstrap(root, ctx), {
  code: 'FILE_READ_FAILURE', message: 'Unable to confirm configuration availability.'
 });
});

test('missing and invalid explicitly selected compiler configurations remain different observations', async t => {
 const p = await fixture(t);
 const root = await resolveProjectRoot(p);
 await fs.writeFile(path.join(p, 'a.ts'), "import './b';");
 const options = {configPath: 'tsconfig.json'};
 const missing = (await prepareBootstrap(root, ctx, options)).report();
 assert.equal(missing.analysis.outcomes[0].reason, 'config_unavailable');
 await fs.writeFile(path.join(p, 'tsconfig.json'), '{');
 const invalid = (await prepareBootstrap(root, ctx, options)).report();
 assert.equal(invalid.analysis.outcomes[0].reason, 'invalid_config');
 assert.equal(invalid.analysis.profile, 'none');
});

test('R01 rejects poisoned descriptors and malformed roots before I/O', async t => {
 const p = await fixture(t, '[]');
 const root = await resolveProjectRoot(p);
 const io = t.mock.method(fs, 'realpath');
 let inheritedCalls = 0;
 let inputCalls = 0;
 let trapCalls = 0;
 const accessor = key => Object.defineProperty({}, key, {
  enumerable: true, get() { inputCalls++; throw new Error('private input value'); }
 });
 const proxy = new Proxy({}, {
  getPrototypeOf() { trapCalls++; throw new Error('private proxy value'); }
 });
 const bad = [
  [accessor('canonical'), ctx],
  [root, ctx, accessor('configPath')],
  [root, Object.assign(accessor('branch'), {project_id: 'project'})]
 ];
 bad.push([proxy, ctx], [root, proxy], [root, ctx, proxy],
  [{canonical: root.canonical + '\0suffix'}, ctx],
  [{canonical: root.canonical + '\ud800'}, ctx],
  [{canonical: path.join(root.canonical, 'child') + path.sep + '..'}, ctx],
  [root, {...ctx, git_commit: undefined}], [root, {...ctx, extra: true}]);
 const previous = Object.getOwnPropertyDescriptor(Object.prototype, 'value');
 let results;
 try {
  Object.defineProperty(Object.prototype, 'value', {
   configurable: true, get() { inheritedCalls++; throw new Error('private inherited value'); }
  });
  // Submit synchronously under the poisoned prototype and attach handlers immediately.
  results = bad.map(args => prepareBootstrap(...args).then(
   () => ({published: true}), error => ({code: error.code, message: error.message})
  ));
 } finally {
  if (previous) Object.defineProperty(Object.prototype, 'value', previous);
  else delete Object.prototype.value;
 }
 for (const result of await Promise.all(results)) {
  assert.deepEqual(result, {code: 'INVALID_CONTRACT', message: 'Invalid bootstrap input.'});
 }
 assert.deepEqual([inheritedCalls, inputCalls, trapCalls, io.mock.callCount()], [0, 0, 0, 0]);
 for (const dto of [value => ({...value}), value => Object.assign(Object.create(null), value)]) {
  const identity = {...ctx, git_commit: 'a'.repeat(40)};
  const owner = await prepareBootstrap(dto(root), dto(identity), dto({}));
  assert.deepEqual(owner.report().projectContext, identity);
 }
 assert.ok(io.mock.callCount() > 0);
});

test('R02 rejects poisoned array iteration before DTO intake or filesystem access', async t => {
 const p = await fixture(t, '[]');
 const root = await resolveProjectRoot(p);
 const reads = ['realpath', 'stat', 'lstat', 'readdir', 'open'].map(name => t.mock.method(fs, name));
 const previous = Object.getOwnPropertyDescriptor(Array.prototype, Symbol.iterator);
 let calls = 0;
 let pending;
 try {
  Object.defineProperty(Array.prototype, Symbol.iterator, {
   configurable: true,
   get() { calls++; throw new Error('private array iterator'); }
  });
  pending = prepareBootstrap(root, ctx, {});
 } finally {
  Object.defineProperty(Array.prototype, Symbol.iterator, previous);
 }
 await assert.rejects(pending, {code: 'INVALID_CONTRACT', message: 'Invalid bootstrap input.'});
 assert.equal(calls, 0);
 assert.ok(reads.every(spy => spy.mock.callCount() === 0));
 assert.equal((await prepareBootstrap(root, ctx, {})).report().status, 'observed');
 assert.ok(reads[0].mock.callCount() > 0);
});

for (const replaceAt of [1, 2, null]) {
 test(`R01 configuration content guard: ${replaceAt === null ? 'stable root' : 'replacement during observation ' + replaceAt}`, async t => {
  const parent = await fixture(t, '[]');
  const p = path.join(parent, 'project');
  const replacement = path.join(parent, 'replacement');
  const file = 'harness.yaml';
  const original = await fs.readFile(path.join(parent, file));
  const other = Buffer.concat([original, Buffer.from('# replacement bytes\n')]);
  await fs.mkdir(p);
  await fs.mkdir(replacement);
  await fs.writeFile(path.join(p, file), original);
  await fs.writeFile(path.join(replacement, file), other);
  const root = await resolveProjectRoot(p);
  let observations = 0;
  let swapped = false;
  let replacementOpens = 0;
  let replacementReads = 0;
  let replacementBytes = 0;
  let originalBytes = 0;
  const readdir = fs.readdir;
  const open = fs.open;
  t.mock.method(fs, 'readdir', async (name, ...args) => {
   // Empty scope avoids source enumeration. These are configuration path resolutions.
   if (name === root.canonical && ++observations === replaceAt) {
    await fs.rename(p, path.join(parent, 'old'));
    await fs.rename(replacement, p);
    swapped = true;
   }
   return readdir(name, ...args);
  });
  t.mock.method(fs, 'open', async (name, ...args) => {
   const handle = await open(name, ...args);
   if (name !== path.join(root.canonical, file)) return handle;
   const isReplacement = swapped;
   if (isReplacement) replacementOpens++;
   const read = handle.read.bind(handle);
   handle.read = async (...readArgs) => {
    if (isReplacement) replacementReads++;
    const result = await read(...readArgs);
    if (isReplacement) replacementBytes += result.bytesRead;
    else originalBytes += result.bytesRead;
    return result;
   };
   return handle;
  });
  if (replaceAt === null) {
   const owner = await prepareBootstrap(root, ctx);
   assert.equal(owner.report().configHash, hashBytes(original));
   assert.equal(observations, 2);
   assert.equal(originalBytes, 2 * original.length);
   assert.equal(replacementOpens, 0);
  } else {
   const outcome = await prepareBootstrap(root, ctx).then(owner => ({owner}), error => ({error}));
   assert.equal(observations, replaceAt);
   assert.equal(replacementOpens, 1, 'replacement must reach the file-handle guard');
   assert.equal(replacementBytes, 0);
   assert.equal(replacementReads, 0);
   assert.equal(originalBytes, (replaceAt - 1) * original.length);
   assert.equal(outcome.owner, undefined);
   assert.equal(outcome.error?.code, 'PREPARATION_CHANGED');
   assert.equal(outcome.error?.message, 'Project observation changed during preparation.');
  }
 });
}

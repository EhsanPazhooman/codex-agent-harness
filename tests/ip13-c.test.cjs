
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const { spawnSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const sync = require('../dist/sync');
const { prepareBootstrap } = require('../dist/bootstrap');
const { parseYaml } = require('../dist/infrastructure/yaml');
const { hashBytes } = require('../dist/infrastructure/hashing');
const { parseProposal, readProposal, WIRE_LIMIT } = require('../dist/cli/proposal-input');
const { transactionOutput } = require('../dist/cli/transaction');
const { success } = require('../dist/cli/results');
const { resolveEffectivePolicy } = require('../dist/resources/policy');
const { Readable } = require('node:stream');

const cli = path.resolve(__dirname,'../dist/cli.js');
const project = {project_id:'cli-fixture',branch:'fixture'};
const context = ['--project-id',project.project_id,'--branch',project.branch];
const source = 'export function work() { return 1; }\n';
const snapshot = '.harness/source-snapshot.yaml';
const index = '.harness/index.yaml';
const lock = '.harness/sync-state.lock.yaml';
const recordPath = 'project-knowledge/global.yaml';
const reason = 'Reviewed the fixture exactly.';
const plain = x => JSON.parse(JSON.stringify(x));
const bootstrapInput = records => ({records,semanticGraph:{schema_version:1,edges:[]},reviews:[],requirementApprovals:[]});
const syncInput = records => ({records,semanticGraph:{schema_version:1,edges:[]},reviews:[],recordRemovals:[],requirementChanges:[]});

async function fixture(t, mixed = false) {
  const parent = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'ip13c-')));
  t.after(() => fs.rm(parent,{recursive:true,force:true}));
  const cwd = path.join(parent,'project');
  await fs.mkdir(cwd);
  const at = p => path.join(cwd,p);
  const write = (p, bytes) => fs.writeFile(at(p),bytes);
  const read = p => fs.readFile(at(p));
  const yaml = async p => parseYaml((await read(p)).toString());
  await write('harness.yaml','schema_version: 1\nsource: {include: ["*.ts", "*.js", "*.vue", "*.cs"]}\n');
  await write('a.ts',source);
  await write('tsconfig.json','{"compilerOptions":{"moduleResolution":"node"}}');
  if (mixed) {
    await write('b.js','require("node:fs").writeFileSync("executed", "yes");');
    await write('app.vue','<script setup>const n = 1;</script>');
    await write('a.cs','class A {}');
  }
  const record = parseYaml(await fs.readFile(path.join(__dirname,'fixtures/valid/project.yaml'),'utf8'));
  const root = {canonical:await fs.realpath(cwd)};
  const records = [{path:recordPath,record}];
  async function hook(text) {
    const file = path.join(parent,'preload.cjs');
    await fs.writeFile(file,text);
    return file;
  }
  return {root,cwd,at,write,read,yaml,records,hook};
}
function invoke(f,args,options={}) {
  const {input,preload,human=false} = options;
  return spawnSync(process.execPath,[...(preload ? ['--require',preload] : []),cli,...args,...(human?[]:['--json'])],
    {cwd:f.cwd,input:typeof input === 'object' && !Buffer.isBuffer(input) ? JSON.stringify(input) : input,
      encoding:'utf8',env:{...process.env,NODE_OPTIONS:''},maxBuffer:18*1024*1024,timeout:60000});
}
function run(f,args,options={}) {
  const result = invoke(f,args,options);
  assert.ifError(result.error);
  assert.equal(result.status,options.error ? 1 : 0,result.stderr+result.stdout.slice(0,600));
  if (options.human) return result;
  assert.equal(result.stderr,'');
  const body = JSON.parse(result.stdout);
  assert.equal(result.stdout,JSON.stringify(body)+'\n');
  assert.deepEqual(Object.keys(body),['ok','data','warnings','errors']);
  assert.equal(body.ok,!options.error);
  if (options.error) {
    assert.equal(body.data,null);
    assert.equal(body.errors[0].code,options.error);
  }
  return body.data;
}
function preview(f,mode,input,extras=[]) {
  return run(f,[mode,'apply','--preview',...context,...extras],{input});
}
const approval = fingerprint => ['--fingerprint',fingerprint,'--reason',reason];
async function absent(f,p) { await assert.rejects(fs.lstat(f.at(p)),{code:'ENOENT'}); }
async function bootstrap(f,input=bootstrapInput(f.records)) {
  const seen = preview(f,'bootstrap',input);
  const executed = run(f,['bootstrap','apply',...context,...approval(seen.approvalFingerprint)],{input});
  assert.equal(executed.baselineAccepted,true);
  assert.equal(executed.synced,false);
  return executed;
}
async function tree(f) {
  const output = {};
  async function visit(root) {
    for (const entry of await fs.readdir(f.at(root),{withFileTypes:true})) {
      const file = path.join(root,entry.name);
      output[file] = entry.isDirectory() ? null : await f.read(file);
      if (entry.isDirectory()) await visit(file);
    }
  }
  await visit('');
  return output;
}
async function hardlinks(t,f) {
  const first = f.at('link-probe');
  const second = f.at('link-proof');
  await fs.writeFile(first,'probe');
  try { await fs.link(first,second); }
  catch (error) {
    if (!['EPERM','ENOSYS','ENOTSUP','EOPNOTSUPP','EXDEV'].includes(error.code)) throw error;
    t.skip('Same-device hardlink creation unavailable: ' + error.code);
    return false;
  } finally { await fs.rm(first,{force:true}); await fs.rm(second,{force:true}); }
  return true;
}

test('C grammar validates options before reading proposal or resolving root', async t => {
  const f = await fixture(t);
  const cases = [
    ['bootstrap','prepare'],['bootstrap','--json','prepare',...context],
    ['bootstrap','apply','--preview','--status','synced',...context],
    ['bootstrap','apply','--preview','--reason','x',...context],
    ['sync','apply','--preview',...context],['sync','apply','--status','ready',...context],
    ['sync','apply','--status','pending',...context,...approval('sha256:abc')],
    ['sync','recover','--mode','both'],['sync','recover','--mode','bootstrap','--confirm-quiescent'],
    ['sync','recover','--mode','incremental','--action','finish','--confirm-quiescent',...approval('sha256:'+'1'.repeat(64))],
    ['sync','prepare',...context,'--config-path','node_modules/tsconfig.json'],
    ['index','--root','.','--root','.'],['index','--yes'],['index','--root','x'.repeat(4097)],
  ];
  for (const args of cases) run(f,args,{input:'secret rejected input',error:'INVALID_ARGUMENTS'});
  run(f,['bootstrap','apply',...context],{input:'ignored',error:'APPROVAL_REQUIRED'});
  const help = run(f,['--help'],{human:true});
  assert.match(help.stdout,/sync recover/);
  assert.match(help.stdout,/index \[--root/);
  run(f,['sync','prepare',...context],{input:'ignored',error:'BOOTSTRAP_REQUIRED'});
  run(f,['index'],{error:'BOOTSTRAP_REQUIRED'});
  await absent(f,'.harness');
});

test('Bootstrap Prepare reports configuration capacity without changing the CLI envelope or project', async t => {
  const f = await fixture(t);
  const policy = resolveEffectivePolicy();
  const id = 'storage.configuration.bytes';
  const limit = policy.limits[id];
  await f.write('harness.yaml', Buffer.alloc(limit + 1, 0x20));
  const before = await tree(f);
  const result = invoke(f, ['bootstrap', 'prepare', ...context]);
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr + result.stdout);
  assert.equal(result.stderr, '');
  const body = JSON.parse(result.stdout);
  assert.deepEqual(Object.keys(body), ['ok', 'data', 'warnings', 'errors']);
  assert.equal(body.ok, false);
  assert.equal(body.data, null);
  assert.equal(body.errors.length, 1);
  assert.equal(body.errors[0].code, 'FILE_TOO_LARGE');
  const {remediation, ...resource} = body.errors[0].resource;
  assert.ok(remediation.trim());
  assert.deepEqual(resource, {id, subsystem:'storage', operation:'artifact.parse', limit, observed:limit + 1,
    unit:'bytes', accuracy:'exact', policyIdentity:policy.identity, mutationState:'none'});
  assert.deepEqual(await tree(f), before);

  await f.write('harness.yaml', 'schema_version: [\n');
  const invalid = invoke(f, ['bootstrap', 'prepare', ...context]);
  assert.ifError(invalid.error);
  assert.equal(invalid.status, 1);
  assert.deepEqual(Object.keys(JSON.parse(invalid.stdout).errors[0]), ['code','message']);
  assert.equal(JSON.parse(invalid.stdout).errors[0].code, 'INVALID_YAML');
});

test('C stdin detects malformed and duplicate JSON, bounds UTF-8 bytes and refuses unsafe streams', async t => {
  const f = await fixture(t);
  const args = ['bootstrap','apply','--preview',...context];
  for (const raw of ['', ' ', '{} {}', '{"x":01}', '{"x":1e999}', '{"a":1,"\\u0061":2}',
    '{"x":"\\ud800"}','\uFEFF{}',Buffer.from([0xff])]) {
    run(f,args,{input:raw,error:'INVALID_PROPOSAL'});
  }
  assert.throws(() => parseProposal('['.repeat(67)+'0'+']'.repeat(67)),{code:'PROPOSAL_STRUCTURE_LIMIT'});
  assert.equal(parseProposal('['.repeat(66)+'0'+']'.repeat(66)).length,1);
  assert.throws(() => parseProposal('['+'0,'.repeat(249999)+'0]'),{code:'PROPOSAL_STRUCTURE_LIMIT'});
  assert.equal(parseProposal('['+'0,'.repeat(249998)+'0]').length,249999);
  const signal = new AbortController().signal;
  const wire = Buffer.alloc(WIRE_LIMIT,32);
  wire.write('{}');
  assert.deepEqual((await readProposal(Readable.from([wire]),signal)).data,{});
  await assert.rejects(readProposal(Readable.from([wire,Buffer.from(' ')]),signal),{code:'PROPOSAL_WIRE_LIMIT'});
  const tty = Readable.from([]);
  tty.isTTY = true;
  await assert.rejects(readProposal(tty,signal),{code:'PROPOSAL_TTY'});
  await absent(f,'.harness');
});

test('C envelope admits exactly 17 MiB including LF', () => {
  const n = 17*1024*1024 - Buffer.byteLength(JSON.stringify(success(''))+'\n');
  assert.equal(Buffer.byteLength(transactionOutput(success('x'.repeat(n)),true,'').stdout),17*1024*1024);
  assert.throws(() => transactionOutput(success('x'.repeat(n+1)),false,''),{code:'CLI_OUTPUT_LIMIT'});
});

test('bootstrap preparation and independent previews are stable with exact replay and root binding',async t=>{
  const f = await fixture(t,true);
  if (!await hardlinks(t,f)) return;
  const before = await tree(f);
  const prepared = run(f,['bootstrap','prepare',...context]);
  assert.deepEqual(prepared.preparation,plain((await prepareBootstrap(f.root,project)).report()));
  assert.equal(prepared.lockHeld,false);
  const input = JSON.stringify(bootstrapInput(f.records));
  const p = preview(f,'bootstrap',input);
  assert.deepEqual(preview(f,'bootstrap',input),p);
  assert.equal(p.proposalSha256,hashBytes(Buffer.from(input)));
  assert.equal(p.baselineAccepted,false);
  assert.deepEqual(await tree(f),before);
  const args = ['bootstrap','apply',...context,...approval(p.approvalFingerprint)];
  const other = await fixture(t,true);
  run(other,args,{input,error:'APPROVAL_MISMATCH'});
  run(f,args,{input:input+'\n',error:'APPROVAL_MISMATCH'});
  run(f,[...args,'--config-path','tsconfig.json'],{input,error:'APPROVAL_MISMATCH'});
  await f.write('a.ts',source.replace('1','2'));
  run(f,args,{input,error:'APPROVAL_MISMATCH'});
  await f.write('a.ts',source);
  const result = run(f,args,{input});
  assert.equal(result.approvalFingerprint,p.approvalFingerprint);
  assert.equal(result.baselineAccepted,true);
  assert.equal(result.status,'pending');
  assert.equal(result.synced,false);
  assert.ok((await f.yaml(snapshot)).files);
  await absent(f,lock);
  await absent(f,'executed');
});

test('incremental preview releases the lease and exact replay obtains a new genuine owner',async t=>{
  const f = await fixture(t);
  if (!await hardlinks(t,f)) return;
  await bootstrap(f);
  const before = await tree(f);
  const prepared = run(f,['sync','prepare',...context]);
  const core = await sync.prepareSync(f.root,project);
  try { assert.deepEqual(prepared.preparation,plain(core.report())); } finally { await sync.cancelSync(core); }
  const input = syncInput(plain(f.records));
  input.records[0].record.description = 'Updated by a reviewed proposal.';
  const flags = ['--status','pending'];
  const p = preview(f,'sync',input,flags);
  assert.deepEqual(preview(f,'sync',input,flags),p);
  assert.deepEqual(await tree(f),before);
  run(f,['sync','apply','--preview',...context,'--status','synced'],{input,error:'SYNCED_INELIGIBLE'});
  run(f,['sync','apply','--preview',...context,...flags],{input:bootstrapInput(f.records),error:'INVALID_CONTRACT'});
  run(f,['sync','apply',...context,...flags,...approval(p.approvalFingerprint)],
    {input:JSON.stringify(input)+' ',error:'APPROVAL_MISMATCH'});
  await f.write('harness.yaml',(await f.read('harness.yaml')).toString()+'# drift\n');
  run(f,['sync','apply',...context,...flags,...approval(p.approvalFingerprint)],{input,error:'APPROVAL_MISMATCH'});
  await f.write('harness.yaml',before['harness.yaml']);
  await absent(f,lock);
  const result = run(f,['sync','apply',...context,...flags,...approval(p.approvalFingerprint)],{input});
  assert.equal(result.approval_fingerprint,p.coreFingerprint);
  assert.equal(result.outcome,'committed');
  assert.equal(result.synced,false);
  assert.equal((await f.yaml(recordPath)).description,input.records[0].record.description);
  await absent(f,lock);
});

test('a genuine eligible incremental proposal remains bound to its requested status',async t=>{
  const f = await fixture(t);
  if (!await hardlinks(t,f)) return;
  const report = (await prepareBootstrap(f.root,project)).report();
  const file = report.inventory.files.find(file=>file.path==='a.ts');
  assert.ok(file.hash);
  f.records[0].record.evidence = [{kind:'source_review',path:file.path,hash:file.hash,result:'supports',details:'Fixture evidence.'}];
  const initial = bootstrapInput(f.records);
  initial.reviews.push({path:file.path,hash:file.hash,review_levels:['dependency','semantic','structural','traceability'],reason});
  await bootstrap(f,initial);
  const input = syncInput(f.records);
  const request = preview(f,'sync',input,['--status','synced']);
  assert.equal(request.candidate.syncedEligible,true);
  run(f,['sync','apply',...context,'--status','pending',...approval(request.approvalFingerprint)],
    {input,error:'APPROVAL_MISMATCH'});
  const out = run(f,['sync','apply',...context,'--status','synced',...approval(request.approvalFingerprint)],{input});
  assert.equal(out.synced,true);
  assert.equal((await f.yaml('.harness/sync-state.yaml')).status,'synced');
});

test('recovery inspects a real bootstrap crash and requires a fresh explicit action',async t=>{
  const f = await fixture(t);
  if (!await hardlinks(t,f)) return;
  const input = bootstrapInput(f.records);
  const p = preview(f,'bootstrap',input);
  const preload = await f.hook("const fs=require('node:fs/promises');const link=fs.link;fs.link=async(a,b)=>{await link(a,b);if(b.endsWith('source-snapshot.yaml'))process.exit(72);};");
  assert.equal(invoke(f,['bootstrap','apply',...context,...approval(p.approvalFingerprint)],{input,preload}).status,72);
  for (const name of require('../dist/sync/paths').REQUIRED_OUTPUTS) assert.ok((await f.read(name)).length);
  run(f,['bootstrap','prepare',...context],{error:'RECOVERY_REQUIRED'});
  const before = await tree(f);
  const args = ['sync','recover','--mode','bootstrap'];
  const reviewed = run(f,args);
  assert.ok(reviewed.inspection.actions.includes('finish'));
  assert.deepEqual(run(f,args),reviewed);
  run(f,['sync','recover','--mode','incremental'],{error:'RECOVERY_REQUIRED'});
  const finish = [...args,'--action','finish','--confirm-quiescent',...approval(reviewed.approvalFingerprint)];
  run(f,[...finish,'--project-id','wrong'],{error:'INVALID_CONTRACT'});
  assert.deepEqual(await tree(f),before);
  const out = run(f,[...finish,...context]);
  assert.equal(out.outcome,'committed');
  assert.equal(out.synced,false);
  await absent(f,lock);
});

test('index rebuilds exact stored mappings, preserves authority and rolls back its raw image',async t=>{
  const f = await fixture(t);
  if (!await hardlinks(t,f)) return;
  await bootstrap(f);
  const original = await tree(f);
  const first = run(f,['index']);
  const bytes = await f.read(index);
  const doc = await f.yaml(index);
  assert.equal(first.sha256,hashBytes(bytes));
  assert.equal(doc.input_fingerprint,first.inputFingerprint);
  assert.deepEqual(plain(doc.records),[{id:f.records[0].record.id,type:'project',path:recordPath}]);
  assert.equal(run(f,['index']).changed,false);
  const withIndex = await tree(f);
  delete withIndex[path.normalize(index)];
  assert.deepEqual(withIndex,original);
  await f.write(index,Buffer.from([255,0,9]));
  assert.equal(run(f,['index']).changed,true);
  assert.deepEqual(await f.read(index),bytes);
  await fs.appendFile(f.at(recordPath),'# exact bytes changed\n');
  const changed = run(f,['index']);
  assert.notEqual(changed.inputFingerprint,first.inputFingerprint);
  const current = await f.read(index);
  const input = syncInput(f.records);
  const p = preview(f,'sync',input,['--status','pending']);
  const preload = await f.hook("const fs=require('node:fs/promises');const unlink=fs.unlink;fs.unlink=async p=>{await unlink(p);if(p.endsWith('index.yaml'))process.exit(72);};");
  const apply = ['sync','apply',...context,'--status','pending',...approval(p.approvalFingerprint)];
  assert.equal(invoke(f,apply,{input,preload}).status,72);
  assert.deepEqual(await f.read(snapshot),original[path.normalize(snapshot)]);
  const args = ['sync','recover','--mode','incremental'];
  const r = run(f,args);
  assert.deepEqual(run(f,args),r);
  const rollback = [...args,'--action','rollback','--confirm-quiescent',...approval(r.approvalFingerprint)];
  const restored = run(f,rollback);
  assert.equal(restored.outcome,'rolled_back');
  assert.deepEqual(await f.read(index),current);
  const p2 = preview(f,'sync',input,['--status','pending']);
  run(f,['sync','apply',...context,'--status','pending',...approval(p2.approvalFingerprint)],{input});
  await absent(f,index);
});

test('index rejects foreign temp and lock and preserves old or foreign bytes on publication errors',async t=>{
  const f = await fixture(t);
  if (!await hardlinks(t,f)) return;
  await bootstrap(f);
  run(f,['index']);
  const temp = '.harness/index-next.yaml';
  await f.write(temp,'foreign');
  run(f,['index'],{error:'INDEX_TEMP_CONFLICT'});
  assert.equal((await f.read(temp)).toString(),'foreign');
  await fs.unlink(f.at(temp));
  await f.write(index,'old opaque index');
  const pre = await f.hook("const fs=require('node:fs/promises');const rename=fs.rename;fs.rename=(a,b)=>{if(b.endsWith('index.yaml'))throw Object.assign(Error('private'),{code:'EIO'});return rename(a,b);};");
  run(f,['index'],{preload:pre,error:'INDEX_WRITE_FAILURE'});
  assert.equal((await f.read(index)).toString(),'old opaque index');
  await absent(f,temp);
  const owned = await sync.acquireSyncLock(f.root);
  const previous = await f.read(lock);
  const result = invoke(f,['index']);
  assert.equal(result.status,1);
  assert.deepEqual(await f.read(lock),previous);
  await sync.releaseSyncLock(owned);
});

test('pre-apply interrupt and over-limit preview cancel the genuine incremental lease', async t => {
  const f = await fixture(t);
  if (!await hardlinks(t,f)) return;
  await bootstrap(f);
  const input = syncInput(f.records);
  const flags = ['--status','pending'];
  const reviewed = preview(f,'sync',input,flags);
  const before = await tree(f);
  const modulePath = JSON.stringify(require.resolve('../dist/sync/incremental'));
  for (const [effect,code] of [
    ["process.emit('SIGINT');return candidate;",'INTERRUPTED'],
    ["return {report:()=>({...candidate.report(),testPadding:'x'.repeat(17*1024*1024)})};",'CLI_OUTPUT_LIMIT'],
  ]) {
    const preload = await f.hook(`const sync=require(${modulePath});const original=sync.validateSyncCandidate;
      sync.validateSyncCandidate=async (...args)=>{const candidate=await original(...args);${effect}};
      sync.authorizeSyncCandidate=()=>{throw Error('must not authorize');};`);
    run(f,['sync','apply',...context,...flags,...approval(reviewed.approvalFingerprint)],{input,preload,error:code});
    assert.deepEqual(await tree(f),before);
  }
});

test('index uses no-clobber creation and refuses observed input drift before replacement', async t => {
  const f = await fixture(t);
  if (!await hardlinks(t,f)) return;
  await bootstrap(f);
  const pre = await f.hook(`const fs=require('node:fs/promises');const link=fs.link;
    fs.link=async(a,b)=>{if(b.endsWith('index.yaml'))await fs.writeFile(b,'foreign',{flag:'wx'});
      return link(a,b);};`);
  run(f,['index'],{preload:pre,error:'RECOVERY_REQUIRED'});
  assert.equal((await f.read(index)).toString(),'foreign');
  await absent(f,lock);
  await fs.unlink(f.at('.harness/index-next.yaml'));
  const drift = await f.hook(`const fs=require('node:fs/promises');const read=fs.open, path=require('node:path');
    fs.open=async(file,...args)=>{const handle=await read(file,...args);
      if(file.endsWith('index-next.yaml') && args[0]==='wx'){
        const sync=handle.sync.bind(handle);
        handle.sync=async()=>{await sync();await fs.appendFile(path.join(process.cwd(),'project-knowledge/global.yaml'),'# drift');};
      }return handle;};`);
  run(f,['index'],{preload:drift,error:'RECOVERY_REQUIRED'});
  assert.equal((await f.read(index)).toString(),'foreign');
  await absent(f,lock);
});

test('index create, write and flush failures preserve the old cache and authoritative model', async t => {
  const f = await fixture(t);
  if (!await hardlinks(t,f)) return;
  await bootstrap(f);
  await f.write(index,'opaque old cache');
  const before = await tree(f);
  const temp = '.harness/index-next.yaml';
  for (const phase of ['create','writeFile','sync']) {
    const preload = await f.hook(`const fs=require('node:fs/promises');const open=fs.open;
      const phase=${JSON.stringify(phase)};
      const fail=()=>{throw Object.assign(Error('private'),{code:'EIO'});};
      fs.open=async(file,...args)=>{
        if(!file.endsWith('index-next.yaml')||args[0]!=='wx')return open(file,...args);
        if(phase==='create')return fail();
        const handle=await open(file,...args);handle[phase]=fail;return handle;
      };`);
    run(f,['index'],{preload,error:'INDEX_WRITE_FAILURE'});
    await absent(f,lock);
    if (phase === 'create') await absent(f,temp);
    else {
      run(f,['index'],{error:'INDEX_TEMP_CONFLICT'});
      await fs.unlink(f.at(temp));
    }
    assert.deepEqual(await tree(f),before);
  }
});

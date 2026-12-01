const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {resolveProjectRoot} = require('../dist/infrastructure/paths');
const {canonicalSourceScope,sourceScopeFingerprint} = require('../dist/source/scope-identity');
const {validateSourceSnapshot,validateSourceSnapshotForPersistence} = require('../dist/source/snapshot');
const {compareSourceSnapshot} = require('../dist/source/comparison');
const {captureRoot,probeAbsence} = require('../dist/source/absence');
const {schemaRegistry} = require('../dist/validation/registry');
const {serializeYaml,parseYaml} = require('../dist/infrastructure/yaml');
const scope = canonicalSourceScope({include:['**'],exclude:[]});
const ctx = {project_id:'project',branch:'main'};
const hash = x => 'sha256:'+crypto.createHash('sha256').update(x).digest('hex');
const file = (p,b='x') => ({path:p,hash:hash(b),review_levels:['semantic']});
const snapshot = files => ({schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),project_context:ctx,files});
async function fixture(t) { const p=await fs.mkdtemp(path.join(os.tmpdir(),'ip04b-')); t.after(()=>fs.rm(p,{recursive:true,force:true})); return p; }
async function put(p,n,b) {const f=path.join(p,...n.split('/'));await fs.mkdir(path.dirname(f),{recursive:true});await fs.writeFile(f,b);}
test('snapshot validates explicit review, round trips and does not mutate',()=>{
 const s=snapshot([file('a.txt')]); const before=JSON.stringify(s); const copy=validateSourceSnapshotForPersistence(s);
 assert.equal(JSON.stringify(s),before); assert.notEqual(copy,s); assert.deepEqual(JSON.parse(JSON.stringify(parseYaml(serializeYaml(copy)))),s);
});
test('full snapshot validation checks ordering, authorization, context and identity beyond schema',()=>{
 const base=snapshot([file('a.txt')]);
 for(const mutate of [s=>s.files[0].path='../a',s=>s.files[0].path='\ud800',s=>s.files[0].path='.env',s=>s.files[0].hash='sha256:ABC',s=>s.files[0].review_levels=['semantic','dependency'],s=>s.files[0].review_levels=['test'],s=>s.files.push({...s.files[0]}),s=>s.files=[file('b'),file('a')],s=>s.files=[file('a'),file('a/b')],s=>s.files=[file('A/a'),file('a/b')],s=>s.scope_fingerprint=hash('tamper'),s=>s.project_context.branch='../x',s=>s.project_context.extra='secret',s=>s.extra='secret']) {
  const s=structuredClone(base); mutate(s); assert.throws(()=>validateSourceSnapshot(s),e=>e.code==='INVALID_CONTRACT'&&!e.message.includes('secret'));
 }
 const s=structuredClone(base);s.files[0].path='../x';assert.equal(schemaRegistry().validateSchemaOnly('source-snapshot',s),true);assert.throws(()=>validateSourceSnapshot(s));
 const newer=structuredClone(base);newer.schema_version=2;assert.throws(()=>validateSourceSnapshot(newer),e=>e.code==='UNSUPPORTED_SCHEMA_VERSION');
});
test('persistence limits fail without truncation',()=>{
 const s=snapshot([file('a'.repeat(1048576))]);assert.throws(()=>validateSourceSnapshotForPersistence(s),e=>e.code==='NOT_PERSISTABLE');assert.equal(s.files[0].path.length,1048576);
 const many=snapshot(Array.from({length:1500},(_,i)=>file(`f${String(i).padStart(4,'0')}`)));assert.throws(()=>validateSourceSnapshotForPersistence(many),e=>e.code==='NOT_PERSISTABLE');assert.equal(many.files.length,1500);
});
test('comparison distinguishes bootstrap, empty baseline, byte changes and missing leaf',async t=>{
 const p=await fixture(t); await put(p,'same.txt','x');await put(p,'changed.txt','\ufeffx\r\n');await put(p,'new.txt','new'); const root=await resolveProjectRoot(p);
 assert.equal((await compareSourceSnapshot(root,scope,ctx,null)).status,'bootstrap_required');
 const empty=await compareSourceSnapshot(root,scope,ctx,snapshot([]));assert.ok(empty.changes.every(c=>c.kind==='added'&&c.reason==='not_in_baseline'));
 const base=snapshot([file('changed.txt','x\n'),file('gone.txt'),file('same.txt')]);const copy=JSON.stringify(base);
 const result=await compareSourceSnapshot(root,scope,{...ctx,git_commit:'a'.repeat(40)},base);
 assert.deepEqual(result.changes.map(c=>[c.path,c.kind]),[['changed.txt','modified'],['gone.txt','deleted'],['new.txt','added'],['same.txt','unchanged']]);
 assert.equal(JSON.stringify(base),copy);assert.deepEqual(await compareSourceSnapshot(root,scope,{...ctx,git_commit:'a'.repeat(40)},base),result);
 await fs.utimes(path.join(p,'same.txt'),new Date(0),new Date(0));assert.equal((await compareSourceSnapshot(root,scope,ctx,base)).changes.find(c=>c.path==='same.txt').kind,'unchanged');
 await assert.rejects(fs.stat(path.join(p,'.harness')),{code:'ENOENT'});assert.equal(await fs.readFile(path.join(p,'same.txt'),'utf8'),'x');
});
test('scope and project context mismatches suppress ordinary changes',async t=>{
 const p=await fixture(t),root=await resolveProjectRoot(p),base=snapshot([]);
 for(const [s,c,reason] of [[{include:['*.ts'],exclude:[]},ctx,'scope_changed'],[scope,{...ctx,project_id:'other'},'project_context_changed_or_unknown'],[scope,{...ctx,branch:'other'},'project_context_changed_or_unknown'],[scope,{...ctx,branch:null},'project_context_changed_or_unknown']]) {const r=await compareSourceSnapshot(root,s,c,base);assert.equal(r.status,'rereview_required');assert.equal(r.reason,reason);assert.deepEqual(r.changes,[]);}
});
test('missing parent, binary and oversized replacements are unresolved',async t=>{
 const p=await fixture(t);await put(p,'binary.txt',Buffer.from([0]));await put(p,'large.txt',Buffer.alloc(1048577,65));const root=await resolveProjectRoot(p);
 const r=await compareSourceSnapshot(root,scope,ctx,snapshot([file('binary.txt'),file('large.txt'),file('missing/a.txt')]));assert.ok(r.changes.every(c=>c.kind==='unresolved'));assert.equal(r.changes.find(c=>c.path==='large.txt').reason,'current_oversized');
});
test('absence probe authorizes paths and detects case variants and root replacement',async t=>{
 const p=await fixture(t);await put(p,'Case.txt','x');const root=await resolveProjectRoot(p),s=await captureRoot(root);
 assert.equal(await probeAbsence(s.root,s.identity,scope,'case.txt'),false);assert.equal(await probeAbsence(s.root,s.identity,scope,'missing.txt'),true);assert.equal(await probeAbsence(s.root,s.identity,scope,'missing/a.txt'),false);
 await assert.rejects(probeAbsence(s.root,s.identity,scope,'.env'),e=>e.code==='EXCLUDED_SOURCE_PATH'&&!e.message.includes('.env'));
 await fs.rename(p,p+'-old');t.after(()=>fs.rm(p+'-old',{recursive:true,force:true}));await fs.mkdir(p);await assert.rejects(probeAbsence(s.root,s.identity,scope,'missing.txt'),e=>e.code==='INVALID_PROJECT_ROOT'&&!e.message.includes(p));
});
test('link replacement does not prove deletion when link creation is available',async t=>{
 const p=await fixture(t);await put(p,'target.txt','x');try {await fs.symlink(path.join(p,'target.txt'),path.join(p,'old.txt'),'file');}catch(e){t.skip('file symlink unavailable: '+e.code);return;}
 const r=await compareSourceSnapshot(await resolveProjectRoot(p),scope,ctx,snapshot([file('old.txt')]));assert.equal(r.changes.find(c=>c.path==='old.txt').kind,'unresolved');
});
test('partial discovery warns and preserves direct hashes; absent paths require fresh proof',async t=>{
 const p=await fixture(t);await put(p,'safe.txt','x');await put(p,'gap/file.txt','x');const root=await resolveProjectRoot(p);
 const base=snapshot([file('gap/file.txt'),file('safe.txt')]);
 const r=await compareSourceSnapshot(root,scope,ctx,base,{beforeEnumerate:d=>{if(d==='gap')throw Object.assign(new Error('private'),{code:'EACCES'});}});
 assert.equal(r.discovery_incomplete,true);assert.equal(r.changes.find(c=>c.path==='safe.txt').kind,'unchanged');assert.equal(r.changes.find(c=>c.path==='gap/file.txt').kind,'unresolved');assert.ok(!JSON.stringify(r).includes('private'));
});
test('disappeared and unreadable scan observations stay unresolved',async t=>{
 const p=await fixture(t);await put(p,'gone.txt','x');await put(p,'denied.txt','x');const root=await resolveProjectRoot(p);
 const r=await compareSourceSnapshot(root,scope,ctx,snapshot([file('denied.txt'),file('gone.txt')]),{beforeRead:async n=>{if(n==='gone.txt')await fs.unlink(path.join(p,n));else throw Object.assign(new Error('private'),{code:'EACCES'});}});
 assert.deepEqual(r.changes.map(c=>[c.path,c.kind,c.reason]),[['denied.txt','unresolved','current_unreadable'],['gone.txt','unresolved','current_disappeared']]);
});
test('replacement during scan is fatal',async t=>{
 const p=await fixture(t);await put(p,'a.txt','x');const root=await resolveProjectRoot(p);let moved=false;
 t.after(()=>fs.rm(p+'-old',{recursive:true,force:true}));
 await assert.rejects(compareSourceSnapshot(root,scope,ctx,snapshot([file('a.txt')]),{beforeRead:async()=>{if(!moved){moved=true;await fs.rename(p,p+'-old');await fs.mkdir(p);}}}),e=>e.code==='INVALID_PROJECT_ROOT'&&!e.message.includes(p));
});
test('same binary exclusion count cannot stand in for path-specific absence',async t=>{
 const p=await fixture(t);await put(p,'old.txt',Buffer.from([0]));const root=await resolveProjectRoot(p),base=snapshot([file('old.txt')]);
 const first=await compareSourceSnapshot(root,scope,ctx,base);assert.equal(first.changes[0].kind,'unresolved');
 await fs.unlink(path.join(p,'old.txt'));await put(p,'other.txt',Buffer.from([0]));
 const second=await compareSourceSnapshot(root,scope,ctx,base);assert.equal(second.changes[0].kind,'deleted');
});
test('real inaccessible parent capability',async t=>{
 if(process.platform==='win32'){t.skip('POSIX permission bits do not establish Windows access denial');return;}
 const p=await fixture(t);await put(p,'locked/a.txt','x');const dir=path.join(p,'locked');
 try {
  await fs.chmod(dir,0);
  try {await fs.readdir(dir);t.skip('current identity can enumerate mode-000 directory');return;} catch(e){if(!['EACCES','EPERM'].includes(e.code))throw e;}
  const r=await compareSourceSnapshot(await resolveProjectRoot(p),scope,ctx,snapshot([file('locked/a.txt')]));assert.equal(r.changes[0].kind,'unresolved');
 } finally {await fs.chmod(dir,0o700);}
});
test('real readable but unsearchable parent cannot prove absence',async t=>{
 if(process.platform==='win32'){t.skip('POSIX directory permissions are unavailable on Windows');return;}
 const p=await fixture(t);const dir=path.join(p,'d');await fs.mkdir(dir);
 try {
  await fs.chmod(dir,0o400);
  try {await fs.readdir(dir);} catch(e) {if(['EACCES','EPERM'].includes(e.code)){t.skip('mode-0400 enumeration unavailable');return;}throw e;}
  try {await fs.lstat(path.join(dir,'a.txt'));assert.fail('unexpected existing candidate');} catch(e){
   if(e.code==='ENOENT'){t.skip('current identity can search mode-0400 directory');return;}
   if(!['EACCES','EPERM'].includes(e.code))throw e;
  }
  const r=await compareSourceSnapshot(await resolveProjectRoot(p),scope,ctx,snapshot([file('d/a.txt')]));
  assert.equal(r.changes[0].kind,'unresolved');
 } finally {await fs.chmod(dir,0o700);}
});
test('real FIFO replacement capability',async t=>{
 if(process.platform==='win32'){t.skip('POSIX FIFO is unavailable on Windows');return;}
 const p=await fixture(t);const {spawnSync}=require('node:child_process');
 const result=spawnSync('mkfifo',[path.join(p,'old.txt')],{timeout:3000,encoding:'utf8'});
 if(result.error?.code==='ENOENT'){t.skip('mkfifo is unavailable');return;}
 assert.ifError(result.error);assert.equal(result.status,0,`mkfifo failed: ${result.stderr}`);
 const code=`const assert=require('node:assert/strict');
 const {resolveProjectRoot}=require(${JSON.stringify(require.resolve('../dist/infrastructure/paths'))});
 const {compareSourceSnapshot}=require(${JSON.stringify(require.resolve('../dist/source/comparison'))});
 (async()=>{const r=await compareSourceSnapshot(await resolveProjectRoot(process.argv[1]),${JSON.stringify(scope)},${JSON.stringify(ctx)},${JSON.stringify(snapshot([file('old.txt')]))});assert.equal(r.changes.find(c=>c.path==='old.txt').kind,'unresolved');})().catch(e=>{console.error(e);process.exitCode=1;});`;
 const child=spawnSync(process.execPath,['-e',code,p],{timeout:5000,encoding:'utf8'});
 assert.ifError(child.error);assert.equal(child.status,0,`FIFO comparison failed: ${child.stderr}`);
});
test('case-variant replacement is unresolved and does not imply deletion',async t=>{
 const p=await fixture(t);await put(p,'Case.txt','x');const r=await compareSourceSnapshot(await resolveProjectRoot(p),scope,ctx,snapshot([file('case.txt')]));
 assert.equal(r.changes.find(c=>c.path==='case.txt').kind,'unresolved');
});
test('changed ancestor during enumeration cannot prove deletion; unrelated paths remain comparable',async t=>{
 const p=await fixture(t); await put(p,'d/a.txt','x'); await fs.mkdir(path.join(p,'dog')); await put(p,'same.txt','x');
 const root=await resolveProjectRoot(p);
 const result=await compareSourceSnapshot(root,scope,ctx,snapshot([file('d/a.txt'),file('dog/missing.txt'),file('missing.txt'),file('same.txt')]),{beforeEnumerate:async d=>{
  if(d==='d'){await fs.rename(path.join(p,'d'),path.join(p,'old-d'));await fs.mkdir(path.join(p,'d'));}
 }});
 assert.equal(result.discovery_incomplete,true);
 assert.equal(result.changes.find(c=>c.path==='d/a.txt').kind,'unresolved');
 assert.equal(result.changes.find(c=>c.path==='dog/missing.txt').kind,'deleted');
 assert.equal(result.changes.find(c=>c.path==='missing.txt').kind,'deleted');
 assert.equal(result.changes.find(c=>c.path==='same.txt').kind,'unchanged');
});
test('synthetic candidate metadata denial does not prove absence',async t=>{
 const p=await fixture(t);await fs.mkdir(path.join(p,'d'));const root=await resolveProjectRoot(p),session=await captureRoot(root);
 const original=fs.lstat; let called=false;
 try {
  fs.lstat=async (target,...args)=>{if(target===path.join(session.root.canonical,'d','a.txt')){called=true;throw Object.assign(new Error('private'),{code:'EACCES'});}return original(target,...args);};
  assert.equal(await probeAbsence(session.root,session.identity,scope,'d/a.txt'),false);
  assert.equal(called,true);
 } finally {fs.lstat=original;}
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {resolveProjectRoot} = require('../dist/infrastructure/paths');
const {scanSourceInventory} = require('../dist/source/inventory');
const {validateSourceInventory, validateSourceInventoryForPersistence} = require('../dist/source/state-validation');
const {serializeYaml, parseYaml} = require('../dist/infrastructure/yaml');
const scope = {include:['**'], exclude:[]};
const hash = s => 'sha256:' + crypto.createHash('sha256').update(s).digest('hex');
async function fixture(t) { const p = await fs.mkdtemp(path.join(os.tmpdir(),'ip04a-')); t.after(() => fs.rm(p,{recursive:true,force:true})); return p; }
async function put(root, name, bytes) { const p = path.join(root,...name.split('/')); await fs.mkdir(path.dirname(p),{recursive:true}); await fs.writeFile(p,bytes); }
test('inventory selects nested files, prunes protected subtrees, hashes bytes and reports exclusions', async t => {
 const p = await fixture(t);
 for (const [n,b] of Object.entries({'src/main.cs':'hello\n','src/a.ts':'hello\r\n','src/e.txt':'','src/z.custom':'متن','src/test/a.test.js':'ok','src/migrations/1.sql':'sql','src/p.csproj':'<x/>','src/picture.png':'binary','src/fake.txt':'%PDF-x','src/invalid.txt':Buffer.from([255]),'.SSH/hidden.txt':'secret','node_modules/pkg/x.js':'ignored','src/.visible.txt':'hidden'})) await put(p,n,b);
 const root = await resolveProjectRoot(p); const accessed=[];
 const result = await scanSourceInventory(root,scope,{beforeEnumerate:d=>accessed.push('dir:'+d),beforeRead:f=>accessed.push('read:'+f)});
 assert.equal(result.complete,true); assert.equal(result.exclusions.mandatory,1); assert.equal(result.exclusions.development,1); assert.equal(result.exclusions.binary,3);
 assert.ok(!accessed.some(x=>/\.SSH|node_modules|picture\.png/.test(x)));
 assert.deepEqual(result.files.map(x=>x.path),['src/a.ts','src/e.txt','src/main.cs','src/migrations/1.sql','src/p.csproj','src/test/a.test.js','src/z.custom']);
 assert.equal(result.files.find(x=>x.path==='src/e.txt').hash,hash('')); assert.equal(result.files.find(x=>x.path==='src/main.cs').hash,hash('hello\n'));
 assert.notEqual(result.files[0].hash,result.files.find(x=>x.path==='src/main.cs').hash);
 assert.deepEqual(await scanSourceInventory(root,scope),result);
 assert.deepEqual(JSON.parse(JSON.stringify(validateSourceInventory(parseYaml(serializeYaml(result))))),result);
 assert.ok(validateSourceInventoryForPersistence(result));
});
test('deep includes, empty scope and directory exclusion semantics', async t => {
 const p=await fixture(t); await put(p,'a/b/c.ts','x'); await put(p,'a/b/d.js','x'); const root=await resolveProjectRoot(p);
 let result=await scanSourceInventory(root,{include:['a/b/*.ts'],exclude:['a']}); assert.deepEqual(result.files.map(f=>f.path),['a/b/c.ts']);
 result=await scanSourceInventory(root,{include:['a/**'],exclude:['a/**']}); assert.equal(result.files.length,0);
 const dirs=[]; result=await scanSourceInventory(root,{include:[],exclude:[]},{beforeEnumerate:d=>dirs.push(d)}); assert.deepEqual(dirs,[]); assert.equal(result.complete,true);
});
test('oversize and simulated read failures retain identities; gaps do not imply absence', async t => {
 const p=await fixture(t); await put(p,'big.txt',Buffer.alloc(1048577,65)); await put(p,'limit.txt',Buffer.alloc(1048576,65)); await put(p,'lost.txt','a'); await put(p,'denied.txt','a'); await put(p,'gap/a.txt','a');
 const root=await resolveProjectRoot(p);
 const result=await scanSourceInventory(root,scope,{beforeEnumerate:d=>{if(d==='gap') throw Object.assign(new Error('secret absolute path'),{code:'EACCES'});},beforeRead:async f=>{if(f==='lost.txt') await fs.unlink(path.join(p,f)); if(f==='denied.txt') throw Object.assign(new Error(),{code:'EACCES'});}});
 assert.equal(result.complete,false); assert.deepEqual(result.issues,[{code:'directory_inaccessible',path:'gap'}]);
 for (const [name,status] of [['big.txt','oversized'],['lost.txt','disappeared'],['denied.txt','unreadable'],['limit.txt','hashed']]) { const f=result.files.find(x=>x.path===name); assert.equal(f.read_status,status); if(status!=='hashed') assert.equal(f.hash,undefined); }
 assert.ok(!JSON.stringify(result).includes('secret absolute path'));
});
test('raw bytes, BOM and timestamps determine hashes', async t=>{
 const p=await fixture(t); await put(p,'a.txt','abc'); await put(p,'b.txt','abc'); await put(p,'bom.txt',Buffer.from([239,187,191,97,98,99])); const root=await resolveProjectRoot(p);
 const first=await scanSourceInventory(root,scope); assert.equal(first.files[0].hash,hash('abc')); assert.equal(first.files[0].hash,first.files[1].hash); assert.notEqual(first.files[0].hash,first.files[2].hash);
 const stat=await fs.stat(path.join(p,'a.txt')); await fs.writeFile(path.join(p,'a.txt'),'xyz'); await fs.utimes(path.join(p,'a.txt'),stat.atime,stat.mtime);
 const second=await scanSourceInventory(root,scope); assert.equal(second.files[0].hash,hash('xyz')); assert.equal(await fs.readFile(path.join(p,'a.txt'),'utf8'),'xyz');
});
test('links are rejected when creation is available', async t=>{
 const p=await fixture(t); await put(p,'real/a.txt','x');
 try { await fs.symlink(path.join(p,'real'),path.join(p,'link'),'junction'); await fs.symlink(path.join(p,'real','a.txt'),path.join(p,'linkfile'),'file'); } catch(e) { t.skip('link creation unavailable: '+e.code); return; }
 const result=await scanSourceInventory(await resolveProjectRoot(p),scope); assert.equal(result.exclusions.linked,2); assert.deepEqual(result.files.map(f=>f.path),['real/a.txt']);
});
test('validation rejects inconsistent input and preserves caller state', async t=>{
 const p=await fixture(t); await put(p,'a.txt','x'); const value=await scanSourceInventory(await resolveProjectRoot(p),scope); const copy=JSON.stringify(value); validateSourceInventory(value); assert.equal(JSON.stringify(value),copy);
 for (const mutate of [v=>v.files.push({...v.files[0]}),v=>v.files[0].path='../bad',v=>v.files[0].hash='sha256:bad',v=>v.files[0].read_status='unreadable',v=>v.scope_fingerprint=hash('bad'),v=>v.complete=false,v=>v.unknown=true,v=>v.exclusions.unsafe=1,v=>v.schema_version=2]) { const v=JSON.parse(copy); mutate(v); assert.throws(()=>validateSourceInventory(v), e=>['INVALID_CONTRACT','UNSUPPORTED_SCHEMA_VERSION'].includes(e.code)); }
 const collision=JSON.parse(copy); collision.files=[{...collision.files[0],path:'A/a.txt'},{...collision.files[0],path:'a/b.txt'}]; assert.throws(()=>validateSourceInventory(collision));
 const huge=JSON.parse(copy); huge.files=[]; for(let i=0;i<1500;i++) huge.files.push({...value.files[0],path:`f${String(i).padStart(4,'0')}.txt`}); assert.equal(huge.files.length,1500); assert.throws(()=>validateSourceInventoryForPersistence(huge),e=>e.code==='NOT_PERSISTABLE'); assert.equal(huge.files.length,1500);
});
test('development categories are independent and protected entries are never entered', async t=>{
 const p=await fixture(t); for (const n of ['node_modules/x.txt','bin/x.txt','obj/x.txt','dist/x.txt','.cache/x.txt','secrets/x.txt','a/.AwS/x.txt']) await put(p,n,'x'); const root=await resolveProjectRoot(p);
 let result=await scanSourceInventory(root,{include:['**','**/.*','**/.*/**'],exclude:[]}); assert.equal(result.exclusions.development,5); assert.equal(result.exclusions.mandatory,2);
 const calls=[]; result=await scanSourceInventory(root,{include:['**','**/.*','**/.*/**'],exclude:[],development_exclusions:[]},{beforeEnumerate:d=>calls.push(d),beforeRead:f=>calls.push(f)});
 assert.equal(result.exclusions.development,0); assert.equal(result.exclusions.mandatory,2); assert.ok(!calls.some(s=>/secrets|\.AwS/i.test(s))); assert.ok(result.files.some(f=>f.path==='bin/x.txt'));
 result=await scanSourceInventory(root,{include:['**'],exclude:[],development_exclusions:['bin']}); assert.equal(result.exclusions.development,1); assert.ok(result.files.some(f=>f.path==='node_modules/x.txt'));
});
test('invalid portable names produce discovery gaps when the filesystem permits them', async t=>{
 const p=await fixture(t); try { await put(p,'bad:name','x'); } catch(e) { if(['EINVAL','ENOENT','EPERM'].includes(e.code)){t.skip('filesystem does not permit colon in a name: '+e.code);return;} throw e; }
 if (!(await fs.readdir(p)).includes('bad:name')) { t.skip('filesystem does not expose a colon name as a directory entry'); return; }
 const result=await scanSourceInventory(await resolveProjectRoot(p),scope); assert.equal(result.complete,false); assert.ok(result.issues.some(i=>i.code==='unsafe_path'));
});
test('directory disappearance and metadata uncertainty are not empty directories', async t=>{
 const p=await fixture(t); await put(p,'gone/x.txt','x'); const root=await resolveProjectRoot(p);
 const result=await scanSourceInventory(root,scope,{beforeEnumerate:d=>{if(d==='gone') throw Object.assign(new Error(),{code:'ENOENT'});}});
 assert.equal(result.complete,false); assert.deepEqual(result.issues,[{code:'directory_disappeared',path:'gone'}]);
});
test('persistence byte limit and schema errors are controlled', async t=>{
 const p=await fixture(t); await put(p,'x.txt','x'); const input=await scanSourceInventory(await resolveProjectRoot(p),scope); const v=JSON.parse(JSON.stringify(input));
 v.files[0].path='a'.repeat(1048576)+'.txt'; assert.throws(()=>validateSourceInventoryForPersistence(v),e=>e.code==='NOT_PERSISTABLE');
 const bad=JSON.parse(JSON.stringify(input)); bad.files[0].unexpected='secret text'; assert.throws(()=>validateSourceInventory(bad),e=>e.code==='INVALID_CONTRACT'&&!e.message.includes('secret text'));
});
test('large scan retains every observation even when contract and persistence boundaries cannot represent it', async t=>{
 const p=await fixture(t); for(let d=0;d<20;d++){const dir=path.join(p,`d${String(d).padStart(2,'0')}`);await fs.mkdir(dir);for(let n=0;n<50;n++)await fs.writeFile(path.join(dir,`f${String(n).padStart(2,'0')}.txt`),'x');}
 const result=await scanSourceInventory(await resolveProjectRoot(p),scope); assert.equal(result.complete,true); assert.equal(result.files.length,1000); assert.throws(()=>validateSourceInventory(result),e=>e.code==='INVALID_CONTRACT'); assert.throws(()=>validateSourceInventoryForPersistence(result),e=>e.code==='NOT_PERSISTABLE'); assert.equal(result.files.length,1000); await assert.rejects(fs.stat(path.join(p,'.harness')),{code:'ENOENT'});
});
test('empty projects and failed root enumeration are distinct', async t=>{
 const p=await fixture(t); const root=await resolveProjectRoot(p); const empty=await scanSourceInventory(root,scope); assert.equal(empty.complete,true); assert.deepEqual(empty.files,[]);
 await assert.rejects(scanSourceInventory(root,scope,{beforeEnumerate:()=>{throw Object.assign(new Error('private path'),{code:'EACCES'});}}),e=>e.code==='DIRECTORY_READ_FAILURE'&&!e.message.includes('private path'));
});
test('configured and mandatory exclusions prevent content reads even with explicit includes', async t=>{
 const p=await fixture(t); await put(p,'safe/denied.ts','x'); await put(p,'safe/allowed.ts','x'); await put(p,'secrets/token.txt','x'); await put(p,'.env','x'); const reads=[], dirs=[];
 const result=await scanSourceInventory(await resolveProjectRoot(p),{include:['**','.env'],exclude:['safe/denied.ts']},{beforeRead:f=>reads.push(f),beforeEnumerate:d=>dirs.push(d)});
 assert.deepEqual(reads,['safe/allowed.ts']); assert.ok(!dirs.includes('secrets')); assert.equal(result.exclusions.configured,1); assert.equal(result.exclusions.mandatory,2);
});
test('validation rejects impossible source observations', async t=>{
 const p=await fixture(t); await put(p,'x.txt','x'); const result=await scanSourceInventory(await resolveProjectRoot(p),scope);
 for(const mutate of [v=>{v.files[0].path='x.png';v.files[0].language='unknown';},v=>v.files[0].size_bytes=1048577,v=>{v.files[0].read_status='hashed';delete v.files[0].hash;},v=>v.issues.push({code:'directory_failure',path:'x'}),v=>{v.files[0].path='\ud800';}]){const v=JSON.parse(JSON.stringify(result));mutate(v);assert.throws(()=>validateSourceInventory(v));}
});
test('invalid UTF-8 filenames are never opened as source', async t=>{
 if(process.platform==='win32'){t.skip('raw POSIX byte filenames are unavailable on Windows');return;}
 const p=await fixture(t), name=Buffer.from([0xff]);
 try {await fs.writeFile(Buffer.concat([Buffer.from(p+path.sep),name]),'x');}
 catch(e) {if(e.code==='EILSEQ'){t.skip('filesystem rejects invalid UTF-8 filename bytes: EILSEQ');return;} throw e;}
 assert.ok((await fs.readdir(p,{encoding:'buffer'})).some(entry=>entry.equals(name)), 'directory must expose the raw-byte filename');
 const reads=[]; const result=await scanSourceInventory(await resolveProjectRoot(p),scope,{beforeRead:f=>reads.push(f)});
 assert.equal(result.complete,false); assert.equal(result.exclusions.unsafe,1); assert.deepEqual(result.issues,[{code:'unsafe_path'}]); assert.deepEqual(result.files,[]); assert.deepEqual(reads,[]);
});
test('POSIX FIFO special files are never opened as source', async t=>{
 if(process.platform==='win32'){t.skip('POSIX FIFO is unavailable on Windows');return;}
 const {spawnSync}=require('node:child_process'); const p=await fixture(t);
 const mk=spawnSync('mkfifo',[path.join(p,'pipe')],{timeout:3000,encoding:'utf8'});
 assert.ifError(mk.error); assert.equal(mk.status,0,`mkfifo failed: ${mk.stderr}`);
 const code=`const assert=require('node:assert/strict');
 const {scanSourceInventory}=require(${JSON.stringify(require.resolve('../dist/source/inventory'))});
 const {resolveProjectRoot}=require(${JSON.stringify(require.resolve('../dist/infrastructure/paths'))});
 (async()=>{const reads=[]; const result=await scanSourceInventory(await resolveProjectRoot(process.argv[1]),{include:['**'],exclude:[]},{beforeRead:f=>reads.push(f)});
 assert.equal(result.complete,true); assert.equal(result.exclusions.nonregular,1); assert.deepEqual(result.files,[]); assert.deepEqual(reads,[]);})().catch(e=>{console.error(e);process.exitCode=1;});`;
 const child=spawnSync(process.execPath,['-e',code,p],{timeout:5000,encoding:'utf8'});
 assert.ifError(child.error); assert.equal(child.status,0,`FIFO scan failed: ${child.stderr}`);
});
test('outside directory link is never traversed when link creation is available', async t=>{
 const p=await fixture(t), external=await fixture(t); await put(external,'outside.txt','x');
 try {await fs.symlink(external,path.join(p,'outside'),'junction');}catch(e){t.skip('link creation unavailable: '+e.code);return;}
 const dirs=[]; const result=await scanSourceInventory(await resolveProjectRoot(p),scope,{beforeEnumerate:d=>dirs.push(d)}); assert.equal(result.exclusions.linked,1); assert.deepEqual(result.files,[]); assert.ok(!dirs.includes('outside'));
});
test('case collision helper is independently exercised on all filesystems', ()=>{
 const {matchingCaseEntries}=require('../dist/infrastructure/paths'); assert.deepEqual(matchingCaseEntries(['File','file','other'],'FILE'),['File','file']);
});
for(const kind of ['file','directory']) test(`case-only ${kind} collision on capable filesystems`,async t=>{
 const p=await fixture(t); if(kind==='file'){await fs.writeFile(path.join(p,'Thing.txt'),'a');await fs.writeFile(path.join(p,'thing.txt'),'b');}else{await fs.mkdir(path.join(p,'Thing'));try{await fs.mkdir(path.join(p,'thing'));}catch(e){if(e.code!=='EEXIST')throw e;}}
 const entries=await fs.readdir(p); if(!entries.includes('Thing'+(kind==='file'?'.txt':''))||!entries.includes('thing'+(kind==='file'?'.txt':''))){t.skip('filesystem does not expose distinct case-only names');return;}
 const result=await scanSourceInventory(await resolveProjectRoot(p),scope); assert.equal(result.complete,false); assert.ok(result.issues.some(i=>i.code==='case_collision')); assert.deepEqual(result.files,[]);
});
test('root and scope input mutation cannot redirect an in-progress scan',async t=>{
 const a=await fixture(t),b=await fixture(t); await put(a,'x.txt','origin');await put(b,'x.txt','external-contents'); const root=await resolveProjectRoot(a),other=await resolveProjectRoot(b), input={include:['**'],exclude:[]};
 const result=await scanSourceInventory(root,input,{beforeEnumerate:()=>{root.canonical=other.canonical;input.include.length=0;input.exclude.push('**');}});
 assert.equal(result.complete,true); assert.equal(result.files[0].hash,hash('origin')); assert.deepEqual(result.scope.include,['**']);
});
test('Unicode filename decoding preserves leading BOM and supplementary characters',async t=>{
 const p=await fixture(t); const names=['\ufeffleading.txt','space é 😀.txt']; for(const n of names)await put(p,n,'text'); const exposed=await fs.readdir(p); const root=await resolveProjectRoot(p),result=await scanSourceInventory(root,scope);
 assert.equal(exposed.length,2); assert.ok(exposed.includes('\ufeffleading.txt')); assert.ok(exposed.some(n=>n.includes('😀'))); assert.equal(result.complete,true); assert.deepEqual(result.files.map(f=>f.path).sort(),exposed.sort()); for(const f of result.files) assert.equal(f.hash,hash('text'));
});
test('canonically distinct Unicode names are preserved when filesystem permits them',async t=>{
 const p=await fixture(t), names=['é.txt','e\u0301.txt']; for(const n of names) await put(p,n,'text'); const listed=await fs.readdir(p);
 if(!names.every(n=>listed.includes(n))){t.skip('filesystem does not expose distinct Unicode spellings');return;} const result=await scanSourceInventory(await resolveProjectRoot(p),scope); assert.deepEqual(result.files.map(f=>f.path).sort(),[...names].sort());
});
test('aggregate binary exclusions alone cannot establish path-specific absence',async t=>{
 const a=await fixture(t),b=await fixture(t); await put(a,'a.txt',Buffer.from([0])); await put(b,'b.txt',Buffer.from([0]));
 const first=await scanSourceInventory(await resolveProjectRoot(a),scope),second=await scanSourceInventory(await resolveProjectRoot(b),scope);
 assert.deepEqual(first,second);assert.equal(first.complete,true);assert.equal(first.exclusions.binary,1);assert.deepEqual(first.files,[]);
});
test('missing and inaccessible resolution paths remain distinct',async t=>{
 const p=await fixture(t);await put(p,'sub/lost.txt','a');await put(p,'sub/denied.txt','a');await put(p,'sub/ambiguous.txt','a'); const root=await resolveProjectRoot(p), original=fs.readdir;let denials=0;
 try {
  const result=await scanSourceInventory(root,scope,{beforeRead:async f=>{
   if(f==='sub/ambiguous.txt') throw Object.assign(new Error(),{code:'FILE_NOT_FOUND'});
   if(f==='sub/lost.txt') await fs.unlink(path.join(p,'sub','lost.txt'));
   if(f==='sub/denied.txt'){fs.readdir=async function(dir,...args){if(denials<2 && String(dir)===path.join(root.canonical,'sub')) {denials++;throw Object.assign(new Error('private'),{code:'EACCES'});}return original.call(this,dir,...args);};}
  }});
  assert.equal(result.files.find(f=>f.path==='sub/ambiguous.txt').read_status,'unresolved');
  assert.equal(result.files.find(f=>f.path==='sub/denied.txt').read_status,'unresolved');
  assert.equal(result.files.find(f=>f.path==='sub/lost.txt').read_status,'disappeared');
 } finally {fs.readdir=original;}
});
for(const targetKind of ['external','internal']) test(`directory replacement with ${targetKind} link is never enumerated`,async t=>{
 const p=await fixture(t), external=await fixture(t); await put(p,'victim/original.txt','x');await put(p,'inside/sentinel.txt','safe');await put(external,'outside.txt','private');
 const root=await resolveProjectRoot(p), victim=path.join(root.canonical,'victim'),target=targetKind==='external'?external:path.join(root.canonical,'inside');
 const probe=path.join(root.canonical,'probe');try{await fs.symlink(target,probe,'junction');await fs.unlink(probe);}catch(e){t.skip('directory link creation unavailable: '+e.code);return;}
 const original=fs.readdir;let swapped=false, victimReads=0;
 try {fs.readdir=async function(dir,...args){if(swapped && String(dir)===victim) victimReads++;return original.call(this,dir,...args);};
  const result=await scanSourceInventory(root,scope,{beforeEnumerate:async d=>{if(d==='victim'){await fs.rename(victim,path.join(root.canonical,'moved'));await fs.symlink(target,victim,'junction');swapped=true;}}});
  assert.equal(victimReads,0); assert.equal(result.complete,false);assert.ok(result.issues.some(i=>i.path==='victim')); assert.ok(!result.files.some(f=>f.path==='victim/outside.txt'));
 } finally {fs.readdir=original;}
});
test('directory disappearance after authorization is a discovery gap',async t=>{
 const p=await fixture(t);await put(p,'victim/a.txt','x');const root=await resolveProjectRoot(p);
 const result=await scanSourceInventory(root,scope,{beforeEnumerate:async d=>{if(d==='victim')await fs.rm(path.join(root.canonical,'victim'),{recursive:true});}});
 assert.equal(result.complete,false);assert.deepEqual(result.issues,[{code:'directory_disappeared',path:'victim'}]);
});
test('root replacement during hook fails before directory enumeration',async t=>{
 const base=await fixture(t),external=await fixture(t);await put(base,'root/a.txt','x');await put(external,'external.txt','x');const root=await resolveProjectRoot(path.join(base,'root'));
 const probe=path.join(base,'probe');try{await fs.symlink(external,probe,'junction');await fs.unlink(probe);}catch(e){t.skip('directory link creation unavailable: '+e.code);return;}
 const original=fs.readdir;let swapped=false,rootReads=0;
 try {fs.readdir=async function(dir,...args){if(swapped && String(dir)===root.canonical)rootReads++;return original.call(this,dir,...args);};
  await assert.rejects(scanSourceInventory(root,scope,{beforeEnumerate:async d=>{if(d===''){await fs.rename(root.canonical,path.join(base,'old'));await fs.symlink(external,root.canonical,'junction');swapped=true;}}}),e=>e.code==='INVALID_PROJECT_ROOT');assert.equal(rootReads,0);
 } finally {fs.readdir=original;}
});
test('invalid scope fails before traversal hooks and source reads',async t=>{
 const p=await fixture(t); await put(p,'x.txt','x');let calls=0; const invalid={include:['**'],exclude:[],development_exclusions:new Array(1)};
 await assert.rejects(scanSourceInventory(await resolveProjectRoot(p),invalid,{beforeEnumerate:()=>calls++,beforeRead:()=>calls++}),e=>e.code==='INVALID_CONFIG'); assert.equal(calls,0);
});
test('root replaced by another real directory during a read fails closed',async t=>{
 const base=await fixture(t); await put(base,'root/a.txt','original');await put(base,'replacement/a.txt','replacement');const root=await resolveProjectRoot(path.join(base,'root'));
 await assert.rejects(scanSourceInventory(root,scope,{beforeRead:async()=>{await fs.rename(root.canonical,path.join(base,'old'));await fs.rename(path.join(base,'replacement'),root.canonical);}}),e=>e.code==='INVALID_PROJECT_ROOT');
});
for(const code of ['ENOENT','EACCES']) test(`root replacement with rejecting read hook ${code} fails`,async t=>{
 const base=await fixture(t); await put(base,'root/a.txt','original'); await put(base,'replacement/b.txt','other'); const root=await resolveProjectRoot(path.join(base,'root'));
 await assert.rejects(scanSourceInventory(root,scope,{beforeRead:async()=>{await fs.rename(root.canonical,path.join(base,'old'));await fs.rename(path.join(base,'replacement'),root.canonical);throw Object.assign(new Error('private data'),{code});}}),e=>e.code==='INVALID_PROJECT_ROOT'&&!e.message.includes('private data'));
});
test('rejecting nested enumeration hook cannot hide root replacement or enumerate replacement',async t=>{
 const base=await fixture(t); await put(base,'root/nested/a.txt','a'); await put(base,'replacement/b.txt','b'); const root=await resolveProjectRoot(path.join(base,'root')); const original=fs.readdir;let replaced=false,reads=0;
 try {fs.readdir=async function(dir,...args){if(replaced) reads++;return original.call(this,dir,...args);};
  await assert.rejects(scanSourceInventory(root,scope,{beforeEnumerate:async d=>{if(d==='nested'){await fs.rename(root.canonical,path.join(base,'old'));await fs.rename(path.join(base,'replacement'),root.canonical);replaced=true;throw Object.assign(new Error(),{code:'EACCES'});}}}),e=>e.code==='INVALID_PROJECT_ROOT');assert.equal(reads,0);
 } finally {fs.readdir=original;}
});
test('root failure in actual absence verification propagates',async t=>{
 const base=await fixture(t);await put(base,'root/a.txt','original');await put(base,'replacement/b.txt','b');const root=await resolveProjectRoot(path.join(base,'root'));const original=fs.lstat;let checks=0,replaced=false;
 try {await assert.rejects(scanSourceInventory(root,scope,{beforeRead:()=>{fs.lstat=async function(p,...args){if(String(p)===root.canonical && ++checks===2){await fs.rename(root.canonical,path.join(base,'old'));await fs.rename(path.join(base,'replacement'),root.canonical);replaced=true;}return original.call(this,p,...args);};throw Object.assign(new Error(),{code:'ENOENT'});}}),e=>e.code==='INVALID_PROJECT_ROOT');assert.equal(replaced,true);assert.ok(checks>=2);
 } finally {fs.lstat=original;}
});
test('empty scope checks root again before returning',async t=>{
 const base=await fixture(t);await put(base,'root/a.txt','a');await put(base,'replacement/b.txt','b');const root=await resolveProjectRoot(path.join(base,'root'));const original=fs.lstat;let checks=0,replaced=false;
 try {fs.lstat=async function(p,...args){if(String(p)===root.canonical && ++checks===4){await fs.rename(root.canonical,path.join(base,'old'));await fs.rename(path.join(base,'replacement'),root.canonical);replaced=true;}return original.call(this,p,...args);};
  await assert.rejects(scanSourceInventory(root,{include:[],exclude:[]}),e=>e.code==='INVALID_PROJECT_ROOT');assert.equal(replaced,true);
 } finally {fs.lstat=original;}
});
test('rejecting root enumeration hook propagates root replacement',async t=>{
 const base=await fixture(t); await put(base,'root/a.txt','a'); await put(base,'replacement/b.txt','b'); const root=await resolveProjectRoot(path.join(base,'root')); const original=fs.readdir;let replaced=false,reads=0;
 try {fs.readdir=async function(dir,...args){if(replaced) reads++;return original.call(this,dir,...args);};
  await assert.rejects(scanSourceInventory(root,scope,{beforeEnumerate:async()=>{await fs.rename(root.canonical,path.join(base,'old'));await fs.rename(path.join(base,'replacement'),root.canonical);replaced=true;throw Object.assign(new Error(),{code:'ENOENT'});}}),e=>e.code==='INVALID_PROJECT_ROOT');assert.equal(reads,0);
 } finally {fs.readdir=original;}
});

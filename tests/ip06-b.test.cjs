const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {resolveProjectRoot,resolveRelative}=require('../dist/infrastructure/paths');
const {loadKnowledgeRepository,KNOWLEDGE_MAX_RECORDS,KNOWLEDGE_MAX_ENTRIES,KNOWLEDGE_MAX_BYTES}=require('../dist/knowledge/repository');
const dirs=['architecture','capabilities','features','requirements','decisions','apis','database/entities','database/tables','database/mappings','database/migrations','database/procedures','graph'];
async function fixture(t) {const root=await fs.mkdtemp(path.join(os.tmpdir(),'ip06b-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));return root;}
async function layout(root){for(const dir of dirs) await fs.mkdir(path.join(root,'project-knowledge',dir),{recursive:true});await fs.copyFile('tests/fixtures/valid/project.yaml',path.join(root,'project-knowledge/global.yaml'));}
const checkFailure=(result,status)=>{assert.equal(result.status,status,JSON.stringify(result));assert.equal('index' in result,false);};

test('absence requires a successful path-specific lookup and is sanitized',async t=>{
 const root=await fixture(t), resolved=await resolveProjectRoot(root), original=fs.lstat;
 const candidate=path.join(resolved.canonical,'project-knowledge');
 assert.equal((await loadKnowledgeRepository(resolved)).status,'missing');
 fs.lstat=async function(p,...args){if(String(p)===candidate){const e=new Error('sensitive path');e.code='EACCES';throw e;}return original.call(this,p,...args);};
 try { const r=await loadKnowledgeRepository(resolved);checkFailure(r,'inaccessible');assert.equal(r.code,'absence_unproven');assert.equal(JSON.stringify(r).includes(root),false); }
 finally {fs.lstat=original;}
});

test('readable but nonsearchable directory cannot prove absence when capability exists',async t=>{
 if(process.platform==='win32') return t.skip('POSIX directory permissions unavailable on Windows');
 const root=await fixture(t), resolved=await resolveProjectRoot(root);
 try {
  await fs.chmod(root,0o400); let listed=false,denied=false;
  try {await fs.readdir(root);listed=true;} catch {}
  try {await fs.lstat(path.join(root,'project-knowledge'));} catch(e) {denied=e.code==='EACCES';}
  if(!listed || !denied) return t.skip('current user/filesystem does not enforce readable but nonsearchable directory');
  checkFailure(await loadKnowledgeRepository(resolved),'inaccessible');
 } finally {await fs.chmod(root,0o700);}
});

test('missing global and directories are only incomplete after lookup',async t=>{
 const root=await fixture(t); await layout(root); const p=await resolveProjectRoot(root),global=path.join(p.canonical,'project-knowledge/global.yaml');
 await fs.rm(global);checkFailure(await loadKnowledgeRepository(p),'incomplete');
 const original=fs.lstat; fs.lstat=async function(name,...args){if(String(name)===global){const e=new Error('secret');e.code='EACCES';throw e;}return original.call(this,name,...args);};
 try {checkFailure(await loadKnowledgeRepository(p),'inaccessible');} finally {fs.lstat=original;}
});

test('known file changes, candidate replacement and parent replacement invalidate collection',async t=>{
 const root=await fixture(t); await layout(root); const p=await resolveProjectRoot(root),base=path.join(root,'project-knowledge'), global=path.join(base,'global.yaml');
 const first=await loadKnowledgeRepository(p,{beforeFinish:()=>fs.appendFile(global,'\n')});checkFailure(first,'inaccessible');
 const second=await loadKnowledgeRepository(p,{beforeRead:async id=>{if(id.endsWith('/global.yaml')) {await fs.rename(global,global+'.old');await fs.copyFile(global+'.old',global);}}});checkFailure(second,'inaccessible');
 await fs.rm(global+'.old');
 const dir=path.join(base,'requirements');
 const third=await loadKnowledgeRepository(p,{beforeRead:async id=>{if(id.endsWith('/global.yaml')) {await fs.rename(dir,dir+'.old');await fs.mkdir(dir);}}});checkFailure(third,'inaccessible');
});

test('root replacement is detected before reading',async t=>{
 const container=await fixture(t), root=path.join(container,'project');await fs.mkdir(root);await layout(root);const p=await resolveProjectRoot(root);
 const r=await loadKnowledgeRepository(p,{beforeRead:async()=>{await fs.rename(root,root+'.old');await fs.mkdir(root);}});checkFailure(r,'inaccessible');
});

test('protected and unrelated content is never opened; graph content is ignored',async t=>{
 const root=await fixture(t);await layout(root);const p=await resolveProjectRoot(root), base=path.join(p.canonical,'project-knowledge');
 await fs.writeFile(path.join(root,'unrelated-source.txt'),'secret');await fs.writeFile(path.join(base,'graph/relationships.yaml'),'not: [valid');
 const protectedFile=path.join(base,'requirements/credentials.yaml');await fs.writeFile(protectedFile,'secret');
 const original=fs.open, opened=[];fs.open=async function(name,...args){opened.push(String(name));return original.call(this,name,...args);};
 try {checkFailure(await loadKnowledgeRepository(p),'invalid');assert.ok(!opened.includes(protectedFile));assert.ok(!opened.some(x=>x.endsWith('unrelated-source.txt')||x.endsWith('relationships.yaml')));}
 finally {fs.open=original;}
 await fs.rm(protectedFile); opened.length=0; fs.open=async function(name,...args){opened.push(String(name));return original.call(this,name,...args);};
 try {assert.equal((await loadKnowledgeRepository(p)).status,'loaded'); assert.ok(!opened.some(x=>x.endsWith('unrelated-source.txt')||x.endsWith('relationships.yaml')));}
 finally {fs.open=original;}
});

test('invalid input, nested layout, unsupported schema and duplicate identical IDs fail closed',async t=>{
 const root=await fixture(t);await layout(root);const p=await resolveProjectRoot(root),dir=path.join(root,'project-knowledge/requirements'),f=path.join(dir,'a.yaml');
 await fs.writeFile(f,Buffer.from([0xff]));checkFailure(await loadKnowledgeRepository(p),'invalid');
 await fs.writeFile(f,'schema_version: 2\ntype: requirement\n');checkFailure(await loadKnowledgeRepository(p),'invalid');
 await fs.rm(f);await fs.mkdir(path.join(dir,'nested'));checkFailure(await loadKnowledgeRepository(p),'invalid');await fs.rm(path.join(dir,'nested'),{recursive:true});
 await fs.copyFile('tests/fixtures/valid/requirement.yaml',f);await fs.copyFile(f,path.join(dir,'b.yaml'));checkFailure(await loadKnowledgeRepository(p),'invalid');
});

test('record and discovery entry limits fail without returning an index',async t=>{
 const root=await fixture(t);await layout(root);const p=await resolveProjectRoot(root),dir=path.join(root,'project-knowledge/requirements');
 await Promise.all(Array.from({length:KNOWLEDGE_MAX_RECORDS-1},(_,i)=>fs.writeFile(path.join(dir,`r${String(i).padStart(4,'0')}.yaml`),'')));
 const exact=await loadKnowledgeRepository(p);checkFailure(exact,'limit');assert.equal(exact.code,'resource_limit');
 await fs.writeFile(path.join(dir,'r0999.yaml'),'');const r=await loadKnowledgeRepository(p);checkFailure(r,'limit');assert.equal(r.code,'records');
 // An independent project root demonstrates bounded discovery without parsing files.
 const other=path.join(root,'other');await fs.mkdir(other);
 await Promise.all(Array.from({length:KNOWLEDGE_MAX_ENTRIES},(_,i)=>fs.writeFile(path.join(other,`f${String(i).padStart(4,'0')}`),'')));
 const otherRoot=await resolveProjectRoot(other);assert.equal((await loadKnowledgeRepository(otherRoot)).status,'missing');
 await fs.writeFile(path.join(other,'extra'),'');const over=await loadKnowledgeRepository(otherRoot);checkFailure(over,'limit');assert.equal(over.code,'entries');
});
test('bounded path resolution and aggregate byte preflight enforce limits',async t=>{
 const root=await fixture(t); await layout(root); const p=await resolveProjectRoot(root),dir=path.join(root,'project-knowledge/requirements');
 await assert.rejects(resolveRelative(p,'project-knowledge/global.yaml',false,2),{code:'DIRECTORY_LIMIT'});
 const globalSize=(await fs.stat(path.join(root,'project-knowledge/global.yaml'))).size;
 const block=Buffer.alloc(1024*1024,0x78);
 for(let i=0;i<16;i++) await fs.writeFile(path.join(dir,`r${String(i).padStart(2,'0')}.yaml`),i===15?block.subarray(0,block.length-globalSize):block);
 let called=false;
 let result=await loadKnowledgeRepository(p,{beforeRead:()=>{called=true;throw Error('stop');}});
 assert.equal(called,true,'exact aggregate limit reaches read phase');checkFailure(result,'inaccessible');
 await fs.appendFile(path.join(dir,'r15.yaml'),'x'); called=false;
 result=await loadKnowledgeRepository(p,{beforeRead:()=>{called=true;}});checkFailure(result,'limit'); assert.equal(called,false);
 assert.equal(KNOWLEDGE_MAX_BYTES,16*1024*1024);
});

test('file link fails closed when creation is available',async t=>{
 const root=await fixture(t);await layout(root);const p=await resolveProjectRoot(root),dir=path.join(root,'project-knowledge/requirements');
 const link=path.join(dir,'link.yaml');
 try {await fs.symlink(path.resolve('tests/fixtures/valid/requirement.yaml'),link,'file');} catch(e) {if(['EPERM','EACCES','ENOSYS'].includes(e.code))return t.skip(`symlink creation unavailable: ${e.code}`);throw e;}
 assert.notEqual((await loadKnowledgeRepository(p)).status,'loaded');
});

test('stable load preserves existing files and creates no managed state',async t=>{
 const root=await fixture(t);await layout(root);const p=await resolveProjectRoot(root),global=path.join(root,'project-knowledge/global.yaml');
 const before=await fs.readFile(global);const a=await loadKnowledgeRepository(p),b=await loadKnowledgeRepository(p);
 assert.equal(a.status,'loaded');assert.equal(b.status,'loaded');assert.deepEqual(a.index.all(),b.index.all());assert.deepEqual(await fs.readFile(global),before);
 assert.deepEqual((await fs.readdir(root)).sort(),['project-knowledge']);
});
test('YAML structural excess is classified as a resource limit',async t=>{
 const root=await fixture(t); await layout(root); const p=await resolveProjectRoot(root), f=path.join(root,'project-knowledge/requirements/a.yaml');
 await fs.writeFile(f,'x: '+ '['.repeat(66)+'null'+']'.repeat(66)); checkFailure(await loadKnowledgeRepository(p),'limit');
});

test('inaccessible record directory fails closed where permissions are enforced',async t=>{
 if(process.platform==='win32')return t.skip('POSIX directory permissions unavailable on Windows');
 const root=await fixture(t);await layout(root);const p=await resolveProjectRoot(root),dir=path.join(root,'project-knowledge/requirements');
 try {await fs.chmod(dir,0);let denied=false;try{await fs.readdir(dir);}catch(e){denied=e.code==='EACCES';}if(!denied)return t.skip('current user/filesystem does not enforce directory access denial');checkFailure(await loadKnowledgeRepository(p),'inaccessible');}
 finally {await fs.chmod(dir,0o700);}
});

test('FIFO candidate is rejected promptly when supported',async t=>{
 if(process.platform==='win32')return t.skip('POSIX FIFO unavailable on Windows');
 const root=await fixture(t);await layout(root);const fifo=path.join(root,'project-knowledge/requirements/fifo.yaml');
 const mk=spawnSync('mkfifo',[fifo],{timeout:3000});if(mk.error?.code==='ENOENT')return t.skip('mkfifo unavailable');assert.equal(mk.status,0,String(mk.stderr));
 const script=`const {resolveProjectRoot}=require('./dist/infrastructure/paths'); const {loadKnowledgeRepository}=require('./dist/knowledge/repository'); (async()=>{const r=await loadKnowledgeRepository(await resolveProjectRoot(process.argv[1]));process.exitCode=r.status==='loaded'?2:0})().catch(()=>process.exitCode=3)`;
 const result=spawnSync(process.execPath,['-e',script,root],{cwd:process.cwd(),timeout:10000,encoding:'utf8'});assert.equal(result.error,undefined);assert.equal(result.status,0,result.stderr);
});

test('raw invalid UTF-8 filenames fail when supported',async t=>{
 const root=await fixture(t);await layout(root);const p=await resolveProjectRoot(root),dir=path.join(root,'project-knowledge/requirements');
 if(process.platform==='win32')return t.skip('raw POSIX byte filenames unavailable on Windows');
 const raw=Buffer.concat([Buffer.from(dir+path.sep),Buffer.from([0xff,0x2e,0x79,0x61,0x6d,0x6c])]);
 try {await fs.writeFile(raw,'secret');} catch(e) {if(e.code==='EILSEQ')return t.skip('filesystem rejects invalid UTF-8 filename: EILSEQ');throw e;}
 const names=await fs.readdir(dir,{encoding:'buffer'});assert.ok(names.some(x=>x.equals(Buffer.from([0xff,0x2e,0x79,0x61,0x6d,0x6c]))));
 const original=fs.open;let opened=false;fs.open=async function(name,...args){if(Buffer.isBuffer(name)&&name.equals(raw))opened=true;return original.call(this,name,...args);};
 try {checkFailure(await loadKnowledgeRepository(p),'invalid');assert.equal(opened,false);} finally {fs.open=original;await fs.unlink(raw);}
});

test('unsafe portable filename fails when supported',async t=>{
 if(process.platform==='win32')return t.skip('colon filenames unavailable on Windows');
 const root=await fixture(t);await layout(root);const p=await resolveProjectRoot(root),file=path.join(root,'project-knowledge/requirements/bad:name.yaml');
 await fs.writeFile(file,'secret');checkFailure(await loadKnowledgeRepository(p),'invalid');
});

test('directory link or junction target outside Knowledge is rejected without opening target',async t=>{
 const root=await fixture(t);await layout(root);const p=await resolveProjectRoot(root),dir=path.join(p.canonical,'project-knowledge/requirements'),outside=path.join(root,'outside');
 await fs.rename(dir,outside);await fs.writeFile(path.join(outside,'external.yaml'),'synthetic');
 try {await fs.symlink(outside,dir,process.platform==='win32'?'junction':'dir');} catch(e) {if(['EPERM','EACCES','ENOSYS'].includes(e.code))return t.skip(`directory link creation unavailable: ${e.code}`);throw e;}
 const original=fs.open;let opened=false;fs.open=async function(name,...args){if(String(name).endsWith('external.yaml'))opened=true;return original.call(this,name,...args);};
 try {const r=await loadKnowledgeRepository(p);checkFailure(r,'inaccessible');assert.equal(opened,false);} finally {fs.open=original;}
});

test('case mismatch and collision are rejected when filesystem permits them',async t=>{
 const root=await fixture(t);await layout(root);const p=await resolveProjectRoot(root),base=path.join(root,'project-knowledge');
 await fs.rename(path.join(base,'global.yaml'),path.join(base,'Global.yaml'));checkFailure(await loadKnowledgeRepository(p),'invalid');
 await fs.rename(path.join(base,'Global.yaml'),path.join(base,'global.yaml'));
 const dir=path.join(base,'requirements');await fs.writeFile(path.join(dir,'a.yaml'),'x');await fs.writeFile(path.join(dir,'A.yaml'),'x');
 const names=await fs.readdir(dir);if(names.length!==2)return t.skip('filesystem does not expose distinct case-only names');checkFailure(await loadKnowledgeRepository(p),'invalid');
});

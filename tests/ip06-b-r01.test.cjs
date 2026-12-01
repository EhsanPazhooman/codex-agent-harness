const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {spawnSync}=require('node:child_process');
const {resolveProjectRoot}=require('../dist/infrastructure/paths');
const {loadKnowledgeRepository,KNOWLEDGE_MAX_BYTES}=require('../dist/knowledge/repository');
const {validateKnowledgeForPersistence}=require('../dist/validation/validator');
const dirs=['architecture','capabilities','features','requirements','decisions','apis','database/entities','database/tables','database/mappings','database/migrations','database/procedures','graph'];
async function setup(t){const root=await fs.mkdtemp(path.join(os.tmpdir(),'ip06br01-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));for(const d of dirs)await fs.mkdir(path.join(root,'project-knowledge',d),{recursive:true});await fs.copyFile('tests/fixtures/valid/project.yaml',path.join(root,'project-knowledge/global.yaml'));return root;}

test('replacement after resolution is rejected before external handle reads',async t=>{
 const root=await setup(t),p=await resolveProjectRoot(root),base=path.join(p.canonical,'project-knowledge'),external=await fs.mkdtemp(path.join(os.tmpdir(),'ip06-external-')),probe=path.join(p.canonical,'link-probe');
 t.after(()=>fs.rm(external,{recursive:true,force:true}));await fs.writeFile(path.join(external,'global.yaml'),'external synthetic content');
 assert.ok(!path.relative(p.canonical,external).startsWith('project-knowledge') && path.relative(p.canonical,external).startsWith('..'));
 try {await fs.symlink(external,probe,process.platform==='win32'?'junction':'dir');await fs.unlink(probe);} catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code))return t.skip(`directory link unavailable: ${e.code}`);throw e;}
 const candidate=path.join(base,'global.yaml'),old=fs.lstat,oldOpen=fs.open;let armed=false,hits=0,swapped=false,reads=0,opened=false;
 fs.lstat=async function(name,...args){if(armed && String(name)===candidate && ++hits===2){await fs.rename(base,base+'-saved');await fs.symlink(external,base,process.platform==='win32'?'junction':'dir');swapped=true;}return old.call(this,name,...args);};
 fs.open=async function(name,...args){const h=await oldOpen.call(this,name,...args);if(swapped && String(name)===candidate){opened=true;const original=h.read.bind(h);h.read=async(...values)=>{reads++;return original(...values);};}return h;};
 try {const result=await loadKnowledgeRepository(p,{beforeRead:()=>{armed=true;}});assert.equal(swapped,true);assert.equal(opened,true);assert.equal(reads,0);assert.equal(result.status,'inaccessible');assert.equal('index' in result,false);}
 finally {fs.lstat=old;fs.open=oldOpen;}
});

test('non-resource serializer failure remains NOT_PERSISTABLE without being classified as a limit',async t=>{
 const root=await setup(t),p=await resolveProjectRoot(root),yaml=require('yaml');
 assert.equal((await loadKnowledgeRepository(p)).status,'loaded'); const old=yaml.stringify;let calls=0;
 yaml.stringify=()=>{calls++;throw Error('sensitive synthetic error');};
 try {const result=await loadKnowledgeRepository(p);assert.ok(calls>0);assert.deepEqual(result,{status:'invalid',code:'duplicate_or_invalid'});assert.equal(JSON.stringify(result).includes('sensitive'),false);
 const record={schema_version:1,id:'REQ-A',type:'requirement',title:'T',description:'D',evidence:[],status:'draft',acceptance_criteria:['C']};assert.throws(()=>validateKnowledgeForPersistence(record),e=>e.code==='NOT_PERSISTABLE'&&!e.message.includes('sensitive'));}
 finally {yaml.stringify=old;}
});

test('valid YAML with escaping expansion is a resource limit, not an invalid record',async t=>{
 const root=await setup(t),p=await resolveProjectRoot(root),f=path.join(root,'project-knowledge/requirements/r.yaml');
 const value='\\'.repeat(600000),record={schema_version:1,id:'REQ-EXPANSION',type:'requirement',title:'T',description:value,evidence:[],status:'draft',acceptance_criteria:['C']};
 assert.throws(()=>validateKnowledgeForPersistence(record),{code:'NOT_PERSISTABLE'});
 await fs.writeFile(f,`schema_version: 1\nid: REQ-EXPANSION\ntype: requirement\ntitle: T\ndescription: '${value}'\nevidence: []\nstatus: draft\nacceptance_criteria: [C]\n`);
 const result=await loadKnowledgeRepository(p);assert.deepEqual(result,{status:'limit',code:'structured_data'});
 await fs.copyFile('tests/fixtures/valid/requirement.yaml',f);assert.equal((await loadKnowledgeRepository(p)).status,'loaded');
 await fs.copyFile(f,path.join(root,'project-knowledge/requirements/duplicate.yaml'));assert.equal((await loadKnowledgeRepository(p)).status,'invalid');
});

const padded = (content,size) => {const bytes=Buffer.byteLength(content);assert.ok(bytes+2<=size);return content+'#'+'x'.repeat(size-bytes-2)+'\n';};
async function aggregateFixture(root) {
 const dir=path.join(root,'project-knowledge/requirements');const globalSize=(await fs.stat(path.join(root,'project-knowledge/global.yaml'))).size;
 for(let i=0;i<16;i++){const body=`schema_version: 1\nid: REQ-R${i}\ntype: requirement\ntitle: T\ndescription: D\nevidence: []\nstatus: draft\nacceptance_criteria: [C]\n`;await fs.writeFile(path.join(dir,`r${String(i).padStart(2,'0')}.yaml`),padded(body,i===15?1048576-globalSize:1048576));}
 return {file:path.join(dir,'r15.yaml'),remaining:1048576-globalSize};
}
test('exact aggregate input limit loads all 17 valid records and one byte over fails',async t=>{
 const root=await setup(t),p=await resolveProjectRoot(root),{file}=await aggregateFixture(root);
 const result=await loadKnowledgeRepository(p);assert.equal(result.status,'loaded');assert.equal(result.index.all().length,17);
 await fs.appendFile(file,'x');assert.deepEqual(await loadKnowledgeRepository(p),{status:'limit',code:'bytes'});
});

test('growth after handle stat is detected by actual bounded read loop',async t=>{
 const root=await setup(t),p=await resolveProjectRoot(root);await aggregateFixture(root);
 const file=path.join(p.canonical,'project-knowledge/requirements/r15.yaml'),remaining=(await fs.stat(file)).size,old=fs.open;let grown=false,bytes=0;
 fs.open=async function(name,...args){const h=await old.call(this,name,...args);if(String(name)===file){const read=h.read.bind(h);h.read=async(...values)=>{if(!grown){grown=true;await fs.appendFile(file,'x');}const r=await read(...values);bytes+=r.bytesRead;return r;};}return h;};
 try {const result=await loadKnowledgeRepository(p);assert.equal(grown,true);assert.equal(bytes,remaining+1);assert.deepEqual(result,{status:'limit',code:'resource_limit'});}
 finally {fs.open=old;}
});
test('exact per-file byte limit loads valid YAML and one byte over returns limit',async t=>{
 const root=await setup(t),p=await resolveProjectRoot(root),f=path.join(root,'project-knowledge/requirements/r.yaml');
 const body=await fs.readFile('tests/fixtures/valid/requirement.yaml','utf8');const text=padded(body,1024*1024);
 await fs.writeFile(f,text);assert.equal((await fs.stat(f)).size,1048576);
 const exact=await loadKnowledgeRepository(p);assert.equal(exact.status,'loaded');assert.equal(exact.index.byType('requirement').length,1);
 await fs.appendFile(f,'x');const over=await loadKnowledgeRepository(p);assert.deepEqual(over,{status:'limit',code:'bytes'});
});

test('candidate growth beyond remaining aggregate bytes is rejected by bounded read',async t=>{
 const root=await setup(t),p=await resolveProjectRoot(root),dir=path.join(root,'project-knowledge/requirements');
 const globalSize=(await fs.stat(path.join(root,'project-knowledge/global.yaml'))).size;
 for(let i=0;i<16;i++){
  const body=`schema_version: 1\nid: REQ-R${i}\ntype: requirement\ntitle: T\ndescription: D\nevidence: []\nstatus: draft\nacceptance_criteria: [C]\n`;
  const size=i===15?1024*1024-globalSize-10:1024*1024;
  await fs.writeFile(path.join(dir,`r${String(i).padStart(2,'0')}.yaml`),padded(body,size));
 }
 let grown=false;const result=await loadKnowledgeRepository(p,{beforeRead:async identity=>{if(identity.endsWith('/r15.yaml')){grown=true;await fs.appendFile(path.join(dir,'r15.yaml'),'x'.repeat(11));}}});
 assert.equal(grown,true,'all preflight checks and earlier reads reached final candidate');
 assert.ok((await fs.stat(path.join(dir,'r15.yaml'))).size<=1048576);
 assert.deepEqual(result,{status:'limit',code:'resource_limit'});assert.equal('index' in result,false);
});

test('FIFO replacement during loading is rejected without blocking or FIFO reads',async t=>{
 if(process.platform==='win32')return t.skip('POSIX FIFO unavailable on Windows');
 const root=await setup(t),probe=path.join(root,'fifo-probe');
 t.after(()=>fs.rm(root+'-fifo',{force:true}));
 const mk=spawnSync('mkfifo',[probe],{timeout:3000,encoding:'utf8'});
 if(mk.error?.code==='ENOENT')return t.skip('mkfifo unavailable');
 assert.equal(mk.error,undefined);assert.equal(mk.status,0,mk.stderr);await fs.unlink(probe);
 const script=String.raw`
 const fs=require('node:fs/promises'),path=require('node:path'),{execFileSync}=require('node:child_process');
 const {resolveProjectRoot}=require('./dist/infrastructure/paths'),{loadKnowledgeRepository}=require('./dist/knowledge/repository');
 (async()=>{const resolved=await resolveProjectRoot(process.argv[1]),root=resolved.canonical,file=path.join(root,'project-knowledge/global.yaml'),fifo=root+'-fifo';let swapped=false,reads=0;const open=fs.open;
 fs.open=async function(name,...args){const h=await open.call(this,name,...args);if(swapped && String(name)===file){const read=h.read.bind(h);h.read=async(...a)=>{reads++;return read(...a)}}return h};
 const result=await loadKnowledgeRepository(resolved,{beforeRead:async()=>{execFileSync('mkfifo',[fifo],{timeout:3000});await fs.rename(fifo,file);swapped=true}});
 if(!swapped||reads!==0||result.status!=='inaccessible'||'index' in result)throw Error(JSON.stringify({swapped,reads,result}));
 })().catch(e=>{console.error(e);process.exitCode=2});`;
 const child=spawnSync(process.execPath,['-e',script,root],{cwd:process.cwd(),timeout:10000,encoding:'utf8',windowsHide:true});
 assert.equal(child.error,undefined,child.stderr);assert.equal(child.signal,null);assert.equal(child.status,0,child.stderr);
});

test('FIFO substituted immediately before open is not read',async t=>{
 if(process.platform==='win32')return t.skip('POSIX FIFO unavailable on Windows');
 const root=await setup(t),probe=path.join(root,'fifo-probe');t.after(()=>fs.rm(root+'-fifo',{force:true}));
 const mk=spawnSync('mkfifo',[probe],{timeout:3000,encoding:'utf8'});if(mk.error?.code==='ENOENT')return t.skip('mkfifo unavailable');assert.equal(mk.error,undefined);assert.equal(mk.status,0,mk.stderr);await fs.unlink(probe);
 const script=String.raw`
 const fs=require('node:fs/promises'),path=require('node:path'),{execFileSync}=require('node:child_process');
 const {resolveProjectRoot}=require('./dist/infrastructure/paths'),{loadKnowledgeRepository}=require('./dist/knowledge/repository');
 (async()=>{const p=await resolveProjectRoot(process.argv[1]),file=path.join(p.canonical,'project-knowledge/global.yaml'),fifo=p.canonical+'-fifo';let swapped=false,opened=false,reads=0;const open=fs.open;
 fs.open=async function(name,...args){if(String(name)===file&&!swapped){execFileSync('mkfifo',[fifo],{timeout:3000});await fs.rename(fifo,file);swapped=true;}const h=await open.call(this,name,...args);if(swapped&&String(name)===file){opened=true;const read=h.read.bind(h);h.read=async(...a)=>{reads++;return read(...a)}}return h};
 const result=await loadKnowledgeRepository(p);if(!swapped||!opened||reads!==0||result.status!=='inaccessible'||'index' in result)throw Error(JSON.stringify({swapped,opened,reads,result}));
 })().catch(e=>{console.error(e);process.exitCode=2});`;
 const child=spawnSync(process.execPath,['-e',script,root],{cwd:process.cwd(),timeout:10000,encoding:'utf8',windowsHide:true});
 assert.equal(child.error,undefined,child.stderr);assert.equal(child.signal,null);assert.equal(child.status,0,child.stderr);
});

test('missing or inaccessible project root is not reported as an empty repository',async t=>{
 const root=await setup(t);const missing=path.join(root,'no-such-root');
 assert.deepEqual(await loadKnowledgeRepository({canonical:missing}),{status:'inaccessible',code:'filesystem'});
 if(process.platform==='win32')return t.skip('POSIX directory permissions unavailable on Windows');
 const repo=path.join(root,'project-knowledge'),p=await resolveProjectRoot(root);
 try {await fs.chmod(repo,0);let denied=false;try{await fs.readdir(repo);}catch(e){if(e.code==='EACCES')denied=true;else throw e;}if(!denied)return t.skip('current user/filesystem does not enforce directory access denial');assert.equal((await loadKnowledgeRepository(p)).status,'inaccessible');}
 finally {await fs.chmod(repo,0o700);}
});

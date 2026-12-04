const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const bootstrap = require('../dist/bootstrap');
const sync = require('../dist/sync');
const {parseYaml, serializeYaml} = require('../dist/infrastructure/yaml');
const {parseArguments} = require('../dist/cli/arguments');
const {withinReadLimits} = require('../dist/cli/read-arguments');
const {publishRead, success} = require('../dist/cli/results');
const {retrieveContext, analyzeImpact, createQueryContext} = require('../dist/context');
const {scanSourceInventory} = require('../dist/source/inventory');
const {calculateSourceCoverage} = require('../dist/source/coverage');
const {compareSourceSnapshot} = require('../dist/source/comparison');
const repo = path.resolve(__dirname, '..');
const cli = path.join(repo, 'dist/cli.js');
const context = {project_id:'logical-fixture',branch:'fixture'};
const config = 'schema_version: 1\nsource: {include: ["**"]}\ncontext: {max_depth: 100, max_nodes: 10000, include_drafts: true}\n';
const snapshot = '.harness/source-snapshot.yaml';
const feature = 'project-knowledge/features/fixture.yaml';
const semantic = 'project-knowledge/graph/relationships.yaml';
const source = 'export function work() { return 1; }';
const plain = x => JSON.parse(JSON.stringify(x));
const yaml = async (dir, name) => parseYaml(await fs.readFile(path.join(dir,name),'utf8'));
const record = type => yaml(path.join(__dirname,'fixtures/valid'),type+'.yaml');
let base, template, records, graph;
before(async () => {
  base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'ip13b-')));
  template = path.join(base,'template');
  await fs.mkdir(template);
  for (const [file, text] of Object.entries({'harness.yaml':config, 'a.ts':source,
    'b.js':'require("node:fs").writeFileSync("executed", "yes"); export function work() { return 2; }',
    'app.vue':'<script setup>const n = 1;</script>', 'example.cs':'class Example {}',
    'tsconfig.json':'{"compilerOptions":{"moduleResolution":"node"}}'})) {
    await fs.writeFile(path.join(template,file),text);
  }
  const prep = await bootstrap.prepareBootstrap({canonical:template},context);
  records = [];
  for (const [type, location] of [['project','project-knowledge/global.yaml'],['feature',feature],
    ['requirement','project-knowledge/requirements/draft.yaml'],['entity','project-knowledge/database/entities/e.yaml'],
    ['database_mapping','project-knowledge/database/mappings/m.yaml'],['database_table','project-knowledge/database/tables/t.yaml']]) {
    const data = await record(type);
    if (type === 'feature') data.evidence = [{kind:'source_review',path:'a.ts',
      hash:prep.report().inventory.files.find(f=>f.path==='a.ts').hash,result:'refutes',details:'Fixture review.'}];
    if (type === 'database_table') data.columns = [{name:'value',type:'text',nullable:false}];
    records.push({path:location,record:data});
  }
  const edge = (from,relation,to) => ({from,relation,to,origin:'semantic_review',evidence:[]});
  graph = {schema_version:1,edges:[
    edge(records[1].record.id,'IMPLEMENTED_AT','SYM:a.ts#work'),
    edge(records[4].record.id,'MAPPING_OF',records[3].record.id),
    edge(records[4].record.id,'MAPS_COLUMN_IN',records[5].record.id)]};
  const candidate = await bootstrap.validateBootstrapCandidate(prep,{records,semanticGraph:graph,reviews:[],requirementApprovals:[]});
  await sync.applyBootstrap(bootstrap.authorizeBootstrapCandidate(candidate,{fingerprint:candidate.report().fingerprint,reason:'Reviewed test fixture.'}));
});
after(async () => { if (base) await fs.rm(base,{recursive:true,force:true}); });
async function fixture(empty = false) {
  const dir = await fs.mkdtemp(path.join(base,'project-'));
  if (!empty) await fs.cp(template,dir,{recursive:true});
  else await fs.writeFile(path.join(dir,'harness.yaml'),config);
  return dir;
}
async function tree(dir) {
  const rows = {};
  async function visit(relative) {
    for (const entry of await fs.readdir(path.join(dir,relative),{withFileTypes:true})) {
      const file = path.join(relative,entry.name);
      rows[file] = entry.isDirectory() ? null : await fs.readFile(path.join(dir,file));
      if (entry.isDirectory()) await visit(file);
    }
  }
  await visit('');
  return rows;
}
function run(cwd,args,{hook, human=false, error}={}) {
  const result = spawnSync(process.execPath,[...(hook?['-r',hook]:[]),cli,...args,...(human?[]:['--json'])],
    {cwd,encoding:'utf8',env:{...process.env,NODE_OPTIONS:''},maxBuffer:5*1024*1024});
  assert.ifError(result.error);
  assert.equal(result.status,error?1:0,result.stderr+result.stdout.slice(0,600));
  if (human) {
    if (error) { assert.equal(result.stdout,''); assert.match(result.stderr,new RegExp(error)); }
    return result;
  }
  assert.equal(result.stderr,'');
  const body = JSON.parse(result.stdout);
  assert.equal(result.stdout,JSON.stringify(body)+'\n');
  assert.equal(body.ok,!error);
  if (error) { assert.equal(body.data,null); assert.equal(body.errors[0].code,error); }
  return body;
}
async function hook(text) {
  const dir = await fs.mkdtemp(path.join(base,'hook-'));
  const file = path.join(dir,'inject.cjs');
  await fs.writeFile(file,text);
  return file;
}
test('B grammar preserves A and enforces selector, option, Unicode and placement boundaries', () => {
  const maximum = [...Array(6).fill('é'.repeat(2048)), 'x'.repeat(256)];
  assert.ok(withinReadLimits(maximum));
  assert.equal(withinReadLimits([...maximum,'x']),false);
  assert.ok(withinReadLimits(Array(16).fill('x')));
  assert.equal(withinReadLimits(Array(17).fill('x')),false);
  for (const argv of [['graph','--json','validate'],['impact','--symbol','x','--branch','b','--in-file','x.ts'],
    ['validate','--branch','b'],['coverage','--config-path','tsconfig.json'],['context','not-an-id'],
    ['impact','--keyword','   '],['context','--path','../a'],['context','--path','a','--config-path','package.json'],
    ['context','--path','a','--root','--json','x'],['context','--symbol','x','--root','a','--root','b'],
    ['coverage','--branch','\u0081'],['coverage','--branch','\ud800'],['impact','--keyword','x'.repeat(4097)],
    ['status','--root','x','--json','extra'],Array(17).fill('validate')]) {
    assert.equal(parseArguments(argv).command,null);
  }
  const cmd = ['context','--symbol','é'.repeat(2048),'--in-file','a'.repeat(4096),'--branch','b'.repeat(4096),
    '--project-id','p'.repeat(4096),'--config-path','c'.repeat(4082)+'/tsconfig.json','--root','r'.repeat(4096),'--json'];
  assert.equal(parseArguments(cmd).command.name,'context');
  for (const argv of [['--json','graph','validate'],['graph','validate','--json','--root','.'],
    ['impact','--json','--symbol','work','--jsonX'],['context','--path','graph','--json']]) {
    assert.equal(!!parseArguments(argv).command,!argv.includes('--jsonX'));
  }
});
test('B publication accepts exactly four MiB and refuses the next byte in both modes', () => {
  const empty = success('');
  const n = 4*1024*1024-Buffer.byteLength(JSON.stringify(empty)+'\n');
  assert.equal(Buffer.byteLength(publishRead(success('x'.repeat(n)),true,String).stdout),4*1024*1024);
  const large = success('x'.repeat(n+1));
  assert.equal(JSON.parse(publishRead(large,true,String).stdout).errors[0].code,'CLI_OUTPUT_LIMIT');
  assert.equal(publishRead(large,false,String).stdout,'');
});
test('stored validation checks both origins and ignores source drift and the derived index', async () => {
  const dir = await fixture();
  await fs.writeFile(path.join(dir,'a.ts'),'export const renamed = 2;');
  await fs.writeFile(path.join(dir,'.harness/index.yaml'),Buffer.from([255]));
  const before = await tree(dir);
  const denied = await hook(`const fs=require('node:fs/promises'),open=fs.open;
    fs.open=(p,...args)=>{if(/(?:index.yaml|a.ts)$/.test(p))throw Error('forbidden');return open(p,...args)};`);
  for (const args of [['validate'],['graph','validate']]) {
    const body = run(dir,args,{hook:denied});
    assert.equal(body.data.sourceFreshnessChecked,false);
    assert.equal(body.data.basis,'stored_model');
    assert.equal(body.data.records,records.length);
    assert.equal(body.data.semanticEdges,graph.edges.length);
    assert.ok(body.data.structuralEdges>0);
    assert.match(run(dir,args,{human:true}).stdout,/structural edges/);
  }
  run(dir,['impact','FILE:a.ts'],{error:'CURRENT_GRAPH_INVALID'});
  assert.deepEqual(await tree(dir),before);
});
test('all full model readers refuse invalid stored records, graph origins, database and unexpected layout', async () => {
  for (const [file, transform, code] of [
    [feature, r=>({...r,id:'bad'}),'INVALID_CONTRACT'],
    [semantic, g=>({...g,edges:g.edges.map(e=>({...e,origin:'structural_analysis'}))}),'INVALID_CONTRACT'],
    [records[4].path, r=>({...r,property:'unknown'}),'RECOVERY_REQUIRED']]) {
    const dir = await fixture();
    await fs.writeFile(path.join(dir,file),serializeYaml(transform(await yaml(dir,file))));
    run(dir,['graph','validate'],{error:code});
  }
  const dir = await fixture();
  await fs.writeFile(path.join(dir,'project-knowledge/.env'),'private');
  run(dir,['validate'],{error:'INVALID_CONTRACT'});
  await fs.unlink(path.join(dir,'project-knowledge/.env'));
  await fs.unlink(path.join(dir,'.harness/source-graph.yaml'));
  run(dir,['context','FILE:a.ts'],{error:'INCOMPLETE_MODEL'});
});
test('coverage returns Core metrics and comparison rows for matching, mismatched and unknown context', async () => {
  const dir = await fixture();
  await fs.writeFile(path.join(dir,'a.ts'),source+'\n');
  await fs.writeFile(path.join(dir,'.harness/coverage.yaml'),'[broken');
  const root = {canonical:dir}, baseline = await yaml(dir,snapshot);
  const scope = (await require('../dist/config/loader').loadConfig(root)).source;
  const inv = await scanSourceInventory(root,scope);
  const before = await tree(dir);
  for (const branch of [null,'other',context.branch]) {
    const current = {...context,branch};
    const args = ['coverage',...(branch?['--branch',branch]:[])];
    const body = run(dir,args);
    assert.deepEqual(body.data,plain({basis:'current_observation',coverage:calculateSourceCoverage(inv,current,baseline),
      comparison:await compareSourceSnapshot(root,scope,current,baseline)}));
    assert.ok(body.warnings.some(w=>w.code===(branch?'DECLARED_CONTEXT':'UNKNOWN_BRANCH')));
  }
  assert.match(run(dir,['coverage'],{human:true}).stdout,/traceability:.*\nComparison:/);
  assert.deepEqual(await tree(dir),before);
});
test('coverage distinguishes verified absence, completed history without snapshot and unreadable snapshots',async () => {
  const dir = await fixture(true);
  await fs.mkdir(path.join(dir,'nested'));
  run(path.join(dir,'nested'),['coverage'],{error:'PROJECT_CONTEXT_REQUIRED'});
  assert.equal(run(path.join(dir,'nested'),['coverage','--project-id','local']).data.comparison.reason,'no_baseline');
  run(path.join(dir,'nested'),['coverage','--root','.','--project-id','local'],{error:'MISSING_CONFIG'});
  run(dir,['validate'],{error:'BOOTSTRAP_REQUIRED'});
  const full = await fixture();
  await fs.unlink(path.join(full,snapshot));
  run(full,['coverage','--project-id','local'],{error:'INCOMPLETE_MODEL'});
  await fs.mkdir(path.join(dir,'.harness'));
  await fs.writeFile(path.join(dir,snapshot),'');
  run(dir,['coverage'],{error:'INVALID_YAML'});
  await fs.writeFile(path.join(dir,snapshot),'[');
  run(dir,['coverage'],{error:'INVALID_YAML'});
  const denied = await hook(`const fs=require('node:fs/promises'),open=fs.open;fs.open=(p,...a)=>{
    if(p.endsWith('source-snapshot.yaml')) throw Object.assign(Error('private'),{code:'EACCES'});return open(p,...a);};`);
  run(dir,['coverage'],{error:'FILE_READ_FAILURE',hook:denied});
});
test('context and impact match direct genuine Core owners across selectors and evidence states',async () => {
  const dir = await fixture();
  const root = {canonical:dir};
  const baseline = await yaml(dir,snapshot);
  const before = await tree(dir);
  for (const [mode, flags, query] of [
    ['context',[records[1].record.id],{kind:'id',id:records[1].record.id}],
    ['impact',['--path','a.ts'],{kind:'path',path:'a.ts'}],
    ['context',['--symbol','work'],{kind:'symbol',name:'work'}],
    ['impact',['--symbol','work','--in-file','b.js'],{kind:'symbol',name:'work',path:'b.js'}],
    ['context',['--keyword','no_matches_here'],{kind:'keyword',text:'no_matches_here'}],
    ['context',[records[2].record.id],{kind:'id',id:records[2].record.id}],
    ['impact',['--path','node_modules/blocked.js'],{kind:'path',path:'node_modules/blocked.js'}],
  ]) {
    const prep = await bootstrap.prepareBootstrap(root,context,{configPath:'tsconfig.json'});
    const {index} = bootstrap.buildSyncObservation(prep,records,graph);
    const owner = createQueryContext(index,context,baseline);
    const expected = (mode==='context'?retrieveContext:analyzeImpact)(owner,query,{maxDepth:64,maxNodes:1000,includeDrafts:true});
    const result = run(dir,[mode,...flags,'--branch',context.branch,'--config-path','tsconfig.json']);
    assert.deepEqual(result.data,plain(expected));
    assert.ok(result.warnings.some(w=>w.code==='CONTEXT_LIMIT_CLAMPED'));
    assert.ok(result.warnings.some(w=>w.code==='ANALYZER_GAPS'));
    if (query.id===records[1].record.id) assert.ok(result.data.limitations.includes('contradicted_evidence'));
    if (query.id===records[2].record.id) assert.equal(result.data.nodes[0].lifecycle,'draft');
  }
  for (const mode of ['context','impact']) assert.match(run(dir,[mode,'FILE:a.ts'],{human:true}).stdout,/Matches:.*nodes:.*edges:/);
  assert.deepEqual(await tree(dir),before);
  await fs.writeFile(path.join(dir,'a.ts'),source+'\n');
  assert.ok(run(dir,['context',records[1].record.id]).data.limitations.includes('stale_evidence'));
  await fs.writeFile(path.join(dir,records[2].path),serializeYaml({...records[2].record,status:'deprecated'}));
  assert.equal(run(dir,['context',records[2].record.id]).data.nodes[0].historical,true);
});
test('lock and recovery gates take precedence over target reads and preserve every byte',async () => {
  const dir = await fixture(true);
  const owner = await sync.acquireSyncLock({canonical:dir});
  const denied = await hook(`const fs=require('node:fs/promises'),open=fs.open;fs.open=(p,...a)=>{
    if(p.endsWith('harness.yaml')||p.endsWith('source-snapshot.yaml'))throw Error('forbidden');return open(p,...a);};`);
  async function blocked(code) {
    const before = await tree(dir);
    for(const args of [['validate'],['graph','validate'],['coverage'],['context','FILE:a.ts'],['impact','FILE:a.ts']]) {
      run(dir,args,{error:code,hook:denied});
    }
    assert.deepEqual(await tree(dir),before);
  }
  await blocked('SYNC_LOCKED');
  await sync.releaseSyncLock(owner);
  await fs.mkdir(path.join(dir,'.harness/sync-staging'));
  await fs.writeFile(path.join(dir,'.harness/sync-staging/unexpected'),'private');
  await blocked('RECOVERY_REQUIRED');
});
test('CLI detects concurrent config, completed state, root and managed record changes', async () => {
  for (const kind of ['config','state','root','record']) {
    const dir = await fixture();
    const preload = await hook(`const fs=require('node:fs'),path=require('node:path');
      const mod=require(${JSON.stringify(require.resolve('../dist/sync/bootstrap-transaction'))});
      const original=mod.verifyManagedArtifacts;
      mod.verifyManagedArtifacts=(...args)=>{const model=original(...args);
        const dir=process.cwd();
        switch(${JSON.stringify(kind)}){
          case 'config':fs.appendFileSync(path.join(dir,'harness.yaml'),'#changed');break;
          case 'state':{const file=path.join(dir,'.harness/sync-state.yaml');
            fs.writeFileSync(file,JSON.stringify({...require(${JSON.stringify(require.resolve('../dist/infrastructure/yaml'))}).parseYaml(fs.readFileSync(file,'utf8')),status:'synced'}));break;}
          case 'root':fs.mkdirSync(path.join(dir,'new-directory'));break;
          case 'record':fs.appendFileSync(path.join(dir,${JSON.stringify(feature)}),'#changed');break;
        }return model;};`);
    run(dir,['validate'],{hook:preload,error:['config','state'].includes(kind)?'PREPARATION_CHANGED':'RECOVERY_REQUIRED'});
  }
});
test('oversized managed input fails before opening its contents',async () => {
  const dir=await fixture();
  await fs.writeFile(path.join(dir,feature),Buffer.alloc(1024*1024+1));
  const denied=await hook(`const fs=require('node:fs/promises'), open=fs.open;
    fs.open=(p,...a)=>{if(p.replaceAll('\\\\','/').endsWith(${JSON.stringify(feature)}))throw Error('unexpected content read');return open(p,...a);};`);
  run(dir,['validate'],{error:'FILE_TOO_LARGE',hook:denied});
});

test('partial discovery retains unknown denominators and unresolved rows', async () => {
  const dir = await fixture();
  await fs.mkdir(path.join(dir,'hidden'));
  const denied = await hook(`const fs=require('node:fs/promises'),p=require('node:path');
    for (const [method,leaf] of [['open','a.ts'],['readdir','hidden']]) {
      const original=fs[method]; fs[method]=(file,...args)=>{
        if(p.basename(file)===leaf) throw Object.assign(Error('denied'),{code:'EACCES'});
        return original(file,...args);
      };
    }`);
  const body = run(dir,['coverage','--branch',context.branch],{hook:denied});
  assert.equal(body.data.coverage.metrics.discovery.denominator,null);
  assert.equal(body.data.comparison.changes.find(row=>row.path==='a.ts').kind,'unresolved');
  for (const code of ['DISCOVERY_INCOMPLETE','UNRESOLVED_CHANGES','COVERAGE_INCOMPLETE']) {
    assert.ok(body.warnings.some(w=>w.code===code));
  }
});

test('configured traversal limits, project mismatch and scope changes remain visible', async () => {
  const dir = await fixture();
  const mismatch = run(dir,['coverage','--branch',context.branch,'--project-id','other']);
  assert.equal(mismatch.data.coverage.baseline_state,'context_mismatch');
  await fs.writeFile(path.join(dir,'harness.yaml'),config.replace('["**"]','["*.ts"]').replace('10000','1'));
  const coverage = run(dir,['coverage','--branch',context.branch]);
  assert.equal(coverage.data.comparison.reason,'scope_changed');
  const limited = run(dir,['context',records[1].record.id]);
  assert.equal(limited.data.limits.maxNodes,1);
  assert.equal(limited.data.topologyComplete,false);
  assert.ok(limited.data.reasons.includes('nodes'));
});

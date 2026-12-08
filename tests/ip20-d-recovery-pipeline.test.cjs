'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { canonicalJson } = require('../dist/infrastructure/yaml');
const { scanSourceInventory } = require('../dist/source/inventory');
const { OperationBudget } = require('../dist/resources/budget');
const { candidateRecoveryPolicy } = require('../dist/resources/policy');

const scope = {include:['src/**'],exclude:[]};
const budget = () => new OperationBudget('transaction.io',candidateRecoveryPolicy());
const retained = ['retained.directory_listings','retained.directory_entries','retained.directory_name_bytes'];

async function fixture(t) {
  const canonical = await fs.realpath(await fs.mkdtemp(join(tmpdir(),'ip20-d-pipeline-')));
  t.after(() => fs.rm(canonical,{recursive:true,force:true}));
  const dir = join(canonical,'src');
  await fs.mkdir(dir);
  for (const leaf of ['a.txt','b.txt','c.txt','d.txt']) await fs.writeFile(join(dir,leaf),leaf+'\n');
  await fs.writeFile(join(canonical,'out-of-scope.txt'),'Preserve scope.\n');
  return {canonical};
}

function released(work) {
  for (const id of retained) {
    assert.ok(work.usage(id).peak > 0,id);
    assert.equal(work.usage(id).used,0,id);
  }
}

test('candidate width-four stable source results equal the guarded serial path',async t=>{
  const root = await fixture(t);
  const parallelBudget = budget();
  const serialBudget = budget();
  const parallel = await scanSourceInventory(root,scope,{},parallelBudget);
  const serial = await scanSourceInventory(root,scope,{beforeRead(){}},serialBudget);
  assert.deepEqual(canonicalJson(parallel),canonicalJson(serial));
  assert.equal(parallel.files.length,4);
  assert.equal(parallelBudget.usage('discovery.hash_bytes').used,serialBudget.usage('discovery.hash_bytes').used);
  released(parallelBudget);
  released(serialBudget);
});

test('candidate width-four scanner refuses a source changed during content reading',async t=>{
  const root = await fixture(t);
  const target = join(root.canonical,'src','a.txt');
  const work = budget();
  const open = fs.open;
  let mutated = false;
  fs.open = async (path,...args)=>{
    const handle = await open(path,...args);
    if (path === target) {
      const read = handle.read.bind(handle);
      handle.read = async (...input)=>{
        const result = await read(...input);
        if (!mutated) {
          mutated = true;
          await fs.appendFile(target,'changed\n');
        }
        return result;
      };
    }
    return handle;
  };
  try {
    const result = await scanSourceInventory(root,scope,{},work);
    assert.equal(mutated,true);
    const row = result.files.find(entry=>entry.path==='src/a.txt');
    assert.equal(row.read_status,'unreadable');
    assert.equal(row.hash,undefined);
    assert.ok(result.files.filter(entry=>entry.path!=='src/a.txt').every(entry=>entry.read_status==='hashed'));
    released(work);
  } finally { fs.open = open; }
});

test('candidate width-four failure drains every sibling before releasing the shared directory index',async t=>{
  const root = await fixture(t);
  const work = budget();
  work.charge('discovery.hash_bytes',work.limit('discovery.hash_bytes'),'INVENTORY_LIMIT','Controlled failure setup.');
  const open = fs.open;
  let opened = 0, closed = 0, earliestOpen = 0;
  let unblock;
  const barrier = new Promise(resolve => { unblock=resolve; });
  const timer = setTimeout(unblock,2000);
  fs.open = async (path,...args)=>{
    const handle = await open(path,...args);
    if (typeof path === 'string' && ['a','b','c','d'].some(leaf=>path===join(root.canonical,'src',leaf+'.txt'))) {
      opened++;
      const read = handle.read.bind(handle);
      const close = handle.close.bind(handle);
      handle.read = async (...input)=>{
        await barrier;
        if (!earliestOpen) earliestOpen=opened;
        if (path.endsWith('d.txt')) await delay(50);
        return read(...input);
      };
      handle.close = async ()=>{await close(); closed++;};
      if (opened===4) unblock();
    }
    return handle;
  };
  try {
    await assert.rejects(scanSourceInventory(root,scope,{},work),error =>
      error.code==='INVENTORY_LIMIT' && error.resource?.id==='discovery.hash_bytes');
    assert.equal(earliestOpen,4);
    assert.equal(opened,4);
    assert.equal(closed,4);
    released(work);
  } finally { clearTimeout(timer); fs.open = open; }
});

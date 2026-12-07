'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {performance}=require('node:perf_hooks');
const [rootArg,seedArg='1',branchesArg,importEveryArg]=process.argv.slice(2);
const filler='/* deterministic explanatory workload with typed data flow, validation branches, and stable service behavior. */\n';
function workload(branchCount,importEvery) {
const relative=(i)=>`src/g${String(Math.floor(i/25)).padStart(2,'0')}/unit-${String(i).padStart(4,'0')}.${i%2?'vue':'ts'}`;
const source=(i)=>{
 const target=i%2===1?i-1:i>=2?i-2:0, targetPath=relative(target), ownPath=relative(i);
 let spec=path.posix.relative(path.posix.dirname(ownPath),targetPath).replace(/\.ts$/,'');if(!spec.startsWith('.'))spec='./'+spec;
 if(i%2===0){
  const body=Array.from({length:branchCount},(_,n)=>`  if (input.value > ${n}) input.value -= ${n};`).join('\n');
  const imports=i%importEvery===0&&i!==0?`import { service${target} } from '${spec}';\n`:'';
  const result=imports?`service${target}({ ...input, value: input.value + ${i} })`:`String(input.value + ${i})`;
  return `${imports}export function service${i}(input: { id: string; value: number; label: string; tags: readonly string[] }): string {\n${body}\n  return ${result};\n}\n`+filler.repeat(55);
 }
 const imports=i%importEvery===1?`import { service${target} } from '${spec}';\n`:'';
 const view=imports?`service${target}({ id: '${i}', value: ${i}, label: 'row', tags: [] })`:`String(${i})`;
 return `<script setup lang="ts">\n${imports}const view${i} = ${view};\n</script>\n<template><main class="panel"><span>{{ view${i} }}</span></main></template>\n`+filler.repeat(55);
};
 return {relative,source};
}
async function generateHeavy(rootPath,count,branchCount=28,importEvery=4) {
 const {relative,source}=workload(branchCount,importEvery);
 await fs.mkdir(rootPath,{recursive:false});
 await fs.mkdir(path.join(rootPath,'src'),{recursive:true});
 await fs.writeFile(path.join(rootPath,'src','tsconfig.json'),JSON.stringify({compilerOptions:{moduleResolution:'node10',module:'commonjs'}}));
 let bytes=0;
 for(let i=0;i<count;i++){const name=relative(i),file=path.join(rootPath,...name.split('/'));await fs.mkdir(path.dirname(file),{recursive:true});const text=source(i);bytes+=Buffer.byteLength(text);await fs.writeFile(file,text);}
 await fs.writeFile(path.join(rootPath,'harness.yaml'),'schema_version: 1\nsource:\n  include: ["src/**"]\n  exclude: []\ncontext:\n  max_depth: 3\n  max_nodes: 100\n  include_drafts: false\n');
 return {count,bytes,branchCount,importEvery};
}
async function main() {
 if(!rootArg)throw new Error('usage: node c-heavy-workload.cjs <empty-root> [seed]');
 const rootPath=path.resolve(rootArg),seed=Number(seedArg);
const memoryPeak={};
const sampleMemory=()=>{for(const [key,value] of Object.entries(process.memoryUsage()))memoryPeak[key]=Math.max(memoryPeak[key]??0,value);};
const sampling=setInterval(sampleMemory,100); sampling.unref();
 const {bytes}=await generateHeavy(rootPath,500,Number(branchesArg??28),Number(importEveryArg??4));
 const start=performance.now();
 const {resolveProjectRoot}=require('../../dist/infrastructure/paths');
 const {scanSourceInventory}=require('../../dist/source/inventory');
 const {analyzeProjectStructure,buildAnalyzedGraph}=require('../../dist/analyzers');
 const scope={include:['src/**'],exclude:[]};
 const project=await resolveProjectRoot(rootPath),inventory=await scanSourceInventory(project,scope);
 const discoveryMs=performance.now()-start;
 const analysisStart=performance.now();
 let analysis,graph,error;
 try {analysis=await analyzeProjectStructure(project,inventory,{configPath:'src/tsconfig.json'});graph=buildAnalyzedGraph(analysis,[]);}
 catch(e){error={code:e.code??'ERROR',message:e.message};}
 const analysisMs=performance.now()-analysisStart;sampleMemory();clearInterval(sampling);const mem=process.memoryUsage();
 console.log(JSON.stringify({seed,files:inventory.files.length,hashed:inventory.files.filter(x=>x.read_status==='hashed').length,source_bytes:bytes,discovery_ms:discoveryMs,analysis_ms:analysisMs,total_ms:performance.now()-start,analysis_ok:!!analysis,error,analysis_counts:analysis?.counts,node_count:analysis?.nodes.length,edge_count:analysis?.edges.length,dependency_outcomes:analysis?.outcomes.length,dependency_edges:analysis?.resolution_counts?analysis?.edges.filter(e=>e.relation==='IMPORTS').length:undefined,graph_nodes:graph?.nodes.all().length,graph_edges:graph?.graph.edges().length,peak_rss_bytes:process.resourceUsage().maxRSS*1024,peak_sampled_memory_bytes:memoryPeak,final_memory:{heap_used_bytes:mem.heapUsed,external_bytes:mem.external,array_buffers_bytes:mem.arrayBuffers,rss_bytes:mem.rss}}));
}
module.exports = {generateHeavy};
if(require.main===module)main().catch(e=>{console.error(JSON.stringify({error:e.code??'ERROR',message:e.message}));process.exitCode=1;});

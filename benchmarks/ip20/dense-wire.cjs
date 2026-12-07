'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {stringify} = require('yaml');
const [checkout, source, destination, mode] = process.argv.slice(2);
const load = name => require(path.join(checkout,'dist',name));
const {parseCanonicalBatches} = load('infrastructure/yaml-batches');
const {resolveLaboratoryPolicy} = load('resources/policy');
const {OperationBudget} = load('resources/budget');
const artifact = 'structural_graph';
const overrides = {
  'storage.structural_graph.bytes':32*1024*1024,
  'storage.structural_graph.structured_nodes':1250000,
  'storage.structural_graph.entries':110000,
  'storage.structural_graph.parser_tokens':8000000
};
const budget = new OperationBudget('storage.experiment',resolveLaboratoryPolicy({version:1,profile:'Large',overrides}));
const text = fs.readFileSync(source,'utf8');
const graph = parseCanonicalBatches(text,{artifact,budget});
if (graph.edges.length !== 50000) throw new Error('Expected the accepted structural graph fixture.');
const edges = [...graph.edges];
for (let index = 0; index < 40000; index++) edges.push({...edges[index],to:edges[index+1].to,evidence:[]});
const header = '"edges":\n';
const file = fs.openSync(destination,'wx');
let bytes = 0;
const hash = crypto.createHash('sha256');
function write(data) {
  bytes += Buffer.byteLength(data);
  if (bytes > 32*1024*1024) throw new Error('Dense fixture exceeded its disposable encoding budget.');
  fs.writeFileSync(file,data);
  hash.update(data);
}
try {
  const options = {lineWidth:0,indent:2,defaultStringType:'QUOTE_DOUBLE',defaultKeyType:'QUOTE_DOUBLE'};
  if (mode === 'whole') {
    write(stringify({edges,schema_version:1},options));
  } else {
    write(header);
    for (let index = 0; index < edges.length; index += 256) {
      const data = stringify({edges:edges.slice(index,index+256)},options);
      if (!data.startsWith(header)) throw new Error('Unexpected graph encoding.');
      write(data.slice(header.length));
    }
    write('"schema_version": 1\n');
  }
} finally { fs.closeSync(file); }
console.log(JSON.stringify({ok:true,edges:edges.length,bytes,sha256:hash.digest('hex')}));

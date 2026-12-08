'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { OperationBudget } = require('../dist/resources/budget');
const { candidateRecoveryPolicy } = require('../dist/resources/policy');
const { withCandidateResources } = require('../dist/resources/transaction-admission');
const { canonicalSourceScope, sourceScopeFingerprint } = require('../dist/source/scope-identity');
const { buildNodeIndex } = require('../dist/graph/nodes');
const { validateGraphReferences } = require('../dist/graph/validation');
const { mergeGraphDocuments } = require('../dist/graph/merge');
const { createGraphIndex } = require('../dist/graph');
const { createQueryContext, retrieveContext, analyzeImpact } = require('../dist/context');

test('candidate Context and Impact index 12,000 sources and retain bounded query output', () => {
  const budget = new OperationBudget('analysis.graph',candidateRecoveryPolicy());
  withCandidateResources(budget,()=>{
    const scope = canonicalSourceScope({include:['src/**'],exclude:[]});
    const digest = 'sha256:' + 'c'.repeat(64);
    const files = Array.from({length:12_000},(_,i)=>({
      path:'src/unit-' + String(i).padStart(5,'0') + '.ts', language:'typescript',
      read_status:'hashed',size_bytes:10,hash:digest,
    }));
    const inventory = {schema_version:1,scope,scope_fingerprint:sourceScopeFingerprint(scope),complete:true,files,
      exclusions:{mandatory:0,development:0,configured:0,not_included:0,binary:0,unsafe:0,linked:0,nonregular:0},issues:[]};
    const nodes = buildNodeIndex([],inventory);
    const base = 'FILE:' + files[0].path;
    const edges = files.slice(1).map(file=>({from:'FILE:' + file.path,to:base,relation:'IMPORTS',origin:'structural_analysis',evidence:[]}));
    const sources = validateGraphReferences({schema_version:1,edges},'structural_analysis',nodes);
    const semantics = validateGraphReferences({schema_version:1,edges:[]},'semantic_review',nodes);
    assert.ok(sources.ok && semantics.ok,JSON.stringify([sources.diagnostics,semantics.diagnostics]));
    const owner = createQueryContext(createGraphIndex(nodes,mergeGraphDocuments(sources.graph,semantics.graph)),
      {project_id:'V2-QUERY',branch:'fixture'},null);
    const context = retrieveContext(owner,{kind:'id',id:base},{maxNodes:25,maxReturnedEdges:20});
    const impact = analyzeImpact(owner,{kind:'id',id:base},{maxNodes:25,maxReturnedEdges:20});
    assert.equal(context.seed?.id,base);
    assert.equal(impact.seed?.id,base);
    assert.ok(impact.nodes.length > 1);
    assert.ok(!impact.complete);
    for (const result of [context,impact]) {
      assert.ok(result.nodes.length <= 25 && result.edges.length <= 20);
      assert.ok(Buffer.byteLength(JSON.stringify(result)) <= 1024*1024);
    }
  });
});

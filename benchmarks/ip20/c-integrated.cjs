'use strict';

const path = require('node:path');
const {generate} = require('./fixtures.cjs');
const {generateHeavy} = require('./c-heavy-workload.cjs');
const {resolveProjectRoot} = require('../../dist/infrastructure/paths');
const {readText} = require('../../dist/infrastructure/filesystem');
const {parseYaml, serializePublishedYaml} = require('../../dist/infrastructure/yaml');
const {validateConfig} = require('../../dist/config/validation');
const {analyzeLaboratoryProject} = require('../../dist/analyzers');
const {resolveLaboratoryPolicy, resourceRegistry} = require('../../dist/resources/policy');

const [project, layout, count, resource, limit] = process.argv.slice(2);
const tally = (items, key) => {
  const result = Object.create(null);
  for (const item of items) {
    const value = item[key] ?? '<none>';
    result[value] = (result[value] ?? 0) + 1;
  }
  return result;
};

function knowledgeModel(groups) {
  const records = [];
  const edges = [];
  const add = (directory, record) => records.push({
    path: `project-knowledge/${directory}/${record.id.toLowerCase()}.yaml`,
    record: {schema_version:1,title:record.id,description:'Synthetic capacity fixture.',evidence:[],...record},
  });
  for (let index = 0; index < groups; index++) {
    const feature = 'FEAT-' + index;
    const requirement = 'REQ-' + index;
    add('features',{id:feature,type:'feature'});
    add('requirements',{id:requirement,type:'requirement',status:'draft',acceptance_criteria:['Retain the review evidence.']});
    const evidence = {kind:'source_review',path:'src/g0/d0/unit-00000.ts',
      hash:'sha256:'+'1'.repeat(64),result:'inconclusive',details:'Synthetic historical reference.'};
    edges.push({from:feature,to:requirement,relation:'SPECIFIED_BY',origin:'semantic_review',evidence:[evidence,evidence]});
  }
  return {records,semantic:{schema_version:1,edges}};
}

async function main() {
  const heavy = layout === 'heavy' || layout === 'import-heavy';
  const fixture = layout === 'portal' ? null : heavy ? await generateHeavy(project,Number(count),28,layout === 'import-heavy' ? 2 : 4)
    : await generate(project, layout === 'knowledge' ? 'distributed' : layout, Number(count));
  const model = layout === 'knowledge' ? knowledgeModel(501) : {records:[],semantic:undefined};
  const root = await resolveProjectRoot(project);
  const scope = validateConfig(parseYaml(await readText(root, 'harness.yaml', {kind:'configuration'}))).source;
  const overrides = Object.fromEntries(Object.entries(resourceRegistry)
    .filter(([id]) => id.startsWith('analysis.') || id.startsWith('graph.') || id.startsWith('discovery.') || (model.records.length && id.startsWith('knowledge.') && resourceRegistry[id].laboratoryCeiling !== undefined) ||
      /^(storage\.(inventory|structural_graph|semantic_graph|evidence)\.(bytes|entries|structured_nodes))$/.test(id))
    .map(([id, definition]) => [id, definition.laboratoryCeiling]));
  if (resource) overrides[resource] = limit === 'fixture-bytes-minus-one' ? fixture.bytes - 1 : Number(limit);
  const policy = resolveLaboratoryPolicy({version:1,profile:'Extended',overrides});
  const started = performance.now();
  try {
    const {inventory, analysis, graph, budget, timings} = await analyzeLaboratoryProject(root, scope, policy, heavy ? {configPath:'src/tsconfig.json'} : undefined, model.records, model.semantic);
    let publication;
    try {
      serializePublishedYaml(inventory,'inventory',budget.child('artifact.publish'));
      publication = 'UNEXPECTED_SUCCESS';
    } catch (error) {
      publication = error.code;
    }
    const statusesByLanguage = Object.fromEntries(Object.keys(tally(inventory.files,'language')).sort().map(language => {
      const paths = new Set(inventory.files.filter(file => file.language === language).map(file => file.path));
      return [language,tally(analysis.files.filter(file => paths.has(file.path)),'status')];
    }));
    const mergedEdges = graph.graph.edges();
    return {ok:true, fixture, timings, wall_ms:performance.now()-started, policy_identity:policy.identity, publication,
      inventory:{files:inventory.files.length,complete:inventory.complete,scope_fingerprint:inventory.scope_fingerprint,
        scope:inventory.scope, read_statuses:tally(inventory.files,'read_status'),issues:tally(inventory.issues,'code'),
        bytes:inventory.files.reduce((sum,file) => sum+(file.hash ? file.size_bytes : 0),0)},
      analysis:{statuses:analysis.capability_counts, statuses_by_language:statusesByLanguage,
        diagnostics:tally(analysis.diagnostics,'reason'), outcomes:tally(analysis.outcomes,'reason'),
        candidates:tally(analysis.candidates,'reason'), counts:analysis.counts,
        dependency_resolution:analysis.dependency_resolution, profile:analysis.profile,
        resolver:analysis.resolution_counts, vue:analysis.sfc_work, tests:analysis.test_work},
      graph:{nodes:graph.nodes.all().length,edges:mergedEdges.length,relations:tally(mergedEdges,'relation'),knowledge_records:model.records.length,
        evidence_contributions:mergedEdges.reduce((total,edge)=>total+edge.evidence.length,0)},
      resources:Object.fromEntries(Object.keys(resourceRegistry).filter(id=>budget.usage(id).peak>0)
        .map(id=>[id,{...budget.usage(id),limit:budget.limit(id)}]))};
  } catch (error) {
    return {ok:false, fixture, wall_ms:performance.now()-started, error:{code:error.code,message:error.message,resource:error.resource}};
  }
}
main().then(result => console.log(JSON.stringify({...result, peak_rss_bytes:process.resourceUsage().maxRSS*1024})))
  .catch(error => {console.error(error);process.exitCode=1;});

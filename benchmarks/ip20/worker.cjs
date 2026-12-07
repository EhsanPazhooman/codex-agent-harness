'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {generate} = require('./fixtures.cjs');

const [action, packageDir, project, arg1, arg2] = process.argv.slice(2);
const load = name => require(path.join(packageDir, 'dist', name));
const bytes = value => Buffer.byteLength(JSON.stringify(value));

function tree(value) {
  if (value === null || typeof value !== 'object') return {nodes: 1, depth: 0};
  const array = Array.isArray(value);
  const children = Object.values(value).map(tree);
  return {
    nodes: 1 + (array ? 0 : children.length) + children.reduce((sum, child) => sum + child.nodes, 0),
    depth: children.reduce((max, child) => Math.max(max, 1 + child.depth), 0)
  };
}

function counts(items, field) {
  const result = {};
  for (const item of items) {
    const key = item[field] ?? '<missing>';
    result[key] = (result[key] ?? 0) + 1;
  }
  return result;
}

function errorSummary(error) {
  return {code: error.code ?? error.name, message: error.message, call_path: error.stack?.split('\n').slice(1, 8)
    .map(line => line.replaceAll(packageDir, '<baseline>').replaceAll(project, '<fixture>'))};
}

async function scan() {
  const {resolveProjectRoot} = load('infrastructure/paths');
  const {parseYaml} = load('infrastructure/yaml');
  const {validateConfig} = load('config/validation');
  const {scanSourceInventory} = load('source/inventory');
  const root = await resolveProjectRoot(project);
  const config = validateConfig(parseYaml(await fs.readFile(path.join(project, 'harness.yaml'), 'utf8')));
  const started = performance.now();
  const inventory = await scanSourceInventory(root, config.source);
  const elapsed = performance.now() - started;
  const shape = tree(inventory);
  const result = {
    scan_ms: elapsed, inventory_records: inventory.files.length, complete: inventory.complete,
    structured_nodes: shape.nodes, depth: shape.depth, compact_json_bytes: bytes(inventory),
    node_utilization: shape.nodes / 10000, exclusions: inventory.exclusions, issue_codes: counts(inventory.issues, 'code'),
    read_statuses: counts(inventory.files, 'read_status'), languages: counts(inventory.files, 'language'),
    hashed_source_bytes: inventory.files.reduce((sum, item) => sum + (item.read_status === 'hashed' ? item.size_bytes : 0), 0),
    scope_fingerprint: inventory.scope_fingerprint, scope: inventory.scope
  };
  const startedPersistence = performance.now();
  try {
    const admitted = load('source/state-validation').validateSourceInventoryForPersistence(inventory);
    const validated = performance.now();
    const serialized = load('infrastructure/yaml').serializeYaml(admitted);
    result.persistence = {ok: true, validation_ms: validated - startedPersistence,
      yaml_bytes: Buffer.byteLength(serialized), reserialize_ms: performance.now() - validated};
  } catch (error) {
    result.persistence = {ok: false, elapsed_ms: performance.now() - startedPersistence, ...errorSummary(error)};
  }
  const analyzerStarted = performance.now();
  try {
    const analysis = await load('analyzers').analyzeProjectStructure(root, inventory);
    result.analysis = {
      ok: true, elapsed_ms: performance.now() - analyzerStarted, report_bytes: bytes(analysis),
      graph_nodes: analysis.nodes.length, graph_edges: analysis.edges.length,
      loaded_statuses: counts(analysis.files, 'status'), outcomes: counts(analysis.outcomes, 'reason'),
      candidate_reasons: counts(analysis.candidates, 'reason'),
      structural_candidates: analysis.candidates.filter(item => item.levels.includes('structural')).length,
      dependency_candidates: analysis.candidates.filter(item => item.levels.includes('dependency')).length
    };
  } catch (error) {
    result.analysis = {ok: false, elapsed_ms: performance.now() - analyzerStarted, ...errorSummary(error)};
  }
  return result;
}

async function main() {
  if (action === 'env') {
    return {os: os.version(), release: os.release(), platform: process.platform, architecture: process.arch,
      cpu: os.cpus()[0].model.trim(), logical_cpus: os.cpus().length, available_parallelism: os.availableParallelism(),
      total_ram_bytes: os.totalmem(), free_ram_bytes_at_start: os.freemem(), versions: process.versions};
  }
  if (action === 'generate') return generate(project, arg1, Number(arg2));
  if (action === 'scan') return scan();
  throw new Error('Unknown benchmark worker action');
}

main().then(result => console.log(JSON.stringify(result))).catch(error => {
  console.log(JSON.stringify({uncaught: errorSummary(error)}));
  process.exitCode = 1;
});

import { discoverProjectRoot, resolveProjectRoot, type ProjectRoot } from '../infrastructure/paths';
import { InfrastructureError } from '../infrastructure/errors';
import { hashBytes } from '../infrastructure/hashing';
import { validateProjectContext } from '../source/snapshot';
import { scanSourceInventory } from '../source/inventory';
import { validateSourceInventoryForPersistence } from '../source/state-validation';
import { calculateSourceCoverage, validateSourceCoverageForPersistence } from '../source/coverage';
import { compareSourceSnapshot } from '../source/comparison';
import { verifyComparison } from '../sync/incremental-model';
import { prepareBootstrap, buildSyncObservation } from '../bootstrap';
import { createQueryContext, retrieveContext, analyzeImpact } from '../context';
import { limitationOrder } from '../context/claim-types';
import { clearState, GateError, observeProject, reject } from './managed';
import { success } from './results';
import type { ReadCommand } from './read-arguments';
import type { Diagnostic } from '../types';
import { activeCandidateBudget, withCandidateResources } from '../resources/transaction-admission';
import { OperationBudget } from '../resources/budget';
import { candidateRecoveryPolicy, expandedCandidateRecoveryPolicy } from '../resources/policy';

const queryWarnings = new Map<string, Diagnostic>([
  ...limitationOrder, 'query_limit', 'outside_scope', 'unsupported_source', 'source_unavailable',
  'not_observed', 'candidate_limit', 'depth', 'nodes', 'examined_edges', 'returned_edges',
  'project_absent', 'projection_omitted',
].map(reason => [reason, {code:reason.toUpperCase(), message:'Query limitation: ' + reason.replaceAll('_', ' ') + '.'}]));

export async function readProject(command: ReadCommand) {
  if (command.branch || command.projectId) {
    validateProjectContext({project_id:command.projectId ?? 'project', branch:command.branch ?? null});
  }
  const root = command.root === undefined ? await discoverProjectRoot(process.cwd()) : await resolveProjectRoot(command.root);
  try {
    return await (command.candidate
      ? withCandidateResources(new OperationBudget('transaction.io', command.candidate === 'expanded' ? expandedCandidateRecoveryPolicy() : candidateRecoveryPolicy()), () => readAt(root, command))
      : readAt(root, command));
  }
  catch (error) {
    // A concurrent lock can invalidate directory stamps before the next planned gate.
    if (!(error instanceof GateError)) await clearState(root);
    throw error;
  }
}

async function readAt(root: ProjectRoot, command: ReadCommand) {
  const observation = await observeProject(root);
  const warnings: Diagnostic[] = [];
  if (command.name === 'validate' || command.name === 'graph validate') {
    const model = await observation.model();
    await observation.finish();
    return success({basis:'stored_model' as const, sourceFreshnessChecked:false, checks:{
      schema:true, references:true, databaseIntegrity:true}, records:model.records.length,
      structuralEdges:model.structural.edges.length, semanticEdges:model.semantic.edges.length},
      [{code:'SOURCE_FRESHNESS_NOT_CHECKED', message:'Source freshness was not checked.'}]);
  }
  const {snapshot, config} = observation;
  if (command.name !== 'coverage' && !snapshot) reject('BOOTSTRAP_REQUIRED');
  const context = validateProjectContext({project_id:command.projectId ?? snapshot?.project_context.project_id ??
    reject('PROJECT_CONTEXT_REQUIRED'), branch:command.branch ?? null});
  if (!command.branch) warnings.push({code:'UNKNOWN_BRANCH', message:'No branch was declared or observed.'});
  if (command.projectId || command.branch) warnings.push({code:'DECLARED_CONTEXT', message:'Explicit project context was supplied by the caller. Git was not inspected.'});
  if (command.name === 'coverage') {
    await observation.check();
    const inventory = validateSourceInventoryForPersistence(await scanSourceInventory(root, config.source, {}, activeCandidateBudget()));
    const coverage = validateSourceCoverageForPersistence(calculateSourceCoverage(inventory, context, snapshot));
    await observation.check();
    const comparison = await compareSourceSnapshot(root, config.source, context, snapshot);
    if (snapshot) verifyComparison(comparison, snapshot, inventory, context);
    if (comparison.status !== 'compared') warnings.push({code:comparison.status.toUpperCase(), message:'The baseline cannot supply compatible review coverage.'});
    if (!inventory.complete) warnings.push({code:'DISCOVERY_INCOMPLETE', message:'Source discovery was incomplete.'});
    if (comparison.changes.some(c => c.kind === 'unresolved')) warnings.push({code:'UNRESOLVED_CHANGES', message:'Some source changes are unresolved.'});
    if (Object.values(coverage.metrics).some(m => m.state !== 'complete' || m.numerator !== m.denominator)) {
      warnings.push({code:'COVERAGE_INCOMPLETE', message:'Some coverage metrics have gaps.'});
    }
    await observation.finish();
    return success({basis:'current_observation' as const, coverage, comparison}, warnings);
  }
  if (!('query' in command)) return reject('INVALID_ARGUMENTS');
  const stored = await observation.model();
  await observation.check();
  const prep = await prepareBootstrap(root, context, command.configPath ? {configPath:command.configPath} : undefined);
  const report = prep.report();
  if (report.configHash !== hashBytes(observation.bytes)) reject('PREPARATION_CHANGED');
  await observation.check();
  let current;
  try { current = buildSyncObservation(prep, stored.records, stored.semantic); }
  catch (error) {
    if (error instanceof InfrastructureError && error.code === 'INVALID_CONTRACT') reject('CURRENT_GRAPH_INVALID');
    throw error;
  }
  const owner = createQueryContext(current.index, context, stored.snapshot);
  const maxDepth = Math.min(config.context.max_depth, 64);
  const maxNodes = Math.min(config.context.max_nodes, 1000);
  if (maxDepth < config.context.max_depth || maxNodes < config.context.max_nodes) warnings.push({
    code:'CONTEXT_LIMIT_CLAMPED', message:'Configured query limits were reduced to the supported ceilings.'});
  const options = {maxDepth, maxNodes, includeDrafts:config.context.include_drafts};
  const query = command.name === 'context' ? retrieveContext : analyzeImpact;
  const result = query(owner, command.query, options);
  if (report.analysis.diagnostics.length || report.analysis.dependency_resolution !== 'attempted' ||
      report.analysis.candidates.some(c => c.reason || c.dependency_reason) ||
      report.analysis.files.some(f => f.status !== 'parsed')) warnings.push({
    code:'ANALYZER_GAPS', message:'Structural or dependency analysis has gaps.'});
  // These three arrays contain only the closed reason vocabularies of the Core result.
  for (const reason of new Set([...result.limitations, ...result.reasons, ...result.selection.reasons])) {
    const warning = queryWarnings.get(reason);
    if (warning) warnings.push(warning);
  }
  await observation.finish();
  return success(result, warnings);
}

export type ReadData = NonNullable<Awaited<ReturnType<typeof readProject>>['data']>;

export function describeRead(data: ReadData): string {
  if ('mode' in data) {
    const target = data.seed?.id;
    const label = target ? ' ' + JSON.stringify(target.slice(0, 100)).replace(/[\p{Cf}\x7f-\x9f\u2028\u2029]/gu,
      c => '\\u{' + c.codePointAt(0)!.toString(16) + '}') : '';
    return [data.mode + ' ' + data.selection.status + label,
      'Matches: ' + (data.selection.totalMatches ?? 'unknown') + ', alternatives: ' + data.alternatives.length +
        ', nodes: ' + data.nodes.length + ', edges: ' + data.edges.length,
      'Historical nodes: ' + data.nodes.filter(n => n.historical).length + ', draft nodes: ' + data.nodes.filter(n => n.lifecycle === 'draft').length,
      'Claims evaluated: ' + data.verification.evaluated + '. Evidence assessment does not establish test execution.',
      'Complete within query scope: ' + data.complete + '. Limitations: ' + (data.limitations.join(', ') || 'none'),
      ...(data.mode === 'impact' ? ['Impact candidates require review before editing.'] : [])].join('\n');
  }
  if (data.basis === 'stored_model') return 'Stored schema, reference and database checks passed. Records: ' +
    data.records + ', structural edges: ' + data.structuralEdges + ', semantic edges: ' + data.semanticEdges;
  const counts = {added:0, modified:0, unchanged:0, deleted:0, unresolved:0};
  for (const row of data.comparison.changes) counts[row.kind]++;
  return ['Current coverage', ...Object.entries(data.coverage.metrics).map(([name,m]) =>
    name + ': ' + m.numerator + '/' + (m.denominator ?? 'unknown') + ' (' + m.state + ')'),
    'Comparison: ' + data.comparison.status, ...Object.entries(counts).map(([name,n]) => name + ': ' + n)].join('\n');
}

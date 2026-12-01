import type { SourceCoverage, CoverageMetric, CoverageMetricName, BaselineState, CoverageState } from '../contracts/coverage';
import type { ReviewLevel } from '../contracts/snapshot';
import { InfrastructureError } from '../infrastructure/errors';
import { canonicalJson, serializeYaml } from '../infrastructure/yaml';
import { schemaRegistry } from '../validation/registry';
import { validateSourceInventory } from './state-validation';
import { validateProjectContext, validateSourceSnapshot } from './snapshot';

const levels: readonly ReviewLevel[] = ['structural', 'dependency', 'semantic', 'traceability'];
const names: readonly CoverageMetricName[] = ['discovery', 'hashing', ...levels];
function invalid(): never { throw new InfrastructureError('INVALID_CONTRACT', 'Source coverage validation failed.'); }

/** No target-project reads or writes; lazy registry initialization may read trusted schema assets. */
export function calculateSourceCoverage(inputInventory: unknown, inputContext: unknown, inputBaseline: unknown | null): SourceCoverage {
 const inventory = validateSourceInventory(inputInventory);
 const context = validateProjectContext(inputContext);
 const baseline = inputBaseline === null ? null : validateSourceSnapshot(inputBaseline);
 let baselineState: BaselineState = 'absent';
 if (baseline) {
  if (inventory.scope_fingerprint !== baseline.scope_fingerprint) baselineState = 'scope_mismatch';
  else if (baseline.project_context.project_id !== context.project_id || baseline.project_context.branch === null || context.branch === null || baseline.project_context.branch !== context.branch) baselineState = 'context_mismatch';
  else baselineState = 'compatible';
 }
 const observed = inventory.files.length;
 const denominator = inventory.complete ? observed : null;
 const observationState: CoverageState = inventory.complete ? 'complete' : 'partial';
 const reviewState: CoverageState = baselineState === 'compatible' ? observationState : baselineState === 'absent' ? 'unavailable' : 'rereview_required';
 const metric = (numerator: number, state: CoverageState): CoverageMetric => ({numerator, denominator, state});
 const hashed = inventory.files.filter(f => f.read_status === 'hashed');
 const counts: Record<ReviewLevel, number> = {structural:0, dependency:0, semantic:0, traceability:0};
 if (baseline && baselineState === 'compatible') {
  const files = new Map(baseline.files.map(f => [f.path, f]));
  for (const file of hashed) {
   const previous = files.get(file.path);
   if (previous && previous.hash === file.hash) for (const level of previous.review_levels) counts[level]++;
  }
 }
 const result: SourceCoverage = {schema_version:1, scope:inventory.scope, scope_fingerprint:inventory.scope_fingerprint, project_context:context,
  baseline_state:baselineState, discovery_complete:inventory.complete, observed_candidates:observed, exclusions:inventory.exclusions, issues:inventory.issues,
  metrics:{discovery:metric(observed, observationState), hashing:metric(hashed.length, observationState), structural:metric(counts.structural, reviewState), dependency:metric(counts.dependency, reviewState), semantic:metric(counts.semantic, reviewState), traceability:metric(counts.traceability, reviewState)}};
 return validateSourceCoverage(result);
}

/** Checks consistency of a standalone report, not the truth of its input observations. */
export function validateSourceCoverage(input: unknown): SourceCoverage {
 let value: unknown;
 try { value = canonicalJson(input); } catch { return invalid(); }
 if (value && typeof value === 'object' && 'schema_version' in value && typeof value.schema_version === 'number' && value.schema_version !== 1) throw new InfrastructureError('UNSUPPORTED_SCHEMA_VERSION', 'Unsupported schema version.');
 if (!schemaRegistry().validateSchemaOnly('coverage', value)) return invalid();
 const data = value as SourceCoverage;
 try {
  validateProjectContext(data.project_context);
  validateSourceInventory({schema_version:1, scope:data.scope, scope_fingerprint:data.scope_fingerprint, complete:data.discovery_complete, files:[], exclusions:data.exclusions, issues:data.issues});
  // An empty include list, or an exact exclusion for every include, cannot select a candidate.
  if (data.observed_candidates > 0 && data.scope.include.every(pattern => data.scope.exclude.includes(pattern))) return invalid();
  const expectedDenominator = data.discovery_complete ? data.observed_candidates : null;
  const observationState = data.discovery_complete ? 'complete' : 'partial';
  const reviewState = data.baseline_state === 'compatible' ? observationState : data.baseline_state === 'absent' ? 'unavailable' : 'rereview_required';
  if (data.baseline_state === 'compatible' && data.project_context.branch === null) return invalid();
  for (const name of names) {
   const item = data.metrics[name];
   if (!Number.isSafeInteger(item.numerator) || (item.denominator !== null && !Number.isSafeInteger(item.denominator)) || item.denominator !== expectedDenominator || item.numerator > data.observed_candidates || item.state !== (name === 'discovery' || name === 'hashing' ? observationState : reviewState)) return invalid();
   if (name !== 'discovery' && name !== 'hashing' && (item.numerator > data.metrics.hashing.numerator || (data.baseline_state !== 'compatible' && item.numerator !== 0))) return invalid();
  }
  if (data.metrics.discovery.numerator !== data.observed_candidates) return invalid();
 } catch (e) { if (e instanceof InfrastructureError && e.code === 'INVALID_CONTRACT') throw e; return invalid(); }
 return data;
}
export function validateSourceCoverageForPersistence(input: unknown): SourceCoverage {
 let value: SourceCoverage;
 try { value = validateSourceCoverage(input); } catch (e) {
  try { canonicalJson(input); } catch { throw new InfrastructureError('NOT_PERSISTABLE', 'Coverage exceeds persistent structured-data limits or is unsupported.'); }
  throw e;
 }
 try { serializeYaml(value); } catch { throw new InfrastructureError('NOT_PERSISTABLE', 'Coverage exceeds persistent YAML limits.'); }
 return value;
}

import type { DiscoveryIssue, ExclusionSummary } from './source';
import type { ProjectContext } from './snapshot';
import type { EffectiveSourceScope } from '../source/scope-identity';

export type CoverageState = 'complete' | 'partial' | 'unavailable' | 'rereview_required';
export type BaselineState = 'absent' | 'compatible' | 'scope_mismatch' | 'context_mismatch';
export type CoverageMetricName = 'discovery' | 'hashing' | 'structural' | 'dependency' | 'semantic' | 'traceability';
export interface CoverageMetric { numerator: number; denominator: number | null; state: CoverageState }
export interface SourceCoverage {
 schema_version: 1;
 scope: EffectiveSourceScope;
 scope_fingerprint: string;
 project_context: ProjectContext;
 baseline_state: BaselineState;
 discovery_complete: boolean;
 observed_candidates: number;
 exclusions: ExclusionSummary;
 issues: DiscoveryIssue[];
 metrics: Record<CoverageMetricName, CoverageMetric>;
}

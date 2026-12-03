import type { CoverageMetricName } from '../contracts/coverage';
import type { Evidence, Origin, VerificationStatus } from '../contracts/models';
import type { EvidenceFinding, PathFinding, VerificationWarning } from '../contracts/verification';

export interface VerificationOptions {
 includeVerification?: boolean;
 maxVerificationAttempts?: number;
 maxVerificationReferences?: number;
}

export type VerificationUnavailableReason = 'disabled' | 'verification_attempts' | 'verification_references' |
 'evidence_limit' | 'work_limit' | 'result_bytes';
export type ClaimRef = {kind: 'node'; index: number} | {kind: 'edge'; index: number} | {kind: 'project'};
export type ReferenceSummary = PathFinding & ({path: string; hash: string} | {path?: never; hash?: never});
export interface EvidenceSummary extends Pick<EvidenceFinding, 'evidence_index' | 'freshness'> {
 kind: Evidence['kind'];
 result: Evidence['result'];
 paths: ReferenceSummary[];
 origins?: readonly Origin[];
}
export type ClaimEvaluation = {available: true; status: VerificationStatus; warnings: VerificationWarning[];
 evidence: EvidenceSummary[]} | {available: false; reason: VerificationUnavailableReason};
export interface VerificationEntry {claim: ClaimRef; evaluation: ClaimEvaluation}
export interface ClaimVerification {
 selected: number;
 attempts: number;
 references: number;
 evaluated: number;
 entries: VerificationEntry[];
 remainingReason: VerificationUnavailableReason | null;
}
export type DatabaseIntegrityStatus = {status: 'not_applicable'} | {status: 'valid'} |
 {status: 'invalid'; diagnosticCount: number} |
 {status: 'unavailable'; reason: 'work_limit' | 'database_limit' | 'result_bytes' | 'selection_unresolved'};
export const limitationOrder = [
 'selection_unresolved', 'topology_incomplete', 'projection_incomplete', 'verification_disabled',
 'verification_incomplete', 'verification_output_incomplete', 'unverified_evidence', 'partial_evidence',
 'stale_evidence', 'unknown_evidence', 'contradicted_evidence', 'inconclusive_evidence', 'conflicting_evidence',
 'baseline_absent', 'baseline_scope_mismatch', 'baseline_context_mismatch', 'discovery_incomplete',
 'coverage_incomplete', 'observation_adequacy_unknown', 'database_invalid', 'database_unavailable',
 'result_bytes', 'work_limit',
] as const;
export type ContextLimitation = typeof limitationOrder[number];
export interface ClaimResult {
 complete: boolean;
 verificationComplete: boolean | null;
 verificationOutputComplete: boolean | null;
 verification: ClaimVerification;
 databaseIntegrity: DatabaseIntegrityStatus;
 limitations: ContextLimitation[];
 coverageGaps: CoverageMetricName[];
 observationAdequacy: 'unknown';
}

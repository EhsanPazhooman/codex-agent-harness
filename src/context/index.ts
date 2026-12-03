export { createQueryContext } from './owned';
export type { QueryContext } from './owned';
export { resolveContextTarget } from './resolution';
export type { CoverageSummary, ResolutionLimits, ResolutionReason, TargetCandidate, TargetResolution } from './resolution';
export type { TargetQuery } from './query';
export { retrieveContext, analyzeImpact } from './claims';
export type {
 ClaimEvaluation, ClaimRef, ClaimVerification, ContextLimitation, DatabaseIntegrityStatus, EvidenceSummary,
 ReferenceSummary, VerificationEntry, VerificationOptions, VerificationUnavailableReason,
} from './claim-types';
export type {
 BEdge, BNode, BParent, BReason, ContextNode, ContextOptions, ContextResult, ImpactResult,
 NodeClassification, NodeProjection, OmissionReason, ProjectData, ProjectProjection,
 RecordProjectionData, RelationClassification,
} from './topology-types';

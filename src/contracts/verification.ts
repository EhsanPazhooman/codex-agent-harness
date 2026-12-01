import type { VerificationStatus } from './models';

export type LocalFreshness = 'fresh' | 'stale' | 'unknown';
export type PathReason = 'hash_match' | 'hash_mismatch' | 'unreadable' | 'oversized' | 'disappeared' | 'unresolved' | 'not_observed' | 'outside_scope';
/** Index 0 is the main path; subsequent indices correspond to inputs in order. */
export interface PathFinding { readonly reference_index: number; readonly freshness: LocalFreshness; readonly reason: PathReason }
export interface EvidenceFinding { readonly evidence_index: number; readonly freshness: LocalFreshness; readonly paths: readonly PathFinding[] }
export type VerificationWarningCode = 'stale_evidence' | 'unknown_evidence' | 'inconclusive_evidence' | 'conflicting_evidence' | 'local_bytes_only';
export interface VerificationWarning { readonly code: VerificationWarningCode; readonly evidence_index?: number }
export interface VerificationResult { readonly status: VerificationStatus; readonly evidence: readonly EvidenceFinding[]; readonly warnings: readonly VerificationWarning[] }

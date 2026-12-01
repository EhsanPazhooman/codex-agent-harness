import type { SourceLanguage } from '../source/classification';
import type { EffectiveSourceScope } from '../source/scope-identity';

export type ReadStatus = 'hashed' | 'unreadable' | 'oversized' | 'disappeared' | 'unresolved';
export interface SourceFileObservation { path: string; language: SourceLanguage; read_status: ReadStatus; size_bytes?: number; hash?: string }
export type DiscoveryIssueCode = 'directory_inaccessible' | 'directory_disappeared' | 'directory_failure' | 'entry_unresolved' | 'unsafe_path' | 'case_collision';
export interface DiscoveryIssue { code: DiscoveryIssueCode; path?: string }
/** Counts refer to entries encountered, never to the contents of pruned directories. */
export interface ExclusionSummary { mandatory: number; development: number; configured: number; not_included: number; binary: number; unsafe: number; linked: number; nonregular: number }
export interface SourceInventory { schema_version: 1; scope: EffectiveSourceScope; scope_fingerprint: string; complete: boolean; files: SourceFileObservation[]; exclusions: ExclusionSummary; issues: DiscoveryIssue[] }

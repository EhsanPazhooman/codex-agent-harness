import type { EffectiveSourceScope } from '../source/scope-identity';

export type ReviewLevel = 'structural' | 'dependency' | 'semantic' | 'traceability';
export interface ProjectContext { project_id: string; branch: string | null; git_commit?: string }
export interface SnapshotFile { path: string; hash: string; review_levels: ReviewLevel[] }
export interface SourceSnapshot { schema_version: 1; scope: EffectiveSourceScope; scope_fingerprint: string; project_context: ProjectContext; files: SnapshotFile[] }

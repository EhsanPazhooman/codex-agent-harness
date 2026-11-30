export interface HarnessConfigInput {
  schema_version: 1;
  source: { include: string[]; exclude?: string[]; development_exclusions?: DevelopmentCategory[] };
  context?: { max_depth?: number; max_nodes?: number; include_drafts?: boolean };
}
export interface HarnessConfig {
  schema_version: 1;
  source: { include: string[]; exclude: string[]; development_exclusions: DevelopmentCategory[] };
  context: { max_depth: number; max_nodes: number; include_drafts: boolean };
}
import type { DevelopmentCategory } from '../infrastructure/scope';

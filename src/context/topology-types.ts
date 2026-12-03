import type { Lifecycle, NodeKind, Origin, RecordModels, RecordType } from '../contracts/models';
import type { Relation } from '../contracts/relations';
import type { Direction } from '../graph/traversal-core';
import type { CoverageSummary, ResolutionLimits, TargetCandidate, TargetResolution } from './resolution';
import type { ClaimResult, VerificationOptions } from './claim-types';

export interface TopologyOptions {
 maxDepth?: number;
 maxNodes?: number;
 maxExaminedEdges?: number;
 maxReturnedEdges?: number;
 maxResultBytes?: number;
 includeDrafts?: boolean;
}
export interface ContextOptions extends TopologyOptions, VerificationOptions {}

export type BReason = 'selection_unresolved' | 'depth' | 'nodes' | 'examined_edges' | 'returned_edges' |
 'result_bytes' | 'work_limit' | 'project_absent' | 'projection_omitted';
export type OmissionReason = 'result_bytes' | 'work_limit';
export type RelationClassification = 'dependency_context' | 'dependency_candidate' | 'traceability_review';
export type NodeClassification = 'seed' | 'related_context' | 'dependency_candidate' | 'traceability_review';

export type RecordProjectionData = {
 [Kind in RecordType]: Omit<RecordModels[Kind], 'schema_version' | 'evidence'>
}[RecordType];
export type ProjectData = Extract<RecordProjectionData, {type: 'project'}>;
export type NodeProjection = {status: 'included'; data: RecordProjectionData} |
 {status: 'project_reference'; id: string} | {status: 'omitted'; reason: OmissionReason};
export type ProjectProjection = {status: 'included'; data: ProjectData} |
 {status: 'omitted'; reason: OmissionReason} | {status: 'absent'} | {status: 'not_requested'};

export interface BEdge {
 from: string;
 relation: Relation;
 to: string;
 origins: readonly Origin[];
 discovery: boolean;
}

export interface BParent {
 id: string;
 from: string;
 relation: Relation;
 to: string;
 direction: Direction;
 classification: RelationClassification;
}

export interface BNode {
 id: string;
 kind: NodeKind;
 depth: number;
 lifecycle?: Lifecycle;
 historical: boolean;
 classification: NodeClassification;
 parent?: BParent;
}

export interface ContextNode extends BNode {
 projection?: NodeProjection;
}

interface TraversalResult {
 selection: Pick<TargetResolution, 'status' | 'totalMatches' | 'selectionComplete' | 'reasons'>;
 alternatives: TargetCandidate[];
 alternativesComplete: boolean | null;
 seed: TargetCandidate | null;
 edges: BEdge[];
 coverage: CoverageSummary;
 examinedEdges: number;
 policySkipped: {direction: number; draft: number};
 topologyComplete: boolean;
 reasons: BReason[];
 work: number;
 limits: Required<TopologyOptions> & Omit<ResolutionLimits, 'resultBytes'>;
}

export interface ContextTopology extends TraversalResult {
 mode: 'context';
 nodes: ContextNode[];
 project: ProjectProjection;
 projectionComplete: boolean | null;
}

export interface ImpactTopology extends TraversalResult {
 mode: 'impact';
 nodes: BNode[];
 projectionComplete: null;
}

export interface ContextResult extends ContextTopology, ClaimResult {
 limits: ContextTopology['limits'] & Required<VerificationOptions>;
}
export interface ImpactResult extends ImpactTopology, ClaimResult {
 limits: ImpactTopology['limits'] & Required<VerificationOptions>;
}

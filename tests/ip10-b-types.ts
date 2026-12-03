import { analyzeImpact, retrieveContext, type ContextOptions, type ContextResult, type ImpactResult } from '../src/context';

// @ts-expect-error The public barrel has no private continuation or owner access.
import { queryTopology, topologyOwner } from '../src/context';

declare const handle: unknown;
declare const query: unknown;
const options: ContextOptions = {maxDepth: 0, includeDrafts: true};
const context: ContextResult = retrieveContext(handle, query, options);
const impact: ImpactResult = analyzeImpact(handle, query, options);
const noProjection: null = impact.projectionComplete;
const mode: 'context' = context.mode;
// @ts-expect-error Impact has no project data.
impact.project;
// @ts-expect-error Impact nodes have no record projections.
impact.nodes[0].projection;
const complete: boolean = context.complete;
// @ts-expect-error Traversal direction and relation policy are fixed.
analyzeImpact(handle, query, {direction: 'reverse'});
// @ts-expect-error No public work override.
retrieveContext(handle, query, {work: 1});
// @ts-expect-error No public budget argument.
retrieveContext(handle, query, options, {});

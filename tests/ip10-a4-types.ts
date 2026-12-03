import { createQueryContext, resolveContextTarget, type TargetQuery, type TargetResolution } from '../src/context';
import type { GraphIndex } from '../src/graph';

// @ts-expect-error The budget and private selector are not barrel exports.
import { QueryBudget, selectContextTarget } from '../src/context';

declare const graph: GraphIndex;
const context = createQueryContext(graph, {project_id:'project',branch:'main'}, null);
const query: TargetQuery = {kind:'symbol',name:'x'};
const result: TargetResolution = resolveContextTarget(context, query);
const total: number | null = result.totalMatches;
const measured: number = result.work;
// @ts-expect-error The API accepts no budget or override.
resolveContextTarget(context, query, {work:1});
// @ts-expect-error A TargetQuery does not have traversal options.
const extra: TargetQuery = {kind:'keyword',text:'x',depth:1};
// @ts-expect-error Coverage does not expose private scope.
result.coverage.scope;
// @ts-expect-error Selection completeness is the only completeness field.
result.complete;

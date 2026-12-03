import { analyzeImpact, resolveContextTarget, retrieveContext, type ClaimEvaluation, type ContextOptions } from '../src/context';

// @ts-expect-error The barrel has no private continuation or owner internals.
import { queryClaims, indexedEdgeEvidence } from '../src/context';

const options: ContextOptions = {includeVerification: false, maxVerificationAttempts: 32, maxVerificationReferences: 10000};
declare const handle: unknown;
declare const query: unknown;
const context = retrieveContext(handle, query, options);
const impact = analyzeImpact(handle, query, options);
const evaluation: ClaimEvaluation | undefined = context.verification.entries[0]?.evaluation;
const complete: boolean = impact.complete;
const adequacy: 'unknown' = impact.observationAdequacy;
// @ts-expect-error Impact has no record projections.
impact.nodes[0].projection;
// @ts-expect-error Impact has no project.
impact.project;
// @ts-expect-error Selection is unchanged.
resolveContextTarget(handle, query).verification;
// @ts-expect-error Caller cannot supply a budget, owner view, coverage, or callback.
retrieveContext(handle, query, {budget: 1});
// @ts-expect-error Caller cannot override relation policy.
analyzeImpact(handle, query, {relations: ['IMPORTS']});
// @ts-expect-error Caller cannot attest to analyzer adequacy.
analyzeImpact(handle, query, {observationAdequacy: 'verified'});

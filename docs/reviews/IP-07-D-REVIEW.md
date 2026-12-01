# IP-07-D — Independent Implementation Review

**Decision: CHANGES REQUESTED — one blocking completeness inconsistency (D-F01).**

## Reviewed artifacts and environment

- Archive: `codex agent harness(20261201-192013).zip`
- SHA-256: `c192f201f14da6c160c15aa46f276d34649cd1df58f9dbd3705eedcc06534dd1`
- Comparison archive: `codex agent harness(20261201-184947).zip`, SHA-256 `f22c1ef5b134aae0b9421b84c0d728080d33809b01384fd809c7ea2643510f63`.
- Git HEAD: `93848b655e81a5921df890a08a9f35124f2b5d59` (accepted IP-06 parent).
- Linux, Node 22.16.0, npm 10.9.2, unprivileged user `nobody` for compilation and tests. Bundled dependencies, not a clean npm install. Node 22 is outside the project's target Node 24 environment. No Windows/macOS independent execution.
- Typecheck and build: passed via `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit` and `node node_modules/typescript/bin/tsc -p tsconfig.json`.
- Full suite: `node --test tests/*.test.cjs`: 267 passed, 0 failed, 0 skipped, 15,082.665775 ms. Includes 16 D tests and 251 prior tests.
- `git -c core.fsmonitor=false diff --check`: passed; CRLF and Git configuration access warnings in this environment. No commit/push.
- Windows report from Codex (not independently executed here): 267 total, 244 passed, 0 failed, 23 skipped on Node 24.16.0/npm 11.13.0.

## Scope comparison

SHA-256 file comparison excluding `.git`, `node_modules`, and `dist` identified 11 changed/added files:

- `src/graph/index.ts`, `src/graph/traversal.ts`, `tests/ip07-d.test.cjs`.
- `CHANGELOG.md`, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md`, `docs/evidence-verification.md`, `docs/graph-engine.md`, `docs/semantic-contract.md`, `docs/prompts/IP-07-D.md`, `docs/reviews/IP-07-C-REVIEW.md`.

The approved A/B/C production modules other than the narrow GraphIndex cursor extension were unchanged relative to the C archive. No schema or dependency changes were identified in this comparison. The original IP-07 and A-R01/B-R01 prompts remain absent.

## Independent probes

A separate deterministic model enumerated 12 seeded eight-node directed graphs, with IMPORTS and DEPENDS_ON, over three directions, four relation-filter settings, four depth settings and two start nodes (1,152 cases). Real source hashing, an owned NodeIndex, genuine validated graph handles and merge were used. All 1,152 comparisons passed: exact node order/depth/parents, edge order and discovery flags, examined occurrences, and topology completeness. This is a finite model comparison, not a proof over all graphs.

A 65-edge chain confirmed depth 63 and 64 frontier behavior and rejection of depth 65. At depth 32, 32 verification attempts completed for the returned 32 edges; at depth 33, the 33rd edge was marked unavailable with `verification_attempts` under the 32-attempt ceiling. Existing focused tests also exercised byte boundaries, cycles, diamonds, self-loops, ownership, verification limits, zero instrumented target-project I/O, and real rescan semantics.

A byte-budget sweep of 1,400 integer caps (400 through 1799 inclusive) over a genuine two-edge chain with verification enabled and one allowed attempt produced 1,302 successful results and 98 controlled GRAPH_LIMIT errors. All successful results fit the requested compact JSON byte cap, had admitted endpoints and valid discovery references, and supplied verification summaries on every returned edge. However, 153 successful results had a verificationComplete flag inconsistent with the returned edges (D-F01).

## D-F01 — Verification completeness is not reconciled after result trimming

**Severity: medium; acceptance blocking due to public result-contract inconsistency.**

Affected: `src/graph/traversal.ts`, especially lines 51–57, 94–109 in the reviewed archive. `docs/graph-engine.md` says verificationComplete describes returned-edge evaluation. The original D specification separates topology completeness from requested verification completeness.

The verification loop sets `verificationComplete=false` when it encounters unavailable evidence, an exhausted verification budget, or insufficient result bytes. Subsequent `trimToFit()` pops edge/admission events (and their newly admitted nodes), but does not update verification completeness. A removed unavailable edge can therefore leave a false flag even when all remaining edges have available computed summaries, or no edges remain at all. Overall `complete` remains false because topology is truncated; this is not a false complete result, semantic proof failure, or a resource-limit bypass.

### Reproduction

Create a temporary project with files `f00.ts`, `f01.ts`, `f02.ts` (contents `0`, `1`, `2`). The independent probe additionally scanned f03 through f69, which are isolated and do not enter the traversal result. Scan with include `['**']`, exclude `[]`, construct a real owned NodeIndex, validate a structural document containing:

- `FILE:f00.ts IMPORTS FILE:f01.ts`
- `FILE:f01.ts IMPORTS FILE:f02.ts`

Both edges have origin `structural_analysis` and empty evidence. Validate an empty semantic document against the same context; merge and create the GraphIndex.

Call `traverseGraph(index, 'FILE:f00.ts', {includeVerification:true,maxVerificationAttempts:1,maxResultBytes:1223})`.

Observed: one returned edge with `{available:true,status:'unverified',warnings:[],evidenceOrigins:[]}`, `verificationComplete:false`, `verificationAttempts:1`, reasons `['result_bytes','verification_attempts']`, final serialized size 893 bytes. The unavailable second edge was removed by result trimming.

At `maxResultBytes:776`, the returned edge array is empty, but `verificationComplete:false`, `verificationAttempts:1`, reasons `['result_bytes']`, final serialized size 499 bytes.

Expected invariant when verification is requested: `verificationComplete === edges.every(e => e.verification?.available === true)`. An available computed `unverified` result counts as an available evaluation. The empty returned set is vacuously complete in the verification dimension, while topologyComplete and overall complete remain false for truncation. Historical work counters must remain charged; never refund work when a result entry is removed. Reasons may retain historical budget events if documented as such, rather than purporting to describe only retained edge failures.

### Required correction and regressions

Reconcile verificationComplete with the actual retained edge set during/after final output trimming, with correct incremental byte accounting (true/false differ by one byte). Preserve null when verification was not requested. Preserve explicit topology truncation, overall complete, all retained warning/provenance summaries, actual work counters, and no dangling endpoints/discovery edges. Avoid repeated whole-result serialization or quadratic rescanning during trimming. Test the two reproductions, an unavailable edge that remains returned, complete topology with unavailable verification, an isolated start, disabled verification, byte-boundary sweeps and exact final compact JSON byte count. Preserve all 267 tests and approved A/B/C behavior.

## Review disposition

Do not begin integrated acceptance or IP-08. Complete a narrow IP-07-D-R01 correction and return a revised archive plus actual test report for independent corrective review. A/B/C targeted approval is not reopened by this finding. The final cross-platform Node 24 CI checkpoint and explicit developer acceptance are still required for IP-07 as a whole. No production code in the original repository was modified; review used extracted temporary copies. No general security or completeness guarantee is made.

# IP-07-D — Deterministic Bounded Graph Traversal

## 1. Independent Acceptance of IP-07-C

IP-07-C passed targeted independent implementation review.

Read:

`docs/reviews/IP-07-C-REVIEW.md`

Reviewed archive:

`codex agent harness(20261201-184947).zip`

SHA-256:

`f22c1ef5b134aae0b9421b84c0d728080d33809b01384fd809c7ea2643510f63`

Accepted parent checkpoint:

`93848b655e81a5921df890a08a9f35124f2b5d59`

Independent verification on Linux x86_64, Node.js 22.16.0 and npm 10.9.2, under the unprivileged nobody user established:

- Typecheck passed.
- Build passed.
- Full suite: 251 passed, zero failed, zero skipped.
- All thirteen dedicated IP-07-C tests passed.
- Git diff check passed with environment and line-ending warnings.
- All 144 independently generated cross-origin evidence outcome/freshness pairs passed status, warning, evidence-index and provenance assertions.
- A valid selected edge evaluated successfully despite another edge exceeding IP-05's evaluation budget.
- Successful selected-edge evaluation made one evaluator call and two structuredClone calls.
- Absent and oversized queries made zero evaluator calls and zero clones.
- Mutation of both the original supplied inventory and a detached ownedInventory result did not alter subsequent verification.

No acceptance-blocking C finding was identified.

A-F01 through A-F03 and B-F01 through B-F02 remain closed.

Record targeted IP-07-C approval.

Overall IP-07 remains incomplete.

## 2. Scope and Required Reading

Complete IP-07-D only.

Preserve all 251 existing tests and intended assertions.

Read available:

- docs/prompts/IP-07.md
- docs/prompts/IP-07-A.md
- docs/prompts/IP-07-B.md
- docs/prompts/IP-07-C.md
- docs/reviews/IP-07-A-R01-REVIEW.md
- docs/reviews/IP-07-B-REVIEW.md
- docs/reviews/IP-07-B-R01-REVIEW.md
- docs/reviews/IP-07-C-REVIEW.md
- docs/graph-engine.md
- docs/evidence-verification.md
- docs/semantic-contract.md
- docs/data-contracts.md
- docs/DEVELOPMENT-STATE.md
- docs/IMPLEMENTATION-PLAN.md

Inspect the actual implementation under:

- src/graph/
- src/evidence/
- src/contracts/
- src/source/state-validation.ts
- src/infrastructure/yaml.ts
- src/infrastructure/errors.ts

Inspect all relevant existing tests.

The original IP-07 and corrective A-R01/B-R01 prompt files remain absent from the reviewed archive. Retain the originals if supplied. Do not fabricate historical prompt contents.

## 3. Objective

Implement a deterministic, iterative, read-only, resource-bounded breadth-first traversal over an owned GraphIndex.

Support:

- Forward traversal.
- Reverse traversal.
- Both-direction traversal.
- Exact relation filtering.
- Explicit start-node identity.
- Shortest-hop discovery depth.
- Deterministic discovery-parent information.
- Returned conceptual edges with their stored direction and origin provenance.
- Explicit topology and verification completeness.
- Optional bounded on-demand verification.

Prefer a narrow production module:

`src/graph/traversal.ts`

Do not implement Context Builder or Impact Analysis.

## 4. Public API

Prefer an API equivalent to:

```typescript
traverseGraph(
  index: GraphIndex,
  start: string,
  options?: TraversalOptions
): GraphTraversalResult
```

Document the exact final API and types.

The options should cover:

- direction: forward | reverse | both
- relations: optional exact relation collection
- maxDepth
- maxNodes
- maxExaminedEdges
- maxReturnedEdges
- maxResultBytes
- includeVerification
- maxVerificationAttempts
- maxVerificationReferences

Use the defaults and ceilings specified below.

Return a result with sufficient information to distinguish:

- Start-node identity and resolution.
- Discovered nodes and shortest-hop depths.
- Discovery parent and discovery edge.
- Returned conceptual edges.
- Origin provenance.
- Examined adjacency-entry count.
- Verification attempt count.
- Applied limits.
- Topology completeness.
- Verification completeness when requested.
- Overall completeness.
- Explicit limit and unavailability reasons.

Do not add persisted fields or schemas.

## 5. Trusted GraphIndex Boundary

Accept only a genuine owned GraphIndex.

Reuse the approved private graph context boundary.

Reject forged handles and copied public fields before invoking caller-provided methods.

Reuse the B-R01 inclusive 1 MiB UTF-8 identity limit.

Reject oversized start identities before parsing or expensive processing.

Preserve canonical identity spelling and case.

Distinguish:

- Invalid start identity.
- Valid but absent start node.
- Existing isolated start node.

Prefer a controlled explicit absent-start outcome or a sanitized documented error.

Do not interpret an absent start node as an authoritative empty graph traversal.

Keep Node Index and observation-context association intact.

## 6. Runtime Options Validation

Treat public runtime options as untrusted.

Validate all options before graph traversal or verification work begins.

Use descriptor-safe validation.

Reject:

- Unexpected properties.
- Accessors without invoking getters.
- Symbol keys.
- Unsupported prototypes.
- Sparse arrays.
- Extra array properties.
- Invalid direction values.
- Unsupported relation names.
- Duplicate relation filters, or normalize them under an explicitly documented deterministic policy.
- NaN.
- Infinity.
- Fractional limits.
- Negative limits.
- Limits above hard ceilings.
- Non-boolean verification flags.
- Invalid runtime types without coercion.

An omitted relations filter means all supported relations.

An explicitly empty relation collection means no relations.

Filter ordering must not change the result.

The relation filter cannot exceed the existing registry's sixteen relations.

Do not expose caller-controlled values in diagnostics.

Do not sort or join arbitrarily large option keys before rejecting invalid option shapes.

## 7. Traversal Limits

Adopt the following inclusive default and hard limits:

| Limit | Default | Hard maximum |
| --- | ---: | ---: |
| maxDepth | 8 | 64 |
| maxNodes | 250 | 1000 |
| maxExaminedEdges | 5000 | 10000 |
| maxReturnedEdges | 1000 | 2000 |
| maxResultBytes | 1048576 | 1048576 |
| maxVerificationAttempts | 8 | 32 |
| maxVerificationReferences | 2000 | 10000 |

Direction defaults to forward.

Verification defaults to disabled.

The start node counts toward maxNodes and has depth zero.

Require maxNodes to be at least one.

Define and document the supported zero values for other limits.

A zero traversal or verification budget must not silently mean unlimited work.

All limits are independent and conjunctive.

Do not increase approved Graph or IP-05 limits.

Document earlier effective limits when a nominal traversal ceiling cannot be reached through accepted graphs.

## 8. Deterministic Iterative BFS

Use an iterative queue with an advancing index or an equivalent bounded queue.

Do not use recursion or repeated Array.shift operations.

Use a visited-node structure keyed by exact canonical identity.

Discover each node at most once.

Use deterministic code-unit ordering and existing deterministic edge ordering.

Define deterministic tie-breaking between incoming and outgoing candidates in both-direction mode.

For every discovered node, preserve:

- Exact identity.
- Actual node kind.
- Shortest-hop depth from the start.
- First deterministic discovery parent.
- Discovery edge identity and traversed direction.

The start node has no discovery parent.

Do not duplicate complete path arrays for every node.

A predecessor chain is sufficient to reconstruct a shortest discovery path.

Do not claim that the discovery path is the only possible path.

Preserve valid cycles and permitted self-loops without infinite traversal.

## 9. Direction and Returned Edge Semantics

Forward traversal follows stored from-to direction.

Reverse traversal follows stored to-from direction.

Both-direction traversal may examine incoming and outgoing entries.

Always preserve the original stored edge direction in results.

Do not infer inverse relations or create reverse edges.

Use exact collision-safe conceptual identity:

(from, relation, to)

Return each admitted conceptual edge at most once.

Distinguish discovery-tree edges from other encountered edges.

Retain qualifying cycle, cross and self-loop edges when their endpoints are admitted and applicable limits permit.

Relation filtering must not alter stored identities or direction.

Do not return edges whose endpoints are missing from the result's admitted node set.

Apply node and returned-edge admission consistently so a limit failure does not leave orphaned discovery references.

## 10. Depth Semantics

The maximum depth is an inclusive bound on discovered node distance.

Start depth is zero.

Do not discover an unseen neighbor beyond maxDepth.

At the depth frontier, inspect eligible adjacency entries within the examined-entry budget to determine whether further discovery was blocked.

Qualifying edges between already admitted nodes may be returned subject to the other limits.

If an eligible unseen neighbor exists beyond the depth boundary, report the depth limit and incomplete topology.

Do not falsely report depth truncation when the permitted reachable component is already exhausted.

At depth zero, an isolated start can be complete.

Document depth-zero and self-loop behavior explicitly.

## 11. Examined Adjacency Accounting

Charge each adjacency entry visited by the traversal before relation filtering or conceptual-edge deduplication.

Repeated examination in both-direction mode counts again.

A self-loop may occur in both incoming and outgoing adjacency lists; charge examined occurrences but return the conceptual edge once.

Do not count only discovered nodes or returned edges.

Respect the examined-entry budget before reading or copying further candidate entries.

Avoid hidden full-degree scans that bypass this budget.

Do not obtain entire detached public adjacency arrays if doing so would perform unnecessary cloning before enforcing traversal limits.

Introduce a narrow internal trusted cursor, bounded iteration helper or equivalent private access path if necessary.

Such a helper must not expose mutable GraphIndex state.

Do not weaken the existing public adjacency ownership or lookup contracts.

If multiple candidate sequences must be merged for deterministic both-direction ordering, avoid eagerly cloning or sorting the entire graph.

## 12. Result Byte Budget

The result is transient, not a persisted graph document.

Apply an inclusive maximum of 1 MiB serialized UTF-8 result bytes.

Prefer a documented compact JSON representation for accounting.

Bound output while constructing the result.

Do not repeatedly serialize the complete accumulated result on every admission.

Use bounded incremental accounting, including separators and mandatory metadata.

Include:

- Node and edge identities.
- Discovery metadata.
- Origins.
- Counters.
- Completeness fields.
- Limit reasons.
- Optional verification summaries and warnings.

Reserve sufficient space for mandatory final metadata.

Do not construct arbitrarily large results and only reject them afterward.

Do not silently remove provenance or required metadata to fit the budget.

When optional additional graph entries cannot fit, report explicit output-limit truncation.

If mandatory result metadata cannot fit, return a controlled resource failure rather than a misleading partial result.

Perform a final exact serialized-byte check.

Document temporary allocations and significant work.

Do not include full Knowledge record bodies or duplicate full Evidence bodies in traversal results.

## 13. Optional Verification Integration

When includeVerification is false:

- Do not invoke IP-05.
- Do not copy the owned inventory for verification.
- Do not produce fabricated verification statuses.

When includeVerification is true:

- Evaluate only selected admitted conceptual edges, at most once per edge per traversal.
- Reuse the approved IP-07-C verifyUnifiedEdge integration or a narrow compatible internal evaluator.
- Preserve all distinct merged evidence.
- Preserve IP-05 precedence and warning semantics.
- Do not evaluate each origin separately.
- Do not infer verification from relation or origin.

A compact traversal verification summary may contain:

- Computed verification status.
- Complete applicable warning list.
- Evidence-index and origin association needed to interpret warning positions.

Do not include full path findings or Evidence bodies unless necessary and explicitly bounded.

Document how callers can obtain complete findings through the existing verifyUnifiedEdge API.

## 14. Separate Verification Work Budgets

A graph traversal edge limit alone does not bound verification work.

Each IP-07-C evaluation copies its selected edge and inventory, validates the edge, serializes the evidence, revalidates the inventory, builds an observation map and checks references against scope.

Apply independent limits to:

- Verification attempts.
- Aggregate primary-plus-input reference processing.

Count repeated references.

Account for attempted evaluations that fail.

Use trusted bounded metadata or a narrow internal inspection path to establish reference counts before expensive evaluation when practical.

Preserve IP-05's existing per-evaluation maximum of 1000 references and 1 MiB logical evidence bytes.

Do not increase these limits.

Do not introduce a cache with incorrect observation or claim association.

If an edge exceeds an IP-05 evaluation limit:

- Preserve the edge.
- Report verification unavailable with the appropriate controlled reason.
- Do not fabricate a status.
- Do not silently drop evidence or references.

If the traversal-level verification budget is exhausted:

- Stop further expensive verification attempts.
- Mark affected returned edges as verification unavailable.
- Continue topology traversal where its separate budgets permit.

Distinguish traversal verification budget exhaustion from an individual edge's EVIDENCE_LIMIT.

Do not broadly catch unexpected processing failures and convert them into unavailable verification.

Document error precedence and actual work accounting.

## 15. Completeness and Partial Results

Return explicit topologyComplete.

When verification is requested, return explicit verificationComplete.

Overall complete must not be true when topology was truncated or requested verification remains unavailable.

When verification was not requested, represent that fact distinctly.

Report deterministic controlled reasons for:

- Depth limit.
- Node limit.
- Examined adjacency-entry limit.
- Returned-edge limit.
- Output-byte limit.
- Verification-attempt limit.
- Verification-reference limit.
- Individual evidence evaluation limit.

Distinguish exhausted reachable adjacency from a resource-limited prefix.

Never interpret resource-limited results as complete.

Completeness is relative only to the supplied validated graph, selected directions, relation filter and associated observation context.

It is not proof of:

- Complete source discovery.
- Complete semantic knowledge.
- Correctness of all relationships.
- Actual change impact.
- Live filesystem state.
- Absence of other dependencies.

## 16. Ownership and Pure Operations

Protect internal state against mutation of returned:

- Nodes.
- Edges.
- Discovery-parent metadata.
- Origin arrays.
- Verification summaries.
- Warning arrays.
- Applied options.
- Limit-reason arrays.
- Result collections.

Do not mutate or freeze caller-owned options.

Do not expose internal Maps, Sets or adjacency arrays.

Preserve all approved A, B and C ownership guarantees.

Perform zero target-project filesystem reads or writes during traversal and optional verification.

Do not access Git, network, runtime services, test execution or external analyzers.

Lazy trusted packaged schema-asset reads remain permitted.

Do not claim to bound caller-owned memory, arbitrary JavaScript Proxy traps or total process overhead.

## 17. Mandatory Regression Tests

Create:

`tests/ip07-d.test.cjs`

Additional focused test files are acceptable.

Preserve all 251 existing tests and intended assertions.

### Trusted inputs

Test:

- Genuine graph index.
- Forged graph index.
- Copied handle fields.
- Unsupported runtime values.
- Accessors without getter invocation.
- Valid existing start.
- Malformed start.
- Valid absent start.
- Oversized start.
- Exact ASCII and multibyte identity boundaries.
- Invalid option shapes and types.
- Unknown and duplicate relation filters.
- Omitted and empty relation filters.
- Every invalid numeric limit category.
- No expensive work after early rejection.

### Topology

Test:

- Forward.
- Reverse.
- Both directions.
- Relation-filtered traversal.
- Disconnected components.
- Isolated nodes.
- Linear chain.
- Branching graph.
- Diamond.
- Multiple shortest paths.
- Deterministic discovery-parent tie-breaking.
- Technical cycles.
- Permitted self-loops.
- Duplicate encounter of the same conceptual edge.
- Cross edges.
- Preserved stored direction.
- Distinct relations between the same endpoints.
- Different destinations.
- Determinism under input-edge and relation-filter permutation.

Define expected BFS order and depths independently.

### Exact boundaries

Test exact inclusive boundaries and one above wherever reachable:

- Depth.
- Discovered nodes.
- Examined adjacency entries.
- Returned edges.
- Result bytes.
- Verification attempts.
- Verification references.

Include zero-budget cases.

Include the start node in node accounting.

Demonstrate examined-entry charging before filtering and deduplication.

Test frontier exhaustion without false truncation.

Test a candidate that would exceed more than one limit.

Document deterministic limit precedence.

Verify no dangling discovery parent or returned edge endpoint.

Where an independent Graph limit makes a nominal traversal ceiling unreachable, demonstrate that earlier effective condition and test an isolated accounting helper where practical.

Do not weaken any upstream limit.

### Verification

Test:

- Disabled verification performs no evaluations.
- Selected edges evaluated at most once.
- Fresh support.
- Fresh refutation.
- Cross-origin contradiction.
- Partial support.
- Stale evidence.
- Unknown evidence.
- Inconclusive evidence.
- Existing edge without evidence.
- Correct warning and origin association.
- Individual EVIDENCE_LIMIT.
- Attempt-budget exhaustion.
- Aggregate-reference-budget exhaustion.
- Repeated input references.
- Verification unavailable without fabricated status.
- Topology can remain complete while verification is incomplete.
- No eager verification of unrelated edges.
- No re-evaluation merely because an edge is encountered twice.

### Ownership and work

Instrument:

- Adjacency candidate visits.
- Actual examined-entry accounting.
- Edge and inventory clone counts.
- Evaluator calls.
- Verification reference processing.
- Result serialization calls and bytes.
- Target-project filesystem reads and writes.

Demonstrate that bounded traversal does not clone an entire adjacency list before checking its remaining work budget.

Demonstrate no quadratic whole-result serialization.

Use bounded deterministic fixtures rather than unstable timing thresholds.

Test mutation isolation for returned nested data and unchanged caller options.

## 18. Cross-module Integration Regression

Extend or add a real-project fixture exercising:

1. Validated Knowledge records.
2. Actual SourceInventory hashing.
3. Explicit source-associated symbol or test observations.
4. Owned Node Index.
5. Both compatible validated graph documents.
6. Evidence-preserving merge.
7. Immutable GraphIndex.
8. Forward traversal from a Knowledge node.
9. Reverse traversal from a source node.
10. Both-direction traversal.
11. Relation filtering.
12. Shortest discovery depths and parents.
13. Contradictory cross-origin evidence.
14. Optional IP-05 verification.
15. Explicit topology truncation.
16. Explicit verification-budget truncation.
17. Actual source change and rescan.
18. Rebuilt context and changed freshness.
19. Old context retaining its previous observation meaning.
20. No implicit graph or lifecycle mutation.
21. Zero instrumented target-project reads and writes during pure graph operations.

Use valid graph relations and identities.

Do not invent unsupported relations merely to create a traversal fixture.

Restore instrumentation reliably.

This fixture establishes integrated behavior, not semantic proof or impact conclusions.

## 19. Documentation

Update:

- docs/graph-engine.md
- docs/evidence-verification.md
- docs/semantic-contract.md
- docs/DEVELOPMENT-STATE.md
- docs/IMPLEMENTATION-PLAN.md
- CHANGELOG.md

Record:

- Independent approval of IP-07-C.
- Exact traversal API.
- Options and runtime validation.
- BFS ordering and tie-breaking.
- Depth and direction semantics.
- Discovery-parent representation.
- Returned-edge policy.
- All traversal limits.
- Examined-entry accounting.
- Output-byte accounting.
- Optional verification and work budgets.
- Completeness semantics.
- Algorithmic complexity.
- Mutation isolation.
- Integration and boundary results.
- Remaining limitations.

Address nonblocking C-N01:

Clarify that the existing verification engine validates the projected GraphEdge and serializes its Evidence collection, rather than serializing the projected GraphEdge itself.

Address C-N02 through the separate traversal verification budgets.

Preserve historical findings and acceptance records.

Keep overall IP-07 pending integrated review.

## 20. Scope Restrictions

Do not implement:

- IP-08 database referential integrity.
- IP-09 structural analyzers.
- IP-10 Context or Impact interpretation.
- Graph file loading or writing.
- Bootstrap or Sync.
- CLI commands.
- Codex skills.
- Installer or migration workflows.
- External model calls.
- Graph databases.

Do not add dependencies.

Do not change existing persisted schemas, relation definitions or canonical identity grammar.

Do not increase approved limits.

Preserve all approved IP-06 and IP-07-A/B/C behavior.

Narrow trusted internal GraphIndex or verification access changes are permitted only with explicit justification and focused compatibility regressions.

Preserve TD-001 closure.

Do not commit or push.

## 21. Verification and Completion Report

Run:

- npm run typecheck
- npm run build
- node --test tests/ip07-d.test.cjs
- Any additional dedicated D regression files.
- npm test
- git diff --check
- git status --short

Report:

- Exact current HEAD.
- Exact changed and new files.
- Final public API signatures.
- Traversal defaults and hard limits.
- BFS ordering and shortest-path semantics.
- Actual resource accounting.
- Exact and effective boundary evidence.
- Topology and verification completeness behavior.
- Evaluator invocation counts.
- Clone and adjacency-processing counts.
- Result serialization instrumentation.
- Target-project read and write counts.
- Integration regression results.
- Compatibility with all previously approved subdivisions.
- Actual OS, Node.js and npm versions.
- Total, passed, failed and skipped test counts.
- Exact skip reasons.
- Remaining limitations.
- Deviations and unsatisfied mandatory requirements.

Complete the scoped production implementation and mandatory focused regressions rather than stopping at preliminary inspection or administrative documentation.

If a genuine technical blocker remains, identify the exact unsatisfied requirement and concrete supporting evidence.

Mark IP-07-D pending independent review only after completing all mandatory D requirements.

Do not declare overall IP-07 accepted.

Do not begin IP-08.

Do not commit or push.
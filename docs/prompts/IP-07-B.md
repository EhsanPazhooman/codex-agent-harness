# IP-07-B — Context-bound Graph Merge & Immutable Adjacency

## 1. Independent Acceptance of IP-07-A

IP-07-A including R01 has passed independent corrective review.

Read:

`docs/reviews/IP-07-A-R01-REVIEW.md`

Reviewed archive:

`codex agent harness(20261201-175501).zip`

SHA-256:

`48b99a5e165f6850d8b850526efcb8561a92de84dcc7c9b334fa4419fc61f624`

Accepted parent checkpoint:

`93848b655e81a5921df890a08a9f35124f2b5d59`

Independent verification on Linux, Node.js 22.16.0 and npm 10.9.2, under the unprivileged nobody user established:

- Typecheck passed.
- Build passed.
- Full suite: 219 passed, 0 failed, 0 skipped.
- All existing IP-06 tests passed.
- All fourteen IP-07-A tests passed.
- All three R01 corrective tests passed.
- Git diff check passed with environment and line-ending warnings.

A-F01, A-F02 and A-F03 are closed for the reviewed scope.

Independent A-F01 instrumentation confirmed 76 serializer calls before correction and 36 afterward. Direct Knowledge Index construction remained at 34 calls.

Record targeted IP-07-A approval in the development documentation.

Overall IP-07 remains incomplete.

## 2. Execution Scope

Complete IP-07-B only.

The original IP-07 specification remains authoritative.

Preserve:

- All 219 existing tests and intended assertions.
- Approved IP-07-A functionality.
- Existing uncommitted IP-07 work.
- Formal IP-06 acceptance and TD-001 closure.
- Existing persisted schemas and sixteen relation definitions.
- Approved IP-05 verification behavior.

The preliminary merge.ts and index.ts implementations are not independently approved.

Refine or replace those preliminary implementations as required.

Do not commit or push.

## 3. Required Reading

Read the available specifications, technical documentation and review evidence:

- docs/prompts/IP-07.md
- docs/prompts/IP-07-A.md
- docs/prompts/IP-07-A-R01.md
- docs/reviews/IP-07-A-R01-REVIEW.md
- docs/graph-engine.md
- docs/data-contracts.md
- docs/semantic-contract.md
- docs/evidence-verification.md
- docs/knowledge-lifecycle.md
- docs/DEVELOPMENT-STATE.md
- docs/IMPLEMENTATION-PLAN.md

Inspect:

- src/graph/nodes.ts
- src/graph/validation.ts
- src/graph/merge.ts
- src/graph/index.ts
- src/graph/preflight.ts
- src/graph/node-budget.ts
- src/contracts/models.ts
- src/contracts/relations.ts
- src/contracts/identities.ts
- src/knowledge/index.ts
- src/validation/validator.ts
- src/infrastructure/yaml.ts
- src/infrastructure/errors.ts
- Existing Graph and Evidence schemas.
- All relevant IP-05, IP-06 and IP-07 tests.

The original IP-07 and IP-07-A-R01 prompt files were absent from the reviewed archive. Retain the actual files if supplied. Do not fabricate historical prompt contents.

## 4. Objective

Implement:

1. Trusted context association for validated Graph documents.
2. Deterministic evidence-preserving merge.
3. An owned transient Unified Graph representation.
4. Immutable and deterministic incoming/outgoing adjacency indexes.
5. Exact conceptual-edge lookup.
6. Bounded resource usage and controlled diagnostics.
7. Focused security, ownership and integration regressions.

Do not implement Verification evaluation or BFS traversal in this subdivision.

## 5. B-F01 — Missing Graph Context Association

Independent review established the following preliminary B defect.

Reproduction:

1. Create a temporary project containing a.ts and b.ts.
2. Scan actual source content.
3. Construct owned Node Index A.
4. Validate a structural IMPORTS edge using Index A.
5. Change the actual content of a.ts.
6. Rescan the project.
7. Construct owned Node Index B.
8. Validate an empty semantic document using Index B.
9. Merge the two Graph documents.
10. Construct the Graph Index with Index B.

The preliminary implementation accepts this mixed-context merge and returns the structural outgoing edge.

Matching endpoint identifiers do not establish that the independently validated Graph documents belong to the same observation context.

This is a demonstrated missing association, not proof that the particular edge became semantically false.

### Required correction

Associate each successfully validated Graph handle with the exact owned Node Index used during reference validation.

Use private trusted ownership, such as a module-private WeakMap.

Retain the association through:

- Graph reference validation.
- Unified Graph merge.
- Graph Index construction.

Adopt exact object identity of the owned Node Index as the conservative in-process context boundary.

Require both input Graph documents to have been validated against the same owned Node Index instance.

Require the supplied Node Index at Graph Index construction to match the Unified Graph's associated Node Index.

Do not treat matching IDs, method names or caller-supplied context strings as sufficient.

Independently constructed equivalent Node Index instances may be conservatively rejected.

Do not create a persistent session database, cryptographic authorization mechanism or external observation service.

A narrow change to the approved Graph validation ownership implementation is authorized for this association. Preserve all A semantics and diagnostics.

Do not expose mutable internal ownership data or allow callers to manufacture trusted handles.

Document that exact in-process context identity is not proof of semantic correctness, authenticated provenance or complete discovery.

## 6. Unified Graph Contracts

Preserve the two persisted Graph concepts:

- project-knowledge/graph/relationships.yaml
- .harness/source-graph.yaml

Unified Graph remains transient and in-memory.

Preserve the existing persisted GraphDocument and GraphEdge schemas.

Use a separate transient UnifiedEdge representation.

The preliminary representation is acceptable if completed safely:

- from
- relation
- to
- origins
- evidence contributions containing the evidence and its contributing origins

Do not add multiple origins to the persisted GraphEdge schema.

Do not add a writable verification status.

Do not create a third persisted Graph document.

Use the existing models and relation registry.

## 7. Merge Input Boundary

Preserve or refine the existing API:

`mergeGraphDocuments(source: ValidatedGraph, semantic: ValidatedGraph): UnifiedGraph`

Accept only genuine validated handles created by the approved reference validator.

Validate trusted ownership before reading caller-provided methods or properties.

Require:

- Source document origin: structural_analysis.
- Semantic document origin: semantic_review.
- Exact matching owned Node Index context.

Reject:

- Forged or method-shaped objects.
- Swapped or incompatible origins.
- Missing Graph documents.
- Graphs validated under different Node Index instances.
- Invalid runtime values.
- Unsupported object shapes where applicable.

A genuine validated empty document is acceptable.

Missing input must not be silently interpreted as an empty document.

Return a controlled sanitized failure and no partial Unified Graph.

Do not perform project filesystem reads or writes.

## 8. Conceptual Edge Merge

Conceptual identity is exactly:

(from, relation, to)

Use collision-safe tuple identity.

Prefer nested maps or another demonstrably unambiguous bounded representation.

A conceptual edge occurring in both input documents must occur once in the Unified Graph.

Retain every contributing origin.

Distinct destinations remain distinct conceptual edges.

Distinct relations between the same endpoints remain distinct conceptual edges.

Do not infer inverse relations.

Do not apply unsupported cardinality or semantic-conflict rules.

Preserve technical cycles and permitted self-loops.

Each persisted input document has already rejected internal duplicate edges through IP-07-A.

Do not weaken that validation.

## 9. Evidence Deduplication and Provenance

Deduplicate evidence only when all structured fields are identical under canonical data equality.

Object insertion order is irrelevant.

Array order remains meaningful.

Preserve differences in:

- path
- hash
- kind
- result
- details
- symbol
- inputs

Preserve any other existing meaningful Evidence fields.

Absent optional fields must not be silently replaced with incompatible values.

Each distinct evidence contribution must retain all contributing origins.

The same fully identical evidence contributed by both documents appears once with both origins.

Preserve:

- Contradictory evidence.
- Stale-looking evidence.
- Partial evidence.
- Inconclusive evidence.
- Distinct evidence with matching path/hash.

Do not evaluate freshness or relevance during merge.

Do not combine partial evidence into complete support.

Do not discard evidence because of its result or origin.

Do not treat structural_analysis or semantic_review as proof.

## 10. Determinism and Work Boundaries

The Unified Graph must be deterministic under irrelevant reordering of:

- Input edges.
- Evidence collections.
- Object property insertion order.

Use explicit code-unit ordering rather than locale-dependent ordering.

Define deterministic ordering for:

- Conceptual edges.
- Origin arrays.
- Evidence contributions.
- Per-evidence origin arrays.

Preserve meaningful nested array order.

The preliminary merge repeatedly computes canonical evidence strings during linear evidence deduplication and sort comparisons.

Review and correct unnecessary repeated work.

Prefer computing a bounded canonical evidence key once per relevant occurrence and retaining it temporarily for deduplication and ordering.

Avoid repeated canonical serialization inside comparison functions.

Do not use ambiguous string concatenation for composite identity.

If canonical JSON keys or hashes are used:

- Bound their construction.
- Account for their memory/work contribution.
- Do not silently rely on hash equality alone if exact equality is required.
- Do not expose evidence contents in errors.

Document actual algorithmic complexity and significant temporary allocations.

## 11. Owned Unified Graph

Use private internal state and trusted ownership.

Do not expose internal Maps, Sets, arrays or mutable Evidence objects.

Return detached copies or demonstrably immutable safe views.

Protect internal state against mutation of:

- Original Graph documents.
- Original edge arrays.
- Original evidence and referenced-input arrays.
- Returned UnifiedEdge objects.
- Returned origin arrays.
- Returned evidence contributions.
- Returned complete edge arrays.
- Public API methods.

Do not mutate or freeze caller-owned objects.

Ensure Graph handles and Unified Graph handles cannot be forged merely by copying public fields.

Preserve context association independently of caller-visible output objects.

Do not reconstruct trusted state from untrusted detached edge copies.

## 12. Immutable Graph Index

Complete the preliminary API or an equivalent documented API:

`createGraphIndex(nodes: NodeIndex, graph: UnifiedGraph): GraphIndex`

Support:

- node(id)
- edge(from, relation, to)
- outgoing(id, relation?)
- incoming(id, relation?)

Require a genuine owned Unified Graph and its exact associated Node Index.

Build indexes once.

Use private structures for exact node, conceptual-edge and adjacency lookup.

Exact conceptual-edge lookup must require a valid relation argument.

Do not treat a missing required relation as an unrestricted adjacency query.

Validate runtime identity arguments through the existing canonical identity policy.

Validate relation filters using the unchanged relation registry.

Distinguish malformed lookup input from a valid but absent identity.

Define behavior for valid unknown nodes and absent edges.

Preserve original stored edge direction when returning incoming edges.

Do not manufacture inverse edges or reverse relation types.

Return deterministic detached results.

Relation-filtered adjacency must preserve the relative deterministic ordering.

Do not revalidate entire Graph documents, reserialize YAML, reparse evidence or rebuild indexes during normal lookup.

Avoid cloning an entire adjacency list merely to retrieve one exact edge.

Design the private ownership boundary so later bounded traversal can access appropriate internal adjacency data without trusting method-shaped caller objects.

Do not implement the traversal algorithm yet.

## 13. Resource Boundaries

Preserve existing IP-07-A and IP-06 limits.

Each persisted input document remains subject to:

- 1 MiB YAML.
- Depth 64.
- 10,000 structured nodes.
- Existing logical string/key accounting.
- Final serialized-byte check.

Define separate documented combined-view limits for:

- Conceptual edge count.
- Evidence contribution count.
- Total evidence occurrences.
- Node/edge identity bytes.
- Origin and provenance metadata.
- Combined structured data and temporary key bytes.
- Index construction work.

The preliminary Unified Graph is checked using the shared serializer.

Inspect whether retaining that conservative combined cap or adopting explicit transient accounting is appropriate.

Do not weaken existing limits merely to accept larger fixtures.

Do not assume that two individually bounded persisted documents automatically imply that every temporary representation and indexed combination is adequately bounded.

Repeated logical occurrences must be charged appropriately.

Apply early count and byte guards before expensive combined allocations where practical.

Avoid unbounded intermediate canonical strings.

Do not silently drop distinct evidence, truncate origin metadata or partially construct an authoritative Unified Graph.

Distinguish resource failures from malformed contracts and ordinary serialization failures.

Do not classify every caught exception as GRAPH_LIMIT.

Document effective capacities and interacting limits.

Do not claim to bound caller-owned memory, arbitrary Proxy traps or total process overhead.

## 14. Mandatory Regression Tests

Create:

`tests/ip07-b.test.cjs`

Preserve all existing 219 tests and intended assertions.

### Context and trusted ownership

Test:

- Both Graph documents validated against the same owned Node Index.
- Independently constructed equivalent Node Index instances.
- Actual changed-source reproduction of B-F01.
- Different supplied Knowledge records with matching endpoint IDs.
- Missing Graph document.
- Genuine validated empty documents.
- Forged validated Graph handles.
- Forged Unified Graph handles.
- Forged Node Index handles.
- Swapped origins.
- Graph Index construction with a mismatched owned Node Index.
- Accessors without getter invocation at untrusted handle boundaries.
- No partial authoritative result on failure.

### Merge

Test:

- Empty source and semantic documents.
- Disjoint edges.
- Shared conceptual edge.
- Distinct relations between the same endpoints.
- Different destinations.
- Both contributing origins retained.
- Collision-safe conceptual identity.
- Technical cycles.
- Permitted self-loops.
- Deterministic ordering independent of input edge ordering.

### Evidence

Test:

- Identical evidence within and across origins.
- Canonical equality under reordered object properties.
- Differences in every meaningful Evidence field.
- Differences in optional symbol.
- Differences in referenced inputs.
- Meaningful referenced-input array ordering.
- Contradictory evidence retained.
- Partial and inconclusive evidence retained.
- Evidence provenance for one or both contributing origins.
- Deterministic contribution ordering.
- No premature verification evaluation.

### Immutable adjacency

Test:

- Exact node lookup.
- Exact conceptual-edge lookup.
- Outgoing adjacency.
- Incoming adjacency.
- Relation filters.
- Isolated nodes.
- Valid unknown node identities.
- Missing edges.
- Invalid node identity arguments.
- Invalid or missing required relation arguments.
- Exact stored direction.
- Deterministic ordering.
- Returned node mutation isolation.
- Returned edge mutation isolation.
- Returned origin-array mutation isolation.
- Nested Evidence mutation isolation.
- Referenced-input mutation isolation.
- Returned adjacency-array mutation isolation.
- Public API method ownership.
- Caller inputs remain unfrozen and unchanged.

### Resource tests

Test:

- Exact applicable combined limits.
- One above each reachable limit.
- Valid individual documents whose combined view exceeds a limit.
- Shared logical evidence occurrences.
- Large repeated evidence.
- Large canonical-key construction.
- Controlled error classification.
- No partial authoritative result.
- Preservation of all distinct evidence on successful merge.

If interacting independent limits make a nominal boundary unreachable, demonstrate the effective condition and test an isolated accounting helper where appropriate.

Do not increase limits or weaken existing contracts to manufacture fixtures.

Use instrumentation to demonstrate:

- Canonical evidence key processing is not repeated quadratically.
- Sort comparisons do not repeatedly serialize complete Evidence objects.
- Ordinary adjacency and exact-edge lookup perform zero YAML serialization.
- Malformed handles and known oversized inputs are rejected before unnecessary expensive processing.
- Zero target-project reads or writes within pure Graph operations.

Use bounded deterministic fixtures rather than requiring process crashes or unstable timing thresholds.

Define expected results independently of the implementation wherever practical.

## 15. Integration Regression

Extend or add a real-project integration fixture.

Exercise:

1. Synthetic temporary project creation.
2. Actual Knowledge validation.
3. Real SourceInventory hashing.
4. Owned Node Index construction.
5. Explicit source-associated symbol or test observations.
6. Valid structural and semantic documents under the same context.
7. Shared conceptual-edge merge.
8. Preservation of contradictory evidence and contributing origins.
9. Exact node and edge lookup.
10. Forward and incoming adjacency queries.
11. Relation filtering.
12. Mutation isolation.
13. Rejection of incompatible rebuilt contexts.
14. Zero target-project reads and writes during the pure operations.

Preserve the approved IP-06 and IP-07-A integration coverage.

This scenario must not claim semantic verification or full traversal.

## 16. Scope Restrictions

Do not implement:

- IP-07-C verification evaluation.
- IP-07-D BFS traversal.
- IP-08 database referential integrity.
- Graph file loading or writing.
- Structural analyzers.
- Context or Impact workflows.
- Bootstrap or Sync.
- CLI commands.
- Codex skills.
- Installer or migration workflows.
- External model calls.
- Graph databases.

Do not modify approved IP-01 through IP-06 behavior.

Narrow context-association changes to IP-07-A are permitted with explicit justification and regressions.

Do not change existing schemas, relation definitions or identity grammar.

Do not add dependencies.

Do not reopen TD-001 without a separately demonstrated regression and review.

Do not commit or push.

## 17. Documentation

Update:

- docs/graph-engine.md
- docs/DEVELOPMENT-STATE.md
- docs/IMPLEMENTATION-PLAN.md
- docs/semantic-contract.md
- CHANGELOG.md

Record:

- Independent approval of IP-07-A including R01.
- Closure of A-F01 through A-F03.
- B-F01 reproduction and correction.
- Exact public API signatures.
- Trusted context and ownership policy.
- Unified-edge identity.
- Evidence equality and provenance.
- Deterministic ordering.
- Adjacency and lookup behavior.
- Combined resource limits.
- Algorithmic complexity.
- Mutation isolation.
- Remaining limitations.
- Deferred Verification and Traversal work.

Preserve historical findings and acceptance records.

Keep overall IP-07 incomplete.

Do not fabricate missing historical prompt files.

## 18. Verification and Completion Report

Run:

- npm run typecheck
- npm run build
- node --test tests/ip07-b.test.cjs
- npm test
- git diff --check
- git status --short

Report:

- Exact current HEAD.
- Exact changed and new files.
- B-F01 before/after reproduction.
- Final public API signatures.
- Context-binding policy.
- Ownership architecture.
- Conceptual-edge merge semantics.
- Evidence deduplication and provenance.
- Deterministic ordering.
- Adjacency and exact-edge lookup.
- Algorithmic complexity.
- Actual resource limits.
- Exact boundary regression evidence.
- Instrumented processing and serialization counts.
- Target-project read/write counts.
- Compatibility with IP-06 and approved IP-07-A.
- Integration regression results.
- Actual OS, Node.js and npm versions.
- Total, passed, failed and skipped test counts.
- Exact skip reasons.
- Remaining limitations.
- Explicit confirmation of any unsatisfied mandatory requirements.

Complete the scoped production implementation and mandatory focused regressions rather than stopping after inspection.

If a genuine blocker remains, identify the exact unsatisfied requirement and concrete supporting evidence.

Mark IP-07-B pending independent review only after completing its required implementation and regressions.

Do not begin IP-07-C.

Do not commit or push.
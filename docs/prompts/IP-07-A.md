# IP-07-A — Node Index & Graph Reference Validation

## 1. Execution Strategy

The original IP-07 implementation was attempted twice.

The first attempt recorded IP-06 acceptance and TD-001 closure.

The second attempt created preliminary implementations of:

- src/graph/nodes.ts
- src/graph/validation.ts
- src/graph/merge.ts
- src/graph/index.ts
- tests/ip07.test.cjs

The second attempt reported 202 tests, with 179 passed, zero failed and 23 skipped on Windows.

No technical blocker was established, but the complete IP-07 scope remained unfinished.

The developer now adopts the following implementation subdivisions:

- IP-07-A — Node Index & Graph Reference Validation.
- IP-07-B — Graph Merge & Immutable Adjacency.
- IP-07-C — Graph Evidence & Verification.
- IP-07-D — Bounded Traversal.

Each subdivision requires independent review before proceeding.

The original IP-07 specification remains authoritative. This subdivision changes execution order, not the overall requirements.

Complete IP-07-A only.

## 2. Accepted Parent and Working Tree

Accepted parent checkpoint:

`93848b655e81a5921df890a08a9f35124f2b5d59`

IP-06 has been formally accepted.

TD-001 is closed for the reviewed serializer defect.

Preserve:

- All 200 accepted baseline tests.
- The two existing preliminary IP-07 tests.
- The recorded IP-06 acceptance.
- All existing uncommitted Graph implementations.
- The preliminary merge and adjacency components.

Do not delete or revert the preliminary IP-07-B work.

Make narrow compatibility changes to preliminary B components only if necessary to maintain compilation or preserve existing tests.

Do not commit or push.

## 3. Required Reading

Read the original specification:

`docs/prompts/IP-07.md`

Inspect the applicable architecture and contract documentation:

- docs/data-contracts.md
- docs/semantic-contract.md
- docs/source-awareness.md
- docs/evidence-verification.md
- docs/knowledge-lifecycle.md
- docs/DEVELOPMENT-STATE.md
- docs/IMPLEMENTATION-PLAN.md

Inspect:

- src/graph/nodes.ts
- src/graph/validation.ts
- src/graph/merge.ts
- src/graph/index.ts
- src/contracts/models.ts
- src/contracts/identities.ts
- src/contracts/relations.ts
- src/contracts/source.ts
- src/knowledge/index.ts
- src/validation/validator.ts
- src/source/state-validation.ts
- src/source/inventory.ts
- src/infrastructure/yaml.ts
- src/infrastructure/paths.ts
- src/infrastructure/errors.ts
- Existing Graph and Knowledge schemas.
- Existing IP-03 through IP-07 tests.

Resolve actual repository paths.

Do not fabricate missing historical documentation.

## 4. Objective

Complete a deterministic, bounded, read-only Node Index and Graph reference-validation boundary.

The result must establish that supplied Graph edges refer to actual eligible nodes in the supplied validated Knowledge and source observations.

This does not establish semantic truth, complete project discovery, authenticated provenance or current evidence verification.

Prefer preserving the preliminary public API where practical.

Document exact final signatures.

## 5. Node Index Construction

Construct the Node Index from:

- Validated located Knowledge records.
- A validated current SourceInventory.
- Optional explicit symbol and test observations.

The existing decision to accept located records and validate them through createKnowledgeIndex is acceptable.

Do not trust arbitrary method-shaped objects masquerading as KnowledgeIndex or NodeIndex.

Define a trusted construction boundary.

Reuse existing identity contracts and complete validators.

### Knowledge nodes

Support all twelve existing Knowledge record types.

Use exact validated conceptual IDs and actual record types.

Record filename changes must not change conceptual node identity.

Do not duplicate complete Knowledge record bodies into nodes.

Reject duplicate or incompatible node identities.

### Source file nodes

Only validated hashed observations establish eligible current FILE nodes.

Preserve canonical path spelling and case.

Distinguish unavailable and uncertain source observations from resolvable files.

Unreadable, oversized, disappeared, unhashed and unresolved observations must not establish eligible nodes.

Do not classify an omitted path as deleted merely because inventory discovery is complete.

Do not read target files to resolve references.

### Symbol and test nodes

Require explicit caller-supplied observations.

Reuse existing SYM and TEST identity grammar.

Require a resolvable parent FILE node.

Validate actual observation kind and parent association.

Prefer requiring a canonical source hash matching the current hashed parent file observation.

If the preliminary API uses a different source-version association policy, inspect it and document the adopted policy and rationale.

Reject stale, incompatible or malformed observation hashes where required.

Do not infer symbol or test existence from lexical identity validity.

Do not automatically create nodes from edge endpoints.

Do not implement language parsers or test discovery.

The caller establishes observation-session context and semantic provenance.

## 6. Strict Input Validation

Treat all public runtime inputs as untrusted.

Validate:

- Collection shapes.
- Observation wrappers.
- Required and allowed fields.
- String types.
- Identity syntax and canonical representation.
- Observation kinds.
- Parent association.
- Resource limits.

Reject unsupported prototypes, unexpected properties, accessors, symbols, sparse arrays, dangerous keys, cycles and unsupported structured values where applicable.

Do not invoke untrusted getters.

Do not rely solely on TypeScript types.

Avoid generic cloning of large malformed inputs before appropriate resource checks.

Do not use sort-and-join of arbitrary untrusted property names.

Do not promise protection against arbitrary JavaScript Proxy traps.

## 7. Node Index Ownership and Ordering

Use private internal state and detached public outputs.

Support exact lookup and deterministic enumeration.

Protect internal state against mutation of:

- Original Knowledge records.
- Original inventory.
- Original observation objects.
- Original collections.
- Returned nodes and arrays.
- Public API methods.

Do not mutate or freeze caller-owned objects.

Use explicit code-unit ordering.

Do not use locale-dependent ordering.

Do not collapse case-distinct identities by normalization.

Reject noncanonical or ambiguous inputs under the existing identity policy.

No repeated expensive serialization during ordinary lookup operations.

## 8. Graph Reference Validation

Reuse existing complete Graph validators and persistence validation.

For every supplied Graph document:

- Validate its schema version.
- Validate the complete Graph contract.
- Validate all edge contracts.
- Enforce the expected document origin.
- Resolve both endpoints against the trusted Node Index.
- Check actual resolved endpoint kinds.
- Apply permitsEndpoints from the existing RELATIONS registry.
- Reject duplicate conceptual edges.

Expected origins:

- Semantic Knowledge Graph: semantic_review.
- Source Dependency Graph: structural_analysis.

Do not accept mixed or mismatched origins in a document intended for one origin.

Preserve the existing sixteen relation definitions exactly.

Do not introduce inverse relations, new relation types or new cardinality restrictions.

### Duplicate identity

Conceptual edge identity is the exact tuple:

(from, relation, to)

Use collision-safe tuple identity.

Reject duplicate conceptual edges within each document, including identical copies and duplicates with differing evidence.

Do not use last-write-wins behavior.

### Cycle policy

Preserve hierarchical acyclicity for CONTAINS.

The current capability-to-feature endpoint restriction already prevents valid hierarchical cycles.

Do not weaken the registry to create artificial hierarchy-cycle fixtures.

Technical dependency cycles are legitimate.

Do not reject permitted DEPENDS_ON or IMPORTS cycles solely because they contain cycles.

Do not introduce unsupported self-loop restrictions.

Traversal itself remains IP-07-D.

## 9. Diagnostics and Failure Semantics

Use controlled and sanitized outcomes.

Distinguish at least:

- Malformed contract or identity.
- Invalid relation or endpoint kind.
- Unresolved Knowledge reference.
- Unavailable or uncertain file observation.
- Unresolved symbol or test.
- Duplicate node or edge.
- Invalid document origin.
- Unsupported schema version.
- Resource exhaustion.

Where existing validators combine some categories, preserve their public contracts and introduce narrow controlled Graph-level distinctions as necessary.

Do not misclassify unrelated exceptions as resource limits.

Preserve the existing NOT_PERSISTABLE contract and confirmed PersistenceLimitError distinction.

Do not expose protected filenames, raw exception messages, absolute paths or sensitive Evidence details.

Do not return a partially validated authoritative Graph.

A valid empty Graph document must be distinguishable from a failed validation.

Do not silently remove dangling edges or fabricate placeholder nodes.

## 10. Resource Boundaries

Preserve approved limits:

- 1 MiB per persisted YAML document.
- Depth 64.
- 10,000 structured nodes.
- Existing early logical string/key byte accounting.
- Final serialized-byte check.
- Existing Knowledge Index and SourceInventory limits.

Define documented limits for:

- Optional observation count.
- Total node count.
- Aggregate node identity and observation metadata bytes.
- Graph document edges.
- Evidence counts and bytes where required.
- Validation work and temporary structured data.

Review the existing preliminary limits rather than introducing arbitrary unbounded collections.

Apply early count and string checks before expensive processing where practical.

Count repeated logical occurrences.

Do not silently truncate input.

Do not increase approved limits.

Do not introduce unbounded intermediate serialized representations.

Document interactions between independent limits and effective maximum capacity.

Do not claim a complete process-memory guarantee.

## 11. Mandatory Focused Regressions

Create:

`tests/ip07-a.test.cjs`

Preserve all 202 existing tests and their intended assertions.

### Knowledge nodes

- All twelve Knowledge record types.
- Exact validated IDs and actual kinds.
- Filename-independent conceptual identity.
- Empty supplied Knowledge collection.
- Invalid Knowledge records.
- Duplicate Knowledge identities.

### File nodes

- Actual source inventory hashing.
- Valid canonical FILE identity.
- Exact path spelling and case.
- Noncanonical and unsafe identities.
- Missing observations.
- Unreadable observations.
- Oversized observations.
- Disappeared and unresolved observations.
- Incomplete inventory with valid observed hashes.
- No false deletion inference from omitted paths.

### Symbol and test observations

- Valid canonical SYM and TEST observations.
- Correct parent FILE association.
- Missing or unavailable parent.
- Incorrect observation kind.
- Invalid identity.
- Duplicate and conflicting observations.
- Matching source hashes.
- Stale hashes.
- Malformed hashes.
- No implicit node creation from an edge.

### Reference validation

- Valid edges for every existing relation.
- Wrong actual endpoint kinds.
- Missing from endpoint.
- Missing to endpoint.
- Unresolved Knowledge references.
- Unavailable source observations.
- Unresolved symbols and tests.
- Invalid relation names.
- Invalid identities.
- Expected semantic and structural origins.
- Origin mismatch.
- Unsupported schema version.
- Duplicate identical edges.
- Duplicate conceptual edges with different evidence.
- Distinct valid edges.
- Valid empty document.
- No partial authoritative result on failure.

### Cycle policy

- Valid CONTAINS hierarchy.
- Rejection of invalid hierarchical endpoint combinations.
- Valid technical dependency cycles.
- Permitted self-loops where consistent with the existing registry.

### Security and ownership

- Malformed observation wrappers.
- Extra fields.
- Sparse arrays.
- Unsupported prototypes.
- Symbols and dangerous keys.
- Accessors with zero getter invocation.
- Input mutation isolation.
- Returned node and array mutation isolation.
- Public API ownership.
- No repeated serializer calls during normal node lookup.
- Sanitized diagnostics.
- No target-project filesystem reads or writes inside pure Graph operations.

### Resource limits

- Exact observation-count boundary and one above.
- Applicable node-count boundaries.
- Aggregate identity/metadata limits.
- Oversized strings.
- Repeated shared data.
- Graph document persistence limits.
- Correct distinction between malformed input and resource failure.
- No partial authoritative output following failure.

Use independently defined expected results wherever practical.

Use bounded fixtures and deterministic instrumentation.

Do not rely solely on a generic assertion that some exception occurred when a precise controlled failure can be asserted.

## 12. Integration Regression

Add at least one focused integration scenario that:

1. Creates a synthetic temporary project.
2. Loads or validates actual Knowledge records.
3. Scans real source files using scanSourceInventory.
4. Constructs the Node Index.
5. Supplies explicit symbol or test observations.
6. Validates valid semantic and structural Graph documents.
7. Rejects a dangling or incompatible reference.
8. Confirms that the Graph operations do not modify project files.

Preserve existing IP-06 integration coverage.

Graph merge, graph verification and traversal behavior will receive dedicated completion and review in later subdivisions.

## 13. Documentation

Create or update:

- docs/graph-engine.md
- docs/DEVELOPMENT-STATE.md
- docs/IMPLEMENTATION-PLAN.md
- CHANGELOG.md

Record the four IP-07 subdivisions.

Clearly distinguish:

- Completed IP-07-A functionality.
- Preliminary IP-07-B work.
- Outstanding IP-07-C and IP-07-D work.
- Final integrated IP-07 acceptance.

Document:

- Exact Node Index APIs.
- Trusted construction boundary.
- Node eligibility rules.
- Source and observation association policy.
- Reference validation.
- Origin restrictions.
- Duplicate and cycle policies.
- Resource limits.
- Ownership and ordering.
- Controlled error behavior.
- Discovery and semantic limitations.
- Deferred Graph I/O.

Preserve all previous acceptance and review records.

## 14. Scope Restrictions

Complete IP-07-A only.

Do not begin dedicated completion of:

- IP-07-B — Graph Merge & Immutable Adjacency.
- IP-07-C — Graph Evidence & Verification.
- IP-07-D — Bounded Traversal.

Do not implement IP-08 or later packages.

Do not implement Graph writers, Graph file loading, structural analyzers, Context, Impact, Bootstrap, Sync or CLI commands.

Do not add dependencies.

Do not change existing schemas or relation definitions.

Preserve approved IP-01 through IP-06 behavior.

Narrow shared compatibility changes require explicit justification and regressions.

## 15. Verification and Completion Report

Run:

- npm run typecheck
- npm run build
- node --test tests/ip07-a.test.cjs
- npm test
- git diff --check
- git status --short

Report:

- Exact current HEAD.
- Exact changed and new files.
- Final public API signatures.
- Node eligibility and observation policy.
- Trusted construction boundary.
- Reference validation outcomes.
- Relation and origin validation.
- Duplicate and cycle behavior.
- Resource-boundary evidence.
- Ownership and mutation-isolation evidence.
- Integration regression results.
- Actual OS, Node.js and npm versions.
- Total, passed, failed and skipped test counts.
- Exact skip reasons.
- Remaining limitations.
- Deviations and outstanding requirements.

Complete the scoped production implementation and mandatory focused regressions.

Do not stop after inspection, baseline verification or preliminary interfaces.

If a genuine blocker remains, identify the exact unsatisfied requirement and concrete supporting evidence.

Mark IP-07-A pending independent review only when its required implementation and regressions are complete.

Keep overall IP-07 incomplete.

Do not commit or push.
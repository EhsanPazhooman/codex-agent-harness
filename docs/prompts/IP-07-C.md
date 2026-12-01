# IP-07-C — Context-bound Graph Evidence & Verification

## 1. Independent Acceptance of IP-07-B

IP-07-B including R01 passed independent corrective review.

Read:

- `docs/reviews/IP-07-A-R01-REVIEW.md`
- `docs/reviews/IP-07-B-REVIEW.md`
- `docs/reviews/IP-07-B-R01-REVIEW.md`

Reviewed archive:

`codex agent harness(20261201-182755).zip`

SHA-256:

`47c3e9861b36aa2eca4fa563ecf0cae8f8c65ad86c09a65424289dcea37701e4`

Accepted parent checkpoint:

`93848b655e81a5921df890a08a9f35124f2b5d59`

Independent verification on Linux x86_64, Node.js 22.16.0 and npm 10.9.2, under the unprivileged nobody user established:

- Typecheck passed.
- Build passed.
- Full suite: 238 passed, zero failed, zero skipped.
- All existing IP-07-A and B regressions passed.
- All three B-R01 corrective tests passed.
- Git diff check passed with environment and line-ending warnings.

B-F02 before/after independent reproduction:

- Oversized identity: 8,388,613 UTF-8 bytes.
- Previous implementation: two parser calls and one 8,388,646-byte serialized tuple.
- Corrected implementation: GRAPH_LIMIT, zero parser calls, zero tuple serializations, zero tuple bytes and zero clones.
- Existing-edge control: two parser calls, zero tuple serializations and one selected-edge clone.

A-F01 through A-F03 and B-F01 through B-F02 are closed for the reviewed scope.

Record targeted IP-07-B approval.

Overall IP-07 remains incomplete.

## 2. Scope and Required Reading

Complete IP-07-C only.

Preserve all 238 existing tests and intended assertions, all approved IP-01 through IP-06 functionality, and approved IP-07-A and B behavior.

The original IP-07 specification remains authoritative.

Inspect:

- docs/graph-engine.md
- docs/evidence-verification.md
- docs/semantic-contract.md
- docs/data-contracts.md
- docs/DEVELOPMENT-STATE.md
- docs/IMPLEMENTATION-PLAN.md
- docs/prompts/IP-07-A.md
- docs/prompts/IP-07-B.md
- Available original IP-07 and corrective prompts.
- Existing IP-05, IP-06 and IP-07 review reports.

Inspect the actual implementation:

- src/graph/nodes.ts
- src/graph/validation.ts
- src/graph/merge.ts
- src/graph/index.ts
- src/graph/preflight.ts
- src/graph/node-budget.ts
- src/graph/merge-budget.ts
- src/evidence/verification.ts
- src/evidence/freshness.ts
- src/evidence/budget.ts
- src/contracts/verification.ts
- src/contracts/models.ts
- src/contracts/relations.ts
- src/contracts/identities.ts
- src/contracts/source.ts
- src/source/state-validation.ts
- src/validation/validator.ts
- src/infrastructure/yaml.ts
- src/infrastructure/errors.ts
- Existing graph and evidence schemas.
- Existing IP-05, IP-06 integrated, and IP-07 regression tests.

Resolve actual repository paths.

The original IP-07, IP-07-A-R01 and IP-07-B-R01 prompt files were absent from the reviewed archive. Retain the original files if supplied; do not fabricate historical prompt contents.

## 3. Objective

Implement a deterministic, bounded, read-only verification integration for actual resolved conceptual edges in the owned Unified Graph or Graph Index.

The component must:

1. Select an actual existing conceptual edge through a trusted graph boundary.
2. Establish the applicable owned source observation context.
3. Evaluate all distinct merged evidence through the existing IP-05 verification engine.
4. Preserve evidence-index association and origin provenance.
5. Preserve every applicable IP-05 warning.
6. Distinguish computed status from unavailable evaluation.
7. Preserve mutation isolation.
8. Provide a bounded interface suitable for future traversal integration.

Do not implement traversal or Context/Impact interpretation.

Prefer a narrow module:

`src/graph/verification.ts`

Document the exact final API.

## 4. Trusted Verification Context

Adopt the following conservative implementation policy.

The source inventory used to construct the Node Index is the observation snapshot associated with the resulting graph context.

Retain the already validated, owned SourceInventory internally during buildNodeIndex.

Do not retain a caller-owned mutable inventory object.

Associate that inventory with the existing trusted Node Index instance using private ownership.

Retain the existing exact Node Index context association through Graph validation, merge and Graph Index construction.

A graph verification operation must use the owned inventory associated with the selected graph's context.

Do not accept an unrelated caller-supplied inventory as if it were the same context merely because paths, scope fingerprints or node IDs match.

Do not expose mutable internal inventory data.

A narrow compatibility change to nodes.ts and index.ts is permitted to establish the private association and trusted verification access.

Preserve every existing public NodeIndex and GraphIndex method and its reviewed behavior.

If the developer obtains a newer inventory:

- Rebuild the Node Index with the new validated observations.
- Revalidate the graph documents against the new context.
- Merge and construct a compatible Graph Index.
- Evaluate the existing associated evidence against that context.

Revalidation may fail if an endpoint or explicit observation is no longer available.

Do not silently remove unresolved edges to obtain a successful verification result.

Distinguish graph-reference availability from evidence freshness.

This policy does not prove that the inventory still matches the live filesystem at the moment of verification.

The caller remains responsible for correct project, observation-session and claim association.

No cryptographic authentication, persistent session registry or historical claim fingerprint is introduced.

## 5. Public API and Ownership

Prefer an on-demand API equivalent to:

```typescript
verifyUnifiedEdge(
  index: GraphIndex,
  from: string,
  relation: Relation,
  to: string
): UnifiedEdgeVerificationResult | undefined
```

The exact return type may be refined to provide explicit unavailable outcomes.

Requirements:

- Accept only a genuine owned GraphIndex, not a method-shaped object.
- Reject forged or copied handles before invoking caller-provided methods.
- Preserve the exact in-process context association.
- Reuse the B-R01 lookup input limits.
- Validate both endpoint identities before expensive processing.
- Require an exact supported relation.
- Do not coerce untrusted arguments.
- Select an actual stored conceptual edge.
- Do not accept arbitrary detached UnifiedEdge objects as trusted evaluated claims.
- Distinguish a valid absent edge from malformed input.
- Distinguish an existing edge with no evidence from an absent edge.
- Return newly owned results or safe immutable views.

If a prepared verification evaluator is introduced, it must itself have a genuine trusted context boundary.

Avoid evaluating every edge eagerly during Graph Index construction.

Do not add verification fields to persisted GraphEdge or GraphDocument schemas.

## 6. Reuse IP-05

Do not implement a second verification precedence algorithm.

Inspect and reuse the existing:

- verifyGraphEdge
- Existing internal verification implementation.
- evaluateValidatedEvidence
- checkEvidenceBudget
- VerificationResult and warning types.

A straightforward implementation may project a trusted UnifiedEdge into an ordinary transient GraphEdge and call verifyGraphEdge once, using every distinct evidence contribution and the owned inventory.

If a representative origin is required for the transient projection, select it deterministically and document that it is merely a compatibility field. It does not replace the original provenance and does not imply stronger authority.

Do not persist or expose the projection as a reviewed semantic or structural document.

Alternatively, narrowly refactor the common IP-05 verification implementation into a reusable internal evaluator.

Any shared-module change must:

- Preserve existing public APIs.
- Preserve existing result ordering.
- Preserve existing warning codes.
- Preserve evidence-reference and byte limits.
- Preserve error contracts.
- Be justified with focused compatibility regressions.

Do not weaken complete validation merely to avoid work.

Do not duplicate the precedence rules in Graph code.

## 7. Evidence Merge Semantics

Use all distinct evidence contributions from the selected UnifiedEdge.

Preserve the exact canonical contribution ordering established by IP-07-B.

An identical Evidence item contributed by both origins is evaluated once and retains both contributing origins.

Distinct evidence items must remain distinct even if their paths and hashes match.

Preserve differences in:

- path
- hash
- kind
- result
- details
- symbol
- inputs
- Meaningful input-array order.

Do not independently verify each origin and choose the most favorable result.

Evaluate the entire conceptual claim's merged evidence collection together.

Do not merge partial items into full support.

Do not discard contradictory, stale, unknown or inconclusive evidence.

Do not infer evidence sufficiency from relation name, origin or the number of evidence items.

## 8. Verification Precedence

Preserve approved IP-05 behavior exactly:

1. Fresh relevant refutation gives contradicted.
2. Fresh full support without fresh refutation gives verified.
3. Fresh partial support gives partially_verified.
4. Previously relevant non-inconclusive stale or unknown evidence gives stale.
5. Otherwise the result is unverified.

An inconclusive item contributes neither support nor refutation.

Fresh supports plus fresh refutes must give contradicted, including when contributed by different origins.

Fresh supports plus stale refutes gives verified, with applicable stale and conflict warnings.

Fresh partial evidence plus stale full support gives partially_verified.

Multiple fresh partial items do not establish full support.

No evidence gives unverified for an existing edge.

Do not use lifecycle status as verification evidence.

Do not automatically promote or downgrade Knowledge lifecycle.

## 9. Evidence Freshness and Warnings

Preserve the complete IP-05 per-reference semantics.

For each evidence item:

- Reference index zero is the main path.
- Subsequent reference indices follow the exact inputs array order.
- A matching current hash establishes local byte equality.
- A mismatching hash makes that reference stale.
- Missing observations remain unknown.
- Unreadable, oversized, disappeared and unresolved observations remain unknown.
- Outside-scope references remain unknown.
- Any mismatch makes the evidence stale.
- Otherwise any unknown makes it unknown.
- Otherwise it is fresh.

Preserve all existing warnings:

- stale_evidence
- unknown_evidence
- inconclusive_evidence
- conflicting_evidence
- local_bytes_only

Do not convert unknown into deletion or freshness.

Do not suppress unrelated evidence findings because another item refutes the claim.

Partial discovery does not invalidate independently observed matching hashes.

No filesystem inspection may be performed to resolve evidence uncertainty.

## 10. Verification Provenance

Return sufficient information to associate every IP-05 evidence_index with the exact canonical UnifiedEdge evidence contribution and its origin list.

A proposed transient shape is:

```typescript
interface UnifiedEdgeVerification {
  from: string;
  relation: Relation;
  to: string;
  origins: readonly Origin[];
  verification: VerificationResult;
  evidenceOrigins: readonly {
    evidence_index: number;
    origins: readonly Origin[];
  }[];
}
```

The shape may be refined to follow repository conventions.

Requirements:

- Evidence index alignment must be exact.
- Preserve per-item origin attribution.
- Preserve both origins for deduplicated evidence.
- Preserve warning indices.
- Do not sort evidence independently after evaluation.
- Do not accidentally associate findings with a different evidence contribution.
- Collection-level warnings without an evidence index must remain collection-level.

Avoid duplicating complete evidence bodies unnecessarily.

Preserve the existing sanitized positional diagnostics.

Do not include raw exception messages, protected paths, absolute paths or sensitive Evidence details in errors.

Exact selected edge identities and normal provenance metadata are result data, not raw diagnostic leakage.

## 11. Semantic Limitations

VERIFIED_BY is a relationship claim, not automatic evidence sufficiency.

An existing VERIFIED_BY edge may be:

- verified
- partially_verified
- unverified
- stale
- contradicted

TESTED_BY does not prove that tests ran or passed.

A matching test or runtime observation hash does not establish current runtime behavior.

Preserve local_bytes_only warnings for test_run and runtime_observation evidence.

Do not execute tests, inspect runtime services, invoke language analyzers or infer semantic truth from evidence details.

Structural-analysis origin does not automatically establish verified status.

Semantic-review origin does not automatically establish verified status.

Matching hashes do not authenticate the evidence author, establish claim relevance or prove completeness of referenced inputs.

## 12. Resource and Error Boundaries

Preserve the existing B-R01 inclusive 1 MiB UTF-8 identity lookup limit.

Preserve IP-05 evidence limits:

- At most 1,000 primary and referenced input paths per evaluation.
- Repeated references count individually.
- At most 1 MiB early logical evidence string/key bytes.
- Existing final serialized evidence byte limit.
- Existing structural limits.

Do not raise these limits.

A UnifiedEdge may be valid for merge but exceed the smaller per-evaluation evidence-reference budget.

Such a case must not be reported as unverified, stale or verified.

Return a controlled unavailable-verification outcome or propagate the sanitized existing EVIDENCE_LIMIT error.

Do not return a fabricated VerificationResult after a failure.

Do not silently truncate the evidence list, drop inputs or evaluate a subset.

Distinguish:

- Invalid trusted handle or query.
- Valid absent edge.
- Existing edge without evidence.
- Successful computed verification.
- Evaluation unavailable due to resource limits.
- Ordinary processing or validation failure.

Preserve existing IP-05 error semantics, including any error categories that combine serialization and resource failures. Do not claim a specific allocation limit was exceeded unless that is established.

Avoid broad exception handling that turns all failures into EVIDENCE_LIMIT or unverified.

Use existing owned and bounded representations rather than accepting arbitrary raw evidence collections at the new Graph API boundary.

Document actual costs of:

- Inventory ownership and storage.
- Selected-edge copying.
- Evidence projection.
- Inventory validation and indexing.
- Evidence evaluation.
- Result copying.

If the implementation revalidates the bounded inventory once per explicit verification call, document that cost honestly.

Do not introduce a cache that may return stale or misassociated findings.

Future IP-07-D traversal must be able to bound its verification work; do not implement that traversal now.

Do not claim to bound caller-owned memory, arbitrary JavaScript Proxy traps or total process overhead.

## 13. Mutation Isolation and Pure Operations

Protect internal verification state from mutation of:

- Original inventory supplied to Node Index construction.
- Original graph documents.
- Original evidence and referenced-input arrays.
- Returned Graph Index edges.
- Returned evidence findings.
- Returned path findings.
- Returned warnings.
- Returned provenance arrays.
- Public API methods.

A caller must not be able to change a later verification result by mutating an earlier detached result.

Do not freeze or mutate caller-owned inputs.

No target-project filesystem reads or writes are permitted during pure verification.

Do not access Git, network, tests, runtime services or protected paths.

Lazy reads of trusted packaged schema assets remain permitted.

## 14. Mandatory Regression Tests

Create:

`tests/ip07-c.test.cjs`

Preserve all 238 existing tests.

### Context and ownership

Test:

- Genuine graph index verification.
- Forged method-shaped graph index.
- Copied public graph index fields.
- Unsupported runtime handle values.
- Accessors without getter invocation.
- Exact context association.
- Independently rebuilt compatible-looking contexts.
- Original inventory mutation after index construction.
- Original graph/evidence mutation after validation.
- Returned verification-result mutation isolation.
- Oversized from and to arguments.
- Invalid identities and relation names.
- Missing required relation.
- Valid absent edge.
- Existing edge without evidence.

### Verification matrix

Test independently defined expected outcomes for:

- No evidence.
- Fresh full support.
- Fresh partial support.
- Multiple fresh partial items.
- Fresh refutation.
- Fresh inconclusive evidence.
- Stale support.
- Stale partial evidence.
- Stale refutation.
- Unknown support.
- Unknown refutation.
- Stale or unknown inconclusive evidence.
- Fresh support plus fresh refutation.
- Fresh support plus stale refutation.
- Fresh partial plus stale support.
- Fresh refutation plus stale support.
- Conflicts across different origins.
- Same evidence contributed by both origins.

Verify exact applicable warnings and positional associations, not only the status.

Include direct comparison against the existing IP-05 engine for equivalent evidence collections.

Do not derive all expected results from the implementation being exercised.

### Referenced-input freshness

Test:

- Main path and all inputs fresh.
- Fresh primary path with stale input.
- Fresh primary path with unknown input.
- Stale primary path with fresh inputs.
- Mixed stale and unknown references.
- Duplicate references.
- Conflicting expected hashes.
- Missing observations.
- All supported nonhashed observation statuses.
- Outside-scope references.
- Partial discovery with valid observed hashes.

### Relation and origin semantics

Test:

- VERIFIED_BY without evidence remains unverified.
- VERIFIED_BY with fresh refutation becomes contradicted.
- TESTED_BY without execution evidence does not establish test execution.
- Structural-analysis origin without support remains unverified.
- Semantic-review origin without support remains unverified.
- test_run and runtime_observation retain local_bytes_only warnings.
- No automatic Knowledge lifecycle change.

### Provenance

Test:

- Same Evidence contributed by one origin.
- Same fully identical Evidence contributed by both origins.
- Distinct evidence with matching path/hash.
- Conflicting evidence across origins.
- Deterministic evidence ordering.
- Evidence index to origin association.
- Warning index to contribution association.
- Collection-level conflict warning.
- Input permutations preserving deterministic output.

### Resource boundaries

Test:

- Exact 1,000 primary-plus-input reference boundary.
- One additional reference.
- Repeated input references counted separately.
- A valid merged conceptual edge exceeding the IP-05 evaluation limit.
- No fabricated status when evaluation is unavailable.
- Applicable logical and serialized byte limits.
- Existing combined Graph limits remain enforced.
- Oversized query arguments fail before evaluation or inventory copying.
- Absent valid edges do not invoke the evidence evaluator.
- Verification selects only the requested edge.

Where an earlier Graph limit prevents reaching an IP-05 nominal limit through the public integration, establish the effective limiting condition with concrete fixtures and test the relevant helper separately.

Do not weaken the existing limits to manufacture a fixture.

Use bounded deterministic instrumentation rather than unstable timing thresholds.

Demonstrate that evaluation processes the selected merged evidence collection once, not independently once per origin.

Demonstrate zero target-project reads and writes during the pure operations.

## 15. Cross-module Integration Regression

Add a real-project integration fixture.

Exercise:

1. Synthetic temporary project creation.
2. Validated Knowledge records.
3. Actual SourceInventory hashing.
4. Explicit symbol and/or test observations with matching parent hashes.
5. Owned Node Index and compatible validated graph documents.
6. Shared conceptual-edge merge.
7. Fully identical evidence deduplicated across origins.
8. Fresh full support and fresh refutation from different origins.
9. Computed contradicted status with correct evidence provenance.
10. Actual source-file modification.
11. Real inventory rescan.
12. Rebuild and revalidate the graph context.
13. Evaluate the original associated evidence against the new hashes.
14. Confirm the expected stale or mixed-freshness result.
15. Confirm old context results continue representing their original observation snapshot rather than silently refreshing.
16. Confirm no implicit graph or Knowledge lifecycle mutation.
17. Confirm target-project files remain unchanged during pure graph operations.

If explicit symbol or test observations depend on a modified file, prepare valid newly associated observations for the new context. Do not reuse stale observation hashes to force a successful rebuild.

Instrument filesystem entry points after fixture preparation and actual discovery.

Restore instrumentation reliably.

This fixture establishes integration behavior, not semantic truth or complete project knowledge.

## 16. Scope Restrictions

Do not implement:

- IP-07-D BFS traversal.
- IP-08 database referential integrity.
- Graph file loading or writing.
- Structural analyzers.
- Full Context and Impact workflows.
- Bootstrap or Sync.
- CLI commands.
- Codex skills.
- Installer or migration workflows.
- External model calls.
- Graph databases.

Do not add dependencies.

Do not change persisted schemas, relation definitions or identity grammar.

Do not increase approved resource limits.

Preserve approved IP-06 behavior.

Narrow shared compatibility changes require explicit justification and focused regressions.

Do not reopen TD-001 without a separately demonstrated regression and review.

Do not commit or push.

## 17. Documentation

Update:

- docs/graph-engine.md
- docs/evidence-verification.md
- docs/semantic-contract.md
- docs/DEVELOPMENT-STATE.md
- docs/IMPLEMENTATION-PLAN.md
- CHANGELOG.md

Record:

- Independent approval of IP-07-B including R01.
- Closure of B-F01 and B-F02.
- Exact verification API.
- Owned inventory snapshot policy.
- Trusted GraphIndex boundary.
- On-demand verification.
- IP-05 reuse.
- Evidence index and provenance association.
- Verification and freshness precedence.
- Resource failure behavior.
- Complexity and allocation costs.
- Mutation isolation.
- Observation-context limitations.
- Deferred traversal integration.

Reconcile superseded tuple-map wording with the actual nested-map implementation.

Reconcile stale current-status wording about IP-05 acceptance and TD-001 closure while preserving historical findings.

Do not represent historical findings as currently open if already closed.

Do not fabricate missing historical prompt files.

Keep overall IP-07 incomplete.

## 18. Verification and Completion Report

Run:

- npm run typecheck
- npm run build
- node --test tests/ip07-c.test.cjs
- npm test
- git diff --check
- git status --short

Report:

- Exact current HEAD.
- Exact changed and new files.
- Final public API signatures.
- Inventory ownership and association policy.
- Trusted GraphIndex implementation.
- IP-05 reuse strategy.
- Verification matrix results.
- Evidence provenance and warning association.
- Exact resource-boundary evidence.
- Evaluator invocation counts.
- Target-project read and write counts.
- Mutation-isolation evidence.
- Integration regression results.
- Compatibility with IP-05, IP-06 and approved IP-07-A/B.
- Actual OS, Node.js and npm versions.
- Total, passed, failed and skipped test counts.
- Exact skip reasons.
- Remaining limitations.
- Deviations and unsatisfied mandatory requirements.

Complete the scoped production implementation and mandatory focused regressions.

Do not stop after administrative documentation, inspection or preliminary implementation.

If a genuine technical blocker remains, identify the exact unsatisfied requirement and concrete supporting evidence.

Mark IP-07-C pending independent review only after completing all mandatory requirements.

Do not begin IP-07-D.

Do not commit or push.
# IP-07-A-R01 — Independent Corrective Review

**Decision: APPROVED — IP-07-A including R01.** This is scoped independent approval, not final IP-07 acceptance. IP-07-B remains preliminary; C, D, integrated review, exact-checkpoint Node 24 CI and developer acceptance are outstanding.

## Reviewed inputs

- Current archive: `codex agent harness(20261201-175501).zip`
- SHA-256: `48b99a5e165f6850d8b850526efcb8561a92de84dcc7c9b334fa4419fc61f624`
- Comparison archive: `codex agent harness(20261201-174117).zip`
- Verified HEAD: `93848b655e81a5921df890a08a9f35124f2b5d59` (accepted IP-06 parent).

## Independent execution

Extracted both archives to separate temporary directories. Ran the current TypeScript compiler directly (`node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit`, then the build without `--noEmit`) and `node --test tests/*.test.cjs` as `nobody` on Linux, Node 22.16.0/npm 10.9.2, using the supplied dependencies. All commands succeeded; 219 tests passed, zero failed, zero skipped. `git diff --check` succeeded with CRLF and Git configuration access warnings. Codex separately reported Windows Node 24.16.0/npm 11.13.0: 219 total, 196 passed, 23 skipped, zero failed; this Windows run was not independently repeated here.

## Change scope

Byte-level comparison of non-Git, non-dependency, non-build files identified nine changed/new files: `CHANGELOG.md`, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md`, `docs/graph-engine.md`, `src/graph/nodes.ts`, `src/graph/preflight.ts`, `src/graph/validation.ts`, `src/knowledge/index.ts`, and new `tests/ip07-a-r01.test.cjs`. The preliminary merge/index and other source, schema and dependency files were unchanged. The ordinary Knowledge Index entry point delegates to the same incremental validation path without a preflight hook; wrapper-field count/membership checking replaces sorting of arbitrary property names. Existing IP-06 tests passed in the full suite.

## Findings

### A-F01 — CLOSED

Independent before/after instrumentation wrapped real YAML stringify for 40 valid unique Feature records sharing a 500,000-character description. Used an actual inventory of three temporary source files (`a.ts`, `b.ts`, `x#y.ts`).

| Operation | Calls | Cumulative serialized bytes | Result |
| --- | ---: | ---: | --- |
| Direct Knowledge Index, before | 34 | 17,003,390 | KNOWLEDGE_LIMIT |
| Direct Knowledge Index, after | 34 | 17,003,390 | KNOWLEDGE_LIMIT |
| Graph Node Index, before | 76 | 37,008,382 | KNOWLEDGE_LIMIT |
| Graph Node Index, after | 36 | 17,004,392 | KNOWLEDGE_LIMIT |

Before output differs by 184 bytes from the historical review fixture; the reproduced call counts and failure semantics agree. The new record preflight executes inside the incremental Knowledge Index loop, after wrapper and location checks. Each processed record uses the existing serialized-size accounting once. The existing per-record, aggregate 16 MiB, count and path limits remain. Cumulative serialized output is not peak memory. Existing and new boundary tests passed.

### A-F02 — CLOSED

A Requirement with 10,001 acceptance criteria produced INVALID_CONTRACT before and GRAPH_LIMIT after, with two serializer calls for other inputs in both versions. The graph-local descriptor-based preflight now checks record depth, structured-node and logical byte limits. The new tests cover depth, oversized bytes, malformed records, getter non-invocation, valid records and an injected non-resource stringify failure. Public NOT_PERSISTABLE remains the code for per-record byte excess and ordinary persistence failure. The early graph-local byte-limit error is a plain InfrastructureError with that code, rather than a PersistenceLimitError instance; callers should not infer a confirmed limit from the public code alone. No shared YAML or schema change occurred.

### A-F03 — CLOSED

With current hashed files `a.ts` and `b.ts` and explicit observation `SYM:a.ts#x`, the incorrect DECLARED_IN destination `FILE:b.ts` previously succeeded. The corrected version returns `{ok:false,diagnostics:[{code:'DECLARATION_PARENT_MISMATCH'}]}` without a graph. Correct destination `FILE:a.ts` succeeds in both versions. New tests cover both origins, symbol/test/file-level test identities, encoded paths and case mismatches. This is identity consistency, not semantic proof of a declaration.

## Preliminary B finding (not an A acceptance blocker)

**B-F01 — context binding:** In a separate independent probe, validated a structural IMPORTS edge using one owned Node Index, changed the actual `a.ts` content, rescanned, built another owned Node Index and validated an empty semantic document against it. The preliminary merge and adjacency constructor accepted the mixed-context documents and returned one outgoing edge from `FILE:a.ts`. This establishes a missing association between validated graph handles and their exact owned Node Index, not that any particular edge became semantically false. B must preserve trusted context association across validation, merge and index construction. Prefer exact object identity of the owned Node Index (a conservative in-process session binding). Independently rebuilt equivalent indexes need not be considered interchangeable. No source/semantic truth or actor authentication is implied by that association.

Preliminary B also computes canonical evidence strings repeatedly during linear deduplication and sort comparisons. Review and bound that work in B, rather than treating it as approved functionality.

## Documentation and limitations

Original `docs/prompts/IP-07.md` and corrective `docs/prompts/IP-07-A-R01.md` are absent in the supplied archive; `docs/prompts/IP-07-A.md` is present. Retain the actual prompts if supplied, do not fabricate historical content. This review used Node 22 and bundled dependencies, not clean installation or independently repeated Windows/macOS CI. It is not a comprehensive security audit or process-memory proof. Caller-owned memory, arbitrary Proxy traps, observation provenance and non-atomic filesystem discovery remain limitations. No original repository files were modified, committed or pushed by the reviewer.

## Next gate

Record this targeted approval and close A-F01 through A-F03 for the reviewed scope. Complete IP-07-B only, preserving all 219 tests. A narrow association change in Graph validation is authorized to support B; preserve A behavior and add regressions. Do not commit/push until integrated IP-07 review and developer checkpoint preparation.

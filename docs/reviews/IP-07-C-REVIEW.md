# IP-07-C — Independent Implementation Review

**Decision: APPROVED (targeted subdivision review only).** No acceptance-blocking finding was identified within the reviewed scope. Overall IP-07 is incomplete; IP-07-D, integrated review, exact-checkpoint cross-platform CI, and developer acceptance remain outstanding.

## Reviewed artifacts and checkpoint

- Archive: `codex agent harness(20261201-184947).zip`
- SHA-256: `f22c1ef5b134aae0b9421b84c0d728080d33809b01384fd809c7ea2643510f63`
- Comparison archive: `codex agent harness(20261201-182755).zip`
- Comparison SHA-256: `47c3e9861b36aa2eca4fa563ecf0cae8f8c65ad86c09a65424289dcea37701e4`
- Observed HEAD: `93848b655e81a5921df890a08a9f35124f2b5d59`
- The extracted working tree retains uncommitted IP-07 work. No original repository files were changed, committed or pushed by the reviewer.

## Independent execution

Linux x86_64, Node.js 22.16.0, npm 10.9.2, unprivileged user `nobody`, bundled dependencies. The archive was checked for unsafe extraction paths and symlink entries before extraction into a temporary directory.

Commands executed from the extracted repository:

- `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit`: passed.
- `node node_modules/typescript/bin/tsc -p tsconfig.json`: passed.
- `node --test tests/*.test.cjs`: 251 passed, 0 failed, 0 skipped, 0 cancelled; duration 15064.535724 ms.
- `git -c core.fsmonitor=false diff --check`: passed, with CRLF conversion and inaccessible user Git configuration warnings.
- HEAD and working-tree status inspected with fsmonitor disabled.

Codex's Windows report separately recorded 251 total, 228 passed, 0 failed, 23 skipped on Node 24.16.0/npm 11.13.0. That environment was not independently reproduced.

## Scope comparison

SHA-256 comparison of archive file contents excluding `.git`, `node_modules`, and `dist` identified 12 added/changed files:

- `src/graph/nodes.ts`, `src/graph/index.ts`, `src/graph/verification.ts`
- `tests/ip07-c.test.cjs`
- `docs/graph-engine.md`, `docs/evidence-verification.md`, `docs/semantic-contract.md`, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md`
- `docs/prompts/IP-07-C.md`, `docs/reviews/IP-07-B-R01-REVIEW.md`, `CHANGELOG.md`

The existing IP-05 evaluator, freshness implementation, merge, contracts, schemas, dependencies and previous test files were unchanged by C relative to the comparison archive.

## Reviewed implementation

- `buildNodeIndex` retains the validated owned inventory returned by `validateSourceInventoryForPersistence` in a private WeakMap. `ownedInventory` returns a detached copy; it does not return the stored mutable object.
- `createGraphIndex` records its exact owned Node Index association privately. `verifyUnifiedEdge` checks trusted identity before calling the frozen index's edge method.
- Approved bounded lookup semantics are reused. Absent queries return undefined without copying the inventory or calling the evaluator.
- Present edges are projected once to an ordinary transient GraphEdge with all distinct contributions in unified order. The first origin is only a compatibility field. `verifyGraphEdge` is called once; no parallel precedence implementation is introduced.
- IP-05 results are preserved, with separate aligned per-evidence origin lists. No persisted verification field or lifecycle mutation is introduced.
- Resource errors propagate; EVIDENCE_LIMIT is not replaced with a fabricated status. The existing suite exercises 1,000 and 1,001 primary-plus-input references across merged origins, the IP-05 helper's inclusive 1 MiB logical boundary, and earlier graph-document overhead.
- The 13 dedicated C tests passed, including ownership, invalid/absent lookups, warning positions, relation semantics, rescan, and instrumented target-project I/O checks (zero reads/writes in the instrumented fixture).

## Additional independent probes

A separate temporary probe used actual hashed a.ts, b.ts and c.ts fixtures and genuine context-bound graphs:

1. Four evidence results (supports, partial, refutes, inconclusive) crossed with three freshness states (fresh, stale, unknown), forming 12 variants per origin. All 144 ordered cross-origin pairs passed independent expected-status assertions, exact warning ordering/index assertions, freshness checks and per-evidence provenance checks. These are additional probe cases, not added repository test cases.
2. A two-edge graph included a normal supported edge and a second valid merged edge containing 25 primary references and 1,000 repeated input references. The selected normal edge evaluated successfully despite the other edge exceeding the IP-05 reference budget. The instrumented successful selection made one evaluator call and two structuredClone calls (selected edge and inventory). The over-limit edge separately returned EVIDENCE_LIMIT.
3. An absent query and an oversized to identity (FEAT- plus 8 MiB ASCII characters) caused zero evaluator calls and zero clones before the successful selection. No status was returned for the absent query.
4. Mutating both the original supplied inventory and a detached copy obtained via ownedInventory did not change later verification against the retained snapshot.

## Nonblocking notes and next gate

- Every explicit selected-edge evaluation copies the edge and inventory, validates the projected edge, serializes its evidence collection, revalidates the inventory, rebuilds an observation map, and performs reference/scope checks. `docs/graph-engine.md` loosely describes serialization of the projected edge itself; actual IP-05 code validates the edge and serializes the evidence. Clarify that wording in the next documentation update.
- D must budget verification attempts separately from graph traversal, including attempts that fail, and account for repeated inventory and scope-check work. Do not equate an edge-count cap with a verification work cap or preclone unbounded adjacency lists.
- The context is an observation snapshot, not a live filesystem or authentication guarantee. Caller claim association, observation provenance and completeness remain required. Matching hashes do not prove semantic truth or actual test/runtime behavior.
- No clean dependency installation, Node 24 Linux execution or independent Windows/macOS run was performed. Node 22 is outside the package's declared Node 24 engine range; exact-checkpoint Node 24 CI remains required.
- The original IP-07 and corrective A-R01/B-R01 prompts remain absent from the archive; retain actual historical prompts if supplied, never fabricate them.

Record targeted approval of IP-07-C. Complete IP-07-D only, preserve all 251 tests and the prior A/B approvals. Do not commit or push before the integrated gate.

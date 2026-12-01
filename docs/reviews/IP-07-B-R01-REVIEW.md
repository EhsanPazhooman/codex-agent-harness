# IP-07-B-R01 — Independent Corrective Review

**Decision: APPROVED — IP-07-B including R01, for the reviewed scope.**

## Reviewed artifacts and checkpoint

- Current archive: `codex agent harness(20261201-182755).zip`
- SHA-256: `47c3e9861b36aa2eca4fa563ecf0cae8f8c65ad86c09a65424289dcea37701e4`
- Comparison archive: `codex agent harness(20261201-181612).zip`
- SHA-256: `447bb4bb832b1f6e7f849f31395a2240dd2f23e3eef26d8fe1ce65534578ce46`
- HEAD: `93848b655e81a5921df890a08a9f35124f2b5d59`, the accepted IP-06 parent.

Both archives were inspected and extracted separately. Archive entry paths were checked for traversal and symbolic links. SHA-256 file manifests excluding `.git`, `node_modules`, and `dist` show seven changed/new files: `src/graph/index.ts`, `tests/ip07-b-r01.test.cjs`, `CHANGELOG.md`, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md`, `docs/graph-engine.md`, and `docs/reviews/IP-07-B-REVIEW.md`. No other production module or dependency manifest changed between the two archives. No changes were made to the developer's repository.

## Independent execution

Linux x86_64, Node 22.16.0, npm 10.9.2, unprivileged user `nobody`, bundled dependencies. Direct equivalents of the package scripts were used: `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit`, `node node_modules/typescript/bin/tsc -p tsconfig.json`, and `node --test tests/*.test.cjs`. All passed. Full suite: **238 tests, 238 passed, zero failed, zero skipped**, including all 235 previous tests and three B-R01 tests. TAP duration 16,471 ms. `git diff --check` exited zero with CRLF and environment Git-config permission warnings; it does not inspect untracked files. This is not supported Node 24 CI or a clean dependency installation. Windows 238 total/215 passed/23 skipped is the developer-supplied Codex report, not independent execution here.

## B-F02 — resolved

Both versions were rebuilt and independently probed using a temporary project containing `a.ts` and `b.ts`, actual source inventory hashing, validated structural IMPORTS and empty semantic documents, and an owned graph index. Instrumentation wrapped the real identity parser, JSON.stringify, structuredClone, and YAML stringify, restoring them afterward. The 8,388,613-byte `FEAT-` identity was absent from the valid index.

| Query | Previous result | Previous parser / tuple calls / tuple bytes / clones | Corrected result | Corrected parser / tuple calls / tuple bytes / clones |
|---|---|---|---|---|
| oversized from | undefined | 2 / 1 / 8,388,646 / 0 | GRAPH_LIMIT | 0 / 0 / 0 / 0 |
| oversized to | undefined | 2 / 1 / 8,388,639 / 0 | GRAPH_LIMIT | 0 / 0 / 0 / 0 |
| oversized node | undefined | 2 / 0 / 0 / 0 | GRAPH_LIMIT | 0 / 0 / 0 / 0 |
| oversized outgoing | empty array | 1 / 0 / 0 / 1 | GRAPH_LIMIT | 0 / 0 / 0 / 0 |
| oversized incoming | empty array | 1 / 0 / 0 / 1 | GRAPH_LIMIT | 0 / 0 / 0 / 0 |
| existing edge | found | 2 / 1 / 35 / 1 | found | 2 / 0 / 0 / 1 |
| absent valid edge | undefined | 2 / 1 / 40 / 0 | undefined | 2 / 0 / 0 / 0 |

All queries performed zero YAML stringify calls. Exact 1,048,576-byte ASCII identity and exact 1,048,576-byte multibyte FILE identity both remained valid absent lookups. One additional byte returned GRAPH_LIMIT with zero parser, tuple or clone calls. Invalid in-budget identity and missing required relation returned INVALID_CONTRACT. The existing focused regressions also cover detached results, case, malformed runtime arguments without coercion, collision safety, ordering and relation filters.

Source inspection confirms an early runtime string check followed by a code-unit length check, UTF-8 byte limit and canonical identity parsing. Both exact-edge endpoints are bounded before either is parsed. The nested Map index separates from, relation and to, removing the composite serialized tuple and retaining direct indexed lookup. Existing edge control clones only its selected edge. This corrects the demonstrated lookup allocation defect, not a measured peak-memory issue or authorization bypass.

B-F01 remains closed for the reviewed scope: context and merge implementation are unchanged in R01 and the existing B context/ownership/merge tests pass. A-F01 through A-F03 remain closed. No new blocking defect identified in the R01 scope.

## Limitations and next gate

The new lookup ceiling is specific to GraphIndex; the previously approved direct NodeIndex methods are unchanged. The ceiling does not bound caller-owned memory, arbitrary Proxy traps or all process overhead. No comprehensive security audit, fresh npm installation, Windows/macOS independent execution or exact-checkpoint Node 24 CI was performed. The original IP-07, IP-07-A-R01 and IP-07-B-R01 prompt files are absent in this archive; retain originals if supplied, do not fabricate historical text. The older tuple-map wording in graph-engine.md is superseded by its R01 section and should be reconciled in the next documentation update.

Record targeted approval of IP-07-B including R01 and closure of B-F02. IP-07-C may proceed, preserving the 238-test baseline and all approved behavior. Verification evaluation must retain IP-05 precedence, provenance, resource failure and uncertainty semantics. The approved graph context association is in-process only. A conservative proposed policy for C is to evaluate against the owned inventory snapshot associated with the exact NodeIndex used for reference validation, rebuilding and revalidating against a newer inventory when needed. This is a new implementation policy, not an already implemented or tested C capability. Keep all IP-07 subdivisions in the current working tree. Overall IP-07 remains incomplete; integrated review, exact-checkpoint cross-platform Node 24 CI and explicit developer acceptance are still required. No commit/push; do not begin IP-07-D or IP-08 during C. TD-001 remains closed for its reviewed defect.

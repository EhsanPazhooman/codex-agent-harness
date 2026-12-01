# IP-07-D-R01 — Independent Corrective Review

**Disposition: APPROVED — targeted IP-07-D including R01.** D-F01 is closed for the reviewed scope. This is not integrated IP-07 acceptance or authorization to begin IP-08, commit, or push.

## Reviewed artifacts and environment

- Before: `codex agent harness(20261201-192013).zip`, SHA-256 `c192f201f14da6c160c15aa46f276d34649cd1df58f9dbd3705eedcc06534dd1`.
- After: `codex agent harness(20261201-193143).zip`, SHA-256 `4b8f2027822297bd397ecff50eecc945af4fd26b50df3f69e41213d27ba1861d`.
- Verified HEAD: `93848b655e81a5921df890a08a9f35124f2b5d59` (accepted IP-06 parent).
- Archives were extracted into separate temporary trees after checking archive entry paths and symlink modes. Linux, Node.js 22.16.0, npm 10.9.2, unprivileged user `nobody` for compilation and tests. Bundled dependencies were used; no clean install was attempted.
- Typecheck: `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit` passed.
- Build: `node node_modules/typescript/bin/tsc -p tsconfig.json` passed for both versions.
- After: `node --test tests/*.test.cjs`: 272 total, 272 passed, 0 failed, 0 skipped, 0 cancelled; 16,950.719 ms. All sixteen D and five D-R01 tests passed as part of this run.
- `git -c core.fsmonitor=false diff --check` passed, with CRLF and inaccessible user Git configuration warnings. Windows Node 24 results (272 total, 249 passed, 23 skipped) are reported by Codex, not independently reproduced.

## Change scope

Content SHA-256 comparison of archive files excluding `.git`, `node_modules`, and `dist` identified eight changed or added files:

- `src/graph/traversal.ts`
- `tests/ip07-d-r01.test.cjs`
- `docs/graph-engine.md`
- `docs/DEVELOPMENT-STATE.md`
- `docs/IMPLEMENTATION-PLAN.md`
- `docs/prompts/IP-07-D-R01.md`
- `docs/reviews/IP-07-D-REVIEW.md`
- `CHANGELOG.md`

Only traversal.ts is changed production code; other production modules, persisted schemas, dependency files and previous tests are unchanged relative to the before archive under this comparison.

## Independent reproduction and boundary sweep

A separate executable probe constructed 70 temporary source files, scanned actual hashes, built a genuine owned node index, validated two structural IMPORTS edges with empty evidence and a compatible empty semantic graph, merged them, and built the graph index. It ran under nobody on both rebuilt versions. Each query requested verification, allowed one attempt and used a varying compact JSON output cap.

| Case | Before | After |
| --- | --- | --- |
| 1223-byte cap, one retained available edge | verificationComplete=false, 893 bytes | verificationComplete=true, 892 bytes |
| 776-byte cap, no retained edges | verificationComplete=false, 499 bytes | verificationComplete=true, 498 bytes |

Both cases retain one attempt, zero references, topologyComplete=false and complete=false. At cap 1223, historical reasons remain result_bytes and verification_attempts; at cap 776, result_bytes remains. An available evaluation with status unverified is not unavailable.

Sweep of all 1,400 integer budgets from 400 through 1,799 inclusive, separately on each version:

| Metric | Before | After |
| --- | ---: | ---: |
| Successful bounded results | 1302 | 1302 |
| Controlled GRAPH_LIMIT | 98 | 98 |
| Retained-edge completeness violations | 153 | 0 |
| Returned byte cap violations | 0 | 0 |
| Dangling endpoints or missing discovery-edge references | 0 | 0 |
| Maximum whole-result serializations in a successful query | 2 | 2 |

The independent oracle checks every returned edge's available flag, verifies overall completeness against the reported dimensions, verifies actual compact JSON bytes, checks all returned endpoints and non-start discovery references, and instruments JSON.stringify for whole-result objects. No unexpected exception occurred. These are additional independent query cases, not added repository tests.

The repository's separate 69-edge chain regression also passed, reporting eight retained edges, two whole-result and 24 individual-edge serializations. The full suite includes checks for retained evidence-limit/reference-limit outcomes, origin and warning association, empty/isolated traversal, disabled verification, and performed reference charges after trimming.

## Source review and closure

The correction maintains an unavailable-retained-edge counter. `setVerification` subtracts a replaced unavailable summary and charges its replacement; trimming decrements the counter when removing an unavailable summary. The final flag is derived from that counter, or null when verification was not requested. An empty retained edge set is vacuously verification-complete when requested. Incremental byte accounting includes the one-byte difference between true and false; the final exact JSON byte check remains. No repeated all-edge scan was introduced inside trimming. Attempts and references remain historical work counters, and reasons may reflect work on a subsequently removed edge. Overall completeness continues to require complete topology and complete requested retained verification.

D-F01: **CLOSED for reviewed scope.** No new acceptance-blocking issue was identified within this corrective review. Historical A/B/C approvals and TD-001 closure are not changed by R01. The integrated gate remains outstanding.

## Limitations and next gate

Independent execution used Node 22 rather than the project's official Node 24 target and bundled dependencies rather than a clean installation. Windows/macOS independent execution and exact final checkpoint CI remain outstanding. The sweep and source review do not establish mathematical correctness for every graph or total process-memory limits; caller-owned memory and arbitrary Proxy traps remain outside guarantees. The current review was a targeted correction, not a new independent full A–D architecture audit. The original IP-07 and A-R01/B-R01 prompt files are historically reported missing; do not fabricate them. No production code was changed in the original repository and no commit or push was made.

Next gate: record this targeted approval, conduct integrated IP-07 review against the same reviewed archive and accepted IP-06 baseline, then prepare a single developer-controlled checkpoint if approved. Require cross-platform Node 24 CI on the exact commit and explicit developer acceptance before IP-08.

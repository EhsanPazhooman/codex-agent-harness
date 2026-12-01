# IP-08-R01 — Independent Corrective and Integrated Implementation Review

**Disposition: APPROVED for the reviewed IP-08 implementation, including R01. Ready for checkpoint preparation; not final developer acceptance.**

## Review identity and scope

- Accepted IP-07 parent / observed HEAD: `517e3de86b375c231a9f86aeb4fcc3bd69d1517e`, branch `main`.
- Before: `codex agent harness(20261201-201558).zip`, SHA-256 `1adb6ec85fa9eb8972fc4ff28ff8d88907111e7be2f30c4a7cca6454bae372b3`.
- After: `codex agent harness(20261201-204110).zip`, SHA-256 `2ce8abafed040cbd3b9045a0541a821a01498d3f003d1c41e90b1bf95c9f8323`.
- Sources inspected: both integrity implementations, R01 and original IP-08 tests, IP-08 specification and R01 documentation, Knowledge index ownership, NodeIndex diff, Git status/diff, CI workflow, Technical Architecture v3.0 section 8 in the supplied DOCX.
- Both archives were path-checked and extracted into separate temporary trees. No original repository files were modified.

## Independent execution

Linux x86_64, Node.js 22.16.0, npm 10.9.2, unprivileged user `nobody`, existing bundled dependencies. The Node 22 environment is outside the repository's declared Node 24 range. TypeScript was invoked directly using `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit` and the same executable without `--noEmit` for the build. Both passed on R01; the before version was also rebuilt for the probes. `node --test tests/*.test.cjs` on R01 passed all 292 tests, zero failures, cancellations or skips, duration 20,426.760139 ms. CLI version 0.1.0 and help passed. Tracked `git diff --check` passed with line-ending and environment permission warnings. New production/test files were separately checked for trailing spaces/tabs; none found. Ordinary diff check does not inspect untracked files. The reported Windows results (not independently rerun here) were 292 total, 269 pass, 23 platform-dependent skips, zero failures.

## DB-F01 — independent before/after reproduction

A separate executable probe used real temporary source inventory hashing, validated located records, genuine NodeIndex, an empty structural graph and validated semantic graph, and a merged UnifiedGraph. Instrumentation wrapped JSON.stringify, structuredClone, and canonicalJson only during validation; it was restored afterwards. Candidate counts identify mapping projection objects; whole-result counts also include the empty success-model envelope used for sizing. Byte counts are compact UTF-8 JSON.

| Fixture | Before outcome | After outcome | Before candidate count / bytes | After candidate count / bytes |
|---|---|---|---|---|
| A: two unresolved 530,000-character properties | DATABASE_LIMIT | 150-byte diagnostic result | 2 / 1,060,300 | 0 / 0 |
| B: two valid large mappings plus unrelated duplicate column | DATABASE_LIMIT | 95-byte diagnostic result | 2 / 1,060,300 | 0 / 0 |
| Valid large control | DATABASE_LIMIT | DATABASE_LIMIT | 2 / 1,060,300 | 2 / 1,060,300 |
| Small invalid control | 150-byte diagnostic result | same | 2 / 304 | 0 / 0 |
| Small valid control | 416-byte valid result | same | 2 / 302 | 2 / 302 |
| Additional late error: two valid large mappings followed by unresolved MAP-Z | DATABASE_LIMIT | 89-byte diagnostic result | 2 / 1,060,300 | 0 / 0 |

A returned exactly `{"ok":false,"diagnostics":[{"code":"UNRESOLVED_PROPERTY","record":1,"field":"property"},{"code":"UNRESOLVED_PROPERTY","record":2,"field":"property"}]}`. B returned exactly `{"ok":false,"diagnostics":[{"code":"DUPLICATE_MEMBER","record":5,"field":"columns","index":1}]}`. The additional late-error result was `{"ok":false,"diagnostics":[{"code":"UNRESOLVED_PROPERTY","record":4,"field":"property"}]}`. None includes a model. Each probe made one graph clone in both versions. Detached Knowledge copies (canonicalJson calls in the copy path) were A 4, B 6, valid-large 5, small controls 4, late-error 6 in both versions. Each corrected invalid branch used one whole-result serialization; the small valid control used two including the empty envelope. No extra collection clone was observed.

Source inspection confirms local and mapping validation finish before branch selection. Diagnostics return before success-model construction. The successful branch has a second pass over at most 1,000 already-detached records; the original mapping visit remains charged, while the bounded projection pass is separately documented. The inclusive candidate byte accounting and exact final byte check remain. Existing focused tests passed for exactly 100,000 work visits and 1,000 diagnostics, including genuine exhaustion after a diagnostic is known, and exactly 1,048,576 compact result bytes with one additional unit rejected in each case. No limit was increased. A single candidate may still require temporary JSON allocation; this is bounded by upstream data limits, not a total process memory guarantee.

**DB-F01: CLOSED for the reviewed defect.**

## Integrated implementation compatibility

Architecture section 8 explicitly distinguishes Entity and Table, permits many-to-many mappings, records property/column associations using MAPPING_OF and MAPS_COLUMN_IN, rejects duplicate columns/unresolved explicit references, and separates schema coverage from actual deployment. The implementation meets these scoped rules. Exact names, single distinct target per mapping relation, rejection of duplicate explicit column references and nonblank names are documented v1 design policies, not universal SQL rules. No live database, SQL execution or metadata discovery was added.

The only changed tracked production file relative to the accepted parent is `src/graph/nodes.ts`; the diff adds a private WeakMap association to the already owned KnowledgeIndex. Its methods return detached records and its API is frozen. The new production module is `src/database/integrity.ts`. Git's tracked diff for src/tests/schemas/workflow/package files showed only nodes.ts; status also identifies the new integrity module and two new test files. All 273 baseline tests passed unchanged, plus 14 IP-08 tests and five R01 tests. The original IP-08 test file differs from the earlier archive only by line endings and trailing whitespace (comparison after stripping trailing whitespace on each line was identical).

The existing real-inventory integration test passed: validated records of all five kinds, cross-origin evidence with a contradicted verification, valid mapping associations, traversal reaching a real hashed source file, rejection of mixed Graph contexts, changed same-ID Knowledge producing unresolved property diagnostics, and unchanged old context. Instrumented zero target-project reads/writes and unchanged source bytes were asserted by the test. This is scoped instrumentation, not a proof of absence of all possible filesystem access. No new integrated test file is required for checkpoint preparation; the independent probes above are supplementary, not repository tests.

The raw archive comparison (excluding .git, dist, node_modules) found nine changed/new files: CHANGELOG.md, docs/DEVELOPMENT-STATE.md, docs/IMPLEMENTATION-PLAN.md, docs/database-integrity.md, docs/prompts/IP-08-R01.md, docs/reviews/IP-08-REVIEW.md, src/database/integrity.ts, tests/ip08-r01.test.cjs, tests/ip08.test.cjs. Only integrity.ts changed in production between the two archives. No schema, dependency, relation registry or CI changes were identified relative to the accepted parent. The supplied IP-07 final acceptance document in the archive is byte-identical to the supplied source file. The repository IP-08 prompt has Markdown formatting differences relative to the supplied file; do not silently rewrite historical artifacts.

## Reviewed changed/new production and test file manifest (raw bytes)

| Path | SHA-256 |
|---|---|
| `src/graph/nodes.ts` | `1be53e95c13d121d2e6180aeae693d5f567ed79efa6e24756a7b9458a3a891e5` |
| `src/database/integrity.ts` | `086094b6c6ff2808cbcc538718a9261350ef9d11ab6fcfcc7e39fee9cfe1ae37` |
| `tests/ip08.test.cjs` | `78c67003298355de6a01a63bfeb8f64f556f1ae6e434e108a0fba3674e31c1d4` |
| `tests/ip08-r01.test.cjs` | `50f62ef57c74fd0b663d89b836480cb28c2fd3651f3373799656db99b47b897b` |

This four-file manifest is limited to the changed/new production and test files, not a whole-repository attestation. Validate these raw hashes before staging. Git line-ending normalization may change raw staged bytes; distinguish and report any such difference, verify staged source content equivalence, and stop for review if substantive differences exist.

## Remaining gates and limitations

No additional acceptance-blocking finding was identified in the targeted corrective and integrated checks performed here. This is not exhaustive security verification or mathematical proof of all possible inputs. Independent execution used bundled dependencies and Node 22 on Linux only; no clean install, Windows/macOS independent execution or remote workflow status verification was performed. The accepted IP-07 checkpoint remains the parent; the IP-08 working tree is uncommitted. Existing CI is configured for Ubuntu/Windows/macOS, Node 24, npm ci, typecheck, build, tests and CLI smoke checks. Exact-checkpoint successful CI and explicit developer acceptance are still mandatory. Preserve IP-07 acceptance and TD-001 closure; do not begin IP-09 or commit/push from Codex. Prepare documentation only, verify manifest and run all local checks with expected 292 tests, then let the developer create the checkpoint.

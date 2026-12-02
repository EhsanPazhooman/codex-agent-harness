# IP-09-D-R02 — Independent corrective review

**Disposition: APPROVED — IP-09-D including R01/R02, for the reviewed scope.** D-F01 and D-F02 are closed for the reproduced defects. No new acceptance-blocking finding was established in this scoped review. This is subdivision approval, not final IP-09 acceptance, not a guarantee of complete binding analysis, and not authorization to begin IP-10 or commit/push.

## Archive and baseline

- Actual archive `codex agent harness(20261202-141651).zip`; SHA-256 `837c19a7d6fa7813f3beac5d0c81888048c8967de51ff7f88c5a536c77b732e5`; 2655 entries; CRC check returned None. Validated archive member paths and link modes; extracted disposable copy excluding `.git` to `/tmp/dreview2`.
- Archived HEAD `refs/heads/main`, commit `4a131677fab469e122f812a42ee1c37a1c790ca1`; not a live Git checkout.
- Compared actual R01 archive `codex agent harness(20261202-135921).zip` against R02. All thirteen hashes from the R01 review match R01 archive. All six R02 changed-path hashes in the coverage record match R02. Coverage SHA-256 `f4245097ae06dc7e3324840fb44e7853a1ce2c0c5f023f4d15fe3fdbcd9ade8a` matches Codex. The D/R01/R02 prompts and R01 review match the supplied external copies byte for byte.
- Nine changed/new paths excluding `.git`, `dist`, `node_modules`: `src/analyzers/test-recognition.ts`, `tests/ip09-d-r02.test.cjs`, CHANGELOG, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md`, `docs/IP-09-D-COVERAGE.md`, `docs/structural-analyzers.md`, `docs/prompts/IP-09-D-R02.md`, `docs/reviews/IP-09-D-R01-REVIEW.md`. All prior tests, other production sources, schemas, CI, package and lock are unchanged relative to R01. The changed/new production/test files have no trailing whitespace.

## Independent execution

Linux x86_64, Node 22.16.0, npm 10.9.2, unprivileged user nobody, archived dependencies. Actual TS 5.9.3 and Vue compiler-sfc 3.5.46. `npm run typecheck`, `npm run build`, `npm test`, `node dist/cli.js --version` (0.1.0), `node dist/cli.js --help` succeeded; command chain exit 0. Full suite **512 tests / 512 pass / 0 fail / 0 skip / 0 cancelled / 0 todo**; test-run duration 54235.765289 ms, excluding build. All 503 prior tests and nine new R02 tests passed. The existing real mixed-project integrated test passed (TAP test 457). Codex reports Windows Node24.16.0/npm11.13.0: 483 pass/29 capability skips, dedicated 214 pass/6 skips, final isolated runtime-only mixed graph/coverage smoke and diff checks; those Windows/runtime-only checks were not independently repeated.

## Corrective reproduction

Reopened the actual D/R01/R02 contracts, changed source, nine new tests and coverage record. Independently executed the previous disposable public API reproduction script against the new build as nobody. Each row uses fresh temporary `a.ts` with prefix `import {test as t} from 'vitest'; ` (34 UTF-16 units), actual resolveProjectRoot/scanSourceInventory/analyzeProjectStructure/calculateAnalyzedCoverage. No target callback was invoked. All accepted structural review numerators are one with separately supplied exact-hash accepted baseline, zero without it.

| Body | TEST | Test gaps | Candidate levels | AST units | Fact bytes |
|---|---:|---:|---|---:|---:|
| `t('valid',()=>{});` | 1 | 0 | structural | 19 | 7 |
| `(t)('title',()=>{});` | 0 | 1 | [] | 22 | 9 |
| `t!('title',()=>{});` | 0 | 1 | [] | 22 | 9 |
| `(t as any)('title',()=>{});` | 0 | 1 | [] | 25 | 9 |
| `(0,t)('title',()=>{});` | 0 | 1 | [] | 26 | 9 |
| `const wrapper=t; wrapper('title',()=>{});` | 0 | 1 | [] | 26 | 9 |
| `const wrapper=t.only; wrapper('title',()=>{});` | 0 | 1 | [] | 31 | 9 |
| `const wrapper=t['only']; wrapper('title',()=>{});` | 0 | 1 | [] | 31 | 9 |
| `(t.only)('title',()=>{});` | 0 | 1 | [] | 27 | 9 |
| `(t['only'])('title',()=>{});` | 0 | 1 | [] | 27 | 9 |
| `t('valid',()=>{}); const wrapper=t.only; wrapper('title',()=>{});` | 0 | 2 | [] | 39 | 15 |
| `t.only('title',()=>{});` | 0 | 1 | [] | 23 | 7 |
| `t?.('title',()=>{});` | 0 | 1 | [] | 20 | 7 |

Wrapped/escaped cases report `ambiguous_test_binding`; first four F02 cases have positions 48, 48, 34, 34 respectively, mixed case 34 and 67. Direct modifier and optional calls retain `unsupported_test_call` at position 34. F01 original repeated fixtures: 20,000 `void t;` references -> 80,012 AST units, nine fact bytes, zero calls, one gap; 2,000 `(t)('title',()=>{});` -> 18,013 units, nine fact bytes, zero calls, one gap. Valid direct case remains TEST:a.ts#valid.

Source inspection: `memberHasRecordedCall` now checks a contiguous property/element receiver chain through at most 128 parent steps, charging each before examination. Existing syntax extraction preorder visits a call before its receiver; the same contiguous chain is unwrapped by call admission. A detached/assigned/argument/wrapped receiver is not exempt and uses existing one-location-per-binding conflict mechanism. `markConflict` includes receiver wrappers in its charged maximum-eight-step position search. No new retained association collection or semantic alias/dataflow implementation. This preserves the narrow grammar and intentionally conservative conflict policy, not full semantic binding resolution. New charged work on direct modifier is 21 -> 23 AST units; detached examples 27 -> 31, wrapped 22 -> 27, mixed 35 -> 39. Fact bytes on direct modifier unchanged. No old assertion changed.

All nine R02 tests passed, including repeated 10,000 detached references (80,013 units, nine fact bytes, one gap) and 2,000 wrapped calls (26,014 units, nine fact bytes, one gap); 31,248-reference fixture accepted at 249,997 AST units and next reference rejected; shared Vue diagnostic 1000/1001; original UTF-16 offsets and hash, separate Vue blocks and independent bindings; failed-second-block atomicity and cache cleanup; accepted baseline mutation/freshness; direct modifier and valid unrelated-call controls. These numeric results are assertions in independently executed tests; separate direct reproductions above have independently printed measured values. Logical counters are not total CPU/heap guarantees.

## Remaining gates and limitations

Close D-F01 and D-F02 for their reviewed scope. A/B/C prior approvals remain in effect. D is approved; integrated IP-09 review and checkpoint preparation are next, then developer-owned commit/push, exact SHA Node24 Ubuntu/Windows/macOS CI and explicit developer acceptance. No IP-10 until final acceptance. The independent review used Node22 and dependencies bundled in ZIP; no independent clean install, new registry audit, Windows/macOS run or live Git diff/status check. Architecture v3.0 was reported unavailable in Codex checkout; this scoped R02 review used the actual reviewed prompts and contracts, not a fresh full architecture audit. No production source changed during review. No exhaustive proof of all syntax, resource or race behavior. Preserve all historical review artifacts.

## Reviewed fourteen-file manifest (raw SHA-256)

```text
3a034e61aa7d4e75dd640df3562e9a702fa177b2c66de3793ab5b09428a2b58b  src/analyzers/index.ts
b63e0e588325e5d87e7bece2a228181882a57ddbdb10d3a8c1f488a04074a85f  src/analyzers/typescript.ts
d17b30214d6c24d528e56851142b0ebf7bf18bb5c001c1f930c65ad3cf74fad6  src/analyzers/vue.ts
4b15091afd9ca06056c82917332904a76802d75c5b45d978ca503920e95b08e9  src/analyzers/test-recognition.ts
3432c448d93e9ed16e5d7f0a1d4c68c6f19584312396bba222a38943f624301b  tests/ip09-d.test.cjs
da9df386f5bb7f035e1e81a934177f027ae3d423128d3ea0f9b8cd3b0462f07d  tests/ip09-d-r01.test.cjs
bc6e2d2100f8de124159948449e6d5533b5020ddf680915c0bd1de34f572d0e2  tests/ip09-d-r02.test.cjs
9e43a92e8f3c4bf3aaaddc4bb00afff9ac073aa8fa0e74cca1f7ed638fe92a05  CHANGELOG.md
b89f7fd9e801a7f28042f10d9cffb8c4ae5c2f5a662fbe6a27a08a4f5714c9af  docs/DEVELOPMENT-STATE.md
6c01d240a11abd279f73181d597c56f5d937b1f8969c7b9f2de836b99c1dd573  docs/IMPLEMENTATION-PLAN.md
577abeb2ef548d996208f6bc13c82c56ba9222be29665674d70467794467aff7  docs/structural-analyzers.md
f4245097ae06dc7e3324840fb44e7853a1ce2c0c5f023f4d15fe3fdbcd9ade8a  docs/IP-09-D-COVERAGE.md
37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  package.json
b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  package-lock.json
```

# IP-09-D-R01 — Independent corrective review

**Disposition: CHANGES REQUESTED — narrow R02.** All five original D-F01 reproductions are corrected; a supplementary property/element-receiver escape (D-F02) still silently allows a structural candidate. D-F01 remains open for its complete gap-reporting contract pending D-F02 closure. A/B/C approvals remain unchanged. No integrated acceptance or checkpoint authorization.

## Evidence and scope

- Reviewed actual `codex agent harness(20261202-135921).zip`: SHA-256 `0380f96f42eadc9630d9bd8f80aada99dcdfc25150b2b8e927a23ddd9959494e`, 2652 entries, CRC check None. Validated member paths and link modes and extracted to `/tmp/dreview` excluding `.git`. Archived HEAD is `refs/heads/main`, commit `4a131677fab469e122f812a42ee1c37a1c790ca1`; not a live Git checkout.
- Compared actual bytes with D archive `codex agent harness(20261202-125955).zip`; all twelve preliminary review manifest hashes match the prior archive. Nine changed/added paths excluding .git, dist, node_modules: `src/analyzers/test-recognition.ts`, `tests/ip09-d-r01.test.cjs`, CHANGELOG, DEVELOPMENT-STATE, IMPLEMENTATION-PLAN, structural-analyzers, D coverage, R01 prompt and preliminary review. No other changes in that comparison; all prior tests, actual packages, schemas and CI are identical. Both D/R01 prompts and preliminary report match supplied files exactly. Six R01 coverage manifest hashes match current bytes. Coverage file hash `99265b07f5fca0eb0e96e0af2ffe32b58bba9162e55ee818cf075e927454a0be` matches Codex. Both changed/new production/test files have no trailing whitespace.
- Linux x86_64 Node22.16.0/npm10.9.2, unprivileged nobody, bundled dependencies: `npm run typecheck`, `npm run build`, `npm test`, `node dist/cli.js --version`, `--help` all succeeded, shell exit 0. TypeScript 5.9.3 / Vue compiler-sfc 3.5.46. 503 tests, 503 passed, 0 failed/skipped/cancelled/todo, duration 54470.82088 ms excluding build. All previous 493 tests and ten R01 tests passed. Windows Node24.16.0/npm11.13.0 474 pass/29 skips and isolated runtime-only smoke are Codex-reported, not independently repeated.

## Original D-F01 corrective evidence

Read actual R01 prompt, D contract, changed recognition source, full corrective test file and D coverage record. Ran an additional disposable real-project public API probe (`resolveProjectRoot`, `scanSourceInventory`, `analyzeProjectStructure`, `calculateAnalyzedCoverage`) independently as nobody, not just the supplied tests. Source prefix `import {test as t} from 'vitest'; ` (34 UTF-16 units). Each case has a fresh temporary directory and file `a.ts`. No target callback is invoked.

| Body | TEST | Test gaps | Candidate levels | AST units | Fact bytes |
|---|---:|---:|---|---:|---:|
| `t('valid',()=>{});` | 1 | 0 | structural | 19 | 7 |
| `(t)('title',()=>{});` | 0 | 1 | [] | 22 | 9 |
| `t!('title',()=>{});` | 0 | 1 | [] | 22 | 9 |
| `(t as any)('title',()=>{});` | 0 | 1 | [] | 25 | 9 |
| `(0,t)('title',()=>{});` | 0 | 1 | [] | 26 | 9 |
| `const wrapper=t; wrapper('title',()=>{});` | 0 | 1 | [] | 26 | 9 |
| `t.only('title',()=>{});` | 0 | 1 | [] | 21 | 7 |
| `t?.('title',()=>{});` | 0 | 1 | [] | 20 | 7 |

First five invalid wrapped/escaped forms report `ambiguous_test_binding`; first four have original position 34, wrapper assignment 48. Modifier and optional calls report `unsupported_test_call` at 34. Each case had absent baseline structural numerator zero and separately accepted exact-hash structural numerator one. Repeated `void t;` 20,000 times: 80012 AST units, 9 logical fact bytes, one binding, zero call facts, one gap at 39. Repeated `(t)('title',()=>{});` 2000 times: 18013 AST units, 9 fact bytes, one binding, zero call facts, one gap at 34. Existing real cross-block pending-binding/diagnostic 1000/1001 fixtures and cache cleanup assertions passed in the full suite. The fixed eight-byte per-binding location and charged maximum-eight-step parent walk in markConflict are narrow and bounded. These observations concern logical accounting, not total process memory or CPU.

## D-F02 — Property/element access exempted without an associated call fact

**Acceptance blocking, medium (contract/correctness), supplementary variant of D-F01.** D prompt §2 requires sanitized gap reporting for unsupported syntax associated with a recognized binding; §5 forbids structural candidacy with test-recognition gaps. R01 explicitly requires otherwise unreported conflicting binding uses to be surfaced. The new implementation records otherwise-unrepresented conflicts, but the prior `directUse` predicate still exempts any property/element receiver, even when that access is not the callee of an actual call fact. This omission predates R01 (the relevant predicate and property-chain call discovery are unchanged from D). It is not a new framework requirement.

Reproduce using the same actual public API and prefix above. Actual results:

| Body | TEST | Test gaps | Candidate levels | Call facts | Fact bytes | AST units |
|---|---:|---:|---|---:|---:|---:|
| `const wrapper=t.only; wrapper('title',()=>{});` | 0 | 0 | structural | 0 | 1 | 27 |
| `const wrapper=t['only']; wrapper('title',()=>{});` | 0 | 0 | structural | 0 | 1 | 27 |
| `(t.only)('title',()=>{});` | 0 | 0 | structural | 0 | 1 | 22 |
| `(t['only'])('title',()=>{});` | 0 | 0 | structural | 0 | 1 | 22 |
| `t('valid',()=>{}); const wrapper=t.only; wrapper('title',()=>{});` | 1 (`TEST:a.ts#valid`) | 0 | structural | 1 | 7 | 35 |

For all five, expected at minimum a fixed sanitized test gap and candidate `levels:[]`; the first four must retain zero TEST observations. Under the existing conservative conflicting-use policy, the mixed direct/escaped case should suppress the affected binding's test observations as for ordinary wrapper assignment in R01. The directly supported call alone must remain recognized. The direct modifier `t.only('title',()=>{});` already produces a gap; keep its established handling. No arbitrary wrapper dataflow needed. The observed valid direct TEST in mixed case is not evidence that a wrapper registered a test; do not mislabel it as fabricated successful test evidence. The problem is missing gap reporting/eligibility and incomplete conservative escape policy. Accepted coverage remained 1 with an exact-hash explicit independent structural baseline and 0 without it in every probe. No actual target execution, unauthorized I/O or accepted coverage promotion demonstrated.

Cause: `src/analyzers/test-recognition.ts`, `visit`: `directUse` is `(CallExpression && expression===node) || ((PropertyAccessExpression || ElementAccessExpression) && expression===node)`. The second alternative only establishes immediate receiver shape, not an actual call fact. `visit` returns before call-fact creation for non-call nodes; it only unwraps property/element chains for actual CallExpression and stops on parenthesized callee. Thus `t.only` stored in another variable or `(t.only)(...)` is exempted from `markConflict`, no call fact is admitted, `finish` cannot report a gap. `index.ts` derives candidate eligibility from diagnostics, so it remains structural. Preserve the existing coverage engine.

Correction should make the exemption correspond to an actual supported-for-diagnostic call-fact association. A bounded charged property-chain parent walk or use of already admitted call-fact receiver identity in the existing preorder walk is acceptable. A chain consumed as the callee of an actually admitted property/element call should retain the existing unsupported-call reporting; detached, wrapped, assigned, passed or otherwise escaped chain should create a fixed bounded conflict location for its recognized binding. Do not resolve the wrapper's eventual invocation, accept modifier calls as TEST, or mark unrelated ordinary member references as gaps. Preserve original call position when trivially and boundedly available, otherwise original identifier position. Any new work or metadata must be charged before admission and bounded; no unbounded extra AST traversal, no raised cap or changed numeric fixtures to force pass. See focused R02 prompt.

## Limitations and next gate

This is scoped independent execution using archived dependencies on Node22, not a clean Node24 install or Windows/macOS CI. No independent registry audit or live Git diff/status check. The actual R01 source and prompts were reopened and reviewed. No production source changed during review. Probe code existed only in disposable extraction. No exhaustive proof of all syntax, resource or race behavior. D corrective acceptance remains withheld; no integrated IP-09 acceptance or IP-10. No commit/push. R02 addresses only this demonstrated residual property/element escape, preserving the accepted baseline and earlier approvals.

## Reviewed thirteen-file manifest (raw SHA-256)

```text
3a034e61aa7d4e75dd640df3562e9a702fa177b2c66de3793ab5b09428a2b58b  src/analyzers/index.ts
b63e0e588325e5d87e7bece2a228181882a57ddbdb10d3a8c1f488a04074a85f  src/analyzers/typescript.ts
d17b30214d6c24d528e56851142b0ebf7bf18bb5c001c1f930c65ad3cf74fad6  src/analyzers/vue.ts
c436eeb54524e24e63189c6891e5eb56829c9145aba908e61a403d9dd0d1c786  src/analyzers/test-recognition.ts
3432c448d93e9ed16e5d7f0a1d4c68c6f19584312396bba222a38943f624301b  tests/ip09-d.test.cjs
da9df386f5bb7f035e1e81a934177f027ae3d423128d3ea0f9b8cd3b0462f07d  tests/ip09-d-r01.test.cjs
7cbcbc6587958cfa6ef8219591de3ded9acdc4fd350360bfd66cc79d425f2ac3  CHANGELOG.md
91538482e8aecaca743f827b9c3964e05a520866efd06dda79b3c258d4923c02  docs/DEVELOPMENT-STATE.md
2642776132418812e59be59fa1305c9128b4c156093bb5cfa5d69aae655b4d5d  docs/IMPLEMENTATION-PLAN.md
0c2d9fa0e6bc63e742e5239eda8c6809bf5e358a19c5a65a3c77e5115defb98c  docs/structural-analyzers.md
99265b07f5fca0eb0e96e0af2ffe32b58bba9162e55ee818cf075e927454a0be  docs/IP-09-D-COVERAGE.md
37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  package.json
b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  package-lock.json
```

# IP-09-B-R01 — Independent Corrective Review

**Disposition: CHANGES REQUESTED — narrow R02.** F03 and F04 closed for reviewed scope. Original F01/F02 reproductions pass, but two supplementary variants remain acceptance-blocking (B-F05 and B-F06 below). Do not begin C yet.

## Provenance and independent execution

- Archive: `codex agent harness(20261202-094200).zip`
- SHA-256: `7532030e0ecf588d804163039d1ace7916287694e105d55dbcd75f8804f70eb5`
- CRC check: no bad member; 2,018 entries. Extracted into a disposable directory, excluding archived `.git` from execution. Archived HEAD is refs/heads/main, pointing to accepted IP-08 SHA `4a131677fab469e122f812a42ee1c37a1c790ca1`.
- Compared raw hashes against the supplied B preliminary archive `codex agent harness(20261202-090020).zip`, excluding `.git`, `dist`, `node_modules`: exactly 12 changed/new paths. No prior tests or package metadata changed. Three production paths: `src/analyzers/index.ts`, `src/analyzers/config.ts`, new `src/analyzers/work-budget.ts`. New tests `tests/ip09-b-r01.test.cjs`, `tests/helpers/ip09-b-host-probe.cjs`. Other seven paths are documentation/artifacts.
- Linux x86_64, Node 22.16.0/npm 10.9.2, unprivileged nobody. Used bundled dependencies; invoked the bundled TypeScript CLI directly for typecheck and build, then `node dist/cli.js --version`, `--help`, and `node --test tests/*.test.cjs`. All passed, **404/404**, zero failures/skips, test duration 25289.15081 ms. This is not a clean npm install, Node24 CI, or a fresh Git checkout. Did not run git diff --check against the archive or execute remote CI. Codex reported Windows 404 total/375 pass/29 skips and successful isolated production-only packaging; not independently repeated here.

## R01 targeted results

All existing R01 regressions passed, including original F01 fixture (reported result counters: zero resolver calls, zero host callbacks, 2,161,944 logical bytes), original F02 path/escape cases, F03 config shapes, F04 wide JSONC (instrumented 9,998 pending work-item pushes). Real callback exact 100000/100001, logical work exact 16 MiB/+1, compact output exact 1 MiB/+1, graph 908/909, config bounds and intake replacement tests all passed. Projection diagnostic: one whole-result JSON serialization (391 bytes), two individual admissions (180 bytes), zero structuredClone calls. These observations refer to the supplied regression instrumentation, not a total-process guarantee. F03/F04 are closed; F01/F02 remain pending variants below.

## B-F05 — Overlapping wildcard prefix/suffix defeats selected-pattern safety preflight (F02 follow-up)

Severity: acceptance-blocking, virtual path policy/correctness. No real filesystem escape demonstrated.

Location: `src/analyzers/index.ts` lines 177–180, especially the duplicated matching predicate `spec.startsWith(pattern.slice(0,i)) && spec.endsWith(pattern.slice(i+1))`.

Real temp project, actual inventory and A, empty b.ts, a.ts:

```ts
import 'git';
```

Observed tsconfig.json:

```json
{"compilerOptions":{"paths":{"git*git":["b.ts"],"*":[".*/../b","b.ts"]}}}
```

Observed R01: attempted, one IMPORTS edge to FILE:b.ts, 4 callbacks, 279 logical bytes, one resolver call, 73 config bytes. Remove `git*git` and keep `*` alone: unresolved `unsafe_target`, zero edges/callbacks/resolver calls, 193 logical bytes. Both cases were run through the compiled analyzer with real temporary project files.

Root cause: TS 5.9.3 `isPatternMatch` requires candidate length >= prefix.length + suffix.length, in addition to startsWith/endsWith. Harness's preflight omits the nonoverlap condition and selects `git*git`, which does not actually match `git`. Actual TS selects `*`, substitutes git into `.*/../b`, yielding `.git/../b`, normalizes away `.git` before host callbacks, and admits b.ts. TS library source (`isPatternMatch`, `findBestPatternMatch`, `matchPatternOrExact`, `tryLoadModuleUsingPaths`) confirms the selection and normalization semantics. The safety checks run on the wrong alias target set. This defeats the F02 guarantee even though its original four reproductions pass.

Required: one bounded consistent alias match selection for both eligibility and preflight, exact match before wildcard, non-overlapping prefix/suffix, longest prefix, stable tie behavior, actual TS empty-capture behavior. Preflight every applicable substitution in the actual selected pattern under the conservative R01 policy. No alternative module/extension precedence. Correct result for this fixture is unresolved unsafe_target/no edge/no TS call. Preserve legitimate fallbacks and ordinary relative paths.

## B-F06 — Replacement-string expansion before candidate limit (F01 follow-up)

Severity: acceptance-blocking, early resource accounting. Final limit still works; not a successful budget bypass or total process-memory measurement.

Location: `src/analyzers/index.ts` line 180, `target.replace('*',capture)` after length estimate `target.length+capture.length-1`.

Use real a.ts with `import ${JSON.stringify(spec)};`, empty b.ts, observed config constructed as:

```js
const spec = '@/'+ '$`'.repeat(1000);
const paths = {'@/*':['p'.repeat(2000)+'*']};
```

Nominal target length 2001, capture length 2000, estimated expansion length 4000, below 4096. JavaScript replacement-string semantics expand each dollar-backtick to the entire prefix preceding the star. Actual harness `String.prototype.replace` instrumentation (restored in finally) observed one wildcard replacement producing **2,002,000 UTF-8 bytes** before throwing ANALYZER_LIMIT. Input is a valid small synthetic fixture; no real target or secret data. TypeScript's pinned replaceFirstStar itself uses replacement-string semantics, so a naive change to literal substitution only in preflight would introduce a new mismatch. The current lower-bound check is not an upper bound.

Required: either explicitly reject special replacement-token captures before expansion under a documented conservative supported profile (including $$, $&, dollar-backtick and dollar-apostrophe where relevant), or calculate safe exact expansion size according to actual TS semantics before materialization. Do not silently substitute literally in preflight but differently in TS. Preserve ordinary dollar identifiers and regular aliases within the supported profile. Prove no oversized join/replacement result or TS invocation for rejected fixture. Charge bounded repeated work and preserve existing aggregate limits. No unbounded preflight copy to determine size.

## Scope and next action

Only targeted R02; preserve all 404 tests and previous approvals. Do not start C/D/IP-10 or commit/push. No production modification made in the review. Two supplementary probes were run in disposable extraction only, not added to the repository. Coverage is scoped; not a comprehensive security audit. Independent runtime-only installation, Windows/macOS and official Node24 CI remain unverified in this review. A new complete compiler grammar or package resolver is not required.

## Raw reviewed manifest (8 files, not whole repository)

```text
9e45187cd836a69365cafa7a93a7728b0c1e8458a902f56d9add750eeacf88fd  src/analyzers/index.ts
f9a1d510d797c3fa8b4b9d4d7ed3dbf086fe4b9f597a34a3e9c3153445c25ee2  src/analyzers/config.ts
16aab9588ae67dfb271402577daa17315b214ce283bfb9477cf022c731b3c87e  src/analyzers/work-budget.ts
2984a2952c9a77fa17cdb58db381b18fd60909aa89ffd3341f657faffd3fb7c7  tests/ip09-b.test.cjs
14c567cb839852c4f16e46e3ae9977b9c7d4151fcbab60fb7672f13bb11949ef  tests/ip09-b-r01.test.cjs
05dcbef77eb9d2a7679d9f4045ca265b7f2cbdc5ddcce0422993fb83939bc249  tests/helpers/ip09-b-host-probe.cjs
16996b5b5a4cfd602ce52729658c02ebfd95a63bd4d7a6b52ad4231d17f78cb5  package.json
705caaa9df2fb593a9ff3a99963bc8a7e09478c04ec1cf03520812c578cc7290  package-lock.json
```

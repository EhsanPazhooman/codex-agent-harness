# IP-09-B-R02 — Independent Corrective Review

**Disposition: APPROVED — IP-09-B including R01/R02, for the reviewed bounded resolution profile.**

B-F01, B-F02, B-F05 and B-F06 closed for the reviewed scope. B-F03/F04 remain closed. No new acceptance-blocking finding identified in this corrective review. This is subdivision approval, not final IP-09 developer acceptance or cross-platform checkpoint acceptance.

## Exact reviewed inputs

- Archive: `codex agent harness(20261202-103607).zip`
- Archive SHA-256: `9343c9b517ab7113d0c48140010fe2a9d4200b745e646073d1d0e4bdca23ecc5`
- ZIP CRC: passed (`testzip` returned None), 2,022 entries, 30,527,405 uncompressed bytes.
- Archived Git HEAD: `refs/heads/main`, `4a131677fab469e122f812a42ee1c37a1c790ca1` (IP-08 accepted parent).
- Compared directly against `codex agent harness(20261202-094200).zip` (R01).
- Opened exact R02 prompt and R01 review; repository copies of those files and `IP-09.md` and `IP-09-B.md` are byte-identical to supplied originals.
- Verified all eight final hashes reported by Codex. The ten changed/added files excluding `.git`, `dist`, `node_modules` are the eight reported files and the supplied R01 review and R02 prompt. Only existing production file changed in R02: `src/analyzers/index.ts`. All 404 prior tests, existing test helpers, config parser, work-budget helper, package manifests and lock remain byte-identical. All four accepted IP-08 hashes also match.

## Executed independent verification

Extracted into disposable directories with path/link checks, excluded archived `.git` and `dist`, used bundled dependencies. Restored executable permission on the extracted npm tsc launcher only. Ran `npm run typecheck` and `npm test` (which builds from source) as non-root user `nobody`, Linux x86_64, Node 22.16.0, npm 10.9.2, TypeScript 5.9.3. Typecheck and clean-from-source build passed. Full test run: 413 total, 413 passed, 0 failed, 0 skipped, 0 cancelled/todo; test duration 29603.225312 ms. CLI `--version` returned 0.1.0; `--help` returned expected usage. No trailing whitespace in the three changed/new production/test/helper files. Node22 experimental glob warning observed. Windows Node24.16.0/npm11.13.0 report from Codex: 413 total, 384 pass, 29 skip, no failures; 121 dedicated tests (115 pass, 6 skip); isolated runtime-only install and A-to-B smoke reported successful, not independently repeated.

## B-F05: matching and normalization — CLOSED

Inspected actual pinned TypeScript `isPatternMatch`, `findBestPatternMatch`, `matchPatternOrExact`, `tryLoadModuleUsingPaths` and `replaceFirstStar`. New `patternMatches` checks nonoverlap before prefix/suffix tests. `selectAlias` uses exact precedence, longest prefix and stable first ties; both eligibility and preflight share this logic. Captures are extracted only after selection; empty capture preserves target as TS does. Repeated comparisons are charged. Actual file/extension precedence remains in TS.

Independent separate real-inventory before/after probe on both rebuilt R01 and R02, under nobody: `a.ts` imports `git`, empty `b.ts`, observed JSON config with paths `{"git*git":["b.ts"],"*":[".*/../b","b.ts"]}`, explicit Node10 and Bundler modes. Both modes in R01: FILE:b.ts, one edge, one resolver invocation, four callbacks, 279 logical bytes. Both modes in R02: `unsafe_target`, zero edges, zero resolver invocations, zero callbacks, 224 logical bytes. This is virtual policy enforcement, not an OS escape. Existing tests also confirm exact priority, stable ties, longest prefix, empty capture, supported TS oracle cases in both profiles, and legitimate parent/fallback paths.

## B-F06: replacement expansion — CLOSED

Independently ran the exact real inventory fixture on rebuilt R01 and R02: specifier `@/` + 1000 repetitions of dollar-backtick; target 2000 `p` characters + `*`. Narrow `String.prototype.replace` instrumentation restored in finally. R01: ANALYZER_LIMIT after one 2,002,000-byte replacement. R02: `unsupported_substitution`, zero replacements, zero bytes materialized by target replacement, zero resolutions, callbacks or edges; 12,168 accounted logical bytes. Separately ran the shipped actual TS wrapper: `{"reason":"unsupported_substitution","calls":0,"callbacks":0,"replacements":0,"max":0,"edges":0}`. A variant adding a space to the capture also rejected before replacement (R01 materialized 2,002,001 bytes). New early UTF-16 length and UTF-8 byte checks precede ordinary substitutions. Special replacement tokens ($$, $&, dollar-backtick, dollar-apostrophe) are conservatively unsupported when substitution applies; ordinary `$foo` remains supported. This intentionally finite profile is not full compiler semantics. R02's 4096-byte expansion control permits the expansion itself but can still fail at the longer virtual candidate limit; 4097-byte expansion rejected before substitution. Non-ASCII expansion over 4096 rejected before replacement. These are logical materialization measurements, not heap/RSS measurements.

## Prior findings and regression evidence

All 31 R01 tests and all nine R02 tests passed. Original F01: zero TS calls/callbacks, 2,161,944 accounted logical bytes, compared with prior review's 64,125,600 callback argument bytes. F02 raw protected/device/escaping substitutions and nested legitimate fallback tests passed. F03 invalid compilerOptions shapes rejected without fallback. F04 wide JSONC traversal 9,998 work-item pushes versus previously recorded 100,001; exact config structure boundary tests passed. Public exact 100000/100001 callbacks, 16 MiB/+1 logical work, 1 MiB/+1 output, 908/909 graph edges in the tested fixture, raw config byte boundary and config structure tests passed unchanged. Existing zero target I/O/no writes, config-only intake, context mutation/isolation, graph and database integration and persistence classification regressions passed. No new independent full OS interception or exhaustive TS behavior proof is claimed.

## Scope and next action

IP-09-A remains approved. IP-09-B including R01/R02 approved for the bounded observed-snapshot profile. Close all six B findings for reviewed scope. Record closure preserving historical review records. Do not commit/push until integrated IP-09 review and developer checkpoint. C has a separate dependency gate in section 10 of IP-09.md: exact Vue compiler-sfc version, dependency graph/lock/license/compatibility must be reviewed before adding to repository. Authorize only C dependency proposal and disposable feasibility checks until explicit dependency approval. No D/IP-10.

Limitations: archived dependencies not a clean independently installed dependency tree; independent runtime-only install not repeated; Node22 outside target Node24 engine range; Windows/macOS CI not independently run; archived Git metadata not live checkout, no independent live git diff --check; no exhaustive security or compiler correctness guarantee. No original project production files changed by reviewer. Tests/probes executed in disposable copies. A separate local virtual-host feasibility check against TS 5.9.3 found direct `.vue` relative and `paths` imports unresolved in Node10 and Bundler even with `allowArbitraryExtensions` toggled, without declaration shims. This is an observed narrow fixture, not a universal statement about TS integrations; C must explicitly address or report this boundary without inventing TypeScript resolution.

## Reviewed manifest (10 files; raw SHA-256, not a whole repository manifest)

```text
6aefe6eee94189e8511621b2fb572de26acd97137eb65c76bfc7117be7162654  src/analyzers/index.ts
f9a1d510d797c3fa8b4b9d4d7ed3dbf086fe4b9f597a34a3e9c3153445c25ee2  src/analyzers/config.ts
16aab9588ae67dfb271402577daa17315b214ce283bfb9477cf022c731b3c87e  src/analyzers/work-budget.ts
2984a2952c9a77fa17cdb58db381b18fd60909aa89ffd3341f657faffd3fb7c7  tests/ip09-b.test.cjs
14c567cb839852c4f16e46e3ae9977b9c7d4151fcbab60fb7672f13bb11949ef  tests/ip09-b-r01.test.cjs
05dcbef77eb9d2a7679d9f4045ca265b7f2cbdc5ddcce0422993fb83939bc249  tests/helpers/ip09-b-host-probe.cjs
24cf8c83e7c7cb1d4bc573ca5e269546d74f75aec8fb87038cd2a7de13b81fd5  tests/ip09-b-r02.test.cjs
f2b36fdfbfc6940b689a51ec656458e43d0f32bc5baf1ee4bc6c6d7ef84fbb25  tests/helpers/ip09-b-r02-probe.cjs
16996b5b5a4cfd602ce52729658c02ebfd95a63bd4d7a6b52ad4231d17f78cb5  package.json
705caaa9df2fb593a9ff3a99963bc8a7e09478c04ec1cf03520812c578cc7290  package-lock.json
```

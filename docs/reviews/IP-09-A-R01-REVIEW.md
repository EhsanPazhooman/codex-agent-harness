# IP-09-A-R01 — Independent Corrective Review

**Disposition: APPROVED for subdivision A, including R01. IP-09 as a whole is not accepted.**

## Review basis and scope

- Reviewed archive: `codex agent harness(20261202-082306).zip`
- SHA-256: `ff95efabf05ff610cff84966d8a620c1b1f3e8f4f112e5dc874f72b12e3f87c6`
- ZIP integrity: all 2,005 entries passed CRC checking; no archive symlinks; extraction performed into an isolated temporary directory after path checks.
- Comparative archive: `codex agent harness(20261201-215418).zip`, SHA-256 `1b1f4026fed0e5d93715dba56bed40f09b698a075ffd6ee8032bfc112591d616`.
- Archived Git HEAD on main: `4a131677fab469e122f812a42ee1c37a1c790ca1` (IP-08 accepted checkpoint); locally verified with Git in the extracted copy, not a remote checkout.
- Read actual `docs/prompts/IP-09.md`, `docs/prompts/IP-09-A-R01.md`, coverage audit, analyzer docs, current/previous implementation, and corrective tests. Both prompt files match the separately supplied originals byte for byte. The architecture document section 9 specifies TypeScript Compiler API, project tsconfig, aliases, dynamic imports and unresolved reporting; parser-only extraction is not semantic or compiler-validity proof.

## Independent execution

Linux x86_64; Node.js 22.16.0, npm 10.9.2; unprivileged nobody user; bundled dependencies including TypeScript 5.9.3. Typecheck and build passed. Full `npm test`: **354 tests, 354 passed, zero failed, zero skipped, zero cancelled, zero todo**; test-runner duration 19,717.323676 ms, excluding build. All 292 accepted baseline tests, 51 initial A tests and 11 R01 tests passed. CLI version 0.1.0 and help passed. `git diff --check` completed successfully with line-ending/environment warnings (tracked diff only; archived Git configuration, fsmonitor/hooks disabled for inspection). Separate text scan of analyzer, changed shared production modules and four A test files found no trailing whitespace. No new package installation was performed independently; the Windows runtime-only installation remains Codex-reported. No project production file was changed during review.

## Actual changes

Raw-byte comparison of both extracted archives, excluding `.git`, `dist` and `node_modules`, found 11 changes/additions: `src/analyzers/index.ts`, `src/analyzers/typescript.ts`, `src/graph/validation.ts`, new `tests/ip09-a-r01.test.cjs`, and seven documentation/artifact paths (`CHANGELOG.md`, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md`, `docs/IP-09-A-COVERAGE-AUDIT.md`, `docs/structural-analyzers.md`, new `docs/prompts/IP-09-A-R01.md`, new `docs/reviews/IP-09-A-PRELIMINARY-REVIEW.md`). All previously present test files, the shared filesystem reader and package/lock files are byte-identical across the two archives. No schema or relation change in R01. All four raw IP-08 manifest hashes also match the accepted review manifest.

## F01 — CLOSED for reviewed scope

Rebuilt both archives and executed a separate real temporary-source/inventory probe in each. Fixture: `namespace ` + 500,000 `N` characters + ` {` + 80 `let v<i>;` declarations + `}` (500,643 UTF-8 bytes). Instrumented qualified-name joins and large individual node/edge JSON serialization, restoring hooks afterwards.

| Observation | Before | R01 |
|---|---:|---:|
| Long qualified-name joins | 81 | 0 |
| Logical joined bytes | 40,500,310 | 0 |
| Large individual node/edge JSON serializations | 3 | 0 |
| Large individual JSON bytes | 1,500,354 | 0 |
| Outcome | ANALYZER_LIMIT | ANALYZER_LIMIT |

Source inspection confirms an interned parent/name trie with cumulative URI-encoded byte lengths, ambiguity resolved before identity projection, and a lower bound charging both node and edge identity occurrences against the remaining result budget before joining full names. This is a safe lower bound; incremental result and final exact JSON checks remain. No whole result is published after fatal exhaustion. The measured logical byte counts are not heap/RSS measurements.

Independent controls on both versions: two repeated 500,000-character namespace declarations produce zero nodes and two ambiguity diagnostics (491-byte compact result); long namespace followed by detected invalid accessor grammar produces zero nodes and one diagnostic (456 bytes). The R01 repository regression asserts zero long joins in both controls. A nested Unicode namespace/class/method fixture produced identical canonical identities in both versions, including `%CE%94`, `%E5%AD%90`, `Caf%C3%A9`, and `m%C3%A9thode`. Existing exact 1 MiB output and +1 tests, multi-file AST budgets, and 908/909 declaration-edge effective graph boundary passed in the full run. No exhaustive proof of all allocation or parser-internal limits is implied.

## F02 — CLOSED for reviewed scope

`retained` now associates exact result object identity with validated owned inventory, frozen root value, captured root identity metadata and private occurrences. `ownedAnalyzerContext` returns detached root/inventory metadata and occurrence count, not raw specifiers. Verified source capture precedes the first asynchronous intake operation. The full suite includes suspended-intake mutation, equal-scope distinct-context separation, caller and result mutation, and copied/forged handle rejection. A separate independent probe mutated the input inventory, returned nodes and detached accessor inventory and verified retained hash stability, then verified copied-result rejection. Root association is still a caller responsibility under inventory v1, not authentication or live filesystem proof.

For B, do not treat mutable public A projections as authority. Retain the minimum private hash-verified per-file eligibility and structural admission metadata required by the resolver, expose private occurrences only through an internal exact-identity boundary, and keep public raw-specifier exclusion. This is a future integration requirement, not an open A finding.

## F03 — CLOSED for reviewed scope

On a real `class C {}` fixture, injected an InfrastructureError at the second GraphDocument `serializeYaml` call. Both old and new implementations reached exactly two calls. An injected ordinary `YAML_SERIALIZE` failure mapped to `ANALYZER_LIMIT` before R01 and to sanitized `NOT_PERSISTABLE` after R01. An injected `YAML_LIMIT` maps to `ANALYZER_LIMIT` in both versions. No injected sensitive error message escaped. This is fault injection, not a naturally occurring serializer crash. The public GraphValidationResult retains `NOT_PERSISTABLE`; a private WeakSet marks actual `PersistenceLimitError` results. The R01 public-contract regression and all IP-07/IP-08 tests passed. Existing first-pass graph preflight behavior is unchanged.

## Targeted remaining coverage

The full run includes the valid synthetic-issue inventory fixture at exactly 10,000 charged nodes, 10,001 rejected before open/serialization/parse; stale missing leaf; case mismatch/collision; parent symlink; non-root permission denial with one open attempt and zero content reads; FIFO; root/parent/leaf replacement; actual read budget; parser and target-I/O seams; all existing effective boundary and integration tests. These fixtures passed without skips on this Linux filesystem. The R01 audit reconciles earlier broad incomplete rows with these targeted tests. No requirement for exhaustive OS API interception or exhaustive manual compiler grammar validation remains under the clarified R01 scope. Historical preliminary documentation paragraphs should be kept as history with a clear superseding acceptance entry, not interpreted as the latest status.

## Raw reviewed A manifest

These 11 files cover the A production/shared changes, package metadata and dedicated tests; they are not a whole-repository attestation. B may modify an explicitly justified shared analyzer file after verifying this baseline, and must preserve baseline behavior/assertions. Report any mismatch before further implementation.

```text
705caaa9df2fb593a9ff3a99963bc8a7e09478c04ec1cf03520812c578cc7290  package-lock.json
16996b5b5a4cfd602ce52729658c02ebfd95a63bd4d7a6b52ad4231d17f78cb5  package.json
452a53d58b6de0bd543860ae9cf37df77669ffdc86efccf2e9669aac4442d69a  src/analyzers/index.ts
c699c74e0dcae459bcb811f70839165b518b62e2b2dde399430be22e0bdfb681  src/analyzers/types.ts
2560d9350d01bc726a142398e9d88fcfcc2e83aff38bcca6b241c8f1904a5d7e  src/analyzers/typescript.ts
dad87a88da62c170a24a411eef85bd053d56659964889434a700d8eb9373fa59  src/graph/validation.ts
22a66a476a3a7a6c48eb67e1c40d7dcd43393ed605264f9ed045bda949f0a620  src/infrastructure/filesystem.ts
d2662d52920e6128d4a2987b2382aca2e67a3f3760ea159aae077ec1389eb34b  tests/ip09-a-boundaries.test.cjs
79f47e54604affc41816a6e0fffe5ff7de3f7c811b62cf055a13077c28689bf8  tests/ip09-a-r01.test.cjs
e6711d1ed009ddc16dce9106e9a32519da10638fd299129fca87b7fd2eb94f11  tests/ip09-a-security.test.cjs
474c4520d25a55cd9b5c543bcd3a0490a07dace6058e4ece5d80187c29ef0ab3  tests/ip09-a.test.cjs
```

## Disposition and limitations

IP09-A-F01, F02, F03 are closed for the reviewed scope; A including R01 is approved at subdivision level. No new blocking finding was established in this targeted review. Independent environment used Node 22 rather than the official Node 24 matrix and bundled dependencies; independent clean install, Windows/macOS execution and remote verification were not performed. Windows report: 354 total, 326 passed, 28 capability skips. Parser observations are not compilation or type validity, snapshots are non-atomic, and resource limits are not whole-process memory/CPU guarantees. This approval is not final IP-09 developer acceptance. IP-08 remains accepted. Authorize B only after recording A approval and verifying baseline. Preserve 354 tests, no commit/push until integrated IP-09 review and developer checkpoint. C, D and IP-10 remain out of scope.

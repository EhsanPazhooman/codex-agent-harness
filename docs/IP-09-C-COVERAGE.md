# IP-09-C coverage and implementation review gate

**IP-09-C: PENDING INDEPENDENT IMPLEMENTATION REVIEW.** The exact compiler-sfc 3.5.46 dependency and candidate lock have separate prior approval; this is not implementation approval. All 413 earlier tests remain present. Tests exercise bounded structural observations, not semantic correctness, runtime execution or exhaustive compiler behavior.

## Requirement-to-test mapping

- `tests/ip09-c.test.cjs`: real mixed inventory and B resolution, raw full-file hash, BOM/CRLF/supplementary Unicode UTF-16 offsets, two qualified symbol scopes, template-only and empty script behavior, duplicate/malformed/src/bare/empty/lang errors, JSX/TSX, block failure isolation, ambiguity, escaped identities, mutation/forgery, stale graph rejection, graph reference validation/merge/traversal/verification/database control, Vue target policy, and cache cleanup after success, syntax failure, unsupported inputs, resource exhaustion and injected parser/projection exceptions.
- `tests/ip09-c-regressions.test.cjs`: deterministic Vue root/parent/leaf swaps at open, zero replacement reads and closed handles, zero Vue/TS parser calls on rejected inputs, same-size stale content, unavailable and nonregular observations, descriptor range corruption, forbidden execution/network/child processes/writes and implicit config reads, explicit config-only B reads and zero no-config target opens, detached context and private literal isolation, alias and unsafe path resolution, template/style/comment decoys, failed second block before oversized success projection, and shared limits listed below. Existing A security tests additionally cover links/FIFO and OS-specific cases; B R01/R02 tests preserve configuration and virtual host safety, callbacks, expansion and numeric bounds. No new dependency or target project execution is involved.
- The cache adapter synchronously clears the pinned parser cache before parsing and in `finally` after parsing/projection. Tests assert empty cache after success, malformed, unsupported, injected parser and projection failure, range failure and limits, including repeated contexts. Inspection of the retained private context shows only inventory, root identity, eligible paths, bounded occurrence metadata, nodes and edges; it retains no source string, AST or SFC descriptor. Necessary literal import targets remain private for B. Cache clearing does not bound library-internal CPU, heap or stack.

## Measured boundaries

| Resource | Evidence |
|---|---|
| Attempts | 500 mixed hashed files admitted; 501 rejected before any source open. |
| Raw bytes | Vue file 1,048,576 bytes admitted; 1,048,577 rejected before content read. Mixed Vue/TS aggregate 16,777,216 admitted; one additional byte rejected before opens. |
| Directory work | Vue intake 250,000 repeated visits admitted; 250,001 rejected before open. |
| AST and depth | TS plus Vue 250,000 nodes admitted, 250,001 rejected; Vue depth 128 admitted, 129 rejected. |
| Symbols | Isolated shared Vue block counter admits 1,000 and rejects 1,001; mixed public graph admission binds earlier at 908 declaration edges, with 909 rejected. Existing A isolated 1000/1001 test also remains. |
| Occurrences | Isolated shared Vue blocks admit 2,000 and reject 2,001. In public analysis the 1,000 diagnostic ceiling binds first because each occurrence emits a diagnostic; mixed TS and both Vue blocks demonstrate 1,000 diagnostics admitted and 1,001 rejected. |
| Compact output | Mixed Vue/TS public result of exactly 1,048,576 JSON UTF-8 bytes admitted; a one-byte larger result rejected. |
| Script blocks | 500 real Vue files with two blocks each admit 1,000 blocks. A 501st file is prevented by the attempts ceiling; isolated accounting rejects block 1,001. |
| Descriptor work | 1,000 descriptor/error items across two Vue files admitted; 1,001 rejected. One unit is a template, normal script, setup, style, custom block or parser error. |
| SFC UTF-16 input | Isolated accounting admits 16,777,216 units and rejects the next. The shared 16 MiB raw-byte admission bounds aggregate decoded UTF-16 units at or below that number, and actual SFC markup makes the nominal all-content boundary unreachable through real valid SFCs. |
| Graph | Combined mixed structural graph admits 908 declaration edges and rejects 909 under existing graph persistence structure bounds; no split admission. |

## Final verification

Windows, Node 24.16.0 and npm 11.13.0. `npm run typecheck` and `npm run build` passed. Dedicated A/B/C suites: 159 tests, 153 passed, 6 skipped, 0 failed. `npm test`: 451 tests, 422 passed, 29 skipped, 0 failed; skips are platform capability limitations, including unavailable POSIX permissions/FIFO/raw filenames and Windows symlink creation. CLI version 0.1.0 and help succeeded. Clean isolated production-only `npm ci --omit=dev --ignore-scripts` installed 24 packages; compiled mixed Vue-to-TS analysis and resolution passed with compiler-sfc 3.5.46 and TypeScript 5.9.3. Trusted schema assets were supplied with the compiled package. `git diff --check` and separate untracked analyzer/test whitespace checks passed; Git reported CRLF normalization warnings only.

Approved raw SHA-256: package `37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc`; lock `b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de` (also verified after isolated install). Changes relative to the reviewed C dependency gate: `src/analyzers/index.ts` (mixed intake and resolver integration), `src/analyzers/typescript.ts` (optional kind, translated offsets, block qualification and deferred output), new `src/analyzers/vue.ts`, new `tests/ip09-c.test.cjs`, new `tests/ip09-c-regressions.test.cjs`, this matrix, `docs/structural-analyzers.md`, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md` and `CHANGELOG.md`; approved package and lock adopted exactly. Other uncommitted B and historical work was preserved.

Production/test raw hashes: `src/analyzers/index.ts` b24c1a0cfc7a5a69e0e4b9850479fb96dd7f34201a5dbe930fb545cfe16c5c39; `src/analyzers/typescript.ts` `3bbb1ab63f9b62afbd393462201cbcdb193a99c79fba7533262810ab17b355df`; `src/analyzers/vue.ts` 3d8d25802ad7ebd07d1cbcda0c4057578ae6988ec72365eb1352ce020107d9fa; `tests/ip09-c.test.cjs` 3e05e4c0df8df3670e0d2697dcdccb45b7bad4832a0629b16684a52800bb548a; `tests/ip09-c-regressions.test.cjs` 54d681bb361f78c0e77607749b1301de8cd576aa1151c749fc8eb5888014512e.

Limitations: Vue destinations are explicitly unsupported, including selected alias expansions. No extensionless Vue inference, template compilation, macro evaluation, runtime behavior, rendered component relation or test recognition is claimed. Empty evidence remains unverified. Parser-internal work is outside Harness logical budgets; CI and unsupported platform capability checks remain for independent review.

# IP-09-D coverage and review gate

**IP-09-D: PENDING INDEPENDENT IMPLEMENTATION REVIEW.** IP-09-C implementation approval and its earlier dependency approval are separate. A/B/C remain approved for their reviewed scopes. This is not integrated IP-09 acceptance. The architecture v3.0 document was not found in the checkout; the schema and fixture are not a substitute for that document.

## Requirement-to-test mapping

`tests/ip09-d.test.cjs` uses real inventories and public APIs. Its positive binding cases cover node:test default and named test/it, vitest named test/it, aliases, sync/async inline callbacks, JS/TS and separate Vue script blocks, full hash, BOM/CRLF/supplementary UTF-16 offsets, and canonical #/% encoding. Existing A/C APIs are checked to retain their prior output. Negative cases cover globals, file names, type-only and namespace/require/wrong-module imports, wrappers and nested calls, invalid title grammar and length, modifiers, optional/property calls, arity/non-inline callbacks, duplicate titles, declaration/parameter/assignment/destructuring conflicts, malformed second Vue block and descriptor cache cleanup. Rejected titles are not exposed. The additional conservative policy treats any use of an imported binding other than its import or direct/property call as an ambiguity, including nested scopes; it trades recall for avoiding guesses.

Genuine handle, forged copy, input and public-output mutation, hostile options/semantic/coverage accessors, root/parent/leaf replacement at open, no parser entry or replacement reads, handle closure, target execution/network/child-process/write prohibitions, no implicit config read and explicit config-only read are exercised. Vue SFC and inline block parser call counts show one parse per admitted unit, with no second source parse. Existing A/B/C security, resolver, schema and cache regressions remain unchanged. Trusted lazy schema reads are distinct from target I/O; the source association supplied by the caller is not authenticated provenance.

The mixed integrated fixture uses JS/TS imports, observed alias config, Vue scripts and unsupported Vue targets, recognized/ambiguous tests, C#, an unavailable source and excluded protected path. It builds a privately owned NodeIndex, validates and merges structural and caller-supplied semantic graphs, traverses, checks empty evidence as unverified, verifies caller-supplied supporting and refuting evidence, checks database integrity, modifies/rescans, rejects stale observations and preserves the old graph and accepted baseline. Coverage tests include absent baseline, compatible exact hashes including independently reviewed unsupported C#, changed hashes, scope/project/branch mismatch, null branch, incomplete discovery denominator and empty denominator. Candidates remain separate and do not supply accepted review levels.

## Measured boundaries and inherited controls

- 500 mixed selected files admitted; 501 rejected before source opens. Mixed 16,777,216 raw bytes admitted; one additional byte rejected before opens. A/C per-file 1 MiB, directory 250,000/250,001, and SFC descriptor/UTF-16 accounting regressions remain unchanged.
- D's additionally charged binding prepass and extraction together admit exactly 250,000 AST units and reject the next fixture; depth 128 admitted and 129 rejected. A/C also test cross-language AST, raw, directory and descriptor ceilings.
- The tested combined graph admits 907 SYM/TEST declarations plus one IMPORTS edge, and rejects one additional declaration under existing graph persistence limits. This is a fixture-specific earlier limit, not a universal graph-edge ceiling. The 1,000 combined observation cap remains in force.
- Test candidate facts and relevant binding facts have 1,000 pending limits, shared across concurrently prepared Vue blocks. Isolated call-fact 1,000/1,001 and real binding 1,000/1,001 tests pass; failed second blocks release pending facts. Repeated binding/call names and accepted titles are charged to a cumulative 1 MiB logical fact-byte budget; a 1,047,999-byte fixture is admitted and the next tested longer aggregate is rejected. Each binding name is limited to 4,096 UTF-8 bytes. The existing diagnostic cap admits 1,000 including import/test diagnostics and rejects 1,001.
- Complete D result JSON at 1,048,576 UTF-8 bytes is admitted; the next byte is rejected. Vue cache is empty after successful and failed parsing, including D fact-limit failures. The library's own CPU, stack and heap work is not bounded by Harness counters.

## Verification

Windows, Node 24.16.0/npm 11.13.0, TypeScript 5.9.3 and compiler-sfc 3.5.46. Typecheck and build passed. Dedicated A/B/C/D: 201 tests, 195 passed, six Windows capability skips, zero failures. Full suite: 493 tests, 464 passed, 29 platform capability skips, zero failures. Skips are reported by the tests for unavailable POSIX permissions/FIFO/raw filenames, case behavior and symlink capabilities. CLI version 0.1.0 and help succeeded. Isolated Node24 `npm ci --omit=dev --ignore-scripts` with exact lock installed 24 runtime packages; a real Vue/TS D recognition, resolution, graph and absent-baseline coverage smoke passed without executing the callback. The compiled package copy included trusted schemas. The package and lock in the isolated copy retained their approved hashes.

Approved package SHA-256 `37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc`; lock `b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de`. All fifteen C-review manifest hashes and the accepted parent were verified before D changes; all prior tests and review artifacts were preserved.

## D changed-path manifest (raw SHA-256)

```text
3a034e61aa7d4e75dd640df3562e9a702fa177b2c66de3793ab5b09428a2b58b  src/analyzers/index.ts
b63e0e588325e5d87e7bece2a228181882a57ddbdb10d3a8c1f488a04074a85f  src/analyzers/typescript.ts
d17b30214d6c24d528e56851142b0ebf7bf18bb5c001c1f930c65ad3cf74fad6  src/analyzers/vue.ts
5cc933e170c0cf9f1f6cc1c9c2bd16f66e44a5c9625cb3919041c5da44ee38fb  src/analyzers/test-recognition.ts
3432c448d93e9ed16e5d7f0a1d4c68c6f19584312396bba222a38943f624301b  tests/ip09-d.test.cjs
fec47b5a98872751b0166d7b20df26b0ebc2319b1c9f9adf5b8ccbd94eea3912  CHANGELOG.md
2c6ebfdd80cd54ad7a63e08400a505102cc695adc4d44065d7fe4a71dff4ae00  docs/DEVELOPMENT-STATE.md
f3f2e2fbc69168b74da97ed9c9ecac2a39e713ffd7f02744bd04604cb3f2425f  docs/IMPLEMENTATION-PLAN.md
6c67b89532ba4bdcdc011f6aa0d3ebfac1e3b93e3ce841db7da0bda4771a8e54  docs/structural-analyzers.md
```

This coverage document is also new; its hash is reported separately to avoid a self-referential hash. `git diff --check` and untracked source/test whitespace checks are reported with final verification. No package or lock modification, target framework installation, project execution, new graph relation, accepted snapshot creation, coverage promotion, IP-10, commit or push is part of D. Exact-checkpoint cross-platform Node24 CI and integrated IP-09/developer acceptance remain separate gates.

## IP-09-D-R01 corrective review gate

Independent D review requested changes for D-F01; D is not approved. The R01 correction records at most one fixed-size `ambiguous_test_binding` location per already admitted relevant binding even when no direct call fact exists. For obvious parenthesized, non-null, asserted, satisfies and comma wrappers, a charged parent walk of at most eight steps prefers the original call position; otherwise the relevant identifier position is used. It neither recognizes wrapped calls nor follows aliases. Each newly admitted location charges eight fact bytes, and each parent step charges the shared AST budget. Conflicting direct calls remain suppressed. This conservative policy may report a binding gap for an otherwise harmless use; unused imports and unrelated calls remain unaffected. The 1,000 binding/call/diagnostic caps and all prior resource and coverage policies remain unchanged.

`tests/ip09-d-r01.test.cjs` covers all five review reproductions, direct/unused/unassociated/dependency-only positives, mixed and modifier cases, Vue normal/setup original UTF-16 offsets, block isolation and failure atomicity, cache cleanup, accepted-baseline and mutation controls, repeated references, and a cross-block diagnostic boundary. A fixture with 20,000 conflicting references uses 80,012 charged AST units, one gap and nine fact bytes; 2,000 wrapped calls use 18,013 units, one gap and nine fact bytes. The real mixed Vue fixture admits 1,000 diagnostics and rejects 1,001. No raw rejected title, target execution, new dependency or accepted-review promotion is introduced. D-F01 is corrected pending independent corrective review; it is not independently closed.
Duplicate imported local bindings are also reported as a binding gap even when unused; one valid unused import is not a gap. Per-binding gap locations share the existing 1,000 pending-binding admission and diagnostic budgets across both Vue blocks.

R01 final verification on Windows, Node 24.16.0/npm 11.13.0: typecheck and build passed; dedicated A/B/C/D/R01 suites 211 total, 205 passed, six platform capability skips, zero failures; full suite 503 total, 474 passed, 29 platform capability skips, zero failures. CLI version 0.1.0 and help succeeded. An isolated Node24 production-only `npm ci --omit=dev --ignore-scripts` with exact lock and shipped schemas installed 24 runtime packages; the final mixed Vue/TS R01 graph/coverage smoke passed without target execution. Exact package and lock hashes remain `37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc` and `b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de`. All twelve reviewed hashes matched before edits. The existing D compact-output boundary and all 493 prior tests remain unchanged.

R01 changed-path raw SHA-256 (this coverage file's hash is reported separately):

```text
c436eeb54524e24e63189c6891e5eb56829c9145aba908e61a403d9dd0d1c786  src/analyzers/test-recognition.ts
da9df386f5bb7f035e1e81a934177f027ae3d423128d3ea0f9b8cd3b0462f07d  tests/ip09-d-r01.test.cjs
0c2d9fa0e6bc63e742e5239eda8c6809bf5e358a19c5a65a3c77e5115defb98c  docs/structural-analyzers.md
91538482e8aecaca743f827b9c3964e05a520866efd06dda79b3c258d4923c02  docs/DEVELOPMENT-STATE.md
2642776132418812e59be59fa1305c9128b4c156093bb5cfa5d69aae655b4d5d  docs/IMPLEMENTATION-PLAN.md
7cbcbc6587958cfa6ef8219591de3ded9acdc4fd350360bfd66cc79d425f2ac3  CHANGELOG.md
```

The preceding D manifest is retained as historical review evidence. The supplied R01 prompt and preliminary review are also preserved. No integrated acceptance, IP-10, commit or push is implied.

## IP-09-D-R02 property and element escapes

Independent R01 review confirmed the original D-F01 cases but identified D-F02; D-F01/D-F02 are corrected pending independent corrective review, not closed. A property/element receiver is exempt from a conflict only when a contiguous member chain leads directly to the callee of an actual call fact encountered by the existing preorder walk. The receiver check examines at most 128 parents, charging each examined step to the shared AST budget. No new retained association map, unbounded scan, alias dataflow or expanded recognition grammar is used. Detached, assigned, passed or wrapped chains use the existing one-location-per-binding `ambiguous_test_binding` summary; the existing eight-step charged location walk now includes property/element receivers and prefers an obvious wrapped call position. Unrelated receivers are unaffected. A harmless escaped imported binding may therefore conservatively prevent a candidate.

`tests/ip09-d-r02.test.cjs` covers all five review reproductions, direct modifiers and chained/optional controls, independent bindings and unrelated members, nested/argument escapes, Vue normal/setup Unicode offsets and full hashes, failed-second-block atomicity, cache cleanup, accepted-baseline mutation/freshness, repeated escapes and shared AST/diagnostic limits. Before correction the four detached/wrapped fixtures had zero gaps and a structural candidate; the mixed fixture had one TEST and a structural candidate. After correction all have a fixed gap and no candidate; the mixed fixture's affected TEST is suppressed. A direct `t.only(...)` retains `unsupported_test_call` at the same position; its charged AST work changes from 21 to 23 units, with fact bytes unchanged at 7. Detached examples changed 27 to 31 units, wrapped examples 22 to 27, and the mixed example 35 to 39. No prior numeric test was adjusted.

Repeated 10,000 detached references consume 80,013 charged AST units, nine fact bytes and one gap; 2,000 wrapped calls consume 26,014 units, nine fact bytes and one gap. A 31,248-reference fixture is admitted at 249,997 AST units and the next reference is rejected by the existing 250,000 ceiling. The shared Vue diagnostic fixture admits 1,000 and rejects 1,001; parser cache cleanup is verified. These are logical counters, not process CPU/heap guarantees. Existing accepted-baseline coverage remains independent. No target execution, new dependency or accepted review promotion is introduced.

R02 final verification on Windows, Node 24.16.0/npm 11.13.0: typecheck and build passed; dedicated A/B/C/D/R01/R02 suites 220 total, 214 passed, six platform capability skips, zero failures; full suite 512 total, 483 passed, 29 platform capability skips, zero failures. CLI version 0.1.0 and help succeeded. An isolated Node24 runtime-only `npm ci --omit=dev --ignore-scripts` with exact lock and shipped schemas installed 24 packages; the final mixed Vue/TS graph/coverage smoke passed without target execution. Exact package and lock hashes remain `37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc` and `b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de`. All thirteen reviewed hashes matched before edits. The existing D and R01 numeric assertions and all 503 prior tests remain unchanged.

R02 changed-path raw SHA-256 (this coverage file's hash is reported separately):

```text
4b15091afd9ca06056c82917332904a76802d75c5b45d978ca503920e95b08e9  src/analyzers/test-recognition.ts
bc6e2d2100f8de124159948449e6d5533b5020ddf680915c0bd1de34f572d0e2  tests/ip09-d-r02.test.cjs
577abeb2ef548d996208f6bc13c82c56ba9222be29665674d70467794467aff7  docs/structural-analyzers.md
b89f7fd9e801a7f28042f10d9cffb8c4ae5c2f5a662fbe6a27a08a4f5714c9af  docs/DEVELOPMENT-STATE.md
6c01d240a11abd279f73181d597c56f5d937b1f8969c7b9f2de836b99c1dd573  docs/IMPLEMENTATION-PLAN.md
9e43a92e8f3c4bf3aaaddc4bb00afff9ac073aa8fa0e74cca1f7ed638fe92a05  CHANGELOG.md
```

The preceding D and R01 manifests remain historical review evidence. The supplied R02 prompt and R01 review are also preserved. No integrated acceptance, IP-10, commit or push is implied.

## Independent D corrective approval

The independent R02 review approved IP-09-D including R01/R02 for the reviewed scope and closed D-F01 and D-F02 for their reproduced defects. Earlier pending and changes-requested entries remain historical. IP-09 integrated review is pending; final acceptance, developer checkpoint and exact-SHA cross-platform Node24 CI are separate gates.

# IP-09-C — Independent implementation review

**Disposition: APPROVED for the reviewed C subdivision.** Dependency approval remains separate. No acceptance-blocking new finding was established in this review. A/B approvals and closed findings remain in force for their reviewed scope. This is not integrated IP-09 acceptance or proof of exhaustive parser correctness, security or runtime behavior.

## Archive and baseline

- Archive: `codex agent harness(20261202-114511).zip`; SHA-256 `72707ddb714ea0c277b00de7932c5510165ad12aece26a2ad66ab73a59900cab`; 2,643 entries; ZIP CRC check returned no corrupt entry.
- Archived Git HEAD points to main, whose archived ref is `4a131677fab469e122f812a42ee1c37a1c790ca1`. No live Git/remote verification or commit was performed.
- Compared actual archive bytes against `codex agent harness(20261202-111051).zip`, the prior dependency-review archive. Excluding .git, dist, node_modules: 15 changed/added files. Existing code changes are limited to analyzer index and TypeScript projection, plus new Vue adapter. Both actual package files are the exact approved candidates. All 413 prior test files/assertions are byte-identical; two new test files contribute 38 tests. No schema or CI changes.
- Seven unchanged B-R02 manifest entries matched directly: config.ts, work-budget.ts, three B test files and two B test helpers. The three other entries (index.ts, package.json, package-lock.json) have the authorized C changes. Verified all five C production/test hashes in coverage record and both approved candidate hashes. IP-09.md, IP-09-C.md, IP-09-C-IMPLEMENTATION.md and the supplied C dependency review are byte-identical to their independent copies. All eight prior proposal artifacts have unchanged raw hashes. Implementation audit JSON is present and reports zero known vulnerabilities; it is retained evidence, not a new independent advisory query.
- Fifteen changed/added paths: CHANGELOG.md; docs/DEVELOPMENT-STATE.md; docs/IMPLEMENTATION-PLAN.md; docs/IP-09-C-COVERAGE.md; docs/prompts/IP-09-C-IMPLEMENTATION.md; docs/reviews/IP-09-C-DEPENDENCY-REVIEW.md; docs/reviews/ip-09-c-candidate/implementation-npm-audit.json; docs/structural-analyzers.md; package.json; package-lock.json; src/analyzers/index.ts; src/analyzers/typescript.ts; src/analyzers/vue.ts; tests/ip09-c-regressions.test.cjs; tests/ip09-c.test.cjs.

## Executed independent verification

Extracted archive into disposable directory excluding .git. Ran as unprivileged user nobody, Linux, Node 22.16.0/npm 10.9.2, bundled compiler-sfc 3.5.46 and TypeScript 5.9.3. Typecheck and build succeeded, npm test rebuilt and ran 451 tests: **451 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo**; test-run duration 35355.571254 ms. CLI version 0.1.0 and help succeeded. Checked trailing whitespace in all six analyzer TS files and both new C tests; none. All 159 dedicated A/B/C tests included in full run passed. Node22 experimental glob warning observed.

Codex's separate Windows Node24 report: 451 total, 422 passed, 29 platform capability skips, no failures; dedicated A/B/C 159 total, 153 passed, six skips; isolated runtime-only install and mixed smoke, whitespace and git diff --check reported successful. This review used archived node_modules and did not independently repeat npm ci, registry audit, tarball integrity verification, production-only installation, Windows/macOS or Node24 CI, or live Git diff --check. Cross-platform exact-checkpoint clean Node24 verification remains mandatory at integrated IP-09 gate.

## Source and regression assessment

- `analyzeStructuralSources` shares existing validated inventory, root/parent/leaf identity checks, bounded secure reads, full byte-count and hash verification, fatal UTF-8 decode with BOM preservation and exact private context. A-only API delegates with mixed=false and keeps Vue unsupported. No additional target discovery, project config execution, external script loading or writes introduced. Existing A/B tests and C deterministic root/parent/leaf swap, stale and unavailable source, forbidden I/O and config-only resolver tests passed.
- Pinned Vue adapter uses actual parse API, synthetic filename, sourceMap:false, pad:false, ignoreEmpty:false; descriptor errors suppress the entire file. External src including bare and empty attrs, invalid/unsupported lang and invalid script ranges are rejected before syntax projection. Verify safe integer bounds, original substring equality and nonoverlap. Explicit kind override and original UTF-16 offsets; symbol identity uses existing canonical makeIdentity with script./setup. prefix and actual .vue parent/full file hash. Template-only is explicit no-script; template/style/custom/macro semantics unsupported. No compile API or synthetic FILE nodes. Both blocks parsed before deferred success identity projection; failed second block suppresses first block output. Ambiguity within block uses existing A behavior.
- Inspected installed Vue parse$1: parse cache is populated with descriptors including source. Adapter is synchronous, clears the cache before parse and in finally around parse/projection. All cache success, descriptor failure, unsupported, injected parser and projection failure, range and resource regressions passed. Harness private context retains only bounded observation/occurrence metadata, not AST/SFC descriptor or full raw source. No claim about total library-internal memory, parser CPU, stack, unrelated caches, or OS sandbox guarantees.
- Shared counters enforce 500 selected attempts, 1 MiB/file, 16 MiB aggregate bytes, 250000 directory/AST units, depth 128, observations 1000, occurrences 2000, diagnostics 1000, compact JSON 1 MiB. SFC counters: at most two descriptor script blocks/file, 1000 aggregate blocks, 1000 descriptor/error units and 16 Mi UTF-16 units. Existing graph/identity/persistence limits are conjunctive; no split admission. All existing numeric A/B regressions and mixed C boundary tests passed, including 500/501 attempts, 16 MiB aggregate/+1, 250000/250001 directory and AST, 128/129 depth, 1000/1001 diagnostics/descriptor work, 1 MiB compact result, 908/909 declaration edges in the tested fixture, and isolated checks for nominal limits constrained by earlier limits. These are passing bounded-work fixtures, not a universal graph edge limit or process-memory guarantee.
- B uses genuine mixed context and previous bounded virtual host. Explicit .vue specifiers and selected alias expansions ending in .vue are unsupported in mixed mode. No custom Vue resolver, extensionless Vue inference or synthetic shims; TS/JS destinations retain approved B Node10/Bundler behavior and safety policy. All existing B/R01/R02 tests passed unchanged. C integrated real graph test exercises NodeIndex, validation, semantic merge, traversal, empty evidence unverified, unchanged DB integrity and stale context rejection. No test recognition, coverage promotion or persistence introduced.

## Additional independent real-project probe

Created a fresh eight-file fixture under nobody: six Vue files, b.ts and c.js. `a.vue` contained BOM, supplementary Unicode in template, CRLF, a normal TS namespace Outer with café and import of b, and setup with café/import of c. Two other SFCs contained a valid first block and invalid second block, and external src + setup respectively; remaining SFCs were template-only, explicit .vue import and duplicate imports across blocks. Independently wrapped actual Vue parse to assert empty cache before each call and measure cache size. Restored instrumentation in finally. Observed six parser calls, peak cache size one, final zero. Exact full raw hash attached to `SYM:a.vue#script.Outer.caf%C3%A9` and `SYM:a.vue#setup.caf%C3%A9`. Import positions 87 and 125 match original text. Two error files publish no symbol or import. TS-to-Vue and Vue-to-Vue return unsupported_vue_target, Vue-to-TS/JS resolved; duplicate imports two occurrences and one conceptual edge; total three IMPORTS edges. A-only mode leaves all six Vue files unsupported. No changes to original archive/project.

## Reviewed manifest for D baseline (raw SHA-256)

```text
b24c1a0cfc7a5a69e0e4b9850479fb96dd7f34201a5dbe930fb545cfe16c5c39  src/analyzers/index.ts
3bbb1ab63f9b62afbd393462201cbcdb193a99c79fba7533262810ab17b355df  src/analyzers/typescript.ts
3d8d25802ad7ebd07d1cbcda0c4057578ae6988ec72365eb1352ce020107d9fa  src/analyzers/vue.ts
c699c74e0dcae459bcb811f70839165b518b62e2b2dde399430be22e0bdfb681  src/analyzers/types.ts
f9a1d510d797c3fa8b4b9d4d7ed3dbf086fe4b9f597a34a3e9c3153445c25ee2  src/analyzers/config.ts
16aab9588ae67dfb271402577daa17315b214ce283bfb9477cf022c731b3c87e  src/analyzers/work-budget.ts
3e05e4c0df8df3670e0d2697dcdccb45b7bad4832a0629b16684a52800bb548a  tests/ip09-c.test.cjs
54d681bb361f78c0e77607749b1301de8cd576aa1151c749fc8eb5888014512e  tests/ip09-c-regressions.test.cjs
2984a2952c9a77fa17cdb58db381b18fd60909aa89ffd3341f657faffd3fb7c7  tests/ip09-b.test.cjs
14c567cb839852c4f16e46e3ae9977b9c7d4151fcbab60fb7672f13bb11949ef  tests/ip09-b-r01.test.cjs
24cf8c83e7c7cb1d4bc573ca5e269546d74f75aec8fb87038cd2a7de13b81fd5  tests/ip09-b-r02.test.cjs
05dcbef77eb9d2a7679d9f4045ca265b7f2cbdc5ddcce0422993fb83939bc249  tests/helpers/ip09-b-host-probe.cjs
f2b36fdfbfc6940b689a51ec656458e43d0f32bc5baf1ee4bc6c6d7ef84fbb25  tests/helpers/ip09-b-r02-probe.cjs
37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  package.json
b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  package-lock.json
```

## Authorization

IP-09-C implementation approved for this reviewed scope. Record approval and retain historical reviews; D may begin only under IP-09-D.md and master IP-09.md. Preserve 451 tests and exact dependency lock. No commit/push or IP-10. Integrated independent review, developer-owned checkpoint, exact SHA cross-platform Node24 CI and explicit developer acceptance remain required.

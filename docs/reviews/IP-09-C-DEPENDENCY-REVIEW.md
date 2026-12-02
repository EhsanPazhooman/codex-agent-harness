# IP-09-C — Independent dependency proposal review

**Disposition: APPROVED — exact dependency and candidate lock only. C implementation authorized under the accompanying implementation prompt. C itself is not approved.**

## Actual review basis

Archive: `codex agent harness(20261202-111051).zip`
SHA-256: `d2031d5a02ebd3275bb5df3f728b3200047bdcdd701dd1fc551aa70e22f42798`
Python zipfile CRC check: no corrupt member. 2,034 archive entries.
Archived Git HEAD points to refs/heads/main, whose value is `4a131677fab469e122f812a42ee1c37a1c790ca1`; not a live checkout verification.

Read the archived IP-09-C prompt, IP-09 master section 10, dependency proposal, all candidate evidence, B-R02 manifest and relevant TS parser/identity contracts. All eight reported raw hashes and all ten B-R02 raw hashes matched. The C prompt is byte-identical to the separately supplied prompt. Compared files directly by raw SHA-256 to archives 20261202-110146 and 20261202-103607, excluding .git, dist, node_modules and directory entries. Six new documentation/evidence files relative to the former; sixteen documentation/evidence additions or changes relative to the latter. No production, test, schema, CI, package or other baseline file changes. No need to rerun baseline 413 tests for this documentation-only proposal. Prior B approval remains in effect; no new test execution claimed.

## Exact approved candidate artifacts

- `118440f82fbca798fdfe6a17b19a97bb15dcf40422444e38c8d6283ffe2be2a4`  `docs/IP-09-C-DEPENDENCY-PROPOSAL.md`
- `37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc`  `docs/reviews/ip-09-c-candidate/candidate-package.json`
- `b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de`  `docs/reviews/ip-09-c-candidate/candidate-package-lock.json`
- `93eb553e3cd4b1ab44556f644b443c40a0ad49df80a90defc7c51722a0d22d66`  `docs/reviews/ip-09-c-candidate/npm-audit.json`
- `26d95dca1b56fefa4b01c4da5135218b4a0280f9ef78939b7c4094ad123d6b9d`  `docs/reviews/ip-09-c-candidate/package-evidence.md`
- `b8b0033cd2aa1d708ca91ad75b01565d228cc365464fb205850a0b0f100df9aa`  `docs/reviews/ip-09-c-candidate/registry-metadata.json`
- `e326b67c2e1201f6af6920c4cd5383b4ee5043c70c33cb32adba11a3ac4982f3`  `docs/reviews/ip-09-c-candidate/sfc-probe-output.txt`
- `74637b215e7ce4df5f400ebbd17dc0e546eaf1b6997d1bceb9af02d87cd6631c`  `docs/reviews/ip-09-c-candidate/sfc-probe.cjs`

Candidate package.json is the original package metadata plus exact runtime @vue/compiler-sfc 3.5.46. No other metadata change (JSON key ordering immaterial). Lockfile version 3: 9 -> 26 non-root resolved entries; all nine existing entries byte-equivalent as parsed JSON objects; root differs only by added direct dependency. 7 -> 24 production non-root entries, 1 direct + 16 transitive additions. Existing TypeScript 5.9.3 retained. Candidate artifacts must be copied exactly; no unrelated resolution or upgrades authorized.

## Package evidence

All 17 new installed-package evidence sections match the candidate lock entry path, version, declared license, registry URL, SHA-512 integrity and dependency map. All 17 include a LICENSE text; 14 MIT, one BSD-2-Clause, one BSD-3-Clause, one ISC. Recorded scripts contain no preinstall/install/postinstall among additions; lock has no new install-script flags. No new peer/optional lock entries. These are checks of retained evidence, not direct examination of installed tarballs or cryptographic publisher attestations. Preserve applicable notices for distribution.

- `@babel/helper-string-parser` 7.29.15 — MIT
- `@babel/helper-validator-identifier` 7.29.7 — MIT
- `@babel/parser` 7.29.15 — MIT
- `@babel/types` 7.29.15 — MIT
- `@jridgewell/sourcemap-codec` 1.6.0 — MIT
- `@vue/compiler-core` 3.5.46 — MIT
- `@vue/compiler-dom` 3.5.46 — MIT
- `@vue/compiler-sfc` 3.5.46 — MIT
- `@vue/compiler-ssr` 3.5.46 — MIT
- `@vue/shared` 3.5.46 — MIT
- `entities` 7.0.1 — BSD-2-Clause
- `estree-walker` 2.0.2 — MIT
- `magic-string` 0.30.21 — MIT
- `nanoid` 3.3.20 — MIT
- `picocolors` 1.1.1 — ISC
- `postcss` 8.5.34 — MIT
- `source-map-js` 1.3.0 — BSD-3-Clause

Saved registry metadata matches direct lock version, dependency map, integrity and tarball. Publication date 2026-11-20T08:20:06.642Z; official Vue changelog corroborates release date: https://github.com/vuejs/core/blob/main/CHANGELOG.md . Registry web endpoint could not be retrieved directly in this review; retained metadata is the basis for the npm metadata check.

## Advisory and compatibility evidence

Saved npm-audit.json is valid JSON, auditReportVersion 2, no vulnerability entries and all severity totals zero. Counts are consistent with candidate graph (25 prod including root, 2 dev, 26 total excluding root); not cryptographic proof that a particular lock was queried. Codex reports npm ci --omit=dev --ignore-scripts on isolated Node24.16.0/npm11.13.0 with 24 installed packages and no warnings, followed by audit. The saved probe output contains all ten synthetic cases plus offset translation and CommonJS success with TypeScript 5.9.3. Inspected probe: real parse API, sourceMap:false, no compile/evaluation, raw-range equality assertions, duplicate/malformed error assertions, offset assertion. Other descriptor results recorded as output. Independently checked synthetic UTF-16 substring arithmetic in Python: [51,73) is original script content and [59,63) is café. This is not a fresh parser execution.

Checked official advisories during this review: GHSA-4vq7-jqv7-j374 identifies @vue/shared 3.5.46 as patched for the affected stable range; candidate includes it. GHSA-g2v6-rqmx-r4w6 applies to @vue/server-renderer, absent in candidate lock; compiler-ssr is different. Sources:
- https://github.com/vuejs/core/security/advisories/GHSA-4vq7-jqv7-j374
- https://github.com/vuejs/core/security/advisories/GHSA-g2v6-rqmx-r4w6

Approval uses the retained Node24 install/probe/audit evidence plus independent artifact consistency and scope checks. No independent install, audit query, tarball integrity check or Vue runtime execution in this turn. Archive has no installed compiler-sfc. Local environment Node22.16.0/npm10.9.2, registry hostname lookup returned no result and local npm cache has no compiler-sfc entry. No assertion of fresh registry-wide advisory clearance, absence of unknown vulnerabilities or OS-level isolation. Full clean Node24 cross-platform CI remains required at integrated IP-09 checkpoint.

## Integration design approved with explicit implementation controls

- One mixed-language API sharing secure intake and exact genuine A/B private context. Preserve existing A-only API and behavior. No synthetic FILE identity, persisted schema or relation changes.
- Use original decoded text and full raw SHA-256, validate descriptor range and content and translate UTF-16 positions. Distinct fixed script and setup symbol prefixes within current canonical identity grammar (e.g. script.User and setup.User); ambiguity in a block remains unresolved, not made unique by arbitrary offsets. Prior proposal's reference to position disambiguation must not change accepted A behavior.
- Whole-SFC failure for any detected descriptor/unsupported script/range/parse failure, no partial success artifacts. Template-only is an explicit no-script outcome; report unsupported template/style/macro semantics. Validate src/lang attribute presence including empty/bare cases. Test exact ignoreEmpty behavior and duplicate empty blocks before finalizing parser options.
- Preserve proposal's fixed unsupported Vue-target policy, including literal or selected alias-expanded .vue destinations. No custom Vue resolution or declaration shim in C. JS/TS targets use real B resolution; no unsafe fallback. Document component-to-component gap explicitly.
- Keep shared existing A/B and graph limits, plus proposed SFC 2 script blocks/file, 1000 total script blocks, 1000 descriptor/error work items and 16 Mi UTF-16 code units total original SFC input (charge before parse/projection). All ceilings conjunctive, do not reset per block. Early output/identity accounting and no discarded-success amplification.
- Additional implementation check: Vue's published source coverage shows a module-level parseCache retaining descriptors (including source), and an exported parseCache API. These published source pages are not proof of the exact installed 3.5.46 binary behavior. Verify the pinned installed CommonJS API and cache behavior with synthetic probes before wiring production. Ensure no Harness-owned or dependency parse-cache retention of raw target SFC/AST after the controlled parsing operation; clear the cache before/after parse in a synchronous try/finally if supported, verify success, malformed, exception and limit paths. No patch to dependency or global monkey-patching in production. If not feasible, stop and request a narrow design decision. Source: https://coverage.vuejs.org/compiler-sfc/src/parse.ts and https://coverage.vuejs.org/compiler-sfc/src/index.ts . No total library-internal memory/CPU/stack guarantee.
- Preserve all 413 tests, add mixed-language, boundary, mutation, cache, real graph, historical isolation and zero target I/O/execute/write regressions. Final clean runtime-only Node24 smoke with exact lock. Separate implementation review before D.

## Authorization

IP-09-A and B approved for previously reviewed scopes. IP-09-C exact dependency proposal APPROVED. Production C authorized only under IP-09-C.md, this review and IP-09-C-IMPLEMENTATION.md. No version changes beyond the exact candidate. No D, IP-10, commit or push. No original project files were modified by this review.

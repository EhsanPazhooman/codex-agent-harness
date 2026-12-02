# IP-09-D — Independent implementation review

**Disposition: CHANGES REQUESTED — narrow IP-09-D-R01.** D is not approved. A, B including R01/R02, C and the exact Vue dependency remain approved for their previously reviewed scopes. IP-09 is not accepted. The developer retains all commit/push responsibility.

## 1. Reviewed artifacts and verification

- Archive: `codex agent harness(20261202-125955).zip`; SHA-256 `41b824dacd87fd007f3d8c2b5bf46d1866da6f4f362aeedebe678ca40f839bd7`; 2649 ZIP entries, `ZipFile.testzip()` returned None. Extracted to a temporary directory after checking member paths and link modes, excluding `.git`.
- Archived HEAD points to `refs/heads/main`, whose contents are `4a131677fab469e122f812a42ee1c37a1c790ca1`. This is archived metadata, not a live Git checkout verification.
- Compared actual archive bytes with C archive `codex agent harness(20261202-114511).zip`. All 15 C-review manifest hashes match that prior archive; 12 remain unchanged in D, three authorized analyzer source files changed. Exactly 12 paths differ excluding `.git`, `dist`, `node_modules`: four analyzer sources, one new test file, CHANGELOG, DEVELOPMENT-STATE, IMPLEMENTATION-PLAN, structural-analyzers, D coverage, D prompt and C review. All previous tests, schemas, CI files and package metadata are byte-identical. The archived D prompt and C review match the supplied originals byte-for-byte.
- All nine D changed-file hashes in the coverage document match; coverage document SHA-256 `aad02ce8be3ef440729461f9f2afe9e8c7fdef44142a754fe51a8d46d2c75b0b`. No trailing whitespace in the four changed/new source files or new D test file.
- Actual independent execution in Linux x86_64, Node 22.16.0, npm 10.9.2, as unprivileged user nobody, using bundled dependencies. TypeScript 5.9.3 and compiler-sfc 3.5.46. `npm run typecheck`, `npm run build`, `npm test` and CLI `--version` (0.1.0) and `--help` all exited zero. Full suite 493 total, 493 passed, 0 failed, 0 skipped, 0 cancelled, 0 todo; test runner duration 49190.39576 ms (excluding build). Includes 451 previous tests and 42 D tests. Windows Node24.16.0/npm11.13.0 464 pass/29 capability skips, isolated runtime-only install and smoke are Codex-reported results, not independently repeated.
- Read actual `IP-09-D.md`, D coverage, test-recognition, analyzer orchestration, TypeScript/Vue adapters and D tests. Existing suite passes its graph, coverage, ownership, race, cache, bounded work and mixed-language integration assertions. No claim that every possible syntax or filesystem race is covered.

## 2. D-F01 — Silent recognition gaps allow an incorrect structural review candidate

**Acceptance blocking, medium (contract/correctness).** No false TEST observation, test execution, actual accepted coverage promotion, requirement verification, source leak or unauthorized target access was demonstrated.

Contract: D prompt section 2 requires a fixed sanitized reason/location for unsupported forms associated with a recognized binding. Its conservative binding policy rejects uncertainty. Section 5 allows a structural candidate only when there are no structural/test-recognition gaps. Candidate suggestions must not silently hide gaps.

Cause: `src/analyzers/test-recognition.ts:28–57` records conflicts for identifiers used other than the allowed import/call shapes, but call-fact discovery at lines 46–48 unwraps only property and element access. Parenthesized/non-null/type-asserted/comma expressions containing an imported identifier are not recorded as calls. `finish` (59–70) only emits conflict diagnostics when iterating `calls`, so a conflict with no corresponding call fact disappears. Wrapper references can disappear for the same reason. `src/analyzers/index.ts:282–289` derives candidate eligibility from recorded diagnostic paths; the only remaining diagnostic in the failing standalone fixture is `resolution_not_attempted`, intentionally considered dependency-only. It offers `['structural']` incorrectly. This is a D-specific regression in the new profile, not a request to change A/B/C or implement full TypeScript binding resolution.

### Actual public-API reproduction

In the extracted built repository, use real temporary directories/files, `resolveProjectRoot`, `scanSourceInventory(root,{include:['**'],exclude:[]})`, and `analyzeProjectStructure(root,inventory)`. No target callback is executed. Example source:

```ts
import {test as t} from 'vitest'; (t)('title',()=>{});
```

Observed: no TEST, only `{path:'a.ts',kind:'import',position:0,reason:'resolution_not_attempted'}`, `test_work:{bindings:1,calls:0,fact_bytes:1}`, candidate `levels:['structural']`, `dependency_reason:'unresolved_imports'`. Expected: no TEST, sanitized test gap with original UTF-16 position, no structural/dependency candidate; keep import diagnostic and resolution outcome. Rejected title must not be exposed.

| Expression after same import | TEST count | test-specific diagnostic count | structural candidate |
|---|---:|---:|---|
| `t('valid',()=>{})` | 1 | 0 | yes (correct) |
| `(t)('title',()=>{})` | 0 | 0 | yes (incorrect) |
| `t!('title',()=>{})` | 0 | 0 | yes (incorrect) |
| `(t as any)('title',()=>{})` | 0 | 0 | yes (incorrect) |
| `(0,t)('title',()=>{})` | 0 | 0 | yes (incorrect) |
| `t?.('title',()=>{})` | 0 | 1 | no (correct) |
| `t.only('title',()=>{})` | 0 | 1 | no (correct) |
| `t.call(null,'title',()=>{})` | 0 | 1 | no (correct) |
| `const wrapper=t; wrapper('title',()=>{})` | 0 | 0 | yes (incorrect) |
| `t('valid',()=>{}); (t)('title',()=>{})` | 0 | 1 (ambiguous_test_binding for direct call) | no (correct conservative suppression, wrapped call not independently reported) |

A further real two-file control used source `import { test as t } from 'vitest';\n(t)('privateRejectedTitle', () => {});` in `a.ts` and the same content within `<script>...</script>` in `v.vue`. Observed: 2 bindings, 0 call facts, 2 logical fact bytes; 0 recognized tests; no test-specific diagnostic in either file. a.ts incorrectly structural candidate; v.vue already excluded because Vue non-script semantics unsupported. Original standalone call starts at UTF-16 offset 36. Vue wrapper adds 8 units. No rejected title in JSON; final Vue parseCache size 0. `calculateAnalyzedCoverage` with absent baseline gave structural numerator 0/2 and semantic numerator 0/2 (unavailable); with independent explicit exact-hash accepted structural review for both files, numerator 2/2 (complete). These are correct accepted-coverage controls and must stay unchanged, even after fixing candidate eligibility.

### Required correction

Preserve the narrow grammar (do NOT accept these wrapped calls as TEST declarations). Report bounded fixed reasons and original-file positions for known imported-binding unsupported call forms and otherwise unreported conflicting uses. A finite AST-kind association for syntactically obvious wrappers and/or a bounded deterministic binding-gap summary is acceptable, provided the reproductions report a test-specific gap, no TEST and no candidate promotion. No general dataflow analysis or wrapper resolution is required. Do not blanket-disable candidates in files with test imports, unbound ordinary functions, or any dependency-only diagnostic. Keep ordinary direct supported calls, modifiers, duplicate names, conflict suppression, Vue atomicity, old API semantics and all resource ceilings. Charge extra admitted facts before allocation, any extra AST work, and diagnostics to the existing shared limits. Preserve no raw rejected text, no target reads beyond authorized intake/config, no source execution, and cache cleanup. Add the public reproductions and positive controls in a focused corrective test file.

## 3. Review limitations and next gate

Review used archived dependencies and Node22, not clean install or Node24; no new registry audit, Windows/macOS run, or live Git diff/status check. Existing Codex evidence is distinct from independent execution. Additional source probes were disposable files in the extracted review copy; no original production source edited. This is a scoped review, not exhaustive compiler semantics or security assurance. The architecture document is unavailable in the checkout as previously reported; this finding is directly grounded in the supplied authoritative D prompt and actual source, so no architectural content was inferred. The decision to limit remediation to the demonstrated recognition-gap bug is deliberate. Do not proceed to integrated IP-09 review or IP-10 before D corrective review. Do not commit or push.

## 4. Reviewed manifest for R01 (raw SHA-256)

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
aad02ce8be3ef440729461f9f2afe9e8c7fdef44142a754fe51a8d46d2c75b0b  docs/IP-09-D-COVERAGE.md
37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  package.json
b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  package-lock.json
```

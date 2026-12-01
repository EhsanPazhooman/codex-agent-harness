# IP-07 — Integrated Independent Review

**Disposition: APPROVED for the reviewed integrated implementation; authorized for checkpoint preparation only.** Final IP-07 acceptance requires the exact developer-created checkpoint, successful cross-platform Node 24 CI, and explicit developer acceptance. IP-08 is not authorized.

## Reviewed scope and artifacts

- Archive: `codex agent harness(20261201-193143).zip`.
- SHA-256: `4b8f2027822297bd397ecff50eecc945af4fd26b50df3f69e41213d27ba1861d` (recomputed in this review).
- HEAD: `93848b655e81a5921df890a08a9f35124f2b5d59`, the accepted IP-06 parent (verified in the extracted tree).
- Target architecture: `Codex Agent Harness - Technical Architecture Document.docx`, section 7, Graph and Impact Analysis, plus the module-dependency and verification boundaries. Read the actual document in this review.
- Historical targeted approvals: IP-07-A including R01, IP-07-B including R01, IP-07-C, IP-07-D including R01. A-F01–A-F03, B-F01–B-F02 and D-F01 remain closed for their reviewed scope; TD-001 remains closed. The targeted D-R01 review is a separate supplied artifact, not part of the reviewed ZIP.

## Independent execution in this review

The ZIP entry paths and symlink modes were checked before extraction into a separate temporary directory. Linux Node.js 22.16.0/npm 10.9.2, bundled dependencies, unprivileged user `nobody` for compilation and tests.

- `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit`: passed.
- `node node_modules/typescript/bin/tsc -p tsconfig.json`: passed.
- `node dist/cli.js --version`: 0.1.0; `node dist/cli.js --help`: passed.
- `node --test tests/*.test.cjs` on original archive: 272 passed, 0 failed, 0 skipped, 0 cancelled (16,756.745 ms).
- Independent integrated regression: 1 passed, 0 failed, 0 skipped.
- `node --test tests/*.test.cjs` with that regression added to the temporary copy: 273 passed, 0 failed, 0 skipped, 0 cancelled (16,169.158 ms).
- `git diff --check` on tracked changes: passed, CRLF conversion warnings. This check is not a staged-diff check of the final checkpoint.

The earlier reported Windows result of 272 total/249 passed/23 skipped is historical Codex evidence, not a new independent Windows run. No new cross-platform run or clean dependency installation was performed.

## Architecture and baseline review

Inspected the graph modules, IP-05 evaluator, relation registry, Knowledge Index diff and CI workflow. Compared Graph architecture with the actual architecture document section 7. The reviewed implementation preserves separate persisted structural and semantic Graph contracts, uses a transient unified graph, resolves endpoints from validated supplied observations and knowledge, preserves exact conceptual edge identity and origins, computes verification at query time through IP-05, and performs iterative bounded forward/reverse/both traversal. No third persisted graph, external model invocation, graph database, graph persistence workflow or Context/Impact implementation was introduced.

The only modified tracked production file relative to HEAD is `src/knowledge/index.ts`, adding the already reviewed internal preflight hook and preserving the ordinary entry point. New graph code and tests are untracked at this working-tree gate. Tracked schema, dependency, CI workflow and prior test files are unchanged according to Git status/diff. The unchanged CI workflow specifies Ubuntu, Windows and macOS with Node 24, npm ci, typecheck, build, tests and CLI smoke checks. GitHub Actions runtime maintenance remains separate.

## Additional independent integrated regression

`tests/ip07-integrated.test.cjs` was authored in the extracted review copy only. It uses four actual valid Knowledge fixtures (Capability, Feature, Requirement, API), three real hashed source/test files, a symbol and test observation. Nine eligible nodes and ten conceptual edges span both validated graph origins. Explicit assertions verify:

- Shared conceptual edge deduplication, two distinct contradictory evidence items and exact contributing origins.
- Computed contradicted status and conflict warning, evidence-index alignment; VERIFIED_BY without evidence stays unverified.
- Expected deterministic forward BFS order, depths and parent choice; reverse and both-direction traversal; exact relation filters.
- Independent topology and verification limits and incomplete results; detached result mutation isolation.
- Edge-order permutation invariance, rejection of mixed exact contexts and mismatched graph-index construction, rejection of dangling references and forged graph handles.
- Actual source modification and rescan; rebuilt context reports stale evidence and original context retains contradicted status; requirement stays draft and knowledge records unchanged.
- Zero target-project reads/writes observed through the instrumented filesystem entry points during the pure operations; source contents unchanged in that phase.

This test is proposed for inclusion in the checkpoint (see separately supplied file). It is not present in the original ZIP; adding it changes the expected repository test count to 273. It was executed both separately and as part of the augmented full suite. No original repository was modified.

## Assessment and limitations

No acceptance-blocking issue was identified in this integrated scope review. The previous targeted resource/ownership regressions ran as part of the full suite. This is not a comprehensive new security audit or mathematical proof of all graph cases. The new integration fixture does not establish semantic truth, authenticated observation provenance, complete discovery, live filesystem state, complete process-memory bounds, or actual impact. Direct NodeIndex lookup APIs were not broadened by the B-R01 GraphIndex lookup guard; this previously documented limitation remains. Official runtime Node 24, clean install and all three CI environments remain required for the exact checkpoint. Original IP-07 and corrective A-R01/B-R01 prompt files are absent in the reviewed ZIP; preserve actual originals if supplied, never fabricate them.

## Checkpoint preparation gate

Place this report and the D-R01 acceptance report under `docs/reviews/`; place the supplied integration test under `tests/`. Record integrated approval for reviewed scope, preserve all historical findings, reconcile current-status wording, keep IP-07 awaiting final checkpoint CI/developer acceptance. Only administrative documentation and addition of the supplied unchanged test are authorized at this gate. Verify production/test hashes against the manifest below (raw bytes; line-ending conversions should be separately identified and justified). Run local typecheck/build/full tests/CLI smoke checks and git diff checks including staged changes when prepared by the developer. Report actual environment/counts/skips, file list, HEAD and deviations. No Codex commit or push, no IP-08. If production changes are necessary, stop and request a new scoped review.

## SHA-256 manifest of reviewed graph production and IP-07 tests

Raw archive/extracted bytes for the original files; the final integrated test entry is the independently authored addition. The manifest is limited to these files, not a whole-repository cryptographic attestation.

```text
e780a3fe26332d6bf943fac2c74b4589bd81526e349a44bf17438fc915548ec9  src/graph/index.ts
ce05dbe2e76a018ae825ea979d0b89f165cad1fec5a7b8a7318587a04aa3fdca  src/graph/merge-budget.ts
8a23a046719f0c691e15d8439a24ef92f64845db116d31557189460c52890744  src/graph/merge.ts
d984e5203dfd1c2a7e31412a4cca5e7df2ff9a54c8d343facdda7c2789784917  src/graph/node-budget.ts
6dc442f8b6daa256f0131eb8f528ee7ea8dbbb3bb71da5911580c48a774424f9  src/graph/nodes.ts
598127577e21b0fcb5a829cfde9b61efd6a6b1fb2e7beaf0a25e5381c28a28ff  src/graph/preflight.ts
a8b2567c573b178cfdd493be2dd8a246ffa08ba1e9f2bcf23f283037f68acf17  src/graph/traversal.ts
6cdf75c1c57ce9ef39d33010f96d5da0f45af217e66e62633f3ef8f0a8011b85  src/graph/validation.ts
4be623bed9de41f50d92bf05b040aa0aacb3cdaeb25317118c8494ac4ac74349  src/graph/verification.ts
7873157971c4bc4837bb1c21078a912596b9f4131e92def5458793bc77bd3629  src/knowledge/index.ts
caf42812d0d93c02bb854c16d2222cca5267df5c886731496934769485eb9909  tests/ip07-a-r01.test.cjs
9a8f7f84ee4647992aa1c0d61affc618232457928749f700f647895e7207b0fc  tests/ip07-a.test.cjs
b79742997d571ab8dde2fb20aec440f19c223050739ea06097fa821bdf789355  tests/ip07-b-r01.test.cjs
77e8d1dfd146590c0de3da8ade2e966d84a1f285571d376233c6b9169c642034  tests/ip07-b.test.cjs
802cc03c207609e06c753ba371e4e5f2591b4d1d3543ba4770404897a679b730  tests/ip07-c.test.cjs
9d4aeea9afec608f60d84ee9be3dc70d79614e50787ca15bcf80134c5cbfd0d0  tests/ip07-d-r01.test.cjs
c29b8815d25ffd1588a41e4566bb400b298b0a39f6928bccf618e3fba57dff34  tests/ip07-d.test.cjs
a92d802e805760bdd29bc8758c8f04eceb56a7db1db6d473ab2c6b55e131ccbf  tests/ip07-integrated.test.cjs
0db2657d4bf5ad1f217986615fa9f85072f7b6b1168e4012d95b7dc1329b9215  tests/ip07.test.cjs
```

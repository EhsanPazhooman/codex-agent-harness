# IP-09 integrated review preparation

**Status: PENDING INDEPENDENT INTEGRATED REVIEW.** A including R01, B including R01/R02, C dependency and implementation separately, and D including R01/R02 are independently approved for their reviewed scopes. D-F01 and D-F02 are closed for the reproduced defects. This is not final IP-09 acceptance, checkpoint authorization, or permission to begin IP-10. Preserve all earlier review records and historical pending statements.

## Checkpoint and lineage

Live branch `main`, HEAD `4a131677fab469e122f812a42ee1c37a1c790ca1`; its parent is `517e3de86b375c231a9f86aeb4fcc3bd69d1517e`. All fourteen D-R02 review hashes matched before the documentation updates in this preparation. All four IP-08 R01 source/test raw hashes match. The A-R01 shared `src/infrastructure/filesystem.ts` (`22a66a476a3a7a6c48eb67e1c40d7dcd43393ed605264f9ed045bda949f0a620`) and `src/graph/validation.ts` (`dad87a88da62c170a24a411eef85bd053d56659964889434a700d8eb9373fa59`) hashes match; A introduced the secure bounded reader and R01 added internal persistence-limit classification. Those are the only tracked production-source changes from IP-08. New `src/analyzers/` modules implement A?D. Git reports no tracked changes in prior tests, schemas, CI or tsconfig. No tracked deletion is reported. The reviewed R01/R02 tests and all 512 test assertions are retained.

Historical manifest reconciliation: A-R01: 7/11 current raw matches; package/lock and analyzer index/TypeScript were superseded by approved later stages. B-R02: 7/10 match; index and package/lock were superseded by C/D. C: 12/15 match; index, TypeScript and Vue adapter were superseded by D. D-R02: all 14 matched before preparation; afterward nine production/test/package entries remain byte-identical and five documentation entries were intentionally appended with approval and gate status. No missing reviewed manifest path. These counts distinguish a superseded hash from a match; the historical reviews contain the intermediate hashes and independent archive comparisons. No production or test file was edited in this preparation.

The approved package (`37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc`) and lock (`b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de`) match exactly. Relative to IP-08, TypeScript 5.9.3 was pinned and moved from dev to runtime in A; its existing lock entry changes only `dev`, while its resolved version/integrity remains. C adds exact @vue/compiler-sfc 3.5.46 plus 16 transitive packages; lock non-root entries 9?26, no removal, and the other eight prior resolved entries are unchanged. C independently verified all nine A-stage entries unchanged by its candidate. No unrelated upgrade is proposed. The D/R01/R02 approved source changes do not alter lock resolution. Registry/license and audit evidence remains in `docs/reviews/ip-09-c-candidate/`; npm audit is a time-limited advisory check, not a security guarantee.

The architecture v3.0 document was not found in this checkout; its schema and a fixture are not the document. This record relies on supplied prompts, actual contracts and independent reviews, without claiming a fresh architecture audit.

## Integrated requirement-to-evidence map

| Requirement | Existing evidence re-executed on Node24 in this preparation |
|---|---|
| Exact authorized inventory, raw hash/size, strict UTF-8/BOM, secure root/parent/leaf and no unauthorized reads | `ip09-a.test.cjs`, `ip09-a-security.test.cjs`, `ip09-c-regressions.test.cjs`, and D race/I/O tests; Windows-specific unsupported operations are explicitly skipped. |
| Mixed TS/JS/Vue, original UTF-16 offsets, descriptor failure and cache cleanup | `ip09-c.test.cjs`, `ip09-c-regressions.test.cjs`, and `ip09-d.test.cjs`; Vue non-script semantics and external src remain unsupported. |
| B virtual-host TS 5.9.3 Node10/Bundler, explicit observed config, aliases, path safety and no target package resolution | `ip09-b.test.cjs`, `ip09-b-r01.test.cjs`, `ip09-b-r02.test.cjs`, mixed C/D tests. Direct or selected alias `.vue` targets remain unsupported. |
| Static TEST profile, ambiguity/gaps, D-F01/F02, no target execution | `ip09-d.test.cjs`, `ip09-d-r01.test.cjs`, `ip09-d-r02.test.cjs`; no framework installation, callback execution, test result or automatic requirement link. |
| Exact owned context, forged/mutated handles, combined graph admission, semantic merge, traversal, verification and database control | Existing `real mixed project integrates owned graph and preserves old accepted context` in `ip09-d.test.cjs` passed separately and in the suite. It exercises explicit alias config, protected/unavailable sources, recognized/ambiguous tests, Vue gaps, caller supports/refutes, empty-evidence unverified, rescan/stale rejection and old graph. Other D/C/A tests instrument I/O and context mutation; evidence is not an exhaustive OS interception claim. |
| Accepted coverage vs candidate suggestions, changed/scope/branch/null/incomplete/empty cases, independently reviewed unsupported language | D accepted-baseline and scope tests, plus existing source coverage tests; no accepted snapshot is created or promoted from analyzer output. C# is Agent-needed; other unsupported languages remain inventory-only. |
| Fatal limits, shared budgets, no authoritative partial graph | A boundary/security, B R01/R02, C regression, D and D corrective suites listed below; the reviewed logical counters do not bound third-party parser CPU, stack or heap. |

## Resource and failure evidence

The existing tests re-executed at 500/501 selected files; 1 MiB/file and 16 MiB aggregate raw bytes; 250,000/250,001 directory and AST work; depth 128/129; 1,000/1,001 diagnostics; 1 MiB/one byte compact output; and 1,000/1,001 isolated SYM or occurrence accounting where graph/diagnostic limits bind first. A/C demonstrate the fixture-specific 908/909 declaration-edge persistence boundary; D demonstrates 907 SYM/TEST plus one IMPORTS edge accepted and one more rejected, not a universal graph edge limit. B independently exercises 100,000/100,001 host callbacks, 16 MiB/one-byte logical work, 4,096/4,097 substitution expansion, and graph/config output limits. C tests 1,000/1,001 descriptor work, 1,000 script blocks at the 500-file boundary and isolated UTF-16 limits; D adds shared pending binding/call and fact-byte accounting. R01/R02 tests preserve shared diagnostic and AST ceilings and exact numeric fixtures. Whole-SFC parse/block failure discards both blocks; the Vue parse cache is cleared in a synchronous finally path. Library-internal caches and parser costs beyond the controlled cache/logical counters are not guaranteed. Specific prior numerical measurements are retained in A/B/C/D coverage records and review reports, not claimed as new instrumentation beyond re-running their unchanged tests.

## Node24 verification and scope

Windows, Node 24.16.0/npm 11.13.0; TypeScript 5.9.3, @vue/compiler-sfc 3.5.46. A disposable copy excluding `.git`, `node_modules`, `dist`, `.codex`, `.agents`, `.aws` ran `npm ci --ignore-scripts --no-audit --no-fund` with the exact lock and a previously populated temporary npm cache: 26 packages added, exit 0. This was not an independent registry audit or a fresh-cache download verification. `npm run typecheck`, `npm run build`, the standalone existing mixed integration test (1/1), dedicated `node --test tests/ip09-a*.test.cjs tests/ip09-b*.test.cjs tests/ip09-c*.test.cjs tests/ip09-d*.test.cjs` (220 total, 214 pass, six capability skips), and `npm test` (512 total, 483 pass, 29 capability skips, zero failures/cancellations/todo) passed. CLI `--version` returned 0.1.0; `--help` passed. The 29 skips concern seven FIFO, seven symlink creation/EPERM, six POSIX permissions, five case-only names, two colon filenames and two raw POSIX filenames. Independent R02 review separately reports 512/512 pass without skips on unprivileged Linux Node22 with archived dependencies; that is distinct from this Node24 Windows clean install.

A separate runtime-only disposable copy of the clean build and shipped schemas ran `npm ci --omit=dev --ignore-scripts --no-audit --no-fund`: 24 packages added, exit 0, using the same temporary npm cache. Its real synthetic Vue/TS analysis produced the expected unsupported binding gap and local import, built an owned graph and calculated absent-baseline coverage; callback execution sentinel remained unset. TS/Vue versions were checked. Package/lock hashes matched in both copies after install. Only Harness dependencies were installed; lifecycle scripts were disabled and no target framework or project code was executed. `git diff --check`, full `git status --short --untracked-files=all`, and separate untracked source/test whitespace checks are reported in the handoff. Git may warn that CRLF will be normalized; raw working-tree SHA-256 values below are independent of Git's normalized comparison.

Before generating this record, tracked modified plus nonignored untracked paths were checked by name for `node_modules`, `dist`, `.env`, private keys and credential/secret paths; none appeared. The ignore file excludes build output, caches, logs, `.npmrc`, keys and environment files. This is a path-level review, not a secret scanner or exhaustive filesystem audit. Existing uncommitted work was not staged or deleted. The final proposed inclusion list requires developer review, especially historical review artifacts. No claim is made about files excluded by Git ignore or other workspaces.

## Changed/new paths relative to accepted IP-08 parent

Every listed hash is raw SHA-256 of the current working-tree bytes. `M` means Git reports a tracked change after its normal filters; `A` is a nonignored untracked path. No deletion was reported. This document is itself a new path and is omitted from its own hash list to avoid self-reference; its raw hash is reported separately in the handoff. Supplied review/prompt files are included rather than silently omitted. Generated outputs, ignored dependencies and temp files are not included.

```text
e5ffa3e7ef42540e63508cb1739a1ab73890accf20032e6adb6d539da32e19f8  M  CHANGELOG.md
d4b74dfd9bc5fb57e837fd6384a676f74a9d0f06d1af0a5b2cdc3d80e1853038  M  README.md
bf4f51de123897bbf6293e0ed5391dfcc03e66b20a394fb855d34e2e5b7fe8dd  M  docs/DEVELOPMENT-STATE.md
e8ec83fa19956b346665f84f49358bb99aa058f7f539a619956bc4af50c3b0cf  M  docs/IMPLEMENTATION-PLAN.md
d05b34e901e261fbad3321aa6899b356ccf521b9992cc2e6fc6d14a02903fe3c  A  docs/IP-09-A-COVERAGE-AUDIT.md
a2358faeabc0d552328b4410cecabe6b05a7cb4deb85570df028a17bebdb85a0  A  docs/IP-09-B-COVERAGE.md
f9cdf63738086b11f9801dd2398ca3928179f1124376be15342bf47601ec8f36  A  docs/IP-09-C-COVERAGE.md
118440f82fbca798fdfe6a17b19a97bb15dcf40422444e38c8d6283ffe2be2a4  A  docs/IP-09-C-DEPENDENCY-PROPOSAL.md
c6f0c9de85d9d3d7a77f485dea4f9c16370fb290395ea0283c536d4d68bb13c5  A  docs/IP-09-D-COVERAGE.md
dc83f111990d8adf10946c71d17739ca95f517143241b0dc70d56bf3dd1667cc  M  docs/data-contracts.md
592c737d58495ee938b8e60f63726ada521fb35f1151383fade9b080c48e6582  M  docs/database-integrity.md
769747d9dbea24ae9f4060e170be31bb28bbfa259905fabbe3aa2354a76dcfc0  M  docs/graph-engine.md
2c9c851cef169ed6f602ee427e367bf43787c905e5a74acc14a60b27ba095c9c  A  docs/prompts/IP-09-A-R01.md
3d55b0caa771327c87b7a1fe314b0633c2df425c3984596c0cd17ce23b864800  A  docs/prompts/IP-09-B-R01.md
00d2b7f6c6934502ae2fbee56e4d8e0ef912e7e2cb0d785b426a8114829a908d  A  docs/prompts/IP-09-B-R02.md
c9fe3b2a5b7b72d900a523f9446b0b0f83bff707a5bb9191080c6bf2ebe92c7b  A  docs/prompts/IP-09-B.md
1ffb0e23e6dd77120587ea2d2f1ea7e2b28012b726510f56e1c4402f6091faad  A  docs/prompts/IP-09-C-IMPLEMENTATION.md
11f269d2f8df6d52f45c33af977f8df3babb61410716c21a8985bd8be5fe956e  A  docs/prompts/IP-09-C.md
ad6adeeed6112b343b3bce8f547896364bb161bdac34ad1ff017740edd57fe6c  A  docs/prompts/IP-09-D-R01.md
dbc180b4f2913aab8e30775a68e2293762b2c17e9af6d05cf05213672fae765e  A  docs/prompts/IP-09-D-R02.md
3077a451be96fc98742e5f4f63c125b046ed4b25fa52e24d201811bb4310d8fb  A  docs/prompts/IP-09-D.md
75ac11c352cbc7d241b74a9cf23d5d544573e3dcb960dd9c8ffdd4a8abb4f9f5  A  docs/prompts/IP-09-INTEGRATED-REVIEW-PREPARATION.md
3ab02d05e7221ba2c724cfe8d95e29643313c97077b643615069f5f8d56f4a3b  A  docs/prompts/IP-09.md
cdde42508fe3d645c9cacf0505f023ec9e10286e8dc603e07b4b5838db5ffc7d  A  docs/reviews/IP-08-FINAL-ACCEPTANCE.md
d93734a5c21952694b5d406982ff5df7845a875b408f213e50e9602d8b455db1  A  docs/reviews/IP-09-A-PRELIMINARY-REVIEW.md
5d0e6877ec06307f8c9330c2499907f74f9dbcc9a06c0b749fc76f871e821f8c  A  docs/reviews/IP-09-A-R01-REVIEW.md
fb3a56105873a3123e25151572c9f9dfd46a1e38ae27d6ea32cf2f2b9e6668a0  A  docs/reviews/IP-09-B-PRELIMINARY-REVIEW.md
df6d26a33107ab8678fcaefe1f5a911bfbd239f02d1c76e765601e47197ccf64  A  docs/reviews/IP-09-B-R01-REVIEW.md
d95812227a2ca6851f80b789a119bff5535f7f4942e21a5694153d37523cefda  A  docs/reviews/IP-09-B-R02-REVIEW.md
a22cd3ffd4d60873872b3afb5950c5825c71c81a79fa2914a5083a5307433bb4  A  docs/reviews/IP-09-C-DEPENDENCY-PRELIMINARY-REVIEW.md
03fd745590c3555921bc4c0cb6290dfbbc4ccd2d0fe6a35a766332a3732deea6  A  docs/reviews/IP-09-C-DEPENDENCY-REVIEW.md
aaa44d6bad5b76e41ba484f1cf3dce34d1ea4d9b35f3fe49078934f511380656  A  docs/reviews/IP-09-C-REVIEW.md
dfeabcc2b23c5ce50447d57f4619db3b18893ee7cbd93593b77a6e6da3f78a44  A  docs/reviews/IP-09-D-PRELIMINARY-REVIEW.md
d997e44532c0870c6ae5d0fc65683ccd68d86ae0eee3d557ddb28d9868d37e94  A  docs/reviews/IP-09-D-R01-REVIEW.md
1e82ab44faa6921d282b217c7f9b0db7d79b190fa3587483501480545b4f3963  A  docs/reviews/IP-09-D-R02-REVIEW.md
b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  A  docs/reviews/ip-09-c-candidate/candidate-package-lock.json
37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  A  docs/reviews/ip-09-c-candidate/candidate-package.json
93eb553e3cd4b1ab44556f644b443c40a0ad49df80a90defc7c51722a0d22d66  A  docs/reviews/ip-09-c-candidate/implementation-npm-audit.json
93eb553e3cd4b1ab44556f644b443c40a0ad49df80a90defc7c51722a0d22d66  A  docs/reviews/ip-09-c-candidate/npm-audit.json
26d95dca1b56fefa4b01c4da5135218b4a0280f9ef78939b7c4094ad123d6b9d  A  docs/reviews/ip-09-c-candidate/package-evidence.md
b8b0033cd2aa1d708ca91ad75b01565d228cc365464fb205850a0b0f100df9aa  A  docs/reviews/ip-09-c-candidate/registry-metadata.json
e326b67c2e1201f6af6920c4cd5383b4ee5043c70c33cb32adba11a3ac4982f3  A  docs/reviews/ip-09-c-candidate/sfc-probe-output.txt
74637b215e7ce4df5f400ebbd17dc0e546eaf1b6997d1bceb9af02d87cd6631c  A  docs/reviews/ip-09-c-candidate/sfc-probe.cjs
d4672c73725338c973cac4d153f0be4690fe76ff69479b12378ee91ab8e1a0f1  M  docs/semantic-contract.md
a46ddd86ed416726ea4364fc2767c37b9c7bbbac585865bf9218b4b0e4a3cb22  M  docs/source-awareness.md
3e30f96bbea13285ea32a0bfd74fabf0edcbad4707ffedd69e836afad5f26f63  A  docs/structural-analyzers.md
b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  M  package-lock.json
37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  M  package.json
f9a1d510d797c3fa8b4b9d4d7ed3dbf086fe4b9f597a34a3e9c3153445c25ee2  A  src/analyzers/config.ts
3a034e61aa7d4e75dd640df3562e9a702fa177b2c66de3793ab5b09428a2b58b  A  src/analyzers/index.ts
4b15091afd9ca06056c82917332904a76802d75c5b45d978ca503920e95b08e9  A  src/analyzers/test-recognition.ts
c699c74e0dcae459bcb811f70839165b518b62e2b2dde399430be22e0bdfb681  A  src/analyzers/types.ts
b63e0e588325e5d87e7bece2a228181882a57ddbdb10d3a8c1f488a04074a85f  A  src/analyzers/typescript.ts
d17b30214d6c24d528e56851142b0ebf7bf18bb5c001c1f930c65ad3cf74fad6  A  src/analyzers/vue.ts
16aab9588ae67dfb271402577daa17315b214ce283bfb9477cf022c731b3c87e  A  src/analyzers/work-budget.ts
dad87a88da62c170a24a411eef85bd053d56659964889434a700d8eb9373fa59  M  src/graph/validation.ts
22a66a476a3a7a6c48eb67e1c40d7dcd43393ed605264f9ed045bda949f0a620  M  src/infrastructure/filesystem.ts
05dcbef77eb9d2a7679d9f4045ca265b7f2cbdc5ddcce0422993fb83939bc249  A  tests/helpers/ip09-b-host-probe.cjs
f2b36fdfbfc6940b689a51ec656458e43d0f32bc5baf1ee4bc6c6d7ef84fbb25  A  tests/helpers/ip09-b-r02-probe.cjs
d2662d52920e6128d4a2987b2382aca2e67a3f3760ea159aae077ec1389eb34b  A  tests/ip09-a-boundaries.test.cjs
79f47e54604affc41816a6e0fffe5ff7de3f7c811b62cf055a13077c28689bf8  A  tests/ip09-a-r01.test.cjs
e6711d1ed009ddc16dce9106e9a32519da10638fd299129fca87b7fd2eb94f11  A  tests/ip09-a-security.test.cjs
474c4520d25a55cd9b5c543bcd3a0490a07dace6058e4ece5d80187c29ef0ab3  A  tests/ip09-a.test.cjs
14c567cb839852c4f16e46e3ae9977b9c7d4151fcbab60fb7672f13bb11949ef  A  tests/ip09-b-r01.test.cjs
24cf8c83e7c7cb1d4bc573ca5e269546d74f75aec8fb87038cd2a7de13b81fd5  A  tests/ip09-b-r02.test.cjs
2984a2952c9a77fa17cdb58db381b18fd60909aa89ffd3341f657faffd3fb7c7  A  tests/ip09-b.test.cjs
54d681bb361f78c0e77607749b1301de8cd576aa1151c749fc8eb5888014512e  A  tests/ip09-c-regressions.test.cjs
3e05e4c0df8df3670e0d2697dcdccb45b7bad4832a0629b16684a52800bb548a  A  tests/ip09-c.test.cjs
da9df386f5bb7f035e1e81a934177f027ae3d423128d3ea0f9b8cd3b0462f07d  A  tests/ip09-d-r01.test.cjs
bc6e2d2100f8de124159948449e6d5533b5020ddf680915c0bd1de34f572d0e2  A  tests/ip09-d-r02.test.cjs
3432c448d93e9ed16e5d7f0a1d4c68c6f19584312396bba222a38943f624301b  A  tests/ip09-d.test.cjs
```

## Stable source/test/schema/package/CI manifest

The following list covers every nonignored tracked or untracked file under `src/`, `tests/` (including fixtures), `schemas/`, `.github/`, plus package.json, package-lock.json and tsconfig.json. `U` means tracked and unchanged according to Git's normalized comparison with the accepted parent; `M` is tracked modified; `A` is nonignored untracked. Hashes are raw working-tree SHA-256, not normalized Git blob hashes. This list is for later checkpoint comparison, not an attestation of omitted or ignored files.

```text
50ee7f0e349b4e8d838a615a89885d23e4f7ccf98441bb505d6f72fb281e34cf  U  .github/workflows/ci.yml
b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  M  package-lock.json
37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  M  package.json
e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  U  schemas/.gitkeep
d0a04218ab095a5b833c3e0f8f6074f844b609acbce82078545256e4c9f29aa0  U  schemas/api.schema.yaml
dcddac035d97e8e5e219a03267c8ef50cc6f749138b5bee31f258e133928ed5a  U  schemas/architecture.schema.yaml
e8ae4da5199b9003f91fe40b6ae5ce4c2acffb88ff11866db2edfe95ae44fb42  U  schemas/capability.schema.yaml
bfb6b790bc3b28524b3c7cfb81afc9725bd095a946cf032acad9399b1cef324d  U  schemas/coverage.schema.yaml
0484defe99baa671ecc5702a6e2987a7e9bb3900495d574e206acf5f4d623ec1  U  schemas/database-mapping.schema.yaml
4a44946d295cb96a0479c237c9f49a2dbde0a980e075213575e562b0d356d700  U  schemas/database-table.schema.yaml
9571ff0f2bbd1f4d12e9be1aebe3b603568d2b205500ddf997bb32bc0f67648f  U  schemas/decision.schema.yaml
92ddddfe02c3803b1d201ddafa0a1eebab0da9a56e54a07ac5346028c466834f  U  schemas/entity.schema.yaml
7ffab47b93f71c02e077b9e10324da1fd7423ae8e6a5a7c01931edc351c27919  U  schemas/evidence.schema.yaml
b1aa9f5c3dee28538b5305e3e98e78299fc117d2a6818494fa1f655877d580cc  U  schemas/feature.schema.yaml
de3e5c8ffa2a1a37ae01739b0ada40bbc4ce29cedacd52bac7d9bea468b32283  U  schemas/graph-edge.schema.yaml
196177a644a1f0c7fcdb72c58b31fddebd1ae05bd96ef134829b36026b539b61  U  schemas/graph.schema.yaml
409e55627a4076d5a7c3aad5cdb9071e066fb85f6858bd82fc905557a670c6ee  U  schemas/harness-config.schema.yaml
6d9ae00891749c04e667bb990bb1281867c3bf3f0c437c7e2a99595b11e55144  U  schemas/migration.schema.yaml
c66fab21df59826add8287803fd569086fb81c1c9859e562974a1991b622e913  U  schemas/procedure.schema.yaml
085dd67e45dac944b1987b7778f572d0bbe30112ac6b478467ad900d5f454e1f  U  schemas/project.schema.yaml
d4a267435d451d5aa7cd917a500c2e4041a0ec0300f54f5513c3ab39fbb435d5  U  schemas/requirement.schema.yaml
417de48aa1812393d90b3a566052fec73ae62ce17bc572b224c03d3b0cf5da7c  U  schemas/source-inventory.schema.yaml
c58e7bf82a78fa02ec1a7f8bcf6f5e2a1498fa60bab67000bb470124f3fcf2a6  U  schemas/source-snapshot.schema.yaml
f9a1d510d797c3fa8b4b9d4d7ed3dbf086fe4b9f597a34a3e9c3153445c25ee2  A  src/analyzers/config.ts
3a034e61aa7d4e75dd640df3562e9a702fa177b2c66de3793ab5b09428a2b58b  A  src/analyzers/index.ts
4b15091afd9ca06056c82917332904a76802d75c5b45d978ca503920e95b08e9  A  src/analyzers/test-recognition.ts
c699c74e0dcae459bcb811f70839165b518b62e2b2dde399430be22e0bdfb681  A  src/analyzers/types.ts
b63e0e588325e5d87e7bece2a228181882a57ddbdb10d3a8c1f488a04074a85f  A  src/analyzers/typescript.ts
d17b30214d6c24d528e56851142b0ebf7bf18bb5c001c1f930c65ad3cf74fad6  A  src/analyzers/vue.ts
16aab9588ae67dfb271402577daa17315b214ce283bfb9477cf022c731b3c87e  A  src/analyzers/work-budget.ts
4716d8e8d20ba1c407a4a244188d5445efae4b8f47cb8f231a280ab2bfc79bd8  U  src/cli.ts
7373426d47d17c274b014a3d88eca00c660accaf8136b09843c1e3e5f0865a87  U  src/config/loader.ts
86a1706dd1a95254d0d56d62d5f64a44fcd7b7f4e0f20b4a03320e89435db2cd  U  src/config/types.ts
f557872c7532938e6f75e79bcbc32fa7e386bd543004c4fc97056757c91c5cae  U  src/config/validation.ts
00ea8a0483ec3d2153bcfc5ad4c4584c08f913fa99fd81abaf1f10683a752796  U  src/contracts/coverage.ts
7916db779bf84ff7f81958165a9127f1b577742181b91902cb3b59d85f57aef3  U  src/contracts/identities.ts
eb23cd9cd60e414d114cfb784926eba7a7f1e7ada654066c62e343c17962adb1  U  src/contracts/models.ts
d4c68723d73d03d9be254e936d6c4645b91478ee7e9dbb3c4531dfa0707e749e  U  src/contracts/relations.ts
c996dadad2a81260ed4cd71023e678193eb4f70f422fe9589221ad56b0fe4976  U  src/contracts/snapshot.ts
8fc885c3740238146ad9bf42f8fbcf0a9eb2745a78870ae97769539f0fe0d4e2  U  src/contracts/source.ts
4ea0fdefa8ea988f639493d2b95f1911dcc59219e3fcc98b820f41df8a0fd556  U  src/contracts/verification.ts
086094b6c6ff2808cbcc538718a9261350ef9d11ab6fcfcc7e39fee9cfe1ae37  U  src/database/integrity.ts
0f8cb9c8f995cf0b5d848286aee8ce7e6a643ec76b6240bc3947a3498c30ab14  U  src/evidence/budget.ts
f2727f79eedfeadfea2cc3abd3339fee3bb95e6498dd50eafbd40dcce3dddff9  U  src/evidence/freshness.ts
f768b5cd12cd84f6c18c3fde7a091a7bf8c7181282235a678e20dd31e1b1c6ad  U  src/evidence/verification.ts
e780a3fe26332d6bf943fac2c74b4589bd81526e349a44bf17438fc915548ec9  U  src/graph/index.ts
ce05dbe2e76a018ae825ea979d0b89f165cad1fec5a7b8a7318587a04aa3fdca  U  src/graph/merge-budget.ts
8a23a046719f0c691e15d8439a24ef92f64845db116d31557189460c52890744  U  src/graph/merge.ts
d984e5203dfd1c2a7e31412a4cca5e7df2ff9a54c8d343facdda7c2789784917  U  src/graph/node-budget.ts
1be53e95c13d121d2e6180aeae693d5f567ed79efa6e24756a7b9458a3a891e5  U  src/graph/nodes.ts
598127577e21b0fcb5a829cfde9b61efd6a6b1fb2e7beaf0a25e5381c28a28ff  U  src/graph/preflight.ts
a8b2567c573b178cfdd493be2dd8a246ffa08ba1e9f2bcf23f283037f68acf17  U  src/graph/traversal.ts
dad87a88da62c170a24a411eef85bd053d56659964889434a700d8eb9373fa59  M  src/graph/validation.ts
4be623bed9de41f50d92bf05b040aa0aacb3cdaeb25317118c8494ac4ac74349  U  src/graph/verification.ts
1f6f5680a19465d360adeda321a02205f59e8d5cec13796c7b89043c0b077d76  U  src/infrastructure/errors.ts
22a66a476a3a7a6c48eb67e1c40d7dcd43393ed605264f9ed045bda949f0a620  M  src/infrastructure/filesystem.ts
1cd4f366cffb53204bd3d22449340b42745e2e835c15c94ff2bf5e1aada29df9  U  src/infrastructure/hashing.ts
8c61209609ba87e3ead31ca04b12e02f7e221a1c783ae77bb57e7a9a3958c703  U  src/infrastructure/paths.ts
493e495b27dcf1d13dc767552529849c8b82234e402bd9023cb8873d4ef945f0  U  src/infrastructure/scope.ts
ab40d67f00c6416210927448e262ace5a41afeda5aecc836c2a96186f3609ec7  U  src/infrastructure/yaml.ts
7873157971c4bc4837bb1c21078a912596b9f4131e92def5458793bc77bd3629  U  src/knowledge/index.ts
685e6e385e5feb89764a35ca2908a33ecc2bb1a2979d35167315204c4d61a90d  U  src/knowledge/lifecycle.ts
f5d10b1dd0c329a02fe9f39b12cb39e4d944e1b9f929d59e1e3504304628af77  U  src/knowledge/repository.ts
8a5d7386ccac3711cfe2b29786bd29c5579624c9527298c4b0dc1995dccd0f4a  U  src/source/absence.ts
9846be90449b8a4f2ae3a942b2d09002b966aee8f1265746fbab94950590ce7f  U  src/source/classification.ts
4ecd29f9e7de89b1bda55be117cd2e58e77dadf1d2c340ac17825c777a7872f6  U  src/source/comparison.ts
a5e95e5d7b706d72ebf642e15b613d498686b215a3df7bf6fe277284e251afb4  U  src/source/coverage.ts
e13b7876074a3e07ece8cc55ad74ccdee898eb83434d22280d7a0d399a22c935  U  src/source/inventory.ts
6e8ce4b627658bee966b5903054284dbe54fead782f2268c600c533d1856b65d  U  src/source/issue-order.ts
66f3846921113202456883de3c3b7c4815486a56d5840e060886204332d82a07  U  src/source/scope-identity.ts
97a6c0b206bdccec33bc224ceb900475c17be132b9cd1bdfbedfb99ed1795cdd  U  src/source/snapshot.ts
65ba461656a4da75abc359da833d87b6368711fc48db71c0c06d1a8bf9183d84  U  src/source/state-validation.ts
3791a5e38d424d58bca10fa0534e2a2d2f8dcfb44effcd047c70207102083b05  U  src/types.ts
f13e2f48acaa93331e2f207d5ec9acf401b4e04d6e749894d145b89bac7139a5  U  src/validation/registry.ts
257219e68c49e01178bd4d4011748f316833f1207300001602b0cfbd5c464dab  U  src/validation/validator.ts
35df9ec335de35bd066b2a4d8638a86d500404f960e1ec6c649ce1619c7c159d  U  tests/cli.test.cjs
ec7491e1a8511c723cd5210f96917eef47c3625e544cf414f32578868a62c5fc  U  tests/contracts.test.cjs
36cc9f95b463690754f2b576ee2420ad1277eb274f91b7e17873bae16c93e14f  U  tests/fixtures/invalid/database.yaml
e0ad6216dd84839cbb494c07ba0ae3871c1b0d0f79f6728581be78dfc0ab2a51  U  tests/fixtures/invalid/discriminator.yaml
8e585c5851560301f7ccef00261e958091fe664330defdf7044da7b70730f298  U  tests/fixtures/invalid/evidence.yaml
b6efa570f91b2a0727f271f9daa0e8b24fd380285c3f8123716f64134e49ae68  U  tests/fixtures/invalid/identity.yaml
89ce95f4dbcc00a766a7c6e67db932105c167ffea522376bea1d10d9d1a3cbb5  U  tests/fixtures/invalid/lifecycle.yaml
61f03c68ef42cb17393cf2ec5b2140523a4f1d3c7d9631ce02bbfa7dabc4009d  U  tests/fixtures/invalid/version.yaml
f5ecc0d67d86935306ec3deebf3d528fc95464a6c92722bdda1fb6bca406853a  U  tests/fixtures/valid/api.yaml
00f964c46b47b27d21687544ad6ea18c585d0742bd874f34452427b6a74949d3  U  tests/fixtures/valid/architecture.yaml
a7229c9abce89da0ac708da8c1602e2e5467787cfd41ac0ecdb2278f62633e4b  U  tests/fixtures/valid/capability.yaml
fe569029790dfe3ed7cbc5e275c34b4d7745ba8ef15eaeed617f219930a1fa1e  U  tests/fixtures/valid/database_mapping.yaml
91e36213e399416af3fcb57915f9faf3fdae8814d4fb2bfe7c8016e5a8e86782  U  tests/fixtures/valid/database_table.yaml
653212717989b5c0e724502b784c362405aacb712acc7f11c55489727fc95726  U  tests/fixtures/valid/decision.yaml
8ccdbd9a2ce6a67b5265dc2978e819bcfd29c69680d40227a5437dcd19f98542  U  tests/fixtures/valid/edge.yaml
8085ea07d02b451c9637ea9c9ed8ad8f14f84930a34478d72014dfc8dab539e0  U  tests/fixtures/valid/entity.yaml
5ee2ec5eceaa21e7f7ffeea62cb9dcac34786d37221117df1d14b1712ab42928  U  tests/fixtures/valid/evidence-ddl_review.yaml
6b521ec247bb8828ee059bd3d3a5d82ea673850697c0268593d8017038a8466c  U  tests/fixtures/valid/evidence-runtime_observation.yaml
9396f045228a0332cdcd01df33ba64de1c2ce0fd5b2464dfc6bef59a88b4b836  U  tests/fixtures/valid/evidence-source_review.yaml
cbc23a1255010c3c8462d06aa51971298856c52c17c016908f2398f2e55ccdfe  U  tests/fixtures/valid/evidence-test_run.yaml
0c0ecd419fbcf179b9d4b8256bd60c7a7a82cb9bb4cd49787c040c7bfd16093f  U  tests/fixtures/valid/feature.yaml
2ea2d875859fe33525e7fe1d35cef917d848cba2045c5310e0e1566109b8fd46  U  tests/fixtures/valid/graph.yaml
da9339852aa2b783818178d6b67a792343c74ac6e102fa9d04ff638a8f1aa99f  U  tests/fixtures/valid/migration.yaml
1065788a7f4c5eec17e3574b66cfecffee2121ac2018339224a2c81acf6bcd3b  U  tests/fixtures/valid/procedure.yaml
090bf5c0e671c450d3843d74110950e5b3b530b3c9443b33ff3433ba5a1cf9ba  U  tests/fixtures/valid/project.yaml
3a7d4bc6120d40af8b35157aa67abb49219fe03ba7b814672613a71941e6cef9  U  tests/fixtures/valid/requirement.yaml
533f7424ec018c4bbeba7c8554df909bec06c9bbc8f9148c9912dabeeff45654  U  tests/hardening.test.cjs
05dcbef77eb9d2a7679d9f4045ca265b7f2cbdc5ddcce0422993fb83939bc249  A  tests/helpers/ip09-b-host-probe.cjs
f2b36fdfbfc6940b689a51ec656458e43d0f32bc5baf1ee4bc6c6d7ef84fbb25  A  tests/helpers/ip09-b-r02-probe.cjs
d61d738f16be050a6d079383f56f960b3b5cbf8ba46ca9187f71c75dd82c8642  U  tests/infrastructure.test.cjs
1fa600a185f410aa1943485c1942093cd7b3b2714bf6c57444fbad1a4f1e8c95  U  tests/inventory-performance-probe.cjs
b5355bb1b75ee2539f8f41810f5f4432ebe8b30f0c22675dedd772c45d9a5f73  U  tests/inventory.test.cjs
ee4db5f491f79d5970d7ddf835109454591545c68a3cd0097a876603c8c4d345  U  tests/ip04-a-r03.test.cjs
8828ac69a3221767ad297e40c2b443daae1e2f6a4d622a48c2b20d1aa75fda74  U  tests/ip04-b.test.cjs
a7a71b55d2a9fcb3f7d6c768d2d530314b4934962d6e411c710abdc4a90dff5e  U  tests/ip04-c.test.cjs
4d353c801774e982c6e3941bff6b529dd0f6ccc14ab982f899becb6a8611c73b  U  tests/ip05-r01.test.cjs
a561f8e023b25511128f6da99e07431e365461ba8c57e4edc98deacfeeb703d7  U  tests/ip05.test.cjs
bc19ea56b42796ffa8b5ddac063bab054bf91f722db024c121ed593e52baa635  U  tests/ip06-a-parent-probe.cjs
81788289df0aedd9a6a86d31bc2443602ac796705bace2f5846f51199dc6ae46  U  tests/ip06-a.test.cjs
eaf1cc6d2648d0008a35679502b7ac855d0822c32afa115c807e4133855f8a1a  U  tests/ip06-b-r01.test.cjs
6a85ae6d5b82db5b0eb0066b08ae3bea205df36ab44dcb520c3806a37cdf1f08  U  tests/ip06-b.test.cjs
4617788976611aa3be744272543c57bee50728daeb617620c8cd74670f8a5c5b  U  tests/ip06-c.test.cjs
7077f6bdc366c6bf97f31c403fea89725b6336e0e7cb18083edc828ca6de278f  U  tests/ip06-d-r01.test.cjs
6f20c9db24e720051311850c5d09cd9b39930348c2fc953a31d2f754ea4ea3be  U  tests/ip06-d.test.cjs
fc1d5666d05c767fbb5282e18cfe76ceef77cf587a2327a3b6665bda910707f0  U  tests/ip06-integrated.test.cjs
471f1c4e7725935400cd29bbbd8bc9401e753a099ce2c1978cb05bb0b58532f5  U  tests/ip06.test.cjs
caf42812d0d93c02bb854c16d2222cca5267df5c886731496934769485eb9909  U  tests/ip07-a-r01.test.cjs
9a8f7f84ee4647992aa1c0d61affc618232457928749f700f647895e7207b0fc  U  tests/ip07-a.test.cjs
b79742997d571ab8dde2fb20aec440f19c223050739ea06097fa821bdf789355  U  tests/ip07-b-r01.test.cjs
77e8d1dfd146590c0de3da8ade2e966d84a1f285571d376233c6b9169c642034  U  tests/ip07-b.test.cjs
802cc03c207609e06c753ba371e4e5f2591b4d1d3543ba4770404897a679b730  U  tests/ip07-c.test.cjs
9d4aeea9afec608f60d84ee9be3dc70d79614e50787ca15bcf80134c5cbfd0d0  U  tests/ip07-d-r01.test.cjs
c29b8815d25ffd1588a41e4566bb400b298b0a39f6928bccf618e3fba57dff34  U  tests/ip07-d.test.cjs
a92d802e805760bdd29bc8758c8f04eceb56a7db1db6d473ab2c6b55e131ccbf  U  tests/ip07-integrated.test.cjs
0db2657d4bf5ad1f217986615fa9f85072f7b6b1168e4012d95b7dc1329b9215  U  tests/ip07.test.cjs
50f62ef57c74fd0b663d89b836480cb28c2fd3651f3373799656db99b47b897b  U  tests/ip08-r01.test.cjs
78c67003298355de6a01a63bfeb8f64f556f1ae6e434e108a0fba3674e31c1d4  U  tests/ip08.test.cjs
d2662d52920e6128d4a2987b2382aca2e67a3f3760ea159aae077ec1389eb34b  A  tests/ip09-a-boundaries.test.cjs
79f47e54604affc41816a6e0fffe5ff7de3f7c811b62cf055a13077c28689bf8  A  tests/ip09-a-r01.test.cjs
e6711d1ed009ddc16dce9106e9a32519da10638fd299129fca87b7fd2eb94f11  A  tests/ip09-a-security.test.cjs
474c4520d25a55cd9b5c543bcd3a0490a07dace6058e4ece5d80187c29ef0ab3  A  tests/ip09-a.test.cjs
14c567cb839852c4f16e46e3ae9977b9c7d4151fcbab60fb7672f13bb11949ef  A  tests/ip09-b-r01.test.cjs
24cf8c83e7c7cb1d4bc573ca5e269546d74f75aec8fb87038cd2a7de13b81fd5  A  tests/ip09-b-r02.test.cjs
2984a2952c9a77fa17cdb58db381b18fd60909aa89ffd3341f657faffd3fb7c7  A  tests/ip09-b.test.cjs
54d681bb361f78c0e77607749b1301de8cd576aa1151c749fc8eb5888014512e  A  tests/ip09-c-regressions.test.cjs
3e05e4c0df8df3670e0d2697dcdccb45b7bad4832a0629b16684a52800bb548a  A  tests/ip09-c.test.cjs
da9df386f5bb7f035e1e81a934177f027ae3d423128d3ea0f9b8cd3b0462f07d  A  tests/ip09-d-r01.test.cjs
bc6e2d2100f8de124159948449e6d5533b5020ddf680915c0bd1de34f572d0e2  A  tests/ip09-d-r02.test.cjs
3432c448d93e9ed16e5d7f0a1d4c68c6f19584312396bba222a38943f624301b  A  tests/ip09-d.test.cjs
1f75df07de52e46f89137d5360dda65947f4164a7bbe47a8c621c828e76fa465  U  tests/r02.test.cjs
64782f1c43894a38d75fe0c3ead693395f81dea5460ca2bd40186af5f5cd7e89  U  tests/security.test.cjs
f84ef7185b0f08d3784294cb9eeb210423361142a1b933e47e5364eda5366b6e  U  tests/source-foundation.test.cjs
b8c3641fbb09ce9121399f4ad064f38430b26a6d81322c8927f8b5d94b1e677e  U  tests/tsconfig.contracts.json
941a79a548ce3336d345b0be49854c7e334e1cd376d82e105bcb6e03de274a38  U  tests/type-contracts.ts
c76911058e3c32841ff20921ac57b1b62c8fcd81f28b2119f27563c243f5636d  U  tests/yaml-config.test.cjs
13f052c219d4120bbb0f44d5643c924094b102a723849b52843d4ce50346aa1f  U  tests/yaml-resource-probe.cjs
8887d84842addcdaeca2123f17d9f4591a86158b735ac5fb344b5ed7fe147ed8  U  tsconfig.json
```

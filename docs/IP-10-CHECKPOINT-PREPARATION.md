# IP-10 checkpoint preparation

2026-12-03. Branch `main`, parent and current HEAD `c868972d84f5e9c88586bd4e7437e5b9a2a539b2`. The developer accepted the architect-approved implementation. See [implementation acceptance](reviews/IP-10-IMPLEMENTATION-ACCEPTANCE.md). Checkpoint preparation awaits independent review. Final acceptance awaits the developer-owned commit and push, exact-SHA Node 24 platform CI and explicit acceptance. IP-11 remains unauthorized.

The intake tree matched all 307 raw manifest hashes, the review archive bytes and CRC, the passing log and report hashes, and all 247 index mode/path/blob entries at HEAD. Intake status had 14 tracked modifications, 60 untracked and no staged changes. The final proposed tree has 310 files, 15 tracked modifications, 63 untracked and no deletions. The four allowed documentation files preserve their complete historical byte prefixes. The separate developer full archive was unavailable on this machine. Its reported historical verification is recorded in the acceptance record.

Fresh local Windows x64 Node 24.16.0/npm 11.13.0 commands `npm run typecheck`, `npm run build`, `npm test`, `node dist/cli.js --version`, `node dist/cli.js --help`, and `git diff --check` exited 0. Full test results were 604 total, 575 passed, 29 platform capability skips and zero failures, cancellations or todos. All 604 test names match the accepted original log as a multiset. The 92 and 104 focused test results, archived direct differentials and cached offline runtime-only installation are retained as prior evidence, with their provenance in the acceptance record. No new installation or CI was run. The work accounting and monitored isolation limits remain those described in the acceptance record.

Git uses SHA-1 object IDs. `core.autocrlf` is true and `core.eol` is unset. The repository attributes use `text=auto eol=lf`, with explicit CRLF for `.bat` and `.cmd` and binary image/archive/PDF extensions. All final paths have an unspecified `filter` attribute. Git LFS configuration exists but no final path activates it. Each blob below is computed with `git hash-object --path` without writing an object. All existing index modes and new regular-file modes are `100644`.

Suggested commit message `feat: add bounded context and impact analysis (IP-10)`.

## Fresh test skips

- links are rejected when creation is available # link creation unavailable: EPERM
- invalid portable names produce discovery gaps when the filesystem permits them # filesystem does not expose a colon name as a directory entry
- invalid UTF-8 filenames are never opened as source # raw POSIX byte filenames are unavailable on Windows
- POSIX FIFO special files are never opened as source # POSIX FIFO is unavailable on Windows
- case-only file collision on capable filesystems # filesystem does not expose distinct case-only names
- case-only directory collision on capable filesystems # filesystem does not expose distinct case-only names
- link replacement does not prove deletion when link creation is available # file symlink unavailable: EPERM
- real inaccessible parent capability # POSIX permission bits do not establish Windows access denial
- real readable but unsearchable parent cannot prove absence # POSIX directory permissions are unavailable on Windows
- real FIFO replacement capability # POSIX FIFO is unavailable on Windows
- FIFO replacement during loading is rejected without blocking or FIFO reads # POSIX FIFO unavailable on Windows
- FIFO substituted immediately before open is not read # POSIX FIFO unavailable on Windows
- missing or inaccessible project root is not reported as an empty repository # POSIX directory permissions unavailable on Windows
- readable but nonsearchable directory cannot prove absence when capability exists # POSIX directory permissions unavailable on Windows
- file link fails closed when creation is available # symlink creation unavailable: EPERM
- inaccessible record directory fails closed where permissions are enforced # POSIX directory permissions unavailable on Windows
- FIFO candidate is rejected promptly when supported # POSIX FIFO unavailable on Windows
- raw invalid UTF-8 filenames fail when supported # raw POSIX byte filenames unavailable on Windows
- unsafe portable filename fails when supported # colon filenames unavailable on Windows
- case mismatch and collision are rejected when filesystem permits them # filesystem does not expose distinct case-only names
- file symlink is rejected when platform permits it # symlink creation unavailable: EPERM
- stale case collision and case mismatch refuse opening where filesystem supports distinct case # filesystem does not expose distinct case-only names
- external parent symlink replacement does not open source # directory symlink unavailable: EPERM
- permission-denied stale observation has no successful reads on POSIX # POSIX permission bits unavailable
- linked leaf replacement is rejected before source open when link creation is available # file symlink unavailable: EPERM
- POSIX FIFO replacement is never opened # POSIX FIFO unavailable on Windows
- case-collision discovery gap does not imply a missing source # filesystem does not expose distinct case-only names
- POSIX FIFO read rejects promptly in a bounded child process # POSIX FIFO not applicable on Windows
- configuration symlink is rejected when creation is available # configuration symlink creation unavailable: EPERM

## Intake Git status

```text
 M docs/DEVELOPMENT-STATE.md
 M docs/IMPLEMENTATION-PLAN.md
?? docs/IP-10-A-COVERAGE.md
?? docs/IP-10-A1-COVERAGE.md
?? docs/IP-10-A2-COVERAGE.md
?? docs/IP-10-A3-COVERAGE.md
?? docs/IP-10-A4-COVERAGE.md
?? docs/IP-10-B-COVERAGE.md
?? docs/IP-10-C-COVERAGE.md
?? docs/IP-10-C-R01-COVERAGE.md
?? docs/IP-10-INTEGRATED-COVERAGE.md
?? docs/context-engine.md
 M docs/database-integrity.md
 M docs/evidence-verification.md
 M docs/graph-engine.md
?? docs/prompts/IP-10-A.md
?? docs/prompts/IP-10-A1-R01.md
?? docs/prompts/IP-10-A1-R02.md
?? docs/prompts/IP-10-A2-CONTINUATION.md
?? docs/prompts/IP-10-A2.md
?? docs/prompts/IP-10-A3.md
?? docs/prompts/IP-10-A4.md
?? docs/prompts/IP-10-B.md
?? docs/prompts/IP-10-C-R01.md
?? docs/prompts/IP-10-C.md
?? docs/prompts/IP-10.md
?? docs/reviews/IP-09-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-A-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-A1-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-A2-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-A3-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-A4-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-B-FINAL-ACCEPTANCE.md
?? src/context/budget.ts
?? src/context/claim-types.ts
?? src/context/claims.ts
?? src/context/compact-json.ts
?? src/context/construction.ts
?? src/context/exotic.ts
?? src/context/index.ts
?? src/context/owned.ts
?? src/context/preflight.ts
?? src/context/query.ts
?? src/context/resolution.ts
?? src/context/result-admission.ts
?? src/context/selection-work.ts
?? src/context/selection.ts
?? src/context/topology-admission.ts
?? src/context/topology-policy.ts
?? src/context/topology-types.ts
?? src/context/topology.ts
 M src/database/integrity.ts
 M src/evidence/budget.ts
 M src/evidence/freshness.ts
 M src/evidence/verification.ts
 M src/graph/index.ts
 M src/graph/merge.ts
 M src/graph/nodes.ts
?? src/graph/traversal-core.ts
 M src/graph/traversal.ts
 M src/knowledge/index.ts
?? tests/ip10-a-preflight.test.cjs
?? tests/ip10-a-primitives.test.cjs
?? tests/ip10-a-r01.test.cjs
?? tests/ip10-a-r02.test.cjs
?? tests/ip10-a2.test.cjs
?? tests/ip10-a3.test.cjs
?? tests/ip10-a4-types.ts
?? tests/ip10-a4.test.cjs
?? tests/ip10-b-types.ts
?? tests/ip10-b.test.cjs
?? tests/ip10-c-r01.test.cjs
?? tests/ip10-c-types.ts
?? tests/ip10-c.test.cjs
```

## Status before creating this record

```text
 M CHANGELOG.md
 M docs/DEVELOPMENT-STATE.md
 M docs/IMPLEMENTATION-PLAN.md
 M docs/database-integrity.md
 M docs/evidence-verification.md
 M docs/graph-engine.md
 M src/database/integrity.ts
 M src/evidence/budget.ts
 M src/evidence/freshness.ts
 M src/evidence/verification.ts
 M src/graph/index.ts
 M src/graph/merge.ts
 M src/graph/nodes.ts
 M src/graph/traversal.ts
 M src/knowledge/index.ts
?? docs/IP-10-A-COVERAGE.md
?? docs/IP-10-A1-COVERAGE.md
?? docs/IP-10-A2-COVERAGE.md
?? docs/IP-10-A3-COVERAGE.md
?? docs/IP-10-A4-COVERAGE.md
?? docs/IP-10-B-COVERAGE.md
?? docs/IP-10-C-COVERAGE.md
?? docs/IP-10-C-R01-COVERAGE.md
?? docs/IP-10-INTEGRATED-COVERAGE.md
?? docs/context-engine.md
?? docs/prompts/IP-10-A.md
?? docs/prompts/IP-10-A1-R01.md
?? docs/prompts/IP-10-A1-R02.md
?? docs/prompts/IP-10-A2-CONTINUATION.md
?? docs/prompts/IP-10-A2.md
?? docs/prompts/IP-10-A3.md
?? docs/prompts/IP-10-A4.md
?? docs/prompts/IP-10-B.md
?? docs/prompts/IP-10-C-R01.md
?? docs/prompts/IP-10-C.md
?? docs/prompts/IP-10-CHECKPOINT-PREPARATION.md
?? docs/prompts/IP-10.md
?? docs/reviews/IP-09-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-A-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-A1-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-A2-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-A3-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-A4-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-B-FINAL-ACCEPTANCE.md
?? docs/reviews/IP-10-IMPLEMENTATION-ACCEPTANCE.md
?? src/context/budget.ts
?? src/context/claim-types.ts
?? src/context/claims.ts
?? src/context/compact-json.ts
?? src/context/construction.ts
?? src/context/exotic.ts
?? src/context/index.ts
?? src/context/owned.ts
?? src/context/preflight.ts
?? src/context/query.ts
?? src/context/resolution.ts
?? src/context/result-admission.ts
?? src/context/selection-work.ts
?? src/context/selection.ts
?? src/context/topology-admission.ts
?? src/context/topology-policy.ts
?? src/context/topology-types.ts
?? src/context/topology.ts
?? src/graph/traversal-core.ts
?? tests/ip10-a-preflight.test.cjs
?? tests/ip10-a-primitives.test.cjs
?? tests/ip10-a-r01.test.cjs
?? tests/ip10-a-r02.test.cjs
?? tests/ip10-a2.test.cjs
?? tests/ip10-a3.test.cjs
?? tests/ip10-a4-types.ts
?? tests/ip10-a4.test.cjs
?? tests/ip10-b-types.ts
?? tests/ip10-b.test.cjs
?? tests/ip10-c-r01.test.cjs
?? tests/ip10-c-types.ts
?? tests/ip10-c.test.cjs
```

## Proposed changed paths

Status, path, raw SHA-256, expected Git blob ID and mode. The preparation record has a self-reference exception. Its final values are in the external report.

```text
M  CHANGELOG.md  10895ed9dd67dbdb96dd43fb81703d90c000e64d821901ed0501c271b5bc7d65  b6bd1f4fab38acd3e13ed35ecae88e7ad6cda8d6  100644
M  docs/DEVELOPMENT-STATE.md  f18cc062a2d6b69788d52c467993462608947e173aa688ae98ee5c161a44ae99  2cb480fb0197b066124ecaca2d994edf10684bb4  100644
M  docs/IMPLEMENTATION-PLAN.md  972486f4e28f107084ac1b58080d6175aa698cd83df2ed7de20865e3ab044ace  03f61844d410bae89a83ea4f2ba7e56cc9c63650  100644
A  docs/IP-10-A-COVERAGE.md  d63cc3b69130a4afddd42e2705ff565221642159c1085467c77bae1697c46290  a8c4489c6cc9b54b836571896010d950b06db0bf  100644
A  docs/IP-10-A1-COVERAGE.md  f492ab15092e892e72214afc1eba09eae706218e0a9e0518706be66460a8fb22  4257eabcb0e32380df2c38e1e10f61eac695a828  100644
A  docs/IP-10-A2-COVERAGE.md  c94435dfbb3fa0d984040dbe8a228fa6bcf7b5ededae15168429f60cb68e3b2c  a5b9a8f91563e4a475eb7f87d74e9eca521d21b9  100644
A  docs/IP-10-A3-COVERAGE.md  d9e9cacd51ef81e38dd8bf698cd1ed1c8a1fed35a6b81d89790e8a163abd27d4  b98e3ce41726acb9554825e8cba38f960545e2ab  100644
A  docs/IP-10-A4-COVERAGE.md  12f8d5bb002e0f59a9467254253ef9b179133fe11d7d537f21bc039988c6b7ec  9c853770d6437a9a170c38110485dd5851309dd0  100644
A  docs/IP-10-B-COVERAGE.md  87aaffae825c5a1c0d8d1ec5dc252cb79f32463d4441b59840bcffda60ac35b7  398eafe0b107e43a9b1e2609de2071933ac4a9a7  100644
A  docs/IP-10-C-COVERAGE.md  25366c210ee6328a5f40b78db9e5964558a08f5ce46cbea3064f58bbbbb4cc73  af8b2559382e7952ad25c6e569b0d93c05457a15  100644
A  docs/IP-10-C-R01-COVERAGE.md  2eadb258a44777a3b4b80f919fbe537c94876f3b8baff86a780b58bcea1398f3  6af9fb38caa14cfc3534794cc159e45796029e90  100644
A  docs/IP-10-CHECKPOINT-PREPARATION.md  SELF-REFERENCE: see external report
A  docs/IP-10-INTEGRATED-COVERAGE.md  92a80549529a61e0c5dc766ec868a9612ac699c2e963be5aa7a7d40d19031eb6  67eddcd3cc7daa163022b40412e7a6b78dc57804  100644
A  docs/context-engine.md  d77e9048850f191298dd7936c5303e7f3909e02a3c41088d762ac578c32c4ef2  63e58dc7af0d139c4aef05ea50235d438e4a89b6  100644
M  docs/database-integrity.md  d3b3aec0ce8d6c4ae97bcc024bc419671345f7a718aea0ae09acbbd1c3ad5588  7316416f3ef3c557133c9958ce0fc37a3c2b8087  100644
M  docs/evidence-verification.md  5c67b8001136ac9cd832a82e2959192621d5de5946b7a736f01c211ad86b0c5d  62913ffa9d98530b76b707da7904ffcab798c987  100644
M  docs/graph-engine.md  fad8410f626dce4592bb2c9c14ca964d420e134d3450f38d273d17fef83d88f1  8e51cdc74bc52a12a13a28b842a45b44cfee1532  100644
A  docs/prompts/IP-10-A.md  c800c88569ee4c80979b17189397c2b1456c46a3c737b8aab1732d627e4b13c0  adcafc484fe83e49645deed0b9de804cf18bba63  100644
A  docs/prompts/IP-10-A1-R01.md  9161b37f1d3d46254a503f426ee23619a9286350bbc2e2a1c068b2e59f761eca  9dfcee2a226845e54ab71bce22233e1e54f6b3fa  100644
A  docs/prompts/IP-10-A1-R02.md  4f14a5a4f70807bb3a3326b629bef38018ccda74ce8436facee760ea0093660b  ad995f13add1fad4532533d1c5813fab6e3d8b51  100644
A  docs/prompts/IP-10-A2-CONTINUATION.md  aea7f7d40b735159f7fa4cf9974d9bb74c9956770863ae6a9fde74c36a6b6a40  48717509df2f29401add52f19b94f167146396b3  100644
A  docs/prompts/IP-10-A2.md  3703640184d501dbd4d8affadcc4f8e4cd307af01f382021e9b42632b2aa07a2  9727c14b3a15023e44f99cfaeade02bfa287392f  100644
A  docs/prompts/IP-10-A3.md  a317f9e5bee4269d98d5deb557d25148ca7d5330ada07a8394968095945c1e7f  768c60df4028bcd4c374f372180d4d3d00585f3d  100644
A  docs/prompts/IP-10-A4.md  a3696fef69319d2ac7bd6f4b6c478c6030731e301461933b55af0d4b893127d9  c3b6c887ae7f64331b81babc37eccd9d07b57b4d  100644
A  docs/prompts/IP-10-B.md  98ea7bd0042dc4ec247708b74585c81fb87299a4d54bc789956a9a185d4729cf  59bd61410c1fe9548cace6b473c5ccf948f19f61  100644
A  docs/prompts/IP-10-C-R01.md  c0959ab633a28b95aba55d4c124395168a60d3a4b19df83320b1693cd0282cc0  de97c6da792b50f6eaad0fbfb53b784b4571cf33  100644
A  docs/prompts/IP-10-C.md  e69ebebe62a294b873ecf0d2f27a16ace78cee883f1520c756b3fe6dd65b47a2  288c800c33ae15ec02a69832baaaa677e9cefb79  100644
A  docs/prompts/IP-10-CHECKPOINT-PREPARATION.md  c63b7357a8853200d87f6fd31402d09ab7f1302ca6777889522100def6d61eff  9d0fd3ff570cd6e16ae8a8c466fdf5e92cd50f89  100644
A  docs/prompts/IP-10.md  09ffa77f6ffd4e898dec91b6361b28d5a39d77eaa7244d2ad3bdfe3511ef1e7f  6f7a02dc118688e337647aca5ae58bbf3d4b470d  100644
A  docs/reviews/IP-09-FINAL-ACCEPTANCE.md  842f771aadfd42395e7028d8d40997d61cb8cf709480d4053fc183afe10b5203  3ed3f04bcf6ac59006641735b236258c5fbb82ef  100644
A  docs/reviews/IP-10-A-FINAL-ACCEPTANCE.md  6c0bec58d07dc32090c868b3623ba994813e0ecbab90b1814f4b2207b0ca6070  152aca3b1922035f45e901cb393ea40f97c0b6a5  100644
A  docs/reviews/IP-10-A1-FINAL-ACCEPTANCE.md  2c4edf7550671a84d5aa288edff8f4412db4d95c9492d04f4a893a7cd79cc4b2  8e74c8e40472147d9a85e787222c9ee7a04108fb  100644
A  docs/reviews/IP-10-A2-FINAL-ACCEPTANCE.md  f8252031c7bfa61fa8377e8fefa544ab66243d5c9da2adb2ba81842f7a76ba2e  7c24854fa99c004992a8b045a968f5aee6428b54  100644
A  docs/reviews/IP-10-A3-FINAL-ACCEPTANCE.md  47ea83f903c714baa417c50effe40e4543d3111247d69efbcfdf005afdedc490  859850707291e366c487f925bce8cc1bfadf2066  100644
A  docs/reviews/IP-10-A4-FINAL-ACCEPTANCE.md  8bf11a165821480350d706d61c45efd520e712312738a0682e558d7017785ee3  dd38e0a21b4b8c1f1dfdc4f54c673148be2e425c  100644
A  docs/reviews/IP-10-B-FINAL-ACCEPTANCE.md  526d13d994b2886d802e24fa3ef2c85b35f02520a263e8811e554b3bce844db3  a501673b2a8bb3263ed505f686091373b82fe94b  100644
A  docs/reviews/IP-10-IMPLEMENTATION-ACCEPTANCE.md  c8fcb7b01b2e1609051f9409da752cb1d8fb7844d447344be37e1ebdba19b7f7  d58dcfc92fabf48d8b75182114cb98ca8c1acbc4  100644
A  src/context/budget.ts  28a5c97bde150e6508920be070b9816b89c3931d0748aba182fc6c8d0118c9db  05e0b74211f40a4dd9a6439c606c680ef7e69c8a  100644
A  src/context/claim-types.ts  7e8d15a1407396e3a5982df120f4078ab7b471f6ffd9daf4e50a6ab8dafe4e7c  e50cddc5fae908dad794bccd4097356a63ba0d25  100644
A  src/context/claims.ts  686661e404617d19cf02873d707d141859dfa5dd1d2b6a29b6c2ae955da9edbb  5eaafe4ba2b33c4a5598917a5d04d6a1f4a53856  100644
A  src/context/compact-json.ts  946be40665978c4bf5b31463fa323569ea1246f69e64edfacff83841c4b769fd  a2a4e96bbd1e65767f7f7e5f1a1105bc9bf1925d  100644
A  src/context/construction.ts  a6696d0b6faae16e4b330cf9804fc6a1b6055a2113a3a5c98793ce959708e6f1  cfa9708929a1b6cb2be1c45db60f387ed067bbe8  100644
A  src/context/exotic.ts  9338a9d6e3dd458202b4e07b8395ef85a9f36c115ffca5327749272e3884b650  a064a51d72ccdffffe1ec26cde0b80c989a062cd  100644
A  src/context/index.ts  5fbb8eaa3cb8eb9235a2216aff31392cdbd0e22f0c1872dc9230a1194d6520ea  fed1a6bb9bd9847c4152d980b12178f277c2b5a0  100644
A  src/context/owned.ts  ab9a42279705b7e4a3338ccef85875db491ba58d05399c4103dac3af474a068e  d5027bea4d6710dd70de720adb857a8c0fa69025  100644
A  src/context/preflight.ts  646f6f75df92c351bdc695d70e8f2326be95d0fb7fa9efc5786e3bc78b004b53  5abd4b7509d6d109ebbd432f258a17fdd5b4755b  100644
A  src/context/query.ts  c85825fdcab859fe4cd7ffeca65908ae2580fbab307c78b69e289edbffa31af5  e6b45e5859dafdcb6d47e858309dee1762da9a50  100644
A  src/context/resolution.ts  444cdea6b3bdaeb0809656c121585402d734236a81127b9313defdbfd613cbb0  e2e8bdaed8b276b03b8197d280201d7e6bb74709  100644
A  src/context/result-admission.ts  f4aa0aaf8307117982b20b3ef0187d0349841803f70c0fc3a052da5f1ee11a6f  cb6684a70a7b8af1a921fe2f5b5063c26522d9bf  100644
A  src/context/selection-work.ts  df593349e862d69f981fbab9534574df0bbf7473a3aaf38d2f045b393a397366  2eaef4ed9cf2c5bd4cb5e8d9a5402f7cab3f1781  100644
A  src/context/selection.ts  02956557e620ec34d587a9837bd0fe847862f5204b20c05833a376bf13dd0a7f  6aa495da1c9f8a75f9bf1fe9a5dd23aa40d820cf  100644
A  src/context/topology-admission.ts  c6979f4d95c883cb3067f5f43e9028690a91f99dbc1cf9f62ea16a4752d56a9d  a63fbf6d2233266d1aff8299f4699e88ffc34084  100644
A  src/context/topology-policy.ts  3b60c4540ab10b42500f12f8cb7cd0e31798f002988e4e99225e9da78463a372  c3993a17faad2f2f10d40e1b4cb5d315e88dc62b  100644
A  src/context/topology-types.ts  33022426dbad33ba15a78eda90480664817e835ae4adca076458f140d0fa4401  f4e54324ad4e4eab6e57f4c3faa5ec469c112d63  100644
A  src/context/topology.ts  840be2fbc9327694c385e774256a249b5cf4da2dca1714212058b0f5e50fe4a9  51390ce530c162b75076d706f306842b41f84e65  100644
M  src/database/integrity.ts  cfc23c3457973e0ed34a1074005222cb4bb4cca72a143002c6f9c9e18ba6b161  19fd0cb4bed52595ba3b9e3621b19c0f4997e9c5  100644
M  src/evidence/budget.ts  44c6e72437ae2d0024ff2e784972facd7ad79d0befab8c2049ed875375a9b12c  4e097b54d53bb0a2a55023df4b1313e367c64e7d  100644
M  src/evidence/freshness.ts  d1dc8c5d0e7645f59eb71bb1d73fc4b042b5a6ec3042eaa4454200869cd5b31e  22339c544bae18ba358dcce65b2eb36e73d22305  100644
M  src/evidence/verification.ts  4fcebfb2ad8fda3a1eb287f13e407368f3aebb8eddb79bca39bf44e6ee03d4f6  5d12e02d5ff020fcddf0c6b984b3e85d4d889d2e  100644
M  src/graph/index.ts  2cc044f792cea92a36e3b029902950e2ce8a2dc25564e590b9979504aab3291e  c6cb1a634a1e4996de120be2b65b96cc841cda61  100644
M  src/graph/merge.ts  80eeafacaf3c94651d5e24ee1cf32977ee622bbf540f407d564b9368f7880fd9  4d2f00c7f5cde596e0d29a25152ecdae9889e6e5  100644
M  src/graph/nodes.ts  d27ef6ce19ba0f75823f48ad9a3d33ecfda115801c7edcb42dd540d6c677d0a7  75cf6915535b4f5936522959caf90135e177b41f  100644
A  src/graph/traversal-core.ts  7cda5ec563e21e9f2516fa0068dfb9955f31cc2e557aa2bc3cc0d50158484aef  d2110879af8bf076bc980f98dbb141c6ca77b66b  100644
M  src/graph/traversal.ts  74acfc1eed33e44a7580e6129c49e35fb5797b3ad212a74ce5318491ade23cb5  d798bcf20833e977c2df5ea311fe90b68b349f54  100644
M  src/knowledge/index.ts  a11920e8e30afbfe452dfae5a26627a8e02c28a9a4968ccf219fceb2f509890f  fd5fe9f5d5055741873f50bf3f4a5243272147c0  100644
A  tests/ip10-a-preflight.test.cjs  c418d0da0f45e3f8dd43eb03bda75bbcb314428269f0d8ab3992604f449be134  d9f45b4fa0ecffd5082ca8766cecbd49b2902cd0  100644
A  tests/ip10-a-primitives.test.cjs  ec89587199c69256088e0be792ce4f1dd1c7a25feba3e0f79c2c9eaa1352f1b7  4c04ee464ef53e50bcf5f8f0e0165e355a6124a0  100644
A  tests/ip10-a-r01.test.cjs  c0c4eb4d721ac55e2a9a51bf5980ad2481833ad3c75f3dc4a012284f3d44773d  b559f8689a616c8ad1a95d0619d4135356ca26f7  100644
A  tests/ip10-a-r02.test.cjs  96cc714bd1a061bd6a1a3591209cea57f333ca29e5a32db9c60addc46abd1390  032ca0e3367af45fd252f70d6f34d6db1b97d1bf  100644
A  tests/ip10-a2.test.cjs  98c1125e107e3d252f3d31ac3595aa2c1ff04fb74cb3447cd8d8176124f5787a  dbeeaefea7bf9bc35615c2a56442549e1e7ee40e  100644
A  tests/ip10-a3.test.cjs  13528fb82ea198572d8becd8ca710b070fa66324adac987ddb6c869100f4fca2  07cf4a1252d2b408ecd6f143ebc78e1a90c0a861  100644
A  tests/ip10-a4-types.ts  15e3d1bece326fca7c8a54cd6dd013b2da9e8eff78e8be04b837acfc23ae2960  e4a964f2db296e939ef89620dfa643d8b8eabcd2  100644
A  tests/ip10-a4.test.cjs  37ebbee194f8c8e41bccd0362f895eedbb9c4d374f9a0141b0c11489e543982a  8152175c10fae1ca2da9918d8cabce1a9db5afa5  100644
A  tests/ip10-b-types.ts  a5f1b7c86271d2d9e5fc76e1c582eb0323c747bea409fa07b6e422d5719223fe  eee989f9e0ece809e18a737c87786d4477b91edf  100644
A  tests/ip10-b.test.cjs  ec71b573797d3fca0c991a1f338bc64ab89c85c978e876b14bcefb5395d5cd7c  1c229f37df2269b6e4f4c857161e94b6a16b10d0  100644
A  tests/ip10-c-r01.test.cjs  f804c287db7b616fce32501238946d9ac1f70e3da5470fb02ca1a0d76f26e1de  f535471f987626d839707d97053b2e8a5c5d01ab  100644
A  tests/ip10-c-types.ts  d81bf64be7144dc8e8170c0f4fd8ee6553a08b19bc61e1179d8894ac97c557c7  b050761bfcfe5606941bc67787378cc1c2139478  100644
A  tests/ip10-c.test.cjs  7f64eefb5d63784d38c675e7258e1c8da6349c1866eb06b847ecf55cf3a6ed4c  d1a4e24991d9587283e7d7fb9a98864571c6adb2  100644
```

## Full final tree manifest

Path, raw SHA-256, expected Git blob ID and mode.

```text
.gitattributes  00c12521f547337f3e7d142abb0dfcaf26f624e3ef27ff1f20d714814e0b2b84  1b404b75ce861546a455a80ed60603f5d355c8a4  100644
.github/workflows/ci.yml  50ee7f0e349b4e8d838a615a89885d23e4f7ccf98441bb505d6f72fb281e34cf  74214c2ab74ebfecc1f926c90fe127c8f5c4f98e  100644
.gitignore  97cc075ac67f78a868194f38bf588a7e92fd9c2845cf10bd42ab3b33f7505c31  926c2f11eee89e531a13bfc85581d42dbd76f899  100644
CHANGELOG.md  10895ed9dd67dbdb96dd43fb81703d90c000e64d821901ed0501c271b5bc7d65  b6bd1f4fab38acd3e13ed35ecae88e7ad6cda8d6  100644
README.md  d4b74dfd9bc5fb57e837fd6384a676f74a9d0f06d1af0a5b2cdc3d80e1853038  c9833623d160c308c66904ea17cb0fb94dcd0c0e  100644
docs/.gitkeep  e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  e69de29bb2d1d6434b8b29ae775ad8c2e48c5391  100644
docs/DEVELOPMENT-STATE.md  f18cc062a2d6b69788d52c467993462608947e173aa688ae98ee5c161a44ae99  2cb480fb0197b066124ecaca2d994edf10684bb4  100644
docs/IMPLEMENTATION-PLAN.md  972486f4e28f107084ac1b58080d6175aa698cd83df2ed7de20865e3ab044ace  03f61844d410bae89a83ea4f2ba7e56cc9c63650  100644
docs/IP-02-partial.md  6c3051c8174950239e8b3d056b59ab44c4818fbf7fdc35e417a4f6e67e6b711b  44bd24c72ec93737882babaa3c6fbf3ef0b9aa62  100644
docs/IP-09-A-COVERAGE-AUDIT.md  d05b34e901e261fbad3321aa6899b356ccf521b9992cc2e6fc6d14a02903fe3c  f5491d1503f1d1cb3eb4cee296b57ccc75f3baea  100644
docs/IP-09-B-COVERAGE.md  a2358faeabc0d552328b4410cecabe6b05a7cb4deb85570df028a17bebdb85a0  b9609f93e162501f4a527e35bcb66ce16d0f07ca  100644
docs/IP-09-C-COVERAGE.md  f9cdf63738086b11f9801dd2398ca3928179f1124376be15342bf47601ec8f36  d59a911567f5c1fe6f2e526a62f5bd18d6120ccf  100644
docs/IP-09-C-DEPENDENCY-PROPOSAL.md  118440f82fbca798fdfe6a17b19a97bb15dcf40422444e38c8d6283ffe2be2a4  da463dfb180935c119e187a85c6fccaf35d1044c  100644
docs/IP-09-CHECKPOINT-PREPARATION.md  581428077a114e16b4442cd85e427c17940307ba4ecc5c0ae390d00577d169fd  5c56b247421951add74112cd82de87f7c1454d98  100644
docs/IP-09-D-COVERAGE.md  c6f0c9de85d9d3d7a77f485dea4f9c16370fb290395ea0283c536d4d68bb13c5  8427f1d738b88a0bb4a1e78d494f62a5f977a122  100644
docs/IP-09-INTEGRATED-COVERAGE.md  3f1850fea3a995fa85f8db6d894f95a2229b10412b4487f3d678700636c3eb67  74af980b790d7921c4b7b6ff15596ec94ed18417  100644
docs/IP-10-A-COVERAGE.md  d63cc3b69130a4afddd42e2705ff565221642159c1085467c77bae1697c46290  a8c4489c6cc9b54b836571896010d950b06db0bf  100644
docs/IP-10-A1-COVERAGE.md  f492ab15092e892e72214afc1eba09eae706218e0a9e0518706be66460a8fb22  4257eabcb0e32380df2c38e1e10f61eac695a828  100644
docs/IP-10-A2-COVERAGE.md  c94435dfbb3fa0d984040dbe8a228fa6bcf7b5ededae15168429f60cb68e3b2c  a5b9a8f91563e4a475eb7f87d74e9eca521d21b9  100644
docs/IP-10-A3-COVERAGE.md  d9e9cacd51ef81e38dd8bf698cd1ed1c8a1fed35a6b81d89790e8a163abd27d4  b98e3ce41726acb9554825e8cba38f960545e2ab  100644
docs/IP-10-A4-COVERAGE.md  12f8d5bb002e0f59a9467254253ef9b179133fe11d7d537f21bc039988c6b7ec  9c853770d6437a9a170c38110485dd5851309dd0  100644
docs/IP-10-B-COVERAGE.md  87aaffae825c5a1c0d8d1ec5dc252cb79f32463d4441b59840bcffda60ac35b7  398eafe0b107e43a9b1e2609de2071933ac4a9a7  100644
docs/IP-10-C-COVERAGE.md  25366c210ee6328a5f40b78db9e5964558a08f5ce46cbea3064f58bbbbb4cc73  af8b2559382e7952ad25c6e569b0d93c05457a15  100644
docs/IP-10-C-R01-COVERAGE.md  2eadb258a44777a3b4b80f919fbe537c94876f3b8baff86a780b58bcea1398f3  6af9fb38caa14cfc3534794cc159e45796029e90  100644
docs/IP-10-INTEGRATED-COVERAGE.md  92a80549529a61e0c5dc766ec868a9612ac699c2e963be5aa7a7d40d19031eb6  67eddcd3cc7daa163022b40412e7a6b78dc57804  100644
docs/context-engine.md  d77e9048850f191298dd7936c5303e7f3909e02a3c41088d762ac578c32c4ef2  63e58dc7af0d139c4aef05ea50235d438e4a89b6  100644
docs/data-contracts.md  dc83f111990d8adf10946c71d17739ca95f517143241b0dc70d56bf3dd1667cc  015d2fbcd20faa74a6a9bf52aa452996ce72442e  100644
docs/database-integrity.md  d3b3aec0ce8d6c4ae97bcc024bc419671345f7a718aea0ae09acbbd1c3ad5588  7316416f3ef3c557133c9958ce0fc37a3c2b8087  100644
docs/evidence-verification.md  5c67b8001136ac9cd832a82e2959192621d5de5946b7a736f01c211ad86b0c5d  62913ffa9d98530b76b707da7904ffcab798c987  100644
docs/graph-engine.md  fad8410f626dce4592bb2c9c14ca964d420e134d3450f38d273d17fef83d88f1  8e51cdc74bc52a12a13a28b842a45b44cfee1532  100644
docs/knowledge-lifecycle.md  2a7bed328c0ebf791047f50d0e6793b3e055d829b0c2026fbb028959a92d4493  a6db79c646fc1493f3631863f48e2e0a43adc094  100644
docs/prompts/IP-04-A-R03.md  c9b6908da6e6ee2f3b2dd7618ffc67ef019742d6b172034b989fefb91c3aee89  efb133feb0671163464a5ca723ba33dde8c47b7b  100644
docs/prompts/IP-04-B-R01.md  6e1ebf337d1b908cceae391dd78dc9db7b294d85e076bbe8b61c6a61bbb6dd6d  e7993b911390c8672a6403f016c79f543271592b  100644
docs/prompts/IP-04-B.md  79b2c9b5e57f478ce59bd1e048826ed0f40ff201a620cc895120997c47433de9  f81d140e6750a0c7a2635aea6e6ecc3ccd3fbe0d  100644
docs/prompts/IP-04-C-R01.md  585def1a639ab629f7f15d98f91bdc3cb5b47f355936f8d8f00ed212a3334471  ed50257e45fd06077d4f0f580a5d6c0ea6d7e792  100644
docs/prompts/IP-05.md  9b630a01ea93c2490ccee9e40bfb2387eaca97b022500d2fec11d4fb0e5cd2ad  5274945fa19dd441be90ab359c9785c7b81af3c5  100644
docs/prompts/IP-06-A.md  62c85f81b83793e78b3d05510c409d6d30941a2f0953d8b5a5e3b013497c705a  fa237cacc11ef97f8f85126f14ccd96033ba46b3  100644
docs/prompts/IP-06-B-R01.md  856c3520c9fa99ebf48bcd2a15b9299729619c48d7dc176a7e84e6c32526b0da  fcc3a017761a5b697e8960d210afac561ae833ff  100644
docs/prompts/IP-06-B.md  6d83a507d2e769f3d83f7b4682f1e5465e0112ecddaa95ea005fc26422138376  a9764f8e16b2bf4622dab7b13230af3564e8dcad  100644
docs/prompts/IP-06-D-R01.md  3f4265980b336f378e42a44e9efb5eb000588e3c207789c700ad699626ede5b6  d51d8119cee6a3ca6ac4dc2db3bf74e08c31f1e9  100644
docs/prompts/IP-06.md  79da61f74462a8ed65253d5289301a7efbfcebd7384f6c9bbaae10f5ecbb3df4  d480458bc14e2fb07e70f66920cb7a9883e0b8d6  100644
docs/prompts/IP-07-A.md  39dbeecb191e5da96865021b4218d03d310429c61cbe9275a8d0cf27c0eb5a49  e4827aec9f8dba7d880de3863d9ed738c875e58a  100644
docs/prompts/IP-07-B.md  cdf14a2bca7566d246f2119a5b0bdcd66587554a3f93d5771718f98d61451eb5  10e0aef9990dc6c106db2d83ff4d58df2c5ddb57  100644
docs/prompts/IP-07-C.md  7036d3cbf1f45b72d3c8e692c152b4aa395a7df84f23473ebbcd16cd4283d8da  52b6711ff88cc296749bc47f56f260a9666b2625  100644
docs/prompts/IP-07-D-R01.md  4612259d935b3c114471896fec6ad1e369c83330fb070bb6f67d95c677100416  f7f7ede0231a5d2bbd7c4fbe609f9c581c51ed52  100644
docs/prompts/IP-07-D.md  bb5330c5dbe8b4b507e64eb2dfff6ed908b0feda253ab28a054bd3c78fdf6ae3  b944642acc613ae78329cda918060a5a0f6c9b03  100644
docs/prompts/IP-08-R01.md  b1e98bd7fc7df027d3eb6b41ecc2ef691d9e4c2748bb07b8c85b732fed436b2c  248c2b2b11e30ecb13597b8aa2401e1b545432c8  100644
docs/prompts/IP-08.md  030276c2f7fccf1a6a40d9887fa6fc6dd08fa4d8232634c670a12a72248a7535  f22ae6ed3b7f840558119c852267d9f0061c31e3  100644
docs/prompts/IP-09-A-R01.md  2c9c851cef169ed6f602ee427e367bf43787c905e5a74acc14a60b27ba095c9c  81614f47bd7686fad6b767a4b812d27c2d1df28b  100644
docs/prompts/IP-09-B-R01.md  3d55b0caa771327c87b7a1fe314b0633c2df425c3984596c0cd17ce23b864800  d05e1603290043d60892d2ed3a5c48c602816b4b  100644
docs/prompts/IP-09-B-R02.md  00d2b7f6c6934502ae2fbee56e4d8e0ef912e7e2cb0d785b426a8114829a908d  535e1c6659a1f8b7147034def28669b453312e4b  100644
docs/prompts/IP-09-B.md  c9fe3b2a5b7b72d900a523f9446b0b0f83bff707a5bb9191080c6bf2ebe92c7b  ef8ad0c685bdb28a282c44b30803f91aed10d93b  100644
docs/prompts/IP-09-C-IMPLEMENTATION.md  1ffb0e23e6dd77120587ea2d2f1ea7e2b28012b726510f56e1c4402f6091faad  6423ff7cb3d6aa68c4922c2da87355f024bf6239  100644
docs/prompts/IP-09-C.md  11f269d2f8df6d52f45c33af977f8df3babb61410716c21a8985bd8be5fe956e  46417d089883b83f1da1c017911c1b3248dab956  100644
docs/prompts/IP-09-CHECKPOINT-PREPARATION.md  29cfd0ac18f2e89d9ae5a2483a09dcc4f7bd829651000f18f4fb2d776f79945c  df353441f093ed8873c4e67c7151caf9c738c296  100644
docs/prompts/IP-09-D-R01.md  ad6adeeed6112b343b3bce8f547896364bb161bdac34ad1ff017740edd57fe6c  ee88d605197760673496b82e79ef7cbf3d2a6bec  100644
docs/prompts/IP-09-D-R02.md  dbc180b4f2913aab8e30775a68e2293762b2c17e9af6d05cf05213672fae765e  e3140db756eceaf03bfc2802d300c04ddbc04fa7  100644
docs/prompts/IP-09-D.md  3077a451be96fc98742e5f4f63c125b046ed4b25fa52e24d201811bb4310d8fb  c28dd7f4db740cb01b528462b9e1923cf98dada3  100644
docs/prompts/IP-09-INTEGRATED-REVIEW-PREPARATION.md  75ac11c352cbc7d241b74a9cf23d5d544573e3dcb960dd9c8ffdd4a8abb4f9f5  bb2695956042f7d933875cfdd76aaa1c4bb74818  100644
docs/prompts/IP-09.md  3ab02d05e7221ba2c724cfe8d95e29643313c97077b643615069f5f8d56f4a3b  8da67b6155ef6302a7c4b0a8094406157f33f992  100644
docs/prompts/IP-10-A.md  c800c88569ee4c80979b17189397c2b1456c46a3c737b8aab1732d627e4b13c0  adcafc484fe83e49645deed0b9de804cf18bba63  100644
docs/prompts/IP-10-A1-R01.md  9161b37f1d3d46254a503f426ee23619a9286350bbc2e2a1c068b2e59f761eca  9dfcee2a226845e54ab71bce22233e1e54f6b3fa  100644
docs/prompts/IP-10-A1-R02.md  4f14a5a4f70807bb3a3326b629bef38018ccda74ce8436facee760ea0093660b  ad995f13add1fad4532533d1c5813fab6e3d8b51  100644
docs/prompts/IP-10-A2-CONTINUATION.md  aea7f7d40b735159f7fa4cf9974d9bb74c9956770863ae6a9fde74c36a6b6a40  48717509df2f29401add52f19b94f167146396b3  100644
docs/prompts/IP-10-A2.md  3703640184d501dbd4d8affadcc4f8e4cd307af01f382021e9b42632b2aa07a2  9727c14b3a15023e44f99cfaeade02bfa287392f  100644
docs/prompts/IP-10-A3.md  a317f9e5bee4269d98d5deb557d25148ca7d5330ada07a8394968095945c1e7f  768c60df4028bcd4c374f372180d4d3d00585f3d  100644
docs/prompts/IP-10-A4.md  a3696fef69319d2ac7bd6f4b6c478c6030731e301461933b55af0d4b893127d9  c3b6c887ae7f64331b81babc37eccd9d07b57b4d  100644
docs/prompts/IP-10-B.md  98ea7bd0042dc4ec247708b74585c81fb87299a4d54bc789956a9a185d4729cf  59bd61410c1fe9548cace6b473c5ccf948f19f61  100644
docs/prompts/IP-10-C-R01.md  c0959ab633a28b95aba55d4c124395168a60d3a4b19df83320b1693cd0282cc0  de97c6da792b50f6eaad0fbfb53b784b4571cf33  100644
docs/prompts/IP-10-C.md  e69ebebe62a294b873ecf0d2f27a16ace78cee883f1520c756b3fe6dd65b47a2  288c800c33ae15ec02a69832baaaa677e9cefb79  100644
docs/prompts/IP-10-CHECKPOINT-PREPARATION.md  c63b7357a8853200d87f6fd31402d09ab7f1302ca6777889522100def6d61eff  9d0fd3ff570cd6e16ae8a8c466fdf5e92cd50f89  100644
docs/prompts/IP-10.md  09ffa77f6ffd4e898dec91b6361b28d5a39d77eaa7244d2ad3bdfe3511ef1e7f  6f7a02dc118688e337647aca5ae58bbf3d4b470d  100644
docs/reviews/IP-04-A-R02-REVIEW.md  3f700bc385dffed11b6ec5d85a11e49338532b373c849dd64883959cc39e5f46  99fcd6d2b0ac8e222d9d0f5f3ff66ea0439ec870  100644
docs/reviews/IP-04-A-R03-REVIEW.md  4769836cc5e6bfeade348e2c51cbf5b81ea13115abc5b59de2b1fb7b2331c28c  9f58900a5c2821b4189724224c8ba8fb5350dd14  100644
docs/reviews/IP-04-B-R01-REVIEW.md  771b383be1eaca2127b8951162cb2d51286eb8bad9fb202a39db8f687e71a6ac  741dfc4a4fa58e68720a24b9afae5fa41e092950  100644
docs/reviews/IP-04-C-R01-REVIEW.md  67d6806e80c33127a9a7657527070d43dd8ffc3f29b3ddfc16b8fa9845f7804b  71e1f2c700c9c78f65151dcc4810a553fa78f399  100644
docs/reviews/IP-05-R01-REVIEW.md  89746369aa02cbbace743b9997f71de2ff458605f0f66f4be217682dbbd6bee3  ed1e294d79968caed863530f2d2c921b31526585  100644
docs/reviews/IP-06-A-REVIEW.md  5d8ca62050d2dccce5e54cd7b7ee5e1551437ca49a40957126c76d7ce94f4f3e  f7110ba8d5d9bc380f068150499b0b3fd56a0083  100644
docs/reviews/IP-06-B-R01-REVIEW.md  5b5d21796d858fd672ca286da60408650a5dd2a154eec57b9766d8c902ddd00d  8b481a391c294bf0afad1d604fac7216db68c581  100644
docs/reviews/IP-06-C-REVIEW.md  95ce42c2640542dd069762112a74bc0a66b95971ad41ce43293eb1f5f24d5546  e95532a7976a185b8b523b5065f4296f825c6468  100644
docs/reviews/IP-06-D-R01-REVIEW.md  353b28d66529bb2db5775742d32aad8f519e73fa1872eaa5967a7aaa3a0499eb  43397e354cd2c0b081035abd7c48c663936ee53f  100644
docs/reviews/IP-06-INTEGRATED-REVIEW.md  85d8ce1d28dcb80df52a8a639e430ece232b0cfdb0cde82bcebd553504fc8746  7f9bfb822a5809913bed0c85b75c9d05180a1bd3  100644
docs/reviews/IP-07-A-R01-REVIEW.md  bfb186b425f2fb6c7d119842f19ded94c9c2b08c56f8c15a8240de1a92183ab2  4b09df077505f380f406e803774ce0629f9ed405  100644
docs/reviews/IP-07-B-R01-REVIEW.md  8ddc1e869a474e47de91c0b28aa51dc5f961824a777bb274d35ae4804176a34f  4dd1390dbf6a93bcb3cb0a76f5ba4590e84d610b  100644
docs/reviews/IP-07-B-REVIEW.md  1ad36d4ef6871b20c3456ab5e85b1dbbaebfb3f91bb20d83bc047497dad20989  a728c1e149e285a28c8f20b7c7189a2601e3118d  100644
docs/reviews/IP-07-C-REVIEW.md  668f8a2eff97f61d73a9c8c0ffdcb849ce9163dc1820d5240499b632b9f149d8  c8ce39bf328fd0444b9205adc3ef2e7227f1261a  100644
docs/reviews/IP-07-D-R01-REVIEW.md  29416b96a7541c184fef220b9fd371d875654e0cdbf830f662c355492dd2cac0  f1f1c23d904129e6cd722dc912f381c616f537a3  100644
docs/reviews/IP-07-D-REVIEW.md  92a3936166228de6890172b302af7f50465839b0b83dfe95194f55ffba3a961b  21b072604ed40ff5a560b5467998bafc81f8d501  100644
docs/reviews/IP-07-FINAL-ACCEPTANCE.md  84a2c488d20e8265ca677279452fb507df7ef0984c87ab959bb87d030b2a2e7b  9d0f26bc6f780b1d9eb141e375c84411077d1ae4  100644
docs/reviews/IP-07-INTEGRATED-REVIEW.md  b918c78eb66f363facb8621e08b25a50c6789e05f5dce33b680f52610de0bf64  ba608440aa55acedb8beb19b6abb4113c6140c68  100644
docs/reviews/IP-08-FINAL-ACCEPTANCE.md  cdde42508fe3d645c9cacf0505f023ec9e10286e8dc603e07b4b5838db5ffc7d  c69fde45bf93bc6f9fdcd4c1be498458bd16cac5  100644
docs/reviews/IP-08-R01-REVIEW.md  317243bf91fc775f504bd9829820626ce8434f5f60ee299434ad52904685cfdd  0689902fabe08ab363f7b19f6681259b45a9424f  100644
docs/reviews/IP-08-REVIEW.md  0441531497b6f668e9c0050d2f0cbe533081b45fc11ebb6b6b88b6726b101d37  166bfd7a72f2c9004c4d0f246ac7ce9dbb7fc99e  100644
docs/reviews/IP-09-A-PRELIMINARY-REVIEW.md  d93734a5c21952694b5d406982ff5df7845a875b408f213e50e9602d8b455db1  94d924733820b52eadac5f121e20afe7efb922d3  100644
docs/reviews/IP-09-A-R01-REVIEW.md  5d0e6877ec06307f8c9330c2499907f74f9dbcc9a06c0b749fc76f871e821f8c  7a92eff4bc4dbc0d75ceb83d14123295ff6d48c2  100644
docs/reviews/IP-09-B-PRELIMINARY-REVIEW.md  fb3a56105873a3123e25151572c9f9dfd46a1e38ae27d6ea32cf2f2b9e6668a0  2e987a2a729268079c89315561d50829f71a6180  100644
docs/reviews/IP-09-B-R01-REVIEW.md  df6d26a33107ab8678fcaefe1f5a911bfbd239f02d1c76e765601e47197ccf64  48d91936c367fdab6ed9ee4da9578463a6569c48  100644
docs/reviews/IP-09-B-R02-REVIEW.md  d95812227a2ca6851f80b789a119bff5535f7f4942e21a5694153d37523cefda  2d96fd7fe84fc0df3f3f806184a3f9e92dd4d2a2  100644
docs/reviews/IP-09-C-DEPENDENCY-PRELIMINARY-REVIEW.md  a22cd3ffd4d60873872b3afb5950c5825c71c81a79fa2914a5083a5307433bb4  08e10a9ed8b0617d37cefea7c35237ec49a33a2d  100644
docs/reviews/IP-09-C-DEPENDENCY-REVIEW.md  03fd745590c3555921bc4c0cb6290dfbbc4ccd2d0fe6a35a766332a3732deea6  21751609cb6284d5a9cf9b4794fcaee523781f20  100644
docs/reviews/IP-09-C-REVIEW.md  aaa44d6bad5b76e41ba484f1cf3dce34d1ea4d9b35f3fe49078934f511380656  7a4352f9106b6dd5ea000adcdb75824b67fb6277  100644
docs/reviews/IP-09-D-PRELIMINARY-REVIEW.md  dfeabcc2b23c5ce50447d57f4619db3b18893ee7cbd93593b77a6e6da3f78a44  6f02399c9843d09964260c23476ba48759f03403  100644
docs/reviews/IP-09-D-R01-REVIEW.md  d997e44532c0870c6ae5d0fc65683ccd68d86ae0eee3d557ddb28d9868d37e94  6014551eb0071d392db6ec7773ec6584b244abbb  100644
docs/reviews/IP-09-D-R02-REVIEW.md  1e82ab44faa6921d282b217c7f9b0db7d79b190fa3587483501480545b4f3963  5cdc7f6bb76f3f746b944413d51b0e97fb08b215  100644
docs/reviews/IP-09-FINAL-ACCEPTANCE.md  842f771aadfd42395e7028d8d40997d61cb8cf709480d4053fc183afe10b5203  3ed3f04bcf6ac59006641735b236258c5fbb82ef  100644
docs/reviews/IP-09-INTEGRATED-REVIEW.md  65ea4c302e9947d3534500a94e0d9fb02126bd18d0b0ef001365e6b3a38f51cd  ef4f945ecfc2738e66e11c75d94ef0faf0e54c2b  100644
docs/reviews/IP-10-A-FINAL-ACCEPTANCE.md  6c0bec58d07dc32090c868b3623ba994813e0ecbab90b1814f4b2207b0ca6070  152aca3b1922035f45e901cb393ea40f97c0b6a5  100644
docs/reviews/IP-10-A1-FINAL-ACCEPTANCE.md  2c4edf7550671a84d5aa288edff8f4412db4d95c9492d04f4a893a7cd79cc4b2  8e74c8e40472147d9a85e787222c9ee7a04108fb  100644
docs/reviews/IP-10-A2-FINAL-ACCEPTANCE.md  f8252031c7bfa61fa8377e8fefa544ab66243d5c9da2adb2ba81842f7a76ba2e  7c24854fa99c004992a8b045a968f5aee6428b54  100644
docs/reviews/IP-10-A3-FINAL-ACCEPTANCE.md  47ea83f903c714baa417c50effe40e4543d3111247d69efbcfdf005afdedc490  859850707291e366c487f925bce8cc1bfadf2066  100644
docs/reviews/IP-10-A4-FINAL-ACCEPTANCE.md  8bf11a165821480350d706d61c45efd520e712312738a0682e558d7017785ee3  dd38e0a21b4b8c1f1dfdc4f54c673148be2e425c  100644
docs/reviews/IP-10-B-FINAL-ACCEPTANCE.md  526d13d994b2886d802e24fa3ef2c85b35f02520a263e8811e554b3bce844db3  a501673b2a8bb3263ed505f686091373b82fe94b  100644
docs/reviews/IP-10-IMPLEMENTATION-ACCEPTANCE.md  c8fcb7b01b2e1609051f9409da752cb1d8fb7844d447344be37e1ebdba19b7f7  d58dcfc92fabf48d8b75182114cb98ca8c1acbc4  100644
docs/reviews/ip-09-c-candidate/candidate-package-lock.json  b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  9eea1ae77fbcfdb39dae4cf287ff13d0ba27f5e8  100644
docs/reviews/ip-09-c-candidate/candidate-package.json  37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  d34ddf785882ef25f93436fbc2c76a3abeb8f2e2  100644
docs/reviews/ip-09-c-candidate/implementation-npm-audit.json  93eb553e3cd4b1ab44556f644b443c40a0ad49df80a90defc7c51722a0d22d66  427e840740013053be8965d03472e1b00b30f3d6  100644
docs/reviews/ip-09-c-candidate/npm-audit.json  93eb553e3cd4b1ab44556f644b443c40a0ad49df80a90defc7c51722a0d22d66  427e840740013053be8965d03472e1b00b30f3d6  100644
docs/reviews/ip-09-c-candidate/package-evidence.md  26d95dca1b56fefa4b01c4da5135218b4a0280f9ef78939b7c4094ad123d6b9d  02b37415cbc92587003e2d428e8182891448fd5a  100644
docs/reviews/ip-09-c-candidate/registry-metadata.json  b8b0033cd2aa1d708ca91ad75b01565d228cc365464fb205850a0b0f100df9aa  708db62ee9de1072473fbea452630ff93ec8629f  100644
docs/reviews/ip-09-c-candidate/sfc-probe-output.txt  e326b67c2e1201f6af6920c4cd5383b4ee5043c70c33cb32adba11a3ac4982f3  e87b8b48a0ea3e6c8e212287ecefcdfdc427e4b1  100644
docs/reviews/ip-09-c-candidate/sfc-probe.cjs  74637b215e7ce4df5f400ebbd17dc0e546eaf1b6997d1bceb9af02d87cd6631c  2cfbe618f572387cdd1a8f2179e9ffe653dc83c3  100644
docs/semantic-contract.md  d4672c73725338c973cac4d153f0be4690fe76ff69479b12378ee91ab8e1a0f1  f6d2866430eeed45a7ea6bf7e1733466a2240e74  100644
docs/source-awareness.md  a46ddd86ed416726ea4364fc2767c37b9c7bbbac585865bf9218b4b0e4a3cb22  6a1f49cfd8c74ddca0e66de846b9a1559dc7c663  100644
docs/structural-analyzers.md  8dfee3f7dd994d56b960bc3ea73bc8aa9e9d004ef6a6c1b202a2dc3033fc9351  42048010ffd14dc946e33df3ce38174783771d4f  100644
examples/.gitkeep  e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  e69de29bb2d1d6434b8b29ae775ad8c2e48c5391  100644
package-lock.json  b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  9eea1ae77fbcfdb39dae4cf287ff13d0ba27f5e8  100644
package.json  37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  d34ddf785882ef25f93436fbc2c76a3abeb8f2e2  100644
schemas/.gitkeep  e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  e69de29bb2d1d6434b8b29ae775ad8c2e48c5391  100644
schemas/api.schema.yaml  d0a04218ab095a5b833c3e0f8f6074f844b609acbce82078545256e4c9f29aa0  6c8e6c45e1b116d2784d29d39969605b558689e7  100644
schemas/architecture.schema.yaml  dcddac035d97e8e5e219a03267c8ef50cc6f749138b5bee31f258e133928ed5a  1c6731806905806b05de257a4b484328de14a373  100644
schemas/capability.schema.yaml  e8ae4da5199b9003f91fe40b6ae5ce4c2acffb88ff11866db2edfe95ae44fb42  0ce02741d335d3a1e1127fc1757cf187561e5ee1  100644
schemas/coverage.schema.yaml  bfb6b790bc3b28524b3c7cfb81afc9725bd095a946cf032acad9399b1cef324d  6754cf7e2e21a4ad6c730dcb64feca93439c996f  100644
schemas/database-mapping.schema.yaml  0484defe99baa671ecc5702a6e2987a7e9bb3900495d574e206acf5f4d623ec1  341053a277e718b6adebebd4c1b01feaf34f5069  100644
schemas/database-table.schema.yaml  4a44946d295cb96a0479c237c9f49a2dbde0a980e075213575e562b0d356d700  cecb7271a4392529034a32f64e8833accd31cb73  100644
schemas/decision.schema.yaml  9571ff0f2bbd1f4d12e9be1aebe3b603568d2b205500ddf997bb32bc0f67648f  957b295a42057e5e63c1e5d3d84e1f0a3692c4b6  100644
schemas/entity.schema.yaml  92ddddfe02c3803b1d201ddafa0a1eebab0da9a56e54a07ac5346028c466834f  44451e1364fd7b5b7d48e3af5ff21bba3a906691  100644
schemas/evidence.schema.yaml  7ffab47b93f71c02e077b9e10324da1fd7423ae8e6a5a7c01931edc351c27919  43b33227cdc4e79e50cb854503e092a814cd11c2  100644
schemas/feature.schema.yaml  b1aa9f5c3dee28538b5305e3e98e78299fc117d2a6818494fa1f655877d580cc  a56db605e548680d1a19104b387b09b817bb4adc  100644
schemas/graph-edge.schema.yaml  de3e5c8ffa2a1a37ae01739b0ada40bbc4ce29cedacd52bac7d9bea468b32283  e6639c3d9c02e207255d702ce9269938540ebe3d  100644
schemas/graph.schema.yaml  196177a644a1f0c7fcdb72c58b31fddebd1ae05bd96ef134829b36026b539b61  322589f5df5f1bf49e3c9a8893bd337676077a5e  100644
schemas/harness-config.schema.yaml  409e55627a4076d5a7c3aad5cdb9071e066fb85f6858bd82fc905557a670c6ee  aa0ded8cb084b3d428822cc1519cd966940ea403  100644
schemas/migration.schema.yaml  6d9ae00891749c04e667bb990bb1281867c3bf3f0c437c7e2a99595b11e55144  e92e80821dd62df95123aa2ab56e7265519cec69  100644
schemas/procedure.schema.yaml  c66fab21df59826add8287803fd569086fb81c1c9859e562974a1991b622e913  cfc82023a0acbd8cd25cb805e163bef14a70decb  100644
schemas/project.schema.yaml  085dd67e45dac944b1987b7778f572d0bbe30112ac6b478467ad900d5f454e1f  6d06259b773f80a3c563bb0c888aa11f4d46a32d  100644
schemas/requirement.schema.yaml  d4a267435d451d5aa7cd917a500c2e4041a0ec0300f54f5513c3ab39fbb435d5  066345d648f86167453bfb54108fd8c326ce6384  100644
schemas/source-inventory.schema.yaml  417de48aa1812393d90b3a566052fec73ae62ce17bc572b224c03d3b0cf5da7c  064f78088396be020a1200a07b4cc8532b578c33  100644
schemas/source-snapshot.schema.yaml  c58e7bf82a78fa02ec1a7f8bcf6f5e2a1498fa60bab67000bb470124f3fcf2a6  a022faffa40070cdc79234e037114f71731c8d63  100644
src/analyzers/config.ts  f9a1d510d797c3fa8b4b9d4d7ed3dbf086fe4b9f597a34a3e9c3153445c25ee2  10f8dfea626cdfb97b40974ed0bc65d4aa8a8d17  100644
src/analyzers/index.ts  3a034e61aa7d4e75dd640df3562e9a702fa177b2c66de3793ab5b09428a2b58b  1d175936f7a0fa37284246fc2ea2bbdbc1591416  100644
src/analyzers/test-recognition.ts  4b15091afd9ca06056c82917332904a76802d75c5b45d978ca503920e95b08e9  80242da3a57bb0bb144996b7218f035705b88534  100644
src/analyzers/types.ts  c699c74e0dcae459bcb811f70839165b518b62e2b2dde399430be22e0bdfb681  22be399aba0a9d83bed77318b0584969f8d01515  100644
src/analyzers/typescript.ts  b63e0e588325e5d87e7bece2a228181882a57ddbdb10d3a8c1f488a04074a85f  4f20d8acec0fa5701d2511aca32cbb49287c0721  100644
src/analyzers/vue.ts  d17b30214d6c24d528e56851142b0ebf7bf18bb5c001c1f930c65ad3cf74fad6  a4d394e383e0b15696808c23f847f318497ed2d2  100644
src/analyzers/work-budget.ts  16aab9588ae67dfb271402577daa17315b214ce283bfb9477cf022c731b3c87e  b76bee191c75c023d272c1c1c4652bea99d05dba  100644
src/cli.ts  4716d8e8d20ba1c407a4a244188d5445efae4b8f47cb8f231a280ab2bfc79bd8  d125b74b30a077fcd7b255744f5fa393360684ec  100644
src/config/loader.ts  7373426d47d17c274b014a3d88eca00c660accaf8136b09843c1e3e5f0865a87  e68379f52e4bbff263d6b34a6e11f8afaf329cc8  100644
src/config/types.ts  86a1706dd1a95254d0d56d62d5f64a44fcd7b7f4e0f20b4a03320e89435db2cd  9ab3495c752bb6b29fbf195e9a436ed1d94d8ce7  100644
src/config/validation.ts  f557872c7532938e6f75e79bcbc32fa7e386bd543004c4fc97056757c91c5cae  cc4b4799edc3521bb008ac367cc0de3606d19246  100644
src/context/budget.ts  28a5c97bde150e6508920be070b9816b89c3931d0748aba182fc6c8d0118c9db  05e0b74211f40a4dd9a6439c606c680ef7e69c8a  100644
src/context/claim-types.ts  7e8d15a1407396e3a5982df120f4078ab7b471f6ffd9daf4e50a6ab8dafe4e7c  e50cddc5fae908dad794bccd4097356a63ba0d25  100644
src/context/claims.ts  686661e404617d19cf02873d707d141859dfa5dd1d2b6a29b6c2ae955da9edbb  5eaafe4ba2b33c4a5598917a5d04d6a1f4a53856  100644
src/context/compact-json.ts  946be40665978c4bf5b31463fa323569ea1246f69e64edfacff83841c4b769fd  a2a4e96bbd1e65767f7f7e5f1a1105bc9bf1925d  100644
src/context/construction.ts  a6696d0b6faae16e4b330cf9804fc6a1b6055a2113a3a5c98793ce959708e6f1  cfa9708929a1b6cb2be1c45db60f387ed067bbe8  100644
src/context/exotic.ts  9338a9d6e3dd458202b4e07b8395ef85a9f36c115ffca5327749272e3884b650  a064a51d72ccdffffe1ec26cde0b80c989a062cd  100644
src/context/index.ts  5fbb8eaa3cb8eb9235a2216aff31392cdbd0e22f0c1872dc9230a1194d6520ea  fed1a6bb9bd9847c4152d980b12178f277c2b5a0  100644
src/context/owned.ts  ab9a42279705b7e4a3338ccef85875db491ba58d05399c4103dac3af474a068e  d5027bea4d6710dd70de720adb857a8c0fa69025  100644
src/context/preflight.ts  646f6f75df92c351bdc695d70e8f2326be95d0fb7fa9efc5786e3bc78b004b53  5abd4b7509d6d109ebbd432f258a17fdd5b4755b  100644
src/context/query.ts  c85825fdcab859fe4cd7ffeca65908ae2580fbab307c78b69e289edbffa31af5  e6b45e5859dafdcb6d47e858309dee1762da9a50  100644
src/context/resolution.ts  444cdea6b3bdaeb0809656c121585402d734236a81127b9313defdbfd613cbb0  e2e8bdaed8b276b03b8197d280201d7e6bb74709  100644
src/context/result-admission.ts  f4aa0aaf8307117982b20b3ef0187d0349841803f70c0fc3a052da5f1ee11a6f  cb6684a70a7b8af1a921fe2f5b5063c26522d9bf  100644
src/context/selection-work.ts  df593349e862d69f981fbab9534574df0bbf7473a3aaf38d2f045b393a397366  2eaef4ed9cf2c5bd4cb5e8d9a5402f7cab3f1781  100644
src/context/selection.ts  02956557e620ec34d587a9837bd0fe847862f5204b20c05833a376bf13dd0a7f  6aa495da1c9f8a75f9bf1fe9a5dd23aa40d820cf  100644
src/context/topology-admission.ts  c6979f4d95c883cb3067f5f43e9028690a91f99dbc1cf9f62ea16a4752d56a9d  a63fbf6d2233266d1aff8299f4699e88ffc34084  100644
src/context/topology-policy.ts  3b60c4540ab10b42500f12f8cb7cd0e31798f002988e4e99225e9da78463a372  c3993a17faad2f2f10d40e1b4cb5d315e88dc62b  100644
src/context/topology-types.ts  33022426dbad33ba15a78eda90480664817e835ae4adca076458f140d0fa4401  f4e54324ad4e4eab6e57f4c3faa5ec469c112d63  100644
src/context/topology.ts  840be2fbc9327694c385e774256a249b5cf4da2dca1714212058b0f5e50fe4a9  51390ce530c162b75076d706f306842b41f84e65  100644
src/contracts/coverage.ts  00ea8a0483ec3d2153bcfc5ad4c4584c08f913fa99fd81abaf1f10683a752796  939ef7fb8f5a3c527c1881470ce68de428d7e55e  100644
src/contracts/identities.ts  7916db779bf84ff7f81958165a9127f1b577742181b91902cb3b59d85f57aef3  e8022961f5ed51f674474c4cfa2e74f66b454410  100644
src/contracts/models.ts  eb23cd9cd60e414d114cfb784926eba7a7f1e7ada654066c62e343c17962adb1  e42b2c9208fe0ee931f26df6cc58fe5566e5661e  100644
src/contracts/relations.ts  d4c68723d73d03d9be254e936d6c4645b91478ee7e9dbb3c4531dfa0707e749e  0393eec71c89246d69b62e53e87cce7a9c91b5ee  100644
src/contracts/snapshot.ts  c996dadad2a81260ed4cd71023e678193eb4f70f422fe9589221ad56b0fe4976  05e9892206ab171bc25747c98d89a67432629d8a  100644
src/contracts/source.ts  8fc885c3740238146ad9bf42f8fbcf0a9eb2745a78870ae97769539f0fe0d4e2  86eab3e6482a4dc1f7e85b4ed7d48b9559c031d2  100644
src/contracts/verification.ts  4ea0fdefa8ea988f639493d2b95f1911dcc59219e3fcc98b820f41df8a0fd556  ca5de8388d53770c6d47886eb44b3c39b40104af  100644
src/database/integrity.ts  cfc23c3457973e0ed34a1074005222cb4bb4cca72a143002c6f9c9e18ba6b161  19fd0cb4bed52595ba3b9e3621b19c0f4997e9c5  100644
src/evidence/budget.ts  44c6e72437ae2d0024ff2e784972facd7ad79d0befab8c2049ed875375a9b12c  4e097b54d53bb0a2a55023df4b1313e367c64e7d  100644
src/evidence/freshness.ts  d1dc8c5d0e7645f59eb71bb1d73fc4b042b5a6ec3042eaa4454200869cd5b31e  22339c544bae18ba358dcce65b2eb36e73d22305  100644
src/evidence/verification.ts  4fcebfb2ad8fda3a1eb287f13e407368f3aebb8eddb79bca39bf44e6ee03d4f6  5d12e02d5ff020fcddf0c6b984b3e85d4d889d2e  100644
src/graph/index.ts  2cc044f792cea92a36e3b029902950e2ce8a2dc25564e590b9979504aab3291e  c6cb1a634a1e4996de120be2b65b96cc841cda61  100644
src/graph/merge-budget.ts  ce05dbe2e76a018ae825ea979d0b89f165cad1fec5a7b8a7318587a04aa3fdca  eb10e0cbfb4aa1832758a09b0737d68a21aee128  100644
src/graph/merge.ts  80eeafacaf3c94651d5e24ee1cf32977ee622bbf540f407d564b9368f7880fd9  4d2f00c7f5cde596e0d29a25152ecdae9889e6e5  100644
src/graph/node-budget.ts  d984e5203dfd1c2a7e31412a4cca5e7df2ff9a54c8d343facdda7c2789784917  11810631818a9a5f82b4b6be51f36bd4fa3c6aeb  100644
src/graph/nodes.ts  d27ef6ce19ba0f75823f48ad9a3d33ecfda115801c7edcb42dd540d6c677d0a7  75cf6915535b4f5936522959caf90135e177b41f  100644
src/graph/preflight.ts  598127577e21b0fcb5a829cfde9b61efd6a6b1fb2e7beaf0a25e5381c28a28ff  111e02c8eef6edebfc63d7a6bf14c52bdad91fee  100644
src/graph/traversal-core.ts  7cda5ec563e21e9f2516fa0068dfb9955f31cc2e557aa2bc3cc0d50158484aef  d2110879af8bf076bc980f98dbb141c6ca77b66b  100644
src/graph/traversal.ts  74acfc1eed33e44a7580e6129c49e35fb5797b3ad212a74ce5318491ade23cb5  d798bcf20833e977c2df5ea311fe90b68b349f54  100644
src/graph/validation.ts  dad87a88da62c170a24a411eef85bd053d56659964889434a700d8eb9373fa59  b134fe353257eb558c419aa60f8bb6a4889605c6  100644
src/graph/verification.ts  4be623bed9de41f50d92bf05b040aa0aacb3cdaeb25317118c8494ac4ac74349  2e62b1efeb13fd608aa3f55ff6041a75406cab8a  100644
src/infrastructure/errors.ts  1f6f5680a19465d360adeda321a02205f59e8d5cec13796c7b89043c0b077d76  76cf90b6ecf1c4daa5cb76df669c9f2607b3b4af  100644
src/infrastructure/filesystem.ts  22a66a476a3a7a6c48eb67e1c40d7dcd43393ed605264f9ed045bda949f0a620  491b6643444ecd680dc6e7f7fcd5f1cdb1235fb6  100644
src/infrastructure/hashing.ts  1cd4f366cffb53204bd3d22449340b42745e2e835c15c94ff2bf5e1aada29df9  44e8fb24b24881f8c2705a777e46c18e9c1530d3  100644
src/infrastructure/paths.ts  8c61209609ba87e3ead31ca04b12e02f7e221a1c783ae77bb57e7a9a3958c703  8c632f3e0a184ede64cbdfd0bf70d08add586ddc  100644
src/infrastructure/scope.ts  493e495b27dcf1d13dc767552529849c8b82234e402bd9023cb8873d4ef945f0  afb2c50144a40a194fdfe615463985312bbf8277  100644
src/infrastructure/yaml.ts  ab40d67f00c6416210927448e262ace5a41afeda5aecc836c2a96186f3609ec7  fae745ca080306a46baa8443526ffeb0b54669a2  100644
src/knowledge/index.ts  a11920e8e30afbfe452dfae5a26627a8e02c28a9a4968ccf219fceb2f509890f  fd5fe9f5d5055741873f50bf3f4a5243272147c0  100644
src/knowledge/lifecycle.ts  685e6e385e5feb89764a35ca2908a33ecc2bb1a2979d35167315204c4d61a90d  5c943de86e9d60fdcde28540769b09d62717c323  100644
src/knowledge/repository.ts  f5d10b1dd0c329a02fe9f39b12cb39e4d944e1b9f929d59e1e3504304628af77  ad2e3e1e3e2caed854d0791ad907cc1bea31d6a8  100644
src/source/absence.ts  8a5d7386ccac3711cfe2b29786bd29c5579624c9527298c4b0dc1995dccd0f4a  c1e09461176d76f8e543d2a8831df91d51677537  100644
src/source/classification.ts  9846be90449b8a4f2ae3a942b2d09002b966aee8f1265746fbab94950590ce7f  8d245e4e56ff67a32b5ec45f1161fcc5733c5a93  100644
src/source/comparison.ts  4ecd29f9e7de89b1bda55be117cd2e58e77dadf1d2c340ac17825c777a7872f6  41599816d00836981add346bd16bd79340c3b235  100644
src/source/coverage.ts  a5e95e5d7b706d72ebf642e15b613d498686b215a3df7bf6fe277284e251afb4  8d70aa49ae8b70aa33333d2ee8d83cda66238a97  100644
src/source/inventory.ts  e13b7876074a3e07ece8cc55ad74ccdee898eb83434d22280d7a0d399a22c935  ebe0e5388dd5036cf0ed9bffcb86d3bc54166fc7  100644
src/source/issue-order.ts  6e8ce4b627658bee966b5903054284dbe54fead782f2268c600c533d1856b65d  efd212575318cf55a6ae75dd164399cfdbbef1a8  100644
src/source/scope-identity.ts  66f3846921113202456883de3c3b7c4815486a56d5840e060886204332d82a07  910e78ab3bca528da68b92a18b16771903d08d6a  100644
src/source/snapshot.ts  97a6c0b206bdccec33bc224ceb900475c17be132b9cd1bdfbedfb99ed1795cdd  188856ee15c27b6f765444771413c6bf4d8200ee  100644
src/source/state-validation.ts  65ba461656a4da75abc359da833d87b6368711fc48db71c0c06d1a8bf9183d84  d22ab22ce1639efcf41de4feaff721ba4873aed3  100644
src/types.ts  3791a5e38d424d58bca10fa0534e2a2d2f8dcfb44effcd047c70207102083b05  d89410812bc0769ceb0124b0db8f4cd6c8b55389  100644
src/validation/registry.ts  f13e2f48acaa93331e2f207d5ec9acf401b4e04d6e749894d145b89bac7139a5  cf278fe6fc895b115fd297fd734193c5af39b1de  100644
src/validation/validator.ts  257219e68c49e01178bd4d4011748f316833f1207300001602b0cfbd5c464dab  9e06a82155b086ca2791ce38930359c2708e10a5  100644
templates/.gitkeep  e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  e69de29bb2d1d6434b8b29ae775ad8c2e48c5391  100644
tests/cli.test.cjs  35df9ec335de35bd066b2a4d8638a86d500404f960e1ec6c649ce1619c7c159d  7f2fd8b8de7ac3bf3c8992f4f5563dc3481cc665  100644
tests/contracts.test.cjs  ec7491e1a8511c723cd5210f96917eef47c3625e544cf414f32578868a62c5fc  a9e8158c1ef1e7699ded6bff1f1ad087a2dc63c0  100644
tests/fixtures/invalid/database.yaml  36cc9f95b463690754f2b576ee2420ad1277eb274f91b7e17873bae16c93e14f  c8eca912ad71c8dfcb765de18148c2b15a92ed27  100644
tests/fixtures/invalid/discriminator.yaml  e0ad6216dd84839cbb494c07ba0ae3871c1b0d0f79f6728581be78dfc0ab2a51  177e55e5ed5fdd9ab30008c70be3a636c8ce9cd1  100644
tests/fixtures/invalid/evidence.yaml  8e585c5851560301f7ccef00261e958091fe664330defdf7044da7b70730f298  5fbae2d7c71e0f8c1497b2937833b11a58975f68  100644
tests/fixtures/invalid/identity.yaml  b6efa570f91b2a0727f271f9daa0e8b24fd380285c3f8123716f64134e49ae68  55fec51d3ca99614d269109e9a08a4e6cf8a7b72  100644
tests/fixtures/invalid/lifecycle.yaml  89ce95f4dbcc00a766a7c6e67db932105c167ffea522376bea1d10d9d1a3cbb5  06d92ed7cbd3d7d4366ccacfa815fe27dccace74  100644
tests/fixtures/invalid/version.yaml  61f03c68ef42cb17393cf2ec5b2140523a4f1d3c7d9631ce02bbfa7dabc4009d  5d3e61e0f8f67707468cd19bbca2f06743d89c74  100644
tests/fixtures/valid/api.yaml  f5ecc0d67d86935306ec3deebf3d528fc95464a6c92722bdda1fb6bca406853a  a67bc402bbfa61cd338a9000b7e4e4141e3e9dea  100644
tests/fixtures/valid/architecture.yaml  00f964c46b47b27d21687544ad6ea18c585d0742bd874f34452427b6a74949d3  0468ea54dd2a531548fd814f7f1289acd3775260  100644
tests/fixtures/valid/capability.yaml  a7229c9abce89da0ac708da8c1602e2e5467787cfd41ac0ecdb2278f62633e4b  07719ee5c79e0d620d5bedfcc22225fb54cc069f  100644
tests/fixtures/valid/database_mapping.yaml  fe569029790dfe3ed7cbc5e275c34b4d7745ba8ef15eaeed617f219930a1fa1e  18caeaa16b5ae621107b048cc15a156351199923  100644
tests/fixtures/valid/database_table.yaml  91e36213e399416af3fcb57915f9faf3fdae8814d4fb2bfe7c8016e5a8e86782  5e84ebe8d4b794fce1f5a890d903f2564114802a  100644
tests/fixtures/valid/decision.yaml  653212717989b5c0e724502b784c362405aacb712acc7f11c55489727fc95726  49d47a78c0bed3abfc2a545956e924a83e97ce14  100644
tests/fixtures/valid/edge.yaml  8ccdbd9a2ce6a67b5265dc2978e819bcfd29c69680d40227a5437dcd19f98542  641273229439c6cdf7f65dabbd0803f51e31e9db  100644
tests/fixtures/valid/entity.yaml  8085ea07d02b451c9637ea9c9ed8ad8f14f84930a34478d72014dfc8dab539e0  c645670886d0ec041374eb9aaa9fc22243703e75  100644
tests/fixtures/valid/evidence-ddl_review.yaml  5ee2ec5eceaa21e7f7ffeea62cb9dcac34786d37221117df1d14b1712ab42928  35a03095b715b59561e70a2726f8fabbdce7b65d  100644
tests/fixtures/valid/evidence-runtime_observation.yaml  6b521ec247bb8828ee059bd3d3a5d82ea673850697c0268593d8017038a8466c  43bac84a6f9039cf3d1c93a3b557d5f84f880e33  100644
tests/fixtures/valid/evidence-source_review.yaml  9396f045228a0332cdcd01df33ba64de1c2ce0fd5b2464dfc6bef59a88b4b836  864c1b77e4b3f043bffd14f4cd511c5e32435f7d  100644
tests/fixtures/valid/evidence-test_run.yaml  cbc23a1255010c3c8462d06aa51971298856c52c17c016908f2398f2e55ccdfe  ebf1878ab83a5fc8f9eb7bb9fa3411968dff7acc  100644
tests/fixtures/valid/feature.yaml  0c0ecd419fbcf179b9d4b8256bd60c7a7a82cb9bb4cd49787c040c7bfd16093f  6b68c843fb792ceae2cf910a7c40c789939a6397  100644
tests/fixtures/valid/graph.yaml  2ea2d875859fe33525e7fe1d35cef917d848cba2045c5310e0e1566109b8fd46  28e80e29f838aef2ed3378357ed9df6e33b7f1f4  100644
tests/fixtures/valid/migration.yaml  da9339852aa2b783818178d6b67a792343c74ac6e102fa9d04ff638a8f1aa99f  de7645c8efc8427a08b02c082e64bcb392809ef6  100644
tests/fixtures/valid/procedure.yaml  1065788a7f4c5eec17e3574b66cfecffee2121ac2018339224a2c81acf6bcd3b  08ce0f308d07fcbb0a4b9cbd98b8a152fedb76fa  100644
tests/fixtures/valid/project.yaml  090bf5c0e671c450d3843d74110950e5b3b530b3c9443b33ff3433ba5a1cf9ba  6499632784275a2b336e0b2e770bf6f07f072537  100644
tests/fixtures/valid/requirement.yaml  3a7d4bc6120d40af8b35157aa67abb49219fe03ba7b814672613a71941e6cef9  de68cd5e966e908f5613ab13f27ed7121c9a100c  100644
tests/hardening.test.cjs  533f7424ec018c4bbeba7c8554df909bec06c9bbc8f9148c9912dabeeff45654  bfae3a96ad99d29b71be10e78b4a84e0ec3ca7a3  100644
tests/helpers/ip09-b-host-probe.cjs  05dcbef77eb9d2a7679d9f4045ca265b7f2cbdc5ddcce0422993fb83939bc249  36412769206207f3f7bbac88c5f45f1ffcb712cb  100644
tests/helpers/ip09-b-r02-probe.cjs  f2b36fdfbfc6940b689a51ec656458e43d0f32bc5baf1ee4bc6c6d7ef84fbb25  99d40c0c33fcd783f9b399adf8e466d915432647  100644
tests/infrastructure.test.cjs  d61d738f16be050a6d079383f56f960b3b5cbf8ba46ca9187f71c75dd82c8642  b95d479ba643ba866f14755ad0d0d18aec3ceacb  100644
tests/inventory-performance-probe.cjs  1fa600a185f410aa1943485c1942093cd7b3b2714bf6c57444fbad1a4f1e8c95  757bf25faae26e880ae34424c6ba697525011582  100644
tests/inventory.test.cjs  b5355bb1b75ee2539f8f41810f5f4432ebe8b30f0c22675dedd772c45d9a5f73  94866721700c2e29af8943be1444add6e3ad6674  100644
tests/ip04-a-r03.test.cjs  ee4db5f491f79d5970d7ddf835109454591545c68a3cd0097a876603c8c4d345  6b6f219062905ae43bb874ae48b3559f8c12bee2  100644
tests/ip04-b.test.cjs  8828ac69a3221767ad297e40c2b443daae1e2f6a4d622a48c2b20d1aa75fda74  4d781bd297e0acd51ca275a20f319e69b6a71e40  100644
tests/ip04-c.test.cjs  a7a71b55d2a9fcb3f7d6c768d2d530314b4934962d6e411c710abdc4a90dff5e  689a9dd2231029d40fbebf1451874f006f10800e  100644
tests/ip05-r01.test.cjs  4d353c801774e982c6e3941bff6b529dd0f6ccc14ab982f899becb6a8611c73b  74bb232db27b2b7f8159a9a682df7f43f77a3560  100644
tests/ip05.test.cjs  a561f8e023b25511128f6da99e07431e365461ba8c57e4edc98deacfeeb703d7  a1ff6727feaab3bce904cdca2c9c7a836bfb7617  100644
tests/ip06-a-parent-probe.cjs  bc19ea56b42796ffa8b5ddac063bab054bf91f722db024c121ed593e52baa635  f5a74a94c3d23fba7770684b32e8612d0ac8e1e3  100644
tests/ip06-a.test.cjs  81788289df0aedd9a6a86d31bc2443602ac796705bace2f5846f51199dc6ae46  c5ed2ba8cabd0e88f8a19ad57bc085c6abc0c208  100644
tests/ip06-b-r01.test.cjs  eaf1cc6d2648d0008a35679502b7ac855d0822c32afa115c807e4133855f8a1a  a95cbe027986d049836f18802ecc1ad9134ed456  100644
tests/ip06-b.test.cjs  6a85ae6d5b82db5b0eb0066b08ae3bea205df36ab44dcb520c3806a37cdf1f08  95e9655ed8bdcccfbd6ed0115fa5918e32646c8d  100644
tests/ip06-c.test.cjs  4617788976611aa3be744272543c57bee50728daeb617620c8cd74670f8a5c5b  f861e79a8000009b0b4c7156561aa4b67d38dc36  100644
tests/ip06-d-r01.test.cjs  7077f6bdc366c6bf97f31c403fea89725b6336e0e7cb18083edc828ca6de278f  556473fc3bc5146e6eee53ac208e6122c102245e  100644
tests/ip06-d.test.cjs  6f20c9db24e720051311850c5d09cd9b39930348c2fc953a31d2f754ea4ea3be  faaa4d8564c55aa3084f8ab757a2f4213782d36c  100644
tests/ip06-integrated.test.cjs  fc1d5666d05c767fbb5282e18cfe76ceef77cf587a2327a3b6665bda910707f0  fe459e7111b35468fbb2acdae75f07887f6290e0  100644
tests/ip06.test.cjs  471f1c4e7725935400cd29bbbd8bc9401e753a099ce2c1978cb05bb0b58532f5  e1d9f8ae36a3bdc0e969c5c517425e0bde827762  100644
tests/ip07-a-r01.test.cjs  caf42812d0d93c02bb854c16d2222cca5267df5c886731496934769485eb9909  d2eacddf290a1655da469a2d375974ac7cac35f5  100644
tests/ip07-a.test.cjs  9a8f7f84ee4647992aa1c0d61affc618232457928749f700f647895e7207b0fc  3974aaf0feba82efba5310c8d2fad5d14ff37554  100644
tests/ip07-b-r01.test.cjs  b79742997d571ab8dde2fb20aec440f19c223050739ea06097fa821bdf789355  120b76633cea20a90a6e2b4cbf66fa8af12dbee7  100644
tests/ip07-b.test.cjs  77e8d1dfd146590c0de3da8ade2e966d84a1f285571d376233c6b9169c642034  f7d7c0da525fc6e276718434926e9b9c1dad25d2  100644
tests/ip07-c.test.cjs  802cc03c207609e06c753ba371e4e5f2591b4d1d3543ba4770404897a679b730  cd2526091d91054bf74cebcdbb35e065440cc4e3  100644
tests/ip07-d-r01.test.cjs  9d4aeea9afec608f60d84ee9be3dc70d79614e50787ca15bcf80134c5cbfd0d0  8e257779594443040a110a47945217b7ef5d45eb  100644
tests/ip07-d.test.cjs  c29b8815d25ffd1588a41e4566bb400b298b0a39f6928bccf618e3fba57dff34  fdbdcf0fe8f6da87c30ea8468ca06887beede56d  100644
tests/ip07-integrated.test.cjs  a92d802e805760bdd29bc8758c8f04eceb56a7db1db6d473ab2c6b55e131ccbf  5b1c00cb1f850c1cb2b28b1104e7ba073b15c12d  100644
tests/ip07.test.cjs  0db2657d4bf5ad1f217986615fa9f85072f7b6b1168e4012d95b7dc1329b9215  ea8e090e10b08f9ccd393f8abdab1cd07c1dd7ee  100644
tests/ip08-r01.test.cjs  50f62ef57c74fd0b663d89b836480cb28c2fd3651f3373799656db99b47b897b  9ae3b71f06ffca18157f52e2cf8f4180d99f7b6d  100644
tests/ip08.test.cjs  78c67003298355de6a01a63bfeb8f64f556f1ae6e434e108a0fba3674e31c1d4  af62311015849c47aaa6a99d961ae4dcb22eb2f2  100644
tests/ip09-a-boundaries.test.cjs  d2662d52920e6128d4a2987b2382aca2e67a3f3760ea159aae077ec1389eb34b  99aeba8e6cb1faa48f2888174c783c0ea2f02ccf  100644
tests/ip09-a-r01.test.cjs  79f47e54604affc41816a6e0fffe5ff7de3f7c811b62cf055a13077c28689bf8  1f638f48d1c960225a72d3c29407e835a1680be3  100644
tests/ip09-a-security.test.cjs  e6711d1ed009ddc16dce9106e9a32519da10638fd299129fca87b7fd2eb94f11  b7d2c0759c44f6c2087f8d6b89eb8efeed190235  100644
tests/ip09-a.test.cjs  474c4520d25a55cd9b5c543bcd3a0490a07dace6058e4ece5d80187c29ef0ab3  bfea8c7ca3fb9a56b2e981c771ef409a7265b5c2  100644
tests/ip09-b-r01.test.cjs  14c567cb839852c4f16e46e3ae9977b9c7d4151fcbab60fb7672f13bb11949ef  f39aed4fe4ae9f5bb4202fc1c22f69e2ff17f2b7  100644
tests/ip09-b-r02.test.cjs  24cf8c83e7c7cb1d4bc573ca5e269546d74f75aec8fb87038cd2a7de13b81fd5  3842c443151ec4607d8f53e088f96c0c180e84e4  100644
tests/ip09-b.test.cjs  2984a2952c9a77fa17cdb58db381b18fd60909aa89ffd3341f657faffd3fb7c7  b2225868bdbe191779660e2cd749a1f7af81c0f0  100644
tests/ip09-c-regressions.test.cjs  54d681bb361f78c0e77607749b1301de8cd576aa1151c749fc8eb5888014512e  afd17dcc2ebcaf372294cba1a678aa5f563cdcd9  100644
tests/ip09-c.test.cjs  3e05e4c0df8df3670e0d2697dcdccb45b7bad4832a0629b16684a52800bb548a  2caef46840b382703bfdcdf62cbd85579b3f7d42  100644
tests/ip09-d-r01.test.cjs  da9df386f5bb7f035e1e81a934177f027ae3d423128d3ea0f9b8cd3b0462f07d  4c9952f9feac02104c4e2bf0bb333e27a86fd36c  100644
tests/ip09-d-r02.test.cjs  bc6e2d2100f8de124159948449e6d5533b5020ddf680915c0bd1de34f572d0e2  d5b32e6ecf3ac042f6b3d25930c61784054ebc2c  100644
tests/ip09-d.test.cjs  3432c448d93e9ed16e5d7f0a1d4c68c6f19584312396bba222a38943f624301b  a15c0f78ccbc1d3de6403314451c9b5037f05991  100644
tests/ip10-a-preflight.test.cjs  c418d0da0f45e3f8dd43eb03bda75bbcb314428269f0d8ab3992604f449be134  d9f45b4fa0ecffd5082ca8766cecbd49b2902cd0  100644
tests/ip10-a-primitives.test.cjs  ec89587199c69256088e0be792ce4f1dd1c7a25feba3e0f79c2c9eaa1352f1b7  4c04ee464ef53e50bcf5f8f0e0165e355a6124a0  100644
tests/ip10-a-r01.test.cjs  c0c4eb4d721ac55e2a9a51bf5980ad2481833ad3c75f3dc4a012284f3d44773d  b559f8689a616c8ad1a95d0619d4135356ca26f7  100644
tests/ip10-a-r02.test.cjs  96cc714bd1a061bd6a1a3591209cea57f333ca29e5a32db9c60addc46abd1390  032ca0e3367af45fd252f70d6f34d6db1b97d1bf  100644
tests/ip10-a2.test.cjs  98c1125e107e3d252f3d31ac3595aa2c1ff04fb74cb3447cd8d8176124f5787a  dbeeaefea7bf9bc35615c2a56442549e1e7ee40e  100644
tests/ip10-a3.test.cjs  13528fb82ea198572d8becd8ca710b070fa66324adac987ddb6c869100f4fca2  07cf4a1252d2b408ecd6f143ebc78e1a90c0a861  100644
tests/ip10-a4-types.ts  15e3d1bece326fca7c8a54cd6dd013b2da9e8eff78e8be04b837acfc23ae2960  e4a964f2db296e939ef89620dfa643d8b8eabcd2  100644
tests/ip10-a4.test.cjs  37ebbee194f8c8e41bccd0362f895eedbb9c4d374f9a0141b0c11489e543982a  8152175c10fae1ca2da9918d8cabce1a9db5afa5  100644
tests/ip10-b-types.ts  a5f1b7c86271d2d9e5fc76e1c582eb0323c747bea409fa07b6e422d5719223fe  eee989f9e0ece809e18a737c87786d4477b91edf  100644
tests/ip10-b.test.cjs  ec71b573797d3fca0c991a1f338bc64ab89c85c978e876b14bcefb5395d5cd7c  1c229f37df2269b6e4f4c857161e94b6a16b10d0  100644
tests/ip10-c-r01.test.cjs  f804c287db7b616fce32501238946d9ac1f70e3da5470fb02ca1a0d76f26e1de  f535471f987626d839707d97053b2e8a5c5d01ab  100644
tests/ip10-c-types.ts  d81bf64be7144dc8e8170c0f4fd8ee6553a08b19bc61e1179d8894ac97c557c7  b050761bfcfe5606941bc67787378cc1c2139478  100644
tests/ip10-c.test.cjs  7f64eefb5d63784d38c675e7258e1c8da6349c1866eb06b847ecf55cf3a6ed4c  d1a4e24991d9587283e7d7fb9a98864571c6adb2  100644
tests/r02.test.cjs  1f75df07de52e46f89137d5360dda65947f4164a7bbe47a8c621c828e76fa465  345d9431c2147fb76d3e05f98891aa73bb0ce174  100644
tests/security.test.cjs  64782f1c43894a38d75fe0c3ead693395f81dea5460ca2bd40186af5f5cd7e89  cd6445af058aacd26eed6106c070c3e48b0a51fd  100644
tests/source-foundation.test.cjs  f84ef7185b0f08d3784294cb9eeb210423361142a1b933e47e5364eda5366b6e  88d93a4475cf8b869a8179e4b2a2fe653a128c03  100644
tests/tsconfig.contracts.json  b8c3641fbb09ce9121399f4ad064f38430b26a6d81322c8927f8b5d94b1e677e  977f93e15e5f929043b8171cd0cae854b9ecf961  100644
tests/type-contracts.ts  941a79a548ce3336d345b0be49854c7e334e1cd376d82e105bcb6e03de274a38  240d4504fb56be184587f45b77740a7463df683a  100644
tests/yaml-config.test.cjs  c76911058e3c32841ff20921ac57b1b62c8fcd81f28b2119f27563c243f5636d  6eb3e47018cdad449bee8b9a75125a2c7610f966  100644
tests/yaml-resource-probe.cjs  13f052c219d4120bbb0f44d5643c924094b102a723849b52843d4ce50346aa1f  d6a4934886ed1323c3f7231b31180ca0c777c76c  100644
tsconfig.json  8887d84842addcdaeca2123f17d9f4591a86158b735ac5fb344b5ed7fe147ed8  dfe509af25252c9ec9fdecc8563ee2ff34956e0e  100644
docs/IP-10-CHECKPOINT-PREPARATION.md  SELF-REFERENCE: see external report
```

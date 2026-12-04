# IP-16 — Checkpoint preparation (approved Core Installer scope)

## 1. Authorization and acceptance boundary

The developer explicitly accepts the reviewed IP-16-A and IP-16-B implementations, the implemented read-only portion of IP-16-C, and the bounded IP-16-C-CONTINUATION investigation with outcome **GATE BLOCKED**. The developer approves a formal scope adjustment: IP-16 is to be completed as the **Core Installer milestone**. Production Native launcher binding, Native publication, guarded Native manifest extension and installed-project Native Smoke are transferred to IP-18 as required implementation and verification deliverables, not optional enhancements. They remain release gates for the complete v0.1.0 product. This is not authorization to declare Native installation complete or to remove the original architectural requirements. No additional launcher investigation or corrective implementation is authorized in this checkpoint.

Prepare documentation and verify the final integrated revision only. Final IP-16 acceptance is conditional on independent checkpoint review, developer-owned commit and push, successful exact-commit Ubuntu/Windows/macOS Node 24 CI, and explicit developer acceptance. IP-17 through IP-19 remain unstarted.

Accepted parent on `main`: `c73c9de353d47fa0e36e76d761f558cbb4e0d33b`. Accepted IP-15 CI run `128071635361`: Node 24.22.3/npm 11.19.1, 931 tests per platform, Ubuntu 931 passed, Windows 905 passed/26 capability skips, macOS 922 passed/9 capability skips; zero failures. Those are historical CI observations, not exact local runtime requirements. The local Windows Node 24.16.0/npm 11.13.0 environment is expressly authorized under existing `>=24 <25` engine constraints. Record actual versions. Expected integrated total **964 = 931 + 16 (A) + 11 (B) + 6 (C)**. Continuation added no tests.

Read the four original IP-16 prompts, current installer/CLI/state documentation and retained review evidence. If the original architecture v3.0 document is unavailable in the checkout, record that fact; the approved scope adjustment and reproduced architectural constraints govern this task. Preserve every original prompt; do not rewrite history.

## 2. Preflight scope and evidence

Verify actual branch, HEAD, unstaged/untracked path lists and empty index before editing. The expected scope relative to the accepted parent is 29 paths before adding this checkpoint prompt, and **30 paths (8 modified, 22 new)** with it. The supplied `docs/prompts/IP-16-CHECKPOINT-PREPARATION.md` is the sole additional path. Preserve its bytes exactly. Do not stage anything.

Modified relative to parent (8):
- `CHANGELOG.md`
- `docs/DEVELOPMENT-STATE.md`
- `docs/IMPLEMENTATION-PLAN.md`
- `docs/cli-integration.md`
- `docs/codex-hooks-rules.md`
- `src/cli.ts`
- `src/sync/index.ts`
- `src/validation/registry.ts`

New relative to parent before checkpoint prompt (21):
- `docs/installer.md`
- `docs/prompts/IP-16-A.md`
- `docs/prompts/IP-16-B.md`
- `docs/prompts/IP-16-C-CONTINUATION.md`
- `docs/prompts/IP-16-C.md`
- `schemas/manifest.schema.yaml`
- `src/cli/init.ts`
- `src/cli/installation-doctor.ts`
- `src/installer/assessment.ts`
- `src/installer/assets.ts`
- `src/installer/catalog.ts`
- `src/installer/executor.ts`
- `src/installer/index.ts`
- `src/installer/manifest.ts`
- `src/installer/observation.ts`
- `src/installer/planner.ts`
- `src/installer/publication.ts`
- `src/installer/types.ts`
- `tests/ip16-a.test.cjs`
- `tests/ip16-b.test.cjs`
- `tests/ip16-c.test.cjs`

Additional new path (1):
- `docs/prompts/IP-16-CHECKPOINT-PREPARATION.md`

Use retained A/B/C/Continuation review ZIPs or their original external directories. The expected TEMP directories are `IP-16-A-review-sVbiZd`, `IP-16-B-review-bbhru2`, `IP-16-C-review-uOsA4G`, and `IP-16-C-CONTINUATION-review`; locate the actual retained copies without modifying evidence. Read `scope.json` and `gate-report.md` from Continuation, implementation reports, incremental patches and final focused logs. The Continuation `scope.json` is the authoritative reported exact-working-byte endpoint for 25 implementation/documentation/test paths and four original prompts. Verify live bytes directly against those hashes before any append. The prior independent reviewer did not have a live Windows checkout or exact reconstructed documentation bytes; live preflight must close that gap. Do not silently normalize away a mismatch against exact working-byte hashes. A documented Git-normalized patch replay is distinct from an exact working-byte hash check. Do not regenerate the baseline from the unverified current tree.

Expected SHA-256 for retained incremental patches:

| Patch | SHA-256 |
| --- | --- |
| IP-16-A.patch | `0b5874082800c30967db0f2942f0a2023b1a73f39f2aa312b4c671cd26d2a344` |
| IP-16-B.patch | `3dcf9db3667c49c82e8dfe854fe998b371b72067158ce175850e2fa51d159ea5` |
| IP-16-C.patch | `6c87cf87f443961f48790c9780f654878d8174d1968bb9eb0d361d4e1a689c92` |

Expected SHA-256 for original prompts:

| Path | SHA-256 |
| --- | --- |
| `docs/prompts/IP-16-A.md` | `75a4712dc3eacfaa63e365240be011f8e639accfcef681ef24a35e246759ce39` |
| `docs/prompts/IP-16-B.md` | `c0054472e9f590d8ffc3832d7ba74e782cba2d532baeee852e6d02db15348881` |
| `docs/prompts/IP-16-C.md` | `2805c701590e8bc9f114fa311d1bacfca97aa3006ae3a4b397b8563e4059b186` |
| `docs/prompts/IP-16-C-CONTINUATION.md` | `50be6295d002407679e9599cf35a19a82b3451797b8f5b5d37c1266d387eca6e` |

A compact path/hash table is included in Appendix A so the exact preflight can be verified without a new baseline manifest. Verify all 25 entries and the four prompt hashes. Retained patch SHA-256 values must match. If a necessary retained artifact is unavailable, state which and why; use the embedded reviewed endpoint values for byte checks, but do not claim independent replay or evidence inspection that did not occur. Stop before edits if HEAD, index, scope, prompt/implementation bytes, or actual supported runtime do not match. If an evidence mismatch cannot be reconciled without a change, return it for review. No automatic repair. Do not use the historical scope count of 28; the verified Continuation scope was 29.

No new source, schema, test, template, dependency, package script, engine, CI, settings or security control changes. Existing 931 tests remain unchanged, including IP-15's already accepted IP-14 exact-directory-list adaptation. Preserve all 33 new reviewed IP-16 tests. Outside-scope tracked files must remain identical to HEAD under Git's existing working-tree normalization; additionally compare live before/after bytes for the reviewed non-document paths. No checkout/reset/stash or Git mutations to establish preservation. Ignored build output may be regenerated by the existing commands; it is not tracked scope. Never capture private settings or unrelated user files.

## 3. Authorized documentation appends only

Append checkpoint scope-resolution notes to these six existing working-tree documents only:

- `CHANGELOG.md`
- `docs/DEVELOPMENT-STATE.md`
- `docs/IMPLEMENTATION-PLAN.md`
- `docs/installer.md`
- `docs/cli-integration.md`
- `docs/codex-hooks-rules.md`

Preserve their exact existing byte prefixes, including line endings, and append UTF-8 without BOM. Use the actual date. No replacement, deletion, formatting rewrite or backdated claim. Clearly supersede historical pending statements with the newly approved Core-only boundary; retain original historical scope and outcomes. Detailed installer contract and transfer obligations belong in `docs/installer.md`, CLI examples and output boundaries in `docs/cli-integration.md`, Native evidence/limits in `docs/codex-hooks-rules.md`, and concise status/dependency/release-gate updates in the three status/plan documents. Only document observed behavior; do not invent commands or fields. Do not claim final acceptance before the later review/CI gates. Do not introduce a tracked report or copy the raw evidence archives into the repository.

### Accepted Core Installer behavior

- A: strict Manifest v1, fixed 14-destination catalog (nine Core, five Native), bounded deterministic read-only planner, exact ownership/hash checks, no self-ownership, no automatic adoption or overwrite of existing user files even when bytes match. Manifest tracks actual installer ownership, not arbitrary preexisting project files. Same-version integrity is distinct from upgrade/migration. Existing config is validated and preserved; new config is explicit. Existing shared files are reviewed and preserved, not silently merged. Native resources are catalogued but deferred. Read-only inspection is not installation permission.
- B: explicit-root Core `init`, preview, explicit configuration via `--config-stdin`, reviewed preservation via `--review-fingerprint` plus `--reason` when required, genuine cooperative Sync lease, fresh locked revalidation, create-only publication and manifest-last publication. A healthy second Core init is an exact no-op. No rewrite of an existing manifest or addition of Native entries in B. Failure cleanup is limited to evidenced owned effects; uncertainty/interruption may retain lease and staging evidence and refuse restart. Do not advertise crash atomicity, automatic recovery, hostile-concurrency security, automatic baseline approval, automatic sync or unrestricted installation. No installation outside disposable fixtures was authorized. Core can be used without Codex Native activation; installation does not approve Knowledge/source freshness.
- C: `doctor --root DIRECTORY --installation [--json]` provides read-only integrity/configuration/ownership/state assessment; ordinary Doctor remains unchanged. `init --root DIRECTORY --native --preview [--json]` reports blocked execution, null review fingerprint and `NATIVE_BINDING_UNVERIFIED`; actual Native opt-in refuses before acquiring a lease, even with a syntactically valid review. Preserve all existing blockers, including Native conflicts/partial claims and config coexistence limitations. The existing installation Doctor may report a healthy Core installation with Native unverified, but never claims complete installation, activation, analyzer readiness or source freshness. It is not a Codex host probe. Do not describe Native preview as an executable/approved Native installation plan. No production hook declaration, generated launcher, Native publication or manifest extension has been implemented. Existing IP-15 templates are unchanged and remain fixture-only for their relative launcher binding.

### Evidence and limitations

- A submitted Windows Node 24 focused run: 16 tests, 15 pass, one case-collision capability skip; 62 accepted focused tests, 60 pass/two skips. B submitted runs: 27 installer tests (26 pass/one skip), 64 accepted CLI/Sync tests (62 pass/two skips); all 11 new B tests pass. C final submitted run: 118 tests, 115 pass/three capability skips, all six new C tests pass. All final submitted focused runs zero failures/cancellations/todos; typecheck/build successful. These overlapping suites must not be added as distinct regression tests. Two case-collision skips and one POSIX FIFO skip in C; file-symlink subcase unavailable with EPERM. A/B independent Linux Node 22 checks passed 27/27 in the combined run; C independent Node 22 check passed one and failed five Doctor tests on unsupported runtime. Do not claim independent supported Node 24 acceptance or hide the latter observation. Independent source reconstruction did not establish exact live Windows documentation bytes. Retained exact-working-byte comparison now needs to be recorded by the executor.
- C and Continuation investigated installed Windows x64 Codex CLI 0.172.0. Tagged host contract and model-free probes did not establish a safe production binding. The controlled direct CMD fallback probe (not a live Native session) reached the inert trusted fixture dispatcher on valid absolute paths with spaces, rejected missing bindings and wrong root/event after trusted dispatch, but two invalid relative bindings selected inert fixture-local decoys before trusted validation. The tested launcher failed the gate even under clarified developer-controlled trusted startup assumptions. Presence-only startup observation is not authentication of host startup or live session shell selection. No settings changed; no new model session ran; no claim that all possible future launch designs are impossible. Continuation was evidence-only, sole new prompt path, zero code/test edits; no regression rerun necessary at that point.
- IP-15's developer-assisted fixture smoke remains limited to its reviewed context. The C explicit-file native policy evaluator on unchanged rule bytes (SHA-256 `1263f3b9494bf1fca4fd7a35b2914ffceb55388a02399a40f11f0baf016827d5`) reported six forbidden prefix matches and three unmatched read-only controls. This is not execution or actual project-layer discovery; unmatched does not establish allowed execution. No new installed Native Smoke, active project rule discovery, persisted Trust inspection or actual POSIX execution is established. The Core-only fixture endpoint comparison is not proof of Native activation. No complete installation/production release readiness claim.

### Formal transfer to IP-18 (required release gate)

The developer-approved milestone adjustment is explicit. IP-16 delivers Core installer/manifest/ownership/idempotent init, installation-aware Doctor and safe refusal of unverified Native installation. IP-17 delivers upgrade/migrations for the supported contracts, preserving ownership and Knowledge, and must not silently enable deferred Native publication or treat fixture assets as production-installed. IP-18 must complete the remaining Native implementation **and** verify it:

1. Establish an evidenced production launcher/host compatibility contract, including initial package-owned runtime and dispatcher selection before any untrusted target code, supported host/platform assumptions, bounded advisory behavior and explicit developer authorization. Preserve Sandbox, Approval, Trust and deterministic Core controls. If no supported binding can be established, stop and return for an explicit architecture decision, not a bypass.
2. Implement opt-in Native publication for the five catalogued resources and guarded extension of the existing manifest, preserving all prior entries and user-owned config/data, with exact revalidation, genuine cooperative exclusion, safe publication/failure/recovery boundaries, idempotency and tests. Do not assume IP-17 implemented this already. Prove configuration coexistence where supported; refuse unsupported cases.
3. Complete installation-aware Doctor readiness distinctions, developer-assisted installed-project Native Smoke, actual supported host activation/behavior, project-layer Rules discovery and actual POSIX Native verification, plus integrated representative project and safety/failure tests. Preserve the IP-15 fixture limitations until superseded by evidence.
4. Keep these obligations as a gate before complete v0.1.0 release in IP-19. Packaging/release may not silently describe Native installation as delivered while the gate is blocked. Any future scope relaxation requires separate explicit developer approval.

This scope change does not authorize implementation in IP-18 now. No third Launcher investigation, workaround, external broker, dependency/runtime/host upgrade, setting change, or removal of refusal gates. The remaining project milestones retain their original ordering and responsibilities.

## 4. Final local verification (one integrated run)

Use the existing supported Node 24.x runtime; record actual Node/npm versions, platform/architecture. After the six documentation appends, run the existing commands on the final revision, recording complete outputs and actual exit statuses outside the repo:

```sh
npm run typecheck
npm run build
npm test
```

The existing `npm test` builds and executes `node --test tests/*.test.cjs`. Do not replace the script or alter execution conditions to force a pass. Run the full suite once. Expected total **964**, zero failures/cancellations/todos, passes + skips = 964. Skips must have genuine platform/filesystem reasons, not a prescribed local count. Do not suppress warnings or capability subcase diagnostics. Compare test-name multiset with the retained accepted IP-15 full regression log (931 names) and the 33 IP-16 names from final reviewed A/B/C focused evidence, not merely counts. The C final focused log includes all A/B/C tests; select by the actual IP-16 test names and verify 16/11/6. Do not count overlapping earlier focused runs twice. Use retained local IP-15 checkpoint logs or accepted exact-commit CI evidence. If name comparison material is unavailable, state the gap explicitly and do not claim it passed. No additional focused run required. On failure, return logs and stop; no repair, retry or test changes without separate approval.

After verification verify six exact original document prefixes (compare to pre-append bytes), final 30-path scope and empty staged diff, exact preservation of other reviewed bytes including all five prompts (new prompt recorded at preflight), no change to outside-scope tracked paths, and no new nonignored paths. Check whitespace for tracked and new paths; account for normal Git no-index diff status separately from diagnostics. Record concise results, not a new tracked verification utility. A documentation append patch against the pre-checkpoint working revision must contain only the six authorized documents, append-only. Preserve original evidence. Do not edit documents after final verification; record final actual test outcomes in the external report. CI workflow is unchanged and the later exact-commit three-platform CI is a separate acceptance gate.

## 5. Handoff and stop boundary

Return one compact external `IP-16-checkpoint-review.zip` containing:

- Complete typecheck/build/full regression logs, actual exit statuses and runtime/platform details.
- Documentation-only append patch relative to reviewed pre-checkpoint bytes, exactly six documents. Include its SHA-256.
- Concise checkpoint verification report including parent SHA/branch, exact final 30 paths, empty index, preflight hash results, original/final document hashes and exact prefix results, preservation/whitespace checks, test-name comparison and pass/skip/fail/cancelled/todo totals, skip/subcase reasons, and the approved scope transfer to IP-18. Include actual mismatches/unavailable evidence if any. Report enough endpoint evidence to permit independent review without a large new manifest or redundant full repository archive.

Reference existing A/B/C/Continuation evidence rather than duplicating it. No new Native probe, fixture installation, model session, or repeated full regression. If any gate fails, provide the available evidence and state not ready. If all gates pass, report `IP-16 CORE INSTALLER CHECKPOINT — READY FOR INDEPENDENT REVIEW`, not final IP-16 acceptance. Stop after handoff. Do not stage, commit, push, amend, reset, change branches, modify CI, or begin IP-17. Developer alone owns Git mutations and final acceptance.

## Appendix A — Reviewed pre-checkpoint exact working-byte SHA-256 values

Source: retained `IP-16-C-CONTINUATION-review.zip`, `scope.json`, `exactWorkingHashes`. These are the 25 non-prompt paths at the reviewed Continuation endpoint, not newly generated values from the current checkout. Original prompt hashes are in section 2. The six authorized documents may change only by exact suffix appends after preflight. All other entries must remain byte-identical.

| Path | SHA-256 |
| --- | --- |
| `CHANGELOG.md` | `9123ed2f7e900a19419faf51e6327324a246ed4caf89d0cae82f0e55c7d97d5b` |
| `docs/DEVELOPMENT-STATE.md` | `3f2bf7236525344294235550db5723e2ab696bf228a8f9a686cc179985923276` |
| `docs/IMPLEMENTATION-PLAN.md` | `13620780cfa4dcb84ba27a80d68c72228e0334a69e9b97bcdc8895250b6b6e60` |
| `docs/cli-integration.md` | `d11f2c457f959730f87f6376a60d7231f7e82f35f429d1aa20c7d589bafd2fd9` |
| `docs/codex-hooks-rules.md` | `1acdb47b3048868a821557ca922ebe9d6edd49b01e677d52b246100c95ba793d` |
| `src/cli.ts` | `318b252d2944ad0d8ddec784f2805a9b8dd6a985259887446247efbc57b397c6` |
| `src/sync/index.ts` | `86e23bdd1f8afe98f577cce3663ea5e44a9d66453753654e775cbdf00d6dee37` |
| `src/validation/registry.ts` | `00c4b5ee204396ecd30f0861734e54dc68f82a10b605146248e57735a2ff6980` |
| `docs/installer.md` | `9bfdfaa9bc6cbee598b6f365cd1deee93059702c536082095dff1c1eb732b8a8` |
| `schemas/manifest.schema.yaml` | `193ccdc02a2782ccd8ea76faf1f1476445adb1a33e523f8f9b3116d6eb3086da` |
| `src/cli/init.ts` | `252dd78ea96fde80a147cdc63904e0a58f340c07bd1458c2e02708fbb69ccc09` |
| `src/cli/installation-doctor.ts` | `f3310332bb5b48816730d139877e1577d2efdc2174a2dcf67fd91c628685a53b` |
| `src/installer/assessment.ts` | `ef6d364186e347143d2c5ec3e1ef36726d6e12c00506d73d99a8b244f4107805` |
| `src/installer/assets.ts` | `ea609259f9b12ea5eedc4b0bcbadefce84d779c46f1253c66f2e8a94e694bbac` |
| `src/installer/catalog.ts` | `f1ae4bf8a20d6a443dce92a7093ddfd7c761d22f85cb5728ea1ba2644d3a2033` |
| `src/installer/executor.ts` | `a9bdf4e84c59bcba8099397dfe059a0f4660273609baa4d216e9c6572cd31510` |
| `src/installer/index.ts` | `4eae1ff886eae7a9fde5dcb83196abbdbabdf73b23dbdfc6f16fab69134962aa` |
| `src/installer/manifest.ts` | `7a169ea2e95e2d6a12c52957d34a6557ccab460e900a261d0cc147846edd26a1` |
| `src/installer/observation.ts` | `ecc7564ddee1f0c371aeb090621c1f1d2ada75b1c2f177ac5ffa341bcafce91e` |
| `src/installer/planner.ts` | `18818209247e175e6acd687cd5c69afc5f6912fc06810585d9ec054bb5e2dad6` |
| `src/installer/publication.ts` | `ee8befaddd27a16a0ba6b11647045905853837806af89f770a456d88392c0c2b` |
| `src/installer/types.ts` | `3e53977c184ff9e0c4bc9f9b244a7637d7fc354ad06de10e404a066b4ffd576c` |
| `tests/ip16-a.test.cjs` | `8976b8c033692bc31ba6575045c8d4d0c854a783c5a018bea512779b824c08b9` |
| `tests/ip16-b.test.cjs` | `8f6c1f929d16a72ad5721d6a7c3c95b3e3570c7ec21de1556aec897e2b2a497b` |
| `tests/ip16-c.test.cjs` | `2dabca189b9869b082ba35d360ebf0faa335d541f938a68ed791b775a2b9c720` |

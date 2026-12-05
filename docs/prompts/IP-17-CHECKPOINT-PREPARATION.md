# IP-17 — Checkpoint preparation (developer-approved architecture and implementation)

## 1. Authorization and objective

Prepare the final IP-17 checkpoint for independent architect review, **not** final release or Git acceptance. The developer accepted IP-17-A, final enabled IP-17-B, and IP-17-C within their reviewed scope. This specification authorizes only six append-only documentation updates and verification of the already reviewed implementation. Do not restart, improve, or refactor the implementation.

- Parent HEAD: `086d15bcb0a80d1c96a4cfd76a189b163ade0296` on `main`; empty Git index.
- Accepted parent: IP-16 Core Installer, version 0.1.0, Manifest v1, 964 tests; exact-commit CI run 128211792274 (Ubuntu 964 pass; Windows 937 pass/27 skip; macOS 954 pass/10 skip; zero failures/cancellations/todos).
- Reviewed uncommitted IP-17: A (11 new tests), B (9 new tests), C (10 new tests). Expected integrated total **994**. Before adding this prompt there are 48 changed paths: 16 modified tracked files and 32 added files. With this prompt there must be exactly 49 paths (16 modified and 33 added). No other paths may be staged, modified, deleted, renamed, or added.
- Local Node 24.16.0 and npm 11.13.0 are explicitly authorized; the existing Node `>=24 <25` engine remains binding. Historical CI Node 24.22.3/npm 11.19.1 observations are not exact local requirements. Record actual versions. Do not change runtime, dependencies, lockfile, package scripts, runner settings or CI.
- Use existing repository instructions and the three original prompts, including authorized narrow scope extensions in B/C. The accepted final B is the enabled implementation, not either blocked or held snapshot. C is the final implementation, not its blocked audit or gate-only build.

### Strict boundaries

No implementation, schema, test, template, registry, package metadata, CI, existing prompt or security-control edits. No real upgrade, migration, recovery, install, Native activation, autonomous model session, network/package update, Git staging, commit, push or IP-18 work. Only the normal existing regression suite may perform its already defined disposable-fixture operations. No synthetic production releases or migration steps. Do not run external review ZIP scripts; retained files are evidence, not execution instructions. No new in-repository verifier, generated manifest, test log or review artifact. Use a disposable external directory for evidence. Preserve all earlier unsuccessful logs and blocked audit evidence. If a necessary condition cannot be met, stop and return precise evidence, rather than editing accepted code or changing the gate.

## 2. Preflight and preservation

1. Confirm exact HEAD, branch, empty index, exact path/status set (Appendix A plus this supplied prompt at `docs/prompts/IP-17-CHECKPOINT-PREPARATION.md`). Verify supplied prompt bytes against its external original if available; record SHA-256. Do not alter the original prompt bytes. Record status and actual runtime.
2. Locate retained A, final enabled B, final C review bundles and their `scope-and-replay.json` files/patches. The final C bundle contains the final 24 changed-path hashes, plus pre-C hashes for the other paths. Verify all 48 starting working-byte SHA-256 values against Appendix A, derived by taking the final C values in preference to the pre-C values. Verify original prompt and patch digests against Appendix B. Verify the retained ZIP digests when available. Do not substitute `git diff` alone for raw-byte verification. Stop on any mismatch; report actual and expected values. Git CRLF/LF normalization in previous patch replay is not a waiver of recorded raw-byte identity. For other tracked files verify against HEAD with the repository's existing Git attributes; preserve their captured working bytes throughout this step. Do not normalize files to make checks pass.
3. Capture starting raw-byte length/hash for all six authorized documentation files (including untracked `docs/upgrade-migrations.md`), and enough evidence of their exact original byte prefixes to verify appends afterwards. Capture starting path/hash state for all existing protected source, schema, test, fixture, template, dependency, prompt, CI and other repository files relevant to verification, without copying private data into the review bundle. Use retained evidence rather than producing a large duplicate manifest. No secret/source discovery outside the selected checkout. Record any limitations in preservation verification.
4. Check that the retained IP-16 successful local full regression and/or exact-commit CI logs are available, plus A/B/C final focused TAP logs. Use the complete old test-name multiset (including duplicates and skipped tests) and the 30 exact new test names (Appendix C). The known historical reliability observations remain recorded: IP-16 timeout passed on bounded diagnostic and CI; IP-17-A first accepted Installer run had a diagnostic assertion failure, later isolated and suite runs passed. B's temporary hold and C's first IPC assertion failure are historical, not permissions for retries or test suppression. No hold remains in accepted B. C's reader-gate-only test evidence is not final-build verification.

## 3. Authorized documentation appends only

Append concise checkpoint notes to these six existing paths only:

- `CHANGELOG.md`
- `docs/DEVELOPMENT-STATE.md`
- `docs/IMPLEMENTATION-PLAN.md`
- `docs/upgrade-migrations.md`
- `docs/cli-integration.md`
- `docs/installer.md`

Keep all original bytes, including newline styles, BOM if present, previous blocked/held notes and superseded history. Do not rewrite or remove those notes. Add explicit superseding status, not silent historical corrections. The append must be consistent with actual reviewed A/B/C scope and the following facts. Record architecture/implementation accepted by developer and architect, checkpoint verification pending, and final acceptance conditional on independent review and exact-commit CI. Do not predeclare local or CI success. A pending-verification append followed by external proof is sufficient; do not make further edits merely to add timestamps or counts after verification.

### Record the actual completed scope

- Exact SemVer release identities, bounded compatibility and migration registries, read-only upgrade planning with ownership/hash observations, reviewed fingerprints and unsupported transition refusal.
- Core resource transaction, genuine shared Sync lease, fixed interruption marker `.harness/upgrade-staging/`, bounded verified raw backups, distinct Core journal, guarded replacement of at most six framework Core files and Manifest last, reviewed rollback/finish, conservative refusal when identity or proof is uncertain. No guarantee of arbitrary crash/power-loss recovery or hostile concurrent changes. No automatic abandoned lease takeover; explicit offline resolution and reviewed action when provable.
- Shared marker gates for direct Manifest, Bootstrap preparation and candidate observation, Knowledge repository, managed CLI, Installer, Sync and recovery paths. Preserve synchronous candidate capture and zero-I/O rejection, legitimate incremental ownership, and existing diagnostics. Upgrade or migration interruption is blocked even without the original lease. No generic bypass or Native activation.
- Registered deterministic data execution, source/destination validation, independent semantic projections and strict serialization. Actual executable data migration proof is limited to disposable closed fixtures: `project-knowledge/global.yaml`, `project-knowledge/requirements/example.yaml`, `project-knowledge/graph/relationships.yaml`. Preserve record identity, requirement/lifecycle, evidence/provenance and graph semantics in that dataset. Separate Decision records, arbitrary Knowledge sets, real bootstrapped projects and derived-state migrations are NOT proven or enabled. Fixture limits: three targets, 64 KiB images, 32 KiB canonical journal. Separate data-migration journal and terminal commit record, same genuine primary lease and shared staging marker; distinct admission, rollback and committed cleanup; wrong-kind and uncertain evidence refused.
- Production still recognizes exactly release 0.1.0, Manifest schema 1 and six declared v1 data-contract domains; **zero production forward upgrade edges and zero production migration steps**. Same-release healthy results are unchanged, unsupported transitions refuse. Production migration assessment does not establish dataset validation. No real legacy migration, no v2 schema activation, no production data-migration recovery command. Future production migration requires actual version contracts, validators, semantic preservation proof, bounded domain adapters, reviewed profile/manifest transition, derived-state policy and production recovery integration. This is a foundation, not a claim that arbitrary future migrations work.
- CLI `update`, `update recover`, `migrate` and additive `doctor --installation` behavior: preview/inspection reports can carry `ok:true` with explicit refused/blocked state; execution refusal returns `ok:false`, null data, diagnostic codes, exit 1. Healthy no-op does not create lease or write target; review token does not enable an unsupported path. Ordinary Doctor/CLI and Native refusal gates remain unchanged. Core upgrade uses already installed trusted package, not npm download. No new CLI contracts in this checkpoint.
- Temporary recovery material is local, not versioned Knowledge. Preserve existing `.gitignore`; document manual review/exclusion of `.harness/upgrade-staging/` without blanket ignoring `.harness` or overwriting user files. Successful upgrade/assessment is not approval of Knowledge, baseline, source freshness, analyzer readiness or Native activation.
- Prior focused evidence: A 11 new tests; B 9 enabled tests and 361 passed/5 capability skips across 366 targeted tests; C 10 new tests and 400 passed/16 capability skips across 416 targeted tests. Of C's totals, 126 passed/12 skipped on the reader-gate build, 274 passed/4 skipped on final C build. These do not replace the required full final-build regression. Expected 994 tests, 30 above IP-16. Record the independent Node 22 runtime limitation if mentioning independent review: four C tests passed; the rollback assertion stopped on a child-process `ExperimentalWarning: glob`; Windows Node 24 submitted rollback test passed. Do not present Node 22 as a supported acceptance environment or claim the independent rollback completed.

### Mandatory release gates carried forward (not completed)

IP-18 still owns production Native Launcher binding, Native publication, Native Manifest extension, installed-project Native Smoke, active project Rules discovery, and actual supported Native POSIX verification, plus integrated E2E and safety verification. These remain mandatory gates for full v0.1.0 release, not optional documentation or silently accepted features. IP-19 owns npm packaging and release verification and previously deferred runtime/Actions warnings. Do not enable Native or start these packages now. State that IP-17 final acceptance depends on the successful local checkpoint and exact-commit three-platform CI after developer-owned Git operations.

## 4. Final integrated verification — exactly one authorized full run

After appending the notes, recheck scope, raw-byte preservation, documentation prefixes, original prompts and unmodified protected files. Check `git diff --check` and the incremental documentation patch including the untracked topic doc. Do not stage anything to produce the patch; use disposable copies or an external Git index/replay. Do not let line-ending warnings alter any working file.

Run sequentially on the final unchanged implementation, in the existing authorized Node 24 environment:

```text
npm run typecheck
npm run build
npm test
```

Capture complete stdout/stderr and actual exit status of each command, including timestamps and durations. Use the existing package script as-is (it already builds before running all `tests/*.test.cjs`). No concurrent extra targeted runs. No changed runner options, increased timeout, skipped suites, warning suppression, changed test assertions, reruns or automatic retries. If typecheck or build fails, stop before the full suite. If the suite exits nonzero, preserve the complete log and stop. A timeout/cancellation is a failed checkpoint gate even when reported failures are zero. Do not diagnose by modifying files, or run a second suite without separate authorization.

Required final local result:

- Typecheck exit 0; build exit 0; `npm test` exit 0.
- Exactly **994** test results; passed + skipped = 994; zero failed, cancelled and todo; no safety-hold skips.
- Exactly the name multiset of the 964 previously accepted tests plus the 30 new A/B/C tests listed in Appendix C. Compare by complete names and multiplicities, not positional order or just counts. Use retained actual successful IP-16 full log or CI log. If logs are unavailable, report the limitation and do not claim name preservation. Report missing/extra names if any. Preserve all original names even if test capability differs across platforms.
- List every actual skip reason and any capability-limited subcase reported in diagnostics. Legitimate OS/filesystem capability skips are acceptable only with evidence; do not enforce a fixed skip count or assume every new skip is valid. In particular IP-17-B and C must execute enabled publication/recovery tests, not temporary safety-hold skips. Prior IP-16 local 34 skips are historical observations, not the required new count.
- Full final-build verification is required for all Knowledge, Bootstrap, Sync and recovery paths; earlier C gate-only runs do not count as final integrated verification. Retain intermediate failed logs and historical blocked audits unmodified. Report actual warnings.
- After the run, reverify HEAD, branch, empty index, exact 49-path scope, byte-identical protected paths (42 of the initial 48, plus the supplied checkpoint prompt), six unchanged original doc prefixes, and exact final documentation appends. Verify no real project was touched and no extra source/test/fixture change. Record final SHA-256 for all 49 paths (small scope-only table), enabling later preservation review. Compare starting/final protected tracked files without exporting their contents. Report actual checks and any limitation, not just an assertion of success.

## 5. Compact checkpoint handoff

Return one external `IP-17-checkpoint-review.zip` containing:

- `CHECKPOINT-REPORT.md`: clear READY FOR INDEPENDENT REVIEW or NOT READY; starting/final branch, HEAD, index, runtime, exact 49 paths, 16 modified/33 added, review bundle/patch/prompt digests, six append-only verification results, complete final counts and test-name comparison, skip reasons, scope preservation, outstanding Native release obligations and any blockers or limitations.
- `typecheck.log`, `build.log`, `full-regression.log`: complete actual logs with commands, exit codes, timing (if not run, explicitly record why). No truncated or reconstructed output. Preserve unsuccessful earlier logs locally and reference their existing bundle digests; no unnecessary copies of entire prior bundles.
- `documentation-append.patch`: only the six documentation changes against the exact reviewed final C bytes, including `docs/upgrade-migrations.md`; no implementation or prompt change in this incremental append patch. Verify it replays in a disposable copy or equivalent exact byte comparison. Record patch SHA-256, path set, append-only prefix verification and whether replay comparison is raw or LF-normalized.
- `preservation.json` (or concise equivalent in report): exact 49-path starting/final status, expected raw hashes matched, final raw hashes, document lengths/prefix hashes before/after, protected paths unchanged, original prompts and three patches unchanged, tracked-file verification summary. Include actual test-name comparison counts and list differences only if needed. No huge tree manifests, no node_modules, no repository archive, no private paths, credentials, raw private project data or unrelated files. Include exact supplied checkpoint prompt or its verified hash and reference. Verify ZIP membership/integrity and report ZIP path/digest.

If a gate fails, return the same compact bundle with whatever was actually completed, status NOT READY and the specific reason. Do not request further actions through Git or start IP-18. Independent architect review and developer-owned stage/commit/push follow separately. CI must later run on the exact new commit in Ubuntu, Windows and macOS with Node 24, 994 tests each and zero failures/cancellations/todos, only justified skips. No final IP-17 acceptance until those gates and developer approval.

## Appendix A — Exact reviewed working-tree scope and raw SHA-256

These are the 48 pre-checkpoint paths from final C `scope-and-replay.json` (`workingHashes` overridden by `final.patch.workingHashes`), not newly measured live-checkout hashes. M = modified against parent; A = added. Verify against the live checkout before editing. The six docs listed in section 3 are the only paths authorized for append; all others stay byte-identical. Add only `docs/prompts/IP-17-CHECKPOINT-PREPARATION.md` as the supplied 49th path. Its hash is computed externally/on receipt (not self-referential).

| Status | Path | Expected starting SHA-256 |
|---|---|---|
| M | `CHANGELOG.md` | `14f85f19c830c13c844415f7b5179d364307a1a2c33f9e5f2fbb948416fc47bf` |
| M | `docs/DEVELOPMENT-STATE.md` | `8c65223b6c3c86d5bf6430fe151d40946d9db259c63eb3241350c4bc424ecd7f` |
| M | `docs/IMPLEMENTATION-PLAN.md` | `9bdb4f98e75d574533203987e11699e14098f24d07d4bb2ef56a4b5c5966dd88` |
| M | `docs/cli-integration.md` | `176129a8f654b448ee7e5e89d4708865f5f329944ffe3636159f27559a0c4e8d` |
| M | `docs/installer.md` | `8acf4f59e9607a5add3239cb63b655ef8e478361b1932ab62f196b78f1d0f8d6` |
| A | `docs/prompts/IP-17-A.md` | `052f4cfdb63954aa5a3866771e23a209a7566ca86d6cd3a342c5b84b68b2ea84` |
| A | `docs/prompts/IP-17-B.md` | `2b7a9eb19258692daf40feded50a411005329cdc0aef931285b725156d3ea9af` |
| A | `docs/prompts/IP-17-C.md` | `e9ae204cda05039c9bde3879c12c2c257860c367bb75028be32bb0d3c8707c8c` |
| A | `docs/upgrade-migrations.md` | `78a04b415d55c0eca8676410f616aa733119127c648be99ea83722ff6d8990d6` |
| A | `schemas/migration-recovery-plan.schema.yaml` | `e179958fc51f28732235b93bbac7cfffa27ce237d8295d763a6aa071a25453db` |
| A | `schemas/upgrade-recovery-plan.schema.yaml` | `4b966a3ab357af231f109f010d3fc510a85238201ebe043d3bd8e9ec69bd7b4e` |
| M | `src/bootstrap/candidate.ts` | `1abb921d8d62fbe497e711c05a57a29a5ff081fd479a138dd803d0fd506b1b19` |
| M | `src/bootstrap/index.ts` | `0d0cc312714fc82eaa9d98668a80d3f554808b45c1fb675b01d8dc1afd3ad76d` |
| M | `src/cli.ts` | `3aca3389822095f3bcb35435a76f6020179c15ac29dba813327bee59de4e1d21` |
| M | `src/cli/installation-doctor.ts` | `0684dfd7787ca08faf7746687ae184f7cd739a2ade03b5d9ac7cb204ee36ed23` |
| A | `src/cli/version-command.ts` | `31e795776b058255da45c566f05c9ed3e98f4646764a9dce5624ce1c0fa69646` |
| M | `src/installer/manifest.ts` | `006af335fda5a17fd98d1ed1838240129e15b9d67f9436c7803c301a20c5019b` |
| M | `src/knowledge/repository.ts` | `b46c47f33732b728c11f59bfdaa4b85c8d4a846f751d9b1f4288df43dde6ba00` |
| A | `src/migration/assessment.ts` | `9ed90a4a97ac229ac4693f91b7e3bddbc3958c73652a14c812f8b7679c52c704` |
| A | `src/migration/execution.ts` | `51f845ae7fca64718e440b8477df515bd4e632e91da4d2c079fbc40057c46cb6` |
| A | `src/migration/fixture-contract.ts` | `9b211f4a9bf44f3c572ba3881c42cc27d679778be40ccf12aff6d579cba7c242` |
| A | `src/migration/fixture-journal.ts` | `415ecec625181b8485f69dba7fc38aa900a7dd4d98f77f20022e957f222308b1` |
| A | `src/migration/fixture-observation.ts` | `4aa4de238a18fe3cd8831673c82a47cdec837a099653bb4ca5b547d72411c030` |
| A | `src/migration/fixture-transaction.ts` | `3d5a719d0d16480496d9746f118d958b5289f0335ccfe0b138c52c3f4b95a32f` |
| A | `src/migration/index.ts` | `93596047e16f782037fd91fa0d097c997d4a85fd056a341f02a3e76d0bc5e04f` |
| A | `src/migration/planner.ts` | `b830872b8df0f7dec9fbe4c6f39723afe26fc5521d8580967b2cb1e23839c3fd` |
| A | `src/migration/registry.ts` | `5caa341b6a64d765d1fd3b8f6fdfb093e97433a67e09ca6e5b732b8599b0cbfe` |
| A | `src/migration/types.ts` | `bb2b496d3b7afb5b493dc3f1c20d81c613b0df918831cf84591cc6b5d4238e31` |
| M | `src/sync/index.ts` | `904e545981bd5a4cdfe5530270e6dc249160a00c416996f527d086a6e70c3c56` |
| M | `src/sync/observation.ts` | `3ba96f6829bd4f166610e9f0e100db2e80970b9033c59078730bde15ffa75c4d` |
| M | `src/sync/paths.ts` | `c42c5b0e19c83a9295cebd029a391d544ebc457c084cf991f0850262bd609489` |
| M | `src/sync/transaction-fs.ts` | `8b7829ad8c1136447eae549186bedb00bd9bebc326c5a6a60b3b34be84a7d3e0` |
| A | `src/upgrade/compatibility.ts` | `4dfd69b8d5e59107b4696108bd0657200ff95db7e9c2ea7d042e0230fb410089` |
| A | `src/upgrade/executor.ts` | `c47782ecd006b4238c0c1d768c368aa3b8558d320800b9c353f73e2ee7c24c27` |
| A | `src/upgrade/index.ts` | `f25e9a22cc2da734034fa87156d2fb9fc5d0f65c60f8d6a8d464cf8c5ef4305a` |
| A | `src/upgrade/journal.ts` | `19079698fdca4e02ebe896cd950cca5e4e6d3b5c62e6dbc29196ad09659abcf2` |
| A | `src/upgrade/planner.ts` | `24fb9968b77f25b10bde3d87fa0f80a090bfa488800b1531eb51a30fe2823903` |
| A | `src/upgrade/recovery.ts` | `736eef03cbe9967a261b594f3d623885696df6675592ac8910a532cce347dae5` |
| A | `src/upgrade/transaction-fs.ts` | `9eeaf63b5332c862353e3c2a56f02155acf1b1f6096819646d404cb1708623b9` |
| A | `src/upgrade/transaction.ts` | `236ad6f2da7279973ec04c08ba1824e064a56972635e6a726891eed42a6096f0` |
| A | `src/upgrade/types.ts` | `9d6f8ec879b952a40154c3a39b8fad28030f3792114d7fd9f3a16ab7856286f6` |
| A | `src/upgrade/versions.ts` | `a01e01e1f6a226193b08f3ac26c7dbd8a5df4a1e4c51c2d4bf73e39917d1582d` |
| M | `src/validation/registry.ts` | `417556ef71063ea88528539f1da41a74f5cba3992b97bc19e812b9f7bf4c217c` |
| A | `tests/fixtures/ip17-b/worker.cjs` | `c4e54c84f946e849b405768e29381c091d2f65814eccb472112367cd122022db` |
| A | `tests/fixtures/ip17-c/worker.cjs` | `3910468645008e4a28d029d89cbe788590bc16c9f471e2972efb4986a0c72267` |
| A | `tests/ip17-a.test.cjs` | `36e11a6830102d0e4942e2a5a4991d913f9bc148989ca1637fea1501f8d9229f` |
| A | `tests/ip17-b.test.cjs` | `5e9c1fdc313341c8b861f742b711ab95f41ded4f98cdf8505fc39ebf5a6b130b` |
| A | `tests/ip17-c.test.cjs` | `1d9af8875b7c60ab405bedebcb42d796d298df66abb3cf81767e21c9f6fa3b87` |

## Appendix B — Retained evidence identities

SHA-256 computed from the actual supplied archives, prompt copies and patch bytes. The local final B ZIP may be named `IP-17-B-review.zip`; the uploaded copy was renamed `(1)` to distinguish it from the earlier blocked audit. Use digest, not name alone.

| Evidence | SHA-256 |
|---|---|
| `IP-17-A-review.zip` | `629cc5390be97d3ac1c1d2f3354c957ce7a1bce75b294330d3b394a32ecad4ea` |
| `IP-17-A.md` | `052f4cfdb63954aa5a3866771e23a209a7566ca86d6cd3a342c5b84b68b2ea84` |
| `IP-17-A.patch` | `730ece622b6ec394baeb1896e42953c233328a3cbc33f5c728c13ec6902e07e0` |
| `IP-17-B-review(1).zip` | `053d271cc88f9e8667e70c9fe7d6c0a6d2681d78f2c129bfce5e7783e68ddf96` |
| `IP-17-B.md` | `2b7a9eb19258692daf40feded50a411005329cdc0aef931285b725156d3ea9af` |
| `IP-17-B.patch` | `7c9b9207ee540ee1893c9befd0a079383a52857764dcbd84d83b5f79db08aee1` |
| `IP-17-C-review.zip` | `45f1a0f48fd9d93c9b79cdba1ec8087eedfd77be8a2557b3fa4d938cff03c1fc` |
| `IP-17-C.md` | `e9ae204cda05039c9bde3879c12c2c257860c367bb75028be32bb0d3c8707c8c` |
| `IP-17-C.patch` | `dd95033230f5a10734b077ce41eab5fdd449d0c80bc51b14f482dfa4489640b4` |
| `IP-16-checkpoint-timeout-review.zip` / `full-regression.log` (successful local 964-test baseline) | `df71e3db45d028905e6531dc8bc3e223aa8fdba735cf3c2b6cdf708823cb5bf4` |
| `logs_128211792274.zip` (accepted IP-16 CI) | `46213916d281d21204fc8e1884f894ff1712df537653213caf4d17d066bae072` |

## Appendix C — 30 exact new test names

Extracted from the final submitted focused TAP logs. The 964 accepted parent names were independently compared between the successful local log and all three CI logs. The full checkpoint must contain that same multiset plus these names.

### IP-17-A (11)

- IP-17-A release identity and precedence share Manifest v1 admission
- IP-17-A production compatibility is exact and definitions reject ambiguous or inconsistent evidence
- IP-17-A migration routes compare bounded immutable descriptors without executing them
- IP-17-A production no-op preserves exact fixture bytes and ignores unrelated inputs
- IP-17-A manifest, config, ownership and package metadata refusals preserve the target
- IP-17-A synthetic reviewed transition proposes exact replacements and preserves the record set
- IP-17-A missing or stale package evidence, missing edge and required migration cannot yield candidates
- IP-17-A Native claims, unowned files and unsafe paths preserve deferral
- IP-17-A genuine Sync owner, recovery metadata and both staging markers refuse without writes
- IP-17-A forward fingerprint binds raw state, identity, registry and exact original and candidate evidence
- IP-17-A path safety and bounded observation refuse without treating uncertain paths as absent

### IP-17-B (9)

- IP-17-B fixed interruption marker blocks direct readers and ordinary transactions without opening its contents
- IP-17-B readers recheck the marker during observation and Bootstrap preserves genuine incremental ownership
- IP-17-B production no-op and refusals do not acquire a lease or touch target bytes
- IP-17-B fixture publications use exact raw candidates, preserve ownership and support manifest-only transitions
- IP-17-B changed pre-lease facts, staging faults and precommit rollback preserve originals and evidence
- IP-17-B a late destination is preserved and an ambiguous publication gap refuses automatic recovery
- IP-17-B real child interruption supports exact reviewed rollback and committed cleanup through the primary lease
- IP-17-B journal and slot admission refuse malformed, stale, linked and recreated evidence without mutation
- IP-17-B boundary failures retain safe evidence and reject wrong-domain leases

### IP-17-C (10)

- IP-17-C Knowledge marker gate keeps clean results and permits genuine ordinary and incremental leases
- IP-17-C registered execution binds exact identities and rejects shape-valid semantic loss
- IP-17-C production CLI and installation Doctor use real release compatibility and preserve refused diagnostics
- IP-17-C fixture replacement reobserves review, preserves raw backups and commits only its fixed data
- IP-17-C fixture publication preserves a late destination and retains uncertain stage evidence
- IP-17-C child interruption before commit admits reviewed rollback under a fresh shared lease
- IP-17-C committed fixture recovery distinguishes terminal proof from tampering and later edits
- IP-17-C fixture recovery rejects a genuine strict Core journal without consuming it
- IP-17-C fixture admission refuses wrong roots, linked data, unproved leases and corrupted evidence
- IP-17-C Knowledge marker gate refuses mid-observation appearance, folded and unsafe paths, and uncertain absence

End of specification.

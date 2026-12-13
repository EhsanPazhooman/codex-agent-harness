## 0.2.0 private release candidate

Add explicit Standard and Large profiles alongside the Legacy default. Register the reviewed 0.1.0 to 0.2.0 Core asset transition under the existing v1 data contracts. Native features remain deferred. Final platform and Portal approval are pending.

IP-09-B including R01/R02 passed independent corrective review; B-F01 through B-F06 are closed for their reviewed scopes. Independent unprivileged Linux verification passed 413/413 tests. Historical at B review: IP-09-C dependency review was pending and production C was not yet authorized. Earlier pending-B entries are historical. See `docs/reviews/IP-09-B-R02-REVIEW.md` (from docs, `reviews/IP-09-B-R02-REVIEW.md`).

IP-09-B-R01 independent review closed B-F03 and B-F04 for their reviewed scopes. Original F01/F02 cases pass but remain pending follow-up closure; B-F05/B-F06 R02 corrections are pending independent verification. IP-09-B is not approved. See `docs/reviews/IP-09-B-R01-REVIEW.md`.

IP-09-B-R01 corrections for F01 through F04 are implemented and pending independent corrective verification; the findings are not yet closed. IP-09 remains incomplete. See `docs/reviews/IP-09-B-PRELIMINARY-REVIEW.md` and `docs/IP-09-B-COVERAGE.md`.

IP-09-A including R01 passed independent corrective review; IP09-A-F01, F02 and F03 are closed for their reviewed scopes. Independent unprivileged Linux verification passed 354/354 tests. IP-09-B is authorized; overall IP-09 remains incomplete. Earlier pending-A statements are historical. See `docs/reviews/IP-09-A-R01-REVIEW.md` (from docs, `reviews/IP-09-A-R01-REVIEW.md`).

IP-09-A-R01 corrections for F01, F02 and F03 are implemented pending independent corrective review; findings are not yet closed. IP-09 remains incomplete. See `structural-analyzers.md` and `reviews/IP-09-A-PRELIMINARY-REVIEW.md`.

IP-09-A in progress: preliminary hash-bound TS/JS structural candidates and tests; mandatory verification remains incomplete. See `docs/structural-analyzers.md`.

IP-08 FINAL DEVELOPER ACCEPTANCE - 2026-12-02: accepted and closed on main at `4a131677fab469e122f812a42ee1c37a1c790ca1`; DB-F01 is closed for its reviewed scope. The acceptance record reports exact-checkpoint Node 24 CI: Ubuntu 292 passed, Windows 274 passed/18 skipped, macOS 286 passed/6 skipped, zero failures. IP-09-A is authorized; IP-09 remains incomplete. Earlier status statements are retained as history and superseded where applicable. See `docs/reviews/IP-08-FINAL-ACCEPTANCE.md` (from docs, `reviews/IP-08-FINAL-ACCEPTANCE.md`).

IP-08 status: CHECKPOINT PREPARATION ? PENDING CROSS-PLATFORM CI AND FINAL DEVELOPER ACCEPTANCE. IP-08 including R01 passed targeted independent corrective and scoped integrated implementation review; DB-F01 is closed for the reviewed scope. The independent unprivileged Linux Node 22.16.0/npm 10.9.2 run using bundled dependencies passed all 292 repository tests. Official Node 24 cross-platform CI on the exact new checkpoint and explicit developer acceptance remain required. IP-07 final acceptance remains valid; A-F01 through A-F03, B-F01/B-F02, D-F01 and TD-001 remain closed for their reviewed scopes. See `reviews/IP-08-R01-REVIEW.md`. Earlier status statements below are historical where superseded.

IP-08 independent review requested changes for DB-F01; 287 tests passed on unprivileged Linux. R01 separates diagnostic and success-model output accounting and is pending independent corrective review. IP-08 is not accepted; IP-09 remains unstarted. Historical statements below are superseded where applicable.

IP-08 database referential integrity is implemented pending independent review. It validates recorded members and context-bound mappings without database or filesystem access; see `database-integrity.md`. IP-07 remains finally accepted at `517e3de86b375c231a9f86aeb4fcc3bd69d1517e`. IP-09 remains unstarted. Historical status statements below are superseded where applicable.

IP-07 FINAL DEVELOPER ACCEPTANCE ? 2026-12-01: accepted on main at `517e3de86b375c231a9f86aeb4fcc3bd69d1517e`. The supplied acceptance record reports exact-checkpoint Node 24.22.3/npm 11.19.1 CI: Ubuntu 273 passed, Windows 255 passed/18 skipped, macOS 267 passed/6 skipped; zero failures. A-F01 through A-F03, B-F01/B-F02, D-F01 and TD-001 remain closed for their reviewed scopes. The Node 20 Actions runtime warning remains separate nonblocking maintenance. IP-08 is authorized; earlier pending-acceptance statements below are historical. See `reviews/IP-07-FINAL-ACCEPTANCE.md`.

IP-07 status: CHECKPOINT PREPARATION ? PENDING CROSS-PLATFORM CI AND FINAL DEVELOPER ACCEPTANCE. IP-07-A including R01, IP-07-B including R01, IP-07-C, IP-07-D including R01, and the integrated implementation passed independent review. A-F01 through A-F03, B-F01 and B-F02, and D-F01 are closed for the reviewed scope; TD-001 remains closed. The independent integrated review reported 272/272 original tests and 273/273 with the supplied integration regression on unprivileged Linux Node 22.16.0/npm 10.9.2. See `reviews/IP-07-INTEGRATED-REVIEW.md` and `reviews/IP-07-D-R01-REVIEW.md`. Final IP-07 acceptance requires successful Node 24 CI on Ubuntu, Windows and macOS for the exact developer-created checkpoint and explicit developer approval. No final acceptance or CI success is implied. Historical statuses and findings below are retained and superseded where applicable.

IP-07-D independent review requested changes for D-F01: 267 tests and 1,152 BFS comparisons passed, but 153 of 1,400 byte-budget cases had inconsistent retained-edge verification completeness. R01 corrects retained-edge accounting and is pending independent corrective review. Overall IP-07 remains incomplete. Earlier status statements are historical where superseded.

IP-07-C passed targeted independent review (251 tests and 144 cross-origin assertions on unprivileged Linux). IP-07-D bounded traversal is implemented pending independent review. Overall IP-07 remains incomplete pending integrated review and acceptance; earlier statements are historical where superseded.

IP-07-B including R01 passed targeted independent corrective review; B-F01 and B-F02 are closed. IP-07-C on-demand graph verification is implemented pending independent review; IP-07-D and integrated IP-07 remain outstanding. Historical status statements below are superseded where applicable.

IP-07-B independent review: CHANGES REQUESTED. Linux Node 22.16.0/npm 10.9.2 passed 235 tests with zero skips; B-F01 closed for the reviewed scope. B-F02 identified an 8,388,646-byte tuple allocation for an 8,388,613-byte lookup identity. R01 adds an inclusive 1 MiB lookup identity boundary and nested exact-edge maps; B-F02 is pending independent corrective verification. Overall IP-07 remains incomplete. Earlier status statements are historical where superseded.

IP-07-B implementation and focused regressions are pending independent review; B-F01 remains pending independent corrective verification. Overall IP-07 remains incomplete.

IP-07-A including R01 passed targeted independent review; A-F01 through A-F03 are closed. IP-07-B context binding and merge work is in progress; B, C, D and integrated IP-07 remain incomplete.

IP-07-A-R01: address independent findings A-F01 (incremental aggregate Knowledge processing), A-F02 (structural resource classification), and A-F03 (DECLARED_IN parent consistency); pending independent corrective review.

Historical IP-07-A implementation before the independent review: source-associated node construction and Graph reference validation, with focused tests. Preliminary IP-07-B merge and adjacency remain unreviewed; verification, traversal and integrated IP-07 are outstanding.

# Changelog

## Unreleased — IP-06 integrated independent approval

- IP-06-A, B including R01, C, and D including R01 passed targeted independent review; the integrated implementation review approved checkpoint preparation. D-F01/D-F02 are closed and D-P01 is accepted for the reviewed scope.
- Independent unprivileged Linux verification passed 199/199 original tests, 200/200 augmented tests, 175/175 lifecycle assertions, and 21/21 integrated assertions. The supplied integrated regression is retained. The entries below record historical stages and their then-current gates.
- Exact-checkpoint Node 24 cross-platform CI and explicit developer acceptance remain pending. TD-001 remains open until the developer creates and pushes the checkpoint, CI succeeds for that commit, and acceptance is granted.

## Unreleased — IP-06-D-R01 (pending corrective review)

- Reject malformed decision shapes and oversized fields before requirement validation and serialization using a fixed descriptor boundary; remove the unbounded key join. Independent D review closed D-F01 and accepted D-P01 while requesting this D-F02 correction.

## Unreleased — IP-06-D (pending review)

- Require exact decision kinds and candidate-bound fingerprints, reject duplicate decision kinds, and cover lifecycle transitions and claim revision with focused tests. Record IP-06-C targeted independent approval; integrated acceptance and TD-001 closure remain pending.

## Unreleased — IP-06-C (pending review)

- Validate index collection shapes and managed record locations, enforce global ID and case-folded location uniqueness, and use private lookup maps with detached results and bounded record and location bytes.
- Record IP-06-B including R01 as independently approved; TD-001 remains open pending integrated acceptance and cross-platform Node 24 CI.

## Unreleased — IP-06-B-R01 final correction (pending review)

- Distinguish confirmed YAML persistence limits from other serialization failures while preserving `NOT_PERSISTABLE`; add exact aggregate, read-loop growth, external replacement and pre-open FIFO regressions. Independent R01 review passed F-01/F-03/F-04 and F-05 runtime, with final F-02 correction pending review.

## Unreleased — IP-06-B-R01 (pending corrective review)

- Bind reads to the loader-observed file identity before reading bytes, classify persistence serialization limits separately from invalid records, and correct raw-name and link fixtures. Preliminary review found the previous permission finding resolved and requested corrections F-01 through F-05.
- Add exact per-file, remaining aggregate-budget growth and timed FIFO-replacement regressions; POSIX-specific checks require execution on a capable host.

## Unreleased — IP-06-B (pending review)

- Require a path-specific lookup and identity rechecks before classifying a Knowledge location as missing, recheck observed files at completion, bound repeated path-resolution enumeration, and retain sanitized failure results. See `docs/knowledge-lifecycle.md` for policies and limitations.
- Record IP-06-A targeted independent review approval; TD-001 remains open pending integrated acceptance and cross-platform Node 24 CI.

## Unreleased — IP-06-A (pending review)

- Keep the shared YAML byte guard internal to serialization, clone arrays incrementally, and add focused byte-budget, boundary, safety and bounded-memory regressions. TD-001 remains open pending independent closure and successful cross-platform Node 24 CI. IP-06-B/C/D remain preliminary and await dedicated completion and review.

## Unreleased — IP-06 (pending review)

- Add a read-only fixed-layout Knowledge loader, derived unique index, conditional requirement change validation and a shared YAML logical string budget. Independent review and subsequent cross-platform Node 24 CI remain pending; see `docs/knowledge-lifecycle.md` for limits.
- Record IP-05 owner acceptance and verified successful Actions run 46618427947.

## Unreleased — IP-05-R01 independent review

- Targeted corrective review approved checkpoint preparation and closed F-01/F-02. Independent unprivileged Linux verification passed 133/133 tests, 288/288 verification matrix cases and all three bounded-memory regressions. Final acceptance awaits Node 24 CI on Ubuntu, Windows and macOS for the exact checkpoint and explicit developer approval.
- Record open high-priority TD-001 for shared YAML serialization resource hardening before broader untrusted persistence and Sync use. The prior review and pending-status entries below are historical.

## Unreleased — IP-05-R01

- Apply aggregate UTF-8 evidence and reference budgets before YAML serialization and inventory validation; preserve the exact final YAML size check. Corrective independent review and subsequent cross-platform CI remain pending.

## Unreleased — IP-05

- Add read-only evidence byte freshness and conditional Knowledge/Graph verification, with bounded diagnostics and explicit context limitations. Independent review and subsequent cross-platform CI are pending.
- Owner accepted IP-04-C including R01 at a68cf11; GitHub Actions run 46610108469 succeeded. Earlier pending statements below are historical.

## Unreleased — IP-04-C-R01

- Reject impossible positive coverage counts for conservatively provable empty scopes; clarify trusted schema initialization reads. Targeted independent corrective review approved and F-01/F-02 closed; final acceptance awaits Node 24 cross-platform CI and explicit developer approval.

## Unreleased — IP-04-C

- Added read-only source coverage calculation, a strict local schema and validators; R01 targeted corrective review approved. Final developer acceptance remains pending.
- Developer accepted IP-04-B including R01 at 36c456f; GitHub Actions run 46600950461 succeeded on the checkpoint. Earlier pending statements are historical.
- Record GitHub Actions Node 20 runtime deprecation warnings for future CI maintenance; no workflow changes in this phase.

## Unreleased — IP-04-B-R01

- Prevent deletion claims for paths affected by discovery gaps or inaccessible candidate metadata; fix permission fixture cleanup and bound FIFO verification. Targeted independent corrective review approved; F-01, F-02 and F-03 closed. Final developer acceptance remains pending Node 24 CI on Ubuntu, Windows and macOS and explicit developer approval.

## Unreleased — IP-04-B

- Added source snapshot validation, persistence readiness and read-only comparison with authorized path-specific absence checks; R01 targeted independent corrective review approved. Final package acceptance remains pending. No baseline acceptance or writes.
- The project owner accepted IP-04-A and R01–R04 at 08d5aa2; Node 24 CI run 46587421900 succeeded on Ubuntu, Windows and macOS. Earlier pending statements below are historical.

## Unreleased — IP-04-A-R04

- Split invalid-byte filename and FIFO Inventory tests, detecting unsupported filename creation and bounding FIFO scans. Cross-platform acceptance remains pending successful CI.

## Unreleased — IP-04-A-R03

- Reject unquoted YAML merge-key spelling and validate Inventory issue ordering; independent review remains pending.

## Unreleased — IP-04-A-R02

- Preserve fatal root-integrity failures on exceptional Inventory paths and recheck before returning; corrective re-review remains pending.

## Unreleased — IP-04-A-R01

- Hardened Inventory root and directory authorization, runtime scope validation, Unicode filename decoding, and uncertain file observations; documented path-specific absence limits. Corrective review and cross-platform verification remain pending.

## Unreleased — IP-04-A

- Added read-only source Inventory scanning, byte hashes, scope identity, Inventory schema and validation, tests, and documented resource limits. Snapshot and Coverage remain unimplemented; independent review and cross-platform execution are pending.

## Unreleased — IP-03

- IP-03-R01 enforces relation endpoints, hardens relation and identity boundaries, aligns non-empty TypeScript contracts, and adds explicit persistence-readiness checks and an explicitly schema-only registry API. Independent re-review and cross-platform verification are pending.
- Added version 1 Knowledge, Evidence and Graph schemas, typed contracts, identity and relation rules, local schema registry, runtime validators, fixtures, tests and semantic documentation. Structural validity does not establish verification. Independent review and cross-platform verification are pending.

## Unreleased — IP-02

- Added YAML codec, configuration schema and loader, path and scope policies, bounded file access, atomic writes and byte hashing, with focused tests and documented limits. Independent review and cross-platform execution remain outstanding.
- Hardened mandatory secret exclusions, made development exclusions configurable, bounded managed writes, aligned YAML structural limits, rejected special-file reads, and expanded failure and adversarial tests.

## 0.1.0 — Foundation

- Added strict TypeScript build, npm lockfile, and Node 24 toolchain.
- Added initial CLI help, version, error handling, and JSON result envelope.
- Added compiled CLI integration tests and a three-platform CI workflow.
- Documented the initial architecture and project boundaries.

### In progress
- Add an experimental mixed structural analyzer for hash-bound Vue SFC scripts using the approved compiler-sfc dependency. C implementation is pending independent implementation review.

IP-09-C implementation received independent subdivision approval; its dependency approval remains separate. IP-09-D is authorized and in progress.

- IP-09-D adds opt-in static imported-binding test observations, exact-context graph orchestration and accepted-baseline coverage delegation; pending independent implementation review.

- Correct D-F01 silent imported-binding gaps with bounded, sanitized binding-location diagnostics; pending independent corrective review.

- Correct D-F02 detached property/element binding escapes using bounded, charged call association; pending independent corrective review.

- IP-09-D including R01/R02 passed independent corrective review; D-F01 and D-F02 are closed for the reviewed scopes. IP-09 integrated review is pending; overall acceptance remains a separate gate.

- Independent integrated IP-09 review approved the reviewed scope. Final developer acceptance remains pending after checkpoint review, developer-owned commit/push and exact-SHA Node24 cross-platform CI.

## 2026-12-03 IP-10 implementation acceptance

The developer accepted the architect-approved IP-10 implementation, including C-R01. C-F01 is closed for its reviewed scope and no R02 is required. This notice supersedes prior pending implementation-review status. Checkpoint preparation awaits independent review. Final acceptance awaits a developer-owned checkpoint, exact-SHA Node 24 platform CI and explicit acceptance. IP-11 remains unauthorized. See [implementation acceptance](docs/reviews/IP-10-IMPLEMENTATION-ACCEPTANCE.md).

IP-10 received final architect and explicit developer acceptance at `ae25d4e517173b824e36f2fd9569da5f06e886a2`. Final CI run 127329878194 on Node 24.22.3 recorded Ubuntu 605 passed, Windows 583 passed and 22 skipped, and macOS 597 passed and 8 skipped, with zero failures. IP-10-CI-F01 is closed. IP-11-A adds read-only bootstrap observation and remains pending independent review.

IP-11-A, including R01 and R02, received final architect and explicit developer acceptance. A-F01 and A-F02 are closed. IP-11-B adds candidate validation and an in-memory staging plan bound to an explicit decision. IP-11-B is pending independent review.

IP-11, including A/R01/R02 and B/R01, received final architect and explicit developer acceptance at `6a82f78d6a32d82484db73389bb8a571bd1ca6d8`. B-F01 is closed. Final CI run `127407401773` on Node 24.22.3/npm 11.19.1 passed on Ubuntu (660 passed), Windows (638 passed, 22 skipped), and macOS (652 passed, 8 skipped), with zero failures.

IP-12-A implements transaction metadata validation, exclusive local locking and a read gate. Independent review and developer acceptance are pending. Apply, recovery takeover and baseline acceptance belong to later packages.

IP-12-A received final architect and developer acceptance as an uncommitted layer over `6a82f78d6a32d82484db73389bb8a571bd1ca6d8`. Independent verification recorded Linux 694 passed and 6 capability skips and Windows 669 passed and 31 skips, with zero failures across 700 tests.

IP-12-B implements genuine-owner first-bootstrap apply, guarded journal publication, and explicit process-crash recovery. Independent review and developer acceptance are pending. IP-12-C has not started.

IP-12-B and B-R01 received final architect and developer acceptance as part of the uncommitted IP-12 layer on `6a82f78d6a32d82484db73389bb8a571bd1ca6d8`. Independent Linux verification of B ran 769 tests with 763 passed and six capability skips. Independent R01 verification passed the 171-test focused suite. The accepted starting suite for C contains 776 tests.

IP-12-C adds incremental preparation and whole-candidate validation, explicit lifecycle and review decisions, guarded publication, raw rollback and process-crash recovery. C and integrated IP-12 are pending independent review. Exact-commit three-platform CI follows the developer-controlled checkpoint. IP-13 remains pending.

IP-12-C-R01 rechecks the full IP-04 source comparison at incremental freshness boundaries and retains the comparison through recovery finish. C and R01 are pending independent review. The integrated acceptance checkpoint still requires full and three-platform verification.

## 2026-12-03 — IP-12 implementation acceptance and checkpoint preparation

The architect and developer accepted the implementations of IP-12-A, IP-12-B/R01, and IP-12-C/R01. The C/R01 finding on retained source comparison validity is closed in its reviewed scope. This entry supersedes the earlier pending implementation-review notes.

The submitted C/R01 focused verification on Windows with Node 24.16.0 recorded 97 passes and one skip across 98 incremental tests and 24 passes and four skips across 28 IP-04 controls. Independent Linux focused verification on Node 22.16.0 passed all 12 new regressions across separate runs and recorded 26 passes and two skips in IP-04 controls. Typecheck and build passed in that independent run.

The integrated checkpoint expects 874 tests. Final IP-12 acceptance awaits checkpoint verification review, the developer-owned commit and push, successful exact-commit Ubuntu, Windows, and macOS CI, and explicit developer acceptance. IP-13 remains pending. The existing cooperative filesystem, same-device hardlink, and recovery limitations still apply.


## IP-12 final acceptance and IP-13-A implementation

IP-12 received final architect and developer acceptance on main at `1758a66c5de0677fdc0b870f260bd6c0e535b26e`. GitHub Actions run `127635625914` on Node 24.22.3 recorded Ubuntu 874 passed, Windows 848 passed and 26 skipped, and macOS 865 passed and 9 skipped, with zero failures.

IP-13-A implements CLI argument dispatch, the four-field response envelope, read-only status and initial doctor. IP-13-A is pending independent review. IP-13-B and IP-13-C remain unstarted. See [CLI integration](docs/cli-integration.md).

IP-13-A received final architect and developer implementation acceptance over the IP-12 checkpoint `1758a66c5de0677fdc0b870f260bd6c0e535b26e`. Its 12 tests bring the accepted regression count to 886. IP-13-B adds read-only stored-model validation, graph validation, current coverage, context and impact. B is pending independent review.

IP-13-A and IP-13-B received final architect and developer implementation acceptance above the accepted IP-12 commit. The accepted regression baseline has 898 tests. IP-13-C adds the developer-authorized preview and fresh revalidation workflow, explicit recovery, and a fixed-path derived index. C and integrated IP-13 are pending independent review.

## 2026-12-04 — IP-13 implementation acceptance and checkpoint preparation

The architect and developer accepted IP-13-A, IP-13-B, and IP-13-C without further corrections. This entry supersedes the earlier pending implementation-review notes. The integrated checkpoint is based on accepted IP-12 commit `1758a66c5de0677fdc0b870f260bd6c0e535b26e` and expects 910 tests (874 IP-12 plus 12 each from A, B, and C).

C adopts the authorized preview-and-fresh-revalidation CLI workflow and narrow derived-index writer. The lease ends before the review interval between independent invocations. Read-gate checks are sequential observations. The cooperative local filesystem assumptions and documented transaction, recovery, and cache limits continue to apply.

C's submitted Windows verification with Node 24.16.0 passed 41 of 41 focused CLI tests and five of five affected Core tests. The full suite recorded 877 passes and 33 capability skips across 910 tests, with zero failures. Independent Linux verification with Node 22.16.0 and `NODE_NO_WARNINGS=1` passed typecheck and build and all 41 CLI tests across separate runs. Full Node 24 verification remains part of checkpoint preparation.

Final integrated IP-13 acceptance and release readiness await independent checkpoint review, a developer-owned commit and push, successful Ubuntu, Windows, and macOS CI on that exact commit, and explicit developer acceptance. IP-14 remains pending.

## 2026-12-04 — IP-14 implementation handoff

The architect and developer finally accepted IP-13 on main at `517758001cd3bd4dfc342c119f3b96cdada16137`. Its exact-commit Node 24.22.3 CI reported 910 tests per platform with zero failures. Ubuntu passed 910, Windows passed 884 with 26 capability skips, and macOS passed 901 with nine capability skips.

IP-14 adds five native Codex Skill templates, shared project instructions and the authorized read-only Requirement fingerprint CLI adapter. Independent architect review, native discovery evidence, developer acceptance and final checkpoint verification remain pending. See [Codex Skills](docs/codex-skills.md).

## 2026-12-04 — IP-14-R01

Clarified the optional analyzer configuration (N-F01) and canonical managed Knowledge destinations (N-F02) in the shared instructions and Bootstrap Skill after the developer-assisted Windows smoke. Native discovery found all five Skills, and the developer supplied five invocation transcripts. Independent internal instruction-loading events were unavailable. The Bootstrap proposal remained unpublished, and the final endpoint comparison found no differences. Two added deterministic tests bring the expected integrated baseline to 922. The limited Bootstrap retest and independent review remain pending. See [Codex Skills](docs/codex-skills.md).

## 2026-12-04 — IP-14 checkpoint preparation

The architect and developer accepted IP-14, IP-14-R01, and the limited native Bootstrap retest and endpoint evidence for checkpoint preparation. This supersedes the earlier pending implementation and smoke entries. IP-14 adds five repository Skill templates, shared instructions, and a read-only Requirement fingerprint command. R01 closed N-F01 and N-F02 in the limited Bootstrap retest and added two deterministic tests for an expected integrated baseline of 922. See [Codex Skills](docs/codex-skills.md).

Final integrated acceptance awaits independent checkpoint review, a developer-owned commit and push, successful exact-commit Ubuntu, Windows, and macOS CI, and explicit developer acceptance. IP-15 remains unstarted.

## 2026-12-04 — IP-15 implementation pending review

Added two advisory Codex hook templates and restrictive native Git rules. The developer-authorized IP-14 assertion now recognizes the added template directory. Nine new focused tests bring the expected integrated baseline to 931. Independent review and Native Smoke remain pending. See [Native Codex hooks and rules](docs/codex-hooks-rules.md).

## 2026-12-04 — IP-15 accepted for checkpoint preparation

The architect and developer accepted the reviewed IP-15 hooks and Rules templates, the single authorized IP-14 exact-list adaptation, and the limited Windows Native Smoke with endpoint preservation. This supersedes the earlier implementation-pending-review note. Nine new top-level regression tests bring the expected integrated baseline to 931. Active project-layer Rules discovery remains unobserved and is deferred to IP-18. See [Native Codex hooks and rules](docs/codex-hooks-rules.md).

Independent checkpoint review, a developer-owned commit and push, successful exact-commit Ubuntu, Windows and macOS Node 24 CI, and explicit developer acceptance remain required. IP-16 remains unstarted.


## 2026-12-04 — IP-16-A implementation pending review

IP-16-A adds Manifest v1, the fixed package asset catalog, and the read-only installation planner on accepted IP-15 commit `c73c9de353d47fa0e36e76d761f558cbb4e0d33b`. Sixteen focused tests bring the expected integrated baseline to 947. Native candidates are deferred. Independent architect review is pending, and IP-16-B and IP-16-C remain unstarted. See [installer planning](docs/installer.md).


## 2026-12-04 — IP-16-B implementation pending review

IP-16-A is accepted. IP-16-B adds create-only core publication under the genuine Sync lease and CLI init with read-only preview. Eleven focused tests bring the expected integrated baseline to 958. Independent architect review is pending. IP-16-C remains unstarted.


## IP-16-C partial implementation pending independent review

IP-16-A and IP-16-B are accepted. IP-16-C adds read-only installation Doctor and a blocked Native preview. Six focused tests bring the expected integrated baseline to 964. Native publication remains gated on a verified production launcher. IP-17 through IP-19 remain unstarted.


## 2026-12-04 - IP-16 Core Installer checkpoint scope

The developer accepted the reviewed IP-16 work for the Core Installer milestone. It includes Manifest v1, read-only plans, create-only Core init under the cooperative Sync lease, and installation-aware Doctor. The expected integrated baseline is 964 tests.

Native launcher binding, publication of the five Native resources, guarded manifest extension and installed-project Native Smoke move to IP-18 as mandatory v0.1.0 release gates. The Native refusal gate remains in effect.

Independent checkpoint review, a developer-owned commit and push, successful exact-commit Ubuntu, Windows and macOS Node 24 CI, and explicit developer acceptance remain required. IP-17 through IP-19 remain unstarted.


## 2026-12-04 - IP-17-A implementation pending independent review

IP-17-A adds exact release comparison, an explicit compatibility registry, read-only Core upgrade planning, and pure migration routing on the accepted IP-16 checkpoint. Production declares only 0.1.0, with zero forward upgrade edges and zero migration steps. Eleven focused tests bring the expected integrated baseline to 975. IP-17-B and C remain unstarted. See [upgrade and migration planning](docs/upgrade-migrations.md).


## 2026-12-05 - IP-17-B blocked at the Bootstrap candidate boundary

IP-17-A is accepted. IP-17-B adds the shared upgrade marker checks and a partial resource transaction and recovery implementation. Publication remains disabled pending authorization for the Bootstrap candidate engine to check the marker after synchronous validation and before its first managed read. The accepted integrated baseline is 975. IP-17-C remains unstarted. See [upgrade and migration planning](docs/upgrade-migrations.md).


## 2026-12-05 - IP-17-B Bootstrap candidate gate resolved

The final scope extension places the fixed upgrade-marker check after Bootstrap candidate validation and before its first managed observation. The unchanged Bootstrap suite and direct-consumer gate tests pass. The temporary publication hold is removed. Nine focused B tests bring the expected integrated baseline to 984 pending independent review. Production still has zero forward edges and migrations. IP-17-C remains unstarted. See [upgrade and migration planning](docs/upgrade-migrations.md).


## IP-17-C implementation pending independent review

Added registered data execution and semantic-preservation validation, a disposable fixture transaction and separate reviewed data recovery, production update and migrate commands, and installation Doctor version assessment. The direct Knowledge loader now refuses uncertain or interrupted staging. The production 0.1.0 compatibility and migration definitions retain zero forward transitions.

## IP-17 integrated checkpoint preparation

The developer has accepted the reviewed IP-17-A, final enabled IP-17-B, and IP-17-C implementation scope. The final integrated checkpoint is pending one full local verification and independent architect review. The implementation adds bounded release compatibility and migration registries, read-only planning, reviewed Core resource transactions, shared marker gates, and registered deterministic data execution with semantic-preservation validation. Core recovery uses a distinct bounded journal and reviewed rollback or finish under the genuine shared Sync lease. Production 0.1.0 remains at Manifest v1 with zero forward resource-upgrade edges and zero production migration steps. The only executable data-migration transaction is a closed disposable fixture proof; no production transition is enabled. No checkpoint verification success is claimed here.

IP-18 remains responsible for Native Launcher binding and publication, Native Manifest extension, installed-project smoke, active project Rules discovery, and supported Native POSIX verification. These remain mandatory v0.1.0 release gates. Final IP-17 acceptance also requires successful checkpoint verification and exact-commit three-platform CI after developer-owned Git operations.


## IP-18-C1 validation

Added disposable C#, Vue/TypeScript and mixed profile validation for the accepted Core and CLI. The developer-assisted Skills and new-session retrieval require separate observations. Native launcher acceptance and later release gates remain open.

## 2026-12-06 - IP-18-C1 accepted with deferred controls

Closed IP-18-C1 after independent review and developer acceptance. All three representative fixture lanes passed, the Mixed Requirement reached verified with all five criteria satisfied, and the whole-claim evidence reconciliation committed and was verified. Persistent Knowledge retrieval and automatic Skill selection were observed. The controlled full regression recorded 997 tests, 963 passes, 34 capability skips, and zero failures or cancellations.

The additional S06 host-visible negative controls for `project-sync`, `project-develop`, and `project-review` are **DEFERRED**. IP-18-A retains the Native launcher blocker and is the next target pending separate authorization. Existing IP-18-B, IP-18-C2, and IP-19 prerequisites remain in force.


## Unreleased ? Core-first v0.1.0 scope

The developer approved [ADR-001](docs/decisions/ADR-001-core-first-v0.1.0.md) for Core, CLI and five instruction-only Codex Skills. IP-01 through IP-17 are accepted. IP-18-C1 remains closed and accepted with deferred S06 controls for `project-sync`, `project-develop` and `project-review`. The IP-18-A investigation is accepted, with Native launcher implementation, IP-18-B and IP-18-C2 deferred to planned v0.2.0. Native installation remains blocked with `NATIVE_BINDING_UNVERIFIED`.

The IP-18 Core Release Gate is pending exact-candidate Node 24 CI on Windows, Ubuntu and macOS. CI provisions the .NET 10 SDK for the existing C1 application fixtures. IP-19 owns Core-first packaging and release integrity. This entry records a scope decision and pending verification.

## 2026-12-06 - IP-18 Core Release Gate accepted

The independent architect accepted IP-18 under ADR-001 on `main` at `038cf1168a81acdf901bf472148a55558e6b1cda` after reviewing the complete CI logs. Actions run `47673760278`, attempt `1`, used Node 24.22.3 and .NET SDK 10.0.404. Ubuntu job `146158677772` passed 997 with zero skips, Windows job `146158678144` passed 970 with 27 skips, and macOS job `146158678089` passed 987 with 10 skips. All three recorded zero failures, cancellations or todos. Typecheck, build, CLI version and help, and all three C1 fixture tests passed on each platform. [Accepted CI run](https://github.com/EhsanPazhooman/codex-agent-harness/actions/runs/47673760278/attempts/1)

IP-18-A implementation, IP-18-B and IP-18-C2 remain deferred to planned v0.2.0. Historical failures, analyzer limitations and deferred C1 controls remain recorded.

## Unreleased - Core-first v0.1.0 packaging candidate

The npm allowlist ships the compiled Core CLI and runtime modules, runtime schemas, semantic contract, five instruction-only Skill templates, shared instructions template and README. Native source fixtures remain available in the repository. The CLI identifies Native preview as a blocked compatibility diagnostic. The package remains private pending independent review and developer publication decisions.

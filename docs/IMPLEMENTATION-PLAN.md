IP-09-B including R01/R02 passed independent corrective review; B-F01 through B-F06 are closed for their reviewed scopes. Independent unprivileged Linux verification passed 413/413 tests. Historical at B review: IP-09-C dependency review was pending and production C was not yet authorized. Earlier pending-B entries are historical. See `docs/reviews/IP-09-B-R02-REVIEW.md` (from docs, `reviews/IP-09-B-R02-REVIEW.md`).

IP-09-B-R01 independent review closed B-F03 and B-F04 for their reviewed scopes. Original F01/F02 cases pass but remain pending follow-up closure; B-F05/B-F06 R02 corrections are pending independent verification. IP-09-B is not approved. See `docs/reviews/IP-09-B-R01-REVIEW.md`.

IP-09-B-R01 corrections for F01 through F04 are implemented and pending independent corrective verification; the findings are not yet closed. IP-09 remains incomplete. See `docs/reviews/IP-09-B-PRELIMINARY-REVIEW.md` and `docs/IP-09-B-COVERAGE.md`.

IP-09-A including R01 passed independent corrective review; IP09-A-F01, F02 and F03 are closed for their reviewed scopes. Independent unprivileged Linux verification passed 354/354 tests. IP-09-B is authorized; overall IP-09 remains incomplete. Earlier pending-A statements are historical. See `docs/reviews/IP-09-A-R01-REVIEW.md` (from docs, `reviews/IP-09-A-R01-REVIEW.md`).

IP-09-A-R01 corrections for F01, F02 and F03 are implemented pending independent corrective review; findings are not yet closed. IP-09 remains incomplete. See `structural-analyzers.md` and `reviews/IP-09-A-PRELIMINARY-REVIEW.md`.

IP-09-A is in progress; mandatory regression and resource-boundary verification remains incomplete. IP-09-B through D are not authorized in this execution. See `structural-analyzers.md`.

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

IP-07 subdivisions: A - Node Index and reference validation; B - merge and immutable adjacency; C - evidence and verification; D - bounded traversal. Each requires independent review. A-R01 is pending independent corrective review after A-F01, A-F02 and A-F03; B is preliminary; C and D remain outstanding. Integrated IP-07 remains incomplete.

# Codex Agent Harness — Master Implementation Plan

Target: v0.1.0; architecture: Technical Architecture Document v3.0 (29 Nov 2026).
Reconstructed 1 Dec 2026 from the supplied local repository ZIP and architecture/usage documents. This is a proposed execution plan, not a reconstruction of the lost conversation verbatim. Existing package IDs in `docs/semantic-contract.md` and `docs/source-awareness.md` take precedence. IDs IP-09 onward are proposed; IP-11/IP-12 already occur in infrastructure notes but their exact historical scope was not recovered. Review before adopting them.

## Non-negotiable architecture

- Local TypeScript strict/CommonJS, Node 24, npm, one modular monolith CLI. Native Codex handles semantic reasoning; Core does not call any model or run its own agent runtime.
- YAML 1.2 for Harness structured data and JSON Schema Draft 2020-12 assets, local Ajv registry; Markdown for instructions and meaning. Preserve native Codex TOML/JSON and npm JSON.
- Knowledge and semantic graph belong to the target project and Git; derived local state belongs to `.harness/`; no secrets or absolute paths in versioned data. Two persisted graphs, one in-memory unified graph. No vector/graph database, server or custom MCP in MVP.
- Evidence is a limited claim, not proof merely because its hash is present. Lifecycle, freshness, coverage and filesystem presence are distinct. Human approval is required for product decisions and baseline acceptance; recovery precedes trusted reads of partially applied state.
- Preserve secure path/scope policy, bounded I/O, no automatic truncation, no production access. The current 1 MiB, depth 64 and 10,000-node persistence limits must be tested or explicitly revisited before changing them.

## Execution packages and acceptance gates

| Package | Scope / deliverable | Acceptance gate | Dependencies / status |
| --- | --- | --- | --- |
| IP-01 | Project foundation, CLI envelope, TypeScript, Node, CI | Typecheck, build, CLI help/version, CI matrix | Implemented at b7d2b6b; final verification pending |
| IP-02 | Config, YAML, path/scope, bounded I/O, hash, atomic writes | Invalid YAML rejected; limits, links, secrets and failure injection; clean writes | Implemented at f743960; F-01 pending, final verification pending |
| IP-03 | 12 record models, evidence, identities, relation endpoints, schema registry | Valid/invalid fixtures, complete-vs-schema-only validation, persistence readiness and type tests | Implemented at 1b50483 incl. R01; targeted review positive, full acceptance pending |
| IP-04-A | Read-only Inventory, normalized scope/fingerprint, bytes/hash, status and gaps | Correct selection/exclusion, uncertainty, symlink/root integrity, validation, deterministic order | Accepted with R01–R04 at 08d5aa2; Node 24 matrix passed |
| IP-04-A-R03 | Proposed corrective pass only: F-01/F-02 | Regression tests fail before fix and pass after; all existing tests preserved; independent re-review and Node 24 check | Targeted review approved; accepted by developer |
| IP-04-B | Accepted snapshot contract and read-only source comparison | Added/modified/unchanged only with comparable observations; deleted only with authorized path-specific absence evidence; unresolved and changed scope surfaced; no auto-acceptance; schema/read limits | Accepted including R01 at 36c456f; Node 24 CI run 46600950461 passed |
| IP-04-C | Coverage engine | Numerator/denominator/scope/exclusions by level; unreadable not reviewed; partial totals uncertain; no false semantic coverage | Accepted including R01 at a68cf11; Node 24 CI run 46610108469 passed |
| IP-05 | Evidence freshness and sufficiency, verification precedence | Stale on changed or uncertain relevant evidence; fresh refutation precedence; no lifecycle downgrade merely from staleness | Accepted at d45de8f; successful CI run 46618427947 |
| IP-06 | Integrated Knowledge package | All four subdivisions, exact-checkpoint Node 24 CI and developer acceptance | Independently approved, pending checkpoint CI and developer acceptance; original `prompts/IP-06.md` remains authoritative |
| IP-06-A | Shared YAML resource hardening (TD-001) | Focused regressions, independent review and subsequent cross-platform Node 24 CI | Targeted independent review approved; TD-001 closure awaits integrated acceptance and cross-platform Node 24 CI |
| IP-06-B | Knowledge repository and safe loading | Complete original loading and filesystem requirements; independent review | R01 final targeted corrective review approved; F-01 through F-05 closed for reviewed scope |
| IP-06-C | Knowledge index and uniqueness | Complete original index and uniqueness requirements; independent review | Targeted independent review approved |
| IP-06-D | Requirement lifecycle and approval | Complete original lifecycle and decision requirements; independent review | D-R01 targeted independent review approved; D-F01/D-F02 closed, D-P01 accepted |
| IP-07 | Graph references, merge, traversal | Dangling nodes and invalid types rejected; edge deduplication preserves evidence; cycles terminate; directed/reverse traversal with limits | IP-03/04/06; recovered ID |
| IP-08 | Database referential integrity | Entity/property/column links, constraint/index validity; schema knowledge levels not deployment claims | IP-06/07; recovered ID |
| IP-09 | Structural analyzers (TS/JS, Vue SFC; C# via agent or reviewed optional analyzer) | Resolved imports/symbols/tests with origin; unresolved recorded; no invented dependency; coverage integration | IP-04/07; proposed |
| IP-10 | Context and Impact | Relevant bounded graph traversal and freshness/draft warnings; candidate paths not guaranteed required edits | IP-05/06/07/08/09; proposed |
| IP-11 | Bootstrap workflow and candidate staging contract | Read-only target source; candidate evidence, unknowns, coverage and explicit approval; no actual baseline acceptance until IP-12 safe | IP-04–10; proposed scope |
| IP-12 | Sync, transaction, lock, recovery | Prepare/apply separation; validate candidate, check hashes/conflict; byte backups before writes; snapshot last; crash recovery preserves external edits; no half-applied reads | IP-11; proposed scope; test before real use |
| IP-13 | Complete CLI integration | Commands from architecture with consistent JSON envelope/exit codes, read-only vs mutation boundary, status/doctor | IP-04–12; proposed |
| IP-14 | Five native Codex Skills | Bootstrap, sync, requirements, develop, review; explicit tool calls, human approval, scope and unknowns | IP-12/13; proposed |
| IP-15 | Native Codex hooks and rules | Actual supported Codex version and event schemas verified; no hidden baseline updates or overclaimed enforcement | IP-14; proposed |
| IP-16 | Installer, manifest, ownership and init | Idempotent init; preserve user AGENTS/config/data; safe gitignore, conflict report, no sudo | IP-13–15; proposed |
| IP-17 | Upgrade and migrations | Version checks, explicit migration, backup/rollback/conflict handling; preserve knowledge and user ownership | IP-12/16; proposed |
| IP-18 | End-to-end and security validation | Three representative C#, Vue/TS, mixed projects; real Codex scenarios, cross-platform Node 24 CI, adversarial and crash tests | IP-13–17; proposed |
| IP-19 | Packaging and release | npm pack and clean tarball installation; schemas/templates/contract shipped; license/name/permissions verified; release candidate reviewed | IP-18; proposed |

Milestone mapping follows document §15: M0 foundation, M1 data models, M2 source awareness (including analyzers/impact), M3 agentic workflows, M4 installer/updates, M5 validation/release. Packages may span milestones; readiness is determined by acceptance gates, not number of packages.

## Workflow

Specification → scoped implementation prompt → Codex implementation → typecheck/build/tests → separate independent review → corrective prompt if needed → explicit human approval → commit. Record the evidence, unresolved decisions and next action in DEVELOPMENT-STATE.md after every phase. No automatic commit, push or approval.

Open design decisions: target project scale and storage policy; precise analyzer capabilities and supported Codex version; snapshot, comparison and coverage schemas; CLI integration details; release/license/package checks. Do not silently decide these in a corrective pass.

Open technical debt: TD-001, Shared YAML Serialization Resource Hardening (High), concerned the shared serializer's allocation before its byte-limit check. IP-06-A and integrated IP-06 passed independent review; TD-001 closure awaits the developer-created and pushed checkpoint, successful exact-commit cross-platform Node 24 CI, and explicit developer acceptance. See DEVELOPMENT-STATE.md.
# IP-06 status

IP-06 is independently approved and ready for checkpoint preparation, pending exact-checkpoint cross-platform Node 24 CI and developer acceptance. Independent Linux verification passed the original 199-test and augmented 200-test suites, 175 lifecycle assertions and 21 integrated assertions. See `knowledge-lifecycle.md` for boundaries. IP-05 is owner accepted at `d45de8f0cf411961d6979e4744be9e93f2c2eade`, successful Actions run `46618427947`.

IP-09-C: pending independent implementation review under the approved dependency proposal. IP-09-D and IP-10 remain outside the current authorization.

IP-09-C implementation and its dependency proposal were separately approved. IP-09-D is authorized under `docs/prompts/IP-09-D.md`; integrated review and acceptance remain separate.

IP-09-D implementation and mandatory verification are complete for independent review. D is PENDING INDEPENDENT IMPLEMENTATION REVIEW; integrated review, developer checkpoint and cross-platform Node24 CI remain separate gates.

IP-09-D-R01 corrects D-F01 pending independent corrective review. Retain the preliminary review and earlier D evidence as historical records; no integrated acceptance or IP-10 work is authorized.

IP-09-D-R02 corrects the residual D-F02 receiver escape pending independent corrective review. D-F01/D-F02 are not independently closed; integrated IP-09 review and IP-10 remain outside this gate.

IP-09-D including R01/R02 is independently approved; D-F01 and D-F02 are closed for their reviewed scopes. IP-09 is pending independent integrated review, not finally accepted. Earlier pending/changes-requested notes remain historical; the developer checkpoint, exact-SHA cross-platform Node24 CI and explicit acceptance follow separately.

Independent integrated IP-09 review is APPROVED for the reviewed scope; final developer acceptance remains PENDING. The independent review examined architecture v3.0 sections 7 and 9 with the approved profile limitations. The next gates are independent checkpoint-preparation review, developer-owned commit/push, exact-SHA Node24 cross-platform CI and explicit acceptance. No IP-10 is authorized.

## IP-10-A status — BLOCKED/INCOMPLETE (2026-12-02)

IP-09 is accepted at c868972d84f5e9c88586bd4e7437e5b9a2a539b2. IP-10-A is authorized; implementation and required local checks remain incomplete. IP-10-B and IP-10-C are not authorized. Final IP-10 acceptance remains pending.

IP-10-A continuation remains INCOMPLETE: preliminary preflight and budget helpers and three focused tests exist, but the query API, selection, integration and required regression matrix are not implemented. Independent A review has not been reached.

IP-10-A1 is PENDING INDEPENDENT A1 REVIEW after local primitive tests and regression checks. IP-10-A remains INCOMPLETE; A2–A4 require separate authorization and review. B/C remain unauthorized.

Independent A1 review requested changes on A1-F01–F05. IP-10-A1-R01 — PENDING INDEPENDENT REVIEW after local corrections and verification; no finding is independently closed and A1 is not accepted. IP-10-A remains incomplete; A2–A4, B and C are not authorized.

Independent R01 review closed A1-F01, F03, F04 and F05, verified the 4097-byte regression, and left F02 partially resolved and F06/F07 open. IP-10-A1-R02 — PENDING INDEPENDENT REVIEW after local corrections and checks; A1 is not accepted. IP-10-A remains incomplete; A2–A4, B and C are not authorized.

IP-10-A1 including R01/R02 is accepted by the developer; A1-F01–F07 are closed for their reviewed scope. IP-10-A2 is authorized and in progress; A3/A4/B/C are not authorized. Final IP-10-A and IP-10 gates remain pending.

IP-10-A2 — BLOCKED/INCOMPLETE: preliminary implementation and tests exist, but required construction accounting, boundary and isolation verification and full documentation remain incomplete. Independent A2 review has not been reached.

IP-10-A2 — PENDING INDEPENDENT REVIEW. The continuation completed the owned context, bounded catalog accounting, coverage projection, and local Node 24 verification (36 focused, 548 total, 519 passed, 29 platform skips, zero failures). A1 acceptance stands. A3/A4/B/C remain unauthorized and the final A and IP-10 gates remain pending.

The developer accepted IP-10-A2 on 2026-12-02 after independent review approved it. IP-10-A3 is authorized and in progress. A4/B/C remain unauthorized and the final A and IP-10 gates remain pending. See docs/reviews/IP-10-A2-FINAL-ACCEPTANCE.md.

IP-10-A3 — PENDING INDEPENDENT REVIEW. The private selection and shared work accounting passed local Node 24 verification (49 focused, 561 total, 532 passed, 29 platform skips, zero failures). A1/A2 acceptance stands. A4/B/C remain unauthorized and the final A and IP-10 gates remain pending.

The developer accepted IP-10-A3 after independent review approved it. IP-10-A4 is authorized and in progress. Integrated A acceptance remains pending. B/C remain unauthorized. See docs/reviews/IP-10-A3-FINAL-ACCEPTANCE.md.

IP-10-A4 — PENDING INDEPENDENT REVIEW. The exported resolver, bounded result admission, and local integrated verification passed on Node 24 (62 focused, 574 total, 545 passed, 29 platform skips, zero failures).

IP-10-A — PENDING INDEPENDENT A REVIEW. Developer acceptance of integrated A is pending. B/C remain unauthorized.

## IP-10-B — IN PROGRESS

The developer accepted A4 and integrated IP-10-A after independent architect approval. The acceptance applies to the working tree at the existing IP-09 checkpoint. See [A4 acceptance](reviews/IP-10-A4-FINAL-ACCEPTANCE.md) and [integrated A acceptance](reviews/IP-10-A-FINAL-ACCEPTANCE.md). B is authorized. C requires separate authorization.

## IP-10-B — INCOMPLETE/BLOCKED

The B implementation and focused checks are available. The unchanged A4 test asserts exactly two enumerable context exports. B requires two additional public exports, so the focused A/B run and full suite each stop short of a clean result. A remains accepted. B awaits resolution of the export assertion. C is unstarted and requires separate authorization.

## IP-10-B — PENDING INDEPENDENT REVIEW

The developer authorized the one-line A4 assertion update for the two additional B barrel exports. All 75 A/B focused tests and all 73 IP-07 focused tests passed. The full Node 24 run reported 587 total, 558 passed, 29 platform skips and zero failures, cancellations or todos. Typecheck, build, CLI and preservation checks passed. A remains accepted. B awaits independent review. C is unstarted and requires separate authorization.

## IP-10-C — IN PROGRESS

B has developer acceptance after independent architect approval. See [B final subphase acceptance](reviews/IP-10-B-FINAL-ACCEPTANCE.md). C is authorized. Integrated review and checkpoint preparation remain later gates.

## IP-10-C — PENDING INDEPENDENT REVIEW

A and B remain accepted. Local Node 24 verification passed. The full suite recorded 599 total, 570 passed, 29 platform skips and zero failures, cancellations or todos. All 87 A/B/C focused and 104 legacy-focused tests passed. The exact-lock cached runtime-only installation and installed-schema smoke passed in an isolated temp directory.

## Integrated IP-10 — PENDING INDEPENDENT REVIEW

C and the integrated IP-10 implementation await independent review. There is no new staged checkpoint or exact-SHA platform CI run. The developer retains staging, commit and push. IP-11 has not started.

## IP-10-C-R01 — VERIFICATION BLOCKED ON AGGREGATE BOUNDARY ISOLATION

The C-F01 accounting correction passed local Node 24 verification. The full suite recorded 603 total, 574 passed, 29 platform skips and zero failures, cancellations or todos. All 91 A/B/C/R01 and 104 legacy-focused tests passed, including the archived differentials. The isolated cached runtime-only install and smoke passed. Corrected work makes the genuine 9,999/10,000 end-to-end reference boundary unreachable. Exact aggregate-counter isolation through a small production seam is awaiting separate authorization. A and B remain accepted. C and integrated IP-10 remain unaccepted. IP-11 has not started.

## IP-10-C-R01 — PENDING INDEPENDENT REVIEW

The architect authorized extraction of the existing aggregate admission predicate and its single C call-site change. The production helper admits 9,999 and 10,000 occurrences and rejects 10,001 without counter mutation. Genuine full-query fixtures continue to show earlier work refusal. C and integrated IP-10 await independent review.

## 2026-12-03 IP-10 implementation acceptance

The developer accepted the architect-approved IP-10 implementation, including C-R01. C-F01 is closed for its reviewed scope and no R02 is required. This notice supersedes prior pending implementation-review status. Checkpoint preparation awaits independent review. Final acceptance awaits a developer-owned checkpoint, exact-SHA Node 24 platform CI and explicit acceptance. IP-11 remains unauthorized. See [implementation acceptance](reviews/IP-10-IMPLEMENTATION-ACCEPTANCE.md).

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

IP-13-A implements CLI argument dispatch, the four-field response envelope, read-only status and initial doctor. IP-13-A is pending independent review. IP-13-B and IP-13-C remain unstarted. See [CLI integration](cli-integration.md).

IP-13-A received final architect and developer implementation acceptance over the IP-12 checkpoint `1758a66c5de0677fdc0b870f260bd6c0e535b26e`. Its 12 tests bring the accepted regression count to 886. IP-13-B adds read-only stored-model validation, graph validation, current coverage, context and impact. B is pending independent review.

IP-13-A and IP-13-B received final architect and developer implementation acceptance above the accepted IP-12 commit. The accepted regression baseline has 898 tests. IP-13-C adds the developer-authorized preview and fresh revalidation workflow, explicit recovery, and a fixed-path derived index. C and integrated IP-13 are pending independent review.

## 2026-12-04 — IP-13 implementation acceptance and checkpoint preparation

The architect and developer accepted IP-13-A, IP-13-B, and IP-13-C without further corrections. This entry supersedes the earlier pending implementation-review notes. The integrated checkpoint is based on accepted IP-12 commit `1758a66c5de0677fdc0b870f260bd6c0e535b26e` and expects 910 tests (874 IP-12 plus 12 each from A, B, and C).

C adopts the authorized preview-and-fresh-revalidation CLI workflow and narrow derived-index writer. The lease ends before the review interval between independent invocations. Read-gate checks are sequential observations. The cooperative local filesystem assumptions and documented transaction, recovery, and cache limits continue to apply.

C's submitted Windows verification with Node 24.16.0 passed 41 of 41 focused CLI tests and five of five affected Core tests. The full suite recorded 877 passes and 33 capability skips across 910 tests, with zero failures. Independent Linux verification with Node 22.16.0 and `NODE_NO_WARNINGS=1` passed typecheck and build and all 41 CLI tests across separate runs. Full Node 24 verification remains part of checkpoint preparation.

Final integrated IP-13 acceptance and release readiness await independent checkpoint review, a developer-owned commit and push, successful Ubuntu, Windows, and macOS CI on that exact commit, and explicit developer acceptance. IP-14 remains pending.

## 2026-12-04 — IP-14 implementation

IP-13 received final architect and developer acceptance on main at `517758001cd3bd4dfc342c119f3b96cdada16137` with 910 tests on each exact-commit Node 24.22.3 CI platform. IP-14 implements the five Skill templates, shared instructions and authorized read-only Requirement fingerprint CLI adapter. The IP-13 preview and fresh revalidation sequence governs managed changes.

The IP-14 acceptance gates are independent architect review, observed native discovery and explicit activation, full regression and exact-commit three-platform Node 24 CI at the developer-controlled checkpoint, and explicit developer acceptance. See [Codex Skills](codex-skills.md) for the manual matrix and host observations. IP-15 remains unstarted.

## 2026-12-04 — IP-14-R01 follow-up

The Windows native smoke on Codex CLI 0.172.0 discovered all five fixture Skills. The developer supplied five invocation transcripts, and independent internal instruction-loading events were unavailable. The final fixture and recorded repository inventories matched their original endpoints.

R01 addresses N-F01 and N-F02 by clarifying Bootstrap analyzer configuration and Knowledge destination paths. The correction leaves the accepted CLI and Core intact and adds two deterministic tests for an expected integrated baseline of 922. Independent review, a pending developer-assisted Bootstrap retest and developer acceptance precede checkpoint verification and exact-commit CI. See [Codex Skills](codex-skills.md).

## 2026-12-04 — IP-14 checkpoint preparation, including R01

The architect and developer accepted the IP-14 implementation, R01 instruction corrections, limited native Bootstrap retest, and endpoint preservation evidence. This supersedes the earlier pending implementation and retest entries and authorizes checkpoint preparation on accepted IP-13 commit `517758001cd3bd4dfc342c119f3b96cdada16137`. The expected test progression is 910 for IP-13, 920 with IP-14, and 922 with R01. The limited Bootstrap retest closed N-F01 and N-F02. See [Codex Skills](codex-skills.md).

Final integrated acceptance requires local Node 24 regression, independent review, a developer-owned commit and push, successful three-platform CI on that exact commit, and explicit developer acceptance. IP-15 remains unstarted. Installation, upgrades, broad native E2E, and release remain later packages.

## 2026-12-04 — IP-15 implementation pending review

The proposed IP-15 templates target the verified Codex 0.172.0 host contract. Nine focused checks bring the expected integrated baseline to 931. Independent review and developer-assisted Native Smoke remain pending. Safe production launcher binding and activation belong to IP-16. See [Native Codex hooks and rules](codex-hooks-rules.md).

## 2026-12-04 — IP-15 accepted for checkpoint preparation

IP-15 has passed architect and developer review for the limited implementation and Windows Native Smoke scope. This supersedes earlier pending implementation and smoke statuses. The expected integrated baseline is 931 tests. Local integrated Node 24 regression and exact-commit CI are separate gates. Active project-layer Rules discovery remains unobserved. IP-18 owns that verification and Native POSIX execution. IP-16 owns production launcher binding, installed-project configuration integration and ownership. IP-17 through IP-19 remain future work. See [Native Codex hooks and rules](codex-hooks-rules.md).

Independent checkpoint review, a developer-owned commit and push, successful exact-commit Ubuntu, Windows and macOS Node 24 CI, and explicit developer acceptance remain required. IP-16 remains unstarted.


## 2026-12-04 — IP-16-A implementation pending review

IP-16-A adds Manifest v1, the fixed package asset catalog, and the read-only installation planner on accepted IP-15 commit `c73c9de353d47fa0e36e76d761f558cbb4e0d33b`. Sixteen focused tests bring the expected integrated baseline to 947. Native candidates are deferred. Independent architect review is pending, and IP-16-B and IP-16-C remain unstarted. See [installer planning](installer.md).


## 2026-12-04 — IP-16-B implementation pending review

IP-16-A is accepted. IP-16-B adds create-only core publication under the genuine Sync lease and CLI init with read-only preview. Eleven focused tests bring the expected integrated baseline to 958. Independent architect review is pending. IP-16-C remains unstarted.


## IP-16-C partial implementation pending independent review

IP-16-A and IP-16-B are accepted. IP-16-C adds read-only installation Doctor and a blocked Native preview. Six focused tests bring the expected integrated baseline to 964. Native publication remains gated on a verified production launcher. IP-17 through IP-19 remain unstarted.


## 2026-12-04 - IP-16 Core Installer checkpoint scope

IP-16 is the Core Installer milestone for this checkpoint. The approved scope supersedes earlier pending plans that assigned production Native installation to IP-16. Core delivers Manifest v1, ownership, idempotent init, installation-aware Doctor, and safe refusal of unverified Native installation. The expected integrated baseline is 964 tests.

IP-17 covers upgrades and migrations for supported contracts with ownership and Knowledge preservation. Its migration scope excludes deferred Native publication and fixture assets carry no production ownership. IP-18 must implement and verify production binding, opt-in publication of the five Native resources, and guarded manifest extension. It must also verify installation-aware readiness distinctions, installed-project Native Smoke, project-layer Rules discovery, supported POSIX Native execution and representative safety and failure behavior. An unresolved binding requires an explicit architecture decision.

These IP-18 deliverables block the complete v0.1.0 release in IP-19. Any further scope relaxation requires explicit developer approval. Milestone ordering remains IP-17, IP-18 and IP-19 after this checkpoint.

Independent checkpoint review, a developer-owned commit and push, successful exact-commit Ubuntu, Windows and macOS Node 24 CI, and explicit developer acceptance remain required. IP-17 through IP-19 remain unstarted.


## 2026-12-04 - IP-17-A implementation pending independent review

IP-17-A adds exact release comparison, an explicit compatibility registry, read-only Core upgrade planning, and pure migration routing on the accepted IP-16 checkpoint. Production declares only 0.1.0, with zero forward upgrade edges and zero migration steps. Eleven focused tests bring the expected integrated baseline to 975. IP-17-B and C remain unstarted. See [upgrade and migration planning](upgrade-migrations.md).


## 2026-12-05 - IP-17-B blocked at the Bootstrap candidate boundary

IP-17-A is accepted. IP-17-B adds the shared upgrade marker checks and a partial resource transaction and recovery implementation. Publication remains disabled pending authorization for the Bootstrap candidate engine to check the marker after synchronous validation and before its first managed read. The accepted integrated baseline is 975. IP-17-C remains unstarted. See [upgrade and migration planning](upgrade-migrations.md).


## 2026-12-05 - IP-17-B Bootstrap candidate gate resolved

The final scope extension places the fixed upgrade-marker check after Bootstrap candidate validation and before its first managed observation. The unchanged Bootstrap suite and direct-consumer gate tests pass. The temporary publication hold is removed. Nine focused B tests bring the expected integrated baseline to 984 pending independent review. Production still has zero forward edges and migrations. IP-17-C remains unstarted. See [upgrade and migration planning](upgrade-migrations.md).


## IP-17-C implementation status

IP-17-C implements registered semantic-preserving execution in disposable fixtures. Data migration uses separate journal and recovery admission behind the shared primary Sync lease. Production update and migrate assess the actual 0.1.0 release and declared domain profiles. Existing production registries contain no forward transition. Independent review precedes the final integrated checkpoint. IP-18 retains the Native Launcher, publication, Manifest extension, installed-project smoke, active rules discovery, and POSIX verification gates.

## IP-17 checkpoint preparation

The reviewed IP-17 implementation is ready for its final integrated verification pass, subject to preservation preflight. That pass is one typecheck, one build, and one full regression against the 994-test expected baseline. Independent architect review and exact-commit three-platform Node 24 CI remain conditions for final IP-17 acceptance; no result is asserted by this planning entry.

The production upgrade and migration registries remain empty of forward transitions. A future production data migration requires explicit version contracts and validators, semantic-preservation evidence, bounded domain adapters, reviewed profile and Manifest transition, derived-state policy, and production recovery integration. Fixture schemas and versions do not define released production history. The data-migration journal stays separate from the Core upgrade journal and uses the existing shared marker and genuine primary lease.

IP-18 still owns Native Launcher binding, Native publication and Manifest extension, installed-project Native Smoke, active project Rules discovery, supported Native POSIX verification, integrated E2E, and safety verification. These remain mandatory v0.1.0 release gates. IP-19 retains npm packaging and release verification.


## IP-18-C1 validation

The approved reordering permits C1 Core and Skills validation while IP-18-A remains blocked on the launcher and B remains pending. C2 requires both tracks and retains actual Windows and POSIX Native execution, installed Hooks and active project Rules discovery. IP-19 remains blocked on the mandatory IP-18 gates. Exact-commit Ubuntu, Windows and macOS Node 24 CI belongs to a later developer-owned checkpoint after IP-18 completion.

## 2026-12-06 - IP-18-C1 closed with deferred controls

**ACCEPTED WITH DEFERRED CONTROLS.** Independent closure review and explicit developer acceptance are complete. The controlled full regression passed with 997 tests counted, 963 passed, 34 capability skips, and zero failures, cancellations or todos. The Mixed Requirement is verified following the committed whole-claim evidence reconciliation. Persistent Knowledge retrieval and automatic Skill selection were observed.

Additional host-visible S06 negative-control observations for `project-sync`, `project-develop`, and `project-review` are **DEFERRED** by developer decision. Preserve the accepted Bootstrap and Requirements observations, existing CLI refusals and endpoint comparisons, security controls, analyzer coverage limits, and bounded Context/Impact verification.

The next development target is IP-18-A, which retains its Native launcher blocker and requires separate authorization before work begins. IP-18-B remains pending. IP-18-C2 depends on both tracks and retains actual Windows and POSIX Native execution, installed Hooks, and active project Rules discovery. IP-19 remains blocked on the mandatory IP-18 gates. Exact-commit three-platform Node 24 CI remains a later developer-owned checkpoint.


## 2026-12-06 ? Core-first v0.1.0 release plan

[ADR-001](decisions/ADR-001-core-first-v0.1.0.md) governs the current release order. Earlier roadmap and checkpoint entries retain their historical scope.

| Work | Current disposition |
| --- | --- |
| IP-01 through IP-17 | **ACCEPTED** within their reviewed scopes. |
| IP-18-C1 | **ACCEPTED WITH DEFERRED CONTROLS** and closed. The host-visible S06 controls for `project-sync`, `project-develop` and `project-review` remain deferred. |
| IP-18-A investigation | **ACCEPTED**. Native launcher implementation remains blocked and is deferred to planned v0.2.0. |
| IP-18-B and IP-18-C2 | **DEFERRED TO PLANNED v0.2.0**. Production installation, lifecycle Hooks, Rules and integrated Native verification require separate acceptance. |
| IP-18 Core Release Gate | **ACCEPTED** under ADR-001 after independent review of the exact-commit CI logs. |
| IP-19 | Core-first packaging and release readiness, in progress from the accepted IP-18 baseline. See the [consolidated implementation prompt](prompts/IP-19.md). |

The accepted starting point is `34dc611fa87b7837962b4d99544341f3b97cbb9e` on `main`. Its accepted Windows Node 24.16.0 regression counted 997 tests, with 963 passes, 34 capability skips and zero failures, cancellations or todos. Earlier failures and the accepted bounded verification and analyzer limitations remain part of the record.

The matrix retains the complete `npm test` suite, including security, recovery and Native refusal tests. It provisions the .NET 10 SDK and passes its selected executable to the existing C1 application fixtures. Test assertions, scope and capability skips retain their accepted contracts.

IP-18 was accepted on `main` at `038cf1168a81acdf901bf472148a55558e6b1cda`. Actions run `47673760278`, attempt `1`, used Node 24.22.3 and .NET SDK 10.0.404. Ubuntu job `146158677772` passed 997 with zero skips, Windows job `146158678144` passed 970 with 27 skips, and macOS job `146158678089` passed 987 with 10 skips. Each platform recorded zero failures, cancellations or todos and passed typecheck, build, CLI version and help, and all three C1 fixture tests. [Accepted CI run](https://github.com/EhsanPazhooman/codex-agent-harness/actions/runs/47673760278/attempts/1)

IP-19 begins on the accepted Core gate baseline. It verifies the actual installed tarball and final release metadata under the approved scope. Future packaging changes require verification on their own exact commit before release. Publication requires independent final review and separate developer authorization.

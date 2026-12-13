## IP-20-E private 0.2.0 release candidate

IP-20-A through D and R01 engineering are accepted. Legacy remains the default. Public Standard and Large selectors use the pinned contracts described in [resource profiles](resource-profiles.md). The 0.1.0 to 0.2.0 forward upgrade uses the existing Core asset and Manifest v1 transaction. Final Portal Apply, three-platform CI and independent release acceptance remain pending.

IP-09-B including R01/R02 passed independent corrective review; B-F01 through B-F06 are closed for their reviewed scopes. Independent unprivileged Linux verification passed 413/413 tests. Historical at B review: IP-09-C dependency review was pending and production C was not yet authorized. Earlier pending-B entries are historical. See `docs/reviews/IP-09-B-R02-REVIEW.md` (from docs, `reviews/IP-09-B-R02-REVIEW.md`).

IP-09-B-R01 independent review closed B-F03 and B-F04 for their reviewed scopes. Original F01/F02 cases pass but remain pending follow-up closure; B-F05/B-F06 R02 corrections are pending independent verification. IP-09-B is not approved. See `docs/reviews/IP-09-B-R01-REVIEW.md`.

IP-09-B-R01 corrections for F01 through F04 are implemented and pending independent corrective verification; the findings are not yet closed. IP-09 remains incomplete. See `docs/reviews/IP-09-B-PRELIMINARY-REVIEW.md` and `docs/IP-09-B-COVERAGE.md`.

IP-09-A including R01 passed independent corrective review; IP09-A-F01, F02 and F03 are closed for their reviewed scopes. Independent unprivileged Linux verification passed 354/354 tests. IP-09-B is authorized; overall IP-09 remains incomplete. Earlier pending-A statements are historical. See `docs/reviews/IP-09-A-R01-REVIEW.md` (from docs, `reviews/IP-09-A-R01-REVIEW.md`).

IP-09-A-R01 corrections for F01, F02 and F03 are implemented pending independent corrective review; findings are not yet closed. IP-09 remains incomplete. See `structural-analyzers.md` and `reviews/IP-09-A-PRELIMINARY-REVIEW.md`.

IP-09-A is in progress, not pending review: preliminary intake, parser and focused regressions exist, but mandatory security and resource verification remains incomplete. See `structural-analyzers.md`.

IP-08 FINAL DEVELOPER ACCEPTANCE - 2026-12-02: accepted and closed on main at `4a131677fab469e122f812a42ee1c37a1c790ca1`; DB-F01 is closed for its reviewed scope. The acceptance record reports exact-checkpoint Node 24 CI: Ubuntu 292 passed, Windows 274 passed/18 skipped, macOS 286 passed/6 skipped, zero failures. IP-09-A is authorized; IP-09 remains incomplete. Earlier status statements are retained as history and superseded where applicable. See `docs/reviews/IP-08-FINAL-ACCEPTANCE.md` (from docs, `reviews/IP-08-FINAL-ACCEPTANCE.md`).

IP-08 status: CHECKPOINT PREPARATION ? PENDING CROSS-PLATFORM CI AND FINAL DEVELOPER ACCEPTANCE. IP-08 including R01 passed targeted independent corrective and scoped integrated implementation review; DB-F01 is closed for the reviewed scope. The independent unprivileged Linux Node 22.16.0/npm 10.9.2 run using bundled dependencies passed all 292 repository tests. Official Node 24 cross-platform CI on the exact new checkpoint and explicit developer acceptance remain required. IP-07 final acceptance remains valid; A-F01 through A-F03, B-F01/B-F02, D-F01 and TD-001 remain closed for their reviewed scopes. See `reviews/IP-08-R01-REVIEW.md`. Earlier status statements below are historical where superseded.

IP-08 independent review requested changes for DB-F01; 287 tests passed on unprivileged Linux. R01 separates diagnostic and success-model output accounting and is pending independent corrective review. IP-08 is not accepted; IP-09 remains unstarted. Historical statements below are superseded where applicable.

IP-08 database referential integrity is implemented pending independent review. It validates recorded members and context-bound mappings without database or filesystem access; see `database-integrity.md`. IP-07 remains finally accepted at `517e3de86b375c231a9f86aeb4fcc3bd69d1517e`. IP-09 remains unstarted. Historical status statements below are superseded where applicable.

IP-07 FINAL DEVELOPER ACCEPTANCE ? 2026-12-01: accepted on main at `517e3de86b375c231a9f86aeb4fcc3bd69d1517e`. The supplied acceptance record reports exact-checkpoint Node 24.22.3/npm 11.19.1 CI: Ubuntu 273 passed, Windows 255 passed/18 skipped, macOS 267 passed/6 skipped; zero failures. A-F01 through A-F03, B-F01/B-F02, D-F01 and TD-001 remain closed for their reviewed scopes. The Node 20 Actions runtime warning remains separate nonblocking maintenance. IP-08 is authorized; earlier pending-acceptance statements below are historical. See `reviews/IP-07-FINAL-ACCEPTANCE.md`.

IP-07 status: CHECKPOINT PREPARATION ? PENDING CROSS-PLATFORM CI AND FINAL DEVELOPER ACCEPTANCE. IP-07-A including R01, IP-07-B including R01, IP-07-C, IP-07-D including R01, and the integrated implementation passed independent review. A-F01 through A-F03, B-F01 and B-F02, and D-F01 are closed for the reviewed scope; TD-001 remains closed. The independent integrated review reported 272/272 original tests and 273/273 with the supplied integration regression on unprivileged Linux Node 22.16.0/npm 10.9.2. See `reviews/IP-07-INTEGRATED-REVIEW.md` and `reviews/IP-07-D-R01-REVIEW.md`. Final IP-07 acceptance requires successful Node 24 CI on Ubuntu, Windows and macOS for the exact developer-created checkpoint and explicit developer approval. No final acceptance or CI success is implied. Historical statuses and findings below are retained and superseded where applicable.

IP-07-D independent review requested changes for D-F01: 267 tests and 1,152 BFS comparisons passed, but 153 of 1,400 byte-budget cases had inconsistent retained-edge verification completeness. R01 corrects retained-edge accounting and is pending independent corrective review. Overall IP-07 remains incomplete. Earlier status statements are historical where superseded.

IP-07-C passed targeted independent review (251 tests and 144 cross-origin assertions on unprivileged Linux). IP-07-D bounded traversal is implemented pending independent review. Overall IP-07 remains incomplete pending integrated review and acceptance; earlier statements are historical where superseded.

IP-07-C passed targeted independent review: 251 tests and 144 cross-origin evidence outcome/freshness pairs passed on unprivileged Linux Node 22.16.0/npm 10.9.2. No blocking C finding was identified; see `reviews/IP-07-C-REVIEW.md`. IP-07-D is in progress; overall IP-07 remains incomplete. Earlier status statements are historical where superseded.

IP-07-B including R01 passed targeted independent corrective review; B-F01 and B-F02 are closed. IP-07-C on-demand graph verification is implemented pending independent review; IP-07-D and integrated IP-07 remain outstanding. Historical status statements below are superseded where applicable.

IP-07-B including R01 passed targeted independent corrective review; B-F01 and B-F02 are closed for the reviewed scope. Independent unprivileged Linux Node 22.16.0/npm 10.9.2 verification passed 238 tests, zero failed and zero skipped; see `reviews/IP-07-B-R01-REVIEW.md`. IP-07-C is in progress and overall IP-07 remains incomplete. Earlier status statements are historical where superseded.

IP-07-B independent review: CHANGES REQUESTED. Linux Node 22.16.0/npm 10.9.2 passed 235 tests with zero skips; B-F01 closed for the reviewed scope. B-F02 identified an 8,388,646-byte tuple allocation for an 8,388,613-byte lookup identity. R01 adds an inclusive 1 MiB lookup identity boundary and nested exact-edge maps; B-F02 is pending independent corrective verification. Overall IP-07 remains incomplete. Earlier status statements are historical where superseded.

IP-07-B implementation and focused regressions are pending independent review; B-F01 remains pending independent corrective verification. Overall IP-07 remains incomplete.

IP-07-A including R01 passed targeted independent corrective review; A-F01, A-F02 and A-F03 are closed for the reviewed scope. The Linux Node 22.16.0/npm 10.9.2 review passed 219 tests without skips; see `reviews/IP-07-A-R01-REVIEW.md`. IP-07-B remains in progress and overall IP-07 remains incomplete.

IP-07-A independent review: CHANGES REQUESTED. A-F01 (late aggregate processing), A-F02 (structural-limit classification) and A-F03 (DECLARED_IN parent identity) are addressed in R01 pending independent corrective review. Independent Linux verification reported 216 passed, zero failed and zero skipped; this did not close the findings.

IP-07 is subdivided into A (Node Index and reference validation), B (merge and immutable adjacency), C (evidence and verification), and D (bounded traversal). A-R01 is pending independent corrective review after A-F01, A-F02 and A-F03 were reported; preliminary B code is retained but not reviewed. C, D and integrated IP-07 remain outstanding. See `graph-engine.md`.

# Current acceptance and maintenance - 2026-12-01

The developer formally accepted IP-06 on `main` at checkpoint `93848b655e81a5921df890a08a9f35124f2b5d59`. IP-06-A, B including R01, C, D including R01, and the integrated implementation passed independent review. Independent Linux verification reported 200 tests passed, 175 lifecycle authorization assertions passed, and 21 integrated assertions passed. The developer-supplied `logs_126264554672.zip` records exact-checkpoint Node 24.22.3/npm 11.19.1 CI: Ubuntu 200 passed, Windows 182 passed and 18 skipped, macOS 194 passed and 6 skipped; installation, typecheck, build and CLI smoke checks passed on all three. No run ID was supplied.

**TD-001 - Shared YAML Serialization Resource Hardening: CLOSED.** Closure covers the reviewed serializer defect and does not establish a comprehensive process-memory guarantee.

**Maintenance - GitHub Actions Node 20 runtime deprecation:** nonblocking; update CI actions separately. No CI action upgrade is included in IP-07.

IP-07 is authorized and remains incomplete pending completion and independent review. Historical statements below are retained and superseded where applicable.

# Development state — 2026-12-01

**IP-06 — INDEPENDENTLY APPROVED, PENDING CHECKPOINT CI AND DEVELOPER ACCEPTANCE.** IP-06-A, B including R01, C, and D including R01 passed targeted independent reviews; the integrated implementation review approved checkpoint preparation. D-F01 and D-F02 are closed for the reviewed scope and D-P01 is accepted. See `reviews/IP-06-D-R01-REVIEW.md` and `reviews/IP-06-INTEGRATED-REVIEW.md`. The independent unprivileged Linux Node 22.16.0/npm 10.9.2 run passed the original 199-test suite and the augmented 200-test suite; the independent lifecycle matrix passed 175/175 assertions and the integrated scenario passed 21/21. The supplied regression is retained as `tests/ip06-integrated.test.cjs`.

The developer must create and push the checkpoint, obtain successful Node 24 CI on Ubuntu, Windows and macOS for that exact commit, and explicitly grant final IP-06 acceptance. **TD-001 remains open** until those gates are met. No checkpoint CI success or final acceptance is implied by the independent review. Historical status statements below describe earlier stages and are superseded by this current status; findings and acceptance records are retained.

The project owner formally accepted IP-05 including R01 on main at checkpoint `d45de8f0cf411961d6979e4744be9e93f2c2eade`. GitHub Actions run `46618427947` completed successfully for that SHA. The owner reports Node 24.22.3/npm 11.19.1 cross-platform CI: Ubuntu 133 passed, Windows 124 passed and 9 skipped, macOS 129 passed and 4 skipped, with typecheck, build, npm ci and CLI smoke tests passing. The historical review and gate statements below are retained as history.

IP-06 is split into IP-06-A (shared YAML hardening), IP-06-B (Knowledge loading), IP-06-C (index and uniqueness), and IP-06-D (lifecycle and approval). IP-06-A passed targeted independent review; see `reviews/IP-06-A-REVIEW.md`: unprivileged Linux Node 22.16.0/npm 10.9.2, 152 passed, zero skipped, and 1,000 parent serialization comparisons matched. TD-001 remains open pending integrated IP-06 acceptance and successful cross-platform Node 24 CI. The original `prompts/IP-06.md` remains authoritative; integrated IP-06 remains incomplete until all subdivisions and acceptance are complete. See `knowledge-lifecycle.md` for APIs and limitations.

IP-06-B including R01 passed targeted independent corrective review; F-01 through F-05 are closed for the reviewed scope. The unprivileged Linux Node 22.16.0/npm 10.9.2 suite passed 180/180 without skips; see `reviews/IP-06-B-R01-REVIEW.md`. IP-06-C is implemented pending independent review; IP-06-D remains preliminary. TD-001 remains open pending integrated acceptance and cross-platform Node 24 CI. Earlier pending B statements below are historical.

IP-06-C passed targeted independent review; the unprivileged Linux Node 22.16.0/npm 10.9.2 suite passed 187/187 and all five preliminary index findings were closed. See `reviews/IP-06-C-REVIEW.md`; the preceding pending-C statement is historical. IP-06-D is implemented pending independent review. Integrated IP-06 and TD-001 remain pending integrated independent review, exact-checkpoint cross-platform Node 24 CI and explicit developer acceptance.

IP-06-D independent review reported 196/196 tests and 175/175 independent matrix assertions passing on unprivileged Linux Node 22.16.0/npm 10.9.2. D-F01 was closed and D-P01 accepted; D-F02 requested early decision-shape resource hardening after a malformed wrapper caused an approximately 8 MiB key join and three unnecessary serializations. D-R01 applies a shallow descriptor boundary and remains pending independent corrective review. IP-06-A, B and C remain independently approved; integrated acceptance and TD-001 closure remain pending.

IP-06-B preliminary independent review requested changes: the earlier nonsearchable-directory absence finding was resolved, but F-01 found external bytes could be read before detecting parent replacement; F-02 found persistence expansion misclassified as invalid; F-03 and F-04 identified filename capability and link-fixture weaknesses; F-05 requested remaining resource and replacement regressions. R01 correction remains pending independent corrective review.

R01 adds exact per-file boundary and aggregate-growth regressions, plus a bounded FIFO-replacement subprocess. The FIFO and POSIX permission capability cases require execution on a suitable unprivileged POSIX host; Windows skips are not evidence of POSIX behavior. The full correction remains pending independent corrective review.

Independent R01 review reported 176/176 tests passing on unprivileged Linux Node 22.16.0/npm 10.9.2, including POSIX capabilities; F-01, F-03 and F-04 passed and F-05 runtime behavior passed. F-02 still misclassified non-resource serializer exceptions. The final targeted correction distinguishes confirmed YAML limits internally while retaining `NOT_PERSISTABLE`; final independent corrective review is pending. TD-001 remains open pending integrated IP-06 acceptance and cross-platform Node 24 CI.

IP-05-R01 passed targeted independent corrective review; F-01 and F-02 are closed. The review confirmed 133/133 tests and 288/288 verification matrix cases on unprivileged Linux with Node 22.16.0/npm 10.9.2, plus all three bounded-memory regressions and early rejection across all four APIs. See `reviews/IP-05-R01-REVIEW.md` for evidence and limitations. IP-05 is ready for checkpoint preparation; final acceptance requires successful Node 24 CI on Ubuntu, Windows, and macOS for the exact checkpoint, followed by explicit developer approval. This targeted review is not a comprehensive security audit.

**TD-001 — Shared YAML Serialization Resource Hardening**: Open, High priority, correction proposed. Module: `src/infrastructure/yaml.ts`. Historically the shared serializer constructed output before enforcing the byte limit; IP-05-R01 bounded evidence inputs but did not resolve this for other consumers. IP-06 adds a shared pre-serialization logical string budget and retains the final byte check. Independent review and subsequent cross-platform CI are required before closure.

Historical finding: IP-05 independent review requested changes for early evidence byte and reference limits. IP-05-R01 added a shared early budget guard and bounded regressions. The initial review reported 127/127 tests and 288 precedence assertions passing on unprivileged Linux Node 22.16.0/npm 10.9.2; its resource findings blocked acceptance until the corrective review above.

The project owner accepted IP-04-C including R01 on `main` at `a68cf11fd8c28253206d91cceae5dd1c820d87e2`. GitHub Actions CI run `46610108469` completed successfully for that SHA. The owner reports Node 24.22.3/npm 11.19.1: Ubuntu 121 passed, Windows 112 passed and 9 skipped, macOS 117 passed and 4 skipped; all four R01 regression tests passed on each platform. The earlier checkpoint-preparation statements below are historical.

The project owner formally accepted IP-04-A and R01–R04 on main at checkpoint `08d5aa2a9173fe706ec59bd0668207c2a3f8511b` (implementation `298f02cbf697eb511afb2186106c4eb950faf15e`). GitHub Actions run `46587421900` succeeded on Node 24 across Ubuntu, Windows and macOS. R03 targeted independent review closed F-01/F-02; this acceptance is not a comprehensive security audit. See `reviews/IP-04-A-R03-REVIEW.md` for historical evidence.

Historical review: IP-04-B-R01 passed targeted independent corrective review; F-01, F-02 and F-03 are closed. The independent Linux run as an unprivileged user passed 111/111 tests without skips on Node 22.16.0 and npm 10.9.2. See `reviews/IP-04-B-R01-REVIEW.md` for the decision, negative controls and limitations. That review preceded the checkpoint and final acceptance recorded below.

IP-04-B does not accept or write baselines; its contract, context assumptions and absence limits are documented in `source-awareness.md`. IP-04-C-R01 passed targeted independent corrective review; F-01 and F-02 are closed. IP-04-C is ready for checkpoint preparation; final developer acceptance requires successful Node 24 CI on Ubuntu, Windows and macOS for the checkpoint followed by explicit developer approval; IP-05 and subsequent packages remain pending. The targeted approval is not a comprehensive security audit.

The project owner formally accepted IP-04-B including R01 at main checkpoint `36c456fb17f944daddf3384bb76bc18a98ab4a9e`. GitHub Actions run `46600950461` completed successfully for that SHA; the owner reports Node 24.22.3/npm 11.19.1 with Ubuntu 111/111, Windows 102 passed/9 skipped, macOS 107 passed/4 skipped, and typecheck/build/CLI smoke passing on each. IP-04-C is implemented in the working tree and its R01 corrective review is approved; no commit or push was made.

Independent IP-04-C initial review requested this correction; its Linux Node 22.16.0/npm 10.9.2 full suite passed 117/117 without skips under an unprivileged user. The subsequent R01 corrective review approved checkpoint preparation: its independent unprivileged Linux Node 22.16.0/npm 10.9.2 full suite passed 121/121 without skips, and before/after regressions confirmed the correction. See `reviews/IP-04-C-R01-REVIEW.md`. This is not a comprehensive security audit or final developer acceptance.

GitHub Actions Node 20 runtime deprecation warnings are future CI maintenance; no workflow changes are included here.

## Historical state before developer acceptance

# Development state — 2026-12-01

Input: updated R03 local ZIP; branch main; HEAD `1b50483` (IP-03). Existing uncommitted IP-04-A/R01/R02/R03 and recovery documentation must be preserved. No commit/push was made in the independent review.

Current gate: IP-04-A-R03 targeted independent review APPROVED; F-01/F-02 closed. See `reviews/IP-04-A-R03-REVIEW.md`. Linux Node 22.16.0: typecheck/build, 92/92 tests; Windows Node 24.16.0 (Codex report): typecheck/build, 85 passed/7 skipped/0 failed. Cross-platform Node 24 CI pending; no full IP-01–03 security audit claimed.

Next actions:
1. Review intended checkpoint changes and update stale status statements in `docs/IMPLEMENTATION-PLAN.md` and `docs/source-awareness.md` to reflect R03 review, not full CI acceptance. Preserve historical notes.
2. Developer approves and creates checkpoint commit of IP-04-A (includes R01–R03). Record the real commit ID, do not invent it. Push only if authorized. Run existing Node 24 matrix on Ubuntu, Windows, macOS; record results or explicit exception.
3. After gate, execute `docs/prompts/IP-04-B.md` on that checkpoint. Do not mix phases or accept new baseline automatically. Return actual diff/test evidence and next independent review inputs.

IP-04-B must distinguish absence from incomplete discovery/exclusion, compare scope and project context, preserve review levels, and avoid automatic writes. IP-04-C and subsequent packages remain pending. Keep YAML limits and security limitations explicit.

IP-09-C dependency 3.5.46 and its exact lock are approved. C implementation is pending independent implementation review and is not independently approved.

IP-09-C implementation is independently approved for its reviewed scope under `docs/reviews/IP-09-C-REVIEW.md`; this is separate from the earlier approval of the exact dependency and lock. IP-09-D is authorized and remains in progress; integrated IP-09 acceptance remains a later gate.

IP-09-D: PENDING INDEPENDENT IMPLEMENTATION REVIEW. D adds opt-in static test observations and owned orchestration; this is not D approval or integrated IP-09 acceptance. See IP-09-D-COVERAGE.md for verification and remaining limitations.

IP-09-D independent review requested changes for D-F01. The narrow R01 correction is complete pending independent corrective review; D is not approved and integrated IP-09 acceptance remains a later gate.

IP-09-D-R01 independent review confirmed the original D-F01 reproductions and requested a narrow D-F02 correction. D-F01/D-F02 are corrected pending independent corrective review; D remains unapproved and integrated acceptance is not authorized.

IP-09-D including R01/R02 is independently APPROVED for its reviewed scope; D-F01 and D-F02 are closed for those scopes per `docs/reviews/IP-09-D-R02-REVIEW.md`. This supersedes historical pending and changes-requested entries. IP-09 integrated review is PENDING; final acceptance, the developer-owned checkpoint and exact-SHA cross-platform Node24 CI remain separate. No IP-10 is authorized.

IP-09 independent integrated review is APPROVED for its reviewed scope, per `docs/reviews/IP-09-INTEGRATED-REVIEW.md`. This supersedes historical integrated-review-pending notes; final IP-09 developer acceptance remains PENDING. Checkpoint preparation is subject to independent review; the developer retains staging/commit/push responsibility, followed by exact-SHA Node24 cross-platform CI and explicit acceptance. The independent review examined architecture v3.0 sections 7 and 9; approved profile limitations remain. No IP-10 is authorized.

## IP-10-A — BLOCKED/INCOMPLETE (2026-12-02)

IP-09 is accepted at c868972d84f5e9c88586bd4e7437e5b9a2a539b2. IP-10-A is authorized but implementation and required local checks remain incomplete. IP-10-B and IP-10-C are not authorized. Final IP-10 acceptance remains pending.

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

## 2026-12-04 — IP-13 final acceptance and IP-14 implementation

The architect and developer finally accepted IP-13 at `517758001cd3bd4dfc342c119f3b96cdada16137` on main. The accepted Node 24.22.3 CI counted 910 tests on each platform with zero failures. Ubuntu passed 910, Windows passed 884 with 26 capability skips, and macOS passed 901 with nine capability skips. This supersedes earlier pending IP-13 notes.

IP-14 implements the five Skill templates, shared project instructions and the explicitly authorized read-only Requirement fingerprint adapter. The original architecture v3.0 document was unavailable in the workspace. The supplied IP-14 specification and accepted CLI and Core contracts guided implementation. Ten new tests bring the expected checkpoint count to 920. Native smoke was not run. See the [native acceptance matrix and host evidence](codex-skills.md).

IP-14 is pending independent architect review, native discovery evidence, developer acceptance, and the final checkpoint with full regression and exact-commit three-platform CI. IP-15 remains unstarted.

## 2026-12-04 — IP-14-R01 instruction correction

IP-14 implementation was accepted before the developer-assisted Windows smoke on Codex CLI 0.172.0. Native discovery identified all five fixture Skills, and the developer supplied five explicit invocation transcripts. Independent internal instruction-loading events were unavailable. Bootstrap stopped before approval or publication. The final endpoint inventories matched nine fixture files, eight fixture directories and 17 recorded repository paths.

R01 corrects N-F01, the attempted use of root `harness.yaml` as an analyzer config, and N-F02, two inadmissible JSON filenames in the unvalidated Bootstrap proposal. Changes are limited to the shared instructions, Bootstrap Skill, two deterministic regression tests and status documentation. The accepted production code and the other four Skills remain unchanged. The expected integrated baseline is 922 tests. The developer-assisted Bootstrap retest, independent review and developer acceptance remain pending before checkpoint verification. See [Codex Skills](codex-skills.md).

## 2026-12-04 — IP-14 and R01 accepted for checkpoint preparation

The architect and developer accepted IP-14 implementation, IP-14-R01, the limited developer-assisted Bootstrap retest, and endpoint preservation evidence. This supersedes earlier pending implementation, discovery, and retest entries. The unstaged IP-14 layer is based on accepted IP-13 main commit `517758001cd3bd4dfc342c119f3b96cdada16137`. Its accepted CI run `127907899604` used Node 24.22.3 and counted 910 tests per platform. Ubuntu passed 910, Windows passed 884 with 26 capability skips, and macOS passed 901 with nine capability skips. All three had zero failures.

IP-14 adds ten tests and R01 adds two for an expected integrated baseline of 922. The original smoke and R01 retest have distinct discovery, explicit invocation, behavior, and preservation evidence. The R01 retest closed N-F01 and N-F02 within its no-preview scope. See [Codex Skills](codex-skills.md).

The final integrated gate includes local Node 24 regression, independent checkpoint review, a developer-owned commit and push, exact-commit Ubuntu, Windows, and macOS CI, and explicit developer acceptance. IP-15 remains unstarted.

## 2026-12-04 — IP-15 implementation pending review

IP-15 templates and focused checks are ready for independent review. The Codex 0.172.0 parser results cover the six native rule prefixes. The twelve IP-14 checks and nine new IP-15 checks passed locally. The expected integrated baseline is 931. Native discovery, activation and smoke acceptance remain pending. See [Native Codex hooks and rules](codex-hooks-rules.md).

## 2026-12-04 — IP-15 accepted for checkpoint preparation

The architect and developer accepted IP-15 for checkpoint preparation on accepted parent fd408d2bf3e02bef41712a132eef754bc78e0e82. This supersedes earlier pending implementation and Native Smoke entries. IP-14 exact-commit CI run 127994246286 on Node 24.22.3 counted 922 tests per platform. Ubuntu passed 922, Windows passed 896 with 26 capability skips, and macOS passed 913 with nine capability skips. All three had zero failures. The authorized existing assertion adaptation preserves the 922-test baseline. The nine new IP-15 tests bring the expected total to 931.

The limited Codex CLI 0.172.0 Windows smoke demonstrated both advisory hooks and endpoint preservation. The accepted limitation on active project-layer Rules discovery and the deferred Native POSIX verification belong to IP-18. Safe production launcher binding and installed-project integration and ownership belong to IP-16. See [Native Codex hooks and rules](codex-hooks-rules.md).

Independent checkpoint review, a developer-owned commit and push, successful exact-commit Ubuntu, Windows and macOS Node 24 CI, and explicit developer acceptance remain required. IP-16 remains unstarted.


## 2026-12-04 — IP-16-A implementation pending review

IP-16-A adds Manifest v1, the fixed package asset catalog, and the read-only installation planner on accepted IP-15 commit `c73c9de353d47fa0e36e76d761f558cbb4e0d33b`. Sixteen focused tests bring the expected integrated baseline to 947. Native candidates are deferred. Independent architect review is pending, and IP-16-B and IP-16-C remain unstarted. See [installer planning](installer.md).


## 2026-12-04 — IP-16-B implementation pending review

IP-16-A is accepted. IP-16-B adds create-only core publication under the genuine Sync lease and CLI init with read-only preview. Eleven focused tests bring the expected integrated baseline to 958. Independent architect review is pending. IP-16-C remains unstarted.


## IP-16-C partial implementation pending independent review

IP-16-A and IP-16-B are accepted. IP-16-C adds read-only installation Doctor and a blocked Native preview. Six focused tests bring the expected integrated baseline to 964. Native publication remains gated on a verified production launcher. IP-17 through IP-19 remain unstarted.


## 2026-12-04 - IP-16 Core Installer checkpoint scope

The approved Core Installer scope supersedes the earlier pending IP-16-C status for checkpoint preparation. The developer accepted A, B, the read-only C implementation and the Continuation investigation with outcome GATE BLOCKED. The last accepted parent is c73c9de353d47fa0e36e76d761f558cbb4e0d33b. The expected 964 tests consist of 931 from IP-15, 16 from A, 11 from B and six from C. Continuation added no code or tests.

The submitted Windows Node 24 focused runs recorded A at 15 passes and one skip plus 60 passes and two skips in accepted suites, B at 26 passes and one skip plus 62 passes and two skips in accepted CLI/Sync suites, and C at 115 passes and three skips. All reported zero failures, cancellations and todos. The suites overlap. C skipped two case-collision tests and one POSIX FIFO test, and its file-symlink subcase was unavailable with EPERM. Independent Linux Node 22 checks passed the 27 combined A/B tests and reported one pass and five Doctor failures in C on that unsupported runtime. Independent supported Node 24 acceptance remains open. Live checkpoint preflight verified all 25 retained exact-working-byte hashes, including the documentation.

IP-17 retains upgrades and migrations for supported contracts, preserving ownership and Knowledge. IP-18 now owns Native launcher binding, Native publication, guarded manifest extension, and installed-project Native verification as mandatory gates for the complete v0.1.0 release. IP-19 retains packaging and release. See [installer scope and release gates](installer.md).

Independent checkpoint review, a developer-owned commit and push, successful exact-commit Ubuntu, Windows and macOS Node 24 CI, and explicit developer acceptance remain required. IP-17 through IP-19 remain unstarted.


## 2026-12-04 - IP-17-A implementation pending independent review

IP-17-A adds exact release comparison, an explicit compatibility registry, read-only Core upgrade planning, and pure migration routing on the accepted IP-16 checkpoint. Production declares only 0.1.0, with zero forward upgrade edges and zero migration steps. Eleven focused tests bring the expected integrated baseline to 975. IP-17-B and C remain unstarted. See [upgrade and migration planning](upgrade-migrations.md).


## 2026-12-05 - IP-17-B blocked at the Bootstrap candidate boundary

IP-17-A is accepted. IP-17-B adds the shared upgrade marker checks and a partial resource transaction and recovery implementation. Publication remains disabled pending authorization for the Bootstrap candidate engine to check the marker after synchronous validation and before its first managed read. The accepted integrated baseline is 975. IP-17-C remains unstarted. See [upgrade and migration planning](upgrade-migrations.md).


## 2026-12-05 - IP-17-B Bootstrap candidate gate resolved

The final scope extension places the fixed upgrade-marker check after Bootstrap candidate validation and before its first managed observation. The unchanged Bootstrap suite and direct-consumer gate tests pass. The temporary publication hold is removed. Nine focused B tests bring the expected integrated baseline to 984 pending independent review. Production still has zero forward edges and migrations. IP-17-C remains unstarted. See [upgrade and migration planning](upgrade-migrations.md).


## IP-17-C continuation

The Knowledge repository marker gap from the blocked review is resolved under the narrow scope extension. IP-17-C adds fixture-only registered data execution and separate reviewed data recovery alongside production CLI and installation version assessment. Production continues to recognize only 0.1.0 with no forward edges or migration steps. Full regression and exact-commit CI remain checkpoint activities. The Native release gates remain in IP-18.

Local verification passed typecheck and build on Windows Node 24.16.0 and npm 11.13.0. The final C suite passed all ten tests. The selected suites recorded 400 passes and 16 capability skips across 416 tests, including the full IP-12-C and C-R01 reader-gate runs. The expected integrated baseline is 994. Full regression and exact-commit CI remain pending.

## IP-17 checkpoint preparation (verification pending)

The reviewed A, final enabled B, and C implementations are accepted within their stated scopes. The expected integrated baseline is 994 tests: 964 accepted parent tests plus 30 A/B/C tests. Earlier focused evidence recorded A 11/11; B 361 passes and 5 capability skips across 366 tests; C 400 passes and 16 capability skips across 416 selected tests. These results do not replace the required single full regression on the final implementation. The full checkpoint verification is pending; this note makes no claim that its typecheck, build, or regression has passed.

Production still recognizes package 0.1.0, Manifest schema 1, and six declared v1 data-contract domains, with no production forward upgrade or migration steps. Same-release healthy assessment is unchanged and does not validate the installed dataset. Data execution and recovery have only been proven using the fixed three-file disposable Knowledge fixture. Exact-commit Ubuntu, Windows, and macOS Node 24 CI and independent architect review remain pending. Native release obligations remain with IP-18.


## IP-18-C1 validation

The developer approved Core and Skills validation ahead of Native launcher resolution. The starting parent is 744117faf4581f9b4d3dcd8fc384384c7bf7fdf8 and its retained integrated checkpoint is 994 tests. This governs C1 alongside the historical pending checkpoint notes above. C1 adds disposable project validation with separate developer-assisted sessions and independent review. See [IP-18-C1 validation](ip18-c1-validation.md).

## 2026-12-06 - IP-18-C1 developer acceptance

**ACCEPTED WITH DEFERRED CONTROLS.** The developer formally closed IP-18-C1 after the independent architect verified the final closure archive and transaction consistency. All three deterministic representative fixture lanes passed. The Mixed `REQ-DISPLAY-NAME` lifecycle reached `verified`, all five acceptance criteria were satisfied, and the final whole-claim evidence reconciliation committed and was verified. Developer-started sessions demonstrated persistent Knowledge retrieval and automatic `project-review` Skill selection. No blocking implementation defect remained.

The accepted local controlled regression on Node 24.16.0 used test-file concurrency 2 and counted 997 tests: 963 passed, 34 capability skips, and zero failures, cancellations or todos. Earlier integrated timeouts and the isolated pass remain in the evidence. The final closure archive, `IP-18-C1-R01-closure.zip`, has SHA-256 `21e16b1a287b8c5429e9d89651bf8bd570faa6fd8bb3f052ab5170f5a69b187d`.

The developer accepted the existing S06 CLI refusals, endpoint comparisons, and the Bootstrap and Requirements approval-boundary observations. The additional host-visible S06 negative-control observations for `project-sync`, `project-develop`, and `project-review` are **DEFERRED**. Analyzer coverage remains partial and Context/Impact verification remains bounded. Skill selection is distinct from Native Hooks and Rules activation. Existing security controls remain in force.

IP-18-A is the next development target, retains its Native launcher blocker, and requires separate authorization to begin. IP-18-B remains pending. IP-18-C2 still requires both tracks, actual Windows and POSIX Native execution, installed Hooks, and active project Rules discovery. IP-19 remains blocked on the mandatory IP-18 gates. Exact-commit Node 24 CI on Ubuntu, Windows, and macOS remains a later developer-owned checkpoint.


## 2026-12-06 ? ADR-001 Core-first release authorization

The developer approved the Core-first v0.1.0 scope in [ADR-001](decisions/ADR-001-core-first-v0.1.0.md). IP-01 through IP-17 are **ACCEPTED**. IP-18-C1 remains closed and **ACCEPTED WITH DEFERRED CONTROLS**. The host-visible S06 controls for `project-sync`, `project-develop` and `project-review` remain deferred. The accepted Windows regression and earlier failures, including the integrated timeouts and isolated pass, retain their recorded scope.

The IP-18-A investigation is **ACCEPTED**. The installed host did not establish the trusted Native launch contract. IP-18-A implementation, IP-18-B and IP-18-C2 are deferred to planned v0.2.0. Native fixture artifacts remain available for testing, and `NATIVE_BINDING_UNVERIFIED` and the existing refusal and approval boundaries remain in force.

The **IP-18 Core Release Gate** is pending final Windows, Ubuntu and macOS Node 24 CI on the exact candidate, independent review and developer acceptance. Accepted parent `34dc611fa87b7837962b4d99544341f3b97cbb9e` anchors the candidate diff. Candidate commit and CI run identifiers are pending developer-owned Git operations. IP-19 covers Core-first packaging and release readiness under the [consolidated prompt](prompts/IP-19.md).

## 2026-12-06 - IP-18 Core Release Gate accepted

The independent architect reviewed the complete CI logs and accepted IP-18 under ADR-001 on `main` at `038cf1168a81acdf901bf472148a55558e6b1cda`. GitHub Actions run `47673760278`, attempt `1`, succeeded on that commit. The matrix used Node 24.22.3 and .NET SDK 10.0.404. [Accepted CI run](https://github.com/EhsanPazhooman/codex-agent-harness/actions/runs/47673760278/attempts/1)

| Platform | Job ID | Passed | Capability skips |
| --- | --- | ---: | ---: |
| Ubuntu | `146158677772` | 997 | 0 |
| Windows | `146158678144` | 970 | 27 |
| macOS | `146158678089` | 987 | 10 |

All three platforms recorded zero failures, cancellations or todos. Typecheck, build, CLI version and help, and all three C1 fixture tests passed on each platform. The earlier local failures, capability limits and deferred C1 S06 controls retain their historical scope. IP-18-A implementation, IP-18-B and IP-18-C2 remain deferred to planned v0.2.0. IP-19 begins from this accepted baseline and requires its own candidate verification and independent review.

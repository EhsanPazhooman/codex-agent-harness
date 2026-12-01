# IP-06 — Integrated Independent Implementation Review

**Decision: APPROVED for checkpoint preparation (technical implementation scope).** Final developer acceptance, exact-checkpoint Node 24 CI and TD-001 closure are not yet granted.

Review date: 2026-12-01. Reviewed archive `codex agent harness(20261201-153510).zip`, SHA-256 `3ca583aa843dccd9a9ee125ff040825906293d66cb4c26ae31743511c4cc191d`, parent HEAD `d45de8f0cf411961d6979e4744be9e93f2c2eade`. Scope is the original `docs/prompts/IP-06.md` and the four targeted subdivisions, not a comprehensive security audit or an approval of future IP-07 work.

## Subpackage evidence

- A: prior targeted approval (`IP-06-A-REVIEW.md`); shared logical UTF-8 string/key budget, exact output limit and public persistence error contracts. The supplied parent serializer instrumentation was rerun on this archive: parent stringify calls 1; current `YAML_LIMIT`, stringify calls 0. The full suite includes the actual bounded-heap regression.
- B: prior targeted approval (`IP-06-B-R01-REVIEW.md`); fixed layout, bounded safe reads, absence distinction, no partial index, file-identity protection, FIFO, permission, and persistence classification regressions retained.
- C: prior targeted approval (`IP-06-C-REVIEW.md`); collection/location validation, global uniqueness, deterministic ordering, mutation isolation, resource limits and no repeated lookup serialization retained.
- D: current targeted approval (`IP-06-D-R01-REVIEW.md`); early decision shape/resource validation and 175/175 independently defined lifecycle matrix assertions, plus before/after D-F02 reproduction.

Full unchanged archive suite: **199/199 passed, 0 failed, 0 skipped** on Linux, Node 22.16.0/npm 10.9.2 under unprivileged `nobody`. Typecheck, build and tracked Git diff check exited 0. Used archive dependencies and direct TypeScript compiler invocation; no clean install. Codex-reported Windows Node 24 suite: 176 passed, 23 skipped, zero failures. Windows/macOS are not independently verified here.

## New cross-module scenario

A separate independent probe used a temporary, synthetic project, a real fixed-layout Knowledge repository, a real source file and the actual source inventory engine (not a fabricated inventory). The probe passed **21/21 assertions**:

1. Fixed-layout repository loads.
2. Two valid records are indexed, and an intentionally non-YAML graph payload is not parsed as Knowledge.
3. Source inventory observes the real source hash and excludes Knowledge files.
4. Approval without a decision is rejected.
5. Exact candidate-bound approval succeeds conditionally.
6. Implementation with matching reviewed source evidence and observed hash succeeds conditionally.
7. Verification with matching decision and unchanged source observation succeeds conditionally.
8. Candidate-derived index does not change the original loaded index.
9. Original Knowledge bytes remain unchanged.
10. Same-status evidence update retains refutation and recorded verified status, while actual IP-05 verification returns contradicted.
11. Fresh refutation blocks promotion.
12. Previously verified claim revision requires correction as well as approval.
13. Approved revised claim with cleared evidence and matching decisions is accepted conditionally.
14. Evidence carryover to the revised claim is rejected.
15. A decision for an old candidate does not authorize a changed candidate.
16. Editing the synthetic source and rescanning makes prior evidence stale.
17. Stale evidence blocks verification.
18. Staleness does not automatically downgrade recorded lifecycle.
19. Renaming a Knowledge file preserves record ID.
20. The rename also preserves complete-record fingerprint.
21. Knowledge bytes are unchanged after candidate operations and the intentional fixture rename.

The probe was retained as the proposed regression `ip06-integrated.test.cjs` (SHA-256 `fc1d5666d05c767fbb5282e18cfe76ceef77cf587a2327a3b6665bda910707f0`). It is a new review artifact, not part of the reviewed input ZIP. Installed in `tests/` of the isolated extraction, it passed individually and the augmented full suite passed **200/200, 0 failed, 0 skipped**, exit 0. No production source changed during this review. The fixture writes, source edit and rename are explicitly performed by the test, not by the candidate engine. No real project data was used.

## Acceptance boundaries and next steps

The tested interactions support readiness for checkpoint preparation. No new blocking production finding was identified in the reviewed scope. Restore the original `docs/prompts/IP-06-C.md` and `docs/prompts/IP-06-D.md` from the developer's actual prompts; these are absent from the supplied archive. Reconcile stale status wording in development state, implementation plan, README, semantic contract and knowledge-lifecycle documentation, preserving historical records. Add the supplied test and both review reports, preserve previous reviews and all tests, and rerun typecheck/build/full suite/diff check/status before a developer-created checkpoint. Confirm no unreviewed production changes; re-review if any are needed. Do not fabricate historical prompt contents, commit or push automatically, mark IP-06 developer-accepted, close TD-001, or begin IP-07.

After checkpoint creation and push by the developer, obtain CI results for the exact commit on Ubuntu, Windows and macOS with Node 24, including npm ci, typecheck, build, full suite and CLI smoke tests. Verify the actual Actions run ID and test/skip counts. Require explicit developer acceptance after all gates pass, then record TD-001 closure and proceed to the next authorized package.

Limits: filesystem observation is non-atomic, identity checks do not eliminate every race/hard-link/mount issue, and resource guards are not total-memory guarantees. Caller establishes project/session context, decision authorization and semantic claim association. No authentication, history persistence, source semantics, transaction handling, automatic acceptance or writes are established by IP-06. This review used an isolated extraction and synthetic fixtures, not the developer's working tree or a clean cross-platform Node 24 install.

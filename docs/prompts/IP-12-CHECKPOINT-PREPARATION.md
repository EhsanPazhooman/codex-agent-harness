# IP-12 — Checkpoint preparation

## Authority and current state

The developer has explicitly accepted the architect-reviewed IP-12-C/R01 implementation. IP-12-A and IP-12-B/R01 were already accepted. Prepare the integrated IP-12 checkpoint, without modifying production behavior or performing Git mutations. The accepted parent is IP-11 at `6a82f78d6a32d82484db73389bb8a571bd1ca6d8` on main. The IP-12 implementation remains uncommitted. Final integrated IP-12 acceptance still requires review of checkpoint verification, a developer-owned commit and push, successful exact-commit CI, and explicit developer acceptance. IP-13 is not authorized.

## 1. Confirm the reviewed workspace

- Inspect the actual branch, HEAD, status, tracked diff and untracked paths using ordinary read-only Git commands. Confirm the accepted parent and preserve the complete reviewed A, B/R01 and C/R01 layers, including their tests, schemas and prompts. Do not silently include unrelated work. If the parent or reviewed scope differs, report the discrepancy rather than resetting or overwriting anything.
- Read the current development state, implementation plan, changelog, sync-engine documentation and IP-12 specifications. Preserve their historical entries. The expected suite progression is 660 (accepted IP-11), 700 (A), 769 (B), 776 (B/R01), 862 (C), and 874 (C/R01). These are expected counts, not substitutes for actual results.
- Preserve the existing package metadata, dependencies, lockfile, CI configuration, production code, schemas, tests and original prompt contents. The preparation task authorizes documentation/status updates only.

## 2. Record implementation acceptance

Append a concise dated entry to `CHANGELOG.md`, `docs/DEVELOPMENT-STATE.md`, and `docs/IMPLEMENTATION-PLAN.md` recording:

- IP-12-A, B/R01 and C/R01 have architect and developer implementation acceptance. The reviewed R01 finding about retained source comparison validity is closed in its reviewed scope. This supersedes their earlier pending implementation-review notes; do not erase history.
- For C/R01, the submitted Windows Node 24.16.0 log recorded 97 passed, one skipped across 98 incremental tests and 24 passed, four skipped across 28 IP-04 controls. Independent Linux Node 22.16.0 verification reported all 12 new regressions passing across separate runs and 26 passed, two skipped in IP-04 controls, with successful typecheck/build. These are focused results, not final integrated Node 24 verification.
- The full expected integrated count is 874. Final IP-12 acceptance remains pending checkpoint verification and exact-SHA three-platform CI. IP-13 remains pending.
- Preserve the documented local cooperative filesystem, hardlink, and recovery limitations; do not imply broader guarantees or release readiness.

Retain this exact specification as `docs/prompts/IP-12-CHECKPOINT-PREPARATION.md`. Do not add a separate manifest, verifier program, duplicate acceptance report in the repository, or other unnecessary deliverables.

## 3. Final local verification

Run on Node 24 (prefer 24.22.3 if already available). Report actual Node/npm versions, platform and architecture. Do not change runtime dependencies or install a different runtime without developer authorization. Use the existing commands:

```sh
npm run typecheck
npm run build
npm test
```

Run the full suite once on the final implementation, capture its complete output in an external log, and record actual exit status. Expect 874 tests, zero failures, zero cancellations, zero todos; any skip must have an explicit platform/capability reason. Confirm preservation of the accepted tests, including all 12 C/R01 regressions. Check tracked and untracked changed files for whitespace and the documentation for append-only changes. Do not alter tests to achieve an expected count. If a check fails or counts differ, report the exact issue without introducing an unauthorized repair.

The existing CI workflow already runs Node 24 on Ubuntu, Windows and macOS with npm ci, typecheck, build, tests and CLI smoke checks. Keep it unchanged. CI must later be verified against the actual developer-created checkpoint commit, not the current parent or a different commit.

## 4. Return a concise handoff

Report:

- Branch, parent SHA, actual runtime/OS, changed paths (including untracked paths), and any scope discrepancies.
- Exact local verification results: test total, pass, skip, fail, cancelled, todo, and reasons for skips; typecheck/build/whitespace results.
- The complete full regression log as a file, and the final documentation append diff or the changed documentation files. A compact ZIP containing only these review artifacts is acceptable. No new full repository archive is required unless specifically requested.
- Whether checkpoint preparation is ready for independent review. Identify any blocker, without claiming final integrated acceptance or CI success.

Stop after this handoff. Do not stage, commit, push, amend, reset, change branches, modify CI, or begin IP-13. The developer retains all Git mutation and final approval authority.

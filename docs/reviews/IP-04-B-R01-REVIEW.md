# IP-04-B-R01 — Independent corrective review

Review date: 2026-12-01

## Decision

APPROVED for the targeted corrective review and preparation of the IP-04-B checkpoint commit. Final package acceptance remains pending successful Node.js 24 CI on Ubuntu, Windows and macOS and explicit developer approval. This is not a comprehensive security audit or an approval of later packages.

## Reviewed input

- Archive: `codex agent harness(3).zip`; working tree based on `08d5aa2a9173fe706ec59bd0668207c2a3f8511b`.
- Compared source and documentation with `codex agent harness(2).zip` (pre-R01). Excluding Git metadata, dependencies and build output, the changed files are `src/source/absence.ts`, `src/source/comparison.ts`, `tests/ip04-b.test.cjs`, `CHANGELOG.md`, `docs/DEVELOPMENT-STATE.md`, `docs/source-awareness.md`; new file `docs/prompts/IP-04-B-R01.md`. No files removed. No dependency or snapshot schema changes in the corrective revision.
- Independent runtime: Linux, Node.js v22.16.0, npm 10.9.2 (not the supported Node.js 24 release runtime). Build artifacts were regenerated in an isolated extracted copy using the supplied dependencies. The repository and remote were not changed.

## Findings

| Finding | Disposition | Evidence |
| --- | --- | --- |
| F-01 directory replacement classified as deleted | Closed | `hasRelevantGap` blocks deletion for root-level or component-aware overlapping discovery issues. Regression preserves independent deletion of `dog/missing.txt` and `missing.txt`, and comparison of `same.txt`. |
| F-02 readable but unsearchable parent classified as deleted | Closed | Candidate `lstat` is now required in addition to parent enumeration and identity checks; only ENOENT can support absence, not permission errors or an existing entry. Real mode-0400 and synthetic EACCES regressions pass. |
| F-03 permission fixture cleanup | Closed | Permission restoration in `finally` precedes recursive fixture removal; both permission tests pass without cleanup failure under an unprivileged user. |
| Additional FIFO test hardening | Verified | Fixture creation and child scan have 3s and 5s timeouts respectively; real FIFO regression passes on Linux. |

## Verification

- `npm run typecheck`, `npm run build`, `npm test` and `git -c core.fsmonitor=false diff --check` passed in the extracted R01 copy.
- Full suite under root: 111 total, 109 passed, 0 failed, 2 skipped (mode-000 and mode-0400 permission capabilities unavailable to root).
- Targeted suite executed under Linux `nobody`: 18 total, 18 passed, 0 failed, 0 skipped.
- Full compiled suite executed under Linux `nobody` with `node --test tests/*.test.cjs`: 111 total, 111 passed, 0 failed, 0 skipped.
- Independent before/after regression: copied the updated test file into a separate pre-R01 extraction, rebuilt the old production source and ran the three selected tests as `nobody`. All three failed on old source: real mode-0400 comparison returned `deleted`, changed ancestor comparison returned `deleted`, and synthetic metadata denial returned `true` from absence probe. All three pass on R01 source.
- Codex reported Windows 10, Node.js 24.16.0, npm 11.13.0: 111 total, 99 passed, 0 failed, 12 skipped. This is agent-reported, not independently executed here.

## Remaining gate and limitations

Existing checks do not make directory enumeration, lookup, and hashing atomic; documented TOCTOU, mount, hard-link and filesystem equivalence limits remain. Caller-supplied project context is not proof of clone identity. No baseline acceptance/write API, loader, or IP-04-C functionality is authorized by this review. macOS and the supported Linux Node.js 24 runtime have not been independently executed here for IP-04-B.

Record the targeted review decision in development-state documentation without rewriting historical findings. Review all intended tracked and untracked IP-04-B changes, create the checkpoint commit, push with developer authorization, and verify CI on the exact new SHA. Record the actual CI run identifier and developer's final approval before implementing IP-04-C.

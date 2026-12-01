# IP-04-C-R01 — Independent Corrective Review

Date: 2026-12-01

## Decision

**APPROVED for checkpoint preparation (targeted corrective review).** Final developer acceptance is pending successful Node.js 24 CI on Ubuntu, Windows and macOS for the new checkpoint, followed by explicit developer approval. Do not start IP-05 before that gate.

## Reviewed input

- Archive: `codex agent harness(5).zip`, compared with `codex agent harness(4).zip`.
- Branch: `main`; parent HEAD: `36c456fb17f944daddf3384bb76bc18a98ab4a9e`.
- The working tree includes the original uncommitted IP-04-C implementation and R01. Six tracked files are modified and five files are untracked (including the R01 prompt).
- Relative to the prior archive, the changed source files are `src/source/coverage.ts` and `tests/ip04-c.test.cjs`; documentation changes are `CHANGELOG.md`, `docs/DEVELOPMENT-STATE.md`, `docs/source-awareness.md`, plus new `docs/prompts/IP-04-C-R01.md`. No prior project files were removed. The dependency manifest, lockfile, schemas, API signatures and existing scope policy are unchanged by R01. Archive comparison excluded `.git`, `node_modules` and `dist`.

## Findings

### F-01 — Impossible positive coverage in a provably empty scope: CLOSED

The standalone validator first validates the effective scope and its fingerprint using the inventory validator. It then rejects positive `observed_candidates` when every include pattern is also an exact exclude pattern. The empty include list satisfies this condition vacuously. The existing source selection policy checks exclusions before inclusions using the same glob matcher. Therefore this is a conservative, sound sufficient condition for an empty selection; it is not a general glob satisfiability test. Persistence validation delegates to the same validator and rejects these reports with `INVALID_CONTRACT`.

The regression suite exercises complete and incomplete discovery, preserving zero and null denominators respectively, with valid empty reports and compatible empty baselines. Negative controls cover ordinary eligible paths and `.visible.txt` explicitly included despite `exclude: ['**']`. No broad hidden-file shortcut or scope-policy change is introduced.

### F-02 — Filesystem I/O wording: CLOSED

The API comment and `docs/source-awareness.md` now distinguish no target-project reads/writes from the trusted package schema reads that may occur on lazy registry initialization. The historical IP-04-B coverage statement is explicitly scoped to that earlier package. No registry redesign was introduced.

## Independent verification

Environment: Linux, Node.js v22.16.0, npm 10.9.2. Tests used the dependencies bundled in the submitted archive, not a fresh npm CI install. The supported runtime remains Node 24.

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| Build (via `npm test` and explicit rebuilds) | Pass |
| `npm test` as root | 121 total, 119 passed, 0 failed, 2 skipped |
| `node --test tests/*.test.cjs` as `nobody`, after build | 121 total, 121 passed, 0 failed, 0 skipped |
| `git diff --check` | Pass (tracked changes) |

Before/after regression check: replaced only the coverage module in an isolated extracted review copy with the prior archive's implementation; rebuilt and ran the four new targeted tests, then restored R01 and rebuilt/reran.

| Test | Before R01 | After R01 |
|---|---|---|
| Empty include | Fail | Pass |
| Identical include/exclude | Fail | Pass |
| Every include explicitly excluded | Fail | Pass |
| Nonempty and explicitly included hidden scope | Pass | Pass |

The Windows Node v24.16.0/npm 11.13.0 result reported by Codex (121 total, 109 passed, 0 failed, 12 skipped) is not an independent Windows run.

## Remaining gate and limitations

- No blocking finding remains from this targeted corrective review. A standalone report validator checks internal consistency, not the truth of observations, and does not prove general scope emptiness.
- This is not a comprehensive security audit. No macOS execution or independent Node 24 execution was performed for this review. A clean-install Node 24 matrix remains required.
- Record this approval in current development documentation while preserving historical findings. Review staged changes including new files, create a checkpoint commit, push if authorized, and verify CI on the exact new SHA. Record the actual Actions run ID and results. The owner must explicitly accept IP-04-C before implementation of IP-05.
- No production repository changes, commits or pushes were made by the reviewer.

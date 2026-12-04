# IP-13 — Checkpoint preparation

## Authority and current state

The developer has explicitly accepted the architect-reviewed IP-13-C implementation. IP-13-A and IP-13-B already received architect and developer implementation acceptance. Prepare the integrated IP-13 checkpoint without changing implementation behavior or performing Git mutations. The accepted parent is IP-12 at `1758a66c5de0677fdc0b870f260bd6c0e535b26e` on `main`, verified by CI run `127635625914`. The IP-13 implementation remains unstaged and uncommitted. Final integrated acceptance still requires independent checkpoint review, developer-owned commit and push, successful exact-commit Ubuntu/Windows/macOS CI, and explicit developer acceptance. IP-14 is not authorized.

## 1. Confirm the reviewed workspace

Use ordinary read-only Git commands to inspect branch, HEAD, status, tracked diff and untracked paths. Confirm the parent and preserve the reviewed A/B/C layers. Read their specifications, current changelog, development state, implementation plan, CLI integration and sync-engine documentation. Keep historical entries intact. The expected progression is 874 (IP-12), 886 (A), 898 (B), 910 (C).

The union of the three reviewed incremental patches contains these nine modified tracked paths:

```text
CHANGELOG.md
docs/DEVELOPMENT-STATE.md
docs/IMPLEMENTATION-PLAN.md
docs/sync-engine.md
src/cli.ts
src/types.ts
src/sync/index.ts
src/sync/transaction-fs.ts
tests/cli.test.cjs
```

The nineteen reviewed new paths are:

```text
docs/cli-integration.md
docs/prompts/IP-13-A.md
docs/prompts/IP-13-B.md
docs/prompts/IP-13-C.md
src/cli/arguments.ts
src/cli/managed.ts
src/cli/package.ts
src/cli/project.ts
src/cli/proposal-input.ts
src/cli/read-arguments.ts
src/cli/read-errors.ts
src/cli/read-project.ts
src/cli/results.ts
src/cli/transaction-arguments.ts
src/cli/transaction.ts
src/sync/derived-index.ts
tests/ip13-a.test.cjs
tests/ip13-b.test.cjs
tests/ip13-c.test.cjs
```

Retain this exact specification at `docs/prompts/IP-13-CHECKPOINT-PREPARATION.md`, making the expected final scope 29 paths (9 modified and 20 new). This list is derived from the reviewed patches and is not a substitute for checking the actual workspace. Compare against locally available reviewed artifacts where possible; distinguish any unavailable evidence from confirmed preservation. If HEAD, scope or reviewed content differs, report the discrepancy rather than resetting, overwriting or including unrelated changes.

Do not change any production file, test, schema, registry, package metadata, dependencies, lockfile, CI workflow or original prompt during checkpoint preparation. Preserve the two previously authorized CLI assertion updates made in A; no further changes to accepted tests are authorized.

## 2. Record implementation acceptance

Append a concise dated entry to `CHANGELOG.md`, `docs/DEVELOPMENT-STATE.md` and `docs/IMPLEMENTATION-PLAN.md` only. Record:

- A, B and C have architect and developer implementation acceptance; earlier pending implementation-review notes are superseded, not erased. No additional correction was required in the completed reviews. Final integrated IP-13 acceptance remains pending checkpoint verification and exact-SHA three-platform CI.
- The authorized preview-and-fresh-revalidation CLI workflow and narrow derived-index writer are the accepted C design. Preserve documented limitations: no continuous lease across independent CLI invocations, read-gate observations are not atomic multi-file snapshots, local cooperative filesystem assumptions, and existing transaction/recovery and cache limitations. Do not equate implementation acceptance with release readiness.
- C's submitted Windows Node 24.16.0 verification reported 41/41 focused CLI tests, 5/5 affected Core tests and 910 full tests (877 passed, 33 capability skips, zero failures). Independent Linux Node 22.16.0 verification with `NODE_NO_WARNINGS=1` reported all 41 CLI tests passing across separate runs, with successful typecheck/build; it was not a replacement for full Node 24 verification.
- Expected integrated baseline: 910 tests (874 IP-12 + 12 A + 12 B + 12 C). IP-14 remains pending.

Keep all other files unchanged during this task, including `docs/cli-integration.md` and `docs/sync-engine.md`. Do not add a separate manifest, custom verifier, duplicate report or other unnecessary deliverables to the repository.

## 3. Final local verification

Use Node 24.x, preferably 24.22.3 if already available, without changing dependencies or installing another runtime without developer authorization. Record actual Node/npm versions, platform and architecture. Run the existing commands:

```sh
npm run typecheck
npm run build
npm test
```

Run the complete suite once on the final checkpoint revision, capture complete output externally and report actual exit statuses. Expect 910 tests, zero failures, cancellations and todos. Skips must have explicit genuine platform/capability reasons; the prior Windows local result had 33 skips, but this is not a required count. Confirm all 910 accepted test names are retained, and preserve the previously reviewed test bodies. Check tracked/untracked whitespace and that the three status documents only have appended content relative to the accepted C workspace. Confirm no unintended file changes during verification. Do not alter tests, timeouts, scripts or runtime settings to force an expected result. If anything fails or differs, report the concrete issue without unauthorized repair.

Keep the existing three-platform CI workflow unchanged. CI will later be checked against the actual developer-created checkpoint commit, not the current parent or an unrelated commit.

## 4. Concise handoff

Report branch and parent SHA, runtime and platform, exact changed paths including new paths, scope discrepancies or unavailable evidence, and actual typecheck/build/whitespace/full-regression results. Include test total, pass, skip, fail, cancelled and todo, with skip reasons. State whether the checkpoint is ready for independent review, without claiming final integrated acceptance or CI success.

Return the complete full regression log, documentation append diff (relative to accepted C, or the three changed documentation files), and a concise local verification log containing the commands/results and path list. A compact ZIP of these external review artifacts is sufficient. No new repository-wide archive, manifest, verifier program or repeated regression is required.

Stop after the handoff. Do not stage, commit, push, amend, reset, change branches, modify CI, or begin IP-14. The developer retains all Git mutation and final approval authority.

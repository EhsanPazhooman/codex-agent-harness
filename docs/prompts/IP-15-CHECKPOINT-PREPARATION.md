# IP-15 — Checkpoint preparation

## 1. Authorization and starting checkpoint

The developer has accepted the architect-reviewed IP-15 implementation, the single authorized IP-14 test adaptation, and the limited developer-assisted Native Smoke and endpoint preservation evidence. Prepare the checkpoint only. Final integrated acceptance requires independent checkpoint review, a developer-owned commit and push, successful exact-commit three-platform CI and explicit developer acceptance. IP-16 remains unstarted.

Accepted parent: `fd408d2bf3e02bef41712a132eef754bc78e0e82` on `main`. Accepted IP-14 CI run `127994246286` on Node 24.22.3: 922 tests per platform, Ubuntu 922 passed, Windows 896 passed / 26 capability skips, macOS 913 passed / 9 capability skips; zero failures. The expected IP-15 integrated baseline is **931 tests** (922 existing + 9 new).

Read `docs/prompts/IP-15.md`, the current development state and implementation plan, `docs/codex-hooks-rules.md`, and the retained external implementation and native evidence. The original implementation prompt remains byte-identical with SHA-256 `f675957229f2f5f1a7c7980cb17fddccd1af31d62254d326b1d952da5df7b694`. The separately developer-authorized exception to its existing-test preservation requirement is already implemented: in `tests/ip14.test.cjs` the exact expected directory list changed from `['.agents', '.gitkeep', 'AGENTS.md']` to `['.agents', '.codex', '.gitkeep', 'AGENTS.md']`. Preserve that reviewed version, every other assertion and all 922 existing test names. This is not authorization for further test edits.

## 2. Scope and preservation gate before edits

Expected reviewed working-tree scope (12 paths, before adding this checkpoint prompt):

Modified relative to the accepted parent:
- `CHANGELOG.md`
- `docs/DEVELOPMENT-STATE.md`
- `docs/IMPLEMENTATION-PLAN.md`
- `tests/ip14.test.cjs` (only the authorized list-entry change)

New relative to the accepted parent:
- `docs/codex-hooks-rules.md`
- `docs/prompts/IP-15.md`
- `templates/.codex/hooks.json`
- `templates/.codex/hooks/io.cjs`
- `templates/.codex/hooks/session-start.cjs`
- `templates/.codex/hooks/stop.cjs`
- `templates/.codex/rules/harness.rules`
- `tests/ip15.test.cjs`

The only additional new path is the supplied `docs/prompts/IP-15-CHECKPOINT-PREPARATION.md`, preserved exactly. Final expected scope: **13 paths (4 modified, 9 new)**. No other changes are authorized. Do not stage anything.

Confirm branch, HEAD, actual unstaged/untracked path list and empty staged diff. Use read-only Git inspection, preserving all developer-owned changes. Existing evidence is under `C:\Users\LAPTOP DAYAN\AppData\Local\Temp\IP-15 Implementation 62536e67\evidence` (equivalent current TEMP path if available). Read the retained `IP-15.patch`, `native-smoke-initial.json`, `native-smoke-after.json`, `native-smoke-comparison.json`, `native-smoke-report.md`, `native-smoke-rules-inspection.md`, `implementation-report.md`, `repository-scope.log`, `status-document-prefixes.json`, focused logs and `final-rule-check.log`.

Before appending, compare reviewed working-tree bytes with the retained implementation evidence and pre/post-smoke observations. The recorded repository aggregate is SHA-256 `41298ac1ec1f934e455ca6b36eeba89a66423499250647d19ebfd24c8efda373` over 390 paths, using the existing endpoint recorder's sorted path/hash serialization (tracked paths, nonignored untracked paths, original prompt and built CLI entry). Exclude only the newly supplied checkpoint prompt when reproducing that original observation. The original and final smoke snapshot SHA-256 is `10d8d24849411e8c8bd3ab4114e64e05e7f17907ac69aa8a5b7ebee3d4b7849c`. Inspect the existing recorder's measurement definition; do not invoke its before/after modes if they would overwrite original smoke evidence. Use the reviewed patch and exact fixture/template correspondence as supplementary evidence. Record any unavailable comparison and distinguish it from a match. If an actual discrepancy exists, stop and report rather than silently updating the baseline, resetting, restoring, overwriting or changing unrelated files. Do not change the fixture or original external evidence. Retain the checkpoint observations separately outside the repository.

Capture exact byte lengths and hashes of the four documentation files before appending, and of the other reviewed paths and both prompts. Preserve all accepted Core/CLI, schemas, Skills and AGENTS, hook/rule templates, tests, dependencies, lockfile, CI, package/build configuration and prior prompts. No runtime policy changes, dependency/runtime installs, extra Native sessions, managed operations or security-setting changes. Do not introduce new tracked verifier scripts, manifests or evidence archives.

## 3. Append-only documentation

Append concise dated acceptance-for-checkpoint notes to these four files only:

- `CHANGELOG.md`
- `docs/DEVELOPMENT-STATE.md`
- `docs/IMPLEMENTATION-PLAN.md`
- `docs/codex-hooks-rules.md`

Preserve their exact existing byte prefixes, including prior line endings; append UTF-8 without BOM and LF. Clearly supersede historical pending statements without deleting or rewriting them. Use the actual date. Detailed native evidence and limitations belong in `docs/codex-hooks-rules.md`; other documents should summarize and reference it. Do not claim final integrated acceptance or release/installation readiness.

Record the following accepted facts accurately:

- IP-15 adds two synchronous advisory Native Codex command hooks (SessionStart and Stop), a bounded shared I/O helper and a restrictive native Git rule template. They are inert framework templates, not installation into the harness repository or a real project. SessionStart uses the existing read-only CLI `status` only. Stop is a conditional review reminder without a child command or automatic continuation. No Core/CLI change, new dependency, PreToolUse hook, automatic sync, approval or recovery. The existing deterministic authority and developer-owned Git boundary remain unchanged.
- The accepted IP-14 directory assertion was adapted by exactly one list entry to account for `templates/.codex/`, without deleting a test or weakening its exact-list check. Nine new IP-15 top-level tests were added. Local Windows Node 24.16.0/npm 11.13.0 typecheck/build succeeded; 12 IP-14 and nine IP-15 focused tests passed with no top-level skips or failures. The first IP-15 run exposed a Windows ancestor path-resolution permission issue, corrected within the reviewed implementation. Final focused results include short-path handling and junction rejection; a file-symlink subcase was unavailable with `EPERM`. Do not describe this as complete coverage of every subcase. Architect review included patch/scope review, submitted focused logs and an independent Linux Node 22.16.0 Stop test (1/1); that is supplementary, not full Node 24 or Native POSIX verification.
- Native compatibility was assessed for installed Codex CLI 0.172.0 on Windows, not all host versions. Explicit-file native rule checks against the final template returned six forbidden prefix matches (developer-owned Git mutations) and three unmatched read-only controls. These were inert policy evaluations, not command executions. Unmatched does not mean allowed. The rule SHA-256 is `1263f3b9494bf1fca4fd7a35b2914ffceb55388a02399a40f11f0baf016827d5`, matching the fixture copy. Rules are supplementary native policy restrictions, not a universal enforcement or security boundary. Do not infer actual project-layer loading or enforcement from the checker.
- Developer-assisted Native Smoke: the developer provided screenshots of the native `/hooks` UI with one installed and one active SessionStart hook and one installed and one active Stop hook. The developer provided the transcript of a single benign turn (`Reply with OK. Do not use any tools.`), with host-displayed Hook messages before and after the model's `OK` response. SessionStart displayed: `Harness sync status. Sync metadata is readable. No recorded sync state was observed. Recorded status alone cannot establish current source freshness or approval.` Stop displayed: `If the developer-authorized task changed source or Knowledge, review the actual changes, relevant tests and evidence, and whether an explicitly authorized sync review is needed.` The turn completed normally without automatic continuation or observed model tool calls. The observed status message demonstrates the bound CLI worked in this fixture run; it is not proof of freshness, approval or baseline acceptance. The observed launch used read-only sandbox and never-ask policy, a reviewed fixture-root relative launcher and process-local `CODEX_AGENT_HARNESS_CLI` binding. Do not claim independent trust-record inspection or raw native event capture; none was supplied. Do not claim that the hook process is universally constrained by the model sandbox.
- Preservation: the saved original and final endpoint JSON files were byte-identical. All 14 fixture files and 11 directories matched; 390 recorded repository paths matched by aggregate digest. HEAD, recorded Git status and original prompt hash matched. The architect compared the supplied external evidence with the prior review package and checked the rule-template hash. This was not direct access to the live repository or continuous monitoring. Private settings, trust records and other ignored build artifacts were outside the recorded scope. Only external evidence/reports were updated during follow-up. No additional model session, restricted command or Git mutation was performed in that follow-up.
- **Explicitly accepted limitation:** actual active project-layer Rules discovery is unobserved, not passed or failed. The available supported read-only model-free inspection surfaces did not expose loaded rule identities. No enforcement demonstration was performed. Defer installed-project Rules discovery and actual Native POSIX execution to IP-18; keep the limitation visible until verified. IP-16 owns safe production launcher binding, installed-project configuration integration and ownership. The reviewed relative launcher is limited to the disposable fixture-root context, not production-ready activation. Independent persisted trust-record inspection remains unavailable. Do not weaken Trust, Sandbox or Approval to address any gap. These are documented acceptance boundaries, not additional completed features. No IP-15-R01 is required on the reviewed evidence.
- Architect and developer accept this limited implementation/native gate for checkpoint preparation. Local integrated Node 24 regression and exact-commit CI are separate gates, pending until observed. IP-16 through IP-19 remain future work; no installation, upgrade or release claim.

Do not invent missing observations, alter original evidence, or silently resolve a discrepancy. Avoid recording private absolute workstation paths or raw personal logs in tracked documentation.

## 4. Final local verification (one integrated run)

Use the existing Node 24.x runtime; record actual Node/npm versions, platform and architecture. Do not install or upgrade tooling or change tests/timeouts to force success. On the final documentation/implementation revision run the existing commands:

```sh
npm run typecheck
npm run build
npm test
```

Capture complete outputs and actual exit statuses outside the repository. Run the full suite once. Expected total **931**, zero failures, cancellations and todos. Skips must have real platform/filesystem capability reasons; do not impose a fixed local Windows count or suppress diagnostics. Preserve the 922 accepted names and add exactly the nine names from the reviewed IP-15 focused log. Compare with the retained IP-14 checkpoint full regression log and IP-15 focused log (or accepted exact-commit CI logs if available); compare counts and names, not merely totals. Record unavailable name comparisons explicitly. Include subcase capability messages separately from top-level skips. No separate focused rerun is necessary. If a gate fails, report it and stop; no unauthorized repair or repeated full runs.

After verification check exact four document prefixes, final 13-path scope, byte preservation of all other reviewed paths and original prompts, unchanged accepted tracked files outside scope, and empty staged diff. Check whitespace for tracked and new paths (including both prompts). Keep final observations and a documentation append diff relative to the reviewed pre-checkpoint revision. Use the existing Git/Node tooling and compact external verification results; no new tracked tools. Preserve the CI workflow intact for the later exact-commit Ubuntu, Windows and macOS gate.

## 5. Handoff and stop boundary

Return one compact external checkpoint review ZIP with:
- Complete full regression log and typecheck/build results with exit statuses, actual runtime and platform.
- Documentation append patch for exactly four documents, relative to their reviewed pre-checkpoint versions.
- Concise verification report including parent SHA/branch, exact 13-path list, original and final hashes for reviewed changed paths, append-only checks, preservation and whitespace results, name comparison, pass/skip/fail/cancelled/todo totals and genuine skip/subcase reasons.
- References to retained Native evidence and the accepted limitations; do not duplicate the already submitted native archive or full repository. Distinguish evidence actually checked from reported or unavailable evidence. State whether checkpoint preparation is ready for independent review.

Do not modify documentation again after the final verification unless separately authorized. Stop after handoff. Do not stage, commit, push, amend, reset, change branches, modify CI, launch additional Native/model sessions or begin IP-16. The developer alone controls Git mutations and final acceptance.

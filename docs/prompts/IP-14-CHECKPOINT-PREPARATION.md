# IP-14 — Checkpoint preparation (including R01)

## Authority and current state

The developer has explicitly accepted the architect-reviewed IP-14 implementation and IP-14-R01, the limited developer-assisted Bootstrap retest, and endpoint preservation evidence, and authorizes checkpoint preparation only. The accepted parent is IP-13 on `main` at `517758001cd3bd4dfc342c119f3b96cdada16137`, verified by CI run `127907899604` (Node 24.22.3: Ubuntu 910 passed, Windows 884 passed / 26 capability skips, macOS 901 passed / 9 capability skips; zero failures). The IP-14 layer is unstaged and uncommitted. Final integrated acceptance still requires independent checkpoint review, developer-owned commit and push, successful exact-commit Ubuntu/Windows/macOS CI, and explicit developer acceptance. IP-15 is not authorized.

## 1. Confirm the reviewed workspace

Read `docs/prompts/IP-14.md`, `docs/prompts/IP-14-NATIVE-SMOKE.md`, `docs/prompts/IP-14-R01.md`, the current status documents and `docs/codex-skills.md`. Use ordinary read-only Git commands to inspect branch, HEAD, status, tracked diff, staged diff and untracked paths. Confirm the expected parent and empty staged diff. Preserve the accepted IP-14/R01 implementation exactly. The expected progression is 910 (IP-13), 920 (IP-14), 922 (R01).

The reviewed pre-checkpoint change set contains six modified tracked paths:

```text
CHANGELOG.md
docs/DEVELOPMENT-STATE.md
docs/IMPLEMENTATION-PLAN.md
docs/cli-integration.md
src/cli.ts
src/cli/read-errors.ts
```

And twelve new paths:

```text
docs/codex-skills.md
docs/prompts/IP-14.md
docs/prompts/IP-14-NATIVE-SMOKE.md
docs/prompts/IP-14-R01.md
src/cli/requirement-fingerprint.ts
templates/AGENTS.md
templates/.agents/skills/project-bootstrap/SKILL.md
templates/.agents/skills/project-sync/SKILL.md
templates/.agents/skills/project-requirements/SKILL.md
templates/.agents/skills/project-develop/SKILL.md
templates/.agents/skills/project-review/SKILL.md
tests/ip14.test.cjs
```

Preserve this exact supplied specification at `docs/prompts/IP-14-CHECKPOINT-PREPARATION.md`. Expected final scope: 19 paths (6 modified, 13 new). The list is derived from the reviewed endpoint observation, not a substitute for inspecting the actual workspace. Compare the 18 existing paths and SHA-256 values with the available reviewed R01 endpoint observation (`$env:TEMP\ip14-r01-fdyoOB\bootstrap-retest-evidence\repository-after.json`) before appending documentation; retain the observation outside the repository. The three prior prompt files have SHA-256 values `293103e537d36e758225d47a3c88d194d388f8a77f59cf210720877c06281cba` (IP-14), `436be1e8aa8906f738c5d63841a942295be6ee6c45e37a2f112ace16cb390b15` (native smoke), and `b4e08b531351266f1c9cb3f79507c3789579dc4298a6d84a7c266bcc3b43e211` (R01). Distinguish verified preservation from unavailable evidence. If HEAD, scope, hashes or reviewed content differ, report the discrepancy and stop rather than resetting, overwriting or including unrelated changes.

No edits to production code, any of the six templates, tests, schemas, registry, dependencies, lockfile, package metadata, CI, existing prompts or installed projects are authorized. Do not change runtime settings to force passing tests. No additional Native sessions, model calls, preview, Apply, recovery or index rebuild. Preserve the original and R01 smoke fixtures and external evidence.

## 2. Record implementation and native evidence acceptance

Append concise dated entries to these four documents only: `CHANGELOG.md`, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md`, `docs/codex-skills.md`. Preserve their exact existing byte prefixes. Supersede historical pending statements explicitly without deleting them. Use the actual completion date. Do not announce final integrated acceptance or release readiness.

Record the following architect-reviewed and developer-accepted facts, with detailed native distinctions in `docs/codex-skills.md` and concise references elsewhere:

- IP-14 implements five repository Skill templates, shared AGENTS instructions and the narrow read-only Requirement fingerprint adapter. Core remains deterministic without model calls. The accepted IP-13 CLI approval and fresh revalidation boundaries remain unchanged. R01 changes only the two instruction templates, appends two focused deterministic tests (preserving the original ten test bodies), and updates documentation. No production code change was made by R01.
- Original native discovery: Windows, Codex CLI 0.172.0, actual native `skills/list` found all five enabled Skills at the expected fixture paths. Five developer-supplied explicit invocation transcripts were reviewed by the architect; four workflows behaved as expected within the limited smoke. Keep discovery, explicit invocation, internal instruction loading and observed behavior separate. The implementing agent's original report classified the smoke as PARTIAL because invocation transcripts were external to its evidence bundle. Architect/developer accept the combined discovery evidence and reviewed transcripts for this limited gate. No independently observable internal instruction-loading event was available; do not claim one. Automatic selection and broader native E2E are deferred to IP-18.
- Original Bootstrap N-F01: `--config-path harness.yaml` was refused, then preparation succeeded with the option omitted. N-F02: the unvalidated proposal used inadmissible `project.json` and `features/work.json` destinations. R01 clarifies automatic root `harness.yaml` loading, optional explicitly selected relative `tsconfig.json` or `jsconfig.json` and omission when none is selected; canonical managed YAML destinations and JSON wire format; and the unvalidated status of proposals without Core preview.
- R01 Windows Node 24.16.0/npm 11.13.0 focused results: typecheck/build exit 0, 12/12 focused tests passed, zero failures or skips. The architect also reported independent Linux Node 22.16.0 verification with `NODE_NO_WARNINGS=1`, typecheck/build and 12/12 focused tests passing. This is supplementary, not the final Node 24 integrated gate. The original implementation added 10 tests; R01 added exactly 2. Expected total 922.
- R01 developer-assisted native retest used a separate disposable fixture. The first attempt was blocked by access errors before CLI preflight; outside-host reads succeeded. The developer reopened the host with the full Windows path, performed a read-only access check (an initial PowerShell method was refused in constrained language, then Get-Content succeeded), and explicitly invoked Bootstrap in that same fixture-scoped session. The sandbox and approval policy remained restrictive. Record this procedural deviation rather than claiming a clean fresh isolated turn or a successful first attempt. Only the fixture was authorized; the long path replaced its short-path spelling, not its contents or scope.
- The successful Bootstrap transcript showed `status`, `doctor`, and `bootstrap prepare` each exit 0 with `ok:true` and empty errors. Branch unknown, `--branch` omitted; no analyzer selection, `--config-path` omitted. No accepted baseline; preparation `baselineState:not_checked`, `baselineAccepted:false`, `synced:false`; actual configured file `work.ts` hashed and parsed. Retain the distinction between local read observations and CLI preparation, preserve deferred-check and preparation-only warnings. The full proposed JSON contained two records at `project-knowledge/global.yaml` and `project-knowledge/features/work.yaml`, one `IMPLEMENTED_AT` semantic edge, one source review and no requirement approvals. The reported raw proposal digest was `4beaa3588730947f02652405012ff42efecf37a19e3cfa079e8570f37d56bb4a`. Both findings closed in observed behavior; no Core preview, validation result, approvalFingerprint, approval, accepted baseline, publication, test execution or runtime verification was established by this retest. Do not turn a raw JSON digest into a Core fingerprint. No broader workflow success or safety guarantee follows from this smoke.
- Original preservation: 9 fixture files, 8 directories, 17 recorded repository paths matched endpoint observations. R01 preservation: 9 fixture files, 8 directories, 18 recorded repository paths matched; zero added/removed/modified paths within recorded scope, HEAD/status unchanged and staged diff empty. The architect compared the supplied final JSON evidence with the prior review packages. These are endpoint observations, not continuous monitoring or proof of absent transient activity. Use external original evidence under `$env:TEMP\ip14-native-smoke-1HIocJ\evidence` and R01 evidence under `$env:TEMP\ip14-r01-fdyoOB\bootstrap-retest-evidence` where available. Do not include private local paths, raw personal logs or unrelated data in tracked documentation. The updated R01 implementation report was not included in the architect's last evidence ZIP; record that limitation and distinguish any locally available updated report from independently reviewed evidence.
- IP-14 implementation, R01 and the limited native gate have architect and developer acceptance for checkpoint preparation; full integrated Node 24 regression and exact-commit CI remain pending until observed. IP-15 remains unstarted. Installer, upgrades, broad native E2E and release work remain later implementation packages. No scope expansion.

If available evidence conflicts with these reviewed facts, report the discrepancy rather than silently rewriting history. Do not fabricate unavailable native events, transcript provenance or test evidence. Do not add a separate repository-wide manifest, verifier program, duplicate report, or new tracked evidence bundle.

## 3. Final local verification

Use the existing target Node 24.x runtime, preferably 24.22.3 if already available, without installing a runtime or changing dependencies without developer authorization. Record actual Node/npm versions, platform and architecture. Run the existing project commands on the final checkpoint revision:

```sh
npm run typecheck
npm run build
npm test
```

Run the complete suite once and capture its complete output externally, including actual exit status. Expected total: 922 tests (910 accepted IP-13 + 10 IP-14 + 2 R01), zero failures, cancellations and todos. Skips require genuine platform/capability reasons; no fixed Windows skip count is imposed. Preserve every accepted test name and body, including all 12 IP-14/R01 tests. Compare test names with available accepted evidence where possible; distinguish any unavailable comparison. Check tracked/untracked whitespace and exact append-only document prefixes, unchanged earlier prompts and unchanged reviewed implementation paths. Confirm the final 19-path scope and empty staged diff; no unintended changes during verification. Do not change tests, timeouts, scripts, dependencies or runtime settings to manufacture success. If any gate fails, report the concrete issue without unauthorized repair or repeated full runs.

Keep the existing three-platform CI workflow intact. CI will later be checked against the actual developer-created checkpoint commit, not the accepted parent or an unrelated commit.

## 4. Concise handoff

Report branch and parent SHA, actual runtime/platform, exact changed paths, preservation and whitespace results, typecheck/build/full regression exit statuses, total/pass/skip/fail/cancelled/todo and skip reasons. Include any unresolved discrepancies or unavailable evidence. Distinguish the limited native acceptance from final integrated acceptance. State whether the checkpoint is ready for independent review.

Return the complete full regression log, documentation append diff relative to reviewed R01 (or the four appended documents), and concise verification log with commands/results and path list. Include the updated external R01 report if locally available, noting its provenance; otherwise record its absence. A compact ZIP of these external artifacts is enough. Do not duplicate the already submitted native evidence archives or send another complete repository archive. Preserve existing external evidence in place.

Stop after handoff. Do not stage, commit, push, amend, reset, change branches, modify CI, or begin IP-15. All Git mutation and final approval authority remains with the developer.

# IP-16-C-CONTINUATION — Bounded Native launcher compatibility and completion

## 1. Authorization and reviewed predecessor

The developer has accepted the reviewed partial IP-16-C implementation (installation-aware Doctor, blocked read-only Native preview and refusal gate) and authorized one bounded continuation to resolve the production-launcher design gate. This is not final IP-16 acceptance. It is not permission to install an unverified launcher, change security settings or defer the entire Native requirement without a separate architect/developer decision.

Read `docs/prompts/IP-16-C.md` in full. Its requirements remain binding except for the explicit trust-boundary clarification in section 3 below. Retain all original A/B/C prompts without changes. This continuation is an additive specification, not a replacement of earlier history.

Starting baseline:
- Branch main, accepted HEAD `c73c9de353d47fa0e36e76d761f558cbb4e0d33b`, CI run 128071635361, 931 accepted tests.
- Reviewed uncommitted IP-16-A: 16 new tests; B: 11; partial C: 6. Expected current integrated total: **964 tests**. All existing test names and bodies are protected, including the six partial C tests.
- The submitted C Windows Node 24 focused run: 118 tests, 115 passed, 3 capability skips, zero failures/cancellations/todos. Independent reconstruction typecheck/build passed, but independent Node 22 execution of C gave 1 pass and 5 failures in Doctor tests; that runtime does not meet the Node 24 engine contract. Do not treat those observations as a successful independent Node 24 test run or as proof of a supported-runtime regression.
- Local Node 24.16.0 and npm 11.13.0 are authorized; any actual Node 24.x satisfying existing engines is acceptable. Historical CI minor versions are observations, not local exact requirements. No upgrades or engine/dependency changes.
- Reviewed partial C scope: 27 changed paths (8 tracked modified, 19 untracked including A/B/C prompts). Adding this prompt makes 28 before any continuation code edits. Verify actual scope rather than assuming it.

Retained evidence (use existing copies; do not generate a redundant repository archive):
- A patch SHA-256 `0b5874082800c30967db0f2942f0a2023b1a73f39f2aa312b4c671cd26d2a344`
- B incremental patch SHA-256 `3dcf9db3667c49c82e8dfe854fe998b371b72067158ce175850e2fa51d159ea5`
- Partial C incremental patch SHA-256 `6c87cf87f443961f48790c9780f654878d8174d1968bb9eb0d361d4e1a689c92`
- Prompt A SHA-256 `75a4712dc3eacfaa63e365240be011f8e639accfcef681ef24a35e246759ce39`
- Prompt B SHA-256 `c0054472e9f590d8ffc3832d7ba74e782cba2d532baeee852e6d02db15348881`
- Prompt C SHA-256 `2805c701590e8bc9f114fa311d1bacfca97aa3006ae3a4b397b8563e4059b186`
- Partial C review ZIP: `IP-16-C-review.zip`, retained under the existing local review directory `IP-16-C-review-uOsA4G`. Read `compatibility.md`, `native-model-free.txt`, `rule-check.json`, `implementation-report.md`, `scope.txt`, `representative-results.json`, and the reviewed C patch. Resolve the actual local paths without assuming that temporary directory aliases are identical.

Verify HEAD, branch, empty staged diff, cumulative A/B/C delta and actual working bytes against retained reviewed evidence before editing. Account for documented Git LF/CRLF normalization only. Capture the exact current C bytes for incremental patch comparison. Stop on material mismatch or missing predecessor evidence; do not reset, restore or rewrite accepted files. Read actual installer and CLI code, the six existing C tests, the accepted lease adapter and IP-15 templates. The original architecture document was absent in the implementer's checkout; continue using the architectural constraints reproduced in the original specifications and report that limitation.

## 2. Scope and prohibitions

One focused compatibility investigation, followed by implementation only if the design gate passes. No new packages, Host Broker, custom MCP server, automatic global installer, alternate lock or authorization system, new schema version, additional managed target paths, auto-upgrade, auto-activation or changes to Codex itself. No work on IP-17/18/19.

Use local disposable fixtures and inert test programs only. No real-project installation. No autonomous model sessions. No weakening Sandbox, approval, Trust or execution policy. Do not modify registry, shell profiles, startup configuration, global/project Codex security settings, permissions, environment persistence or installed binaries to make compatibility pass. Do not inspect unrelated private startup contents, secrets or user files. No third-party or remote execution. Official version-specific documentation/source may be consulted for compatibility. No restricted command may actually execute as a rule test.

Preserve all 964 expected existing top-level tests, including their assertions, names and bodies. In particular, preserve the current C no-binding/default behavior and its no-child-process tests. If an indispensable API or test change outside the authorized original C scope is found, stop and request a precise exception before editing. New tests can be added without modifying accepted test bodies. No full regression, Git stage/commit/push/amend, or change of branch.

## 3. Clarified trust boundary — sole amendment to original C launcher gate

The partial C blocker is legitimate: in the reviewed installed Codex CLI 0.172.0, shell startup can precede command interpretation. The tagged local runner uses a shell, with Windows fallback /C (not /D), POSIX fallback -lc, and possible session shell selection. The Windows-specific command text field does not provide independent shell-startup control. A dispatcher cannot retrospectively authenticate what happened before its invocation. A safe package cannot promise to sandbox or authenticate a compromised operating system, developer environment or Native Host.

Clarification: the earlier requirement to reject startup overrides before code selection must be interpreted within the explicitly developer-controlled trusted local host and startup environment. Harness is not required to implement an independent security boundary for all OS/host startup activity. It IS required to establish reliable initial executable/dispatcher selection under a verified, narrowly defined supported launch contract. Do not merely move validation to a target script that is already executing, or label an unverified environment trusted.

Separate three claims:
1. Developer-controlled trusted host prerequisites: host, shell/startup environment, local runtime and package installation are trusted inputs, not authenticated by Harness. Any required explicit developer prerequisite must be documented. This does not grant authorization or prove actual launch behavior.
2. Harness-owned binding: verified package-owned executable code outside the target, reliable fixed event dispatch, canonical root and CLI binding, no target-controlled executable selection, safe argument transport, bounded event/status handling. This must be demonstrated, not assumed.
3. Native activation: actual discovery, Trust, rule loading and hook execution are separate observations. File publication alone proves none of them.

Do not relax the original prohibition on relative target-local launchers, ambiguous path resolution, unsafe shell expansion or fallback to project-controlled code. Do not claim that a process-local setting is a credential or that a successful preflight proves all subsequent launches safe. The trust assumption is conditional and must accompany every readiness claim. Missing, unsupported or uncertain binding must still refuse Native publication and execution. Do not add a generic trust/force flag or caller-supplied compatibility boolean.

## 4. Gate: bounded compatibility decision before publication implementation

Reuse retained evidence; do not repeat broad host research or already completed policy checks merely to reproduce the same findings. Check actual installed Codex version and supported hook contract. Do not upgrade or change host configuration. The reviewed version-specific references are:
- https://raw.githubusercontent.com/openai/codex/rust-v0.172.0/codex-rs/hooks/src/engine/command_runner.rs (especially shell selection, environment construction, cwd and invocation)
- https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/core/src/session/mod.rs#L6119-L6151
- https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/core/config.schema.json#L2601-L2643
- https://developers.openai.com/codex/hooks (current docs, not proof of older-version support)
- https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/cmd

Produce a small compatibility matrix for the actual host/version, exact supported shell mode, startup assumptions, environment transport, executable and dispatcher selection, path character limitations, cwd/root binding, timeout and unsupported cases. Distinguish what tagged source establishes, what the local model-free probe observes, and what remains a developer prerequisite or unobserved Native behavior. Prefer the smallest genuinely supported contract; do not promise every shell, platform or Codex version. If a necessary environment observation cannot be made safely, report unknown, not pass.

Evaluate whether the supported Native mechanism can carry a portable fixed hook declaration with a developer-established, explicitly selected absolute trusted runtime and package dispatcher outside the target. Bind the actual package entry point, selected canonical root and CLI. The declaration must not contain device-specific absolute paths in versionable bytes. No implicit PATH/cwd lookup, arbitrary executable selection, target scripts, target package modules or untrusted event interpolation. The existing relative IP-15 launcher is fixture-only. A supported direct-argument mechanism would be preferable if actually available, but do not assume one exists. A narrowly supported shell-based mechanism may be considered under section 3 only if it preserves the same binding and failure requirements.

Before any Native publication implementation, demonstrate the proposed fixed invocation with bounded, inert, model-free tests of the exact claimed launch form. Check paths with spaces, missing or invalid binding, wrong cwd/root, bad event, unsupported shell/startup prerequisites and rejection of ambiguous paths; demonstrate package-owned selection rather than target-local selection. Verify relevant argument transport and that no project code executes. A generic manual invocation of Node, or a simulated shell, does not establish actual Native compatibility. Clearly distinguish deterministic launcher tests from observed Native execution. No testing of real malicious payloads or changes to host startup settings is needed or authorized. If the production binding cannot be justified with the installed host contract and safe local evidence, stop. Do not create speculative production code in order to report progress.

Choose one outcome and state it explicitly:
- **GATE PASS — limited supported contract:** all required binding facts are established, assumptions are documented, unsupported modes refuse, and no existing control is weakened. Proceed with section 5 only for the evidenced contract. Any unsupported OS/version remains blocked; do not claim portable execution across untested hosts. A later manual Native Smoke is still required.
- **GATE BLOCKED:** report the exact unresolved requirement and evidence, preserve the existing partial C implementation and refusal gate, and return a concise report for architect review. Do not publish native assets, change manifest, add bypasses, implement an independent broker, or automatically redefine IP-16 as Core-only. If no repository edits are needed, no new implementation patch or redundant focused/full test run is required. Report the supplied new prompt as the sole new path and unchanged test count 964.

One bounded investigation is sufficient. Do not cycle through alternative host versions or speculative launcher variants. If the gate is blocked, the architect and developer will decide whether to approve an explicitly reduced Core-only IP-16 acceptance scope and later Native installation milestone. That decision is not granted by this continuation.

## 5. Conditional completion if and only if the gate passes

Apply original C sections 2, 4, 5, 6, 7 and 8 in full, with the clarified trust boundary above. Keep the existing default behavior with no explicit verified binding: no subprocess probe, blocked Native preview with null fingerprint, refusal of Native execution before lease, ordinary Doctor unchanged. The six accepted C tests must remain valid. Any new explicitly authorized binding mechanism must be narrowly scoped and use evidence rather than caller assertions.

Native installation remains a separate opt-in for a healthy same-version Core manifest. Reuse fixed five Native destinations and exact 14-destination catalog, with actual generated portable hooks.json hash (not fixture-template hash). Do not overwrite or adopt pre-existing user files, even if identical. Preserve `.codex/config.toml` and refuse uncertain coexistence; do not edit unrelated Native configuration. Read-only preview, explicit review fingerprint and bounded reason, fresh observations before/after genuine installer Sync lease, exact candidate and binding evidence, no-op for a verified complete same-version installation without lease or writes. Fingerprint binds observed input, not authorization identity.

Extend Manifest v1 only with actual newly installed framework-owned Native files, preserving prior entries and shared hashes. Reuse B's publication and observation mechanisms and genuine cooperative lease. Guarded replacement of manifest only, raw original backup, same-device verified publication last; clean up only proved own additions on pre-replacement failure. Preserve evidence and refuse retries when result/cleanup/release is uncertain. No general overwrite helper, no automatic recovery, no atomic compare-and-swap or crash-durability claims. See original C for full mandatory verification boundaries and limits.

Dispatcher remains advisory-only: SessionStart calls only genuine local Harness `status` with selected root; Stop does not call CLI or continue the turn. Reuse accepted IP-15 semantics and limits or stricter justified limits. No source or managed data writes. Normal messages contain no sensitive paths or raw CLI output. Preserve fixture-only templates and all accepted IP-15 behavior. No code selected from the target.

Doctor's explicit installation mode must accurately distinguish uninstalled, usable Core, static Native resource integrity and observed activation. Keep ordinary Doctor exact contract and default no-subprocess behavior. No false compatibility, analyzer, freshness, approval, Trust or rule activation claims. Preserve unsupported-mode and partial ownership refusal behavior. Extend only as needed for this supported optional operation.

Scope is the original C allowed source/test/doc paths; add this continuation prompt under `docs/prompts/`. No general refactor. Append documentation only, including supported contract and explicit limitations. Do not revise previous status history. If a new file outside scope or a change to an accepted assertion is required, request approval first.

## 6. Verification and handoff

If implementation proceeds, satisfy all original C coverage groups with new behavioral tests for remaining launcher, Native plan, install/no-op, manifest, lease, stale observation, failure/interruption, Doctor and user-file preservation contracts. Exercise actual supported local runtime/launch form with inert fixtures, and distinguish mocked or unobserved branches. No test weakening, artificial count target or suppression of failures. Add new tests to a separate continuation suite or append without changing existing tests; integrated expected count = 964 + actual new top-level tests.

Run typecheck/build and one final focused regression selection: new continuation tests plus all 118 tests in the previously submitted C focused selection (`ip16-a`, `ip16-b`, `ip16-c`, `ip14`, `ip15`, `ip13-a`, `ip13-c`, `ip12-a`). Include other affected accepted tests if needed. Record actual Node/npm, total/pass/fail/skip/cancel/todo, precise capability skip reasons and unavailable subcases. Avoid duplicate final runs of unchanged subsets. Full regression remains checkpoint work. Reuse prior exact rule-check results if rule bytes and evaluator are unchanged; verify their correspondence. If a fresh check is warranted, evaluate fixed policy inputs only, never execute restricted Git operations. Do not claim project-layer activation from explicit-file checks.

Return one compact review ZIP outside the repository. Include concise implementation or blocker report, compatibility decision/matrix and actual model-free evidence; incremental patch against reviewed partial C if edits were made; complete relevant logs; representative Native preview, installation/no-op/Doctor/refusal and endpoint comparisons if implemented; exact changed path scope and prompt hashes. Verify patch replay on retained exact C bytes, whitespace, preservation of accepted tests, unchanged HEAD and empty index. No full repo archive, private configuration dumps or large custom verifier needed.

For GATE PASS with completed implementation, prepare but do not launch a new disposable installed-project Native Smoke fixture using actual init outputs, with pre-smoke inventory/hashes and launch instructions for explicit developer review. Require normal native Trust review, read-only host session and one inert turn only after separate authorization. Record the supported contract and remaining uncertainty. Preserve the previous Core-only fixture and evidence. Active project-layer Rules discovery and actual POSIX Native execution remain IP-18 gates unless separately observed and approved. Do not mark C complete until independent review and authorized smoke acceptance. For GATE BLOCKED, no installed Native smoke fixture is required or permitted.

Stop after handoff. No stage, commit, push, full regression, additional model sessions, or beginning IP-17. Do not claim success beyond demonstrated observations.

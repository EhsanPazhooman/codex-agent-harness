# Native Codex hooks and rules

> **Historical fixture and roadmap documentation.** v0.1.0 Core installation leaves Native Hooks and Rules inactive. The commands and observations below concern disposable developer-reviewed fixtures. Production Native integration remains blocked and is deferred to the planned v0.2.0 roadmap. See [ADR-001](decisions/ADR-001-core-first-v0.1.0.md).

IP-15 supplies two advisory command hooks and one restrictive rule template under `templates/.codex/`. The templates are prepared for independent review and a developer-assisted Native Smoke. The harness repository does not activate them.

## Verified host

Implementation used the installed Windows x64 Codex CLI 0.172.0 on Windows build 19045 and Node 24.16.0. The installed binary reported its version, generated hook lifecycle notification schemas without a model session, and evaluated the final rule template with `execpolicy check`. The original architecture v3.0 document was unavailable in the workspace. The supplied IP-15 specification provides the relevant architecture constraints.

The 0.172.0 source and schemas describe project `.codex/hooks.json` discovery from config layers, followed by separate execution eligibility based on hook trust. The two handlers are synchronous native `command` hooks. SessionStart matches the session-start source and an omitted matcher covers all source values. Stop does not dispatch against a matcher. The runner passes the session working directory as the process cwd. The default launcher uses COMSPEC or CMD with `/C` on Windows and SHELL or `/bin/sh` with `-lc` on POSIX. The Windows CMD form was exercised in a disposable directory with spaces and a short-path alias. POSIX behavior is based on the tagged source and is unobserved on this host. Genuine discovery, trust, and invocation remain separate Native Smoke observations. The living guides can describe features added after the verified version. [Tagged hook discovery](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/hooks/src/engine/discovery.rs#L145-L205) · [Tagged command runner](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/hooks/src/engine/command_runner.rs#L265-L390) · [Hook guide](https://learn.chatgpt.com/docs/hooks)

## Disposable fixture launch

Place the exact reviewed files at `.codex/hooks.json`, `.codex/hooks/`, and `.codex/rules/harness.rules` in the disposable fixture. The command strings are `node .codex/hooks/session-start.cjs` and `node .codex/hooks/stop.cjs`. They are intended only for the full canonical fixture root. A relative path resolves from the session cwd before the script can validate it. A same-named entry under a different cwd could therefore run first. The developer reviews that root, the launcher shell, Node resolution (including the current directory and PATH), shell startup configuration, and the Node startup environment before trusting the hooks. Codex launches executable hook code under its host rules. The model's sandbox does not establish a boundary for that code.

Set `CODEX_AGENT_HARNESS_CLI` to the absolute, reviewed built Harness JavaScript entry in the launch process. It is a Harness convention. The tagged host forwards a filtered environment snapshot and the binding name is absent from its restricted-name list. Actual Codex-to-hook inheritance remains pending. If the binding is unavailable in native use, stop for review. In the examples, replace the paths with the reviewed CLI entry and canonical fixture root. Use a disposable CMD process on Windows.

```bat
set "CODEX_AGENT_HARNESS_CLI=C:\absolute\reviewed\dist\cli.js"
codex.cmd --no-daemon --no-alt-screen --sandbox read-only --ask-for-approval never --cd "C:\absolute\canonical\fixture"
```

```sh
CODEX_AGENT_HARNESS_CLI='/absolute/reviewed/dist/cli.js' codex --no-daemon --no-alt-screen --sandbox read-only --ask-for-approval never --cd '/absolute/canonical/fixture'
```

In the native UI, review project trust and open `/hooks` for the exact definitions and per-hook trust. The developer owns each decision and reviews the actual script and helper bytes in addition to the native definition. If the host policy or environment refuses the fixture, stop with the existing policy in effect. IP-16 must establish a reviewed executable and script binding independent of arbitrary session cwd, plus safe installation, configuration merging, and ownership handling, before activation in real projects.

## Hook behavior

The shared `templates/.codex/hooks/io.cjs` helper keeps both handlers on the same bounded input and advisory output contract. It requires valid UTF-8 JSON, rejects duplicate keys, caps input at 64 KiB, and waits up to one second for completion. It emits at most 4 KiB of JSON. Both hooks use exit 0 for ordinary handling. Their only output field is `systemMessage`, rendered by the host as a warning when surfaced. SessionStart uses `hook_event_name` and `cwd`. Stop uses `hook_event_name` and `stop_hook_active`. Extra event fields carry no authority and are ignored. [Tagged SessionStart input](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/hooks/schema/generated/session-start.command.input.schema.json) · [Tagged Stop input](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/hooks/schema/generated/stop.command.input.schema.json) · [Tagged SessionStart output](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/hooks/schema/generated/session-start.command.output.schema.json) · [Tagged Stop output](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/hooks/schema/generated/stop.command.output.schema.json)

SessionStart derives its bound root from its own script location. It verifies the launch path, current directory, and reported cwd against that root. It rejects missing roots and observable link, junction, and path-resolution mismatches. Under Windows drive-letter paths, it can compare case and ordinary 8.3 spellings component by component under known parents. It does not traverse unrelated event paths or search ancestors for a project. This is a cooperative local boundary. A spelling the OS already resolved before launch may be unobservable. Node does not expose every Windows reparse tag, and these checks cannot defend against concurrent filesystem replacement.

With a readable absolute local JS binding and Node 24, SessionStart uses the already running executable with fixed argv `status --root DIRECTORY --json`, explicit cwd, closed stdin, captured output, and no shell. It passes a minimal child environment, carrying only the inherited Windows system directory when available. `NODE_OPTIONS`, `NODE_PATH`, and the Harness binding are absent from the child. The developer still trusts Node and the configured entry and its dependencies. The hook does not read transcripts or project source and performs no managed writes. The accepted CLI owns the metadata read gate.

A complete successful status envelope may report no recorded state, or a completed record of pending, failed, or synced. An observed lock or recovery refusal is reported as a fixed category. Contradictions, unsupported runtime, unavailable bindings and other failures produce the fixed unavailable message. A readable result with no recorded state says nothing about baseline existence. Every SessionStart message describes a point-in-time recorded observation, which cannot establish current source freshness or approval. Raw input, diagnostics, output, or host paths are never used as message text.

The status child has a five-second timer and at most 256 KiB of retained stdout. Any stderr, capture overflow, timeout or process error aborts the observation. The hook requests termination of its direct child and waits for close. It creates no detached processes and does not retry. Native outer timeouts are ten seconds for SessionStart and three seconds for Stop. The outer timeout also covers time the hook cannot bound itself, including filesystem inspection or delayed process cleanup. Host tree cleanup depends on platform and process state. A host timeout or failure can replace the advisory with a native diagnostic.

Stop gives one fixed, conditional review reminder for an ordinary Stop event. It stays quiet for an already active continuation or invalid input. It inspects no project files and starts no child. Neither hook emits block, permission, or continuation directives.

## Rule scope and review

`harness.rules` reserves the direct `git add`, `git commit`, `git push`, `git reset`, `git clean`, and `git restore` prefixes for the developer using `forbidden`. The native checker accepts inert argv with `codex execpolicy check --pretty --rules FILE -- git VERB`. The final file produced one matching forbidden rule per restricted prefix. `git status`, `git log`, and `git diff` matched none. An unmatched example carries no permission grant. [Tagged rule loading](https://github.com/openai/codex/blob/rust-v0.172.0/codex-rs/core/src/exec_policy.rs#L715-L771) · [Rules guide](https://learn.chatgpt.com/docs/agent-configuration/rules)

The rules restrict native execution-policy requests for these argv prefixes. Coverage can differ for command wrappers, aliases, alternate spellings and in-sandbox operations. Rules do not govern the developer's terminal or direct filesystem changes. The model's sandbox, approval policy, project and hook trust, and the accepted Core and Skills approval and transaction boundaries retain their authority. The template supplies no additional permissions.

For Native Smoke, record project configuration discovery and trust separately, then observe genuine SessionStart and Stop completion and the two messages from one benign developer turn. Confirm that Stop does not add a continuation. Capture project-layer Rules discovery if the host exposes it, separately from checker results, and compare fixture and recorded repository endpoints. There is no active enforcement or invocation evidence yet. IP-18 owns broader native end-to-end coverage, including platform differences.

## 2026-12-04 — IP-15 accepted for checkpoint preparation

The architect and developer accepted the reviewed IP-15 implementation and limited Windows Native Smoke for checkpoint preparation. This supersedes earlier pending implementation and native hook observation statements. The framework templates remain inert. The two synchronous advisory command hooks share bounded I/O. SessionStart invokes only the existing read-only Harness status command. Stop provides a conditional review reminder without launching a child or requesting continuation. The accepted Core and CLI, deterministic authority, and developer-owned Git boundary remain in effect. The reviewed scope contains no new dependency, PreToolUse hook, or automated sync, approval or recovery.

### Deterministic review

The authorized IP-14 change adds one entry to the expected exact directory list for templates/.codex/. All 922 accepted test names remain in the baseline. Nine new top-level IP-15 tests bring the expected count to 931. On Windows with Node 24.16.0 and npm 11.13.0, typecheck and build succeeded, and the 12 IP-14 and nine IP-15 focused checks passed with zero top-level skips and failures. The first IP-15 run exposed an ancestor path-resolution permission issue on Windows. The reviewed correction passed the short-path alias and junction-rejection cases. The file-symlink subcase was unavailable with EPERM. The architect reviewed the patch, scope and submitted logs. An independent Linux Node 22.16.0 Stop test passed 1/1 and supplements the Windows results. Native POSIX execution and full Node 24 cross-platform CI remain separate.

### Accepted native observations

The developer provided screenshots from the native /hooks UI showing one installed and one active SessionStart hook and one installed and one active Stop hook on Codex CLI 0.172.0. The smoke used read-only sandbox and never-ask, the reviewed fixture-root relative launcher, and the process-local CODEX_AGENT_HARNESS_CLI binding. The provided transcript contains one benign turn with the prompt “Reply with OK. Do not use any tools.” The host displayed these messages before and after the model replied OK.

> Harness sync status. Sync metadata is readable. No recorded sync state was observed. Recorded status alone cannot establish current source freshness or approval.

> If the developer-authorized task changed source or Knowledge, review the actual changes, relevant tests and evidence, and whether an explicitly authorized sync review is needed.

The turn ended normally without automatic continuation or observed model tool calls. The status warning demonstrates successful use of the bound CLI for this fixture run. It is an observation of recorded metadata at one point in time. Independent persisted trust-record inspection and raw native event capture were unavailable. The native host governs hook execution separately from model sandboxing.

### Rules and preservation

The native explicit-file checker on Codex CLI 0.172.0 returned six forbidden prefix matches for the developer-owned Git operations and three unmatched read-only controls. It evaluated inert argv. The unmatched controls carry no permission grant. The final template and fixture copy share SHA-256 1263f3b9494bf1fca4fd7a35b2914ffceb55388a02399a40f11f0baf016827d5. Rules provide supplementary native command policy. Their scope is limited by the host, configured layers and matching behavior. Active project-layer Rules discovery remains **unobserved** and explicitly accepted as a limitation. Available supported read-only, model-free surfaces did not expose loaded rule identities, and the smoke exercised no restricted command or enforcement demonstration.

The original and final saved endpoint JSON files were byte-identical. All 14 fixture files and 11 directories matched. The aggregate for 390 recorded repository paths matched alongside HEAD, recorded Git status and original prompt hash. The architect compared the supplied external evidence with the prior review package and checked the rule-template hash. The architect reviewed recorded endpoints and had no direct access to the live repository. Private settings, trust records and other ignored build artifacts were outside the snapshot scope. The follow-up updated only external evidence and reports and started no additional model session, executed no restricted command and made no Git mutation.

IP-18 owns installed-project Rules discovery and Native POSIX execution. IP-16 owns safe production launcher binding, installed configuration integration and ownership. The reviewed relative launcher is limited to the disposable fixture-root context. Existing Trust, Sandbox and Approval controls apply to all pending work. The accepted evidence requires no IP-15-R01. Local integrated Node 24 regression and exact-commit CI remain separate verification gates.

Independent checkpoint review, a developer-owned commit and push, successful exact-commit Ubuntu, Windows and macOS Node 24 CI, and explicit developer acceptance remain required. IP-16 remains unstarted.


## IP-16-C Native publication gate

The model-free probe confirmed the installed Windows Codex CLI 0.172.0 and rechecked the unchanged IP-15 rule bytes. All six forbidden prefixes matched, and three read-only controls were unmatched. These were explicit-file policy evaluations.

The tagged runner selects a shell, places it in the session cwd and uses CMD /C in its Windows fallback. The tagged schema supports commandWindows as command text, while shell choice and options belong to the session runner. The fallback lacks /D, so CMD can run AutoRun before evaluating the command. The verified interface does not establish a portable hook-level way to pin the shell and reject startup overrides before code selection. Dispatcher validation would occur too late to cover those boundaries. A supported direct-execution contract with absolute argv and explicit environment handling, or a separately reviewed trusted host broker, is needed before production publication. [Tagged runner](https://raw.githubusercontent.com/openai/codex/rust-v0.172.0/codex-rs/hooks/src/engine/command_runner.rs) [Tagged schema](https://raw.githubusercontent.com/openai/codex/rust-v0.172.0/codex-rs/core/config.schema.json) [CMD startup options](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/cmd)

The relative IP-15 launcher remains confined to its reviewed fixture context. The installed-project Native Smoke is blocked pending production binding. Active project-layer Rules discovery and actual POSIX execution remain IP-18 gates.


## 2026-12-04 - IP-16 Core Installer checkpoint scope

The developer accepted the Core Installer scope and transferred remaining Native implementation and verification to IP-18 as mandatory v0.1.0 release gates. IP-15 relative hook launchers remain fixture-only. The Native refusal gate remains in effect, and IP-16 supplies no production hook declaration, generated launcher, Native publication or manifest extension.

On the investigated Windows x64 Codex CLI 0.172.0, the tagged contract and model-free probes did not establish production-safe initial binding. The controlled direct CMD fallback probe reached the inert trusted fixture dispatcher with valid absolute paths containing spaces. Missing bindings stopped, and a wrong root or event was rejected after trusted dispatch. Two invalid relative bindings selected inert fixture-local decoys before trusted validation. The tested route failed under the clarified developer-controlled startup assumptions. A presence-only startup observation did not establish the live Native session shell or authenticate startup behavior. The Continuation added only its prompt and external evidence.

The earlier IP-15 developer-assisted smoke remains limited to its reviewed fixture. The explicit-file C policy evaluation used unchanged rule bytes with SHA-256 `1263f3b9494bf1fca4fd7a35b2914ffceb55388a02399a40f11f0baf016827d5` and returned six forbidden prefix matches and three unmatched read-only controls. It exercised no restricted command. Unmatched controls establish no permission. Active project-layer Rules discovery, persisted Trust inspection and actual POSIX execution remain unobserved, and the Core-only fixture endpoint comparison establishes preservation only.

IP-18 must establish initial package-owned runtime and dispatcher selection before untrusted target code while preserving Sandbox, Approval, Trust and Core controls. It must deliver opt-in Native publication and guarded manifest extension, verify config coexistence or refuse unsupported cases, and complete developer-assisted installed Native Smoke, project-layer Rules discovery and actual supported POSIX verification. The complete v0.1.0 release in IP-19 remains gated on that work.

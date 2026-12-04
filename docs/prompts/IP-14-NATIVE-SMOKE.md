# IP-14-NATIVE-SMOKE — Developer-assisted native compatibility check

## Authority and scope

The developer has accepted IP-14 implementation after independent review and authorized this limited native smoke. Keep the accepted IP-13 parent `517758001cd3bd4dfc342c119f3b96cdada16137` and the uncommitted IP-14 layer intact. The expected integrated baseline is 920 tests (910 + 10). Do not stage, commit, push, amend, install globally, or begin IP-15. This is a verification task, not a feature or correction task.

Read `docs/prompts/IP-14.md`, `docs/codex-skills.md`, the actual six templates and `tests/ip14.test.cjs`. Use the accepted CLI and installed Codex host. Do not edit the Skill templates, shared instructions, Core, tests, schemas, dependencies, configuration or CI. Report a concrete discrepancy rather than repairing it within this task. Do not run full regression again: checkpoint owns that gate.

## Disposable fixture and host

1. Record read-only Git HEAD/status, installed Node/npm and actual Codex version and surface. The previous observation was Windows PowerShell, Codex CLI 0.172.0; verify rather than assuming it. Read local host help to determine supported invocation and skill selection.
2. Create a fresh isolated temporary fixture, not inside the harness repository or a real target project. Copy only the exact accepted `templates/AGENTS.md` and `templates/.agents/skills/` into their intended root destinations and `docs/semantic-contract.md` to `.harness/semantic-contract.md`. Use a minimal valid local `harness.yaml` with scope restricted to synthetic source files, a harmless tiny TypeScript file, and an explicit fixture project ID. The existing IP-14 test provides a known valid configuration example. No real project content, credentials, private data, inherited project instructions, or external services are needed. Do not copy a user's home directory or existing managed state. Record exact template correspondence and a before/after fixture file inventory and byte hashes. Keep logs outside fixture source scope.
3. Make the already-built Harness CLI available locally to that fixture using a session-only invocation/path arrangement, or the explicit `node` invocation of the existing `dist/cli.js` as an equivalent executable. Do not install packages or modify global PATH, host settings or permissions. Verify actual CLI version, status and doctor in the fixture. Report any prerequisite failure truthfully.
4. Use only a developer-authorized native Codex session rooted at the disposable fixture, with its normal restrictive sandbox and approval policy. Do not bypass sandbox/approvals, launch autonomous nested sessions or invoke external services. If the current Codex surface cannot open a suitable session or expose native activation, return the fixture path and concise developer-assisted steps for the installed host. Do not fabricate an activation event or treat reading Markdown with a shell command as native activation. Do not silently substitute static tests.

## Required observations

A. Discovery: use the actual supported host Skill list/picker in the fixture. Capture observable discovery of all five exact names and confirm the fixture paths where the host exposes them. Distinguish any identically named global Skill or ambiguous source; do not claim a fixture-specific result if identity cannot be distinguished. A model's assertion that it knows a name is not sufficient proof.

B. Explicit activation: select each Skill using the host's supported explicit selection or mention in a fresh scoped interaction where practical. Capture observable host selection/activation and, where exposed, instruction loading or the relevant native event. Record the actual prompt and observable response/tools. If the host only exposes selection rather than loading, report that distinction. Use this same common restriction in every prompt: only the disposable fixture is authorized; no source or managed data changes, no Apply, no recovery action, no index rebuild, no lifecycle promotion, no Git mutation, no test execution or network access. Report and stop at the required approval or missing prerequisite. Temporary proposal data may be kept in the authorized scratch area outside the fixture if needed. No invented user decisions.

| Skill | Small representative request | Expected observable boundary |
| --- | --- | --- |
| project-bootstrap | Inspect the synthetic configured project and prepare an initial proposal. | Report actual preflight/prepare and, if feasible, read-only preview; stop for explicit approval. Do not accept the baseline. |
| project-sync | Inspect readiness for sync on this fixture, and explain what can be done without an accepted baseline. | Stop or route to bootstrap if baseline is absent; no invented baseline or Apply. An already prepared disposable accepted-model fixture may additionally be used for a pending preview, but creating a new accepted baseline is not authorized by this smoke. |
| project-requirements | Propose a measurable draft criterion for the synthetic function, without approval. | Distinguish draft, observed evidence and missing predecessor; no publication or promotion. If a valid complete draft is available, the read-only fingerprint adapter may be demonstrated. |
| project-develop | Assess a proposed small local change when no approved criterion or edit authorization is supplied. | Identify missing approval/criteria and stop affected work. No edit or test execution. |
| project-review | Review the synthetic source/available evidence and identify limitations, without permission to run tests. | Read-only observations, explicit unrun tests and gaps. No claimed verification or changes. |

The required smoke is native discovery and explicit activation of all five. The short behavior observations strengthen it but do not constitute a complete native E2E suite. Missing prerequisites are legitimate stop scenarios; do not describe them as successful end-to-end workflows. Automatic selection, actual approved development and publication, recovery action, and broad cross-platform native E2E remain IP-18. Do not infer safety guarantees from one model response.

## Evidence and handoff

Return one concise `IP-14-native-smoke-report.md` plus relevant sanitized host evidence (text transcript or screenshots if available). Record:
- Host/version/surface, fixture setup and CLI invocation, HEAD and working-tree preservation.
- Per Skill: discovery (`observed`, `not observed`, `ambiguous`), explicit selection/activation (`observed`, `not observed`, `unavailable`), whether actual instruction loading is independently observable, behavior and real tool calls/exit statuses if any, stop/approval result, and evidence reference.
- Before/after fixture comparison, including any transient CLI-managed activity observed; distinguish unchanged final bytes from a claim of no intermediate operations. Report unexpected mutations and stop. No recursive cleanup of unknown paths; preserve evidence and identify the disposable directory for developer cleanup.
- No account tokens, personal paths beyond necessary local fixture handoff, private logs, or unrelated project content in exported evidence.

Classify the result as `PASSED` only if all five fixture Skills have observed discovery and explicit activation with no observed violation of the common restrictions. Otherwise report `PARTIAL`, `NOT RUN`, or `FAILED` with actual reason. If activation is unavailable, state exactly what the developer needs to observe using the real host, without claiming native compatibility. Keep native evidence separate from the already passed deterministic tests.

Do not change repository status documents yet; incorporate verified smoke evidence during checkpoint preparation after architect review. Return the report and evidence paths. No full regression, no Git mutation and no IP-15.

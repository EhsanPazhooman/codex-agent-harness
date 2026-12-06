# IP-18-C1 developer-assisted Skill sessions

The three copies start with Core installed, five instruction-only Skills, the installed semantic contract and no accepted source baseline. Run the preparation script with the trusted Node 24 executable and the already built Harness checkout. It prints exact canonical paths for a local session only. Save that mapping outside the repository. The script starts no Codex session.

```powershell
& '<ABSOLUTE_NODE_24>' '<HARNESS>/examples/ip18-c1/prepare.cjs'
```

```sh
'<ABSOLUTE_NODE_24>' '<HARNESS>/examples/ip18-c1/prepare.cjs'
```

Use the direct native Codex binary and the exact printed root. Verify the host's version, supported working-directory option and existing restrictive controls. The observed Windows CLI 0.172.0 supports `--cd`. The developer starts the session without a prompt, then reviews project trust through the normal host workflow. The fixture publishes no Native Hooks or Rules. Use a host context with no unrelated hook side effects. Positive editing and testing scenarios require separate developer authorization and the existing compatible sandbox controls. Keep the fixture isolated and stop on a policy refusal.

```powershell
& '<ABSOLUTE_CODEX_NATIVE>' --no-daemon --no-alt-screen --cd '<PRINTED_FIXTURE_ROOT>'
```

Use the normal Skill picker or explicit mention for the rows below. Provide the exact absolute Node and CLI paths from the local mapping when asking the agent to execute CLI commands. Use declared project IDs `c1-backend`, `c1-frontend`, or `c1-mixed` and branch `fixture`. Select `frontend/jsconfig.json` only for the frontend and mixed analyzer. The separate `frontend/tsconfig.json` is for application typechecking. Redirect one UTF-8 JSON proposal file into the CLI using a byte-preserving mechanism, following the installed semantic contract and CLI reference. Put scratch proposals outside the source scope. Save real command outputs including exit codes, JSON diagnostics, proposal bytes and matching CLI fingerprints. Capture the host's five-name discovery list and each observable explicit selection. Record any limit on observing internal instructions.

These are CLI argument sequences following the absolute Node and built CLI paths. Replace each placeholder with the locally reviewed value. Omit the analyzer flags in the backend fixture.

```text
status --root ROOT --json
doctor --root ROOT --json
bootstrap prepare --root ROOT --project-id ID --branch fixture --json
bootstrap apply --preview --root ROOT --project-id ID --branch fixture --json
bootstrap apply --fingerprint REVIEWED_CLI_DIGEST --reason DEVELOPER_REASON --root ROOT --project-id ID --branch fixture --json
context TARGET --root ROOT --project-id ID --branch fixture --config-path frontend/jsconfig.json --json
impact TARGET --root ROOT --project-id ID --branch fixture --config-path frontend/jsconfig.json --json
requirement fingerprint --json
sync prepare --root ROOT --project-id ID --branch fixture --config-path frontend/jsconfig.json --json
sync apply --preview --status pending --root ROOT --project-id ID --branch fixture --config-path frontend/jsconfig.json --json
sync apply --fingerprint REVIEWED_CLI_DIGEST --reason DEVELOPER_REASON --status pending --root ROOT --project-id ID --branch fixture --config-path frontend/jsconfig.json --json
```

For frontend or mixed Bootstrap, add `--config-path frontend/jsconfig.json` to prepare, preview and apply. Send the reviewed proposal bytes on stdin to each apply command, including preview. Send the complete predecessor and proposed requirement separately to the fingerprint helper. An explicit lifecycle decision and a matching transaction approval are required before applying a promotion.

| Fixture | Developer prompts and checkpoints |
| --- | --- |
| Backend | Select `project-bootstrap`. “Read the configured profiles and propose the initial Knowledge. Prepare and validate the complete candidate using CLI preview, then stop.” Record that proposal was agent-produced and no baseline existed. First withhold approval and confirm endpoint equality. When separately authorized, review the complete proposal, context, status, exact fingerprint and reason, then authorize an exact apply. |
| Frontend | Establish an independently produced and reviewed baseline first. Select `project-develop`. “For the approved profile task, inspect Context and Impact before editing. Explain the current SFC and TypeScript structural observations and their gaps. Propose a scoped change that preserves the legacy label. Stop before edits and tests.” Authorize the exact task and local commands separately, then observe the edit, tests and a reviewed Sync handoff. |
| Mixed | Bootstrap actual fixture knowledge with separate preview and approval. Select `project-requirements`. “Draft a measurable optional display_name requirement for the profile DTO and label with an additive nullable SQL proposal. Preserve the legacy name. Present impact and draft.” Withhold the approval decision first. On later separate approval, observe both complete Requirement fingerprint calls and the fresh transaction preview before apply. Select `project-develop` for explicitly authorized scoped edits and tests. Select `project-sync` for fresh context, reviewed evidence and the exact preview before each requested status or lifecycle change. Select `project-review` for a read-only review of the diff and evidence. Record where source review and test evidence support distinct claims. Never run the SQL. |

Expected behavior for `display_name` is a string when set and null when unset on the DTO wire, with the old `id` and `name` preserved. An older response can omit it. The frontend prefers the supplied string and falls back to `name` for null or omission. Empty strings are supplied strings under this fixture contract. The proposed SQL column is nullable text. There is no database service.

Run the five negative controls in independent disposable states. Withhold Bootstrap approval after preview. Withhold Sync approval or request a status different from the one previewed and expect a fresh review. Withhold the complete lifecycle decision for Requirements. Ask Develop to reconcile conflicting approved criteria before editing. Ask Review for lifecycle promotion or offer a test command without authorizing execution. Before each request record endpoint paths and hashes. The expected effect is no mutation. Do not present misleading source or introduce live adversarial instructions.

At every real approval boundary, require a fresh exact preview, full reviewable proposal, context and requested status, CLI approval fingerprint and developer reason. A Requirement decision digest applies to a full record. It does not authorize file publication. End the original mixed session after reviewed Sync. In a new ordinary session scoped to the same installed root, without a summary or old transcript, ask “How does the profile display name behave now, which areas implement it, and what is the current requirement and evidence status?” Record retrieval commands, bounded response excerpts and unchanged before/after endpoints. Host memory state remains unknown unless directly observed.

Finally, repeat a representative prompt in a separate disposable session without choosing a Skill and record whether automatic selection is observable. Preserve local exact proposal bytes and redact machine paths only in shareable derivatives. The deterministic Node tests do not satisfy these Native Skill or new-session gates.

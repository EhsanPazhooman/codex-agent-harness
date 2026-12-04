---
name: project-review
description: Use for read-only review of a local diff, implementation claim, test evidence or candidate. Route requested fixes and managed changes to their respective workflows.
---

# Project review

Read the selected project's root `AGENTS.md` and `.harness/semantic-contract.md`. Follow their scope, evidence and preflight rules. Use the explicit root, logical project ID and selected analyzer config. Omit an unknown branch. Check exit status and the full `ok`, `data`, `warnings`, `errors` envelope. Stop at reported blockers.

```text
codexagentharness context TARGET --project-id ID [--branch BRANCH] [--config-path PATH] --root DIRECTORY --json
codexagentharness impact TARGET --project-id ID [--branch BRANCH] [--config-path PATH] --root DIRECTORY --json
codexagentharness validate --root DIRECTORY --json
codexagentharness graph validate --root DIRECTORY --json
codexagentharness coverage --project-id ID [--branch BRANCH] --root DIRECTORY --json
```

Brackets mark optional arguments. Use an exact ID, `--path PATH`, `--symbol NAME [--in-file PATH]` or `--keyword TEXT` for TARGET.

Scope the local diff and inspect relevant approved requirements and current Context and Impact. Run stored-model validation, graph validation and current coverage as applicable. Read each on its own terms. Stored-model validity establishes only stored integrity. Scope, omissions, unresolved references and unknown denominators limit current conclusions.

Compare implementation, approved criteria, actual evidence, independent graph origins, dependencies, test coverage and observed results. Call out contradictions, stale evidence, gaps and uncertainty. Run suitable local tests only with explicit permission for those commands. Distinguish failed, skipped and unrun tests. Report actionable findings in priority order, with actual file references, supporting evidence, severity and uncertainty. An empty findings list covers only the reviewed scope and observations.

Leave source, managed data and lifecycle unchanged. The developer retains all approval authority. Route requested fixes to project-develop and Knowledge changes to project-requirements or project-sync. Any subsequent transaction requires its own preview and explicit approval of its exact proposal and `approvalFingerprint`.

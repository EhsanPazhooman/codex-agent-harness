---
name: project-requirements
description: Use to define or revise expected behavior, acceptance criteria or lifecycle decisions. Treat observed behavior as evidence and route implementation to develop.
---

# Project requirements

Read the selected project's root `AGENTS.md` and `.harness/semantic-contract.md`. Follow their scope, evidence, preflight and approval rules. Establish the explicit root and logical project ID. Omit an unknown branch and preserve the selected analyzer config. Check exit status and the full `ok`, `data`, `warnings`, `errors` envelope. Stop at reported blockers. Leave source and managed data read-only.

```text
codexagentharness context TARGET --project-id ID [--branch BRANCH] [--config-path PATH] --root DIRECTORY --json
codexagentharness impact TARGET --project-id ID [--branch BRANCH] [--config-path PATH] --root DIRECTORY --json
codexagentharness requirement fingerprint --json
```

Brackets mark optional arguments. Use an exact ID, `--path PATH`, `--symbol NAME [--in-file PATH]` or `--keyword TEXT` for TARGET. Use authorized sync preparation for the complete current model, or work from the bootstrap proposal if there is no baseline. Report query limits and uncertainty. Separate requested goals, assumptions, open questions, observed behavior and approved criteria. Discuss conflicts and affected candidates.

Propose a stable and unique REQ-ID, exact title and description, measurable acceptance criteria, draft status and only observed evidence. Present existing and proposed versions side by side for changes to approved claims. Preserve original intent and history. Publishing even a new draft requires whole-candidate transaction approval.

For a lifecycle change, check the actual schema and permitted transition. Draft cannot move directly to implemented or verified. The decision kinds are `approval`, `implementation`, `verification`, `correction` and `deprecation`. Give the fingerprint command each complete predecessor and proposed Requirement JSON separately on noninteractive stdin. Obtain their Core digests from `data.fingerprint`. This helper validates and hashes individual records. Core checks transitions when validating the whole proposal.

Each decision has exactly `kind`, `previous`, `proposed`, `reason`, using the actual digests and the developer's actual lifecycle decision and reason. Get that human decision before attaching it. Revisions to approved claims return to approved with cleared evidence and approval, plus correction where applicable. Implemented and verified assertions need fresh whole-claim support and the applicable decision. Report tests that were never run and distinguish recorded status from computed verification. If the exact digests or real predecessor are unavailable, stop with the draft or proposed change and report the gap.

Hand off persistence through project-sync or project-bootstrap as appropriate. Require a separate whole-proposal preview and explicit approval of the exact transaction and its `approvalFingerprint`. Never publish directly or use a parallel requirement store.

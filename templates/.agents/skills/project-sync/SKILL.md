---
name: project-sync
description: Use to review and reconcile changes to an existing baseline or inspect recovery at the developer's request. Use bootstrap for initial recognition and leave source edits to develop.
---

# Project sync

Read the selected project's root `AGENTS.md` and `.harness/semantic-contract.md`. Follow their scope, evidence, preflight and approval rules. Use the explicit root, logical project ID and selected analyzer config. Omit an unknown branch. Check exit status and the full `ok`, `data`, `warnings`, `errors` envelope. Stop on ordinary workflow blockers and keep source read-only.

```text
codexagentharness sync prepare --project-id ID [--branch BRANCH] [--config-path PATH] --root DIRECTORY --json
codexagentharness sync apply --preview --status pending|synced --project-id ID [--branch BRANCH] [--config-path PATH] --root DIRECTORY --json
codexagentharness sync apply --fingerprint DIGEST --reason REASON --status pending|synced --project-id ID [--branch BRANCH] [--config-path PATH] --root DIRECTORY --json
codexagentharness index --root DIRECTORY --json
codexagentharness sync recover --mode bootstrap|incremental --root DIRECTORY --json
codexagentharness sync recover --mode bootstrap|incremental --action rollback|finish|cleanup --fingerprint DIGEST --reason REASON --confirm-quiescent --root DIRECTORY --json
```

Brackets mark optional arguments. Choose one value from each list separated by a pipe. Recovery finish also requires the recorded `--project-id ID` and accepts the recorded `--branch BRANCH` when known. Apply takes the proposal on noninteractive stdin.

1. Review `data.preparation` for the baseline, records, semantic graph, original hashes, current inventory and analysis, comparison, coverage and impact. Preparation describes an observation with no retained lease. Review added, modified, deleted and unresolved files and dependent claims. Require path-specific Core proof for deletions. Scope or branch mismatch requires rereview and a reason before accepting prior claims.
2. Supply the complete `records` array and `semanticGraph`, including unchanged records and semantic edges. Include `reviews`, `recordRemovals`, `requirementChanges` and `rereviewReason` when required. For each deletion or move of a record provide `{id,path,beforeHash,reason}` using the original path and raw file SHA-256 from `originals`. Requirements cannot be deleted. Preserve the ID on moves and use permitted lifecycle changes. Supply `{id,decisions,draft?}` using the real predecessor for existing requirements and the reviewed draft for newly approved requirements. Use Core requirement fingerprints for lifecycle decisions. Keep prior decisions and review evidence independently of lifecycle. Preserve unresolved observations.
3. Preview the exact proposal and status. Prefer `pending` for partial or uncertain review. `synced` requires Core eligibility and explicit developer approval of that status and does not establish semantic completeness. Present the candidate and receipt under the shared contract. Obtain explicit developer approval of the exact proposal, scope, status and `approvalFingerprint`. Apply the same bytes with the same options and developer reason after fresh CLI revalidation. A changed status requires a new preview and approval.
4. Report actual `baselineAccepted`, `synced`, `outcome` and remaining gaps. Rebuild the derived index only on explicit request.

Legacy is the default. Use `--resource-profile standard` or `--resource-profile large` with an explicit root when the developer selects that profile. Keep the same profile through Prepare, Preview and Apply. For a large Prepare or Preview, use `--report-file` to write the complete report to a new absolute path in a trusted directory outside the project. Verify the byte count and SHA-256, review the entire report, and use its exact fingerprint for developer approval. An interrupted journal must be inspected and recovered with a binary that recognizes its recorded contract.

## Developer-requested recovery

Use the read-only inspection for the actual recorded mode. Establish the mode with authorized context and avoid guessing from an error message. Report available actions and blockers. Execute only an explicitly approved permitted action, with the fresh inspection's `approvalFingerprint` and the developer's reason. Pass `--confirm-quiescent` only when the developer has confirmed quiescence. Leave locks, backups and journals to Core. If Core cannot establish safe action, preserve blockers for offline operator review. Report the recorded recovery outcome and treat freshness as a separate observation.

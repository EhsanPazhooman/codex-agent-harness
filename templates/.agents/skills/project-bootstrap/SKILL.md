---
name: project-bootstrap
description: Use for first recognition of a configured project with no accepted baseline. Use sync for an existing baseline and refer installation or repair to separate review.
---

# Project bootstrap

Read the selected project's root `AGENTS.md` and `.harness/semantic-contract.md`. Follow their scope, preflight, evidence and approval rules. Use the explicit root, logical project ID and selected analyzer config. Omit an unknown branch. Check exit status and the full `ok`, `data`, `warnings`, `errors` envelope on every CLI call. Stop at reported blockers or missing prerequisites. Source stays read-only.

Confirm configured scope, selected features and a genuinely absent baseline after preflight. Review the inventory, current file hashes, analyzer gaps and structural graph from preparation. Inspect authorized source to substantiate semantic claims. Review unsupported languages only as actual source inspection permits. C# coverage requires its own review evidence. Preserve exclusions, unresolved observations and unknown denominators.

```text
codexagentharness bootstrap prepare --project-id ID [--branch BRANCH] [--config-path PATH] --root DIRECTORY --json
codexagentharness bootstrap apply --preview --project-id ID [--branch BRANCH] [--config-path PATH] --root DIRECTORY --json
codexagentharness bootstrap apply --fingerprint DIGEST --reason REASON --project-id ID [--branch BRANCH] [--config-path PATH] --root DIRECTORY --json
codexagentharness validate --root DIRECTORY --json
codexagentharness graph validate --root DIRECTORY --json
codexagentharness coverage --project-id ID [--branch BRANCH] --root DIRECTORY --json
```

Brackets mark optional arguments. Substitute actual values and pass proposal bytes on noninteractive stdin for both Apply commands.

`harness.yaml` is the project configuration at the selected root, loaded by Core. Keep it out of `--config-path`. `--config-path` selects an explicitly authorized analyzer configuration using a canonical project-relative path ending in exactly `tsconfig.json` or `jsconfig.json`. Follow Core path policy, including the exclusion of `node_modules` components. Omit `--config-path` if no analyzer configuration is explicitly selected. Core still loads `harness.yaml`, and omission makes no claim about which TypeScript project configuration applies. Avoid inferring an analyzer config or searching outside scope to supply one. Keep the same selection or omission through preparation, preview and approved Apply, and leave an unknown branch omitted.

- Build a complete candidate with `records` as `{path,record}` entries. JSON is the wire format. Each `path` is the exact managed destination, relative to the selected project root, with canonical forward slashes and a lowercase `.yaml` extension. Use `project-knowledge/global.yaml` for the one project record and, for example, `project-knowledge/features/work.yaml` for a feature. Follow the fixed directories and path restrictions in the Knowledge destinations section of `AGENTS.md`. The paths `project.json` and `features/work.json` are invalid. Leave all managed writes to Core.
- Use `semanticGraph` as `{schema_version:1,edges:[...]}`. Include independently supported semantic edges. Leave structural and derived documents to Core.
- Supply `reviews` as `{path,hash,review_levels,reason}` entries for actually reviewed, current hashed source members. Justify each `structural`, `dependency`, `semantic` or `traceability` level independently. Use explicit empty arrays when appropriate.
- Supply `requirementApprovals` as `{draft,decisions}` entries only for requirements with an actual explicitly approved draft predecessor and one matching lifecycle approval decision. Keep the approved title, description and acceptance criteria identical to the reviewed draft. Route decision construction through the requirements workflow. Initial requirements may be draft or properly approved. Partial candidates can be valid. Surface open work and preserve unknown denominators.

If the user or a smoke restriction forbids preview, stop with an explicitly unvalidated proposal. A digest of JSON identifies the proposal bytes. Only Core preview returns its validation and CLI `approvalFingerprint`, and approval comes from the developer.

When preview is allowed, run it on the complete candidate. Report projected and current coverage, evidence receipts, counts and pending items along with the exact proposal and preview receipt. Core refuses existing nonempty Knowledge or managed conflicts. Preserve existing data and route to sync, recovery or installer review as appropriate.

Legacy is the default. Use `--resource-profile standard` or `--resource-profile large` with an explicit root when the developer selects that profile. For a large Prepare or Preview, use `--report-file` with a new absolute path in a trusted directory outside the project. Verify the file's byte count and SHA-256, then review the complete file. Obtain approval for the fingerprint inside that complete Preview. Keep the selected profile on Apply. Use a binary that recognizes the recorded contract for any interrupted recovery.

Stop for explicit developer approval of the exact proposal, scope and `approvalFingerprint`. Use the same proposal bytes and options with the developer's reason and the reviewed fingerprint. Apply freshly revalidates after preview releases its lease. Report the actual result. A successfully accepted initial baseline remains `synced:false`. Separate read-only validation and coverage checks may record further observations; they grant no approval.

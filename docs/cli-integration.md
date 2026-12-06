# CLI foundation

> **Current release scope.** `init` installs Core and five instruction-only Skills. `init --native --preview` is a diagnostic that reports a blocked plan and `NATIVE_BINDING_UNVERIFIED`. Native execution refuses. Automatic lifecycle Hooks and Native Rules integration are planned for v0.2.0. See [ADR-001](decisions/ADR-001-core-first-v0.1.0.md).

`codexagentharness` is the package executable backed by `dist/cli.js`. Run it with no arguments to see help. Use `-h` or `--help` for help and `-v` or `--version` for the package version. Help and version work outside a project and require no project or schema initialization.

```text
codexagentharness [--json]
codexagentharness (-h | --help) [--json]
codexagentharness (-v | --version) [--json]
codexagentharness status [--root DIRECTORY] [--json]
codexagentharness doctor [--root DIRECTORY] [--json]
```

Use at most one `--json`, before or after a command or help/version flag. For project commands it may also appear before the consecutive `--root DIRECTORY` pair. A relative directory is resolved from the current directory. For a directory name that starts with a hyphen, use a relative path such as `./-project`. The inclusive limits are four argument tokens, 4,096 UTF-16 code units and 4,096 UTF-8 bytes per token, and 4,114 UTF-8 bytes summed over all tokens. Empty tokens, NUL and malformed Unicode are rejected. An exact `--json` token selects JSON output even when validation fails.

JSON writes one newline-terminated object to stdout and leaves stderr empty. The object has four fields, `ok`, `data`, `warnings` and `errors`. Success exits 0 and has an empty `errors` array. Failure exits 1 with null `data` and at least one error. Human output uses stdout for a successful result and stderr for diagnostics. Diagnostics expose stable codes and safe messages.

## Status

Without `--root`, Core searches upward to the nearest `harness.yaml` boundary. An explicit root selects that directory alone. Status uses the Core sync inspector and reports a clear, readable result with the validated historical record or null. A null record only describes the absence of recorded sync state. A recorded `synced` status describes transaction history and does not establish current source freshness. Lock and recovery blockers return errors with the inspector's codes. Status reads sync metadata and leaves project configuration contents, Knowledge and sources alone.

## Initial doctor

Doctor checks the installed Node.js runtime against the release's Node 24 engine range and initializes the shipped schema registry. It resolves the project root, checks the sync read gate, loads and validates `harness.yaml` through Core, and checks the read gate again before returning success. An explicit root permits status without a configuration file, while doctor requires that file.

The two gate checks and configuration read are a local observation. They provide no atomic multi-file read lease. A concurrent writer can change the project between observations or after doctor returns. Success reports only the five checks performed. Warnings cover deferred checks, source freshness and absent recorded sync state when applicable. Doctor defers Codex compatibility, installed manifest and ownership, the installed semantic contract, and analyzer readiness. Both commands are read-only and use no network, model, source scan, or target executable.

## Read-only model and source commands

```text
codexagentharness validate [--root DIRECTORY] [--json]
codexagentharness graph validate [--root DIRECTORY] [--json]
codexagentharness coverage [--root DIRECTORY] [--project-id ID] [--branch BRANCH] [--json]
codexagentharness context TARGET [--root DIRECTORY] [--project-id ID] [--branch BRANCH] [--config-path PATH] [--json]
codexagentharness impact TARGET [--root DIRECTORY] [--project-id ID] [--branch BRANCH] [--config-path PATH] [--json]
```

Select a query target by exact canonical identity, `--path PATH`, `--symbol NAME [--in-file PATH]`, or `--keyword TEXT`. Put options after the target and keep each flag with its value. A single `--json` may appear at any boundary outside those pairs and the two-word command. B accepts up to 16 tokens, 4096 UTF-16 units and UTF-8 bytes per token, and 24832 total UTF-8 bytes. The compact response including its final newline has a 4 MiB limit. Oversized responses fail as a whole.

Both validation commands verify current configuration and the complete persisted inventory, snapshot, coverage, Knowledge, graph references, graph origins and database model integrity. Counts describe the stored model. Source freshness requires a separate observation. Core may report a single recovery diagnostic for several stored integrity failures.

Coverage scans the current configured scope. Its six metrics retain their observed denominators, including unknown denominators. Comparison uses the accepted snapshot and a separate Core observation with absence checks. An absent baseline requires an explicit project ID. Otherwise the snapshot supplies the default logical project ID. An omitted branch is unknown. Explicit IDs and branches are caller declarations. Incompatible contexts or scopes require rereview.

Context and impact use fresh analyzer observations with the stored Knowledge and semantic graph. Pass a project-relative tsconfig.json or jsconfig.json explicitly to request analyzer configuration. Query limits follow harness.yaml up to depth 64 and 1000 nodes. Query results preserve lifecycle, evidence status, resolution, limitations and the independent completeness fields supplied by Core. Impact candidates require review.

Each command checks the sync gate around its observations. The guarded collector retains root and managed identities, bounds raw images at 24 MiB and applies the Knowledge limits. It verifies the observed files and configuration before returning. Sequential reads and source scans have no atomic multi-file lease. A concurrent change restored between checks may escape observation. Source traversal and analyzer budgets follow the existing Core implementations.

## Transaction commands

```text
index [--root DIRECTORY] [--json]
bootstrap prepare --project-id ID [--branch BRANCH] [--config-path PATH] [--root DIRECTORY] [--json]
bootstrap apply --preview --project-id ID [--branch BRANCH] [--config-path PATH] [--root DIRECTORY] [--json]
bootstrap apply --fingerprint SHA256 --reason REASON --project-id ID [--branch BRANCH] [--config-path PATH] [--root DIRECTORY] [--json]
sync prepare --project-id ID [--branch BRANCH] [--config-path PATH] [--root DIRECTORY] [--json]
sync apply --preview --status pending|synced --project-id ID [--branch BRANCH] [--config-path PATH] [--root DIRECTORY] [--json]
sync apply --fingerprint SHA256 --reason REASON --status pending|synced --project-id ID [--branch BRANCH] [--config-path PATH] [--root DIRECTORY] [--json]
sync recover --mode bootstrap|incremental [--root DIRECTORY] [--json]
sync recover --mode bootstrap|incremental --action rollback|finish|cleanup --fingerprint SHA256 --reason REASON --confirm-quiescent [--root DIRECTORY] [--json]
```

Recovery finish also requires `--project-id ID` and accepts `--branch BRANCH`. Without a branch, the declared branch is null. Put options after the command or subcommand. One `--json` may appear at an argument boundary outside value pairs and the command/subcommand boundary. Limits are 32 tokens, 4096 UTF-8 bytes per token, 48 KiB total, and 4096 UTF-8 bytes per nonblank approval reason. Digests are `sha256:` followed by 64 lowercase hexadecimal digits.

Apply takes one proposal JSON value on noninteractive stdin. Bootstrap expects `records`, `semanticGraph`, `reviews` and `requirementApprovals`. Sync expects `records`, `semanticGraph`, `reviews`, `recordRemovals`, `requirementChanges`, and optionally `rereviewReason`. Record entries contain `path` and `record`. Graph documents contain `schema_version: 1` and `edges`. Empty review and approval arrays are explicit decisions. See the executable fixtures in [the C tests](../tests/ip13-c.test.cjs) for full DTOs with real field names.

```sh
codexagentharness bootstrap prepare --project-id example --branch main --json
codexagentharness bootstrap apply --preview --project-id example --branch main --json < proposal.json
codexagentharness bootstrap apply --fingerprint "$reviewed_digest" --reason "$developer_reason" --project-id example --branch main --json < proposal.json
codexagentharness sync prepare --project-id example --branch main --json
codexagentharness sync apply --preview --status pending --project-id example --branch main --json < update.json
codexagentharness sync recover --mode incremental --json
codexagentharness index --json
```

On Windows PowerShell, use byte-preserving redirection via `cmd /d /c 'codexagentharness bootstrap apply --preview --project-id example --branch main --json < proposal.json'`. Replay the exact bytes for execution. Text pipelines can change encoding or line endings.

The stdin limit is 32 MiB of raw UTF-8 including escapes and whitespace. The Lexical admission checks duplicate keys, 67 levels and 250,000 value and key visits. Core still applies its 24 MiB logical proposal bound and nested persistence limits. The compact C response including its final newline has a 17 MiB ceiling. A candidate preview must fit that ceiling before execution can proceed.

Preparation and candidate preview are transient. Incremental previews acquire and then cancel their genuine Core lease. Review happens with no held lease. The receipt includes `schema_version`, `mode`, `requestedStatus`, `approvalRequired`, `baselineAccepted`, `synced`, `lockHeld`, `proposalSha256`, `coreFingerprint`, `approvalFingerprint` and the complete detached `candidate`. The Core fingerprint binds exact candidate facts. The CLI fingerprint separately binds those facts to the root and its exact identity, declared context, config selection, requested status and raw proposal bytes. Execution rebuilds the genuine candidate and compares the reviewed digest before authorization. The digest confirms matching observations, while the caller remains responsible for obtaining actual developer approval. Unknown or changed observations require review again.

Recovery first inspects only the selected mode. Execute one action from the fresh inspection using its reviewed CLI fingerprint, a reason and explicit confirmation of quiescence. Finish also needs the recorded project context. A blocked inspection requires offline review. Core owns all recovery mutations. On an uncertain apply or recovery result, inspect recorded state before retrying.

An interrupt during stdin or before Core execution stops the CLI at a cooperative boundary and releases an acquired incremental preview lease when Core can safely release it. Once Core apply, recovery, or index publication is underway, that operation runs to its own safe outcome. Uncatchable process death can leave a blocking lock or incomplete state.

## Requirement fingerprint

```text
codexagentharness requirement fingerprint [--json]
codexagentharness --json requirement fingerprint
```

Provide one complete Requirement JSON object on noninteractive stdin, for example by redirecting a local UTF-8 JSON file into the command. The only optional argument is one `--json`, before `requirement` or after `fingerprint`. Extra arguments are refused before reading stdin. The helper uses the same strict stdin reader and its 32 MiB, 67 level and 250,000 visit limits. Core enforces the Requirement contract and existing canonical YAML persistence limits.

JSON success has `data: { "fingerprint": "sha256:..." }` and empty warnings and errors. Human success prints only the digest. A refusal uses the standard exit status and sanitized diagnostics. The helper reads no target project files, performs no writes and needs no project context. Compute the digest separately for each complete predecessor and proposed requirement. Use those values in a developer-approved lifecycle decision for Core to validate at whole-proposal preview. The digest covers the complete record, including status and evidence. Transition validation and transaction approval are separate steps. Apply uses the preview receipt's CLI `approvalFingerprint`.


## Core init and preview

`codexagentharness init --root DIRECTORY [--config-stdin] [--preview | --review-fingerprint SHA256 --reason REASON] [--json]`

Use an existing canonical absolute directory. With --config-stdin, supply exactly one developer-authored JSON Harness config object on noninteractive stdin. The wire limit is 1 MiB. Config is required to create harness.yaml; existing valid config is preserved byte-for-byte.

POSIX preview example

```sh
codexagentharness init --root "/work/my project" --config-stdin --preview --json < harness-config.json
```

Windows CMD preview example

```cmd
codexagentharness init --root "C:\work\my project" --config-stdin --preview --json < harness-config.json
```

Preview acquires no lease and reports eligibility or blockers through a successful observation envelope when the plan can be inspected. For initial creation with existing instructions or ignore rules, replay the configuration input if used, remove --preview and supply the exact preview digest via --review-fingerprint with an explicit bounded single-line --reason. Review acknowledges preservation of existing bytes. For an eligible fresh project, remove --preview to execute. A healthy current manifest with no additions yields a no-write `unchanged` result. Refused execution uses the four-field CLI error envelope and a nonzero exit. Uncertain outcomes require manual inspection before retrying. Native assets remain deferred.


## Installation Doctor and Native preview

Use `codexagentharness doctor --root DIRECTORY --installation --json` with an existing canonical absolute directory. A successful read-only assessment, including a clean uninstalled root or valid shared drift, exits 0. Integrity, path, config and Sync failures exit 1 with diagnostics and null data. Ordinary doctor retains its existing contract.

Use `codexagentharness init --root DIRECTORY --native --preview --json` to see the static Native assessment. It exits 0 when a bounded diagnostic preview is available and reports execution blocked. Native opt-in execution exits 1 with NATIVE_BINDING_UNVERIFIED even with syntactically valid review arguments. The Native option rejects config stdin. Default init remains Core-only.


## 2026-12-04 - IP-16 Core Installer checkpoint scope

Default `init --root DIRECTORY [--json]` is Core-only. Use an existing canonical absolute root. For first-install preview with developer-authored JSON on stdin, use `codexagentharness init --root DIRECTORY --config-stdin --preview --json`. If the preview requires acknowledgement of existing shared files, pass its exact digest via `--review-fingerprint SHA256` with `--reason REASON` on execution and repeat the config input where needed. Existing bytes are preserved. A healthy repeat init returns `unchanged` without writes or a lease.

`codexagentharness doctor --root DIRECTORY --installation --json` is read-only and can report healthy Core even while Native remains unverified. Ordinary Doctor is unchanged. The installation mode assesses config, state and installation integrity without launching a Native host. Its outcome does not establish analyzer readiness, source freshness, full installation or Native activation.

`codexagentharness init --root DIRECTORY --native --preview --json` reports a blocked execution, null review fingerprint and `NATIVE_BINDING_UNVERIFIED`. This diagnostic observation carries no execution authority. Actual Native opt-in refuses before acquiring a lease, even with a syntactically valid review. Conflicts, partial claims and Native config coexistence limits remain enforced. IP-18 owns the remaining Native implementation and verification as a complete v0.1.0 release gate.


## IP-17-C update, migrate, and installation Doctor

Select the exact existing project directory with an absolute `--root`. The package must have been obtained separately from a trusted source. The update command assesses or changes project Core resources using that package. Preview first, then supply the exact review fingerprint and a bounded reason when a transition is available. Plain update delegates to the Core no-op/refusal path. Release 0.1.0 has zero forward production release edges.

```text
codexagentharness update --root DIRECTORY [--preview | --review-fingerprint SHA256 --reason REASON] [--json]
codexagentharness update recover --root DIRECTORY [--action rollback|finish --review-fingerprint SHA256 --reason REASON --confirm-quiescent] [--json]
codexagentharness migrate --root DIRECTORY [--preview | --review-fingerprint SHA256 --reason REASON] [--json]
```

On POSIX, preview the update and use the exact available review fingerprint.

```sh
codexagentharness update --root "/path/to/project" --preview --json
codexagentharness update --root "/path/to/project" --review-fingerprint "$EXACT_PREVIEW_FINGERPRINT" --reason "Reviewed Core changes" --json
```

On CMD, inspect Core recovery and select an available action.

```bat
codexagentharness update recover --root "C:\path\to\project" --json
codexagentharness update recover --root "C:\path\to\project" --action rollback --review-fingerprint "%EXACT_RECOVERY_FINGERPRINT%" --reason "Reviewed recovery evidence" --confirm-quiescent --json
```

The reviewed examples require an actual fingerprint from a report with that available action. Recovery inspection does not resolve a lock. Core recovery recognizes only Core plans. A data-migration stage needs manual review in this release. The migrate command reports declared profiles and known contract routes. An unchanged result means no migration is declared. A reviewed migrate invocation is inapplicable in 0.1.0. No production migration recovery command is available.

JSON emits one bounded result with `ok`, `data`, `warnings`, and `errors`. A successfully generated preview or recovery inspection can describe a refusal or blocked stage with `ok:true`. Invalid arguments and execution refusal return `ok:false`, null data, diagnostic codes, and exit 1.

Installation-aware Doctor adds declared release/profile compatibility and migration availability to the existing Core and Native report. Ordinary Doctor retains its previous behavior. Version and resource readiness leave Knowledge validity, baseline acceptance, source freshness and Native activation unverified.

## IP-17 checkpoint notes

The additive `update`, `update recover`, `migrate`, and installation-aware Doctor commands assess installed project resources using the already trusted package. They do not download or install a package. Production 0.1.0 has no forward resource-upgrade edges and no migration steps. Preview and recovery inspection may successfully report an explicit refused or blocked state; execution refusal returns the existing failure envelope with null data, diagnostic codes, and exit 1. A healthy no-op takes no lease and writes nothing. A reviewed fingerprint cannot enable an unsupported path.

Migration assessment reports declared release and data profiles, not observed dataset validity. The no-op does not approve Knowledge, a baseline, source freshness, analyzer readiness, or Native activation. Core recovery only accepts the Core journal; a data-migration journal requires manual review in this release. Existing CLI and Doctor behavior and Native refusal gates remain in force.

The integrated checkpoint remains pending full verification and independent architect review. Exact-commit three-platform CI is still required after developer-owned Git operations. No new CLI contract is accepted by this note.

# Codex Agent Harness

Codex Agent Harness v0.2.0 provides a deterministic local CLI for maintaining persistent YAML Knowledge, semantic and structural graphs, and Requirement and evidence records. It includes bounded Context and Impact analysis, reviewed transactional Bootstrap and Sync, and the Core installer. CLI operations run locally without model calls.

## Install the release candidate

Use Node.js 24.x (`>=24 <25`) and npm. From an npm project, install the supplied archive and check the local CLI.

```text
npm install /absolute/path/to/codexagentharness-0.2.0.tgz
npm exec -- codexagentharness --version
npm exec -- codexagentharness --help
```

The package is private. The archive is distributed for review. Registry publication requires developer approval.

## Initialize and inspect a project

Choose an existing project directory and use its canonical absolute path for `--root`. For a project without `harness.yaml`, create a `harness-config.json` input file and set `source.include` to the intended project scope.

```json
{"schema_version":1,"source":{"include":["src/**"]}}
```

These commands use POSIX shell redirection, which also works in Windows Command Prompt with a Windows absolute project path. In PowerShell, pipe the JSON using `Get-Content -Raw harness-config.json` in place of `< harness-config.json`.

```text
npm exec -- codexagentharness init --root "/work/example" --config-stdin --preview --json < harness-config.json
npm exec -- codexagentharness init --root "/work/example" --config-stdin --json < harness-config.json
npm exec -- codexagentharness doctor --root "/work/example" --installation --json
npm exec -- codexagentharness status --root "/work/example" --json
```

If the project already has a valid `harness.yaml`, omit `--config-stdin` and the input file. When the preview requires acknowledgement of existing project instructions or ignore rules, review the plan and pass its `--review-fingerprint` with a `--reason` on execution. Init preserves existing shared files. Repeating init on a healthy installation is a no-op.

Core init installs the semantic contract and five instruction-only Skills under `.agents/skills/`: `project-bootstrap`, `project-sync`, `project-requirements`, `project-develop`, and `project-review`. Use `--help` for CLI syntax and `--json` for one structured result. The repository guides cover [CLI commands](https://github.com/EhsanPazhooman/codex-agent-harness/blob/main/docs/cli-integration.md), [installation and ownership](https://github.com/EhsanPazhooman/codex-agent-harness/blob/main/docs/installer.md), and [using the Skills](https://github.com/EhsanPazhooman/codex-agent-harness/blob/main/docs/codex-skills.md).

## Resource profiles and compatibility

- Legacy is the default. Select Standard or Large explicitly with `--root` and `--resource-profile standard` or `--resource-profile large`. [Resource profile and recovery contract](docs/resource-profiles.md)
- The Core release uses Manifest v1 and six v1 data contracts. The 0.2.0 CLI supports reviewing and applying a forward Core resource update from 0.1.0. Installation Doctor checks installed resources and declared compatibility. Dataset validity, baseline approval and source freshness require their own checks. [Upgrade and migration guide](https://github.com/EhsanPazhooman/codex-agent-harness/blob/main/docs/upgrade-migrations.md)
- Structural analysis covers supported JavaScript, TypeScript and Vue SFC structure with partial coverage. C# is agent-assisted. Context and Impact reports are bounded by the observed inputs and coverage. [Structural analyzers](https://github.com/EhsanPazhooman/codex-agent-harness/blob/main/docs/structural-analyzers.md)
- Native launcher binding, Hooks and Rules remain deferred. Native execution refuses with `NATIVE_BINDING_UNVERIFIED`. [Core-first release decision](https://github.com/EhsanPazhooman/codex-agent-harness/blob/main/docs/decisions/ADR-001-core-first-v0.1.0.md)

## Development

The source checkout uses Node.js 24.x and npm. Windows, Ubuntu and macOS CI run the complete suite, including C1 application fixtures that require the .NET 10 SDK. Set `IP18_C1_DOTNET` to the absolute path of the selected executable if it differs from the fixture default. [Fixture requirements](https://github.com/EhsanPazhooman/codex-agent-harness/blob/main/docs/ip18-c1-validation.md)

```text
npm ci
npm run typecheck
npm test
node dist/cli.js --help
node dist/cli.js --version
```


## Documentation

### Comprehensive Framework Guide

The comprehensive framework guide provides an in-depth understanding of Codex Agent Harness, including its design philosophy, architecture, knowledge model, Core mechanisms, and controlled software development workflows.

- [Comprehensive Framework Guide v0.1.0 (Persian)](docs/guides/fa/Codex-Agent-Harness-v0.1.0-Guide-fa.md)

### Practical Case Study — Cart Demo

Cart Demo is a tested sample project demonstrating the practical application of the framework throughout a software development lifecycle, from initial project understanding to requirement approval, implementation, verification, and knowledge synchronization.

The case study demonstrates:

- Project initialization and Knowledge Bootstrap.
- Semantic and structural graphs.
- Requirement Lifecycle management.
- Context and Impact analysis.
- Evidence-based verification.
- Reviewed transactional Knowledge synchronization.

[Download the Cart Demo sample project (.zip)](docs/guides/fa/cart-demo.zip)

For developers, contributors, and technical stakeholders seeking to understand the framework, reading the comprehensive guide alongside the sample project is recommended.

> **Version note:** The comprehensive guide and Cart Demo case study are based on v0.1.0. They illustrate the foundational architecture and development methodology of the framework but do not cover all changes introduced in the v0.2.0 release candidate.

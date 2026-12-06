# Codex Agent Harness

Codex Agent Harness is a local framework for maintaining project Knowledge and using it to guide software development. Its deterministic Core runs through the `codexagentharness` CLI and does not invoke models.

## v0.1.0 scope

- Persistent YAML Knowledge, semantic and structural graphs, and bounded Context and Impact analysis.
- Requirement lifecycle and evidence management, with reviewed transactional Bootstrap and Sync.
- Core installation, ownership and recovery safeguards, and upgrade and migration infrastructure. Version 0.1.0 has no registered forward production transitions.
- Five instruction-only Codex Skills for Bootstrap, Sync, Requirements, Develop and Review.

Core initialization installs the Skills with the Core resources. Automatic Native lifecycle Hooks and Native Rules integration are deferred to the planned v0.2.0 roadmap. Native installation is blocked with `NATIVE_BINDING_UNVERIFIED`. See [ADR-001](docs/decisions/ADR-001-core-first-v0.1.0.md).

## Development

Use Node.js 24.x (`>=24 <25`) and npm. The Windows, Ubuntu and macOS CI matrix runs the complete test suite. The C# application fixtures also require a .NET 10 SDK. Set `IP18_C1_DOTNET` to the absolute path of the selected executable if it differs from the fixture default. See the [fixture requirements](docs/ip18-c1-validation.md).

```text
npm ci
npm run typecheck
npm test
node dist/cli.js --help
node dist/cli.js --version
```

`npm test` builds the CommonJS CLI into `dist` before running the Node test suite. The CLI accepts `-h` and `-v`, and shows help with no arguments. `--json` produces one result envelope on stdout. Invalid invocations exit 1. See the [CLI guide](docs/cli-integration.md), [Core installer](docs/installer.md), [Skills guide](docs/codex-skills.md), and [upgrade and migration guide](docs/upgrade-migrations.md).

## Release status

The repository package is private. The Core-first candidate is pending exact-commit cross-platform CI, package and clean tarball installation checks, independent review, and developer approval. See the [implementation plan](docs/IMPLEMENTATION-PLAN.md) and [IP-19 packaging prompt](docs/prompts/IP-19.md).

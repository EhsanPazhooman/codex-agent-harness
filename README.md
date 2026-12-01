# Codex Agent Harness

Codex Agent Harness is intended to be a lightweight local framework supporting software development with Native Codex. It is not an AI runtime, an independent coding agent, a web application, a cloud service, or a replacement for Native Codex. Its deterministic core will not invoke AI models directly.

This repository implements IP-01 and IP-02 infrastructure, IP-03 data contracts, and the IP-04-A source Inventory stage. IP-04 remains incomplete: Snapshot, comparison, and Coverage are future stages. IP-04-A-R02 also checks root integrity on exceptional paths; independent corrective re-review and cross-platform verification are pending. See `docs/source-awareness.md` for the Inventory APIs and limitations. IP-03 corrective work is pending independent re-review. Complete graph contract validation enforces lexical endpoint kinds; persistence readiness is a separate check. See `docs/IP-02-partial.md`, `docs/semantic-contract.md`, and `docs/data-contracts.md`. Knowledge management, analysis, synchronization, installation, and other future capabilities are not implemented. The package is private and is not published by this work.

## Development

Use Node.js 24 LTS and npm on Windows, Linux, or macOS. The supported policy is Node 24.x (`>=24 <25`); CI uses the same major. Actual cross-platform support depends on successful runs on each platform.

```text
npm ci
npm run build
npm run typecheck
npm test
node dist/cli.js --help
node dist/cli.js --version
node dist/cli.js --version --json
```

The CLI also accepts `-h` and `-v`. No arguments show help. `--json` emits exactly one JSON envelope on stdout, including on failure. Unsupported commands and invalid combinations fail with exit code 1; success exits 0. Plain-text errors go to stderr. The `bin` mapping provides `codexagentharness` when installed as an npm package.

## Design and toolchain decisions

The intended modular monolith dependency direction is CLI/application orchestration → domain core → shared types and infrastructure. Shared contracts are independent of orchestration and filesystem access. Native Codex remains responsible for semantic analysis; no model integration is included.

Node 24 is an LTS line. TypeScript uses strict checking, Node16 module resolution and CommonJS output for straightforward Node CLI execution; ES2022 syntax is supported by the baseline. Build output is isolated in `dist`. The Node built-in test runner exercises the compiled program without a third-party testing framework. TypeScript and Node type definitions are development dependencies; `yaml` and `ajv` are runtime dependencies. The lockfile pins the dependency tree for `npm ci`. Tests build first so they cannot accidentally exercise stale output.

```text
src/                 CLI and independent shared contracts
tests/               compiled CLI integration tests
schemas/             configuration contract
templates/           reserved for future work
docs/                reserved for future work
examples/            reserved for future work
.github/workflows/   CI configuration
```

CI is configured for Windows, Linux, and macOS; configuration alone is not execution evidence. License selection remains an owner decision before release.

IP-09-A structural analysis is in progress and is not yet review-ready; see `docs/structural-analyzers.md`.

# Codex Agent Harness

IP-06 adds a read-only Knowledge repository and conditional requirement change validation. It is independently approved for checkpoint preparation, pending exact-checkpoint cross-platform Node 24 CI and developer acceptance; see `docs/knowledge-lifecycle.md` for APIs and constraints.

Codex Agent Harness is intended to be a lightweight local framework supporting software development with Native Codex. It is not an AI runtime, an independent coding agent, a web application, a cloud service, or a replacement for Native Codex. Its deterministic core will not invoke AI models directly.

This repository implements IP-01 and IP-02 infrastructure, IP-03 data contracts, accepted IP-04 source inventory, comparison and coverage, accepted IP-05 evidence freshness and verification, and independently reviewed IP-06 Knowledge loading, indexing and lifecycle candidate validation. See `docs/evidence-verification.md` and `docs/source-awareness.md` for existing APIs, and `docs/DEVELOPMENT-STATE.md` for review status and technical debt. IP-03 corrective work remains pending independent re-review. Analysis, synchronization, installation, and other future capabilities are not implemented. The package is private and is not published by this work.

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

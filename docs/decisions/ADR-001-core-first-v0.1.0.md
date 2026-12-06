# ADR-001 — Core-first v0.1.0 release

**Status** Accepted by the developer on 2026-12-06. Release verification is pending.

The accepted baseline is `main` at `34dc611fa87b7837962b4d99544341f3b97cbb9e`. The accepted Windows regression used Node 24.16.0 and counted 997 tests, with 963 passes, 34 capability skips, and zero failures, cancellations or todos.

## Context

The IP-18-A investigation found no supported way on the verified Windows Codex CLI 0.172.0 host to bind and verify the actual shell, startup context and initial package-owned runtime and dispatcher before project hook interpretation. The investigation is accepted. Launcher implementation remains blocked. IP-18-C1 is closed and accepted with the three documented deferred S06 observations.

## Decision

v0.1.0 delivers the Harness Core and CLI, persistent Knowledge, semantic and structural graphs, Context and Impact analysis, Requirement lifecycle and evidence management, transactional Bootstrap and Sync, and the Core installer, upgrade and migration infrastructure. It includes five instruction-only Codex Skills for Bootstrap, Sync, Requirements, Develop and Review. Production 0.1.0 recognizes its current release and data contracts and has zero registered forward production upgrade or migration transitions.

The planned v0.2.0 roadmap includes IP-18-A Native launcher implementation, IP-18-B Native installer and binding, IP-18-C2 integrated Native verification, automatic Native lifecycle Hooks and Native Rules integration. Those items still require their own implementation, verification and acceptance. The v0.2.0 target is a roadmap decision.

The Technical Architecture Document v3.0 and historical specifications and acceptance evidence retain their original scope and wording. This ADR governs current release scope where earlier plans described Native activation as a v0.1.0 gate. IP-01 through IP-17 remain accepted within their reviewed scopes, including IP-15's fixture evidence.

## Consequences

- Default initialization installs Core resources and instruction-only Skills. Preserve `NATIVE_BINDING_UNVERIFIED`, blocked Native preview and execution, and all sandbox, trust, installer ownership and transaction approval controls. Keep the existing Native fixtures and tests for verification and future development.
- Preserve C1's previously accepted observations and deferred host-visible S06 negative controls for `project-sync`, `project-develop` and `project-review`. Analyzer coverage remains partial and Context/Impact verification remains bounded.
- The IP-18 Core Release Gate requires successful full-suite Node 24 CI on the exact candidate commit on Windows, Ubuntu and macOS, with existing capability skips recorded. Independent review and explicit developer acceptance are required for IP-18 closure.
- IP-19 owns the Core-first archive, clean installation checks, package and release integrity, and independent final review. Commit, push, tag and publication each remain subject to developer authorization.

See the [implementation plan](../IMPLEMENTATION-PLAN.md), [development state](../DEVELOPMENT-STATE.md) and [IP-19 prompt](../prompts/IP-19.md).

# IP-11-A — Bootstrap Preparation (read-only observation)

Codex Agent Harness v0.1.0 | Architecture v3.0, 29 November 2026

## Authorization and baseline

The developer has accepted IP-01 through IP-10 and authorized the next package. Implement only IP-11-A. The accepted main baseline is `ae25d4e517173b824e36f2fd9569da5f06e886a2` (605 tests; GitHub Actions run 127329878194; Node 24.22.3: Ubuntu 605 pass, Windows 583 pass/22 skip, macOS 597 pass/8 skip, zero failures). IP-10-CI-F01 is closed. Preserve the final Crypto guard and its regressions.

Check branch, HEAD, index and working tree before work. If the baseline differs or unrelated edits exist, report the discrepancy rather than resetting, stashing or overwriting anything. Read the actual current checkout: the architect's last full source archive predates the final two-file CI fix. Existing accepted contracts take precedence over this prompt if an inconsistency is discovered; report it.

References: Technical Architecture v3.0 §§9–12, especially §11 Bootstrap; `docs/IMPLEMENTATION-PLAN.md` IP-11/IP-12; `docs/source-awareness.md`, `docs/structural-analyzers.md`, `docs/data-contracts.md`, `docs/semantic-contract.md`. Architecture: Native Codex performs semantic review, deterministic TypeScript Core coordinates and validates; source and Semantic Graph remain separate; no model calls by Core.

## Package boundary

- A (this prompt): read-only root/configuration/scope capture, inventory, existing structural analyzer, candidate structural/dependency levels, gaps, and an owned preparation object for later candidate validation. No target-project write of any kind.
- B (later authorization): complete candidate Knowledge and Semantic Graph validation, evidence freshness, lifecycle/approval checks, database integrity, explicit review claims, bootstrap eligibility and staged-artifact contract. This includes proving absence of an accepted baseline where needed and handling pre-existing Knowledge conservatively. It must not accept a baseline or modify live Knowledge. B will be specified after A review.
- IP-12: persistent staging integration, exclusive lock, original-byte backups, apply/recover, source/managed-file conflict rechecks and baseline acceptance last. IP-13: CLI; IP-14: Skills; IP-16: installation/init.

A is not `init`, `sync prepare`, or a substitute for the eventual project-bootstrap Skill. A is an observation operation; an existing baseline or sync state is not read, declared absent, valid, or eligible for bootstrap by A. This explicit boundary allows useful preparation without inventing transaction state or filesystem absence policy.

## Public API and ownership

Add `src/bootstrap/` with an `index.ts` barrel and narrowly scoped implementation/types. Proposed public API (implement these semantics; explain any unavoidable type adjustment before changing contract):

```ts
export interface BootstrapOptions { configPath?: string }
export interface BootstrapPreparation {
  report(): BootstrapPreparationReport;
}
export function prepareBootstrap(
  root: ProjectRoot,
  projectContext: unknown,
  options?: unknown
): Promise<BootstrapPreparation>;
```

`ProjectRoot` and `ProjectContext` are the existing types/contracts, not alternative root or project identity schemes. The returned preparation is a frozen opaque owner, with private state (e.g. WeakMap) containing the captured canonical root/root identity, validated context, config raw SHA-256, canonical scope/inventory, and the genuine analyzer result. The public report is a detached JSON-compatible projection on every call; mutating it must not affect later reports or the privately retained analyzer authority. Do not retain caller-owned objects or expose live maps, arrays, handles, host paths or the analyzer's genuine owned result. An eventual internal B seam can consume only genuine preparation identities; do not design B's public API now or export a general-purpose mutable state accessor.

Validate small public DTOs before filesystem access, cloning, coercion or user property access. Reuse the accepted hardened `preflightContextInput` as appropriate, with exact own data descriptors and exact allowed keys for root and options. Reject proxies (including revoked ones), accessor inputs, own symbols, unexpected prototypes, malformed text, unrecognized options, non-string root/configPath, empty and overlong path inputs. Bound root and configPath to 4096 UTF-8 bytes (check code-unit length before UTF-8 conversion); path must be canonical for root and a portable relative `tsconfig.json` or `jsconfig.json` for configPath, using existing analyzer restrictions (including no node_modules). Do not invoke user getters or traps. Preserve valid null-prototype DTOs. Treat validated project context as caller-supplied logical identity; branch null and optional Git commit retain their existing meaning. Do not discover Git metadata, run Git, infer identity from a local path, or create a project record.

## Read-only preparation sequence

1. Capture/check root using `captureRoot` / `checkRoot` in `src/source/absence.ts` and existing path policy. Fail closed on root replacement or uncertainty.
2. Read `harness.yaml` through existing configuration-authorized `readBytes` and the existing UTF-8/YAML/config validators, or a narrow reuse of the existing config loader that binds the same exact bytes to their raw hash. Preserve missing/invalid/inaccessible/version distinctions as far as the existing safe reader supports them. Do not infer missing from a generic error. Obtain canonical effective scope and `sourceScopeFingerprint`; do not widen include/exclude settings or weaken mandatory exclusions.
3. Call `scanSourceInventory` with that captured root and scope. Require `validateSourceInventoryForPersistence` before handing it to the analyzer. Keep observed candidates, read statuses, exclusions, issues and discovery completeness exactly as returned by the existing policy; do not silently drop unreadable files, treat unknown totals as zero, or infer deletion.
4. Call `analyzeProjectStructure(root, inventory, options)` with the same root/inventory, passing only an explicitly provided valid configPath. Preserve analyzer limits, diagnostics, resolution profile and outcomes, file states, node observations, candidate levels and capability counts. No automatic config discovery, compiler execution, install, dynamic import of target modules, execution of tests, project scripts, or network access. C# is agent-needed; Vue and JS/TS retain accepted analyzer limitations. Never claim unsupported semantic analysis.
5. Validate structural graph by reusing the genuine `buildAnalyzedGraph(analysis, [], {schema_version:1,edges:[]})` path (or existing equivalent with no Knowledge records). Retain the genuine analysis privately for later B assembly; keep the structural graph document separate, with only `structural_analysis` origin and no fabricated evidence. Require persistence validation of the structural document through existing validators. No semantic edges or Knowledge are generated by A.
6. Recheck root and exact configuration bytes; repeat inventory through the existing scanner once before publishing, compare the full canonical inventory (scope, paths, hashes, statuses, issues, exclusions, completeness), not mtime or Git alone. If a change is observed, or the analyzer reports a changed source, fail with a sanitized stable preparation-change diagnostic and publish no usable preparation. Report stable partial discovery/unsupported/unreadable outcomes as gaps where existing contracts permit them, not as success of semantic review. This is a conservative observation consistency check, not a filesystem transaction, atomic snapshot, or proof against all concurrent/ABA modifications. IP-12 must recheck before applying. Do not add a new scanner or weaken existing limits to make the recheck pass.
7. Publish the detached report only after the above checks pass. Use existing canonical JSON/YAML persistence checks for the Inventory and Source Graph; enforce existing per-document and analyzer limits. A report is an in-memory DTO, not a new YAML persistence format; bound its added metadata, do not repeat whole documents unnecessarily or build unbounded diagnostic strings. If limits prevent a usable result, fail explicitly rather than truncate unknowns or return a half-valid owner. Document inherited scanner limits honestly (no new claim of a hard filesystem traversal, CPU or heap bound).

## Report contract

Use explicit typed fields with stable names documented in `docs/bootstrap-engine.md`. Required content:

- `schema_version: 1` for the in-memory report; `status: 'observed'`; `baselineAccepted: false`; `semanticReviewRequired: true`; `baselineState: 'not_checked'` (Bootstrap-specific state, **not** an extension of SourceCoverage/BaselineState).
- Captured validated `projectContext`, `configHash` (raw `sha256:` digest), canonical scope fingerprint and full inventory. Avoid duplicating the scope object when inventory already contains it.
- Existing detached structural analyzer projection (or a documented non-lossy split of it), including raw per-file candidate suggestions, structural observations, diagnostics, dependency outcomes and counts. Keep one structural graph edge collection in the public report, with the version-1 source Graph document; avoid duplicating edges simply to expose two shapes. Preserve full provenance; no raw source excerpts or import literal payloads beyond metadata already authorized by the accepted analyzer contract.
- An explicitly named **observation summary**, not `SourceCoverage`: observed eligible count, hashing numerator, denominator `inventory.complete ? inventory.files.length : null`, discovery completeness, candidate structural/dependency counts, and explicit unavailable/unsupported/gap status via the underlying inventory/analysis. Counts derive from the same observation; candidate levels are proposals only. No percentage for unknown or zero denominator. No semantic/traceability review levels or accepted-review numerators. Do not call `calculateSourceCoverage`/`calculateAnalyzedCoverage` with `null` because A has not established baseline absence. B will integrate real coverage only after checking baseline state; existing accepted coverage contracts must remain unchanged.
- No accepted SourceSnapshot, no claim of synced/complete semantic coverage, no actual approval, no `readyToApply` claim. No new persisted schema in A.

For candidates, retain the exact analyzer path/hash association and level restrictions. Confirm candidates refer to a hashed inventory member with the matching hash; reject an inconsistent internal projection rather than silently promoting it. Non-hashed paths and unresolved/unsupported/partial analysis remain visible through the existing facts and reasons. A hash, parsed AST, test recognition, or resolved import is not proof of behavior, test execution or developer approval.

## Failure and security boundaries

Use `InfrastructureError` and existing sanitized diagnostics; distinguish contract/version/limit/observation-change failure, and document any new stable code. No raw target contents, exception payloads, absolute root paths or secret values in returned errors. Do not mask failures as empty valid data. File reads must go through existing infrastructure, not raw user-supplied paths; no writes, mkdir, unlink, rename, temp staging, Git operations, child processes, network, dependency installation or code execution in target projects. Preserve source, configuration, `.harness`, `project-knowledge`, `.agents`, `.codex` and AGENTS.md bytes. Do not inspect live managed state as part of A; mandatory source exclusions remain effective. No global setting changes. Only trusted shipped schema assets may be read outside target project scope as required by existing validators. Existing scanner filesystem observations and platform limits apply; do not advertise an OS sandbox.

## Tests and verification

Add focused `tests/ip11-a.test.cjs` and helpers only if necessary. Test actual temporary projects through real filesystem and accepted analyzer APIs; no fake analyzer result as authority. Include:

- Mixed TS/JS/Vue/C#/SQL or other unsupported language fixture: exact inventory, source graph origins and valid declaration/import/test recognition only where supported, explicit unresolved/unsupported and per-hash candidate levels; no semantic/traceability or accepted baseline claims. Explicit valid config and no-config profile; distinguish missing/invalid config.
- Empty scope/population; inaccessible/unreadable or partial discovery where supported; oversized/non-hashed inputs; exclusions including secret patterns, `.git`, `.harness`, `project-knowledge`, dependencies; symlink/junction and case cases where supported. No false discovery denominator or reviewed count. Use platform-specific skip reasons only where necessary.
- Root/config/option contract rejection before I/O, getter/proxy/exotic attacks (including altered-prototype Crypto under current Node 24), positive plain/null-prototype controls, invalid context and configPath. Check zero getter/trap invocation with positive controls.
- Mutation of input after async entry and returned report after completion, repeat reports, deterministic same-observation output; no borrowed authority. Verify private genuine analysis is retained, no forged public report accepted as owner if internal seam exists.
- Exact-byte source/config change and root replacement between stages (deterministic narrow internal test seam if required; do not expose bypassable production dependency injection), no usable preparation on observed conflict. Stable partial observation stays partial; no invented completion.
- Existing managed files remain byte-identical; preparation with no managed directories creates none. Target source containing executable side effects is never executed. Ensure no target writes through monitored filesystem calls and before/after tree/hash check; no claim of absolute sandbox.
- Existing resource/persistence limit refusal, no truncation; deterministic diagnostics. SourceGraph validates independently with genuine observation/graph APIs. No new approval or baseline artifact.

Run `npm run typecheck`, `npm run build`, focused A tests and `npm test` on Node 24 (prefer 24.22.3, report actual runtime and npm). Report total, pass, skip, fail; retain all 605 baseline tests and explain new count and platform skips. Run `git diff --check` and report actual findings. No need for new full repository hash manifests, repeated independent full suites, or a review ZIP unless requested. Provide exact source/test diff or new files, brief rationale and test summaries. If unable to safely complete any requirement, state the blocker and do not claim approval.

## Allowed edits and handoff

New `src/bootstrap/` files, focused A tests, `docs/bootstrap-engine.md`, `docs/prompts/IP-11-A.md` (retain this supplied prompt without rewriting), and append-only concise status notes in `CHANGELOG.md`, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md`. Record accepted IP-10 final CI and explicit developer acceptance as historical facts; IP-11-A remains pending independent review. No retroactive alteration of old acceptance notes. Do not modify accepted production modules, tests, schemas, registry, CLI, package dependencies/lockfile, configuration or CI. If a necessary owner seam or genuine existing defect requires such a change, report the exact minimal proposal and await authorization before modifying it.

No staging, commit, push, amend, automatic approval, or IP-11-B/IP-12 work. Developer controls Git. Return a concise implementation report with changed paths, actual API, representative behavior, limitations and verification. Independent architect review and developer acceptance precede B.

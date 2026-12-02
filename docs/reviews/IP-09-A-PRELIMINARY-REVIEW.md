# IP-09-A — Preliminary Independent Implementation Audit

Disposition: CHANGES REQUESTED. IP-09-A remains incomplete; IP-08 remains accepted. No authorization for B–D or IP-10.

## Reviewed inputs and reproducibility

- Archive: `codex agent harness(20261201-215418).zip`
- SHA-256: `1b1f4026fed0e5d93715dba56bed40f09b698a075ffd6ee8032bfc112591d616`
- ZIP CRC check: no failed member.
- Archived `.git/HEAD` and `refs/heads/main` indicate `main` / `4a131677fab469e122f812a42ee1c37a1c790ca1`. This is archived metadata, not a live Git checkout or remote attestation.
- Design sources inspected: archive `docs/prompts/IP-09.md` §§3–8, 12–13, `docs/IP-09-A-COVERAGE-AUDIT.md`, `docs/structural-analyzers.md`, implementation, contracts and tests; original Technical Architecture v3.0 §9 (DOCX text).
- Compared raw file contents against available IP-08 R01 archive `codex agent harness(20261201-204110).zip`, excluding `.git`, `dist`, `node_modules`. All four reviewed IP-08 manifest hashes match. No prior test file changed; among existing production source files only `src/infrastructure/filesystem.ts` changed. New analyzer modules: `index.ts`, `typescript.ts`, `types.ts`; three new A test files. Package and lock changes are limited to promoting the existing TS 5.9.3 runtime dependency, exact pin and dev metadata. No deletions.
- Independent environment: Linux x86_64, uid 1000 (`oai`, non-root), Node 22.16.0, npm 10.9.2, bundled dependencies. Direct `node node_modules/typescript/lib/tsc.js -p tsconfig.json --noEmit` and build both exited 0. `node --test tests/*.test.cjs`: 343 passed, 0 failed, 0 skipped, 0 cancelled/todo, duration 23986.704187 ms. CLI version 0.1.0 and help exited 0. Codex reports Windows Node 24.16.0: 343 total, 318 passed, 25 skipped, and runtime-only install smoke passed. The independent audit did not reinstall dependencies, run Node 24 or perform an actual git diff check. Independent tests use a fresh extraction excluding `.git`; no source files in the original archive were modified.
- Independent supplemental probes are not part of the 343 repository tests.

## Verified additional coverage

Real empty `a.ts` hashed inventory, base inventory structure 54 charged nodes (shared structural accounting: each value plus object key). Set complete=false, use sorted `directory_failure` issues: 3312 entries with only `code` (3 nodes each) and 2 entries with `code` and `path:'x'` (5 each). Count 10000. Both `validateSourceInventoryForPersistence` and public analyzer succeed, one file, inventory_complete=false. For 10001, use 3314 code-only issues and 1 with path (54+9942+5). Public analyzer rejects ANALYZER_LIMIT. Issues are synthetic contract-valid metadata, not evidence that these failures actually occurred. Depth 64 is a helper boundary; fixed v1 inventory schema cannot express arbitrary nesting. Do not expand schema to manufacture fixtures.

Real Linux stale-observation probes on `src/a.ts`, after inventory scan: on-disk A.ts plus a.ts => case_collision, zero opens/reads; rename a.ts to A.ts => case_mismatch, zero opens/reads; replace parent with external directory symlink => link_rejected, zero opens/reads; chmod 000 => source_unavailable, one attempted open, zero content reads; unlink => source_missing, zero opens/reads. All returned zero observations. Existing FIFO and file-link regression tests also ran without skips. Windows junction behavior and macOS-specific behavior are not independently tested.

## Findings

### IP09-A-F01 — Qualified-name materialization before effective output accounting (Medium, acceptance blocking)

`src/analyzers/typescript.ts:23–27,61–65`; `src/analyzers/index.ts:38,69–73`.

`add` eagerly creates `parts.join('.')` for every candidate, holds complete strings in a map, and only later charges admitted symbol count. Output limits are applied only after returning all details to intake and constructing/serializing observations and edges. These are Harness allocations, not TypeScript parser internals.

Reproduction: real temporary project `a.ts` with
```
const name = 'N'.repeat(500000);
const source = 'namespace '+name+' {'+Array.from({length:80},(_,i)=>'let v'+i+';').join('')+'}';
```
Scan actual inventory; instrument `Array.prototype.join` for arrays whose first member equals the long name and separator is '.'. Instrument `JSON.stringify` for large observation/edge projections. Restore hooks in finally.

Measured: input 500643 UTF-8 bytes, 81 qualified joins totaling 40500310 UTF-8 bytes, large node/edge JSON serialization 1500354 bytes before ANALYZER_LIMIT. This is measured logical string volume, not RSS or heap size. The final limit does reject; there is no false valid result. Defect: large discarded repeated qualification work before early resource admission.

Correction: use bounded compact qualification/candidate representation (e.g. interned parent/name trie with position metadata) or equivalent; avoid expanding repeated long prefixes for every candidate prior to ambiguity and output checks. Resolve ambiguity before projecting success-only strings. Preflight projected identity/output bytes before creating oversized or repeated materializations; retain exact compact result check and all existing limits. Do not create a new persisted identity grammar or increase limits. Preserve small diagnostic-only outcomes where large ambiguous candidates are omitted. Test long-prefix public fixture, ambiguous/late-error controls, successful exact boundary, and deterministic instrumentation before/after. Do not label parser-internal work as measured.

### IP09-A-F02 — Owned analyzer observation snapshot not retained (contract gap, acceptance blocking)

`src/analyzers/index.ts:17,28,93–94`. Inventory is copied before awaits, which is good. The only retained state is `WeakMap<object, readonly PrivateOccurrence[]>`, holding occurrences keyed by result. The exact owned inventory/scope is not retained with the result, and the temporary NodeIndex is discarded. This fails the explicit §4 owned-context requirement and leaves B without a trusted association between occurrences and the entire observation snapshot (including files without imports). No present B consumer or demonstrated context-mixing exploit is asserted.

Correction: retain a private owned validated inventory/scope and required root/observation association metadata with the exact genuine result identity. Keep raw specifiers private. Use a narrow internal trusted accessor or equivalent testable design; never reconstruct authority from mutable public result fields or caller-supplied method-shaped handles. Tests: original inventory/root mutation during/after analysis; public projection mutation; forged/copied result rejected by internal context boundary; different genuine contexts remain distinct even if scope fingerprints or paths coincide. No module resolution or B implementation.

### IP09-A-F03 — Non-resource persistence failure mislabeled as ANALYZER_LIMIT (Medium, acceptance blocking)

`src/analyzers/index.ts:93`; `src/graph/validation.ts`; `src/validation/validator.ts`. Analyzer maps every graph diagnostic NOT_PERSISTABLE to resource exhaustion. Existing validator distinguishes actual YAML_LIMIT via PersistenceLimitError from ordinary serialization failure, but graph public diagnostic collapses them to NOT_PERSISTABLE.

Independent fault-injection probe: real hashed `a.ts` containing `class C {}`. Patch `serializeYaml` to throw `InfrastructureError('YAML_SERIALIZE','injected non-resource error')` on the second GraphDocument serialization (identified by schema_version 1 and edges array). First graph serialization succeeds. Observed: two GraphDocument serialization attempts; analyzer throws ANALYZER_LIMIT. This is a deterministic injected failure, not a naturally occurring serializer crash.

Correction: only confirmed structural/logical/byte exhaustion maps to ANALYZER_LIMIT. Preserve distinct sanitized NOT_PERSISTABLE or other documented non-resource error; do not broaden catches. Preserve public IP-07 diagnostics; if internal typed propagation is needed justify a narrow compatible change. Retest real 908/909 graph boundary, output boundary and injected non-resource failure. No partial result.

## Completion decisions

- Keep bounded syntax-observation contract: pinned TS parser diagnostics plus existing explicitly documented limited grammar checks; no full compiler grammar/type validity claim. Reject detected parse/recovery errors. Do not pursue exhaustive manual TypeScript grammar validation or add a compiler host/type checker. This is a proposed clarification of A scope, not final developer acceptance.
- Add the valid exact inventory fixture, Linux cases and targeted I/O/cleanup/early-rejection assertions to repository tests. No arbitrary exhaustive API-hook matrix or impossible cross-platform fixture requirement. Verify parser and intake boundaries with meaningful deterministic instrumentation; document uninstrumented APIs and platform limitations. Retain all 343 baseline tests and semantics; no need to redo administrative IP-08 acceptance.
- Remaining outstanding: three findings, targeted completion tests, final verification and independent corrective review. The previous 51 A tests passing (including both previously skipped on Linux) is not sufficient for acceptance. Independent environment is Node 22 with bundled packages; official Node 24 CI remains required at integrated IP-09 checkpoint. No commit/push or B–D/IP-10.

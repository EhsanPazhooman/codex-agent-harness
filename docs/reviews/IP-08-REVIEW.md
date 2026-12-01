# IP-08 — Independent Implementation Review

**Disposition: CHANGES REQUESTED — IP-08-R01**

## Reviewed inputs and environment

- Archive: `codex agent harness(20261201-201558).zip`
- Archive SHA-256: `1adb6ec85fa9eb8972fc4ff28ff8d88907111e7be2f30c4a7cca6454bae372b3`
- HEAD: `517e3de86b375c231a9f86aeb4fcc3bd69d1517e`, branch `main` (verified in extracted repository).
- Technical Architecture Document v3.0, especially §8 paragraphs on explicit member references and incomplete schema knowledge, and §5/§7/§13; supplied IP-08.md and the archived IP-08 prompt; existing contracts, graph ownership implementation, KnowledgeIndex, database implementation and tests.
- The archived prompt differs from the supplied prompt in Markdown formatting/line endings. After removing heading markers/backticks and normalizing whitespace, its text matches.
- Linux x86_64, Node 22.16.0, npm 10.9.2, unprivileged `nobody` user for build and tests; bundled dependencies, no clean install. TypeScript was invoked directly via `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit` and `node node_modules/typescript/bin/tsc -p tsconfig.json`, then `node --test tests/*.test.cjs`.

## Verification

| Check | Result |
| --- | --- |
| Typecheck | PASS |
| Build | PASS |
| Full repository suite | 287 passed, 0 failed, 0 skipped; 18,673.07 ms |
| CLI version and help | PASS; 0.1.0 |
| Tracked Git diff check | PASS, line-ending warnings |
| Existing Windows report (not independently rerun) | 287 total, 264 passed, 23 skipped |

All 273 baseline tests and 14 IP-08 tests passed. The focused tests exercise the inclusive 100,000 work visits, 1,000 diagnostics, 1,048,576 compact JSON bytes and the next unit, real hashing, cross-origin contradiction and old/new Knowledge context behavior. The test instrumentation for zero project reads/writes, one unified graph clone, one canonical Knowledge copy per record and zero YAML serialization during validation passed as part of the full suite. These are bounded test observations, not proof of all possible filesystem entry points or total process memory.

Tracked changes relative to HEAD: CHANGELOG.md, DEVELOPMENT-STATE.md, IMPLEMENTATION-PLAN.md, data-contracts.md, graph-engine.md, semantic-contract.md, and src/graph/nodes.ts. Untracked: docs/database-integrity.md, docs/prompts/IP-08.md, docs/reviews/IP-07-FINAL-ACCEPTANCE.md, src/database/integrity.ts, tests/ip08.test.cjs. No tracked schemas, dependencies, other production modules or prior tests changed. The NodeIndex delta retains the existing owned KnowledgeIndex using a WeakMap and an internal accessor; the underlying index has frozen methods returning detached copies.

Reviewed raw file SHA-256:
- `src/database/integrity.ts`: `616205c31167d9ae8ee4534abf4fd6d9d185b5ac326c847e53b5d2422b29602c`
- `src/graph/nodes.ts`: `1be53e95c13d121d2e6180aeae693d5f567ed79efa6e24756a7b9458a3a891e5`
- `tests/ip08.test.cjs`: `6e9e6b5cbaec262a45806bf417e8dc1ac74f6b29f3f5dc6c7af930d559bae52f`

## Independent probes

A separate real temporary project with hashed `s.ts` was used for all probes. Constructed genuine NodeIndex, validated structural/semantic documents and merged them before calling the public validator. No test-only bypass of upstream limits.

- 36/36 combinations: property `x`, `X`, ` x `, empty, whitespace, lone high surrogate; column `y`, `Y`, ` y `, empty, whitespace, lone low surrogate. Compared entire outcome against independently specified success or positional INVALID_NAME / UNRESOLVED_PROPERTY / UNRESOLVED_COLUMN diagnostics.
- 2/2 constraint/index cases: duplicate recorded column, unknown case variant present on a different table, blank reference. Exact code and positions matched independently expected diagnostics.
- Owned KnowledgeIndex was frozen; mutating a returned located record did not change database validation. Copied UnifiedGraph fields, inherited handles, an extracted edges method, numeric and boolean handles rejected with INVALID_CONTRACT.
- Existing valid/invalid tests and inspection support the exact target resolution, no inferred MAPS_TO, case-sensitive names, provenance and no partial authoritative model requirements.

## DB-F01 — Non-returned mapping projection consumes result budget

**Severity: Medium — acceptance blocking contract clarification/correction.**

Affected `src/database/integrity.ts`, lines 45–58, especially line 54. The API has discriminated outcomes. It charges the compact success model and serializes each candidate with a single Entity and Table endpoint even if local or mapping diagnostics already prove the result must be `ok:false`. An oversized discarded candidate projection can therefore preempt a small diagnostic-only response. The implementation documents incremental candidate mapping output charging and first encountered resource ceiling; this is a real temporary allocation and ceiling event, not an imaginary resource event or a bypass. However, the approved specification describes a compact **result** byte cap, and this policy masks otherwise available referential diagnostics. Clarify and separate result accounting from the actual work/diagnostic ceilings. This is not a false valid model, data mutation, or live database security finding.

### Reproduction A: two unresolved properties

Use synthetic records with ordinary valid v1 common fields, ENT-A with property `x`, TBL-A with column `y` (reference_only, empty constraints/indexes), MAP-A with property `'x'.repeat(530000)` and column `y`, MAP-B with property `'z'.repeat(530000)` and column `y`. All IDs are exact. Each mapping has MAPPING_OF ENT-A and MAPS_COLUMN_IN TBL-A in semantic_review, empty evidence; structural graph empty. Build a genuine shared context from actual inventory hashing. Use unique canonical locations. All upstream validation and merge succeed.

Observed public result: throws `DATABASE_LIMIT`. Instrumentation of JSON.stringify on candidate mapping objects observed 530,150 + 530,150 = 1,060,300 UTF-8 bytes (not including wrapper/separators) for a model that cannot be returned. Expected diagnostic-only result is exactly 150 bytes in compact JSON:

```json
{"ok":false,"diagnostics":[{"code":"UNRESOLVED_PROPERTY","record":1,"field":"property"},{"code":"UNRESOLVED_PROPERTY","record":2,"field":"property"}]}
```

Small negative control: replacing long properties by `xx` and `zz` returns precisely the above result. Record positions follow code-unit sorted IDs: ENT-A, MAP-A, MAP-B, TBL-A.

### Reproduction B and positive resource control

Use two entities ENT-A and ENT-B, each with its respective long property (530,000 ASCII characters), same TBL-A, MAP-A -> ENT-A and MAP-B -> ENT-B, both to TBL-A. This valid oversized model correctly throws DATABASE_LIMIT. Add an isolated TBL-B with duplicate column names `dup`, `dup`: this locally invalid graph still throws DATABASE_LIMIT rather than returning its small DUPLICATE_MEMBER diagnostic. This demonstrates that simply excluding unresolved mappings from the projection is not a complete correction: an unrelated local error also precludes success output.

### Required correction

Separate complete local and mapping reference validation from success-model projection. If validation completes within the actual work and diagnostic budgets and produces any diagnostics, return only the bounded diagnostic result. Avoid serializing success mapping candidates in that case, even if some mappings are individually valid. Retain only bounded lightweight association metadata as needed during validation (or a bounded second pass, with explicit work accounting). Preserve the genuine success result cap, exact inclusive 1 MiB boundary, 100,000 logical work and 1,000 diagnostic boundaries; real exhaustion of work/diagnostics remains DATABASE_LIMIT even when an invalidity is known. Do not silently truncate or downgrade resource failures, and do not weaken upstream limits. No production changes outside the narrowly justified validator correction.

## Nonblocking housekeeping

Independent `git diff --no-index --check /dev/null <file>` with `core.whitespace=cr-at-eol` found trailing whitespace at tests/ip08.test.cjs line 42. The supplied final acceptance Markdown also contains two-space Markdown hard breaks at lines 3–6. Ordinary git diff --check did not include these new files. Remove incidental test trailing whitespace without changing assertions. Preserve historical acceptance content; reconcile intentional Markdown hard breaks at checkpoint preparation if staged whitespace checks require it, documenting formatting-only changes. No need to reopen IP-07.

## Next step

Perform IP-08-R01 and preserve all 287 existing tests. Add focused regressions for both invalid-large reproductions and valid-large control, small diagnostic control, exact boundary retention and instrumentation showing zero success-candidate serialization for invalid outcomes. Keep context, graph verification and source I/O guarantees. Return actual test evidence and a revised ZIP for independent corrective review. Do not commit/push or begin IP-09. IP-07 remains accepted; IP-08 is not yet approved.

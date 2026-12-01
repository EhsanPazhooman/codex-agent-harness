# IP-05-R01 — Independent Corrective Review

**Decision: APPROVED for checkpoint preparation.** Final acceptance remains gated on successful Node.js 24 CI on Ubuntu, Windows and macOS for the exact checkpoint, followed by explicit developer approval.

## Reviewed inputs

- `codex agent harness(7).zip` (corrected working tree).
- `codex agent harness(6).zip` (pre-correction working tree).
- Branch `main`; parent HEAD `a68cf11fd8c28253206d91cceae5dd1c820d87e2`.
- Both archives were extracted separately. No original repository files were modified, committed, or pushed.

Compared source and documentation, excluding `.git`, generated `dist` and installed `node_modules`. The R01 changes are `src/evidence/budget.ts` (new), `src/evidence/freshness.ts`, `src/evidence/verification.ts`, `tests/ip05-r01.test.cjs` (new), `CHANGELOG.md`, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md`, and `docs/evidence-verification.md`. No source files were removed. `package.json` and `package-lock.json` are byte-identical across the two archives.

## Independent execution

Linux, Node.js 22.16.0, npm 10.9.2, unprivileged user (`nobody`), using the dependencies included in the archive. The executable bits on the extracted Windows npm shell shims were restored in the isolated review copy.

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm run build` | Pass |
| `npm test` | 133 total, 133 passed, 0 failed, 0 skipped |
| `git diff --check` | Exit 0 (line-ending warnings from the extracted Windows checkout) |
| Independent verification precedence matrix | 288 cases passed (144 record, 144 edge; status and per-evidence freshness) |

Codex reported Windows 10 build 19045, Node 24.16.0/npm 11.13.0: 133 total, 121 passed, 0 failed, 12 capability-dependent skips. This is reported evidence, not an independent Windows run.

## F-01 — Late evidence byte limit (closed)

The shared guard now walks canonical or validated evidence copies before serialization. It counts UTF-8 bytes of string values and object keys for each logical occurrence, including repeated objects and strings; stops above 1 MiB; and does not construct an intermediate serialized representation. The exact final YAML size check is retained for formatting and escaping. Structured input validation and reference limits remain in place.

The corrected full suite executed the bounded memory regression: a shared 512 KiB details string repeated across 256 evidence items (128 MiB logical details), tested separately for collection, Knowledge and Graph APIs with a 96 MiB old-space limit and 15-second timeout. Each child exited normally with status 0 after catching `EVIDENCE_LIMIT`, with no terminating signal. The previous review reported a crash for the old implementation; this review did not deliberately repeat the crash.

Independent before/after instrumentation with a UTF-8 oversized single item (262,145 emoji) showed one serializer call before correction and zero after correction for all four APIs; both versions returned `EVIDENCE_LIMIT`. A three-item shared 400,000-byte string payload likewise showed one serializer call before and zero after for collection, record and edge. The final YAML escaping regression and valid ordinary input controls passed.

## F-02 — Late path-reference limit (closed)

The shared guard counts each primary and input reference, including duplicates. The 1,000-reference boundary passes and 1,001 references fail before serialization or inventory validation. The tests cover combined references across items.

Independent instrumentation on both compiled working trees used a 1,001-reference item and an intentionally invalid inventory. Results were identical across single, collection, record and edge APIs:

| Version | Error | Serializer calls | Inventory validator calls |
|---|---|---:|---:|
| Before R01 | `INVALID_CONTRACT` | 1 | 1 |
| After R01 | `EVIDENCE_LIMIT` | 0 | 0 |

Valid ordinary evidence remained accepted by both versions, with one serializer and inventory validation call per operation.

## Semantic and security preservation

The freshness and verification algorithms are unchanged except for the relocation of the resource check. The independent matrix exercised all ordered pairs of four result values and three local freshness states for records and edges. The 133-test run includes getter, cycle, exotic object, depth, duplicate reference, Unicode, escaping, bounded subprocess and prior filesystem capability regressions. Findings remain positional. No lifecycle or persisted verification fields, schema changes or dependency changes were introduced by R01.

## Limitations and follow-up

- The supported target is Node 24; independent execution used Node 22 and bundled dependencies, not a clean dependency installation. No independent macOS or Windows execution was performed.
- The guard applies to the four documented untrusted-input APIs, not every internal helper or every consumer of the shared YAML serializer. Safe cloning and contract validation precede some budget checks. This is a bounded evidence serialization correction, not a general memory/CPU or hostile JavaScript proxy sandbox guarantee.
- Shared `serializeYaml` still constructs its output before checking size for other callers. Record proposed technical debt `TD-001 — Shared YAML Serialization Resource Hardening`, priority High, open, before broader untrusted persistence/Sync use. This was not changed in R01. The issue must not be interpreted as resolved repository-wide.
- The existing project/session and claim-binding preconditions remain; local hash equality does not prove semantic truth or external execution/runtime freshness.
- This is a targeted corrective review, not a comprehensive security audit.

## Next gate

Record the targeted approval in current development documentation without erasing historical findings. No further corrective revision is required on the reviewed evidence. Prepare the checkpoint commit, run Node 24 CI on all three target OSes, and require explicit developer acceptance before IP-06. Do not automatically commit or push.

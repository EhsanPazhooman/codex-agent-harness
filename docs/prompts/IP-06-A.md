# IP-06-A — Shared YAML Resource Hardening (TD-001)

## 1. Development Plan Adjustment

The developer has decided to split IP-06 into four independently reviewed implementation packages:

- IP-06-A — Shared YAML Resource Hardening (TD-001).
- IP-06-B — Knowledge Repository & Safe Loading.
- IP-06-C — Knowledge Index & Uniqueness.
- IP-06-D — Requirement Lifecycle & Approval.

The original specification in `docs/prompts/IP-06.md` remains authoritative.

This subdivision does not remove any original requirements.

The current working tree already contains preliminary implementations for all four areas. Preserve them.

Do not discard, revert, or rewrite existing Knowledge modules merely because their dedicated review stages are later.

## 2. Current checkpoint

Approved parent checkpoint:

`d45de8f0cf411961d6979e4744be9e93f2c2eade`

IP-05 has been accepted.

Successful GitHub Actions run:

`46618427947`

The latest local report describes:

- 144 tests total.
- 131 passed.
- 13 skipped.
- 0 failed.
- Preliminary TD-001 implementation.
- Preliminary Knowledge loader, index and lifecycle implementation.
- Incomplete mandatory regression coverage.

## 3. Objective

Complete IP-06-A only.

Fully implement and verify the narrow shared YAML resource-hardening requirements from Phase A of the original IP-06 specification.

The existing preliminary implementation introduces an aggregate UTF-8 string and key budget during canonical cloning.

Inspect and validate that implementation before making additional changes.

## 4. Required reading

Read:

- `docs/prompts/IP-06.md`
- `docs/DEVELOPMENT-STATE.md`
- `docs/IMPLEMENTATION-PLAN.md`
- `docs/reviews/IP-05-R01-REVIEW.md`
- `src/infrastructure/yaml.ts`
- `src/validation/validator.ts`
- `src/evidence/budget.ts`
- Existing YAML and persistence validation tests.
- Existing IP-06 tests.

## 5. Implementation requirements

Ensure the shared serializer:

- Rejects oversized logical string and key payloads before constructing serialized YAML.
- Counts aggregate UTF-8 bytes.
- Counts every logical occurrence of shared strings and objects.
- Stops processing when the resource budget is exceeded.
- Preserves the exact final serialized YAML byte limit.
- Preserves depth 64 and 10,000-node limits.
- Preserves the existing 1 MiB output limit.
- Preserves canonical output for valid data.
- Preserves accessor, cycle, dangerous-key, prototype and unsupported-value restrictions.
- Never invokes untrusted getters.
- Never silently truncates input.
- Preserves controlled and sanitized error contracts.
- Preserves existing persistence-wrapper error behavior, including `NOT_PERSISTABLE`.
- Preserves IP-05-R01 evidence-specific guards.

Review whether the new optional `canonicalJson` budget parameter is appropriately validated and whether exposing it creates unnecessary public API complexity or invalid limit configurations.

Do not introduce a caller-controlled bypass of `serializeYaml` limits.

Avoid unrelated infrastructure refactoring.

## 6. Mandatory focused regression coverage

Create a dedicated `tests/ip06-a.test.cjs` or equivalent focused test file.

Preserve all existing 144 tests.

Add tests for:

### Aggregate resource limits

- A single oversized ASCII string.
- A single oversized multibyte string.
- Aggregate oversized data composed of individually small strings.
- Repeated shared string values.
- Repeated shared object occurrences.
- Object keys contributing to the budget.
- Early rejection without invoking the YAML serializer.
- Valid data within all applicable limits.
- YAML escaping or formatting that exceeds the final serialized limit despite passing the early budget.

### Structural safety

- Existing depth boundary.
- Existing node-count boundary.
- Cyclic objects.
- Accessors without getter invocation.
- Unsupported object shapes.
- Dangerous keys.
- Existing prototype restrictions.

### Compatibility

- Canonical output identical to the approved behavior for representative valid fixtures.
- Round-trip parsing of valid serialized data.
- Existing error codes.
- Knowledge persistence-wrapper error behavior.
- Other existing persistence wrappers where applicable.
- No regression in IP-05 evidence resource guards.

### Bounded memory

Use a bounded subprocess or deterministic instrumentation to demonstrate controlled rejection of a shared 128 MiB logical payload.

Use an explicit heap limit and strict timeout.

The corrected implementation must reject the input with a controlled error, without terminating due to memory exhaustion.

Do not deliberately crash the main test runner.

Provide meaningful before/after regression evidence using the approved parent implementation where practical.

## 7. Development documentation

Update the implementation plan to reflect the four IP-06 subdivisions.

Record:

- IP-06-A as the current active package.
- IP-06-B, C and D as preliminary implementations awaiting dedicated completion and review.
- TD-001 as implemented or corrected only after the actual work is complete, but still pending independent closure.
- The original IP-06 specification remains authoritative.

Document the exact early-budget policy, final serialization limit, error behavior, compatibility and remaining resource limitations.

Preserve all historical review findings and acceptance records.

## 8. Scope restrictions

Complete IP-06-A only.

Preserve existing preliminary Knowledge loader, index and lifecycle implementations.

Do not extend or complete IP-06-B, IP-06-C or IP-06-D during this task.

Only modify shared consumers if a narrowly necessary compatibility correction is required; report and justify any such change.

Do not begin IP-07.

Do not add dependencies.

Do not weaken security or persistence limits.

Do not commit or push automatically.

## 9. Verification

Run:

- `npm run typecheck`
- `npm run build`
- `npm test`
- `git diff --check`
- `git status --short`

Report:

- Exact changed and new files.
- Final TD-001 implementation.
- Resource-budget algorithm.
- Public API decisions.
- Exact boundary behavior.
- Before/after regression evidence.
- Bounded subprocess or instrumentation results.
- Actual OS, Node.js and npm versions.
- Total, passed, failed and skipped test counts.
- Remaining limitations.
- Deviations from the original specification.

Do not stop after inspection or preliminary verification.

Complete the scoped IP-06-A implementation and focused regressions.

Keep IP-06-A pending independent review.

TD-001 remains pending independent closure and successful cross-platform Node.js 24 CI.

The overall IP-06 package remains incomplete until all four subdivisions and integrated acceptance are complete.
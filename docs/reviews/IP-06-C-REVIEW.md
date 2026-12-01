# IP-06-C — Independent Knowledge Index Review

**Decision: APPROVED for the reviewed IP-06-C scope.** Integrated IP-06 acceptance, exact-checkpoint Node.js 24 cross-platform CI, and TD-001 closure remain pending. No commit or push is authorized by this report.

## Reviewed artifact

- Archive: `codex agent harness(20261201-151011).zip`
- Archive SHA-256: `64eff06d6426af36c4498b41458382b95d0bac3a387df87ece5178c9df468fac`
- HEAD: `d45de8f0cf411961d6979e4744be9e93f2c2eade`
- Comparison artifact: `codex agent harness(20261201-145622).zip`
- Compared files outside `.git`, `node_modules`, and `dist`: CHANGELOG.md, docs/DEVELOPMENT-STATE.md, docs/IMPLEMENTATION-PLAN.md, docs/knowledge-lifecycle.md, docs/reviews/IP-06-B-R01-REVIEW.md, src/knowledge/index.ts, src/validation/validator.ts, tests/ip06-c.test.cjs, tests/ip06.test.cjs. Repository loader, filesystem and YAML infrastructure, lifecycle implementation, schemas and dependency manifests are unchanged.

## Independent execution

Linux, Node.js 22.16.0, npm 10.9.2, user `nobody`, dependencies from the uploaded archive. TypeScript was invoked directly (`node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit`, then build); `node --test tests/*.test.cjs` passed: **187 tests, 187 passed, 0 failed, 0 skipped**. `git diff --check` exited successfully with line-ending and Git attributes permission warnings. Windows results reported by Codex: 187 total, 164 passed, 23 skipped, 0 failed. No independent Windows/macOS or clean Node 24 installation was performed.

## Corrective finding closure

Both versions were built and tested independently. The following inputs were accepted by the earlier builder and rejected by the current builder:

| Input | Current error |
| --- | --- |
| Unknown LocatedRecord field | INVALID_CONTRACT |
| Requirement at a features-directory location | INVALID_CONTRACT |
| Location outside project-knowledge | INVALID_CONTRACT |
| Distinct IDs with case-colliding paths | DUPLICATE_KNOWLEDGE |
| Array with extra accessor | INVALID_CONTRACT |

Getter calls in the accessor comparison: zero. All five preliminary IP-06-C findings are closed in the reviewed scope.

## Index and resource observations

The builder requires ordinary dense arrays and exact data-property wrappers, checks the fixed managed record location and type, validates complete records for persistence, rejects duplicate IDs and case-folded paths, and retains private maps and detached returned records. Ordering is exact ID code-unit ordering. The location rules mirror the loader's fixed directory map, filename suffix, hidden/protected name rules and portable path checks. The index establishes supplied-record validity, not filesystem discovery completeness.

All seven dedicated IP-06-C tests passed, including count and path limits, nested mutation isolation, and loader integration through the existing suite. Additional real-serializer probes constructed sixteen valid records each with exactly 1,048,576 canonical bytes; the 16,777,216-byte collection was accepted. A separate 17-record collection at exactly 16,777,216 canonical bytes was accepted; increasing it by one byte produced KNOWLEDGE_LIMIT. No stub was used in those byte probes. Instrumentation with two records observed two actual stringify calls during construction and zero additional calls during get/all/byType. The new helper preserves the existing NOT_PERSISTABLE and PersistenceLimitError distinction, as exercised by existing persistence classification tests.

## Limitations and follow-up

This is a targeted review, not a comprehensive security audit. Arbitrary JS Proxy traps, caller-owned input and property enumeration overhead are outside the current resource guarantee. The path budget is logical metadata, not proof that arbitrary path lengths can exist on every filesystem. Loading remains a conditional non-atomic observation, and independent cross-platform Node 24 CI remains required. Keep historical review findings; reconcile stale current-status wording in technical/development docs, without erasing history.

IP-06-D remains preliminary. A separate probe of its current code accepted a malformed decision whose `kind` was the array `["approval"]` on a same-status draft candidate; its strict equality prerequisite check does not let that array satisfy approval, but the result incorrectly includes malformed decision data. Correct strict decision-kind validation in D. A same-status verified candidate with changed evidence (including a changed result from supports to refutes) was also accepted without a decision; this is a policy boundary to document and test, not a finding that staleness/refutation should automatically downgrade lifecycle. Separate recorded lifecycle from current evidence verification. Complete the original D transition, approval, revision, resource, and immutability requirements before integrated review.

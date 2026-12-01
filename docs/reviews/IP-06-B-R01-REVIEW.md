# IP-06-B-R01 — Final independent corrective review

**Decision: APPROVED for the scoped IP-06-B subpackage.** Integrated IP-06 acceptance and TD-001 closure remain pending. This is a targeted review, not a comprehensive security audit.

## Reviewed input and environment

- Archive: `codex agent harness(20261201-145622).zip`
- Archive SHA-256: `4e151dd29cdbf37c5f656a2e85f195733d1097bde02a5bfeea5bcdbd13d353e5`
- Branch: `main`; parent HEAD: `d45de8f0cf411961d6979e4744be9e93f2c2eade`.
- Extracted into a separate temporary directory; tested as the unprivileged `nobody` user on Linux, Node.js 22.16.0, npm 10.9.2, using dependencies supplied in the archive.
- Typecheck and build: passed by invoking the local TypeScript compiler directly. `node --test tests/*.test.cjs`: 180 tests, 180 passed, 0 failed, 0 skipped, 0 cancelled (12.015 seconds reported by Node's test runner).
- `git -c core.fsmonitor=false diff --check`: passed; nonblocking CRLF and Git configuration access warnings occurred.
- Codex reported Windows Node 24.16.0/npm 11.13.0: 180 total, 157 passed, 23 skipped, 0 failed. Not independently rerun on Windows.

## Scope comparison

Comparison of archive member CRCs and names, excluding `.git`, `node_modules`, and `dist`, against `codex agent harness(20261201-144116).zip` identified seven changed files:

- `src/validation/validator.ts`
- `src/knowledge/repository.ts`
- `tests/ip06-b-r01.test.cjs`
- `docs/knowledge-lifecycle.md`
- `docs/DEVELOPMENT-STATE.md`
- `docs/IMPLEMENTATION-PLAN.md`
- `CHANGELOG.md`

No change was detected in the preliminary index/lifecycle modules, shared YAML and filesystem modules, schemas, or dependency definitions. No source modifications, commits or pushes were performed in the original repository.

## Findings and closure

- F-01 (external reads before detected replacement): closed for the reproduced window. The actual regression requires the external handle to be opened but records zero read calls, an inaccessible result and no index. The target is outside the project root.
- F-02 (persistence error classification): closed. `PersistenceLimitError` extends `InfrastructureError` and preserves public code `NOT_PERSISTABLE`. Only a caught `InfrastructureError` with code `YAML_LIMIT` receives this subtype. The repository catches the subtype and known `KNOWLEDGE_LIMIT`, rather than treating all `NOT_PERSISTABLE` errors as limits. The ordinary stringify failure regression returns `invalid/duplicate_or_invalid` without leaking the synthetic private message; canonical escaping overflow returns `limit/structured_data`; valid and duplicate controls pass. Four additional independent probes, two each for Knowledge and Graph persistence validators, confirmed both ordinary and limit exceptions preserve the public code, have the appropriate subtype, and sanitize diagnostics.
- F-03 (raw-byte filename portability): closed for source review and Linux execution; macOS CI remains pending.
- F-04 (link fixture): closed. The separate directory-link/junction fixture uses an external-to-Knowledge target and verifies no target content is opened. Linux execution passed.
- F-05 (resource and race boundaries): closed for scoped reviewed cases. Exact 1 MiB file and 16 MiB collection boundaries load valid records; one additional byte fails with `limit/bytes`. Growth after handle metadata inspection exercises the real bounded read loop and observes exactly remaining budget plus one byte before `limit/resource_limit`. FIFO substitution immediately before open passes the 10-second bounded subprocess test with opened handle, zero reads, controlled inaccessible result and no index. All these project regressions passed in this review.
- Earlier nonsearchable-directory absence finding: the real permission-capability and synthetic denial regressions passed.

## Next gate

Record IP-06-B including R01 as independently approved. Continue IP-06-C only; preserve A/B protections and preliminary D. Keep all work uncommitted until integrated review. TD-001 remains open until integrated acceptance and exact-checkpoint Node 24 CI on Ubuntu, Windows and macOS, followed by explicit developer approval.

Preliminary C observations (not B blockers): direct `createKnowledgeIndex` currently accepts unknown entry fields, mismatched type/location, locations outside the managed layout, case-colliding paths with distinct IDs, and a collection array with an extra accessor (not invoked). These were reproduced with synthetic validated requirement records. Resolve/document the direct builder's authorized-location policy, reject malformed wrappers and collection shapes, and preserve the distinction between an index over supplied entries and an authoritative observation from the loader. These are inputs to the dedicated C review, not approval of C.

## Limitations

No clean dependency installation or Node 24 test was performed independently; Windows and macOS were not independently executed. The archive comparison excluded Git metadata, dependencies and generated output; the current output was rebuilt. The independent wrapper probes used synthetic injected exceptions, not naturally occurring serializer failures. Path-based filesystem checks are non-atomic and retain documented limitations involving hard links, mounts, identity reuse, timestamp granularity and replacement/restoration between observations. This approval is limited to the defined B boundary and reviewed cases; it neither certifies arbitrary hostile filesystem environments nor accepts C/D or final IP-06.

# Changelog

## Unreleased — IP-05-R01 independent review

- Targeted corrective review approved checkpoint preparation and closed F-01/F-02. Independent unprivileged Linux verification passed 133/133 tests, 288/288 verification matrix cases and all three bounded-memory regressions. Final acceptance awaits Node 24 CI on Ubuntu, Windows and macOS for the exact checkpoint and explicit developer approval.
- Record open high-priority TD-001 for shared YAML serialization resource hardening before broader untrusted persistence and Sync use. The prior review and pending-status entries below are historical.

## Unreleased — IP-05-R01

- Apply aggregate UTF-8 evidence and reference budgets before YAML serialization and inventory validation; preserve the exact final YAML size check. Corrective independent review and subsequent cross-platform CI remain pending.

## Unreleased — IP-05

- Add read-only evidence byte freshness and conditional Knowledge/Graph verification, with bounded diagnostics and explicit context limitations. Independent review and subsequent cross-platform CI are pending.
- Owner accepted IP-04-C including R01 at a68cf11; GitHub Actions run 46610108469 succeeded. Earlier pending statements below are historical.

## Unreleased — IP-04-C-R01

- Reject impossible positive coverage counts for conservatively provable empty scopes; clarify trusted schema initialization reads. Targeted independent corrective review approved and F-01/F-02 closed; final acceptance awaits Node 24 cross-platform CI and explicit developer approval.

## Unreleased — IP-04-C

- Added read-only source coverage calculation, a strict local schema and validators; R01 targeted corrective review approved. Final developer acceptance remains pending.
- Developer accepted IP-04-B including R01 at 36c456f; GitHub Actions run 46600950461 succeeded on the checkpoint. Earlier pending statements are historical.
- Record GitHub Actions Node 20 runtime deprecation warnings for future CI maintenance; no workflow changes in this phase.

## Unreleased — IP-04-B-R01

- Prevent deletion claims for paths affected by discovery gaps or inaccessible candidate metadata; fix permission fixture cleanup and bound FIFO verification. Targeted independent corrective review approved; F-01, F-02 and F-03 closed. Final developer acceptance remains pending Node 24 CI on Ubuntu, Windows and macOS and explicit developer approval.

## Unreleased — IP-04-B

- Added source snapshot validation, persistence readiness and read-only comparison with authorized path-specific absence checks; R01 targeted independent corrective review approved. Final package acceptance remains pending. No baseline acceptance or writes.
- The project owner accepted IP-04-A and R01–R04 at 08d5aa2; Node 24 CI run 46587421900 succeeded on Ubuntu, Windows and macOS. Earlier pending statements below are historical.

## Unreleased — IP-04-A-R04

- Split invalid-byte filename and FIFO Inventory tests, detecting unsupported filename creation and bounding FIFO scans. Cross-platform acceptance remains pending successful CI.

## Unreleased — IP-04-A-R03

- Reject unquoted YAML merge-key spelling and validate Inventory issue ordering; independent review remains pending.

## Unreleased — IP-04-A-R02

- Preserve fatal root-integrity failures on exceptional Inventory paths and recheck before returning; corrective re-review remains pending.

## Unreleased — IP-04-A-R01

- Hardened Inventory root and directory authorization, runtime scope validation, Unicode filename decoding, and uncertain file observations; documented path-specific absence limits. Corrective review and cross-platform verification remain pending.

## Unreleased — IP-04-A

- Added read-only source Inventory scanning, byte hashes, scope identity, Inventory schema and validation, tests, and documented resource limits. Snapshot and Coverage remain unimplemented; independent review and cross-platform execution are pending.

## Unreleased — IP-03

- IP-03-R01 enforces relation endpoints, hardens relation and identity boundaries, aligns non-empty TypeScript contracts, and adds explicit persistence-readiness checks and an explicitly schema-only registry API. Independent re-review and cross-platform verification are pending.
- Added version 1 Knowledge, Evidence and Graph schemas, typed contracts, identity and relation rules, local schema registry, runtime validators, fixtures, tests and semantic documentation. Structural validity does not establish verification. Independent review and cross-platform verification are pending.

## Unreleased — IP-02

- Added YAML codec, configuration schema and loader, path and scope policies, bounded file access, atomic writes and byte hashing, with focused tests and documented limits. Independent review and cross-platform execution remain outstanding.
- Hardened mandatory secret exclusions, made development exclusions configurable, bounded managed writes, aligned YAML structural limits, rejected special-file reads, and expanded failure and adversarial tests.

## 0.1.0 — Foundation

- Added strict TypeScript build, npm lockfile, and Node 24 toolchain.
- Added initial CLI help, version, error handling, and JSON result envelope.
- Added compiled CLI integration tests and a three-platform CI workflow.
- Documented the initial architecture and project boundaries.

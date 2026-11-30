# Changelog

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

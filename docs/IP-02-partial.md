# IP-02 infrastructure

This describes the implementation for independent review, not formal approval. Inventory, domain schemas, Sync and an installer are not implemented.

## Configuration

`harness.yaml` is the only configuration filename. `schema_version: 1` and `source.include` are required; an empty include list denies every source file. `source.exclude` defaults to `[]`. Optional `source.development_exclusions` defaults to all categories: `node_modules`, `bin`, `obj`, `dist`, `cache`; an explicit empty list disables all development exclusions. `cache` maps to `.cache`, `.npm`, `.yarn`, and `__pycache__`; the other categories map to their names. Unknown or duplicate categories are errors. `context` is optional; its `max_depth` (1–100), `max_nodes` (1–10000), and `include_drafts` default to 3, 100 and false. Unknown fields, wrong types, unsupported versions and malformed patterns fail. Pattern lists have at most 256 entries and each entry is at most 256 characters. Input is not mutated. A valid example:

```yaml
schema_version: 1
source:
  include: ['src/**', 'tests/**']
  exclude: ['**/generated/**']
  development_exclusions: [node_modules, bin, obj, cache]
context:
  max_depth: 3
  max_nodes: 100
  include_drafts: false
```

`validateConfig` validates against `schemas/harness-config.schema.yaml` via Ajv 8.20.0 Draft 2020-12 in strict mode with coercion, mutation, defaults and remote retrieval disabled. Defaults are copied explicitly into the effective result. The schema is located relative to the compiled module, so a future package must ship `schemas/` next to `dist/`. `loadConfig(root)` uses the configuration-only access policy. `discoverProjectRoot(start)` searches from an existing directory upwards through the filesystem root and stops at the nearest `harness.yaml`; it rejects a link or non-file boundary and does not skip invalid content after loading. Explicit roots use `resolveProjectRoot`. Neither operation creates files or requires Git.

## YAML

`parseYaml`, `serializeYaml` and `readYaml` use yaml 2.9.1, selected for YAML 1.2 and AST inspection; a custom parser and js-yaml were alternatives, with AST-based policy enforcement favoring yaml. Ajv is limited to this configuration schema; full domain schema infrastructure is future work. The codec accepts one document using YAML 1.2 core semantics, string mapping keys, JSON-compatible values, and no custom or explicit tags, anchors, aliases, prototype-related keys, non-finite or unsafe integer numbers, exotic objects or cycles. Unquoted `<<` mapping keys are rejected at every depth; quoted literal `"<<"` and `'<<'` keys are allowed and round-trip. YAML merging is not enabled. Duplicate keys and warnings are errors. YAML 1.1 directives are rejected. Serialization orders integer-index keys numerically and other keys by JavaScript code-unit order, preserves arrays, and emits LF without BOM. It rejects unsupported values and accessors rather than coercing them.

Input and generated YAML are limited to 1 MiB, and the post-parse AST and serialization are limited to 10,000 nodes and depth 64. A collection, scalar value and each mapping key each count as one node; the root is depth zero. Input size is checked before parsing, but structural limits are enforced after the library has parsed its AST; a hostile deeply nested input may consume parser CPU or stack before the structural check. Bounded adversarial probes do not establish safety for all possible inputs. Do not treat this codec as a process isolation boundary. `readYaml` first uses the bounded file reader and strict UTF-8 decoding.

## Paths, scope and access

`normalizeRelative`, `resolveRelative`, `isContained`, and `matchingCaseEntries` implement slash-separated portable identities. Absolute, drive-relative, UNC, traversal, backslash, colon, control, Windows-reserved and trailing-dot/space names are rejected. Unix literal backslash names cannot be represented. Existing components must match actual casing; case-only collisions are rejected, including proposed destinations. Paths are resolved against a canonical root and every existing component is checked for links and containment. The checks are not an OS sandbox: concurrent external replacement can race inspection/open, and hard links, mount boundaries and unusual filesystems remain limitations.

`validateGlob` accepts literals, `*` and `?` within a component, and `**` as a complete component. Patterns are relative, slash separated and case-sensitive; braces, classes, extglobs, backslash, control characters, unsupported portable characters and traversal are rejected. Reserved device names including superscript digit variants are rejected. Filesystems can have additional case and Unicode equivalences beyond this portable policy. `sourceDecision` uses Node 24 `path.posix.matchesGlob`: wildcard segments do not match leading-dot names unless the pattern explicitly names the dot. Mandatory rules do not depend on matching. Security exclusions apply to every component case-insensitively: `.git`, `.harness`, `project-knowledge`, `.ssh`, `.aws`, `.azure`, `.gnupg`, `credentials`, `.credentials`, `secrets`, `.secrets`, `.npmrc`, `.netrc`, `.pypirc`, `.env*`, `credentials.*`, `id_rsa`, `id_dsa`, `id_ecdsa`, `id_ed25519` (including `.pub`) and `*.pem`, `*.key`, `*.p12`, `*.pfx`. Then enabled development categories, configured excludes, and includes are evaluated in order. Filename rules do not detect every secret. Tests, migrations and ordinary configuration remain eligible.

`readBytes` and `readText` use explicit source, configuration, or managed access. Configuration access permits only root `harness.yaml`; managed access permits only descendants of `.harness/` and `project-knowledge/`; source access applies scope and rejects binary content. Regular-file type is checked before opening and again on the opened handle; POSIX opens use nonblocking and no-follow flags. Concurrent path replacement can still race checks, especially on platforms without equivalent flags. Source binary classification rejects NUL, invalid UTF-8, PDF/PNG/ZIP signatures, and known non-source extensions (PDF, images, archives, executables, libraries and fonts); it is not a complete format detector. Managed binary is allowed. A 1 MiB maximum applies to source content reads, managed/configuration reads, managed writes and file hashes. Oversized writes fail before destination or temp creation. This is not inventory eligibility: IP-04 can record metadata and `FILE_TOO_LARGE`; IP-05, IP-11 and IP-12 must respect the limit or introduce reviewed large-file policy. No traversal is implemented here.

`hashBytes` and `hashFile` produce `sha256:<lowercase hex>` from actual bytes without BOM or newline normalization. File hashing uses the same access and 1 MiB bounds as reading. Binary managed files are hashable; source binary files are excluded.

`atomicWrite` permits managed destinations only, with existing parents. It creates an exclusive same-directory temporary file, writes, flushes, closes and renames without deleting the original first. On failure it attempts cleanup and reports cleanup failure. Optional hooks and a narrow operation seam allow simulated OS failures in tests; callers should omit them in normal operation. Simulations cannot cover every filesystem failure. Replacement atomicity depends on filesystem rename semantics; a successful flush does not guarantee directory metadata or physical power-loss durability. Concurrent modification and hard-link limitations also apply.

`InfrastructureError` carries a stable code and `toDiagnostic()`. Important codes include `INVALID_YAML`, `DUPLICATE_YAML_KEY`, `YAML_LIMIT`, `INVALID_CONFIG`, `UNSUPPORTED_SCHEMA_VERSION`, `MISSING_CONFIG`, `INVALID_PROJECT_ROOT`, `UNSAFE_RELATIVE_PATH`, `PATH_OUTSIDE_ROOT`, `PATH_CASE_COLLISION`, `PATH_CASE_MISMATCH`, `SYMLINK_REJECTED`, `EXCLUDED_SOURCE_PATH`, `UNAUTHORIZED_PATH`, `FILE_NOT_FOUND`, `FILE_READ_FAILURE`, `FILE_TOO_LARGE`, `INVALID_UTF8`, `BINARY_SOURCE`, and `FILE_WRITE_FAILURE`. Diagnostics do not include file contents. Actual Linux and macOS execution and a clean installation remain developer verification tasks.

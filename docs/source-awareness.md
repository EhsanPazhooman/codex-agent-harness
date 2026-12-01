# Source awareness: IP-04-A implementation

IP-04-A discovery and Inventory, including R01–R04, were accepted by the project owner. IP-04-B snapshot validation and read-only comparison passed targeted independent corrective review. Final acceptance awaits successful Node 24 CI on Ubuntu, Windows and macOS and explicit developer approval; Coverage is not implemented.

## APIs and responsibilities

- `scanSourceInventory(root: ProjectRoot, scope: SourceScope, hooks?: InventoryHooks): Promise<SourceInventory>` in `source/inventory` scans read-only. Obtain the root using `resolveProjectRoot` or `discoverProjectRoot`, and use the effective `source` from `loadConfig`. Optional hooks are narrowly scoped failure-injection seams; production callers omit them. No managed state is written.
- `classifySource(path)` returns an extension hint: `csharp`, `javascript`, `typescript`, `vue`, `sql`, `json`, `yaml`, `xml`, `markdown`, `text`, or `unknown`. It does not assert syntax or review. `.csproj` is XML and `.sln` is text.
- `canonicalSourceScope` and `sourceScopeFingerprint` normalize include, exclude and development category arrays by code-unit sorting and deduplication. Omitted development categories mean all IP-02 defaults; explicit empty means none. The fingerprint hashes UTF-8 `JSON.stringify(canonicalJson({policy_version: 1, include, exclude, development_exclusions}))` using `hashBytes`. Context is omitted. Changes in policy semantics require a policy-version review.
- `validateSourceInventory(input)` validates and copies external state. `validateSourceInventoryForPersistence(input)` additionally uses `serializeYaml`. Both throw sanitized `InfrastructureError` values and neither reads source files. Schema-only validation is not complete validation.

## Traversal and scope

Traversal is sequential and iterative. Each component is checked for portable spelling and well-formed UTF-8, and case-only sibling collisions cause explicit gaps. Existing `sourceDecision`, `resolveRelative`, and `readBytes` enforce the approved security policy. The scan does not follow links or open special files. Protected and enabled development directory entries are pruned without entering them. A configured exclusion matching a directory does not necessarily cover descendants; directories are traversed regardless of direct include/exclude matches. An empty include list skips traversal. Existing case-sensitive glob and leading-dot behavior applies. No assumptions are made that a target is a Git repository.

The `complete` flag means no known discovery gaps, not that every file could be read or that a later scan will match. Directory failures, unresolved entries, invalid names, and case collisions are issues; an issue's optional path identifies a safe parent or entry and never includes an absolute root. A root enumeration failure is fatal. Per-file failures remain file observations, not directory gaps. Linked and nonregular entries are intentionally rejected and counted; their targets are not inspected. A disappeared file remains an uncertain observation. An absent inventory entry is not proof of absence under a partial scan or changed scope.

`exclusions` counts encountered entries, not files underneath pruned directories: `mandatory` and `development` count pruned entries; `configured` and `not_included` count regular file entries rejected by selection; `binary` counts known-extension or content-classified binary files; `unsafe` counts unrepresentable entries; `linked` and `nonregular` count encountered rejected entries. No protected descendants are enumerated to calculate a total. A count of zero does not establish how many descendants were hidden.

## Inventory and hashing

Version 1 has `scope`, `scope_fingerprint`, `complete`, ordered `files`, aggregate `exclusions`, and ordered `issues`. Issues are ordered by code-unit path (a missing path is the empty string), then by code; equal entries are permitted. External validation rejects descending order without sorting or mutating input. File entries have a portable relative `path`, language hint and `read_status`: `hashed`, `unreadable`, `oversized`, `disappeared`, or `unresolved`. A known `size_bytes` is optional except for `hashed`; only `hashed` has a `sha256:` hash. Unreadable and oversized eligible candidates remain present. Where content cannot be read, binary status is unknown; no content-review claim is made. Known binary extensions are excluded without a content read. The existing binary policy excludes invalid UTF-8, NUL, and selected signatures. Source bytes are read once through the 1 MiB bounded source reader and hashed without line-ending, BOM, encoding, or timestamp normalization. Bytes changing means a hash change, not necessarily a behavior change.

## State and limits

`source-inventory.schema.yaml` is registered in the fixed local schema registry. Complete validation additionally checks portable and case-ambiguous identities, effective scope and fingerprint, selection eligibility, classification, status/hash shape, exclusion/issue consistency and completeness. Validation does not establish current filesystem truth. The scan itself preserves large in-memory results without invoking the 10,000-node JSON boundary. Contract validation uses the existing bounded `canonicalJson`; a large result can therefore be usable in memory yet fail contract validation. Persistence readiness reports `NOT_PERSISTABLE` when the structure cannot pass that boundary or serialized YAML exceeds 1 MiB. The existing 64-depth and 10,000-node limits apply; a thousand ordinary file entries can exceed the node limit. No truncation, sharding, automatic write, or acceptance is performed. The intended future location is `.harness/source-inventory.yaml`.

## Security and performance

Path checks and repeated authorized resolution reduce risk but do not constitute an OS sandbox. TOCTOU replacement between checks and operations, hard links, mount boundaries, and unusual filesystem case or Unicode rules remain inherited limitations. In particular platforms without no-follow open support retain a race window. Protected-name matching is not a general secret detector. Scanning is serial, but resolution repeatedly enumerates path components and can be costly in large directories. There is no unsafe persistent path cache.

A local synthetic observation on Windows, Node v24.16.0, used 13 directories including the root, 120 files and 52,800 source bytes. It discovered and hashed 120 files in 240.98 ms. This is one measurement, not a throughput guarantee; `node tests/inventory-performance-probe.cjs` can repeat the probe.

## Handover

IP-04-B must treat this as current observations, distinguish gaps and unreadable content from established absence, compare scope fingerprints before deletion claims, and avoid automatic baseline acceptance. IP-04-C must count eligible unreadable candidates and avoid treating discovery or hashes as semantic review, and must represent unknown totals for partial discovery. Both stages must account for the existing validation and YAML limits. The Inventory API itself provides neither Snapshot nor Coverage behavior; the separate IP-04-B API is described below.

## IP-04-A-R01 corrections and absence boundary

The scan captures the caller's canonical root string before asynchronous work and uses a private validated copy throughout. Root and directory identity, link status and type are checked again after the enumeration hook; an altered root fails and an altered nested directory creates a discovery gap. These checks do not make directory enumeration atomic: replacement between the last check and the OS operation remains possible. Hard links, mounts, unusual filesystem semantics and arbitrary executable JavaScript remain outside this isolation guarantee.

An ambiguous `FILE_NOT_FOUND` from the existing resolver can mean an inaccessible parent. The scanner records `unresolved` unless a successfully resolved and enumerated parent establishes that the exact file name is absent; direct access failures are `unreadable`. This is a point-in-time observation and is not an authoritative historical deletion claim. The scope boundary copies supported own data fields through the bounded canonical JSON policy before scanning, rejects sparse arrays and ordinary accessors without invoking getters, and uses the same normalized scope for decisions and fingerprinting. Arbitrary executable proxies are not isolated.

Filename bytes are decoded as strict UTF-8 while preserving a leading U+FEFF as a filename character; they are not Unicode-normalized. This is separate from hashing content bytes, where a BOM remains part of the hash. Case-collision tests probe actual filesystem capability and run synthetic comparison checks separately; a synthetic check is not evidence that a real collision fixture ran.

The invalid UTF-8 filename and FIFO tests run independently. The filename test skips when the filesystem rejects fixture creation with `EILSEQ`; the FIFO scan runs in a time-limited child process. Both skip on Windows. The macOS CI failure at `298f02cbf697eb511afb2186106c4eb950faf15e` occurred while creating the invalid-byte fixture, before scanning. The subsequent Node 24 matrix passed in GitHub Actions run 46587421900; the project owner accepted IP-04-A and R01–R04.

`complete` does not prove that an arbitrary path is absent even in a gap-free scan. For example, a binary `a.txt` with absent `b.txt` can produce the same empty Inventory and binary count as absent `a.txt` with binary `b.txt`. Aggregate exclusions intentionally do not record protected filenames. IP-04-B must obtain authorized, path-specific absence evidence or report unresolved; Inventory membership and aggregate counts alone cannot justify `deleted`. The current 1 MiB and 10,000-node persistence limits still apply to later stages; no data is silently truncated.

After these corrections, a Windows Node v24.16.0 synthetic scan of 13 directories and 120 files (52,800 bytes) discovered and hashed all 120 files in 328.34 ms. This observation is not a performance guarantee.

## IP-04-A-R02 exceptional root integrity

Root identity is rechecked on exceptional paths as well as after successful hooks, during absence verification, and immediately before returning an Inventory, including an empty scope. A detected root replacement is fatal even if a hook or filesystem operation also reports a recoverable error. A valid root still permits ordinary per-file uncertainty and nested-directory gaps. These checks do not make filesystem operations atomic and do not change the path-specific absence limitation above. The R03 targeted independent review closed F-01 and F-02; subsequent developer acceptance covers R01–R04.

## IP-04-B design decisions

A snapshot is a caller-accepted historical baseline, never an automatic inventory promotion. Each file has an explicit nonempty, ordered set of review levels: `structural`, `dependency`, `semantic`, `traceability`. These are independent assertions by the reviewer, not inferred from hashing or each other; discovery and hashing are observations, not review levels. Traceability is not a test result. Baselines may omit any in-scope file and are therefore always potentially partial; no completeness or semantic coverage is claimed. A hash identifies the exact reviewed bytes, but cannot prove that review happened. The caller establishes the logical project identity and branch context; Git metadata is optional and is never discovered automatically. Git metadata does not prove clone identity.

### Snapshot API and comparison

`dist/source/snapshot` exports `validateSourceSnapshot`, `validateProjectContext`, and `validateSourceSnapshotForPersistence`. They accept untrusted values, return bounded canonical copies, perform no external I/O, and reject unsafe fields. The fixed schema is `schemas/source-snapshot.schema.yaml` and the registry's `validateSchemaOnly('source-snapshot', value)` checks shape only. The intended managed path is `.harness/source-snapshot.yaml`; this package supplies no loader, save or acceptance API. A caller must distinguish a proven absent baseline from every inaccessible, malformed, unsafe, oversized or unsupported state before passing `null` to comparison. Validation cannot prove that a hash or review claim describes historical review.

The required project context is `{project_id, branch}`. The project ID is a caller-assigned opaque logical identifier, not a local path or secret; the caller must establish that it belongs to the project. `branch` is a caller-supplied branch label or `null` when unknown. Optional `git_commit` is a lowercase 40- or 64-digit hexadecimal Git identifier, informational only. Unknown branch or mismatched project or branch requires re-review; a changed commit on the same established branch does not. No Git discovery or clone identification occurs. IDs and metadata must not contain secrets. Levels are lexically sorted and unique; empty sets are rejected. No baseline completeness marker is asserted.

`compareSourceSnapshot(root, scope, context, baseline[, hooks])` validates and captures inputs, scans actual bytes and returns a deterministic ordered `changes` list. Hooks are the existing narrow Inventory test hooks; they cannot supply a deletion result or bypass policy. `baseline` is a validated snapshot or `null` for proven absence. `status` is `bootstrap_required`, `rereview_required`, or `compared`. `discovery_incomplete` is `null` when no scan was performed and otherwise flags gaps. Scope mismatch or unknown/different project/branch yields no ordinary labels. The rules for matching context are:

| Baseline and current observation | Result | Meaning |
| --- | --- | --- |
| Matching hashes | `unchanged` | Same bytes at observation, no semantic claim |
| Different hashes | `modified` | Bytes differ, no behavior or rename claim |
| Current hash only | `added` | Absent from this potentially partial baseline, not proof of creation |
| Current non-hash | `unresolved` | No comparable current hash, including disappeared |
| Baseline path absent from inventory | `deleted` only on successful authorized parent probe; otherwise `unresolved` | Point-in-time absence, not atomic or historical proof |

A partial scan produces a global warning, but a directly observed hash remains comparable. Counts and completeness never prove absence. The absence probe authorizes the candidate before traversal; it resolves the immediate parent without links, checks directory and root identities before and after byte-name enumeration, and refuses case variants, invalid entries, changed or inaccessible parents. A missing parent remains unresolved. Root replacement or inaccessibility is fatal, including on exceptional paths. Evidence is not persisted or accepted from a caller. The checks do not eliminate TOCTOU races, filesystem-specific case/Unicode equivalence, mount or hard-link limitations. No scan is an atomic snapshot. Diagnostics avoid raw errors and absolute paths.

Readiness applies the existing 1 MiB YAML, depth 64 and 10,000-node bounds; it never truncates. `INVALID_CONTRACT`, `UNSUPPORTED_SCHEMA_VERSION`, and `NOT_PERSISTABLE` distinguish invalid values, unsupported versions and resource-bound persistence failures. Large inventories or snapshots require a future reviewed storage policy. No coverage calculation, baseline writing, semantic accuracy, test verification, rename detection, or knowledge update is implemented.


### IP-04-B-R01 correction (targeted independent review approved)

Comparison retains Inventory discovery issues when deciding whether absence is provable. An issue without a path affects all absence claims; otherwise a component-aware ancestor or descendant overlap makes the affected candidate unresolved. Unrelated paths can still be hashed or independently proven absent. Directory enumeration alone is insufficient: after authorized, exact-byte and case-variant checks, the probe performs a no-follow metadata lookup of the candidate. Only ENOENT together with the other checks can establish absence; an existing filesystem alias, EACCES or another error remains unresolved. The parent and root are rechecked around the observation. This narrows false deletion claims but cannot remove races or filesystem equivalence and permission limitations. No Inventory schema or public comparison signature changed.

The independent R01 review closed F-01, F-02 and F-03 and approved preparation of the checkpoint commit. Under an unprivileged Linux user, the full suite passed 111/111 with no skips on Node 22.16.0. This targeted review is not final developer acceptance or a comprehensive security audit; the Node 24 Ubuntu, Windows and macOS CI gate on the checkpoint and explicit developer approval remain outstanding. See `reviews/IP-04-B-R01-REVIEW.md`.

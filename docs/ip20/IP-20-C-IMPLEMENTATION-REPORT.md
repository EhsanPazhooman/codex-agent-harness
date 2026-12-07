# IP-20-C — Discovery & Analyzer Scalability

## Decision

**ARCHITECTURE DECISION REQUIRED.** The filesystem and hashing changes are implemented and measured. Discovery meets the 50,000-file inventory engineering goals on this Windows host. The existing analyzer remains bounded at 500 candidates and the real production graph/index path retains the accepted Legacy ceilings. Removing those gates safely requires a jointly admitted analyzer, graph, inventory and publication capacity vector. No production publication expansion is enabled.

## Checkpoint and accepted work

| Item | Value |
| --- | --- |
| Checkpoint HEAD | `67d9cd2e8b829925a0730ffbae17ad569b95a8c8` |
| Checkpoint tree | `recorded in IP-20-C review bundle manifest` |
| Audited parent | `d1f92a769576242c41b0d8cac98e2add32457fcb` |
| Accepted R01 archive SHA-256 | `efaff3b95b66a797f721d8fc248b501bd524cdc76ac6557e5808fc759ed2d035` |
| Accepted R01 patch SHA-256 | `af971af9c89f761361b6fbc4e038419f45510bdc9819e0b353c38a84b88d017e` |
| Local npm tarball SHA-256 | `8716d588406fe71b810a27509c4edb7bb658409be9411faee176c213b4f75d0d` |

The accepted cumulative diff contains 48 unique scoped paths: 12 benchmark files, 10 documentation files, 24 production source files and two test files. The existing local tarball is a separate preserved file. The supplied R01 archive and patch digests are recorded from the acceptance handoff; those two files were not present in this checkout for independent rehash. The accepted reports and cumulative path set were checked, and the tarball digest matches `BASELINE-IDENTITY.md`. No accepted storage experiment was reopened. The IP-20-C patch changes 14 paths: 10 source files, two documentation files, one test file and one benchmark fixture.

## Implementation and safety

`DirectoryObservationIndex` is operation-scoped. It stores exact names and folded-name groups for each observed relative directory together with device, inode, nanosecond mtime and ctime. A cache hit first verifies the live directory identity and change stamp. A mismatch falls back to fresh enumeration; a stale listing is never permanent authority. The ordinary `resolveRelative` API remains uncached unless a caller explicitly supplies the index.

Inventory traversal now builds folded collision counts once per enumerated directory instead of filtering the complete name list once per entry. It retains raw-byte filename validation, exact spelling, collision reporting, exclusions, special-file checks, root identity checks and symlink/junction rejection. Before a child stat, the traversed parent identity is rechecked. Reads still pass through the guarded file boundary with the enumerated file identity. The test hook invalidates the local listing after it runs so existing injected read-boundary races retain their meaning.

Inventory hashes source bytes with a fixed 64 KiB buffer and incremental SHA-256. A streaming fatal UTF-8 decoder, NUL check and binary signature check preserve the previous source classification. The implementation verifies the open handle identity, the initial and final size/timestamps, and the final path identity; it refuses over-limit files before content reads and detects growth, truncation and replacement. `readBytes` now allocates from the actual stat size plus one detection byte instead of always allocating the per-file maximum. Per-file limits remain unchanged.

The analyzer already parses files sequentially with shared project counters, retains occurrences, and resolves imports afterward against the complete observed inventory and one TypeScript configuration. It does not construct independent dependency islands. The existing production resolver maintains TypeScript module-resolution profiles, Vue virtual-source identity, exact and folded membership maps, cross-directory edges, deterministic ordering, and edge/evidence aggregation. C maps its current file, byte, AST, symbol, occurrence, output, SFC, resolver and import-edge ceilings to central Legacy resources; the values are unchanged. This is accounting centralization, not a batching expansion.

The graph capacity probe used the actual `buildAnalyzedGraph` and `buildNodeIndex` implementations. The successful heavier run admitted 1,001 indexed nodes and 749 merged edges. A denser graph refused at the existing `ANALYZER_LIMIT` boundary. These probes are not synthetic endpoint catalogs and do not authorize a larger production index.

## Baseline-comparable inventory measurements

Measurements used the accepted deterministic IP-20-A fixture generator, Node 24, 384 MiB old-space, a 768 MiB RSS watchdog, 100 ms supervisor polling and the accepted inventory timeout settings. The 50k distributed comparison has three exploratory repetitions; values are individual runs, then median and maximum. No p95 is inferred from three samples. RSS is child process high-water. Heap and external memory are telemetry samples.

| Layout | Files | Wall seconds | Peak RSS MiB | Heap used MiB | External MiB | `readdir` calls / entries | Hash opens / reads | Analyzed bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Distributed | 1,000 | 2.52 | 88.0 | 42.0 | 3.7 | 13 / 1,013 | 1,000 / 2,000 | 72,814 |
| Dense | 1,000 | 2.02 | 88.0 | 36.1 | 4.3 | 2 / 1,002 | 1,000 / 2,000 | 72,670 |
| Distributed | 5,000 | 10.28 | 98.3 | 41.3 | 5.5 | 55 / 5,055 | 5,000 / 10,000 | 372,987 |
| Dense | 5,000 | 7.66 | 97.6 | 40.2 | 6.8 | 2 / 5,002 | 5,000 / 10,000 | 372,075 |
| Distributed | 10,000 | 19.94 | 117.5 | 31.1 | 8.4 | 107 / 10,107 | 10,000 / 20,000 | 748,202 |
| Dense | 10,000 | 14.81 | 115.2 | 46.6 | 12.1 | 2 / 10,002 | 10,000 / 20,000 | 746,326 |
| Distributed | 50,000, run 1 | 97.36 | 235.5 | 92.8 | 31.4 | 527 / 50,527 | 50,000 / 100,000 | 3,825,848 |
| Distributed | 50,000, run 2 | 97.25 | 235.4 | 92.8 | 30.7 | 527 / 50,527 | 50,000 / 100,000 | 3,825,848 |
| Distributed | 50,000, run 3 | 97.97 | 238.1 | 92.8 | 26.5 | 527 / 50,527 | 50,000 / 100,000 | 3,825,848 |
| Dense | 50,000 | 70.28 | 215.5 | 93.1 | 33.8 | 2 / 50,002 | 50,000 / 100,000 | 3,816,236 |

The 50k distributed median is **97.36 seconds**, maximum **97.97 seconds**, and maximum peak RSS **238.1 MiB**. All three admitted 50,000 records. Dense 50k admitted in 70.28 seconds at 215.5 MiB. Both engineering goals (about 150 seconds and at most 512 MiB) were met on these trials; they remain goals, not host-independent guarantees.

The accepted baseline distributed 1k scan returned about 227,420 directory entries; dense 1k returned about 2,005,010. Its 50k distributed scan took 256.85 seconds, made 405,181 `readdir` calls and returned 14,823,060 entries. The final 50k distributed scan made 527 calls and returned 50,527 entries. This removes repeated enumeration; the remaining high syscall counts are path identity checks (`710,424` `lstat` and `304,688` `realpath` calls at 50k). Streaming hashing reduces retained source buffers, while the inventory DTO and its path/hash strings still dominate retained heap.

## Heavier TypeScript/Vue workload

`benchmarks/ip20/c-heavy-workload.cjs` creates 500 realistic TS and Vue candidates across 20 directories, a TS config, 28 typed validation branches per TS file, Vue SFC scripts/templates, cross-directory imports and roughly 3.5 MB of source. It scans, analyzes, resolves imports globally, and builds the actual production index and merged graph under a 384 MiB old-space process.

| Run | Total seconds | Discovery ms | Analysis ms | Peak RSS MiB | Files parsed | AST nodes | Symbols | Import outcomes/edges | Graph nodes/edges |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 7.41 | 1,259 | 6,150 | 156.7 | 500 | 112,863 | 500 | 249 / 249 | 1,001 / 749 |
| 2 | 7.65 | 1,248 | 6,402 | 156.4 | 500 | 112,863 | 500 | 249 / 249 | 1,001 / 749 |
| 3 | 7.47 | 1,259 | 6,208 | 156.4 | 500 | 112,863 | 500 | 249 / 249 | 1,001 / 749 |

Median total was 7.47 seconds; maximum was 7.65 seconds. A separate 500-file AST-heavy variant refused at the existing AST ceiling. A denser dependency variant refused at the graph resource boundary. Existing regression tests independently prove 500 candidates are admitted and candidate 501 is refused before opening source. Thus these results validate the current 500-file envelope and global cross-directory relationships; they do not prove scale beyond it.

## PortalFullApp laboratory result

The benchmark runner copied the available original project into isolated scratch space and used its original source scope, configured exclusions, development exclusions and mandatory exclusions. The project copy's before/after endpoint digest matched exactly; zero endpoints were added, removed or changed. No PortalFullApp command, business operation or database was run.

Discovery completed with no issues in 4.39 seconds internal time (4.84 seconds supervised), 1,011 fully hashed rows, 2,682,592 source bytes, 2,822 physical files and 619 directories. Inventory shape was 11,179 structured visits, depth 3 and 216,231 compact JSON bytes. Peak RSS was 95.2 MiB. The read-only Harness Bootstrap Prepare returned `NOT_PERSISTABLE`; this first prevents downstream analysis because the Legacy Inventory validator admits 10,000 canonical visits. A direct analyzer probe also returns `ANALYZER_LIMIT` at intake preflight for that same oversized inventory shape. The exact next blocker is therefore the current Legacy inventory structured-node/persistence gate, before source parsing or graph generation. The run does not demonstrate Bootstrap success.

## Central capacity and remaining decisions

The central Legacy analyzer vector now records 500 files, 16 MiB source bytes, 250,000 AST nodes and directory entries, 1,000 symbols and diagnostics, 2,000 occurrences, 1 MiB result bytes, 1,000 import edges, 100,000 resolver callbacks and the current Vue budgets. The code consumes these registered Legacy values; no ceiling is raised.

The smallest justified architecture decision is a coherent, explicitly laboratory-only capacity vector for source inventory intake, analyzer work, the actual owned node index, graph documents and output. It needs one-over refusals and enough resource headroom to prove the 50k target while retaining global TS config/module resolution, exact path identity, unsupported-language reporting, deterministic symbols, edge deduplication and evidence/origin merging. Keep production defaults Legacy until a later release activation. No database, sharding, persistent schema, canonical representation, journal, fingerprint-domain or storage-policy change is part of this proposal.

IP-20-D still owns transaction, writer/readback/recovery policy binding, publication sequencing and CLI diagnostics. IP-20-E still owns full cross-platform validation, supported-host filesystem behavior and release-candidate checks. The IP-19 package-reference checks were not modified; IP-20-E must update their reviewed release-candidate identity on the exact candidate. The accepted bounded YAML writer/recovery integration dependencies remain with D.

## Focused validation and ownership

`npm run typecheck` and `npm run build` passed. The focused run of the new scalability test, inventory and path safety suites, analyzer boundary/Vue suites, and accepted IP-20-B/R01 suites completed **147 tests: 140 passed, 7 capability skips, 0 failures**. The Windows skips cover links, raw invalid-byte names and case-only collisions; assertions and skip gates were not changed. No full 505-test regression was run.

The developer owns Git staging, commits and pushes. The review ZIP contains the incremental patch, exact changed-file hashes, benchmark raw outputs, PortalFullApp receipt, focused test receipt and a SHA-256 evidence manifest. No Git staging, commit, push, tag or publication command was run.

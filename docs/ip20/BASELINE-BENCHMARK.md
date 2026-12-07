# Core-first v0.1.0 capacity baseline

The largest successful full Bootstrap Prepare in these fixtures was 905 files. Its inventory contained 9,998 nodes and serialized to 180,736 YAML bytes. At 906 files the inventory used 10,009 nodes and Bootstrap refused. The ceiling follows this fixture's row and scope shape. PortalFullApp's larger scope produced a slightly lower structural file-count ceiling.

## Workloads

The source matrix uses deterministic xorshift32 starting at `0x020a2026`. Every ten files include two TS, one JS, one Vue SFC, one inert C# record, one inert SQL statement, and one each JSON, Markdown, CSS and text. TS/JS/Vue files include declarations and a relative import to a prior group or the first source unit. The distributed layout puts 100 sequential files per leaf, 20 leaves per parent with shallower coverage for partial groups. The dense layout puts all source files under one `src` directory. Layout affects relative import text and path lengths. Source scope is `src/**` and uses standard development and mandatory exclusions. The measured project has one additional top-level harness config outside that scope. Fixture generator output contains the exact source digest, byte total, extension counts and leaf-directory count.

Each domain unit adds five Knowledge records (Requirement, Feature, Entity, Table and Mapping) plus four semantic edges, one evidence item with primary and input references, and a known valid database mapping. The initial project record is shared. The evidence item appears in both its Requirement and one semantic edge. Groups use a standalone 40-file source tree so independent operations can be reached through production validators. The domain probe adds real Bootstrap preparation and candidate validation without authorization or publication. It exercises Knowledge indexing, Evidence, Requirement fingerprint and verification, graph validation/merge/index/BFS, offline database integrity, source Coverage, Context and Impact. The 905/906 control uses actual separately generated projects.

## Core matrix

Times are seconds. Scan time is measured inside the independent production inventory call. CLI wall time includes launch and supervisor polling. RSS is process high-water with MiB rounded. A timeout row refers to the supervisor; the displayed duration includes termination. Node and compact JSON are measured from a returned inventory DTO. YAML bytes are exact only for admitted serialization.

| Layout / files | Source bytes | Scan / cutoff | Nodes | Compact JSON bytes | Inventory worker RSS MiB | Bootstrap Prepare / cutoff |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Distributed 40 | 2,751 | 0.22 | 483 | 7,438 | 108 | 1.51 s, exit 0 |
| Distributed 100 | 7,015 | 0.39 | 1,143 | 18,010 | 136 | 2.53 s, exit 0 |
| Distributed 500 | 36,244 | 1.79 | 5,543 | 88,490 | 153 | 9.27 s, exit 0 |
| Distributed 1,000 | 72,814 | 3.43 | 11,043 | 176,590 | 86 | 4.33 s, exit 1 |
| Dense 1,000 | 72,670 | 3.64 | 11,043 | 170,590 | 108 | 4.55 s, exit 1 |
| Distributed 5,000 | 372,987 | 16.86 | 55,043 | 883,504 | 101 | 18.03 s, exit 1 |
| Dense 5,000 | 372,075 | ~40, timed out | — | — | 71 | ~40 s, timed out |
| Distributed 10,000 | 748,202 | 41.44 | 110,043 | 1,767,654 | 138 | 53.19 s, exit 1 |
| Dense 10,000 | 746,326 | ~40, timed out | — | — | 89 | ~40 s, timed out |
| Distributed 50,000 | 3,825,848 | ~140, timed out | — | — | 148 | ~140 s, timed out |
| Dense 50,000 | 3,816,236 | ~40, timed out | — | — | 178 | ~40 s, timed out |

Every completed inventory from 1,000 upward had all source files eligible, discovered, hashed and recorded. Every completed CLI refusal in the matrix returned `NOT_PERSISTABLE`, stdout line `{"ok":false,"data":null,"warnings":[],"errors":[{"code":"NOT_PERSISTABLE","message":"Project data exceeds a persistence constraint."}]}` plus LF, and empty stderr. Inventory persistence separately reported `Inventory exceeds persistent structured-data limits or is unsupported.` Direct analysis reported `ANALYZER_LIMIT` at inventory admission. This differs from a CLI refusal from a later analyzer stage. In this workload 10,000 entries already produce compact JSON larger than 1 MiB, but canonical structured nodes are checked earlier. Exact 50k admission requires a larger complete pipeline than either raw scan or generated workload can establish.

At 1,000 files, the inventory worker processed 227,420 returned `readdir` entries distributed and 2,005,010 dense, each with 1,000 opens. The timed-out dense 10k run had already processed over 37 million returned entries as of its last telemetry sample and completed only about 1,884 opens. Those opens are progress counters, with a possible in-flight operation. Neither is an inventory count. Three admitted matrix workloads emitted 8,423, 20,375 and 100,055 YAML bytes and 31, 79 and 399 structural edges respectively. Their separate analyzer reports included 16, 40 and 200 observed graph symbols, respectively, and 24, 60 and 300 unsupported files. Structural coverage candidates were 12, 30 and 150. Dependency coverage candidates were 11, 29 and 149. Project report success does not imply semantic or traceability review.

The 905-file control produced 364 observed symbols, 727 structural edges, 541 unsupported files, 273 structural candidates and 272 dependency candidates. Its Bootstrap exited 0 with a 623,231-byte receipt. At 906 files persistence refused before analysis and CLI exited 1. These controls ran during an extended matrix execution period, so their wall clocks are not used in performance comparisons.

The separate distributed 50,000-file retry used a 330-second bound for inventory only. All 50,000 files were discovered, admitted to the inventory and hashed. The scan completed in 256.85 seconds (257.66 seconds supervised) with 188,022,784 bytes peak RSS. Its 550,043 nodes use 55.0 times the structured-node allowance, and the compact JSON projection was 8,876,049 bytes. The worker observed 405,181 asynchronous directory listings returning 14,823,060 entries, 50,000 opens and 100,000 handle reads. The unchanged persistence validator returned `NOT_PERSISTABLE`, and the analyzer independently returned `ANALYZER_LIMIT` at intake. The worker's exit 0 means the measurement completed. The extended retry did not execute Bootstrap Prepare, which had already timed out at that size in the matrix.

## Domain and CLI probes

| Groups | Knowledge records | Requested edges | Proposal JSON bytes | Graph YAML bytes | Candidate report bytes | Outcome |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 6 | 4 | 2,837 | 956 | 15,031 | All independent operations reached |
| 25 | 126 | 100 | 62,616 | 23,244 | 91,743 | All independent operations reached |
| 100 | 501 | 400 | 249,449 | 92,909 | 331,455 | All independent operations reached |
| 199 | 996 | 796 | 496,058 | — | — | Knowledge admitted. Graph returned `GRAPH_LIMIT`. Candidate returned `INVALID_CONTRACT`. |
| 200 | 1,001 | 800 | 498,549 | — | — | Knowledge index and node setup returned `KNOWLEDGE_LIMIT`. Candidate returned `BOOTSTRAP_LIMIT`. |
| 501 | 2,506 | 2,004 | 1,248,337 | — | — | Knowledge and candidate refused as above. The separate 1,002-reference evidence evaluation returned `EVIDENCE_LIMIT`. |

At 100 units the candidate's YAML artifacts totaled 256,318 bytes. Its one-feature Context and Impact results were 4,483 and 3,697 JSON bytes. The domain process took about 2.41 s supervised and peaked at about 167 MiB RSS. Each operation has its own wall time and exact output or sanitized result in the raw evidence. Project counts, traversed nodes, examined edges and verification details are present where a return was available. Steps requiring a valid upstream graph are absent after a refusal.

The small read-only CLI controls ran actual packaged `init --preview`, installation Doctor, Native preview, update preview, migrate preview, Sync Prepare and both recovery inspections. Init and Doctor returned normally. The Native diagnostic explicitly kept execution blocked with `NATIVE_BINDING_UNVERIFIED`. Update/migrate previews returned transport success and `data.status: refused` for the uninstalled root. Sync refused with `BOOTSTRAP_REQUIRED`. Recovery inspection refused with `RECOVERY_REQUIRED` and `INSPECT_TRANSACTION_STATE`. All command endpoints remained unchanged. These controls verify reachable command boundaries. An accepted large baseline is needed to benchmark real incremental and recovery success paths, and no transaction was authorized by this audit.

## Measurement and rerun

- The supervisor uses one new Node process per operation, a 384 MiB V8 old-space cap, a 768 MiB observed-RSS stop, a 20 MiB output stop and per-run wall timeouts. Its 100 ms poll makes process stop and wall measurements approximate. OS process RSS high-water comes from Windows PSAPI or Linux `VmHWM` where available, with Node `process.resourceUsage().maxRSS` as a child recorded measure. Child heap, external and array-buffer samples are maxima over a 500 ms interval and process exit and are lower bounds. OS and process RSS values can differ. The watchdog is periodic, and the old-space cap applies to part of V8 memory.
- Instrumentation wraps selected asynchronous `fs/promises` entry points and `FileHandle.read` in the benchmark process. Returned `readdir` entry counts are exact for completed instrumented calls. `opendir` entry yields and kernel syscalls are not counted by this wrapper. Record timing includes instrumentation overhead. Analyzer native counters appear in successful CLI receipts. For a killed run, child telemetry is the last readable sample, and no Harness error code is inferred from the process exit.
- The scanner, parse/serialize and candidate use their normal APIs. The node walk for returned DTOs counts containers, mapping keys and values without altering admission. Compact JSON bytes represent a measurement of the inventory projection, not a persisted artifact. Behind the raw diagnostics, absent YAML data indicates refusal before successful emission. This benchmark uses one observation per cell with ambient filesystem cache and host activity. The independent lanes had some temporal overlap late in the matrix. Runs are descriptive observations and do not establish p95 or a successful end-to-end scaling limit.
- The supplied sources and synthetic content are never executed. Probe fixtures, package extraction and generated raw evidence stay in disposable or outside-repository paths. Raw JSON duplicates small stdout as parsed and serialized form for audit. Paths to the local scratch directory and tooling may appear as placeholders. Large outputs over 1 MiB retain size and exit status; all Portal outputs and refusal texts are present.

From the checkout, with a trusted Node 24 executable and locally extracted v0.1.0 package, use:

```powershell
python -B benchmarks/ip20/run.py --package <package-dir> --deps node_modules --out <matrix-json> --portal ../portalfullapp --archive ../portalfullapp.zip
python -B benchmarks/ip20/run_domain.py --package <package-dir> --deps node_modules --out <domain-json>
python -B benchmarks/ip20/run_controls.py --package <package-dir> --deps node_modules --out <controls-json>
python -B benchmarks/ip20/run.py --package <package-dir> --deps node_modules --out <extended-json> --lane matrix --size 50000 --layout distributed --scan-only --inventory-timeout 330
```

Use the supplied `benchmark-results.json` and the [PortalFullApp reproduction](PORTALFULLAPP-REPRODUCTION.md) for precise timings, process measurements, statuses and evidence boundaries.

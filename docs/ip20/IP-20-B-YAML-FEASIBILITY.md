# IP-20-B YAML feasibility and artifact capacity

The guarded readbacks admitted the 10,000-row Inventory and Snapshot workloads under a 384 MiB V8 old-space cap. Three earlier attempts each at 50,000 Inventory rows, Snapshot rows and structural edges exhausted the process heap. The final implementation refuses those workload shapes before YAML emission or composition. Direct reader-only probes reproduced the refusal against exact encoded YAML bytes in a fresh process.

## Method

- Node 24.16.0 and yaml 2.9.1 on Windows 10 Enterprise, x64, Ryzen 7 6800H, 16,371,478,528 bytes host RAM. The supervisor uses the accepted IP-20-A process settings of 384 MiB V8 old space, 768 MiB polled RSS stop and 20 MiB output stop. Each artifact operation has a 75-second deadline. Windows PSAPI and Node high-water RSS are recorded where present.
- Each cell used three processes with a new scratch directory per repetition. These are exploratory timings with ambient host activity. The final probes and selected focused tests overlapped during part of the run. The same watchdog settings apply across runs. Median and maxima describe the three observed values.
- Source-shaped DTOs use sorted paths with depth, multibyte and non-BMP text in paths or record text, explicit hashes, and realistic field density. Snapshots include all four review levels. The graph workload contains structural imports and semantic feature-to-file links with Evidence. Evidence carries a primary and an additional input reference. Knowledge samples include an independently scaled collection of Requirements with multi-line, quoted, escaped and multilingual fields. The heavier single record emits 4,441 bytes.
- Canonical validation, schema and domain admission, lexical pre-admission, library parse/composition, library emission, serialization, scratch I/O and typed readback have separate timed stages in the raw results. Wrappers record AJV validator time independently of canonical cloning and domain checks. Stage timings nest. The aggregate for the Knowledge collection instruments per-record AJV calls and total index time without retaining a memory sample per record. The derived cache has no independent published JSON Schema; its case measures canonical persistence only.
- Stage completion samples distinguish V8 used heap, process RSS and external memory. Supervisory and Node RSS are process-level high-water. Synchronous heap peaks between snapshots, allocation attribution between CST and AST, and parser-only peak RSS are unavailable. A missing child result on a killed or aborted process is recorded as incomplete. None of these timings covers filesystem source discovery, analyzer computation, applying a candidate, or transaction recovery.

## Measurements

Cells containing measurements display the three samples, then median and maximum. Wall time is supervised seconds and RSS is MiB. Encoded byte counts are exact for admitted outputs. The reader controls report the exact encoding sizes of refused shapes.

| Workload | Count | Exact encoded bytes | Outcome | Wall s | Peak RSS MiB |
| --- | ---: | ---: | --- | --- | --- |
| inventory | 1,000 | 272,455 | Round trip | 0.91/0.92/0.91 · 0.91 · 0.92 | 107.0/116.6/116.8 · 116.6 · 116.8 |
| inventory | 5,000 | 1,362,855 | Round trip | 1.72/1.72/1.72 · 1.72 · 1.72 | 249.6/258.0/249.2 · 249.6 · 258.0 |
| inventory | 10,000 | 2,726,055 | Round trip | 2.73/2.83/2.83 · 2.83 · 2.83 | 316.4/317.9/318.9 · 317.9 · 318.9 |
| inventory | 50,000 | — | Refused at `storage.inventory.parser_nodes` | 2.53/2.42/2.53 · 2.53 · 2.53 | 265.8/268.8/264.9 · 265.8 · 268.8 |
| snapshot | 1,000 | 302,946 | Round trip | 0.81/0.81/0.81 · 0.81 · 0.81 | 114.8/117.0/116.5 · 116.5 · 117.0 |
| snapshot | 5,000 | 1,513,346 | Round trip | 1.83/1.72/1.83 · 1.83 · 1.83 | 245.1/245.1/249.7 · 245.1 · 249.7 |
| snapshot | 10,000 | 3,026,346 | Round trip | 2.92/2.92/2.92 · 2.92 · 2.92 | 340.8/340.1/326.8 · 340.1 · 340.8 |
| snapshot | 50,000 | — | Refused at `storage.snapshot.parser_nodes` | 2.62/2.62/2.62 · 2.62 · 2.62 | 286.2/286.0/286.0 · 286.0 · 286.2 |
| knowledge record | 1 | 4,441 | Round trip | 0.50/0.52/0.52 · 0.52 · 0.52 | 76.8/77.2/76.8 · 76.8 · 77.2 |
| knowledge collection | 1,000 | 1,705,290 | In-memory index and detached records | 0.91/0.91/0.91 · 0.91 · 0.91 | 95.5/95.8/95.9 · 95.8 · 95.9 |
| knowledge collection | 5,000 | 8,530,890 | In-memory index and detached records | 1.92/2.02/2.02 · 2.02 · 2.02 | 148.3/148.7/144.9 · 148.3 · 148.7 |
| knowledge collection | 10,000 | 17,062,890 | In-memory index and detached records | 3.33/3.42/3.42 · 3.42 · 3.42 | 244.0/246.1/239.4 · 244.0 · 246.1 |
| knowledge index | 1,000 | 112,964 | Round trip | 0.61/0.61/0.61 · 0.61 · 0.61 | 93.9/93.8/93.4 · 93.8 · 93.9 |
| knowledge index | 10,000 | 1,147,964 | Round trip | 1.42/1.42/1.42 · 1.42 · 1.42 | 248.4/248.0/249.2 · 248.4 · 249.2 |
| semantic graph | 1,000 | 872,719 | Round trip | 1.11/1.11/1.20 · 1.11 · 1.20 | 172.6/182.1/207.6 · 182.1 · 207.6 |
| semantic graph | 5,000 | 4,367,919 | Round trip | 3.23/3.24/3.22 · 3.23 · 3.24 | 377.8/378.2/377.7 · 377.8 · 378.2 |
| semantic graph | 10,000 | — | Refused at `storage.semantic_graph.parser_nodes` | 1.31/1.31/1.41 · 1.31 · 1.41 | 245.3/245.0/244.9 · 245.0 · 245.3 |
| structural graph | 1,000 | 312,229 | Round trip | 0.81/0.80/0.81 · 0.81 · 0.81 | 114.8/115.8/101.2 · 114.8 · 115.8 |
| structural graph | 10,000 | 3,122,029 | Round trip | 2.61/2.62/2.62 · 2.62 · 2.62 | 338.5/338.4/338.7 · 338.5 · 338.7 |
| structural graph | 50,000 | — | Refused at `storage.structural_graph.parser_nodes` | 2.11/2.12/2.12 · 2.12 · 2.12 | 259.9/261.1/260.7 · 260.7 · 261.1 |
| evidence | 1,000 | 595,200 | Round trip | 0.91/0.91/0.91 · 0.91 · 0.91 | 135.8/137.0/133.1 · 135.8 · 137.0 |
| evidence | 5,000 | 2,976,000 | Round trip | 2.12/2.11/2.02 · 2.11 · 2.12 | 302.8/302.8/303.6 · 302.8 · 303.6 |
| evidence | 10,000 | — | Refused at `storage.evidence.parser_nodes` | 0.92/0.80/0.91 · 0.91 · 0.92 | 144.7/145.0/144.7 · 144.7 · 145.0 |

### Selected operation stages

Each cell is milliseconds, with three samples followed by median and maximum. AJV is the sum of validator calls measured within the named schema and readback phases. Schema and domain timing includes canonical cloning and contract checks.

| Case | Canonical | Schema and domain | AJV | Emitter | Lexer on read | Composer | Readback |
| --- | --- | --- | --- | --- | --- | --- | --- |
| inventory 1,000 | 17.8/7.1/6.8 · 7.1 · 17.8 | 77.5/59.9/59.6 · 59.9 · 77.5 | 5.1/4.5/4.3 · 4.5 · 5.1 | 44.0/33.4/34.7 · 34.7 · 44.0 | 29.4/22.3/20.3 · 22.3 · 29.4 | 77.9/71.0/66.0 · 71.0 · 77.9 | 189.5/155.3/145.9 · 155.3 · 189.5 |
| inventory 5,000 | 31.8/32.7/31.1 · 31.8 · 32.7 | 189.7/178.8/181.6 · 181.6 · 189.7 | 15.4/15.3/15.2 · 15.3 · 15.4 | 130.4/130.5/123.3 · 130.4 · 130.5 | 90.5/93.8/90.5 · 90.5 · 93.8 | 288.0/330.7/295.0 · 295.0 · 330.7 | 650.7/651.6/691.8 · 651.6 · 691.8 |
| inventory 10,000 | 54.5/55.0/54.8 · 54.8 · 55.0 | 344.2/337.4/377.1 · 344.2 · 377.1 | 28.1/33.0/27.3 · 28.1 · 33.0 | 235.9/245.1/230.4 · 235.9 · 245.1 | 188.1/180.6/177.2 · 180.6 · 188.1 | 628.5/645.6/656.5 · 645.6 · 656.5 | 1250.1/1292.6/1245.4 · 1250.1 · 1292.6 |
| snapshot 10,000 | 57.6/68.4/64.8 · 64.8 · 68.4 | 363.1/359.2/356.7 · 359.2 · 363.1 | 22.7/23.5/22.3 · 22.7 · 23.5 | 240.6/228.8/224.7 · 228.8 · 240.6 | 217.3/212.5/206.8 · 212.5 · 217.3 | 661.1/662.0/684.8 · 662.0 · 684.8 | 1337.1/1357.6/1352.6 · 1352.6 · 1357.6 |
| semantic graph 5,000 | 85.7/91.1/86.2 · 86.2 · 91.1 | 235.8/214.8/219.3 · 219.3 · 235.8 | 40.3/35.9/37.8 · 37.8 · 40.3 | 358.9/353.3/345.6 · 353.3 · 358.9 | 227.3/236.1/235.5 · 235.5 · 236.1 | 822.0/827.2/797.7 · 822.0 · 827.2 | 1539.8/1541.2/1520.1 · 1539.8 · 1541.2 |
| structural graph 10,000 | 60.0/63.1/63.8 · 63.1 · 63.8 | 190.7/200.1/194.8 · 194.8 · 200.1 | 22.2/22.4/22.6 · 22.4 · 22.6 | 251.3/245.2/251.6 · 251.3 · 251.6 | 180.5/183.5/183.9 · 183.5 · 183.9 | 633.6/626.7/623.5 · 626.7 · 633.6 | 1184.4/1182.6/1184.3 · 1184.3 · 1184.4 |
| evidence 5,000 | 60.7/61.0/64.7 · 61.0 · 64.7 | 67.2/66.5/67.5 · 67.2 · 67.5 | 19.0/19.2/18.6 · 19.0 · 19.2 | 216.5/228.5/218.2 · 218.2 · 228.5 | 149.9/154.0/144.6 · 149.9 · 154.0 | 562.7/515.4/500.6 · 515.4 · 562.7 | 970.8/913.2/890.6 · 913.2 · 970.8 |

## Oversized wire, readback and early refusal

Separate fixture producers wrote the exact pinned YAML serializer output for validated 50,000-row DTOs into disposable scratch files. A fresh reader alone received each file and ran the real resource pre-admission. This fixture producer uses the existing representation without admitting it to managed storage. All nine readers refused with `YAML_LIMIT` and a typed `parser_nodes` lower bound. No reader called the YAML composer. The original process-abort evidence is kept alongside the guarded runs.

| 50,000-unit case | Exact wire bytes | Reader lexer ms | Reader peak RSS MiB | Earlier full round-trip peak RSS MiB |
| --- | ---: | --- | --- | --- |
| inventory | 13,629,255 | 285.4/274.8/257.7 · 274.8 · 285.4 | 130.0/122.7/130.1 · 130.0 · 130.1 | 561.9/562.0/562.1 · 562.0 · 562.1 |
| snapshot | 15,130,346 | 310.0/312.6/316.6 · 312.6 · 316.6 | 136.1/135.4/135.7 · 135.7 · 136.1 | 561.0/562.8/562.5 · 562.5 · 562.8 |
| structural graph | 15,610,029 | 261.6/273.3/275.1 · 273.3 · 275.1 | 134.4/134.0/134.0 · 134.0 · 134.4 | 566.1/566.4/567.1 · 566.4 · 567.1 |

Each 10,000-row inventory contributes 110,043 structured visits under this scope; at 50,000 that reaches 550,043. The corresponding snapshot with all four review levels contributes 550,027 visits at 50,000. The structural graph with no Evidence uses 550,005 visits at 50,000 edges. Semantic Evidence increases per-edge visits and wire size. Width, syntax and depth guards are distinct from these structural totals.

The 150,000-node laboratory composer guard is a conservative experimental admission point between the successful 10,000-file shapes and the heap-failing 50,000-file shapes. Its cost also differs by artifact and input shape. The initial benchmark used only the wider artifact node and lexical-token gates. Its process-abort output does not attribute the failure to a specific allocator or phase. The intermediate guarded run applied the composer cap during lexical preflight, after emission, and captured the larger exact encoded sizes. The final writer applies it during canonical capture too, before invoking the emitter. The guard is a logical safety bound. The process supervisor supplies the external memory protection.

Three malformed runs exercised duplicate keys (including an escaped spelling), aliases, anchors, tags, unsafe keys, excess mapping entries, deep compact sequences, scalar and token ceilings and a malformed tail. Early lexical cases refused before document construction. Duplicate keys and unsafe map keys were rejected by strict construction or AST validation. Existing-regression and new tests cover accessor, proxy, cyclic/non-DTO input, exact bytes and one-over, Legacy depth and node limits, policy override validation, shared budgets and closed publication.

## Values and downstream constraints

| Resources | Legacy | Laboratory values and observed disposition | Dependencies and production decision |
| --- | --- | --- | --- |
| Inventory and Snapshot | 1 MiB, 10,000 visits, depth 64 | 1k/5k setting 8 MiB / 320k visits / 6k sequence entries / 1.8M lexer tokens; 10k setting 16 MiB / 500k / 12k / 3.2M. 50k setting 32 MiB / 800k / 60k / 4.5M reaches the independent composer guard. | Canonical bytes, per-class reader/writer, analyzer and managed image limits must agree. Release values and ceilings undecided. |
| Library composer, mapping width, scalar and depth | Byte-gated legacy parser, 10k post-parse visits, 64 levels; mapping width implied by visit limit | Laboratory parser cap 150,000 visits; width 128 for expanded artifacts; 1 MiB decoded and 4 MiB lexical scalar limits; depth 64. Targeted exactly-at and one-over cases verified. | Before composition, lexer and conservative emission reservation provide independent safeguards. Production composer and additional scalar/width ceilings undecided. Preserve depth and structural protections. |
| Structural and semantic graph | 1 MiB, 10,000 visits on each graph | Same scaled vectors as source. 10k structural edges and 5k evidence-bearing semantic edges round-tripped. 50k structural and 10k semantic edges refused early. | Graph node/identity index, merge, analyzer and managed images remain legacy downstream. Release values undecided. |
| Knowledge record and index document | 1 MiB and 10,000 visits per document | Heavy Record sample under the 8 MiB codec experiment and independent scalar bound. 10k cache entries used 1,147,964 bytes. | Current image gate refuses cache larger than 1 MiB. Existing index format, known asset identities and source freshness independence remain. Production thresholds undecided. |
| Knowledge collection and repository | 1,000 records, 16 MiB canonical, 1 MiB path metadata, raw repository 16 MiB, 2,000 entries and 250k path visits | Index lab budget 10k / 48 MiB canonical / 4 MiB paths. 10k records used 17,062,890 canonical bytes. The fixed repository was not widened. | Repository observations, stage entries, total recovery plan and cache limits are independently binding. Production thresholds undecided. |
| Evidence storage and verification | Generic 1 MiB / 10k shape envelope plus 1,000 references for ordinary evaluation | Dedicated lab envelope with scaled vectors above. 5k items round-tripped. 10k items refused before composition or emission. | Persisted item bytes do not establish claim verification capacity. Query and claim limits remain in their accepted scopes. Production thresholds undecided. |
| Shared operation accounting | Legacy existing file/transaction limits; codec aggregate has a safe-integer guard | Laboratory limits of 16M structure visits, 16M lexer tokens, 256 MiB charged codec bytes, 64 MiB retained input bytes and 96 MiB conservative emission reservation. The raw counters are available for each run. | Logical counters and reservations are independent of observed process memory. Measure aggregate allocator behavior, concurrent work and repeated readback before setting production values. |
| Source reads, configuration, install/upgrade/migration and recovery | Current per-file and independent protocol limits | Existing limits apply. Named resource classes and scoped transaction accounting preserve these limits. | Retain approved envelope and benchmark C/D dependencies before considering any enlargement. |

All laboratory settings are experimental, including the compiled maximum bounds exposed by `laboratoryCeiling`. Legacy governs the current release. Standard, Large and Extended production vectors and hard ceilings remain undecided.

## Reproduction

Build and run with the pinned local dependencies already available.

```powershell
npm run typecheck
npm run build
python -B benchmarks/ip20/run_storage.py --out <raw-final-results.json>
python -B benchmarks/ip20/run_storage.py --out <raw-reader-results.json> --reader-controls
```

The raw evidence records the initial aborts and intermediate guarded writer results in separate files. The final raw files and their policy identities are the reproduction target for the final patch.

# IP-20-B-R01 bounded YAML materialization

Approach A composes a complete document with the pinned YAML library in an explicitly sized, supervised process. Approach B partitions a single artifact-specific sequence using the pinned lexer, parses and re-emits each bounded fragment with the same library, then validates the complete combined value. Both use the reviewed v0.1.0 YAML representation. Production publication requires the genuine Legacy policy.

## Recommendation

Advance the bounded canonical reader for storage scaling. Keep the existing composer for Legacy ingestion and as the reference for byte comparisons. A supervised whole-document worker is an operationally simple comparison and diagnostic tool. It requires a substantially larger memory reservation for the same valid artifact and for recovery.

B covers canonical Inventory, Snapshot, semantic and structural Graph, derived Knowledge index and Evidence sequences. Both lanes use the pinned composer for individual Knowledge records. B retains a full encoded input and assembles one globally validated model. Production defaults, release ceilings and operator configuration remain undecided.

## Comparison design

- The reviewed IP-20-B generators produced the input bytes for the 10k Inventory and Snapshot controls, the 50k Inventory and Snapshot, and 50k structural edges. The 90k structural graph has 50,000 original links and 40,000 additional distinct outgoing links on the same 50,001-node synthetic universe. Edge density is an independent axis. Semantic graph and Evidence carry multilingual source identities, path references and escaped text. The 4,441-byte Knowledge record exercises multiline and escaped fields.
- A uses the pinned complete-document parser, global contract validation and pinned complete canonical emission. The comparison uses 384 MiB old space for the 10k controls and the 50k refusal control, 768 MiB for the 50k cases and paired recovery images, and 1,024 MiB for the denser graph. Corresponding child RSS watchdogs are 768, 1,408 and 1,792 MiB. The expanded composer boundary is a separate laboratory policy and honors explicit lower overrides.
- B uses a 384 MiB heap and 768 MiB RSS watchdog. Before composition, the lexer checks the full input's tokens, nodes, collection breadth, scalar bytes and depth. Token context identifies sequence starts, including around quoted multiline scalars. A skeleton holds the complete top-level metadata. Fragments contain up to 256 records and pass the pinned parser's byte, scalar, structure and per-composer guards. Fragment and skeleton bytes must exactly match pinned canonical re-emission.
- The joined DTO goes through existing schema and domain validators. Large graph runs check duplicate edges and endpoint membership against an independently generated synthetic catalog. Production owned-node index intake remains a separate unresolved capacity gate. Focused tests exercise actual graph authority and evidence provenance on an admitted model.
- The supervisor records process high-water RSS and samples the actual parent-plus-current-child RSS sum at 50 ms intervals. It sets an 85-second deadline and bounds stdout and stderr. Child stage boundaries record heap, external, array buffer, V8 old-space and large-object-space use. Process high-water covers allocation between samples. GC attribution within a synchronous phase and exact old-space use at a fatal crash are unavailable.
- A completed worker writes verified wire images into scratch and returns a compact descriptor. The parent reads and hashes the wire using bounded file reads. The measurements include receipt bytes, child write time and parent read/hash time. They cover transfer of wire images and descriptors. Cost of adopting a transferred DTO is unmeasured. Controlled failures return a codec or supervisor refusal and have no publishable result.

## Measurements

Cells containing three measurements list the runs in execution order, followed by median and maximum. These exploratory values reflect one Windows x64 host with Node 24.16.0 and ambient activity. The density and main lanes overlapped for part of their runs, so near-equal time values are descriptive. RSS uses observed process high-water and parent/child overlap is a sampled sum. MiB means 1,048,576 bytes.

| Workload | Units | Lane / old-space MiB | Images | Admitted | Wall s | Child peak RSS MiB |
| --- | ---: | --- | ---: | ---: | --- | --- |
| inventory | 10,000 | A / 384 | 1 | 3/3 | 3.94/4.08/3.88 · 3.94 · 4.08 | 357.0/308.9/321.8 · 321.8 · 357.0 |
| inventory | 10,000 | B / 384 | 1 | 3/3 | 4.14/4.03/4.05 · 4.05 · 4.14 | 218.8/212.7/211.9 · 212.7 · 218.8 |
| snapshot | 10,000 | A / 384 | 1 | 3/3 | 4.30/4.24/4.19 · 4.24 · 4.30 | 370.0/317.9/332.1 · 332.1 · 370.0 |
| snapshot | 10,000 | B / 384 | 1 | 3/3 | 4.69/4.88/4.81 · 4.81 · 4.88 | 228.9/234.3/227.3 · 228.9 · 234.3 |
| inventory | 50,000 | A / 768 | 1 | 3/3 | 17.17/16.58/16.41 · 16.58 · 17.17 | 951.3/891.0/899.5 · 899.5 · 951.3 |
| inventory | 50,000 | B / 384 | 1 | 3/3 | 16.69/16.62/18.42 · 16.69 · 18.42 | 318.5/319.1/315.3 · 318.5 · 319.1 |
| inventory | 50,000 | A / 384 | 1 | 0/3 | 8.91/8.44/8.39 · 8.44 · 8.91 | 539.2/552.1/549.6 · 549.6 · 552.1 |
| inventory | 50,000 | A / 768 | 2 | 3/3 | 31.98/33.64/33.36 · 33.36 · 33.64 | 962.6/969.4/962.6 · 962.6 · 969.4 |
| inventory | 50,000 | B / 384 | 2 | 3/3 | 34.55/42.95/40.59 · 40.59 · 42.95 | 366.6/376.4/381.2 · 376.4 · 381.2 |
| snapshot | 50,000 | A / 768 | 1 | 3/3 | 25.66/25.14/21.34 · 25.14 · 25.66 | 922.5/900.8/899.0 · 900.8 · 922.5 |
| snapshot | 50,000 | B / 384 | 1 | 3/3 | 19.66/19.42/19.12 · 19.42 · 19.66 | 335.9/328.6/331.8 · 331.8 · 335.9 |
| structural graph | 50,000 | A / 768 | 1 | 3/3 | 18.27/17.72/17.69 · 17.72 · 18.27 | 936.8/930.0/934.7 · 934.7 · 936.8 |
| structural graph | 50,000 | B / 384 | 1 | 3/3 | 22.45/18.02/17.03 · 18.02 · 22.45 | 330.4/329.9/331.3 · 330.4 · 331.3 |
| semantic graph | 5,000 | A / 384 | 1 | 3/3 | 5.20/5.41/5.16 · 5.20 · 5.41 | 438.5/436.9/435.1 · 436.9 · 438.5 |
| semantic graph | 5,000 | B / 384 | 1 | 3/3 | 5.11/5.31/5.31 · 5.31 · 5.31 | 262.7/272.8/235.3 · 262.7 · 272.8 |
| evidence | 5,000 | A / 384 | 1 | 3/3 | 3.00/3.25/3.22 · 3.22 · 3.25 | 319.9/354.6/356.7 · 354.6 · 356.7 |
| evidence | 5,000 | B / 384 | 1 | 3/3 | 3.06/3.33/3.17 · 3.17 · 3.33 | 224.6/226.2/218.2 · 224.6 · 226.2 |
| knowledge record | 1 | A / 384 | 1 | 3/3 | 0.83/0.81/0.86 · 0.83 · 0.86 | 72.9/73.1/73.2 · 73.1 · 73.2 |
| knowledge record | 1 | B / 384 | 1 | 3/3 | 0.81/0.81/0.88 · 0.81 · 0.88 | 80.3/80.4/72.2 · 80.3 · 80.4 |
| structural graph | 90,000 | A / 1024 | 1 | 0/3 | 18.81/17.50/18.72 · 18.72 · 18.81 | 1207.5/1190.2/1208.5 · 1207.5 · 1208.5 |
| structural graph | 90,000 | B / 384 | 1 | 3/3 | 31.81/30.33/43.75 · 31.81 · 43.75 | 407.6/432.8/431.8 · 431.8 · 432.8 |
| knowledge index | 10,000 | A / 384 | 1 | 3/3 | 1.89/1.73/1.86 · 1.86 · 1.89 | 239.3/239.0/238.6 · 239.0 · 239.3 |
| knowledge index | 10,000 | B / 384 | 1 | 3/3 | 1.94/2.09/2.03 · 2.03 · 2.09 | 123.3/123.9/130.2 · 123.9 · 130.2 |
| structural graph | 90,000 | monolithic-emitter / 768 | 0 | 3/3 | 23.75/25.41/24.81 · 24.81 · 25.41 | 612.3/592.9/610.5 · 610.5 · 612.3 |

### Working-set samples and transfer on selected rows

| Workload and lane | Exact input bytes | Peak sampled parent plus child MiB | Max sampled old-space / external MiB | Median materialize / global validation s | Median parent wire hash ms |
| --- | ---: | ---: | --- | --- | ---: |
| inventory 50,000, A, 1 image(s) | 13,629,255 | 970.0 | 613.8 / 40.9 | 8.61 / 3.34 | 16.0 |
| inventory 50,000, B, 1 image(s) | 13,629,255 | 336.6 | 82.0 / 40.9 | 13.30 / 3.39 | 15.0 |
| inventory 50,000, A, 2 image(s) | 27,258,510 | 985.2 | 591.9 / 79.6 | 17.74 / 6.63 | 31.0 |
| inventory 50,000, B, 2 image(s) | 27,258,510 | 397.3 | 125.3 / 79.7 | 33.32 / 6.89 | 32.0 |
| snapshot 50,000, A, 1 image(s) | 15,130,346 | 940.7 | 647.4 / 45.2 | 12.38 / 5.40 | 15.0 |
| snapshot 50,000, B, 1 image(s) | 15,130,346 | 354.2 | 99.8 / 45.2 | 15.12 / 3.87 | 15.0 |
| structural graph 50,000, A, 1 image(s) | 15,610,029 | 954.6 | 517.6 / 46.2 | 9.28 / 2.37 | 31.0 |
| structural graph 50,000, B, 1 image(s) | 15,610,029 | 349.8 | 105.0 / 46.2 | 14.26 / 2.65 | 16.0 |
| structural graph 90,000, B, 1 image(s) | 28,098,029 | 451.2 | 166.8 / 81.6 | 26.31 / 3.80 | 31.0 |

All three independent whole-document emitter-only runs produced the same SHA-256 as the 90,000-edge file admitted by B. The larger whole-document A read/composition runs at that density exhausted V8 heap before completing an authoritative read. This distinction separates successful emission from reader capacity.

The first 90,000-edge fixture producer did not finish before its deadline. The retry generated the same intended graph with independent empty evidence arrays and fragment emission, then the separate whole-emitter run verified its exact bytes. Fixture-generation and controlled worker failures are included in the raw evidence. The first 50k composer failures at 384 MiB recorded the last completed stages and a typed supervisor refusal. An observed V8 allocation at the crash point is unavailable.

## Working set and diagnostics

Both workers charge input, canonical and parse work to a shared ledger across fragments and images. A logical reservation counts admitted work. Actual RSS includes object storage, GC slack, allocator behavior and the runtime.

| Representation | A | B |
| --- | --- | --- |
| Encoded old/new images and decoded text | Exact old/new buffers retained for a pair. One decoded image processed at a time. | The same raw image policy, one whole decoded input and bounded fragments. |
| Lexer, parser and tree | Complete lexer preflight followed by full CST, composer, document tree and JavaScript conversion. | Complete lexical pass retains sequence offsets and a skeleton. CST, AST and provisional DTO work are local to a fragment. |
| Canonical clones and validation | Parser conversion and canonical clone, then existing defensive schema and domain admission. | Local canonical re-emission catches unsafe partitioning or lost bytes. One combined result proceeds through existing defensive schema and domain admission. |
| Emission and readback | Allocates the whole canonical output for byte comparison. The supervisor receives verified wire and hashes it. | Compares fragment re-emission locally. Successful global validation permits measurement of copying the exact existing wire bytes. |
| Recovery overlap | Both wire images coexist with at most one current parse and validated model, subject to normal V8 collection. | Same image ownership. Parser working sets can be reused between images. Simultaneously live validated DTOs remain unmeasured. |

The codec now catches an unterminated quoted scalar during lexical admission, preserves duplicate-key classification for repeated known sequence headers, and checks decoded scalar usage before AST-to-JavaScript conversion. Equivalent escaped keys, unsafe shapes, aliases, anchors and explicit tags still go through their strict rejection paths. A failure prevents the combined model from becoming authority. The ordinary entry point retains legacy flow-style and quote acceptance.

File Read can collapse caller-local size caps or growth failures to a generic file code. The Knowledge repository maps typed failures to compact status/code summaries. Transaction recovery adapters can collapse artifact detail into SYNC_LIMIT or RECOVERY_REQUIRED. IP-20-D owns propagating typed resource details through these boundaries, while accounting for actual mutation or recovery state and preserving the public CLI envelope.

## Recovery and phase boundaries

The old/new Inventory pair differs by one valid source hash. The worker verifies both exact images, holds both encoded buffers while processing one artifact at a time, and transfers the verified wire after the pair has passed. This proves readback for the representative pair. No transaction, lease, journal or publication ran.

IP-20-D must reserve all simultaneously live old, new and witness bytes, including concurrent readers, readback and failed retries. An admitted writer must fit the effective reader policy plus the durable image and journal contracts. The current 1 MiB per-image, 24 MiB image-set, bounded staging and journal gates control published transactions. Effective policy and materialization strategy need a reviewed replay binding and old-reader behavior before larger writes can be authorized.

IP-20-C still owns indexed discovery and path safety, source hashing and analyzer intake, structural graph density and globally resolved analyzer identities. IP-20-E must verify platform behavior, memory limits, large-artifact and large-project use, interrupted transactions and recovery on the supported host matrix. This investigation establishes synthetic storage feasibility only.

## Review identity and validation

The supplied IP-20-B archive and patch matched the supplied hashes. The 42 manifest entries, 28 candidate files, 20 tracked preimage hashes and 14 accepted IP-20-A additions were checked as recorded in the handoff. The R01 patch is relative to that reviewed candidate. The original source schemas, accepted assertions and local npm tarball remain preserved.

Typecheck and build succeeded. The selected storage, legacy codec, graph and infrastructure regressions recorded 40 passes, one Windows capability skip and zero failures. The receipts and raw failed/incomplete experiments are included.

Run the local build and invoke these commands from the checkout with a writable result directory. The working fixture files are disposable.

```powershell
npm run build
python -B benchmarks/ip20/run_materialization.py --out comparative.json
python -B benchmarks/ip20/run_materialization.py --density --out density.json
python -B benchmarks/ip20/run_materialization.py --density-proof --out density-proof.json
python -B benchmarks/ip20/run_materialization.py --knowledge-index --out knowledge-index.json
```

# IP-20-C-R01 implementation report

IP-20-C-R01 completes the authorized read-only laboratory pipeline over the IP-20-C discovery work. It uses the original IP-20 implementation specification, the resource-policy specification and the six-work-package authorization. The Git checkpoint is `67d9cd2e8b829925a0730ffbae17ad569b95a8c8`. The review bundle includes the incremental patch from the reconstructed C review and a second patch from the Git checkpoint. Both reproduce every candidate file byte for byte from the repository?s LF baseline. Earlier C receipts with mixed line endings are identified in the patch verification receipt.

## Implementation

- Guarded discovery, inventory admission, mixed TypeScript and Vue analysis, test recognition, global dependency resolution, node construction and graph merge share one explicit laboratory policy and OperationBudget. Discovery and analysis reads have separate counters. Parser and resolver work, logical output, repeated contract validation and repeated index construction accumulate across the operation.
- The laboratory uses the existing node, graph-reference, merge and graph-index implementations. Inventory scope and hash consistency, exact identities, source availability, origin checks, relation checks, duplicate detection and evidence aggregation all run on the owned snapshot. The Knowledge workload exercises evidence deduplication through the same merge.
- Legacy callers keep their previous file, parser, resolver and graph limits, and the previous YAML admission path. The laboratory validates graph and inventory contracts in memory against bounded artifact shape and logical-byte limits. This proves structural admission. Existing YAML producer and consumer limits remain governed by the accepted storage work, with publication blocked by `assertPublicationPolicy`. No project configuration, CLI or transaction option selects the laboratory policy.
- Cache hits preserve the exact and folded-name checks and require matching live directory identity and timestamps. Directory enumeration on a cache miss charges the entries observed. A finite caller whose cached directory exceeds its cardinality cap takes the bounded enumeration path.

## PortalFullApp

The isolated copy matched the supplied installed endpoint manifest before and after the run. Its digest is `9b90bd6ce3bb603e2b89f75a3eee5be20d0cf6112633d556aca78ec4045a5298`, with 2,822 files and 619 directories. The original `harness.yaml` digest is `74c741034c37ecd8b8ff1cab453cf143cacc242da9fa5245ec29d7b29043935e`. The worker used the unchanged source scope and the baseline?s default resolver configuration without a TS/JS configuration override. Zero paths were added, removed or changed in content or kind. No application command, business operation or database access ran.

The inventory hashed 1,011 rows covering 2,682,592 bytes. Analysis reported 21 parsed, 467 partial and 523 unsupported files. JavaScript and TypeScript accounted for 200 parsed or partial outcomes, and Vue accounted for 288 partial outcomes. Unsupported inputs included 318 C#, 25 SQL, 169 Markdown, two JSON, seven XML and two unclassified files. Resolver outcomes included 208 resolved occurrences, 845 external references and 408 unsupported Vue targets. The graph contained 2,359 nodes and 1,545 edges, including 197 unique import edges. The publication probe returned `NOT_PERSISTABLE`.

The ledger recorded 1,264,259 analyzer source bytes, 59,607 AST visits, 1,046 resolver callbacks and 383,972 resolver logical bytes. Detailed scope, file status and reason counts, resource peaks and limits, phase timing, and the complete persistent mutation inventory are in the PortalFullApp receipt.

## Progressive measurements

Each successful row is a single supervised Windows Node 24.16.0 worker. Timings are seconds, and RSS is the process high-water mark in MiB. The supervisor uses 384 MiB old space and a 768 MiB RSS watch. Supervised elapsed time includes fixture creation for synthetic workloads. The representative mixed fixture contains 40% analyzable files. The heavier workload uses the prior TS/Vue generator above the former 500-file ceiling.

| Workload | Inventory | Parsed | Graph nodes | Graph edges | Discover | Analyze | Graph | Supervised | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| PortalFullApp | 1,011 | 488 | 2,359 | 1,545 | 6.98 | 16.82 | 0.59 | 24.94 | 164.9 |
| distributed-1000 | 1,000 | 400 | 1,400 | 799 | 2.18 | 6.21 | 0.17 | 9.45 | 152.3 |
| dense-1000 | 1,000 | 400 | 1,400 | 799 | 1.62 | 2.14 | 0.06 | 4.64 | 150.7 |
| distributed-5000 | 5,000 | 2,000 | 7,000 | 3,999 | 12.70 | 41.69 | 0.78 | 57.25 | 240.1 |
| dense-5000 | 5,000 | 2,000 | 7,000 | 3,999 | 8.32 | 15.43 | 0.50 | 26.41 | 236.9 |
| distributed-10000 | 10,000 | 4,000 | 14,000 | 7,999 | 32.69 | 69.91 | 0.63 | 106.78 | 262.1 |
| dense-10000 | 10,000 | 4,000 | 14,000 | 7,999 | 15.21 | 22.25 | 0.81 | 42.05 | 263.2 |
| dense-50000 | 50,000 | 20,000 | 70,000 | 39,999 | 131.95 | 155.90 | 6.41 | 317.53 | 449.1 |
| heavy-1000 | 1,001 | 1,000 | 2,001 | 1,499 | 2.06 | 11.11 | 0.13 | 14.34 | 156.6 |
| import-heavy-1500 | 1,501 | 1,500 | 3,001 | 2,999 | 3.74 | 14.56 | 0.19 | 19.98 | 187.4 |
| byte-heavy-3000 | 3,001 | 3,000 | 6,001 | 4,499 | 5.66 | 35.09 | 0.80 | 43.44 | 232.4 |
| knowledge-heavy | 1,000 | 400 | 2,402 | 1,300 | 2.23 | 5.59 | 0.26 | 8.89 | 156.3 |
| distributed-50000 | 50,000 | 20,000 | 70,000 | 39,999 | 180.90 | 266.63 | 5.57 | 473.97 | 442.9 |

The byte-heavy workload parsed 20,985,727 source bytes across 3,000 TS and Vue files. Reducing the policy by one byte produced an exact intake refusal. The Knowledge workload admitted 1,002 Knowledge records and merged 1,002 evidence occurrences into 501 contributions. The 501-file regression verifies a Vue-to-TypeScript edge across directories and 3,006 cumulative node insertions across three owned index builds. A second regression verifies cumulative test recognition across TypeScript and Vue.

| Control | Resource | Operation | Limit | Observed | Accuracy | Mutation | Supervised seconds |
| --- | --- | --- | ---: | ---: | --- | --- | ---: |
| analysis-files | analysis.files | analysis.structure | 399 | 400 | exact | none | 3.12 |
| graph-nodes | graph.nodes | analysis.graph | 1 | 2 | exact | none | 6.34 |
| analysis-occurrences | analysis.occurrences | analysis.structure | 1 | 2 | exact | none | 3.33 |
| graph-merged_edges | graph.merged_edges | analysis.graph | 1 | 2 | exact | none | 6.66 |
| heavy-ast-one-over | analysis.ast_nodes | analysis.structure | 250 | 251 | exact | none | 3.33 |
| source-bytes-one-over | analysis.source_bytes | analysis.structure | 20,985,726 | 20,985,727 | exact | none | 7.95 |

- distributed-50000 exited after 360.03 s with supervisor result `wall_timeout` and exit code `1`.

The scope and discovery comparisons reuse the previous C raw measurements. YAML and Knowledge storage measurements reuse the reviewed B-R01 archive. These are exploratory implementation measurements and do not establish p95 or a production performance tier. The smaller matrix runs and dense 50,000-file worker used the earlier directory recheck implementation. The distributed 50,000-file retry and final Portal worker used the current single-walk recheck for each parent chain. The first distributed attempt exhausted the supervisor window. Its telemetry showed the process was still parsing files at the timeout. The retry retained the same inventory, path identity and graph contract checks. The benchmark bundle retains the intermediate Portal measurements and the failed heavy-runner receipts preceding correction.

## Validation

| Command group | Exit | Tests | Passed | Failed | Skips |
| --- | ---: | ---: | ---: | ---: | ---: |
| typecheck | 0 | - | - | - | - |
| build | 0 | - | - | - | - |
| focused-1 | 0 | 96 | 85 | 0 | 11 |
| focused-2 | 0 | 220 | 214 | 0 | 6 |
| focused-3 | 0 | 55 | 55 | 0 | 0 |

The initial broad analyzer group exposed two changed read classifications and two missing internal accounting helper exports. Both behaviors were restored and the affected suites reran successfully with existing assertions intact. The new ancestor-replacement regression also needed a filename match that works through the Windows temporary directory alias. The final regression proves that a replacement is refused before parsing. The bundle preserves the original failures and the final receipts. The independent small-fixture parity probe matched v0.1.0 inventory, analyzer output, graph nodes, edges and coverage, including configured and mandatory exclusions, Unicode paths, alias resolution, unsupported sources and Vue partial analysis. The capability skips are recorded in the TAP output.

No Git staging, commit, push, tag or publication command ran. IP-20-D was outside this implementation.

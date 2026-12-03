# IP-10-B coverage

The developer authorized a one-line A4 test expectation update after the initial B verification. The assertion now checks all four public context barrel exports. All other prior test and fixture bytes remain identical to the A4 review archive. A is accepted. C remains unauthorized and unstarted.

## Requirements and test evidence

| Contract | Test and evidence |
| --- | --- |
| Shared loop and legacy parity | **B shared loop preserves the accepted IP-07 result and error fingerprint across permutations** compares 2,880 outcomes across two source orderings with the pre-B code extracted from the verified A4 archive. It covers three directions, four relation filters, verification enabled and disabled, three seeds, graph and verification limit cases, cycles, self/cross edges, and nine byte caps. Its 1,440-result fingerprint is `19df4d84a7de5f11018feee511584525dafdcd6ce1ea3cca5c4725dea476488e`. **B real analyzer graph preserves coverage, snapshot and monitored query isolation** wraps the real shared core and sees one call from each B mode and one from the legacy API. All 73 unchanged IP-07 tests pass, including D-F01 and its trimming and retained-verification constraints. |
| Authenticity and option shape | **B rejects forged owners and hostile options before selectors or traversal** checks empty, cloned, spread, serialized, proxy and revoked handles and unrelated genuine indexes. Invalid options include proxies, getters, symbols, exotics, nonenumerable keys, exposed engine ceilings and unknown controls. The trap positive control fires, and a valid request reaches the authenticated cursor. **B root and fixed envelope observe exact smaller caps and preserve long canonical IDs** confirms long keyword-selected IDs without a direct-ID replay and keeps repeated parent/edge ID occurrences intact. |
| A exact facts and alternatives | **B preserves A facts and an ordered alternatives prefix without reading the graph or records** compares with A for ambiguity, no match and overlong query, plus a shared-budget A selection refusal. The genuine 101-candidate fixture retains the A prefix. The compact JSON test tries one additional alternative at each sampled cap with no room to admit it. Negative controls hit the patched cursor and project functions directly. |
| Direction, lifecycle and classification | **B applies all 16 registry relations independently in both directions and modes** exercises 64 policy combinations against genuine validated endpoints with both origins. **B impact follows shortest reverse-dependency paths and treats draft and historical links explicitly** checks reverse chains, mixed review paths, deprecated nodes and seeds, direct draft selection, hidden draft bridges and opt-in inclusion, siblings, outgoing exclusions and input permutation. |
| Topology limits and integrity | **B charges each examined occurrence and keeps connected prefixes across topology and byte caps** instruments real cursor entry reads and checks prefixes across depth, edge, node and byte caps, including duplicates, cycles and a self-loop at depth zero. **B reaches the owned graph edge and reachable node limits without bulk adjacency retrieval** measures 833 conceptual edges, 1,666 examined occurrences, 31 nodes, 105,300 bytes and 6,452,974 work. Its separate star reaches 834 retained nodes, 332,046 bytes and 13,600,132 work. One-under bounds keep valid prefixes. |
| Bounded Knowledge and mutation isolation | **B projects all twelve fixed Knowledge types and keeps bodies detached from both owners** checks exact allowed fields, nested values, both owners, a 380,000-byte evidence field and a positive byte-count control. It sees 23 legitimate record clones across twelve contexts and zero Impact record clones. Returned nested mutation has no effect on a later result. **B projects only whole records and continues after an oversized project and node** preserves topology after omissions and still returns a smaller requirement with both criteria. |
| Exact byte admission | **B admits a genuine compact result at exactly one MiB and omits the indivisible one-over record** reaches 1,048,576 compact UTF-8 bytes at 29,478,848 logical work on the public Context entrypoint. A one-byte larger input omits the whole Feature projection at 524,934 result bytes and 16,909,880 work while preserving the project and topology. **B root and fixed envelope observe exact smaller caps and preserve long canonical IDs** covers inclusive root and fixed-envelope boundaries and the controlled one-short mandatory failure. |
| Unified work and refusal | **B reserves its envelope before A and uses the same genuine work budget through cursor, lookup and projection** checks budget identity and first reservation, one A resolution, two cursor entries, three record plans, and the empty metadata and one final full B serialization. Precharging the genuine continuation reaches exactly 33,554,432 units. One-short projection work returns a retained topology and an explicit marker at 33,549,837. Earlier traversal refusal stops on cursor work and leaves the root; no refused entry is read and the normal control reads entries. |
| Integration and compile-time surface | **B real analyzer graph preserves coverage, snapshot and monitored query isolation** uses actual TS, Vue and TEST nodes, semantic graph links including entity/table/mapping/API/requirement/test, and a compatible historical baseline with partial review. It reports 37 active warmed interception controls and zero monitored query calls. **tests/ip10-b-types.ts** checks modes, project and node projection type boundaries, and missing private entrypoints, direction and work overrides. |

## Direction and lifecycle table

F follows the stored direction and R follows it in reverse. Review means `traceability_review`. Dependency context means `dependency_context`. Candidate means `dependency_candidate`.

| Relation | Context F | Context R | Impact F | Impact R |
| --- | --- | --- | --- | --- |
| CONTAINS | Review | Review | Review | Review |
| SPECIFIED_BY | Review | Review | Review | Review |
| EXPOSED_BY | Review | Review | Review | Review |
| IMPLEMENTED_AT | Review | Review | Review | Review |
| DEFINED_AT | Review | Review | Review | Review |
| DECLARED_IN | Review | Review | Review | Review |
| IMPORTS | Dependency context | Dependency context | Excluded | Candidate |
| DEPENDS_ON | Dependency context | Dependency context | Excluded | Candidate |
| MAPS_TO | Review | Review | Review | Review |
| MAPPING_OF | Review | Review | Review | Review |
| MAPS_COLUMN_IN | Review | Review | Review | Review |
| MODIFIES | Review | Review | Review | Review |
| VERIFIED_BY | Review | Review | Review | Review |
| TESTED_BY | Review | Review | Review | Review |
| READS | Review | Review | Review | Review |
| WRITES | Review | Review | Review | Review |

The first shortest admitted BFS path determines a node label. Every non-seed Context node uses `related_context`. A review hop or a deprecated node along the chosen path gives Impact `traceability_review`, even when the last hop qualifies individually as a dependency candidate. Other drafts require `includeDrafts`; draft seeds may expand. A project node cannot be incident to a valid edge under the current registry, so the project-reference test uses the real project as the seed. [Context engine accounting and projection allowlist](context-engine.md)

## Effective limits and evidence boundaries

The merged structure ceiling is tighter than B's nominal edge ceilings. An evidence-free tuple with one origin costs at least 12 structural items, including both names and values of the five fields, its wrapper and one origin member. The array itself costs one. The accepted 10,000-item preflight therefore permits at most 833 tuples, which limits connected nodes to 834 and considered adjacency to 1,666. The tests hit those ceilings through actual validated graphs. Exact work tests use the private continuation with a precharged genuine `QueryBudget`, actual owners and actual selection. Exact one-MiB byte tests use public calls and genuine owned record data. The B fixed reservation covers two bounded envelope UTF-8 checks at 2,048 bytes and 12 units per byte, plus fixed bookkeeping. The variable ledger covers repeated ID hashes and serialized fields, scanned nested data, attempted admissions and final serialization. [Context engine formulas](context-engine.md)

Legacy parity holds over the tested differential matrix and all unchanged IP-07 tests. The first local run reported one failure because the A4 test expected the two A-era public exports. The developer-authorized assertion update retains the existing four-name exactness check and allows the remaining A4 assertions to run. Warmed interception verifies the monitored process, network, filesystem, analyzer, graph copy, coverage and verification APIs. The logical work and interception evidence describe these operations within the tested environment. Evidence evaluation, integrity orchestration and combined completeness remain outside B.

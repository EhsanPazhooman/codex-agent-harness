IP-09-A syntax observations carry structural origin and empty evidence; they do not establish semantic review or verification. The implementation remains in progress; see `structural-analyzers.md`.

IP-08 database referential integrity is implemented pending independent review. It validates recorded members and context-bound mappings without database or filesystem access; see `database-integrity.md`. IP-07 remains finally accepted at `517e3de86b375c231a9f86aeb4fcc3bd69d1517e`. IP-09 remains unstarted. Historical status statements below are superseded where applicable.

IP-07-C passed targeted independent review (251 tests and 144 cross-origin assertions on unprivileged Linux). IP-07-D bounded traversal is implemented pending independent review. Overall IP-07 remains incomplete pending integrated review and acceptance; earlier statements are historical where superseded.

IP-07-B including R01 passed targeted independent corrective review; B-F01 and B-F02 are closed. IP-07-C on-demand graph verification is implemented pending independent review; IP-07-D and integrated IP-07 remain outstanding. Historical status statements below are superseded where applicable.

IP-07-B implementation and focused regressions are pending independent review; B-F01 remains pending independent corrective verification. Overall IP-07 remains incomplete.

IP-07-A including R01 passed targeted independent review; A-F01 through A-F03 are closed. IP-07-B context binding and merge work is in progress; B, C, D and integrated IP-07 remain incomplete.

# Semantic Contract: schema version 1

This is the human meaning of the structural contracts. Native Codex interprets meaning; the deterministic Core does not invoke a model. Schema validity is not semantic truth, referential validity, verification, freshness, or file existence. Evidence is embedded in records and edges; conflicting evidence is preserved and uncertainty reported.

Every Knowledge record has schema_version 1, a type-specific ID, type, non-empty title and description, and an evidence array. Empty evidence is valid and proves nothing. The twelve types are project (scope_summary), architecture (layers), capability, feature, requirement (status and acceptance_criteria), decision (rationale and consequences), api (method, route, optional request and response), entity (properties), database_table (name, optional schema, schema_coverage, columns, constraints, indexes), database_mapping (property, column, optional details), migration (operation), and procedure (name, parameters). Unknown fields are rejected. Missing knowledge should be omitted where optional; do not invent values.

IDs use PRJ-, ARCH-, CAP-, FEAT-, REQ-, DEC-, API-, ENT-, TBL-, MAP-, MIG-, and PROC- respectively, followed by one or more uppercase ASCII letters, digits or hyphens. This follows the approved REQ pattern without stricter suffix rules. IDs identify concepts, not filenames; renaming a file does not change an ID. Lexical validation does not establish uniqueness.

Evidence has kind, path, canonical lowercase SHA-256 hash, result and details; symbol and inputs are optional except that test_run and runtime_observation require at least one path/hash input. Kinds are source_review, ddl_review, test_run and runtime_observation; results are supports, partial, refutes and inconclusive. Paths are portable project-relative paths. Structural validity does not prove an observation or evidence freshness; no source file is read by validation.

Requirement lifecycle stages are draft, approved, implemented, verified and deprecated. Ordinary transitions are draft → approved; approved → implemented or deprecated; implemented → verified, approved or deprecated; verified → implemented, approved or deprecated; deprecated has no ordinary outgoing transition. Lifecycle is distinct from current evidence freshness. Approved requirements express expected behavior; implemented and verified require appropriate evidence. Approved text and acceptance criteria cannot be silently replaced, including by source observations. Lifecycle mutation, decisions and history belong to IP-06.

Verification is computed, not a writable record field. Its precedence is: fresh relevant refutation → contradicted; sufficient fresh coverage without fresh contradiction → verified; fresh partial evidence → partially_verified; previously relevant evidence changed, disappeared or has uncertain freshness without sufficient fresh evidence → stale; no usable evidence → unverified. Staleness does not automatically downgrade lifecycle. IP-05 owns freshness and sufficiency.

IP-05 applies this precedence conditionally on caller-established project/session context and association with the current claim. It treats `supports` as the recorded whole-claim sufficiency assertion, never derives sufficiency from partial-item counts, and treats inconclusive evidence as neither support nor refutation. Local byte equality does not prove execution, runtime state, relevance or semantic truth. See `evidence-verification.md`.

Source of Truth: expected behavior is approved Requirements; implemented behavior is source code and relevant configuration; observed behavior is Runtime Evidence; expected database schema is reviewed Migration or DDL; deployed schema is authorized metadata of that environment; test result is the actual execution report and relevant input version; semantic relationships are in the Semantic Graph; structural relationships are in the Source Graph; valid shape is JSON Schema; human meaning is this contract; configuration is harness.yaml.

Graph documents contain schema_version and directed edges, not complete Knowledge records. An edge is a claim, not proven causality. Source Graph origin is structural_analysis; Semantic Graph origin is semantic_review. The Unified Graph is a future in-memory view, not a third persisted graph. Relationships belong in graphs, not redundant record fields. VERIFIED_BY expresses a verification claim; TESTED_BY expresses a test relationship. Neither structural acceptance nor VERIFIED_BY proves test evidence sufficiency. Impact results are review candidates, not mandatory edits.

Complete graph contract validation infers endpoint kinds from lexical identities and enforces the relation table below, including for every document edge. Origin-specific validation additionally requires all edges to match the requested origin. Neither check resolves identities or establishes that their targets exist. Schema-only checks are a narrower internal-facing boundary and do not establish the complete contract. Before managed persistence, use the persistence-readiness checks described in `data-contracts.md`.

Relation registry (file means source_file):

| Relation | From | To |
| --- | --- | --- |
| CONTAINS | capability | feature |
| SPECIFIED_BY | feature | requirement |
| EXPOSED_BY | feature | api |
| IMPLEMENTED_AT | api, feature, requirement | file, symbol |
| DEFINED_AT | entity | file, symbol |
| DECLARED_IN | symbol, test | file |
| IMPORTS | file | file |
| DEPENDS_ON | file, symbol, entity, api, test | file, symbol, entity, api |
| MAPS_TO | entity | database_table |
| MAPPING_OF | database_mapping | entity |
| MAPS_COLUMN_IN | database_mapping | database_table |
| MODIFIES | migration | database_table |
| VERIFIED_BY | requirement | test |
| TESTED_BY | requirement, feature | test |
| READS | file, symbol, procedure | database_table |
| WRITES | file, symbol, procedure | database_table |

Coverage values describe the available knowledge: reference_only identifies a reference; mapping_only describes mapping knowledge; ddl_reviewed reflects reviewed DDL; deployed_metadata_reviewed reflects reviewed authorized environment metadata. None independently establishes complete or current schema. Empty collections can reflect incomplete knowledge. A Migration record does not prove deployment.

Version 1 is independent of framework version. Unsupported versions are rejected, not migrated. Future incompatible conversion requires explicit backup, conversion, validation and review. Validate staged Knowledge before accepting a new baseline. IP-03 validates shape, enums, versions, lexical identities, paths and relation endpoint rules. IP-04 owns inventory/existence; IP-05 evidence freshness; IP-06 uniqueness and lifecycle; IP-07 graph references and cycles; IP-08 database referential integrity; subsequent packages own source analysis, impact, approval and transactions.
# IP-06 conditional change boundary

The read-only candidate validation and decision association are described in `knowledge-lifecycle.md`. A successful candidate is not an accepted or persisted change, and the caller establishes decision authorization and semantic evidence association. IP-06 is independently approved for checkpoint preparation; exact-checkpoint cross-platform Node 24 CI and developer acceptance remain pending.

Same-status evidence-only proposals preserve recorded lifecycle status, including when evidence is stale or refutes the claim. Candidate validation does not assert current verification; the caller reviews evidence association and separately authorizes acceptance. Forward transitions require candidate-bound reviewed assertions and the applicable fresh evidence.

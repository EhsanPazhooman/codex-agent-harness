# IP-10-C — Evidence Verification, Database Integrity and Conservative Completeness

**Authorized C-only implementation prompt — following explicit developer acceptance of B.** Target Codex Agent Harness v0.1.0, strict TypeScript / CommonJS / Node 24, native node:test. Parent `c868972d84f5e9c88586bd4e7437e5b9a2a539b2`, branch `main`. A and B accepted; C, integrated IP-10 review, checkpoint preparation, commit/push and CI acceptance are distinct gates. The developer's affirmative acceptance is authority to implement this prompt only, not to stage/commit/push or start IP-11.

## 1. Baseline and authority

Read `docs/prompts/IP-10.md` §0–6, the dedicated A/A4/B prompts, `docs/context-engine.md`, `docs/graph-engine.md`, `docs/database-integrity.md`, `docs/source-awareness.md`, `docs/semantic-contract.md`, `docs/data-contracts.md`, all relevant coverage matrices and acceptance records. Read the original Technical Architecture Document v3.0 §§7, 10–12, 14 (especially query-relative completeness, evidence freshness, and the display_name scenario). The dedicated C decisions below govern C details; do not silently rewrite prior contracts.

Before edits verify Git HEAD, branch, empty staged diff, exact path/mode/blob identities for 247 tracked files, expected tracked modifications and authorized untracked files from the B report. Verify B review archive CRC, 296 repository entries plus report, exact file set and raw bytes against live tree; verify the final passing B log (not the initial failure). Review ZIP SHA-256 `a7b3d8780a9e53c22ed8e743f3167427aa9f56d2ac56f1ccc7bb75fe5f61a84f`; log `ip10-b-accepted-assertion-final-test.log` SHA-256 `851f8548e167a942434b1c8059fe2c785918cc117707d7b84f5affb67e0c3d89`; report SHA-256 `8492a9e192550cf2b321867d41bcda6545356503d41ea1508f78958fadd85cb6`. Appendix A contains 54 raw changed/new file hashes; Appendix B covers all 296 repository files (generated from the reviewed ZIP). Use raw bytes, distinguish historical Git LF normalization, do not normalize new raw manifest comparisons. Save this prompt to `docs/prompts/IP-10-C.md`. If an original artifact is unavailable, state precisely what was verified and stop on unexplained differences; do not claim a missing comparison passed.

B acceptance record: independent review APPROVED, no new findings/R01; developer accepted B. Windows Node 24.16.0/npm 11.13.0: 587 total, 558 pass, 29 platform skips, zero failures; 75 A/B and 73 IP-07 focused tests. Independent Linux Node 22.16.0/npm 10.9.2: 581 pass, 6 root permission skips, zero failures, 2,880 direct legacy comparisons and 5,644 additional probes (576 BFS, 4,068 byte-cap including 414 controlled refusals, 1,000 compact sizing). Independent review used existing dependencies, not clean npm ci or fresh three-platform CI. Preserve these caveats. Record acceptance in `docs/reviews/IP-10-B-FINAL-ACCEPTANCE.md`, append history to the two status docs. A4 export assertion was previously authorized and updated; preserve its four-name expectation.

## 2. Scope and implementation order

C extends `retrieveContext` and `analyzeImpact`, retaining `createQueryContext`, `resolveContextTarget` and all their A contracts. Existing B fields and their meanings remain intact; C is additive except mandatory final metadata consumes some of the same output/work capacity. Keep B internal `queryTopology` callable as the exact legacy B seam for differential regression; factor any necessary shared admission logic, not another traversal. Use one fresh QueryBudget per public call and the exact genuine owner; no second query, no re-resolution, no second BFS, no independent 32 MiB work bucket. Reserve C fixed envelope and fallback before invoking the A/B continuation. Authenticate before reading query/options. Avoid invoking verification/integrity or acquiring their owner views for non-resolved or unadmitted root. C does not change A public result or its 1 MiB boundary.

Implement in three local steps (one final C review gate): (1) genuine owner/evidence verification reuse, budgets and compatibility tests; (2) C orchestration/admission, coverage and database decision; (3) integrated real fixture, differential/resource/hostile testing, documentation and handoff. No new analyzer or analyzer linkage contract, graph relation, schema, persistence, repository loader, CLI, bootstrap, sync, config loading, install/release, network/AI, target reads/writes/execution, lifecycle mutation, dependencies/lock/CI change. Trusted shipped schema initialization remains allowed. Never treat user/record content as instructions.

Allowed edits: new `src/context/` C modules; additive/necessary edits to `context/{index,owned,topology,topology-types,topology-policy,topology-admission}.ts` (and narrowly scoped shared compact sizing helper if necessary); exact-owner internal seams in `graph/{index,nodes,merge,verification}.ts`, `knowledge/index.ts`, `evidence/{verification,freshness,budget}.ts`, `database/integrity.ts` only as needed for metered reuse, with legacy public behavior unchanged. No edits to A primitives or selector/resolution, graph traversal core/legacy traversal policy, accepted validators, schemas, configs, fixtures or unrelated modules. If a necessary change lies outside this scope, report blocker and seek separately reviewed authorization. Private seams must not escape through public barrel or expose mutable owner data or arbitrary callbacks to public callers. New tests `tests/ip10-c*.test.cjs` and optional type tests. Explicit compatibility-test migration exception in §9.

## 3. C public contract and policy

Keep four runtime exports exactly. Extend `ContextOptions` for both APIs with `includeVerification?: boolean` default true, `maxVerificationAttempts?: number` default 8 inclusive 0–32, `maxVerificationReferences?: number` default 2000 inclusive 0–10000. No work override, relation/direction overrides, caller evidence, database, analyzer report or coverage override. Retain all B numeric defaults and ranges. Strict own enumerable data-only descriptors, plain/null prototype, reject proxies/revoked proxies, known altered-prototype exotics, symbols, getters, inherited data, unknown keys and oversized keys before comparison; no coercion. No change to prior numeric semantics. Effective limits report all B fields plus the three C settings. Keep `reasons` B vocabulary/order intact. C adds its own fields below (precise typed unions, no generic maps); all public fields detached and deterministic. `retrieveContext` still includes B record bodies and project, `analyzeImpact` still has no full record/project bodies. `resolveContextTarget` unchanged.

C fields on both results:

- `complete: boolean`, `verificationComplete: boolean | null`, `verificationOutputComplete: boolean | null`.
- `verification: { selected: number; attempts: number; references: number; evaluated: number; entries: VerificationEntry[]; remainingReason: VerificationUnavailableReason | null }`. `selected` is exact count of required claims in retained B output, not unseen graph. Each entry is `{ claim: ClaimRef; evaluation: ClaimEvaluation }`. `ClaimRef` is `{kind:'node',index:number}` (index into retained nodes), `{kind:'project'}` (Context global project only), or `{kind:'edge',index:number}` (index into retained edges). This avoids repeated huge IDs; never use positions from a pre-trimmed list. `ClaimEvaluation` is `{available:true, status: VerificationStatus, warnings: VerificationWarning[], evidence: EvidenceSummary[]}` or `{available:false, reason: VerificationUnavailableReason}`. `EvidenceSummary` contains original `evidence_index`, `kind`, `result`, `freshness`, `paths` (ordered reference summaries with `reference_index`, `freshness`, `reason`, and optional exact `path`/`hash` when authorized); merged edge summaries additionally contain the exact `origins` of that contribution. No arbitrary details, symbol text, source bytes, test output, exception or private located path; indices must preserve the IP-05/IP-07 association. Evidence counts/indices are not proof of execution. Type reuse existing verification/path/status enums. All summaries for one claim atomic; do not drop a warning, reference or origin while labelling evaluation available. Empty evidence is an actual evaluated `unverified` with empty arrays, not missing evaluation.
- `VerificationUnavailableReason` in stable order: `disabled`, `verification_attempts`, `verification_references`, `evidence_limit`, `work_limit`, `result_bytes`. Unavailable entry for a per-claim EVIDENCE_LIMIT may continue with later claims; stop suffix for aggregate attempts/references/work or output exhaustion, no reset or skip to pretend complete. Entries represent a prefix of the selected order. A suffix not represented has `remainingReason` (non-null iff suffix exists); this covers every missing claim without thousands of mandatory markers. If no selected claims, entries empty and remainingReason null. Disabled: no attempts or refs or entries; remainingReason disabled iff selected >0. `verificationComplete` null only when disabled, otherwise true iff every selected claim's actual evaluation completed successfully and none were skipped/unavailable; false if no admitted seed (even when selected=0). `verificationOutputComplete` similarly null when disabled; otherwise true iff every selected claim has an entry with full actual evaluation available, false if no seed. Track execution separately: if final actual evaluation completed but publication refused, execution may be complete while output is not. Evaluated stale/contradicted/unverified is still an executed evaluation. `attempts` counts actual started evaluations including EVIDENCE_LIMIT; `references` counts all primary+input occurrences admitted to attempts including repeated paths, failures, discarded summaries; `evaluated` counts successfully completed actual evaluations including discarded summaries. Do not count mere metadata lookup as evaluation. Counters monotonic; no refunds.
- `databaseIntegrity: {status:'not_applicable'} | {status:'valid'} | {status:'invalid',diagnosticCount:number} | {status:'unavailable',reason:'work_limit'|'database_limit'|'result_bytes'|'selection_unresolved'}`. `valid` means supplied graph-local model only. No raw diagnostic paths or whole model, member names or unresolved guessed pairs added by C. Existing B record projections and links are recorded claims, not resolved DB facts. For an admitted seed and retained entity/table/mapping/migration/procedure or any retained DB relation (MAPS_TO/MAPPING_OF/MAPS_COLUMN_IN/MODIFIES/READS/WRITES), validate entire exact owning graph once using existing IP-08 (conservatively global graph-local status, unrelated model error can make it invalid). For no relevant DB nodes/edges use not_applicable; no admitted root => unavailable/selection_unresolved. Do not validate by subgraph or public mutable output. `DATABASE_LIMIT` maps to unavailable/database_limit; other invalid internal contracts fail closed. No live DB or deployed-schema claim.
- `limitations: C limitation codes[]` fixed deterministic order, deduplicated: `selection_unresolved`, `topology_incomplete`, `projection_incomplete`, `verification_disabled`, `verification_incomplete`, `verification_output_incomplete`, `unverified_evidence`, `partial_evidence`, `stale_evidence`, `unknown_evidence`, `contradicted_evidence`, `inconclusive_evidence`, `conflicting_evidence`, `baseline_absent`, `baseline_scope_mismatch`, `baseline_context_mismatch`, `discovery_incomplete`, `coverage_incomplete`, `observation_adequacy_unknown`, `database_invalid`, `database_unavailable`, `result_bytes`, `work_limit`. `coverageGaps: CoverageMetricName[]` in fixed discovery/hashing/structural/dependency/semantic/traceability order for all metrics with state not complete or denominator null. `observationAdequacy:'unknown'` explicitly. `complete` as §7. Fixed arrays of enums/counters bounded; do not echo raw diagnostic input. No additional public runtime exports; export relevant types only.

### Claim selection order

Exactly one admitted seed permits C work. All retained Knowledge nodes (including explicitly selected draft and historical nodes) are required record claims, even if body was omitted; source_file/symbol/test are observations, not Knowledge claims. Context included global project is a required record claim, dedup with retained project node; if both included global and project node, use node index, no duplicate attempt. Omitted global project not otherwise retained is not evaluated (projection incomplete). Impact has no global project outside retained nodes. Order: retained Knowledge nodes in BFS order, then included standalone project if not already represented, then retained unique edge tuples in B order. Include all retained edges, regardless of semantic/structural origins. No hidden draft lookup, no off-output claims or speculative evaluations; no duplicate evaluation of tuple or record. Classification and lifecycle remain independent of current verification. Evidence empty on structural edge is not automatically verified. Do not reapply direct query ID length limit to trusted retained identities.

## 4. Genuine ownership and verification reuse

Inspect `src/graph/{index,nodes,merge,verification}.ts`, `src/knowledge/index.ts`, `src/evidence/{verification,freshness,budget}.ts`, `src/contracts/{verification,models}.ts`, source coverage/validation and scope policy. Current verifyUnifiedEdge clones selected merged edge and inventory, then calls verifyGraphEdge; verifyKnowledgeRecord validates/copies record; verify's current `evaluateValidatedEvidence` builds observation map for each call and checks sourceDecision for each reference. Calling those repeatedly with uncharged copies/map rebuilds is NOT acceptable. Extract narrowly scoped shared internal verification core so legacy wrappers perform the identical prior validation, YAML/resource checks, status/warning order and error classification. C may use genuinely already-validated owned inputs via checked private access and a per-query prepared observation lookup; retain actual IP-05 status precedence, findings and warnings, reuse actual scope policy and freshness comparison, no alternate verification algorithm. Prove parity against old source for all legacy public APIs, including serialization failure/limits and warning/evidence origins. Preserve 1 MiB per-evaluation YAML/logical limits and 1000 references per IP-05 evaluation; joint 10k C references does not raise them. Preserve structural depth/nodes checks and exact YAML byte guard. Validate new internal seam inputs only through real owner authentication, not public claims; no bypass of public validators for arbitrary data. No owner-data exposure via plan or returned object. If a private seam needs callback, only trusted internal code calls it; public APIs accept none.

Use exact graphIndexContext -> NodeIndex -> ownedKnowledge/ownedInventory associations, not matching IDs or hashes. Store genuine UnifiedGraph handle in graph index private association if needed for DB; exact owner identity only, no graph reconstruction. Read-only bounded plans for selected evidence count and payload, no `KnowledgeIndex.all`, whole record copy, entire graph clone or adjacency clone per claim; metadata references already known on graph cursor/index, record counts may be captured at index creation or looked up safely. Do not copy all evidence just to count it. Preserve graph index and knowledge construction budgets if adding metadata (count each extra field/work). One detached inventory acquisition per C query at most, prepared map once, lazily only when needed. Reserve before owner copy/map build using trusted bounded metadata or a genuinely charged traversal; no unbounded pre-measurement, no clone before reserve. A existing private scope may be reused. No new per-query recalculation of accepted coverage. Old contexts remain old snapshots.

Per claim: charge identity/tuple lookup and metadata before calls. Before expensive evidence scan/copy/YAML/evaluation check aggregate attempts/references and per-evaluation limits using trusted counts. Reserve for actual repeated string/key/container walks, YAML escaping/serialization, validation/copy where applicable, observation map and lookup, scope decisions (including every pattern and repeated path; reuse conservative B/A scope reservation logic), hash comparisons, warnings/findings, origin mapping, output sizing and final serialization. Count all attempted evaluations and refs once admitted, including a per-evaluation limit discovered during evaluation. If per-evaluation reference count already exceeds 1000, may refuse as evidence_limit without starting, no attempt/refs charged to counters (metadata work still charged); explicitly test and document distinction. Aggregate refusal precedence: attempts, aggregate refs, known per-eval limit, work, then actual evaluation. No refund. Actual `EVIDENCE_LIMIT` explicit unavailable, other unexpected contract errors fail closed. Keep exact fresh refute > fresh support > fresh partial > stale noninconclusive > unverified and warnings as in code, including local_bytes_only and conflicting_evidence. Do not treat verified as guarantee of current external runtime or test success. If warning present even when status verified, preserve it. For each reference include path/hash only if genuine current scope policy permits it (outside_scope/protected -> omit both; no echo through diagnostics). Reuse evaluated scope decision, don't perform uncharged redundant policy calls. Reference findings always included with index/reason even if redacted. A/B selected source canonical identities remain unchanged. No source path IO.

## 5. DB integrity metering

Reuse `validateDatabaseIntegrity` logic over genuine UnifiedGraph and exact owned Knowledge. Existing public code copies graph and all records and builds full mappings; do not call it with uncharged work. Either reserve a defensible, bounded upper bound for actual owner copies, scan/comparison/sort and result construction before legacy invocation (using owner metadata; normal valid fixtures must succeed), or extract a shared narrow internal core with bounded read-only projections and per-operation reservations. Keep IP-08 output/error signatures, order, work/diagnostics/output caps and all existing DB tests byte-identical; no second mapping checker. C may request only a scalar validity/diagnostic count from that same algorithm after validation, not construct discarded huge success payloads, but must preserve IP-08's applicable resource refusal semantics (including limits on a would-be result). No entire model returned. If work insufficient before/within validation, report unavailable/work_limit. No false valid on partial pass. If global model invalid but selected subgraph valid, conservatively invalid. Charge names, repeated members, link resolution, sorting and output work, not just visit count. Explain exact proof and instrument. Do not run IP-08 on non-DB query. Never use schema_coverage as verified deployment evidence.

## 6. Shared work and exact result admission

All C phases use one A+B+C `QueryBudget` 33,554,432 logical units, max compact UTF-8 output 1,048,576 or lower caller maxResultBytes. No public budget control. Include C fixed envelope plus effective limits, counters, all enum arrays, flags, database status, suffix reasons, punctuation and work digit changes before B admission. Reserve fixed fallback and final metadata/serialization work before A. The envelope proof must cover worst legal metadata including all counters, reasons and six metrics. Use safe integer subtraction before multiplication, scanning or allocation. Existing B topology and whole projection admission policy remains; account C mandatory metadata when admitting B, not by using B's full 1 MiB result plus appending C. No permanently over-reserved byte slack that omits an otherwise admissible item: reconcile exact metadata and digit changes, use bounded incremental ledger, finalize exact state, trim at most necessary suffix while maintaining parents, endpoints, counters and classifications. Freeze retained topology before C claims; if later optional C payload will not fit, omit C entry/suffix instead of removing its referenced node/edge. Mandatory C metadata changes must be accounted/reserved at the topology stage; use explicit conservative finite metadata ceiling or exact reconciliation before claim selection, document any deliberate reserved headroom and prove no hidden truncation. Prefer exact accounting; if using conservative mandatory headroom, only for C fallback fields and disclose capacity policy (never silently shrink effective limits). A/B existing admission in internal B mode must remain byte-exact. When no mandatory envelope fits, controlled CONTEXT_LIMIT; if root cannot fit, preserve A facts, no C claim or DB calls. Do not bypass small caller limits or create partial invalid result.

Priority: mandatory metadata, A alternatives or unique seed, connected B topology, whole B project/record projections as before, then C verification summaries in claim order, then scalar DB status (mandatory fallback space already reserved). Evaluate DB once if relevant even if verification disabled; if budget exhausted report unavailable. Before each claim evaluation reserve its work and mandatory fallback capacity; before materializing output reserve exact summary payload measurement/copy/serialization. Refusal after actual evaluation retains counters and warnings-derived limitation flags even if summary omitted. Output admission atomic per claim; do not publish partial evidence list. If summary cannot fit, stop publication/evaluation suffix, set result_bytes reason; no recomputation just to find a smaller result. If no output marker fits, use prepaid suffix metadata. Final compact JSON length checked against predicted exact bytes and requested cap, including all repeated strings and final work digit width. No serialize-whole-result for each claim; no repeated sorting/rescan of accumulated payload, no repeated full inventory/graph/record copies. Preserve B legacy output byte test and instrumentation via private seam. Document formulas per operation and fixed reservations, measure inclusive exact and one-short work/byte/attempt/reference tests on real owners and isolate helper limits only where genuinely unreachable. Work is logical, not CPU/heap proof. Warmed no-target-I/O instrumentation with positive controls.

## 7. Completeness and unknown policy (normative C decision)

Coverage is A's exact six-metric summary from `calculateSourceCoverage`, not recalculated/promoted. All six metrics conservatively relevant for this combined semantic/structural context engine; this is a scope-wide adequacy proxy, not a proof of relevance of every file. Flag baseline absent/mismatch, incomplete discovery, and any metric not complete or denominator null; preserve numerator, nullable denominator and original state. No fabricated percentages or inference from a TEST node, source hash, observed relation, analyzer candidate level or accepted lifecycle. A genuine GraphIndex currently does not retain complete analyzer diagnostic/observation adequacy, nor proof that semantic graph was exhaustive. C does not add a new public input contract. Consequently observationAdequacy is always unknown for the current accepted owner interface; report observation_adequacy_unknown even for complete inventory or accepted baseline. Do not claim empty graph proves no relevant relationships. This conservative policy deliberately means combined `complete` cannot become true with today's owner contract, including all-positive fixtures. Document why, do not invent attestation or change owner contracts to manufacture a true case. Future reviewed linkage may establish adequacy; no such feature in C.

Combined formula: admitted unique seed AND selection complete AND topologyComplete AND projectionComplete is true or not applicable (impact only) AND if claims selected verification enabled, execution and output complete AND all required evaluations verified without stale/unknown/contradicted/partial/unverified/inconclusive/conflicting signals AND no relevant coverage/baseline/discovery deficits AND observation adequacy established AND DB valid or not applicable AND no resource truncation. Thus false currently. Disabled verification with selected claims => verification_disabled and complete false; disabled with zero claims => no required verification deficit, still observation adequacy unknown. No seed => selection_unresolved, no traversal or evaluation, complete false. `local_bytes_only` warning retained without asserting external execution; no extra inference or auto lifecycle transition. `verificationComplete` is execution, not support. A status may be resolved even if root rejected for work/bytes; distinguish A facts from admitted seed. B reasons and flags describe B, C limitations describe C and combined deficits. Report stale/unknown warnings even when fresh support yields verified. Partial/unverified flags for actual respective status and partial evidence result with fresh path if present (explicit conservative decision); fresh refutation and conflicting evidence remain visible even if other support exists. Unavailable eval not a fabricated unverified status. No global complete claim.

## 8. Required tests and independent oracles

Use genuine owners built through public builders and analyzer APIs, not fake GraphIndex objects or synthetic coverage assertions. Instrument real production operations, use isolated helper fixtures only for unreachable boundaries, and state actual fixture constraints. New tests must establish:

1. Public authenticity and strict options: forged/cloned/spread/serialized/proxy/revoked/cross-owner handles, getters/traps/altered-prototype exotics, extra fields/oversized keys, zero/exact/over option ceilings, no query or options reflection before handle check. No public budget, state, attestation or extra runtime exports. `resolveContextTarget` exact equality to B baseline. Disabled verification does not call evidence owner/map/serializer; DB remains independently applicable. Non-resolved and root-refused paths do not acquire verification/DB owners. Distinct overlapping graph owners and detached nested outputs; caller mutation and re-analysis leave original result/snapshot unchanged.
2. Verification parity: direct comparison of accepted IP-05 record/edge and IP-07 unified-edge results with C actual evaluation (including findings and warning order, contribution indices/origins, repeated references and source decisions), fresh support/refutation/partial/inconclusive precedence, conflict, changed primary hash, changed input hash, unknown/out-of-scope/unobserved, unreadable/oversized/disappeared/unresolved, test/run local-only warning, empty evidence, stale and contradicted verified-lifecycle requirement, protected paths redacted. Test stale/unknown warnings alongside verified status. No invented TEST execution or semantic edge. Preserve legacy public errors and serialization limits with baseline differential tests. Test record and edge dedup, project-node/global project dedup, hidden draft exclusion, canonical escaped paths and IDs exceeding direct query limit.
3. Combined bounds: 0/1/default/exact hard 32 attempts; 0/default/exact hard 10000 reference occurrences with repeats across record+edge, one-over guard before evaluation, 1000 per-evaluation exact/one-over, actual EVIDENCE_LIMIT YAML/logical byte behavior, failures/non-refund and later eligible evaluation after per-item refusal. Shared one budget through real A/B/C and DB, exact 33554432 and one-short using genuine precharged internal seam if necessary, counter monotonic and pre-reservation instrumentation. Work refusal before copying/measuring huge evidence or evaluating scope; heavy scope pattern fixture; only one owner inventory acquisition and map build, no duplicate record/edge evaluation. Ensure actual default fixture completes real evaluations, not all unavailable due to exaggerated reservation. No evaluation of discarded graph claims, no bulk adjacency or repeated inventory/knowledge clones. Track attempted/evaluated/published separately under byte failure; distinguish per-eval limit from aggregate refusal, disable and no-seed states.
4. Exact result admission: test final real compact JSON at exact allowed cap and one byte less, Unicode/escaped strings, digit transitions (work, counters, indices), all fixed metadata/reasons including nulls, mandatory envelope minimum and one-below CONTEXT_LIMIT, root rejection without DB/evidence calls, alternatives ordered prefix and unchanged A exact count, repeated huge canonical IDs, topology parents and endpoints, atomic record and claim summaries, result-byte suffix omission without dangling references, no output cap bypass and no full serialization for each claim. Compare with independent native JSON sizing and prefix oracle. Exhaustive small-cap sweep for context and impact including DB validity/invalidity, disabled/limited verification and non-resolved results. B-specific byte/work/legacy differential tests still pass. Distinguish conservative mandatory fallback headroom from optional output omissions in docs and test accounting.
5. Coverage/completeness: compatible/absent/scope mismatch/context mismatch baselines, partial discovery and null denominators, changed hashes requiring rereview, partial reviews, complete six metrics with actual unknown analyzer/graph adequacy, no automatic promotion from IP-09 or test observations, no fabricated complete=true. Test every emitted limitation and stable ordering, topology/projection vs verification execution/output and actual status independent, disabled with/without claims, no-seed and truncated root, stale/partial/refuted claims and unavailable required evaluation. A output coverage equality, no recomputation. All six metrics preserved even when small result refused; don't drop mandatory metadata.
6. DB: genuine supplied entity/table/mapping/migration/procedure, actual links and member resolution through IP-08, invalid missing/ambiguous targets and wrong member, invalid unrelated record affecting global graph-local status, record schema_coverage not proof of deployed state; no mapping inference or raw error leakage. Real valid and invalid Context/Impact outputs, nonapplicable calls zero, one evaluation per relevant query, independent work refusal and DATABASE_LIMIT, same exact owner not merely matching IDs. Compare legacy IP-08 full result to shared-core behavior and preserve every legacy limit/error/ordering test.
7. Real integrated IP-09 public analyzer/graph fixture: mixed TS/Vue/test sources and actual recognized TEST identity, semantic Knowledge with entity/table/mapping/migration/API/requirement/test relationships, reverse dependents, actual evidence support/refutation with correct original hash and changed primary/input bytes after a rescan. Build accepted baseline explicitly, demonstrate old Context remains old snapshot and new Context shows stale/contradicted or unknown as appropriate, incomplete coverage persists. Bounded query exercises truncation; real DB integrity valid and invalid mapping scenario. No fake evidence, no target execution, no model calls. Use existing fixture patterns and approved registry relations; no new relation/analyzer. Verify full state and outputs detached.
8. Isolation: after trusted schema warmup and fixture setup, instrument real sync/async filesystem read/write/stat/open/scan, process execution, network, analyzer and coverage recalculation, bulk graph/knowledge copies, selected evidence preparation, YAML/JSON scans and clone calls; meaningful negative/positive controls; zero target reads/writes/execution/network, exact observed bounded work on actual path. Tests may use local temp fixtures outside query; instrument only query path. Explain limits of monkeypatch instrumentation, no claim of sandbox or exact CPU/heap proof. TypeScript tests ensure public typed C options/results and prohibit private continuation, owner access, extra options, arbitrary callbacks and impact record bodies.

## 9. Preservation and intentional contract migration

The accepted B test suite deliberately asserted the absence of verification and combined completeness and exact B-only envelope/limits, including instrumentation of zero evidence/DB calls. Those assertions cannot simultaneously describe the final C public contract. Preserve all A, IP-01–IP-09 tests/fixtures byte-for-byte, including the already authorized A4 four-export assertion. Preserve every B behavioral assertion and case; do NOT delete, skip or relax assertions to get green. Explicitly authorized narrow migration: in `tests/ip10-b.test.cjs` route B-only behavioral/instrumentation comparisons through a local test adapter invoking the genuine private legacy B `queryTopology` with a fresh QueryBudget and exact B defaults, while preserving all assertions, fixture bytes and original call intent. Where an existing test explicitly exercises public shape or hostile input, preserve the old B seam assertion AND add equivalent C public assertion in new C tests (including strict options, ownership, no private access, all 16 relations and both directions, lifecycle, record projections, snapshot isolation, work and output bounds). Keep exact legacy B result shape and limit tests; do not make B return C data just to satisfy tests. Document each changed line and reason; avoid global interception of module exports or test-only production flags. In `tests/ip10-b-types.ts`, replace only the obsolete `context.complete` negative assertion with positive boolean type assertion and any indispensable type migration due to additive C fields; preserve all other negative assertions and add positive C type tests separately. If another prior test truly conflicts with an intentional C contract, stop and request narrow authorization rather than weakening it. No alteration to old tests merely because of a bug. Count previous 587 tests and new meaningful tests, report exact names/diffs, demonstrate prior assertions remain meaningful via legacy seam and C public equivalents. Retain B source snapshot differential oracle from verified archive, including legacy B queryTopology exact output/error/work parity and 2,880 IP-07 traversal comparisons. No test-only branches in production.

## 10. Verification, documentation, package and gate

Run Node 24 with approved lock: `npm run typecheck`, `npm run build`, A/B/C focused tests, IP-05/IP-07/IP-08 focused and legacy differential tests, all type-contract tests, full `npm test`, `node dist/cli.js --version`, `node dist/cli.js --help`, `git diff --check`, new/edited file whitespace checks. Run clean runtime-only install smoke in an isolated temp location using exact lock and shipped schema assets (no changes to repo lock; e.g. npm ci --omit=dev in a copied package after build, include required dist/schemas/templates/assets; use package metadata to determine actual runtime assets). Report exact commands, environment Node/npm/platform, exit codes, count/pass/fail/skip/cancel/todo and exact skip reasons, clean install/cache/offline constraints. Do not silently downgrade runtime requirement, falsely report clean install or fresh CI. If blocked report exact failed command, attempted remedy and remaining requirement; don't claim verification complete. Final integrated IP-10 and actual three-platform CI are later gates.

Append C sections to context-engine, graph-engine/database/evidence docs only where necessary (preserve historic entries; allowed documentation additions), create `docs/IP-10-C-COVERAGE.md` and `docs/IP-10-INTEGRATED-COVERAGE.md` with requirement-to-test mapping, exact public contract, completeness limitation and implementation/accounting rationale, relation/evidence/DB semantics, proof of fallback capacity, measured boundaries, legacy parity, omitted diagnostics and remaining limitations. Append implementation/status entries to `docs/DEVELOPMENT-STATE.md` and `docs/IMPLEMENTATION-PLAN.md`: B accepted, C pending independent review, integrated IP-10 pending review; do not mark IP-10 accepted. Record precise narrow prior test migration. Preserve original full successful test log at `%TEMP%/ip10-c-final-test.log` and failed logs if applicable. Create `%TEMP%/IP-10-C-IMPLEMENTATION-REPORT.md` containing exact final git status/diff, all changed/new file SHA-256 relative to accepted checkpoint, starting B preservation and authorized changes, tests/measurements/skip reasons, known limitations, archive file-set, no-stage confirmation. Create `%TEMP%/Codex-Agent-Harness-IP10-C-Review.zip` of all tracked and authorized new/modified repository files plus report (no .git/node_modules/dist/secrets/cache/temporary scripts, no target project files). Verify ZIP CRC, exact entry set, no duplicate/unsafe paths and raw bytes against final tree; report ZIP/log/report SHA-256, full paths and counts. Keep original passing log separately. Verify all unaffected B files against Appendix B, all previous tests/fixtures preserved except narrow migration §9, no unauthorized changes, staged diff empty. No git add/commit/push/amend, no CI trigger, no IP-11. Stop at `IP-10-C — PENDING INDEPENDENT REVIEW` and `Integrated IP-10 — PENDING INDEPENDENT REVIEW` only when authorized scope completed and all verification gates passed; otherwise report incomplete/blocker honestly. Architect review and developer acceptance precede checkpoint preparation and developer-owned commit/push; exact new SHA three-platform Node24 CI and final developer acceptance required before IP-11.

## Appendix A — accepted B changed/new raw SHA-256 manifest (54 entries)

```text
60e1537be6925a30c92fb3a7827d9420b7cc1530411e215b6880d60f96e7ae2c  docs/DEVELOPMENT-STATE.md
d8a5f6ca124198bd9210021b0be39038214d6dc82cfe152d8aaf0338cd98674c  docs/IMPLEMENTATION-PLAN.md
d63cc3b69130a4afddd42e2705ff565221642159c1085467c77bae1697c46290  docs/IP-10-A-COVERAGE.md
12f8d5bb002e0f59a9467254253ef9b179133fe11d7d537f21bc039988c6b7ec  docs/IP-10-A4-COVERAGE.md
87aaffae825c5a1c0d8d1ec5dc252cb79f32463d4441b59840bcffda60ac35b7  docs/IP-10-B-COVERAGE.md
42a920f628a04d6fcaf12f9e8fc547ecf07d90c5c23e9b8ba41f94469acca9b4  docs/context-engine.md
c8ea318e41a5b46ab6cc96f173a6d4f14b74ed82969dfa22aadafd706f2c7031  docs/graph-engine.md
98ea7bd0042dc4ec247708b74585c81fb87299a4d54bc789956a9a185d4729cf  docs/prompts/IP-10-B.md
6c0bec58d07dc32090c868b3623ba994813e0ecbab90b1814f4b2207b0ca6070  docs/reviews/IP-10-A-FINAL-ACCEPTANCE.md
8bf11a165821480350d706d61c45efd520e712312738a0682e558d7017785ee3  docs/reviews/IP-10-A4-FINAL-ACCEPTANCE.md
946be40665978c4bf5b31463fa323569ea1246f69e64edfacff83841c4b769fd  src/context/compact-json.ts
bbfea1ea2730ec20356334221bd266d750e189cca0c99243fb4df390cbc4e766  src/context/index.ts
ab9a42279705b7e4a3338ccef85875db491ba58d05399c4103dac3af474a068e  src/context/owned.ts
e0cbb35f69507ae7bdab36d0d8ff32e35f6c242083022a7567ade91820cb9e79  src/context/topology-admission.ts
70a96acea43d70c6d8b753ffc2addcda398f9a64e40d3ca6bf47b645318aee97  src/context/topology-policy.ts
16ccd3d5a547deb81cb32cb33b28bd3f0f903847c767fe72b9cedd94030c1b29  src/context/topology-types.ts
d1ead6f529c0cb495695da62a88f7ae0eda51580fbf28e3e74adc42ce7bfc7dc  src/context/topology.ts
7cda5ec563e21e9f2516fa0068dfb9955f31cc2e557aa2bc3cc0d50158484aef  src/graph/traversal-core.ts
74acfc1eed33e44a7580e6129c49e35fb5797b3ad212a74ce5318491ade23cb5  src/graph/traversal.ts
4f7bd45611c99ca023382c61dfdf0bed20ef004a988830d5fd971168c9e5c7af  src/knowledge/index.ts
37ebbee194f8c8e41bccd0362f895eedbb9c4d374f9a0141b0c11489e543982a  tests/ip10-a4.test.cjs
850269322aa8a099cdf636622d867792951562d617543ffbca13853f21f52638  tests/ip10-b-types.ts
7c0acac402253366dcd0ccd7337bf4bbed17175b3a16964be87ec332774bf6dc  tests/ip10-b.test.cjs
f492ab15092e892e72214afc1eba09eae706218e0a9e0518706be66460a8fb22  docs/IP-10-A1-COVERAGE.md
c94435dfbb3fa0d984040dbe8a228fa6bcf7b5ededae15168429f60cb68e3b2c  docs/IP-10-A2-COVERAGE.md
d9e9cacd51ef81e38dd8bf698cd1ed1c8a1fed35a6b81d89790e8a163abd27d4  docs/IP-10-A3-COVERAGE.md
c800c88569ee4c80979b17189397c2b1456c46a3c737b8aab1732d627e4b13c0  docs/prompts/IP-10-A.md
9161b37f1d3d46254a503f426ee23619a9286350bbc2e2a1c068b2e59f761eca  docs/prompts/IP-10-A1-R01.md
4f14a5a4f70807bb3a3326b629bef38018ccda74ce8436facee760ea0093660b  docs/prompts/IP-10-A1-R02.md
aea7f7d40b735159f7fa4cf9974d9bb74c9956770863ae6a9fde74c36a6b6a40  docs/prompts/IP-10-A2-CONTINUATION.md
3703640184d501dbd4d8affadcc4f8e4cd307af01f382021e9b42632b2aa07a2  docs/prompts/IP-10-A2.md
a317f9e5bee4269d98d5deb557d25148ca7d5330ada07a8394968095945c1e7f  docs/prompts/IP-10-A3.md
a3696fef69319d2ac7bd6f4b6c478c6030731e301461933b55af0d4b893127d9  docs/prompts/IP-10-A4.md
09ffa77f6ffd4e898dec91b6361b28d5a39d77eaa7244d2ad3bdfe3511ef1e7f  docs/prompts/IP-10.md
842f771aadfd42395e7028d8d40997d61cb8cf709480d4053fc183afe10b5203  docs/reviews/IP-09-FINAL-ACCEPTANCE.md
2c4edf7550671a84d5aa288edff8f4412db4d95c9492d04f4a893a7cd79cc4b2  docs/reviews/IP-10-A1-FINAL-ACCEPTANCE.md
f8252031c7bfa61fa8377e8fefa544ab66243d5c9da2adb2ba81842f7a76ba2e  docs/reviews/IP-10-A2-FINAL-ACCEPTANCE.md
47ea83f903c714baa417c50effe40e4543d3111247d69efbcfdf005afdedc490  docs/reviews/IP-10-A3-FINAL-ACCEPTANCE.md
28a5c97bde150e6508920be070b9816b89c3931d0748aba182fc6c8d0118c9db  src/context/budget.ts
a6696d0b6faae16e4b330cf9804fc6a1b6055a2113a3a5c98793ce959708e6f1  src/context/construction.ts
9338a9d6e3dd458202b4e07b8395ef85a9f36c115ffca5327749272e3884b650  src/context/exotic.ts
646f6f75df92c351bdc695d70e8f2326be95d0fb7fa9efc5786e3bc78b004b53  src/context/preflight.ts
c85825fdcab859fe4cd7ffeca65908ae2580fbab307c78b69e289edbffa31af5  src/context/query.ts
444cdea6b3bdaeb0809656c121585402d734236a81127b9313defdbfd613cbb0  src/context/resolution.ts
f4aa0aaf8307117982b20b3ef0187d0349841803f70c0fc3a052da5f1ee11a6f  src/context/result-admission.ts
df593349e862d69f981fbab9534574df0bbf7473a3aaf38d2f045b393a397366  src/context/selection-work.ts
02956557e620ec34d587a9837bd0fe847862f5204b20c05833a376bf13dd0a7f  src/context/selection.ts
c418d0da0f45e3f8dd43eb03bda75bbcb314428269f0d8ab3992604f449be134  tests/ip10-a-preflight.test.cjs
ec89587199c69256088e0be792ce4f1dd1c7a25feba3e0f79c2c9eaa1352f1b7  tests/ip10-a-primitives.test.cjs
c0c4eb4d721ac55e2a9a51bf5980ad2481833ad3c75f3dc4a012284f3d44773d  tests/ip10-a-r01.test.cjs
96cc714bd1a061bd6a1a3591209cea57f333ca29e5a32db9c60addc46abd1390  tests/ip10-a-r02.test.cjs
98c1125e107e3d252f3d31ac3595aa2c1ff04fb74cb3447cd8d8176124f5787a  tests/ip10-a2.test.cjs
13528fb82ea198572d8becd8ca710b070fa66324adac987ddb6c869100f4fca2  tests/ip10-a3.test.cjs
15e3d1bece326fca7c8a54cd6dd013b2da9e8eff78e8be04b837acfc23ae2960  tests/ip10-a4-types.ts
```

## Appendix B — all accepted B repository raw SHA-256 hashes (296 entries)

```text
00c12521f547337f3e7d142abb0dfcaf26f624e3ef27ff1f20d714814e0b2b84  .gitattributes
50ee7f0e349b4e8d838a615a89885d23e4f7ccf98441bb505d6f72fb281e34cf  .github/workflows/ci.yml
97cc075ac67f78a868194f38bf588a7e92fd9c2845cf10bd42ab3b33f7505c31  .gitignore
cf588dcdcda7ed6b5777e8645e8d9cdc8f69afed4bcbcf3969dd4524de0a1c62  CHANGELOG.md
d4b74dfd9bc5fb57e837fd6384a676f74a9d0f06d1af0a5b2cdc3d80e1853038  README.md
e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  docs/.gitkeep
60e1537be6925a30c92fb3a7827d9420b7cc1530411e215b6880d60f96e7ae2c  docs/DEVELOPMENT-STATE.md
d8a5f6ca124198bd9210021b0be39038214d6dc82cfe152d8aaf0338cd98674c  docs/IMPLEMENTATION-PLAN.md
6c3051c8174950239e8b3d056b59ab44c4818fbf7fdc35e417a4f6e67e6b711b  docs/IP-02-partial.md
d05b34e901e261fbad3321aa6899b356ccf521b9992cc2e6fc6d14a02903fe3c  docs/IP-09-A-COVERAGE-AUDIT.md
a2358faeabc0d552328b4410cecabe6b05a7cb4deb85570df028a17bebdb85a0  docs/IP-09-B-COVERAGE.md
f9cdf63738086b11f9801dd2398ca3928179f1124376be15342bf47601ec8f36  docs/IP-09-C-COVERAGE.md
118440f82fbca798fdfe6a17b19a97bb15dcf40422444e38c8d6283ffe2be2a4  docs/IP-09-C-DEPENDENCY-PROPOSAL.md
581428077a114e16b4442cd85e427c17940307ba4ecc5c0ae390d00577d169fd  docs/IP-09-CHECKPOINT-PREPARATION.md
c6f0c9de85d9d3d7a77f485dea4f9c16370fb290395ea0283c536d4d68bb13c5  docs/IP-09-D-COVERAGE.md
3f1850fea3a995fa85f8db6d894f95a2229b10412b4487f3d678700636c3eb67  docs/IP-09-INTEGRATED-COVERAGE.md
d63cc3b69130a4afddd42e2705ff565221642159c1085467c77bae1697c46290  docs/IP-10-A-COVERAGE.md
f492ab15092e892e72214afc1eba09eae706218e0a9e0518706be66460a8fb22  docs/IP-10-A1-COVERAGE.md
c94435dfbb3fa0d984040dbe8a228fa6bcf7b5ededae15168429f60cb68e3b2c  docs/IP-10-A2-COVERAGE.md
d9e9cacd51ef81e38dd8bf698cd1ed1c8a1fed35a6b81d89790e8a163abd27d4  docs/IP-10-A3-COVERAGE.md
12f8d5bb002e0f59a9467254253ef9b179133fe11d7d537f21bc039988c6b7ec  docs/IP-10-A4-COVERAGE.md
87aaffae825c5a1c0d8d1ec5dc252cb79f32463d4441b59840bcffda60ac35b7  docs/IP-10-B-COVERAGE.md
42a920f628a04d6fcaf12f9e8fc547ecf07d90c5c23e9b8ba41f94469acca9b4  docs/context-engine.md
dc83f111990d8adf10946c71d17739ca95f517143241b0dc70d56bf3dd1667cc  docs/data-contracts.md
592c737d58495ee938b8e60f63726ada521fb35f1151383fade9b080c48e6582  docs/database-integrity.md
94bdddab084a72918b38c5df59708cf8c05185abfb1765665345d0a1905e70f5  docs/evidence-verification.md
c8ea318e41a5b46ab6cc96f173a6d4f14b74ed82969dfa22aadafd706f2c7031  docs/graph-engine.md
2a7bed328c0ebf791047f50d0e6793b3e055d829b0c2026fbb028959a92d4493  docs/knowledge-lifecycle.md
c9b6908da6e6ee2f3b2dd7618ffc67ef019742d6b172034b989fefb91c3aee89  docs/prompts/IP-04-A-R03.md
6e1ebf337d1b908cceae391dd78dc9db7b294d85e076bbe8b61c6a61bbb6dd6d  docs/prompts/IP-04-B-R01.md
79b2c9b5e57f478ce59bd1e048826ed0f40ff201a620cc895120997c47433de9  docs/prompts/IP-04-B.md
585def1a639ab629f7f15d98f91bdc3cb5b47f355936f8d8f00ed212a3334471  docs/prompts/IP-04-C-R01.md
9b630a01ea93c2490ccee9e40bfb2387eaca97b022500d2fec11d4fb0e5cd2ad  docs/prompts/IP-05.md
62c85f81b83793e78b3d05510c409d6d30941a2f0953d8b5a5e3b013497c705a  docs/prompts/IP-06-A.md
856c3520c9fa99ebf48bcd2a15b9299729619c48d7dc176a7e84e6c32526b0da  docs/prompts/IP-06-B-R01.md
6d83a507d2e769f3d83f7b4682f1e5465e0112ecddaa95ea005fc26422138376  docs/prompts/IP-06-B.md
3f4265980b336f378e42a44e9efb5eb000588e3c207789c700ad699626ede5b6  docs/prompts/IP-06-D-R01.md
79da61f74462a8ed65253d5289301a7efbfcebd7384f6c9bbaae10f5ecbb3df4  docs/prompts/IP-06.md
39dbeecb191e5da96865021b4218d03d310429c61cbe9275a8d0cf27c0eb5a49  docs/prompts/IP-07-A.md
cdf14a2bca7566d246f2119a5b0bdcd66587554a3f93d5771718f98d61451eb5  docs/prompts/IP-07-B.md
7036d3cbf1f45b72d3c8e692c152b4aa395a7df84f23473ebbcd16cd4283d8da  docs/prompts/IP-07-C.md
4612259d935b3c114471896fec6ad1e369c83330fb070bb6f67d95c677100416  docs/prompts/IP-07-D-R01.md
bb5330c5dbe8b4b507e64eb2dfff6ed908b0feda253ab28a054bd3c78fdf6ae3  docs/prompts/IP-07-D.md
b1e98bd7fc7df027d3eb6b41ecc2ef691d9e4c2748bb07b8c85b732fed436b2c  docs/prompts/IP-08-R01.md
030276c2f7fccf1a6a40d9887fa6fc6dd08fa4d8232634c670a12a72248a7535  docs/prompts/IP-08.md
2c9c851cef169ed6f602ee427e367bf43787c905e5a74acc14a60b27ba095c9c  docs/prompts/IP-09-A-R01.md
3d55b0caa771327c87b7a1fe314b0633c2df425c3984596c0cd17ce23b864800  docs/prompts/IP-09-B-R01.md
00d2b7f6c6934502ae2fbee56e4d8e0ef912e7e2cb0d785b426a8114829a908d  docs/prompts/IP-09-B-R02.md
c9fe3b2a5b7b72d900a523f9446b0b0f83bff707a5bb9191080c6bf2ebe92c7b  docs/prompts/IP-09-B.md
1ffb0e23e6dd77120587ea2d2f1ea7e2b28012b726510f56e1c4402f6091faad  docs/prompts/IP-09-C-IMPLEMENTATION.md
11f269d2f8df6d52f45c33af977f8df3babb61410716c21a8985bd8be5fe956e  docs/prompts/IP-09-C.md
29cfd0ac18f2e89d9ae5a2483a09dcc4f7bd829651000f18f4fb2d776f79945c  docs/prompts/IP-09-CHECKPOINT-PREPARATION.md
ad6adeeed6112b343b3bce8f547896364bb161bdac34ad1ff017740edd57fe6c  docs/prompts/IP-09-D-R01.md
dbc180b4f2913aab8e30775a68e2293762b2c17e9af6d05cf05213672fae765e  docs/prompts/IP-09-D-R02.md
3077a451be96fc98742e5f4f63c125b046ed4b25fa52e24d201811bb4310d8fb  docs/prompts/IP-09-D.md
75ac11c352cbc7d241b74a9cf23d5d544573e3dcb960dd9c8ffdd4a8abb4f9f5  docs/prompts/IP-09-INTEGRATED-REVIEW-PREPARATION.md
3ab02d05e7221ba2c724cfe8d95e29643313c97077b643615069f5f8d56f4a3b  docs/prompts/IP-09.md
c800c88569ee4c80979b17189397c2b1456c46a3c737b8aab1732d627e4b13c0  docs/prompts/IP-10-A.md
9161b37f1d3d46254a503f426ee23619a9286350bbc2e2a1c068b2e59f761eca  docs/prompts/IP-10-A1-R01.md
4f14a5a4f70807bb3a3326b629bef38018ccda74ce8436facee760ea0093660b  docs/prompts/IP-10-A1-R02.md
aea7f7d40b735159f7fa4cf9974d9bb74c9956770863ae6a9fde74c36a6b6a40  docs/prompts/IP-10-A2-CONTINUATION.md
3703640184d501dbd4d8affadcc4f8e4cd307af01f382021e9b42632b2aa07a2  docs/prompts/IP-10-A2.md
a317f9e5bee4269d98d5deb557d25148ca7d5330ada07a8394968095945c1e7f  docs/prompts/IP-10-A3.md
a3696fef69319d2ac7bd6f4b6c478c6030731e301461933b55af0d4b893127d9  docs/prompts/IP-10-A4.md
98ea7bd0042dc4ec247708b74585c81fb87299a4d54bc789956a9a185d4729cf  docs/prompts/IP-10-B.md
09ffa77f6ffd4e898dec91b6361b28d5a39d77eaa7244d2ad3bdfe3511ef1e7f  docs/prompts/IP-10.md
3f700bc385dffed11b6ec5d85a11e49338532b373c849dd64883959cc39e5f46  docs/reviews/IP-04-A-R02-REVIEW.md
4769836cc5e6bfeade348e2c51cbf5b81ea13115abc5b59de2b1fb7b2331c28c  docs/reviews/IP-04-A-R03-REVIEW.md
771b383be1eaca2127b8951162cb2d51286eb8bad9fb202a39db8f687e71a6ac  docs/reviews/IP-04-B-R01-REVIEW.md
67d6806e80c33127a9a7657527070d43dd8ffc3f29b3ddfc16b8fa9845f7804b  docs/reviews/IP-04-C-R01-REVIEW.md
89746369aa02cbbace743b9997f71de2ff458605f0f66f4be217682dbbd6bee3  docs/reviews/IP-05-R01-REVIEW.md
5d8ca62050d2dccce5e54cd7b7ee5e1551437ca49a40957126c76d7ce94f4f3e  docs/reviews/IP-06-A-REVIEW.md
5b5d21796d858fd672ca286da60408650a5dd2a154eec57b9766d8c902ddd00d  docs/reviews/IP-06-B-R01-REVIEW.md
95ce42c2640542dd069762112a74bc0a66b95971ad41ce43293eb1f5f24d5546  docs/reviews/IP-06-C-REVIEW.md
353b28d66529bb2db5775742d32aad8f519e73fa1872eaa5967a7aaa3a0499eb  docs/reviews/IP-06-D-R01-REVIEW.md
85d8ce1d28dcb80df52a8a639e430ece232b0cfdb0cde82bcebd553504fc8746  docs/reviews/IP-06-INTEGRATED-REVIEW.md
bfb186b425f2fb6c7d119842f19ded94c9c2b08c56f8c15a8240de1a92183ab2  docs/reviews/IP-07-A-R01-REVIEW.md
8ddc1e869a474e47de91c0b28aa51dc5f961824a777bb274d35ae4804176a34f  docs/reviews/IP-07-B-R01-REVIEW.md
1ad36d4ef6871b20c3456ab5e85b1dbbaebfb3f91bb20d83bc047497dad20989  docs/reviews/IP-07-B-REVIEW.md
668f8a2eff97f61d73a9c8c0ffdcb849ce9163dc1820d5240499b632b9f149d8  docs/reviews/IP-07-C-REVIEW.md
29416b96a7541c184fef220b9fd371d875654e0cdbf830f662c355492dd2cac0  docs/reviews/IP-07-D-R01-REVIEW.md
92a3936166228de6890172b302af7f50465839b0b83dfe95194f55ffba3a961b  docs/reviews/IP-07-D-REVIEW.md
84a2c488d20e8265ca677279452fb507df7ef0984c87ab959bb87d030b2a2e7b  docs/reviews/IP-07-FINAL-ACCEPTANCE.md
b918c78eb66f363facb8621e08b25a50c6789e05f5dce33b680f52610de0bf64  docs/reviews/IP-07-INTEGRATED-REVIEW.md
cdde42508fe3d645c9cacf0505f023ec9e10286e8dc603e07b4b5838db5ffc7d  docs/reviews/IP-08-FINAL-ACCEPTANCE.md
317243bf91fc775f504bd9829820626ce8434f5f60ee299434ad52904685cfdd  docs/reviews/IP-08-R01-REVIEW.md
0441531497b6f668e9c0050d2f0cbe533081b45fc11ebb6b6b88b6726b101d37  docs/reviews/IP-08-REVIEW.md
d93734a5c21952694b5d406982ff5df7845a875b408f213e50e9602d8b455db1  docs/reviews/IP-09-A-PRELIMINARY-REVIEW.md
5d0e6877ec06307f8c9330c2499907f74f9dbcc9a06c0b749fc76f871e821f8c  docs/reviews/IP-09-A-R01-REVIEW.md
fb3a56105873a3123e25151572c9f9dfd46a1e38ae27d6ea32cf2f2b9e6668a0  docs/reviews/IP-09-B-PRELIMINARY-REVIEW.md
df6d26a33107ab8678fcaefe1f5a911bfbd239f02d1c76e765601e47197ccf64  docs/reviews/IP-09-B-R01-REVIEW.md
d95812227a2ca6851f80b789a119bff5535f7f4942e21a5694153d37523cefda  docs/reviews/IP-09-B-R02-REVIEW.md
a22cd3ffd4d60873872b3afb5950c5825c71c81a79fa2914a5083a5307433bb4  docs/reviews/IP-09-C-DEPENDENCY-PRELIMINARY-REVIEW.md
03fd745590c3555921bc4c0cb6290dfbbc4ccd2d0fe6a35a766332a3732deea6  docs/reviews/IP-09-C-DEPENDENCY-REVIEW.md
aaa44d6bad5b76e41ba484f1cf3dce34d1ea4d9b35f3fe49078934f511380656  docs/reviews/IP-09-C-REVIEW.md
dfeabcc2b23c5ce50447d57f4619db3b18893ee7cbd93593b77a6e6da3f78a44  docs/reviews/IP-09-D-PRELIMINARY-REVIEW.md
d997e44532c0870c6ae5d0fc65683ccd68d86ae0eee3d557ddb28d9868d37e94  docs/reviews/IP-09-D-R01-REVIEW.md
1e82ab44faa6921d282b217c7f9b0db7d79b190fa3587483501480545b4f3963  docs/reviews/IP-09-D-R02-REVIEW.md
842f771aadfd42395e7028d8d40997d61cb8cf709480d4053fc183afe10b5203  docs/reviews/IP-09-FINAL-ACCEPTANCE.md
65ea4c302e9947d3534500a94e0d9fb02126bd18d0b0ef001365e6b3a38f51cd  docs/reviews/IP-09-INTEGRATED-REVIEW.md
6c0bec58d07dc32090c868b3623ba994813e0ecbab90b1814f4b2207b0ca6070  docs/reviews/IP-10-A-FINAL-ACCEPTANCE.md
2c4edf7550671a84d5aa288edff8f4412db4d95c9492d04f4a893a7cd79cc4b2  docs/reviews/IP-10-A1-FINAL-ACCEPTANCE.md
f8252031c7bfa61fa8377e8fefa544ab66243d5c9da2adb2ba81842f7a76ba2e  docs/reviews/IP-10-A2-FINAL-ACCEPTANCE.md
47ea83f903c714baa417c50effe40e4543d3111247d69efbcfdf005afdedc490  docs/reviews/IP-10-A3-FINAL-ACCEPTANCE.md
8bf11a165821480350d706d61c45efd520e712312738a0682e558d7017785ee3  docs/reviews/IP-10-A4-FINAL-ACCEPTANCE.md
b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  docs/reviews/ip-09-c-candidate/candidate-package-lock.json
37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  docs/reviews/ip-09-c-candidate/candidate-package.json
93eb553e3cd4b1ab44556f644b443c40a0ad49df80a90defc7c51722a0d22d66  docs/reviews/ip-09-c-candidate/implementation-npm-audit.json
93eb553e3cd4b1ab44556f644b443c40a0ad49df80a90defc7c51722a0d22d66  docs/reviews/ip-09-c-candidate/npm-audit.json
26d95dca1b56fefa4b01c4da5135218b4a0280f9ef78939b7c4094ad123d6b9d  docs/reviews/ip-09-c-candidate/package-evidence.md
b8b0033cd2aa1d708ca91ad75b01565d228cc365464fb205850a0b0f100df9aa  docs/reviews/ip-09-c-candidate/registry-metadata.json
e326b67c2e1201f6af6920c4cd5383b4ee5043c70c33cb32adba11a3ac4982f3  docs/reviews/ip-09-c-candidate/sfc-probe-output.txt
74637b215e7ce4df5f400ebbd17dc0e546eaf1b6997d1bceb9af02d87cd6631c  docs/reviews/ip-09-c-candidate/sfc-probe.cjs
d4672c73725338c973cac4d153f0be4690fe76ff69479b12378ee91ab8e1a0f1  docs/semantic-contract.md
a46ddd86ed416726ea4364fc2767c37b9c7bbbac585865bf9218b4b0e4a3cb22  docs/source-awareness.md
8dfee3f7dd994d56b960bc3ea73bc8aa9e9d004ef6a6c1b202a2dc3033fc9351  docs/structural-analyzers.md
e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  examples/.gitkeep
b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  package-lock.json
37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  package.json
e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  schemas/.gitkeep
d0a04218ab095a5b833c3e0f8f6074f844b609acbce82078545256e4c9f29aa0  schemas/api.schema.yaml
dcddac035d97e8e5e219a03267c8ef50cc6f749138b5bee31f258e133928ed5a  schemas/architecture.schema.yaml
e8ae4da5199b9003f91fe40b6ae5ce4c2acffb88ff11866db2edfe95ae44fb42  schemas/capability.schema.yaml
bfb6b790bc3b28524b3c7cfb81afc9725bd095a946cf032acad9399b1cef324d  schemas/coverage.schema.yaml
0484defe99baa671ecc5702a6e2987a7e9bb3900495d574e206acf5f4d623ec1  schemas/database-mapping.schema.yaml
4a44946d295cb96a0479c237c9f49a2dbde0a980e075213575e562b0d356d700  schemas/database-table.schema.yaml
9571ff0f2bbd1f4d12e9be1aebe3b603568d2b205500ddf997bb32bc0f67648f  schemas/decision.schema.yaml
92ddddfe02c3803b1d201ddafa0a1eebab0da9a56e54a07ac5346028c466834f  schemas/entity.schema.yaml
7ffab47b93f71c02e077b9e10324da1fd7423ae8e6a5a7c01931edc351c27919  schemas/evidence.schema.yaml
b1aa9f5c3dee28538b5305e3e98e78299fc117d2a6818494fa1f655877d580cc  schemas/feature.schema.yaml
de3e5c8ffa2a1a37ae01739b0ada40bbc4ce29cedacd52bac7d9bea468b32283  schemas/graph-edge.schema.yaml
196177a644a1f0c7fcdb72c58b31fddebd1ae05bd96ef134829b36026b539b61  schemas/graph.schema.yaml
409e55627a4076d5a7c3aad5cdb9071e066fb85f6858bd82fc905557a670c6ee  schemas/harness-config.schema.yaml
6d9ae00891749c04e667bb990bb1281867c3bf3f0c437c7e2a99595b11e55144  schemas/migration.schema.yaml
c66fab21df59826add8287803fd569086fb81c1c9859e562974a1991b622e913  schemas/procedure.schema.yaml
085dd67e45dac944b1987b7778f572d0bbe30112ac6b478467ad900d5f454e1f  schemas/project.schema.yaml
d4a267435d451d5aa7cd917a500c2e4041a0ec0300f54f5513c3ab39fbb435d5  schemas/requirement.schema.yaml
417de48aa1812393d90b3a566052fec73ae62ce17bc572b224c03d3b0cf5da7c  schemas/source-inventory.schema.yaml
c58e7bf82a78fa02ec1a7f8bcf6f5e2a1498fa60bab67000bb470124f3fcf2a6  schemas/source-snapshot.schema.yaml
f9a1d510d797c3fa8b4b9d4d7ed3dbf086fe4b9f597a34a3e9c3153445c25ee2  src/analyzers/config.ts
3a034e61aa7d4e75dd640df3562e9a702fa177b2c66de3793ab5b09428a2b58b  src/analyzers/index.ts
4b15091afd9ca06056c82917332904a76802d75c5b45d978ca503920e95b08e9  src/analyzers/test-recognition.ts
c699c74e0dcae459bcb811f70839165b518b62e2b2dde399430be22e0bdfb681  src/analyzers/types.ts
b63e0e588325e5d87e7bece2a228181882a57ddbdb10d3a8c1f488a04074a85f  src/analyzers/typescript.ts
d17b30214d6c24d528e56851142b0ebf7bf18bb5c001c1f930c65ad3cf74fad6  src/analyzers/vue.ts
16aab9588ae67dfb271402577daa17315b214ce283bfb9477cf022c731b3c87e  src/analyzers/work-budget.ts
4716d8e8d20ba1c407a4a244188d5445efae4b8f47cb8f231a280ab2bfc79bd8  src/cli.ts
7373426d47d17c274b014a3d88eca00c660accaf8136b09843c1e3e5f0865a87  src/config/loader.ts
86a1706dd1a95254d0d56d62d5f64a44fcd7b7f4e0f20b4a03320e89435db2cd  src/config/types.ts
f557872c7532938e6f75e79bcbc32fa7e386bd543004c4fc97056757c91c5cae  src/config/validation.ts
28a5c97bde150e6508920be070b9816b89c3931d0748aba182fc6c8d0118c9db  src/context/budget.ts
946be40665978c4bf5b31463fa323569ea1246f69e64edfacff83841c4b769fd  src/context/compact-json.ts
a6696d0b6faae16e4b330cf9804fc6a1b6055a2113a3a5c98793ce959708e6f1  src/context/construction.ts
9338a9d6e3dd458202b4e07b8395ef85a9f36c115ffca5327749272e3884b650  src/context/exotic.ts
bbfea1ea2730ec20356334221bd266d750e189cca0c99243fb4df390cbc4e766  src/context/index.ts
ab9a42279705b7e4a3338ccef85875db491ba58d05399c4103dac3af474a068e  src/context/owned.ts
646f6f75df92c351bdc695d70e8f2326be95d0fb7fa9efc5786e3bc78b004b53  src/context/preflight.ts
c85825fdcab859fe4cd7ffeca65908ae2580fbab307c78b69e289edbffa31af5  src/context/query.ts
444cdea6b3bdaeb0809656c121585402d734236a81127b9313defdbfd613cbb0  src/context/resolution.ts
f4aa0aaf8307117982b20b3ef0187d0349841803f70c0fc3a052da5f1ee11a6f  src/context/result-admission.ts
df593349e862d69f981fbab9534574df0bbf7473a3aaf38d2f045b393a397366  src/context/selection-work.ts
02956557e620ec34d587a9837bd0fe847862f5204b20c05833a376bf13dd0a7f  src/context/selection.ts
e0cbb35f69507ae7bdab36d0d8ff32e35f6c242083022a7567ade91820cb9e79  src/context/topology-admission.ts
70a96acea43d70c6d8b753ffc2addcda398f9a64e40d3ca6bf47b645318aee97  src/context/topology-policy.ts
16ccd3d5a547deb81cb32cb33b28bd3f0f903847c767fe72b9cedd94030c1b29  src/context/topology-types.ts
d1ead6f529c0cb495695da62a88f7ae0eda51580fbf28e3e74adc42ce7bfc7dc  src/context/topology.ts
00ea8a0483ec3d2153bcfc5ad4c4584c08f913fa99fd81abaf1f10683a752796  src/contracts/coverage.ts
7916db779bf84ff7f81958165a9127f1b577742181b91902cb3b59d85f57aef3  src/contracts/identities.ts
eb23cd9cd60e414d114cfb784926eba7a7f1e7ada654066c62e343c17962adb1  src/contracts/models.ts
d4c68723d73d03d9be254e936d6c4645b91478ee7e9dbb3c4531dfa0707e749e  src/contracts/relations.ts
c996dadad2a81260ed4cd71023e678193eb4f70f422fe9589221ad56b0fe4976  src/contracts/snapshot.ts
8fc885c3740238146ad9bf42f8fbcf0a9eb2745a78870ae97769539f0fe0d4e2  src/contracts/source.ts
4ea0fdefa8ea988f639493d2b95f1911dcc59219e3fcc98b820f41df8a0fd556  src/contracts/verification.ts
086094b6c6ff2808cbcc538718a9261350ef9d11ab6fcfcc7e39fee9cfe1ae37  src/database/integrity.ts
0f8cb9c8f995cf0b5d848286aee8ce7e6a643ec76b6240bc3947a3498c30ab14  src/evidence/budget.ts
f2727f79eedfeadfea2cc3abd3339fee3bb95e6498dd50eafbd40dcce3dddff9  src/evidence/freshness.ts
f768b5cd12cd84f6c18c3fde7a091a7bf8c7181282235a678e20dd31e1b1c6ad  src/evidence/verification.ts
e780a3fe26332d6bf943fac2c74b4589bd81526e349a44bf17438fc915548ec9  src/graph/index.ts
ce05dbe2e76a018ae825ea979d0b89f165cad1fec5a7b8a7318587a04aa3fdca  src/graph/merge-budget.ts
8a23a046719f0c691e15d8439a24ef92f64845db116d31557189460c52890744  src/graph/merge.ts
d984e5203dfd1c2a7e31412a4cca5e7df2ff9a54c8d343facdda7c2789784917  src/graph/node-budget.ts
1be53e95c13d121d2e6180aeae693d5f567ed79efa6e24756a7b9458a3a891e5  src/graph/nodes.ts
598127577e21b0fcb5a829cfde9b61efd6a6b1fb2e7beaf0a25e5381c28a28ff  src/graph/preflight.ts
7cda5ec563e21e9f2516fa0068dfb9955f31cc2e557aa2bc3cc0d50158484aef  src/graph/traversal-core.ts
74acfc1eed33e44a7580e6129c49e35fb5797b3ad212a74ce5318491ade23cb5  src/graph/traversal.ts
dad87a88da62c170a24a411eef85bd053d56659964889434a700d8eb9373fa59  src/graph/validation.ts
4be623bed9de41f50d92bf05b040aa0aacb3cdaeb25317118c8494ac4ac74349  src/graph/verification.ts
1f6f5680a19465d360adeda321a02205f59e8d5cec13796c7b89043c0b077d76  src/infrastructure/errors.ts
22a66a476a3a7a6c48eb67e1c40d7dcd43393ed605264f9ed045bda949f0a620  src/infrastructure/filesystem.ts
1cd4f366cffb53204bd3d22449340b42745e2e835c15c94ff2bf5e1aada29df9  src/infrastructure/hashing.ts
8c61209609ba87e3ead31ca04b12e02f7e221a1c783ae77bb57e7a9a3958c703  src/infrastructure/paths.ts
493e495b27dcf1d13dc767552529849c8b82234e402bd9023cb8873d4ef945f0  src/infrastructure/scope.ts
ab40d67f00c6416210927448e262ace5a41afeda5aecc836c2a96186f3609ec7  src/infrastructure/yaml.ts
4f7bd45611c99ca023382c61dfdf0bed20ef004a988830d5fd971168c9e5c7af  src/knowledge/index.ts
685e6e385e5feb89764a35ca2908a33ecc2bb1a2979d35167315204c4d61a90d  src/knowledge/lifecycle.ts
f5d10b1dd0c329a02fe9f39b12cb39e4d944e1b9f929d59e1e3504304628af77  src/knowledge/repository.ts
8a5d7386ccac3711cfe2b29786bd29c5579624c9527298c4b0dc1995dccd0f4a  src/source/absence.ts
9846be90449b8a4f2ae3a942b2d09002b966aee8f1265746fbab94950590ce7f  src/source/classification.ts
4ecd29f9e7de89b1bda55be117cd2e58e77dadf1d2c340ac17825c777a7872f6  src/source/comparison.ts
a5e95e5d7b706d72ebf642e15b613d498686b215a3df7bf6fe277284e251afb4  src/source/coverage.ts
e13b7876074a3e07ece8cc55ad74ccdee898eb83434d22280d7a0d399a22c935  src/source/inventory.ts
6e8ce4b627658bee966b5903054284dbe54fead782f2268c600c533d1856b65d  src/source/issue-order.ts
66f3846921113202456883de3c3b7c4815486a56d5840e060886204332d82a07  src/source/scope-identity.ts
97a6c0b206bdccec33bc224ceb900475c17be132b9cd1bdfbedfb99ed1795cdd  src/source/snapshot.ts
65ba461656a4da75abc359da833d87b6368711fc48db71c0c06d1a8bf9183d84  src/source/state-validation.ts
3791a5e38d424d58bca10fa0534e2a2d2f8dcfb44effcd047c70207102083b05  src/types.ts
f13e2f48acaa93331e2f207d5ec9acf401b4e04d6e749894d145b89bac7139a5  src/validation/registry.ts
257219e68c49e01178bd4d4011748f316833f1207300001602b0cfbd5c464dab  src/validation/validator.ts
e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  templates/.gitkeep
35df9ec335de35bd066b2a4d8638a86d500404f960e1ec6c649ce1619c7c159d  tests/cli.test.cjs
ec7491e1a8511c723cd5210f96917eef47c3625e544cf414f32578868a62c5fc  tests/contracts.test.cjs
36cc9f95b463690754f2b576ee2420ad1277eb274f91b7e17873bae16c93e14f  tests/fixtures/invalid/database.yaml
e0ad6216dd84839cbb494c07ba0ae3871c1b0d0f79f6728581be78dfc0ab2a51  tests/fixtures/invalid/discriminator.yaml
8e585c5851560301f7ccef00261e958091fe664330defdf7044da7b70730f298  tests/fixtures/invalid/evidence.yaml
b6efa570f91b2a0727f271f9daa0e8b24fd380285c3f8123716f64134e49ae68  tests/fixtures/invalid/identity.yaml
89ce95f4dbcc00a766a7c6e67db932105c167ffea522376bea1d10d9d1a3cbb5  tests/fixtures/invalid/lifecycle.yaml
61f03c68ef42cb17393cf2ec5b2140523a4f1d3c7d9631ce02bbfa7dabc4009d  tests/fixtures/invalid/version.yaml
f5ecc0d67d86935306ec3deebf3d528fc95464a6c92722bdda1fb6bca406853a  tests/fixtures/valid/api.yaml
00f964c46b47b27d21687544ad6ea18c585d0742bd874f34452427b6a74949d3  tests/fixtures/valid/architecture.yaml
a7229c9abce89da0ac708da8c1602e2e5467787cfd41ac0ecdb2278f62633e4b  tests/fixtures/valid/capability.yaml
fe569029790dfe3ed7cbc5e275c34b4d7745ba8ef15eaeed617f219930a1fa1e  tests/fixtures/valid/database_mapping.yaml
91e36213e399416af3fcb57915f9faf3fdae8814d4fb2bfe7c8016e5a8e86782  tests/fixtures/valid/database_table.yaml
653212717989b5c0e724502b784c362405aacb712acc7f11c55489727fc95726  tests/fixtures/valid/decision.yaml
8ccdbd9a2ce6a67b5265dc2978e819bcfd29c69680d40227a5437dcd19f98542  tests/fixtures/valid/edge.yaml
8085ea07d02b451c9637ea9c9ed8ad8f14f84930a34478d72014dfc8dab539e0  tests/fixtures/valid/entity.yaml
5ee2ec5eceaa21e7f7ffeea62cb9dcac34786d37221117df1d14b1712ab42928  tests/fixtures/valid/evidence-ddl_review.yaml
6b521ec247bb8828ee059bd3d3a5d82ea673850697c0268593d8017038a8466c  tests/fixtures/valid/evidence-runtime_observation.yaml
9396f045228a0332cdcd01df33ba64de1c2ce0fd5b2464dfc6bef59a88b4b836  tests/fixtures/valid/evidence-source_review.yaml
cbc23a1255010c3c8462d06aa51971298856c52c17c016908f2398f2e55ccdfe  tests/fixtures/valid/evidence-test_run.yaml
0c0ecd419fbcf179b9d4b8256bd60c7a7a82cb9bb4cd49787c040c7bfd16093f  tests/fixtures/valid/feature.yaml
2ea2d875859fe33525e7fe1d35cef917d848cba2045c5310e0e1566109b8fd46  tests/fixtures/valid/graph.yaml
da9339852aa2b783818178d6b67a792343c74ac6e102fa9d04ff638a8f1aa99f  tests/fixtures/valid/migration.yaml
1065788a7f4c5eec17e3574b66cfecffee2121ac2018339224a2c81acf6bcd3b  tests/fixtures/valid/procedure.yaml
090bf5c0e671c450d3843d74110950e5b3b530b3c9443b33ff3433ba5a1cf9ba  tests/fixtures/valid/project.yaml
3a7d4bc6120d40af8b35157aa67abb49219fe03ba7b814672613a71941e6cef9  tests/fixtures/valid/requirement.yaml
533f7424ec018c4bbeba7c8554df909bec06c9bbc8f9148c9912dabeeff45654  tests/hardening.test.cjs
05dcbef77eb9d2a7679d9f4045ca265b7f2cbdc5ddcce0422993fb83939bc249  tests/helpers/ip09-b-host-probe.cjs
f2b36fdfbfc6940b689a51ec656458e43d0f32bc5baf1ee4bc6c6d7ef84fbb25  tests/helpers/ip09-b-r02-probe.cjs
d61d738f16be050a6d079383f56f960b3b5cbf8ba46ca9187f71c75dd82c8642  tests/infrastructure.test.cjs
1fa600a185f410aa1943485c1942093cd7b3b2714bf6c57444fbad1a4f1e8c95  tests/inventory-performance-probe.cjs
b5355bb1b75ee2539f8f41810f5f4432ebe8b30f0c22675dedd772c45d9a5f73  tests/inventory.test.cjs
ee4db5f491f79d5970d7ddf835109454591545c68a3cd0097a876603c8c4d345  tests/ip04-a-r03.test.cjs
8828ac69a3221767ad297e40c2b443daae1e2f6a4d622a48c2b20d1aa75fda74  tests/ip04-b.test.cjs
a7a71b55d2a9fcb3f7d6c768d2d530314b4934962d6e411c710abdc4a90dff5e  tests/ip04-c.test.cjs
4d353c801774e982c6e3941bff6b529dd0f6ccc14ab982f899becb6a8611c73b  tests/ip05-r01.test.cjs
a561f8e023b25511128f6da99e07431e365461ba8c57e4edc98deacfeeb703d7  tests/ip05.test.cjs
bc19ea56b42796ffa8b5ddac063bab054bf91f722db024c121ed593e52baa635  tests/ip06-a-parent-probe.cjs
81788289df0aedd9a6a86d31bc2443602ac796705bace2f5846f51199dc6ae46  tests/ip06-a.test.cjs
eaf1cc6d2648d0008a35679502b7ac855d0822c32afa115c807e4133855f8a1a  tests/ip06-b-r01.test.cjs
6a85ae6d5b82db5b0eb0066b08ae3bea205df36ab44dcb520c3806a37cdf1f08  tests/ip06-b.test.cjs
4617788976611aa3be744272543c57bee50728daeb617620c8cd74670f8a5c5b  tests/ip06-c.test.cjs
7077f6bdc366c6bf97f31c403fea89725b6336e0e7cb18083edc828ca6de278f  tests/ip06-d-r01.test.cjs
6f20c9db24e720051311850c5d09cd9b39930348c2fc953a31d2f754ea4ea3be  tests/ip06-d.test.cjs
fc1d5666d05c767fbb5282e18cfe76ceef77cf587a2327a3b6665bda910707f0  tests/ip06-integrated.test.cjs
471f1c4e7725935400cd29bbbd8bc9401e753a099ce2c1978cb05bb0b58532f5  tests/ip06.test.cjs
caf42812d0d93c02bb854c16d2222cca5267df5c886731496934769485eb9909  tests/ip07-a-r01.test.cjs
9a8f7f84ee4647992aa1c0d61affc618232457928749f700f647895e7207b0fc  tests/ip07-a.test.cjs
b79742997d571ab8dde2fb20aec440f19c223050739ea06097fa821bdf789355  tests/ip07-b-r01.test.cjs
77e8d1dfd146590c0de3da8ade2e966d84a1f285571d376233c6b9169c642034  tests/ip07-b.test.cjs
802cc03c207609e06c753ba371e4e5f2591b4d1d3543ba4770404897a679b730  tests/ip07-c.test.cjs
9d4aeea9afec608f60d84ee9be3dc70d79614e50787ca15bcf80134c5cbfd0d0  tests/ip07-d-r01.test.cjs
c29b8815d25ffd1588a41e4566bb400b298b0a39f6928bccf618e3fba57dff34  tests/ip07-d.test.cjs
a92d802e805760bdd29bc8758c8f04eceb56a7db1db6d473ab2c6b55e131ccbf  tests/ip07-integrated.test.cjs
0db2657d4bf5ad1f217986615fa9f85072f7b6b1168e4012d95b7dc1329b9215  tests/ip07.test.cjs
50f62ef57c74fd0b663d89b836480cb28c2fd3651f3373799656db99b47b897b  tests/ip08-r01.test.cjs
78c67003298355de6a01a63bfeb8f64f556f1ae6e434e108a0fba3674e31c1d4  tests/ip08.test.cjs
d2662d52920e6128d4a2987b2382aca2e67a3f3760ea159aae077ec1389eb34b  tests/ip09-a-boundaries.test.cjs
79f47e54604affc41816a6e0fffe5ff7de3f7c811b62cf055a13077c28689bf8  tests/ip09-a-r01.test.cjs
e6711d1ed009ddc16dce9106e9a32519da10638fd299129fca87b7fd2eb94f11  tests/ip09-a-security.test.cjs
474c4520d25a55cd9b5c543bcd3a0490a07dace6058e4ece5d80187c29ef0ab3  tests/ip09-a.test.cjs
14c567cb839852c4f16e46e3ae9977b9c7d4151fcbab60fb7672f13bb11949ef  tests/ip09-b-r01.test.cjs
24cf8c83e7c7cb1d4bc573ca5e269546d74f75aec8fb87038cd2a7de13b81fd5  tests/ip09-b-r02.test.cjs
2984a2952c9a77fa17cdb58db381b18fd60909aa89ffd3341f657faffd3fb7c7  tests/ip09-b.test.cjs
54d681bb361f78c0e77607749b1301de8cd576aa1151c749fc8eb5888014512e  tests/ip09-c-regressions.test.cjs
3e05e4c0df8df3670e0d2697dcdccb45b7bad4832a0629b16684a52800bb548a  tests/ip09-c.test.cjs
da9df386f5bb7f035e1e81a934177f027ae3d423128d3ea0f9b8cd3b0462f07d  tests/ip09-d-r01.test.cjs
bc6e2d2100f8de124159948449e6d5533b5020ddf680915c0bd1de34f572d0e2  tests/ip09-d-r02.test.cjs
3432c448d93e9ed16e5d7f0a1d4c68c6f19584312396bba222a38943f624301b  tests/ip09-d.test.cjs
c418d0da0f45e3f8dd43eb03bda75bbcb314428269f0d8ab3992604f449be134  tests/ip10-a-preflight.test.cjs
ec89587199c69256088e0be792ce4f1dd1c7a25feba3e0f79c2c9eaa1352f1b7  tests/ip10-a-primitives.test.cjs
c0c4eb4d721ac55e2a9a51bf5980ad2481833ad3c75f3dc4a012284f3d44773d  tests/ip10-a-r01.test.cjs
96cc714bd1a061bd6a1a3591209cea57f333ca29e5a32db9c60addc46abd1390  tests/ip10-a-r02.test.cjs
98c1125e107e3d252f3d31ac3595aa2c1ff04fb74cb3447cd8d8176124f5787a  tests/ip10-a2.test.cjs
13528fb82ea198572d8becd8ca710b070fa66324adac987ddb6c869100f4fca2  tests/ip10-a3.test.cjs
15e3d1bece326fca7c8a54cd6dd013b2da9e8eff78e8be04b837acfc23ae2960  tests/ip10-a4-types.ts
37ebbee194f8c8e41bccd0362f895eedbb9c4d374f9a0141b0c11489e543982a  tests/ip10-a4.test.cjs
850269322aa8a099cdf636622d867792951562d617543ffbca13853f21f52638  tests/ip10-b-types.ts
7c0acac402253366dcd0ccd7337bf4bbed17175b3a16964be87ec332774bf6dc  tests/ip10-b.test.cjs
1f75df07de52e46f89137d5360dda65947f4164a7bbe47a8c621c828e76fa465  tests/r02.test.cjs
64782f1c43894a38d75fe0c3ead693395f81dea5460ca2bd40186af5f5cd7e89  tests/security.test.cjs
f84ef7185b0f08d3784294cb9eeb210423361142a1b933e47e5364eda5366b6e  tests/source-foundation.test.cjs
b8c3641fbb09ce9121399f4ad064f38430b26a6d81322c8927f8b5d94b1e677e  tests/tsconfig.contracts.json
941a79a548ce3336d345b0be49854c7e334e1cd376d82e105bcb6e03de274a38  tests/type-contracts.ts
c76911058e3c32841ff20921ac57b1b62c8fcd81f28b2119f27563c243f5636d  tests/yaml-config.test.cjs
13f052c219d4120bbb0f44d5643c924094b102a723849b52843d4ce50346aa1f  tests/yaml-resource-probe.cjs
8887d84842addcdaeca2123f17d9f4591a86158b735ac5fb344b5ed7fe147ed8  tsconfig.json
```
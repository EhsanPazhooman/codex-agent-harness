# Context engine

## A2 creation contract

Import `createQueryContext` and the opaque `QueryContext` type from `src/context/index.ts`. Call `createQueryContext(graphIndex, projectContext, acceptedBaseline)` with a genuine GraphIndex and explicit baseline or null. The frozen empty handle is recognized by private WeakMap identity. The graph and exact NodeIndex remain private. Any later observation snapshot requires a new graph and context. Non-barrel inspection returns a detached single catalog entry or detached fixed-size coverage and accounting summary. The handle exposes no metadata.

Both external inputs pass A1 preflight before schema validation or cloning, each with its own depth 64, 10,000 counted nodes and 1 MiB logical string limit. The project validator and persistence snapshot validator preserve their own error codes. YAML output overhead can cause NOT_PERSISTABLE even after preflight and source snapshot schema validation succeed. Baseline approval and provenance are attested by the caller.

## Catalog and construction accounting

One owner snapshot of inventory and one all() result from each of NodeIndex and KnowledgeIndex feed construction. The temporary counters report actual row counts and the pre-existing owner byte ceilings. The NodeIndex already orders IDs by raw code units. A temporary map matches canonical Knowledge IDs to actual node IDs and kinds in linear passes, with no second full record clone or per-record retrieval. The catalog retains only IDs, kinds, titles, descriptions, requirement lifecycle, and decoded path/detail for actual SYM/TEST observations. FILE entries describe hashed owner nodes. The same private NodeIndex preserves source availability for later phases, including unavailable files that have no catalog entry.

The NodeIndex caps IDs at 10,000 entries and 1 MiB total, and observations at 1,000. KnowledgeIndex caps records at 1,000, canonical bytes at 16 MiB and location bytes at 1 MiB. Its individual records also satisfy the 1 MiB persistence limit. The inventory is one detached tree under its existing 10,000-node and 1 MiB YAML limits. Temporary copies are counted separately from the retained projection. No reserialization is used to measure a temporary clone. Neither temporary full records nor the inventory tree is retained by A2. The exact detached scope subtree and detached validated project context are retained separately.

The catalog totals measure UTF-8 bytes for each occurrence of IDs, decoded path/detail, titles/descriptions, scope strings, and project strings. They measure ASCII kind and lifecycle values separately using their bounded vocabularies. Each scan first checks code units against remaining bytes and then checks exact UTF-8 bytes by subtraction. Decoded text cannot exceed its canonical encoded identity bytes because decoding either preserves a string segment or contracts its escape sequence. Each observation is parsed once after identity admission with a logical reservation of 64 times encoded UTF-16 length for parsing, validation, decoding and canonical re-encoding. Its aggregate ceiling is 64 times 1 MiB code units. The successful UTF-8 scan counter totals the lengths of scanned fields. Scope string values are a subset of the inventory YAML logical byte budget. Project strings are schema-bounded to 128 project ID, 256 branch and 64 commit bytes. Fixed coverage metric and accounting fields have constant size. These are construction bounds independent of the A1 per-resolution work budget. They do not model engine memory or CPU time. Ordinary-object reflection and existing bounded schema/YAML validation are separate costs.

## Coverage and later phases

A2 calls calculateSourceCoverage once per successful context with the exact owning inventory snapshot and detached validated inputs. It keeps baseline state, discovery completeness, and all six numerator, nullable denominator and state metrics. Scope mismatch takes precedence. Project/branch compatibility follows the existing coverage rules, and Git commit alone does not affect it. Observation nodes do not promote review levels. The retained caller project ID is metadata distinct from any Knowledge project record.

Construction is in-memory after trusted shipped schema initialization. A3 selection and A4 result assembly, integrated query work and output checks remain deferred. The public A2 API has no resolution or traversal entry point.

## A3 private selection

The non-barrel entry is `selectContextTarget(handle: unknown, input: unknown, budget: QueryBudget): SelectionOutcome` in selection.ts. It checks private context identity before query validation, using the accepted A1 validator and the budget supplied by the internal caller. The outcome contains status, detached candidates and reason arrays, match count, selection completeness and the budget counter at return. A4 must continue charging the same budget instance.

ID selection parses the canonical ID, checks source eligibility for decoded source paths, and invokes the exact owning NodeIndex lookup. Requirement lifecycle is retrieved by binary search of the already ordered catalog. Paths use portable relative validation, the exact owned source scope, known binary-extension checks, then true owner availability. Mandatory exclusions and invalid paths raise sanitized INVALID_CONTRACT. Other exclusions report outside_scope, known binary extensions unsupported_source, and observed nonhashed files source_unavailable. Unobserved and missing identities report not_observed relative to this catalog, including incomplete discovery. Neither case nor Unicode spelling is rewritten.

Symbol matching compares actual decoded symbol detail and optional exact path. Qualified paths run the same policy first. Unqualified symbols rely on accepted inventory validation, which rejects disallowed paths and known binary extensions, and the graph builder, which admits observations only from hashed sources. Catalog order gives raw canonical-ID order. TEST IDs are selectable by ID only. Keyword matching lowercases once per admitted string and ranks exact ID, exact title, title substring then description substring. It retains all matched reasons in that order, with mutually exclusive title reasons. Ties use raw canonical ID. Draft and deprecated requirements participate normally, and lifecycle appears only for actual requirements.

The keyword array holds at most 100 candidates. Binary insertion finds the rank before projection and evicts the last entry before replacement. Symbols retain the first 100 in catalog order. Total match count is exhaustive when known. One match resolves, and two or more are ambiguous irrespective of rank. At exactly 100, selection is complete. Above 100, the exact count accompanies candidate_limit and incomplete selection. Work exhaustion discards the entire retained prefix and count. A1 input limits return query_limit. Candidate idSelectable checks the full owner ID against direct-input text restrictions. Canonicality and Unicode validity are already owner invariants. Nonselectable candidates retain their full IDs.

### Logical work

The accepted QueryBudget ceiling is 33,554,432 inclusive. A1 validation accounts for the text scans. Selection adds 32 fixed units after validation and 24 per visited catalog row, including nonmatches and binary-search lookups. Each exact query parse, explicit normalization and FILE construction reserves 64 times the relevant code-unit length, including the five-unit FILE prefix for construction. Each owner get or availability call reserves 16 plus 80 per ID unit for internal parsing and lookup. Binary-extension inspection reserves 64 plus 8 per path unit.

For path length P, development category count D, and each pattern length G, the private scope operation reserves 128 + (128 + 32D)P + sum(32 + 32G + 12P). Pattern work covers validation, per-pattern prepass/bookkeeping, array copying and potential glob comparisons. The path term covers repeated normalization, splitting, mandatory/secret checks and case conversion for each development category. The repeated per-pattern path term accounts for input scanning by each possible glob call. Bounds come from the owned inventory and 256-unit pattern contract. Reservation happens before invoking sourceDecision. This is a conservative logical workload formula, not a Node glob engine CPU bound.

Lowercase costs 24 per original code unit, comparisons 6 times the sum of input lengths, and literal search 6 times the haystack and needle lengths plus the naive repeated comparison count from A1. Keyword insertion adds 16 per rank comparison, standard comparison work on ID ties, and 16 + 8 times the shifted tail length before mutation. Projection adds 32 plus 8 per reason and, only for IDs of at most 4096 units, 12 per ID unit for UTF-8/control checks. Fixed charges include constant-size bookkeeping and reason lists. Multiplication is guarded by remaining capacity before work. No charge is refunded.

A4 owns public result assembly, coverage projection into that result, output byte admission, and final serialization under the shared budget. A3 selection never claims output admission under the 1 MiB result ceiling.

## A4 public target resolution

```ts
import { createQueryContext, resolveContextTarget } from './context';

const context = createQueryContext(graphIndex, {project_id:'my-project', branch:'main'}, null);
const file = resolveContextTarget(context, {kind:'path', path:'src/main.ts'});
const matches = resolveContextTarget(context, {kind:'keyword', text:'validation'});
```

The public barrel also exports the opaque QueryContext type and the TargetQuery, TargetResolution, TargetCandidate, ResolutionReason, CoverageSummary, and ResolutionLimits types. Each call authenticates the handle and runs the existing A3 selector once with one fresh budget. The checked coverage-only accessor clones the fixed summary from that exact owner once. The result exposes six coverage metrics, discovery completeness and baseline state. Baseline provenance and acceptance remain caller assertions. Coverage and selection completeness measure separate properties. A missing target means absent from the queried owner snapshot.

| Condition | Status | Count | Complete | Reasons |
| --- | --- | --- | --- | --- |
| Exhaustive zero | not_found | 0 | Yes | not_observed |
| One admitted | resolved | 1 | Yes | Empty |
| Multiple, all admitted | ambiguous | Exact | Yes | Empty |
| More than 100, retained 100 admitted | ambiguous | Exact | No | candidate_limit |
| Multiple with byte omission | ambiguous | Exact | No | Prior candidate_limit if present, then result_bytes |
| Single with byte omission | unavailable | 1 | No | result_bytes |
| Selection unavailable | unavailable | null | No | Original scope/source/query/work reason |
| Output work refusal | unavailable | Known count | No | Prior candidate_limit if present, then work_limit |

Byte omission keeps the ordered prefix, including a zero- or one-item prefix for multiple matches. Output work refusal returns no candidates. Invalid input and protected paths retain the sanitized validation errors. The result limits are 4096 UTF-16 code units and 4096 UTF-8 bytes per input text value, 100 candidates, 33,554,432 logical units, and 1,048,576 compact UTF-8 JSON bytes.

### A4 result accounting

The fixed reservation is 51,200 units before selection, calculated as 4 × 1024 × 12 + 2048. Each fixed envelope operation can cover up to 1024 ASCII bytes, charging six units for serialization and six for the subsequent UTF-8 check. There are at most three empty envelope measurements and one final check. The additional 2048 covers handle checks, fixed coverage projection, object creation, reasons, decimal width and fixed bookkeeping. The conservative empty envelope built from the longest fields, two reasons, longest status/state labels, all six metrics with 16-digit safe-integer counts, maximum eight-digit work and the fixed limits measures 981 bytes. The envelope guard separates impossible envelope bytes (CONTEXT_LIMIT) from a violated accounting invariant (CONTEXT_ACCOUNTING).

For each candidate, reserve 128 units for bounded field collection, both prefix passes, punctuation, and the final slice. The existing escaped string helper then reserves six units per UTF-16 code unit across every string field, including matchedBy items and optional lifecycle. Candidate object punctuation, array commas and Boolean spelling are counted exactly. Payload prefixes include commas between objects. The empty envelope is measured with work:0, subtracting its one-digit placeholder. The exact test for each prefix is empty envelope without the work digit + decimal width of (current work + 12 × candidate payload bytes) + candidate payload bytes. Byte admission first tries the complete retained list with its original envelope. Any omission uses the exact shorter-list status, completion flag and added reason before testing prefixes. A monotonic lower bound stops sizing after a prefix definitely cannot fit. Payload size includes whitespace only if the underlying JSON string field contains it.

The resolver reserves 12 × admitted payload bytes before slicing and final serialization. UTF-8 bytes bound the serialized UTF-16 length, so this covers separate six-unit serialization and UTF-8 verification passes. The pre-reserved fixed part covers an empty work fallback even when the candidate reservation fails. The single final compact JSON check validates the predicted byte count and hard limit. No JSON string is returned. Counters are logical work, and instrumentation covers the exercised APIs. This completes A4's implementation and local integrated A checks. Independent A review and developer acceptance remain pending.

## IP-10-B bounded context and impact

`retrieveContext(handle, query, options?)` returns selected topology, whole allowlisted Knowledge projections and a separate global project summary. `analyzeImpact(handle, query, options?)` returns the lighter topology and path explanations. Both operate on the exact immutable owners bound to the `QueryContext`. Selection facts and the six coverage metrics are carried forward from one call to the A resolver. A non-resolved result can retain an ordered alternatives prefix. Only an exhaustive unique resolution can become the root. The canonical ID of an admitted FILE, SYM or TEST is its source location. The snapshot can still have incomplete discovery or accepted review coverage.

| Option | Default | Inclusive range |
| --- | ---: | --- |
| `maxDepth` | 3 | 0–64 |
| `maxNodes` | 100 | 1–1,000, including the seed |
| `maxExaminedEdges` | 5,000 | 0–10,000 |
| `maxReturnedEdges` | 1,000 | 0–2,000 |
| `maxResultBytes` | 1,048,576 | 0–1,048,576 compact UTF-8 bytes |
| `includeDrafts` | false | boolean |

The API accepts omitted options or a plain or null-prototype object with the specified own enumerable data properties. A genuine handle is authenticated before query or options reflection. Node internal-slot predicates reject proxies and supported altered-prototype exotics. Enumeration of an ordinary object is still proportional to its own keys. Settings outside engine ranges fail with `INVALID_CONTRACT`, including configured depths or node counts larger than the engine ranges. B uses the A limits of 4,096 UTF-16 units and UTF-8 bytes per query value and 100 A candidates.

The seed, alternatives, topology and projection have separate admission states. `selectionComplete` describes A, `topologyComplete` describes reachable eligible adjacency in the supplied graph and `projectionComplete` describes retained Knowledge and project projections. Impact and seedless outcomes carry a null projection state. Omission reasons are `result_bytes` and `work_limit`. The project is `not_requested` before a root is admitted. `absent` means the supplied Knowledge owner has no global record. The summary uses the actual global record ID, and a projected project node references that summary. Project metadata does not consume a topology slot. Requirement lifecycle is the stored workflow status. Table schema coverage is record metadata. B does no evidence evaluation.

Each Context projection copies id, type, title, description and the fields below as a unit. The owner performs an exact ID lookup and prepares a local shallow view with allowlisted keys, measures it, then clones that view only after admission. The validated nested schemas restrict nested property sets. Evidence and located paths stay with the owner. Context sizes all topology before attempting the optional project first and then the record payloads in BFS order. A byte refusal leaves a marker and allows smaller subsequent records. A work refusal stops body attempts and uses prepaid omission markers for the suffix.

| Type | Additional fields |
| --- | --- |
| project | scope_summary |
| architecture | layers |
| capability, feature | common fields |
| requirement | status, acceptance_criteria |
| decision | rationale, consequences |
| api | method, route, request, response |
| entity | properties |
| database_table | schema, name, schema_coverage, columns, constraints, indexes |
| database_mapping | property, column, details |
| migration | operation |
| procedure | name, parameters |

### B logical work and exact bytes

One monotonic 33,554,432-unit budget reserves B fixed work before A. A's own 51,200-unit reservation and accounting remain in force. B prepays 65,536 units. Two constant-envelope passes at 2,048 bytes times 12 reserve 49,152 units. The remaining 16,384 covers fixed result and project bookkeeping, bounded reason and counter operations, and fallback. The fixed envelope includes A's at most seven fixed reasons, six coverage metrics with bounded counts (including nullable denominators), fixed options and limits, B's nine reason names, and upper widths for work (8 digits) and examined and policy counts (5 digits each). The checked empty envelope plus 200 bytes bounds possible reason, counter and flag growth. Optional projection bytes are charged separately. The fixed envelope is measured once and checked as part of one final full native serialization. No admitted or charged work is refunded after trimming.

- Before cursor count, charge 48 plus six times the current ID's UTF-16 length. Before each cursor entry, charge 128 plus six times that length. The fixed entry charge covers its small metadata wrapper and at most two origins. Failed work reservation precedes cursor access. An examined-cap refusal also precedes the next access.
- Before eligible tuple bookkeeping, charge six times the sum of three `from`, two `to`, three target, and one seed ID lengths. This includes the possible tuple-map reads and writes, visited-set lookup and insertion, and seed equality. Each catalog binary-search visit charges 32 plus two comparisons, each at six times the sum of both ID lengths. Direction filtering precedes these lookups.
- Root and each measured graph event reserve 512 fixed units for construction, incremental admission and potential removal. The root also reserves six times its ID length for the first visited insertion. A candidate uses the existing A measurement at 128 fixed units plus six times each string length. Graph events and alternatives reserve 12 times their admitted compact byte contribution for final serialization, including array commas. A string field repeated in seed, root, parent or edge contributes at each occurrence.
- Compact graph and record values charge 32 per value (keys included), 16 before visiting an array member or object value, and 12 per string code unit for a UTF-8 byte count and escape scan. Work refusal stops the scan before the refused operation. Record plans charge 128 plus 12 times the lookup ID length and 32 per allowlisted top-level field, including absent optional fields. The project ID lookup charges a fixed 32. An accepted plan prepays 24 times its exact data bytes for clone and final serialization and 12 times the included wrapper bytes. Only one shallow plan is live at a time. Nested bodies remain owned until the admitted clone. A project reference uses graph measurement and final serialization rates.
- The byte ledger adds the compact bytes of each retained entry, its separator if any, project and seed deltas from the empty form, actual decimal widths and boolean changes, and exact reason strings and commas. Success computes prospective work digits before committing. Rejected measurements can grow actual work digits, and new reasons and counters can grow the envelope. Reconciliation removes whole tail events and removes optional admission receipts from the tail if necessary to accommodate late mandatory metadata. The independent final native stringify and UTF-8 count must equal the ledger. An oversized seed/root pair falls back to empty topology with A's selection facts. If mandatory metadata itself cannot fit, B throws sanitized `CONTEXT_LIMIT`.

The work ledger is a conservative logical model. A work refusal can precede an independent edge or byte cap. Warmed query instrumentation measures the monitored API paths, and its conclusions are limited to those paths.

## IP-10-C evidence and combined completeness

The four public context exports are unchanged. `retrieveContext` and `analyzeImpact` accept three additional own enumerable options. Verification defaults to enabled with 8 attempted claims and 2,000 reference occurrences. `maxVerificationAttempts` accepts integers 0–32 and `maxVerificationReferences` accepts integers 0–10,000. The original options and limits remain in force. The private B continuation produces the original bytes, limits, reasons and work for its B inputs.

Verification selects retained Knowledge nodes in BFS order, the included standalone global project where applicable, then retained edges in order. A retained project node uses the node claim. Source file, symbol and test nodes are observations. Claim references use retained array indices or the standalone project discriminant. Each available entry contains the actual status, ordered warnings, complete evidence items, original reference order and merged-edge contribution origins. Paths and digests are shown only for references allowed by the actual scope policy. Details and raw diagnostic data stay private. Resource-unavailable claims have a reason. A single suffix reason covers all unrepresented claims without a marker per claim. Attempts, reference occurrences, successfully evaluated claims and published entries have separate counts. Successfully evaluated stale, uncertain or refuted evidence still counts as execution. If publication fails on the last evaluation, execution can be complete while output is incomplete.

For retained DB nodes or DB relations, validation checks the whole exact owned unified graph once. Valid means graph-local referential model validity. A wrong or missing mapping, ambiguous endpoint, or an unrelated model error can make that status invalid. C publishes only status and a diagnostic count. Context may still show the caller-supplied record and edge claims. The graph and IP-08 status cannot establish a deployed schema. A query without a root acquires neither evidence nor database views. Disabling verification skips all claim and observation acquisition while an applicable database check remains independent.

`coverageGaps` lists metrics in discovery, hashing, structural, dependency, semantic and traceability order when their accepted state is incomplete or their denominator is null. A compatible baseline can have a complete metric state for a known denominator with a smaller numerator. Such a shortfall adds `coverage_incomplete` without changing the state or the gap list. No metric is recomputed or promoted by C.

The current GraphIndex contract provides no attestation of complete analyzer observations or exhaustive semantic links. `observationAdequacy` is always `unknown`, and combined `complete` is always false, including when all selected claims verify and all six coverage metrics are complete. A future reviewed observation contract would be needed to establish adequacy. No scope-wide completeness, test execution or external runtime guarantee follows from verified local bytes. Lifecycle stays independent of verification.

### Shared limits and admission

C reserves 262,144 fixed work units before B and A. A and B reserve their original fixed costs. C needs at most 3,001 claim candidates under the API's 1,000-node and 2,000-edge limits plus one project. At 48 units per bounded claim/inspection record this costs at most 144,048. Reserve 98,304 units for two bounded metadata operations at 4,096 bytes and 12 units per byte. The remaining 19,792 covers fixed phase/decision bookkeeping. In practice the earlier graph-owner limits tighten the candidate ceiling. Coverage bookkeeping uses the six established metrics. Variable claims, DB work and publication are charged separately. These are logical units rather than a CPU or heap bound.

B considers C metadata before it admits any payload. A seedless result reserves its exact C fields and fixed reasons. A candidate root reserves finite worst-case C fallback metadata, including feasible limitations from the actual options and existing coverage facts, nine counter-growth bytes when enabled, the longest suffix reason, and 48 additional DB bytes. Seedless rejection and root admission retain A's selection facts. The seeded fallback reserve deliberately leaves possible unused metadata headroom after the topology and record projections have been fixed. A resulting topology/projection omission has the existing B result-bytes reason. The caller's reported cap is unchanged. The reserved space covers mandatory state growth only, and the final budget always uses exact post-query bytes.

C incrementally counts optional entry bytes, commas, real counter widths, suffix, DB status and actual limitation literals. Known-length enum and field names use constant sizes. Reference sizing charges 64 units before each path finding, then six per variable path unit for the exact JSON escape scan. A fixed-length ASCII digest contributes its exact quoted byte length. Each evidence summary and available evaluation charges 96 fixed units for measuring their fields plus separate paths, origins and warnings. The claim reference and small bounded lists use the B compact value sizer. The final JSON reservation is 12 times admitted entry bytes plus separators. Refusal stops the suffix. Late mandatory state growth can trim only C entry receipts. Attempts and references are never refunded. The final native compact JSON byte count must equal the ledger.

### IP-10-C-R01 query work correction

C-F01 identified under-reserved digest scans and one missing comparator operand. The one query budget now prepays the exact existing two-operand reservation and conservative repeated YAML preparation cost before any evidence attempt is counted. Digest occurrences include primary references, duplicate inputs and merged contributions. Corrected work can bind earlier than the independent aggregate reference ceiling. If preparation refuses, no evaluation or reference counter is added for that claim. An evaluation that completes before publication refuses keeps its execution and reference counters. The byte, graph, integrity, coverage and observation-adequacy contracts are unchanged. [Owned evaluation formulas](evidence-verification.md)

### R01 aggregate boundary continuation

The architect authorized a private extraction of the existing aggregate reference predicate and its single call-site replacement. **R01 aggregate reference admission is inclusive and leaves counters unchanged on refusal** confirms actual production invocation, inclusive 9,999 and 10,000, rejection at 10,001, and unchanged counters on refusal. Genuine full-query work-refusal fixtures remain unchanged.

## 2026-12-03 IP-10 implementation acceptance

The developer accepted the architect-approved IP-10 implementation, including C-R01. C-F01 is closed for its reviewed scope and no R02 is required. This notice supersedes prior pending implementation-review status. Checkpoint preparation awaits independent review. Final acceptance awaits a developer-owned checkpoint, exact-SHA Node 24 platform CI and explicit acceptance. IP-11 remains unauthorized. See [implementation acceptance](reviews/IP-10-IMPLEMENTATION-ACCEPTANCE.md).

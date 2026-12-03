# IP-10-A2 — CONTINUATION: Complete the existing implementation

## Authorization and disposition

Continue IP-10-A2 ONLY in the current checkout. This is completion of an incomplete implementation, not a corrective review round, a new package or permission to restart. A1 is developer-accepted; A2 is INCOMPLETE, not independently reviewed or accepted. A3/A4/B/C remain unauthorized. No staging, commit, push, amend, reset, restore, stash, clean or dependency changes.

The preceding report established no external blocker. It reported preliminary createQueryContext, private ownership, catalog projection and coverage summary, with 10 new focused tests. Latest reported verification: 31 focused tests passed; full suite 543 total, 514 passed, 29 skipped, 0 failed/cancelled. These are reported results, not independent review evidence and not proof of A2 completion.

The original A2 prompt is reproduced in Appendix B. It remains the governing specification. This continuation supersedes only its pre-edit working-tree manifest/status and clarifies the order of outstanding work. Do not silently relax or expand the original requirements. Preserve completed work. Do not mark A2 complete merely because existing tests pass.

## 1. Resume verification, not reimplementation

- Inspect HEAD, branch, git status, tracked diff, runtime versions and all current untracked files. Expected parent: c868972d84f5e9c88586bd4e7437e5b9a2a539b2 on main. Verify 247 tracked paths/blobs against the accepted commit tree and compare live tracked content with HEAD, allowing only the two authorized tracked status documents to differ (account for Git line-ending policy). Verify the complete 22-file changed/new manifest in Appendix A against live raw bytes before edits. Report discrepancies and stop if preservation cannot be established; do not overwrite or recreate the working tree from an archive.
- The original handoff ZIP was reported missing; the retained IP-09 checkpoint-preparation archive was reported CRC-valid with 247 matching paths and raw or LF-normalized committed blobs. Reuse that evidence honestly and verify the accepted commit/tree locally. Do not pretend the original archive was rechecked. If the alternate archive is still available, verify it; do not require a missing redundant archive if authoritative commit/tree verification and the current raw manifest establish preservation.
- The original A2 Appendix A is historical pre-A2 evidence only. Do not compare the three authorized acceptance-updated documents to their pre-A2 hashes as if current. Preserve their appended acceptance history. Preserve all accepted A1 helpers/tests and all 512 IP-09 tests/fixtures byte-for-byte; retain the intent and assertions of the 10 existing A2 tests. A2 production files may be corrected within original scope if concrete evidence requires it; do not replace them wholesale without justification.
- Read existing src/context/index.ts, src/context/owned.ts, tests/ip10-a2.test.cjs, docs/IP-10-A2-COVERAGE.md, docs/context-engine.md, and governing source/graph/knowledge contracts. Map every original A2 requirement and test obligation to concrete code/tests or an explicit gap. Save the original prompt (Appendix B alone, excluding the continuation heading and delimiters) at docs/prompts/IP-10-A2.md if not already present; save this continuation at docs/prompts/IP-10-A2-CONTINUATION.md. Preserve historical prompt and acceptance documents.

## 2. Finish construction resource accounting first

Implement the missing original §3 accounting in the actual production path before adding unrelated tests. Inspect owner implementations and use their actual maxima. Distinguish retained projection bytes and counts, temporary owner-copy bounds, and conservative work accounting. Count repeated retained fields if applicable. Guard code-unit lengths before UTF-8 scans or decode/parse; use safe-integer subtraction before increments/derived allocations. Bound identity decode work and actual retained scope/project metadata. No extra full graph copies, adjacency enumeration, repeated full clones, silent truncation, per-record reloads, arbitrary tighter product ceilings or unbounded caches. Keep A1's per-resolution work budget separate. If the owner already proves a bound, explain and instrument that invariant; do not claim exact heap or CPU bounds.

Add tests for actual accounting paths and real owners: counts and bytes, one all() each, one owned inventory snapshot, no adjacency access, maximum reachable fixtures, long IDs, decoded identities, exact and one-over helper boundaries where reachable, atomic refusal and valid negative controls. If owner limits make a public boundary unreachable, demonstrate that invariant and test the actual private production helper, not a duplicate implementation or public bypass. Fulfill original §5.5 in full.

## 3. Complete the original test matrix

Audit all six groups in original §5, not just missing groups listed by the previous report. Keep existing focused coverage; add missing or inadequate production-path assertions. Specifically:

- Genuine owner and opaque-handle rejection, zero getter/trap calls, detached data and old/new context isolation; include forged/spread/serialized/cloned/proxy/revoked handles and genuinely distinct overlapping graphs.
- All 12 knowledge types and lifecycle projection, genuine FILE/SYM/TEST, optional TEST detail, Vue and percent/hash escaping, case/Unicode distinctions, long IDs, deterministic catalog, no invented source nodes, real analyzer integration, no full-record/evidence/source-content retention.
- Direct coverage equivalence for all six metrics and original compatibility/absence/mismatch/partial/incomplete cases, including different git_commit alone and null branch. Instrument exactly one coverage call per successful construction and correct inventory ownership. No observation-based promotion.
- Preflight-before-validation/cloning: malformed inputs, schema versions, nested getters/proxies, invalid Unicode, cycles, sparse arrays, exotics, invalid scope/hash/order and accepted bounds. Test sanitized errors and preserve specific schema/persistence diagnostics. Use meaningful negative controls and prove impossible oversized strings are not scanned and rejected preflight inputs never reach validators. If a valid-but-nonpersistable snapshot is unreachable under stronger preconditions, show the invariant and actual helper boundary, not a fabricated public fixture.
- Complete filesystem (sync and async), process execution and network isolation instrumentation after fixture setup and trusted schema initialization. Include meaningful negative controls; restore instrumentation reliably. Test actual APIs used/reachable in the implementation and avoid timing-only assertions or claims of universal sandbox isolation.

Do not implement selectors, traversal, ranking, result assembly, B/C or other deferred behavior as a means to test A2. Record A3/A4 deferred obligations explicitly. Use bounded private production seams only as authorized by the original prompt; no test-only capability in shipped public API.

## 4. Finish documentation, verification and review handoff

Update docs/IP-10-A2-COVERAGE.md with a complete requirement-to-test matrix, actual test names, instrumentation measurements and controls, construction accounting, limitations and deferred tests. Complete docs/context-engine.md with the real ownership/projection/coverage and resource contracts. Preserve A1 acceptance and historical status entries. Append truthful superseding status entries in docs/DEVELOPMENT-STATE.md and docs/IMPLEMENTATION-PLAN.md; keep INCOMPLETE until all original requirements and final checks are satisfied.

After final source and test edits, run every original §6 check on actual Node24 with the existing lock: typecheck, build, all focused A1/A2 tests, full npm test, CLI help/version, git diff --check, whitespace and preservation checks. Record actual platform/runtime/npm, command exit codes and exact totals, pass/fail/skip/cancel/todo and skip reasons. Preserve the full original test log, not just a summary. Recheck A1 helper/test hashes and accepted baseline after final edits, plus all changed/new raw SHA-256 values. Report fixture failures and their actual resolution; do not claim independent approval/CI.

When all original acceptance obligations are satisfied, mark IP-10-A2 — PENDING INDEPENDENT REVIEW (not ACCEPTED). Produce the complete English final report and Codex-Agent-Harness-IP10-A2-Review.zip outside the repository as specified in original §6. Include all tracked files, all authorized untracked files including both prompts, and complete final report; exclude .git, node_modules, dist, secrets and unrelated generated files. Verify archive CRC, exact file set and raw repository-file hashes; report absolute paths and SHA-256 for archive and original complete final log. Include the report separately or in the archive and provide both archive and log to the developer. Stop at this gate.

If a genuine blocker remains, report the exact failing requirement, attempted checks, actual evidence, necessary decision or missing prerequisite, and precise resumable state. Do not report completion with known gaps, skip required work simply because a preliminary suite passes, or proceed to A3. Nothing is to be staged or committed.

## Appendix A — Current incomplete A2 raw SHA-256 manifest (22 files)

Reported by Codex at the end of the incomplete run. Verify independently before editing. The expected changed/new set is these 22 paths; all other tracked files match the accepted parent.

```text
013a71f56df714b6626b8879528846470c565e0cbda9dd14a50f986e5758bde0  docs/DEVELOPMENT-STATE.md
6cc0fede8e9b3cb702868a8398e9661a61545fd10624e950d9ddec14a530d42f  docs/IMPLEMENTATION-PLAN.md
f492ab15092e892e72214afc1eba09eae706218e0a9e0518706be66460a8fb22  docs/IP-10-A1-COVERAGE.md
d7a2b7114c0a346f569e4eb58a534426d37c47bfadc904a7d56ea8c53e48f7fd  docs/IP-10-A2-COVERAGE.md
da3c565398aa917d726e85d49abf384427931206eaf0ea74a95891498e83e2d6  docs/context-engine.md
c800c88569ee4c80979b17189397c2b1456c46a3c737b8aab1732d627e4b13c0  docs/prompts/IP-10-A.md
9161b37f1d3d46254a503f426ee23619a9286350bbc2e2a1c068b2e59f761eca  docs/prompts/IP-10-A1-R01.md
4f14a5a4f70807bb3a3326b629bef38018ccda74ce8436facee760ea0093660b  docs/prompts/IP-10-A1-R02.md
09ffa77f6ffd4e898dec91b6361b28d5a39d77eaa7244d2ad3bdfe3511ef1e7f  docs/prompts/IP-10.md
842f771aadfd42395e7028d8d40997d61cb8cf709480d4053fc183afe10b5203  docs/reviews/IP-09-FINAL-ACCEPTANCE.md
2c4edf7550671a84d5aa288edff8f4412db4d95c9492d04f4a893a7cd79cc4b2  docs/reviews/IP-10-A1-FINAL-ACCEPTANCE.md
28a5c97bde150e6508920be070b9816b89c3931d0748aba182fc6c8d0118c9db  src/context/budget.ts
9338a9d6e3dd458202b4e07b8395ef85a9f36c115ffca5327749272e3884b650  src/context/exotic.ts
d31936dee8b5bd4bd62a0aa9622b9c8b269578595efc3a46821e604faa86431d  src/context/index.ts
8afcf57d371ac16e5d35a2dc034fe1d288a87c305f25fbde814084b31e91ac80  src/context/owned.ts
646f6f75df92c351bdc695d70e8f2326be95d0fb7fa9efc5786e3bc78b004b53  src/context/preflight.ts
c85825fdcab859fe4cd7ffeca65908ae2580fbab307c78b69e289edbffa31af5  src/context/query.ts
c418d0da0f45e3f8dd43eb03bda75bbcb314428269f0d8ab3992604f449be134  tests/ip10-a-preflight.test.cjs
ec89587199c69256088e0be792ce4f1dd1c7a25feba3e0f79c2c9eaa1352f1b7  tests/ip10-a-primitives.test.cjs
c0c4eb4d721ac55e2a9a51bf5980ad2481833ad3c75f3dc4a012284f3d44773d  tests/ip10-a-r01.test.cjs
96cc714bd1a061bd6a1a3591209cea57f333ca29e5a32db9c60addc46abd1390  tests/ip10-a-r02.test.cjs
a8a5998ea004ee6c03f563c7ea4b74fc419d6a9df6a873cfdd5f93fe95c793e8  tests/ip10-a2.test.cjs
```

## Appendix B — Original governing IP-10-A2 prompt (verbatim text, normalized line endings)

--- BEGIN ORIGINAL PROMPT ---


# IP-10-A2 — Owned Query Context, Bounded Catalog & Coverage

**Authorization:** A2 ONLY, effective when the developer supplies this prompt. Project: Codex Agent Harness v0.1.0; strict TypeScript/CommonJS, Node 24, npm, native Node tests. Architect: ChatGPT. Implementer: Codex. Developer owns acceptance, staging, commits and pushes.

## 0. Gate and acceptance record

The developer explicitly accepted IP-10-A1 including R01/R02 on 2026-12-02 after the architect's R02 independent review disposition APPROVED. A1-F01–F07 are CLOSED for their reviewed scope; no new finding was reported. This is subphase acceptance, not final IP-10-A or IP-10 acceptance, and not a comprehensive security audit.

Prior reported evidence: Codex Windows x64 Node 24.16.0/npm 11.13.0: typecheck/build/CLI/whitespace checks passed, 21 focused tests passed, full suite 533 total / 504 passed / 29 skipped / 0 failed. Architect's R02 review reported Linux Node 22.16.0/npm 10.9.2: 21 focused passed; full suite 533 total / 527 passed / 6 skipped / 0 failed; typecheck/build/CLI checks passed, 24 additional hook/trap cases and 57 altered-prototype cases passed, oversized keys reached no regex/conversion/UTF-8 scan. Node22 is supplemental; no independent Node24 or new three-platform exact-SHA CI is claimed. Original Windows review ZIP and full log were not supplied to the architect, but all 16 raw file hashes from the Codex report matched the supplied checkout ZIP. The independent R02 review did not rerun R01 pre-correction behavior. Preserve these limitations. Do not invent a commit or CI run.

Accepted Git parent remains `c868972d84f5e9c88586bd4e7437e5b9a2a539b2` on `main` (IP-01–IP-09; 247 committed paths, 512 tests). A1 is accepted in the working tree; it is not a new Git checkpoint. The complete A1 state includes 21 additional tests, giving 533 tests before A2.

Before edits:

- Read this prompt, `docs/prompts/IP-10.md`, `docs/prompts/IP-10-A.md`, A1 coverage, R01/R02 prompts, accepted IP-09 review and relevant source/graph/knowledge/data-contract docs. Inspect actual implementations, not assumed signatures.
- Report HEAD, branch, status, platform, Node and npm. Verify all 247 committed paths/blob IDs against the previously supplied IP-09 manifest (or the known accepted commit tree and supplied handoff); compare live tracked content with HEAD, accounting for Git line-ending normalization. Only the two authorized tracked status docs may differ. Verify every raw hash in Appendix A against the live tree, and the complete untracked file set. Preserve all A1 and prior files. Do not overwrite the checkout with an archive.
- If discrepancies or missing authoritative inputs prevent verification, stop before production edits and report them. Do not reset, restore, stash, clean, stage, commit, push or amend.
- Save this prompt at `docs/prompts/IP-10-A2.md`. Save the acceptance record in this section at `docs/reviews/IP-10-A1-FINAL-ACCEPTANCE.md` and append accurate superseding entries to `docs/IP-10-A1-COVERAGE.md`, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md`. Keep historical entries intact. A1 accepted; A2 in progress; A3/A4/B/C not authorized; final A and IP-10 gates pending.

## 1. Scope and phase boundary

Implement only the production foundation for `createQueryContext(index: GraphIndex, projectContext: unknown, acceptedBaseline: unknown | null): QueryContext`, its private ownership, bounded catalog and derived coverage. Follow IP-10-A §§2–3 and applicable §5 tests. Export `createQueryContext` and opaque `QueryContext` from `src/context/index.ts`; do not export a placeholder `resolveContextTarget` or invent a temporary public result API. The latter is deferred to later A phases.

Do not implement ID/path/symbol/keyword resolution, scope decisions for query paths, ranking, top-K selection, result envelope/admission integration, graph traversal, impact policy, evidence orchestration, context assembly, database integration, CLI, project-root discovery, persistence, bootstrap, sync, skills/hooks, new analyzers, relations, AI/network access or target reads/writes/execution. A3 will implement selectors and matching; A4 will complete output and integrated A verification. These subdivision boundaries are the architect's current execution choice within the existing A contract, not new product requirements.

Production changes: new files under `src/context/` only, including public index. Preserve all four existing A1 production helpers byte-for-byte, all 533 existing tests and fixtures, accepted modules, schemas, package/lock and CI. New tests `tests/ip10-a2*.test.cjs` and narrowly scoped helpers as needed. If an accepted module or A1 helper requires modification, stop and report a concrete blocker for separate authorization. No broad refactor or dependencies.

## 2. Genuine ownership and validation

- Use `graphIndexContext` from `src/graph/index.ts`, `ownedKnowledge` and `ownedInventory` from `src/graph/nodes.ts` to retrieve the exact context behind the genuine graph. Reject forged, cloned, spread, serialized, unrelated substitute and proxy-wrapped graph handles via private brand lookup before reading any caller-owned properties. A separately genuine graph is valid with its own data. Do not accept separate inventory/knowledge or analyzer output as authority. `GraphIndex` has no all-nodes API.
- `QueryContext` is a minimal frozen opaque handle, with TypeScript nominal branding and runtime private WeakMap identity. Store the exact graph privately for B/C, and exact owning node index or equivalent safe private reference. No public metadata or caller-provided fields as authority. Brand checks must not invoke proxy traps or getters. No public raw-state accessor, mutable Map/array leak or unbounded enumeration bypass. Keep internal state inside the context implementation; if a private module seam is needed for future selectors, expose only checked, bounded access to immutable or detached projections, not the WeakMap or raw state. Tests may use narrowly scoped non-barrel internal helpers actually used by production; no test-only capability in the shipped API or forged trusted handles. Do not implement speculative public APIs for B/C.
- Before any cloning or schema validation of external projectContext or acceptedBaseline, run the accepted `preflightContextInput` on each non-null supplied input, with separate existing inclusive limits (64 depth, 10,000 counted nodes, 1 MiB logical string bytes). Reject undefined baseline, invalid objects, cycles, nested proxies, getters, exotic inputs and other violations with existing sanitized errors. Do not replace preflight with JSON.stringify, canonicalJson or structuredClone. Do not inspect invalid graph handles. Explicit null baseline means absent; project context cannot be null. Preserve schema-specific diagnostics such as `UNSUPPORTED_SCHEMA_VERSION` where the existing validator produces them; preserve existing `NOT_PERSISTABLE` for valid-but-nonpersistable snapshot, and A1 `CONTEXT_LIMIT` for preflight bounds. Do not catch/flatten all errors or expose rejected input.
- Validate using `validateProjectContext` and `validateSourceSnapshotForPersistence` (existing snapshot module; no custom replacement). Use their detached validated values. Ensure snapshot persistence check really runs; preflight logical bytes alone do not prove YAML persistence readiness. Use existing validator behavior without rewriting it. A validated baseline is caller-attested accepted provenance, not proof of approval or historical truth. No branch/git discovery, no inferred project_id from PRJ record, no automatic approval.
- Publish the handle only after all checks, catalog construction and coverage succeed. A failed construction creates no usable partial context. Caller inputs or later mutations of detached public Graph/Node/Knowledge/analyzer outputs cannot affect the context. New graph/context is required for new observations.

## 3. Bounded catalog construction

- Use at most one `NodeIndex.all()` and one `KnowledgeIndex.all()` per context construction; use one `ownedInventory` detached snapshot. Do not use graph adjacency/edge APIs, repeated full clones, per-record reloading or copies of adjacency/evidence. Inspect actual API implementations. Existing bounds: node count <=10,000 and aggregate identity bytes <=1 MiB; observations <=1,000; knowledge <=1,000 records, <=16 MiB canonical aggregate bytes, <=1 MiB path metadata, each record persistable within 1 MiB YAML. Treat all these as conjunctive, not independent allowances for extra untrusted copies.
- Project only actual Knowledge id, kind, title, description and requirement status; no lifecycle for other types. Do not retain full LocatedRecord objects or paths, evidence, criteria, SQL/model details, source content or lowercase caches. The canonical ID determines node identity; do not infer graph nodes from records, naming or file strings. Use actual owning node entries. Validate correspondence with owned records without extra full passes or quadratic search. Use bounded maps/arrays and immutable primitive references; preserve deterministic raw code-unit order (no locale sort or normalization). Do not duplicate the whole graph. Temporary all() clones are already bounded by accepted owner limits; document actual count/bytes/work and release them after projection.
- Catalog source-bearing nodes from actual entries. Parse each canonical SYM/TEST identity once during construction after early code-unit and aggregate byte bounds; preserve exact decoded path/detail including percent/hash and Vue block prefixes; TEST detail can be absent, SYM cannot. Do not make observations from labels, split on guessed delimiters or apply the direct-query 4,096 cap to catalog IDs. Preserve real FILE IDs and actual source availability from the owning node index. Keep only necessary exact scope projection for A3 and actual source metadata required later; no discovery or path selection now. Do not turn unavailable inventory entries into FILE nodes. No per-query cache yet.
- Define and document explicit construction accounting separate from A1 per-resolution 32 MiB work budget. Report count and UTF-8 bytes of retained unique IDs, decoded path/detail, titles/descriptions and scope metadata, accounting for repeated fields if retained; count temporary owner copies separately. Bound code units before scans, use safe-integer subtraction checks before adding, parsing or allocating derived strings. Use actual accepted owner maxima as ceilings (decoded observation path/detail cannot exceed encoded identity aggregate; projected Knowledge text is bounded by the accepted canonical aggregate); avoid new tighter product limits without explaining and obtaining approval. Any extra derived allocation must have a justified bound; no new unbounded cache. Account for parse/decode/encode work conservatively and document unavoidable existing bounded validator costs and ordinary-object reflection. No claim of exact heap/CPU proof. Do not silently truncate or skip valid owner data. If accepted limits cannot support the chosen layout, stop and report alternatives rather than weaken bounds.

## 4. Coverage

- Invoke actual `calculateSourceCoverage` exactly once per successful context creation with the detached inventory of the exact owning node index and validated explicit context/baseline. No custom arithmetic, candidate review promotion, inferred coverage or verification. Existing validator internals may revalidate their inputs. Use exact current semantics (scope mismatch first, branch/project context compatibility; git_commit not extra compatibility key).
- Retain detached private summary with `baseline_state`, `discovery_complete`, and all six metrics (`discovery`, `hashing`, `structural`, `dependency`, `semantic`, `traceability`) with actual numerator, nullable denominator and state. Validated caller project_id is context metadata, not graph identity. Keep only necessary scope and project context for later phases. If retaining full coverage privately for C, justify within existing limits; preferred A2 choice is summary and necessary metadata only. Do not expose summary through temporary public API; later TargetResolution will return the summary without scope patterns, issue paths, evidence or protected inputs. No assertion of coverage completeness beyond existing report semantics.

## 5. Required focused production-path tests

Use genuine graph builders and existing fixtures/schemas, including `buildAnalyzedGraph` with genuine inputs where feasible; no mocked graph ownership or fabricated trusted handles. Test through `createQueryContext` and actual private production projection/brand-check paths via bounded internal seam, not duplicated test implementation. Show observable instrumentation and negative controls; where future result behavior cannot be tested until A3/A4, record that deferral explicitly.

1. Genuine graph, separate genuine contexts with different inventory/Knowledge but overlapping IDs, wrong handles (forged/spread/serialized/cloned/proxy/revoked proxy, NodeIndex or unrelated object), getter/trap counters zero. Frozen opaque handle, private brand acceptance/rejection. Independently validate no data escape or mutation via any internal accessor. Changes to original project context, baseline, source inventory, input records/observations and public detached outputs cannot alter private projected state. Old context remains old after new graph/context construction.
2. All 12 Knowledge types, requirement status only, draft/deprecated retention; actual FILE/SYM/TEST with optional TEST detail and Vue detail; escaped percent/hash paths, distinct Unicode/case details; long real ID beyond direct query cap. No invented source nodes, no nonhashed file promoted, no source text/evidence/criteria/full record retention. Prove catalog projection determinism and owner consistency. Real analyzer graph context uses owned data rather than mutable public results.
3. Coverage equivalence to direct `calculateSourceCoverage`: absent, compatible, scope mismatch, context mismatch including null branches, different project_id, different git_commit alone, changed hashes, partial review levels, incomplete discovery and null denominators; observations do not promote accepted review levels. No baseline mutation. Assert exact metric values and all six states. Prove coverage once per successful creation and no unrelated graph's inventory access.
4. Invalid context/baseline inputs (undefined, malformed shape, unsupported schema version, nested getters/proxies, malformed Unicode, cycles, extra/sparse arrays, exotic inputs, invalid scope/hash/order). Show zero hook executions with meaningful controls. Test accepted preflight limits and actual calls before validators/cloning using instrumented oversized fixtures (no byte scan of impossible string, no validator invoked on invalid preflight). Exercise real valid-but-nonpersistable snapshot when reachable; if stronger constraints make a boundary unreachable, demonstrate why and test the actual helper boundary. Do not change A1 tests.
5. Actual construction resource accounting: one all() call each and one owned inventory snapshot, no adjacency access; largest reachable valid catalog fixtures, count/identity/observation/Knowledge and retained metadata bounds; long strings and decoded identity bounds before parse. Verify exact/incremental accounting and atomic refusal; where accepted owner limits prevent exact/one-over public fixtures, prove the limiting invariant and test the actual production helper boundary without public bypass. Report measured counts/bytes, no silent omission, no unbudgeted extra copies or per-record full clones. Instrument actual production work, with valid controls; no timing-only claims.
6. After genuine graph/input setup and trusted shipped schema initialization, instrument target filesystem read/write (including sync), process execution and network paths; context creation performs none. Include negative controls and clarify trusted schema initialization exception. No graph traversal, evidence evaluation, target I/O, persistence or dependency changes. Future selector/result behavior and query work/output budgets remain A3/A4 obligations.

## 6. Verification and handoff

Use actual Node24 and existing lock. `npm ci` if needed; report constraints, no lock repairs. After final edits run `npm run typecheck`, `npm run build`, `node --test` for all A1 and A2 focused files, full `npm test`, `node dist/cli.js --version`, `node dist/cli.js --help`, `git diff --check`, whitespace check for new files and preservation checks. Record actual commands/exit codes, platform, Node/npm, total/pass/fail/skip/cancel/todo and exact skip reasons. Preserve original full log separately. Do not claim exact-SHA CI or independent approval. If local verification blocked, report exact limitation and do not mark complete.

Write `docs/IP-10-A2-COVERAGE.md` with requirement-to-test mapping, exact test names, instrumented measurements/negative controls, construction bounds, schema/persistence handling, ownership proof, limitations and deferred tests. Document A2 API/ownership and construction contract in `docs/context-engine.md`, explicitly marking A3/A4 not implemented. Append status in development state/plan: `IP-10-A2 — PENDING INDEPENDENT REVIEW` only if all authorized implementation and checks complete; otherwise `BLOCKED/INCOMPLETE`. Do not claim A2 accepted or A completed.

Final English report: verified baseline and hashes; actual production scope/API, ownership and accounting details; coverage equivalence; test mapping/results/skips; files and raw SHA-256 manifest for every changed/new file; exact git status and diff stats; limitations/deviations. Confirm prior accepted production/tests/fixtures/manifests/CI unchanged and A1 helpers/tests preserved. Prepare `Codex-Agent-Harness-IP10-A2-Review.zip` outside repository with all tracked files, authorized new files and complete final report; exclude `.git`, node_modules, dist, secrets and unrelated generated files. Verify CRC, file set and raw hashes; report absolute paths and SHA-256 of archive and full test log. Supply those files to the architect for independent review. Stop at A2 gate. No A3/A4/B/C, no automatic acceptance, staging, commit or push.

## Appendix A — R02 working-tree raw SHA-256 manifest

These are the 16 modified/new file hashes from the Codex R02 report, independently re-matched against the supplied checkout ZIP. Check raw bytes before edits. If line endings differ, report the discrepancy rather than silently normalizing this raw manifest.

```text
2656c7712a8cb988bc9a1201a6fcb1b8b567685c7b120322993b21cdeed0157f  docs/DEVELOPMENT-STATE.md
ace6d4a14c8799f0fe5a1e176cded4d805fdb7d05424382ccfab905795acdfcc  docs/IMPLEMENTATION-PLAN.md
e5e31c8560521a85fb691d2323db942c8c70b4a59418153bb65235592ba002fd  docs/IP-10-A1-COVERAGE.md
c800c88569ee4c80979b17189397c2b1456c46a3c737b8aab1732d627e4b13c0  docs/prompts/IP-10-A.md
9161b37f1d3d46254a503f426ee23619a9286350bbc2e2a1c068b2e59f761eca  docs/prompts/IP-10-A1-R01.md
4f14a5a4f70807bb3a3326b629bef38018ccda74ce8436facee760ea0093660b  docs/prompts/IP-10-A1-R02.md
09ffa77f6ffd4e898dec91b6361b28d5a39d77eaa7244d2ad3bdfe3511ef1e7f  docs/prompts/IP-10.md
842f771aadfd42395e7028d8d40997d61cb8cf709480d4053fc183afe10b5203  docs/reviews/IP-09-FINAL-ACCEPTANCE.md
28a5c97bde150e6508920be070b9816b89c3931d0748aba182fc6c8d0118c9db  src/context/budget.ts
9338a9d6e3dd458202b4e07b8395ef85a9f36c115ffca5327749272e3884b650  src/context/exotic.ts
646f6f75df92c351bdc695d70e8f2326be95d0fb7fa9efc5786e3bc78b004b53  src/context/preflight.ts
c85825fdcab859fe4cd7ffeca65908ae2580fbab307c78b69e289edbffa31af5  src/context/query.ts
c418d0da0f45e3f8dd43eb03bda75bbcb314428269f0d8ab3992604f449be134  tests/ip10-a-preflight.test.cjs
ec89587199c69256088e0be792ce4f1dd1c7a25feba3e0f79c2c9eaa1352f1b7  tests/ip10-a-primitives.test.cjs
c0c4eb4d721ac55e2a9a51bf5980ad2481833ad3c75f3dc4a012284f3d44773d  tests/ip10-a-r01.test.cjs
96cc714bd1a061bd6a1a3591209cea57f333ca29e5a32db9c60addc46abd1390  tests/ip10-a-r02.test.cjs
```

--- END ORIGINAL PROMPT ---

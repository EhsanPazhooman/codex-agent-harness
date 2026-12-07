# IP-20 implementation specification

IP-20-A supplies the v0.1.0 evidence and sizing constraints. The steps below require separate authorization to change production. Keep the accepted Core-first baseline reproducible and isolate experiments from accepted defaults.

## IP-20-B — Resource Policy & Storage Scaling

**Dependencies.** Approve resource registry semantics, profile compatibility, artifact classes and the YAML experiment plan. Align with the architectural decision governing persistent formats and migration.

**Changes.** Develop the Resource Policy module and validated config resolution. Adapt `src/infrastructure/yaml.ts`, structured preflights, schema registry/validation, source inventory/snapshot admission, Knowledge indexing, derived index, graph ownership and persistence. Give config, installation metadata and recovery data explicit security-preserving policies. Add checked resource diagnostics internally. Prove a validated immutable observation can cross owner boundaries without leaking mutability. Attempt byte-equivalent canonical emission and bounded parsing for existing YAML representation. Separate per-image and aggregate bounds before changing writers. Add an explicit capability that fails before mutation when a writer and all readers cannot share a safe effective envelope.

**Acceptance.** Old default configuration, stored artifacts and fixed fixtures behave identically at their established boundaries. On experimental profiles, multibyte, positive/negative, depth, width, scalar, node and document-byte tests cover exact and one-over limits. All parser guards hold with bounded memory. Cross-check artifact serialize→parse→validate, matching digests and reader caps. Publish measured parser and residency results for each artifact class. Stop for architectural review if the accepted format cannot meet the measured need.

## IP-20-C — Discovery & Analyzer Scalability

**Dependencies.** B's inventory and graph admission interfaces, diagnostics taxonomy, immutable observation and agreed operation budgets. Directory and hash experiments may run independently against disposable sources while B is implemented.

**Changes.** Update `src/infrastructure/{paths,scope,filesystem,hashing}.ts`, `src/source/{inventory,absence,comparison}.ts` and `src/analyzers`. Use identity-validated directory maps, bounded glob handling, chunk hashing and bounded parser input. Route all source I/O through authorization. Batch the TS/Vue analyzer but resolve using a global eligible-source and symbol index. Charge real and logical work, respect dependency closure and preserve unsupported C#/SQL and runtime behavior without invoking the application. Tie caching and observations to file identity, scope, current hashes and analyzer configuration. Produce deterministic complete/partial evidence and coverage on stable inputs.

**Acceptance.** Compare against v0.1.0 on small fixtures with matching source hashes, path/issue ordering, case and link treatment, mandatory exclusions, analyzable status, dependency paths, graph provenance and coverage semantics. Exercise cross-batch imports, file drift, invalid UTF-8 at chunk boundaries, dense ancestor, alias limits, symlink/junction substitution and failed absence proofs. Demonstrate predictable peak work for both layouts. Every cap refusal records what stopped and leaves a safe state. An unsupported analyzer or incomplete observation is explicit.

## IP-20-D — Transaction & CLI Scaling

**Dependencies.** B's resource contracts and updated artifact admission, C's efficient observation and accepted policy-identity semantics. Design may proceed in parallel, but require agreement on journal/recovery compatibility, exact digest bytes and optional CLI details before implementation.

**Changes.** Update `src/bootstrap`, `src/sync`, `src/cli` and instruction-only Skills. Stream or meter proposal intake, reports, image capture, writes, fingerprints and readback where provably equivalent. Keep separate staging lanes, guarded leases and rollback reservations. Evaluate prepared report handle reuse and efficient lease-held re-observation. Preserve explicit approval, replay of the exact proposal bytes and root/config/effective policy binding. Offer opt-in, bounded retrieval of a complete review report by digest as specified, and preserve the existing four-field CLI envelope for compatibility. Fix classifications at origin and avoid extra fallback clone/read. Audit `init`, Doctor, update and migrate for compatibility and correct fixed budgets.

**Acceptance.** Verify old CLI, roles, outcome codes and refusal gates. A large preview and its replay produce matching approved facts, while any changed input, policy, source, root or receipt fails cleanly and requests fresh review. Exhaustion or interruption before mutation leaves no staged final authority. Inject faults at stage creation, flush, publish, acceptance-last, cleanup and recovery. Confirm only explicit approved rollback/finish/cleanup with quiescence. Prove readback at maximum admitted images, old journal recovery and the unchanged Native gate. Any new persistent field, separate report format or recovery compatibility migration requires recorded design approval where applicable.

## IP-20-E — Scalability Acceptance

**Dependencies.** B–D verified individually and integrated, with reviewed production capacity values and supported OS/filesystems. Obtain developer consent before any release or Git publication work.

**Matrix.** Run PortalFullApp using the same installed source and original config. Add mandatory exclusions, long/escaped Turkish, Persian and non-BMP paths, Windows case and junction probes, binary/truncated/growing files, Unicode globs, denied directories, near-boundary input YAML and high-degree evidence/graphs. Include 1k, 5k, 10k and 50k source files in both layouts plus byte-heavy, import-heavy, Knowledge-heavy and dirty incremental changes. Include new, unchanged, dirty and out-of-scope-unchanged workflows. Exercise Bootstrap Prepare, Preview and separately explicitly approved Apply in fixtures, incremental Sync Prepare/Preview/Apply, interruption/recovery, index rebuild, coverage and bounded agent reports. Inspect stage bytes, lease duration, cumulative work and pointwise throughput. Run the existing full regression suite in the accepted CI matrix on the exact candidate with existing assertions and capability-gated skips.

**Provisional lab goals.** Use the recorded Windows hardware or a documented comparable host as the initial reference. Establish at least ten warm and ten cold repetitions per key milestone, using fresh fixture roots and a documented cache method. Report p50/p95, maxima, process high-water RSS and forced stops. Treat these figures as implementation targets until reproducibility and stress evidence establish release thresholds.

| Metric | Proposed implementation target | Baseline rationale |
| --- | --- | --- |
| 500-file Bootstrap Prepare | p95 ≤ 12 s; peak RSS ≤ 256 MiB | One distributed run was about 9.3 s including supervision. Keep small-project behavior practical. |
| PortalFullApp Bootstrap Prepare | p95 ≤ 25 s; peak RSS ≤ 384 MiB | First observation and refusal took 7.9 s. A successful current design needs comparable second observation plus selected analysis and validation. Verify actual graph limits and outcomes separately. |
| 5k / 10k direct inventory | p95 ≤ 25 s / 45 s each layout; peak RSS ≤ 384 MiB | Distributed baseline scans took about 17 and 42 s. Dense baseline exceeded 40 s at both sizes. Install the indexed path design before tuning the numerical limits. |
| 50k direct inventory | p95 ≤ 150 s each layout; peak RSS ≤ 512 MiB | The initial 140 s benchmark stopped. The extended distributed scan finished in 257 s and fed a refused inventory artifact. The target requires avoiding repeated sibling listings and bounding transient buffers. |
| 50k Bootstrap Prepare and Preview | Each p95 ≤ 300 s, peak RSS ≤ 768 MiB; give timely bounded status or explicit refusal | There is no accepted 50k completion measurement. These are exploratory operating goals for two scans and analysis, separate from memory reserved for any user tooling. |
| One-file incremental Sync at 50k | p95 ≤ 180 s for Prepare+Preview and p95 ≤ 90 s for apply lease-held work after approval, with peak RSS ≤ 768 MiB | Baseline uses full observation and cannot reach this path at 50k. These are feasibility targets for measured observation reuse under unchanged safety. |
| Warm Context/Impact and traversal queries | p95 ≤ 2 s and within existing output/verification ceilings | Small domain benchmark exercises bounded results. Validate warmed index reuse on large, high-degree models independently of cold construction. |
| Filesystem path work by layout | Directory enumeration work near O(visited entries + path components); 50k dense/distributed elapsed ratio ≤ 2 on comparable source bytes | Baseline repeats full sibling scans. Record invalidations separately and keep security rechecks. |

Acceptance requires correctness and bounded operation under both ordinary and resource-stress conditions. Refusals are valid when a project exceeds an approved tier or when safe observation cannot be proved. Source scope stays intact. If 50,000-file acceptance fails with the selected format and invariants, record the largest full end-to-end success and the measured blocker, then return to architecture.

## Decisions for independent review

- Approve the resource-specific architecture and what explicit overrides a project can request. Choose workload profiles and hard ceilings after the B–E experiments.
- Resolve effective policy identity and version routing for old previews and journals. Decide whether an explicit new persistent binding is necessary and whether it is approved.
- Approve the report delivery design, trust boundary, storage lifetime and consumer contract. Review whether older machine consumers require an opt-in envelope.
- Confirm what large source, Knowledge, graph and evidence distributions define real workload coverage. Validate the provisional performance targets with repetitions and independent hosts.
- Decide YAML viability from measured parser/serializer resource behavior and recovery support before considering any storage or migration proposal.

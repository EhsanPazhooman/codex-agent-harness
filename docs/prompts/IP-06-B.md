# IP-06-B — Knowledge Repository & Safe Loading

## 1. Previous Subpackage Approval

IP-06-A has passed targeted independent review.

Read:

`docs/reviews/IP-06-A-REVIEW.md`

Independent verification established:

- 152/152 tests passed under an unprivileged Linux user.
- Typecheck and build passed.
- All eight dedicated IP-06-A tests passed.
- Parent comparison confirmed rejection before YAML stringify.
- The bounded-memory regression passed.
- 1,000 additional canonical serialization comparisons matched the approved parent implementation.

Record IP-06-A independent review approval in the current development documentation.

TD-001 remains open pending integrated IP-06 acceptance and successful cross-platform Node.js 24 CI.

The developer authorizes completion of IP-06-B.

Do not commit or push.

## 2. Current Working Tree

Approved parent checkpoint:

`d45de8f0cf411961d6979e4744be9e93f2c2eade`

The working tree already contains:

- Approved IP-06-A shared YAML hardening.
- Preliminary Knowledge Repository implementation.
- Preliminary Knowledge Index implementation.
- Preliminary Requirement Lifecycle implementation.
- 152 existing tests.

Preserve all current work.

The original specification in `docs/prompts/IP-06.md` remains authoritative.

Complete only the repository-loading and associated filesystem-boundary requirements in this subpackage.

## 3. Required Reading

Inspect:

- `docs/prompts/IP-06.md`
- `docs/prompts/IP-06-A.md`
- `docs/reviews/IP-06-A-REVIEW.md`
- `docs/DEVELOPMENT-STATE.md`
- `docs/IMPLEMENTATION-PLAN.md`
- `docs/knowledge-lifecycle.md`
- `docs/data-contracts.md`
- `src/knowledge/repository.ts`
- `src/knowledge/index.ts`
- `src/infrastructure/filesystem.ts`
- `src/infrastructure/paths.ts`
- `src/infrastructure/scope.ts`
- `src/infrastructure/yaml.ts`
- `src/validation/validator.ts`
- Existing Knowledge schemas.
- Existing IP-04 filesystem and absence regressions.
- `tests/ip06.test.cjs`
- `tests/ip06-a.test.cjs`

## 4. Objective

Complete a safe, deterministic, bounded, read-only Knowledge Repository loader.

Preserve the current public API where practical:

`loadKnowledgeRepository(root: ProjectRoot): Promise<KnowledgeLoadResult>`

The loader must never expose an authoritative index following incomplete discovery, invalid data, resource-limit failure or filesystem uncertainty.

Reuse the preliminary index as a downstream consumer. Its dedicated API and immutability review belong to IP-06-C.

## 5. Confirmed Preliminary Finding — Incorrect Missing Repository Classification

Independent reproduction under an unprivileged Linux user:

1. Create an empty temporary project root.
2. Resolve its canonical ProjectRoot.
3. Set directory permissions to mode 0400.
4. Enumerate the directory successfully.
5. Attempt metadata lookup of the project-knowledge child.

Observed results:

```
readdir: []
candidate lstat: EACCES
loader: {status:'missing',code:'repository_missing'}
```

Expected result:

`inaccessible`, with a sanitized stable reason code.

Requirements:

- Parent enumeration alone must not establish absence when candidate lookup is inaccessible.
- Establish sufficient path-specific absence evidence before returning `missing`.
- Treat permission errors and ambiguous lookup failures conservatively.
- Apply the same reasoning to missing required files and directories.
- Recheck relevant parent and root integrity.
- Do not infer absence from ENOENT alone.
- Reuse the security lessons from IP-04-B-R01.
- Add a real unprivileged permission-capability regression.
- Add a synthetic regression where appropriate.
- Restore directory permissions in finally before fixture cleanup.

This finding belongs to IP-06-B, not IP-06-A.

## 6. Fixed Knowledge Layout

Preserve the supported version-1 layout:

```
project-knowledge/
  global.yaml
  architecture/
  capabilities/
  features/
  requirements/
  decisions/
  apis/
  database/
    entities/
    tables/
    mappings/
    migrations/
    procedures/
  graph/
    relationships.yaml
```

Requirements:

- Support all twelve existing Knowledge record types.
- Validate each record against its expected location-specific type.
- Preserve conceptual record identity independently of filename.
- Do not infer missing records or fields.
- Preserve the documented fixed, single-level record directory policy.
- Reject unsupported nested layouts explicitly.
- Do not parse Markdown.
- Do not read graph contents in IP-06-B.
- Document the exact treatment of missing directories, empty directories, unexpected files and graph directory presence.

Reconcile these policies with the original architecture and IP-06 specification. Report any conflict rather than silently changing the contract.

## 7. Filesystem Security Boundary

Review the preliminary loader and shared path-resolution changes carefully.

Ensure:

- Canonical root establishment.
- Portable relative paths.
- Strict filename UTF-8 handling.
- Well-formed Unicode.
- Case ambiguity detection.
- Root containment.
- Rejection of symbolic links, junctions and nonregular candidates.
- Conservative handling of inaccessible or ambiguous locations.
- Protected filenames rejected before content reads.
- No unrestricted caller-supplied record locations.
- No reads of unrelated source file contents.
- No filesystem writes.

Preserve the existing mandatory security policies.

Managed access is not permission to read arbitrary secrets under project-knowledge.

Review whether the current secret-name checks are consistent with relevant existing security rules. Do not silently weaken those rules.

Do not expose protected filenames, raw OS errors, absolute project paths or record contents in failure diagnostics.

## 8. Directory and File Integrity

Review the current directory identity tracking, including device, inode and modification-time observations.

Establish conservative checks around:

- Root discovery.
- Repository directory discovery.
- Record directory enumeration.
- Candidate path resolution.
- Opening and reading authorized records.
- Completion of the loading operation.

Add deterministic regression tests for relevant root or directory replacement during loading.

Review whether known changes to previously observed files can escape the current per-file checks before the collection is returned.

Do not present a collection as a trustworthy complete observation when a relevant change has actually been detected.

Do not claim atomic filesystem snapshots or elimination of all race conditions.

Document remaining limitations involving races, hard links, mounts, identity reuse and platform behavior.

Prefer narrowly scoped improvements using existing infrastructure.

Do not introduce a general filesystem transaction subsystem.

## 9. Resource Limits

The preliminary implementation currently proposes:

- 2,000 inspected directory entries.
- 1,000 records.
- 16 MiB aggregate input bytes.
- 1 MiB per file.
- 10,000 YAML nodes per record.
- Depth 64 per record.

Review and justify these limits.

They are proposed IP-06-B implementation policies, not previously accepted architecture constants.

Requirements:

- Enforce resource limits before unnecessarily expensive processing where practical.
- Count actual inspected entries consistently.
- Bound directory enumeration during path resolution.
- Account for repeated filesystem checks and their additional cost.
- Bound aggregate bytes actually read, including files that change size during reading.
- Preserve per-file YAML boundaries.
- Bound aggregate structured-data processing and retained records.
- Reject excessive input without silent truncation.
- Return controlled, accurate resource-limit outcomes.
- Preserve deterministic behavior independent of enumeration order.

Review whether the current implementation's limit errors are consistently classified. Do not silently report resource-limit failures as missing repositories or successful empty collections.

Use bounded fixtures and deterministic instrumentation for expensive regression cases.

## 10. Repository Result Contract

Preserve or justify changes to the existing result states:

- loaded
- missing
- incomplete
- invalid
- inaccessible
- limit

Only a successful loaded result may contain an index.

No partial authoritative index may be returned on failure.

Duplicate IDs must fail loading through the existing index integration.

Do not implement the broader index-builder review in this package.

Clearly document that a successful load is a conditional, non-atomic observation, not proof of perpetual repository completeness.

## 11. Mandatory Regression Tests

Create a dedicated `tests/ip06-b.test.cjs` or equivalent focused test file.

Preserve all existing 152 tests.

Add or complete coverage for:

### Layout and validation

- All twelve supported record types.
- Correct and incorrect record locations.
- Missing repository.
- Proven absent global.yaml.
- Empty repository.
- Missing required directories.
- Complete layout with empty record directories.
- Invalid YAML.
- Unsupported schema versions.
- Unexpected files.
- Unsupported nested directories.
- Invalid UTF-8.
- Graph content not read.
- Filename changes preserving record identity.
- Duplicate IDs, including identical duplicated records.

### Filesystem safety

- Inaccessible project root.
- Readable but nonsearchable directory.
- Inaccessible repository or record directory.
- File symlink.
- Directory symlink or junction.
- Nonregular candidates.
- FIFO replacement where supported.
- Unsafe portable names.
- Raw-byte invalid filenames where supported.
- Case ambiguity and case mismatch.
- Relevant root replacement.
- Relevant parent directory replacement.
- Relevant candidate file replacement.
- Protected file contents never read.
- Unrelated source contents never read.

Use instrumentation where needed to establish that forbidden contents were not opened or read.

### Resource boundaries

- Per-file size limit.
- Aggregate byte limit.
- Record count limit.
- Directory entry limit.
- Path-resolution enumeration limit.
- Structural YAML limits.
- Controlled error classification.
- Exact boundary and over-boundary cases.
- No partial index after a resource-limit failure.

### Read-only behavior

- Existing Knowledge files remain byte-identical.
- No new files are created.
- No managed state is written.
- Deterministic results for stable inputs.

Use capability-aware real filesystem fixtures.

Distinguish genuine unavailable platform capabilities from unexpected test failures.

Restore permissions before cleanup.

Use strict subprocess timeouts for FIFO and other potentially blocking tests.

Preserve all existing IP-04, IP-05 and IP-06-A regression protections.

## 12. Scope Restrictions

Complete IP-06-B only.

Preserve approved IP-06-A behavior.

Preserve the preliminary IP-06-C index and IP-06-D lifecycle work.

Changes to index integration are allowed only where narrowly necessary for a correct loader result. Report such changes explicitly.

Do not implement:

- Broader Knowledge Index APIs.
- Requirement Lifecycle extensions.
- Graph references.
- Database referential integrity.
- Knowledge persistence writers.
- Bootstrap or Sync.
- CLI integration.

No dependency upgrades.

No weakening of security or resource limits.

No automatic commit or push.

## 13. Documentation and Verification

Update:

- `docs/knowledge-lifecycle.md`
- `docs/DEVELOPMENT-STATE.md`
- `docs/IMPLEMENTATION-PLAN.md`
- `CHANGELOG.md`
- Relevant directly affected documentation.

Record IP-06-A as independently approved.

Keep TD-001 pending integrated CI and final acceptance.

Document the exact loading algorithm, resource limits, error classification, filesystem policies and remaining limitations.

Run:

- `npm run typecheck`
- `npm run build`
- `npm test`
- `git diff --check`
- `git status --short`

Provide a complete implementation report including:

- Exact changed and new files.
- Completion of all scoped loading requirements.
- Correction of the independently reproduced permission finding.
- Before/after regression evidence.
- Filesystem race and security tests.
- Resource limits and their rationale.
- Public API decisions.
- Actual Node.js, npm and operating system versions.
- Total, passed, failed and skipped test counts.
- Exact skip reasons.
- Remaining limitations.
- Deviations from the original IP-06 specification.

Do not stop after inspection or baseline verification.

Complete IP-06-B and its mandatory focused regressions.

Keep IP-06-B pending independent review.

Do not begin IP-06-C.

Do not commit or push automatically.
# IP-07-B independent implementation review

Decision: CHANGES REQUESTED — narrow IP-07-B-R01 lookup resource correction.

## Reviewed inputs

- Archive: `codex agent harness(20261201-181612).zip`
- SHA-256: `447bb4bb832b1f6e7f849f31395a2240dd2f23e3eef26d8fe1ce65534578ce46`
- Parent HEAD: `93848b655e81a5921df890a08a9f35124f2b5d59`
- Comparison archive: `codex agent harness(20261201-175501).zip` (approved A-R01).

Compared source and documentation by file hashes, excluding .git, node_modules and dist. Twelve files differ: graph validation.ts, merge.ts, merge-budget.ts, index.ts; tests/ip07-b.test.cjs; docs/graph-engine.md, semantic-contract.md, DEVELOPMENT-STATE.md, IMPLEMENTATION-PLAN.md, prompts/IP-07-B.md, reviews/IP-07-A-R01-REVIEW.md; CHANGELOG.md. The approved node builder, preflight, node budget, Knowledge Index, schemas and dependency manifests are unchanged between these archives.

## Independent execution

Extracted archive, compiled using bundled TypeScript and ran `node --test tests/*.test.cjs` as unprivileged nobody on Linux, Node 22.16.0/npm 10.9.2. Typecheck and build succeeded. Full suite 235 passed, 0 failed, 0 skipped (includes 16 B tests). `git diff --check` succeeded with CRLF and environment permission warnings; it does not inspect untracked files. No clean dependency install or Windows/macOS independent execution was performed.

## B-F01 — resolved in reviewed scope

An independent probe created a real temporary project with a.ts and b.ts, scanned inventory, built index A and validated an IMPORTS structural edge. After changing a.ts, the probe rescanned and built index B, then validated an empty semantic document against B.

| Probe | Preliminary B | Current B |
| --- | --- | --- |
| Merge structural A with semantic B and query using B | Accepted; one outgoing edge | INVALID_CONTRACT |
| Merge documents associated with the same A | Accepted | Accepted |
| Construct graph index using B for a unified graph from A | Accepted; one structuredClone call | INVALID_CONTRACT; zero structuredClone calls |

Private WeakMap ownership binds validated and unified graph handles to the exact NodeIndex. Public graph data copies remain detached. This context association does not establish semantic truth or authenticated provenance.

## Other reviewed behavior

The executed B suite covers evidence canonical equality and provenance, contradictory evidence, deterministic ordering, tuple identity, exact edge lookup, mutation isolation, resource guards and real-project integration. It includes the actual 1,048,576-byte combined YAML boundary and one-byte overflow, isolated counters for other nominal limits, one canonical operation per evidence occurrence (80/80), zero YAML serialization during normal lookups, and zero observed target-project reads/writes using the test instrumentation. These isolated counters are not a guarantee of simultaneously reachable capacity. The source inspection supports the use of private Maps and detached outputs. No verification or traversal implementation is expected yet.

## B-F02 — oversized untrusted lookup identities (Medium, acceptance blocking)

Affected: `src/graph/index.ts`, `check()` and exact `edge()` lookup. Public lookup methods parse caller-provided identity strings without any length/byte guard. The new exact lookup constructs `JSON.stringify([from,relation,to])` even when the lookup identity cannot fit any accepted graph. The 1 MiB node identity budget and combined graph limits constrain stored content, not these query inputs.

Independent bounded reproduction using genuine compatible graph handles and actual source scans:

```js
const huge = 'FEAT-' + 'A'.repeat(8 * 1024 * 1024);
const result = idx.edge(huge, 'IMPLEMENTED_AT', 'FILE:a.ts');
```

Instrument JSON.stringify preserving actual behavior and record calls for the tuple containing `huge` and its UTF-8 output length. Preliminary B returned undefined without a tuple serialization; current B returned undefined with one tuple serialization of 8,388,646 bytes. The identity itself is 8,388,613 ASCII bytes. This is a demonstrated unbounded-by-graph-policy temporary allocation, not an authorization bypass, measured peak memory or demonstrated process crash. Even methods that do not construct tuple keys still parse arbitrarily long identities.

Required narrow correction: enforce an explicit identity argument limit before expensive parsing, encoding, tuple construction or cloning in every GraphIndex public lookup. Prefer a ceiling no greater than the existing inclusive 1 MiB aggregate node identity budget, with a cheap code-unit length check before UTF-8 measurement. Preserve exact identity syntax and ordinary valid-absent behavior within the limit. Use a sanitized GRAPH_LIMIT outcome for oversized input, and INVALID_CONTRACT for malformed in-budget input. Avoid constructing oversized composite keys (nested Maps or equivalent early checks). Test both exact edge endpoints and node/outgoing/incoming, exact and one-over UTF-8 limits including multibyte input, invalid type/getter coercion, and negative controls. Instrument parser/tuple calls for oversized inputs, not just eventual error. No change to persisted schemas, existing limits, relation registry or A semantics is needed for this correction. If a shared NodeIndex lookup guard is introduced, justify it and test compatibility.

## Nonblocking notes

The original IP-07 and IP-07-A-R01 prompt files are still absent. The graph-engine documentation contains superseded current-status language in the earlier A section; reconcile it while preserving historical findings. Future C and D must not trust method-shaped GraphIndex objects and must define association of verification inventory to graph context. These future requirements are not additional findings against B.

## Gate

B-F01 is closed in scope. B-F02 remains open. Complete IP-07-B-R01, retain all 235 existing tests, then submit report and ZIP for corrective review. Do not start C or commit/push. Overall IP-07 remains incomplete. No original repository files were modified during independent review.

# IP-06-D-R01 — Independent Corrective Review

**Decision: APPROVED — targeted lifecycle and decision-boundary review**

Review date: 2026-12-01. This is independent technical approval of the reviewed implementation, not developer acceptance, persistence authorization, or a full security audit.

## Reviewed input and environment

- Archive: `codex agent harness(20261201-153510).zip`
- Archive SHA-256: `3ca583aa843dccd9a9ee125ff040825906293d66cb4c26ae31743511c4cc191d`
- Parent HEAD: `d45de8f0cf411961d6979e4744be9e93f2c2eade`
- Comparison archive: `codex agent harness(20261201-152405).zip`
- Independent runtime: Linux, Node.js 22.16.0, npm 10.9.2, unprivileged user `nobody`.
- Used dependencies supplied in the archive; no clean install. Invoked the TypeScript compiler directly because the archived Windows npm shims were not executable on Linux.

Typecheck and build succeeded. Full suite: **199 passed, 0 failed, 0 skipped**, exit 0. `git diff --check` exited 0 for tracked changes (line-ending and Git config permission warnings only; untracked files are not included by that command). Git status confirms the IP-06 working tree is uncommitted. Windows Node 24.16.0/npm 11.13.0 results are Codex-reported: 176 passed, 23 skipped, 0 failed; not independently reproduced on Windows.

## Scope and comparison

Archive content comparison excluding `.git`, `node_modules` and `dist` identified seven changed/new files: `src/knowledge/lifecycle.ts`, `tests/ip06-d-r01.test.cjs`, `docs/prompts/IP-06-D-R01.md`, `docs/knowledge-lifecycle.md`, `docs/DEVELOPMENT-STATE.md`, `docs/IMPLEMENTATION-PLAN.md`, and `CHANGELOG.md`. Previously reviewed A/B/C production modules, IP-05 evidence modules, schemas and dependency manifests are unchanged from the comparison archive.

## D-F02 — Decision resource boundary

The early `readDecisions` function checks an ordinary dense array, at most ten entries, own enumerable data descriptors, exactly the four permitted wrapper keys, exact primitive string types, decision-kind membership, duplicate kinds, fixed 71-code-unit lowercase SHA-256 fingerprints, and nonblank reasons of at most 4,096 UTF-16 code units. Unknown fields are rejected without joining names or traversing their values. Fingerprint association follows complete record validation, rather than being replaced by shape validation.

Direct before/after probe on independently built copies of both archives: a valid approval wrapper augmented with 32 unexpected property names, each containing 262,144 ASCII characters and a unique prefix. Instrumented `Array.prototype.join` and YAML stringify. Results:

| Version | Result | Joined key string (>=64 KiB) | Stringify calls |
| --- | --- | ---: | ---: |
| Before R01 | `invalid_decisions` | 8,388,755 bytes | 3 |
| After R01 | `invalid_decisions` | none observed | 0 |
| Valid control before/after | accepted | none observed | 3 each |

The regression suite also checks oversized individual fields, shared nested malformed values, accessors without invocation, sparse arrays, symbols, unsupported prototypes, cycles, duplicate kinds, reordered wrapper fields, multibyte reason boundaries and detached output. The effective accepted value bound is 21,245 UTF-16 code units: 20,480 reason units, 710 fingerprint units and 55 kind units across the five unique supported kinds. It is not a bound on total process memory or caller-owned input. Property enumeration and arbitrary Proxy traps remain outside that guarantee.

**D-F02 closed for the reviewed scope.** The original finding demonstrated an unnecessary large intermediate allocation, not an authorization bypass or a process crash.

## Lifecycle preservation

An additional standalone matrix with independently specified allowed transitions exercised all 25 status pairs with no decision, all five matching decision kinds, and each individual decision kind: **175/175 assertions passed**. Expectations did not derive from the implementation's TRANSITIONS constant. The suite also retains D-F01 strict string-kind rejection, D-P01 same-status evidence-only changes, candidate fingerprint binding, approved claim protection, correction/deprecation requirements, IP-05 verification prerequisites, fresh refutation precedence, persistence readiness and input/output isolation.

D-F01 remains closed. D-P01 remains accepted: a recorded verified status can coexist with fresh contradictory or stale evidence; successful candidate validation does not assert current verification, accept or persist a change, authenticate a human, or record durable history. Caller establishes decision authorization, semantic evidence association and observation context.

## Remaining gates

No additional production correction is required by this targeted review. The original C and D prompt files are still absent from the archive; recover them from the actual conversation, not fabricated historical text. Reconcile stale current-status wording with the completed independent reviews while preserving history. See the separate integrated IP-06 review for cross-module verification and checkpoint preparation. TD-001 remains open until integrated acceptance, successful exact-checkpoint cross-platform Node 24 CI, and explicit developer approval. No commit or push was performed. No Windows/macOS independent execution or clean npm install was performed. This review does not eliminate non-atomic filesystem limitations or establish semantic truth of evidence.

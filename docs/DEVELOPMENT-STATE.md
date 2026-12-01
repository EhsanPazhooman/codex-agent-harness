# Development state — 2026-12-01

**IP-06 — INDEPENDENTLY APPROVED, PENDING CHECKPOINT CI AND DEVELOPER ACCEPTANCE.** IP-06-A, B including R01, C, and D including R01 passed targeted independent reviews; the integrated implementation review approved checkpoint preparation. D-F01 and D-F02 are closed for the reviewed scope and D-P01 is accepted. See `reviews/IP-06-D-R01-REVIEW.md` and `reviews/IP-06-INTEGRATED-REVIEW.md`. The independent unprivileged Linux Node 22.16.0/npm 10.9.2 run passed the original 199-test suite and the augmented 200-test suite; the independent lifecycle matrix passed 175/175 assertions and the integrated scenario passed 21/21. The supplied regression is retained as `tests/ip06-integrated.test.cjs`.

The developer must create and push the checkpoint, obtain successful Node 24 CI on Ubuntu, Windows and macOS for that exact commit, and explicitly grant final IP-06 acceptance. **TD-001 remains open** until those gates are met. No checkpoint CI success or final acceptance is implied by the independent review. Historical status statements below describe earlier stages and are superseded by this current status; findings and acceptance records are retained.

The project owner formally accepted IP-05 including R01 on main at checkpoint `d45de8f0cf411961d6979e4744be9e93f2c2eade`. GitHub Actions run `46618427947` completed successfully for that SHA. The owner reports Node 24.22.3/npm 11.19.1 cross-platform CI: Ubuntu 133 passed, Windows 124 passed and 9 skipped, macOS 129 passed and 4 skipped, with typecheck, build, npm ci and CLI smoke tests passing. The historical review and gate statements below are retained as history.

IP-06 is split into IP-06-A (shared YAML hardening), IP-06-B (Knowledge loading), IP-06-C (index and uniqueness), and IP-06-D (lifecycle and approval). IP-06-A passed targeted independent review; see `reviews/IP-06-A-REVIEW.md`: unprivileged Linux Node 22.16.0/npm 10.9.2, 152 passed, zero skipped, and 1,000 parent serialization comparisons matched. TD-001 remains open pending integrated IP-06 acceptance and successful cross-platform Node 24 CI. The original `prompts/IP-06.md` remains authoritative; integrated IP-06 remains incomplete until all subdivisions and acceptance are complete. See `knowledge-lifecycle.md` for APIs and limitations.

IP-06-B including R01 passed targeted independent corrective review; F-01 through F-05 are closed for the reviewed scope. The unprivileged Linux Node 22.16.0/npm 10.9.2 suite passed 180/180 without skips; see `reviews/IP-06-B-R01-REVIEW.md`. IP-06-C is implemented pending independent review; IP-06-D remains preliminary. TD-001 remains open pending integrated acceptance and cross-platform Node 24 CI. Earlier pending B statements below are historical.

IP-06-C passed targeted independent review; the unprivileged Linux Node 22.16.0/npm 10.9.2 suite passed 187/187 and all five preliminary index findings were closed. See `reviews/IP-06-C-REVIEW.md`; the preceding pending-C statement is historical. IP-06-D is implemented pending independent review. Integrated IP-06 and TD-001 remain pending integrated independent review, exact-checkpoint cross-platform Node 24 CI and explicit developer acceptance.

IP-06-D independent review reported 196/196 tests and 175/175 independent matrix assertions passing on unprivileged Linux Node 22.16.0/npm 10.9.2. D-F01 was closed and D-P01 accepted; D-F02 requested early decision-shape resource hardening after a malformed wrapper caused an approximately 8 MiB key join and three unnecessary serializations. D-R01 applies a shallow descriptor boundary and remains pending independent corrective review. IP-06-A, B and C remain independently approved; integrated acceptance and TD-001 closure remain pending.

IP-06-B preliminary independent review requested changes: the earlier nonsearchable-directory absence finding was resolved, but F-01 found external bytes could be read before detecting parent replacement; F-02 found persistence expansion misclassified as invalid; F-03 and F-04 identified filename capability and link-fixture weaknesses; F-05 requested remaining resource and replacement regressions. R01 correction remains pending independent corrective review.

R01 adds exact per-file boundary and aggregate-growth regressions, plus a bounded FIFO-replacement subprocess. The FIFO and POSIX permission capability cases require execution on a suitable unprivileged POSIX host; Windows skips are not evidence of POSIX behavior. The full correction remains pending independent corrective review.

Independent R01 review reported 176/176 tests passing on unprivileged Linux Node 22.16.0/npm 10.9.2, including POSIX capabilities; F-01, F-03 and F-04 passed and F-05 runtime behavior passed. F-02 still misclassified non-resource serializer exceptions. The final targeted correction distinguishes confirmed YAML limits internally while retaining `NOT_PERSISTABLE`; final independent corrective review is pending. TD-001 remains open pending integrated IP-06 acceptance and cross-platform Node 24 CI.

IP-05-R01 passed targeted independent corrective review; F-01 and F-02 are closed. The review confirmed 133/133 tests and 288/288 verification matrix cases on unprivileged Linux with Node 22.16.0/npm 10.9.2, plus all three bounded-memory regressions and early rejection across all four APIs. See `reviews/IP-05-R01-REVIEW.md` for evidence and limitations. IP-05 is ready for checkpoint preparation; final acceptance requires successful Node 24 CI on Ubuntu, Windows, and macOS for the exact checkpoint, followed by explicit developer approval. This targeted review is not a comprehensive security audit.

**TD-001 — Shared YAML Serialization Resource Hardening**: Open, High priority, correction proposed. Module: `src/infrastructure/yaml.ts`. Historically the shared serializer constructed output before enforcing the byte limit; IP-05-R01 bounded evidence inputs but did not resolve this for other consumers. IP-06 adds a shared pre-serialization logical string budget and retains the final byte check. Independent review and subsequent cross-platform CI are required before closure.

Historical finding: IP-05 independent review requested changes for early evidence byte and reference limits. IP-05-R01 added a shared early budget guard and bounded regressions. The initial review reported 127/127 tests and 288 precedence assertions passing on unprivileged Linux Node 22.16.0/npm 10.9.2; its resource findings blocked acceptance until the corrective review above.

The project owner accepted IP-04-C including R01 on `main` at `a68cf11fd8c28253206d91cceae5dd1c820d87e2`. GitHub Actions CI run `46610108469` completed successfully for that SHA. The owner reports Node 24.22.3/npm 11.19.1: Ubuntu 121 passed, Windows 112 passed and 9 skipped, macOS 117 passed and 4 skipped; all four R01 regression tests passed on each platform. The earlier checkpoint-preparation statements below are historical.

The project owner formally accepted IP-04-A and R01–R04 on main at checkpoint `08d5aa2a9173fe706ec59bd0668207c2a3f8511b` (implementation `298f02cbf697eb511afb2186106c4eb950faf15e`). GitHub Actions run `46587421900` succeeded on Node 24 across Ubuntu, Windows and macOS. R03 targeted independent review closed F-01/F-02; this acceptance is not a comprehensive security audit. See `reviews/IP-04-A-R03-REVIEW.md` for historical evidence.

Historical review: IP-04-B-R01 passed targeted independent corrective review; F-01, F-02 and F-03 are closed. The independent Linux run as an unprivileged user passed 111/111 tests without skips on Node 22.16.0 and npm 10.9.2. See `reviews/IP-04-B-R01-REVIEW.md` for the decision, negative controls and limitations. That review preceded the checkpoint and final acceptance recorded below.

IP-04-B does not accept or write baselines; its contract, context assumptions and absence limits are documented in `source-awareness.md`. IP-04-C-R01 passed targeted independent corrective review; F-01 and F-02 are closed. IP-04-C is ready for checkpoint preparation; final developer acceptance requires successful Node 24 CI on Ubuntu, Windows and macOS for the checkpoint followed by explicit developer approval; IP-05 and subsequent packages remain pending. The targeted approval is not a comprehensive security audit.

The project owner formally accepted IP-04-B including R01 at main checkpoint `36c456fb17f944daddf3384bb76bc18a98ab4a9e`. GitHub Actions run `46600950461` completed successfully for that SHA; the owner reports Node 24.22.3/npm 11.19.1 with Ubuntu 111/111, Windows 102 passed/9 skipped, macOS 107 passed/4 skipped, and typecheck/build/CLI smoke passing on each. IP-04-C is implemented in the working tree and its R01 corrective review is approved; no commit or push was made.

Independent IP-04-C initial review requested this correction; its Linux Node 22.16.0/npm 10.9.2 full suite passed 117/117 without skips under an unprivileged user. The subsequent R01 corrective review approved checkpoint preparation: its independent unprivileged Linux Node 22.16.0/npm 10.9.2 full suite passed 121/121 without skips, and before/after regressions confirmed the correction. See `reviews/IP-04-C-R01-REVIEW.md`. This is not a comprehensive security audit or final developer acceptance.

GitHub Actions Node 20 runtime deprecation warnings are future CI maintenance; no workflow changes are included here.

## Historical state before developer acceptance

# Development state — 2026-12-01

Input: updated R03 local ZIP; branch main; HEAD `1b50483` (IP-03). Existing uncommitted IP-04-A/R01/R02/R03 and recovery documentation must be preserved. No commit/push was made in the independent review.

Current gate: IP-04-A-R03 targeted independent review APPROVED; F-01/F-02 closed. See `reviews/IP-04-A-R03-REVIEW.md`. Linux Node 22.16.0: typecheck/build, 92/92 tests; Windows Node 24.16.0 (Codex report): typecheck/build, 85 passed/7 skipped/0 failed. Cross-platform Node 24 CI pending; no full IP-01–03 security audit claimed.

Next actions:
1. Review intended checkpoint changes and update stale status statements in `docs/IMPLEMENTATION-PLAN.md` and `docs/source-awareness.md` to reflect R03 review, not full CI acceptance. Preserve historical notes.
2. Developer approves and creates checkpoint commit of IP-04-A (includes R01–R03). Record the real commit ID, do not invent it. Push only if authorized. Run existing Node 24 matrix on Ubuntu, Windows, macOS; record results or explicit exception.
3. After gate, execute `docs/prompts/IP-04-B.md` on that checkpoint. Do not mix phases or accept new baseline automatically. Return actual diff/test evidence and next independent review inputs.

IP-04-B must distinguish absence from incomplete discovery/exclusion, compare scope and project context, preserve review levels, and avoid automatic writes. IP-04-C and subsequent packages remain pending. Keep YAML limits and security limitations explicit.

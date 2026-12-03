# IP-09 — Final developer acceptance

**Status: ACCEPTED — 2026-12-02**

Project: Codex Agent Harness, target release v0.1.0  
Repository: https://github.com/EhsanPazhooman/codex-agent-harness  
Branch: `main`  
Accepted checkpoint: `c868972d84f5e9c88586bd4e7437e5b9a2a539b2`  
Accepted parent: `4a131677fab469e122f812a42ee1c37a1c790ca1` (IP-08)

## Decision

The developer explicitly stated: “پذیرش نهایی IP-09 را تأیید می‌کنم. این مرحله را رسماً ببند و پرامپت IP-10 را آماده کن.” This is the human acceptance decision following the recorded subdivision, integrated and checkpoint reviews and successful exact-SHA CI. IP-09 is closed for its reviewed scope. This is not a claim that the entire framework, all source languages, or every possible security and resource property is complete.

## Evidence

Retain the historical preliminary, correction, dependency, integrated and checkpoint review records without rewriting their original dispositions. The latest status supersedes their earlier pending states. Refer to `docs/reviews/IP-09-INTEGRATED-REVIEW.md`, `docs/reviews/IP-09-D-R02-REVIEW.md`, `docs/IP-09-INTEGRATED-COVERAGE.md`, and `docs/IP-09-CHECKPOINT-PREPARATION.md` in the reviewed project.

The uploaded `logs_126868143585.zip` was reopened during preparation of this acceptance record. ZIP CRC validation succeeded. Archive SHA-256: `1f9de576b1963eae163359633bdd40546ac6cf4e6e0378896fba75f911fcb7dd`. Each platform's checkout log contains the full accepted SHA; Node v24.22.3 and npm 11.19.1 are reported for each. The 2026-12-02 UTC logs record the following test totals:

| Platform | Tests | Passed | Failed | Skipped | Cancelled | Todo |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ubuntu x64 | 512 | 512 | 0 | 0 | 0 | 0 |
| Windows x64 | 512 | 490 | 0 | 22 | 0 | 0 |
| macOS arm64 | 512 | 504 | 0 | 8 | 0 | 0 |
| Total | 1536 | 1506 | 0 | 30 | 0 | 0 |

Windows skips: FIFO 7, POSIX permissions 6, case-only collision 5, colon filenames 2, raw UTF-8 filenames 2. macOS skips: case-only collision 5, invalid raw UTF-8 filenames 2, canonically distinct Unicode spellings 1. These are explicit capability skips in the logs. The workflow contains `npm ci`, typecheck, build, npm test and CLI version/help; npm ci reported zero vulnerabilities in that run, not a timeless security guarantee. No live Actions API/run ID verification or new registry audit was performed for this record. The ZIP filename suffix is not asserted to be the Actions run ID.

The final pre-commit reviewed archive `codex agent harness(20261202-145501).zip` SHA-256 is `d59472f8ca66ecd8defe13df8995e34a0762779dec659590973a20208c5ed0d8`. All 247 raw file hashes were rechecked against the saved checkpoint manifest; no mismatch was found. The developer's staged-stat transcript reports 75 changed paths, matching the reviewed proposal. The expected Git blob manifest is retained for comparison with the actual accepted commit in the next checkout. The post-commit Git tree was not directly retrieved during preparation of this record; do not describe the pre-commit ZIP as a fresh checkout of the accepted SHA.

## Closed scope

- A including R01: secure source intake and bounded TS/JS structure; A-F01/F02/F03 closed for reviewed scope.
- B including R01/R02: bounded inventory-backed module resolution; B-F01 through F06 closed for reviewed scope.
- C: dependency approval and Vue script-aware analyzer approval remain separate; exact `@vue/compiler-sfc` 3.5.46 and TypeScript 5.9.3 runtime versions retained.
- D including R01/R02: narrow imported-binding test recognition, owned analyzer context, graph and accepted-baseline coverage integration; D-F01/F02 closed for reviewed scope.
- Integrated review and checkpoint preparation approved; 512-test suite preserved; cross-platform CI passed; human acceptance now granted.

## Remaining boundaries

Static observations do not prove execution, test success, requirement satisfaction, runtime behavior, dependency completeness or database deployment. Vue targets and non-script Vue semantics are unsupported in the approved profile. C# is initially agent-assisted, Python analyzer is outside MVP. Unresolved observations remain explicit. Candidate review levels never promote an accepted snapshot. No automatic knowledge mutation, semantic inference, AI invocation, target execution, arbitrary target I/O, or baseline acceptance was authorized.

## Next step

IP-01 through IP-09 are accepted. TD-001 and DB-F01 remain closed for their reviewed scopes. Start IP-10 (Context & Impact) with the architecture v3.0 and actual accepted checkout. The proposed master prompt `docs/prompts/IP-10.md` is to be reviewed at the start of the new conversation; only the first approved subdivision may be implemented. Record this acceptance in `docs/reviews/IP-09-FINAL-ACCEPTANCE.md` and append accurate current status to the development state and implementation plan during IP-10 preparation. Do not rewrite historical records, amend the accepted checkpoint, or let Codex stage/commit/push. No IP-10 production implementation has occurred in this conversation.

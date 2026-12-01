# IP-06-A — Independent Review

## Decision

**APPROVED (targeted independent review only).** The shared YAML resource-hardening correction meets the reviewed IP-06-A requirements. No corrective revision is requested. TD-001 remains open pending integrated IP-06 acceptance and successful exact-checkpoint Node 24 CI on Ubuntu, Windows and macOS. This review does not approve IP-06-B, C or D, or the full IP-06 package.

## Reviewed material and environment

- Archive: `codex agent harness(9).zip`.
- Git parent: `d45de8f0cf411961d6979e4744be9e93f2c2eade` (main, IP-05).
- Reviewed: `docs/prompts/IP-06-A.md`, `src/infrastructure/yaml.ts`, `tests/ip06-a.test.cjs`, `tests/ip06-a-parent-probe.cjs`, and relevant current development/technical documentation. The working tree includes preliminary B/C/D modules, not accepted by this review.
- Linux, Node 22.16.0, npm 10.9.2; extracted dependencies from archive, not a clean npm installation. Tests executed as unprivileged user `nobody`.
- No production source edits, commits, pushes or writes to the original repository.

## Independent execution

| Check | Result |
|---|---|
| `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit` | Passed |
| `node node_modules/typescript/bin/tsc -p tsconfig.json` | Passed |
| `node tests/ip06-a-parent-probe.cjs` | Passed |
| `node --test tests/*.test.cjs` | 152 passed, 0 failed, 0 skipped |
| `git diff --check` | Passed (nonblocking environment/line-ending warnings in the unprivileged run) |

The direct TypeScript invocation and test runner are equivalent to the corresponding package script operations; the archive includes Windows-generated executable shims. The Codex Windows report was 152 total, 139 passed, 13 skipped, 0 failed; not independently reproduced on Windows.

## Resource-boundary findings

`canonicalJson(value)` retains the approved single-argument API. `serializeYaml` uses the private bounded cloning mode. The clone charges each logical UTF-8 string and mapping key occurrence, including repetitions of shared objects and values. The inclusive early budget is 1,048,576 bytes. Exceeding it throws sanitized `YAML_LIMIT` before YAML stringify. The exact final serialized byte check remains. The node/depth restrictions, safe descriptor-based copying, structural rejection and persistence wrapper error contracts remain in place. Arrays are cloned incrementally rather than preallocating the cloned array at input length.

All eight dedicated tests passed, including ASCII/multibyte payloads, aggregate and shared values/objects, keys, exact early and final boundaries, escaping expansion, depth and node boundaries, hostile structures and noninvoked getters, canonical fixtures, round-trip parsing, Knowledge and Graph persistence wrappers, and bounded heap rejection. Existing IP-05 evidence tests also passed.

### Before/after ordering

The optional parent probe loads the approved Git source and compiles it in the local process, with a stubbed YAML stringify to measure calls. Independent output:

```
parent: returned; stringify calls: 1
current: YAML_LIMIT; stringify calls: 0
```

This confirms the corrected ordering, not real memory consumption in the parent. The full suite separately exercised the actual corrected serializer with a shared logical 128 MiB payload under a 64 MiB heap and 10-second timeout. The child exited normally with status 0 after receiving `YAML_LIMIT`; no timeout or OOM occurred.

### Additional compatibility check

A separate independent probe compiled the approved parent YAML implementation and compared actual serialized output from it and the working build on 1,000 deterministic generated inputs (nested arrays/objects, scalars, Unicode and escaping cases). All 1,000 comparisons were equal. This is supplementary regression evidence, not proof for every possible input.

## Limitations and gates

The guard bounds logical string/key bytes supplied to YAML stringify, not total process memory, caller-owned input, property-name enumeration, parser allocations, proxy traps, or all serialization overhead. `canonicalJson` retains its existing unbudgeted string behavior outside serialization. Review was on Node 22, not the supported Node 24, and not a clean dependency installation. No independent Windows or macOS execution took place. This is a scoped corrective review, not a comprehensive security audit. An exact integrated checkpoint must pass cross-platform Node 24 CI and receive explicit developer acceptance before TD-001 is closed.

## Next package — IP-06-B

Preserve the accepted A implementation and preliminary C/D work. No commit/push yet. Complete and independently review safe read-only loading before moving on to index and lifecycle review.

Preliminary observation outside A scope: under an unprivileged Linux user, a project root with mode 0400 and no Knowledge directory permits `readdir` (empty list), but `lstat(project-knowledge)` returns `EACCES`. The current preliminary loader returns `{status:'missing',code:'repository_missing'}`. It must not equate inaccessible lookup with proven absence. Reproduce in B and return an explicitly inaccessible/uncertain result. Restore permissions before fixture cleanup. This is not a blocker for A, but is unresolved B work.

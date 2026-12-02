# IP-09-B — Preliminary Independent Implementation Review

**Disposition: CHANGES REQUESTED — IP-09-B-R01.** Four open findings. B is not approved; IP-09-A approval remains valid for its reviewed scope. This review is of the working-tree archive, not a new accepted commit.

## 1. Review basis and actual environment

- Archive: `codex agent harness(20261202-090020).zip`
- SHA-256: `37375a805bee8d836ac24fe51b5bfe44b753598abe1dd9226c24f7e946abc7ac`
- ZIP CRC: passed (2,011 entries). Extracted working files to isolated Linux temp directories; `.git` excluded from execution.
- Archived main ref: `4a131677fab469e122f812a42ee1c37a1c790ca1` (IP-08 accepted parent).
- Compared directly against archived A-R01 `codex agent harness(20261202-082306).zip` and the supplied A-R01 manifest.
- Read actual B source, existing tests, `docs/IP-09-B-COVERAGE.md`, and `docs/prompts/IP-09-B.md`. The archived B prompt is byte-identical to the supplied original, SHA-256 `c9fe3b2a5b7b72d900a523f9446b0b0f83bff707a5bb9191080c6bf2ebe92c7b`. The supplied A-R01 review is also byte-identical.
- Independent runtime: Linux, Node 22.16.0, npm 10.9.2, unprivileged `nobody`, bundled TypeScript 5.9.3. Typecheck, build, `npm test` and CLI version/help passed. CLI version 0.1.0. **373 tests, 373 passed, 0 failed, 0 skipped**, test duration 19.404 s (excluding build). 354 previously reviewed A/baseline tests plus 19 B tests.
- Codex reported Windows: 373 total, 345 passed, 28 capability skips, 0 failed, runtime-only install passed. This is a separate reported result, not an independent installation result.
- Limitations: no independent clean install, no Node24 or cross-platform run, no live Git checkout/status/diff-check, no full process memory/CPU proof or complete OS API interception. The prior 11-file A manifest is verified against the actual A archive; 10 remain unchanged in B and `src/analyzers/index.ts` is the justified shared change. All four accepted IP-08 manifest files unchanged. No production code was changed by review. Supplementary scripts ran only in extracted copies, not in the original repository.

## 2. Scope and raw B baseline

Outside `.git`, `dist`, and `node_modules`, the exact changed/new paths between A-R01 and B are:

- `CHANGELOG.md`
- `docs/DEVELOPMENT-STATE.md`
- `docs/IMPLEMENTATION-PLAN.md`
- `docs/IP-09-A-COVERAGE-AUDIT.md`
- `docs/IP-09-B-COVERAGE.md`
- `docs/prompts/IP-09-B.md`
- `docs/reviews/IP-09-A-R01-REVIEW.md`
- `docs/structural-analyzers.md`
- `src/analyzers/config.ts` (new)
- `src/analyzers/index.ts` (modified)
- `tests/ip09-b.test.cjs` (new)

No dependency upgrade/addition in B; package files are byte-identical to A. Prior tests unchanged. No trailing spaces/tabs observed in the three changed/new production/test files. This is not a whole-repository whitespace check.

Raw SHA-256 of B review baseline (three changed/new production/test files):

```
77cee52b872afcaf061fd793ec2a5158811d97ee445a80d351e29dc8d34e955f  src/analyzers/index.ts
34e17a65790b659abb2c4e67ce142838898054dd15dfa61c64c0f3af0c609b35  src/analyzers/config.ts
2984a2952c9a77fa17cdb58db381b18fd60909aa89ffd3341f657faffd3fb7c7  tests/ip09-b.test.cjs
```

## 3. Independently exercised positive controls

All existing B tests passed, including genuine owned-context checks, historical source changes, ordinary and resource persistence fault injection, config replacement at open, actual TS suffix resolution, unavailable-file fallback refusal, package metadata refusal, node_modules refusal, and Knowledge/Graph/Database integration.

Additional actual inventory -> A -> B probes:

| Probe | Observed result |
|---|---|
| 907 DECLARED_IN edges + 1 IMPORTS | Success; combined 908 edges |
| 908 DECLARED_IN edges + 1 IMPORTS | ANALYZER_LIMIT; combined 909 rejected |
| Observed JSON config exactly 1,048,576 bytes (`{}` plus spaces) | One config content read chunk, exact 1,048,576 bytes, valid import |
| Actual config 1,048,577 bytes | Inventory status oversized; config_unavailable, zero config bytes and resolver calls |
| 400 identical `import 'alias';` occurrences, paths alias has 123 distinct targets `dir0/x` ... `dir122/x` | Exactly 100,000 actual host callbacks; success (400 unresolved outcomes), reported logical_bytes 1,814,956; independently measured callback argument bytes 1,812,000 |
| 500 occurrences, 110 distinct targets | Controlled ANALYZER_LIMIT on actual callback 100,001; 1,801,792 measured callback argument bytes through that call |
| Nested config `config/tsconfig.json`, Bundler, `paths:{'@/*':['../missing/*','../src/*']}` | Resolves `src/a.ts` import `@/b` to FILE:src/b.ts |
| `a.ts` imports itself and b; b imports a | 3 edges; valid cycle/self-loop |

I/O control: fixture a.ts imports b and contains a top-level global sentinel, b.ts empty, tsconfig.json is `{}`. After real inventory and A, patched common async and sync target filesystem APIs plus common child-process and HTTP/HTTPS/net calls for B; restored patches afterward. No-config: no instrumented target FS/child/network calls, one edge, zero config bytes, sentinel undefined. Explicit config: target lstat 9, realpath 6, opendir 2, open 1, config content bytes 2; no instrumented writes, child/network calls, or sentinel execution. These are narrow instrumentation results, not exhaustive OS/API proof. The reviewed resolver uses the actual TypeScript API, no default compiler host or real file lookup fallback in the inspected code.

## 4. IP09-B-F01 — Overlong virtual candidate work escapes aggregate accounting and can fall through

**High, acceptance blocking (resource accounting and resolution).** `src/analyzers/index.ts:158,176-185` in reviewed archive.

`charge` increments callback count but immediately returns false when `v.length > 4096`, before charging any logical bytes. `directoryExists` returns false without setting a candidate-limit hazard. Thus overlong strings generated from individually bounded wildcard inputs are neither accounted in the aggregate byte ceiling nor always distinguished from an ordinary missing observation. `fileExists` sets a hazard via `candidate`; directory callbacks do not. This does not bypass the hard callback count, nor establish a total process memory measurement.

### Reproduction A: actual aggregate overrun

Real temporary project:

```js
const spec = '@/' + 'x'.repeat(4000);
const targets = Array.from({length:40}, (_,i) => 'p'.repeat(4000) + i + '*/x');
// a.ts
const source = Array.from({length:100}, () => `import '${spec}';`).join('\n');
// tsconfig.json
const config = JSON.stringify({compilerOptions:{paths:{'@/*':targets}}});
```

Actual inventory and A succeed (one parsed source, 401,299 source bytes, 100 occurrences; config 160,349 bytes). Run B with explicit configPath. Independently wrap the pinned TS `resolveModuleName` call, passing through to the original resolver with wrapped host methods, count all `fileExists`, `directoryExists`, `readFile`, `realpath`, `getCurrentDirectory` arguments (for no-argument current-directory count fixed synthetic root). No mocked resolution outcomes. TypeScript exports may be getter-only; a separate test process can replace the cached TS export object with a wrapper before importing compiled analyzer, then restore it. Observed:

| Metric | Actual |
|---|---:|
| Resolver invocations | 100 |
| Host callbacks | 8,400 |
| Overlong callback arguments | 8,000 |
| Maximum argument bytes | 8,015 |
| Logical callback argument bytes alone | 64,125,600 |
| B reported logical_bytes (including other work) | 568,070 |
| B outcomes | 100 missing_observation |
| B edges | 0 |

The 16 MiB ceiling (16,777,216) is exceeded by actual callback argument bytes alone, yet B returns normally. These are logical UTF-8 bytes, not RSS/heap measurements. Corrected behavior must charge generated/repeated candidate work, or reject before performing that work, with actual aggregate exhaustion producing ANALYZER_LIMIT. A bounded early candidate rejection that avoids subsequent work is acceptable if measured and explicit; no normal completion with actual counted work above the ceiling.

### Reproduction B: silent fallthrough

Same spec, one occurrence, alias targets `['p'.repeat(4000)+'*/x','b.ts']`, and real empty b.ts. B returns `FILE:b.ts`, one IMPORTS edge. Actual two callbacks, 8,030 logical callback bytes, one overlong callback (8,013 bytes). B reports 8,131 total logical bytes including spec and alias metadata but omits the overlong callback. A directory-length rejection is treated as ordinary absence, allowing later fallback despite an unadmitted earlier candidate. Corrected result must be explicit candidate limit/unresolved (or fatal controlled limit), no edge based on treating overlong work as absence.

Use a common budget/hazard policy across all host callbacks, including repeated, rejected and directory-only candidates. Early cheap guard, bounded exact byte measurement or clearly justified safe conservative accounting for generated strings; never permit overlong inputs to become free work. Do not silently drop a hazard. Preserve real TypeScript precedence and legitimate missing-observation fallback; no manual extension-order resolver.

## 5. IP09-B-F02 — Unsafe raw path components are normalized away; wildcard escape can fall through

**Medium, acceptance blocking (virtual boundary/contract, not demonstrated unauthorized real file access).** `src/analyzers/index.ts:148-151,170-185`.

Config `safe` calls `posix.resolve` before validating components. Relative specifier handling likewise normalizes before validation, and TS may normalize before host callbacks. The original prompt permits lexical dot segments only within the virtual root and explicitly rejects protected and unsafe components. `directoryExists` does not enforce the same candidate hazard checks as fileExists. Independent real fixtures (all include a.ts and empty b.ts; config selected when supplied):

| Source / config | Actual result |
|---|---|
| `import './.git/../b';` no config | FILE:b.ts, one edge |
| `import './CON/../b';` no config | FILE:b.ts, one edge |
| `import 'alias';`, `paths:{alias:['.git/../b']}` | attempted, FILE:b.ts, one edge |
| `import '@/../../outside/x';`, `paths:{'@/*':['*','b.ts']}` | attempted, FILE:b.ts, one edge; actual resolver skips escaping earlier directory candidate |

The last fixture has only safe literal config target patterns; the wildcard substitution creates an escaping candidate. Reject unsafe raw components and escaping path work before normalization erases them. Validate raw config literals, supported path-like specifiers, matched wildcard substitutions and generated candidate directories consistently, without exposing raw sensitive content. Allow legitimate in-root lexical `.`/`..` (nested-config positive control above). A valid ordinary missing first alias target can still fall back. Unsafe selected config must be explicit config failure and no default fallback; unsafe occurrence must not produce an IMPORTS edge. No real filesystem escape was observed; all successful endpoints were inside virtual inventory, so do not overstate this as a successful filesystem traversal exploit.

## 6. IP09-B-F03 — Explicit null compilerOptions silently becomes default profile

**Medium, acceptance blocking (finite supported config shape).** `src/analyzers/config.ts:29`, nullish coalescing `config.compilerOptions??{}`.

`parseObservedConfig('{"compilerOptions":null}')` returns `{ok:true,compilerOptions:{}}`. Actual project a.ts `import './b';`, b.ts empty, observed tsconfig.json exactly `{"compilerOptions":null}` (24 bytes) returns `attempted/node10`, target FILE:b.ts, one IMPORTS edge, one resolver invocation. This is valid JSON but not the explicitly bounded object-valued options shape. The finding is against the B contract, not a claim that every TS compiler config API rejects null.

Distinguish absent compilerOptions from explicitly present invalid type. Null, scalar, array, invalid recognized fields and wrong option shapes must fail the finite profile explicitly. `{} / {"compilerOptions":{}}` controls remain valid; no-config and explicit-invalid config must remain distinct. No module resolver invocation or IMPORTS for invalid config. Review empty alias target list/string semantics and document the chosen finite profile; do not broaden into full TS config checking.

## 7. IP09-B-F04 — JSONC traversal allocates oversized pending stack before structural limit

**Medium, acceptance blocking (early harness work bound).** `src/analyzers/config.ts:18-20`.

AST traversal pushes all array children onto pending stack before charging them on pop; object member keys are charged on discovery but initializer nodes are pushed before being charged. Real pure parser input:

```js
const text = '{"files":[' + Array(100000).fill('"x"').join(',') + ']}';
```

400,011 UTF-8 bytes, within raw config cap. Narrow `Array.prototype.push` observation for `{node,depth}` work items (restore in finally) measured **100,001 pushes**, peak pending stack **100,000**, then ANALYZER_LIMIT. TS parser's internal allocations are not measured; this is the harness-created work stack after parsing. The 10,000-node final limit is enforced late, unlike the corrected A AST discovery accounting. Charge nodes/keys/depth before admitting work items, preserve exact inclusive node semantics and duplicate-key checking, avoid conversion of rejected tree to owned config. Preserve existing exact `files` array 9,997/9,998 boundary and alias 128/129, targets 512/513. Test wide objects/arrays and nested structures, bound the harness queue, no new parser dependency or broad grammar implementation.

## 8. Remaining targeted completion obligations

The existing coverage document honestly marks incomplete rows. The independent probes above supply exact fixtures for callback ceiling, combined graph, config raw size, nested alias fallback, cycles and limited I/O. Add these as repository assertions (or equivalent deterministic fixtures). Complete actual aggregate logical byte and output byte exact/+1 accounting, public limits where reachable, effective upstream outcome/edge ceilings with helpers where not reachable. Include config parent/root replacement via existing A-proven shared reader seams, changed/invalid config and exact authorized read-only I/O; no exhaustive interception or impossible platform fixtures. Test actual TS host oracle for selected Node10/Bundler behavior and occurrence variants, including import-equals profile restriction, type-only and re-export; no manual extension precedence. Preserve snapshot/context mutation isolation, integration controls and error classification. Fixed unresolved reason for matched-but-unresolved alias vs ordinary missing observation; distinguish case mismatch/known ambiguity only where metadata actually supports it (inventory collision issues may intentionally hide precise names; never reconstruct protected names or infer deletion). Document deterministic hazard precedence and actual accounting; do not overclaim global completeness. Existing 19 B tests and 354 previous tests must remain intact.

## 9. Decision

B core is functional and does not require redesign. Four findings remain OPEN. Correct using IP-09-B-R01, then independent corrective review. A remains approved for its original scope; all prior accepted IP-01 through IP-08 work remains accepted. No C/D/IP-10, commit or push. Final IP-09 acceptance remains after all four subdivisions, integrated review, exact-checkpoint three-platform Node24 CI and explicit developer acceptance.

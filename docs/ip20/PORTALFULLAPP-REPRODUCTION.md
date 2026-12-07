# PortalFullApp Bootstrap Prepare reproduction

The supplied installed PortalFullApp tree reproduced 1,011 fully hashed inventory records, 11,179 structured nodes and `NOT_PERSISTABLE`. The first refusal is 10,000 canonical structured visits. The observed inventory is only 216,231 compact JSON UTF-8 bytes and depth 3. The exact YAML artifact size is unavailable because persistence refused before emission.

## Source identity and scope

| Input | Evidence |
| --- | --- |
| Source used | Supplied sibling installed directory `portalfullapp`, no Git metadata |
| Source and exact-copy endpoint digest | `9b90bd6ce3bb603e2b89f75a3eee5be20d0cf6112633d556aca78ec4045a5298` |
| Physical tree | 2,822 regular files, 619 directories, 61,004,120 file-content bytes before CLI, including excluded paths |
| Supplied archive | `portalfullapp.zip`, 20,876,300 bytes, SHA-256 `fee9423ebde343aa1089b1cd0a9141decb52b86717c850db533004faacbb5eaa` |
| Installed configuration | `harness.yaml` exact SHA-256 `74c741034c37ecd8b8ff1cab453cf143cacc242da9fa5245ec29d7b29043935e` |
| Scope fingerprint | `sha256:09c9b255fb4593fa3bf8bbb902ccc74c77e35bd2007d1e8d945c2c90db39474b` |

The archive does not contain the installed configuration. The installed sibling tree supplies it and was copied exactly, including developer exclusions and existing Core metadata. The earlier report did not supply the exact command, Git identity or original configuration digest. This reproduction identifies the available configuration and matches both reported counts and the refusal. Project context was declared as `PortalFullApp` with null branch, without a TS/JS config override.

- Included `README.md`, `backend/docs/**`, `backend/src/**`, `client-app/docs/**`, `client-app/src/**`, `client-frontend/src/**` and `tests/**`.
- Configured exclusions were `**/.env*`, `**/appsettings*.json`, `**/bin/**`, `**/dist/**`, `**/node_modules/**`, `**/obj/**`, `client-app/src/assets/**`, `client-frontend/src/assets/**` and `client-frontend/src/sites.txt`.
- Development categories were `bin`, `cache`, `dist`, `node_modules` and `obj`. Standard mandatory exclusion, path and binary decisions ran. No additional exclusions or production limit overrides were supplied.

The scanner completed discovery with no issues. It returned 1,011 eligible files, 1,011 inventory rows and 1,011 hashes spanning 2,682,592 source bytes. Additionally it counted 96 configured-excluded file leaves and 58 other out-of-include file leaves, for 1,165 resolved regular leaves represented by these three categories. Mandatory and development counters were 3 and 13 respectively, which count cutoff entries and can represent entire subtrees. There is no separate per-leaf counter below those cutoffs. The 2,822 endpoint files are a physical census and include skipped subtrees.

| Classified source | Count |
| --- | ---: |
| C# | 318 |
| Vue | 288 |
| TypeScript | 177 |
| Markdown | 169 |
| SQL | 25 |
| JavaScript | 23 |
| XML | 7 |
| JSON | 2 |
| Unknown | 2 |

## CLI and first refusal

```text
node <extracted-v0.1.0>/dist/cli.js bootstrap prepare --root <disposable-copy> --project-id PortalFullApp --json
```

Exit code was 1 and stderr was empty. Exact stdout, followed by LF:

```json
{"ok":false,"data":null,"warnings":[],"errors":[{"code":"NOT_PERSISTABLE","message":"Project data exceeds a persistence constraint."}]}
```

The CLI calls `runTransaction`, which calls `prepareBootstrap`. The first source scan passes its output to `validateSourceInventoryForPersistence` at `src/bootstrap/index.ts:139–140`. `validateSourceInventory` runs `canonicalJson` at `src/source/state-validation.ts:18`. Its node counter at `src/infrastructure/yaml.ts:27,50` rejects the 10,001st structural visit. Persistence independently retries canonical validation and maps the error to `NOT_PERSISTABLE` at `src/source/state-validation.ts:55`. The CLI uses the published error message defined in `src/cli/read-errors.ts`. Schema validation of the full inventory, YAML emission, analysis and the second Bootstrap scan did not run. The separate inventory probe walks the safe returned production inventory DTO to obtain the exact 11,179 total. A direct analyzer invocation against that inventory independently refused at preflight, so 488 TS/JS/Vue files are input classification counts. Actual analyzer coverage was not reached.

The CLI took 7.86 seconds supervised wall time and reached 154,624,000 bytes peak RSS. The 500 ms in-process samples reached 49,024,328 bytes used heap and 27,655,115 bytes external memory. Instrumentation observed 18,258 `readdir` calls, 187,805 returned entries, 24,570 `lstat` calls, 1,012 opens and 2,020 handle reads. The independent inventory scan took 6.96 seconds in the worker.

## Mutation evidence

Before and after the CLI, the copy's full endpoint manifest had the identical SHA-256 listed above. Added endpoints, removed endpoints and changed file content or object kind each numbered zero. The comparison hashes path names, endpoint kinds, sizes and file-content digests. It does not expose endpoint names or content and does not include atimes or transient filesystem activity. The CLI run observed no wrapped mutation operations. The independent inventory probe was performed after the CLI mutation comparison. The only application files opened were for endpoint hashing, copying or Harness static observation. No PortalFullApp application command, business operation or database access ran.

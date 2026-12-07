# Baseline identity and environment

| Item | Recorded value |
| --- | --- |
| Accepted Core in ADR-001 | `34dc611fa87b7837962b4d99544341f3b97cbb9e` |
| Audited and rebuilt checkout HEAD | `d1f92a769576242c41b0d8cac98e2add32457fcb` |
| Checkout tree | `8a4df99042c3d844e69f8ec430c2ac15ab1db60b` |
| Package | `codexagentharness@0.1.0`, local `codexagentharness-0.1.0.tgz` |
| Tarball SHA-256 | `8716d588406fe71b810a27509c4edb7bb658409be9411faee176c213b4f75d0d` |
| Lockfile SHA-256 | `b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de` |
| Runtime | Node 24.16.0, npm 11.13.0, V8 13.6.233.17-node.49, libuv 1.52.1 |
| Installed direct dependencies | TypeScript 5.9.3, `yaml` 2.9.1, AJV 8.20.0, `@vue/compiler-sfc` 3.5.46, `@types/node` 24.19.4 |
| Tooling | Git 2.39.2.windows.1, Python 3.12.2, Windows PowerShell |
| Host | Windows 10 Enterprise build 19045, x64 |
| CPU and memory | AMD Ryzen 7 6800H with Radeon Graphics, 16 logical CPUs available to Node. Node reported 16,371,478,528 bytes total RAM and 6,877,274,112 bytes free in the main runner before processing. |
| Host and date | Local Windows host, 2026-12-07, Asia/Tehran workspace timezone |

The tarball was already an untracked checkout file when investigation began. A local `tsc -p tsconfig.json --outDir <outside-repo>` build succeeded, and the 137 rebuilt JavaScript files matched the extracted tarball byte for byte, including relative names. The 33 packaged schemas and Core resources matched the checkout bytes. The source-inventory schema has two CRLF line endings in the checkout and package, and matches the tracked blob after normalization. The two ADR-baseline-to-HEAD runtime diff lines are CLI help describing Core init and the blocked Native preview. Packaging metadata describes and selects the Core-first archive. Capacity-related source, schemas, lockfile, tests and templates are identical between the accepted Core and audited HEAD. No package install, application execution, publishing command, Git staging, commit, tag or push was needed. Existing CI and skipped-test claims remain historical evidence in ADR-001 and the development records.

The benchmark runs the package using pinned dependencies already present in the Harness workspace. It supplies their directory via `NODE_PATH` from an isolated working directory. PortalFullApp's dependency directory is present in the disposable copy and remains excluded from source discovery. There was no dependency or application loading from that directory.

Primary repository references are `docs/decisions/ADR-001-core-first-v0.1.0.md`, `docs/IMPLEMENTATION-PLAN.md`, `docs/DEVELOPMENT-STATE.md`, `docs/ip18-c1-validation.md`, the IP-04 through IP-17 contracts and reviews, `package.json`, `package-lock.json` and `.github/workflows/ci.yml`.

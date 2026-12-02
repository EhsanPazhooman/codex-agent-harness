# IP-09-C — Independent preliminary dependency review

**Disposition: DEPENDENCY APPROVAL WITHHELD — incomplete proposal evidence.**
Review date: 2026-12-02. No production C authorization.

## Verified archive and baseline

Archive: `codex agent harness(20261202-110146).zip`
Raw SHA-256: `54ac32ad15a61ca0b263cf6fa25c6e03523543227d103d3c32cc343e9258fdfa`. ZIP CRC check returned None (no invalid entry).
Archived HEAD: `4a131677fab469e122f812a42ee1c37a1c790ca1`, branch main. Not a live checkout.
Compared with `codex agent harness(20261202-103607).zip` (approved B-R02 archive). Excluding .git, dist, node_modules, exactly 10 paths changed/added; no src, tests, actual package.json or package-lock.json changes. All ten B-R02 manifest hashes match. Supplied review and C prompt are byte-identical to their separate files. B approval is recorded with historical text retained.

## Verified candidate artifacts

```text
37301bf0cb0369f1e6f865b46f3bacf36202a8203e7255d0f55f725ae2c35bcc  docs/reviews/ip-09-c-candidate/candidate-package.json
b8be708337a74e2a4d7d9f0d6cf4c9e91407e58bc792a3dec855dd724c6975de  docs/reviews/ip-09-c-candidate/candidate-package-lock.json
74637b215e7ce4df5f400ebbd17dc0e546eaf1b6997d1bceb9af02d87cd6631c  docs/reviews/ip-09-c-candidate/sfc-probe.cjs
```

Candidate adds exact @vue/compiler-sfc 3.5.46. No existing resolved package entry changed or removed; root lock metadata adds only this dependency. Lockfile version 3 retained. 9 -> 26 non-root package entries; 7 -> 24 production entries. 1 direct and 16 transitive additions. All added entries have npm registry HTTPS tarball URLs, SHA-512 integrity strings and declared license metadata. No added lock entry advertises hasInstallScript; this does not prove absence of all lifecycle scripts in the actual packages. Actual tarball integrity and license contents were not checked because installation could not complete.

| Added package | Version | Declared license |
|---|---|---|
| @babel/helper-string-parser | 7.29.15 | MIT |
| @babel/helper-validator-identifier | 7.29.7 | MIT |
| @babel/parser | 7.29.15 | MIT |
| @babel/types | 7.29.15 | MIT |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT |
| @vue/compiler-core | 3.5.46 | MIT |
| @vue/compiler-dom | 3.5.46 | MIT |
| @vue/compiler-sfc | 3.5.46 | MIT |
| @vue/compiler-ssr | 3.5.46 | MIT |
| @vue/shared | 3.5.46 | MIT |
| entities | 7.0.1 | BSD-2-Clause |
| estree-walker | 2.0.2 | MIT |
| magic-string | 0.30.21 | MIT |
| nanoid | 3.3.20 | MIT |
| picocolors | 1.1.1 | ISC |
| postcss | 8.5.34 | MIT |
| source-map-js | 1.3.0 | BSD-3-Clause |

## Public cross-check (not a complete advisory assessment)

npm lists compiler-sfc 3.5.46 as a stable release with MIT license: https://www.npmjs.com/package/%40vue/compiler-sfc?activeTab=versions . Official changelog dates release to 2026-11-20: https://github.com/vuejs/core/blob/main/CHANGELOG.md .
Upstream GHSA-4vq7-jqv7-j374, published 2026-11-25, identifies @vue/shared 3.5.46 as a patched version; the candidate pins that exact version. https://github.com/vuejs/core/security/advisories/GHSA-4vq7-jqv7-j374 . The other listed advisory GHSA-g2v6-rqmx-r4w6 concerns @vue/server-renderer, which is not an entry in this lock. This limited check is not an all-dependency audit.

## Feasibility evidence and independent execution limits

Inspected actual sfc-probe.cjs. It imports compiler-sfc and TS, invokes parse with synthetic filename and sourceMap:false, tests normal/setup/both/template-only/empty/duplicate/malformed/src/unsupported-language and BOM+CRLF+Unicode fixtures. It asserts raw range equality for retained script blocks, errors for duplicate/malformed, and translated café identifier equality. Some descriptor fields are printed rather than asserted; full stdout is needed to evaluate those cases. The Codex report states Node24 production-only installation succeeded, and offset 51+8=59, but the complete recorded output is absent from archive.
Independent isolated npm ci --omit=dev --ignore-scripts --no-audit --no-fund --fetch-retries=0 --fetch-timeout=5000 attempted with separate cache. Local Node v22.16.0/npm 10.9.2 (engine mismatch warning). Command timed out after 20s; npm debug log shows EAI_AGAIN for registry downloads, curl confirms DNS resolution failure. No Vue parser execution or clean install verification achieved. Registry metadata endpoint also unavailable through web retrieval. No target project files or baseline tests modified; no new baseline test run because baseline source/tests/package metadata unchanged.

## Outstanding gate requirements

- Required docs/IP-09-C-DEPENDENCY-PROPOSAL.md is absent. The candidate folder contains only the two JSON files and probe script. No complete audit output, full probe output, or proposed mixed-language integration plan is present.
- Preserve exact candidate artifacts unless a concrete incompatibility requires a new proposal. Complete report using actual captured evidence: registry metadata/date/source, full dependency graph/versions/integrities/licenses and scripts, actual license notices and install warnings, complete npm audit result and limitations, actual Node24 CommonJS smoke and full synthetic descriptor results.
- Include mixed owned-context design, original decoded UTF-16 offsets and full-file raw SHA-256 binding, conservative whole-file/block failure policy, symbol scopes, bounded SFC-specific units and shared A/B ceilings. Explicitly select Vue target resolution policy: unsupported is acceptable; direct explicit observed .vue rule requires separately demonstrated safe bounded design.
- Keep actual package files, src and tests unchanged; no production C, D or IP-10, commit or push. Request dependency review after proposal and evidence saved.

No finding of a broken parser or unsafe candidate is made on the missing evidence alone. This is a gate-completion issue, not authorization to add the package.

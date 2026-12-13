# Resource profiles in 0.2.0

Legacy is the default. Use `--resource-profile legacy`, `--resource-profile standard`, or `--resource-profile large` for Bootstrap and Sync Prepare/Apply, validation, graph validation, Coverage, Context, Impact and index rebuilding. Standard and Large require an explicit canonical project root. Transaction approvals bind the root, operation, project context, policy, source, and exact proposal. Supply `--project-id` for an explicitly profiled index rebuild. Repository configuration cannot select a profile. Extended is unavailable.

`--candidate` aliases Standard and `--expanded-candidate` aliases Large. Choose a single selector. A profile refusal leaves the choice of a new operation with the operator. Inspect the resource identifier, observed usage, accuracy and effective policy in JSON diagnostics. For data that exceeds Standard limits, an authorized operator can explicitly select Large and obtain a fresh Preview before any Apply. Switching profiles changes the approval identity.

| Contract | Standard | Large |
| --- | ---: | ---: |
| Expanded managed-image byte limit | 8 MiB | 16 MiB |
| Managed image set, one side | 32 MiB | 32 MiB |
| Parser nodes on expandable artifacts | 150,000 | 650,000 |
| Cumulative discovery rows per operation | 120,000 | 600,000 |
| Cumulative graph-node insertions | 450,000 | 450,000 |
| Cumulative merged-edge work | 120,000 | 240,600 |
| Cumulative analyzer source bytes | 256 MiB | 256 MiB |
| Complete report bytes | 32 MiB | 40 MiB |
| Cumulative codec work | 1.5 GiB | 1.5 GiB |

Standard policy identity is `sha256:2effd0b64ca45dd809b97388e479bea8525b6de4e8d3cc0c5cd16ca4e11c95b9`. Large is `sha256:d2a5fb27c70735d099e894d9ba9f8835d5e98fb698edc23d5a86fbc2a8bfeba1`.

The compiled ceilings interact. Model and schema constraints apply alongside per-image bytes. Managed transaction and read paths cap Knowledge records at 1,000. Transaction admission accounts for both image sets, originals, backups, witnesses, auxiliary state, fitted journal and slot budgets, staging space, remaining guarded work, and full independent recovery work. Directory, path, parser and query protections still apply. Heavy 50k TypeScript/Vue with 350,000,433 eligible source bytes exceeds the 268,435,456-byte analyzer ceiling even with Large.

The reviewed Windows x64 dense mixed workload used 50,000 inventory rows, 20,000 eligible analyzer files, 201 Knowledge records, 39,999 structural edges, 100 semantic edges, 200 Evidence references and nearly 15,000 reviewed rows. Incremental Apply used 420,603 of 450,000 graph-node insertions, 821.297 seconds of wall time and 1,008,398,336 bytes peak process RSS in that run. Use adequate free disk and memory for both endpoints and staging. These are engineering measurements for a particular workload and host.

Use `--report-file` on Standard or Large Prepare and Preview for a new canonical absolute file outside the project. Verify the digest and length before approval. Large caps each report sizing traversal at 512 MiB of logical work. Inline output retains its command limit. During delivery, reservations cover the output buffer, readback chunk and temporary encoded string. The CLI releases logical reservations at the end of delivery. Physical allocation and garbage collection are separate from logical accounting.

Status and Doctor inspect fixed metadata. Update, migration, and recovery use their own verified contracts. Sync recovery chooses a compiled identity from guarded journal evidence. Previously compiled Expanded identities remain recoverable and have no public writer selector. Unknown or invalid identities fail closed.

## Forward Core resource update

Run the installed 0.2.0 CLI with `update --preview`. Review the exact fingerprint and use `update --review-fingerprint SHA256 --reason REASON` to authorize only that observed change. The 0.1.0 to 0.2.0 edge uses Manifest v1 and the same v1 data contracts. It updates approved package-owned files and the installed manifest while preserving shared and project-owned files. No data migration is declared. `doctor --installation` checks package-owned files and installed release compatibility after the update. A same-version repack with different owned asset bytes refuses with `PACKAGE_HASH_MISMATCH`.

Finish or roll back interrupted work with a binary that recognizes its journal contract. The 0.1.0 binary cannot recover v2 Sync journals. Completed cleanup does not make an oversized artifact readable by an older binary. Standard can also refuse Large artifacts that exceed its image, parser, or cumulative work envelope. The upgrade registry refuses downgrade. Preserve an independently verified project backup before switching runtimes.

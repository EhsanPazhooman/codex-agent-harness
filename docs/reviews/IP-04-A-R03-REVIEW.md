# Independent review — IP-04-A-R03

Reviewed 2026-12-01. Inputs: original R02 ZIP and updated R03 ZIP, both at HEAD `1b50483`, and Codex Windows report. No changes were made to the user's repository.

## Decision

APPROVED for the targeted corrective code review; F-01 and F-02 closed. Ready for a reviewed checkpoint commit. Formal cross-platform acceptance remains pending; this is not a comprehensive IP-01–03 audit or security certification.

## Findings and evidence

- F-01: AST rejects plain `<<` keys at all mapping depths. Quoted literal keys remain accepted and serialize/parse correctly; merging is not enabled. Existing safe diagnostics and other YAML restrictions remain in place.
- F-02: `src/source/issue-order.ts` shares a code-unit path/code comparator between the scanner and validator. Missing paths sort as empty, equal entries allowed; descending order is rejected with `INVALID_CONTRACT` without mutation.
- Compared source/document files across the two ZIPs (excluding `.git`, `node_modules`, `dist`): six prior files changed (CHANGELOG, source-awareness, IP-02-partial, yaml.ts, inventory.ts, state-validation.ts); six new files (four recovery docs, issue-order.ts, ip04-a-r03.test.cjs); none removed. `git diff --check` succeeded for tracked diff; untracked files were separately inspected where relevant.
- Independent Linux Node 22.16.0/npm 10.9.2: `npm run typecheck` and `npm test` (includes build) succeeded; 92 passed, 0 failed, 0 skipped.
- Independent negative control: copied the four R03 regression tests into a separate R02 extraction and built it. Two failed (plain merge rejection, issue order), two passed (quoted round-trip, scanner order). All four passed in R03.
- Codex reported Windows 10, Node 24.16.0/npm 11.13.0: typecheck/build/test succeeded, 85 passed, 0 failed, 7 platform-dependent skips. Windows result is reported, not independently re-executed here.
- Existing GitHub Actions workflow configures Node 24 on Ubuntu, Windows, macOS; no run on the R03 checkpoint has been verified here. Require successful matrix or an explicit developer exception before entering the next implementation package.

## Handover

Use the R03 working tree, not the old GitHub HEAD. Preserve all prior uncommitted changes. Review and commit only intended source/tests/docs; do not stage generated dependencies, credentials, or build outputs. Push only with developer authorization. Record actual commit and CI results. Next package: IP-04-B, read-only snapshot validation and comparison. No automatic baseline acceptance, writes, or Sync.

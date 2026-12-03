# Integrated IP-10-A final subphase acceptance

The architect independently approved integrated IP-10-A. The developer explicitly accepted the integrated A gate in the working tree when authorizing IP-10-B. A1 through A3 already had developer acceptance. The independent review reported no new integrated finding and required no R01. The [A4 acceptance](IP-10-A4-FINAL-ACCEPTANCE.md) records the artifact identities.

- Codex, Windows x64, Node 24.16.0 and npm 11.13.0. All 62 focused tests passed. The full run reported 574 total, 545 passed, 29 platform skips and zero failures, cancellations or todos. Typecheck, build, CLI, whitespace and preservation checks passed.
- Architect, Linux, Node 22.16.0 and npm 10.9.2. All 62 focused tests passed. The full `npm test` exited 0 in 34.59 s with 574 total, 568 passed, six root permission capability skips and zero failures, cancellations or todos. Typecheck, build, CLI and extracted-checkout diff checks passed. All 100 additional admission-oracle cases matched. Those probes used trusted synthetic projections for boundaries including exact JSON bytes, ambiguity and shared work.

This acceptance applies to A in the working tree. The accepted Git checkpoint remains IP-09. The evidence includes neither a clean npm installation nor a new independent Node 24 run, exact-SHA three-platform CI, comprehensive security audit or process isolation proof. B is authorized and in progress. C requires separate authorization.

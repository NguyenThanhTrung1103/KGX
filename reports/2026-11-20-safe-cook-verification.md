# Controlled local Cook — evidence receipt

Date: 2026-11-20. Agent: OpenAI Codex (GPT-6 family per session configuration; exact version unexposed). Independent reviewer: none, PENDING. High-Risk design scope only; no application behavior changed.

| Command / check | Result |
| --- | --- |
| `node scripts/phase0-spike/waf-readonly.mjs` | exit 0, receipt written; inspection BLOCKED_PARTIAL, not WAF PASS |
| `agy models` | exit 0; model identifiers listed, quota/reviewer execution UNVERIFIED |
| `node --test scripts/cr01-route-policy.test.mjs scripts/reports-consistency.test.mjs` | exit 0, 9/9; includes three pre-existing dirty files, preserved and not committed by this slice |
| `npm run verify` | exit 0; typecheck, AST boundaries, tests and normative verifier PASS; full output in local `reports/safe-cook-verify.log` |
| `node scripts/verify-normative-sources.mjs` | exit 0; 15 immutable files, 231 links, 622 citations, productionEnabled false |
| `node scripts/check-release-readiness.mjs` | exit 1; 44 unimplemented handlers, release FAIL as expected |
| `scripts/bin/harness.exe doctor` | exit 0; local provenance/path/transaction checks pass |
| `g8s doctor` | exit 0, healthy |
| `g8s doctor --anti-pattern-catalog` | exit 0; catalog displayed; not an independent application security audit |
| `g8s doctor --tdd-trap-check` | exit 0; no traps reported |
| forbidden font `rg` scan in packages/web/src and prototype public/admin/shared | zero matches (rg exit 1); no UI edits |
| `git diff --check` | exit 0 |
| M-001a SHA-256 | c9e8656612eba5d9338cda4aafa7528c0c73baac786159a8d42a8e7e368f77c2 matches packet |

Live GET evidence at 15:29:36Z: both enumerated zones active/Free Website. Target `khonggianxanh79.io.vn`: WAF 403/10000, count UNKNOWN, Worker routes HTTP 200 empty. Account Worker custom domains HTTP 200 empty. This does not establish DNS proxy/certificate, legacy/Pages endpoints, preview URLs, existing website health or WAF bypass closure. No active website/burst testing performed. No rules/resources changed; no OAuth scope expansion; no tokens persisted.

Harness binary and harness.db present, docs/HARNESS.md absent. No bootstrap/install/reset executed; remote bootstrap outside read-only slice is BLOCKED_BY_CURRENT_AUTHORIZATION. Installed binary supports maintenance/doctor, not story tracing; this receipt and AI Memory are the trace. No claim of a harness.db story mutation.

Security findings: 60/min cannot be supplied by Free 10s WAF alone; shared content/media counter and zone-wide path matching may affect existing sites; approximate edge enforcement does not cap distributed abuse; denied lead attempts invalidate prior accepted-only write estimate. CR revision 2 contains decisions/evidence still needed, no normative changes. Existing draft policy's fail-open wording is not approved. Local regression PASS does not prove edge enforcement.

NOT_TESTED: new M2 spike (forbidden), live WAF enforcement, independent review, real D1 migration/runtime, offline workerd full security gate (no runtime change), production/staging deployment. DEL-00 NO-GO; DEL-03 PENDING; DOD-L5-01..04 not started; HIGH-3 open; CR-01 BLOCKED; M-001a PROPOSED; Production NO-GO.

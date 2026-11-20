# WP-01 Independent Review Packet

Current review basis: [batch handoff and pinned files](2026-11-20-safe-cook-review-addendum.md), `reports/batch-E-review-inputs.json`. Original quota percentages below are historical, not a current eligibility result. Review all remediation through `afe3ea0`, especially `61631f8` resolver-error finalization and `b718338` unknown-property privacy, not only `fc63f58`.

- Status: **ACCEPTANCE PENDING — REVIEW_NOT_INDEPENDENT** (author = Claude Opus 5.5; same model must not self-certify).
- Routing (Model Routing FINAL v1.1 + Owner 2026-11-20): coding = Gemini 3.8 Flash, independent review = Claude Opus 5.5. Because Opus authored WP-01 (Owner override), an **independent reviewer must be a different model or a human**. Gemini 3.8 Flash quota 0% until 2026-11-25T00:00:05Z → review is **BLOCKED** until then (or a human reviewer is assigned).
- Scope: `git diff bd01c71..fc63f58` (WP-01 commit). Spike tooling (`scripts/phase0-spike/`) is out of scope.

## How to run (non-destructive)
```
node --version             # use existing pinned dependencies; no install needed
npm run generate:contract   # must produce no git diff
npm run verify              # typecheck + NFR-08 AST gate + tests + normative verifier
git diff --exit-code packages/web/src/generated
```

## Checklist (reviewer fills PASS / FAIL / NOT_TESTED with evidence)
| # | Item | Where |
| :---: | :--- | :--- |
| 1 | OpenAPI: exactly 39 ops + 5 SSR routes; 0 estimator, 0 DELETE, 0 `/lab`, 0 `/dich-vu/:slug`; generated contract SHA-256 = `docs/contracts/openapi.json` | `packages/web/test/inventory.test.ts`, `src/generated/contract.ts` |
| 2 | `additionalProperties:false` enforced; malformed JSON 400; wrong content-type 415; validation errors never echo input | `contract-guard.ts`, `contract-guard.test.ts` |
| 3 | RT-03: CSRF header required for every cookie/browser principal write incl. `createBulkImport` and `login`; never for SERVICE_TOKEN; value/Origin verification deferred to WP-03 | `contract-guard.ts#csrfRequired` |
| 4 | SERVICE_TOKEN limited to the 8 import ops (derived from OpenAPI security alternatives) | `allowedPrincipals()` |
| 5 | Fail-closed default principal (ANONYMOUS) in `worker.ts`; no test resolver reachable from `src/` | `worker.ts`, AST gate |
| 6 | P10 envelope + TDD §C.3 codes; 500 never leaks message/stack/SQL/PII; `Cache-Control: no-store` | `core-ts/src/domain/errors.ts`, `app.ts` |
| 7 | Logger allowlist (NFR-06): PII canaries cannot pass via extra or allowlisted fields | `core-ts/src/application/logger.ts` |
| 8 | NFR-08 AST gate rules + no eval/new Function/dynamic import/require | `scripts/check-ast-boundaries.mjs` |
| 9 | Pinned dependency versions; lockfile committed | `package.json`, `package-lock.json` |
| 10 | `docs/contracts/*` untouched | `git diff 74b382b..HEAD -- docs/contracts` |

## Open deviations (must be resolved per contract before ACCEPTED — not by editing contracts)
| ID | Deviation | Status (2026-11-20 16:25) |
| :--- | :--- | :--- |
| D-1 | `501 NOT_IMPLEMENTED` is not a TDD §C.3 code | **MITIGATED:** `unimplementedRoutes()` + `npm run check:release` (exit 1 while any route is unimplemented; currently 44) — must be PASS at WP-10; tests in `release-readiness.test.ts`. |
| D-2 | SERVICE_TOKEN outside the 8 import ops → `401 AUTH_REQUIRED`; plan text says `403 ACCESS_FORBIDDEN` (not a §C.3 code) | **KEPT per contract:** §C.3 403 codes are only `CSRF_INVALID`/`ORIGIN_FORBIDDEN`; a token not valid for the operation's OpenAPI security alternatives is "no valid credential" → 401. Plan wording conflicts; Owner may raise a CR at WP-03. Tests unchanged. |
| D-3 | No generic JSON request body size cap | **FIXED:** `JSON_BODY_LIMIT_BYTES = 5 MiB` (same as TDD §OWASP #6 CSV cap for the largest import), streaming byte count (Content-Length not trusted), `413 PAYLOAD_TOO_LARGE`; invalid UTF-8 → `400 MALFORMED_JSON`; 3 tests. |
| D-4 | Bundle 555 KiB (generated validators) | **TRACKED:** `npm run check:bundle` → `reports/bundle-size.json` (568 KB raw / 58.8 KB gzip, PASS vs 1 MiB soft budget, 3 MB Free limit). Cold start re-measure after WP-04 (C-01). |

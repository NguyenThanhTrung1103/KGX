# WP-01 Independent Review Packet

- Status: **ACCEPTANCE PENDING — REVIEW_NOT_INDEPENDENT** (author = Claude Opus 5.5; same model must not self-certify).
- Routing (Model Routing FINAL v1.1 + Owner 2026-11-20): coding = Gemini 3.8 Flash, independent review = Claude Opus 5.5. Because Opus authored WP-01 (Owner override), an **independent reviewer must be a different model or a human**. Gemini 3.8 Flash quota 0% until 2026-11-25T00:00:05Z → review is **BLOCKED** until then (or a human reviewer is assigned).
- Scope: `git diff bd01c71..fc63f58` (WP-01 commit). Spike tooling (`scripts/phase0-spike/`) is out of scope.

## How to run (non-destructive)
```
npm ci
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
| ID | Deviation | Proposed resolution path |
| :--- | :--- | :--- |
| D-1 | `501 NOT_IMPLEMENTED` is not a TDD §C.3 code | Temporary scaffold only; every handler replaced by its WP; add a release check that fails if any route still returns `NOT_IMPLEMENTED` (WP-10 gate). Removing it earlier is impossible without implementing handlers. |
| D-2 | SERVICE_TOKEN outside the 8 import ops → `401 AUTH_REQUIRED`; plan text says `403 ACCESS_FORBIDDEN` (not a §C.3 code) | Keep §C.3-compliant behavior; ask Owner at WP-03 whether to (a) keep 401 or (b) raise a CR adding a 403 code to TDD §C.3. |
| D-3 | No generic JSON request body size cap | TDD gives no generic number (only multipart 20MB P05–P07, CSV 5MiB/500 rows, field maxLength in schemas). Proposal for WP-03: stream-bounded read with a cap derived from the largest JSON schema (BulkImportRequest 500 rows) → needs Owner-approved value; until then tracked. |
| D-4 | Bundle 555 KiB (generated validators) | Cold-start risk; re-measure after WP-04 (C-01). |

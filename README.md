# KGX — Cloudflare Workers + D1 + R2 Application

Production TypeScript modular monolith (`packages/core-ts` + `packages/web` + `packages/cli-delete`) implementing the KGX Business MVP v2.1.0 (`39` OpenAPI operations, `5` public SSR routes, Cloudflare Access/JWKS Solo Admin, D1 atomic transactions, R2 private media, and Ed25519 signed CLI deletion).

## Requirements

- **Node.js `>= 24.0.0`**
- **Wrangler** (for Cloudflare dry-run / staging / production deployment)

## Quick Start & Verification

```bash
npm ci
npm run verify
```

`npm run verify` runs:
1. `npm run typecheck` (`tsc -p tsconfig.json`)
2. `npm run check:ast` (module boundary enforcement)
3. `npm test` (full unit, D1 Miniflare integration, security regression, and browser E2E suite)
4. `npm run check:release` (`39/39` OpenAPI operations & `5/5` SSR routes implemented)
5. `npm run check:high3` (`background_jobs.last_error` single-writer provenance gate)

## Cloudflare Workers Staging Dry-Run

```bash
npx wrangler deploy --dry-run -c wrangler.staging.example.toml
```

Before deploying to Cloudflare Staging or Production:
1. Copy `wrangler.staging.example.toml` to a local untracked `wrangler.toml` and fill in your D1 `database_id`, R2 bucket names, `ACCESS_ISSUER`, `ACCESS_AUDIENCE`, and `TRUSTED_ORIGIN`.
2. Provision secrets via `wrangler secret put`:
   - `CSRF_SECRET`
   - `CURSOR_SECRET`
   - `RATE_LIMIT_SECRET`
   - `ADMIN_SUBJECT_ALLOWLIST`
   - `SERVICE_TOKENS_JSON`
   - `OWNER_ED25519_PUBLIC_KEY`
   - `RESEND_API_KEY`
3. Apply canonical schema (`docs/contracts/schema.sqlite.sql`) to your D1 database before first traffic.

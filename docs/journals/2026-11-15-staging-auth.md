# 2026-11-15 — Close lab auth and verify disposable deployment

The lab middleware admitted requests when both configured key and header were missing, and also when both were empty. A failing reproduction preceded a minimal guard requiring a nonblank string key and an exact header match. Regression coverage exercises shared Hono core and the bundled Worker through Miniflare.

Four local runtime candidates passed their measured slice; adversarial probes recorded 112 PASS and 0 FAIL, with 80 unavailable or unimplemented cases explicitly excluded from passes. Remote Cloudflare staging passed 9 smoke checks after canonical schema application and secret injection through stdin. The key stayed in process memory.

Evidence was saved before deleting the exact benchmark Worker and D1. Both were confirmed absent; the two pre-existing databases were preserved. Generic project update/delete and production certification remain outside this slice.

See [report](../reports/2026-11-15-staging-auth-deploy.md) and [deployment guide](../SANDBOX_DEPLOYMENT.md). No external journal publishing was performed.

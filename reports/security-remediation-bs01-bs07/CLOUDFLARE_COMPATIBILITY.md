# CLOUDFLARE ARCHITECTURE COMPATIBILITY — BS-01 TO BS-07

| Thành phần kiến trúc | Trạng thái bảo toàn | Bằng chứng |
| --- | :---: | --- |
| **Cloudflare Workers Runtime (`workerd`)** | **PRESERVED** | `verify-local-workerd-runtime.mjs` PASS; bundle `838,403 B / gzip 115,271 B` (`PASS`, `< 3,000,000 B`); `wrangler deploy --dry-run` `818.34 KiB / gzip 112.53 KiB` (`PASS`). |
| **Cloudflare D1 Canonical Schema & Contracts (`v2.1.0`)** | **PRESERVED** | `0` thay đổi DDL `schema.sqlite.sql`, `0` thay đổi `openapi.json` (`39` ops, `51` schemas); `verify-normative-sources.mjs` PASS. |
| **Cloudflare R2 Bindings** | **HARDENED & PRESERVED** | Tách biệt hoàn toàn `MEDIA_BUCKET`, `OPS_INBOX_BUCKET`, `RECOVERY_BUCKET`. |
| **Cloudflare Access / JWKS (`RS256`)** | **HARDENED & PRESERVED** | Giữ nguyên `RS256`, `iss`, `aud`, `exp`/`nbf`, `allowlist`, `JWKS_MAX_REFRESH_PER_MIN = 2`; chống `kid`-miss exhaustion và concurrent thundering herd. |
| **Background Jobs (`T1–T4`) & `HIGH-3`** | **PRESERVED** | `check-high3-provenance.mjs` PASS (`43/43` files); `T3` bổ sung cleanup bounded cho `rate_limit_windows` và `sessions`. |

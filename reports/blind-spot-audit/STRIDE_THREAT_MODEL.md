# STRIDE THREAT MODEL — KGX (Cloudflare Workers + D1 + R2 + Access/JWKS)

## 1. Protected Assets, Entry Points & Privileged Operations
- **Protected Assets:**
  - `A1`: Dữ liệu Lead PII (`leads`: `name`, `phone_normalized`, `email`, `region`, `message`, `admin_note`).
  - `A2`: Phiên quản trị & danh tính Admin (`sessions.token_hash`, `sessions.csrf_hash`, `admin_users`, `SERVICE_TOKENS_JSON`).
  - `A3`: Nội dung công trình & trang chủ (`projects`, `homepage_sections`, `media_assets`, `MEDIA_BUCKET`).
  - `A4`: Nhật ký kiểm toán & bằng chứng (`audit_entries`, `command_receipts`, `recovery/backup-*.json`).
  - `A5`: Ngân sách & hạn mức Cloudflare Free Tier (`D1 50,000 rows/day`, `5 Cron Triggers`, `1 WAF rule`, `10ms CPU`).
- **Entry Points:** 5 SSR routes (`/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug`), SEO (`/robots.txt`, `/sitemap.xml`), Admin UI (`/admin`, `/admin/login`), 39 OpenAPI operations (`/api/v1/*`, `/media/:id/:profile`), 4 Cron Triggers (`T1–T4`).
- **Privileged Operations:** `login`/`logout`, `create/update/publish/unpublishProject`, `upload/validate/confirmImport`, `upload/retryMedia`, `list/get/setLeadStatus`, `T2` Ed25519 Lead Deletion, `T4` Backup/Restore.

---

## 2. STRIDE Matrix Theo 8 Trust Boundaries

| Boundary | Threat (STRIDE) | Điều kiện xảy ra | Tác động | Security Control Hiện Hữu | Cách Xác Minh An Toàn |
| --- | --- | --- | --- | --- | --- |
| **1. Browser → Cloudflare Edge** | **S** (Spoofing IP/Origin) | Client gửi header `CF-Connecting-IP` / `X-Forwarded-For` giả | Bypass rate limit `P12` | Cloudflare Proxy ghi đè `CF-Connecting-IP`; `Origin` check trên writes | Kiểm thử trực tiếp trên Staging endpoint thật (`REQUIRES CLOUDFLARE STAGING`) |
| **1. Browser → Cloudflare Edge** | **D** (DoS D1 quota) | Bot gửi 25k `GET /` từ nhiều IP dưới ngưỡng `10/10s` | Cạn `50,000 rows/day` D1 Free tier (`BS-02`) | `CONTENT_WINDOWS` (`rate-limit.ts`), dự kiến WAF `M1` (`CR-01`) | Đo D1 rows written + WAF `M1` trong `DEL-00` Staging Spike |
| **2. Edge → Worker** | **T** (Tampering / XSS / Injection) | Payload JSON/CSV/HTML chứa `<script>`, `=CMD\|`, prototype keys | Stored XSS, CSV formula injection | `esc()`, `safeHref()`, `FORMULA_PREFIX`, `additionalProperties:false`, nonce CSP | `security-gap-closure.test.ts` + Chromium E2E (`VERIFIED`) |
| **2. Edge → Worker** | **I** (Info Disclosure / Cache) | Edge cache nhầm response `/admin` hoặc `/api/v1/admin/*` | Lộ dữ liệu Admin/Lead PII | `Cache-Control: no-store` trên mọi response (`app.ts:75`) | Kiểm tra response headers + Edge cache rules trên Staging |
| **3. Cloudflare Access → Worker** | **S** (Spoofing JWT / `alg:none`) | Attacker gửi JWT giả, hết hạn, sai `aud`/`iss`, hoặc `sub` ngoài allowlist | Chiếm quyền `HUMAN_ADMIN` / `SERVICE_TOKEN` | `access-jwks.ts` (RS256 only, `iss`/`aud`/`exp`/`nbf`, allowlist, 64KiB/8-key cap) | `auth-integration.test.ts` (`VERIFIED`); MFA/Access thật `REQUIRES CLOUDFLARE STAGING` |
| **3. Cloudflare Access → Worker** | **D** (JWKS Refresh Exhaustion) | Attacker gửi 2 JWT/phút với `kid` lạ + `sub` đoán được | Chặn refresh JWKS 60s khi Access xoay khóa (`BS-01`) | `JWKS_MAX_REFRESH_PER_MIN = 2`, timeout `2s` | Bổ sung unit test negative `kid`-miss exhaustion (`NOT TESTED`) |
| **4. Worker → D1** | **T / R** (Race / Tampering / Repudiation) | 2 request đồng thời cùng `Idempotency-Key` hoặc `expectedRevision` cũ | Trùng bản ghi, ghi đè dữ liệu, thiếu audit | `runAtomic` + `transaction_assertions` + `audit_entries` append-only | `security-gap-closure.test.ts` + `d1` concurrency tests (`VERIFIED`) |
| **4. Worker → D1** | **D** (Unbounded Table Growth) | `rate_limit_windows` & `sessions` không bao giờ bị `T3` xóa (`BS-03`) | Phình DB D1 theo thời gian | Chưa có cleanup cho 2 bảng này | Kiểm tra `cron-tasks.ts` (`VERIFIED GAP`) |
| **5. Worker → R2** | **I** (Bucket Mixing / Exposure) | Thiếu `RECOVERY_BUCKET` khiến `T4` ghi backup vào `MEDIA_BUCKET` (`BS-05`) | Lộ backup metadata cùng bucket media | `MEDIA_BUCKET` private; route `/media/:id/:profile` chỉ query `media_variants` | Tách `RECOVERY_BUCKET` trong Staging config (`REQUIRES CLOUDFLARE STAGING`) |
| **5. Worker → R2** | **T** (Polyglot / SSRF Image Fetch) | Upload SVG giả PNG hoặc URL nội bộ (`169.254.169.254`, `0x7f000001`) | Stored XSS từ media hoặc SSRF | `inspectStaticImage` (magic bytes), `assertSafeRemoteUrl` (`<= 3` hops, no redirect leak) | `security-gap-closure.test.ts` (`VERIFIED`) |
| **6. Worker → Background Jobs** | **E / T** (Poison `last_error` / Tampered CLI cmd) | Job lỗi ghi PII vào `last_error`, hoặc file giả trong `OPS_INBOX_BUCKET` | Lộ PII qua log/admin hoặc xóa nhầm Lead | `HIGH-3` AST provenance (`43/43`), Ed25519 + SHA-256 confirm code + nonce (`T2`) | `check-high3-provenance.mjs` + `ops-inbox-deletion` tests (`VERIFIED`) |
| **7. Admin/API → Service Tokens** | **E** (Privilege Escalation / Mixed Auth) | `SERVICE_TOKEN` gọi `/api/v1/admin/projects`, `/leads`, `uploadImport`, hoặc trộn cookie `kgx_sid` | Vượt phạm vi 8 import ops | `contractGuard` role allowlist + `createPrincipalResolver` anti-mixed-session + `assertBatchAccess` | `security-gap-closure.test.ts` & `auth-integration.test.ts` (`VERIFIED`) |
| **8. CI/CD → Cloudflare Deployment** | **T / E** (Supply Chain / Unaudited Deploy) | Thiếu `.github/` CI workflow (`BS-06`); `devDependencies` có High CVE | Deploy code chưa qua gate hoặc lộ secret | `wrangler.staging.example.toml` placeholder only; local `npm run verify` | Thiết lập CI/CD pipeline + Cloudflare RBAC (`REQUIRES CLOUDFLARE STAGING`) |

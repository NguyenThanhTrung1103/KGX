# SECURITY BLIND-SPOTS AUDIT — KGX (`fix/uat-security-hardening` @ `7f079e2` / code `f042c18`)

- **Phương pháp & Công cụ kiểm chứng:**
  - `ak` CLI: `ak 3.1.0-beta.7`, skills đã cài: `ak-security`, `ak-security-scan`, `ak-scenario` (`C:\Users\nguyen.thanh-trung9\.gemini\config\skills\`), và `D:\VibeCode\Clone\Sec\bk-redteam-kit-v1.0.1.tar.gz`.
  - Tài liệu `https://modernengineer.dev/vi/library/ak-security`: MCP `modernEngineer` (`content_get`) **không khả dụng** trong môi trường hiện tại (chỉ có `aruba-central-netops`, `aws-mcp`, `cookbook`); đã áp dụng trực tiếp `ak-security/SKILL.md` (STRIDE + OWASP + 4 Red-Team Personas) và `ak-scenario/SKILL.md` (12 dimensions).
- **Chế độ thực thi:** `READ-ONLY FIRST – NO AUTO FIX` (không sửa source, không deploy Staging/Production).

---

## Tổng hợp các Security Blind Spots (Chưa từng kiểm thử hoặc kiểm chứng chưa đủ)

### BS-01: Unauthenticated JWKS Refresh Budget Exhaustion (`Admin Lockout DoS`)
- **Finding ID:** `BS-01`
- **Severity & Confidence:** `High` · `High` (xác nhận qua đọc trực tiếp source)
- **Asset / Trust Boundary:** `Edge → Worker` (`packages/core-ts/src/application/access-jwks.ts:42,102-104,179-185`)
- **Root Cause:** `JWKS_MAX_REFRESH_PER_MIN = 2` dùng chung toàn cục trong bộ nhớ Worker. Khi có request mang `Cf-Access-Jwt-Assertion` có `iss`/`aud`/`sub` khớp allowlist (ví dụ email admin dễ đoán) nhưng `kid` giả mạo chưa từng tồn tại, `verify()` gọi `loadKeys(true)` **trước** khi xác thực chữ ký RSA, tiêu tốn 2 lượt refresh/phút. Nếu Cloudflare Access xoay khóa (`kid` mới) trong phút đó, mọi request admin hợp lệ sẽ bị từ chối `401` tối đa 60 giây.
- **Bằng chứng & Reproduction Status:** Quan sát trực tiếp tại `access-jwks.ts:102-105` & `180-184`; chưa có test mô phỏng key rotation dưới tải `kid` giả.
- **Existing Security Control:** `sub` phải nằm trong `ADMIN_SUBJECT_ALLOWLIST` hoặc `SERVICE_TOKEN` `clientId`; `JWKS_TTL_MS = 5m`.
- **Test Coverage Gap:** `PARTIALLY VERIFIED` — mới test 64KiB/8-key cap (`P11`) và `alg:none`/wrong `iss`/`aud`, chưa test `kid`-miss refresh exhaustion.
- **Proposed Remediation:** Rate-limit `loadKeys(true)` theo cặp `(kid, minute)` hoặc chỉ refresh khi `kid` chưa bị cache negative-lookup trong 30s gần nhất.
- **Cloudflare Architecture Impact:** `0` thay đổi kiến trúc Workers/Access; chỉ tinh chỉnh `access-jwks.ts`.

---

### BS-02: D1 Public GET Rate-Limit Write Amplification (`50,000 rows/day` Quota Exhaustion DoS)
- **Finding ID:** `BS-02`
- **Severity & Confidence:** `High` · `High`
- **Asset / Trust Boundary:** `Worker → D1` (`packages/core-ts/src/application/rate-limit.ts:27-30,72-88`)
- **Root Cause:** Mọi `GET` công khai (`/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug`, `/api/v1/public/*`, `/sitemap.xml`) đều ghi **2 dòng** vào `rate_limit_windows` (`pub_10s` + `pub_1m`). Trên D1 Free tier (`L2 = 50,000 rows/day`), chỉ `25,000` lượt truy cập không cache/ngày (hoặc bot từ nhiều IP dưới ngưỡng `10 req/10s`) sẽ cạn hạn mức ghi D1 cả ngày, làm gián đoạn `POST /api/v1/public/leads` và Admin writes.
- **Bằng chứng & Reproduction Status:** Xác nhận trực tiếp tại `rate-limit.ts:38-50,79-82` và `app.ts:75` (`Cache-Control: no-store` chặn luôn Edge caching cho SSR public).
- **Existing Security Control:** `CONTENT_WINDOWS` (`10/10s`, `60/1m`) và thiết kế WAF `M1` trên Edge (`CR-01`, nhưng chưa deploy).
- **Test Coverage Gap:** `REQUIRES CLOUDFLARE STAGING` — `p12-429` mới test burst 1 IP trên UAT, chưa đo D1 rows written thực tế với WAF `M1` trên Cloudflare thật (`DEL-00`).
- **Proposed Remediation:** Khi deploy Cloudflare Staging (`DEL-00`), kích hoạt WAF `M1` cho public read routes và cân nhắc chỉ dùng D1 exact limiter cho `R2_LEAD_WRITE` (`POST /api/v1/public/leads`) và `POST /api/v1/auth/login`, không ghi D1 trên mỗi public `GET` (hoặc bật Edge cache hợp lý cho SSR public không chứa PII).
- **Cloudflare Architecture Impact:** Phù hợp hoàn toàn định hướng `CR-01` (`R1_PUBLIC_READ` dùng Edge `M1`, `R2_LEAD_WRITE` dùng D1 exact).

---

### BS-03: `rate_limit_windows` & `sessions` Không Có Retention Cleanup Trong `T3`
- **Finding ID:** `BS-03`
- **Severity & Confidence:** `Medium` · `High`
- **Asset / Trust Boundary:** `Worker → D1` (`packages/core-ts/src/application/cron-tasks.ts:322-396`)
- **Root Cause:** Quét toàn bộ `packages/core-ts/src/` không có lệnh `DELETE FROM rate_limit_windows` hay `DELETE FROM sessions`. Hai bảng này tăng trưởng vô hạn theo thời gian (đặc biệt `rate_limit_windows` tạo dòng mới mỗi 10s/1m cho mỗi IP hash).
- **Bằng chứng & Reproduction Status:** `Select-String` `DELETE FROM rate_limit_windows|DELETE FROM sessions` trả về `0` kết quả.
- **Existing Security Control:** `T3` (`runT3RetentionGc`) dọn `command_receipts`, `audit_entries`, `background_jobs`, `gc_candidates`.
- **Test Coverage Gap:** `NOT TESTED` — suite `T3` chưa kiểm tra việc dọn `rate_limit_windows WHERE expires_at <= ?` và `sessions WHERE absolute_expires_at <= ? OR revoked_at <= ?`.
- **Proposed Remediation:** Bổ sung dọn `rate_limit_windows` hết hạn và `sessions` hết hạn/đã thu hồi > 30 ngày vào `runT3RetentionGc` (sau khi Owner duyệt).
- **Cloudflare Architecture Impact:** Giảm dung lượng D1 và tuân thủ tối thiểu hóa dữ liệu.

---

### BS-04: `X-Forwarded-For` Fallback Khi Thiếu `CF-Connecting-IP` Trong `rate-limit.ts`
- **Finding ID:** `BS-04`
- **Severity & Confidence:** `Medium` · `High`
- **Asset / Trust Boundary:** `Browser → Cloudflare Edge → Worker` (`packages/core-ts/src/application/rate-limit.ts:65-68`)
- **Root Cause:** Khi thiếu `CF-Connecting-IP`, code fallback sang `X-Forwarded-For?.split(',')[0]`, vốn là header client có thể giả mạo để xoay vòng IP bucket vô hạn nếu Worker từng bị gọi qua route không qua Cloudflare Proxy (hoặc trong cấu hình custom route lỗi).
- **Bằng chứng & Reproduction Status:** Quan sát tại `rate-limit.ts:65-68`; `wrangler.staging.example.toml` đã tắt `workers_dev = false`.
- **Existing Security Control:** `workers_dev = false` và Cloudflare Proxy luôn ghi đè `CF-Connecting-IP` ở Edge.
- **Test Coverage Gap:** `REQUIRES CLOUDFLARE STAGING` — cần xác minh trên Staging rằng request trực tiếp kèm header `CF-Connecting-IP` / `X-Forwarded-For` giả bị Edge ghi đè.
- **Proposed Remediation:** Chỉ dùng `CF-Connecting-IP` ở môi trường Cloudflare Production/Staging (không fallback `X-Forwarded-For` khi deploy Cloud).
- **Cloudflare Architecture Impact:** Tăng độ chặt trust boundary Edge → Worker.

---

### BS-05: `RECOVERY_BUCKET` Fallback Sang `MEDIA_BUCKET` & Thiếu Bindings Trong `wrangler.staging.example.toml`
- **Finding ID:** `BS-05`
- **Severity & Confidence:** `Medium` · `High`
- **Asset / Trust Boundary:** `Worker → R2` (`packages/web/src/worker.ts:347-364`, `wrangler.staging.example.toml:22-34`)
- **Root Cause:** `worker.ts:360` cho phép `T4` backup fallback `env.RECOVERY_BUCKET ?? env.MEDIA_BUCKET` khi thiếu `RECOVERY_BUCKET`, làm trộn dữ liệu backup (`recovery/backup-*.json` chứa lead IDs/project slugs) vào bucket media. Đồng thời `wrangler.staging.example.toml` thiếu `OPS_INBOX_BUCKET`, `RECOVERY_BUCKET`, `OWNER_ED25519_PUBLIC_KEY` (khiến `T2` im lặng không chạy).
- **Bằng chứng & Reproduction Status:** Đọc trực tiếp `worker.ts:347-364` và `wrangler.staging.example.toml:1-34`.
- **Existing Security Control:** `MEDIA_BUCKET` không lộ trực tiếp qua R2 public URL; `/media/:id/:profile` chỉ đọc `media_variants` qua `mediaId` + `profile`.
- **Test Coverage Gap:** `NOT TESTED` — chưa có test kiểm tra tính đầy đủ của bindings trong `wrangler.staging.example.toml`.
- **Proposed Remediation:** Tách riêng `RECOVERY_BUCKET` và `OPS_INBOX_BUCKET` bắt buộc trong cấu hình Staging thật; bỏ fallback sang `MEDIA_BUCKET` ở môi trường Cloud.
- **Cloudflare Architecture Impact:** Đúng chuẩn tách bucket `NFR-05`.

---

### BS-06: Thiếu CI/CD Security Pipeline (`.github/` Không Tồn Tại)
- **Finding ID:** `BS-06`
- **Severity & Confidence:** `Medium` · `High`
- **Asset / Trust Boundary:** `CI/CD → Cloudflare deployment`
- **Root Cause:** Repo chưa có `.github/workflows/*` — mọi kiểm tra (`npm run verify`, `check:ast`, `check-high3-provenance`, `g8s`, `npm audit`, secret scan) hiện chỉ chạy thủ công ở local.
- **Bằng chứng & Reproduction Status:** Xác nhận `.github` không tồn tại.
- **Existing Security Control:** Các script `npm run verify`, `check:bundle`, `check:release`, `check-high3-provenance` đã có sẵn.
- **Test Coverage Gap:** `NOT TESTED` (chưa tự động hóa trên CI).
- **Proposed Remediation:** Thiết lập workflow CI chạy `npm run verify`, `check-high3-provenance`, `check:bundle`, `check:release`, `npm audit --omit=dev` và secret scan trên mỗi PR.
- **Cloudflare Architecture Impact:** Bảo vệ chuỗi cung ứng trước khi deploy Cloudflare.

---

### BS-07: Các Edge Case Input / Concurrency / Auth Chưa Có Negative Test Tự Động
- **Finding ID:** `BS-07`
- **Severity & Confidence:** `Low–Medium` · `High`
- **Asset / Trust Boundary:** `API Handlers & Import/Media Services`
- **Chi tiết các lỗ hổng kiểm thử:**
  1. `import-service.ts`: Chưa test race condition `validateImport` vs `confirmImport` đồng thời trên cùng `batchId`, và chưa test `confirmImport` sau khi quá hạn `PREVIEW_TTL_MS` (24h).
  2. `media-service.ts:217`: `updateMetadata` cập nhật `default_alt` nhưng không ghi `audit_entries` (cần đối chiếu `DOD-L3-07`).
  3. `public-pages.ts:15-16`: `SSR_CSP` thiếu `object-src 'none'; base-uri 'self'`.
  4. `auth-service.ts`: Chưa có negative test cho `X-HTTP-Method-Override` hoặc `Content-Type: application/json; charset=utf-16` trên `submitLead` / `login`.
- **Test Coverage Gap:** `NOT TESTED` / `PARTIALLY VERIFIED`.
- **Proposed Remediation:** Bổ sung test case cho các biên trên trước khi chốt `DEL-05`.

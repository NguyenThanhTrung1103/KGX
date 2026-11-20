# KGX — Logic Thiết kế Docker `workerd` Security & Pentest Lab (Local Offline)

> **[NON-NORMATIVE / SECURITY TEST BLUEPRINT]**
> - **Mục đích:** Tài liệu đặc tả logic dựng môi trường Docker cô lập chạy `workerd` (Miniflare) để quét lỗi bảo mật (SAST/SCA/DAST/Negative Pentest) **trước khi deploy lên Cloudflare**, tránh pentest/fuzzing vào URL public trên Cloudflare.
> - **Tham chiếu chuẩn tắc:** [SDD.md v1.4](./SDD.md) · [DDD.md v1.2](./DDD.md) · [TDD.md v2.4](./TDD.md) · [DEFINITION_OF_DONE.md v1.0.4](./DEFINITION_OF_DONE.md) · [openapi.json v2.1.0](./contracts/openapi.json) · [schema.sqlite.sql v2.1.0](./contracts/schema.sqlite.sql)
> - **Ranh giới hiệu lực:** Tài liệu này **không** sửa đổi baseline thiết kế đã khóa (`OD-01=C`, `OD-02=B`, `OD-03=B`, Path 1 CLI Ed25519, `Production = NO-GO`), và **không** thay thế các cổng kiểm chứng trên Cloudflare Staging thật (`DOD-L4-01`, `DOD-L4-02`, `DEL-00`).

---

## 1. Nguyên tắc An toàn & Lý do dùng `workerd` trong Docker

1. **Không fuzz/pentest lên URL public Cloudflare:** Tránh vi phạm chính sách sử dụng hạ tầng dùng chung, tránh cháy quota `$0/tháng` (`TD-05`) và tránh kích hoạt chặn tự động của WAF.
2. **Dùng đúng V8 isolate runtime của Cloudflare (`workerd`):** Thay vì chạy Node.js thuần, container ứng dụng chạy `wrangler dev --local` (`workerd`), giúp tái lập sát thực tế:
   - `fetch` / `Request` / `Response` / `ReadableStream` & `WebCrypto` (Ed25519, HMAC-SHA256, RS256 JWKS).
   - `D1` SQLite thật (hỗ trợ `db.batch()`, `transaction_assertions`, `FOREIGN KEY`, triggers).
   - `R2` local bucket (`media`, `recovery`, `ops-inbox`) và `Cron Triggers` (`T1–T4` gọi qua `/__scheduled`).
3. **Cô lập mạng hoàn toàn (`internal: true`):** Toàn bộ Docker network kiểm thử tắt internet egress; mọi kết nối ra ngoài (JWKS, Resend, Images, SSRF target) đều đi tới container giả lập nội bộ.
4. **Không bật code bypass auth trong app:** App vẫn chạy **100% logic verify JWT/JWKS/issuer/audience/expiry/`CF-Access-Client-Id` thật**; chỉ trỏ biến môi trường `ACCESS_JWKS_URL` về `mock-access-jwks` trong lúc chạy Docker test.

---

## 2. Kiến trúc Docker Compose Cô lập (`5` Services)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    Docker Isolated Network (internal: true)             │
│                                                                         │
│  ┌────────────────────┐      HTTP / REST       ┌─────────────────────┐  │
│  │  security-runner   │ ─────────────────────► │     kgx-workerd     │  │
│  │ (SAST/ZAP/Nuclei/  │                        │ (wrangler dev local │  │
│  │  Negative TS Suite)│ ◄───────────────────── │  D1 SQLite + R2 +   │  │
│  └────────────────────┘   Logs / PII-Canary    │  Cron /__scheduled) │  │
│                                                └────┬─────┬─────┬────┘  │
│                                                     │     │     │       │
│            ┌────────────────────────────────────────┘     │     └───────┼───┐
│            ▼                                              ▼             ▼   │
│  ┌───────────────────┐                          ┌──────────────┐  ┌─────────┴────────┐
│  │ mock-access-jwks  │                          │ mock-resend- │  │ mock-ssrf-target │
│  │ (RS256 JWKS +     │                          │   images     │  │ (169.254.169.254 │
│  │  JWT + ServiceTok)│                          │ (408/409/429 │  │  302->127.0.0.1) │
│  └───────────────────┘                          │  500/timeout)│  └──────────────────┘
│                                                 └──────────────┘        │
└─────────────────────────────────────────────────────────────────────────┘
```

### Vai trò từng container
1. **`kgx-workerd`:**
   - Mount bản build `packages/web` + `packages/core-ts`.
   - Khởi tạo D1 local từ `docs/contracts/schema.sqlite.sql` + migrations được phép test (áp dụng `M-2.0.0-to-2.1.0-business-mvp.sql` và bản test copy của `M-next-readiness-001..003`).
   - Xuất structured logs dạng JSON stdout để `security-runner` quét PII-canary (`NFR-06`).
2. **`mock-access-jwks`:**
   - Sinh cặp khóa `RS256` ephemeral khi khởi động, phục vụ `/.well-known/jwks.json`.
   - Cung cấp endpoint nội bộ để test-runner xin JWT hợp lệ, JWT hết hạn, JWT sai `aud`/`iss`, JWT sai chữ ký, hoặc cặp `Service Token` (`CF-Access-Client-Id` / `CF-Access-Client-Secret` + `service_token_id` claim).
3. **`mock-resend-images` (Fault-Injection Server):**
   - Giả lập API Resend và Image pipeline theo header/kịch bản điều khiển từ `security-runner`:
     - Trả `200 OK` (gửi thành công).
     - Trả `400`/`401`/`403`/`404`/`422` (5 mã reject allowlisted của `ISSUE-02 v2`).
     - Trả `408`, `409`, `429`, `500`, treo vượt timeout hoặc ngắt kết nối giữa chừng (để ép kiểm thử `HIGH-3` & `EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW`).
4. **`mock-ssrf-target`:**
   - Giả lập endpoint nội bộ bẫy SSRF cho chức năng CSV remote image URL: trả HTTP `302` trỏ về `http://127.0.0.1/`, `http://169.254.169.254/latest/meta-data/`, IPv4-mapped IPv6 `::ffff:127.0.0.1`, hoặc trả file > `20.000.000` bytes / ảnh động / SVG XSS.
5. **`security-runner`:**
   - Chạy lần lượt **Lớp 1 (Static/Supply Chain)** → **Lớp 2 (Dynamic Pentest & Negative Suite)** → thu thập báo cáo + PII-canary scan → trả exit code `0` nếu đạt `100%`.

---

## 3. Logic Kiểm thử Tuần tự 3 Bước

### Bước 1 — Static, Supply Chain & Code Gate (Chạy trước khi bật `workerd`)
| Hạng mục | Công cụ / Logic kiểm tra | Điều kiện PASS |
| :--- | :--- | :--- |
| **Type & Boundary (`NFR-08`)** | `tsc --noEmit` + AST import-graph checker | `0` lỗi type; không module nào import chéo adapter hạ tầng của module khác. |
| **Secret & Supply Chain** | `gitleaks detect` + `npm audit --audit-level=high` + lockfile check | `0` secrets lộ trong repo/bundle; không có lỗ hổng `HIGH`/`CRITICAL` chưa xử lý. |
| **SAST OWASP** | `semgrep` (rules: SQLi, XSS, SSRF, prototype pollution, unsafe regex) | `0` chuỗi nối SQL thô (bắt buộc prepared bindings); `0` HTML unescaped / script embed. |
| **`HIGH-3` Static Provenance** | AST/grep toàn bộ điểm ghi `background_jobs.last_error` trong `packages/core-ts` | Chỉ hàm phân loại lỗi provider chuẩn hóa mới được ghi `PROVIDER_REJECTED_*`; mọi lỗi `408/409/429/5xx/timeout` phải map sang `EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW`. |
| **Route Inventory (`v2.1.0`)** | Quét router `packages/web` so với `docs/contracts/openapi.json` | Đúng `39` API operations + `5` public SSR routes; **0** route `/dich-vu/:slug`, **0** endpoint Khái toán (`OD-01=C`), **0** HTTP `DELETE` lead (Path 1). |

---

### Bước 2 — Dynamic Security & Negative Pentest Suite trên `kgx-workerd`

Toàn bộ các ca tấn công dưới đây chạy tự động vào `http://kgx-workerd:8787`:

#### Nhóm A: Injection & Safe Output (`ASVS V5` · `DOD-L3-01`)
1. **SQLi:** Gửi payload `' OR 1=1 --`, `"; DROP TABLE projects;--` vào query `q`, `slug`, `cursor`, `category`, `service`, `LeadSubmit`, `adminNote` → phải bị bind an toàn hoặc trả `400`/`422`, không lỗi SQL `500`.
2. **XSS & Rich-Text Allowlist:** Chèn `<script>`, `onerror=`, `javascript:` vào `body_document`, `LeadSubmit.message`, `adminNote` → reject `422` hoặc render HTML escaped 100%.
3. **CSV Formula Injection (`OD-02=B`):** Upload CSV chứa `=CMD|'/C calc'!A0`, `+1+1`, `@SUM(...)` → lưu raw an toàn, không thực thi công thức, khi export/hiển thị phải neutralize.

#### Nhóm B: Access Control, Anti-IDOR & Service Token (`ASVS V4` · `DOD-L2-08`)
1. **Draft & Media Leakage (`DV-01`, `DV-07`):**
   - Truy cập `/du-an/<draft-slug>`, `/api/v1/public/projects/<draft-slug>`, `/api/v1/public/media/<draft-only-id>/...` → bắt buộc trả `404` `NOT_FOUND` giống hệt ID không tồn tại.
   - Truy cập trực tiếp key ảnh gốc (original) qua public route → bị từ chối `404`/`403`.
2. **Service Token Principal Isolation (`OD-02=B`, `DV-26`):**
   - Dùng `serviceToken` gọi `uploadImport`, `listLeads`, `createProject`, `publishProject`, `updateHomepageSection` → bắt buộc **`403 ACCESS_FORBIDDEN`**.
   - Dùng `serviceToken` A đọc/validate/confirm/replay `Idempotency-Key` của batch thuộc `serviceToken` B → bắt buộc **`403` / không replay receipt của token khác**.
   - Gửi đồng thời cookie `kgx_sid` + header `CF-Access-Client-Id`/`Secret` (mixed session) → bắt buộc **`403`**.

#### Nhóm C: Auth, Session `kgx_sid`, CSRF & Origin (`ASVS V2–V3` · `DOD-L3-03`)
1. **Access JWT Validation:** Gửi JWT hết hạn, sai chữ ký, sai `aud`/`iss`, `subject` không nằm trong allowlist → **`401`/`403` fail-closed**.
2. **Cookie & CSRF:**
   - Kiểm tra `Set-Cookie` bắt buộc tên `kgx_sid` có `HttpOnly; Secure; SameSite=Lax`; kiểm tra DB `sessions` chỉ lưu `SHA-256` hash của token.
   - Gửi `POST`/`PUT`/`PATCH`/`DELETE` dùng cookie nhưng thiếu `X-CSRF-Token`, sai `X-CSRF-Token`, hoặc `Origin: https://evil.example` → **`403 CSRF_INVALID / ORIGIN_FORBIDDEN`**.
   - Sau `logout`, dùng lại cookie `kgx_sid` cũ → **`401`**.

#### Nhóm D: Streaming Multipart `20MB` & SSRF (`ASVS V12` · `DOD-L3-04`, `DOD-L3-05`)
1. **Multipart & Media Bomb:**
   - Stream file `20.000.001` bytes → ngắt stream ngay, trả **`413 PAYLOAD_TOO_LARGE`** mà không làm tràn RAM worker.
   - Gửi file `.exe`/HTML/SVG giả mạo đuôi `.jpg` (magic-byte mismatch), hoặc ảnh động / > `40MP` / trục > `16.384px` → **`415`** / **`413`**.
2. **SSRF CSV Remote Image:**
   - Gửi URL `http://...`, `https://127.0.0.1/...`, `https://169.254.169.254/...`, `https://[::ffff:127.0.0.1]/...`, hoặc URL từ `mock-ssrf-target` trả `302 -> http://127.0.0.1/` → phải chặn tại hop đầu/redirect hop với `REMOTE_SOURCE_FORBIDDEN`.

#### Nhóm E: Idempotency, `HIGH-3`, `ISSUE-02/03` & Honeypot (`DOD-L2-06`, `DOD-L3-08`)
1. **Idempotency Conflict:** Gửi cùng `Idempotency-Key` với payload khác → **`409 IDEMPOTENCY_PAYLOAD_CONFLICT`**.
2. **Honeypot (`D-11`):** Gửi `submitLead` có trường `website` không rỗng → `201`, job ở `FAILED` (`last_error = NOTIFICATION_SUPPRESSED`), `0` request tới `mock-resend-images`, `retryNotification` trả `409`.
3. **Fault Injection `HIGH-3` & `ISSUE-02`:**
   - Cấu hình `mock-resend-images` trả `408`, `409`, `429`, `500`, timeout → kích hoạt Cron `T1` (`/__scheduled`) → kiểm tra `background_jobs.last_error === 'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW'`, retry không tự cấp key mới làm gửi đúp email.
4. **CLI Ed25519 `ops-inbox` (`E.12`):**
   - Đặt payload xóa Lead sai chữ ký Ed25519, quá hạn > `15` phút, hoặc replay `nonce` cũ vào `R2` `ops-inbox` → kích hoạt Cron `T2` → phải reject và ghi nhận từ chối an toàn.

#### Nhóm F: Automated DAST Fuzzing & PII-Canary (`NFR-06`, `DOD-L3-07`, `DOD-L5-03`)
1. **OWASP ZAP / Nuclei Baseline Scan:** Quét toàn bộ endpoints public trong `kgx-workerd` bằng bộ rules non-destructive/active nhẹ (header security `X-Content-Type-Options`, `X-Frame-Options`, `Cache-Control: no-store`, cookie flags, path traversal, method tampering).
2. **PII-Canary Scan (Bắt buộc sau toàn bộ suite):**
   - Dùng dữ liệu canary độc nhất khi test Lead (`CANARY_NAME_9981`, `CANARY_PHONE_+84987654321`, `CANARY_NOTE_SECRET_772`).
   - Quét toàn bộ **stdout logs của `kgx-workerd`**, bảng **`audit_entries.safe_change_summary`**, payload **email gửi tới `mock-resend-images`**, và **HTTP error responses** → bắt buộc **`0` lần xuất hiện** các chuỗi canary PII/`adminNote`.

---

### Bước 3 — Ranh giới với Cloudflare Staging (`DOD-L4-01`, `DOD-L4-02`)

Docker `workerd` PASS **chỉ chứng minh** phần **Application & Local Isolated Security** (`Lớp 1 & Lớp 2`). Trước khi trình ký `Production GO`, **vẫn bắt buộc** xác minh có kiểm soát (không fuzz mù) trên Cloudflare Staging thật cho 5 hạng mục Docker không giả lập được:
1. **Cloudflare Access + IdP MFA thật & khóa bypass `workers.dev`** (`DOD-L2-08`, `DOD-L3-03`).
2. **WAF Rate Limiting `M1` / Workers Rate Limiting `M2` cho `/media/*`** (`DOD-L3-04`).
3. **Workers Free CPU `<= 10ms` & RAM `<= 128MB`** dưới tải thật (`DEL-00` `C-01`, `C-02`).
4. **R2 `recovery` Bucket Lock `45` ngày (Prod) & Cloudflare `Images` binding thật** (`DOD-L2-05`, `DOD-L4-02`).
5. **Resend live SPF/DKIM/DMARC & `4` Cron Triggers thật trong trần `5` trigger/account** (`C-09`, `DOD-L4-03`).

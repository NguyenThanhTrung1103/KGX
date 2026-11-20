# KGX Monograph & Atelier — Scope of Work (SoW Baseline)

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Phiên bản** | `1.0.2` (Post-Audit Owner Decisions & Contract Trap Hardening) |
| **Ngày cập nhật** | `2026-11-16` |
| **Trạng thái Scope** | **LOCKED_DESIGN_AND_MVP_SCOPE** (`BASELINE CONSISTENT` · **Production = `NO-GO`**) |
| **Chủ đầu tư / Owner** | Công ty Cổ phần Kiến trúc Không Gian Xanh (KGX) · `ProjectOwner` |
| **Hệ thống 5 Tài liệu Baseline** | [SDD.md v1.2](SDD.md) · [DDD.md v1.0](DDD.md) · [TDD.md v2.2 FINAL](TDD.md) · [SCOPE_OF_WORK.md v1.0.2](SCOPE_OF_WORK.md) · [DEFINITION_OF_DONE.md v1.0.2](DEFINITION_OF_DONE.md) |
| **Nguồn chuẩn bổ trợ** | [PRODUCT_BRIEF.md v1.0](PRODUCT_BRIEF.md) · [KGX-ARCHITECTURE.md](KGX-ARCHITECTURE.md) · [Atlas v3](diagrams/kgx-workers-d1-v3/index.html) · [DESIGN.md](../DESIGN.md) |
| **Contracts & ADRs** | [openapi.json](contracts/openapi.json) (**đúng `45` operations**, `v2.0.0`) · [schema.sqlite.sql](contracts/schema.sqlite.sql) (`21` tables) · [projects-import-v1.csv](contracts/projects-import-v1.csv) (`23` cột) · [ADR Stack](decisions/2026-11-15-workers-hono-d1-conditional.md) · [ADR TD-02–05](decisions/2026-11-15-tdd-auth-providers-slo.md) · [ADR P01–P12](decisions/2026-11-15-readiness-p01-p12-approved.md) |

> **Thứ tự ưu tiên chuẩn tắc ([TDD.md §0, dòng 32](TDD.md#L32)):**
> Quyết định mới nhất của `ProjectOwner` (ADRs ngày `2026-11-15`, các quyết định chốt ngày `2026-11-16`, `TD-02..05`, `P01..12`, `DESIGN.md` SSOT) → `PRODUCT_BRIEF v1.0` / `SDD v1.2` / `DDD v1.0` → `contracts v2.0.0` & `TDD v2.2 FINAL` → `SCOPE_OF_WORK.md` & `DEFINITION_OF_DONE.md`.
>
> **Nhãn phạm vi:** `LOCKED` (đã phê duyệt) · `CONDITIONAL` (đã chốt thiết kế nhưng phụ thuộc kết quả kiểm chứng thực tế trên gói `$0/tháng` & cloud bindings) · `OPEN` (chờ đầu vào/quyết định từ Owner) · `OUT-OF-SCOPE` (cấm tự phát triển trong MVP).

---

## 1. Mục tiêu và Kết quả cần bàn giao của MVP

Xây dựng hệ thống showroom số **KGX Monograph & Atelier** tuân thủ Design System v3.0 ([DESIGN.md](../DESIGN.md)), giúp khách hàng khám phá hồ sơ công trình, cảm nhận năng lực thiết kế–thi công–chế tác (từ 2011; TP.HCM, Bà Rịa – Vũng Tàu, Đà Nẵng; xưởng nội thất `2.500m²`) và gửi yêu cầu tư vấn có bối cảnh rõ ràng; đồng thời cho phép **một Solo Admin** tự vận hành CMS, Media, CSV import và Inbox liên hệ mà không cần quy trình sales/CRM nhiều cấp ([PRODUCT_BRIEF.md §1–§2](PRODUCT_BRIEF.md#L12-L25), [SDD.md §A.1](SDD.md#L44-L49)).

**Ranh giới hiện trạng:** `sandbox-lab/` (JS ESM) chỉ là lab kiểm chứng các cơ chế readiness/security bước đầu (mới phủ `21/45` OpenAPI routes và có một số điểm lệch schema chi tiết so với `openapi.json`), **không phải ứng dụng Production TypeScript hoàn chỉnh và tuyệt đối không được copy mù sang code production**. Trạng thái phát hành giữ nguyên **`Production = NO-GO`**.

---

## 2. Baseline và Tài liệu Tham chiếu

1. **Nghiệp vụ & Domain (`LOCKED`):** [PRODUCT_BRIEF.md v1.0](PRODUCT_BRIEF.md) (`BR-01..10`, `FR-01..13`, `NFR-01..10`), [SDD.md v1.2](SDD.md), [DDD.md v1.0](DDD.md) (`7` bounded contexts, `29` rules `DR-P01..DR-A01`, `22` scenarios `DV-01..22`).
2. **Thiết kế Kỹ thuật & Contracts (`LOCKED`):** [TDD.md v2.2 FINAL](TDD.md) (`BM-01..11`, `OWASP ASVS 5.0.0 L2`), [openapi.json](contracts/openapi.json) (`45` operations, `53` schemas, `additionalProperties: false`), [schema.sqlite.sql](contracts/schema.sqlite.sql) (`21` canonical tables), [projects-import-v1.csv](contracts/projects-import-v1.csv) (`23` cột).
3. **Quyết định Kiến trúc & Envelope (`LOCKED` / `CONDITIONAL`):** [ADR Stack](decisions/2026-11-15-workers-hono-d1-conditional.md), [ADR TD-02–05](decisions/2026-11-15-tdd-auth-providers-slo.md), [ADR P01–P12](decisions/2026-11-15-readiness-p01-p12-approved.md), [KGX-TDD-DECISION-PROPOSALS.md](../reports/KGX-TDD-DECISION-PROPOSALS.md), [KGX-RELEASE-TEST-READINESS-SPEC.md](../reports/KGX-RELEASE-TEST-READINESS-SPEC.md).
4. **Kiến trúc & Design System (`LOCKED`):** [KGX-ARCHITECTURE.md](KGX-ARCHITECTURE.md), [Atlas v3](diagrams/kgx-workers-d1-v3/index.html), [DESIGN.md](../DESIGN.md), [design-tokens.css](../kgx-app/shared/design-tokens.css).
5. **Bằng chứng Thực thi (`EVIDENCE`):** [KGX-READINESS-COMPLETION-REPORT.md](../reports/KGX-READINESS-COMPLETION-REPORT.md), [KGX-W3-W4-STAGING-REPORT.md](../reports/KGX-W3-W4-STAGING-REPORT.md), [KGX-W3-W4-SCENARIO-EDGE-CASES.md](../reports/KGX-W3-W4-SCENARIO-EDGE-CASES.md), [KGX-48-CASE-TEST-AUDIT.md](../reports/KGX-48-CASE-TEST-AUDIT.md), [KGX-RELEASE-TEST-ORACLE-MAPPING.csv](../reports/KGX-RELEASE-TEST-ORACLE-MAPPING.csv), [KGX-PERFORMANCE-VALIDATION.md](../reports/KGX-PERFORMANCE-VALIDATION.md), [KGX-GO-NOGO.md](../reports/KGX-GO-NOGO.md).

---

## 3. In-Scope (Phạm vi MVP được phê duyệt)

| Mã SoW | Nhóm chức năng | Phạm vi chi tiết đã phê duyệt | Nhãn | Nguồn chuẩn |
| :--- | :--- | :--- | :---: | :--- |
| `SOW-F01` | **Public Showroom, SSR & SEO Routes** | 2 public HTML surfaces (`GET /` và `GET /du-an/:slug`, SSR đọc được trước JS, `Cache-Control: no-store`), `GET /sitemap.xml` (chỉ bài `PUBLISHED`, `no-store`), `GET /robots.txt` (`Disallow: /admin`), và `/assets/*` có fingerprint (`immutable`): lọc công trình theo `5` mã danh mục chuẩn (`biet-thu`, `nha-pho`, `can-ho`, `penthouse`, `thuong-mai`), gallery WebP `srcset`/`sizes` (lazy-load dưới fold, **không** lazy-load ảnh Hero), comparator Before/After đủ cặp (chuột/cảm ứng/bàn phím), ẩn phần tùy chọn rỗng; bài `DRAFT`/không tồn tại trả chung `404`. | `LOCKED` | `BR-01`, `BR-03`, `FR-01..03`, `NFR-02`, `NFR-07`, `DR-P01..07` |
| `SOW-F02` | **CMS Solo Admin & Publishing** | Surface HTML `/admin` & `/admin/*` (Login Gate & Admin Workspace, `X-Robots-Tag: noindex`, `no-store`) cùng route preview bảo vệ `GET /admin/projects/{id}/preview` cho **tối đa 1 active Admin**: tạo/sửa bài dùng chung mẫu công trình & quảng cáo (`createProject` có `Idempotency-Key` qua `command_receipts`); `expectedRevision` chống ghi đè (`409 REVISION_CONFLICT`); sửa slug bài từng xuất bản bắt buộc `acknowledgeUrlChange=true` (`422 URL_CHANGE_ACK_REQUIRED`) kèm cảnh báo UI (không tạo bảng redirect); sửa trực tiếp bài `PUBLISHED` (đạt `PublicationPolicy`, không parallel draft revision); chỉnh sửa đúng `5` section cố định (`hero`, `services`, `about`, `factory`, `contact`) đồng bộ `homepage_*_refs`; chặn gỡ xuất bản bài đang được `hero` tham chiếu nếu chưa đổi ref (`409 HOMEPAGE_REFERENCE_CONFLICT`). Không có hard-delete Project. | `LOCKED` | `BR-02`, `BR-04`, `FR-04..05`, `DR-P01..08`, `DR-H01`, `TDD §C.2` |
| `SOW-F03` | **Media Management & Private Gateway** | Đầy đủ `6` operations Admin/Public Media (`uploadMedia`, `listMedia`, `getMedia`, `updateMediaMetadata`, `retryMedia`, `privateMediaVariant` `GET /api/v1/admin/media/{id}/{profile}` cho ảnh bài nháp, cộng `publicMediaMetadata` `/media/{id}` & `publicMediaVariant` `/media/{id}/{profile}`): upload 1 file tĩnh (`JPEG`/`PNG`/`static WebP`, `<= 20.000.000B`, envelope `<= 20.065.536B`, `<= 40MP`, axis `<= 16.384px`, chặn GIF/APNG/animated WebP `415` & quá pixel `413`); lưu nguồn riêng tư trên `R2` bằng UUID key; xử lý qua `Images` binding (auto-orient, strip EXIF/GPS, giữ PNG alpha, không upscale) sinh đủ 4 WebP `q80` (`w480..w2400`) trước `READY`; kiểm quyền public ref mỗi request (`no-store`), `SOURCE` luôn `404`; GC orphan grace `7` ngày tôn trọng refs/pins. | `LOCKED` (`CONDITIONAL` live R2/Images) | `FR-07`, `DR-M01..03`, `TD-03`, `TD-05`, `P05–P07` |
| `SOW-F04` | **CSV v1 Bulk Import (2-Step Async)** | Thực thi đầy đủ `8` operations OpenAPI Import (`importTemplate`, `listImports`, `uploadImport`, `getImport`, `getImportRows`, `validateImport`, `confirmImport`, `retryImportRows`) theo [projects-import-v1.csv](contracts/projects-import-v1.csv) (`23` cột, `template_version=1`, `<= 5MiB`, `1–500` dòng dữ liệu, `<= 196` gallery / `<= 200` placements): tách bước upload (`UPLOADED`) → validate job (`VALIDATED`/`INVALID`, preview hết hạn `24h` trả `409 IMPORT_PREVIEW_EXPIRED`) → confirm (`CONFIRMED`/`PROCESSING` với `IMPORT` `asset_work_pins`) → retry dòng lỗi (`FAILED`); chỉ tạo `DRAFT` mới (không overwrite, không auto-publish); tải URL ảnh HTTPS ngoài write transaction (timeout `20s`, `<= 3` redirects, chặn private/loopback/link-local/metadata IP & DNS rebinding). | `LOCKED` | `BR-05`, `FR-06`, `DR-C01..04`, `TDD §E.1–E.2` |
| `SOW-F05` | **Lead Capture, Inbox & CLI Lead Deletion** | Public `submitLead` (`POST /api/v1/public/leads` + `Idempotency-Key` UUID): nhận đủ schema `LeadSubmit` (`name` `1–120` ký tự; `phone` cho nhập khoảng trắng/dấu nối/`+84` chuẩn hóa về `^\+84[35789][0-9]{8}$`; tùy chọn `email`, `region`, `message`, `sourceProjectId`, `estimateProof`; trường honeypot chống bot `website` theo `NFR-04` không chặn nhầm người thật); sinh **`public_receipt_code` opaque độc lập (cấm trùng Lead UUID)**; lưu atomic `leads` + `lead_estimates` + `CONTACT_EMAIL` job trước khi trả `201 LeadReceipt { receiptCode, receivedAt }`. Admin Inbox (`listLeads`, `getLead`, `setLeadStatus` `NEW` ↔ `PROCESSED`). **Yêu cầu xóa Lead (`TD-05` / `P01–P03`) thực hiện qua CLI/Runbook vận hành nội bộ có kiểm tra danh tính/thẩm quyền, chống xóa nhầm, idempotency, `audit_entries`, tombstone tức thì + hard-delete `<= 7d` + canonical 4-key deletion ledger (`<= 1024B`, 0 PII) + replay khi restore (giữ nguyên `45` OpenAPI ops, cấm mở `DELETE /api/v1/admin/leads/{id}`)*.** | `LOCKED` | `BR-06`, `FR-08..09`, `NFR-04..05`, `DR-I01..06`, `TDD §C.2, §D.3, §H.5`, Quyết định Owner `16/11/2026` |
| `SOW-F06` | **Notification Delivery & Admin Retry** | Gửi email thông báo Admin qua `Resend` sau commit với tối thiểu PII (mã biên nhận, thời điểm, link Admin Inbox — cấm gửi SĐT/email/lời nhắn khách); bắt buộc `requireAdmissionProof: true` (`<= 70/ngày`, `<= 2.100/tháng`); lease fencing (`60s`), tối đa `5` attempts tự động, dừng auto-retry ở `23h` trước cửa sổ dedupe `24h`, bảo toàn `UNKNOWN` khi timeout/crash; hỗ trợ `POST /api/v1/admin/leads/{id}/notification/retry` (`retryNotification` chỉ cho phép khi `FAILED`, trả `409 NOTIFICATION_NOT_RETRYABLE` nếu khác, ghi `audit_entries`). | `LOCKED` (`CONDITIONAL` live Resend) | `FR-10`, `DR-N01`, `TD-03`, `P04`, `TDD §B.6, §E.8` |
| `SOW-F07` | **Budget Estimator (Mặc định OFF khi ra mắt)** | Đầy đủ `2` public ops (`estimatorOptions`, `calculateEstimate`) và `5` admin ops (`getEstimator`, `saveEstimatorDraft`, `saveApproveEnable`, `enableEstimator`, `disableEstimator`): cấu hình theo `formula_key` trong allowlist code (`<= 64KiB`); `SaveDraft` tăng revision, xóa duyệt & chuyển `OFF`; `SaveApproveAndEnable` validate + lưu + duyệt + bật trong 1 batch atomic; `EstimateProof` ký HMAC-SHA256 trên canonical JSON RFC 8785 (`<= 16KiB`, TTL `24h`), snapshot bất biến. Khi chưa có công thức KGX được duyệt, ra mắt ở trạng thái **`OFF`**: `GET /api/v1/public/estimator` trả `200` đủ **5 trường bắt buộc của `EstimatorOptions`** (`{ enabled: false, revision, formulaKey: null, inputSchema: null, disclaimer }`) và `POST /api/v1/public/estimates` trả **`409 ESTIMATOR_UNAVAILABLE`**. | `LOCKED` (`OPEN` formula non-blocking) | `BR-07..09`, `FR-11..12`, `DR-E01..05`, `TDD §C.3–C.4` |
| `SOW-F08` | **Identity, Cookie `kgx_sid` & Edge Abuse Guards** | `Cloudflare Access + IdP MFA` bảo vệ `/admin*` & `/api/v1/admin/*` (0 password nội bộ); Worker verify RS256 JWKS (`TTL 5m`, max `2` refresh/phút, deadline `2s`, `<= 64KiB`, `<= 8` keys, skew `30s`) + `iss`/`aud` + allowlist `sub` (`403 ACCESS_FORBIDDEN`); D1 `sessions` (`32B` random, lưu SHA-256) gắn đúng tên cookie **`kgx_sid`** (`HttpOnly; Secure; SameSite=Lax`, idle `30m` / absolute `12h`); pre-auth `GET /auth/csrf` (`SessionBootstrap { csrfToken }`) → chủ động `POST /auth/login` (`body={}` → `Admin { id, email, csrfToken }`); kiểm `Origin` + `X-CSRF-Token`; `POST /auth/logout` trả `ActionResult { accepted: true, id }` rồi điều hướng top-level `/cdn-cgi/access/logout`; rate limiter `P12` dựa trên `CF-Connecting-IP` (chuẩn hóa IPv6 `/64`, bỏ qua XFF/X-Real-IP: read `10/10s` & `60/1m`; lead `3/10m`, `10/day` & `10/10s`). | `LOCKED` (`CONDITIONAL` live Access & Spike rate-limit) | `FR-13`, `NFR-03..04`, `DR-A01`, `TD-02`, `P10–P12`, `openapi.json:1737` |

---

## 4. Out-of-Scope (Bị loại khỏi MVP — `OUT-OF-SCOPE`)

Cấm tự ý thiết kế, thêm bảng/endpoint (ngoài đúng `45` OpenAPI operations và các route HTML/SEO tại `SOW-F01..F02`) hoặc triển khai các hạng mục sau ([PRODUCT_BRIEF.md §4.2](PRODUCT_BRIEF.md#L62-L73), [SDD.md §A.2](SDD.md#L63-L65), [DDD.md §H.1](DDD.md#L505-L508)):

- **Endpoint HTTP xóa Lead:** Cấm mở `DELETE /api/v1/admin/leads/{id}` hoặc bất kỳ public/admin API xóa lead/attest ledger nào ngoài `openapi.json` `v2.0.0` (chỉ dùng CLI/Runbook vận hành nội bộ theo quyết định Owner ngày `2026-11-16`).
- **CRM & Sales:** CRM nhiều bước, Customer aggregate, báo giá/hợp đồng, phân công KTS, sales funnel (`won`/`lost`), đặt lịch hẹn có xác nhận, ghi chú/export sales trong Inbox.
- **Tài khoản & Phân quyền:** RBAC 4 cấp, nhiều Admin active đồng thời, đăng ký/đăng nhập khách hàng, password login/reset nội bộ, màn chọn role khi login.
- **Thương mại & Dự toán kỹ thuật:** Catalog sản phẩm riêng, giỏ hàng, thanh toán, tự sinh BOQ kỹ thuật, bảng lịch sử phiên bản giá, trình soạn công thức tùy ý.
- **Nội dung & Import mở rộng:** Page builder động, trang riêng `/dich-vu/:slug`, đa ngôn ngữ, parallel draft revision cho bài đang `PUBLISHED`, bảng URL redirect tự động, hard-delete Project, upload SVG/PDF/HEIC/RAW/ảnh động, import ZIP, CSV ghi đè/update bài cũ, CSV export.
- **Hạ tầng & Dịch vụ trả phí ngoài phạm vi:** Tự ý nâng cấp Workers Paid hoặc dịch vụ tính phí, microservices, message broker/event bus, event sourcing/CQRS riêng, WebSocket/SSE push, plugin marketplace, dashboard monitoring riêng.

---

## 5. Kiến trúc và Technology Stack đã chọn

| Thành phần | Quyết định Baseline | Nhãn | Nguồn |
| :--- | :--- | :---: | :--- |
| **Mô hình kiến trúc** | Modular Monolith (`packages/core-ts`, `packages/web`, thin adapters), module không import trực tiếp adapter hạ tầng của module khác (`NFR-08`), pure Web-API không phụ thuộc `node:*` | `LOCKED` | [DDD.md §0](DDD.md#L14-L16), [TDD.md §B.1–B.3](TDD.md#L83-L129) |
| **Backend Runtime & Ngôn ngữ** | Cloudflare Workers + Hono bằng **TypeScript** trên gói **Workers Free (`$0/tháng`)** có điều kiện | `CONDITIONAL` | [ADR Stack](decisions/2026-11-15-workers-hono-d1-conditional.md), `TD-05` |
| **Database & Transactions** | Cloudflare D1 (`DB` binding, primary reads), `schema.sqlite.sql` + `M-001..M-003`, atomic `db.batch()` với `transaction_assertions` | `CONDITIONAL` | [TDD.md §B.5, §D](TDD.md#L152-L159) |
| **Media & Email Providers** | Private Cloudflare `R2` + Cloudflare `Images` binding + `Resend` HTTP API | `CONDITIONAL` | [ADR TD-02–05](decisions/2026-11-15-tdd-auth-providers-slo.md) |
| **Identity Provider** | `Cloudflare Access + IdP MFA` + server-side D1 `sessions` (cookie `kgx_sid`) | `CONDITIONAL` | [ADR TD-02–05](decisions/2026-11-15-tdd-auth-providers-slo.md) |
| **Frontend & Design System** | Server-rendered HTML + progressive JS nhẹ; tuân thủ tuyệt đối [DESIGN.md](../DESIGN.md): duy nhất font `'Be Vietnam Pro'` (`var(--font-sans)`), `--radius-editorial: 0px`, không tiền tố số, header `82px`, container `1420px`, section padding `96px`/`64px`, `WCAG 2.2 AA` | `LOCKED` | [TDD.md §A.3](TDD.md#L69-L73), [DESIGN.md](../DESIGN.md) |

---

## 6. Yêu cầu Bảo mật, Dữ liệu, Hiệu năng, Ngân sách `$0/tháng` & Kiểm soát Contract Traps

1. **Bảo mật (`OWASP Top 10:2021 & 2025` + `ASVS 5.0.0 Level 2` — `LOCKED`):** Tuân thủ đủ 7 nhóm [TDD.md §OWASP](TDD.md#L699-L740), có negative security tests cho từng nhóm thay đổi, fail-closed `503 UNSAFE_AUTH_COMPOSITION`, structured logs không PII (`NFR-06`) và lập đầy đủ ma trận ánh xạ `ASVS 5.0.0 L1/L2` trên codebase TypeScript cuối cùng.
2. **SLO & Hiệu năng hai tầng (`TD-04` — `LOCKED`):**
   - *Product Acceptance:* `BM-01` API/HTML read `p95 <= 500ms` (error `<= 0.1%`); `BM-05` lead submit `p95 <= 1s`; `BM-02` mobile `LCP <= 2.5s`, `CLS <= 0.1` (`NFR-10`).
   - *Technical Release Gates:* Indexed `GET p95 <= 200ms`; Create/Update `p95 <= 350ms`; `success >= 99.9%` trên từng trial hợp lệ (`>= 3` lượt, giữ timeout trong mẫu số lỗi, `0` unexplained `5xx`/quota/auth regression).
3. **Operating Envelope `$0/tháng`, Workers Free CPU & Rủi ro D1 Write Quota (`TD-05` — `LOCKED` / `CONDITIONAL`):**
   - Giữ cứng mục tiêu **`$0/tháng`** (chưa phê duyệt Workers Paid hay bất kỳ dịch vụ trả phí nào; không chấp nhận vượt CPU `<= 10ms` làm phương án đạt nghiệm thu).
   - Trần kế hoạch: Workers `50.000–70.000 req/ngày` (cap `70.000/ngày`, peak `< 300/phút`), CPU **`<= 10ms`** (cả HTTP, SSR, multipart và Cron), RAM **`<= 128MB`**; D1 `<= 3.000.000` reads & **`<= 50.000` writes/ngày**; Leads `50–70/ngày`; R2 `< 7GB/tháng`; Images `<= 3.500` transforms/tháng; Resend `<= 2.100` sends/tháng; cảnh báo `70%` và **`>= 30%` headroom** mọi chiều (tức thực dùng D1 writes phải **`<= 35.000/ngày`**).
   - **Kiểm soát Rủi ro D1 Write Quota từ Rate Limiter (`P12`):** Ghi bảng D1 `rate_limit_windows` trên mỗi lượt đọc công khai ở tải `50k–70k req/ngày` sẽ sinh `>= 100.000` D1 writes/ngày (vượt trần `50.000`). Phase 0 Technical Spike bắt buộc kiểm chứng khả năng dùng Cloudflare native Rate Limiting binding trên gói Free hiện tại (quota, giới hạn, bảo đảm trọn vẹn các invariant bảo mật `P12`, D1 reads/writes và `>= 30%` headroom). **Tuyệt đối không tự đổi cơ chế `P12` nếu giải pháp thay thế chưa được xác minh thực nghiệm hoặc làm suy yếu hành vi bảo mật đã duyệt.**
4. **Backup, Retention & CLI Lead Deletion (`TD-05`, `NFR-05` — `LOCKED`):** Backup phối hợp D1 + R2 hằng ngày khác failure domain, rolling **`14 ngày`**, **`RPO <= 24h`**, **`RTO <= 4h`**; giữ lead `12 tháng`; xóa lead qua CLI/Runbook vận hành nội bộ ẩn/tombstone ngay và hard-delete live D1 **`<= 7 ngày`** (backup cũ lưu tối đa ~`21` ngày, bắt buộc replay canonical 4-key deletion ledger `<= 1024B` + kiểm chứng external KV Trust Anchor + thu hồi mọi active sessions trước mở phục vụ); `jobs`/`audit`/`UNKNOWN`/ledger giữ **`>= 30 ngày`**.
5. **Danh mục Contract & SQL Traps Bắt buộc Phòng tránh Khi Code Production TS (`LOCKED`):**
   - **Trap 1 — Strict JSON Schemas (`additionalProperties: false`):** `EstimatorOptions` bắt buộc đủ `5` trường `{ enabled, revision, formulaKey, inputSchema, disclaimer }`; `LeadReceipt` bắt buộc `{ receiptCode, receivedAt }`; `Admin` chỉ gồm `{ id, email, csrfToken }`; `ActionResult` bắt buộc `{ accepted, id }`; `Category` chỉ gồm `{ code, label }` và `GET /api/v1/public/projects?category=` lọc theo `project_categories.code` (không lọc theo UUID `category_id`).
   - **Trap 2 — Cookie & Error Codes:** Cookie phiên bắt buộc tên **`kgx_sid`** (không dùng `kgx_session`); Estimator OFF trả **`409 ESTIMATOR_UNAVAILABLE`** (không dùng `ESTIMATOR_DISABLED`).
   - **Trap 3 — Opaque Receipt & Honeypot:** `public_receipt_code` phải là mã biên nhận độc lập (ví dụ định dạng mã ngắn ngẫu nhiên có kiểm tra unique), **cấm dùng Lead UUID**; xử lý đầy đủ các trường tùy chọn của `LeadSubmit` và trường honeypot `website`.
   - **Trap 4 — Ràng buộc SQL `schema.sqlite.sql`:**
     - `background_jobs.job_type` chỉ nhận đúng 4 giá trị `('CONTACT_EMAIL','PROCESS_IMAGE','VALIDATE_IMPORT','PROCESS_IMPORT_ROW')` — GC và xóa lead phải đi qua `gc_candidates`, `maintenance_checkpoints`, `lead_deletion_requests` (`M-001`), cấm chèn job type lạ vào `background_jobs`.
     - Các cột `TEXT NOT NULL` cho phép rỗng khi nháp (`projects.title`, `projects.summary`, `media_assets.default_alt`) phải lưu chuỗi `""` (không lưu `NULL`).
     - Các cột JSON `TEXT NOT NULL CHECK(json_valid(...))` (`projects.body_document`, `lead_estimates.breakdown_document`) khi rỗng/tùy chọn phải serialize thành `'[]'` hoặc `'null'`, cấm ghi SQL `NULL`.
   - **Trap 5 — Không mở API thừa:** Chỉ mount đúng `45` OpenAPI operations + các route HTML/SEO/`/health` hợp lệ; loại bỏ mọi route `/lab/*` và không mount `DELETE /api/v1/admin/leads/{id}` trong build production.

---

## 7. Deliverables Cụ thể

| Mã | Deliverable | Nội dung bàn giao chuẩn tắc | Trạng thái Thực tế Hiện tại |
| :--- | :--- | :--- | :--- |
| `DEL-00` | **Phase 0 Technical Spike (`kgx-spike-*`)** | Bộ đo thực nghiệm cô lập (tự cleanup 100%) xác minh khả năng đạt `TD-05` `$0/tháng`: CPU `<= 10ms` (HTTP/SSR/multipart/Cron), RAM `<= 128MB`, native Rate Limiting binding vs D1 `P12`, D1 reads/writes ở tải `70k req/ngày` và `>= 30%` headroom | **Chưa thực thi** (chờ phê duyệt Implementation Plan) |
| `DEL-01` | **Production TypeScript Application + CLI Lead Deletion** | Mã nguồn `packages/core-ts`, `packages/web`, thin adapters D1/R2/Images/Access/Resend, Workers HTTP + Scheduled entrypoints và công cụ **CLI/Runbook xóa Lead nội bộ** bằng TypeScript | **Chưa triển khai** (mới có `sandbox-lab/` JS ESM khảo sát) |
| `DEL-02` | **45-Operation API & Contract Conformance** | Thực thi chính xác `45/45` operations trong [openapi.json](contracts/openapi.json) (`v2.0.0`, `additionalProperties: false`), cookie `kgx_sid`, `409 ESTIMATOR_UNAVAILABLE`, HMAC cursors, `no-store` | Mới có `21/45` routes khảo sát trong `sandbox-lab/` (còn lệch schema chi tiết) |
| `DEL-03` | **Database Schema, Migrations & Backfill** | Executable migrations `schema.sqlite.sql` + `M-001..M-003` + checksum guard + keyset backfill/cutover gates trên D1 tuân thủ nghiêm ngặt mọi `NOT NULL` / `CHECK` | Đã kiểm chứng schema trên SQLite, Miniflare D1 & ephemeral D1; chưa chạy trên prod DB |
| `DEL-04` | **Public SSR, SEO & Admin Atelier UI** | 4 surfaces (`/`, `/du-an/:slug`, `/admin` login & workspace) + `/admin/projects/{id}/preview` + `/sitemap.xml` + `/robots.txt` tuân thủ 100% [DESIGN.md](../DESIGN.md), `NFR-02` (đọc trước JS, hero không lazy-load), `WCAG 2.2 AA`, comparator accessible | **Chưa triển khai** trên ứng dụng TypeScript mới |
| `DEL-05` | **Verification, Security & Benchmark Suites** | Full `45`-op conformance, `DV-01..22`, CLI deletion tests, AST module-boundary check (`NFR-08`), structured log PII-canary check (`NFR-06`), Playwright SSR/E2E/a11y, Ma trận `ASVS 5.0.0 L1/L2`, `BM-01..10` & `w3-w4-staging-gate.mjs --require-full-cloud` | Đã có `9/9` suites `sandbox-lab/` + `GATE-1..7` Free staging; chưa có suites cho app TS & `DEL-00` |
| `DEL-06` | **Deployment & Environment Configuration** | Cấu hình Wrangler tách biệt staging/production, pinned compatibility date & lockfile, secret bindings, cảnh báo quota `70%` & kênh cảnh báo độc lập email | Mới có cấu hình staging tạm thời trong `w3-w4-staging-gate.mjs` |
| `DEL-07` | **Operational Runbooks, Content & Release Evidence** | Runbook xóa Lead nội bộ, runbook khôi phục Admin, quy trình backup/restore D1+R2, Privacy Notice + nội dung/ảnh thật do Owner duyệt, full-cloud receipts & bản ký `KGX-GO-NOGO.md` | Còn thiếu runbooks prod, Privacy Notice, dữ liệu thật, full-cloud DR & `GO` sign-off |

---

## 8. Dependencies, Assumptions và Điều kiện Owner/Provider

1. **`CONDITIONAL` — Kết quả Phase 0 Technical Spike (`BLK-A`):** Giữ nguyên `TD-05` (`$0/tháng`, Free `<= 10ms` CPU, `<= 50k` D1 writes/ngày). Nếu sau khi tối ưu hết cỡ trong baseline mà Spike vẫn không đạt ngưỡng CPU hoặc D1 write headroom `>= 30%`, bắt buộc dừng trước khi code đại trà để trình báo cáo trade-off cho `ProjectOwner` quyết định (không tự đổi `TD-05` hay `P12`).
2. **`OPEN` — Bật External Cloud Services (`BLK-C`):** Owner kích hoạt `R2` (`403/10042`), `Images` (`403`), `Cloudflare Access + IdP MFA` (`appsCount=0`) và `Resend` (`RESEND_API_KEY` + domain SPF/DKIM/DMARC) trước vòng kiểm thử Full-Cloud.
3. **`OPEN` (Non-blocking khi giữ OFF) — Công thức Khái toán (`BLK-B`):** Mặc định ra mắt ở trạng thái `OFF`.
4. **`OPEN` — Nội dung xuất bản & Privacy Notice (`BLK-D`):** Owner cung cấp văn bản Privacy Notice, dữ liệu công trình thật và xác nhận bản quyền ảnh trước khi phát hành.

---

## 9. Scope Boundaries, Agent Guardrails & Nguyên tắc Change Request

- **Bắt buộc tuân thủ Agent Implementation Guardrails:** Mọi task triển khai phải truy vết đầy đủ `Requirement → Design/Contract → SoW → DoD → Code → Test → Evidence`; có receipt ghi rõ source hash trước/sau, runtime, môi trường, UTC timestamp, command, exit code; và qua cổng kiểm tra độc lập (`Independent Reviewer` / `MODEL_SWITCH_REQUIRED`) ở cuối mỗi cổng quan trọng.
- **Change Request (CR) bắt buộc:** Mọi thay đổi đối với `45` OpenAPI operations, schema SQL, ngưỡng `TD-04`/`TD-05` (`$0/tháng`), quy tắc `P12`, công thức khái toán mới hoặc tính năng ở Mục 4 đều phải có phê duyệt văn bản của `ProjectOwner` trước khi thực hiện.

---

## 10. Ma trận Truy vết Hai chiều & Nhật ký Nhất quán 5 Tài liệu

### 10.1 Ma trận Truy vết Chiều Thuận (`Requirement → DDD → TDD/Contract → SoW → DoD`)

| Requirement (`Product Brief` / `SDD`) | DDD Rules & Scenarios (`DDD.md`) | TDD Design & Contracts (`TDD.md` / `contracts/`) | SoW Deliverable (`SCOPE_OF_WORK.md`) | DoD Criteria (`DEFINITION_OF_DONE.md`) |
| :--- | :--- | :--- | :--- | :--- |
| `BR-01`, `BR-03`, `FR-01`, `FR-02` | `DR-P01`, `DR-P02`, `DR-P06`; `DV-01`, `DV-02` | `TDD §C.2` (`homepage`, `categories`, `listPublicProjects`, `publicProject`), `§E.9`; `openapi.json` | `SOW-F01`, `DEL-01`, `DEL-02`, `DEL-04` | `DOD-L2-01`, `DOD-L3-01` |
| `FR-03` (Comparator accessible) | `DR-P07`; `DV-02` | `TDD §A.3`, `§D.1` (`BEFORE`/`AFTER`), `§F.1` | `SOW-F01`, `DEL-04`, `DEL-05` | `DOD-L2-02`, `DOD-L2-09` |
| `BR-02`, `BR-04`, `FR-04` | `DR-P02..08`; `DV-02..06` | `TDD §B.5`, `§C.2` (`7` Admin Project ops + `previewProject`), `§D.3`, `§E.6` | `SOW-F02`, `DEL-01..04` | `DOD-L2-03`, `DOD-L3-01`, `DOD-L3-02` |
| `FR-05` (`5` Homepage sections cố định) | `DR-H01`, `DR-P08`; `DV-06`, `DV-21` | `TDD §C.2` (`adminHomepageSection`, `updateHomepageSection`), `schema.sqlite.sql:110` | `SOW-F02`, `DEL-01..04` | `DOD-L2-03`, `DOD-L3-01`, `DOD-L3-02` |
| `BR-05`, `FR-06` (CSV v1 `8` ops async) | `DR-C01..04`; `DV-17..19` | `TDD §E.1–E.2`, `projects-import-v1.csv` (`23` cột), `openapi.json` (`8` Import ops) | `SOW-F04`, `DEL-01..04` | `DOD-L2-04`, `DOD-L3-01`, `DOD-L3-04` |
| `FR-07` (`8` Media ops & Gateway) | `DR-M01..03`; `DV-01`, `DV-02`, `DV-07` | `TDD §B.7`, `§E.6–E.7`, `§E.10`, `P05–P07`, `TD-03`, `TD-05`, `openapi.json` (`8` Media ops) | `SOW-F03`, `DEL-01..03` | `DOD-L2-05`, `DOD-L3-01`, `DOD-L3-05`, `DOD-L4-02` |
| `BR-06`, `FR-08`, `FR-09` (Lead, Inbox & CLI Delete) | `DR-I01..06`; `DV-08..09`, `DV-20` | `TDD §C.2` (`submitLead`, `listLeads`, `getLead`, `setLeadStatus`), `§D.3` (`receipt != UUID`), `§E.7` + CLI/Runbook | `SOW-F05`, `DEL-01..04`, `DEL-07` | `DOD-L2-06`, `DOD-L3-01`, `DOD-L3-02` |
| `FR-10` (Durable Email & Admin Retry) | `DR-I04`, `DR-N01`; `DV-10` | `TDD §B.6–B.7`, `§E.3`, `§E.8`, `TD-03`, `P04`, `retryNotification` | `SOW-F06`, `DEL-01`, `DEL-02` | `DOD-L2-06`, `DOD-L3-01`, `DOD-L4-02`, `DOD-L4-05` |
| `BR-07..09`, `FR-11`, `FR-12` (`7` Estimator ops) | `DR-E01..05`; `DV-11..16` | `TDD §C.3–C.4` (`5`-field `EstimatorOptions`, `409 ESTIMATOR_UNAVAILABLE`, RFC 8785 proof), `§E.4` | `SOW-F07`, `DEL-01..04` | `DOD-L2-07`, `DOD-L3-01`, `DOD-L3-02` |
| `FR-13`, `NFR-03` (`4` Auth ops, `kgx_sid` & ASVS) | `DR-A01`; `DV-22` | `TDD §B.8`, `§H.1`, `§OWASP` (`ASVS 5.0.0 L2`), `TD-02`, `P10–P11`, `openapi.json:1737` | `SOW-F08`, `DEL-01`, `DEL-05` | `DOD-L2-08`, `DOD-L3-01`, `DOD-L3-03`, `DOD-L3-06`, `DOD-L4-02` |
| `NFR-01`, `NFR-02`, `NFR-07` (UI/SSR/SEO/A11y) | *N/A ở DDD (`DDD §G`, dòng 493)* | `TDD §A.3`, `§C.1`, `§E.9`, `§G.2` (`BM-02`), `DESIGN.md` | `SOW-F01`, `DEL-04`, `DEL-05` | `DOD-L2-01`, `DOD-L2-02`, `DOD-L2-09`, `DOD-L4-04` |
| `NFR-04` (Honeypot `website` & `P12` Rate limit) | *N/A ở DDD (`DDD §G`)* | `TDD §B.4`, `§E.9`, `§E.11` (`P12`), `openapi.json:LeadSubmit.website` | `SOW-F05`, `SOW-F08`, `DEL-00`, `DEL-05` | `DOD-L2-06`, `DOD-L3-04`, `DOD-L4-01`, `DOD-L4-05` |
| `NFR-05` (Backup `14d`, `RPO<=24h`, `RTO<=4h`) | *N/A ở DDD (`DDD §A.2`, dòng 40)* | `TDD §E.7`, `§E.11` (`P01–P03`), `§H.4–H.5` | `DEL-01`, `DEL-03`, `DEL-06`, `DEL-07` | `DOD-L2-06`, `DOD-L4-01`, `DOD-L4-06`, `DOD-L5-02`, `DOD-L5-03` |
| `NFR-06` (Structured Logs `0` PII & Alerts) | `DDD §C.5` (Audit events đồng bộ) | `TDD §H.3` (structured logs no PII, alert `70%`, kênh độc lập email) | `DEL-01`, `DEL-05..07` | `DOD-L3-06`, `DOD-L4-05`, `DOD-L5-03` |
| `BR-10`, `NFR-08`, `NFR-09` (Modular AST & Ops) | `DDD §B.1–B.4`, `§C.3–C.4` | `TDD §B.1–B.4`, `§G.2` (`BM-10`), `§H.2`, `ADR Stack` | `DEL-01`, `DEL-05..07` | `DOD-L1-04`, `DOD-L2-09`, `DOD-L5-03` |
| `NFR-10` (SLO `TD-04`, CPU/D1 `TD-05` `$0`) | *N/A ở DDD (`DDD §G`, dòng 491)* | `TDD §E.10`, `§G.2` (`TD-04`), `§H.5` (`TD-05` `$0/tháng`, `<=10ms` CPU) | `DEL-00`, `DEL-05..07` | `DOD-L4-03`, `DOD-L4-04`, `DOD-L4-05`, `DOD-L5-01`, `DOD-L5-04` |

### 10.2 Nhật ký Kiểm tra Nhất quán Chéo (`DISC-01..DISC-12`)

Không sửa các file baseline gốc đã đóng băng (`PRODUCT_BRIEF`, `SDD`, `DDD`, `TDD`, `DESIGN.md`, `contracts`, `ADRs`); toàn bộ quy tắc chuẩn tắc cho Implementation Plan đã được chốt dứt điểm dưới đây:

| Mã | Phân loại | Nguồn đối chiếu | Nội dung phát hiện | Quy tắc chuẩn tắc đã khóa trong `v1.0.2` |
| :--- | :---: | :--- | :--- | :--- |
| `DISC-01` | `SUPERSEDED` | `SDD.md:290` vs `DESIGN.md:40,98` | `SDD` ghi 3 font cũ (`Cormorant`, `JetBrains`). | Khóa cứng 100% duy nhất `'Be Vietnam Pro'` theo `DESIGN.md`. |
| `DISC-02` | `SUPERSEDED` | `DESIGN.md:4` vs `SDD.md:65` | `DESIGN.md` nhắc `/dich-vu/:slug`. | Cấm tạo `/dich-vu/:slug` trong MVP theo `SDD.md §A.2` & `openapi.json`. |
| `DISC-03` | `CLARIFIED` | `SDD.md:268–271` vs `DESIGN.md:99` | Số thứ tự `01..04` trong bảng tài liệu `SDD`. | Chỉ là đánh số bảng tài liệu; UI thực tế cấm mọi tiền tố số theo `DESIGN.md:99`. |
| `DISC-04` | `SUPERSEDED` | `DDD.md:146,208` vs `ADR TD-02` | `DDD` cũ ghi `password credential`. | Áp dụng `ADR TD-02` & `TDD §B.8`: `Cloudflare Access + IdP MFA`, 0 password nội bộ. |
| `DISC-05` | `SUPERSEDED` | `SDD.md:551` vs `ADR P01–P12` | `SDD` ghi đề xuất `5/10m` cho form. | Áp dụng `P12` (`TDD §E.11`): lead `3/10m`, `10/day`, `10/10s`; read `60/1m`, `10/10s`. |
| `DISC-06` | `RESOLVED` | `SoW/DoD v1.0.1` & `sandbox-lab` vs `openapi.json` & `TDD §C.3` | `v1.0.1` ghi `EstimatorOptions` 2 trường; lab trả `ESTIMATOR_DISABLED`. | **Đã sửa trong `v1.0.2`:** bắt buộc đủ `5` trường `EstimatorOptions` (`enabled, revision, formulaKey, inputSchema, disclaimer`) và `409 ESTIMATOR_UNAVAILABLE`. |
| `DISC-07` | `CLARIFIED` | `SDD.md:13` & `TDD §E.7–E.8` vs `TDD §E.11` | Tham chiếu `TDD v2.0` và chú thích trước `M-001..003`. | Đồng bộ theo `TDD v2.2 FINAL` và `schema.sqlite.sql` + `M-001..M-003`. |
| `DISC-08` | `OWNER_DECIDED` | `admin-composition.mjs:546` vs `openapi.json` (`45` ops) | Lab mở `DELETE /api/v1/admin/leads/:id` ngoài OpenAPI. | **Owner đã chốt (`16/11/2026`):** Giữ đúng `45` OpenAPI ops; xóa Lead qua **CLI/Runbook vận hành nội bộ** có xác thực, audit, idempotency & deletion ledger. |
| `DISC-09` | `TRAP_LOCKED` | `core.mjs:74` & `admin-composition.mjs:119,561` vs `openapi.json` & `TDD:307` | Lab lộ UUID làm `receiptCode`, thiếu `receivedAt`, dùng cookie `kgx_session`, trả dư trường `Category`/`Admin`. | **Đã khóa trong `SoW §6.5` & `DOD-L2-06/08, L3-01`:** `public_receipt_code != UUID`, cookie `kgx_sid`, tuân thủ tuyệt đối `additionalProperties: false`. |
| `DISC-10` | `TRAP_LOCKED` | `schema.sqlite.sql` (`45,51,52,77,167,204`) vs mô tả văn bản | `NOT NULL` trên `title/summary/default_alt/body_document/breakdown_document` và `CHECK` 4 giá trị `job_type`. | **Đã khóa trong `SoW §6.5` & `DOD-L3-01`:** truyền `""` / `'[]'` / `'null'`, cấm truyền SQL `NULL` hoặc chèn `job_type` ngoài 4 giá trị chuẩn. |
| `DISC-11` | `SPIKE_GATED` | `rate-limiter.mjs` (ghi D1 mỗi lượt đọc) vs `TD-05` (`<= 50k` D1 writes/ngày) | `50k–70k` reads/ngày × 2 D1 writes vượt trần `TD-05` (`<= 35k` cho 30% headroom). | **Đã khóa trong `SoW §6.3` & `DEL-00`:** kiểm chứng Cloudflare native Rate Limiting binding & D1 budget ở Phase 0 Spike trước khi chốt thay đổi. |
| `DISC-12` | `SPIKE_GATED` | `TDD §H.5` (`$0/tháng`, Free `<= 10ms` CPU) vs Staging `2026-11-15` | Staging `sandbox-lab` đo P95/P99 toàn phiên `23.492–48.132ms > 10ms`. | Giữ nguyên `TD-05` `$0/tháng` & `Production = NO-GO`; chạy Phase 0 Spike đánh giá khả năng tối ưu trong baseline trước khi code toàn bộ app. |

---

## 11. Lịch sử Thay đổi (`Changelog`)

| Phiên bản | Ngày | Nội dung thay đổi |
| :--- | :--- | :--- |
| `1.0` | `2026-11-16` | Khởi tạo baseline Scope of Work từ `PRODUCT_BRIEF v1.0`, `SDD v1.2`, `DDD v1.0`, `TDD v2.2 FINAL`, `Atlas v3`, `DESIGN.md` và ADRs. |
| `1.0.1` | `2026-11-16` | Chuẩn hóa `409 ESTIMATOR_UNAVAILABLE`, thông số contract và ma trận truy vết `DISC-01..08`. |
| `1.0.2` | `2026-11-16` | Cập nhật theo quyết định của `ProjectOwner` sau Pre-Implementation Audit: (1) khóa cơ chế xóa Lead qua **CLI/Runbook nội bộ** (giữ đúng `45` OpenAPI ops, cấm mở `DELETE` API); (2) sửa `EstimatorOptions` đủ `5` trường bắt buộc; (3) khóa 5 nhóm Contract/SQL Traps (`public_receipt_code != UUID`, cookie `kgx_sid`, `additionalProperties: false`, SQL `NOT NULL`/`CHECK`, CSV 2-step async, HTML/SEO routes & honeypot `website`); (4) bổ sung `DEL-00` Phase 0 Technical Spike cho Workers Free CPU & D1 Write Quota (`TD-05` `$0/tháng`). |

# Execution Plan: KGX Monograph & Atelier — Production TypeScript MVP Implementation Plan

Date: 2026-11-16

## Status

**DRAFT — NOT APPROVED / BLOCKED BY BASELINE AUDIT** (2026-11-16). `ProjectOwner` chưa phê duyệt kế hoạch này; không được triển khai, không dùng làm nguồn quyết định kỹ thuật. Nội dung tasks bên dưới kế thừa các lỗi baseline G-01, G-02, G-03, G-08 và sẽ chỉ được soạn lại sau khi Owner duyệt baseline mới. **Production = `NO-GO`.**

## Outcome

Xây dựng, kiểm chứng và bàn giao ứng dụng **KGX Monograph & Atelier** bằng **TypeScript** trên **Cloudflare Workers + Hono + D1** tuân thủ tuyệt đối hệ thống 5 tài liệu baseline đã khóa ([SDD v1.2](../../SDD.md), [DDD v1.0](../../DDD.md), [TDD v2.2 FINAL](../../TDD.md), [SCOPE_OF_WORK v1.0.2](../../SCOPE_OF_WORK.md), [DEFINITION_OF_DONE v1.0.2](../../DEFINITION_OF_DONE.md)), bộ hợp đồng [openapi.json](../../contracts/openapi.json) (`45` operations), [schema.sqlite.sql](../../contracts/schema.sqlite.sql) (`21` tables), [projects-import-v1.csv](../../contracts/projects-import-v1.csv) (`23` cột) và [DESIGN.md](../../../DESIGN.md) — bắt đầu bằng **Phase 0 Technical Spike** để xác minh khả năng đạt trần `$0/tháng` (`TD-05`: CPU `<= 10ms`, RAM `<= 128MB`, D1 writes `<= 35.000/ngày` cho `>= 30%` headroom) trước khi triển khai toàn bộ sản phẩm.

## Context

- **Baseline Phạm vi & Nghiệm thu (SSOT):** [SCOPE_OF_WORK.md v1.0.2](../../SCOPE_OF_WORK.md) · [DEFINITION_OF_DONE.md v1.0.2](../../DEFINITION_OF_DONE.md)
- **Thiết kế đã phê duyệt:** [PRODUCT_BRIEF.md v1.0](../../PRODUCT_BRIEF.md) · [SDD.md v1.2](../../SDD.md) · [DDD.md v1.0](../../DDD.md) · [TDD.md v2.2 FINAL](../../TDD.md) · [KGX-ARCHITECTURE.md](../../KGX-ARCHITECTURE.md) · [Atlas v3](../../diagrams/kgx-workers-d1-v3/index.html) · [DESIGN.md](../../../DESIGN.md)
- **ADRs & Contracts:** [ADR Stack](../../decisions/2026-11-15-workers-hono-d1-conditional.md) · [ADR TD-02–05](../../decisions/2026-11-15-tdd-auth-providers-slo.md) · [ADR P01–P12](../../decisions/2026-11-15-readiness-p01-p12-approved.md) · [openapi.json](../../contracts/openapi.json) · [schema.sqlite.sql](../../contracts/schema.sqlite.sql) · [projects-import-v1.csv](../../contracts/projects-import-v1.csv)
- **Bằng chứng Khảo sát & Rủi ro Tiền nhiệm:** [KGX-W3-W4-STAGING-REPORT.md](../../../reports/KGX-W3-W4-STAGING-REPORT.md) · [KGX-READINESS-COMPLETION-REPORT.md](../../../reports/KGX-READINESS-COMPLETION-REPORT.md) · [KGX-GO-NOGO.md](../../../reports/KGX-GO-NOGO.md)

## Scope

**In scope:**
- `DEL-00`: Phase 0 Technical Spike kiểm chứng Workers Free CPU/RAM, Cron, `20MB` streaming multipart, Cloudflare native Rate Limiting binding vs D1 `P12`, và D1 read/write quota (`$0/tháng`, `>= 30%` headroom).
- `DEL-01..04`: Ứng dụng Modular Monolith TypeScript (`packages/core-ts`, `packages/adapters-ts`, `packages/web`, `packages/ops-cli`, `workers/app`) phục vụ đúng `45` OpenAPI operations + `6` nhóm route HTML/SEO/assets + công cụ **CLI/Runbook xóa Lead nội bộ** (không mở `DELETE` HTTP endpoint).
- `DEL-05..07`: Toàn bộ suites conformance/security/E2E/WCAG/ASVS 5.0.0 L1–L2/benchmark `BM-01..10`, cấu hình Wrangler staging/prod, 3 runbooks vận hành và diễn tập DR D1 + R2 `14` ngày.

**Out of scope (Cấm tự phát triển):**
- Toàn bộ mục `OUT-OF-SCOPE` tại [SCOPE_OF_WORK.md §4](../../SCOPE_OF_WORK.md#L53-L63): endpoint `DELETE /api/v1/admin/leads/{id}`, trang `/dich-vu/:slug`, RBAC 4 cấp, CRM/sales funnel/lịch hẹn, BOQ tự động, catalog bán hàng/thanh toán, page builder, parallel draft revision, bảng redirect, hard-delete Project, import ZIP, CSV ghi đè, tự ý bật gói Workers Paid hoặc deploy Production.

---

## Mandatory Agent Implementation Guardrails

1. **Chuỗi Truy vết Bắt buộc:** Mọi dòng code và bài test phải truy vết đầy đủ `Requirement → Design/Contract → SoW → DoD → Code → Test → Evidence`.
2. **Danh sách File Bất khả xâm phạm (Immutable Paths):** Cấm mọi Coding Agent chỉnh sửa `docs/PRODUCT_BRIEF.md`, `docs/SDD.md`, `docs/DDD.md`, `docs/TDD.md`, `docs/SCOPE_OF_WORK.md`, `docs/DEFINITION_OF_DONE.md`, `DESIGN.md`, `docs/contracts/*`, `docs/decisions/*`, `docs/history/*`, `docs/diagrams/kgx-workers-d1-v2/*`, `reports/KGX-RELEASE-TEST-READINESS-SPEC.md`, `reports/KGX-GO-NOGO.md` (trừ khi Owner ký `GO` ở `GATE-G5`) và mọi thư mục `reports/raw/*` đã tồn tại.
3. **Cấm Gian lận Nghiệm thu (`Zero Fake PASS`):**
   - Cấm nới ngưỡng `TD-04`, `TD-05` (`10ms` CPU, `128MB` RAM, `$0/tháng`, `>= 30%` headroom), `P01–P12` hoặc `additionalProperties: false`.
   - Cấm sửa/xóa test để làm xanh build (`g8s doctor --tdd-trap-check`).
   - Cấm tự đổi cơ chế `P12` nếu giải pháp thay thế chưa được xác minh bảo toàn mọi invariant bảo mật.
   - Cấm bật billing/dịch vụ trả phí hoặc bật `productionEnabled = true`.
4. **Chuẩn Receipt Bằng chứng Bắt buộc:** Mọi lượt chạy test/spike/gate phải xuất file JSON receipt tại `reports/raw/<suite>-<utc-run-id>/receipt.json` ghi rõ: `treeSha256Before`, `treeSha256After` (phải khớp nhau), `environment`, `runtimeVersion`, `utcStartedAt`, `utcCompletedAt`, `command`, `exitCode` và kết quả chi tiết từng assertion (đã redact mọi account ID, subdomain, token, PII).
5. **Cổng Kiểm tra Độc lập (`Independent Reviewer`):** Cuối mỗi Phase/Wave (`GATE-G0` → `GATE-G5`), bắt buộc bàn giao theo giao thức `MODEL_SWITCH_REQUIRED` trong `AGENTS.md` để Reviewer độc lập kiểm tra code, receipt và negative security tests trước khi xin quyết định `ProjectOwner`.

---

## Approach — Phased Execution Waves, Dependencies & Acceptance Gates

```mermaid
flowchart TD
    G_PLAN["Owner Duyệt Implementation Plan"] --> P0["Phase 0: TASK-P0-01 (Workers Free & D1 Quota Spike)"]
    P0 --> G0{"GATE-G0: Reviewer + Owner Duyệt Kiến trúc $0/tháng (BLK-A)"}
    G0 -->|Đạt / Chốt phương án| W1["Wave 1: TASK-W1-01..03 (Core TS, Migrations, 29 DR & DV-01..22)"]
    G0 -->|Không đạt trần $0| STOP["DỪNG: Trình báo cáo Trade-off xin quyết định Owner"]
    W1 --> G1["GATE-G1: Independent Review Core & SQL Constraints"]
    G1 --> W2["Wave 2: TASK-W2-01..04 (Strict 45 OpenAPI Ops + CLI Lead Deletion)"]
    W2 --> G2["GATE-G2: Independent Review 45/45 AJV Conformance & CLI Audit"]
    G2 --> W3["Wave 3: TASK-W3-01..03 (SSR Monograph, Admin Atelier UI, DESIGN.md & WCAG)"]
    W3 --> G3["GATE-G3: Independent Review UI, NFR-02 No-JS, FR-03 & WCAG 2.2 AA"]
    G3 --> W4["Wave 4: TASK-W4-01..02 (ASVS 5.0.0 Matrix, Runbooks & Free Edge Staging)"]
    W4 --> G4{"GATE-G4: Owner Mở BLK-C (R2/Images/Access/Resend) & BLK-D (Privacy/Content)"}
    G4 --> W5["Wave 5: TASK-W5-01..02 (Full-Cloud W3/W4, SLO TD-04 & D1+R2 14d DR Drill)"]
    W5 --> G5{"GATE-G5: Final Audit 30/30 DoD & Owner Ký Production GO"}
```

---

### Phase 0 — Workers Free (`$0/tháng`) & D1 Quota Technical Spike (`DEL-00`)

> **Điều kiện bắt đầu:** Chỉ chạy sau khi `ProjectOwner` phê duyệt bản Implementation Plan này.

| Trường | Nội dung Quy định |
| :--- | :--- |
| **`task_id`** | `TASK-P0-01` |
| **`dependencies`** | `OWNER_APPROVAL_IMPLEMENTATION_PLAN` |
| **`sow_ids` / `dod_ids`** | `DEL-00`, `SOW-F08` → `DOD-L3-04`, `DOD-L4-03`, `DOD-L4-05` |
| **`requirement_ids`** | `NFR-04`, `NFR-09`, `NFR-10`, `TD-05` (`$0/tháng`, `<= 10ms` CPU, `<= 128MB` RAM, `<= 35k/50k` D1 writes), `P05–P09`, `P12`, `KGX-EN02`, `INT-SC1`, `INT-EN3` |
| **`allowed_paths`** | `spike-lab/**` *(tạo mới cô lập)*, `reports/raw/spike-w0-*/**`, `reports/KGX-PHASE0-SPIKE-REPORT.md` |
| **`acceptance_tests`** | 1. **CPU Cold/Warm (`<= 10ms`):** Triển khai Worker TS tạm `kgx-spike-<stamp>-worker` đo `>= 10` cold starts + `>= 3` warm bursts cho: (a) SSR trang chủ 20 cards + trang chi tiết; (b) RS256 JWKS verify (với module-level `CryptoKey` cache) + SHA-256 `kgx_sid` + HMAC cursor; (c) streaming multipart `20.000.000B` (`40MP`) chunked scan (`< 128MB` RAM, hủy ở `20.000.001B`); (d) Scheduled Cron tick (`pageSize = 3..5`, `externalUnits = 1`).<br>2. **Rate Limiter & D1 Write Quota:** Kiểm tra thực tế khả năng dùng Cloudflare native Rate Limiting binding trên tài khoản Free hiện tại, hạn mức quota, và khả năng bảo đảm đủ invariant `P12` (`CF-Connecting-IP`, bỏ qua XFF, IPv6 `/64`, `10/10s` & `60/1m` read, `3/10m` & `10/day` lead); đo chính xác `rows_read` / `rows_written` từng loại request qua `d1AnalyticsAdaptiveGroups` và tính toán dự phóng ở `70.000 req/ngày` (`reads <= 2.100.000`, `writes <= 35.000` cho `>= 30%` headroom).<br>3. **Cleanup 100%:** `finally` xóa toàn bộ `kgx-spike-*` (Worker, D1, KV), xác minh `5` Workers & `2` D1 hiện hữu còn nguyên vẹn. |
| **`evidence_contract`** | `reports/raw/spike-w0-<runId>/receipt.json` + `reports/KGX-PHASE0-SPIKE-REPORT.md` *(sẽ sinh khi chạy `TASK-P0-01`)* |
| **`review_and_owner_gate`** | **`GATE-G0`:** Independent Reviewer xác nhận số liệu & cleanup; trình `ProjectOwner` phê duyệt kiến trúc rate-limiting/CPU trước khi mở Wave 1 (`BLK-A`). Nếu không đạt `<= 10ms` CPU hoặc `>= 30%` headroom, dừng lại trình bảng phương án tối ưu & trade-off (tuyệt đối không tự nâng gói Paid hay tự sửa `TD-05`/`P12`). |

---

### Wave 1 — Core TypeScript Domain, Ports, Migrations & SQL Constraints (`DEL-01`, `DEL-03`)

| Task ID | Phụ thuộc | Mapping (`SoW` / `DoD` / `Req`) | Allowed Paths | Kiểm thử Nghiệm thu & Negative Cases | Bằng chứng Bàn giao |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`TASK-W1-01`**<br>TS Monorepo, Logger `NFR-06` & AST Guard `NFR-08` | `GATE-G0` | `DEL-01`, `DEL-05` · `DOD-L2-09`, `DOD-L5-03` · `BR-10`, `NFR-06`, `NFR-08`, `NFR-09` | `package.json`, `package-lock.json`, `tsconfig.json`, `packages/core-ts/**`, `scripts/verify-architecture.mjs` | `tsc --noEmit` exit `0`; test AST xác nhận `0` cross-module adapter import & `0` `eval`/`new Function` (+ negative fixture cố tình import chéo bị bắt lỗi); test structured JSON logger chặn rò rỉ canary PII (SĐT/email/token/secret). | `reports/raw/w1-arch-log-<runId>/receipt.json` |
| **`TASK-W1-02`**<br>Migrations, Backfill & D1 Fixed-Batch Adapter | `TASK-W1-01` | `DEL-03` · `DOD-L3-01`, `DOD-L3-02` · `TDD §B.5, §D`, `M-001..M-003`, `INT-ST3` | `packages/adapters-ts/d1/**`, `packages/adapters-ts/sqlite-node/**`, `migrations/**` | Áp dụng `schema.sqlite.sql` (`21` tables) + `M-001..M-003` trên SQLite & Miniflare D1; test rollback toàn batch khi `transaction_assertions` `ok=0`; test lưu nháp rỗng truyền `""` / `'[]'` / `'null'` đúng `NOT NULL`; negative test chặn `job_type` ngoài 4 giá trị chuẩn & chặn tampered migration checksum (`503`) + mixed-version (`409`); test keyset backfill `media_assets` trước `import_rows`. | `reports/raw/w1-migrations-d1-<runId>/receipt.json` |
| **`TASK-W1-03`**<br>Domain & Application Core (`7` Contexts) | `TASK-W1-02` | `DEL-01` · `DOD-L2-01..08`, `DOD-L3-02` · `BR-01..09`, `DR-P01..DR-A01` (`29` rules), `DV-01..22` | `packages/core-ts/domain/**`, `packages/core-ts/application/**`, `packages/core-ts/ports/**` | Pass đủ `22/22` kịch bản `DV-01..22` trên cả SQLite & Miniflare D1; kiểm chứng `public_receipt_code != UUID`, RFC 8785 JCS `EstimateProof` `24h` constant-time verify, `requireAdmissionProof: true` (`503 MISSING_ADMISSION_RESERVATION`), và lease fencing. | `reports/raw/w1-domain-dv22-<runId>/receipt.json` |

- **`GATE-G1` (Independent Review Gate):** Reviewer độc lập kiểm tra toàn bộ `TASK-W1-01..03`, xác nhận `0` dependency `node:*` trong `packages/core-ts` và khớp 100% ràng buộc `schema.sqlite.sql`.

---

### Wave 2 — Strict `45`-Operation OpenAPI HTTP Layer & CLI Lead Deletion (`DEL-01`, `DEL-02`, `DEL-05`)

| Task ID | Phụ thuộc | Mapping (`SoW` / `DoD` / `Req`) | Allowed Paths | Kiểm thử Nghiệm thu & Negative Cases | Bằng chứng Bàn giao |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`TASK-W2-01`**<br>Auth (`4` ops), Cookie `kgx_sid` & Public API (`7` ops) | `GATE-G1` | `SOW-F01, F05, F07, F08`, `DEL-02` · `DOD-L2-01, 06, 07, 08`, `DOD-L3-01, 03, 04` · `FR-01, 02, 08, 11, 13`, `NFR-03, 04` | `workers/app/routes/auth.ts`, `workers/app/routes/public.ts`, `packages/adapters-ts/{access,rate-limit}/**` | AJV 2020-12 schema check (`additionalProperties: false`) cho `11` ops: cookie đúng tên `kgx_sid`; `Admin {id,email,csrfToken}`; `logout` trả `ActionResult {accepted,id}`; `Category {code,label}` & lọc theo `category` code + HMAC cursor; `EstimatorOptions` đủ `5` trường khi OFF & `409 ESTIMATOR_UNAVAILABLE`; `submitLead` đủ `LeadSubmit` + honeypot `website` + `201 LeadReceipt {receiptCode, receivedAt}`; negative JWT/CSRF/Origin/`P12` burst tests. | `reports/raw/w2-auth-public-11ops-<runId>/receipt.json` |
| **`TASK-W2-02`**<br>Admin Projects/Homepage (`9` ops) & Media (`8` ops) | `TASK-W2-01` | `SOW-F02, F03`, `DEL-02` · `DOD-L2-03, 05`, `DOD-L3-01, 05` · `FR-04, 05, 07`, `P05–P07` | `workers/app/routes/{admin-projects,admin-homepage,media}.ts`, `packages/adapters-ts/{r2,cf-images,multipart}/**` | AJV conformance cho `17` ops (`listAdminProjects`, `createProject` + `Idempotency-Key`, `adminProject`, `updateProject`, `publishProject`, `unpublishProject`, `previewProject`, `adminHomepageSection`, `updateHomepageSection`, `8` Media ops); negative tests `422 URL_CHANGE_ACK_REQUIRED`, `409 HOMEPAGE_REFERENCE_CONFLICT`, `415` APNG/GIF, `413` `>40MP`/`>20MB`, `404` draft media & `SOURCE`. | `reports/raw/w2-cms-media-17ops-<runId>/receipt.json` |
| **`TASK-W2-03`**<br>CSV Async Import (`8` ops), Inbox (`4` ops) & Estimator (`5` ops) | `TASK-W2-02` | `SOW-F04, F05, F06, F07`, `DEL-02` · `DOD-L2-04, 06, 07`, `DOD-L3-01, 04` · `FR-06, 09, 10, 11, 12` | `workers/app/routes/{admin-imports,admin-leads,admin-estimator}.ts`, `workers/app/scheduled.ts`, `packages/adapters-ts/{csv,email}/**` | AJV conformance cho `17` ops còn lại (`8` Import 2-step async + `409 IMPORT_PREVIEW_EXPIRED` sau `24h` + SSRF DNS/redirect guard; `4` Lead/Inbox ops + `409 NOTIFICATION_NOT_RETRYABLE`; `5` Admin Estimator ops với synthetic fixture chỉ trong test, bundle prod `0` `synthetic_test_only`). | `reports/raw/w2-import-inbox-est-17ops-<runId>/receipt.json` |
| **`TASK-W2-04`**<br>Internal CLI Lead Deletion & Full `45/45` Route Audit | `TASK-W2-03` | `SOW-F05`, `DEL-01, 02, 05, 07` · `DOD-L2-06`, `DOD-L3-01` · `TD-05`, `P01–P03`, Quyết định Owner `16/11/2026` | `packages/ops-cli/**`, `docs/runbooks/lead-deletion.md`, `verification/conformance/**` | Test tự động CLI xóa Lead: kiểm tra danh tính/thẩm quyền operator, cờ xác nhận chống xóa nhầm, idempotency khi chạy lại, ghi `audit_entries`, tombstone tức thì + hard-delete `<=7d` + xuất canonical 4-key deletion ledger (`<=1024B`, `0` PII) + replay sau restore, `0` PII trong stdout/log/error; quét router xác nhận chính xác **`45/45` OpenAPI ops** và **`0` route thừa** (`0` `/lab/*`, `0` `DELETE /api/v1/admin/leads/{id}`). | `reports/raw/w2-full45-cli-delete-<runId>/receipt.json` |

- **`GATE-G2` (Independent Review Gate):** Reviewer độc lập xác nhận `45/45` OpenAPI operations PASS AJV strict validation trên cả Node SQLite & Workers Miniflare, không có endpoint ngoài hợp đồng, và CLI xóa Lead đáp ứng đủ bảo mật/nghiệp vụ.

---

### Wave 3 — Public Monograph SSR, SEO & Solo Admin Atelier UI (`DEL-04`, `DEL-05`)

| Task ID | Phụ thuộc | Mapping (`SoW` / `DoD` / `Req`) | Allowed Paths | Kiểm thử Nghiệm thu & Negative Cases | Bằng chứng Bàn giao |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`TASK-W3-01`**<br>Public Monograph SSR, Comparator & SEO Routes | `GATE-G2` | `SOW-F01`, `DEL-04` · `DOD-L2-01, 02, 09` · `FR-01..03`, `NFR-01, 02, 07`, `DESIGN.md` | `packages/web/public/**`, `packages/web/shared/**`, `workers/app/routes/ssr-public.ts` | Render `GET /`, `GET /du-an/:slug`, `GET /sitemap.xml`, `GET /robots.txt`, `/assets/*`; grep `0` `font-mono`/`Cormorant`/`JetBrains`/`monospace`, `0px` radius, `0` tiền tố số; test `NFR-02` (tắt JS vẫn đọc đủ nội dung, WebP `srcset`/`sizes`, Hero không `loading="lazy"`); test `FR-03` comparator chuột/cảm ứng/phím & ẩn khi thiếu cặp. | `reports/raw/w3-public-ssr-<runId>/receipt.json` |
| **`TASK-W3-02`**<br>Login Gate & Solo Admin Atelier UI | `TASK-W3-01` | `SOW-F02..F08`, `DEL-04` · `DOD-L2-03..09` · `FR-04..13`, `NFR-01`, `DESIGN.md` | `packages/web/admin/**`, `workers/app/routes/ssr-admin.ts` | Đủ màn hình `/admin` (Login Gate + Workspace: Hồ sơ, Soạn bài + cảnh báo đổi slug, Import CSV 2 bước, Media, Trang chủ 5 sections, Inbox, Khái toán có nút `Lưu & Duyệt bật ngay`, Preview `noindex`); bảo toàn dữ liệu đang nhập trong RAM khi hết phiên (`0` PII/token trong `localStorage`). | `reports/raw/w3-admin-ui-<runId>/receipt.json` |
| **`TASK-W3-03`**<br>Playwright E2E, Visual Consistency & `WCAG 2.2 AA` | `TASK-W3-02` | `DEL-05` · `DOD-L2-01..04, 09` · `FR-01..13`, `NFR-01, 02, 07` | `verification/e2e/**` | Playwright E2E trọn luồng trên desktop (`>1024px`), tablet (`<=1024px`), mobile (`<=768px`: kiểm tra cố định header `82px`, container `1420px`, section padding `96px`/`64px`); `axe-core` `WCAG 2.2 AA` đạt `0` vi phạm nghiêm trọng/trung bình trên cả 4 surfaces. | `reports/raw/w3-e2e-wcag-<runId>/receipt.json` |

- **`GATE-G3` (Independent Review Gate):** Reviewer độc lập kiểm tra giao diện trực quan theo `DESIGN.md`, kết quả `axe-core` `WCAG 2.2 AA` và toàn bộ luồng E2E không-JS / có-JS.

---

### Wave 4 — Ma trận ASVS 5.0.0, Runbooks & Free-Tier Edge Staging (`DEL-05`, `DEL-06`, `DEL-07`)

| Task ID | Phụ thuộc | Mapping (`SoW` / `DoD` / `Req`) | Allowed Paths | Kiểm thử Nghiệm thu & Negative Cases | Bằng chứng Bàn giao |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`TASK-W4-01`**<br>ASVS 5.0.0 L1/L2 Matrix, Configs & 3 Runbooks | `GATE-G3` | `DEL-05..07` · `DOD-L3-06`, `DOD-L5-03` · `NFR-05, 06, 09`, `TDD §H, §OWASP` | `docs/runbooks/**`, `docs/security/ASVS-5.0-MATRIX.md`, `workers/app/wrangler.*.toml`, `verification/security/**` | Hoàn thiện bảng ánh xạ từng `ASVS 5.0.0 Requirement ID` (`V2–V8`, `V11–V14` + `Top 10:2025`) tới file TS & test; chạy SBOM/dependency/secret scan (`0` lỗ hổng High/Critical, `0` secret lộ); hoàn thiện 3 runbooks (CLI xóa Lead, khôi phục Admin, DR D1+R2). | `reports/raw/w4-asvs-security-<runId>/receipt.json` + `docs/security/ASVS-5.0-MATRIX.md` |
| **`TASK-W4-02`**<br>Ephemeral Free-Tier Edge Staging (`DOD-L4-01`) | `TASK-W4-01` | `DEL-05` · `DOD-L4-01`, `DOD-L4-03` · `W3/W4 Slice` | `verification/staging/**`, `reports/raw/w4-ts-staging-*/**` | Deploy bản build Production TS lên tài nguyên tạm `kgx-ts-stage-<stamp>-*` (Workers Free + D1 + KV), PASS đủ `GATE-1..7` (bao gồm kiểm tra `45` ops cơ bản, SSR, cookie `kgx_sid`, `20MB` multipart, D1+KV restore replay, `PRODUCTION_MODE=true -> 503` và CPU `<= 10ms`) kèm `cleanup.status === "VERIFIED"`. | `reports/raw/w4-ts-staging-<runId>/receipt.json` |

- **`GATE-G4` (Independent Review + Owner Prerequisite Gate `BLK-C` & `BLK-D`):** Reviewer độc lập duyệt `ASVS-5.0-MATRIX.md` & staging receipt; **chờ `ProjectOwner` mở `BLK-C` (bật `R2`, `Images`, `Cloudflare Access + IdP MFA`, `Resend`) và cung cấp `BLK-D` (Privacy Notice, dữ liệu/bản quyền ảnh thật)** trước khi bước sang Wave 5.

---

### Wave 5 — Full-Cloud Integration, SLO `TD-04`, DR `D1+R2` & Release Gate (`DEL-05`, `DEL-07`)

| Task ID | Phụ thuộc | Mapping (`SoW` / `DoD` / `Req`) | Allowed Paths | Kiểm thử Nghiệm thu & Negative Cases | Bằng chứng Bàn giao |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`TASK-W5-01`**<br>Full-Cloud Providers & Visual/EXIF Audit | `GATE-G4` (`BLK-C` closed) | `DEL-05` · `DOD-L2-05, 06, 08`, `DOD-L4-02` · `TD-02, TD-03`, `BM-03` | `verification/full-cloud/**`, `reports/raw/w5-full-cloud-*/**` | Chạy `--require-full-cloud` với `0` mock: R2 private + Images sinh 4 WebP `q80` strip EXIF/GPS giữ alpha + chấm visual mù (`BM-03`); trình duyệt thật qua Cloudflare Access + IdP MFA login/logout/revoke; Resend live delivery (SPF/DKIM/DMARC) + fault handling. | `reports/raw/w5-full-cloud-<runId>/receipt.json` |
| **`TASK-W5-02`**<br>Benchmark `BM-01..10` (`TD-04`/`TD-05`) & DR `D1+R2` `14d` | `TASK-W5-01` & `BLK-D` closed | `DEL-05, 07` · `DOD-L4-03..06`, `DOD-L5-01..03` · `TD-04`, `TD-05`, `NFR-05, 10` | `verification/benchmark/**`, `reports/raw/w5-slo-dr-*/**` | Chạy đủ protocol `BM-01..08` từ vùng đo chuẩn (`>= 3` lượt sau `2` phút warm-up: `BM-01 <= 500ms`, `BM-05 <= 1s`, `BM-02 LCP <= 2.5s / CLS <= 0.1`, `GET <= 200ms`, `write <= 350ms`, `success >= 99.9%`/trial, CPU `<= 10ms`, headroom `>= 30%` trong gói `$0/tháng`); diễn tập backup/restore sạch `D1 + R2` (`BM-09`: `RPO <= 24h`, `RTO <= 4h`, replay deletion ledger, revoke sessions, 0 email lặp) và diễn tập vận hành `BM-10`. | `reports/raw/w5-slo-dr-<runId>/receipt.json` |

- **`GATE-G5` (Final Independent Audit & `ProjectOwner` `Production GO` Gate — `DOD-L5-01..04`):** Independent Reviewer kiểm toán đủ `29/29` tiêu chí kỹ thuật/nội dung đạt `PASS`; trình `ProjectOwner` ký phê duyệt văn bản cập nhật `reports/KGX-GO-NOGO.md` từ `NO-GO` sang `GO` trước khi cho phép bật `productionEnabled = true`.

---

## Risks And Recovery (Rollback & Cleanup Procedures)

1. **Quy trình Cleanup Bắt buộc cho Mọi Lượt Spike / Staging (`TASK-P0-01`, `TASK-W4-02`, `TASK-W5-01..02`):**
   - Chỉ tạo tài nguyên mang tiền tố riêng kèm timestamp (`kgx-spike-<stamp>-*` hoặc `kgx-ts-stage-<stamp>-*`).
   - Trước khi chạy phải snapshot danh sách `5` Workers và `2` D1 hiện hữu (`kgx-atelier-db`, `oopsla-db`, v.v.); khối `finally` bắt buộc xóa sạch Worker, D1, KV/R2 prefix vừa tạo, xóa file cấu hình tạm và gọi lại Cloudflare API xác nhận `workerAbsent && databaseAbsent && kvAbsent && protectedResourcesPreserved`. Nếu bất kỳ bước xóa nào lỗi, script phải exit khác `0` và báo động ngay để xử lý.
2. **Quy trình Rollback Ứng dụng & Database (`TDD §E.8, §H.2, §H.4`):**
   - Không chạy `DROP TABLE` hay script seed phá hủy trong luồng deploy; mọi migration mới phải tương thích ngược trong cửa sổ chuyển đổi và có bản sao lưu `D1 + R2` xác nhận checksum trước khi chạy.
   - Rollback code sử dụng version Worker đã pin liền trước; nếu cần phục hồi dữ liệu từ backup, bắt buộc kích hoạt `restore_barriers`, chạy `verifyAndReplayRestore` đối chiếu external KV Trust Anchor, replay toàn bộ deletion ledger, thu hồi toàn bộ `sessions` và đối soát `provider_intents` trước khi mở lại lưu lượng.
3. **Xử lý Khi Chạm Trần Kỹ thuật Gói `$0/tháng` (`BLK-A`):**
   - Nếu `TASK-P0-01` hoặc `TASK-W5-02` chứng minh giới hạn vật lý của Workers Free (`10ms` CPU) hoặc D1 Free không thể đáp ứng sau khi đã áp dụng mọi tối ưu hợp lệ trong baseline, Agent **dừng ngay tại cổng**, giữ nguyên `TD-05` & `NO-GO`, và lập báo cáo định lượng trình `ProjectOwner` quyết định.

## Progress

- [x] Khóa baseline `docs/SCOPE_OF_WORK.md` (`v1.0.2`) và `docs/DEFINITION_OF_DONE.md` (`v1.0.2`).
- [ ] `ProjectOwner` phê duyệt bản Execution Plan này để mở khóa `TASK-P0-01`.
- [ ] `TASK-P0-01` & `GATE-G0`: Workers Free & D1 Quota Technical Spike + Independent Review + Owner Gate.
- [ ] `Wave 1` (`TASK-W1-01..03`) & `GATE-G1`: Core TypeScript, Migrations & `DV-01..22`.
- [ ] `Wave 2` (`TASK-W2-01..04`) & `GATE-G2`: Strict `45/45` OpenAPI Operations & Internal CLI Lead Deletion.
- [ ] `Wave 3` (`TASK-W3-01..03`) & `GATE-G3`: Public Monograph SSR, Solo Admin UI, `DESIGN.md` & `WCAG 2.2 AA`.
- [ ] `Wave 4` (`TASK-W4-01..02`) & `GATE-G4`: ASVS 5.0.0 L1/L2 Matrix, Runbooks & Free-Tier Edge Staging.
- [ ] `Wave 5` (`TASK-W5-01..02`) & `GATE-G5`: Full-Cloud Providers, `BM-01..10` (`TD-04`/`TD-05`), DR `D1+R2` & Owner `Production GO`.

## Decisions

- `2026-11-16`: `ProjectOwner` chốt cơ chế xóa Lead qua **CLI/Runbook vận hành nội bộ**, giữ nguyên đúng `45` operations của `openapi.json` `v2.0.0` (không mở `DELETE /api/v1/admin/leads/{id}`).
- `2026-11-16`: `ProjectOwner` chốt giữ nguyên `TD-05` ngân sách `$0/tháng` (chưa duyệt Workers Paid hay dịch vụ tính phí); đặt Technical Spike kiểm chứng Workers Free CPU & D1 write quota ở Phase 0 trước khi code toàn bộ ứng dụng.
- `2026-11-16`: Khóa `SCOPE_OF_WORK.md` `v1.0.2` và `DEFINITION_OF_DONE.md` `v1.0.2` làm căn cứ nghiệm thu duy nhất cho toàn bộ các wave trong kế hoạch này.

## Validation

- **Focused proof (Phase 0):** `reports/raw/spike-w0-<runId>/receipt.json` (`cpuTimeP95/P99 <= 10ms`, `D1 writes <= 35k/ngày` ở tải `70k req/ngày`, `cleanup.status === "VERIFIED"`).
- **Integration & E2E proof (Waves 1–4):** `45/45` AJV OpenAPI strict conformance, `22/22` `DV` scenarios, CLI Lead Deletion + restore replay suite, Playwright SSR/no-JS/comparator & `axe-core` `WCAG 2.2 AA`, `ASVS-5.0-MATRIX.md`, Free-tier Edge Staging `GATE-1..7`.
- **Full-Cloud Release proof (Wave 5):** `--require-full-cloud`, `BM-01..10` (`TD-04` + `TD-05` `>= 30%` headroom), coordinated `D1 + R2` `14d` DR drill (`RPO <= 24h`, `RTO <= 4h`), `g8s doctor` / `--anti-pattern-catalog` / `--tdd-trap-check` và phê duyệt `Production GO` của `ProjectOwner`.

## Result

Pending execution — hiện đang dừng ở bước chờ `ProjectOwner` phê duyệt Kế hoạch Triển khai trước khi chạy `TASK-P0-01`.

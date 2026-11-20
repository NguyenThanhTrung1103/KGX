# KGX — Kiến trúc Workers/Hono + D1 (TDD v2.2 Post-Readiness Baseline)

> **Tài liệu mô tả (ADR 2026-11-16, Normative Source Rule):** tài liệu này phản ánh kiến trúc và hành vi của `sandbox-lab/`. Nó **không phải nguồn chuẩn** cho ngưỡng, quy tắc hay contract. Nguồn chuẩn: SDD v1.3, DDD v1.1, TDD v2.3 FINAL, `docs/contracts/*`, `docs/decisions/*`.

> **Trạng thái hiện hành (Cập nhật 15/11/2026):**
> - **Design Baseline:** TDD v2.2 FINAL ([P01–P12 đã duyệt](decisions/2026-11-15-readiness-p01-p12-approved.md), [TD-02–05 đã duyệt](decisions/2026-11-15-tdd-auth-providers-slo.md), [ADR Workers/Hono + D1](decisions/2026-11-15-workers-hono-d1-conditional.md)).
> - **Local Multi-Runtime & Scenario Readiness:** **COMPLETE** trên Node SQLite, Bun và Cloudflare Workers/Miniflare D1/R2/KV (`9/9` test suites PASS; `SCEN-01..11` + lỗ hổng trust-boundary `sendBudgetPlan` đã được đóng và kiểm chứng bằng harness tự động).
> - **Free-Tier Cloud Staging (`[S]`):** Đã diễn tập trên Cloudflare Workers + D1 + KV thật (`GATE-1..7 PASS`, `cleanup VERIFIED`, `headroom >= 59%` trên toàn bộ quota ngày).
> - **Release Verdict:** **Production `NO-GO`** (`readinessProfile.productionEnabled === false`). Các phụ thuộc external (`R2` Dashboard enablement `10042`, `Images` binding, `Cloudflare Access` live org, `Resend` live key) chưa bật và `KGX-EN02` (Free-tier `10ms` CPU P99 dưới tải hỗn hợp/cold-isolate `23.492ms–48.132ms`) vẫn mở trước khi xin Owner duyệt GO/NO-GO.

- **Bản đồ tài liệu:** [docs/README.md](README.md)
- **Kiến trúc tương tác (Atlas v3):** [Architecture Atlas v3 — 10 sơ đồ post-readiness](diagrams/kgx-workers-d1-v3/index.html) ([tài liệu build & grounding](diagrams/kgx-workers-d1-v3/README.md))
- **Lịch sử thiết kế được bảo toàn:** [Architecture v2.1 snapshot](history/KGX-ARCHITECTURE-v2.1.md) · [Atlas v2 snapshot](diagrams/kgx-workers-d1-v2/index.html)
- **Báo cáo hoàn thiện & OWASP Gate:** [KGX-READINESS-COMPLETION-REPORT.md](../reports/KGX-READINESS-COMPLETION-REPORT.md) · [Go/No-Go Register](../reports/KGX-GO-NOGO.md)

---

## 1. Quy ước mức bằng chứng trên kiến trúc & sơ đồ

| Nhãn | Ý nghĩa | Ranh giới suy diễn |
|---|---|---|
| **L** | Verified Local / Multi-runtime (Node SQLite, Bun, Workers Miniflare D1) | Chứng minh hành vi nghiệp vụ, bảo mật, SQL atomic plan & recovery trong sandbox/test harness |
| **S** | Verified Free-Tier Cloud Staging (Cloudflare Workers + D1 + KV + GraphQL) | Chứng minh hành vi trên Edge thật (`GATE-1..7 PASS`: errors, RS256 JWKS, HMAC rate-limit, streaming multipart, D1+KV restore drill, `KGX-EN01` fail-closed `503`), đo CPU/headroom thực tế với 100% cleanup |
| **P** | Production Target Adapter / Cloud Binding | Thiết kế composition đích sử dụng Cloudflare Access, R2 private bucket, Images binding, Resend, D1 cloud |
| **G** | Open Release Gate (W3/W4) | Chưa được phép bật production (`productionEnabled: false`, `NO-GO`) cho tới khi bật external bindings & đạt CPU/load SLO |

---

## 2. Inventory module hiện thực & ranh giới phụ thuộc (`sandbox-lab/`)

Hệ thống được tổ chức theo mô hình **Modular Monolith** một ứng dụng Worker với ranh giới pure Web-API (không phụ thuộc `node:*` hay `Buffer` trong runtime path để bundle trực tiếp bằng `esbuild platform: 'browser'` cho Workers isolate):

| Lớp | File nguồn | Exports & Trách nhiệm chính | Mức bằng chứng |
|---|---|---|---|
| **HTTP Entrypoint** | [core.mjs](../sandbox-lab/core.mjs) | Hono router, global security headers (`no-store`, `nosniff`, CSP `default-src 'none'`), map `DomainError` + `Retry-After` (429/503), mount `/lab/*` + readiness + production composition | **L** |
| **Adapters / Runtimes** | [worker.mjs](../sandbox-lab/worker.mjs), [cloud-adapters.mjs](../sandbox-lab/readiness/cloud-adapters.mjs), [server.mjs](../sandbox-lab/server.mjs), [sqlite-adapter.mjs](../sandbox-lab/sqlite-adapter.mjs), [transport.mjs](../sandbox-lab/transport.mjs) | Cloudflare Workers D1/R2/KV/Images/Resend adapters, fail-closed `PRODUCTION_MODE` guard (`503 UNSAFE_AUTH_COMPOSITION`), Node HTTP/SQLite adapter, bounded UTF-8 body reader, strict UUID check | **L / S** |
| **Readiness Runtime** | [integration.mjs](../sandbox-lab/readiness/integration.mjs), [profile.mjs](../sandbox-lab/readiness/profile.mjs) | `createReadinessRuntime`, `mountReadiness`; xác minh migration markers `M-001..M-003` (`assertReady`, `assertFullReady`), nối `rateLimiter`, `productionConfig`, `createBoundedOrchestrator` | **L** |
| **Admin Auth & Gateway** | [admin-composition.mjs](../sandbox-lab/readiness/admin-composition.mjs), [access-verifier.mjs](../sandbox-lab/readiness/access-verifier.mjs), [guards.mjs](../sandbox-lab/readiness/guards.mjs) | `assertSafeProductionAuthConfig` (fail-closed nếu bật bypass/HTTP issuer), `mountProductionComposition`: `/api/v1/auth/{csrf,login,me,logout}`, `/api/v1/admin/*` (Access RS256 JWKS + `allowedSubjects` `403 ACCESS_FORBIDDEN` + DB `sessions` + Origin + `X-CSRF-Token` + alternate-host deny), `/api/v1/public/estimator*` fail-closed `EMPTY_REGISTRY`, `/media/:id` & `/media/:id/:profile` private variant gateway | **L** (local JWK & in-memory R2 store) / **G** (live Access & R2) |
| **Edge Abuse Guard (P12)** | [rate-limiter.mjs](../sandbox-lab/readiness/rate-limiter.mjs) | `extractTrustedClientIp`, `createPublicRateLimiter`: bỏ qua hoàn toàn `X-Forwarded-For` / `X-Real-IP`, chỉ tin `CF-Connecting-IP` (chuẩn hóa IPv6 `/64` + IPv4-mapped IPv6), hash HMAC-SHA256 trước khi lưu `rate_limit_windows`; gộp cleanup `DELETE ... LIMIT 10` vào cùng `db.batch()`; cưỡng chế atomic `10/10s` + `60/1m` public read và `3/10m` + `10/day` + `10/10s` public lead (`429 Retry-After`, miễn trừ `idempotencyKey` replay đã commit) | **L / S** |
| **Domain Core & Ledger** | [service.mjs](../sandbox-lab/readiness/service.mjs) | `ReadinessService`, `DomainError`: transaction-assertion `batch()` atomic plans (`uploadReserve`, `checkpointObject`, `ready`, `attach`, `unpublish`, `mark`, `sweep`, `gcObject`, `finalize`, `submitLead`, `claim`, `beginSend`, `sendBudgetPlan`, `dispatchEmail`, `finishSend`, `tombstone`, `hardDelete`, `replayDeletion`) | **L** |
| **Streaming Multipart & Image Guard** | [multipart.mjs](../sandbox-lab/readiness/multipart.mjs) | `parseStreamingMultipartUpload` (streaming `ReadableStream`, native `haystack.indexOf` boundary scan, chặn non-CRLF preamble smuggling & duplicate `Content-Disposition`, 20.000.000B file / 20.065.536B envelope / 16.384B headers / 255B filename / 70-char boundary / 1 `file` part / hủy reader khi vượt ngưỡng hoặc quá 10s idle / 60s wall), `inspectImageHeader` (từ chối GIF/APNG `acTL`/animated WebP `ANIM`/`ANMF`/truncated `415`, chặn axis > 16.384px & > 40MP `413`) | **L / S** |
| **Storage Admission & Pipeline** | [storage-admission.mjs](../sandbox-lab/readiness/storage-admission.mjs), [media-pipeline.mjs](../sandbox-lab/readiness/media-pipeline.mjs) | `reserveMediaUploadQuota`, `settleMediaUploadQuota` (52MB `ACCOUNT_STORAGE` + 4 `IMAGES_MONTH` transforms, backup multiplicity factor, trần 7GB headroom / 3.500 transforms), `ingestMultipartMedia` (`PUT_UNKNOWN` trước R2 `put` → `VERIFIED`), `processMediaGenerationJob` (4 profile WebP q80 `w480..w2400` tuần tự, resume cùng object key, `IMAGES` `provider_intents` với `auto_retry_until = NULL`) | **L** (local transformer & memory store) / **G** (live R2/Images) |
| **CSV v1 & Controlled Remote Fetch** | [csv-import.mjs](../sandbox-lab/readiness/csv-import.mjs) | `parseCsvV1Text` (đủ 23 cột chuẩn `projects-import-v1.csv`, <= 5MiB, <= 500 dòng), `uploadAndValidateCsvImport` (cấp `IMPORT` `asset_work_pins` atomically khi `VALIDATED`), `confirmCsvImportBatch` (nhả pin theo dòng khi commit), `fetchControlledRemoteImage` (allowlist, tối đa 3 redirects, timeout 20s, chặn private/loopback/link-local/DNS-rebind SSRF, redact credentials) | **L** |
| **Bounded Orchestrator** | [orchestrator.mjs](../sandbox-lab/readiness/orchestrator.mjs) | `createBoundedOrchestrator`: kiểm restore barrier & `handlerVersion`; thu hồi có giới hạn các job `RUNNING` đã hết hạn (`lease_until <= now`); ưu tiên SLA xóa <= 7 ngày → `CONTACT_EMAIL` (**bắt buộc `{ requireAdmissionProof: true }`**) → `PROCESS_IMAGE` → `GC_MARK`/`GC_SWEEP` (chỉ mở khi `cutover_gates('GC_CUTOVER') == 'READY'`) | **L** |
| **Ledger, Restore Barrier & Backup** | [ledger-recovery.mjs](../sandbox-lab/readiness/ledger-recovery.mjs) | `validateCanonicalLedgerRecord` (khóa 4 key <= 1024B không PII), `exportDeletionLedgers` (ký HMAC-SHA256 + readback SHA-256 + `recovery_catalog_checkpoints` append-only + external trust anchor), `verifyAndReplayRestore` (chống rollback epoch, kiểm chứng đủ chain, replay idempotent, thu hồi session, đối soát `quotaFeed` độc lập), `captureBackupSet`, `expireBackupSet` (14 ngày + HEAD check trước khi nhả pin), `purgeExpiredLedgerRecords` (30 ngày + backup gate), `retireKeyVersion` | **L** (in-memory R2/anchor) / **G** (W3/W4 restore drill) |
| **Migrations, Backfill & Cutover** | [backfill.mjs](../sandbox-lab/readiness/backfill.mjs), [sql-splitter.mjs](../sandbox-lab/readiness/sql-splitter.mjs), [M-001](../sandbox-lab/readiness/migrations/M-next-readiness-001.sql), [M-002](../sandbox-lab/readiness/migrations/M-next-readiness-002-approved-profile.sql), [M-003](../sandbox-lab/readiness/migrations/M-next-readiness-003-full-readiness.sql) | `verifyAndRecordMigrations` (chặn tampered SQL), `assertHandlerCompatible` (chặn mixed-version `409`), `runPopulatedDbBackfillPage` (keyset backfill toàn bộ `media_assets` trước rồi mới scan `import_rows` tạo `IMPORT` pin trước khi mở `GC_CUTOVER='READY'`) | **L** |

---

## 3. Đóng lỗ hổng Trust-Boundary (`sendBudgetPlan`)

Trước lượt hoàn thiện này, `ReadinessService.sendBudgetPlan(intent, now)` trả về `[]` (coi như hợp lệ) nếu không tìm thấy hàng `quota_reservations` nào nhằm tương thích với các fixture test mức thấp gọi thẳng `submitLead({ quotas: [] })`. Điều đó tạo ra rủi ro trust-boundary nếu production orchestrator xử lý nhầm một `provider_intent` chưa qua cửa admission.

Cách đóng đã triển khai và kiểm chứng trong [service.mjs](../sandbox-lab/readiness/service.mjs) và [orchestrator.mjs](../sandbox-lab/readiness/orchestrator.mjs):
1. `beginSend(intent, token, options = {})`, `sendBudgetPlan(intent, now, options = {})`, và `dispatchEmail(intent, token, provider, options = {})` nhận cờ `options.requireAdmissionProof`.
2. Khi `options.requireAdmissionProof === true` và `quota_reservations` cho `intent.operation_key` rỗng, `sendBudgetPlan` **fail closed** ngay lập tức bằng `DomainError(503, 'MISSING_ADMISSION_RESERVATION')` và không bao giờ gọi `provider.send`.
3. `createBoundedOrchestrator` (gắn qua `runtime.tick` khi `useOrchestrator: true`) luôn truyền `{ requireAdmissionProof: true }` cho mọi `CONTACT_EMAIL` job. Các test fixture cũ không bật cờ này vẫn tiếp tục hoạt động để không phá backward-compatibility của test harness Wave 1.

---

## 4. Schema & Chuỗi Migrations (`schema.sqlite.sql` → `M-001..M-003`)

- **[schema.sqlite.sql](contracts/schema.sqlite.sql):** Giữ nguyên bảng canonical (`admin_users`, `sessions`, `project_categories`, `projects`, `media_assets`, `media_variants`, `project_media`, `homepage_sections`, `homepage_media_refs`, `homepage_project_refs`, `estimator_settings`, `leads`, `lead_estimates`, `import_batches`, `import_rows`, `background_jobs`, `audit_entries`, `command_receipts`, `rate_limit_windows`, `transaction_assertions`).
- **[M-next-readiness-001.sql](../sandbox-lab/readiness/migrations/M-next-readiness-001.sql):** Bổ sung `asset_generations`, `asset_objects` (trigger `object_key_immutable`), `asset_operation_journal`, `asset_work_pins`, `gc_candidates`, `quota_windows`, `quota_reservations`, `provider_intents` (constraint `IMAGES` buộc `auto_retry_until IS NULL`, `RESEND` khi `CALL_STARTED/UNKNOWN/CONFIRMED` buộc có `first_attempt_at` & `auto_retry_until`), `provider_attempts`, `job_outbox_checkpoints`, `maintenance_checkpoints`, `lead_deletion_requests`, `lead_suppressions`, `ledger_exports` (trigger allowlist đúng 4 key JSON), `readiness_backup_sets`, `backup_asset_pins`, `readiness_migrations`.
- **[M-next-readiness-002-approved-profile.sql](../sandbox-lab/readiness/migrations/M-next-readiness-002-approved-profile.sql):** Khóa profile thiết kế `APPROVED_DESIGN_PROFILE` (`production_enabled = 0`) với thông số đã duyệt TD-05 & P01–P12.
- **[M-next-readiness-003-full-readiness.sql](../sandbox-lab/readiness/migrations/M-next-readiness-003-full-readiness.sql):** Bổ sung `readiness_migration_checksums`, `cutover_gates`, `key_versions`, `ledger_export_signatures`, `recovery_catalog_checkpoints` (cùng triggers `recovery_checkpoints_no_update`/`delete` bảo đảm append-only), `restore_barriers`, `backup_objects`, index `backup_objects_state`.

---

## 5. Bảo mật theo 7 nhóm OWASP & Fail-Closed Defaults

| Nhóm kiểm soát | Cơ chế triển khai & xác minh |
|---|---|
| **1. Authentication & Access** | RS256 JWKS signature/issuer/audience/expiry + allowlist `sub` (`403 ACCESS_FORBIDDEN`); pre-provisioned active `admin_users` (không auto-signup); `assertSafeProductionAuthConfig` chặn HTTP issuer hoặc `allowTestBypass=true`. |
| **2. Session & CSRF/Origin** | Session lưu D1 `sessions` bằng SHA-256 token hash; cookie `HttpOnly; SameSite=Lax; Secure`; `GET /api/v1/auth/csrf` phát pre-session token không tự mở session; mọi mutation kiểm cặp `Origin` + `X-CSRF-Token` + DB session; `POST /logout` revoke session và trả `/cdn-cgi/access/logout`; `verifyAndReplayRestore` thu hồi toàn bộ active sessions. |
| **3. Injection & Input Schema** | 100% prepared SQL (`?`) + `transaction_assertions` + triggers SQLite/D1; bounded JSON/CSV readers; canonical 4-key deletion ledger trigger chặn rò rỉ PII; `estimator` giữ OFF (`EMPTY_REGISTRY`) khi chưa cấu hình registry duyệt. |
| **4. Upload & Image Safety** | Streaming multipart parser cắt sớm vượt `20.000.000B` và hủy `ReadableStream` (`reader.cancel()`); `inspectImageHeader` từ chối GIF, APNG (`acTL`), animated WebP (`ANIM`/`ANMF`), file cụt (`415`), axis > `16.384px` / > `40MP` (`413`). |
| **5. SSRF & Network Egress** | `fetchControlledRemoteImage` chỉ nhận `https:`, host trong allowlist, tối đa 3 redirects, timeout 20s, kiểm DNS/IP từng hop chặn loopback/private/link-local (`169.254.169.254`, `127.0.0.1`), không truyền credentials khi redirect và redact thông tin nhạy cảm trong log/lỗi. |
| **6. Edge Rate Limiting & DoS** | `createPublicRateLimiter` bỏ qua `X-Forwarded-For` / `X-Real-IP`, chuẩn hóa `CF-Connecting-IP` IPv6 `/64`, HMAC-SHA256 trước khi ghi D1; chặn `429 Retry-After` khi vượt ngưỡng đọc (`10/10s`, `60/1m`) hoặc lead (`3/10m`, `10/ngày`); bounded orchestrator (`pageSize <= 10`, `externalUnits <= 1`). |
| **7. Privacy & Recovery** | `/media/:id/:profile` chỉ phân phối WebP `w480..w2400` cho asset đang gắn `PUBLISHED` project hoặc `homepage_media_refs` với `Cache-Control: no-store`, luôn `404` với `SOURCE`; SLA xóa lead <= 7 ngày; backup retention 14 ngày; ledger retention 30 ngày & replay chống rollback với external trust anchor. |

---

## 6. Ranh giới chuyển tiếp Production (W1–W4) — Kết quả Staging `[S]` & Vì sao vẫn `NO-GO`

Hoàn thiện local readiness (`9/9` suites PASS) và diễn tập Cloudflare Free-tier Staging (`[S]`, run `2026-11-15T16-10-58-152Z`: `GATE-1..7 PASS`, `cleanup VERIFIED`) đã xác minh phần mềm trên Edge thật cho: HTTP error envelopes & `no-store` (`GATE-1`), cold/warm RS256 JWKS/CSRF/logout (`GATE-2`), `CF-Connecting-IP` HMAC rate-limiter & idempotent lead (`GATE-3`), streaming multipart 256KiB PNG + reject guards (`GATE-4`), D1+KV ledger export / anti-rollback / restore replay (`GATE-5`), và `PRODUCTION_MODE=true` fail-closed `503 UNSAFE_AUTH_COMPOSITION` (`GATE-7`).

Tuy nhiên dự án **vẫn `NO-GO` cho production** (`readinessProfile.productionEnabled === false`) vì hai nhóm cổng còn mở:
1. **External Cloud Prerequisites (`BLOCKED_EXTERNAL_PREREQUISITE`):** `R2` chưa bật qua Cloudflare Dashboard (`403/10042`), `Images` binding (`403/10000`), `Cloudflare Access` live org (`403/10000`, `appsCount: 0`), `Billing` profile (`403/10000`), và `Resend` live (`MISSING_ENV_SECRET: RESEND_API_KEY`).
2. **W3/W4 CPU & Full-Cloud Load (`KGX-EN02`, `INT-SC1`, `INT-EN3`):** Dù burst public ấm trong `2026-11-15T16-10-58-152Z` đạt `burstCpuTimeMs` `p50=0.663ms`, `p99=0.756ms` (`n=2`, headroom `requests=91.56%`, `rowsRead=98.68%`, `rowsWritten=59.19%`), phép đo toàn phiên (`n=47`) ghi nhận `cpuTimeMs` `p95=30.057ms`, `p99=48.132ms` (và đợt burst hỗn hợp `2026-11-15T16-04-57-011Z` `n=19` ghi nhận `p99=23.492ms` > `10ms` Free limit). Cần Paid Workers / load test toàn phần cùng R2 + Images + Resend thật trước khi xin Owner ký duyệt Go/No-Go mới.

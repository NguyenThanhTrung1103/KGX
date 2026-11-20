# KGX — Báo cáo Hoàn thiện Local Readiness, Bảo mật OWASP 7 Nhóm & Đóng Kiến trúc (v2.2)

> **Tóm tắt điều hành (Cập nhật 2026-11-15):**
> - **Design Baseline:** [TDD v2.2 FINAL](../docs/TDD.md) và [P01–P12 đã duyệt](../docs/decisions/2026-11-15-readiness-p01-p12-approved.md) giữ nguyên toàn vẹn.
> - **Local Multi-Runtime & Scenario Readiness:** **HOÀN TẤT (`NOT_IMPLEMENTED = 0`)** trên Node SQLite, Bun và Cloudflare Workers/Miniflare D1/R2/KV — đóng đủ **11/11** hạng mục `NOT_IMPLEMENTED` từ [KGX-AI-HANDOFF.md](KGX-AI-HANDOFF.md), đóng lỗ hổng trust-boundary **`sendBudgetPlan`**, và xử lý xong `SCEN-01..11` ([KGX-W3-W4-SCENARIO-EDGE-CASES.md](KGX-W3-W4-SCENARIO-EDGE-CASES.md)).
> - **Aggregate Verification:** **9/9 suites PASS (`0 FAIL`)** tại [post-integration-audit receipt](raw/post-integration-audit-2026-11-15T16-17-37-917Z/receipt.json) (`runId: 2026-11-15T16-17-37-917Z`, `unchanged: true`), bao gồm **22/22 checks PASS** trong [readiness-complete receipt](raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) và **11/11 checks PASS** trong [w3-w4-scenario receipt](KGX-W3-W4-SCENARIO-LATEST.json).
> - **Free-Tier Cloud Staging (`GATE-1..7`):** **`PASS_STAGING_GATES`** (`7/7 PASS`, `cleanup VERIFIED`) tại [KGX-W3-W4-STAGING-REPORT.md](KGX-W3-W4-STAGING-REPORT.md) (`runId: 2026-11-15T16-10-58-152Z`).
> - **Release Verdict:** **Production `NO-GO`** (`readinessProfile.productionEnabled === false`). Kết quả staging Free-tier vẫn giữ `NO-GO` do chưa bật external bindings (`R2` 10042, `Images` 403, `Access` appsCount=0, `Resend` missing key) và `KGX-EN02` (CPU P99 hỗn hợp/cold-isolate `23.492ms–48.132ms` > `10ms` Free limit).

---

## 1. Hoàn thiện 11 Hạng mục Gap & Đóng Lỗ hổng `sendBudgetPlan`

Từ bàn giao ban đầu trong [KGX-AI-HANDOFF.md](KGX-AI-HANDOFF.md) (`11 NOT_IMPLEMENTED` + rủi ro trust-boundary `sendBudgetPlan`), toàn bộ logic thuần JS/SQL/HTTP/security đã được triển khai trong `sandbox-lab/readiness/` (với migration [M-003](../sandbox-lab/readiness/migrations/M-next-readiness-003-full-readiness.sql)) và kiểm chứng đồng thời trên **Node SQLite** và **Workers Miniflare D1**:

| ID Handoff | Scenarios Liên quan (`KGX-*`) | Module Triển khai | Bằng chứng `readiness-complete` (`22 PASS / 0 FAIL`) | Trạng thái |
|---|---|---|---|---|
| **INT-UT3** | `KGX-UT03`, `KGX-AU03`, `KGX-SC03` | [rate-limiter.mjs](../sandbox-lab/readiness/rate-limiter.mjs) | `extractTrustedClientIp` bỏ qua `X-Forwarded-For`/`X-Real-IP`, chuẩn hóa IPv6 `/64`, HMAC-SHA256 vào `rate_limit_windows`, `429 Retry-After`, miễn trừ idempotent replay (`INT-UT3` PASS x2) | `PASS_LOCAL` (Edge thật W3/W4) |
| **INT-IE3** | `KGX-IE01..03`, `KGX-IE05`, `KGX-EN03..04` | [multipart.mjs](../sandbox-lab/readiness/multipart.mjs) | `parseStreamingMultipartUpload` + `inspectImageHeader` kiểm byte/envelope/header/filename/boundary/extra parts/animation/axes/pixels trên cả 2 runtime (`INT-IE3` PASS x2) | `PASS_LOCAL` |
| **INT-IE4** | `KGX-IE03`, `KGX-EN03` | [multipart.mjs](../sandbox-lab/readiness/multipart.mjs) | Cưỡng chế 10s chunk idle và 60s upload wall deadline, gọi `reader.cancel()`, không promote `READY` và giữ journal an toàn (`INT-IE4` PASS x2) | `PASS_LOCAL` |
| **INT-SC2** | `KGX-SC02`, `KGX-BL02`, `KGX-BL05` | [storage-admission.mjs](../sandbox-lab/readiness/storage-admission.mjs) | `reserveMediaUploadQuota` / `settleMediaUploadQuota`: 52MB + 4 transforms + backup multiplicity + `>= 30%` headroom fail-closed (`INT-SC2` PASS x2) | `PASS_LOCAL` (Billing W4) |
| **INT-IN2** | `KGX-ST03`, `KGX-IN04` | [media-pipeline.mjs](../sandbox-lab/readiness/media-pipeline.mjs) | `ingestMultipartMedia` (`PUT_UNKNOWN` -> `VERIFIED`) + `processMediaGenerationJob` (4 WebP q80 tuần tự, crash-resume sau `w480` giữ nguyên key/checksum, settle đúng byte) (`INT-IN2` PASS x2) | `PASS_LOCAL` (Live R2/Images W3) |
| **INT-ST3** | `KGX-DI04` | [backfill.mjs](../sandbox-lab/readiness/backfill.mjs), [sql-splitter.mjs](../sandbox-lab/readiness/sql-splitter.mjs) | `verifyAndRecordMigrations`, `assertHandlerCompatible` (`409` mixed-version), `runPopulatedDbBackfillPage` hoàn tất toàn bộ `media_assets` trước khi quét `import_rows` tạo pin trước mở `GC_CUTOVER` (`INT-ST3` PASS x2) | `PASS_LOCAL` |
| **INT-ST4** | `KGX-DI03`, `KGX-EC04`, `KGX-CO01` | [ledger-recovery.mjs](../sandbox-lab/readiness/ledger-recovery.mjs) | `exportDeletionLedgers` (4-key `<= 1KiB` + HMAC + SHA-256 readback + `recovery_catalog_checkpoints` append-only + external anchor), `verifyAndReplayRestore` chống rollback & barrier (`INT-ST4-CO2` PASS x2) | `PASS_LOCAL` (Drill R2/D1 W3/W4) |
| **INT-CO2** | `KGX-DI03`, `KGX-EC04`, `KGX-CO01` | [ledger-recovery.mjs](../sandbox-lab/readiness/ledger-recovery.mjs), [service.mjs](../sandbox-lab/readiness/service.mjs) | Anti-rollback trust anchor, chứng minh chain đầy đủ, replay sau crash & promote pending projection an toàn (`INT-ST4-CO2` PASS x2 + [retest `INT-CO2`](raw/post-integration-retest-2026-11-15T14-11-14-173Z/receipt.json)) | `PASS_LOCAL` |
| **INT-CO3** | `KGX-CO02`, `KGX-CO04` | [ledger-recovery.mjs](../sandbox-lab/readiness/ledger-recovery.mjs) | `expireBackupSet` 14 ngày giữ pin khi HEAD `UNKNOWN`, `purgeExpiredLedgerRecords` 30 ngày tôn trọng active backup set, `retireKeyVersion` chặn active refs (`INT-CO3` PASS x2) | `PASS_LOCAL` |
| **INT-AU3** | `KGX-UT02`, `KGX-UT04`, `KGX-AU01..05`, `KGX-EN01`, `KGX-BL01`, `KGX-SC01`, `KGX-TM03` | [admin-composition.mjs](../sandbox-lab/readiness/admin-composition.mjs), [access-verifier.mjs](../sandbox-lab/readiness/access-verifier.mjs), [guards.mjs](../sandbox-lab/readiness/guards.mjs) | `mountProductionComposition`: Access RS256 JWKS + allowlist `403 ACCESS_FORBIDDEN`, DB `sessions`, pre-session `/api/v1/auth/csrf`, `Origin` + `X-CSRF-Token`, alternate-host deny, `/media/:id/:profile` gateway, `/api/v1/public/estimator*` `EMPTY_REGISTRY` (`INT-AU3` PASS x2) | `PASS_LOCAL` (Edge Access W3) |
| **INT-DI2** | `KGX-DI01`, `KGX-IN03` | [csv-import.mjs](../sandbox-lab/readiness/csv-import.mjs) | `parseCsvV1Text` đủ 23 cột + `uploadAndValidateCsvImport` cấp pin `IMPORT` chặn GC + `confirmCsvImportBatch` + `fetchControlledRemoteImage` chặn SSRF/private IP/credentials/redirects > 3 (`INT-DI2` PASS x2) | `PASS_LOCAL` |
| **TRUST-BOUNDARY (`sendBudgetPlan`)** | `KGX-SC04`, `KGX-BL03`, `KGX-EC04` | [orchestrator.mjs](../sandbox-lab/readiness/orchestrator.mjs), [service.mjs](../sandbox-lab/readiness/service.mjs) | `createBoundedOrchestrator` luôn truyền `{ requireAdmissionProof: true }` xuống `dispatchEmail`/`beginSend`/`sendBudgetPlan`; bare intent không có `quota_reservations` bị chặn `503 MISSING_ADMISSION_RESERVATION` và không bao giờ gọi provider. Đồng thời `runTick` chỉ reclaim `RUNNING` đã hết hạn `lease_until` để không cướp `PENDING` mới (`TRUST-BOUNDARY` PASS x2) | `CLOSED_LOCAL` |

Các lỗi harness/biên phát hiện trong quá trình xác minh đã được khắc phục triệt để trong [orchestrator.mjs](../sandbox-lab/readiness/orchestrator.mjs), [backfill.mjs](../sandbox-lab/readiness/backfill.mjs), [ledger-recovery.mjs](../sandbox-lab/readiness/ledger-recovery.mjs) và [complete-checks.mjs](../sandbox-lab/readiness/complete-checks.mjs), giữ nguyên backward-compatibility của toàn bộ test Wave 1 trước đó.

---

## 2. Kết quả Kiểm chứng Đa Runtime (9/9 Suites PASS) & Staging (`GATE-1..7`)

Aggregate cuối chạy từ root workspace qua `node --no-warnings sandbox-lab/post-integration-audit-run.mjs` ghi nhận **9/9 suites PASS, 0 FAIL, `unchanged: true`**:

| # | Suite Script | Kết quả Chi tiết | Raw Receipt (`runId`) |
|---|---|---|---|
| 1 | `wave1-deterministic-test.mjs` | `Node-inprocess-SQLite`: **34 PASS / 0 FAIL**; `Workers-Miniflare-D1`: **34 PASS / 0 FAIL** (`BLOCKED_PENDING_OWNER: 0`) | [raw (`2026-11-15T14-10-19-903Z`)](raw/wave1-2026-11-15T14-10-19-903Z/receipt.json) |
| 2 | `readiness-entrypoint-test.mjs` | **82 PASS / 0 FAIL / 0 HARNESS_ERROR** (Node/Bun/Workers entrypoints, flag off/on/missing migration/profile) | [raw (`2026-11-15T14-10-20-237Z`)](raw/readiness-entrypoint-2026-11-15T14-10-20-237Z/receipt.json) |
| 3 | `readiness-policy-test.mjs` | **30 PASS / 0 FAIL** (JWKS bounded refresh, mandatory `iss`/`aud`/`sub` policy, skew, signature/body caps) | [raw (`2026-11-15T14-11-01-821Z`)](raw/readiness-policy-2026-11-15T14-11-01-821Z/receipt.json) |
| 4 | `post-integration-retest.mjs` | **28 PASS / 0 FAIL / 0 HARNESS_ERROR** (14 checks mỗi runtime: `Node-real-SQLite` & `Workers-Miniflare-D1`) | [raw (`2026-11-15T14-11-14-173Z`)](raw/post-integration-retest-2026-11-15T14-11-14-173Z/receipt.json) |
| 5 | `auth-regression.mjs` | **7/7 PASS** (`missing/empty/invalid/whitespace/wrong/correct` header config fail-closed) | Xem child stdout trong [aggregate](raw/post-integration-audit-2026-11-15T14-10-18-255Z/receipt.json) |
| 6 | `scenario-review-test.mjs` | `Node-inprocess-SQLite`: **26 PASS**; `Workers-Miniflare-D1`: **26 PASS** (legacy 48 baseline review giữ nguyên provenance) | [raw (`2026-11-15T14-11-10-916Z`)](raw/scenario-review-2026-11-15T14-11-10-916Z/receipt.json) |
| 7 | `auth-worker-regression.mjs` | **6/6 PASS** trên Cloudflare Workers bundle (`missing/empty/whitespace/wrong/correct`) | Xem child stdout trong [aggregate](raw/post-integration-audit-2026-11-15T14-10-18-255Z/receipt.json) |
| 8 | `readiness-complete-test.mjs` | **22 PASS / 0 FAIL / 0 HARNESS_ERROR** (`Node-real-SQLite`: 11/11; `Workers-Miniflare-D1`: 11/11; `unchangedDuringExecution: true`) | [raw (`2026-11-15T16-18-48-846Z`)](raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| 9 | `w3-w4-adapter-scenario-test.mjs` | **11 PASS / 0 FAIL** (`Node-real-SQLite` & `Workers-Miniflare-D1-R2-KV`: `SCEN-01..10`) | [latest](KGX-W3-W4-SCENARIO-LATEST.json) |
| Staging | `w3-w4-staging-gate.mjs` | **7/7 GATES PASS** (`GATE-1..7`, D1+KV restore drill, `cleanup.status: VERIFIED`) | [staging report](KGX-W3-W4-STAGING-REPORT.md) |

---

## 3. Đối soát 48-Case Audit & 46-Oracle Mapping

### 3.1 Bộ 48 Post-Integration Audit ([KGX-48-CASE-TEST-AUDIT.md](KGX-48-CASE-TEST-AUDIT.md) · [JSON](KGX-48-CASE-TEST-AUDIT.json) · [CSV](KGX-48-CASE-TEST-AUDIT.csv))

- **`PASS_LOCAL`: 40** (29 baseline local + 11 gap `INT-UT3`, `INT-IE3`, `INT-IE4`, `INT-SC2`, `INT-ST3`, `INT-ST4`, `INT-AU3`, `INT-DI2`, `INT-IN2`, `INT-CO2`, `INT-CO3` vừa đóng)
- **`PASS_DOCUMENT_CHECK`: 1** (`INT-EN4` — xác minh SHA-256 TDD v2.2 FINAL, preserved v2.1/Atlas v2 và updated v2.2/Atlas v3 + Edge validation `PASS`)
- **`PARTIAL_LOCAL_PASS_EDGE_BLOCKED`: 1** (`INT-EC4` — app 404/413/422/500/503 JSON envelopes + `no-store` PASS; Access/platform edge errors cần cloud W3/W4)
- **`BLOCKED_ENVIRONMENT`: 4** (`INT-SC1`, `INT-EN3`, `INT-AU2`, `INT-IN1` — thuần môi trường cloud/billing/Access browser/Resend live)
- **`SKIPPED_OUT_OF_MVP`: 2**
- **`NOT_IMPLEMENTED`: 0** (giảm từ 11 xuống **0**)

### 3.2 Bộ 46 Release Oracles ([KGX-RELEASE-TEST-ORACLE-MAPPING.json](KGX-RELEASE-TEST-ORACLE-MAPPING.json) · [CSV](KGX-RELEASE-TEST-ORACLE-MAPPING.csv) · [Validation](KGX-RELEASE-TEST-READINESS-VALIDATION.json))

Toàn bộ **46/46** `RELEASE_REQUIRED` oracles trong [KGX-RELEASE-TEST-READINESS-SPEC.md](KGX-RELEASE-TEST-READINESS-SPEC.md) (giữ nguyên SHA-256 `df53ebd1caa7ed29cb0b9c4d2ebc5ef9fe0fc6110decb785ef303e14abf4317a`) đã chuyển khỏi `SPECIFIED_NOT_EXECUTED` (**`0`** trường hợp chưa chạy local):
- **`PASS_LOCAL_PENDING_W3`: 32** (chỉ còn chờ cổng cloud W3)
- **`PASS_LOCAL_PENDING_W3_W4`: 13** (`UT03`, `IE05`, `SC01`, `SC02`, `SC03`, `SC04`, `EN03`, `EC04`, `EC05`, `IN04`, `BL02`, `BL03`, `BL05` — đã PASS mọi kiểm thử local, còn chờ cổng telemetry/capacity/restore W3 & W4)
- **`BLOCKED_W3_W4_CLOUD_RUNTIME`: 1** (`KGX-EN02` — yêu cầu telemetry CPU `<= 10ms` cold/warm trên Worker cloud thật; xem [KGX-DEPLOYMENT-EVIDENCE.json](KGX-DEPLOYMENT-EVIDENCE.json))

---

## 4. Ma trận Kiểm chứng Bảo mật OWASP 7 Nhóm

| Nhóm OWASP | Biện pháp Phòng thủ & Fail-Closed Guard đã Cài đặt | File / Ký hiệu Kiểm soát | Bằng chứng Xác minh Local |
|---|---|---|---|
| **1. Authentication & Access Control** | Xác thực Cloudflare Access JWT bằng RS256 JWKS (`alg`, `iss`, `aud`, `exp`, `nbf`, `sub`, skew `0..30s`); giới hạn JWKS cache TTL `300s`, tối đa `2` refresh/phút cho `kid` lạ, chặn `jku`/`x5u`, deadline `2s`, max `8` keys / `64KiB`; `allowedSubjects` chặn tài khoản ngoài danh sách (`403 ACCESS_FORBIDDEN`); `assertSafeProductionAuthConfig` chặn HTTP issuer hoặc `allowTestBypass=true`; alternate-host & public route không đóng vai Admin alias. | [access-verifier.mjs](../sandbox-lab/readiness/access-verifier.mjs), [admin-composition.mjs](../sandbox-lab/readiness/admin-composition.mjs), [guards.mjs](../sandbox-lab/readiness/guards.mjs) | `readiness-policy-test` (**30 PASS**), `INT-AU3` (**PASS x2**), `auth-regression` (**7 PASS**), `auth-worker-regression` (**6 PASS**), `wave1` tests #28–#29 |
| **2. Session Management & CSRF/Origin** | Session lưu server trong D1 bảng `sessions` bằng **SHA-256 token hash**; cookie `HttpOnly; SameSite=Lax; Secure`; `GET /api/v1/auth/csrf` phát pre-session token không tự khởi tạo session; mọi Admin mutation bắt buộc khớp cặp `Origin` + `X-CSRF-Token` + DB session; `POST /api/v1/auth/logout` thu hồi session trong DB và trả `/cdn-cgi/access/logout`; `verifyAndReplayRestore` thu hồi toàn bộ active sessions sau restore. | [admin-composition.mjs](../sandbox-lab/readiness/admin-composition.mjs), [ledger-recovery.mjs](../sandbox-lab/readiness/ledger-recovery.mjs) | `INT-AU3` (**PASS x2**), `INT-ST4-CO2` (**PASS x2**), `wave1` #34 (`local app logout revokes server session`) |
| **3. Injection, Input Schema & Trust Boundary** | 100% SQL prepared statements (`?`) qua `db.batch` kèm `transaction_assertions`; trigger D1 `recovery_checkpoints_no_update`/`no_delete`, `object_key_immutable`, `ledger_exports` allowlist đúng 4 key JSON (`<= 1KiB`); bounded UTF-8 body & CSV v1 parser (23 cột, `<= 5MiB`, `<= 500` dòng); `/api/v1/public/estimator*` fail-closed `EMPTY_REGISTRY`; `createBoundedOrchestrator` khóa trust boundary bằng `{ requireAdmissionProof: true }` -> `503 MISSING_ADMISSION_RESERVATION`. | [service.mjs](../sandbox-lab/readiness/service.mjs), [orchestrator.mjs](../sandbox-lab/readiness/orchestrator.mjs), [csv-import.mjs](../sandbox-lab/readiness/csv-import.mjs), [M-001](../sandbox-lab/readiness/migrations/M-next-readiness-001.sql), [M-003](../sandbox-lab/readiness/migrations/M-next-readiness-003-full-readiness.sql) | `INT-DI2`, `INT-ST4-CO2`, `INT-AU3`, `TRUST-BOUNDARY` (**PASS x2**), `wave1` #1, #2, #17, #18, #24 |
| **4. Upload Streaming & Image Header Safety** | `parseStreamingMultipartUpload` đọc tuần tự từ `ReadableStream`, tách ranh giới part headers `<= 16.384B`, filename `<= 255B`, boundary `<= 70` ký tự, chỉ cho phép 1 part `file`, hủy `reader.cancel()` ngay khi vượt `20.000.000B` hoặc envelope `20.065.536B`, hoặc quá `10s` chunk-idle / `60s` total wall; `inspectImageHeader` từ chối GIF, APNG (`acTL`), animated WebP (`ANIM`/`ANMF`), file hỏng/cụt (`415`), kích thước trục `> 16.384px` hoặc tổng `> 40MP` (`413`). | [multipart.mjs](../sandbox-lab/readiness/multipart.mjs), [media-pipeline.mjs](../sandbox-lab/readiness/media-pipeline.mjs) | `INT-IE3`, `INT-IE4`, `INT-IN2` (**PASS x2**), `wave1` #31 (`actual streamed file bytes enforce baseline20MB`) |
| **5. SSRF & Outbound Egress Safety** | `fetchControlledRemoteImage` chỉ cho phép `https:`, host nằm trong allowlist, tối đa 3 redirects, timeout 20s, kiểm tra từng hop DNS/IP chặn loopback (`127.0.0.1`), private ranges (`10.0.0.0/8`, `192.168.0.0/16`, v.v.), link-local/metadata (`169.254.169.254`), từ chối URL mang credentials (`user:pass@`) và redact URL/credentials trong thông điệp lỗi/log. | [csv-import.mjs](../sandbox-lab/readiness/csv-import.mjs), [guards.mjs](../sandbox-lab/readiness/guards.mjs) | `INT-DI2` (**PASS x2**), `wave1` #32 (`remote import source guard rejects private redirect targets and credentials`) |
| **6. Edge Rate Limiting & Bounded DoS Control** | `extractTrustedClientIp` phớt lờ hoàn toàn `X-Forwarded-For` / `X-Real-IP`, chỉ tin `CF-Connecting-IP` (chuẩn hóa IPv6 `/64`), băm HMAC-SHA256 trước khi ghi `rate_limit_windows`; cưỡng chế atomic `10/10s` + `60/1m` read và `3/10m` + `10/day` + `10/10s` lead (`429 Retry-After`), miễn trừ idempotency replay đã commit; orchestrator giới hạn `pageSize <= 10`, `externalUnits >= 1`, `reserveMediaUploadQuota` giữ `>= 30%` headroom. | [rate-limiter.mjs](../sandbox-lab/readiness/rate-limiter.mjs), [orchestrator.mjs](../sandbox-lab/readiness/orchestrator.mjs), [storage-admission.mjs](../sandbox-lab/readiness/storage-admission.mjs) | `INT-UT3`, `INT-SC2`, `TRUST-BOUNDARY` (**PASS x2**), `wave1` #27, #30, `retest` `INT-TM3`/`INT-BL3` |
| **7. Data Privacy, Gateway & Anti-Rollback Recovery** | Toàn bộ HTTP app 2xx/4xx/5xx đặt `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, CSP `default-src 'none'`; `/media/:id/:profile` chỉ trả variant WebP `w480..w2400` khi asset gắn `PUBLISHED` project hoặc `homepage_media_refs` và luôn trả `404` với `SOURCE`; SLA xóa lead `<= 7` ngày với tombstone suppression chặn gửi lại ngay lập tức; backup retention 14 ngày không nhả pin khi HEAD `UNKNOWN`; ledger 30 ngày ký HMAC-SHA256 + readback SHA-256 + external anchor chống rollback khi restore. | [core.mjs](../sandbox-lab/core.mjs), [admin-composition.mjs](../sandbox-lab/readiness/admin-composition.mjs), [service.mjs](../sandbox-lab/readiness/service.mjs), [ledger-recovery.mjs](../sandbox-lab/readiness/ledger-recovery.mjs) | `INT-AU3`, `INT-ST4-CO2`, `INT-CO3` (**PASS x2**), `retest` `INT-EC4`/`INT-CO4`/`INT-CO2`, `wave1` #15–#19, #23 |

---

## 5. Đóng Kiến trúc & Atlas Tương tác v3 (`ak-scout` + `ak-diagram`)

Tài liệu kiến trúc [KGX-ARCHITECTURE.md](../docs/KGX-ARCHITECTURE.md) đã được cập nhật lên **v2.2 Post-Readiness Baseline** và liên kết với **Atlas v3** ([index.html](../docs/diagrams/kgx-workers-d1-v3/index.html)):
- **Validation trình duyệt Edge headless:** [browser-validation.json](../docs/diagrams/kgx-workers-d1-v3/browser-validation.json) — `status: "PASS"`, `browser: "msedge.exe"`, **11 PNG previews**, `errors: []`, `remoteRequests: []`.
- **Grounding & Provenance:** [grounding.json](../docs/diagrams/kgx-workers-d1-v3/grounding.json) & [build-manifest.json](../docs/diagrams/kgx-workers-d1-v3/build-manifest.json) khớp chặt SHA-256 `1445badf62df64f48b370700092f5138a142f6f5784bb6172d2383c884d42087` của `docs/KGX-ARCHITECTURE.md`, đồng thời bảo toàn nguyên vẹn [KGX-ARCHITECTURE-v2.1.md](../docs/history/KGX-ARCHITECTURE-v2.1.md) và [Atlas v2](../docs/diagrams/kgx-workers-d1-v2/index.html).

**Danh sách 10 sơ đồ tương tác Atlas v3:**
1. [01 · System Topology (v2.2 Post-Readiness)](../docs/diagrams/kgx-workers-d1-v3/01-system-topology.html)
2. [02 · Admin Access JWT, Session & CSRF](../docs/diagrams/kgx-workers-d1-v3/02-admin-auth-session-csrf.html)
3. [03 · Public Edge Rate Limit & Lead Admission](../docs/diagrams/kgx-workers-d1-v3/03-public-edge-rate-limit-lead-admission.html)
4. [04 · Streaming Multipart, Image Guard & Media Pipeline](../docs/diagrams/kgx-workers-d1-v3/04-streaming-media-r2-images-pipeline.html)
5. [05 · CSV v1 Import, Atomic Work Pins & SSRF Guard](../docs/diagrams/kgx-workers-d1-v3/05-csv-v1-url-import-work-pins.html)
6. [06 · Bounded Orchestrator & `sendBudgetPlan` Closure](../docs/diagrams/kgx-workers-d1-v3/06-bounded-scheduler-orchestrator.html)
7. [07 · Deletion Ledger, Anti-Rollback Anchor & Restore Barrier](../docs/diagrams/kgx-workers-d1-v3/07-deletion-ledger-anchor-restore-barrier.html)
8. [08 · Schema & Additive Migrations (`M-001..M-003`)](../docs/diagrams/kgx-workers-d1-v3/08-d1-sqlite-schema-migrations-m001-m003.html)
9. [09 · Populated-DB Backfill & GC Cutover Lifecycle](../docs/diagrams/kgx-workers-d1-v3/09-populated-db-backfill-cutover-gate.html)
10. [10 · Release Waves W1–W4 & Production NO-GO Boundary](../docs/diagrams/kgx-workers-d1-v3/10-release-waves-w1-w4-verification-gate.html)

---

## 6. Cổng W3/W4 Còn Mở — Vì Sao Vẫn Giữ `Production NO-GO`

Theo [KGX-GO-NOGO.md](KGX-GO-NOGO.md) và [profile.mjs](../sandbox-lab/readiness/profile.mjs), toàn bộ code local đã sẵn sàng để bước vào kiểm chứng hạ tầng thật ở W3 & W4, **không tự động bật production**:

1. **W3 — Live Cloudflare Services & Edge Telemetry (`INT-AU2`, `INT-IN1`, `INT-EC4` edge part, `KGX-EN02`):**
   - Triển khai `wrangler` lên staging có Access thật để test trình duyệt IdP/MFA, cookie/logout end-to-end (`INT-AU2`) và header lỗi do Access/Cloudflare platform phát sinh (`INT-EC4`).
   - Kết nối R2 bucket, Images binding và Resend API thật với idempotency key/SPF/DKIM/DMARC/webhook (`INT-IN1`).
   - Đo CPU cold/warm `<= 10ms` Workers Free Plan và wall latency thật dưới tải thực (`KGX-EN02`).
2. **W4 — Account Capacity, SLO & Disaster Restore Drill (`INT-SC1`, `INT-EN3`, `KGX-EC04`):**
   - Đo account quota D1/R2/Images/Resend cộng dồn (`>= 30%` headroom) và memory `<= 128MB` dưới tải thật (`INT-SC1`, `INT-EN3`).
   - Diễn tập backup D1 + R2 thật và chạy `verifyAndReplayRestore` trên staging biệt lập với external anchor trước khi xin Owner ký duyệt GO/NO-GO mới.

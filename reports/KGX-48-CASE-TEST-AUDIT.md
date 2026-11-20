# KGX — Audit 48 Case & Hoàn thiện Local Readiness

**TDD v2.2 FINAL giữ nguyên ở mức thiết kế; Local Multi-Runtime Readiness đã hoàn tất (`NOT_IMPLEMENTED = 0`); Production vẫn `NO-GO`.** Mọi kiểm chứng local trên Node SQLite, Bun và Miniflare D1 không thay thế các cổng môi trường cloud W3/W4.

## Kết quả hiện hành

Đã đối chiếu đủ 48/48 case: PASS_LOCAL=40; BLOCKED_ENVIRONMENT=4; PASS_DOCUMENT_CHECK=1; PARTIAL_LOCAL_PASS_EDGE_BLOCKED=1; SKIPPED_OUT_OF_MVP=2 (NOT_IMPLEMENTED=0).

Tổng hợp theo nhóm: 40 case PASS_LOCAL + 1 case PASS_DOCUMENT_CHECK + 1 case PARTIAL_LOCAL_PASS_EDGE_BLOCKED (4 BLOCKED_ENVIRONMENT chỉ do thiếu hạ tầng/telemetry cloud thật; 2 SKIPPED_OUT_OF_MVP).

Aggregate cuối: **9/9 suite exit 0**, source fingerprints không đổi during run (`unchanged=true`). [Aggregate receipt](../reports/raw/post-integration-audit-2026-11-15T16-17-37-917Z/receipt.json).

| Suite | Kết quả | Receipt |
|---|---|---|
| Actual entrypoints Node/Bun/Workers | 82 PASS / 0 FAIL; flag off/on/missing migration/profile | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| Wave 1 local | Node-inprocess-SQLite: 34 PASS / 0 FAIL (OwnerBlocked 0); Workers-Miniflare-D1: 34 PASS / 0 FAIL (OwnerBlocked 0) | [raw](../reports/raw/wave1-2026-11-15T16-17-40-806Z/receipt.json) |
| Policy/JWKS & mandatory identity policy | 30 PASS / 0 FAIL | [raw](../reports/raw/readiness-policy-2026-11-15T16-18-23-024Z/receipt.json) |
| Bổ sung race/clock/recovery/budget | 28 PASS / 0 FAIL | [raw](../reports/raw/post-integration-retest-2026-11-15T16-18-34-058Z/receipt.json) |
| Readiness Complete (11 gaps + TRUST-BOUNDARY) | 22 PASS / 0 FAIL (Node-real-SQLite & Workers-Miniflare-D1) | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| W3/W4 Adapter Scenarios (SCEN-01..10) | 11 PASS / 0 FAIL (Node SQLite + Workers Miniflare D1/R2/KV) | [raw](../reports/raw/w3-w4-scenario-2026-11-15T16-19-01-426Z/receipt.json) |
| Live Cloudflare Free-Tier Staging (GATE-1..7) | PASS_STAGING_GATES (7/7 PASS, cleanup VERIFIED; production=NO-GO) | [raw](../reports/raw/w3-w4-cloudflare-2026-11-15T16-10-58-152Z/receipt.json) |
| Existing scenario + auth regressions | 26 PASS mỗi Node/Workers (0 FAIL); auth 7 Node + 6 Workers PASS | Xem child outputs trong aggregate |

## Đóng 11 hạng mục NOT_IMPLEMENTED & lỗ hổng Trust-Boundary (`sendBudgetPlan`)

- **11/11 hạng mục gap (`INT-UT3`, `INT-IE3`, `INT-IE4`, `INT-SC2`, `INT-ST3`, `INT-ST4`, `INT-AU3`, `INT-DI2`, `INT-IN2`, `INT-CO2`, `INT-CO3`)** đã chuyển từ `NOT_IMPLEMENTED` sang `PASS_LOCAL` với kiểm chứng đồng thời trên `Node-real-SQLite` và `Workers-Miniflare-D1`.
- **`sendBudgetPlan` Trust-Boundary (`TRUST-BOUNDARY` PASS):** `createBoundedOrchestrator` trong [orchestrator.mjs](../sandbox-lab/readiness/orchestrator.mjs) luôn truyền `{ requireAdmissionProof: true }` xuống `dispatchEmail`/`beginSend`/`sendBudgetPlan` trong [service.mjs](../sandbox-lab/readiness/service.mjs), chặn mọi bare intent không có `quota_reservations` bằng `DomainError(503, 'MISSING_ADMISSION_RESERVATION')`. Ngoài ra `runTick` chỉ reclaim job `RUNNING` đã hết `lease_until` (không cướp job `PENDING` mới), `backfill.mjs` xử lý xong `media_assets` trước `import_rows`, và `ledger-recovery.mjs` xử lý chuẩn `{ present: false }`.
- **Kiến trúc & Atlas v3:** Cập nhật [KGX-ARCHITECTURE.md](../docs/KGX-ARCHITECTURE.md) và tạo mới [Atlas v3 (10 sơ đồ tương tác)](../docs/diagrams/kgx-workers-d1-v3/index.html) kèm validation trình duyệt Edge `PASS`, giữ nguyên snapshot v2.1 và Atlas v2.

## Ma trận đủ 48 case

| ID / dimension | Trạng thái trước | Trạng thái hiện hành | Lý do / scope | Evidence |
|---|---|---|---|---|
| INT-UT1 · User Types | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-UT2 · User Types | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-UT3 · User Types | RELEASE_GAP | PASS_LOCAL | P12 trusted CF-Connecting-IP + IPv6 /64 + HMAC-SHA256 rate limiter cưỡng chế 429 Retry-After và miễn trừ replay trên Node SQLite & Miniflare D1; edge live vẫn thuộc W3/W4. | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| INT-UT4 · User Types | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-IE1 · Input Extremes | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-IE2 · Input Extremes | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-IE3 · Input Extremes | RELEASE_GAP | PASS_LOCAL | Streaming multipart parser & static image header guard kiểm đủ byte/header/filename/boundary/extra-part/animation/pixel caps trên cả 2 runtime. | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| INT-IE4 · Input Extremes | RELEASE_GAP | PASS_LOCAL | Upload 10s chunk-idle và 60s total-wall deadlines hủy stream trước READY và giữ journal an toàn trên cả 2 runtime. | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| INT-TM1 · Timing | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-TM2 · Timing | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-TM3 · Timing | NEEDS_ADDITIONAL_TEST | PASS_LOCAL | Fresh deterministic checks trên code và DB thật; provider adapters chỉ fault ports local. | [raw](../reports/raw/post-integration-retest-2026-11-15T16-18-34-058Z/receipt.json) |
| INT-TM4 · Timing | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-policy-2026-11-15T16-18-23-024Z/receipt.json) |
| INT-SC1 · Scale | RELEASE_GAP | BLOCKED_ENVIRONMENT | Free-tier staging đo headroom ngày đạt >=59% (requests=0.9156, rowsRead=0.9868, rowsWritten=0.5919), nhưng target workload/billing/R2+Images quota thật cần kích hoạt external bindings. | — |
| INT-SC2 · Scale | RELEASE_GAP | PASS_LOCAL | 52MB reservation + 4 Images transforms + backup multiplicity + >=30% headroom fail-closed trên local; cloud billing thật vẫn thuộc W4. | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| INT-SC3 · Scale | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-policy-2026-11-15T16-18-23-024Z/receipt.json) |
| INT-SC4 · Scale | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-policy-2026-11-15T16-18-23-024Z/receipt.json) |
| INT-ST1 · State Transitions | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-ST2 · State Transitions | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-ST3 · State Transitions | RELEASE_GAP | PASS_LOCAL | Migration SHA-256 checksums, resumable keyset backfill (media_assets trước import_rows) và mixed-version GC_CUTOVER guard PASS trên cả 2 runtime. | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| INT-ST4 · State Transitions | RELEASE_GAP | PASS_LOCAL | Canonical 4-key signed ledger export, append-only recovery checkpoints, external trust anchor anti-rollback và restore barrier PASS local; cloud R2/D1 drill thuộc W3/W4. | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| INT-EN1 · Environment | NEEDS_ADDITIONAL_TEST | PASS_LOCAL | Fresh deterministic checks trên code và DB thật; provider adapters chỉ fault ports local. | [raw](../reports/raw/post-integration-retest-2026-11-15T16-18-34-058Z/receipt.json) |
| INT-EN2 · Environment | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-EN3 · Environment | RELEASE_GAP | BLOCKED_ENVIRONMENT | Live staging GATE-4 streaming multipart (<128MB, 256KiB PNG) PASS, nhưng burst mixed/full-session Free CPU P99 đạt 23.492ms–48.132ms (>10ms Free limit); cần Paid Workers & full-cloud load test. | — |
| INT-EN4 · Environment | NEEDS_ADDITIONAL_TEST | PASS_DOCUMENT_CHECK | TDD v2.2 FINAL, snapshot/Atlas v2 (v2.1) giữ nguyên hash và docs/KGX-ARCHITECTURE.md v2.2 + Atlas v3 (10 sơ đồ, Edge validation PASS) khớp SHA-256. | [raw](../docs/diagrams/kgx-workers-d1-v2/build-manifest.json) |
| INT-EC1 · Error Cascades | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-EC2 · Error Cascades | NEEDS_ADDITIONAL_TEST | PASS_LOCAL | Fresh deterministic checks trên code và DB thật; provider adapters chỉ fault ports local. | [raw](../reports/raw/post-integration-retest-2026-11-15T16-18-34-058Z/receipt.json) |
| INT-EC3 · Error Cascades | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-EC4 · Error Cascades | NEEDS_ADDITIONAL_TEST | PARTIAL_LOCAL_PASS_EDGE_BLOCKED | App + live Worker edge error envelopes (200/401/403/404/409/422/503) & no-store PASS (GATE-1/GATE-7); Access/platform-generated edge errors vẫn cần live Access org. | [raw](../reports/raw/post-integration-retest-2026-11-15T16-18-34-058Z/receipt.json) |
| INT-AU1 · Authorization | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-policy-2026-11-15T16-18-23-024Z/receipt.json) |
| INT-AU2 · Authorization | RELEASE_GAP | BLOCKED_ENVIRONMENT | Live Edge RS256 JWKS/CSRF/logout PASS ở GATE-2, nhưng Cloudflare Access live org/MFA thật chưa bật (appsCount=0, org 403/10000). | — |
| INT-AU3 · Authorization | RELEASE_GAP | PASS_LOCAL | Production Access RS256 JWKS + allowlist 403 + DB session + Origin/X-CSRF-Token + private media gateway + estimator fail-closed PASS trên cả 2 runtime. | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| INT-AU4 · Authorization | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-policy-2026-11-15T16-18-23-024Z/receipt.json) |
| INT-DI1 · Data Integrity | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/wave1-2026-11-15T16-17-40-806Z/receipt.json) |
| INT-DI2 · Data Integrity | RELEASE_GAP | PASS_LOCAL | Full 23-column CSV v1 cấp/nhả atomic IMPORT work pins chặn GC và controlled remote image fetcher chặn SSRF/private redirect/credentials. | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| INT-DI3 · Data Integrity | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/wave1-2026-11-15T16-17-40-806Z/receipt.json) |
| INT-DI4 · Data Integrity | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/wave1-2026-11-15T16-17-40-806Z/receipt.json) |
| INT-IN1 · Integration | RELEASE_GAP | BLOCKED_ENVIRONMENT | Resend adapter fault-classification PASS (SCEN-03), nhưng live Resend API chưa gọi được do MISSING_ENV_SECRET: RESEND_API_KEY. | — |
| INT-IN2 · Integration | RELEASE_GAP | PASS_LOCAL | Sequential 4-profile WebP q80 media pipeline crash-resume cùng key/checksum và settle đúng byte thực trên local; live Images/R2 thuộc W3. | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| INT-IN3 · Integration | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-policy-2026-11-15T16-18-23-024Z/receipt.json) |
| INT-IN4 · Integration | OUT_OF_MVP | SKIPPED_OUT_OF_MVP | Không triển khai/test như yêu cầu MVP; giữ scope. | — |
| INT-CO1 · Compliance | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/wave1-2026-11-15T16-17-40-806Z/receipt.json) |
| INT-CO2 · Compliance | RELEASE_GAP | PASS_LOCAL | Signed ledger chain completeness, anti-rollback epoch check, crash-resume replay và pending projection promotion PASS trên cả 2 runtime. | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| INT-CO3 · Compliance | RELEASE_GAP | PASS_LOCAL | Backup 14d physical expiry giữ pin khi HEAD UNKNOWN, 30d ledger purge tôn trọng active backup sets và key retirement chặn active references. | [raw](../reports/raw/readiness-complete-2026-11-15T16-18-48-846Z/receipt.json) |
| INT-CO4 · Compliance | NEEDS_ADDITIONAL_TEST | PASS_LOCAL | Fresh deterministic checks trên code và DB thật; provider adapters chỉ fault ports local. | [raw](../reports/raw/post-integration-retest-2026-11-15T16-18-34-058Z/receipt.json) |
| INT-BL1 · Business Logic | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-policy-2026-11-15T16-18-23-024Z/receipt.json) |
| INT-BL2 · Business Logic | COVERED_LOCAL | PASS_LOCAL | Rerun check với cùng scope local; không nâng thành cloud/production proof. | [raw](../reports/raw/readiness-entrypoint-2026-11-15T16-17-41-376Z/receipt.json) |
| INT-BL3 · Business Logic | NEEDS_ADDITIONAL_TEST | PASS_LOCAL | Fresh deterministic checks trên code và DB thật; provider adapters chỉ fault ports local. | [raw](../reports/raw/post-integration-retest-2026-11-15T16-18-34-058Z/receipt.json) |
| INT-BL4 · Business Logic | OUT_OF_MVP | SKIPPED_OUT_OF_MVP | Không triển khai/test như yêu cầu MVP; giữ scope. | — |

## Kết luận & Bước tiếp theo (W3/W4)

- **Hoàn tất local readiness (`NOT_IMPLEMENTED = 0`), Production vẫn `NO-GO`.**
- Các hạng mục còn lại hoàn toàn thuộc hạ tầng/môi trường thật W3 & W4: `INT-SC1`, `INT-EN3`, `INT-AU2`, `INT-IN1`, `INT-EC4` (edge error headers) và `KGX-EN02` (CPU 10ms Free Tier).
- Xem tổng hợp chi tiết, ma trận OWASP 7 nhóm và đối soát 46 oracle tại [KGX-READINESS-COMPLETION-REPORT.md](KGX-READINESS-COMPLETION-REPORT.md) · [JSON per-case](KGX-48-CASE-TEST-AUDIT.json) · [CSV per-case](KGX-48-CASE-TEST-AUDIT.csv).

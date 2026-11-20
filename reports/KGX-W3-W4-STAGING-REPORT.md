# KGX — Báo cáo Diễn tập Cloudflare Free-Tier Staging (W3/W4) & Đánh giá CPU/Headroom

> **Trạng thái hiện hành (Cập nhật 2026-11-15):**
> - **Release Verdict:** **Production `NO-GO`** (`readinessProfile.productionEnabled === false`)
> - **Local & Multi-Runtime Aggregate:** **9/9 suites PASS (`0 FAIL`, `unchanged: true`)** — [KGX-POST-INTEGRATION-AUDIT-LATEST.json](KGX-POST-INTEGRATION-AUDIT-LATEST.json) (`runId: 2026-11-15T16-17-37-917Z`)
> - **Scenario Saturation (`ak-scenario`):** **12/12 edge-case items mapped across 12 dimensions, Composite Score `91.67%` (2 consecutive `0 new` iterations)** — [KGX-W3-W4-SCENARIO-EDGE-CASES.md](KGX-W3-W4-SCENARIO-EDGE-CASES.md)
> - **Cloudflare Free-Tier Staging (`GATE-1..7`):** **`PASS_STAGING_GATES` (`7/7` PASS, `cleanup.status: VERIFIED`)** — [KGX-W3-W4-CLOUDFLARE-LATEST.json](KGX-W3-W4-CLOUDFLARE-LATEST.json) (`runId: 2026-11-15T16-10-58-152Z`)

---

## 1. Bảng Kết quả 7 Cổng Staging Live trên Cloudflare Edge (`2026-11-15T16-10-58-152Z`)

Toàn bộ tài nguyên staging được tạo biệt lập theo mẫu `kgx-w3w4-20261115-161058-*` trên tài khoản `[REDACTED_ACCOUNT_ID]` (subdomain `[REDACTED_SUBDOMAIN]`) và đã xóa sạch 100% sau khi kết thúc (`workerAbsent: true`, `databaseAbsent: true`, `kvAbsent: true`, 5 Workers và 2 D1 hiện hữu được bảo toàn nguyên vẹn):

| Cổng | Mô tả Kiểm chứng | Trạng thái | Kết quả Quan sát Trực tiếp |
| :--- | :--- | :---: | :--- |
| `GATE-1-EDGE-ERRORS` | Error envelopes (`200/401/403/404/409/422/503`), `no-store` & estimator fail-closed | `PASS` | `allHeadersNoStore: true`, `cfRaySample: a5af89c05bbfa988-SIN`, `POST /estimates -> 409 ESTIMATOR_DISABLED` |
| `GATE-2-EDGE-RS256-AUTH` | Cold/warm RS256 JWKS, `403 ACCESS_FORBIDDEN`, `HttpOnly` session, CSRF & logout | `PASS` | `coldCsrfLatencyMs: 514.79`, `warmCsrfLatencyMs: 1392.09`, `logoutUrl: /cdn-cgi/access/logout` |
| `GATE-3-EDGE-RATELIMIT-LEADS` | `CF-Connecting-IP` HMAC rate limiter (bỏ qua XFF), single-batch cleanup & idempotent lead | `PASS` | `lead4BlockedCode: RATE_LIMITED` (`Retry-After: 28028`), 15-request read burst mixed `200/429` |
| `GATE-4-EDGE-MULTIPART-MEMORY` | Streaming multipart `<128MB` (`256KiB` PNG `200`, APNG `415`, `>40MP` `413`, dup-name `400`) | `PASS` | `edgeStream256KbBytes: 262225`, `apngCode: UNSUPPORTED_MEDIA_TYPE`, `over40MpCode: IMAGE_PIXEL_LIMIT`, `smuggleCode: MALFORMED_MULTIPART` |
| `GATE-5-LIVE-D1-KV-RESTORE-DRILL` | D1 + KV trust anchor ledger export, chống rollback & restore replay | `PASS` | `kvEpochVerified: 1`, `rollbackCode: RESTORE_ANCHOR_MISMATCH`, `replayedEvents: 1`, `restoredPiiPurged: true`, `sessionsRevoked: true` |
| `GATE-6-EDGE-CPU-TELEMETRY-HEADROOM` | Cloudflare GraphQL Workers CPU & Free-tier daily quota headroom | `PASS` | `burstSampledRequests: 2` (`p50: 0.663ms`, `p99: 0.756ms`); `fullSession` (`n=47`): `p50: 7.63ms`, `p95: 30.057ms`, `p99: 48.132ms`; `workersErrors: 0`; `headroom`: `requests=0.9156`, `rowsRead=0.9868`, `rowsWritten=0.5919` |
| `GATE-7-EDGE-KGX-EN01-FAILCLOSED` | Live Edge `PRODUCTION_MODE=true` fail-closed khi có staging overrides | `PASS` | `status: 503`, `code: UNSAFE_AUTH_COMPOSITION`, `no-store` headers, `cfRay: a5af8c2f2e548bc7-SIN` |

---

## 2. Phân tích Trung thực Cổng `KGX-EN02` (Cloudflare Workers Free CPU `<= 10ms`)

Mặc dù `GATE-6` đạt tiêu chí burst ấm trong lượt `2026-11-15T16-10-58-152Z` (`burstCpuTimeMs`: `p50 = 0.663ms`, `p99 = 0.756ms`, `n = 2`) sau khi tối ưu gộp `DELETE FROM rate_limit_windows ... LIMIT 10` vào cùng `db.batch()` trong [rate-limiter.mjs](../sandbox-lab/readiness/rate-limiter.mjs) và thay `indexOfBytes` bằng native `haystack.indexOf` trong [multipart.mjs](../sandbox-lab/readiness/multipart.mjs), **dữ liệu toàn phiên và đợt burst hỗn hợp trước đó chứng minh `KGX-EN02` vẫn CHƯA ĐẠT cho Production trên gói Workers Free**:

- **Lượt `2026-11-15T16-10-58-152Z` (toàn phiên `n = 47`):** `cpuTimeMs` đạt `p50 = 7.63ms`, `p95 = 30.057ms`, `p99 = 48.132ms` (`wallTimeUs.p99 = 1549325`).
- **Lượt `2026-11-15T16-04-57-011Z` (burst `n = 19`):** `burstCpuTimeMs` đạt `p50 = 4.838ms`, `p95 = 23.492ms`, `p99 = 23.492ms` (`> 10ms` Free limit), trong khi `d1Analytics` ghi nhận `queryBatchTimeMsP50 = 0.15ms`, `P95 = 1.04ms`, `P99 = 1.92ms`.
- **Kết luận kỹ thuật:** D1 batch query rất nhanh (`< 2ms` P99), phần CPU tăng vọt đến từ cold-isolate compilation, RS256 JWK `importKey`/verify và streaming multipart parsing khi isolate khởi động. Do đó `KGX-EN02` giữ nguyên trạng thái `BLOCKED_W3_W4_CLOUD_RUNTIME` và khuyến nghị sử dụng **Workers Paid** (hoặc load test toàn phần sau khi bật Paid + bindings thật) trước khi ký GO.

---

## 3. Trạng thái External Prerequisites (`BLOCKED_EXTERNAL_PREREQUISITE`)

Kiểm tra trực tiếp từ Cloudflare API & môi trường cho thấy 5 điều kiện ngoài code vẫn chưa được Owner kích hoạt:

1. **R2 Storage (`INT-SC1` / `INT-EN3`):** HTTP `403`, code `10042` (`"Please enable R2 through the Cloudflare Dashboard."`).
2. **Cloudflare Images (`INT-SC1`):** HTTP `403`, code `10000` (`Authentication error`).
3. **Cloudflare Access Live (`INT-AU2`):** `appsCount: 0`, Zero Trust org API `403/10000`.
4. **Billing Profile (`INT-SC1`):** HTTP `403`, code `10000` (`Authentication error`).
5. **Resend Live (`INT-IN1`):** `MISSING_ENV_SECRET: RESEND_API_KEY not configured`.

---

## 4. Checklist 4 Bước cho Owner & Lệnh Chạy Lại `--require-full-cloud`

Để đóng dứt điểm W3/W4 và xin duyệt chuyển từ `NO-GO` sang `GO`:

1. **Bật R2 & Cloudflare Images** trong Cloudflare Dashboard cho tài khoản mục tiêu.
2. **Cấu hình Cloudflare Access Zero Trust** (Application + IdP/MFA + `ACCESS_TEAM_DOMAIN` / `ACCESS_AUD` + `allowedSubjects`).
3. **Nạp `RESEND_API_KEY` (kèm domain đã verify SPF/DKIM/DMARC)** vào staging secrets và nâng cấp **Workers Paid** nếu yêu cầu giữ SLO P99 dưới tải cold-isolate/RS256/multipart.
4. **Chạy lại kiểm chứng full-cloud** với cờ fail-closed bắt buộc:

```powershell
node --no-warnings D:\VibeCode\KGX\sandbox-lab\w3-w4-staging-gate.mjs --require-full-cloud
```

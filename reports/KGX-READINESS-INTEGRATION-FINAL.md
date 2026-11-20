# KGX — Readiness integration final và edge-case review

15/11/2026. **TDD v2.2 FINAL; P01–P12 APPROVED_DESIGN; production NO-GO.** Phê duyệt thiết kế không phải phê duyệt deploy hoặc bằng chứng provider/capacity. Không có cloud resource được tạo/gọi, không đổi billing hoặc nới SLO.

## Kết quả đã chạy thật

| Suite | Kết quả lượt cuối | Raw evidence |
|---|---|---|
| Actual entrypoints Node, Bun, Workers local |82PASS,0FAIL,0harness error,12 environment/mode combinations |[receipt](raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| Wave1 Node/SQLite |34 B/D assertion groups PASS,0FAIL,0BLOCKED_PENDING_OWNER |[receipt](raw/wave1-2026-11-15T12-14-30-513Z/receipt.json) |
| Wave1 Workers/Miniflare D1 |34 B/D assertion groups PASS,0FAIL,0BLOCKED_PENDING_OWNER |Cùng receipt Wave1;36case có W1 có local assertions |
| JWKS policy: Node và Workers WebCrypto |26PASS,0FAIL tổng hai runtimes |[receipt](raw/readiness-policy-2026-11-15T11-53-45-558Z/receipt.json) |
| Existing adversarial regression |26PASS mỗi Node/Workers;0FAIL;15NOT_IMPLEMENTED/6NOT_TESTED/1ENVIRONMENT_BLOCKED mỗi runtime;4supplemental checksPASS tổng |[receipt](raw/scenario-review-2026-11-15T11-59-24-692Z/receipt.json) |
| Lab auth regression |Core7PASS + Workers6PASS |[receipt](raw/approved-auth-2026-11-15T12-04-06-104Z/receipt.json) |

Các con số là checks/assertion groups thuộc suite khác nhau, có overlap, **không cộng thành số scenario duy nhất hoặc %productioncoverage**. Missing provider tests không được chuyển PASS vì Pxx đã duyệt. Đây không phải benchmark mới hoặc production certification. Source before/after, runtime, traces và DB projections nằm trong receipts. Các lượt trước vẫn giữ nguyên; lượt cuối không che failure lịch sử.

## Những gì đã hoàn thành

1. **Composition thật:** `worker.mjs` và `server.mjs` (Node/Bun) nhận `READINESS_ENABLED='true'`; mặc định off. Tests gọi actual Node/Bun HTTP processes và bundled Worker fetch, không chỉ gọi service trong Node rồi gắn nhãn Workers.
2. **Không ảnh hưởng đường cũ đã kiểm:** flagoff không cần bảng readiness, lead/health/read vẫn hoạt động. Auth regression và adversarial regression giữPASS trong measured slice. Go source/binary không đổi và không được suy là đã retest từ các kết quả Node/Bun này.
3. **Fail-closed khi bật:** M001+M002 đều bắt buộc; missing/partial migration hoặc missing/stale/future quota snapshot trả503 trướccommit. Không tự seed quota zero sau restore.
4. **Lead/outbox/admission:** hai UTCquota windows được kiểm/reserve trong batch, replay không charge hai lần. Race cùng key khác payload trả201/409, không che thành503. BacklogPREPARED quá15min dừng newadmission, lead đã commit không bị discard.
5. **Guarded lab commands:** status/read/tombstone/attach/unpublish có labkey/Origin/body guards. Không có HTTP ledger-attestation/hard-delete/send RPC. Legacy job mutation paths bị409 khi readinesson để không bypass intent/fencing; off giữ legacy behavior.
6. **Approved profile:** P01–P12 đổi thànhAPPROVED_DESIGN, productionEnabledfalse; không tự đổi phase/testcase thànhfullPASS. Numeric parameters được ghi riêng, không đưa secret vào source.
7. **Verifier và limits:** actual WebCrypto signatures; JWKS cold/warm coalescing, keyrotation,2refresh/min,64KiB/8keys,2s deadline cho cảheaders lẫnbody và cancel. Loader fixtures chứng minh caller/verifier, chưa phải Access. Enabled lab image dùng decimal20MB; Node/Bunaxis/40MP errors đúng413, không415 sai loại.
8. **Ledger hardening:** giữ nguyên M001; M002 thêm bytecap1KiB và opaqueUUID checks, chặn incompatible old data thay vì destructive cleanup. SQLite và localD1 đã chạy migration+negative tests; không có production migration.

## Những điểm tìm ra trong review và đã xử lý local

| Điểm | Cách xử lý / bằng chứng |
|---|---|
| Race payloadconflict bị catch chung thành capacityerror |Giữ409 khi đã có fingerprint khác; concurrent HTTP test trên3runtimes |
| Gắn readiness nhưng legacy job API vẫn có thể mutate durable jobs ngoài intent |Chặn legacy claim/complete khi on; test409, off regression giữPASS |
| JWKS timeout chỉ phủ header, không body treo |Bound readbody cùng deadline, cancel; fault-loader tests trên2runtimes |
| Ledger schema allowlist chưa chặn padding vượt approved1KiB |M002 và negative test; giữ M001/oldreceipts |
| Sharp pixel/axis error có thể bị gom thành415INVALID_IMAGE_CONTENT |Typed413IMAGE_PIXEL_LIMIT; actual large-axis/over40MP fixtures trênNode/Bun |

Các sửa này không chứng minh cloudconformance; không mô tả các potential scenario còn lại là vulnerability production đang xảy ra.

## TDD FINAL và provenance

[ADR Owner approval](../docs/decisions/2026-11-15-readiness-p01-p12-approved.md) và [TDD v2.2 FINAL E.11](../docs/TDD.md) là thiết kế hiện hành. [TDD2.1 snapshot](../docs/history/TDD-v2.1-FINAL.md) và [architecture2.1 snapshot](../docs/history/KGX-ARCHITECTURE-v2.1.md) giữ exactbytes để resolve old hashes. Coverage60case, canonical contracts, old raw receipt `2026-11-15T08-23-40-231Z` và atlas không bị ghi đè.

Architecture doc có note hiện hành; atlas vẫn là snapshot v2.1. Hash architecture trong atlas manifest thuộc snapshot, không phải chứng nhận source integration mới. Tests có thể chạy trước một thay đổi chỉ tài liệu; code fingerprints cuối phải khớp, còn document revision có provenance riêng. Không diễn giải việc cập nhậtTDD thành triển khai thành công.

## Full ak-scenario review

[Post-integration scenarios](KGX-POST-INTEGRATION-SCENARIOS.md):48case qua12dimensions,4case/nhóm, one-shot đầy đủ workflow. Gồm coveredlocal, releasegaps, needsadditionaltest vàoutofMVP; không ghi saturation hoặc không còn lỗi. JSON/CSV có relatedbaselineIDs và evidence từngcase; không thay report60case cũ.

## Gate còn thiếu — không phải chờ Owner duyệt lại Pxx

- **Implementation/integration:** full multipartP05 và slow-uploadP09; full import ownership pins; populatedDB backfill/migration checksum/cutover; actual trusted-IP/rate-limiter HTTP composition; UTCsendwindow rebooking/retry reservation/expiry orchestration; maintenance/backup/ledger expiry đầy đủ.
- **Security/provider:** productionAdminAccess+IdPMFA/browserlogout/cookies/directorigin bypass; independent ledger checkpoint/currentanchor và restore proof; R2/Images/Resend adapters/outcome reconciliation thực. Static/injected test contexts không được thành authentication protocol.
- **Scheduler:** scheduled entrypoint đã nối nhưng fail-closed nếu thiếu verified adapters/trust anchor/boundedorchestrator. Không claim jobs rồi giả như đã gửi provider. Fault adapters không được đặt conformanceVerified=true để chạy cloud.
- **Capacity/SLO:** account-wide storage/ops/transforms/email calendar/headroom, CPU10ms/memory, fullmixed matrix và latencySLO cũ. Historical remote failures chưa được sửa bằng evidence local; không có benchmark mới, production vẫnNO-GO.

Owner không cần phê duyệt lại P01–P12. Tạo staging resources mới, paid upgrade hoặc workload tăng vẫn cần phạm vi/ngân sách phù hợp trước thực thi. Lượt này không có cloud cleanup vì không tạo cloudresource.

## Tái tạo local

```powershell
node --no-warnings sandbox-lab/readiness-entrypoint-test.mjs
node --no-warnings sandbox-lab/wave1-deterministic-test.mjs
node --no-warnings sandbox-lab/readiness-policy-test.mjs
node --no-warnings sandbox-lab/scenario-review-test.mjs
```

Các lệnh tạo receipts mới, không overwrite raw cũ. Existing DB không được migrate bằng destructive seed; đọc module notes và stage migration atomic trước mọi cutover thực.

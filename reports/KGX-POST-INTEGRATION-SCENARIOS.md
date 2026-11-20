# KGX — ak-scenario sau tích hợp readiness

Baseline **TDD v2.2 FINAL**, P01–P12 **APPROVED_DESIGN**, production **NO-GO**. Review one-shot đầy đủ12dimensions,4case/nhóm; không chạy saturation và không cam kết không còn edge case. Báo cáo48case này bổ sung, không thay coverage60case hoặc receipts cũ. Severity là hậu quả tiềm tàng, không phải48bugs đã được xác minh.

## Tổng kết

48case: COVERED_LOCAL 24; RELEASE_GAP 15; NEEDS_ADDITIONAL_TEST 7; OUT_OF_MVP 2.

Severity: Critical 21; High 26; Medium 1. Novelty: Repeat 10; New 16; Variant 20; OutOfScope 2. Repeat/Variant được giữ để review toàn bộ boundary, không được đếm là phát hiện mới.

COVERED_LOCAL chỉ áp dụng scope/check cụ thể có receipt. RELEASE_GAP là thiếu implementation/conformance/measurement đã biết; NEEDS_ADDITIONAL_TEST là oracle bổ sung chưa thực thi; OUT_OF_MVP không được lén thêm feature. Approval không biến ba nhóm cuối thànhPASS.

## Coverage matrix

| Dimension | Local covered | Release gap | Needs test | Outside MVP |
|---|---:|---:|---:|---:|
| User Types | 3 | 1 | 0 | 0 |
| Input Extremes | 2 | 2 | 0 | 0 |
| Timing | 3 | 0 | 1 | 0 |
| Scale | 2 | 2 | 0 | 0 |
| State Transitions | 2 | 2 | 0 | 0 |
| Environment | 1 | 1 | 2 | 0 |
| Error Cascades | 2 | 0 | 2 | 0 |
| Authorization | 2 | 2 | 0 | 0 |
| Data Integrity | 3 | 1 | 0 | 0 |
| Integration | 1 | 2 | 0 | 1 |
| Compliance | 1 | 2 | 1 | 0 |
| Business Logic | 2 | 0 | 1 | 1 |

## Scenario cases

| ID / dimension | Severity / novelty | Trigger | Expected / giới hạn | Coverage / evidence |
|---|---|---|---|---|
| INT-UT1 · User Types | Critical / Repeat | Guest hoặc key sai gọi readiness Admin | Không được truy cập dù profile đã được duyệt; 401, không mutation. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-UT2 · User Types | High / New | Owner duyệt P01–P12, operator đọc status | APPROVED_DESIGN_PROFILE vẫn productionNO-GO, không tự bật provider. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-UT3 · User Types | High / Variant | Bot đổi IP hoặc nhiều khách sau NAT gửi public lead | P12 cần trusted-IP và distributed limiter trong đường HTTP; primitive atomic counter PASS chưa chứng minh composition này. | RELEASE_GAP |
| INT-UT4 · User Types | Critical / New | Lab Admin cố tự attest ledger/hard-delete/send qua HTTP | Không có endpoint đặc quyền; key lab không phải bằng chứng independent anchor. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-IE1 · Input Extremes | High / Variant | Raw lab image stream có20.000.001 bytes khi readiness on | 413PAYLOAD_TOO_LARGE; actual byte cap khác legacy20MiB off. Không chứng minh multipart parser. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-IE2 · Input Extremes | High / Variant | Ảnh hợp lệ16385x1 hoặc7000x6000 trên adapter Node/Bun | 413IMAGE_PIXEL_LIMIT; không làm worker image-adapter-unavailable thành providerPASS. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-IE3 · Input Extremes | High / Variant | Multipart vượt overhead/headers/filename/extra part theo P05 | Profile đã duyệt nhưng chưa có production multipart ingestion parser kiểm toàn bộ P05; cần đúng status và stream cancellation. | RELEASE_GAP |
| INT-IE4 · Input Extremes | High / New | Body ảnh nhỏ drip-feed mãi, không vượt byte cap | Cần idle10s/upload60s trên actual upload stream; countImageStream chỉ có byte bound, chưa chứng minh deadline upload. | RELEASE_GAP |
| INT-TM1 · Timing | Critical / Variant | Hai payload khác nhau tranh cùng idempotency key | Một201 và một409; không che conflict thành503CAPACITY_EXHAUSTED. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-TM2 · Timing | Critical / Repeat | Hai request đồng thời cùng key và payload | Cả hai replay một receipt, một Lead/outbox; không tiêu reservation hai lần. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-TM3 · Timing | High / New | Quota snapshot hết hạn hoặc bị sửa sau precheck nhưng trước batch | Inject barrier sau precheck; assert atomic freshAfter/notFuture/maxLimit bảo vệ commit, không chỉ test stale trước request. | NEEDS_ADDITIONAL_TEST |
| INT-TM4 · Timing | High / Variant | Sáu requests cold cùng JWKS key trong một isolate | Coalesce một refresh, không nhân upstream calls; private cache riêng verifier. | COVERED_LOCAL · [receipt](../reports/raw/readiness-policy-2026-11-15T11-53-45-558Z/receipt.json) |
| INT-SC1 · Scale | High / Repeat | 70leads/ngày kéo dài31ngày và retry/manual sends | 2.170 vượt planning2.100; phải đo calendar rollover và retry accounting, không lấy constants hoặc tiny quota fixture thay capacity proof. | RELEASE_GAP |
| INT-SC2 · Scale | High / Variant | Unique assets tăng nhiều tháng, orphan7d và backup14d cùng account | Account-wide bytes/GB-month/ops, backup multiplicity và52MB reservation cần integration/measurement; objectFootprint local không đủ. | RELEASE_GAP |
| INT-SC3 · Scale | High / Variant | JWKS thực nhận65.537 bytes dù headers khai nhỏ | Từ chối body quá64KiB, không allocate theo Content-Length. | COVERED_LOCAL · [receipt](../reports/raw/readiness-policy-2026-11-15T11-53-45-558Z/receipt.json) |
| INT-SC4 · Scale | High / Variant | JWKS có9keys hoặc duplicatekid | Từ chối trước sử dụng keyset; key rotation không mở rộng resource vô hạn. | COVERED_LOCAL · [receipt](../reports/raw/readiness-policy-2026-11-15T11-53-45-558Z/receipt.json) |
| INT-ST1 · State Transitions | High / New | READINESS_ENABLED=false, database chỉ có canonical tables | Routes mới absent; legacy lead, health và reads vẫn hoạt động. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-ST2 · State Transitions | Critical / New | Flag bật nhưng migration chưa apply | 503 trước commit, zero new lead; không tự destructive migrate hoặc seed. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-ST3 · State Transitions | Critical / Variant | DB có media/import cũ không có generation/pin manifest, app versions hỗn hợp | Fail closed; cần resumable backfill, checksum registry và cutover compatibility. M001 fresh schema PASS không thay upgrade proof. | RELEASE_GAP |
| INT-ST4 · State Transitions | Critical / Variant | Đổi thiết kế ledger từPROPOSED sangAPPROVED rồi restore DB cũ | Approval không tạo ledger/trust anchor hiện hành; restore barrier phải dựa dữ liệu independent storage thật. | RELEASE_GAP |
| INT-EN1 · Environment | Critical / New | Một isolate nhận bindings/key/DB/flag khác sau config rotation | Test reuse environment/config boundaries; WeakMap keyed env không phải proof chống cross-environment state leak nếu chưa inject rotation. | NEEDS_ADDITIONAL_TEST |
| INT-EN2 · Environment | High / New | Cùng readiness changes chạy Node, Bun và Worker với flag on/off | Actual entrypoints phải pass, không chỉ import service trong Node rồi gọi D1. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-EN3 · Environment | High / Repeat | Cold JWT/import/image/GC cùng tải trên actualFree runtime | Đo WorkerCPU10ms và memory128MB tách service/wall; localMiniflare không chứng nhận FreeCPU hoặc p95gates. | RELEASE_GAP |
| INT-EN4 · Environment | Medium / New | Operator đọc atlas snapshot v2.1 trong khi current TDD v2.2 | Docs phải nêu snapshot và history; không dùng manifest hash cũ để chứng nhận code mới. Automated tracking check cần giữ mapping này. | NEEDS_ADDITIONAL_TEST |
| INT-EC1 · Error Cascades | High / New | Quota missing/stale/future hoặc account feed không tin cậy | 503 và không commit; không khởi tạo quota rỗng sau restore để tiếp tục ghi. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-EC2 · Error Cascades | Critical / New | Scheduler có ports-shaped object nhưng orchestrator hoặc verification thiếu | Phải từ chối trước claim; test scheduled export cùng DB diff, không chỉ đọc gate source. | NEEDS_ADDITIONAL_TEST |
| INT-EC3 · Error Cascades | Critical / New | Readiness on nhưng gọi legacy /lab/jobs/claim hoặc complete | 409 để không bypass intent/fencing/outbox; readiness off vẫn legacy regressionPASS. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-EC4 · Error Cascades | High / Variant | Fault DB/edge tạo404/413/422/500/503 trên readiness và Access ingress | Kiểm đủ error envelopes/headers/noPII cả app và edge-generated errors; existing422/header checks chưa đủ toàn bộ matrix. | NEEDS_ADDITIONAL_TEST |
| INT-AU1 · Authorization | Critical / Variant | JWT có signed header jku trỏ attacker | Không loader nào gọi URL từ token; chỉ configuredissuer/certs. | COVERED_LOCAL · [receipt](../reports/raw/readiness-policy-2026-11-15T11-53-45-558Z/receipt.json) |
| INT-AU2 · Authorization | Critical / Repeat | Logout app xong nhưng browser vẫn giữ Access/IdP session | Local session revoke không chứng minh cookie clear/top-level Access logout/no auto-bootstrap thật; cần browser+IdP staging. | RELEASE_GAP |
| INT-AU3 · Authorization | Critical / Variant | Operator nghĩ lab readiness endpoints đã là production AdminAuth | Lab key không thay Access/JWT/session/CSRF. Không deploy lab ingress thành Admin production. | RELEASE_GAP |
| INT-AU4 · Authorization | Critical / Variant | JWKS TTL hết và refresh thất bại | Không dùng stale keyset vô thời hạn; failclosed. | COVERED_LOCAL · [receipt](../reports/raw/readiness-policy-2026-11-15T11-53-45-558Z/receipt.json) |
| INT-DI1 · Data Integrity | Critical / Variant | Retry client cũ sau Lead hard-delete | Opaque receipt tombstone chặn tái tạo PII; không cần giữ request fingerprint/customer data. | COVERED_LOCAL · [receipt](../reports/raw/wave1-2026-11-15T12-14-30-513Z/receipt.json) |
| INT-DI2 · Data Integrity | Critical / Variant | Full import/upload adapter tạo refs nhưng quên work pins | Legacy narrow importer không chứng minh pin adoption của full import; schema trigger chỉ giúp khi ownership được tạo đúng. | RELEASE_GAP |
| INT-DI3 · Data Integrity | High / New | Ledger record đúng field names nhưng có padding vượt1KiB | M002 chặn theo UTF8bytes và opaqueUUID bounds; fail migration cho dữ liệu cũ không hợp lệ, không xóa để làmPASS. | COVERED_LOCAL · [receipt](../reports/raw/wave1-2026-11-15T12-14-30-513Z/receipt.json) |
| INT-DI4 · Data Integrity | Critical / Repeat | Manual/reclaim cố đổi firstAttempt hoặc gửi lúc23h | Clock fields bất biến và đến cutoffMANUAL_REVIEW; không extend provider dedupe. | COVERED_LOCAL · [receipt](../reports/raw/wave1-2026-11-15T12-14-30-513Z/receipt.json) |
| INT-IN1 · Integration | Critical / Repeat | Resend nhận email rồi timeout trước checkpoint | Fault adapter chỉ prove callerUNKNOWN; provider replay/delivery/reference thực cần approved staging proof, không exactly-once claim. | RELEASE_GAP |
| INT-IN2 · Integration | High / Repeat | Worker readiness on nhưng Images/R2 pipeline chưa gắn adapter verified | Worker image vẫn unavailable và schedulerfailclosed; NodeSharp tests không lấp gate managed Images/private R2. | RELEASE_GAP |
| INT-IN3 · Integration | High / New | JWKS headers đã nhận nhưng body stream treo | 2s deadline phủ cả readbody và cancel; không chỉ timeout fetchheaders. | COVERED_LOCAL · [receipt](../reports/raw/readiness-policy-2026-11-15T11-53-45-558Z/receipt.json) |
| INT-IN4 · Integration | High / OutOfScope | Muốn cắm payment/CRM/webhook replay khi thấy port seam | Ngoài MVP; cần domain/contracts/inbox/signature/reconciliation riêng, không autoenable bởi Papproval. | OUT_OF_MVP |
| INT-CO1 · Compliance | Critical / Repeat | Ledger record thêmname/email/phone/message/rawRequest | Schema allowlist reject; tests typed projection không chứa PII columns; opaque IDs vẫn phải kiểm access/retention. | COVERED_LOCAL · [receipt](../reports/raw/wave1-2026-11-15T12-14-30-513Z/receipt.json) |
| INT-CO2 · Compliance | Critical / Repeat | Restore snapshot cũ cùng checkpoint/ledger bị rollback hoặc mất suffix | Cần independent latest trusted anchor và completeness; không mở UI/dispatcher nếu không xác minh được. | RELEASE_GAP |
| INT-CO3 · Compliance | High / Variant | Ledger minimum30d đã duyệt nhưng backup pins/expiry failed | Không purge ledger trước tất cả relevant restore-sets; expiry physical deletes/key rotation cần persistence/orchestration proof. | RELEASE_GAP |
| INT-CO4 · Compliance | Critical / Variant | Deletion thắng sau sendintent nhưng provider đang in-flight | Không thể unsend; cần barrier trước/sau invocation và accepted outcome, suppress mọi retry mới và nêu giới hạn rõ. | NEEDS_ADDITIONAL_TEST |
| INT-BL1 · Business Logic | High / New | P01–P12 hết approval blockers, dashboard operator tưởng cóGO | Status vẫnNO-GO và productionEnabledfalse, không tự billing/paid enablement. | COVERED_LOCAL · [receipt](../reports/raw/readiness-policy-2026-11-15T11-53-45-558Z/receipt.json) |
| INT-BL2 · Business Logic | High / New | Backlog PREPARED quá15min nhưng emailquota còn trống | 503newadmission, no orphanwrites; không queue vô hạn chỉ để giữFreebudget. | COVERED_LOCAL · [receipt](../reports/raw/readiness-entrypoint-2026-11-15T12-14-30-765Z/receipt.json) |
| INT-BL3 · Business Logic | High / Variant | Accepted lead chờ qua UTCday/month trước provider call/retry | Rebookactualsendwindow và conservative retry reservations chưa được chứng nhận; không dùng slot hômqua hay ngân sáchone-slot để hứa5attempts. | NEEDS_ADDITIONAL_TEST |
| INT-BL4 · Business Logic | High / OutOfScope | Nâng multi-tenant/RBAC hoặc đổi database để hết gate | Không mở rộng MVP/đổi stack/nớiSLO; cần quyết định riêng và migration design. | OUT_OF_MVP |

## Những điểm cần xử lý tiếp

- **Không còn approval blocker P01–P12.** Gaps hiện tại thuộc implementation/conformance, không yêu cầu Owner phê duyệt lại cùng thông số. Staging mới/billing vẫn cần phạm vi/ngân sách riêng.
- Ưu tiên Critical: real AdminAccess/IdP/browserlogout, ledgercurrentanchor/restore completeness, populatedDBbackfill và ownershippins, actualR2/Resendunknown outcomes, scheduler-beforeclaim và bindingrotation tests.
- Capacity vẫn chưa đạtGO: accountstorage/backupusage, UTCemailwindows/retryreservation, actualCPU10ms/128MB, fullmixed matrix và latencySLO cũ. Không nới SLO để hợp thức localPASS.
- P05/P09 còn cần full multipart ingestion và bounded slow upload; profile constants không tự là implementation. JWKS deadline2s đã được thực thi cho cả headers lẫnbody; không suy upload deadlines đã được thực thi tương tự.
- TDD/architecture có version mới; atlas giữ snapshot v2.1. Source SHA trong buildmanifest thuộc snapshot đó, không được dùng thay code fingerprints của receipts mới.

[JSON](KGX-POST-INTEGRATION-SCENARIOS.json) · [CSV](KGX-POST-INTEGRATION-SCENARIOS.csv) · [Integration report](KGX-READINESS-INTEGRATION-FINAL.md).

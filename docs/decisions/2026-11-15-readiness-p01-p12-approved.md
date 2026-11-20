# ADR — Owner phê duyệt P01–P12 và tích hợp readiness core

15/11/2026. **APPROVED_DESIGN** theo xác nhận trực tiếp của Project Owner: cho xử lý P01–P03 ledger/trust anchor/retention, P04 admission, P05–P07 ảnh/storage, P08–P09 cadence/deadlines, P10–P12 error/JWKS/rate limits; điều kiện không làm hỏng các feature khác.

Phê duyệt áp dụng các giá trị P01–P12 trong [readiness spec v1.0](../../reports/KGX-RELEASE-TEST-READINESS-SPEC.md), hiện được cụ thể hóa tại [profile](../../sandbox-lab/readiness/profile.mjs). Nó thay trạng thái chờ duyệt thiết kế, **không thay thế test execution, provider conformance, quota/billing verification hoặc Production GO**. Production giữ NO-GO, `productionEnabled:false`. Không suy ra quyền deploy, tạo tài nguyên trả phí, đổi billing hoặc gọi production.

## Cách tích hợp đã chọn

- Worker/Node/Bun entrypoints nhận `READINESS_ENABLED='true'` để chọn composition readiness. Mặc định tắt; đường cũ giữ hành vi và được regression-test.
- Khi bật: public lead dùng atomic outbox/admission; lab readiness commands dùng fail-closed key+Origin hiện có. Đây là local slice, không phải production Admin Access middleware hoàn chỉnh.
- Thiếu migration hoặc quota snapshot tin cậy thì từ chối ghi; không tự tạo quota trống sau restore. UTC day/month windows phải được nguồn có thẩm quyền populate/reconcile, không tin body visitor.
- Không mở HTTP endpoint để tự attest ledger, hard-delete chưa verified hoặc send provider. Legacy job mutation routes bị chặn khi readiness bật để không bypass intent/fencing; khi tắt vẫn giữ legacy behavior.
- Scheduler không claim job nếu thiếu verified orchestration/adapters/trust anchor. Fail-closed là gate thật; không đặt conformanceVerified=true dựa trên fault adapter local.
- Bổ sung verifier JWKS có cache/refresh/body/deadline bounds theo P11; unit loaders là fixture, không thay bằng chứng Access+IdP thật.

## Version và evidence

TDD hiện hành nâng v2.2 FINAL theo quyết định này. [TDD v2.1 FINAL](../history/TDD-v2.1-FINAL.md) và [architecture v2.1](../history/KGX-ARCHITECTURE-v2.1.md) giữ nguyên bytes để truy vết hashes cũ. Atlas không bị regenerate; nó là snapshot v2.1 với labels S/T/F/G, không tự chứng minh code tích hợp mới. Coverage60case và raw receipts cũ giữ nguyên.

Các gate còn thiếu chuyển từ “chờ Owner duyệt Pxx” sang “cần implementation/integration/measurement theo W2–W4”. Không đổi NOT_IMPLEMENTED/NOT_TESTED thành PASS chỉ vì có ADR này. Không nới SLO sau khi đã đo.

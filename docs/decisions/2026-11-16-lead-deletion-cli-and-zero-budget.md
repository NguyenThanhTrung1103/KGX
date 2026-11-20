# ADR — Phân xử baseline: xóa Lead qua CLI ký số, ngân sách $0/tháng và các quyết định liên quan

Ngày 16/11/2026. **APPROVED** bởi ProjectOwner (phê duyệt Decision Register v2 trong hội thoại ngày 16/11/2026). Production **NO-GO**. Quyết định này không xác nhận implementation hoặc test đã hoàn tất.

## Quyết định

1. **Xóa Lead (TD-05, P01–P03):** khởi tạo qua CLI/runbook vận hành nội bộ; giữ nguyên 45 operations của OpenAPI v2.0.0; không thêm `DELETE /api/v1/admin/leads/{id}` hay API xóa/attest ledger nào khác. Danh tính operator được chứng minh bằng chữ ký Ed25519 với khóa riêng do Owner giữ; yêu cầu đi qua một R2 bucket ops-inbox riêng (token R2 giới hạn theo bucket); Worker xác minh và thực thi trong Cron. CLI không ghi D1, không ghi R2 recovery, không hard-delete. Tra cứu chỉ bằng receipt. Nếu cơ chế này không đáp ứng yêu cầu nghiệp vụ/bảo mật, báo blocker, không tự mở API. Thiết kế: TDD §E.12.
2. **Ngân sách:** giữ TD-05 $0/tháng. Chưa phê duyệt Workers Paid hay dịch vụ trả phí. Vượt giới hạn CPU không được coi là đạt nghiệm thu.
3. **Recovery trust anchor (P02):** R2 bucket recovery riêng; Production bật R2 Bucket Lock 45 ngày, Staging dùng bucket không khóa. Digest checkpoint gửi email tới hộp thư Owner **ngay sau mỗi checkpoint thành công** (đồng bộ 1-1 với backup). Không dùng KV. Thiết kế: TDD §H.4.
4. **P12 và media:** P12 public read áp cho route nội dung; `/media/*` được bảo vệ bằng WAF Rate Limiting Rule (M1) với điều kiện tiên quyết có Custom Domain trên Cloudflare; nếu tới mốc release chưa có domain riêng thì tự động áp dụng Workers Rate Limiting binding (M2). Phương án gộp cửa sổ `rate_limit_windows` được duyệt có điều kiện, chỉ kích hoạt khi đo thực tế vượt ngưỡng. Thiết kế: TDD §E.9, §E.11.
5. **Cron:** tác vụ nền tách thành các Cron Trigger độc lập (Dispatcher, ops-inbox, retention/GC, backup/checkpoint), lịch lệch nhau, trong giới hạn 5 trigger/account của gói Free. Thiết kế: TDD §E.11 (P08).
6. **Headroom (TD-05):** trần nghiệm thu là budget TD-05 (L2); L2 phải ≤ 70% quota nhà cung cấp đã xác minh (L1); 70% của L2 chỉ là ngưỡng cảnh báo. Trần R2: Class A 700.000/tháng (cảnh báo 490.000), Class B 7.000.000/tháng (cảnh báo 4.900.000). Thiết kế: TDD §H.5a.
7. **Honeypot:** lead vẫn được lưu và trả 201; notification bị chặn là trạng thái kết thúc `FAILED/NOTIFICATION_SUPPRESSED`, không retry được, có audit. Thiết kế: TDD §E.3a.
8. **Retention tối đa:** job hoàn thành 90 ngày; UNKNOWN đã giải quyết 90 ngày sau khi giải quyết; audit 365 ngày; UNKNOWN chưa giải quyết phải escalation, không xóa tự động; khi xóa lead phải tối thiểu hóa PII ngay. Thiết kế: TDD §H.3.
9. **Migration readiness:** M-001, M-002, M-003 ở trạng thái PROPOSED; chỉ thành contract production sau review độc lập theo checklist TDD §E.11 và Owner duyệt.
10. **Normative Source Rule:** mọi câu chuẩn tắc trong SoW/DoD phải gắn trích dẫn `[src: <StableID> | <file>@<version>:<dòng>]` và khớp toàn bộ số liệu/mã lỗi/bảng SQL trong cửa sổ dòng được trích, được kiểm tra cơ học bằng `scripts/verify-normative-sources.mjs`; nguồn mô tả (`sandbox-lab/**`, `KGX-ARCHITECTURE.md`, Atlas, `reports/**` trừ giá trị P01–P12) không phải nguồn chuẩn.
11. **Sửa lỗi/biên tập:** G-01, G-09, G-10, G-12, G-14, G-15, G-16, G-17, G-18, G-19 và DISC-01/03/04/05/07 theo gói phân xử.

## Hệ quả

Cập nhật SDD v1.3, DDD v1.1, TDD v2.3 FINAL, DESIGN.md và nguồn design-system, AGENTS.md và `.agent/rules/design-system.md`, KGX-ARCHITECTURE.md, SoW/DoD v1.0.3. Không thay đổi Product Brief, OpenAPI, SQL schema hay CSV contract. Các giả định runtime (CPU, RAM, D1 rows written thực tế, tỷ lệ traffic, hiệu quả WAF, số Cron Trigger còn trống, quota thực tế của tài khoản, R2 operations) giữ trạng thái CONDITIONAL cho tới khi được đo.

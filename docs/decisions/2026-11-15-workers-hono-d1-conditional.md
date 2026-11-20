# ADR: Chọn Workers/Hono và D1 ban đầu có điều kiện

Ngày: 15/11/2026. Trạng thái: người dùng đã chốt có điều kiện trong hội thoại.

## Quyết định

- Hướng backend: Hono trên Cloudflare Workers; TypeScript là hướng implementation production.
- Database ban đầu: D1 qua binding `DB`, dùng canonical contracts và migration có version.
- Kiến trúc mục tiêu: modular monolith, tách use case/domain, port nghiệp vụ và adapter nhà cung cấp.
- **Production tiếp tục NO-GO** cho đến khi xử lý các gate thiếu và đo lại đạt tiêu chí.
- Source sandbox hiện là JavaScript ESM; không coi quyết định TypeScript là migration code đã hoàn tất.

## Căn cứ và hệ quả

[Báo cáo chọn stack](../../KGX-FULL-TECHSTACK-REPORT.md) ghi bốn sandbox; chỉ Workers/D1 có remote evidence. [Performance report](../../reports/KGX-PERFORMANCE-VALIDATION.md) ghi 51 lượt hoàn tất, một timeout và 20 lượt chưa chạy, với latency không đạt SLO. Không suy ra có lỗi runtime hoặc cần đổi toàn bộ stack.

Lựa chọn này cho phép tiếp tục thiết kế/hoàn thiện một hướng implementation. Nó không phê duyệt deploy production, thay billing, thay auth business flow, triển khai thanh toán/CRM hoặc dựng plugin marketplace. Các ví dụ tích hợp mới trong sơ đồ là phương án mở rộng tương lai.

## Tài liệu áp dụng

[Kiến trúc và phân tích mở rộng](../KGX-ARCHITECTURE.md) · [Atlas tương tác v2](../diagrams/kgx-workers-d1-v2/index.html).

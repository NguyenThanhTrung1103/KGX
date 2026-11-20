# KGX architecture diagrams

**Bản hiện hành (Post-Readiness v2.2):** [Workers/Hono + D1 Architecture Atlas v3](./kgx-workers-d1-v3/index.html) — 10 sơ đồ tương tác phản ánh đầy đủ hệ thống sau khi hoàn thiện toàn bộ 11 hạng mục readiness, đóng trust-boundary `sendBudgetPlan`, bổ sung migrations `M-001..M-003` và giữ ranh giới cổng W3/W4 ([Giải thích chi tiết](../KGX-ARCHITECTURE.md) · [Báo cáo hoàn thiện](../../reports/KGX-READINESS-COMPLETION-REPORT.md)). **Production vẫn `NO-GO`.**

## Atlas lịch sử — được bảo toàn nguyên vẹn

- **[Workers/Hono + D1 Architecture Atlas v2](./kgx-workers-d1-v2/index.html)**: Snapshot thiết kế TDD v2.1 trước khi hoàn thiện readiness (10 sơ đồ S/T/F/G, [README v2](./kgx-workers-d1-v2/README.md)). Không chỉnh sửa.
- **[Cloudflare Architecture Atlas v1](./kgx-cloudflare/index.html)**: 5 sơ đồ giai đoạn đánh giá stack ([Scout & Build v1](./kgx-cloudflare/README.md) · [Report căn cứ](../reports/261114-2337-cloudflare-stack-retest.md)).

Artifacts được tạo bằng `ak-diagram` typed IR compiler (compile offline, zero remote requests). Nhãn `L/P/G` trên Atlas v3 (và `S/T/F/G` trên Atlas v2) phân biệt rõ chứng cứ local multi-runtime, target adapter và gate cloud W3/W4 còn mở; không phải chứng nhận đã deploy production.

# KGX — Lifecycle và atlas latest

15/11/2026. TDD v2.1 FINAL, bổ sung làm rõ baseline v2.0 theo yêu cầu; TD-02–05, stack, phạm vi MVP và production NO-GO giữ nguyên. Routing ak-find-skills → ak-docs/ak-ask cho review tài liệu, ak-diagram để compile typed IR và reader offline. Không thay application code/contracts, deploy hoặc bật dịch vụ trả phí.

| Phản hồi | Xử lý / vị trí |
|---|---|
| Update / unpublish / orphan | TDD E.6/E.7; sơ đồ05/10. Update detach refs atomic; unpublish chuyển DRAFT, không hard-delete Project. Draft/shared/homepage/import/jobs/backup pins còn tham chiếu thì chưa được xóa |
| Stuck job | TDD E.8; sơ đồ04/07. Source lab đã reclaim lease hết hạn; làm rõ scheduled production recovery. Canonical RUNNING/lease_until, không invent IN_PROGRESS/UNKNOWN enum. Persist intent trước external call; UNKNOWN logic phải reconcile, không blind resend |
| Read/cache | TDD E.9; sơ đồ09. Indexed published queries, signed cursor/bounded pagination và abuse budget. Giữ no-store HTML/API/media; assets fingerprint immutable. Không đưa KV/Cache API nội dung vào trái baseline; muốn thay cần ADR/invalidation/privacy và benchmark riêng |
| Images / Free limits | TDD E.10; sơ đồ02/05. Stream private source, four fixed WebP profiles,20.000.000bytes/40MP. Client preflight tùy chọn, server vẫn kiểm. Managed transform khác WorkerCPU; đo CPU/memory thực, HTTP và Cron Free10ms, không mặc định ảnh5MB chắc chắn1102 |
| Admin vs public guards | Sơ đồ02/03: Access+IdP MFA→JWT+session+CSRF; public lead→Origin/schema/rate/idempotency guard. Turnstile optional defense, không thêm dependency mặc định hoặc thay server validation |
| Encoding | Sửa author-diagrams.mjs: Lưu original private, Toàn cảnh và narrative. Regenerate JSON/HTML/SVG, kiểm browser/deep links |

## Không suy diễn thành production implementation

GC candidate/tombstone, operation journal/checkpoints, backup pins, deletion ledger và typed provider intent cần persistence/migration/atomic-plan review trước implementation. Sơ đồ T không làm phát sinh bảng/enum đã chạy. Race attach-vs-delete phải có exclusion marker: attach conflict khi DELETING; delete external R2 xác nhận rồi mới finalize metadata có fencing. Không thể chỉ SELECT references rồi DELETE R2 sau await.

No-store ngăn reuse cache hợp lệ ở request mới; không thu hồi bytes đã tải hoặc request đang chạy. Original luôn private. Purge chỉ là remediation nếu đã deploy cache sai, không thay authorization.

Lead12tháng, yêu cầu xóa ẩn ngay/không gửi notification mới, hard-delete<=7ngày; jobs/audit/UNKNOWN chỉ giữ metadata tối thiểu cần đối soát, không giữ PII trái yêu cầu. Backup14ngày sau snapshot cuối có thể khiến dữ liệu còn tới gần21ngày từ request nếu delete vào ngày7; replay deletion ledger trước restored service.

## Validation và tái tạo

[Atlas](../docs/diagrams/kgx-workers-d1-v2/index.html):10 views,130 grounded entities. Build kiểm JSON Schema, IR semantics, grounding, geometry không overlap/cross unrelated nodes, deterministic HTML/SVG, không external embeds. [Browser evidence](../docs/diagrams/kgx-workers-d1-v2/browser-validation.json) ghi tab/node counts, overview/search/focus/keyboard/deep link và JS/network errors. Các kiểm tra này chỉ chứng minh tài liệu/reader, không phải application/security/GC conformance.

```powershell
node docs/diagrams/kgx-workers-d1-v2/author-diagrams.mjs
node docs/diagrams/kgx-workers-d1-v2/build-diagrams.mjs
node docs/diagrams/kgx-workers-d1-v2/verify-browser.mjs
```

Nguồn chính thức đối chiếu: [Images binding](https://developers.cloudflare.com/images/optimization/binding/) nhận byte stream và gọi capability managed; [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) tách CPU khỏi network wait, Free HTTP/Cron10ms và memory128MB. Không dùng elapsed image-service duration làm WorkerCPU.

Chưa chạy ak-scenario sweep, benchmark, cloud smoke hoặc cleanup. Release vẫn cần D1 race/crash tests, privacy conformance, provider reconciliation, quota/capacity/CPU/restore và performance gates đã có.

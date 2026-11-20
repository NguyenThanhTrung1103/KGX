# Sandbox Architecture Experiment v0.1

Status: người dùng cho phép viết/chạy sandbox ngay trong hội thoại, trước các phase tài liệu còn lại. Đây là thử nghiệm cô lập, không phải production implementation hoặc phê duyệt stack cuối.

## Kiến trúc trước khi chạy

Baseline đã duyệt: modular monolith, public/Admin tách quyền, relational DB, Lead + notification atomic, Media processor riêng, durable job lease. Prototype cũ không dùng làm baseline tốc độ vì có phạm vi/RBAC/dataset khác.

```mermaid
flowchart LR
    L[Loopback-only test driver] --> H[HTTP adapter]
    H --> C[Portable domain slice]
    C --> Q[Prepared SQL / atomic writes]
    Q --> D[(Disposable SQLite or local D1)]
    C --> I[Image adapter when available]
```

## Kiến trúc đề xuất để đối chiếu

R0: mỗi HTTP read prepare statement mới; các writes vẫn parameterized và transaction đúng nghiệp vụ.

R1: cùng handler, response và SQL nhưng cache prepared read statements tại adapter có hỗ trợ, bounded work, cùng indices. Không cache public data hoặc bỏ authorization. Với D1 statement object caching không tương đương DB server prepared-plan reuse; report chỉ mô tả khác biệt đã chạy. R1 chưa được coi nhanh hơn cho tới số đo; đây là tối ưu triển khai nhỏ trên kiến trúc đã duyệt, không thay kiến trúc bằng microservices.

Ứng viên: A Node/Hono/SQLite; B Workers/Hono/local D1 qua Miniflare; C Bun/Hono/SQLite; D Go/net/http/SQLite. Mỗi ứng viên phải dùng cùng fixture/HTTP workload. Local Miniflare không đại diện Cloudflare edge network, quotas, Images hoặc D1 production.

## Phạm vi executable slice

Public reads/filter/detail, draft isolation, contact validation và atomic Lead+notification/idempotency, constrained Admin test action, CSV500 nhập nháp vào DB, image WebP khi native adapter có sẵn, durable lease/retry simulation và backup/restore local khi khả thi. Synthetic email stub, không gửi người thật. Fixture/schema cho slice được ghi riêng, không tuyên bố đã triển khai 45 operations của OpenAPI production.

Các routes `/lab/*` chỉ cho thử nghiệm loopback, dùng capability token ngẫu nhiên chỉ nằm trong memory, không production auth implementation. Password/session/CSRF đầy đủ, Web UI/SEO/a11y, signed estimate, provider email thật, Cloudflare Images/R2 và restore liên provider chưa chạy phải NOT_TESTED. Test CSRF của lab chỉ xác minh chặn Origin khác, không chứng minh login CSRF production.

Script phải tự tạo thư mục state riêng mỗi run, không mở prototype DB, không dùng tài khoản demo, không truy cập Workers đang public, không deploy. Mọi endpoint do harness tạo bind 127.0.0.1; test driver không nhận target URL bên ngoài. Capability token không ghi report. Không quét host/network khác.

## Cách kết luận

Report tách (1) measured subset (2) findings đã chứng minh (3) static risks cần xác nhận (4) NOT_TESTED. Không chấm đủ trọng số35/25/20/20 khi deployment/restore/provider chưa đo. Có thể công bố nhanh nhất trong phép đo local slice, không chọn production winner.

Dataset/timing/runtime/dependency versions, hashes và raw samples được lưu cùng report. Có ít nhất3 lượt đọc mỗi variant, đổi thứ tự R0/R1; sample nhỏ không đủ chứng minh architectural superiority. Thời gian/size frontend/source chỉ là dữ liệu tham khảo, không đồng nghĩa dễ bảo trì/mở rộng. TDD vẫn là baseline đầy đủ.

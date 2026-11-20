# KGX — Bảng chọn Tech Stack và Nginx

**Ngày:** 2026-11-15 · **Trạng thái:** tham khảo để chọn, không chốt stack/plan.

## Khuyến nghị

Với đích Cloudflare Workers + D1 Free, ứng viên phù hợp nhất là **TypeScript + Hono trên Workers, D1 qua binding**. Đây là lựa chọn tương thích runtime và vận hành nhất, không phải khẳng định nhanh nhất trong benchmark hay ít CVE nhất tuyệt đối. Node/Bun/Go + SQLite hữu ích làm sandbox hoặc host riêng, nhưng không chạy trực tiếp cùng kiến trúc Worker/D1.

## So sánh theo môi trường đích Workers + D1 Free

Điểm 1–5 phản ánh độ phù hợp kiến trúc cho đích đã nêu, không phải kết quả security audit.

| Stack | Chạy trực tiếp trên Workers | D1 binding | Fit Free | Performance tiềm năng trên đích | Bề mặt vận hành / CVE | Kết luận |
|---|---:|---:|---:|---|---|---|
| TypeScript + Hono + Workers + D1 | 5 | 5 | 5 | Tốt nhất về đường request: không có app server trung gian; cần đo latency và CPU deployed | Ít thành phần tự vận hành; vẫn cần audit dependency, binding, auth và app code | Khuyến nghị nếu Cloudflare là đích |
| Node.js + Hono + SQLite | 1 | 1 | 1 | Có thể tốt trên host riêng; không tương đương Worker runtime hay D1 | Ecosystem lớn, scan thuận tiện nhưng nhiều package có thể tăng bề mặt | Sandbox/local hoặc host riêng |
| Bun + Hono + SQLite | 1 | 1 | 1 | Smoke local biến thiên, không dự báo Worker edge | Runtime/native compatibility và nhịp security advisory cần theo dõi | Sandbox/local, không tận dụng D1 binding |
| Go + SQLite | 1 | 1 | 1 | Có thể nhanh trên VM/container; không chạy trực tiếp như Worker trong phương án hiện tại | Binary gọn nhưng module, SQLite driver và OS vẫn cần SBOM/audit | Chỉ hợp nếu đổi sang host riêng |

Không có cơ sở khẳng định một stack “ít CVE nhất” chỉ từ số package hoặc smoke test. Cần so SBOM/lockfiles cùng thời điểm, runtime/OS, advisories direct/transitive, reachability, vá lỗi và security tests. Cloudflare giảm việc tự quản trị OS/server, nhưng không loại bỏ lỗi ứng dụng hay cấu hình.

## Đọc số liệu sandbox

Run local Windows gần nhất (200 project, 3 lượt ngắn): Node p95 10,63ms; Workers/Miniflare 70,73ms; Bun 19,65ms; Go 10,33ms. Đây không phải so sánh công bằng với deployed Edge/D1 và không đo quota Free. Adversarial 112 PASS/0 FAIL chỉ tính các probes đã hiện thực; nhiều phần vẫn chưa kiểm chứng. [Run report](../sandbox-lab/results/2026-11-15T02-29-29-082Z/REPORT.md) · [Raw results](../sandbox-lab/results/2026-11-15T02-29-29-082Z/results.json).

## Hạn mức Cloudflare Free cần cân nhắc

Tài liệu hiện hành ghi Workers Free có 100.000 requests/ngày, 10ms CPU/request và 128MB memory; D1 Free có tối đa 10 databases/account, 500MB mỗi DB, 5GB tổng storage, Time Travel 7 ngày và 50 truy vấn D1 mỗi invocation. Ngưỡng đọc/ghi D1 Free hằng ngày được enforce; vượt ngưỡng thì query lỗi tới lúc reset. Vì vậy tránh xử lý ảnh nặng/CSV dài đồng bộ trong Worker CPU 10ms; lưu ảnh ở object storage, index/paginate để giảm rows read, và kiểm tra quota thực tế trước khi chọn Free. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [D1 Free enforcement](https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/).

## Nginx đứng trước

Nếu hệ thống chạy thuần Workers + D1, **không cần Nginx**. D1 không có endpoint HTTP public để Nginx chặn; Worker gọi D1 qua binding. Nginx thêm VPS/container, TLS, cập nhật bản vá, monitoring, một hop và một điểm lỗi. Để lọc traffic dùng Cloudflare WAF/Rules và route Worker; tắt `workers.dev` nếu dùng domain riêng và không muốn hostname phụ. [Workers routes/domains](https://developers.cloudflare.com/workers/configuration/routing/).

Nginx hợp lý khi có origin riêng như Node/Go server. Khi đó Cloudflare có thể proxy vào Nginx, Nginx allowlist method/path, giới hạn body/rate và origin phải chặn truy cập bypass trực tiếp. Đó là kiến trúc host riêng hoặc Worker proxy → origin, khác với Worker làm origin + D1 binding.

Swagger/OpenAPI: tốt nhất không mount UI/API docs trong production. Giữ OpenAPI trong repo; nếu docs cần nội bộ, bảo vệ bằng Cloudflare Access hoặc auth phía server. Nginx deny path chỉ có hiệu lực nếu mọi request chắc chắn đi qua Nginx và không có hostname/origin bypass. Ẩn Swagger không thay thế auth cho API.

```nginx
# Ví dụ khái niệm, chỉ khi có Nginx origin
location = /openapi.json { return 404; }
location ^~ /swagger/    { return 404; }
location ^~ /api/docs/   { return 404; }
```

## Phiếu lựa chọn

| Quyết định | Ghi chú của bạn |
|---|---|
| Bắt buộc chạy trực tiếp Workers + D1? | |
| Chấp nhận giới hạn Free 100k request/ngày và 10ms CPU/request? | |
| Có origin VPS riêng cho Nginx không? Vì sao? | |
| Swagger/docs: public, nội bộ hay không phục vụ production? | |
| Stack chọn | Chưa chốt |

Đây là tài liệu tư vấn trong giai đoạn brainstorm; chưa tạo implementation plan hay khóa công nghệ.

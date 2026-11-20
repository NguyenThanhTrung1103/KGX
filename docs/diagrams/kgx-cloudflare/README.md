# KGX Cloudflare Architecture Atlas

Phiên bản1.0 · 2026-11-15 · Scout + diagram dựa trên report kiểm thử; không sửa stack hoặc triển khai ứng dụng.

Mở **[index.html](./index.html)** để xem cả5 sơ đồ tương tác trong một file HTML tự chứa. Các reader không tải font, script hoặc dữ liệu từ CDN. Mỗi sơ đồ cũng có HTML riêng, SVG vector và JSON IR để cập nhật.

## Các sơ đồ

| Sơ đồ | Nội dung | Reader | SVG | Source |
|---|---|---|---|---|
|01 · Tech stack|Worker/Hono, D1, R2/Images, tooling, auth gate và job processing|[HTML](./01-tech-stack.html)|[SVG](./01-tech-stack.svg)|[JSON](./01-tech-stack.json)|
|02 · Traffic/data|Public read, lead write, CMS mutation, durable jobs và phân vùng PII|[HTML](./02-traffic-data-flow.html)|[SVG](./02-traffic-data-flow.svg)|[JSON](./02-traffic-data-flow.json)|
|03 · Lead sequence|Validate, idempotency, atomic commit, receipt rồi notification|[HTML](./03-lead-sequence.html)|[SVG](./03-lead-sequence.svg)|[JSON](./03-lead-sequence.json)|
|04 · Functions|Entrypoints → guards → use cases → ports → storage/provider|[HTML](./04-function-map.html)|[SVG](./04-function-map.svg)|[JSON](./04-function-map.json)|
|05 · Media|Upload/URL, validate, private source, WebP, READY và public-reference authorization|[HTML](./05-media-workflow.html)|[SVG](./05-media-workflow.svg)|[JSON](./05-media-workflow.json)|

Nhãn **L** = đã kiểm chứng trong local slice; **P** = thiết kế/đề xuất production; **G** = gate còn phải xác minh hoặc duyệt. Màu của compiler biểu thị vai trò, không biểu thị PASS/FAIL. Node L không có nghĩa đã deploy hoặc toàn bộ module đã hoàn thành.

Trong reader: nhấp node để xem mô tả/nguồn; `/` tìm kiếm, `R` xem route, `L` lọc role, `F` trình chiếu, `[`/`]` chuyển chapter, `M` replay animation. SVG dùng để nhúng vào tài liệu hoặc xuất hình.

## Scout report — relevant files

| File | Vai trò / phát hiện |
|---|---|
|[Report nguồn](../../reports/261114-2337-cloudflare-stack-retest.md)|Đề xuất TypeScript/Hono/Workers + D1/R2/Images;112 PASS/0 FAIL chỉ trong scope thực thi, còn80 ô chưa đủ evidence|
|[SDD](../../SDD.md)|Kiến trúc module,4 surfaces, no-store cho content, Media private/READY và backup|
|[DDD](../../DDD.md)|Command/query names, state transitions và boundaries; không biến module thành microservices|
|[TDD](../../TDD.md)|D1 batch/assertions, lease/fencing, transaction boundaries, Media và hashing gates|
|[OpenAPI](../../contracts/openapi.json)|Route contracts production; lab chưa đủ45 operations|
|[SQL schema](../../contracts/schema.sqlite.sql)|D1-compatible logical data: content/refs, lead/snapshot, jobs, Media, sessions/imports|
|[worker.mjs](../../../sandbox-lab/worker.mjs)|Worker fetch entrypoint, singleton Hono app và D1 adapter; không có Node/Bun/Sharp runtime dependency|
|[core.mjs](../../../sandbox-lab/core.mjs)|Public read, submit closure, lead/job batch, lease claim/complete và CSV fixture3 cột|
|[transport.mjs](../../../sandbox-lab/transport.mjs)|Bounded byte stream, strict UTF-8 và UUID structure|
|[Fit probe](../../../sandbox-lab/results/cloudflare-fit-2026-11-14T16-36-05-052Z.json)|Worker bundle26987bytes/gzip11041bytes, D1 local assertion rollback, PBKDF2 local-only probe|

Không kế thừa prototype cũ thành production topology. Không thêm Redis, Cloudflare Queues, Durable Objects hoặc microservices vì report/SDD chưa yêu cầu. `background_jobs` trong sơ đồ là bảng D1, không phải sản phẩm Cloudflare Queues.

## Function mapping — actual vs planned

| Chức năng | Mã/contract | Trạng thái |
|---|---|---|
|HTTP ingress|`worker.fetch()` → `createApp()`|L: entrypoint local; production ingress chưa đo|
|Đọc input an toàn|`boundedBytes()`, `boundedText()`, `validUUID()`|L: byte cap/UTF-8/UUID assertions đã kiểm|
|Danh mục/chi tiết|Hono GET handlers, `db.all()` / `db.get()`|L: PUBLISHED/filter/detail subset; full response/pagination còn thiếu|
|Nhận liên hệ|`submit()` → `db.atomic()`|L: idempotency, lead+job atomic, receipt sau commit; full optional fields/proof chưa đủ|
|D1 adapter|`all/get/atomic` trong `worker.mjs`|L: prepared binding và batch/rollback|
|Jobs|POST `/lab/jobs/claim`, `/lab/jobs/complete`|L: SQL lease/fencing/reclaim/budget; scheduler/email dispatch là P|
|Viết bài/homepage|CreateDraft, UpdateProject, Publish/Unpublish, UpdateHomepageSection|P: use cases từ DDD; full Admin routes chưa có|
|CSV production|Upload/Validate/ConfirmImportBatch, ProcessImportRow|P:23 cột và durable Batch/Row; lab chỉ fixture3 cột|
|Khái toán|SaveEstimatorDraft, SaveApproveAndEnableEstimator, CalculateEstimate, EstimateSigner|P: chưa có formula KGX được duyệt; được ra mắt OFF|
|Media production|RegisterUpload, IngestRemoteImage, CompleteMediaProcessing, AuthorizeMediaDelivery|P: private R2/Images/EXIF/public-reference gateway chưa chứng nhận|
|Xác thực|LoginAdmin, session, CSRF, password verification|G: capability lab không phải auth production; Access/MFA chỉ là đề xuất|

Tên trong function map là tên responsibility/use case khi chưa có implementation; không phải mọi tên đều là function đã export trong source.

## Những điều sơ đồ phải giữ đúng

1. Browser không truy cập D1 hoặc private R2 trực tiếp; gateway kiểm quyền trước phục vụ Media/cache.
2. Public chỉ đọc PUBLISHED; content/HTML/API no-store để thấy cập nhật ở lần đọc tiếp. Fingerprinted assets có cache riêng.
3. Lead + optional snapshot + pending notification được commit trong cùng transaction. Gửi email sau commit; provider lỗi không xóa Lead.
4. Metadata/variants READY chỉ sau object bắt buộc tồn tại. DB và object storage không có transaction chung.
5. Session/CSRF/hashing deployment còn gate; không tự thay email/password bằng managed identity hoặc giảm hash work factor.
6. TypeScript là hướng source production được khuyến nghị; lab hiện dùng module JavaScript portable. Node/Bun là tooling/reference, Go executable không phải runtime Workers trong kiến trúc này.

## Validation và build

Compiler chính thức của skill **ak-diagram3.0** được gọi offline, preset `editorial`, light theme, finite trace animation. [grounding.json](./grounding.json) gắn mọi node với status/nguồn; [build-manifest.json](./build-manifest.json) chứa hashes và thống kê.

```powershell
cd D:\VibeCode\KGX
node docs/diagrams/kgx-cloudflare/build-diagrams.mjs
```

Mặc định đọc skill từ `~/.codex/skills/ak-diagram`; có thể đặt `AK_DIAGRAM_DIR`. JSON Schema validation dùng Ajv đã có trong sandbox-lab. Build kiểm schema/IDs/endpoints, source files, node overlap/bounds, edge obstacles, SVG deterministic và không embed tài nguyên HTTP ngoài.

## Unresolved questions / gates

- Auth deployment và password hashing limits; optional Access/MFA cần quyết định riêng.
- R2/Images integration, xử lý EXIF/GPS và kiểm quyền ảnh nháp; email provider thật.
- Full CMS/CSV/proof/estimator, DB+Media restore và deployed performance chưa hoàn thiện.
- Các sơ đồ là mô hình mục tiêu được grounded bằng report/baseline; không xác nhận production readiness hoặc tạo quyết định nghiệp vụ mới.

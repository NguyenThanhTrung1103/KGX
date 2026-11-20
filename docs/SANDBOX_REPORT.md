# KGX — Báo cáo Sandbox, Performance và Security Checks

> Đã có [báo cáo adversarial48 scenarios](./SANDBOX_ADVERSARIAL_REPORT.md) tìm thấy các lỗi mà pilot dưới đây chưa kiểm tra. “70 checks” ở report này là10 tình huống lặp trên7 biến thể; không phải bằng chứng đủ để chọn production stack.

| Thuộc tính | Giá trị |
|---|---|
| Run | 2026-11-14T15-42-43-665Z |
| Trạng thái | Đã chạy thử nghiệm local; chưa chọn production stack |
| Máy chạy | win32/x64; 13th Gen Intel(R) Core(TM) i5-1335U; 12 logical CPUs |
| Workload | 10 closed-loop clients; 3 lượt × 3s mỗi biến thể |
| Dataset | 200 bài tổng hợp: 180 public, 20 draft; import thêm 500 nháp/biến thể |
| Phạm vi | Lát cắt thực thi DB thật; không phải toàn bộ 45 API operations hoặc pentest production |

## 1. Kết luận có thể rút ra

Đã thực thi 7 biến thể trên bốn ứng viên. Có 70 lượt kiểm tra bảo mật/toàn vẹn trong phạm vi lab, 0 FAIL. Trạng thái PASS chỉ áp dụng những kiểm tra đã chạy, không khẳng định ứng dụng không có rủi ro.

Các số đo dưới đây là bằng chứng sơ bộ về lát cắt local. Không dùng độ chậm của Miniflare để kết luận Cloudflare production chậm; không chọn production winner khi pipeline ảnh, deployment, chi phí và restore đầy đủ chưa đo.

## 2. Kết quả đo thực tế

| Stack | Kiến trúc | Trạng thái slice | Median read p95 (ms) | Median req/s | CSV500 (ms, 1 lượt) | WebP slice | DB snapshot local |
|---|---|---|---:|---:|---:|---|---|
| A-node | R1 | MEASURED_SLICE_PASS | 7.37 | 2842.88 | 493.34 | PASS | PASS |
| A-node | R0 | MEASURED_SLICE_PASS | 16.79 | 1124.96 | 1278.40 | PASS | PASS |
| B-workers-local | R0 | MEASURED_SLICE_PASS | 74.45 | 152.35 | 4295.50 | NOT_TESTED | NOT_TESTED |
| C-bun | R0 | MEASURED_SLICE_PASS | 9.20 | 1966.06 | 1206.51 | PASS | PASS |
| C-bun | R1 | MEASURED_SLICE_PASS | 5.00 | 3259.80 | 1277.48 | PASS | PASS |
| D-go | R1 | MEASURED_SLICE_PASS | 8.13 | 2214.83 | 956.46 | NOT_TESTED | PASS |
| D-go | R0 | MEASURED_SLICE_PASS | 7.71 | 2177.36 | 988.02 | NOT_TESTED | PASS |

Biến thể có median read p95 thấp nhất trong run này: **C-bun R1 — 5.00ms**. Đây không phải kết luận về hiệu năng tổng thể hoặc production.

CSV và image chỉ một lượt/biến thể, không có đủ độ lặp để kết luận ưu thế bền vững. Ảnh là PNG RGBA màu phẳng, không đại diện ảnh công trình. HTTP load có generator trên cùng máy, chưa resource-cap hoặc kiểm soát mọi hoạt động OS; có thao tác go vet ở đầu lượt tổng hợp nên số Node đầu lượt có thể bị ảnh hưởng. Cần chạy workload TDD dài và môi trường kiểm soát trước quyết định.

## 3. Kiến trúc trước và đề xuất sau

[Thiết kế trước khi chạy](./SANDBOX_ARCHITECTURE.md) giữ modular monolith, prepared SQL, atomic writes, durable notification và privacy boundaries.

- **R0:** chuẩn bị read statement cho mỗi request.
- **R1:** tái sử dụng prepared read statement ở adapter Node/Bun/Go; không cache public content hoặc bỏ kiểm tra quyền.
- Core, indices, dataset, SQL và invariants giống nhau. Đây là tối ưu triển khai trên kiến trúc, không phải đo một kiến trúc microservices mới.
- Không gán R1 cho D1 vì caching wrapper client không chứng minh server prepared-plan reuse.

| Stack | R0 p95 | R1 p95 | Nhận xét giới hạn |
|---|---:|---:|---|
| A-node | 16.79 | 7.37 | R1 thấp hơn trong lượt này; cần lặp và kiểm soát nhiễu |
| C-bun | 9.20 | 5.00 | R1 thấp hơn trong lượt này; cần lặp và kiểm soát nhiễu |
| D-go | 7.71 | 8.13 | Chưa thấy lợi ích R1; không mặc định tối ưu này tốt hơn |

## 4. Bảo mật và rủi ro

Đã kiểm tra thật trong lab:

- Endpoint quản trị lab từ chối thiếu capability và chặn write khác Origin.
- Không lộ bài nháp qua detail; SQL injection qua filter không thay đổi query.
- Contact rỗng/sai và JSON hỏng bị từ chối.
- 8 request cùng idempotency key chỉ tạo một Lead + một email job; khác payload trả conflict.
- Inject lỗi DB sau insert dẫn tới rollback Lead và job.
- Claim job cạnh tranh không nhận cùng pending job nhiều lần; token cũ không complete được.
- Response có no-store và nosniff.

Dependency audit npm sau ghim lại dependencies: **0 advisory** tại thời điểm audit. Ban đầu phát hiện3 packages mức high trong cây Miniflare (sharp/undici và dependency chain); đã lưu audit trước thay đổi và chạy lại smoke tests sau overrides. Audit0 không chứng minh không có zero-day hoặc lỗi business logic. Go module vulnerability scan/govulncheck chưa chạy.

Quét đọc-only 10 file prototype có 43 pattern cần review. Xem [static-review.json](../sandbox-lab/results/2026-11-14T15-42-43-665Z/static-review.json). Không in secret values; pattern innerHTML không tự động là XSS nếu dữ liệu đã escape. Không sử dụng tài khoản/mật khẩu tìm thấy để đăng nhập website.

| Risk / giới hạn | Trạng thái | Ảnh hưởng |
|---|---|---|
| Chưa có session/login/password/CSRF đầy đủ của sản phẩm trong slice | NOT_TESTED | Capability lab không đủ cho production |
| Full CSV23 cột, quoted newline/URL ingestion/SSRF | NOT_TESTED | CSV lab chỉ3 cột; không coi là importer hoàn chỉnh |
| Worker Images/R2 thật và Go libvips/WebP | NOT_TESTED | Không xếp hạng pipeline ảnh giữa bốn stack |
| Draft image gateway / GPS/EXIF / ảnh thực tế | NOT_TESTED đầy đủ | Không suy ra privacy/visual acceptance production |
| Signed estimator/config approval | NOT_TESTED | Domain tests đầy đủ vẫn cần triển khai theo TDD |
| Email thật, timeout sau provider accept, retries đủ vòng đời | NOT_TESTED | Job transaction/lease pass không chứng minh email delivery |
| Backup DB+Media cross-provider, RPO/RTO | NOT_TESTED | Local SQLite roundtrip không phải production recovery |
| Deploy/rollback/secret rotation và monthly cost | NOT_TESTED | Chưa đủ điểm vận hành/tin cậy/chi phí |
| Load thử ngắn, Windows không resource cap, driver cùng host | Giới hạn phép đo | Không chứng minh tải production hoặc khác biệt nhỏ |
| Input/HTTP body của lab chưa có streaming production hardening | Không deploy lab | Không đưa server thử nghiệm lên public |

Prototype cũ có seed credential literals và cookie/hash policy khác baseline mới; đây là hạng mục hardening cần review nếu tái sử dụng. Chưa kiểm chứng deployment public có dùng cấu hình đó hay không. Không tự sửa prototype trong nhiệm vụ này.

## 5. Gọn và dễ mở rộng

| Hướng | Bằng chứng thiết kế/source hiện có | Chưa được chứng minh |
|---|---|---|
| Node/Bun | Cùng core.mjs và SQLite adapter; entrypoint/runtime khác; Sharp đã chạy | Vận hành dài hạn, module-change drill và resource cap |
| Workers | D1 adapter nhỏ, cùng core TS, không quản lý OS | Limits/cost/Images/backup khi deploy thật; emulator overhead khác production |
| Go | HTTP+SQL độc lập, binary backend local khoảng 15.42MiB | Có code nghiệp vụ riêng cần parity tests; binary hiện chưa gồm pipeline libvips |

Chưa xếp hạng “gọn nhất” bằng cách so binary Go với toàn node_modules của lab bốn runtime: phạm vi khác nhau. Chưa kết luận “dễ mở rộng nhất” từ throughput; Node/Bun có lợi thế dùng chung core đã quan sát được, còn module extension/deploy drill vẫn cần đo.

## 6. Quyết định

**Chưa chốt production stack.** Bun R1 là ứng viên đáng tiếp tục kiểm chứng về read latency trong phép đo này; Node/Bun đều đã thực thi WebP slice. Giữ Go và Cloudflare trong vòng đánh giá khi bổ sung pipeline và staging thật, không loại chỉ dựa local emulator hoặc thiếu native adapter trong pilot.

Bảng35/25/20/20 trong TDD vẫn NOT_TESTED. Để chốt cần conformance đủ DV-01–22, ảnh thật/WebP cho bốn stack, workload dài/resource-cap, dependency review Go, deployment/ops drill và DB+Media restore. Không có dữ liệu nào trong pilot cho phép kết luận “không có risk”.

## 7. Artifact và chạy lại

- [Raw report](../sandbox-lab/results/2026-11-14T15-42-43-665Z/REPORT.md)
- [Raw results và latency samples](../sandbox-lab/results/2026-11-14T15-42-43-665Z/results.json)
- [Run manifest và hashes](../sandbox-lab/results/2026-11-14T15-42-43-665Z/manifest.json)
- [Dependency audit](../sandbox-lab/results/2026-11-14T15-42-43-665Z/audit.json)
- [Audit trước overrides](../sandbox-lab/results/2026-11-14T15-42-43-665Z/audit-before-overrides.json)
- [Hướng dẫn/script](../sandbox-lab/README.md)
- [Kiến trúc thử nghiệm](./SANDBOX_ARCHITECTURE.md)

```powershell
cd D:VibeCodeKGXsandbox-lab
node --no-warnings run.mjs --seconds=3
node summarize.mjs 2026-11-14T15-42-43-665Z
```

Script bind127.0.0.1, tự tạo DB mới và dọn process con của chính nó. Không nhận external target, không pentest website public, không deploy, không dùng DB hoặc PII thật. Các trial lỗi được giữ trong results để truy vết. Báo cáo này được sinh từ raw evidence; không có điểm hoặc số đo giả.

# KGX — FINAL: Tổng hợp chọn tech stack, sandbox và Cloudflare Workers + D1

**Ngày tổng hợp: 15/11/2026. Trạng thái: người dùng đã chốt Workers/Hono + D1 ban đầu có điều kiện; production NO-GO.**

Quyết định mới nhất: [ADR có điều kiện](docs/decisions/2026-11-15-workers-hono-d1-conditional.md). Xem [kiến trúc và khả năng mở rộng](docs/KGX-ARCHITECTURE.md) và [atlas tương tác v2](docs/diagrams/kgx-workers-d1-v2/index.html). Các số liệu lịch sử dưới đây giữ nguyên; “chưa chốt” trong phần mô tả các vòng test trước không thay thế quyết định mới này.

Đây là file tổng kết để ra quyết định, gộp TDD, các lần sandbox/retest, staging auth và performance validation. Các báo cáo/raw evidence cũ được giữ nguyên để truy vết. “FINAL” là bản tổng hợp của những phép thử đã làm, không phải chứng nhận production và không thay người dùng chốt công nghệ.

## 1. Những điều có thể kết luận ngay

1. **Đã thực thi bốn ứng viên:** Node.js + Hono + SQLite; Workers + Hono + D1 local; Bun + Hono + SQLite; Go + net/http + SQLite. Không phải sáu stack.
2. **Chỉ Workers R0 + D1 đã được deploy và đo trên Cloudflare thật.** Node/Bun/Go chưa được benchmark trên VPS/container production hoặc với D1 remote trong workflow này.
3. Nếu đích bắt buộc là **Workers + D1**, hướng phù hợp trực tiếp nhất trong các ứng viên đã thử là **TypeScript/Hono thiết kế cho Workers, truy cập D1 qua binding**. Đây là nhận định về độ phù hợp nền tảng, chưa phải chứng minh stack nhanh nhất.
4. **Không có stack nào đã đạt đầy đủ production readiness.** Sandbox có 112 adversarial PASS nhưng còn 80 ô chưa được kiểm chứng; không được gộp thành toàn bộ hệ thống an toàn.
5. **Performance Cloudflare mới nhất: NO-GO cho origin, vị trí generator và workload đã thử.** Read/write p95 vượt SLO; một request update timeout làm dừng ma trận. Chưa xác định được lỗi source ứng dụng hay nguyên nhân bottleneck để sửa.
6. Có thể **chốt hướng công nghệ** mà vẫn giữ **gate production chưa đạt**. Chọn Workers không có nghĩa được bỏ qua NO-GO; chọn Node/Bun/Go cũng chưa có evidence production tương đương để thay thế ngay.

**Nhận định để bạn cân nhắc:** ưu tiên Workers/Hono/D1 nếu muốn ở Cloudflare và giảm vận hành server. Ưu tiên đánh giá tiếp Node/Hono trên host riêng nếu cần kiểm soát process, native image processing và storage/transaction theo mô hình server. Dữ liệu hiện có chưa đủ để chốt Bun hoặc Go làm production winner chỉ vì benchmark local.

## 2. Chính xác đã test stack nào?

| Mã | Implementation đã chạy | Database thực sự dùng | Biến thể | Môi trường đã đo | Đã deploy Cloudflare thật? |
|---|---|---|---|---|---|
| A | Node.js + Hono, shared core JavaScript ESM | `node:sqlite`, SQLite WAL | R0 và R1 trong pilot; run tổng kết dùng R1 | Windows, HTTP loopback, Node v24.14.1 | Chưa deploy bản Node server này |
| B | Hono + Module Worker, shared core JavaScript ESM | D1 qua binding `DB`; local dùng Miniflare | R0 | Miniflare/workerd local và Cloudflare thật | **Có**, staging disposable |
| C | Bun + Hono, shared core JavaScript ESM | `bun:sqlite`, SQLite WAL | R0 và R1 trong pilot; run tổng kết dùng R1 | Windows, HTTP loopback, Bun 1.4.4 | Chưa deploy Bun server |
| D | Go + `net/http` + SQLite adapter | `database/sql` + `modernc.org/sqlite` | R0 và R1 trong pilot; run tổng kết dùng R1 | Windows executable; runtime ghi trong raw là go1.27.4 | Chưa port/deploy bản Go này lên Workers |

Các version trên là version được raw lab ghi nhận, không phải khuyến nghị dùng version mới nhất hiện nay. Hono trong sandbox là 4.13.18; Miniflare 4.20260730.0. Go module khai báo `go 1.24.0`, khác với version compiler/runtime đã ghi nhận khi chạy.

**TypeScript là hướng thiết kế trong TDD; source slice thực sự được deploy hiện là `.mjs`.** Không có phép thử riêng chứng minh một bản production TypeScript đầy đủ đã hoàn thiện. Chuyển sang TypeScript vẫn là bước implementation cần làm nếu bạn chọn hướng đó.

### R0 và R1 có nghĩa gì?

- **R0:** adapter tạo prepared-statement object cho từng lần gọi.
- **R1:** adapter SQLite tái sử dụng statement object theo SQL trong process, chủ yếu phục vụ các đường đọc.
- Cùng schema, index và business slice; không phải hai sản phẩm hoặc hai hệ quản trị DB khác nhau.
- Worker chỉ đo R0. Cache statement object của SQLite process không được mặc định coi là cache execution plan phía D1. Không suy ra “Worker R1 chắc nhanh hơn” từ kết quả Node/Bun/Go.

Nguồn: [TDD](docs/TDD.md), [SQLite adapter](sandbox-lab/sqlite-adapter.mjs), [Worker adapter](sandbox-lab/worker.mjs), [runner bốn stack](sandbox-lab/run.mjs), [manifest run mới nhất](sandbox-lab/results/2026-11-15T03-43-27-007Z/manifest.json).

## 3. Hành trình test và những kết luận trước đây cần đọc đúng

| Giai đoạn / raw run | Đã làm và phát hiện gì? | Ý nghĩa hiện tại |
|---|---|---|
| Pilot — `2026-11-14T15-42-43-665Z` | Bảy biến thể trên bốn runtime; 10 security checks/biến thể, tổng 70 PASS; read/import/image/snapshot slice | 70 lượt kiểm tra lặp, không phải 70 tình huống độc lập hoặc chứng nhận an toàn |
| Adversarial baseline — `2026-11-14T16-15-52-807Z` | 48 scenario IDs × 4 stack = 192 ô; 85 PASS, **27 FAIL**, 80 NOT/blocked | Bộ test khó đã tìm được lỗi thật mà pilot bỏ sót |
| Fix + retest — `2026-11-14T16-37-08-342Z` | Sửa validation, UTF-8, UUID, job lease/retry, Go race/method/CSV/fingerprint; 112 PASS, 0 FAIL trong phần hiện thực | Lỗi implementation được sửa; không có nghĩa toàn bộ feature production đã có |
| OWASP slice retest — `2026-11-14T17-16-13-836Z` | 12 security checks mỗi stack, tổng 48 PASS; giữ 112 adversarial PASS | Bổ sung negative tests, vẫn chưa đạt security gate đầy đủ |
| Retest ngày 15/11 — `2026-11-15T02-29-29-082Z` | Tiếp tục retest; 112 PASS/0 FAIL; các tài liệu tư vấn cũ lấy p95 từ run này | Có giá trị lịch sử; không thay số liệu run mới hơn |
| Local mới nhất — `2026-11-15T03-43-27-007Z` | Bốn ứng viên đều `MEASURED_SLICE_PASS`; 48 security PASS; 112 adversarial PASS/0 FAIL | Dùng làm bảng local tổng kết tại mục 5 |
| Staging auth — `staging-2026-11-15T03-45-43-692Z` | Fix auth fail-open; 7 core + 6 Workers auth regression; 9 remote smoke PASS; cleanup | Chứng minh deploy/auth/functional slice, chưa đo performance production |
| Performance Cloudflare — `cloudflare-2026-11-15T04-19-04-024Z` | 51 lượt hoàn tất, 1 bị hủy, 20 chưa chạy; 6.542 request đo; p95 fail và 1 timeout | **NO-GO cho phép thử này**, không phủ nhận toàn bộ nền tảng Workers |

Các bản sum cũ từng đề xuất Workers vì fit nền tảng; đề xuất đó **chưa phải production GO**. Kết quả Cloudflare mới nhất bổ sung điều kiện quan trọng: chưa đưa cấu hình đã đo vào production theo SLO đặt ra.

Ví dụ khác biệt giữa các report: tài liệu chọn stack cũ dùng run `02-29`, ghi p95 Node/Workers/Bun/Go khoảng **10,63 / 70,73 / 19,65 / 10,33 ms**. Bảng mới tại mục 5 dùng run `03-43`, nên là **2,44 / 28,88 / 1,90 / 4,03 ms**. Đây là các lượt đo khác nhau, không chọn số thấp nhất giữa các run để làm đẹp kết quả.

Đối chiếu: [pilot](sandbox-lab/results/2026-11-14T15-42-43-665Z/REPORT.md), [baseline lỗi](docs/SANDBOX_ADVERSARIAL_REPORT.md), [fix/retest](docs/reports/261114-2337-cloudflare-stack-retest.md), [sum chọn stack cũ](docs/STACK_AND_NGINX_DECISION.md), [staging auth](docs/reports/2026-11-15-staging-auth-deploy.md), [performance mới nhất](reports/KGX-PERFORMANCE-VALIDATION.md).

## 4. Từng stack đã test được gì, chưa test được gì?

### 4.1 Phần nghiệp vụ/bảo mật chung

Bốn sandbox dùng canonical schema và dữ liệu tổng hợp, với 200 project: 180 published, 20 draft, năm category. Shared core được dùng ở Node/Bun/Workers; Go hiện thực logic tương đương bằng Go, không chạy source JavaScript.

12 security checks ở run local mới nhất gồm: thiếu lab capability; chặn cross-origin write; draft không lộ public; từ chối capability giả; từ chối `totalAmount` client tự khai mà không ghi dữ liệu; parameterized SQL chống filter injection; lead validation; malformed JSON/safe error; idempotency concurrent và atomic lead+job; rollback khi inject lỗi; claim job độc quyền/stale token; no-store/nosniff.

| Loại kiểm chứng | Node R1 | Workers R0 local | Bun R1 | Go R1 |
|---|---|---|---|---|
| 12 security checks | 12 PASS | 12 PASS | 12 PASS | 12 PASS |
| Adversarial PASS / FAIL | 29 / 0 | 26 / 0 | 29 / 0 | 28 / 0 |
| NOT_IMPLEMENTED | 14 | 15 | 14 | 15 |
| NOT_TESTED | 5 | 6 | 5 | 5 |
| ENVIRONMENT_BLOCKED | 0 | 1 | 0 | 0 |
| Read list/detail, load loopback | Có | Có, D1 local | Có | Có |
| CSV fixture 500 dòng, retry/conflict/giới hạn | PASS | PASS | PASS | PASS |
| Resize ảnh bằng Sharp trong slice tổng hợp | PASS | NOT_TESTED | PASS | NOT_TESTED |
| Snapshot DB local + kiểm tra integrity/khôi phục | PASS | NOT_TESTED | PASS | PASS |
| Production login/session/CSRF đầy đủ | Chưa chứng minh | Chưa chứng minh | Chưa chứng minh | Chưa chứng minh |
| Deploy/latency/ops trên host production thật | Chưa test | Có thêm staging riêng, mục 6 | Chưa test | Chưa test |

**Tổng adversarial: 112 PASS + 58 NOT_IMPLEMENTED + 21 NOT_TESTED + 1 ENVIRONMENT_BLOCKED = 192 ô.** Không phải 192 PASS. Không cộng lại các lần retest cùng catalogue thành các tình huống độc lập mới.

Các giới hạn quan trọng:

- CSV đang là fixture hẹp ba cột; không phải chứng minh full CSV import contract/Media ingestion production.
- Test ảnh dùng ảnh tổng hợp; không chứng minh đầy đủ ảnh portfolio thật, chất lượng hiển thị, EXIF/GPS, SSRF hoặc provider Cloudflare Images.
- Snapshot SQLite local không thay thế restore cả DB + Media/R2, RPO/RTO hay backup D1 provider.
- Lab secret không thay thế production identity/session/cookie/CSRF/rate limiting.
- `ENVIRONMENT_BLOCKED` của Workers liên quan phép thử writer lock qua connection ngoài; không được coi là PASS hoặc kết luận D1 không có concurrency safety.

Nguồn authoritative: [raw local mới nhất](sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json), [catalogue/scenario report](docs/SANDBOX_SCENARIOS.md).

### 4.2 Các lỗi đã sửa trong hành trình

| Nhóm | Sửa ở đâu / tác dụng | Bằng chứng và giới hạn |
|---|---|---|
| Unicode, UUID, byte cap, UTF-8 | Shared core/transport và counterpart Go; xử lý biên input đúng hơn | Adversarial baseline đỏ, retest selected assertions xanh |
| Job lease/retry | Reclaim lease hết hạn, fencing token, không chạy attempt thứ sáu | Fixture/state transition tests; không đồng nghĩa đã kill/crash mọi thành phần production |
| Go HTTP/JSON/import/fingerprint | Chặn safe-method mutation; phân biệt 400/422; BOM; conflict/race; canonical fingerprint | Scope encoding hai trường string của lab, không phải canonical JSON tổng quát |
| Worker application lifecycle | Tạo Hono app một lần trong isolate | Không cache dữ liệu public hay bỏ auth để tăng tốc |
| Auth fail-open | Key thiếu/rỗng/không hợp lệ phải bị từ chối | **7 core + 6 Workers auth PASS**; staging smoke PASS |
| Harness benchmark mới | Chặn NaN/âm trong quota, sửa duration âm/phantom request, exact-origin guard, SQL `NULL` fixtures | 24 tổ hợp workload/VU local cùng regression; 20 draft NULL được xác minh trên D1 thật |

Trong lượt performance cuối, **không sửa source ứng dụng chỉ vì p95 chậm**. Timeout chưa có root cause xác minh; không đổi kiến trúc để làm xanh benchmark.

## 5. Bảng A — Performance sandbox local mới nhất

Run `2026-11-15T03-43-27-007Z`; Windows, 10 client closed-loop; ba lượt ngắn **1 giây/lượt**, read luân phiên list/detail; median của từng metric giữa ba lượt. Đây là microbenchmark slice sau các test chức năng, không phải full TDD benchmark.

| Stack | p50 ms | p95 ms | p99 ms | RPS | Read error % | CSV500 ms | Image | DB snapshot |
|---|---:|---:|---:|---:|---:|---:|---|---|
| Node + Hono + SQLite R1 | 0,93 | 2,44 | 6,03 | 7.883,48 | 0,00 | 533,40 | PASS local | PASS local |
| Workers + Hono + D1 local R0 | 24,29 | 28,88 | 31,09 | 404,98 | 0,00 | 2.301,93 | NOT_TESTED | NOT_TESTED |
| Bun + Hono + SQLite R1 | 1,15 | 1,90 | 5,52 | 7.421,40 | 0,00 | 601,20 | PASS local | PASS local |
| Go + SQLite R1 | 2,00 | 4,03 | 7,75 | 4.466,56 | 0,00 | 543,22 | NOT_TESTED | PASS local |

**Cách đọc:** Bun có read p95 thấp nhất ở riêng run này; Node có RPS cao nhất ở riêng run này. Điều đó không chứng minh Bun/Node là production winner. D1 emulator, SQLite file, driver và cách vận hành khác nhau; chưa có cùng Linux/container resource budget, deploy host, network, Media pipeline và restore drill để chấm công bằng toàn hệ thống.

![p95 local đo được](reports/KGX-LOCAL-P95.svg)

## 6. Bảng B — Đã deploy và đo gì trên Cloudflare thật?

### 6.1 Hai giai đoạn staging cần tách riêng

**Staging auth/functional trước đó:** version `ea201145-04a0-45cf-bbdc-e349d21155ef`, canonical schema + secret + binding D1; **9 remote smoke PASS**; Worker/D1 đã xóa. Đây là evidence chức năng/deploy, chưa phải benchmark performance.

**Staging performance sau đó:** bản đầu timeout ở health trước benchmark và đã cleanup. Bản retry dùng version `1250e74a-382c-418e-be60-ea5b5012d99e`, D1 UUID `b9385f61-cf10-472b-8801-092bbadba810`; **9 smoke PASS mới**, rồi bắt đầu đo. Đây là hai bộ 9 smoke ở hai giai đoạn, không gộp thành 18 tình huống độc lập.

Worker responses đã nhận đều báo colo **SIN**; D1 primary chẩn đoán ở **NRT/APAC**. Generator là Windows, quan sát egress VN; thành phố vật lý chưa xác minh. Không coi timezone là vị trí địa lý.

### 6.2 Protocol và mức hoàn tất

- Kế hoạch: sáu workload × bốn mức VU **1 → 5 → 10 → 20** × ba lượt = **72 lượt**.
- Mỗi workload warm-up 120 giây; mỗi lượt ramp 5 giây, đo 30 giây, pacing 0,5 request/giây/VU; tối đa 10 offered RPS.
- Cùng dataset project, secret, Origin, payload shape, no-store; fresh idempotency key để đo create thật.
- Setup/reset/cleanup ngoài latency; vẫn nằm trong quota ledger.
- Không đo 50–100 VU; không thêm endpoint để benchmark.
- Hoàn tất **51 lượt**, **1 lượt update bị hủy**, **20 lượt chưa chạy**.

| Workload | Đã thực hiện | Kết quả / giới hạn |
|---|---|---|
| Health | 12/12 lượt hoàn tất | Nền network + Worker + Hono; không cô lập routing overhead |
| Indexed project GET | 12/12 hoàn tất | D1 read qua slug index |
| List GET | 12/12 hoàn tất | First page 20 rows; cursor pagination chưa có |
| Create lead POST | 12/12 hoàn tất | Lead + job, idempotency key mới mỗi request |
| Update tương đương | 3 lượt VU1 hoàn tất; VU5 lượt 1 bị hủy | `jobs/complete`, không phải sửa project; 8 lượt update còn lại chưa chạy |
| Mixed 80% read / 20% create | 0/12 | **NOT_RUN** do ngưỡng dừng, không có performance result |

### 6.3 Kết quả client latency

| Workload | p95 từng lượt hoàn tất, ms | VU20: median p95 ms | VU20: median RPS | SLO thử nghiệm |
|---|---:|---:|---:|---|
| Health | 386,59–1.301,04 | 693,87 | 9,86 | Chỉ baseline, không đặt gate riêng |
| Indexed GET | 462,94–1.367,94 | 759,23 | 9,83 | **FAIL**, yêu cầu p95 ≤ 200 ms |
| List GET | 467,55–814,71 | 783,77 | 9,87 | Đọc first-page; không chứng minh pagination đầy đủ |
| Create POST | 854,94–1.475,36 | 875,75 | 9,76 | **FAIL**, yêu cầu write p95 ≤ 350 ms |
| Update hoàn tất ở VU1 | 472,43–799,93 | NOT_RUN | NOT_RUN | **FAIL**, yêu cầu write p95 ≤ 350 ms |

**Lượt update bị hủy:** VU5, repetition 1; 60 request đo, 59 thành công, một timeout 10 giây; success **98,33%**; p95 **1.394,29 ms**. Không biết request timeout đã commit hay chưa; không được mặc định coi DB rollback.

**Toàn bộ mẫu đo:** 6.542 request, 6.541 thành công, một timeout; aggregate success **99,9847%**. Aggregate này đạt ngưỡng quan sát 99,9%, nhưng không xóa thất bại ở lượt update hoặc các gate latency. Không có HTTP 4xx/5xx/quota error trong benchmark; các negative smoke response có chủ đích được tách riêng.

![p95 Cloudflare đo được, gồm lượt bị hủy](reports/KGX-CLOUDFLARE-P95.svg)

### 6.4 CPU, wall time và D1 không phải cùng một metric

Các số dưới là **median của mean theo cửa sổ telemetry**, khác population với client p95. Không được lấy chúng trừ nhau để “tính” bottleneck.

| Workload | CPU mean median, ms | Worker wall mean median, ms |
|---|---:|---:|
| Health | 0,51 | 0,81 |
| Indexed read | 1,14 | 83,54 |
| List | 1,04 | 82,56 |
| Create | 2,08 | 175,68 |
| Update | 0,87 | 87,21 |

CPU mean thấp không chứng minh không có spike. Health cũng có client tail lớn, nên không có cơ sở quy toàn bộ độ trễ cho D1 hoặc Hono. Chưa cô lập network/queue/routing để xác định root cause.

Chẩn đoán trực tiếp D1 mới: indexed detail đọc **1 row**, list **20 rows**, query scan **200 rows**. SQL duration ở ba point samples lần lượt **0,1558 / 0,2552 / 0,1359 ms**. Đây là setup diagnostics, không phải benchmark latency thống kê hay bằng chứng scan nhanh hơn index ở dữ liệu lớn.

Per-trial D1 rows/SQL latency được ghi **NOT_AVAILABLE khi không tách chính xác khỏi reset query ở ranh giới window**. Raw window telemetry vẫn có trong CSV/evidence với tên cột riêng. Không lấy window có 800 reset writes rồi gọi đó là chi phí của update endpoint.

### 6.5 Quota, chi phí và cleanup

| Loại số liệu | Requests | D1 read | D1 write | Ý nghĩa |
|---|---:|---:|---:|---|
| Mẫu benchmark | 6.542 | Không gán chính xác per-trial | Không gán chính xác per-trial | Chỉ measurement phase, gồm lượt bị hủy |
| Ledger bảo vệ ngân sách | 7.664 | 181.149 | 47.264 | Dự phòng bảo thủ, gồm failed attempt/setup/reset; không phải invoice |
| D1 analytics toàn workflow | Không dùng làm request count | 55.541 | 30.395 | Quan sát gồm cả setup/reset, hai staging attempts; có thể trễ/lấy mẫu |

Ước tính trần usage bảo thủ **$0,066277**, trong ngân sách được duyệt **$0,10**; tính cả giả định lưu 20 MB nguyên tháng. Không phải phí thực thu; API billing trả 403. Không đổi billing hoặc nâng gói.

**Các Worker/D1 staging đã được xóa và xác minh không còn.** Năm Worker cũ và hai D1 cũ (`kgx-atelier-db`, `oopsla-db`) được giữ nguyên. Core/Worker/schema hashes không đổi. Có một sai lệch trình tự đã công bố: 48 raw trials được tái tính độc lập trước cleanup; đủ 52 raw trials được tái tính sau cleanup. Toàn bộ raw đã lưu trước khi xóa; identity/version cũng đã được kiểm tra trước cleanup.

Nguồn: [full performance report](reports/KGX-PERFORMANCE-VALIDATION.md), [CSV từng lượt](reports/KGX-CLOUDFLARE-BENCHMARK.csv), [deployment evidence](reports/KGX-DEPLOYMENT-EVIDENCE.json), [Go/No-Go](reports/KGX-GO-NOGO.md).

## 7. Ưu/nhược từng ứng viên khi đích là Cloudflare Workers + D1

Phần này là đánh giá kiến trúc dựa trên source và khả năng nền tảng, không phải benchmark bổ sung. Tài liệu nền tảng được kiểm tra ngày 15/11/2026; API compatibility thay đổi theo thời gian.

### B — TypeScript/Hono trên Workers + D1

**Ưu điểm:** đã có Module Worker adapter và D1 binding chạy thật; giữ một core cho frontend/backend theo hướng JavaScript/TypeScript; không cần tự vận hành app server/OS riêng cho phần Worker. Prepared SQL và batch phù hợp slice hiện có. Deploy/secrets/schema/smoke/cleanup đã có evidence, không còn chỉ là thiết kế trên giấy.

**Nhược điểm:** p95 đo thực tế hiện chưa đạt SLO, có timeout chưa rõ nguyên nhân. Worker edge không bảo đảm database ở cùng colo; đã quan sát SIN → primary NRT. Phải thiết kế theo CPU/memory/DB quotas, batch/atomic assertions và khả năng API; không bê nguyên transaction callback của SQLite process sang D1. Media, auth production và restore vẫn thiếu evidence. Có phụ thuộc dịch vụ/binding Cloudflare; chuyển provider sẽ cần adapter và diễn tập vận hành lại.

**Với D1:** batch có transaction/rollback theo semantics của D1, nhưng không mặc định tương đương `BEGIN IMMEDIATE` qua nhiều await. Cần giữ assertions, conflict/revision/idempotency và kiểm chứng từng use case. [D1 Database API](https://developers.cloudflare.com/d1/worker-api/d1-database/).

**Nếu bạn chọn:** có thể chốt hướng kiến trúc này để tiếp tục implementation, nhưng chưa cho phép production GO. Ưu tiên xác định latency/timeout và hoàn thiện gate bắt buộc, không tự viết lại toàn bộ ứng dụng.

### A — Node.js/Hono + SQLite R1

**Ưu điểm đã thấy:** dùng lại Hono/shared core; read local nhanh trong run ngắn; image adapter Sharp và snapshot DB local có PASS. Nếu chạy host riêng, chủ động process/driver/storage và native packages theo mô hình đã test.

**Đánh đổi:** bản đang test dùng Node HTTP server, SQLite file/WAL và native image processing; chưa deploy/đo một origin server thật. Nếu tự host, phải lo OS, TLS/origin, process, volume, backup, cập nhật và giám sát. Dữ liệu hiện có chưa đo tổng chi phí hoặc độ ổn định trên VPS.

**Khi lên Workers + D1:** có thể tái dùng phần core/Hono phù hợp Web APIs, rồi dùng Worker entrypoint + D1 adapter. Khi đó runtime production vẫn là **Workers**, không còn là benchmark Node/SQLite R1. Workers hiện có nhiều Node APIs, có cả API `node:sqlite` được liệt kê trong compatibility, nhưng hỗ trợ một API không chứng minh mô hình SQLite file/WAL bền vững của lab được giữ nguyên. VFS Workers có vùng đọc bundle và vùng ghi tạm trong bộ nhớ; không phải persistent volume như host Node. [Node compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/) · [Workers filesystem](https://developers.cloudflare.com/workers/runtime-apis/nodejs/fs/).

**Nếu bạn chọn:** cần phân biệt “Node làm dev/build tooling cho Worker” với “Node server production trên host riêng”. Chọn phương án thứ hai là thay đổi đích triển khai; chưa có remote benchmark của phương án đó để chốt thắng Workers.

### C — Bun/Hono + SQLite R1

**Ưu điểm đã thấy:** chia sẻ core/Hono; read p95 thấp nhất ở riêng run local mới nhất; Sharp slice và snapshot local có PASS.

**Đánh đổi:** cần kiểm chứng runtime/native package compatibility, Linux/container và lifecycle vận hành thật; chưa có deployed evidence. Một kết quả nhanh local không chứng minh maintainability, CVE exposure hay restore tốt hơn Node.

**Khi lên Workers + D1:** Bun có thể là công cụ development/build, nhưng bản Bun server và `bun:sqlite` đang test không trở thành D1 binding khi upload. Nếu đổi sang Worker entrypoint + D1 thì đó là phương án B về runtime/DB, cần đọc số liệu Worker, không lấy tốc độ Bun local gán cho Worker.

**Nếu bạn chọn:** hợp lý để đánh giá tooling hoặc một Bun origin riêng; chưa có bằng chứng để ưu tiên Bun server chỉ nhằm deploy trực tiếp Workers + D1.

### D — Go/net-http + SQLite R1

**Ưu điểm đã thấy:** implementation HTTP/SQL độc lập chạy được shared invariants sau fix; local read/import/snapshot có PASS; mô hình binary server rõ ràng nếu chạy host riêng.

**Đánh đổi:** phải duy trì core Go riêng thay vì shared source JS/TS; image processing chưa được hiện thực trong slice. Driver/module/OS vẫn cần audit, build và vận hành; không được coi Go đương nhiên “ít CVE” hoặc nhẹ hơn toàn bộ ứng dụng đã có resize/Media.

**Khi lên Workers + D1:** executable `net/http` + SQLite đang test chưa được port thành Module Worker. Hướng Go/Wasm hoặc Go origin sau Worker là một thiết kế khác, chưa test và cần adapter, deployment và benchmark riêng. Không kết luận mọi Go code đều không thể chạy trên nền tảng, nhưng không có bằng chứng bản lab này deploy nguyên dạng được.

**Nếu bạn chọn:** phù hợp hơn để đánh giá Go server trên VM/container khi chấp nhận chi phí vận hành/ngôn ngữ bổ sung; chưa phải lựa chọn đã kiểm chứng cho Workers + D1.

### Bảng chốt nhanh theo đích triển khai

| Tiêu chí | Workers/Hono/D1 | Node/Hono/SQLite | Bun/Hono/SQLite | Go/SQLite |
|---|---|---|---|---|
| Phù hợp trực tiếp với adapter Workers + D1 đang có | **Có, đã deploy** | Cần chuyển adapter/runtime | Cần chuyển adapter/runtime | Cần port hoặc origin khác |
| Dùng lại shared JS/TS core | Có | Có | Có | Logic tương đương bằng Go riêng |
| Native image pipeline đã test local | Chưa có adapter Worker | Có Sharp slice | Có Sharp slice | Chưa có |
| Local DB snapshot đã test | Không thay được bằng test SQLite khác | Có | Có | Có |
| Production performance đủ gate | **Chưa; remote NO-GO hiện tại** | Chưa có remote evidence | Chưa có remote evidence | Chưa có remote evidence |
| Tự vận hành server/volume nếu dùng đúng bản đang test | Không cho phần Worker/D1 | Có | Có | Có |

## 8. Nếu chọn Cloudflare, các thành phần còn lại nên hiểu thế nào?

| Thành phần | Hướng đã đề xuất | Mức đã chứng minh |
|---|---|---|
| Backend API | Hono + Worker entrypoint; TypeScript là hướng implementation | Slice JS deploy được; chưa có backend production đầy đủ |
| Database | D1 qua `DB`, canonical schema, prepared SQL/batch | Local + staging thật; full business transactions/conformance chưa đủ |
| Media storage | R2 private | **Đề xuất kiến trúc**, chưa có full deployed privacy/restore evidence |
| Resize/WebP | Cloudflare Images hoặc adapter phù hợp sau kiểm chứng | Chưa có remote image pipeline PASS; Sharp local không thay được bằng chứng này |
| Background work | Durable DB jobs/lease; scheduled runner theo chunk | Claim/complete/lease slice có test; email provider/scheduled production workflow chưa đầy đủ |
| Public UI | SSR/HTML/CSS và JS nhỏ theo mockup | Chưa có benchmark production LCP/CLS/SSR hoàn chỉnh để chọn frontend framework |
| Admin/auth | Theo contract đã duyệt; có thể đánh giá managed identity riêng | Lab capability không phải production auth; không tự đổi auth flow |
| ORM | Baseline hiện dùng SQL trực tiếp | Không có benchmark chứng minh Prisma/Drizzle/ORM khác hơn hoặc kém baseline |
| Nginx | Không cần trong mô hình Worker làm origin + D1 binding | Nginx chỉ có ý nghĩa nếu thêm origin server riêng; không phải cách làm D1 nhanh hơn đã test |

Không coi Next.js/React/Svelte, PostgreSQL, một ORM hay một auth provider là “đã test” chỉ vì có thể xuất hiện trong thảo luận thiết kế.

### Free plan và chi phí

Theo tài liệu hiện hành: Workers Free có 100.000 request/ngày và CPU limit 10 ms/invocation; D1 Free có 5 triệu rows read/ngày, 100.000 rows written/ngày và 5 GB storage tổng. Cần kiểm tra lại khi triển khai; không nhầm CPU time với tổng thời gian chờ mạng/D1. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).

“20 concurrent users” không tự chứng minh Free đủ. Ví dụ 10 request/giây liên tục là **864.000 request/ngày**, vượt request allowance. Phải có traffic/ngày, tỷ lệ write, rows/query, media/provider cost và ít nhất 30% headroom theo tải mục tiêu. Lượt test đã làm chưa xác minh được mô hình medium workload theo ngày hoặc tổng invoice production.

## 9. Bảo mật, độ nhẹ và vận hành: chưa có bảng xếp hạng tuyệt đối

- `npm audit` ở snapshot local mới nhất ghi **0 advisory được báo cáo**; đây là kết quả tại thời điểm audit, không chứng minh không có lỗ hổng, không thay audit Go/runtime/OS hoặc reachability review.
- Build probe cũ từng ghi Worker bundle minified **26.987 bytes**, gzip **11.041 bytes**, 29 modules. Deploy sau dùng chế độ build khác, log upload khoảng **72,60 KiB**, gzip **19,14 KiB**. Không lấy hai cấu hình minify khác nhau để kết luận ứng dụng phình hoặc stack khác nặng hơn.
- Không so nguyên thư mục `node_modules` dùng cho cả lab với binary Go hoặc bundle Worker để chọn “nhẹ nhất”. Chưa có peak RSS/CPU cùng budget và full image dependencies để so toàn hệ thống.
- Cloudflare giảm phần server/OS phải tự quản trị, nhưng app auth, validation, migrations, quota, observability và backup/restore vẫn là trách nhiệm dự án.
- Chưa diễn tập đầy đủ update/rollback, secret rotation, DB+Media restore, provider outage, vận hành Solo Admin để tính score TDD.

Rubric TDD vẫn là **Vận hành/Bảo trì 35% + Tin cậy/Restore 25% + Chi phí 20% + Hiệu năng 20%**. Không có đủ dữ liệu để chấm tổng điểm bốn stack hoặc công bố winner theo rubric này.

## 10. Những gate còn thiếu trước production

| Gate | Trạng thái tổng kết |
|---|---|
| Lab auth và functional smoke | PASS trong slice nêu trên |
| Full production identity/session/CSRF/rate limit | Chưa chứng minh |
| Đầy đủ API/business contracts | Chưa đủ; full project CRUD/cursor pagination còn thiếu |
| Indexed GET p95 ≤ 200 ms | FAIL trong phép đo Cloudflare hiện tại |
| Write p95 ≤ 350 ms | FAIL trong các lượt ghi đã hoàn tất |
| Success ≥ 99,9% | Aggregate quan sát đạt; lượt update bị hủy không đạt; chưa đủ toàn ma trận |
| Mixed/concurrency còn lại | 20 lượt NOT_RUN do safeguard |
| Timeout/root cause và before/after fix ứng dụng | Chưa xác định; không có fix suy đoán |
| Media privacy, resize thật, SSRF/EXIF, provider | Chưa đủ deployed evidence |
| Backup/restore DB + Media và ops drills | Chưa đủ |
| Daily traffic/cost và ≥30% quota headroom | Chưa đủ dữ liệu |
| Chọn frontend/ORM/auth provider bằng benchmark | Chưa test riêng |

**Vì vậy: chốt stack và cho production GO là hai quyết định khác nhau.** Hiện không có cơ sở nói Node/Bun/Go đã production-ready hơn; cũng không có cơ sở biến Workers smoke PASS thành production PASS.

## 11. Phiếu để bạn chốt lựa chọn

| Hướng lựa chọn | Bạn đang quyết định điều gì? | Điều chưa được bỏ qua |
|---|---|---|
| **A. TypeScript + Hono + Workers R0 + D1** | Giữ đích Cloudflare, tiếp tục hoàn thiện một implementation và xử lý các gate | Chẩn đoán read/write latency, timeout, auth/feature/media/restore; chưa release production |
| **B. Node.js + Hono trên host riêng** | Đổi đích runtime/server; cân nhắc SQLite theo contract và tải | Cần approval thiết kế/deploy/benchmark host thật, backup và ops; chưa có remote evidence |
| **C. Bun + Hono trên host riêng** | Chọn Bun server thực sự, không chỉ build tooling | Cần deployed/runtime/native compatibility và ops evidence |
| **D. Go server trên host riêng** | Chấp nhận core Go riêng và toolchain/ops riêng | Cần image pipeline, remote benchmark, restore và vận hành đầy đủ |

**Khuyến nghị có điều kiện của bản tổng hợp:** nếu yêu cầu của bạn vẫn là chạy trực tiếp Cloudflare Workers + D1, ưu tiên **A về độ phù hợp nền tảng**, đồng thời giữ nguyên NO-GO production hiện tại. Nếu muốn chủ động host/native pipeline hơn, **B là ứng viên cần đánh giá tiếp**, chưa phải winner đã được chứng minh. C/D vẫn là các phương án đã có sandbox để tham khảo, không tự loại bỏ nhưng cũng không được nâng lên production-ready từ test local.

| Quyết định của bạn | Giá trị |
|---|---|
| Đích bắt buộc là Workers + D1 hay chấp nhận host riêng? | Hiện chọn Workers + D1 có điều kiện |
| Stack/backend chọn | Workers/Hono; TypeScript là hướng implementation production |
| Database và mô hình deploy chọn | D1 ban đầu qua binding DB; modular monolith với module/port/adapter mục tiêu |
| Free/Paid và traffic mục tiêu/ngày | Chưa chốt; chưa cho phép đổi billing |
| Gate cần hoàn tất trước release | Theo mục 10, chưa được bỏ qua |
| Quyết định production GO | **Chưa có** |

## 12. Bằng chứng gốc để tra cứu

| Nội dung | File |
|---|---|
| Thiết kế kỹ thuật và rubric | [docs/TDD.md](docs/TDD.md) |
| Canonical SQL contract | [schema.sqlite.sql](docs/contracts/schema.sqlite.sql) |
| Shared slice / Worker adapter | [core.mjs](sandbox-lab/core.mjs) · [worker.mjs](sandbox-lab/worker.mjs) |
| Raw bốn stack mới nhất | [results.json](sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| Manifest / source hashes | [manifest.json](sandbox-lab/results/2026-11-15T03-43-27-007Z/manifest.json) |
| Dependency audit snapshot | [audit.json](sandbox-lab/results/2026-11-15T03-43-27-007Z/audit.json) |
| Staging auth trước | [report](docs/reports/2026-11-15-staging-auth-deploy.md) · [evidence](sandbox-lab/results/staging-2026-11-15T03-45-43-692Z/evidence.json) |
| Full performance validation | [report](reports/KGX-PERFORMANCE-VALIDATION.md) |
| Từng trial, gồm lượt bị hủy | [benchmark CSV](reports/KGX-CLOUDFLARE-BENCHMARK.csv) |
| Deployment/SQL/telemetry/quota/cleanup | [deployment evidence](reports/KGX-DEPLOYMENT-EVIDENCE.json) |
| Phân tích số liệu | [analysis-summary.json](reports/raw/cloudflare-2026-11-15T04-19-04-024Z/analysis-summary.json) |
| Raw verification và cleanup độc lập | [artifact verification](reports/raw/cloudflare-2026-11-15T04-19-04-024Z/artifact-verification.json) · [postcleanup check](reports/raw/cloudflare-2026-11-15T04-19-04-024Z/postcleanup-independent-verification.json) |
| Quyết định Go/No-Go chi tiết | [KGX-GO-NOGO.md](reports/KGX-GO-NOGO.md) |

File này chỉ tổng hợp bằng chứng và đánh giá để bạn chọn. Không tạo thêm tài nguyên cloud, không chạy lại benchmark, không thay production, không tự khóa stack và không đổi billing.

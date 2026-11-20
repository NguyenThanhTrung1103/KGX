# KGX — Đề xuất chốt TD-02 đến TD-05

Ngày: 15/11/2026. **TD-02 đến TD-05: APPROVED — baseline TDD FINAL**, Owner: Project Owner. [ADR phê duyệt và lưu ý logout/local-test](../docs/decisions/2026-11-15-tdd-auth-providers-slo.md) là quyết định hiện hành. Production giữ **NO-GO**, chưa chạy ak-scenario. Mục baseline bên dưới thay thế các trường trống và câu chờ duyệt trong phần lập luận/template lịch sử.

## Baseline TD-05 đã duyệt — nguồn giá trị hiện hành

| Mục | Giá trị / chính sách APPROVED |
|---|---|
| Worker requests | 50.000–70.000/ngày; hard planning cap 70.000, bao gồm Admin/API/media/jobs có phát sinh request và retries; peak dưới 300/phút |
| D1 | <=3.000.000 rows read/ngày, <=50.000 rows written/ngày, tính cả indexes, jobs, sessions, audit và cleanup |
| Leads / email | 50–70 leads mới/ngày; 1 notification/lead, tổng gửi gồm retry/manual/test không vượt quota ngày/tháng; không phải 5 attempts x70 đều nằm trong Free |
| Media | Dưới 7GB media/tháng theo đầu vào owner; phải đo footprint tổng originals + variants + retained backups và tăng trưởng, không coi tốc độ upload là storage quota |
| Production budget | $0/tháng, Free Tier là ràng buộc thiết kế, chưa là hóa đơn hoặc khả năng vận hành đã chứng minh. Không tự bật gói trả tiền hoặc billing |
| Alert / capacity | Alert ở 70% quota theo kỳ thực tế (daily hoặc monthly); khi chạm budget chặn công việc tùy chọn an toàn, không bỏ lead đã commit. Nâng cấp Workers Paid chỉ là đề nghị mới cần phê duyệt, không giải quyết tự động quota R2/Images/Resend |
| Lead retention | 12 tháng từ receivedAt; yêu cầu xóa: ẩn ngay khỏi UI/luồng gửi và truy cập thông thường, hard delete D1 trong <=7 ngày kể từ yêu cầu. Payload job/snapshot có PII phải được xóa hoặc tối thiểu hóa đồng bộ |
| Job / audit / UNKNOWN | Tối thiểu 30 ngày để reconcile; chỉ giữ metadata tối thiểu không PII khi lead bị xóa. Đây là floor, không phải quyền giữ PII vô thời hạn; exact maximum và housekeeping phải đóng trước GO |
| Backup | Rolling 14 ngày DB + media, hằng ngày, khác failure domain; thay baseline 30 ngày cũ. RPO<=24h/RTO<=4h giữ nguyên. Xóa phải áp lại qua deletion ledger trước khi phục vụ sau restore |
| Owner / deadline | Project Owner; các chi tiết vận hành chưa có (region/network, endpoint weights, max log retention, restore location) là release configuration, đóng trước Production GO |
| Gate | Quota & Capacity Verification: đo thực D1 rows, CPU, Images, JWT/JWKS, R2/backup footprint, email send budget dưới target và shared-account usage; mọi chiều quota cần >=30% headroom |

### Kiểm chứng và hiệu chỉnh giả định Free Tier

- Workers Free: 100.000 requests/ngày, CPU 10ms cho HTTP và Cron theo [limits](https://developers.cloudflare.com/workers/platform/limits/). Không dùng “1.000 req/phút” như trần phổ quát đã xác minh: tài liệu hiện hành không nêu giới hạn này. Peak dưới 300/phút là envelope KGX, không phải phép chia từ giới hạn provider.
- 70.000/ngày tương ứng khoảng 48,61/phút trung bình; peak dưới 300/phút là envelope riêng cần đo. Ở cap70.000, chỉ đúng30% daily request headroom nếu không có usage account khác. Alert70% là cảnh báo sớm, không cam kết hard billing cap.
- [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) nêu 5M read/100k write mỗi ngày: caps KGX tương ứng40%/50% headroom trên hai chiều này, chưa tính usage khác và storage limits.
- [R2 Standard Free](https://developers.cloudflare.com/r2/pricing/) là 10GB-month, 1M Class A và 10M Class B operations mỗi tháng. Dưới7GB upload mới/tháng không bảo đảm tổng storage bình quân dưới7GB; originals/variants/backup có thể vượt. Budget $0 bị chặn nếu footprint/operations/backup ngoài free allowance.
- [Images Free](https://developers.cloudflare.com/images/pricing/) có5.000 unique transforms/tháng. Gate headroom30% đặt planning ceiling3.500/tháng; với4 size/source là tối đa875 source mới/tháng nếu không reprocess/biến thể khác. Đây là phép tính ngân sách, không phải throughput đo được. Không fallback sang original private khi quota transform hết.
- [Resend](https://resend.com/pricing):100 email/ngày, kiểm tra allowance3.000/tháng trên account. 70/ngày ×31=2.170/tháng, cao hơn ceiling70% của3.000 (=2.100); vì vậy 70/ngày không thể duy trì mọi ngày của tháng31 ngày nếu phải giữ >=30% monthly headroom. Kế hoạch cần <=2.100 tổng sends/tháng, khoảng67/ngày trong tháng31 ngày, tính mọi retry tạo send mới. Không hạ traffic lead tự động: queue/notification budget cần chính sách, age alert, và gate nâng quota nếu thiếu.
- Access dưới50 users là mục tiêu Free; kiểm tra entitlement/MFA thực trên account. Workers Paid mức khởi điểm dự kiến$5/tháng không phải tổng giá toàn hệ thống và không được tự mua.
- Images biến đổi qua dịch vụ managed; không mặc định toàn bộ thời gian resize là Worker CPU. Phải đo CPU Worker riêng cho JWT/JWKS parse/verify, stream/buffer/encoding, orchestrate transform, R2/D1; đo image service duration riêng. Network wait/wall time không đồng nhất CPU. Free Cron cũng10ms, không được coi chạy nền là thoát CPU cap.

### TD-03 upload boundary và TD-02 logout/local-test

Giới hạn file ảnh **20.000.000 bytes (20MB decimal)**, thay20MiB cũ để nằm trong input limit của Images binding; multipart envelope có bound riêng, kiểm actual streamed bytes chứ không tin Content-Length. Giữ40MP, JPEG/PNG/WebP tĩnh và validate nội dung. Test exact boundary20.000.000/20.000.001 bytes, EXIF/GPS, alpha, no-upscale và peak memory. Đây là cập nhật contract được owner yêu cầu, không phải capability PASS.

Logout: revoke session app + clear cookie rồi top-level navigation tới Access logout trên host quản trị; logged-out page không tự POST login. IdP global logout riêng. Local-test inject verifier giả chỉ trong test harness; không có deployed bypass/header identity tự khai báo. Staging Access/IdP/MFA/logout thật vẫn là release gate.

### Retention deletion timing — diễn giải chính xác

Rolling backup14 ngày có nghĩa tối đa14 ngày **sau lần snapshot cuối còn chứa dữ liệu đó**, không mặc nhiên14 ngày từ yêu cầu xóa. Nếu hard delete ở ngày7, bản backup tạo trước đó có thể còn dữ liệu tới gần ngày21 từ yêu cầu. Yêu cầu tổng thời gian <=14 ngày kể từ request, nếu áp dụng, cần hard delete sớm hơn hoặc targeted backup erasure; không được tự tuyên bố đã đạt. Live UI/notification ẩn ngay; restore phải áp deletion ledger trước mở phục vụ, và tính retention của ledger. Gate Retention/Restore Verification kiểm timeline này; không trì hoãn xóa live để giữ log đối soát.

Căn cứ: [readiness review](KGX-TDD-FINAL-READINESS.md), [TDD](../docs/TDD.md), [SDD](../docs/SDD.md), [ADR stack](../docs/decisions/2026-11-15-workers-hono-d1-conditional.md), [performance](KGX-PERFORMANCE-VALIDATION.md), [gate](KGX-GO-NOGO.md). Routing: ak-ask cho tư vấn quyết định; đề xuất này là đầu vào review, không phải implementation.

## TD-02 — Auth

| Phương án | Điểm mạnh | Điểm yếu / điều kiện |
|---|---|---|
| PBKDF2 do Worker xử lý | Giữ flow email/password hiện hành; ít phụ thuộc identity bên ngoài; tự kiểm soát account/session | Ứng dụng sở hữu hashing, recovery, credential abuse; phải đo đúng deployed runtime và CPU budget. Local PASS không chứng minh cloud hỗ trợ profile; không được hạ security floor để vừa quota |
| Managed identity: Cloudflare Access + IdP của Admin có MFA | Không hash password trong Worker; ít code quản lý credential; phù hợp một Admin; giảm nhánh bất định crypto runtime | Phụ thuộc Access/IdP, cấu hình policy và recovery; có thể mất quyền vào Admin nếu IdP lỗi; thay flow SDD/OpenAPI và cần kiểm chứng bypass/session/logout |

**Khuyến nghị: Cloudflare Access trước toàn bộ Admin UI + Admin API, kết nối IdP Admin đang sở hữu, bắt buộc MFA và allowlist một danh tính.** Nếu chưa có tài khoản IdP có MFA và recovery đáng tin cậy, TD-02 chưa thể coi đã đóng; không tự chọn email OTP làm fallback.

Access là lớp kiểm soát truy cập liên kết với IdP, không tự thay thế toàn bộ session nghiệp vụ. Đề xuất luồng:

1. Visitor public không qua Access. Admin vào hostname quản trị riêng được Access bảo vệ, xác thực bằng IdP + MFA.
2. Worker kiểm chữ ký JWT Access bằng JWKS, issuer đúng team, audience đúng ứng dụng, thời hạn và danh tính allowlist; map subject ổn định sang local AdminId. Không tin header email đơn thuần; không tạo account tự động cho bất kỳ người dùng cùng domain.
3. Sau xác thực ngoài, app cấp session opaque server-side như invariant hiện tại: hash token trong D1, idle 30 phút / absolute 12h, Secure/HttpOnly/SameSite; CSRF + Origin cho mutation vẫn giữ.
4. Mỗi request Admin phải đạt **cả JWT Access hợp lệ và session app hợp lệ**; Access không thay authorization hoặc CSRF. Flow bootstrap session phải là đường riêng có kiểm soát, chống login-CSRF; local password login không còn là fallback truy cập.
5. Logout thu hồi session app và kết thúc Access session theo flow đã kiểm; không bootstrap lại session ngay khi vừa logout. Logout khỏi IdP toàn cục là thao tác riêng. App có khả năng vô hiệu hóa Admin/revoke toàn bộ app sessions; recovery qua IdP/account vận hành, không có backdoor mật khẩu cục bộ.
6. Khóa hoặc tắt workers.dev/preview và mọi origin/route thay thế có thể vào Admin; middleware vẫn fail closed khi đi vòng Access. Public API không được vô tình cung cấp alias Admin.

JWKS chỉ lấy từ endpoint cấu hình cố định, cache có hạn; key lạ chỉ refresh có giới hạn. Không xác minh được token thì từ chối, không chuyển sang tin header. Cần đo TTL/revocation thực tế; không tuyên bố thu hồi tức thời chỉ vì JWT có chữ ký.

**Thay đổi thiết kế cần duyệt:** SDD E.7 hiện nói email/mật khẩu; phải sửa sang đăng nhập liên kết, bỏ password verification/recovery nội bộ. OpenAPI login/csrf/me/logout phải được review và định nghĩa lại, không giả vờ contract cũ giữ nguyên. Email vẫn có thể là thuộc tính hiển thị; không dùng làm khóa danh tính duy nhất nếu provider hỗ trợ subject ổn định.

Gate TD-02: chứng minh MFA/allowlist, JWT giả/sai aud/hết hạn, direct-route bypass, CSRF, logout không tự đăng nhập lại, revoke và recovery. Đây là gate cần triển khai/kiểm thử sau quyết định, không phải kết quả đã PASS. Managed identity loại bỏ blocker hashing, không tự gỡ NO-GO hiệu năng hay các gate khác.

Nguồn: [Access JWT validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/), [MFA](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/mfa-requirements/), [Access sessions](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/). [workerd PR7550](https://github.com/cloudflare/workerd/pull/7550) là lịch sử thay đổi cap; không dùng PR làm bằng chứng runtime của tài khoản KGX đã được nâng hoặc đã đạt CPU budget.

## TD-03 — Bộ provider mặc định đề xuất

| Port | Mặc định MVP | Cách dùng / trade-off |
|---|---|---|
| MediaStore | Cloudflare R2 private qua binding | Originals và variants trong keyspace riêng, metadata D1; không mở public bucket/r2.dev. Worker chỉ trả variant được phép. Dễ tích hợp Workers, nhưng DB + object không có transaction chung; backup riêng bắt buộc |
| ImageProcessor | Cloudflare Images binding | Đọc source từ R2 qua stream, tạo WebP 480/960/1600/2400 quality 80, no-upscale, rồi lưu variant vào R2. Không cần server Sharp; có phí/giới hạn transform và phụ thuộc provider |
| EmailSender | Resend HTTP API | Notification bất đồng bộ, key theo lead và loại thông báo; domain gửi được xác minh, sender cố định, nội dung tối thiểu PII. Provider idempotency hữu hạn, accepted không bằng inbox delivery |

Không thêm provider dự phòng tự động trong MVP. Source private và gateway phải giữ chính sách no-store hiện hành; không bật cache nội dung/media chỉ để cải thiện benchmark. Dùng worker job bền vững hiện có, không thêm message broker chỉ vì chọn provider này.

Images binding có input limit riêng (tài liệu hiện tại nêu 20 MB); không lấy limit URL transformation hoặc hosted Images áp sang binding. Giới hạn ứng dụng phải <= khả năng provider, chốt dựa canonical contract; nếu contract vượt, ghi incompatibility và quyết định rõ, không âm thầm cắt bớt. Spike phải xác minh WebP, orientation, alpha, no-upscale, strip EXIF/GPS, byte/pixel limits và bốn profiles. Chưa chứng minh được thì media gate còn mở.

Nguồn: [R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/), [Images binding](https://developers.cloudflare.com/images/optimization/binding/), [Images limits](https://developers.cloudflare.com/images/get-started/limits/). Storage/operations/transform/email đều cần vào dự toán; không mặc định các tài khoản hiện tại đã bật dịch vụ hay đủ free quota.

### Ma trận lỗi và recovery đề xuất

Thông số khởi điểm, chưa được benchmark: email deadline 10s; image attempt deadline 30s; R2 operation deadline/watchdog 15s. Dùng API abort nếu có hỗ trợ; watchdog không bảo đảm provider đã dừng. Deadline phải nhỏ hơn lease còn lại và giới hạn runtime; timeout luôn xem xét khả năng side effect đã xảy ra.

Retry job tạm thời: tối đa 5 attempts trong 24h, exponential backoff + jitter, trần delay 6h, tôn trọng Retry-After. Đây là budget theo job, không nhân thêm retry SDK ngầm. D1 outage không ghi được retry thì lease/sweeper phục hồi theo state bền vững; stale worker không được hoàn tất job.

| Port / lỗi | Timeout hoặc unknown outcome | Retry | Compensation / trạng thái cuối |
|---|---|---|---|
| R2 PUT mất response | HEAD/GET key xác định, đối chiếu SHA-256/metadata ứng dụng và size; ETag không mặc định là checksum nội dung | Cùng key immutable thuộc đúng operation, cùng bytes; không đổi key mỗi attempt | Nếu object có mà DB chưa commit: giữ private, orphan sweeper sau grace và kiểm không còn ref/job/restore-set cần dùng |
| R2 429/5xx, transient network | Có thể đã ghi; reconcile trước khi tiếp tục workflow | Bounded backoff; không overwrite object operation khác | Chưa đánh READY; hết budget -> lỗi an toàn, giữ source để retry có kiểm soát |
| R2 401/403, cấu hình sai hoặc checksum mismatch | Phân biệt lỗi quyền với corruption; không coi là absent object | Không retry mù; alert vận hành | Không publish; sửa cấu hình hoặc quarantine; không xóa object hợp lệ khác |
| Images timeout/5xx/429 | Transform có thể đã tính usage; nếu variant PUT cũng unknown thì reconcile R2 | Cùng source hash + profile version + variant key; giới hạn attempts | Không cần đảo ngược transform; variants riêng phần vẫn private, READY chỉ khi đủ output đã kiểm; duplicate processing có thể tốn quota |
| Images input không hợp lệ/quá giới hạn | Permanent validation error, không gọi lặp để thử vận may | Không auto retry; sửa input rồi tạo operation phù hợp | Media FAILED, giữ audit/safe error; không lấy original làm public fallback |
| D1 fail sau upload/variant | Reconcile object và DB operationId/revision; D1 commit cũng có thể unknown | Retry transaction idempotent với fencing, không chèn metadata trùng | Không xóa object ngay khi timeout; orphan GC chỉ sau xác minh refs và grace |
| Resend timeout/5xx | Email có thể đã được nhận; lưu trạng thái UNKNOWN, key và first-attempt time | Cùng idempotency key và payload bất biến trong cửa sổ provider còn hiệu lực | Reconcile qua response replay/provider reference nếu có; không tạo key mới hoặc tự đổi provider |
| Resend 429 | Tôn trọng Retry-After và giới hạn account hiện hành | Retry trong cả job budget lẫn cửa sổ dedupe còn lại | Queue vẫn pending; alert khi tuổi job vượt ngưỡng vận hành |
| Resend 400/401/403/422, key/payload conflict | Phân loại theo mã lỗi provider; cấu hình/payload sai không phải transient | Không auto retry; chỉ retry sau sửa nguyên nhân và đánh giá unknown trước đó | FAILED hoặc NEEDS_REVIEW là semantics đề xuất, cần mapping state hiện có; không tự thêm enum/schema trong lượt này |
| Resend UNKNOWN tới sát/hết cửa sổ dedupe | Không biết email đã gửi; không còn bảo đảm provider dedupe | Dừng auto-send trước expiry với safety margin; manual reconcile trước quyết định gửi lại | Không rollback lead, không thể thu hồi email đã nhận; thông báo người vận hành về nguy cơ gửi trùng |

Resend giữ idempotency key **24h**. Đề xuất dừng tự retry ở mốc 23h tính từ first attempt để có margin, dù job budget tổng là 24h; tôn trọng deadline sớm hơn. Manual retry sau 24h không được coi key cũ còn ngăn trùng. Template/version, recipient, sender và payload gửi phải ổn định qua retry; không render template mới dưới key cũ. Nguồn: [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys), [rate-limit headers](https://www.resend.com/changelog/api-rate-limit).

Email không nằm trên request path lead: Lead + snapshot + job commit atomically, sau đó trả receipt. Provider fail không xóa lead. R2/Images/Resend dùng secret/binding tối thiểu quyền; không log source URL có credential, nội dung form hoặc raw provider body có PII.

## TD-04 — Ánh xạ SLO và benchmark

Đề xuất giữ **hai tầng acceptance riêng**, chưa thay bất kỳ ngưỡng nào:

| Tầng | Ngưỡng đề xuất giữ | Workload / ý nghĩa | Trạng thái bằng chứng hiện tại |
|---|---|---|---|
| Product BM-01 | API read p95 <=500ms; lỗi <=0,1%; response đúng contract | 20 concurrent users, 10 phút, home/detail/filter theo tỷ lệ cố định, protocol TDD | NOT_TESTED theo đúng protocol này. Remote API thử nghiệm ngắn không thay thế SSR/browser/product mix |
| Product BM-05 | Lead submit p95 <=1s; lead/job unique đúng, email ngoài request path | 5 lead submits/s trong 60s +10% retry cùng key; email stub có fault schedule + real-provider smoke riêng | NOT_TESTED theo đúng protocol này. Lead smoke chỉ chứng minh functional slice |
| Remote technical indexed GET | p95 <=200ms | Origin/API indexed-read diagnostic, cùng dataset/location/auth/cache policy | FAIL: các lượt hoàn tất 462,94–1.367,94ms |
| Remote technical write | p95 <=350ms | Các operation create/update thực sự có trong benchmark, không đại diện mọi CRUD | FAIL với các lượt hoàn tất; không đổi nhãn thành BM-05 lead |
| Cross-cutting release | success >=99,9% trong từng trial hợp lệ; không unexplained 5xx/quota errors/auth regression; quota headroom >=30% | Matrix đủ, telemetry và traffic budget rõ | NO-GO: timeout chưa giải thích, matrix thiếu và daily headroom chưa chứng minh |

Tầng technical là **gate release riêng vẫn giữ** theo yêu cầu validation trước; không âm thầm hạ xuống chỉ là mục tiêu tham khảo để lách NO-GO. Nếu sau này muốn đổi thành stretch target, phải có quyết định thay SLO riêng trước lần đo xác nhận, nêu lý do sản phẩm và lịch sử thay đổi.

Quy tắc đo chung:

- Client-observed latency là thời gian client thấy; CPU, Worker wall và SQL duration là metric riêng, không trừ tùy ý để tạo latency đạt ngưỡng.
- Chốt test location gần khách hàng thực, dataset, arrival rate/pacing, warm-up và thời lượng trước đo. 20 VU paced không mặc định bằng 20 người chạy request liên tục.
- BM-01/BM-05 chạy ít nhất 3 lượt hợp lệ theo protocol tương ứng; không lấy ngưỡng một operation áp vào percentile của mix khác. Các operation mix phải có trọng số đã chốt, chưa có thì để trống chờ xác nhận.
- Timeout là failed request và giữ trong denominator; percentile của response nhận được phải ghi rõ population, kèm timeout count/deadline. Không loại trial chậm/abort để báo PASS; NOT_RUN khác FAIL và khác NOT_TESTED.
- 6.541/6.542 thành công =99,9847% aggregate; trial update bị abort chỉ 59/60=98,33%, nên aggregate không cứu trial đó. Remote create/update không thay BM-05 lead.
- Không sửa raw history hoặc so localhost với Cloudflare như một bảng xếp hạng runtime. Không gộp cache-hit result vào no-store origin result.

## Decision status

TD-02 through TD-05: APPROVED. See the completed baseline register at the beginning of this file. TDD v2.0 FINAL is the approved design baseline; production remains NO-GO. No new scenario or cloud workflow was executed.

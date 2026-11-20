# KGX — Kiến trúc Workers/Hono + D1 và khả năng mở rộng

**Quyết định:** Workers/Hono làm hướng backend; D1 là database ban đầu có điều kiện. **Production: NO-GO.** Người dùng đã chọn hướng công nghệ; chưa phê duyệt release production hoặc các tính năng ngoài MVP.

**TD-02–05 đã được duyệt ngày15/11/2026; TDD v2.1 FINAL là design baseline:** Admin dùng Access + IdP MFA, session app và CSRF vẫn giữ; provider mặc định R2 private + Images binding + Resend; product SLO và remote technical gates là hai tầng riêng, không hạ ngưỡng sau đo. [TDD B.7/B.8/E.6–E.10/G.2/H.5](TDD.md) là đặc tả cập nhật; [decision register](../reports/KGX-TDD-DECISION-PROPOSALS.md) giữ reasoning/matrix. TD-05: cap70k Worker requests/ngày, peak<300/phút, D1 budgets3M read/50k write rows/ngày,50–70lead/ngày, R2 media<7GB/tháng,$0/tháng, alert70%, owner ProjectOwner. Lead12tháng/ẩn ngay và hard-delete7ngày; jobs/audit/UNKNOWN>=30ngày; backup rolling14ngày. Upload max20.000.000bytes (20MB decimal). Free capability/cost/CPU và headroom vẫn cần đo, paid upgrade cần duyệt riêng; **production vẫn NO-GO**. Atlas cập nhật phải phân biệt target T với source S; không chứng minh implementation chỉ bằng node đã vẽ.

[Bản đồ tài liệu / SDD / DDD / TDD / reports](README.md) giúp phân biệt nhiệm vụ và trạng thái của từng file.

**Mở [Architecture Atlas v2](diagrams/kgx-workers-d1-v2/index.html)** để xem tám sơ đồ, tìm node, xem mô tả/đường đi và tải SVG/JSON. Bản vẽ cũ được giữ làm lịch sử; v2 phân biệt rõ trạng thái hiện thực và thiết kế.

## 1. Có phải đập đi xây lại khi thêm nhiều cổng tích hợp không?

**Thông thường không phải viết lại toàn bộ, nếu giữ ranh giới module và adapter từ đầu.** Đổi nhà cung cấp email có thể chỉ tác động adapter, mapping cấu hình và tests. Thêm cổng thanh toán lại là thêm một năng lực nghiệp vụ: payment/order/refund, schema, webhook, phân quyền và reconciliation. Nó không chỉ là thêm một API key, nhưng cũng không buộc viết lại CMS, gallery hoặc lead form.

Kiến trúc không bảo đảm “cắm gì cũng chạy” hoặc “đổi DB chỉ sửa config”. Chi phí phụ thuộc mức độ tương đương của contract, semantics transaction, dữ liệu và quy trình nghiệp vụ. Các ranh giới đề xuất giúp giới hạn phạm vi thay đổi; chúng không xóa công việc migration và kiểm chứng.

**Điểm quan trọng từ scout:** sandbox hiện chưa có đầy đủ các ranh giới này. `core.mjs` vẫn chứa route, validation, use case và SQL; chỉ có seam `db.all/get/atomic` và `imageProcessor` injection. Muốn mở rộng bền vững cần từng bước tách module/port, giữ nguyên behavior và test, không tuyên bố rằng một plugin platform đã tồn tại.

## 2. Quy ước bằng chứng trên sơ đồ

| Nhãn | Ý nghĩa |
|---|---|
| S | Có source hoặc đã được test trong sandbox/staging; không có nghĩa đang chạy production |
| T | Thiết kế mục tiêu cho hướng đã chọn, cần implementation và kiểm thử |
| F | Tương lai ngoài MVP, chỉ minh họa điểm mở rộng; chưa chọn hoặc kết nối provider |
| G | Gate chưa đạt hoặc cần xác minh trước release |

Màu node biểu diễn vai trò như client, service, DB, security; **nhãn S/T/F/G mới biểu diễn mức bằng chứng**. Sơ đồ là topology/sequence được thiết kế, không phải service discovery từ một production deployment. Tất cả staging của workflow trước đã cleanup.

## 3. Scout: thực tế đang có gì?

| File / contract | Đã có | Chưa được suy diễn thành |
|---|---|---|
| [worker.mjs](../sandbox-lab/worker.mjs) | Fetch entrypoint, adapter D1, `ARCH`, lab secret, app dùng lại trong isolate | Composition root đầy đủ cho mọi provider |
| [core.mjs](../sandbox-lab/core.mjs) | Hono, read public, create lead/job, lab import, job claim/complete, image hook | Production module boundaries hoặc bộ integration registry hoàn chỉnh |
| [transport.mjs](../sandbox-lab/transport.mjs) | Bounded input, UTF-8, UUID validation | Toàn bộ schema/auth/rate limit của sản phẩm |
| [schema.sqlite.sql](contracts/schema.sqlite.sql) | Projects/media/lead/job/audit/import/identity contracts | Các bảng CRM/payment/webhook chưa được thiết kế hoặc migrate |
| [TDD B.1–B.6](TDD.md) | Domain/use case/ports, transaction assertions, job leases theo thiết kế | Các TypeScript interfaces/adapters đã triển khai đủ |
| [SDD](SDD.md) | Public showcase, một Admin, import tạo draft, notification sau commit | CRM nhiều cấp, checkout, RBAC nhiều tổ chức hoặc plugin marketplace |
| [Performance evidence](../reports/KGX-DEPLOYMENT-EVIDENCE.json) | Remote smoke 9 PASS, benchmark thực, timeout và cleanup | Production GO; mixed workload hoặc full CRUD đã được kiểm chứng |

Canonical `background_jobs.job_type` hiện chỉ chấp nhận `CONTACT_EMAIL`, `PROCESS_IMAGE`, `VALIDATE_IMPORT`, `PROCESS_IMPORT_ROW`. Thêm `CRM_EXPORT` hoặc payment processing cần migration/check constraint mới, payload version và handler tương ứng. Không tự nhét nghiệp vụ mới vào job `CONTACT_EMAIL` để tránh migration.

## 4. Kiến trúc mục tiêu: một ứng dụng, các module có ranh giới

Request vào Worker/Hono; các route mỏng gọi use case. Use case kiểm tra quy tắc domain rồi gọi port theo năng lực nghiệp vụ. Adapter thực hiện IO với D1, storage, image hoặc provider. Composition root gắn adapter đã cho phép bằng cấu hình và secret.

Các lớp này là cấu trúc code trong một ứng dụng; không phải mỗi box là một microservice, server riêng hoặc bill riêng.

| Lớp | Trách nhiệm | Không làm |
|---|---|---|
| Inbound adapter | Hono HTTP, future webhook, scheduled handler; parse/verify transport, gọi use case | Nhét SDK provider hoặc SQL business rule vào mọi route |
| Application/use case | SubmitInquiry, PublishProject, ImportRowCommit, ClaimJob; phối hợp nghiệp vụ | Phụ thuộc trực tiếp `env.DB` hoặc email SDK |
| Domain | Publication, quyền ảnh, estimate snapshot, transition và invariants | Biết HTTP request, R2, D1 hoặc Stripe payload |
| Port | Interface nhỏ theo nhu cầu use case: atomic command, query, media, email | Một interface SQL CRUD tổng quát hứa hỗ trợ mọi DB/provider |
| Outbound adapter | D1 SQL/batch, R2 object IO, image API, email API, future CRM API | Tự thay đổi business status ngoài use case |
| Composition root | Đọc config, lấy secret, chọn adapter trong allowlist | Tải mã tùy ý từ URL hoặc cho Admin thực thi JavaScript |

Quy tắc phụ thuộc: domain không import hạ tầng; application dùng domain và port; adapter implement port; entrypoint/composition root biết cách lắp chúng. Luồng thực thi đi ra DB/provider, nhưng hướng phụ thuộc code được giữ vào trong.

Mũi tên trong atlas chủ yếu biểu diễn luồng gọi/ghép nối lúc chạy, không phải toàn bộ import graph. Ở sơ đồ 03, port → adapter mang nghĩa “được adapter hiện thực”; trong dependency code, adapter phụ thuộc interface port, còn domain không import SDK.

Hono routes có thể tách theo module; không cần tạo một controller framework hoặc event bus tổng quát mới. Không tạo trước hàng chục adapter chưa có nhu cầu.

### Module nghiệp vụ

| Module | Sở hữu | Cách module khác tương tác |
|---|---|---|
| Identity | Access JWT/IdP MFA, app session, quyền Admin, audit actor | Verify signature/issuer/audience/expiry/subject allowlist; không tin header email hoặc dùng local-password fallback |
| Publishing | Project, category, homepage, publish/unpublish | Query public đã lọc quyền; command kiểm revision và Media READY |
| Media | Original private, variants, readiness, refs | Gọi MediaStore/ImageProcessor; gateway kiểm quyền trước phân phối |
| Import | Batch/row validation, commit tạo draft | Gọi use case tạo imported draft của Publishing |
| Estimation | Cấu hình duyệt, proof, snapshot | Inquiry nhận kết quả đã xác minh, không tin amount do client khai |
| Inquiry | Lead, receipt, idempotency, snapshot | Atomic commit lead + notification job; cung cấp sự kiện/DTO được kiểm soát |
| Notification | Email job, retry, delivery/provider reference | Dùng EmailSender; không sửa lead thành đã xử lý chỉ vì gửi email |
| Integration (F) | Connection mapping, inbox/delivery và audit tích hợp | Chỉ thêm khi có yêu cầu thật; không cho provider sửa bảng tùy ý |

## 5. Luồng public, Admin và Media delivery

### Public đọc nội dung

1. Browser vào Worker/Hono qua HTTPS. Edge policy là lớp bảo vệ đầu; application vẫn kiểm tra quyền.
2. Route gọi query của Publishing; đọc D1 bằng binding và chỉ trả `PUBLISHED`.
3. Renderer tạo HTML/metadata public hoặc API trả DTO theo contract. SSR đầy đủ và cursor pagination vẫn là việc cần hoàn thiện.
4. Request ảnh đi qua Media gateway: kiểm tra project/reference hiện còn public rồi mới đọc variant từ storage/cache được phép.
5. Draft, unpublished, preview Admin và nội dung private không được biến thành public cache hit.

Baseline đang dùng no-store. Nếu sau này đánh giá cache public HTML hoặc read replication, đó là một thay đổi riêng cần test invalidation/consistency sau publish/unpublish; không âm thầm đổi contract để benchmark nhanh hơn.

### Admin sửa và publish

1. Access bảo vệ Admin UI/API; Worker xác minh JWT và session/actor, kiểm CSRF/Origin cho cookie-authenticated writes, bounded input và schema. Chặn direct-route/preview bypass. Logout revoke app session rồi kết thúc Access session, không tự bootstrap lại; local fake identity chỉ trong test harness không deploy.
2. Use case kiểm expected revision, refs, Media READY và publication rules.
3. D1 adapter thực thi assertions + mutations + audit trong atomic command đã thiết kế. Preflight ở UI không thay kiểm tra trong transaction.
4. Conflict trả rõ; không ghi đè silent. Chỉ sau commit mới trả thành công và trigger tác vụ hậu kỳ.
5. Nếu dùng cache sau này, publication/invalidation phải có cơ chế recovery và contract rõ. Chưa có bằng chứng để thay “đọc thấy nội dung mới ở lần tải tiếp theo” bằng eventual consistency không kiểm soát.

## 6. Submit lead và xử lý nền

Xem sequence 04. Phần lead+job/idempotency đã có slice; scheduled runner và provider thực là mục tiêu T.

1. Validate dữ liệu, UUID idempotency key, rate policy và estimate proof nếu có.
2. Tra receipt/fingerprint. Cùng key/cùng payload trả receipt cũ; khác payload trả conflict.
3. Commit lead, snapshot cần thiết và một notification job bền vững trong cùng atomic operation.
4. Sau commit mới trả receipt. Không chờ email thành công mới coi lead đã lưu.
5. Scheduled handler gọi runner bounded; claim lease bằng conditional update và fencing token. Hai runner không được cùng nhận một lease hợp lệ.
6. Runner chọn handler/provider đã cho phép rồi gọi API bên ngoài transaction DB.
7. Ghi provider reference/outcome, complete chỉ khi lease/token còn hợp lệ; lỗi retryable vào retry state, hết budget vào FAILED để quan sát/manual retry.

Hệ thống là **at-least-once**. Crash sau khi provider nhận nhưng trước khi lưu outcome có thể tạo duplicate khi retry; lease và D1 transaction không tự bảo đảm exactly-once qua HTTP. Cần provider idempotency key/reconciliation; nếu provider không hỗ trợ, phải công bố giới hạn còn lại.

Timeout là outcome UNKNOWN, không tự coi là provider chưa thực hiện. Với thao tác có thể thu tiền, không tự đổi sang provider khác và thử lại khi chưa đối soát.

Cron là một inbound adapter gọi use case; không đưa hết business logic vào `scheduled()`. Scheduled runner chưa được triển khai/kiểm chứng production trong sandbox hiện tại. [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/).

## 7. Media và import

Xem workflow 05. Đây là target design, không phải image pipeline Cloudflare đã PASS.

- Upload Admin qua auth/CSRF, byte/type/pixel limits; lưu original private, rồi commit metadata và processing job cùng atomic command D1. Không trả READY trước khi có đủ variant hợp lệ.
- Nếu object đã lưu mà DB commit thất bại, ghi nhận/đối soát orphan; R2 và D1 không nằm trong một transaction chung.
- Job resize gọi ImageProcessor; output phải đáp ứng profiles, metadata, alpha/no-upscale theo contract. Persist đủ variants trước khi chuyển READY.
- Import CSV validate toàn bộ batch, chỉ commit row hợp lệ theo isolation đã thiết kế; chỉ tạo DRAFT, không overwrite project cũ.
- URL ingestion đi qua policy SSRF/allowlist/redirect/byte/pixel limits. Không cho nhập URL tùy ý rồi Worker fetch trực tiếp không kiểm soát.
- Publish chỉ khi các refs hợp lệ và Media READY; public delivery vẫn kiểm quyền theo ref hiện tại.

DRAFT có thể tồn tại trước khi Media xử lý xong. Workflow minh họa một happy path; READY là gate của publish theo refs, không phải điều kiện bắt buộc để tạo mọi draft.

Một provider image mới có thể dùng chung ImageProcessor port nếu giữ được output semantics. Không hỗ trợ EXIF removal/alpha thì không được che bằng một kết quả “success” giống nhau.

## 8. “Cổng cắm” nên thiết kế ở đâu?

### Outbound ports: hệ thống gọi dịch vụ khác

| Port theo nghiệp vụ | Provider có thể thay/thêm | Phần giữ ổn định | Điều vẫn phải làm |
|---|---|---|---|
| EmailSender | Email A/B | Notification use case và normalized request/result | SDK/HTTP mapping, secret, lỗi/retry, dedupe và provider contract test |
| MediaStore | R2 hoặc object store khác | Media IDs, quyền, checksum/manifest contract | Di chuyển object, URL compatibility, ACL và restore |
| ImageProcessor | Images hoặc service resize riêng | Variant profiles/readiness policy | Kiểm format, EXIF, alpha, limits, quality và asynchronous outcome |
| CRMExporter (F) | CRM A/B | Lead DTO đã giới hạn PII và delivery policy | Field mapping, consent/purpose, external ID, rate limits, sync/retry |
| PaymentGateway (F) | Cổng A/B | Payment use cases/state machine đã định nghĩa | Currency/minor units, order/payment/refund, webhook, reconcile, accounting |
| AtomicOperations + Queries | D1 hoặc DB khác | Use case/domain contract ở mức khả thi | SQL, transaction assertions, schema/data migration, performance/conformance |

**Cấu hình lựa chọn** như `email.provider` hoặc `crm.connectionId` chỉ chọn adapter đã được đăng ký trong build. API keys/tokens ở secret store/bindings, không lưu plaintext trong form config hoặc browser. Chưa cần marketplace, runtime package download, `eval`, arbitrary destination URLs hoặc generic workflow engine.

### Inbound adapters: dịch vụ khác gọi vào hệ thống

Webhook không phải outbound port đảo chiều. Nó là một endpoint nhận sự kiện chưa đáng tin, có provider-specific verifier/parser, rồi chuyển thành command/event nội bộ đã chuẩn hóa.

Xem sequence 06, áp dụng cho tương lai sau khi yêu cầu tích hợp được duyệt:

1. Route chọn provider/account đã cho phép; giữ raw bytes trong giới hạn để xác minh chữ ký theo tài liệu provider.
2. Kiểm signature và freshness/replay policy phù hợp. Không coi tất cả provider đều có cùng timestamp/signature scheme.
3. Parse/validate version payload; map thành event nội bộ có version.
4. Deduplicate bằng identity được xác thực hoặc quy tắc riêng của provider; ví dụ provider + connection + event ID. Header ID không được ký có thể không đủ để chống replay.
5. Ghi inbox receipt + một processing job atomically rồi mới ACK. DB không persist được thì không ACK success giả.
6. Runner xử lý idempotently, chịu duplicate/out-of-order events; audit và reconciliation cho state không chắc chắn.

Inbox, delivery records và loại job tích hợp **chưa có trong schema hiện tại**. Đây là migration/implementation tương lai, không sửa schema trong lượt vẽ. Webhook verification/replay tham chiếu [OWASP webhook security](https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html).

## 9. Ví dụ mở rộng: phải sửa những gì, có xây lại không?

| Nhu cầu | Thường giữ lại | Thay/thêm | Mức ảnh hưởng dự kiến, chưa phải ước tính thời gian |
|---|---|---|---|
| Đổi nhà cung cấp email | Lead form, Publishing, Inquiry, job policy | Email adapter/config/secret + contract tests; reconcile pending jobs | Cục bộ, nếu semantics phù hợp |
| Gửi lead sang một CRM | Public/CMS/lead receipt | CRM port/adapter, delivery/job schema migration, mapping và retry UI cần thiết | Thêm một integration; không rewrite site |
| Hai CRM theo loại lead | Các module hiện có | Routing policy có allowlist và audit, hai adapters/delivery states | Có nghiệp vụ chọn tuyến; không chỉ thêm hai keys |
| Đổi R2 sang object storage khác | Media domain và stable IDs | Storage adapter, data copy, checksum/ACL verification, URL chuyển tiếp/rollback | Có migration dữ liệu đáng kể |
| Thêm thanh toán đặt cọc | Website/CMS/Media, phần lead nếu vẫn phù hợp | Payment/order module, schemas, state machine, reconciliation, UI/auth/provider adapters | Nghiệp vụ mới, ngoài MVP; không cần viết lại toàn bộ |
| Nhiều payment gateways | Payment module đã chuẩn hóa | Adapter theo cổng, account routing, webhook verifier, ledger/dedupe policy | Kiểm chứng từng cổng; không hứa failover thu tiền an toàn tự động |
| Nhiều Admin/RBAC | Public/CMS use cases có actor boundary | Roles/permissions, schema, ownership và audit trên tất cả đường truy cập | Thay đổi xuyên nhiều module, cần security review |
| Multi-tenant/SaaS | Một phần UI/domain/adapters | Tenant identity, isolation, key scopes, unique constraints, billing, dữ liệu | Thay đổi nền tảng lớn; không hứa chỉ thêm `tenant_id` |
| D1 sang PostgreSQL | Nhiều domain/use cases và public API nếu thiết kế tốt | DB adapter, SQL/constraints/triggers, migrations, backfill/cutover/rollback | Không phải đổi config; kiểm chứng transaction và vận hành lại |
| Tách email/image worker | Job contracts và module interfaces | Deploy/binding/secret/observability/ownership/retry boundaries | Có thể tách dần; không cần microservices từ đầu |

**Đối với code sandbox hiện tại**, trước khi có nhiều integrations cần tách seam dần ra khỏi `core.mjs`. Giữ endpoints/fixtures regression trong quá trình chuyển; không big-bang rewrite. Chưa triển khai việc tách này trong lượt hiện tại.

## 10. Đổi DB hoặc runtime: phần nào giữ được?

Xem sơ đồ 08. Domain/port boundaries giảm phạm vi viết lại nhưng không làm các DB tương đương.

1. Đóng băng public/internal contracts cần giữ và ghi inventory các phụ thuộc D1.
2. Viết adapter DB mới cho query và atomic command, kiểm tra revisions, idempotency, assertion/rollback và constraints.
3. Thiết kế schema migration, backfill và mapping UUID/time/JSON; kiểm checksum và invariants.
4. Chọn cutover có kiểm soát: một source-of-truth cho write tại mỗi giai đoạn. Không dual-write qua hai DB rồi hứa atomic mà không có protocol.
5. Contract/conformance/performance tests; diễn tập backup/restore và rollback trước khi đổi binding/route chính.

D1 `batch()` là một transaction SQL; không giả định có transaction tương tác qua nhiều `await`. TDD đã yêu cầu fixed operation plans/assertions. [D1 query/batch behavior](https://developers.cloudflare.com/d1/observability/find-expensive-queries/).

Nếu runtime thay đổi, cần adapter HTTP/crypto/storage/job mới tương thích. Core không import Workers SDK sẽ dễ giữ hơn; hệ thống vẫn cần build/deploy và kiểm chứng lại. R2/D1 bindings, Sessions API, filesystem và transaction semantics là các điểm phụ thuộc phải ghi nhận.

## 11. Bảo mật và cách ly lỗi khi có nhiều tích hợp

- Mỗi connection có credential/scope riêng khi provider hỗ trợ, config theo môi trường và owner rõ; không dùng chung một admin token cho tất cả cổng.
- Chỉ truyền DTO/PII tối thiểu theo mục đích; provider SDK không được đọc toàn bộ database.
- Timeout, retry budget/backoff, concurrency/quota budget và failure state độc lập theo integration; một CRM chậm không làm form lưu lead thất bại.
- Signature/dedupe không thay authorization; CSRF cho browser cookie routes không được áp máy móc thay signature của webhook.
- Log request/job/delivery IDs và outcome đã redact; không log raw key, full webhook payload nhạy cảm hoặc phone/email tùy tiện.
- Pin dependencies/API versions, chạy adapter contract tests và chaos/replay/timeout tests trước khi bật integration.
- Không công bố endpoint lab như production admin API. Lab auth PASS không thay production session/permission checks.

## 12. Release, vận hành và các gate vẫn còn

Luồng mục tiêu: source/lockfile review → local checks → staging riêng → schema migration có kiểm soát → smoke/security/conformance → performance và quota/traffic model → restore/rollback drill → người dùng phê duyệt release → production. Hiện luồng dừng ở **NO-GO**, không tự đi qua gate bằng sơ đồ.

Mỗi deploy ghi version/schema/contract hashes và config đã mask. Observability phân biệt client latency, CPU, Worker wall, DB SQL time và provider latency; không suy nguyên nhân chỉ từ một p95. Backup DB + Media có manifest và restore drill; code rollback không tự rollback schema/data đã ghi.

Các gate: latency/timeout chưa rõ nguyên nhân; 20 lượt performance chưa chạy gồm mixed; full auth/session/CSRF/rate limit; full CRUD/cursor; Media privacy/provider; estimator/proof; DB+Media restore; daily traffic/quota headroom. Không lặp lại deploy hoặc đổi billing trong lượt thiết kế này.

## 13. Tiêu chí để nói kiến trúc đã mở rộng được

| Điều cần chứng minh | Hiện tại |
|---|---|
| Thay EmailSender bằng fake trong use-case tests mà không sửa route/domain | Chưa có EmailSender port production |
| Thêm provider mới chỉ trong adapter + composition registry, không chèn `if(provider)` khắp core | Thiết kế T, chưa thực thi đầy đủ |
| Provider lỗi không mất lead và không block request sau commit | Atomic lead+job có slice; provider thật/runner/recovery còn gate |
| Duplicate/out-of-order webhook không tạo tác dụng nghiệp vụ lặp | F, chưa triển khai inbox/schema/provider |
| DB adapter mới vượt cùng conformance suite và có migration rollback | Chưa có adapter production khác D1 để chứng minh |
| Đổi module không phá public contracts hoặc quyền ảnh | Cần contract/security regression khi implementation |

**Kết luận:** hướng đã chọn có thể phát triển theo kiểu bổ sung module/adapter mà không xây lại toàn bộ. Điều kiện là triển khai và kiểm chứng đúng các ranh giới trên. Hiện có một sandbox hoạt động và một thiết kế nền để đi tiếp, chưa có bảo đảm kỹ thuật rằng mọi cổng cắm hoặc mọi DB có thể thay nóng.

## 14. Nguồn và artifacts

- [Quyết định chốt có điều kiện](decisions/2026-11-15-workers-hono-d1-conditional.md).
- [Atlas tương tác v2](diagrams/kgx-workers-d1-v2/index.html); từng diagram có SVG và typed JSON IR để sửa/build lại.
- [Grounding/scout/build notes](diagrams/kgx-workers-d1-v2/README.md).
- [Báo cáo stack tổng hợp](../KGX-FULL-TECHSTACK-REPORT.md), [SDD](SDD.md), [DDD](DDD.md), [TDD](TDD.md), [canonical schema](contracts/schema.sqlite.sql).
- [Performance NO-GO](../reports/KGX-GO-NOGO.md), [raw deployment evidence](../reports/KGX-DEPLOYMENT-EVIDENCE.json).

Tài liệu và sơ đồ được tạo bằng ak-scout + ak-diagram; routing chọn skill đã có, không cài package mới. Đây là cập nhật thiết kế/tài liệu, không thêm feature, không refactor ứng dụng và không tạo tài nguyên cloud.

## 15. Lifecycle, recovery, read path và resource guards — bổ sung v2.1

Đặc tả đầy đủ ở **TDD E.6–E.10**. Các luồng này làm rõ thiết kế hiện hành, giữ nguyên no-store, phạm vi mộtAdmin và TD-02–05; không thêm cache public, endpoint hard-delete Project, provider hoặc job broker mới.

| Luồng target cần thể hiện trên atlas | Cơ chế và invariant |
|---|---|
| Update / Unpublish | Atomic revision + ref changes; Unpublish chuyển PUBLISHED→DRAFT và reconcile homepage refs trong cùng plan. Thay ảnh detach placement cũ; draft/unpublished còn refs không phải orphan. MVP không hard-delete Project |
| Media authorization | Public request → current published refs → private R2 variants → no-store; shared image còn một public ref vẫn có thể serve. Không public originals. Unpublish bảo vệ lần đọc mới, không thu hồi bytes đã tải hoặc request đã được authorize |
| Orphan GC | Bounded scheduled mark → durable candidate/grace7ngày → recheck refs/jobs/backup pins → fenced DELETING → R2 delete/reconcile timeout → conditional metadata finalize. Attach mới phải kiểm cùng tombstone/marker để tránh race, không chỉ SELECT rồi xóa object |
| Retention GC | Lead tới12tháng hoặc deletion request → ẩn ngay/chặn notification → hard-delete live<=7ngày, gồm PII snapshots/job payload. Retain minimal non-PII audit/UNKNOWN metadata>=30ngày; backup14ngày và replay deletion ledger trước restore service |
| Stuck job recovery | Scheduled tick reclaim RUNNING `lease_until<=now` bằng conditional token/attempt predicates. Old owner bị fencing. External call có durable intent nhưng chưa result → semantic UNKNOWN, reconcile cùng key<=23h; ngoài cửa sổ hoặc thiếu dữ liệu → manual review, không tạo key mới |
| Public reads | Bounded indexed D1 primary queries, signed cursor/default20/max100, projection PUBLISHED/current config, no-store. Assets fingerprint immutable là cache được phép; không KV/Cache API content cache để che latency |
| Admin vs public writes | Admin → Access/IdP MFA → JWT+app session+CSRF guard. Public lead → edge policy → body/schema/Origin/anti-spam/rate-limit guard → atomic Lead+job; visitor không cần Access. Turnstile chỉ là option tương lai cần server verification, không tự trở thành dependency MVP |
| Images bounds | Browser preflight/compression tùy chọn; server vẫn kiểm20.000.000bytes/40MP/static formats. Stream/bounded concurrency, bốn WebP profiles, không buffer mọi output. Images managed duration không đồng nghĩa Worker CPU; HTTP và Cron Free đều phải đo CPU10ms và memory riêng |

Canonical schema hiện chưa có đầy đủ GC/tombstone/checkpoint/restore-pins/deletion-ledger và typed provider-intent recovery payload. Cần review migration/atomic plans/indexes/conformance trước implementation; không nói rằng GC/job recovery production đã hoạt động. Schema job hiện dùng RUNNING và lease_until, không dùng IN_PROGRESS/lease_expires_at/UNKNOWN enum. Existing lab claim đã có expired-lease predicate nhưng không đại diện mọi provider crash window.

GC dừng khi hết chunk budget, persist checkpoint và resume; foreign keys/active references/restore-set pins ngăn xóa mù. Nếu không thể chứng minh race-safe attach/delete hoặc phù hợp$0/FreeCPU, gate chưa đạt; không dùng quyền xóa cloud/production từ sơ đồ. Không chạy ak-scenario hoặc benchmark trong lần bổ sung thiết kế này.

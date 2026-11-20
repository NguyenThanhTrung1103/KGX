# KGX Monograph & Atelier — Technical Design Document

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 2.4 |
| Trạng thái | DESIGN BASELINE SYNCHRONIZED (v2.4) — đã đồng bộ Business MVP (`OD-01=C`, `OD-02=B`, `OD-03=B`, `CR-BW-01..07`, `CR-RG-02/03`); Path 1 CLI Ed25519 giữ nguyên; `ISSUE-02/03` giữ `OPEN`; `HIGH-3` là Application Gate; production NO-GO |
| Ngày | 2026-11-17 (v2.4); 2026-11-16 (v2.3); 2026-11-15 (v2.0–2.2) |
| Baseline | [Product Brief v1.0](./PRODUCT_BRIEF.md), [SDD v1.4](./SDD.md), [DDD v1.2](./DDD.md), [Business Evaluation](./KGX-BUSINESS-EVALUATION.md) |
| Quyết định stack | Người dùng đã chốt Workers/Hono + D1 ban đầu có điều kiện; production NO-GO. [ADR](./decisions/2026-11-15-workers-hono-d1-conditional.md) |
| Ý nghĩa TDD | Technical Design Document (`docs/TDD.md`), phân biệt với phương pháp Test-Driven Development (chỉ áp dụng khi Owner cho phép viết code/test) |
| Thực hiện trong giai đoạn hiện hành | Tài liệu thiết kế, contracts `v2.1.0` và sandbox verification cô lập; cấm tự lập Implementation Plan, viết app TS, migrate DB thật hoặc deploy |

Cập nhật ngày 15/11/2026: người dùng đã duyệt TD-02 (Access + IdP MFA), TD-03 (R2 private + Images binding + Resend), TD-04 (hai tầng SLO) và cung cấp TD-05 được ghi tại H.5. **FINAL là baseline thiết kế đã chốt**, không phải implementation/conformance đã PASS hay phê duyệt release. Xem [ADR](decisions/2026-11-15-tdd-auth-providers-slo.md), [decision register](../reports/KGX-TDD-DECISION-PROPOSALS.md) và [kiến trúc](./KGX-ARCHITECTURE.md). Production giữ **NO-GO**; lịch sử bốn ứng viên và raw benchmark giữ nguyên.

v2.1 bổ sung lifecycle/recovery/read-path theo review của chủ dự án: E.6–E.10 làm rõ chiều unpublish/update, GC, reclaim lease, public guards và Images resource boundaries. Giữ nguyên stack, TD-02–05, no-store, bốn WebP profiles và phạm vi MVP; không thêm public content cache, hard-delete Project hoặc provider mới. Các cơ chế target cần persistence chưa có trong schema được đánh dấu gate triển khai, không coi tài liệu là migration đã chạy.

v2.3 (16/11/2026) áp dụng Decision Register v2 do ProjectOwner phê duyệt và [ADR 2026-11-16](decisions/2026-11-16-lead-deletion-cli-and-zero-budget.md): receipt (§D.3), honeypot (§E.3a), lớp bảo vệ edge cho media (§E.9), làm rõ P01–P03/P08/P12 và trạng thái migration readiness (§E.11), xóa lead qua CLI ký số (§E.12), BM-11 theo TD-02 (§G.2), retention tối đa (§H.3), recovery anchor (§H.4), định nghĩa headroom và trần R2 operations (§H.5a). Không đổi stack, contracts OpenAPI/SQL/CSV hay phạm vi MVP. Bản v2.2 giữ nguyên bytes tại [history/TDD-v2.2-FINAL.md](history/TDD-v2.2-FINAL.md). Production vẫn NO-GO.

## 0. Baseline, phạm vi và artifacts chuẩn

Thiết kế hiện hành chỉ duy trì một hướng production: TypeScript + Hono trên Workers, D1 binding DB, modular monolith. Bốn ứng viên A/B/C/D phía dưới là thiết kế thí nghiệm và lịch sử so sánh, không còn là bốn implementation production phải duy trì. Quyết định stack không thêm tính năng sản phẩm.

Các file dưới `docs/contracts/` là **design artifacts**, không phải ứng dụng hoặc migration đã áp dụng:

| Artifact | Vai trò |
|---|---|
| [openapi.json](./contracts/openapi.json) | OpenAPI 3.1.1 + JSON Schema 2020-12, endpoints/request/response chung |
| [schema.sqlite.sql](./contracts/schema.sqlite.sql) | Canonical SQL schema tương thích SQLite cho cả bốn ứng viên; chưa áp dụng |
| [projects-import-v1.csv](./contracts/projects-import-v1.csv) | Header và một dòng ví dụ dữ liệu tổng hợp, không phải nội dung thực |
| TDD C–H | Ràng buộc bổ sung không thể diễn tả đầy đủ chỉ bằng JSON Schema: quyền, transaction, state transitions, errors, benchmark |

Contracts hiện hành có version 2.1.0 cho identity liên kết (`39` operations, `51` schemas, `22` canonical tables, `24` CSV columns); baseline lịch sử v1.0.0 được giữ ở `docs/contracts/history/v1.0.0` cho bằng chứng sandbox cũ. Fixtures và benchmark run phải ghi version/checksum thực dùng; kết quả v1/v2.0 không chứng minh conformance v2.1.0. Không fork schema/API để làm một ứng viên dễ đạt hơn. Xem [ADR auth/providers/SLO](decisions/2026-11-15-tdd-auth-providers-slo.md).

Xử lý xung đột theo phân cấp miền chuẩn tắc (`AGENTS.md §2`): quyết định `ProjectOwner` & 26 Business Decisions → hệ thống `Product Brief v1.0` / `SDD v1.4` / `DDD v1.2` / `TDD v2.4` / `SoW v1.0.4` / `DoD v1.0.4` theo lĩnh vực trách nhiệm → canonical contracts `v2.1.0` (không dùng mô tả tổng quát để ghi đè hợp đồng chuyên biệt đã duyệt; cùng lĩnh vực mà mâu thuẫn thì dừng báo Owner). TD-02–05 là baseline đã duyệt; khả năng đáp ứng Free, chi phí provider và gate runtime vẫn phải được xác minh trước release. Không suy rộng phê duyệt thiết kế thành quyền nâng cấp trả phí hoặc deploy production.

## A. Stack hiện hành và lịch sử ứng viên

**Hiện hành:** Workers/Hono + D1 ban đầu có điều kiện; Access + IdP MFA cho Solo Admin; R2 private cho originals/variants; Images binding xử lý ảnh; Resend gửi notification bất đồng bộ. SSR/HTML/CSS và JS nhẹ được giữ; không bắt buộc thêm SPA framework. Bản production sẽ pin runtime/package/config khi triển khai, không dùng `latest`.

Các bảng A.1/A.2 và profile password nhiều runtime là **lịch sử sandbox**, không ghi đè lựa chọn hiện hành này.

### A.1 Bốn cấu hình đề xuất cho sandbox

| Thành phần | A — Node | B — Cloudflare | C — Bun | D — Go |
|---|---|---|---|---|
| Runtime | Node.js bản LTS còn hỗ trợ tại lúc dựng | Workers runtime, compatibility date pin | Bun stable được pin | Go stable được pin |
| HTTP | Hono + Node adapter | Hono Worker entrypoint | Hono Bun entrypoint | net/http, ServeMux |
| Core | TypeScript portable | Cùng core TypeScript | Cùng core TypeScript | Go core tương đương contracts |
| Database | SQLite WAL qua node:sqlite async boundary/worker phù hợp | D1 primary, prepared batch | bun:sqlite, transaction ngắn | SQLite WAL qua database/sql + modernc.org/sqlite |
| Media | Sharp/libvips | R2 private + Images binding | Sharp/libvips | govips/libvips |
| Storage | Persistent local disk hoặc R2 adapter | R2 | Persistent local disk hoặc R2 | Persistent local disk hoặc R2 |
| Password | scrypt adapter | PBKDF2 Web Crypto adapter | scrypt Node-compatible adapter | golang.org/x/crypto/scrypt |
| Background work | Cùng codebase, bounded runner process | Scheduled handler, durable DB jobs; mỗi lượt nhỏ | Cùng codebase, bounded runner process | Cùng binary, runner subcommand/goroutines có giới hạn |
| Deploy dự kiến | Container + persistent volume | Wrangler/bindings/secrets | Container + persistent volume | Container có libvips + persistent volume |

Đây là cấu hình **ứng viên lịch sử**, không phải yêu cầu triển khai hiện hành. Hono giúp A/B/C giảm khác biệt HTTP [S1]. Bun có SQLite transactions, nhưng tính tương thích native package và backup phải đo trên version đã pin [S2–S3]. Không dùng package version `latest` trong kết quả benchmark.

Go sử dụng driver SQLite không cần CGo cho DB [S4], nhưng govips xử lý WebP cần libvips/native dependencies [S5]. Vì vậy ứng viên D không được quảng bá như “một binary tĩnh không dependency” cho toàn hệ thống. `golang.org/x/image/webp` chỉ giải mã, không đủ để thay encoder WebP [S6].

### A.2 Ưu/nhược và rủi ro so sánh

| Ứng viên | Ưu điểm dự kiến | Nhược điểm / giả thuyết phải đo |
|---|---|---|
| A | Cùng ngôn ngữ UI/core, ecosystem ảnh, transaction SQLite linh hoạt | Chăm host/volume/backups; sync DB và resize có thể ảnh hưởng event loop; không mặc định nhanh vì dùng native |
| B | Ít quản trị OS, triển khai edge thuận tiện | D1 fixed batch khác interactive transaction; Images có chi phí riêng; hạn mức CPU/subrequests và lịch runner; R2 không tự resize |
| C | Dùng lại core TS và schema; SQLite built-in | Runtime/package compatibility, memory khi resize/hash, hành vi native cần thử; không suy ra hiệu năng từ marketing |
| D | Kiểm soát concurrency, HTTP/SQL API rõ, binary backend gọn | Thêm ngôn ngữ và bản core phải bảo trì trong sandbox; image native toolchain, build/deploy có thể tăng công Solo Admin |

Không thêm FastAPI hoặc managed PostgreSQL thành ứng viên thứ năm: bốn cấu hình trên đã so sánh edge/self-hosted, TS runtimes và compiled Go. PostgreSQL có thể xem lại nếu cần nhiều writer hosts hoặc managed DB sau này; cần dialect mapping và benchmark mới, không giả vờ SQL file SQLite chạy nguyên trạng trên PostgreSQL.

### A.3 Frontend và SSR chuẩn để benchmark công bằng

Public dùng cùng HTML structure, CSS tokens, assets, fonts và JS tương tác nhẹ từ mockup chuẩn; Admin dùng form/bảng, không cần SPA framework để hoàn thành sandbox. A/B/C có renderer Hono JSX hoặc template server không stateful; D dùng html/template với output tương đương. Chưa chốt React/Next/Svelte hoặc một frontend framework production.

Tất cả phải render nội dung/metadata public phía server, có progressive enhancement và cùng accessibility behavior. Shared frontend assets có thể dùng lại toàn bộ; Go template khác ngôn ngữ phải qua cùng DOM/visual fixtures. Nếu muốn benchmark một frontend framework khác, giữ đó là biến thể riêng, không gán chênh lệch payload cho backend runtime.

### A.4 Quy trình lịch sử chọn stack và bước tiếp theo

Quy trình thí nghiệm đã tạo báo cáo so sánh, remote evidence và ADR chọn Workers/Hono + D1 có điều kiện. Hiện hoàn thiện baseline một stack và consistency contracts; implementation/kiểm chứng release theo gate riêng. Không chạy lại bốn sandbox chỉ vì phần lịch sử còn trong tài liệu. Production vẫn NO-GO.

Không có quyền triển khai chỉ vì TDD chứa lệnh hoặc schema. Sandbox không dùng DB/credentials hay PII production. Sau chọn, lưu nhánh/artifact thí nghiệm để truy vết; chỉ duy trì một production implementation.

## B. Detailed Architecture

### B.1 Runtime-Agnostic Core + Thin Adapters

```mermaid
flowchart TB
    CONTRACT[OpenAPI / JSON Schema / SQL / CSV / Fixtures] --> HTTP[Runtime HTTP + SSR adapter]
    HTTP --> APP[Application use cases]
    APP --> DOMAIN[Domain rules / aggregates / value objects]
    APP --> PORT[Typed operation ports]
    PORT --> TX[DB transaction plan adapter]
    PORT --> JOB[Job lease adapter]
    PORT --> MEDIA[Storage and resize adapters]
    PORT --> HASH[Password and crypto adapters]
    PORT --> EMAIL[Email / Clock / IDs / Rate limiter]
```

“Runtime-agnostic” có hai mức: A/B/C dùng chung source core TS không import Node/Bun/Workers SDK; D tuân thủ cùng semantic contracts và fixtures bằng Go, **không chạy source TS**. Chi phí viết/bảo trì bản Go phải được ghi nhận trong điểm vận hành, không giấu vào benchmark tốc độ.

Thin adapter chỉ chuyển đổi primitive/IO, không sao chép logic tài chính hoặc publication rule. Những khác biệt transaction thực sự cần code riêng và conformance tests, không che bằng abstraction `transaction(async callback)` mà D1 không hỗ trợ.

### B.2 Module responsibilities và dependencies

Giữ contexts của DDD: Identity, Publishing, Media, Import, Inquiry, Notification *(riêng Estimation và hợp đồng `ValidatedEstimate` thuộc phạm vi `DEFERRED POST-MVP — OD-01=C`, không triển khai ở MVP `v2.1.0`)*. Import gọi CreateImportedDraft; Notification không sửa Lead status. Public/Admin là presentation, không tạo database riêng.

Domain chỉ phụ thuộc types và pure rules; application phụ thuộc ports và domain; adapters phụ thuộc application/ports. Composition root gắn implementations. Không import storage/DB driver từ entity hoặc trả ORM record ra API.

### B.3 Folder structure dự kiến — chưa tạo source

Implementation mục tiêu chỉ cần `packages/core-ts`, `packages/web`, các adapter D1/R2/Images/Access/Resend và entrypoints Workers. Cây nhiều runtime bên dưới mô tả thí nghiệm lịch sử; không yêu cầu tạo lại source hoặc giữ bốn backend.

```text
docs/
  PRODUCT_BRIEF.md, SDD.md, DDD.md, TDD.md
  contracts/openapi.json, schema.sqlite.sql, projects-import-v1.csv
contracts-fixtures/             # fixtures được tạo khi triển khai
packages/
  core-ts/{domain,application,ports}
  web/{templates,styles,interactions}
  adapters-ts/{sqlite-node,sqlite-bun,d1,r2,disk,sharp,cf-images,crypto,email}
sandboxes/
  node/{entrypoints,composition}
  workers/{entrypoints,composition}
  bun/{entrypoints,composition}
  go/{cmd,internal/domain,internal/application,internal/adapters,templates}
verification/{contract,conformance,e2e,benchmark}
```

Cấu trúc là dự kiến cho thí nghiệm, không yêu cầu giữ monorepo bốn runtime khi production đã chọn. Existing prototypes không được sửa trong sandbox mới.

### B.4 Port contracts

| Port | Input / Output | Tính chất bắt buộc |
|---|---|---|
| AtomicOperations | Typed command plan + expected revisions → result hoặc conflict | All-or-nothing, không network IO trong transaction, primary reads |
| Repositories/Queries | Typed IDs/filter/cursor → domain/read model | Quyền public/admin tách, prepared bindings, không raw SQL từ client |
| JobLease | Claim(type, now, owner) → job+fencing token; complete/renew/fail(token) | Một owner hiện hành, stale token không cập nhật, recovery sau crash |
| MediaStore | putImmutable, readPrivate, head, listManifest, removeOrphan | Streaming/byte caps, checksums, không public origin |
| ImageProcessor | Source + profiles → WebP variants/metadata | Auto-orient, strip GPS/metadata, giữ alpha, no upscale, pixel/byte caps |
| IdentityVerifier | Access JWT → verified issuer/subject/Admin actor | Fixed trusted issuer/JWKS, exact audience, expiry, MFA/allowlist; fail closed; không tin header email đơn thuần |
| EstimateSigner | sign/verify payload + issued/expiry/key ID | Integrity, no PII, 24h expiry, bounded payload |
| EmailSender | dedupe key + receipt/link → provider reference hoặc classified failure | Timeout, retry classification, không suy ra delivered/read |
| Clock/IdFactory | UTC millis / UUID | Inject được cho tests; không dùng thời gian client để cấp lease |
| RateLimiter | keyed bucket + policy → allowed/retryAfter | Atomic counts, hash IP, không chỉ map trong một isolate |

Operation plan là dữ liệu nội bộ có các mutation types cho phép, không cho client gửi SQL/plan. Mỗi use case có builder cố định: SubmitInquiry, UpdateProject, UnpublishWithHomepageUpdates, SaveHomepage, ImportRowCommit, ClaimJob (riêng `EstimatorSaveApproveEnable` *(DEFERRED POST-MVP — `OD-01=C`)* không thuộc MVP). Adapter dịch plan sang SQL cụ thể, không tự diễn giải business rule mới.

### B.5 Transaction adapter theo runtime

**A/C/D SQLite:** một write transaction ngắn `BEGIN IMMEDIATE`, kiểm tra revisions và preconditions trong transaction, thực hiện mutations, audit, commit. Bind qua một connection; không trộn `sql.DB` và `sql.Tx` ở Go [S7]. Node/Bun sync driver không được chứa `await`/network trong callback transaction. Busy timeout khởi điểm 5 giây ở adapter, retry tối đa 2 lần với jitter cho operation idempotent; ghi riêng wait time.

**B D1:** prepared `batch()` có rollback toàn batch khi statement lỗi [S8]. Không giả định có interactive transaction qua nhiều await. Precompute normalized payload/IDs ngoài transaction; fixed batch phải có assertions **bên trong batch** để kiểm tra revision, READY, refs và source validity trước mutation. Zero affected rows không tự làm batch rollback.

Canonical schema có `transaction_assertions(operation_id, assertion_key, ok CHECK(ok=1))`. Mỗi assertion dùng `INSERT ... SELECT :op,:key,CASE WHEN predicate THEN 1 ELSE 0 END`; không dùng `INSERT ... SELECT ... WHERE predicate` vì false sẽ chỉ tạo zero rows. Batch: assertions → mutations → kiểm tra postconditions cần thiết → xóa assertions → commit. Một predicate false phải gây constraint error và rollback toàn bộ. Adapter map assertion key sang conflict/domain error, không lộ SQL. Test khả năng CHECK/batch rollback trên D1 thật là hard gate; nếu không đạt, loại adapter hoặc cập nhật thiết kế có duyệt, không tách transaction để lách.

UpdateProject plan kiểm tra expected revision và Media IDs READY; Unpublish plan kiểm tra cả revisions của section liên quan; SaveHomepage plan kiểm tra referenced projects còn PUBLISHED. Không kiểm tra một lần ở UI hoặc preflight rồi bỏ qua race trong write transaction.

D1 sandbox MVP không bật read replicas; DB primary là nguồn đọc công khai/quyền ảnh. Nếu dùng Sessions API, bắt đầu `first-primary` và chứng minh sequential consistency phù hợp; không dùng `first-unconstrained` cho lần đọc sau publish. D1 session không thay thế transaction [S8].

### B.6 Job lease/locking

Canonical claim dùng một conditional `UPDATE ... WHERE id=(SELECT ... LIMIT 1) AND due/expired predicates RETURNING ...`, gán UUID lease_token mới, increment attempts. SQLite single-statement write là atomic; D1 cũng phải qua test claim cạnh tranh thật. Candidates được chọn theo next_attempt_at, created_at, id để thứ tự ổn định.

Lease email đề xuất 60s, image 120s, import row 120s; heartbeat trước 1/3 lease. Complete/fail/renew chỉ `WHERE id=:id AND state='RUNNING' AND lease_token=:token AND lease_until>:now`. Worker cũ mất lease không ghi đè worker mới. Heartbeat không kéo dài vô hạn: timeout task phải có giới hạn.

Retry tự động tối đa 5 attempts trong 24h cho email, exponential delay có jitter và trần 6h, phân loại 429/5xx/timeout tạm và 4xx vĩnh viễn. Runner crash là at-least-once; luôn kiểm tra attempt budget khi reclaim. Manual retry chỉ FAILED, ghi audit và khởi tạo retry budget mới trong job payload; giữ dedupe key/provider key cùng lead để tránh tạo thông báo nghiệp vụ mới.

Workers scheduled runner chạy chunk nhỏ, mỗi row/ảnh/job có state bền vững; không phụ thuộc request visitor còn mở hoặc `waitUntil` như cơ chế duy nhất. Batch fan-out một lần 500 jobs phải chia chunk theo limits, trạng thái CONFIRMED chỉ lên PROCESSING sau khi đủ row jobs hoặc có sweeper bù các job thiếu. Giới hạn CPU/subrequest hiện hành phải ghi trong run manifest [S9].

### B.7 Provider hiện hành và profile hashing lịch sử

Default MVP đã duyệt: MediaStore = R2 private; ImageProcessor = Images binding, đọc private source và ghi đủ variants vào R2 trước READY; EmailSender = Resend. Không mở public bucket/r2.dev, không dùng original làm public fallback và không tự đổi provider sau timeout. Capability/cost gates vẫn cần chứng minh; input limit của ứng dụng phải nằm trong giới hạn binding thực tế. Ma trận lỗi TD-03 trong report là đặc tả recovery kèm theo: key immutable + checksum để reconcile R2, orphan GC có grace/refs/restore-set checks; Images retry có budget và chỉ READY khi outputs đủ; lỗi cấu hình/input không retry mù.

Email có deadline khởi điểm 10s, image attempt 30s, R2 watchdog 15s, đều phải nằm trong lease/runtime budget và được đo lại. Watchdog không bảo đảm provider dừng. Resend retry cùng key và payload/template version bất biến; cửa sổ dedupe provider 24h, dừng auto retry lúc 23h từ first attempt để có margin. UNKNOWN quá cửa sổ phải manual reconcile, không tự gửi lại bằng key/provider mới; không xóa lead để bù email lỗi. Các tên trạng thái recovery phải map rõ vào job contract, không tự thêm enum khi chưa review schema.

**Auth production hiện hành là managed identity**, không dùng profile PBKDF2 bên dưới làm đường login hoặc fallback. Các đoạn hashing giữ để truy vết benchmark lịch sử.

Media source private; ảnh WebP width 480/960/1600/2400, quality khởi điểm 80. Sinh đủ bốn profile keys, actual width=min(target,source width), không upscale. Nguồn nhỏ có thể tạo bytes giống nhau nhưng storage key vẫn gồm profile; không để URL profile trả 404 chỉ vì ảnh nhỏ. Sharp và libvips cùng mục tiêu output nhưng không yêu cầu byte-identical với Cloudflare Images; kiểm tra dimensions, alpha, orientation, metadata và chất lượng.

Node/Bun/Go thử hai biến thể disk/R2 với cùng resize adapter. Primary scored storage mode phải chọn trước đo; chạy secondary mode tách bảng để không tùy ý chọn kết quả tốt nhất từng chỉ số. Workers dùng R2+Images binding đọc private source, encode WebP, lưu variants trước READY [S10]; không public signed origin URL làm đường tắt. Không tương thích một yêu cầu ảnh nào phải FAIL gate, không bỏ kiểm tra GPS hoặc alpha.

Hashing đề xuất A/C/D scrypt `N=2^17,r=8,p=1`, salt ngẫu nhiên ≥16 bytes, output 32 bytes; concurrency khởi điểm 1 để không cạn memory. B dùng PBKDF2-HMAC-SHA256 ≥600.000 iterations qua Web Crypto nếu phù hợp runtime; đây là crypto adapter khác, không giả định cùng chi phí/mức kháng GPU với scrypt. Tham số theo baseline OWASP hiện hành [S11]; không giảm work factor để thắng benchmark. D1 transaction không chứa password hashing.

Password record encode algorithm/params/salt/hash; verifier từ chối malformed/unbounded parameters để tránh DoS. Verify dùng constant-time primitive phù hợp; không log credential, hash hoặc salt. Benchmark auth so sánh cả native policy và common PBKDF2 profile để phân biệt runtime với algorithm; common profile chỉ dùng phép đo, không tự thay policy production. Nếu B không đạt security/resource gate, báo fail thay vì dùng hash rẻ hơn.

**Phát hiện lịch sử ở retest ak-test:** PBKDF2600000 chạy được trên local workerd không chứng minh deploy được cùng giới hạn. [workerd PR7550](https://github.com/cloudflare/workerd/pull/7550) không chứng minh runtime tài khoản KGX đã được nâng cap. Quyết định TD-02 hiện chọn managed identity; không cần giảm hash cost hoặc ép profile này thành login production. Xem [khuyến nghị Workers/D1 sau retest](./cloudflare-stack-recommendation.md).

### B.8 Identity hiện hành: Access + IdP MFA

Solo Admin dùng IdP có MFA qua Cloudflare Access trên hostname Admin, bảo vệ cả UI và API. Worker xác minh chữ ký JWT/JWKS từ issuer cố định, audience chính xác, thời hạn và subject allowlist; map verified subject sang AdminId, không tự cấp quyền theo email/domain. JWKS cache có hạn và refresh có giới hạn, không xác minh được phải fail closed. Visitor public không bắt buộc qua Access.

App vẫn cấp session opaque server-side, idle30phút/absolute12h, rotate khi login, hash token trong D1, Secure/HttpOnly/SameSite=Lax. Mọi request Admin sau bootstrap cần cả Access assertion hợp lệ và session app; mutation cần CSRF/Origin. Bootstrap không được nhận email/password nội bộ và phải chống login-CSRF. Không có local-password fallback, public signup hoặc recovery backdoor.

**Logout:** POST cùng origin có CSRF thu hồi session app trước, sau đó đưa người dùng qua flow kết thúc Access session đã xác minh. Không auto-bootstrap session mới ngay sau logout; người dùng phải chủ động chọn đăng nhập lại. Logout IdP toàn cục là thao tác riêng, không hứa rằng logout app tự đăng xuất mọi ứng dụng. Recovery qua IdP/runbook có xác minh; có revoke toàn bộ app sessions và vô hiệu hóa Admin. Phải kiểm chứng TTL/revocation và tránh vòng redirect/login tự động.

**Local-test:** pure tests có thể inject verifier giả hoặc JWKS/key tổng hợp chỉ trong test harness. Không dùng flag/header `DEV_AUTH` để bypass deployed authentication; deployment build/config phải loại test adapter. Integration local cần login thật thì dùng một Access staging/tunnel riêng có quyền, không giả token production. Test local không thay bằng chứng remote MFA, JWT sai/hết hạn/sai audience, bypass workers.dev/preview, logout và recovery. Khóa/tắt mọi route/origin thay thế có thể vào Admin; middleware vẫn fail closed nếu Access bị đi vòng.

## C. API Design và JSON Schemas

### C.1 Quy ước contract

OpenAPI tại `contracts/openapi.json` (`v2.1.0`) là nguồn endpoint/schema chuẩn, gồm `39` operations và `51` schemas (`OD-01=C` bỏ 7 API khái toán; `OD-02=B` thêm `createBulkImport`). Schema chung dùng additionalProperties=false cho object đã biết; optional fields có thể vắng mặt, nullable chấp nhận null khi khai báo. JSON Schema validation không thay state/authorization/domain validation. Section key phải khớp schema cụ thể ngoài oneOf.

- Prefix `/api/v1`, JSON UTF-8, response thành công là object trực tiếp, lỗi `{error:{code,message,requestId,fieldErrors?}}`. Không dùng response envelope khác theo runtime.
- UUID chuẩn cho IDs, expectedRevision integer ≥0; không nhận raw SQL IDs auto-increment từ client. API timestamps RFC3339 UTC; DB lưu Unix milliseconds, adapters chuyển đổi nhất quán.
- JSON integer tiền VNĐ trong `[0, 9007199254740991]`; không float-money. Area có thể là số thập phân. Không chốt formula/rounding khi chưa có nghiệp vụ.
- Phân trang keyset, default 20/max100; order ổn định: projects `published_at DESC,id DESC` public và `updated_at DESC,id DESC` Admin; leads/media/imports `created_at DESC,id DESC`. Cursor opaque ký HMAC chứa sort keys, filter fingerprint và version; filter đổi phải lấy cursor mới. Không trả total bằng query đắt mặc định.
- Mutation có expectedRevision trong body; stale revision →409. Tạo bài và gửi lead có Idempotency-Key UUID; retry cùng payload trả cùng result, giữ status 201 cho contract nhất quán, không tạo thêm record/job.
- Content API/HTML/preview/private responses `Cache-Control: no-store`; public media cũng no-store response để authorization luôn được kiểm tra. Fingerprinted CSS/JS/fonts được cache immutable.
- Public/admin media URLs không chứa storage key hoặc source URL. Original không có public route. Public asset metadata cũng kiểm tra quyền như variant bytes.

### C.2 Endpoint groups, auth và validation

| Nhóm | Operations | Quy tắc |
|---|---|---|
| Auth | csrf, login, me, logout | Access JWT cho cả csrf/bootstrap; POST login body={} + same-origin pre-auth CSRF, cấp/rotate session; me/logout cần cả Access và app session; logout revoke rồi kết thúc Access flow |
| Public | homepage, categories, projects list/detail + 3 trang SSR (`/gioi-thieu`, `/dich-vu`, `/lien-he`) | Chỉ published; lọc `category` + `service` (`ServiceCode`); 404 chung cho nháp/không có; không có `/dich-vu/:slug` |
| Public Inquiry | submit lead | Origin/anti-spam/rate limit, `interestedService` (`ServiceCode` tùy chọn), idempotency; honeypot `website` theo §E.3a |
| Admin Projects | list/create/get/update/publish/unpublish/preview | Session+CSRF ở write; publication eligibility (`DR-P02` mới: ≥ 1 `ServiceCode`, ≥ 1 `GALLERY`, `body` tùy chọn), URL warning acknowledgement nếu slug đổi sau từng public |
| Admin Homepage | get/update theo sectionKey | Chỉ hero (gồm `slides[{mediaId, alt}]`)/services/about/factory/contact (gồm `zaloUrl` `https://`), schema đúng key, references (`homepage_media_refs`) và revision |
| Admin Media | upload/list/get/metadata update/retry/private variant | Multipart một file, tối đa 20.000.000 bytes (20MB decimal), 40MP, JPEG/PNG/WebP tĩnh; alt metadata cập nhật có revision |
| Admin Import | template/list/upload/bulk/get/rows/validate/confirm/retry | CSV v2 (`24` cột, `template_version=2`) trên Admin UI (`uploadImport`) + Bulk API (`createBulkImport`) cho `serviceToken` Cloudflare Access (8 ops được phép, `accessAssertion` JWKS + `CF-Access-Client-Id/Secret` allowlist, cấm trộn `kgx_sid`, R2 source verify + `Idempotency-Key` scoped theo `service_token_id`); chỉ tạo `DRAFT` |
| Admin Inbox | list/detail/status/notification retry | Không sửa contact/snapshot; status NEW/PROCESSED + 1 `adminNote` (≤ 500 ký tự, xóa cùng PII); retry email FAILED, trừ job có `last_error IN ('NOTIFICATION_SUPPRESSED','EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW')` (`409 NOTIFICATION_NOT_RETRYABLE`, §E.3a) |
| Khái toán | *(DEFERRED POST-MVP — `OD-01=C`)* | 7 operations khái toán đã loại khỏi `openapi.json v2.1.0`; giữ bảng `estimator_settings` và `lead_estimates` trong `schema.sqlite.sql v2.1.0` làm dự phòng |

Create project chỉ tạo DRAFT. Title có thể rỗng khi nháp nhưng projectCode/slug phải có giá trị hợp lệ/unique; UI có thể đề xuất slug/code trước lần lưu đầu. Publish cần field/cover đã quy định. PublishedAt giữ mốc từng xuất bản khi về nháp để UI biết cần cảnh báo URL; thứ tự tái xuất bản TDD đề xuất dùng thời điểm xuất bản gần nhất, không tạo thêm lịch sử.

Header public form không dựa cookie auth; kiểm tra same-origin Origin và không mở credentialed CORS. Sau Access authentication, Admin chủ động lấy `GET auth/csrf` rồi POST `auth/login` body={} để bootstrap app session; không nhận password. Logout và Admin writes yêu cầu `X-CSRF-Token`. Không nhầm CSRF cookie pre-auth với authenticated session; không auto-bootstrap khi trang logged-out mở lại.

Form phone scope MVP đề xuất mobile Việt Nam: strip khoảng trắng/dấu nối/dấu ngoặc, đổi `0` đầu sang `+84`, kiểm tra `^\+84[35789][0-9]{8}$`; không xác minh chủ thuê bao bằng OTP. Số bàn doanh nghiệp trong homepage contact là trường riêng, không áp dụng rule mobile lead. Nếu cần số quốc tế/điện thoại bàn cho khách, phải mở rộng contract trước nghiệm thu.

Input rich text v1 gồm paragraph/heading2/heading3/list-item với text escaped; chưa hỗ trợ HTML tùy ý, embedded script hoặc content editor plugin. Quyết định kiểu editor UI không đổi document schema. Section max counts/header lengths và giới hạn thông số trong OpenAPI là đề xuất TDD, không dữ liệu thật của KGX.

### C.3 Error Codes chung

| HTTP | Code | Ý nghĩa / retry |
|---|---|---|
| 400 | MALFORMED_JSON, INVALID_CURSOR, UNSUPPORTED_TEMPLATE_VERSION | Sửa request |
| 401 | AUTH_REQUIRED, SESSION_EXPIRED, INVALID_CREDENTIALS | Đăng nhập hoặc credentials đúng; login message chung |
| 403 | CSRF_INVALID, ORIGIN_FORBIDDEN | Không retry tự động ghi |
| 404 | NOT_FOUND | Không phân biệt bài/ảnh draft với không có |
| 409 | REVISION_CONFLICT, DUPLICATE_PROJECT_SLUG, DUPLICATE_PROJECT_CODE | Tải bản mới/sửa giá trị |
| 409 | IDEMPOTENCY_PAYLOAD_CONFLICT, HOMEPAGE_REFERENCE_CONFLICT | Giữ dữ liệu hiện hành |
| 409 | ESTIMATOR_UNAVAILABLE *(DEFERRED POST-MVP — `OD-01=C`)*, IMPORT_NOT_CONFIRMABLE, IMPORT_PREVIEW_EXPIRED, NOTIFICATION_NOT_RETRYABLE | State không cho thao tác |
| 413 | PAYLOAD_TOO_LARGE, IMAGE_PIXEL_LIMIT, CSV_ROW_LIMIT | Giảm dữ liệu |
| 415 | UNSUPPORTED_MEDIA_TYPE, INVALID_IMAGE_CONTENT | File không được hỗ trợ/không giải mã được |
| 422 | VALIDATION_FAILED, PUBLICATION_REQUIREMENTS_NOT_MET, MEDIA_NOT_READY, MEDIA_REFERENCE_INVALID | fieldErrors rõ ràng |
| 422 | URL_CHANGE_ACK_REQUIRED, *(DEFERRED `OD-01=C`:)* ESTIMATOR_CONFIGURATION_INVALID, INVALID_ESTIMATE_PROOF, EXPIRED_ESTIMATE_PROOF | Không commit; giữ form |
| 422 | CSV_SCHEMA_INVALID, CSV_DUPLICATE_ROW, REMOTE_SOURCE_FORBIDDEN | Lỗi CSV/nguồn ảnh theo dòng |
| 429 | RATE_LIMITED | Retry-After giây; không retry dồn |
| 503 | DATABASE_BUSY, STORAGE_UNAVAILABLE, DEPENDENCY_TIMEOUT | Retry giới hạn, requestId; không báo success giả |
| 500 | INTERNAL_ERROR | Message an toàn, không SQL/stack/secrets |

Import row errors còn có REMOTE_SOURCE_TIMEOUT, REMOTE_SOURCE_TOO_LARGE, REMOTE_IMAGE_INVALID, IMPORT_ROW_CONFLICT; các lỗi này trong report, không tự đổi HTTP response đọc report thành 500. Job errors EMAIL_PROVIDER_TEMPORARY/PERMANENT, LEASE_LOST, IMAGE_PROCESSING_FAILED, NOTIFICATION_SUPPRESSED (security suppression, không phải lỗi gửi, §E.3a) lưu safe code, không raw provider body chứa PII. Theo CR-2026-11-20-02 (Owner duyệt có điều kiện 20/11/2026), `background_jobs.last_error` của CONTACT_EMAIL còn có các safe code: EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW (kết quả provider mơ hồ, không retry), PROVIDER_REJECTED_400, PROVIDER_REJECTED_401, PROVIDER_REJECTED_403, PROVIDER_REJECTED_404, PROVIDER_REJECTED_422 (từ chối tường minh, retry được), NOTIFICATION_NOT_STARTED (chưa từng gọi provider, retry được) và LEAD_DELETED_SUPPRESSED (lead đã xóa/hết hạn, không retry); chỉ module provenance duy nhất (HIGH-3) được ghi; không phải HTTP response code.

Mỗi operation có default Problem response trong OpenAPI; bảng này quy định status cụ thể. fieldErrors.path dùng JSON Pointer, CSV có thêm row/column trong ImportRow errors. Không dịch code theo ngôn ngữ; UI message tiếng Việt.

### C.4 Khái toán *(DEFERRED POST-MVP — `OD-01 = C`)*

> Theo `OD-01 = C`, 7 operations khái toán đã loại khỏi `openapi.json v2.1.0`; chỉ giữ `estimator_settings` và `lead_estimates` trong `schema.sqlite.sql v2.1.0` làm bảng dự phòng cho giai đoạn sau.

Không có công thức production được duyệt. Config chung gồm formulaKey, parameters, disclaimer, inclusions/exclusions và schemaVersion; registry runtime cung cấp schema cho parameters và inputs của từng formula. Admin form sinh từ schema/metadata allowlist, không thực thi code do Admin nhập. Formula-specific schema là artifact versioned dùng chung mọi sandbox sau khi nghiệp vụ được duyệt.

Registry production ban đầu có thể rỗng; công tắc OFF, inputSchema=null. Để kiểm chứng atomic save/approval/snapshot trong sandbox, được dùng formula fixture **synthetic_test_only** trên dữ liệu tổng hợp, rõ nhãn NOT KGX PRICING và bị loại khỏi production build/config. Không coi fixture formula là quy tắc tài chính đã duyệt.

Parameters cho phép JSON lồng nhau để cấu hình danh sách lựa chọn/hệ số sau này, nhưng registry schema phải giới hạn cụ thể: đề xuất payload config tối đa64KiB, độ sâu8, tối đa50 top-level keys và100 phần tử cho một danh sách; input tính toán chỉ scalar map theo OpenAPI. Formula-specific schema có thể chặt hơn, không được tự nới các trần an toàn. Không coi additionalProperties=true của config envelope là quyền bỏ validate nội dung theo registry.

Proof: HMAC-SHA256 trên canonical JSON payload UTF-8 chứa version, formulaKey, inputs, amount/breakdown, disclaimer, configuration snapshot/fingerprint, issuedAt/expiresAt và keyId; base64url, tối đa 16KiB. SHA256 config fingerprint và request fingerprint dùng canonical JSON thống nhất giữa TS/Go; TDD chọn quy tắc JCS/RFC8785 và test vectors. Không ký payload raw khác thứ tự JSON. Proof không chứa contact PII; dùng constant-time signature verify, bỏ payload trước verify nếu size vượt giới hạn.

Giá đổi/OFF không hủy proof còn hạn 24h. Sai/hết hạn →422 giữ form và cho gửi không snapshot hoặc tính lại. Key rotation giữ verifier key cũ ít nhất proof TTL; không dùng password/session key cho proof.

## D. Database Implementation

### D.1 Canonical schema và mapping

File `contracts/schema.sqlite.sql` định nghĩa toàn bộ tables/columns/types/keys/indexes, immutable estimate trigger và assertion table. Đây là SQL chuẩn **cho SQLite family** của bốn ứng viên, không tuyên bố là ANSI SQL chạy mọi database.

| Nhóm | Tables | Điểm toàn vẹn |
|---|---|---|
| Identity | admin_users, sessions | Unique normalized email/token hash, tối đa một active Admin |
| Publishing | project_categories, projects, project_media | Unique code/slug, FK, một cover/before/after, keyset indexes |
| Homepage | homepage_sections, homepage_media_refs, homepage_project_refs | Allowlist section, refs atomically cùng document |
| Media | media_assets, media_variants | Private source key, variants unique theo media/profile |
| Estimation *(DEFERRED POST-MVP — `OD-01=C`)* | estimator_settings | Bảng dự phòng (không có API trong MVP `v2.1.0`); singleton id=1 nếu kích hoạt sau MVP |
| Inquiry | leads, lead_estimates | Unique receipt/idempotency; phone không unique; snapshot trigger chống UPDATE |
| Import | import_batches, import_rows | Unique batch/row và created_project_id; chỉ row thành công có ProjectId |
| Delivery | background_jobs | Dedupe unique, due-job index, lease token |
| Technical support | schema_migrations, audit_entries, command_receipts, rate_limit_windows, transaction_assertions | Migration checksums, audit an toàn, idempotency và atomic guards |

Revision ở media/lead/import được bổ sung để thực hiện optimistic concurrency cho các aggregate đã mô tả ở DDD; không thêm business workflow. Command receipts phục vụ create-project retries; lead dùng key ngay trên bảng leads. Assertion table không phải event store.

Types: TEXT cho UUID/string/JSON, INTEGER cho bool/tiền/timestamp/revision, REAL chỉ cho diện tích. SQLite không tự giới hạn độ dài TEXT nên API/domain validator bắt buộc; CHECK/FK/unique không đủ để thay validate. JSON không lưu secrets hoặc HTML tùy ý. Public queries dùng explicit column list, không `SELECT *` rồi trả raw record.

Publication eligibility (non-empty fields/READY/alt/comparator) được bảo vệ bằng domain + atomic plan guards, không thể biểu đạt hoàn toàn qua một CHECK trên projects. Cross-table guard phải nằm trong transaction, không kiểm tra trước rồi ghi sau. Canonical migration không tự seed bảng giá hoặc mật khẩu demo.

### D.2 Migrations, seed và dialect adapters

Migrations đánh số tăng dần và checksum; khóa migration để không chạy hai runner cùng lúc. Self-hosted dùng migration transaction khi SQLite cho phép; D1 dùng công cụ migrations phù hợp, xác minh từng migration trên sandbox D1. Không chạy PRAGMA WAL/busy_timeout trên D1.

Runtime initialization A/C/D: foreign_keys=ON cho mọi connection, journal_mode=WAL trên disk thật, busy_timeout=5000, synchronous=FULL cho durability baseline. Ghi SQLite engine version và PRAGMAs trong manifest; không tắt fsync để thắng đo. D1 semantics/durability theo provider, công bố khác biệt, kiểm chứng backup/restore riêng.

Seed tối thiểu: năm category codes, năm section keys với nội dung chưa public/được chủ sản phẩm duyệt trước ra mắt, admin được provision qua secret one-time (bảng dự phòng `estimator_settings` để trống/OFF theo `OD-01=C`). Không seed demo thành nội dung KGX thật. Đối với section chưa đủ dữ liệu, public renderer ẩn phần trống theo SDD; section lưu refs thì chỉ tham chiếu ảnh READY.

Migration v1 là schema baseline thiết kế. Khi bắt đầu triển khai mới tách executable migration files từ artifact, kiểm checksum, test fresh install và upgrade. Không dùng `DROP TABLE` + seed lại như chiến lược deploy. Breaking migration phải có backup, compatibility window và rollback/restore strategy.

### D.3 Query, isolation và transaction examples

- Slug/code chuẩn hóa lowercase ASCII slug theo regex trước lưu; code trim với quy tắc case-sensitive được công bố trong template. UUIDs không dùng làm public receipt bí mật để tra cứu lead.
- Public media predicate: asset READY AND (EXISTS project_media join projects status=PUBLISHED OR EXISTS homepage_media_refs của section hiện hành). Kiểm tra predicate mỗi request, cả metadata và bytes; không bypass khi có CDN hit.
- Sửa slug: ProjectId/refs không đổi; update revision/audit/canonical/query đều dùng giá trị mới. Không tạo old_slug/redirect table. `acknowledgeUrlChange=true` bắt buộc nếu slug đổi và published_at đã từng có.
- Save-and-enable: một write operation set config, formula_key, revision=old+1, approved_revision=old+1, approved_at=now, enabled=1, audit. Check expected revision và formula schema trước commit; lỗi giữa chừng rollback.
- SubmitInquiry: generate UUID/receipt trước transaction; insert lead, optional lead_estimate và CONTACT_EMAIL job cùng dedupe key `contact-email:<leadId>`. Unique idempotency conflict phải read-back fingerprint từ primary; chỉ trả receipt cũ khi payload khớp.
- Receipt: `public_receipt_code` duy nhất, không tuần tự, không bằng và không suy ra được từ Lead UUID, tối đa 80 ký tự (`LeadReceipt.receiptCode`); không có endpoint tra cứu lead theo receipt. Định dạng cụ thể do implementation chọn trong các ràng buộc này.
- ImportRowCommit: transaction assertion batch confirmed/processing + row chưa success + lease token hiện hành; insert Project DRAFT và placements; mark row success/projectId. Không dùng `INSERT OR REPLACE` vì có thể xóa/ghi đè bài khác.

Audit cùng transaction với mutation; nguồn ảnh/network/email ở ngoài transaction. Giới hạn media placements/batch SQL theo OpenAPI và giới hạn D1: chunk SQL nhưng không tách transaction của một aggregate. Nếu request kích thước hợp lệ theo contract vượt limit D1, ứng viên B fail compatibility hoặc phải chỉnh contract chung có duyệt; không giảm riêng max của B.

## E. CSV Import Template và Technical Workflows

### E.1 CSV v2 & Bulk JSON normative rules

Header file mẫu (`docs/contracts/projects-import-v1.csv`) có **24 cột** (`template_version = 2`, bổ sung cột `services` sau `category`); giữ nguyên thứ tự cho template chuẩn. Parser chấp nhận đảo cột khi tên không trùng và đủ cột; cột thiếu/thừa/trùng là lỗi `CSV_SCHEMA_INVALID`. Mọi upload CSV hoặc Bulk API mới có `template_version != 2` (kể cả `v1`) bị từ chối với `400 UNSUPPORTED_TEMPLATE_VERSION`; dữ liệu lịch sử `schema_version = 1` trong `import_batches` (`CHECK(schema_version IN (1,2))`) vẫn giữ nguyên để đọc lại. Không có cột status; mọi bài được tạo `DRAFT`. Đối với `createBulkImport` (`serviceToken`), payload JSON chuẩn hóa lưu tại R2 private (`imports/bulk/{batchId}/source.json`) kèm `source_hash` (`SHA-256`) trước khi commit `import_batches` (`actor_type='SERVICE_TOKEN'`, `admin_id=NULL`, `service_token_id` từ Access JWT đã xác minh).

| Cột | Giá trị và mapping |
|---|---|
| template_version | `2` (dữ liệu lịch sử `1` chỉ đọc) |
| project_code, slug, title | Code/slug hợp lệ, title có thể rỗng khi nháp; trùng code/slug là lỗi |
| category | Code một trong năm loại hình, rỗng là null khi nháp |
| services | JSON array 1..3 mã `ServiceCode` (`thiet-ke-kien-truc`, `thiet-ke-noi-that`, `thi-cong`), không trùng |
| location, area_m2, completion_year, condition_label | Optional; số dùng dấu chấm thập phân, không dấu phân cách nghìn |
| summary, body_text, climate_concept, materials_text | Plain UTF-8; body/materials chuyển paragraph theo newline, không render HTML |
| cover_ref, cover_alt | `media:<UUID>` hoặc HTTPS URL; ref rỗng được cho ở nháp, không publish nếu thiếu |
| gallery_refs, gallery_alts | JSON arrays trong CSV-quoted cell; độ dài khớp, thứ tự tương ứng; rỗng nghĩa `[]` |
| before_ref, before_alt, after_ref, after_alt | Optional; nếu chỉ có một phía vẫn có thể nhập nháp nhưng báo thiếu điều kiện publish; không tạo comparator public thiếu cặp |
| seo_title, seo_description | Optional text |

Media ref kiểu URL phải encode đúng HTTPS và không chứa userinfo/credentials. Gallery tối đa 196 ảnh để tổng placements ≤200 khi có cover/before/after; parser kiểm tổng thay vì chỉ từng trường. Alt có thể để rỗng khi nhập nháp nhưng publish phải có alt phù hợp cho ảnh sử dụng.

CSV UTF-8 có/không BOM, comma delimiter, quote kép và escaped quote kép; parser phải hỗ trợ newline trong quoted cell. RowNumber là thứ tự record dữ liệu 1–500; report thêm dòng vật lý trong message khi xác định được. File rỗng/không có data row là lỗi, không confirm batch 0 dòng. Trim fields định danh, giữ nội dung body sau chuẩn hóa newline; không loại dấu tiếng Việt.

Không thực thi công thức spreadsheet. Text bắt đầu `=`, `+`, `-`, `@` vẫn là text an toàn khi hiển thị web; không tự mất ký tự đầu bài viết. Nếu sau này export CSV phải có phòng CSV injection; export chưa thuộc MVP.

### E.2 Import processing và URL ingestion

Upload CSV lưu private + Batch UPLOADED. Validate job parse/normalize theo schema, kiểm duplicates trong file/DB và media IDs; report lỗi từng field. URL chỉ kiểm policy ở preview, ghi rõ chưa download. INVALID không confirm; sửa file tạo batch mới. VALIDATED hết hạn sau 24h; confirm stale revision/expired trả409.

Confirm atomically khóa normalized input/fingerprint và chuyển CONFIRMED; schedules jobs theo từng row, sweeper bù job thiếu sau crash. Xử lý row ngoài transaction tải ảnh/resize với concurrency khởi điểm2; URL timeout tổng 20s, tối đa3 redirects và byte/pixel caps như upload. IP private/loopback/link-local/metadata bị chặn ở mỗi redirect và DNS resolution; nếu platform không chứng minh DNS pinning, dùng configured allowlist nguồn đã kiểm chứng. Không fetch URL do visitor tự cung cấp.

Row valid tạo ProjectId deterministically từ stored row outcome hoặc dùng UUID preallocated trong normalized state để retry ổn định; outcome transaction chặn tạo lần hai. Nếu mới phát sinh slug conflict, row FAILED/IMPORT_ROW_CONFLICT, không overwrite. Batch kết thúc mọi rows SUCCEEDED/FAILED thì COMPLETED với counts; FAILED dành cho lỗi batch không thể tiếp tục; partial result hiển thị counts rõ và cho retry failed rows.

Thời gian preview/import completion ghi riêng; không giữ HTTP upload mở chờ nhập 500 dòng. Polling Admin giới hạn khoảng2s khi job đang chạy; không có websocket.

### E.3 Sequence — SubmitInquiry và durable email

```mermaid
sequenceDiagram
    actor V as Visitor
    participant H as HTTP adapter
    participant C as Core use case
    participant T as AtomicOperations
    participant J as Runner
    participant P as Email provider
    V->>H: POST lead + Idempotency-Key
    H->>C: Validated request + server context
    C->>C: Contact/proof/idempotency checks
    C->>T: SubmitInquiry plan
    T->>T: Atomic lead + snapshot + notification
    T-->>C: Committed receipt
    C-->>V: 201 receipt
    J->>T: Claim due email + fencing token
    J->>P: Send minimal-PII notification
    alt Accepted
        J->>T: Complete with current token
    else Transient or timeout
        J->>T: Retry wait / terminal failure
    end
```

Thông báo chứa receipt/time và URL Admin, không chứa message/phone/email của khách. Sender/recipient config là secrets/config vận hành, không lấy từ form visitor. Request provider timeout đề xuất10s. Email idempotency key luôn gắn LeadId; provider không hỗ trợ thì ghi nhận khả năng gửi trùng sau timeout. Không đo email “đã vào inbox” bằng HTTP accepted.

### E.3a Honeypot — security suppression, không phải lỗi gửi

- Trường `website` của `LeadSubmit` được coi là đã điền khi khác rỗng sau trim. Giá trị honeypot không được lưu và không đưa vào `request_fingerprint`.
- Lead vẫn được validate, rate limit (P12) và lưu như bình thường; response vẫn `201 LeadReceipt` (FR-08: chỉ báo thành công sau khi lưu; SDD NFR-04: không chặn người thật chỉ bằng honeypot).
- Trong cùng batch SubmitInquiry (DR-I04), job `CONTACT_EMAIL` được tạo trực tiếp ở trạng thái `FAILED` với `last_error = 'NOTIFICATION_SUPPRESSED'`, `attempts = 0`, `completed_at = now`, không có lease; kèm `audit_entries` (`admin_id = NULL`, `action = 'LEAD_NOTIFICATION_SUPPRESSED'`, không PII).
- Dispatcher chỉ claim `PENDING`/`RETRY_WAIT` nên không bao giờ gọi provider cho job này. `retryNotification` trả `409 NOTIFICATION_NOT_RETRYABLE` khi `last_error = 'NOTIFICATION_SUPPRESSED'`. Lỗi gửi thật (`EMAIL_PROVIDER_TEMPORARY/PERMANENT`) giữ hành vi retry thủ công như cũ.
- Admin vẫn thấy lead trong Inbox (FR-09) với trạng thái notification `FAILED` và mã `NOTIFICATION_SUPPRESSED`; Admin liên hệ khách trực tiếp nếu là người thật. Không đổi OpenAPI.
- Negative tests bắt buộc: honeypot điền → 201, lead lưu, job FAILED/NOTIFICATION_SUPPRESSED, 0 lần gọi provider; retry → 409; dispatcher nhiều tick → vẫn 0 lần gọi; honeypot chỉ khoảng trắng → coi như rỗng; replay cùng Idempotency-Key → cùng receipt, không tạo job thứ hai; audit không chứa honeypot/PII; honeypot rỗng → luồng gửi bình thường.

### E.4 Sequence — atomic estimator update *(DEFERRED POST-MVP — `OD-01 = C`)*

```mermaid
sequenceDiagram
    actor A as Admin
    participant C as Estimation core
    participant T as Runtime transaction adapter
    participant R as Public reader
    A->>C: SaveApproveAndEnable(config, expectedRevision)
    C->>C: Validate registry/schema/business readiness
    alt Invalid
        C-->>A: 422, no changes
    else Valid
        C->>T: Assert revision + save + approve + enable + audit
        alt Conflict / DB failure
            T-->>A: Rollback / 409 or 503
        else Commit
            T-->>A: New revision, enabled true
            R->>T: Read current config from primary
            T-->>R: Old complete config or new complete config
        end
    end
```

Public reader không thấy một nửa config hoặc OFF trung gian do chia ba request. Save draft riêng vẫn OFF; UI có hai hành động có tên rõ để Admin chọn.

### E.5 Failure recovery và đồng thời

Media upload source thành công nhưng DB thất bại → orphan private, cleanup chỉ sau7 ngày và kiểm references/active jobs. Variants lưu trước READY; retry immutable key phải verify checksum trước tái sử dụng. Original không làm fallback public.

Claim/commit tasks dùng lease tokens và fencing; process cũ sau timeout không được thay result. Load jobs giới hạn để resize/hash không làm chết API. A/C/D chạy worker process riêng cùng codebase; B scheduled chunks dùng durable state, không coi isolate memory là queue.

Optimistic revisions trên Admin tránh last-write-wins giữa hai tabs; conflict giữ form, không tự overwrite. Không tự retry unsafe command khi không có idempotency hoặc revision plan. Public form mất mạng sau commit có thể retry cùng key và nhận receipt cũ.

### E.6 Update, unpublish và quyền truy cập media

1. UpdateProject kiểm expectedRevision và media READY trong fixed atomic plan, cập nhật nội dung/placements và revision. Thay ảnh chỉ detach reference cũ của placement đó; không xóa R2 ngay và không xóa ảnh còn được bài khác, homepage hoặc draft sử dụng.
2. UnpublishWithHomepageUpdates kiểm revisions, chuyển PUBLISHED→DRAFT và reconcile các homepage refs bắt buộc trong cùng transaction. Public list/detail/HTML/sitemap chỉ đọc trạng thái PUBLISHED hiện hành; ảnh chỉ được phục vụ public khi còn ít nhất một reference public hợp lệ. Ảnh còn dùng ở bài PUBLISHED khác vẫn được public phục vụ.
3. Draft và unpublished project vẫn sở hữu refs phục vụ chỉnh sửa; chúng **không phải orphan chỉ vì không còn public**. MVP không có hard-delete Project endpoint; “xóa bài” trong UI phải tuân theo phạm vi unpublish hiện tại, không âm thầm mở rộng thành cascade-delete.
4. Mỗi request media đi qua gateway kiểm public reference/quyền Admin rồi mới đọc R2 private; không trả original/source key hoặc tạo public bucket URL. Content HTML/API/media và response 404/401/403 đều `Cache-Control: no-store`; không lưu response này trong Cache API/KV/CDN public, không thêm service-worker cache. Assets fingerprint CSS/JS/fonts mới được immutable cache.
5. Unpublish có hiệu lực với lần đọc mới sau commit; request đã đọc quyền trước commit có thể hoàn tất và bytes đã tải/screenshot không thể thu hồi. Nếu từng triển khai caching sai chính sách, cần purge và xác minh như remediation riêng; baseline không dựa vào TTL ngắn/purge eventual để bảo vệ draft.

### E.7 Scheduled Orphan & Retention GC — bounded, resumable và race-safe

Scheduled entrypoint thực hiện từng chunk có budget CPU/rows/objects/time và checkpoint bền vững; ưu tiên deadline xóa lead và recovery trước công việc media tùy chọn. Không quét toàn bucket/DB mỗi tick hoặc giữ danh sách trong isolate làm nguồn sự thật. Mỗi lần tick: reclaim expired leases → retention deletion due → mark orphan candidates → sweep due candidates; xử lý hết budget thì persist cursor/next-run và thoát. Cadence/chunk size đo trên gói Free, không mặc định Cron vượt CPU10ms.

**Media mark/quarantine/sweep:**

- Candidate được nhận diện từ operation journal/object manifest và metadata: upload object thành công nhưng metadata commit thất bại; variants sinh dở không còn task hợp lệ; hoặc asset không còn bất kỳ reference draft/public/homepage/import đang sống nào. Đếm cả active jobs/leases và backup restore-set pins; không coi “không published” là điều kiện đủ.
- Khi đủ điều kiện, atomic D1 plan tạo durable GC candidate/tombstone với generation/fencing token, `eligible_after` sau ít nhất7ngày không còn reference. Bất kỳ attach/reference mới nào phải kiểm cùng exclusion marker trong atomic plan; candidate đã chuyển DELETING không được attach hoặc tái dùng key. Không chỉ SELECT refs rồi DELETE R2 ở lần await sau vì có race.
- Trước sweep, claim token hiện hành, kiểm lại absence của refs, active jobs, restore pins và grace. Nếu chưa DELETING, reference mới hợp lệ phải hủy candidate/reset grace trước attach trong cùng plan. Khi DELETING đã được chốt, mutation attach phải conflict và yêu cầu asset/key mới; không “resurrect” key đã bị xóa ngoài DB.
- Xóa variants/source bằng immutable key thuộc candidate hiện hành; DELETE timeout là unknown, dùng HEAD/GET phù hợp để reconcile rồi retry idempotent, không xóa key khác để bù. Giữ tombstone khi object deletion chưa xác nhận hoặc runner crash. R2 và D1 không có distributed transaction.
- Sau khi xác nhận mọi object của candidate đã absent, conditional finalize bằng token hiện hành, xóa metadata variants/asset theo FK và xóa/terminal hóa candidate. Không cascade-delete references còn sống. Nếu phát hiện inconsistency, dừng candidate, alert và giữ private thay vì xóa mù. Backup pins có thể khiến object tồn tại lâu hơn grace7ngày; budget phải tính phần này.

**Lead retention:** mốc12tháng tính từ receivedAt. Khi tới hạn hoặc có yêu cầu xóa đã xác minh, ẩn/tombstone ngay khỏi UI và luồng notification, thu hồi pending payload PII; hard-delete live D1 trong tối đa7ngày. GC xử lý lead, snapshots/proofs chứa PII, job payload và các refs liên quan theo atomic plans/FK phù hợp. Metadata đối soát job/audit/UNKNOWN có thể giữ tối thiểu30ngày nhưng không giữ nguyên phone/email/message trái yêu cầu xóa. Provider outcome unknown cần tối thiểu hóa định danh, không được dùng recovery để gửi email cho lead đã yêu cầu xóa. Backup rolling14ngày vẫn áp deletion ledger trước khi phục vụ restore; hard-delete ở ngày7 có thể khiến bản backup cũ còn PII gần ngày21 từ request, không hứa sạch mọi snapshot sau14ngày từ request.

**Persistence gate:** canonical schema v2 hiện chưa có GC candidate/tombstone, operation journal/checkpoint, restore-set pins hoặc deletion-ledger đầy đủ và chưa có job type GC. Chúng là yêu cầu thiết kế target; trước implementation phải review migration/atomic plans/indexes, mapping trạng thái và retention metadata, rồi kiểm crash/retry/race/FK trên D1 thật. Không tự thêm enum vào schema hoặc tuyên bố GC đã chạy ở sandbox.

### E.8 Reclaim expired leases và unknown external outcome

Canonical job state là `PENDING/RUNNING/RETRY_WAIT/SUCCEEDED/FAILED`, cột thời hạn là `lease_until`; không có `IN_PROGRESS`, `lease_expires_at` hoặc enum `UNKNOWN`. Source lab đã có conditional claim RUNNING hết lease và attempt budget; phần dưới làm rõ runner production, không coi đó là toàn bộ provider recovery đã implement.

1. Scheduled tick đọc due/expired jobs theo index trong chunk. Conditional update/assertion kiểm `state='RUNNING' AND lease_until<=now`, token/attempt budget hiện hành; gán token mới khi owner mới claim. Complete/renew/fail của owner cũ chỉ được ghi khi token trùng và lease còn hạn.
2. Với task không có external side effect hoặc side effect idempotent đã xác định (immutable object key), reconcile state/output và resume ở checkpoint; increment attempts theo policy. Hết attempts chuyển FAILED có safe reason, không để RUNNING vĩnh viễn.
3. Với CONTACT_EMAIL, trước external call phải persist intent gồm firstAttemptAt, provider dedupe key, payload/template hash và outcome marker trước khi gửi. Crash sau intent nhưng chưa kịp persist result phải coi **UNKNOWN về mặt nghiệp vụ**, ngay cả khi chưa có provider_reference. Claim lại lease không đồng nghĩa có quyền gửi email mới.
4. Trong cửa sổ auto-retry đến23h từ first attempt, dùng cùng provider/key/payload để lấy replay hoặc reference; không thể suy “chưa gửi” chỉ vì timeout. Ngoài cửa sổ, hoặc thiếu dữ liệu reconcile, dừng auto-send và đưa FAILED/manual-review với reason phù hợp; không reset firstAttemptAt hoặc tạo key mới để kéo dài dedupe. Manual retry cũng phải đánh giá nguy cơ gửi trùng.
5. Persist intent/checkpoint/outcome cần schema payload có version và atomic fencing; hiện schema chỉ có payload_document/last_error/provider_reference, chưa chứng minh typed recovery payload đầy đủ. Migration/schema validation và provider crash-window conformance là release gate. Cảnh báo oldest RUNNING, expired leases, UNKNOWN age, attempts exhausted và backlog; heartbeat không bảo đảm Worker không bị kill.

### E.9 Public read path và phân tách guards

**Read:** Visitor → HTTPS/public HTTP adapter → bounded query validation/abuse policy → Publishing query → prepared indexed D1 primary query → projection chỉ PUBLISHED → no-store response. List dùng signed cursor bound sort/filter/version, default20/max100; detail dùng index slug/status hiện hành. Không gọi image transform hoặc gửi email trên read path. Detail, list, preview và media có acceptance/security riêng (khái toán đã hoãn khỏi MVP theo `OD-01=C`); không suy p95<=200ms chỉ từ sơ đồ.

**Admin:** SoloAdmin → Cloudflare Access (IdP + MFA) → Admin guard (verified issuer/audience/subject, session app, CSRF/Origin khi mutation) → use case. **Public write:** Visitor → public edge policy → Public guard (bounded body/schema, Origin/pre-auth anti-spam context, atomic rate-limit policy) → SubmitInquiry → atomic Lead+snapshot+job → receipt. Public visitor không cần Access JWT; Admin identity không bảo vệ form khỏi abuse. Rate-limit không chỉ là map theo isolate; phải có budget/consistency và proxy-IP policy được kiểm trên deployment.

Turnstile có thể là defense-in-depth được chọn sau này; nếu bật phải server-verify token và hostname/action theo contract, có timeout/replay handling. Nó không thay rate limit/validation/Origin và chưa là dependency mặc định đã duyệt; lượt này không thêm Turnstile, KV, Cache API hoặc Durable Objects vào MVP. No-store là quyết định hiện hành: chỉ request-scoped dedupe/batch query, indexed projection và limit/pagination để tiết kiệm rows mà không che quyền bằng stale cache. Muốn cache public content sau này cần ADR riêng với invalidation/race/privacy semantics và benchmark workload riêng, không đổi baseline để vượt SLO.

**Bảo vệ `/media/*` (ADR 2026-11-16):** media không thuộc bucket per-IP P12 (§E.11). Lý do: mọi request media đều chạy Worker (no-store + kiểm quyền mỗi request) nên bộ đếm trong Worker không bảo vệ được quota request của Worker, và đếm D1 cho media vượt budget D1 (§H.5a). Lớp bảo vệ:
- **M1 (mặc định):** một WAF Rate Limiting Rule (gói Free: 1 rule/zone, đếm theo IP, chu kỳ 10 giây) cho `/media/*`, chặn tại edge trước khi gọi Worker. **Điều kiện tiên quyết: production có Custom Domain trên Cloudflare (zone).** Ngưỡng cụ thể được đặt sau khi đo (C-05).
- **M2 (tự động áp dụng nếu tới mốc release chưa có Custom Domain):** Workers Rate Limiting binding (chu kỳ 10 hoặc 60 giây, đếm xấp xỉ theo data center) cho `/media/*`, 0 D1 writes. M2 không bảo vệ quota request của Worker; rủi ro này phải được ghi trong Go/No-Go.
- Cả hai kèm cảnh báo 70% envelope (§H.5a). Không cache media ở edge và không dùng URL ký ngắn hạn.

### E.10 Image processing resource boundaries và client preflight

Images binding gọi dịch vụ managed; không mặc định decode/resize/encode của dịch vụ đó chạy toàn bộ trên Worker CPU. Phân biệt Worker CPU (JWT/JWKS verify, orchestration, stream handling, validation), image-service duration và wall time. Worker Free HTTP và Cron đều phải xác minh CPU10ms trên account/runtime thực; offload không bảo đảm orchestration nằm trong budget. Bounded memory128MB là gate riêng, không suy an toàn từ file5MB.

Admin browser thực hiện preflight byte/type/dimension, có thể offer nén/resize trước upload để giảm network. Đây là UX tối ưu tùy chọn, không security boundary hoặc thay original một cách âm thầm; server kiểm lại bytes thực tối đa20.000.000,40MP, JPEG/PNG/WebP tĩnh, decode validity và metadata policy. Không tin filename/MIME/Content-Length hoặc kích thước client khai. Stream nguồn private tới binding/R2, không buffer cùng lúc original và bốn outputs; bounded chunk/concurrency, persisted progress sau từng output, chỉ READY khi đủ bốn WebP profiles480/960/1600/2400 và checksum/metadata đạt. Không tự thêm AVIF/thumbnail tùy ý hoặc giảm profiles đã chốt.

Nếu vượt CPU/memory hoặc thiếu khả năng kiểm tra an toàn, fail capability gate và giữ media non-READY; không tự hạ security check, tăng paid plan hoặc public original. Trước GO phải đo boundary uploads, malformed/decompression-heavy inputs, concurrent JWT/read/image jobs, orphan sweep và expired-lease recovery trong quota envelope, với metrics Worker CPU/max memory nếu có, service duration và billed transforms tách biệt. Không ghi PASS từ browser preflight hoặc local emulator.

### E.11 Addendum — P01–P12 approved và entrypoint integration

Owner đã duyệt các đề xuất P01–P12 ngày15/11/2026 theo [ADR](decisions/2026-11-15-readiness-p01-p12-approved.md). [Readiness spec v1.0](../reports/KGX-RELEASE-TEST-READINESS-SPEC.md) giữ nguyên như artifact trước phê duyệt; ADR này đóng approval gate, không biến execution còn thiếu thành PASS. Giá trị hiện hành: [approved design profile](../sandbox-lab/readiness/profile.mjs), `productionEnabled:false`.

| Khối | Thiết kế được duyệt / trạng thái implementation |
|---|---|
| P01–P03 | Opaque Lead UUID, ledger JSON allowlist/max1KiB; authoritative ledger/checkpoint ngoài vòng rollback D1; minimum30d và giữ đến khi mọi restore-set liên quan hết hạn/xóa xác nhận. Recovery storage = R2 bucket riêng tách media (P02); trust anchor = digest checkpoint gửi tới hộp thư Owner ngoài credentials app (§H.4). Không dùng KV (§E.9). Cần binding và drill thực trước GO |
| P04 | Email planning70/day và2.100/month; first-dispatch15min/backlog70, quota freshness60s. New admission fail-closed khi thiếu capacity; idempotent replay không tính quota lại; committed leads không bị discard |
| P05–P07 | File20.000.000B, envelope20.065.536B; part headers16KiB, filename255UTF8B, boundary70ASCIIchars, một file;40MP và maxaxis16.384px;4WebP variants<=8MB mỗi profile, pessimistic52MB live reservation cộng mandatory backup overhead. Gallery196/total placements200 giữ nguyên |
| P08–P09 | Maintenance tick1min, page10, tối đa1external unit; upload60s/idle10s/image30s/R2attempt15s, retry-after60s. Phải đo phù hợp Free CPU10ms, không suy đạt từ constants. Tác vụ nền tách thành các Cron Trigger độc lập (mỗi invocation có ngân sách CPU riêng): T1 Dispatcher (giữ tick 1 phút của P08), T2 xử lý ops-inbox của CLI xóa lead (§E.12), T3 retention/GC/reclaim lease, T4 backup + checkpoint + gửi digest anchor (§H.4). Các trigger T2–T4 có lịch lệch phút nhau, không trùng nhau. Gói Free giới hạn 5 Cron Trigger **mỗi account** (dùng chung với các Worker khác trong account) — phải xác minh số trigger còn trống (C-09). Biểu thức cron cụ thể đặt trong Implementation Plan đã duyệt |
| P10–P12 | Approved safe codes và error envelope; JWKS TTL5min/2refresh mỗi phút/deadline2s/max64KiB/max8keys/skew30s. Lead3/10min và10/day/trusted-IP bucket, public read60/min và10/10s burst, áp cho route nội dung (`/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug`, `/api/v1/public/*`, `/sitemap.xml`), không áp cho `/media/*` và static assets (bảo vệ media theo §E.9); vẫn cần trusted-IP/distributed-limiter integration proof và đo D1 rows theo §H.5a. Phương án dự phòng đã được duyệt có điều kiện: gộp hai cửa sổ vào một dòng/IP/phút (sửa `rate_limit_windows`), chỉ kích hoạt khi đo thực tế vượt ngưỡng cảnh báo D1 writes |

Readiness core đã nối vào `worker.mjs` và `server.mjs` (Node/Bun) qua `READINESS_ENABLED='true'`. Mặc định off giữ đường cũ. Khi on, public lead chọn outbox/admission mới; thiếu M-next-readiness-001, M-next-readiness-002-approved-profile hoặc account quota snapshot thì503 và không commit. M002 bổ sung ledger byte/opaque-ID bounds mà không sửa M001 hoặc destructive cleanup. Mỗi migration phải apply atomic, validate dữ liệu cũ trước cutover. Lab read/tombstone/attach/unpublish routes có key/Origin guards; không mở generic SQL/RPC hoặc ledger-attestation/send endpoint. Các lệnh job legacy bị409 khi readiness on để không bypass intent; off không đổi behavior.

**Trạng thái migration readiness (ADR 2026-11-16):** `M-next-readiness-001`, `-002-approved-profile`, `-003-full-readiness` trong `sandbox-lab/readiness/migrations/` đang ở trạng thái **PROPOSED**, chưa phải contract production. Chỉ trở thành contract sau review độc lập (reviewer/model khác theo `AGENTS.md`) với checklist: (1) không trùng/xung đột `schema.sqlite.sql` `v2.1.0` (và `M-2.0.0-to-2.1.0-business-mvp.sql`); (2) FK/CHECK/enum khớp TDD (trạng thái job, `job_type`); (3) chỉ mục khớp predicate và chi phí rows written do chỉ mục; (4) tương thích D1 (không PRAGMA tắt FK, batch, apply atomic); (5) chạy lại an toàn, nâng cấp từ DB rỗng và có dữ liệu, cửa sổ tương thích/rollback, không phá hủy; (6) trigger append-only, ledger ≤1KiB không PII, khớp P01–P12; (7) biên bản review được Owner duyệt, sau đó sao vào `docs/contracts/migrations/` kèm manifest SHA-256. Trước đó mọi thiết kế dựa vào bảng readiness (deletion, GC, recovery) là PROPOSED.

Đây chưa phải production authentication. Production Admin vẫn phải Access+IdP MFA→verified JWT/session/CSRF; lab key không được thay thế identity. Scheduled entrypoint được nối nhưng fail-closed trước claim nếu thiếu verified adapters/independent trust anchor và bounded orchestrator. Worker Images pipeline/real R2/Resend chưa được chứng nhận; Node/Bun Sharp local không thay capability gate.

Migration/service/guards local có receipt riêng; không migration database thật. Existing populated media/import còn cần backfill/compatibility và work-pin adoption. Current source không được đánh full conformance `39` operations (`v2.1.0`; lịch sử `v2.0.0` là `45` operations) chỉ từ lab routes. [Integration report](../reports/KGX-READINESS-INTEGRATION-FINAL.md) và [post-integration scenarios](../reports/KGX-POST-INTEGRATION-SCENARIOS.md) ghi execution và gaps. `TDD v2.4` (kế thừa `v2.3 FINAL`) là baseline thiết kế hiện hành; **production NO-GO** tiếp tục giữ.

### E.12 Xóa Lead qua CLI nội bộ ký số (ADR 2026-11-16)

- **Phạm vi:** chỉ khởi tạo yêu cầu xóa đã xác minh. Giữ đúng 39 operations OpenAPI (`v2.1.0`, Path 1 không thêm HTTP DELETE); không thêm HTTP endpoint. CLI không ghi D1, không ghi R2 recovery, không hard-delete.
- **Danh tính operator:** cặp khóa Ed25519 do Owner tạo; khóa riêng chỉ trên thiết bị Owner (có passphrase hoặc khóa phần cứng). Public key và `admin_users.id` tương ứng là cấu hình của Worker. Mọi yêu cầu phải có chữ ký hợp lệ; tham số dòng lệnh không phải bằng chứng danh tính. Đổi/thu hồi khóa = cập nhật cấu hình Worker và ghi audit.
- **Kênh:** một R2 bucket ops-inbox riêng (không chứa media/recovery). Token R2 của CLI chỉ có quyền Object Read & Write trên bucket này, có thời hạn. Lifecycle xóa object sau 7 ngày, trừ object của yêu cầu chưa `LEDGERED`. Không dùng D1 API token vì token D1 chỉ cấp được ở mức account.
- **Tra cứu:** chỉ bằng `receiptCode`. Khách không có receipt → Owner tìm lead trong Admin Inbox (Access + MFA) để lấy receipt. CLI không gửi SĐT/email.
- **Bước plan:** CLI ghi yêu cầu đã ký `{type: plan, receiptCode, nonce, issuedAt, expiresAt ≤ 15 phút, verificationMethod}`. Cron T2 xác minh chữ ký/hạn/nonce, tra lead, ghi phản hồi chỉ chứa dữ liệu đã che (chữ cái đầu tên, 3 số cuối SĐT, ngày gửi) và mã xác nhận ngẫu nhiên.
- **Xác minh chủ dữ liệu:** bước runbook ngoài hệ thống; Owner đối chiếu thông tin khách cung cấp với bản đã che. Hệ thống chỉ lưu mã phương thức xác minh, không lưu PII.
- **Bước apply:** CLI ghi yêu cầu đã ký `{type: apply, planId, confirmCode, nonce, ...}`. T2 thực hiện một D1 batch có `transaction_assertions`: plan còn hạn và chưa dùng, mã xác nhận đúng, lead tồn tại; tạo deletion request (unique theo lead, idempotent), suppression/tombstone, xóa PII khỏi payload job đang chờ, audit `LEAD_DELETION_REQUESTED` (`admin_id` = admin gắn với public key đã xác minh, `request_id` = id yêu cầu); ghi nhận nonce đã dùng để chống replay.
- **Ledger và hard-delete:** do orchestrator theo luồng authoritative write P02 và §E.7 (hard-delete ≤7 ngày). Object yêu cầu trong inbox chỉ bị xóa sau `LEDGERED`, để có thể xử lý lại nếu restore xảy ra trước khi ledger hoàn tất. Trước khi R2 khả dụng, cơ chế này không chạy; production không mở khi ledger chưa ghi được.
- **Trạng thái:** CLI `status` trả `TOMBSTONED / LEDGER_PENDING / LEDGERED / HARD_DELETED`, không PII.
- **Phụ thuộc:** R2 (release dependency) và bảng deletion của migration readiness (PROPOSED, §E.11).
- **Kiểm thử bắt buộc:** chữ ký sai/khóa khác → từ chối, D1 không đổi; yêu cầu hết hạn; replay nonce; mã xác nhận sai; apply hai lần → idempotent; receipt không tồn tại; lỗi D1 giữa batch → rollback toàn bộ; restore trước LEDGERED → xử lý lại từ inbox; canary PII không xuất hiện ở inbox/phản hồi/log/stdout; token CLI không truy cập được bucket khác; CPU xác minh Ed25519 trong T2 ≤10ms (C-06).

## F. Testing Strategy và Conformance Gates

### F.1 Các tầng kiểm chứng

| Tầng | Nội dung | Expected result |
|---|---|---|
| Contract validation | OpenAPI parse/refs, JSON Schema request/response, CSV fixtures, SQL constraints | Cùng acceptance/rejection trên A/B/C/D |
| Domain unit | DDD DR-* và DV-01–22, không network | Đúng invariants, transition và error codes |
| Adapter integration | Transactions, D1 batches, leases, storage, hashing, canonical JSON | Không partial commit/race overwrite; vectors nhất quán |
| API integration | Auth, CSRF, public filters, idempotency, error envelopes/cursors | Đúng status/schema; không lộ draft/PII |
| E2E | Public → form → Inbox; Admin create/import/publish (khái toán DEFERRED `OD-01=C`) | User flows thật, mobile/keyboard/visual đúng |
| Failure injection | DB error giữa mutations, process kill, provider timeout, expired lease | Lead/row/config không hỏng; recovery quan sát được |
| Performance/ops | Các kịch bản G và restore drill | Số liệu có raw artifacts, không chỉ screenshot |

Không đặt phần trăm coverage chung làm điều kiện duy nhất. Bắt buộc mọi invariant quan trọng có positive/negative/race case; contract/request validation không được tắt trong timed workloads.

### F.2 Fixture suite dùng chung

- Giữ nguyên DV-01–22 trong DDD, bổ sung test concurrent save-and-enable, stale job token, CHECK assertion rollback và lost network after lead commit.
- JSON golden cases gồm Unicode tiếng Việt, empty/null, số VND lớn trong safe range, 0/âm/NaN bị chặn, timestamp, canonical JSON/key order, slug/phone normalization và cursor filter mismatch.
- CSV cases: 500 hợp lệ, 501 bị chặn, BOM, quoted newline/comma/quote, duplicate headers/slug/code, invalid MediaId, malformed JSON array, mismatched gallery arrays, stale preview, partial runtime failures và crash/retry.
- Ảnh gồm portrait EXIF rotation, PNG alpha, WebP source, ảnh nhỏ, large valid, >20.000.000 bytes, >40MP, ảnh giả MIME, corrupted/truncated, animated và source có GPS metadata. Public variants không còn GPS; READY đúng bốn profiles.
- Synthetic estimator fixture *(DEFERRED POST-MVP — `OD-01=C`)* chỉ thuộc phạm vi tham khảo sau MVP; không yêu cầu trong MVP.

### F.3 Hard gates trước chấm điểm

Một ứng viên FAIL nếu không vượt bất kỳ gate nào sau đây; không lấy điểm tốc độ/chi phí bù cho lỗi:

1. Toàn bộ conformance/domain cases bắt buộc pass, đặc biệt draft/Media privacy, server-side auth/CSRF, config approval và snapshot bất biến.
2. Lead+notification và row+Project commit atomic; không mất lead, không tạo trùng khi retry/race/restart.
3. Durable job claim/fencing đúng; rollback toàn mutation khi assertion/conflict xảy ra.
4. Image pipeline đạt format/dimensions/privacy/metadata/alpha/visual acceptance; không bỏ resize để làm nhanh.
5. Backup restore DB+Media trên môi trường sạch: RPO≤24h, RTO≤4h và references/checksums đối chiếu đúng.
6. Public HTML có dữ liệu, direct project links hoạt động, lần đọc sau publish/unpublish/slug change phản ánh baseline.
7. Giới hạn bảo mật JWT/JWKS/session (P11) không bị nới để vượt limits; không public secrets/PII; limits không bị tắt trong deployment thật. (Hash policy là lịch sử trước TD-02.)

Trường hợp chưa đo/chưa có quyền provider → NOT_TESTED, chưa đủ điều kiện xếp hạng production. Không ghi pass dựa trên emulator khi chưa kiểm D1/Images thật.

## G. Benchmark Protocol và Bảng chấm điểm thực nghiệm

### G.1 Chuẩn hóa môi trường và dataset

Đã có [local comparison](../KGX-FULL-TECHSTACK-REPORT.md) và [remote validation](../reports/KGX-PERFORMANCE-VALIDATION.md); không coi chúng đã chạy đủ protocol BM-01–11. Dataset chuẩn dự kiến theo SDD: 200 bài, 2.000 ảnh được phép sử dụng với phân bố byte/pixel công bố, một CSV500 dòng dùng Media IDs có sẵn và một biến thể URL ingestion riêng. Giữ cùng seed/order/fixture hash, cùng số public/draft và refs, cùng HTML/CSS/JS bytes. Không dùng ảnh/lead production.

A/C/D chạy tuần tự trên cùng máy Linux/container budget khởi điểm2vCPU/2GiB, cùng storage class/region và network; image worker concurrency2, hash concurrency1. Không chạy các ứng viên cạnh nhau tranh CPU. B là managed edge, không giả vờ có cùng CPU budget; ghi plan/quota/region/CPU limits và đo theo tổng hệ thống. Báo hai lớp kết quả: controlled runtime A/C/D và deployment experience A/B/C/D.

HTTP load generator từ cùng vị trí gần thị trường phục vụ, ví dụ Singapore, và một vị trí thứ hai cố định để đánh giá khoảng cách. Không so local localhost với edge qua internet rồi gọi đó là runtime score. Self-host staging và Workers staging đều dùng HTTPS/domain tương đương, cùng cache policy, cùng nguồn ảnh/email. Ghi DNS/TLS/network trước mỗi lượt.

Mỗi workload warm-up2 phút, đo ít nhất3 lượt, đảo thứ tự ứng viên, reset DB/workload khi cần. Ghi median và range/95% CI khi đủ mẫu, không chỉ lấy lần nhanh nhất. Cold start/deploy first request đo riêng tối thiểu10 lần; không gộp vào warm p95. Cache warm/cold có nhãn rõ, không giả vờ purge CDN đã thành công nếu không kiểm chứng.

### G.2 Kịch bản chuẩn

**TD-04 đã duyệt:** BM-01 API read p95≤500ms và BM-05 lead p95≤1s là product acceptance theo đúng workload bên dưới. Remote technical gates indexed GET p95≤200ms và create/update p95≤350ms vẫn là release gates riêng, không bị hạ thành stretch targets; success≥99,9% từng trial hợp lệ, không unexplained5xx/quota errors/auth regression, headroom≥30%. Remote hiện FAIL technical latency; BM-01/BM-05 chưa chạy đúng protocol nên NOT_TESTED, không suy PASS/FAIL chỉ từ một operation/mix khác. Chốt location/dataset/cache/auth/pacing trước đo, ít nhất3 lượt hợp lệ; giữ timeout trong failure denominator và lưu aborted/NOT_RUN. CPU/wall/SQL và client latency là metric riêng. Không nới ngưỡng sau khi thấy kết quả. [Go/No-Go](../reports/KGX-GO-NOGO.md) giữ NO-GO.

| ID | Workload | Đo và đối chiếu | Điều kiện/expected result |
|---|---|---|---|
| BM-01 | 20 concurrent users, 10 phút, home + project detail + filter theo tỷ lệ cố định | API/HTML p50/p95/p99, throughput, lỗi, DB time, bytes | API read p95≤500ms; tỷ lệ lỗi ngoài failure injection≤0.1%; mọi response đúng contract |
| BM-02 | Browser mobile profile cố định, ≥5 lượt/trang/ứng viên | LCP/CLS, transferred bytes, JS/ảnh, interaction lab trace | LCP≤2.5s, CLS≤0.1; lab latency tách khỏi field INP |
| BM-03 | Upload/resize100 ảnh, tuần tự và concurrency2 | Upload accepted latency, time-to-READY p50/p95, RSS/CPU nếu có, output bytes/quality | Bốn profiles, no-upscale/alpha/EXIF đúng; đối chiếu visual trước chấm tốc độ |
| BM-04 | CSV500 dòng dùng Media sẵn; CSV500 với URL ingestion là lượt riêng | Preview time, commit completion, row counts/errors, DB writes | 500 DRAFT, không overwrite; row500/501 boundary đúng; retry không trùng |
| BM-05 | 5 lead submits/giây trong60s, thêm10% retries cùng key | API latency, unique keys vs leads/jobs, job age/provider accepts | Lead p95≤1s; unique counts đúng; email ngoài request path |
| BM-06 | 20 users đọc + import500 + resize100 + contact traffic | Suy giảm p95, memory/CPU, lock waits, queue age | Không lỗi invariants/OOM; baseline latency và mixed degradation ghi riêng |
| BM-07 | Email429/5xx/timeout, kill runner trước/sau send, pause lease | Lost/duplicate leads, notification attempts, stale token writes | Không mất lead; stale completion bị chặn; duplicate provider sends công bố |
| BM-08 | Kill process giữa lead tx/row tx/config tx, 2 Admin tabs đổi cùng revision | DB diffs, receipt counts, partial state | All-or-nothing và conflict đúng trên cả runtime thật |
| BM-09 | Backup DB+Media rồi phục hồi môi trường sạch | Backup size/duration, restore duration, refs/checksums/lead count | RPO/RTO gates; không gửi lại hàng loạt email sau restore |
| BM-10 | Solo Admin fresh deploy, update, rotate secret, tìm email job lỗi, rollback và restore | Thời gian, số bước thủ công, failures, tài liệu cần đọc | Cùng người làm, cùng rubric, không bỏ qua bước DB/Media/provider |
| BM-11 | Luồng xác thực Admin theo TD-02: verify Access JWT (JWKS cold/warm), tra session, kiểm CSRF; tuần tự và concurrency2 (định nghĩa hashing cũ là lịch sử, xem history/TDD-v2.2-FINAL.md) | p50/p95, CPU/invocation, số lần fetch JWKS, public-read degradation | Đạt giới hạn P11; CPU trong giới hạn §H.5 |

Để BM-05 không bị rate limiter chặn sai mục tiêu, workload phát từ pool IP/identities kiểm soát, mỗi IP dưới limit; hoặc test-mode bucket namespace riêng chỉ trong sandbox có marker. Đo thêm negative rate-limit case bắt buộc, không tắt kiểm tra trong production build. Email dùng stub có latency/fault schedule giống nhau ở load test, cộng smoke test real provider riêng để tính network/cost/quota.

Ảnh WebP quality=80 giữa encoder không bảo đảm chất lượng bằng nhau. Chấm visual với cùng ảnh, cùng kích thước hiển thị, người duyệt không biết stack; so artifacts, không dùng byte-saving làm bằng chứng duy nhất. Managed Images không cung cấp RSS/CPU thì ghi N/A, dùng limits/billed operations/end-to-end latency, không ghi0 để được điểm tốt.

### G.3 Run manifest và dữ liệu bắt buộc

Mỗi run ghi runId, UTC start/end, commit, contract/schema/fixture hashes, exact runtime/library/container image digest, SQLite version/PRAGMAs hoặc Worker compatibility date/plan/bindings, region/host hardware, storage mode, runner limits, hash profile, cache state, generator version, workload parameters và provider mode.

Raw outputs: request latency samples/histograms, error-code counts, expected/actual record counts, image manifests/checksums, job traces không PII, restore checklist, command/ops timings và bảng giá provider ngày đo. Lưu kèm lời giải thích outlier/runs bị hủy. Không xóa run chậm chỉ vì không đẹp kết quả; rerun phải ghi lý do.

### G.4 Tổng chi phí

Tính cùng ba mức 1.000/10.000/50.000 page views/tháng; công bố ảnh/request per page, mean variant bytes, cache hit, tổng originals/variants, số upload mới, lead/email/retries và backup retention. Public media no-store ở client nghĩa phải tính cả gateway auth reads và object requests; không giả định browser/CDN public hit bỏ qua gateway.

Monthly cash cost = host/runtime + DB reads/writes/storage + object storage/operations/egress + image transforms + email + backups + monitoring/domain allocation cần thiết. R2 không tính egress trực tiếp theo tài liệu hiện hành nhưng storage/operations và Images tính riêng [S12–S13]. Dùng giá thực tế tại ngày đo và báo free tier/promotion tách khỏi steady-state cost.

Thời gian quản trị tính riêng giờ/tháng và số can thiệp; không tự đặt giá giờ của người dùng. Có thể báo quy đổi ở nhiều giả định giá giờ, nhưng không cộng trùng vào điểm cash-cost và ops mà không ghi rõ.

### G.5 Rubric và công thức điểm

Giữ trọng số người dùng đã duyệt: **Vận hành/Bảo trì35% + Tin cậy/Restore25% + Chi phí20% + Hiệu năng20%**. Mỗi nhóm0–100; tổng là tổng điểm nhóm nhân trọng số. FAIL hard gate không được xếp hạng. NOT_TESTED không được gán0 rồi dùng tổng để chọn production.

**Ops35%:** fresh deploy25, routine update/rollback25, secret/provider configuration20, tìm/sửa lỗi20, dependency/toolchain maintenance10. Với từng scenario định thời gian, dùng `max(0,min(100,100*(1-t/(2*T))))`, T là ngưỡng tham chiếu chốt trước đo: deploy60phút, update/rollback30phút, rotate/config20phút, diagnose30phút. Hoàn thành≤T đạt≥50; steps/failures ghi thêm. Maintenance rubric:100 có reproducible build+pin+SBOM/update procedure+test đầy đủ;75 thiếu một mục nhỏ;50 cần nhiều thao tác host/native thủ công đã ghi;25 cần chuyên gia hỗ trợ;0 không tái tạo được. Rubric/thresholds này là đề xuất cần duyệt cùng TDD, không điều chỉnh sau khi thấy winner.

**Reliability25%:** conformance/failure-recovery completeness40, restore drill30, observability/retry clarity30. Hard invariants phải pass trước. Trong phần vượt gate, restore score `min(100,100*best_restore_duration/candidate_duration)`; completeness là tỷ lệ scenarios theo checklist đã định; observability là tỷ lệ task lỗi xác định được nguyên nhân/trạng thái/cách retry theo checklist, không dựa cảm tính.

**Cash Cost20%:** với mỗi mức traffic, score=`100*min_feasible_monthly_cost/candidate_monthly_cost`; nếu mọi cost bằng0 thì cùng100, nếu chỉ một số bằng0 thì các cost0 đạt100 còn lại0 và báo riêng steady-state sensitivity. Trung bình ba mức theo trọng số ngang nhau. Không dùng dự báo chi phí chưa bao gồm Images/backups/host làm cost thấp giả.

**Performance20%:** gồm public read p9530, lead p9520, image READY p9520, CSV total time15, mixed workload p9515. Mỗi metric lower-is-better score=`100*best_feasible/candidate`, cap100; lấy median của ít nhất3 run. Có báo riêng HTML/mobile/auth nhưng không lén thêm vào metric weighting sau khi đo. Không so crop/quality/validation khác nhau.

Nếu chênh tổng<3 điểm hoặc CI/range chồng lấn đáng kể, coi kết quả chưa phân thắng bại rõ; ưu tiên báo sensitivity và chi phí vận hành thay vì tuyên bố stack nhanh nhất. Người dùng quyết định cuối, score là hỗ trợ quyết định.

### G.6 Scorecard trống — không phải kết quả

| Chỉ tiêu | A Node | B Workers | C Bun | D Go |
|---|---|---|---|---|
| Conformance gates | NOT_TESTED | NOT_TESTED | NOT_TESTED | NOT_TESTED |
| Ops /100 (35%) | — | — | — | — |
| Reliability /100 (25%) | — | — | — | — |
| Cash cost /100 (20%) | — | — | — | — |
| Performance /100 (20%) | — | — | — | — |
| Tổng /100 | — | — | — | — |
| Chi phí/tháng theo ba mức tải | — | — | — | — |
| Ops giờ/tháng và mức bất định | — | — | — | — |
| Primary storage / versions / plan | — | — | — | — |
| Quyết định production | Chưa chọn | Chưa chọn | Chưa chọn | Chưa chọn |

## H. Operations

### H.1 Environment và secrets

Config public/internal phân biệt rõ: APP_ENV, APP_ORIGIN, runtime candidate ID, schema version, storage backend, image profiles và job concurrency là config; DB credentials/path permissions, R2 access, email API key, session/proof/cursor/rate-limit hash secrets là private. File .env thật không commit, chỉ tạo .env.example khi triển khai. Không đưa secrets vào static JS hoặc OpenAPI examples.

Sandbox và production tách DB, bucket/prefix, sender/recipient và credentials; email sandbox chỉ tới địa chỉ kiểm soát. Sessions30 phút idle/12h absolute, Secure/HttpOnly/SameSite=Lax. Session token ngẫu nhiên32bytes, DB lưu SHA256 token, CSRF token tách riêng và hash trong DB. Không lưu auth/PII ở localStorage. Khôi phục Admin qua runbook có xác minh chủ sở hữu và thu hồi phiên; không public reset endpoint ngoài MVP.

### H.2 CI/CD và deployment

CI dự kiến: validate docs/contracts → schema/fixture validation → domain tests → adapter conformance → API/security integration → build/pin artifacts → E2E/visual checks. Deploy chỉ sau approval phù hợp; một migration runner, verify readiness/DB version/bindings, smoke test public/admin/form với dữ liệu tổng hợp rồi cleanup theo runbook.

Node/Bun/Go deploy versioned container không ghi đè volume; Worker deploy versioned artifact/bindings không reset D1. Rollback app giữ compatibility với schema hiện tại, không tự rollback DB. Dữ liệu/media backup phải có trước migration không tương thích. Không đưa đoạn script destructive seed/reset production vào deploy mặc định.

Runtime/package versions pin trong lockfiles/container digests tại lúc triển khai; tài liệu online current không là bằng chứng bản đã pin hỗ trợ cùng feature. SBOM/dependency scan và image lib security updates phải nằm trong vận hành, không tắt checks để làm build nhanh.

### H.3 Monitoring

Structured logs: requestId/jobId, module/action/code, duration, attempts, revision conflict và safe provider status; không raw form/proof/password/source URL có query credentials. Metrics: public/API latency/error, lead commit failure, oldest pending job, image/CSV failures, DB lock wait, quota/disk usage và last successful backup.

Không xây dashboard monitoring riêng; dùng platform logs/metrics và trạng thái jobs trong Admin. Cảnh báo provider email lỗi phải có log/kênh khác không phụ thuộc chỉ provider đó. Cảnh báo quota ở70%; source CSV tạm7ngày sau batch terminal và orphan grace7ngày. Job/audit/UNKNOWN giữ ít nhất30ngày; thời hạn tối đa (ADR 2026-11-16): job đã hoàn thành 90 ngày sau `completed_at`, UNKNOWN đã giải quyết 90 ngày sau khi giải quyết, audit 365 ngày; UNKNOWN chưa giải quyết không bị xóa tự động mà phải cảnh báo và manual review. Khi lead bị xóa, payload job/UNKNOWN liên quan phải tối thiểu hóa PII ngay (chỉ giữ ID mờ), không chờ mốc 90 ngày. Lead giữ12tháng, yêu cầu xóa được ẩn ngay và hard-delete trong7ngày. Retention này là quyết định sản phẩm, không tự chứng nhận tuân thủ pháp lý; không log PII.

### H.4 Backup/restore

Baseline đã sửa theo TD-05 được người dùng duyệt: backup hằng ngày, rolling14ngày **thay30ngày cũ**, RPO≤24h/RTO≤4h, bản sao khác failure domain. A/C/D lịch sử dùng SQLite online backup/VACUUM INTO hoặc primitive nhất quán đã kiểm chứng; không copy mỗi file.db khi WAL đang ghi [S14]. D1 Time Travel/export theo gói được kiểm tại ngày chạy, kèm bản export độc lập [S15]. Không coi Time Travel là Media backup. Rolling14ngày của bản sao do KGX quản lý không phải tuyên bố Free Time Travel tự cung cấp14ngày.

**Recovery trust anchor (P02, ADR 2026-11-16):**
- Ledger và catalog checkpoint lưu trong R2 bucket recovery riêng, tách media. Production bật R2 Bucket Lock 45 ngày (≥ max(30 ngày ledger tối thiểu, 14 ngày backup + 7 ngày hard-delete)); staging dùng bucket không khóa. Worker ghi bằng conditional create.
- Mỗi lần backup thành công tạo một checkpoint `{catalogEpoch, prevDigest, manifestHash, objectCount, publishedAt}` ký theo P01; digest = SHA-256 checkpoint.
- **Ngay sau mỗi checkpoint thành công** (đồng bộ 1-1 với backup, không tách lịch), Cron T4 gửi email chứa `catalogEpoch` + digest (không PII) tới hộp thư riêng của Owner, nằm ngoài tài khoản và credentials Cloudflare của app. Idempotency key = epoch; gửi lỗi thì thử lại ở tick T4 sau và cảnh báo nếu quá 24h chưa gửi được.
- Khi restore: Owner cung cấp digest gần nhất từ hộp thư; quy trình restore kiểm tra chuỗi checkpoint trong bucket recovery kết thúc ở epoch ≥ anchor và digest khớp. Không khớp → fail closed.
- Phụ thuộc R2 và Resend (release dependency); tiêu thụ khoảng 30 email/tháng trong ceiling Resend.

DB backup và Media manifest cần restore set nhất quán: pause Admin mutations/import/image/lead ingestion trong cửa sổ snapshot ngắn có maintenance message; snapshot DB, ghi danh sách object/checksums cần thiết, resume; copy immutable objects có thể tiếp tục sau nếu không xóa objects thuộc restore set. Backup job không được chặn public reads. Thời gian gián đoạn form phải được đo và cân nhắc khi chọn stack; thiết kế online backup nâng cao chỉ thêm nếu được duyệt.

Restore staging sạch: verify DB checksum/migrations, restore referenced originals/variants, kiểm counts/FKs/checksums và public access rules; thiếu object bắt buộc là restore fail. Thu hồi sessions, pause notification dispatcher, reconcile provider references/outcomes để không replay email hàng loạt; chỉ resume jobs sau kiểm soát. Đo RTO từ lúc bắt đầu phục hồi tới smoke tests đạt, không chỉ thời gian tải SQL.

### H.5 TD-05 — Operating envelope đã duyệt

[Decision register đầy đủ](../reports/KGX-TDD-DECISION-PROPOSALS.md) là nguồn các giá trị và diễn giải quota hiện hành: Images planning ceiling3.500 unique transforms/tháng để giữ30% headroom; Resend ceiling2.100 sends/tháng khi quota3.000, tính retries; R2 tínhGB-month và operations của toàn bộ originals/variants/backups. Không chứng minh$0 chỉ bằng requests/day. Unknown/audit tối thiểu30ngày phải tối thiểu hóa PII khi lead bị xóa; maximum retention đã chốt tại §H.3 (ADR 2026-11-16). Lead12tháng tính từ receivedAt. Backup14ngày sau snapshot cuối chứa dữ liệu cộng hard-delete<=7ngày có thể gần21ngày từ yêu cầu; không hứa sạch backup trong14ngày từ request. Restore áp deletion ledger trước phục vụ. OwnerProjectOwner đóng các chi tiết triển khai trước Production GO.

| Mục | Baseline thiết kế / owner |
|---|---|
| Traffic Workers | Mục tiêu50.000–70.000 requests/ngày, cap70.000/ngày; peak<300 requests/phút; phải reconcile giả định này bằng workload thực trước release |
| D1 | Budget tối đa3.000.000 rows read và50.000 rows written/ngày, gồm tác vụ nền/retry/cleanup; không coi đây là quota provider được xác nhận |
| Leads | 50–70 leads/ngày |
| Media | R2 media<7GB/tháng; đo cả originals/variants và tách storage tồn kho khỏi ingress/growth và backup |
| Chi phí | $0/tháng; bất kỳ paid enablement/subscription/upgrade nào cần phê duyệt riêng; provider chưa đáp ứng$0 là gate, không tự bật tính phí |
| Alert | 70% từng chiều quota/budget; giữ yêu cầu tối thiểu30% headroom cho workload mục tiêu |
| Retention | Leads12tháng; yêu cầu xóa: ẩn ngay, hard-delete trong7ngày; jobs/audit/UNKNOWN>=30ngày; backup rolling14ngày |
| Owner | ProjectOwner; chịu trách nhiệm xác nhận traffic thực, notice và disposition khi chạm gate |

CPU10ms/request là constraint cần verify trên tài khoản/runtime/plan triển khai, không phải metric đã đạt. Theo dõi separately request/day, CPU, D1 rows, R2 operations/storage, Images transforms và email attempts. Không giả định một giới hạn requests/phút chung cho mọi Workers. Khi chạm cap, dừng nhận tác vụ nền/ingestion mới theo chính sách an toàn, không bỏ lead/job đã commit. Xóa dữ liệu live phải có deletion ledger tối thiểu và replay sau restore trước mở traffic; backup cũ hết hạn rolling14ngày, không hứa hard-delete từng record trong immutable snapshot ngay7ngày. Notice và khả năng provider/account/plan thực tế vẫn là release gates.

### H.5a Định nghĩa headroom và trần R2 operations (ADR 2026-11-16)

Ba tầng tách biệt:

| Tầng | Ý nghĩa | Vai trò trong nghiệm thu |
|---|---|---|
| L1 — Quota nhà cung cấp | Giới hạn gói Free của Cloudflare/Resend, phải xác minh trên tài khoản tại ngày đo | L2 phải ≤ 70% L1 |
| L2 — Budget/ceiling TD-05 | Bảng H.5 và các trần R2 operations dưới đây | **Trần nghiệm thu**: workload đo được ≤ L2 ở mọi chiều |
| L3 — Ngưỡng cảnh báo | 70% của L2 | Chỉ là cảnh báo, không phải trần nghiệm thu |

- Không trừ headroom hai lần: ví dụ D1 rows written có L2 = 50.000/ngày; 35.000/ngày là ngưỡng cảnh báo L3.
- Trần R2 operations: Class A ≤ 700.000/tháng (cảnh báo 490.000); Class B ≤ 7.000.000/tháng (cảnh báo 4.900.000).
- D1 rows written tính cả rate limit (gồm ghi chỉ mục), cleanup, job, retry và xóa định kỳ theo retention.

## I. Traceability, quyết định và giới hạn

| Yêu cầu / DDD rules | Thiết kế kỹ thuật | Kiểm chứng |
|---|---|---|
| BR-03, DR-P01–08 | API public filters, IDs/slug update, atomic Project/Homepage plans, media gateway | DV-01–07; BM-01/08 |
| FR-05, DR-H01 | Section schemas, refs tables, expectedRevision | DV-21, contract/E2E |
| FR-06, DR-C01–04 | CSVv1, Batch/Row contracts, deterministic row commit, durable jobs | DV-17–19; BM-04/08 |
| FR-07, DR-M01–03 | Source private, WebP profiles, MediaStore/ImageProcessor | BM-03, security fixtures |
| FR-08–10, DR-I01–06/N01 | Contact schemas, atomic Lead+snapshot+job, idempotency, lease | DV-08–11/20; BM-05/07/08 |
| FR-11/12, DR-E01–05 | Registry schemas, OFF gate, atomic save-and-enable, signed proof | DV-11–16, adapter tests |
| FR-13, DR-A01 | Session/CSRF/hash adapters, authorization | DV-22, auth integration/BM-11 |
| NFR-01/02/07 | Shared SSR/frontend, accessibility and responsive variants | E2E/visual/BM-02/03 |
| NFR-03/04 | Bounded input, rate-limit port, SSRF policy, safe errors | Security integration/negative tests |
| NFR-05/06 | Restore set, metrics/logs, durable state | BM-07/09/10 |
| NFR-08/09/10 | Workers core/ports, provider seams; four-candidate history | Contract conformance/BM-01–11 |

### I.1 Quyết định đã chốt và phần còn cần consistency

- Workers/Hono, D1 ban đầu có điều kiện; Access + IdP MFA; R2 private + Images binding + Resend; hai tầng SLO theo G.2 đã được người dùng duyệt. Production vẫn NO-GO.
- Bốn sandbox và shared contracts là lịch sử so sánh; không duy trì bốn backend sau chọn. Contract/schema hiện hành `v2.1.0` (nâng từ `v2.0.0` managed identity, giữ riêng lịch sử `v1.0.0`) là design artifact, chưa áp dụng DB production. TD-05 tại H.5 đã được duyệt; implementation conformance và production readiness vẫn cần evidence riêng.
- D1 assertion-based fixed transaction plans và job fencing là thiết kế cần kiểm chứng hard gate.
- Password profiles chỉ còn lịch sử benchmark; không có local-password fallback production.
- Các giới hạn/contracts chi tiết, schema editor v1, mobile phone rule và benchmark rubric ở trên.
- Giữ nguyên trọng số35/25/20/20; công thức/tiêu chí chấm được chốt trước khi thấy số liệu.

### I.2 Những gì còn mở

TD-05 traffic/ngân sách/retention/owner đã chốt tại H.5; production budget là$0/tháng, không phải budget benchmark$0,10. Những việc còn mở thuộc gate triển khai/release: IdP cụ thể, account/plan/region/runtime version, khả năng provider ở mức$0, notice và conformance/restore/performance. Công thức Khái toán thuộc phạm vi `DEFERRED POST-MVP` (`OD-01=C`, đã loại khỏi hợp đồng MVP `v2.1.0`); fixture synthetic chỉ là tham khảo cho giai đoạn sau MVP. Remote evidence đã có nhưng chưa đủ release; xem reports thay vì suy diễn số liệu không đo.

Phase4 hoàn tất khi TDD và contracts được duyệt. Bước tiếp theo là Phase5 Consistency Review theo quy trình đã thống nhất; không tự dựng sandbox hoặc bỏ qua Implementation Plan/AI Coding Readiness. Nếu cần sandbox sớm hơn thứ tự đó, phải có chỉ định mới của người dùng. Kết quả chọn production được ghi ADR và cập nhật TDD trước triển khai sản phẩm thật.

## J. Nguồn kỹ thuật và giới hạn kiểm chứng

Tra cứu tài liệu chính thức ngày2026-11-14. Chọn ứng viên, interface và thresholds là phân tích của dự án. Tính năng hiện hành không chứng minh mọi bản runtime đều hỗ trợ; version pin và thực nghiệm là bắt buộc.

- **S1:** [Hono — Getting started](https://hono.dev/docs/getting-started/basic).
- **S2:** [Bun — SQLite](https://bun.sh/docs/runtime/sqlite).
- **S3:** [Bun — Node.js compatibility](https://bun.sh/docs/runtime/nodejs-compat).
- **S4:** [modernc.org/sqlite — Package documentation](https://pkg.go.dev/modernc.org/sqlite).
- **S5:** [govips — Official repository](https://github.com/davidbyttow/govips).
- **S6:** [golang.org/x/image/webp — Package documentation](https://pkg.go.dev/golang.org/x/image/webp).
- **S7:** [Go — Executing transactions](https://go.dev/doc/database/execute-transactions).
- **S8:** [D1 — Database API, batch and sessions](https://developers.cloudflare.com/d1/worker-api/d1-database/).
- **S9:** [Workers — Platform limits](https://developers.cloudflare.com/workers/platform/limits/).
- **S10:** [Cloudflare Images — Optimize with Workers](https://developers.cloudflare.com/images/optimization/binding/).
- **S11:** [OWASP — Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
- **S12:** [Cloudflare R2 — Pricing](https://developers.cloudflare.com/r2/pricing/).
- **S13:** [Cloudflare Images — Pricing](https://developers.cloudflare.com/images/pricing/).
- **S14:** [SQLite — Online Backup API](https://www.sqlite.org/backup.html).
- **S15:** [D1 — Time Travel and backups](https://developers.cloudflare.com/d1/reference/time-travel/).
- **S16:** [OpenAPI Specification3.1.1](https://spec.openapis.org/oas/v3.1.1.html).
- **S17:** [RFC8785 — JSON Canonicalization Scheme](https://www.rfc-editor.org/rfc/rfc8785).
- **S18:** [Node.js — Crypto](https://nodejs.org/api/crypto.html).
- **S19:** [Sharp — Installation](https://sharp.pixelplumbing.com/install/).
- **S20:** [Workers — Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/).
- **S21:** [Go — scrypt](https://pkg.go.dev/golang.org/x/crypto/scrypt).

## OWASP SECURITY GUARDRAILS (MANDATORY FOR ALL TASKS)

Áp dụng bắt buộc cho mọi task viết code, review code và dựng sandbox của **KGX Monograph & Atelier**, trên tất cả stack ứng viên và production. Tuân thủ **OWASP Top 10** và **OWASP ASVS Level 2**; tuyệt đối không sao chép các mẫu code có lỗ hổng từ repo thực hành tấn công như OWASP Juice Shop.

Baseline kiểm chứng: **ASVS 5.0.0, Level 2**, bao gồm các yêu cầu Level 1 áp dụng. Các mã Axx trong checklist dưới đây tham chiếu **Top 10:2021** theo yêu cầu; không nhầm với đánh số **Top 10:2025**. Review bảo mật phải xem thêm Top 10:2025, gồm supply chain và xử lý exceptional conditions. Checklist này là gate tối thiểu, không thay thế toàn bộ ASVS L2. Nguồn: [ASVS stable](https://asvs.owasp.org/downloads/), [Top 10:2021](https://top10.owasp.org/en/), [Top 10:2025](https://top10.owasp.org/2025/0x00_2025-Introduction/).

### Security Checklist 07 điểm

1. **Injection Prevention (OWASP A03:2021):**
   - Bắt buộc Prepared Statements / Parameterized Bindings cho toàn bộ truy vấn SQLite/D1; cấm nối biến đầu vào vào SQL. Identifier động chỉ được chọn từ allowlist do server định nghĩa.
   - Escape dữ liệu khi hiển thị HTML theo đúng context; bài viết chỉ chấp nhận block văn bản có cấu trúc an toàn, cấm raw HTML/JS tùy ý.
2. **Access Control & Anti-IDOR (OWASP A01:2021):**
   - Mọi route/API `/admin` và `/api/v1/admin/*` kiểm tra Session hợp lệ phía server. Ngoại lệ duy nhất là màn hình/endpoint đăng nhập cần truy cập để xác thực; ngoại lệ không cấp quyền đọc hoặc sửa dữ liệu Admin.
   - Bài `DRAFT` và biến thể ảnh chưa xuất bản trả `404` khi truy cập công khai; admin endpoint trả `401/403` khi không được phép. Không lộ dữ liệu nháp qua API public, cache hay URL object storage trực tiếp.
3. **Authentication, Session & CSRF (OWASP A07:2021):**
   - Auth hiện hành theo B.8: Access + IdP MFA, verify JWT issuer/audience/signature/expiry và allowlist, session app + CSRF/Origin. Không dùng local password fallback. Profile hashing B.7 là lịch sử thí nghiệm, không còn gate hashing cho login production đã chọn.
   - Cookie phiên bắt buộc `HttpOnly; Secure; SameSite=Lax`; DB lưu SHA-256 hash của token, không lưu raw token.
   - Mọi request thay đổi dữ liệu (`POST`, `PUT`, `PATCH`, `DELETE`) dùng cookie phải xác thực `X-CSRF-Token` và kiểm tra `Origin` đúng origin tin cậy. Không dùng substring hoặc tin Origin do client tự khai làm danh sách tin cậy. Login sử dụng pre-auth CSRF context nếu dùng cookie.
4. **File Upload & SSRF Defense (OWASP A10:2021 cho SSRF):**
   - Chỉ nhận ảnh tĩnh JPEG/PNG/WebP qua magic bytes và decode thực tế; tối đa **20.000.000 bytes (20MB decimal), 40MP**. Reject ảnh động, dữ liệu lỗi hoặc vượt giới hạn trước khi xuất bản; giới hạn cả tài nguyên decode.
   - Tên file lưu trữ UUID ngẫu nhiên do server sinh, không dùng tên gốc; loại bỏ toàn bộ EXIF/GPS metadata bằng pipeline xử lý ảnh trước khi xuất bản.
   - URL ảnh CSV chỉ `https://`; kiểm tra DNS và chặn mọi IP private/loopback/link-local/cloud metadata, gồm `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.169.254`, cùng IPv6 và IPv4-mapped IPv6 tương ứng. Kiểm tra từng redirect, đặt giới hạn redirect, timeout và bytes tải.
   - Chặn DNS rebinding: kiểm soát cả địa chỉ kết nối thực tế. Nếu runtime không cho xác minh DNS/kết nối an toàn, URL import phải fail closed hoặc qua adapter fetch được kiểm soát/allowlist đã đánh giá; không coi kiểm tra chuỗi URL là đủ.
5. **Input Validation & Business Logic Integrity (OWASP A04:2021):**
   - Validate server theo OpenAPI/JSON Schema; không tin frontend validation.
   - *(DEFERRED POST-MVP — `OD-01=C`; chỉ bắt buộc khi kích hoạt Khái toán sau MVP)* Xác thực chữ ký HMAC và thời hạn `EstimateProof` trước khi lưu snapshot; đối chiếu cấu hình và kết quả được server bảo chứng, không nhận tổng tiền tự tính từ client; khi công cụ tắt/chưa cấu hình phải từ chối proof không hợp lệ.
6. **Rate Limiting & Anti-Abuse:**
   - Rate limit endpoint đăng nhập và gửi form liên hệ công khai; triển khai phù hợp nhiều isolate Worker, không chỉ counter trong RAM. Threshold cụ thể phải được cấu hình và ghi nhận khi benchmark.
   - CSV tối đa **5MiB và 500 dòng dữ liệu** (không tính header); kiểm tra cả byte stream và số bản ghi CSV đã parse, không đếm newline đơn thuần.
7. **Secrets & Privacy Protection (OWASP A02 / A09:2021):**
   - Không lưu API key, mật khẩu hoặc signing secret trong source hay JavaScript gửi trình duyệt; dùng secret bindings/environment được quản lý.
   - Không ghi mật khẩu, session token, số điện thoại hoặc lời nhắn khách hàng vào application logs hay lỗi trả client. Redact cả upstream errors và request dumps; correlation ID không chứa PII.

### Gate thực thi và bằng chứng bắt buộc

- Trước khi hoàn thành bất kỳ coding task/PR nào, tự rà soát **đủ 7 nhóm**, ghi `PASS / FAIL / NOT_IMPLEMENTED / NOT_TESTED / N/A` kèm phạm vi, lý do và bằng chứng. N/A chỉ cho phần thực sự ngoài phạm vi task; không dùng để che chức năng còn thiếu.
- Mỗi coding task phải có **ít nhất 1 negative security test** phù hợp thay đổi, thể hiện input tấn công, kết quả từ chối và không có side effect trái phép. Khi ảnh hưởng nhiều nhóm phải bổ sung kiểm tra tương ứng, không dùng một test để tuyên bố đạt cả 7 nhóm.
- Chạy lại bằng workflow **ak-test**; lưu command, run ID, môi trường, source hashes trước/sau, kết quả thật và raw evidence. Test fail phải điều tra; thiếu tính năng hoặc chưa kiểm chứng không được tính PASS.
- Production release chỉ vượt security gate khi các yêu cầu áp dụng đã triển khai và có bằng chứng; phải lập ma trận requirement ID của ASVS 5.0.0 L1/L2 với test/manual evidence. Chưa có ma trận đầy đủ thì không tuyên bố đạt ASVS L2.
- Sandbox là phạm vi nghiên cứu cô lập: report được hoàn thành dù ghi rõ gap, nhưng **không được** gắn nhãn sandbox đạt toàn bộ guardrails khi còn thiếu. Capability token `/lab/*` không thay cho Session/CSRF production; local Miniflare không chứng minh giới hạn hashing hay kiểm soát mạng trên Cloudflare deployed.
- Các giới hạn trên có ưu tiên khi chi tiết thiết kế khác trong TDD mâu thuẫn. Không tự mở rộng MVP hoặc thay đổi domain đã duyệt; ghi blocker và đề xuất giải pháp khi adapter chưa đáp ứng.

## K. Lịch sử thay đổi

| Phiên bản | Ngày | Nội dung |
|---|---|---|
| 1.1 | 2026-11-15 | Bổ sung OWASP guardrails bắt buộc theo chỉ định người dùng, pin ASVS 5.0.0 L2, negative test và gate bằng chứng; chưa phê duyệt toàn bộ Phase 4 hoặc chứng nhận production. |
| 1.2 | 2026-11-15 | Bổ sung phát hiện edge-case CSV từ sandbox, parser quote-aware cho fixture stack và regression cases; ghi rõ giới hạn lab so với CSV contract 23 cột và provider thật. |
| 1.3 | 2026-11-15 | Đồng bộ TD-02/03/04 đã duyệt: Workers/Hono/D1, Access+IdP MFA, R2/Images/Resend, hai tầng SLO; contract design v2.0.0. Chờ dữ liệu TD-05 và consistency để gắn FINAL; production NO-GO. |
| 2.0 | 2026-11-15 | TD-05 được cung cấp và duyệt, chốt design baseline FINAL; upload20MB decimal, rolling backup14ngày thay30ngày. Ghi operating envelope và owner tại H.5; implementation/capacity/cost gates giữ NO-GO, không chạy scenario mới. |
| 2.3 | 2026-11-16 | Áp dụng Decision Register v2 do ProjectOwner phê duyệt (ADR 2026-11-16): receipt, honeypot suppression, bảo vệ media M1/M2, phạm vi P12, Cron tách T1–T4, migration readiness PROPOSED + checklist review, CLI xóa lead ký số, BM-11 theo TD-02, retention tối đa, recovery anchor, headroom ba tầng và trần R2 operations. Production NO-GO. |
| 2.4 | 2026-11-17 | Đồng bộ Design Baseline theo 26 Business Decisions (`OD-01=C`, `OD-02=B`, `OD-03=B`, `CR-BW-01..07`, `CR-RG-02/03`): OpenAPI `v2.1.0` (`39` ops, `51` schemas), SQL `v2.1.0` (`22` bảng + rebuild `import_batches`), CSV `24` cột, 8 ops `serviceToken` kèm Access principal & idempotency gates, Path 1 CLI Ed25519 giữ nguyên, `ISSUE-02/03` giữ `OPEN`, `HIGH-3` là Application Gate. Production NO-GO. |
| 1.0 | 2026-11-14 | TDD mở với bốn sandbox, portable contracts, SQL/CSV, thin adapters, conformance gates và scoring protocol; chưa triển khai hoặc benchmark; chờ duyệt |
| Sandbox pilot được chỉ định | 2026-11-14 | Sau khi nhận TDD, người dùng yêu cầu viết/chạy script sandbox ngay; cho phép ngoại lệ thứ tự phase đối với lab cô lập. Kiến trúc ở SANDBOX_ARCHITECTURE.md; lab không đồng nghĩa TDD đã được phê duyệt toàn bộ hoặc production stack đã chọn. |
| Adversarial scenario suite | 2026-11-14 | Theo yêu cầu ak-scenario, bổ sung SANDBOX_SCENARIOS.md và script48-case matrix/cross-review trên bốn ứng viên; kết quả không tự thay đổi nghiệp vụ, thresholds hoặc quyền chọn production. |
| ak-test retest | 2026-11-14 | Sửa các lỗi lab đã chứng minh, chạy lại cùng oracle trên bốn stack; bổ sung report timestamp và khuyến nghị theo target Workers/D1. Profile hashing deployment còn gate phải xác minh; không tự thay auth flow hoặc chứng nhận production. |

## L. Kiểm tra design artifacts cục bộ *(lịch sử Phase 4 & cập nhật `v2.1.0`)*

**Phân biệt lịch sử và hiện hành:** kết quả kiểm tra dưới đây xác nhận cấu trúc design artifacts cục bộ (`v2.1.0`), không tự chuyển thành `PASS` cho ứng dụng Production TypeScript chưa viết hoặc runtime Cloudflare thật (`RUNTIME UNVERIFIED`). Các sandbox/benchmark lịch sử (`v1.0.0`/`v2.0.0`) được giữ riêng trong `reports/`; câu `NOT_TESTED` phía dưới phản ánh đúng phạm vi chưa thực thi ứng dụng/cloud.

Đã kiểm tra cục bộ bằng Node.js v24.14.1 và PowerShell, không truy cập database ứng dụng hoặc tài nguyên production:

- OpenAPI JSON (`v2.1.0`) parse thành công; `39` operations có `operationId` unique, `51` component schemas, local references resolve được (`0` dangling refs); required keys có khai báo trong properties.
- Canonical SQL (`v2.1.0`) tạo được `22` tables trên SQLite in-memory; additive migration `M-2.0.0-to-2.1.0-business-mvp.sql` (`version=2`) rebuild `import_batches` + `import_rows` an toàn với `PRAGMA foreign_keys=ON` (`0` lỗi FK, bảo toàn dữ liệu `v1`).
- Kiểm tra constraint một active Admin, `import_batches` ownership (`HUMAN_ADMIN` vs `SERVICE_TOKEN`), assertion failure + explicit transaction rollback, trigger chặn UPDATE snapshot đều đạt trong SQLite cục bộ.
- CSV parse được `24` cột (`template_version=2`, gồm `services`); hai JSON arrays gallery refs/alts hợp lệ.
- Markdown fences cân bằng và local links của TDD/SDD/DDD tồn tại.

Giới hạn: đây là kiểm tra cấu trúc và một số SQL invariants trên SQLite local, **không phải** full OpenAPI meta-schema validation, application test suite, D1/Bun/Go adapter conformance hoặc kết quả benchmark. Các kiểm chứng đó vẫn NOT_TESTED cho tới khi sandbox được phép triển khai.

---

## M. Trạng thái ISSUE-02 / ISSUE-03 (`OPEN`), Application Gate `HIGH-3` & Path 2 (CR tách riêng)

> **Trạng thái:** `ISSUE-02` và `ISSUE-03` được giữ **`OPEN`** trên migration hiện hành cho tới khi hoàn tất kiểm chứng trên ứng dụng và Cloudflare D1/Resend thật (`RUNTIME UNVERIFIED`). Các trigger sửa lỗi đã đưa vào bản nháp `PROPOSED` `M-next-readiness-001.sql` (`CR-RG-02`, `CR-RG-03`) và kiểm trên SQLite in-memory (`VERIFIED ON COPY`). Path 2 (`CR-2026-11-16-01`) là CR vận hành độc lập chưa được duyệt; Path 1 CLI Ed25519 vẫn là chuẩn hiện hành.

### C1.1 ISSUE-03 — Hồi quy vòng đời dữ liệu: ân hạn GC 7 ngày

**Đường chuyển trạng thái gây sai:** `mark` ghi `unreferenced_since`/`eligible_after` một lần (coalesce). M-001 chỉ có trigger reset khi `INSERT`/`DELETE` trên `project_media`. Vì vậy các đường sau giữ mốc cũ, và ảnh có thể bị sweep ngay khi hết tham chiếu dù mới hết được 1 ngày:

1. `homepage_media_refs` `INSERT`/`UPDATE`/`DELETE` (không có trigger reset).
2. `project_media` `UPDATE media_id` (thay ảnh trong placement).
3. `asset_work_pins` `INSERT`/`DELETE` (import/upload/image đang giữ ảnh).

Các đường **không** cần reset: unpublish (bài DRAFT vẫn giữ `project_media`); backup pin (lệnh giữ, chỉ chặn sweep). Bất biến “không xóa ảnh còn tham chiếu” vẫn đúng ở bản hiện hành vì predicate sweep kiểm `NOT EXISTS` mọi ref.

**Bản sửa đề xuất (`PROPOSED`):**

```sql
CREATE TRIGGER project_ref_reset_update AFTER UPDATE OF media_id ON project_media BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id IN (OLD.media_id,NEW.media_id);
 DELETE FROM gc_candidates WHERE asset_id IN (OLD.media_id,NEW.media_id) AND phase='MARKED'; END;
CREATE TRIGGER homepage_ref_reset_insert AFTER INSERT ON homepage_media_refs BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=NEW.media_id;
 DELETE FROM gc_candidates WHERE asset_id=NEW.media_id AND phase='MARKED'; END;
CREATE TRIGGER homepage_ref_reset_update AFTER UPDATE OF media_id ON homepage_media_refs BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id IN (OLD.media_id,NEW.media_id);
 DELETE FROM gc_candidates WHERE asset_id IN (OLD.media_id,NEW.media_id) AND phase='MARKED'; END;
CREATE TRIGGER homepage_ref_reset_delete AFTER DELETE ON homepage_media_refs BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=OLD.media_id;
 DELETE FROM gc_candidates WHERE asset_id=OLD.media_id AND phase='MARKED'; END;
CREATE TRIGGER work_pin_reset_insert AFTER INSERT ON asset_work_pins BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=NEW.asset_id AND generation=NEW.generation;
 DELETE FROM gc_candidates WHERE asset_id=NEW.asset_id AND generation=NEW.generation AND phase='MARKED'; END;
CREATE TRIGGER work_pin_reset_delete AFTER DELETE ON asset_work_pins BEGIN
 UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=OLD.asset_id AND generation=OLD.generation;
 DELETE FROM gc_candidates WHERE asset_id=OLD.asset_id AND generation=OLD.generation AND phase='MARKED'; END;
```

**Ma trận hồi quy (`VERIFIED ON COPY`, 13 ca):**

| Ca | Kịch bản | Kỳ vọng | M-001 hiện hành | Có bản sửa |
| :--- | :--- | :---: | :---: | :---: |
| GC-01 | Gắn trang chủ ngày 6, gỡ ngày 8, kiểm ngày 9 | không sweep | **sweep (sai)** | không sweep |
| GC-02 | Đổi ảnh slot trang chủ bằng `UPDATE` | không sweep | **sweep (sai)** | không sweep |
| GC-03 | Thay ảnh placement bằng `UPDATE project_media` (ảnh cũ) | không sweep | **sweep (sai)** | không sweep |
| GC-04 | `DELETE project_media` (đối chứng) | không sweep | đúng | đúng |
| GC-05 | Work pin IMPORT ngày 6, batch hết hạn ngày 8 | không sweep | **sweep (sai)** | không sweep |
| GC-06 | Unpublish, bài DRAFT còn ref (ngày 60) | không sweep | đúng | đúng |
| GC-07 | Ảnh đang ở trang chủ (ngày 60) | không sweep | đúng | đúng |
| GC-08 | Backup pin của set đang hiệu lực | không sweep | đúng | đúng |
| GC-09 | Backup set đã xác nhận DELETED | được sweep | đúng | đúng |
| GC-10 | Orphan thật, ngày 7 trừ 1 ms | không sweep | đúng | đúng |
| GC-11 | Orphan thật, đúng ngày 7 | được sweep | đúng | đúng |
| GC-12 | Gắn trang chủ khi asset DELETING | từ chối | đúng | đúng |
| GC-13 | `UPDATE project_media` sang asset DELETING | từ chối | đúng | đúng |

Kết quả máy: M-001 hiện hành sai 4/13 (GC-01, 02, 03, 05); có bản sửa sai 0/13. Trạng thái: **OPEN — PROPOSED FIX VERIFIED ON COPY**, chưa được duyệt, chưa chạy trên D1.

### C1.2 ISSUE-02 — Phân loại retry thông báo email và `UNKNOWN`

Nguyên tắc: chỉ cấp **khóa idempotency mới** khi có bằng chứng intent chưa từng được nhà cung cấp tiếp nhận. Mọi trường hợp mơ hồ chỉ được thử lại **cùng khóa** trong cửa sổ 23h (Resend giữ idempotency key 24h, payload phải giống hệt; `409 concurrent_idempotent_requests` thì thử lại sau, `409 invalid_idempotent_request` nghĩa là payload lệch). Hết 23h thì `MANUAL_REVIEW` và `retryNotification` trả `409 NOTIFICATION_NOT_RETRYABLE`. Hành vi thực tế của Resend: `RUNTIME UNVERIFIED`.

| Ca | Tình huống | Trạng thái intent (theo adapter sandbox) | Cấp khóa mới? |
| :--- | :--- | :--- | :---: |
| R-01 | Chưa gọi provider (`PREPARED`) | PREPARED | Có |
| R-02 | Provider trả 400/401/403/404/422 có body lỗi | PERMANENT_FAILURE, `PROVIDER_REJECTED_4xx` | Có (Resend: `RUNTIME UNVERIFIED`) |
| R-03 | Network timeout | UNKNOWN | Không |
| R-04 | Connection reset | UNKNOWN | Không |
| R-05 | HTTP 5xx | UNKNOWN | Không |
| R-06 | HTTP 429 | UNKNOWN (adapter map RETRYABLE→UNKNOWN) | Không; retry cùng khóa |
| R-07 | HTTP 408 (Resend không tài liệu hóa) | UNKNOWN | Không |
| R-08 | Mất response sau khi provider đã nhận | UNKNOWN | Không |
| R-09 | UNKNOWN chưa reconcile | UNKNOWN / MANUAL_REVIEW | Không |
| R-10 | UNKNOWN đã reconcile thành CONFIRMED | CONFIRMED | Không (đã gửi) |
| R-11 | Lần đầu timeout, lần sau 4xx | PERMANENT_FAILURE, còn attempt UNKNOWN | Không |
| R-12 | Honeypot `NOTIFICATION_SUPPRESSED` | — | Không |
| R-13 | Sau ngày 90, outcome sạch đã mang sang job | `last_error=PROVIDER_REJECTED_4xx` | Có |
| R-14 | Sau ngày 90, outcome mơ hồ đã mang sang job | `last_error=EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW` | Không |
| R-15 | `409 concurrent_idempotent_requests` | UNKNOWN | Không; retry cùng khóa |
| R-16 | Restore đổi intent CALL_STARTED → CANCELLED | CANCELLED, attempt STARTED | Không |
| R-17 | Intent CALL_STARTED → MANUAL_REVIEW | MANUAL_REVIEW, attempt STARTED | Không |
| R-18 | Sau ngày 90, chưa từng gọi đã mang sang job | `last_error=NOTIFICATION_NOT_STARTED` | Có |

**Bằng chứng dùng để quyết định:** bảng `provider_attempts` có sẵn trong M-001 (dòng 112–117). Mỗi lần gọi đều có một dòng, ghi lại ngay cả khi intent cha sau đó bị đổi sang CANCELLED hoặc MANUAL_REVIEW. Vì vậy **không** gộp `provider_attempts` vào `provider_intents` và **không** thêm cột mới. Rủi ro còn lại là việc dọn dữ liệu ở ngày 90 xóa mất bằng chứng. Đề xuất (`PROPOSED`) 4 guard, thêm vào bản nháp M-001:

```sql
-- G1: an ambiguous/started attempt may be deleted only after the job carries the ambiguous class.
CREATE TRIGGER attempt_purge_requires_carried_ambiguity BEFORE DELETE ON provider_attempts
WHEN OLD.outcome IN ('STARTED','UNKNOWN','RETRYABLE') AND NOT EXISTS(
  SELECT 1 FROM provider_intents p JOIN background_jobs j ON j.id=p.job_id
  WHERE p.intent_id=OLD.intent_id AND j.last_error='EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW')
BEGIN SELECT RAISE(ABORT,'ATTEMPT_OUTCOME_NOT_CARRIED'); END;
-- G2: a PERMANENT attempt may be deleted only after the job carries the explicit provider rejection class
--     (unless the job is already carrying the stronger ambiguous class).
CREATE TRIGGER attempt_purge_requires_carried_rejection BEFORE DELETE ON provider_attempts
WHEN OLD.outcome='PERMANENT' AND NOT EXISTS(
  SELECT 1 FROM provider_intents p JOIN background_jobs j ON j.id=p.job_id
  WHERE p.intent_id=OLD.intent_id AND (j.last_error IN ('PROVIDER_REJECTED_400','PROVIDER_REJECTED_401','PROVIDER_REJECTED_403','PROVIDER_REJECTED_404','PROVIDER_REJECTED_422') OR j.last_error='EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW'))
BEGIN SELECT RAISE(ABORT,'ATTEMPT_OUTCOME_NOT_CARRIED'); END;
-- G3: a RESEND intent may be deleted only when no attempt rows remain (children purged under G1/G2 first)
--     and, if it was ever started, the job carries an outcome class.
CREATE TRIGGER intent_purge_requires_carried_outcome BEFORE DELETE ON provider_intents
WHEN OLD.provider='RESEND' AND OLD.first_attempt_at IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM background_jobs j WHERE j.id=OLD.job_id AND (
    j.state='SUCCEEDED' OR j.last_error='EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW' OR j.last_error IN ('PROVIDER_REJECTED_400','PROVIDER_REJECTED_401','PROVIDER_REJECTED_403','PROVIDER_REJECTED_404','PROVIDER_REJECTED_422')))
BEGIN SELECT RAISE(ABORT,'INTENT_OUTCOME_NOT_CARRIED'); END;
-- G4: the ambiguous class is sticky on the job (no later write may launder it).
CREATE TRIGGER job_ambiguity_sticky BEFORE UPDATE OF last_error ON background_jobs
WHEN OLD.last_error='EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW' AND NEW.last_error IS NOT OLD.last_error
BEGIN SELECT RAISE(ABORT,'JOB_AMBIGUITY_IMMUTABLE'); END;
```

**Predicate cấp khóa mới** (đánh giá trong batch `retryNotification` qua `transaction_assertions`; cùng một file được dùng cho cả tài liệu và test):

```sql
SELECT CASE WHEN j.job_type='CONTACT_EMAIL' AND j.state='FAILED'
  AND coalesce(j.last_error,'') NOT IN ('NOTIFICATION_SUPPRESSED','EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW','LEAD_DELETED_SUPPRESSED')
  AND NOT EXISTS(SELECT 1 FROM provider_intents p WHERE p.job_id=j.id AND p.state IN ('CALL_STARTED','UNKNOWN','MANUAL_REVIEW','CONFIRMED'))
  AND NOT EXISTS(SELECT 1 FROM provider_attempts a JOIN provider_intents p ON p.intent_id=a.intent_id
                 WHERE p.job_id=j.id AND a.outcome IN ('STARTED','UNKNOWN','RETRYABLE','CONFIRMED'))
  AND ( EXISTS(SELECT 1 FROM provider_attempts a JOIN provider_intents p ON p.intent_id=a.intent_id WHERE p.job_id=j.id)
        OR (EXISTS(SELECT 1 FROM provider_intents p WHERE p.job_id=j.id)
            AND NOT EXISTS(SELECT 1 FROM provider_intents p WHERE p.job_id=j.id AND p.first_attempt_at IS NOT NULL))
        OR j.last_error IN ('PROVIDER_REJECTED_400','PROVIDER_REJECTED_401','PROVIDER_REJECTED_403','PROVIDER_REJECTED_404','PROVIDER_REJECTED_422') OR j.last_error='NOTIFICATION_NOT_STARTED' )
  THEN 1 ELSE 0 END AS eligible FROM background_jobs j WHERE j.id=?
```

**Safe code đã đưa vào §C.3** (CR-2026-11-20-02, Owner duyệt có điều kiện 20/11/2026): `EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW`, `NOTIFICATION_NOT_STARTED`, `LEAD_DELETED_SUPPRESSED` và đúng 5 mã `PROVIDER_REJECTED_400/401/403/404/422` (danh sách tường minh thay `LIKE`; 408/409/429 là mơ hồ, không thuộc lớp từ chối tường minh).

**Kết quả máy (`VERIFIED ON COPY` — trạng thái ISSUE-02: `OPEN — PROPOSED FIX VERIFIED ON COPY`, chưa duyệt vào migration chuẩn):** 18/18 ca đúng kỳ vọng. 8/8 guard đúng: chặn purge attempt STARTED/PERMANENT khi chưa mang outcome, chặn “tẩy” `last_error` mơ hồ, không chặn intent IMAGES, bất biến cũ `INTENT_IMMUTABLE` vẫn giữ. Giới hạn:
- R-03..R-08 cùng ánh xạ về một trạng thái; ma trận kiểm **predicate và guard**, không chứng minh hành vi mạng thật (`RUNTIME UNVERIFIED` với Resend).
- Bộ test sandbox (complete-checks, post-integration) và ứng dụng TS **chưa** được chạy với SQL đề xuất (`APPLICATION NOT TESTED`).
- Luồng ghi sandbox duy nhất xóa `provider_intents` là bước dọn của `w3-w4-staging-gate.mjs:905`. Bước này sẽ bị guard chặn nếu còn attempt chưa mang outcome, nên cần sửa khi triển khai.

### C1.3 ISSUE-01 — Tính hợp lệ của bản vá CR-2026-11-16-01 & giới hạn Path 2

Bản diff văn bản trước đây không áp dụng được (`corrupt patch`, ngữ cảnh TDD sai). Bản vá thay thế được sinh bằng máy (`git diff --no-index`). `git apply --check` đạt trên bản sao sạch của bản hiện hành, chỉ chạm `docs/contracts/openapi.json` và 4 dòng §C.1/§C.3 của TDD (`VERIFIED ON COPY`). Khi áp dụng bắt buộc dùng `git -c core.autocrlf=false apply`, vì máy đang bật `autocrlf` sẽ đổi toàn bộ ký tự xuống dòng. CR vẫn `PROPOSED` (độc lập với 26 Business Decisions), chưa áp vào hợp đồng, ADR hay migration; **Path 1 CLI Ed25519 vẫn là chuẩn hiện hành**.

**Giới hạn bắt buộc giữ nguyên đối với Path 2:**
- `LeadDeleteRequest.verificationMethod` (`RECEIPT_PHONE_MATCH`, `INBOX_CALLBACK_VERIFIED`, `WRITTEN_LEGAL_REQUEST`) **chỉ là Admin attestation** (Admin tự khai báo phương thức kiểm tra ngoại tuyến), **không phải** bằng chứng xác minh danh tính khách đã được server kiểm chứng.
- `503 DELETION_LEDGER_UNVERIFIED` sau D1 commit (`S1`) **không** đồng nghĩa xóa bền vững hoàn tất; trước khi `S3` (R2 GET verify) thành công vẫn tồn tại cửa sổ `D1_ONLY` có khả năng hồi sinh PII nếu D1 phải restore từ snapshot cũ, nên không được tuyên bố bảo đảm xóa vĩnh viễn tuyệt đối.
- Retry cùng hoặc khác `Idempotency-Key` phải bảo vệ bất biến `eventId` duy nhất và kiểm tra authorization/xác nhận hợp lệ.
- Cron race (`T1`/`T3`), conditional R2 write, GET verification và restore trên dữ liệu thật đều **`APPLICATION NOT TESTED`** và **`RUNTIME UNVERIFIED`**.

### M.4 Trạng thái đồng bộ CR & phân loại hiện hành

| Mã | Phân loại hiện hành | Phạm vi đã đồng bộ / trạng thái kiểm chứng |
| :--- | :--- | :--- |
| `CR-BW-01..07` (`OD-01=C`, `OD-02=B`, `OD-03=B`) | **`APPROVED DESIGN BASELINE`** | Đã đồng bộ vào `SDD v1.4`, `DDD v1.2`, `TDD v2.4`, `SoW/DoD v1.0.4`, `openapi.json v2.1.0`, `schema.sqlite.sql v2.1.0`, `projects-import-v1.csv v2`, `M-2.0.0-to-2.1.0-business-mvp.sql`. **Chưa** có mã ứng dụng TS (`APPLICATION NOT TESTED`) và **chưa** kiểm trên cloud thật (`RUNTIME UNVERIFIED`). |
| `CR-RG-02` (`ISSUE-02 v2`) & `CR-RG-03` (`ISSUE-03`) | **Tích hợp trong `PROPOSED` migration; `ISSUE-02/03 = OPEN`** | Đã đưa vào bản nháp `PROPOSED` `M-next-readiness-001.sql` (`VERIFIED ON COPY` trên SQLite in-memory); **chưa** được xem là production verified; giữ **`OPEN`** đối với implementation/runtime cho tới khi kiểm trên D1/Resend thật. |
| `HIGH-3` (Retry provenance) | **`APPLICATION GATE`** | Trigger DB `G1–G4/G3a` không tự chứng minh nguồn gốc ghi `background_jobs.last_error`; bắt buộc kiểm toán tĩnh nơi ghi `last_error` và negative tests (`408`/`409`/`429`/`500`) khi xây dựng ứng dụng TS. |
| Path 2 (`CR-2026-11-16-01`) | **`NOT APPROVED / SEPARATE CR`** | Giữ tách riêng, **không** thuộc Business MVP Baseline. Path 1 CLI Ed25519 (`ADR 2026-11-16`) vẫn là chuẩn hiện hành. |

---

## N. Hướng dẫn Chuyển tiếp sang Implementation Plan `v2.1.0` & Docker `workerd` Security Gate

1. **Observable "Done-Means" cho mỗi Work Package:** Khi lập Implementation Plan `v2.1.0`, mỗi slice `/cook` phải khai báo rõ điều kiện hoàn thành quan sát được, test âm bản tương ứng (`401/403/404/409/413/415/422/429/503`) và bằng chứng không bỏ sót error state.
2. **Kiểm thử Bảo mật Cô lập trước Cloudflare Staging:** Khuyến nghị chạy trước bộ kiểm thử SAST/SCA/DAST trên môi trường Docker `workerd` cô lập (`docs/DOCKER-WORKERD-SECURITY-TEST-LOGIC.md` — non-normative blueprint) để kiểm chứng `HIGH-3`, `ISSUE-02`, SSRF, multipart `20MB`, `serviceToken` và PII-canary mà không fuzz lên URL public Cloudflare.
3. **Thứ tự Gate bắt buộc không đổi:** `DEL-00` (Phase 0 Spike `C-01..C-09`) → `DEL-03` (7-point independent review + Owner sign-off) → `DEL-01..07` → `Production GO` (`readinessProfile.productionEnabled` vẫn là `false`).

# KGX Monograph & Atelier — Domain-Driven Design

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.2 |
| Ngày | 2026-11-17 (v1.2); 2026-11-16 (v1.1); 2026-11-14 (v1.0) |
| Trạng thái | DESIGN BASELINE SYNCHRONIZED (v1.2) — đã hợp nhất Business MVP (`OD-01=C`, `OD-02=B`, `OD-03=B`, `CR-BW-01..07`); chưa lập Implementation Plan |
| Baseline nghiệp vụ | [PRODUCT_BRIEF.md v1.0](./PRODUCT_BRIEF.md) + `Business Need.md` (26 quyết định nghiệp vụ) |
| Baseline thiết kế | [SDD.md v1.4](./SDD.md): đã đồng bộ Business MVP (`OD-01=C`, `OD-02=B`, `OD-03=B`) |
| Phạm vi | Mô hình domain cho MVP một Admin; chưa chọn framework, ORM, runtime hoặc database provider |

## 0. Nguyên tắc và cách đọc

DDD này dùng mô hình vừa đủ để bảo vệ nội dung công khai, liên hệ và snapshot. Bounded context là ranh giới ý nghĩa và quyền sở hữu dữ liệu, không phải yêu cầu tách dịch vụ. Sản phẩm triển khai theo modular monolith đã được duyệt.

Không áp dụng event sourcing, CQRS infrastructure riêng, message broker, saga framework, generic rules engine, plugin framework hoặc repository cho từng bảng. Command/query là cách mô tả use case; domain event chỉ được tạo khi có tác dụng cụ thể. Phần lớn thay đổi được xử lý trực tiếp trong một application transaction.

Ký hiệu truy vết: BR/FR/NFR từ Product Brief; SDD A–H là các mục trong SDD. Quy tắc `DR-*` dưới đây diễn đạt baseline đã duyệt; chi tiết cơ chế kỹ thuật thuộc TDD. Không có công thức khái toán thực tế được tự bổ sung trong tài liệu này.

## A. Domain Discovery

### A.1 Core Domain

**Trình bày hồ sơ thực hành KGX để tạo yêu cầu tư vấn có bối cảnh.**

Giá trị riêng của sản phẩm nằm ở việc kết nối công trình, hình ảnh thực tế, nội dung xưởng và nhu cầu khách; không phải một CRM tổng quát hoặc hệ thống bóc tách BOQ. Trọng tâm mô hình là bài hồ sơ xuất bản có kiểm soát và yêu cầu tư vấn giữ đúng thông tin khách đã cung cấp.

### A.2 Supporting và Generic Domains

| Phân loại | Domain | Lý do |
|---|---|---|
| Core | Showcase Publishing | Hồ sơ, nội dung thương hiệu và tiêu chuẩn công khai của KGX |
| Supporting | Inquiry Management | Tiếp nhận nhu cầu (`interestedService` `OD-03=B`), Inbox hai trạng thái + `1` `adminNote` *(snapshot khái toán: DEFERRED POST-MVP)* |
| Supporting *(DEFERRED POST-MVP — `OD-01=C`)* | Budget Estimation | Đã hoãn hoàn toàn khỏi MVP theo `OD-01=C` *(chỉ giữ bảng DB dự phòng; mô hình domain giữ để tham khảo sau MVP)* |
| Supporting | Media Management | Quản lý ảnh sẵn sàng, ngữ cảnh sử dụng và quyền phục vụ |
| Supporting | Content Import | CSV v2 (`24` cột) + Bulk API (`serviceToken`, `OD-02=B`) tạo nháp có kiểm tra và retry an toàn |
| Generic | Identity & Access | Một Admin, session và quyền quản trị |
| Generic | Notification Delivery | Gửi email tin cậy, retry và trạng thái gửi |

Backup, logging, storage adapter, image processing engine và job scheduling là năng lực kỹ thuật xuyên suốt, không tạo business domain riêng chỉ vì có code hoặc bảng dữ liệu.

### A.3 Domain Glossary — Ubiquitous Language

| Thuật ngữ | Ý nghĩa thống nhất |
|---|---|
| Project / Hồ sơ | Một bài giới thiệu công trình hoặc nội dung quảng cáo theo mẫu chung; không phải dự án quản lý tiến độ thi công |
| ProjectId | Danh tính ổn định; dùng cho liên kết nội bộ, không đổi khi sửa slug |
| ProjectCode | Mã hồ sơ unique, khác ID và slug |
| Slug | Đoạn URL công khai có thể sửa; không phải danh tính domain |
| Draft / Bản nháp | Bài nội bộ, không được public route/API/Media phục vụ nếu không có tham chiếu public khác |
| Published / Xuất bản | Bài đủ điều kiện công khai và được Admin cho xuất hiện |
| Publication eligibility | Tập điều kiện có thể xuất bản; không đồng nghĩa chỉ kiểm tra một trường status |
| Homepage Section | Một phần bố cục cố định với nội dung có cấu trúc; không phải page builder |
| Media Asset | Ảnh nguồn được quản lý và metadata/trạng thái xử lý |
| Variant | Bản ảnh phục vụ theo profile; không phải một ảnh nghiệp vụ độc lập |
| Ready | Các biến thể bắt buộc đã tồn tại và metadata hợp lệ |
| Public reference | Tham chiếu hiện hành từ bài xuất bản hoặc section hiển thị, làm cơ sở quyền phục vụ ảnh |
| Lead / Inquiry | Một lần khách gửi nhu cầu tư vấn; không phải tài khoản khách hàng hoặc hợp đồng |
| New / Mới | Lead chưa được Admin đánh dấu đã xử lý |
| Processed / Đã xử lý | Admin đã xử lý theo cách làm bên ngoài hệ thống; không khẳng định won/lost hoặc đã ký hợp đồng |
| Estimate *(DEFERRED POST-MVP — `OD-01=C`)* | Kết quả ngân sách tham khảo tại một thời điểm *(hoãn khỏi MVP)* |
| Estimate Snapshot *(DEFERRED POST-MVP — `OD-01=C`)* | Bản lưu bất biến của thông số, số tiền và ngữ cảnh cấu hình khách đã thấy *(hoãn khỏi MVP)* |
| Estimate Proof *(DEFERRED POST-MVP — `OD-01=C`)* | Chứng cứ kỹ thuật do server tạo để chống sửa snapshot; không phải entity nghiệp vụ *(hoãn khỏi MVP)* |
| Formula Key *(DEFERRED POST-MVP — `OD-01=C`)* | Tên mô hình công thức được code hỗ trợ; không phải code nhập từ Admin *(hoãn khỏi MVP)* |
| Configuration Revision *(DEFERRED POST-MVP — `OD-01=C`)* | Dấu nhận diện lần sửa cấu hình, phục vụ concurrency và duyệt; không phải bảng lịch sử giá *(hoãn khỏi MVP)* |
| Approved Revision *(DEFERRED POST-MVP — `OD-01=C`)* | Revision cấu hình đã được Admin duyệt; chỉ có hiệu lực khi khớp revision hiện tại *(hoãn khỏi MVP)* |
| Save & Approve Enable *(DEFERRED POST-MVP — `OD-01=C`)* | Lưu, validate, duyệt revision mới và bật khái toán atomically *(hoãn khỏi MVP)* |
| Import Batch / Row | Một lần nhập CSV v2 hoặc Bulk API (`serviceToken`, `OD-02=B`) và từng dòng dữ liệu thuộc lần đó |
| Notification | Một thông báo email cho Admin; trạng thái gửi độc lập với trạng thái xử lý lead |

Không dùng các trạng thái sales funnel cũ hoặc “đồng bộ 2 chiều tức thì” để suy ra workflow/realtime ngoài phạm vi.

## B. Strategic Design

### B.1 Bounded Contexts và quyền sở hữu

| Context | Sở hữu | Không sở hữu | Module SDD |
|---|---|---|---|
| Publishing | Project, Category, HomepageSection, điều kiện công khai và nội dung SEO | Binary/variants ảnh, PII lead | Content |
| Media | Asset, variants, readiness và phục vụ nguồn/ảnh | Quyết định một bài có xuất bản hay không | Media |
| Inquiry | Lead, trạng thái Inbox, `interestedService`, `adminNote` *(EstimateSnapshot: DEFERRED POST-MVP — `OD-01=C`)* | Công thức tính, email delivery | Contact |
| Estimation *(DEFERRED POST-MVP — `OD-01=C`)* | *(Hoãn khỏi MVP — tham khảo sau MVP:)* Cấu hình hiện hành, điều kiện duyệt/bật và tính tham khảo | Sửa snapshot đã lưu trên lead | Estimator *(DEFERRED)* |
| Import | Batch/Row, validation report, kết quả nhập | Viết thẳng bảng Project để bỏ qua rule | Import |
| Identity | Admin và session | Role matrix nhiều người | Identity |
| Notification | Notification job, attempt/lease, provider outcome | Lead status hoặc kết luận khách đã được tư vấn | Notification |

`Public Showcase` và `Admin Workspace` là hai giao diện đọc/ghi của cùng domain, không tách thành bounded contexts có dữ liệu nhân đôi.

### B.2 Context Map

```mermaid
flowchart LR
    ID[Identity] -->|authenticated actor| PUB[Publishing]
    ID -->|authenticated actor| IMP[Import]
    ID -->|authenticated actor| INQ[Inquiry]
    ID -->|authenticated actor| EST[Estimation]
    ID -->|authenticated actor| MED[Media]
    IMP -->|create draft command| PUB
    IMP -->|ingest and resolve media| MED
    PUB -->|readiness query| MED
    MED -->|public-reference authorization query| PUB
    EST -->|validated estimate contract| INQ
    INQ -->|notification request after durable commit| NOT[Notification]
    PUB -->|source ProjectId| INQ
```

Mũi tên chỉ hợp đồng logic hoặc hướng cung cấp dữ liệu, không đồng nghĩa HTTP call giữa services. *(`EST[Estimation]` trên sơ đồ thuộc phạm vi `DEFERRED POST-MVP — OD-01=C`, giữ lại để bảo toàn kiến trúc tham khảo.)*

### B.3 Relationships Between Contexts

- **Publishing ↔ Media:** hợp tác qua hợp đồng nhỏ `MediaReadiness` và `PublicReferencePolicy`. Publishing sở hữu việc công khai, Media sở hữu ảnh có dùng được không. Không có shared domain model toàn cục; application coordinator bảo vệ transaction liên quan. Hai hướng query không được triển khai thành vòng lặp gọi đệ quy.
- **Import → Publishing:** Import sử dụng cùng command tạo nháp như form viết tay. Cột CSV được ánh xạ qua lớp chuyển đổi; định dạng CSV không trở thành cấu trúc Project bên trong.
- **Import → Media:** nguồn URL/ID được chuyển thành MediaId được kiểm tra. Download/storage là adapter, không làm Publishing hiểu HTTP hoặc object keys.
- **Estimation → Inquiry *(DEFERRED POST-MVP — `OD-01=C`)*:** *(Tham khảo sau MVP)* hợp đồng snapshot có schema version, server xác thực tại ranh giới. Inquiry lưu bản riêng bất biến; không giữ FK bắt buộc tới cấu hình hiện hành để tái tính về sau.
- **Publishing → Inquiry:** chỉ truyền ProjectId hợp lệ làm nguồn liên hệ; không dùng slug mutable làm FK, không cho public request dò bài nháp.
- **Inquiry → Notification:** application transaction tạo Lead và durable notification request cùng lúc; Notification xử lý sau commit. Không yêu cầu broker hoặc distributed transaction.
- **Identity → các use cases Admin:** xác thực trước application command. Entity Project/Lead không cần biết cookie/CSRF hoặc password hash.
- **Provider integrations:** EmailSender, ImageProcessor và MediaStore là adapter chống phụ thuộc provider; SDK của provider không lan vào entities/value objects.

### B.4 Integration contracts tối thiểu

| Contract | Dữ liệu/ý nghĩa | Bảo đảm |
|---|---|---|
| MediaReadiness | MediaId, READY, metadata, alt availability | Không cho publish cover chưa sẵn sàng |
| PublicReferencePolicy | MediaId có còn tham chiếu public hiện tại không | Kiểm tra quyền trước phục vụ ảnh |
| CreateImportedDraft | BatchId/RowId, normalized content, MediaIds | Cùng rule nháp như nhập tay, không overwrite |
| ValidatedEstimate *(DEFERRED POST-MVP — `OD-01=C`)* | Inputs, amount, formula key, config snapshot/fingerprint, thời điểm | *(Tham khảo sau MVP)* Đúng kết quả khách đã thấy, không tin client amount |
| ContactNotificationRequest | LeadId, notification dedupe key | Lưu bền vững cùng Lead trước khi gửi email |

Chi tiết DTO, serialization và transport dành cho TDD. Không dùng class entity của context này như DTO public của context khác.

## C. Tactical Design

### C.1 Aggregate roots, entities và consistency boundaries

| Aggregate root | Entities/thành phần bên trong | Invariants chính | Logical tables SDD |
|---|---|---|---|
| Project | Thông tin bài, ProjectMedia placements, metadata xuất bản | Slug/code unique, publication eligibility, cardinality cover/comparator, revision | projects, project_media |
| HomepageSection | Structured content và Media/Project references của section | Section key/schema cố định; references khớp nội dung; hero chỉ dùng Project public | homepage_sections, homepage_media_refs, homepage_project_refs |
| MediaAsset | Source metadata, MediaVariants | READY chỉ khi profiles bắt buộc tồn tại; nguồn private, key bất biến | media_assets, media_variants |
| Lead | ContactDetails (`interestedService`), trạng thái xử lý, `adminNote` *(optional EstimateSnapshot: DEFERRED POST-MVP — `OD-01=C`)* | Contact hợp lệ, trạng thái hai giá trị, `adminNote <= 500` *(snapshot bất biến nếu kích hoạt sau MVP)* | leads *(lead_estimates dự phòng)* |
| EstimatorSettings *(DEFERRED POST-MVP — `OD-01=C`)* | Config, revision, approval và enabled *(hoãn khỏi MVP)* | *(Tham khảo sau MVP)* Enabled đòi config hợp lệ/được hỗ trợ và approved revision khớp | estimator_settings *(bảng dự phòng)* |
| ImportBatch | Batch metadata, validation summary, liên kết rows | Confirm chỉ sau validation; input immutable sau confirm | import_batches |
| ImportRow | Một normalized payload, row outcome, created ProjectId | Một row tạo tối đa một Project, retry không overwrite | import_rows |
| NotificationTask | Delivery state và retry metadata | Không thay đổi Lead; outcome không đồng nghĩa khách được xử lý | background_jobs loại contact notification |
| AdminAccount | Email, identity_issuer + identity_subject (Cloudflare Access + IdP MFA theo TD-02), trạng thái | Một active Admin; không public signup; không có password nội bộ | admin_users |
| AdminSession | Token identity/expiry/revocation | Chỉ phiên còn hiệu lực được dùng | sessions |

ImportRow tách consistency boundary với ImportBatch để không load/lock 500 dòng cho mỗi bước; transaction tạo Project và đánh dấu Row success phải atomic. Batch summary có thể tính từ rows; không dùng summary làm nguồn quyết định row đã được tạo hay chưa.

Các quan hệ Gallery, Homepage references và MediaVariants là thành phần thuộc root, không có use case cho client sửa bảng con độc lập. NotificationTask là mô hình ứng dụng cho generic delivery; image/import jobs chỉ là durable work records, không ép chung thành domain entity khổng lồ.

Category là reference data theo code của năm loại hình đã duyệt. Không thêm quản trị taxonomy động vào MVP. AuditEntry là bản ghi kiểm toán, không phải aggregate cần business behavior riêng.

### C.2 Value Objects

| Value Object | Quy tắc / vai trò |
|---|---|
| ProjectId / MediaId / LeadId / BatchId / RowId | Typed identity, không trộn ID giữa các context |
| ProjectSlug | Chuẩn hóa cú pháp; uniqueness được kiểm tra qua repository và DB; không tự tạo redirect |
| ProjectCode | Mã hồ sơ chuẩn hóa, unique; khác slug |
| ProjectStatus | DRAFT hoặc PUBLISHED |
| ProjectDimensions | Diện tích/năm nếu có; không bịa dữ liệu cho bài quảng cáo |
| MediaPlacement | MediaId, usage, order, contextual alt; gallery khác cover/before/after |
| SafeContentDocument | Rich text theo schema/allowlist, không HTML/JS tùy ý |
| ContactDetails | Họ tên, normalized phone, email/region/message tùy chọn |
| MoneyVND *(DEFERRED POST-MVP — `OD-01=C`)* | Giá trị hữu hạn, không âm khi hợp lệ; xử lý làm tròn theo công thức được duyệt, không tự đặt phép tính *(hoãn khỏi MVP)* |
| EstimateInputs *(DEFERRED POST-MVP — `OD-01=C`)* | Chỉ các lựa chọn/giới hạn được config hỗ trợ *(hoãn khỏi MVP)* |
| EstimateSnapshot *(DEFERRED POST-MVP — `OD-01=C`)* | Inputs, MoneyVND, breakdown tùy chọn, disclaimer, công thức, configuration snapshot/fingerprint và thời điểm *(hoãn khỏi MVP)* |
| ConfigurationRevision *(DEFERRED POST-MVP — `OD-01=C`)* | Optimistic concurrency và gắn approval; không chứa lịch sử giá *(hoãn khỏi MVP)* |
| ImportSourceReference | MediaId hoặc nguồn HTTPS URL qua validation policy |
| RowValidationReport | Lỗi theo field/row và trạng thái kiểm tra ảnh |
| IdempotencyKey + RequestFingerprint | Phân biệt retry cùng request với key bị dùng lại cho payload khác |

Không coi mọi string là một class riêng nếu không có quy tắc hoặc lợi ích type safety rõ. Money rounding và phone normalization chi tiết phải được TDD đặc tả và kiểm thử.

### C.3 Domain Services và Application Services

**Domain services/policies:**

- `PublicationPolicy`: đánh giá nội dung và references đã được resolve; không tự gọi CDN hoặc resize ảnh.
- `HomepageReferencePolicy`: kiểm tra hero/featured chỉ tham chiếu hồ sơ public, refs khớp section.
- `EstimateCalculator` *(DEFERRED POST-MVP — `OD-01=C`)*: chọn implementation theo formula key đã hỗ trợ; config/inputs hợp lệ mới tính. Đã hoãn hoàn toàn khỏi MVP.
- `EstimatorApprovalPolicy` *(DEFERRED POST-MVP — `OD-01=C`)*: xác định config đủ để duyệt/bật; hỗ trợ thao tác atomic (chỉ áp dụng khi mở CR sau MVP).
- `ImportValidationPolicy`: kiểm tra mapping, field và duplicate; không tải ảnh trong domain policy.

**Application services/coordinators:**

- Publish/UpdateProject phối hợp Project, Media readiness và Homepage references trong consistency boundary phù hợp.
- SubmitInquiry xác thực proof, idempotency và lưu Lead + notification request cùng transaction.
- Confirm/ProcessImport kiểm tra batch, điều phối ingestion và tạo nháp qua Publishing.
- MediaIngestion điều phối upload/download, scan/decode/resize, DB state và storage compensation.
- NotificationDispatcher claim job, gọi EmailSender, lưu retry/outcome.

Các chi tiết HTTP, session, CSRF, network, hashing, storage key, backoff và transaction API không phải domain service.

### C.4 Repositories

| Repository/port | Trách nhiệm |
|---|---|
| ProjectRepository | Load/save root, kiểm tra slug/code, expected revision |
| HomepageSectionRepository | Load/save section và refs atomically |
| MediaAssetRepository | Trạng thái, variants metadata và references cần kiểm tra |
| LeadRepository | Tạo Lead; đọc/đổi trạng thái + `adminNote`; idempotency lookup *(snapshot khái toán: DEFERRED POST-MVP — `OD-01=C`)* |
| EstimatorSettingsRepository *(DEFERRED POST-MVP — `OD-01=C`)* | *(Tham khảo sau MVP)* Singleton config, approval, atomic expected revision update |
| ImportBatchRepository / ImportRowRepository | Batch preview/confirm, row outcomes và dedupe |
| NotificationTaskRepository | Durable pending request, lease và delivery result |
| AdminAccountRepository / SessionStore | Ánh xạ danh tính ngoài (issuer/subject), active account, session lifecycle |

Không yêu cầu generic base repository. Public read models, danh sách Inbox, grid công trình và import preview có thể dùng query service đọc trực tiếp projection/SQL được kiểm soát; không cần hydrate aggregate để chỉ hiển thị bảng.

Repository không tự gửi email hoặc publish ảnh. Application transaction/unit-of-work là port phải map được sang atomic primitives của DB ứng viên; TDD/sandbox chứng minh, không giả định mọi vendor có cùng API.

### C.5 Domain Events — dùng có mục đích

| Event logic | Khi phát sinh | Cách sử dụng trong MVP |
|---|---|---|
| InquiryReceived | Lead/snapshot đã được chấp nhận | Ý nghĩa nghiệp vụ của durable notification request; lưu cùng transaction, gửi sau commit |
| ProjectPublished / ProjectUnpublished | Status chuyển thành công | Audit và kiểm chứng public references; updates bắt buộc thực hiện trong transaction, không đợi handler async |
| ProjectSlugChanged | Slug mới khác slug cũ được lưu | Audit thay đổi URL; không sinh redirect |
| EstimatorConfigurationSaved *(DEFERRED POST-MVP — `OD-01=C`)* | Config được commit *(sau MVP)* | Audit và revision/approval consistency |
| EstimatorEnabled / EstimatorDisabled *(DEFERRED POST-MVP — `OD-01=C`)* | Công tắc thay đổi thành công *(sau MVP)* | Audit; không làm sửa snapshot lịch sử |

Không tạo bảng domain_events bắt buộc hoặc phát mọi event lên broker. Domain events có thể là kết quả use case nội bộ. Chỉ `InquiryReceived` cần durable downstream work trong MVP; bảng background_jobs đã đáp ứng outbox purpose. Không thêm event handler gửi email trực tiếp trước commit.

Audit và refs cần nguyên tử với thay đổi phải được cập nhật đồng bộ; event log không thay thế nguồn dữ liệu nghiệp vụ.

## D. Business Logic

### D.1 Business Rules và Invariants

| ID | Quy tắc domain | Nơi bảo vệ | Nguồn |
|---|---|---|---|
| DR-P01 | Public chỉ đọc Project PUBLISHED; draft/nonexistent cùng public 404 | Public query + PublicationPolicy | BR-03, FR-01/13; SDD B.2, D.3 |
| DR-P02 | Publish đòi title, slug, code, category, ≥ 1 ServiceCode, summary, cover READY có alt, ≥ 1 ảnh GALLERY READY có alt; body, location, area, year tùy chọn; không bịa | Project + PublicationPolicy | FR-02/04; SDD D.3; CR-BW-03 |
| DR-P09 | ServiceCode là tập đóng 3 mã (`thiet-ke-kien-truc`, `thiet-ke-noi-that`, `thi-cong`); mỗi Project có 1..3 mã, không trùng | Project + ServiceCode | BW-DEC-03; CR-BW-01 |
| DR-P03 | Update bài đang public phải tiếp tục đáp ứng publication eligibility; dữ liệu không hợp lệ không commit public state hỏng | UpdateProject coordinator | BR-03; SDD D.3, E.1 |
| DR-P04 | Slug/code unique trên nháp lẫn public; DB constraint là lớp chống race cuối | ProjectRepository + DB | SDD D.3–D.4 |
| DR-P05 | Slug đã public được sửa, cảnh báo ảnh hưởng URL; không redirect và không khóa vĩnh viễn | UpdateProject + UI | Điều chỉnh SDD H.1 #5 |
| DR-P06 | Liên kết nội bộ dùng ProjectId; URL/canonical/sitemap dùng slug hiện hành | Query/render | SDD D.3 |
| DR-P07 | Có tối đa một cover/before/after; comparator cần đủ cặp | Project | FR-03/07; SDD D.3 |
| DR-P08 | Không gỡ xuất bản Project đang làm hero/featured nếu chưa bỏ/thay refs trong cùng thao tác | Publishing coordinator | SDD C.3, D.3 |
| DR-H01 | Section type/layout cố định, nội dung validate theo schema (gồm Hero `slides[{mediaId, alt}]` có thứ tự, ảnh READY có alt, và Contact `zaloUrl` `https://`); refs khớp `homepage_media_refs` trong cùng thao tác | HomepageSection | FR-05; SDD C.3, D.1; CR-BW-04/05 |
| DR-M01 | Asset READY chỉ sau khi variants bắt buộc tồn tại; original riêng tư | MediaAsset + ingestion | FR-07; SDD B.6, E.3 |
| DR-M02 | Public ảnh khi có ít nhất một tham chiếu public hiện hành; draft-only ảnh bị chặn | PublicReferencePolicy + gateway | BR-03; SDD B.6.2 |
| DR-M03 | Không xóa asset đang được dùng; sửa ảnh tạo asset/variant mới, không overwrite bytes dưới key cũ | Media application | SDD B.6.2 |
| DR-M04 | Ân hạn GC 7 ngày tính liên tục kể từ lần thay đổi cuối của mọi tham chiếu nội dung (`project_media`, `homepage_media_refs`) hoặc `asset_work_pins`; `backup_asset_pins` chỉ giữ, không khởi động lại ân hạn | MediaAsset + GC policy | CR-RG-03 (ISSUE-03) |
| DR-I01 | Lead bắt buộc tên/phone hợp lệ; `interestedService` (`ServiceCode`), `message`, `email`, `region` tùy chọn | ContactDetails | FR-08; SDD D.4; OD-03=B |
| DR-I02 | Cùng key/payload trả cùng receipt; cùng key khác payload conflict | SubmitInquiry + unique constraint | SDD E.2 |
| DR-I03 | Phone không unique; không merge nhiều yêu cầu theo số điện thoại | LeadRepository | SDD D.3 |
| DR-I04 | Lead + notification request commit cùng nhau trước success *(snapshot khái toán nếu có chỉ áp dụng sau MVP — `OD-01=C`)* | SubmitInquiry transaction | BR-06, FR-10; SDD E.2 |
| DR-I05 | *(DEFERRED POST-MVP — OD-01=C)* Snapshot đã lưu không sửa/tính lại từ giá hiện tại | Lead | BR-09; SDD E.5 |
| DR-I06 | NEW ↔ PROCESSED; processed_at nhất quán; tối đa 1 `adminNote` ≤ 500 ký tự (xóa cùng PII, cấm lọt email/log/audit); không tự suy ra sales outcome | Lead | FR-09; SDD D.3; CR-BW-02 |
| DR-E01 | *(DEFERRED POST-MVP — OD-01=C)* OFF không tính mới; ON chỉ khi formula được hỗ trợ, config đủ và approval khớp revision | EstimatorSettings | BR-08, FR-11/12; SDD D.3 |
| DR-E02 | *(DEFERRED POST-MVP — OD-01=C)* Save tài chính chưa duyệt tăng revision, bỏ approval và OFF | EstimatorSettings | SDD H.1 #7 |
| DR-E03 | *(DEFERRED POST-MVP — OD-01=C)* Save & Approve Enable validate/lưu/duyệt/bật cùng transaction; thất bại giữ trạng thái cũ | EstimatorSettings + transaction | Điều chỉnh SDD H.1 #7 |
| DR-E04 | *(DEFERRED POST-MVP — OD-01=C)* Kết quả tham khảo, không mặc định ±8%, tỷ trọng hoặc khấu trừ từ mockup | EstimateCalculator | BR-07; SDD E.5 |
| DR-E05 | *(DEFERRED POST-MVP — OD-01=C)* Chỉ nhận snapshot từ proof hợp lệ; proof cũ còn hạn vẫn dùng khi giá đổi/OFF; hết hạn/sai phải báo rõ | Inquiry boundary | SDD E.5 |
| DR-C01 | CSV v2 (24 cột) và Bulk API (`serviceToken`) chỉ tạo bài DRAFT mới qua `validate → confirm`; không overwrite kể cả retry | Import + Publishing | BR-05; SDD E.4; OD-02=B |
| DR-C02 | Preview có lỗi chặn confirm; confirm kiểm tra lại xung đột | ImportBatch | FR-06; SDD D.4, E.4 |
| DR-C03 | Batch confirmed không sửa input; row thành công gắn một ProjectId duy nhất | ImportRow | SDD E.4 |
| DR-C04 | Create Project + row success atomic; download/resize ngoài write transaction | Import coordinator | SDD E.4 |
| DR-N01 | Email lỗi không đổi Lead status và không mất lead; retry quan sát được | NotificationTask | FR-10; SDD E.2 |
| DR-A01 | Chỉ Human Admin hợp lệ thực hiện toàn bộ command nội bộ; Service Token (`OD-02=B`) chỉ được thao tác trên cụm Bulk Import thuộc chính `service_token_id` của mình; preview không public | Identity boundary | FR-13; SDD B.4; OD-02=B |

DR-P03 làm rõ điều kiện xuất bản đã duyệt, không thêm workflow revision: khi Admin cần nội dung chưa đủ chuẩn, lưu dưới DRAFT bằng thao tác rõ ràng thay vì giữ trạng thái PUBLISHED không hợp lệ.

### D.2 State Transitions

**Project**

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Create / Import
    DRAFT --> DRAFT : Save incomplete content
    DRAFT --> PUBLISHED : Publish [eligible]
    PUBLISHED --> PUBLISHED : Save eligible changes / change slug with warning
    PUBLISHED --> DRAFT : Unpublish [homepage refs reconciled]
```

Sửa public có hiệu lực sau commit; không có bản draft song song cho cùng bài. Đổi slug không tạo bài mới. Không giữ bảng redirect/reserved historical slugs; uniqueness chỉ áp dụng slug đang dùng theo baseline. Link cũ có thể 404 hoặc trỏ bài khác nếu slug đó được sử dụng lại về sau; cảnh báo phải không hứa giữ link cũ.

**EstimatorSettings — trạng thái suy ra từ fields *(DEFERRED POST-MVP — `OD-01=C`; tham khảo sau MVP)***

| Tình huống | Kết quả |
|---|---|
| Chưa có formula/config đủ | OFF, chưa đủ điều kiện duyệt |
| Save draft cấu hình tài chính | Revision mới, approval cleared, OFF |
| Save & Approve Enable hợp lệ | Revision mới được duyệt, ON; không lộ OFF trung gian |
| Save & Approve Enable không hợp lệ hoặc conflict | Không commit, giữ config/approval/enabled trước request |
| Disable | OFF, không thay snapshot hoặc cấu hình tài chính |
| Enable cấu hình hiện tại | Chỉ ON nếu approved revision còn khớp và config hợp lệ |

Trạng thái “chưa cấu hình/chưa duyệt/đang bật/đã tắt” là UI projection; không cần lưu enum thứ hai có thể mâu thuẫn với enabled/revision. Save draft cho phép thiếu giá trị nghiệp vụ nhưng vẫn phải đúng cấu trúc và giới hạn an toàn; payload hỏng/schema sai bị từ chối, không commit.

**Lead:** `NEW → PROCESSED → NEW`; notification state không nằm trong state machine này.

**Media:** `PENDING → PROCESSING → READY | FAILED`; retry `FAILED → PENDING`. Asset đang được sử dụng không tự chuyển khỏi READY chỉ do một job khác thất bại; thay ảnh dùng asset mới.

**Import:** `UPLOADED → VALIDATED | INVALID`; `VALIDATED → CONFIRMED → PROCESSING → COMPLETED | FAILED`. Row `PENDING → PROCESSING → SUCCEEDED | FAILED`; retry row failed trong confirmed batch dùng cùng payload. Lỗi một phần phải được biểu diễn bằng row outcomes và counts; không ghi “mọi dòng thành công” chỉ vì batch đã kết thúc.

**Notification:** `PENDING → RUNNING → SUCCEEDED | RETRY_WAIT | FAILED`; hết lease cho phép claim lại, attempts/retry phải được giới hạn theo SDD. SUCCEEDED chỉ nghĩa provider đã chấp nhận, không chứng minh người nhận đã đọc hoặc email vào inbox.

### D.3 Validation Rules và Domain Exceptions

Domain validation kiểm tra giá trị/nghiệp vụ; application layer kiểm tra quyền, proof, idempotency và optimistic concurrency; DB constraints bảo vệ race. Một lớp không thay thế lớp còn lại.

| Exception / result code logic | Khi xảy ra | Xử lý mong muốn |
|---|---|---|
| PublicationRequirementsNotMet | Thiếu nội dung/cover/alt hoặc comparator không đủ | Lỗi theo trường, không publish |
| DuplicateProjectSlug / DuplicateProjectCode | Trùng giá trị hiện hành | Conflict; không auto-rename |
| RevisionConflict | Một tab/process khác đã sửa root | Giữ input client, tải bản mới để đối chiếu |
| HomepageReferenceConflict | Gỡ bài đang làm hero/featured mà chưa thay refs | Yêu cầu sửa refs; không commit một phần |
| MediaNotReady / MediaReferenceInvalid | Asset lỗi, chưa đủ variants hoặc ID không hợp lệ | Chặn publish/row, chỉ rõ ảnh |
| MediaStillReferenced | Yêu cầu xóa ảnh đang dùng | Từ chối; không tạo dangling refs |
| InvalidContactDetails | Thiếu/sai contact | Lỗi field, chưa lưu |
| IdempotencyPayloadConflict | Cùng key khác payload | Không tạo/sửa lead |
| EstimatorUnavailable *(DEFERRED POST-MVP — `OD-01=C`)* | OFF hoặc thiếu điều kiện *(sau MVP)* | Không tạo kết quả giá mới, cung cấp CTA liên hệ |
| EstimatorConfigurationInvalid *(DEFERRED POST-MVP — `OD-01=C`)* | Formula/config không hỗ trợ hoặc không đủ *(sau MVP)* | Không bật; save-and-enable thất bại không làm tắt config cũ |
| InvalidEstimateProof / ExpiredEstimateProof *(DEFERRED POST-MVP — `OD-01=C`)* | Snapshot không xác thực được *(sau MVP)* | Giữ form; cho gửi không snapshot hoặc tính lại nếu ON |
| ImportValidationFailed / ImportPreviewExpired | Batch lỗi hoặc hết hạn | Không confirm; sửa file/validate lại theo SDD |
| ImportRowConflict | Slug/code mới bị chiếm từ lúc preview | Row thất bại rõ ràng, không overwrite |
| Forbidden / SessionExpired | Không có Admin session hợp lệ | Không thực hiện command |

Lỗi provider, timeout, DB busy và storage I/O là infrastructure failures, không gắn nhãn domain exception. TDD sẽ map codes sang HTTP, UI message và retry strategy.

## E. Domain Workflows

### E.1 Commands và Queries

| Context | Commands | Queries |
|---|---|---|
| Publishing | CreateDraft, UpdateProject, PublishProject, UnpublishProject, UpdateHomepageSection | ListPublishedProjects, GetPublishedProjectBySlug, GetAdminProject, PreviewProject, GetHomepage |
| Media | RegisterUpload, IngestRemoteImage, CompleteMediaProcessing, RetryMediaProcessing | ListAdminMedia, GetMediaReadiness, AuthorizeMediaDelivery |
| Import | UploadImportBatch, ValidateImportBatch, ConfirmImportBatch, ProcessImportRow, RetryFailedRows | GetImportPreview, GetImportProgress, GetRowErrors |
| Inquiry | SubmitInquiry, MarkInquiryProcessed, ReopenInquiry | ListInquiries, GetInquiryDetail |
| Estimation *(DEFERRED POST-MVP — `OD-01=C`)* | SaveEstimatorDraft, SaveApproveAndEnableEstimator, EnableEstimator, DisableEstimator *(hoãn sau MVP)* | GetEstimatorAdminConfig, GetPublicEstimatorOptions, CalculateEstimate *(hoãn sau MVP)* |
| Notification | DispatchContactNotification, RetryFailedNotification | GetNotificationStatus |
| Identity | LoginAdmin, LogoutAdmin, RevokeSessions | GetCurrentAdmin |

*(DEFERRED POST-MVP — `OD-01=C`)* `CalculateEstimate` được phân loại query vì không tạo kết quả nghiệp vụ lưu bền vững; việc trả proof không biến nó thành đặt hàng/báo giá. Đã loại khỏi `openapi.json v2.1.0` ở MVP.

### E.2 Use Case — Soạn và xuất bản công trình

**Actor:** Admin. **Nguồn:** BR-03/04, FR-02/04/07; SDD E.1.

1. Xác thực actor; load Project hoặc tạo root DRAFT với identity mới.
2. Chuẩn hóa slug/code và nội dung; resolve Media references, không nhận object key do client gán làm bằng chứng quyền.
3. Save draft cho phép thông tin nghiệp vụ chưa đủ; publish hoặc sửa public phải đạt PublicationPolicy.
4. Nếu đổi slug bài đã từng public, UI cảnh báo URL cũ có thể hỏng; server vẫn kiểm tra uniqueness/revision. Không cần service redirect hoặc thêm bảng lịch sử slug.
5. Commit root, refs và audit cùng consistency boundary phù hợp.
6. Public request tiếp theo đọc slug/nội dung hiện hành; ID trong hero/lead không đổi.

**Thất bại:** validation/conflict không commit. Gỡ public đang được hero tham chiếu cần cung cấp thay thế/bỏ refs trong cùng thao tác, không âm thầm gỡ hero.

### E.3 Use Case — Cập nhật homepage

Admin chọn section key có sẵn → load schema/revision → cập nhật text/contact/Media/Project references → validate layout schema và readiness → transaction lưu nội dung, refs, audit → lần đọc public tiếp hiển thị dữ liệu mới.

Không thêm section type tùy ý; không cho document và reference tables lệch nhau. Section public có ảnh bắt buộc thì chỉ lưu trạng thái hiển thị khi ảnh sẵn sàng.

### E.4 Use Case — Import CSV tạo nháp

```mermaid
sequenceDiagram
    actor A as Admin
    participant I as Import application
    participant M as Media
    participant P as Publishing
    participant DB as Database
    A->>I: Upload và xem trước CSV
    I->>P: Kiểm tra duplicate và rule nháp
    I-->>A: Lỗi từng dòng / preview hợp lệ
    A->>I: Confirm
    I->>DB: Khóa input batch, kiểm tra lại xung đột
    loop Mỗi dòng chưa thành công
        I->>M: Resolve hoặc ingest ảnh ngoài write transaction
        alt Ảnh và dữ liệu hợp lệ
            I->>P: CreateImportedDraft với BatchId/RowId
            P->>DB: Transaction Project + refs + Row success
        else Lỗi runtime
            I->>DB: Lưu Row failed và lỗi an toàn
        end
    end
    I-->>A: Tổng hợp thành công/lỗi và link bài nháp
```

Preview có lỗi thì không confirm toàn batch. Lỗi runtime sau confirm được báo theo dòng; retry không sửa payload, không tạo lại dòng thành công và không sửa bài Admin đã chỉnh sau import. Không chạy download hoặc resize trong transaction tạo bài.

### E.5 Use Case — Tiếp nhận liên hệ *(kèm snapshot tùy chọn: DEFERRED POST-MVP — `OD-01=C`)*

1. Public request kiểm tra rate limit, honeypot và ContactDetails (gồm `interestedService` tùy chọn theo `OD-03=B`).
2. Nếu có project source, resolve chỉ identity public phù hợp; không tiết lộ bài nháp.
3. *(DEFERRED POST-MVP — `OD-01=C`; không áp dụng ở MVP `v2.1.0`)* Nếu kích hoạt khái toán sau MVP và có estimate proof, xác thực nguyên vẹn/thời hạn rồi chuyển thành EstimateSnapshot; không tin số tiền client nhập và không tính lại âm thầm bằng config hiện hành.
4. Kiểm tra idempotency key/fingerprint. Nếu request trước đã commit cùng payload, trả receipt cũ.
5. Transaction tạo Lead NEW, optional snapshot và NotificationTask pending cùng dedupe key.
6. Commit thành công mới trả receipt. Provider gửi email sau đó.
7. Admin đọc snapshot đã lưu, không join cấu hình hiện tại để thay số tiền lịch sử.

Lead và NotificationTask là hai aggregate nhưng cùng transaction application trong modular monolith vì đây là invariant đã duyệt. Không ép quy tắc “mỗi transaction đúng một aggregate” làm mất bảo đảm này.

### E.6 Use Case — Lưu & Duyệt bật ngay *(DEFERRED POST-MVP — `OD-01=C`; tham khảo sau MVP)*

```mermaid
sequenceDiagram
    actor A as Admin
    participant UI as Estimator form
    participant S as Application
    participant C as EstimatorSettings
    participant DB as Database
    A->>UI: Lưu & Duyệt bật ngay
    UI->>S: Candidate config + expected revision
    S->>C: Validate cấu trúc, formula hỗ trợ, dữ liệu đầy đủ
    alt Không hợp lệ
        C-->>S: Field/domain errors
        S-->>UI: Không lưu; trạng thái cũ còn nguyên
    else Hợp lệ
        S->>DB: Transaction check revision
        S->>C: Lưu revision mới + approve + enabled true
        S->>DB: Persist root + audit
        DB-->>S: Commit hoặc conflict/rollback
        S-->>UI: Kết quả đúng trạng thái đã commit
    end
```

Không triển khai bằng ba request rời “save → approve → enable”: tab đóng hoặc request lỗi giữa chừng có thể để công cụ tắt. Nếu Admin chọn **Lưu bản cấu hình** thay vì nút kết hợp, thay đổi tham số tài chính được lưu nhưng công cụ OFF/chưa duyệt theo baseline.

Config formula chưa có thì chỉ có thể lưu draft hợp lệ về cấu trúc; không cho bypass bằng nút kết hợp. Snapshot proof còn hạn trước khi OFF/thay giá vẫn được tiếp nhận như lịch sử; không cho dùng để yêu cầu tính mới.

### E.7 Use Case — Xử lý Inbox và email độc lập

Admin mở Lead → xem contact/snapshot → gọi khách ngoài hệ thống → MarkInquiryProcessed → ghi status/processed_at và audit. ReopenInquiry đưa về NEW. Không tự gửi lại thông báo chỉ vì chuyển status.

Notification runner claim durable task bằng lease → gửi email chứa receipt/thời điểm/link Inbox, hạn chế PII → lưu provider reference/success hoặc retry. Nếu provider timeout sau khi nhận, có thể gửi trùng; hỗ trợ provider idempotency khi có, không hứa exactly-once. Email thất bại không chuyển Lead sang trạng thái thất bại.

### E.8 Cross-aggregate consistency và failure recovery

| Thao tác | Phải atomic | Ngoài transaction / recovery |
|---|---|---|
| Save/Publish Project | Nội dung/status/revision, placements, ảnh hưởng Homepage refs, audit | Readiness và public-reference checks phải được bảo vệ trước race bằng cơ chế DB phù hợp |
| Save HomepageSection | Document + reference tables + revision + audit | Không commit refs một phía |
| SubmitInquiry | Lead + snapshot + notification task + idempotency record tương ứng | Email sau commit, retry cùng receipt |
| CreateImportedDraft | Project + Media refs + ImportRow outcome | Tải/resize ảnh trước; batch retry theo row |
| SaveApproveAndEnableEstimator *(DEFERRED POST-MVP — `OD-01=C`)* | *(Tham khảo sau MVP)* Config + revision + approval + enabled + audit | Không có public OFF trung gian; conflict rollback |
| CompleteMediaProcessing | Metadata variants + READY sau khi objects tồn tại | DB/storage không atomic: retry keys bất biến, cleanup orphan có thời gian chờ |

Trong MVP không có hard-delete bài hoặc media đang tham chiếu; điều này giúp giới hạn race READY/public-reference. TDD phải đặc tả cách khóa/conditional updates/transaction phù hợp A/B và chứng minh invariant, không chỉ kiểm tra ở UI.

## F. Domain Verification Scenarios

Đây là bộ kịch bản kiểm chứng domain (`DV-01..26`; riêng `DV-11..16` thuộc phạm vi `DEFERRED POST-MVP — OD-01=C`, không yêu cầu trong MVP); trạng thái nghiệm thu thực tế theo `DEFINITION_OF_DONE.md`.

| ID | Given / When / Then rút gọn | Quy tắc |
|---|---|---|
| DV-01 | Bài DRAFT; visitor mở slug/API/ảnh draft-only → không nhận nội dung nội bộ | DR-P01, DR-M02 |
| DV-02 | Publish thiếu cover/alt hoặc ảnh PROCESSING → lỗi rõ, vẫn DRAFT | DR-P02, DR-M01 |
| DV-03 | Bài public đủ dữ liệu; sửa slug hợp lệ sau cảnh báo → cùng ProjectId, URL/canonical mới, không redirect cũ | DR-P05/06 |
| DV-04 | Hai request lấy cùng slug → chỉ một commit, request còn lại conflict | DR-P04 |
| DV-05 | Bài public bị sửa thành thiếu dữ liệu bắt buộc → không commit trạng thái public hỏng | DR-P03 |
| DV-06 | Gỡ bài đang ở hero mà chưa thay ref → reject; thao tác kèm thay ref hợp lệ → commit cả hai | DR-P08 |
| DV-07 | Một ảnh dùng chung cho bài public và draft → vẫn public; mất tham chiếu public cuối → request public mới bị chặn | DR-M02 |
| DV-08 | Cùng contact key/payload gửi lại sau timeout → một Lead, một notification task, cùng receipt | DR-I02/04 |
| DV-09 | Cùng phone với request key mới → cho tạo nhu cầu mới; cùng key khác payload → conflict | DR-I02/03 |
| DV-10 | Email provider lỗi → Lead vẫn NEW và đọc được; task retry/failed quan sát được | DR-I04, DR-N01 |
| DV-11 | *(DEFERRED POST-MVP — `OD-01=C`)* Sửa giá hiện tại → snapshot Lead cũ giữ nguyên; proof cũ còn hạn vẫn lưu đúng số đã thấy | DR-I05, DR-E05 |
| DV-12 | *(DEFERRED POST-MVP — `OD-01=C`)* Công cụ ON; save draft tài chính → revision mới, OFF, mất duyệt | DR-E02 |
| DV-13 | *(DEFERRED POST-MVP — `OD-01=C`)* Công cụ ON/OFF; save-and-enable hợp lệ → revision mới được duyệt và ON atomically | DR-E03 |
| DV-14 | *(DEFERRED POST-MVP — `OD-01=C`)* Save-and-enable invalid/stale revision/DB failure → config/enabled cũ không đổi | DR-E03 |
| DV-15 | *(DEFERRED POST-MVP — `OD-01=C`)* Chưa có formula → không thể bật; public vẫn gửi form không snapshot | DR-E01/04 |
| DV-16 | *(DEFERRED POST-MVP — `OD-01=C`)* Proof sai/hết hạn → lỗi rõ, không lưu amount giả, không mất nội dung form | DR-E05 |
| DV-17 | CSV preview có một dòng lỗi/trùng → không confirm; không ghi bài một phần trong validation | DR-C02 |
| DV-18 | Row import commit rồi runner crash/retry → không tạo bài thứ hai hoặc overwrite bài đã sửa tay | DR-C01/03/04 |
| DV-19 | URL ảnh lỗi sau confirm → row failed rõ, các row đã thành công giữ nguyên | DR-C04 |
| DV-20 | NEW → PROCESSED → NEW → timestamps nhất quán, không đổi email job hoặc snapshot | DR-I06, DR-N01 |
| DV-21 | Update homepage bằng section type/refs không hợp lệ → reject; content và refs cũ nguyên vẹn | DR-H01 |
| DV-22 | Publish thiếu dịch vụ hoặc thiếu ảnh gallery → lỗi rõ, vẫn DRAFT; thiếu body nhưng đủ 6 trường còn lại → publish được | DR-P02 |
| DV-23 | Lọc `category + service` trả đúng phép giao, chỉ bài PUBLISHED | DR-P09 |
| DV-24 | `adminNote` và `interestedService` không xuất hiện trong email/log/audit; xóa Lead thì cả 2 bị xóa sạch | DR-I01, DR-I06 |
| DV-25 | Ảnh từng gắn trang chủ hoặc bị thay qua cập nhật placement không bị dọn trước 7 ngày liên tục; ảnh đang tham chiếu không bao giờ bị dọn | DR-M04 |
| DV-26 | Service Token bulk import tạo DRAFT qua `validate → confirm`, không ghi đè, và bị `403` trên mọi endpoint ngoài cụm import | DR-C01, DR-A01 |
| DV-22 | Session hết hạn → mọi Admin command và preview từ chối, không dựa quyền từ client | DR-A01 |

## G. Traceability và đối chiếu baseline

| Yêu cầu | Context / mô hình | Quy tắc / tình huống | SDD |
|---|---|---|---|
| BR-01, FR-01/02 | Publishing, Project/HomepageSection | DR-P01/02; DV-01/02 | A.1, C.3 |
| BR-02, FR-13 | Identity, AdminAccount/Session | DR-A01; DV-22 | B.4 |
| BR-03, FR-04 | Publishing + Media | DR-P01–08, DR-M02; DV-01–07 | D.3, E.1 |
| BR-04/05, FR-06 | Import → Publishing | DR-C01–04; DV-17–19 | D.4, E.4 |
| FR-03/07 | Project placements + MediaAsset | DR-P07, DR-M01–03 | B.6, C.3 |
| FR-05 | HomepageSection | DR-H01; DV-21 | C.3, D.1 |
| BR-06, FR-08/09/10 | Lead + NotificationTask | DR-I01–06, DR-N01; DV-08–10/20 | E.2 |
| BR-07/08/09, FR-11/12 *(DEFERRED POST-MVP — `OD-01=C`)* | EstimatorSettings + EstimateSnapshot *(dự phòng)* | DR-E01–05; DV-11–16 *(DEFERRED)* | E.5, H.1 #7 |
| BR-10, NFR-08 | Context boundaries và adapter ports | B, C.3–C.4 | B.3 |
| Điều chỉnh slug | ProjectSlug là VO mutable | DR-P05/06; DV-03/04 | H.1 #5, D.3 |
| Lưu & Duyệt bật ngay *(DEFERRED POST-MVP — `OD-01=C`)* | EstimatorSettings root *(dự phòng)* | DR-E03; DV-13/14 *(DEFERRED)* | C.3, D.3, H.1 #7 |
| Sandbox weights *[HISTORICAL — Phase 3]* | Không tạo domain nghiệp vụ | Không có benchmark trong Phase 3 | F.3 |

Các yêu cầu accessibility, responsive, SEO rendering, rate limit, SSRF, backup/restore và image processing performance tiếp tục theo SDD/TDD. DDD không thay thế bằng entity hoặc event hình thức.

### G.1 Kết quả đối chiếu

- SDD v1.0 có rule khóa slug, đã được thay bằng quyết định người dùng và cập nhật SDD v1.1 trước khi tạo DDD. DDD không giữ rule khóa hoặc thêm redirect.
- *(DEFERRED POST-MVP — `OD-01=C`)* Thiết kế `SaveApproveAndEnableEstimator` atomic từ SDD v1.1 được giữ để tham khảo sau MVP, không triển khai ở MVP.
- *[HISTORICAL — Phase 3]* Các chi tiết DR-P03, error codes logic và aggregate boundaries đã được đồng bộ sang `TDD v2.4` và `contracts v2.1.0`.
- Shared relational database và transaction xuyên aggregate là lựa chọn có chủ đích để bảo vệ lead/notification, import row/project và homepage references. Không bổ sung eventual consistency cho invariant cần ngay lập tức.
- *(DEFERRED POST-MVP — `OD-01=C`)* Khái toán chi phí đã được hoãn hoàn toàn khỏi MVP; DDD giữ mô hình tham khảo, không tự định nghĩa công thức tài chính, BOQ hoặc version history.

## H. Những gì không xây và việc cần làm ở TDD

### H.1 Giới hạn DDD

Không thêm Customer aggregate/CRM, quotation/contract, sales assignment, appointment scheduling, ProductCatalog, price version history, redirect table, dynamic page builder, domain event bus hoặc public account. Các thuật ngữ này không được dùng làm lý do thêm bảng/module trong TDD nếu chưa có change request được duyệt.

### H.2 Đầu vào và quyết định kỹ thuật còn mở

1. *(DEFERRED POST-MVP — `OD-01=C`)* Formula key/schema thật và công thức/làm tròn: đã hoãn khỏi MVP; chỉ xem xét khi Owner mở CR kích hoạt sau MVP.
2. Mapping repositories/transactions/optimistic concurrency và claim jobs theo runtime/database đã chốt tại `TDD v2.4` (còn các gate ứng dụng & runtime theo `DEFINITION_OF_DONE.md`).
3. *[HISTORICAL → Đã đồng bộ]* API schemas, CSV template v2, SQL types/indexes, validation, media/email provider và stack đã được định nghĩa tại `TDD v2.4` & `docs/contracts/` (`v2.1.0`).
4. Chính sách retention/xóa lead và dữ liệu khách: đã chốt tại `TD-05` & `ADR 2026-11-16` (Path 1 CLI Ed25519; Privacy Notice và kiểm chứng cloud thật là gate trước production).
5. DomainEvents ở C.5 không bắt buộc cài event framework; `background_jobs` và `audit_entries` trong `TDD v2.4` đáp ứng durable notification và audit.

### H.3 Ghi chú chuyển phase lịch sử & giới hạn hiện hành

*[HISTORICAL — Phase 3]* Ghi chú chuyển từ Phase 3 (DDD) sang Phase 4 (TDD) ban đầu đã hoàn tất (`TDD v2.4` hiện hành). **Hiện hành (`CURRENT — v1.2`):** Vẫn cấm tự lập Implementation Plan, viết code ứng dụng hoặc deploy nếu chưa có chỉ đạo mới của Owner.

## I. Lịch sử thay đổi

| Phiên bản | Ngày | Thay đổi |
|---|---|---|
| 1.0 | 2026-11-14 | DDD theo Product Brief v1.0 và SDD v1.1; contexts, aggregates, rules, workflows và verification scenarios; chờ phê duyệt |
| Phê duyệt 1.0 | 2026-11-14 | Người dùng phê duyệt DDD và cho phép Phase 4; yêu cầu mở rộng thiết kế sandbox lên 3–4 ứng viên, chưa chốt stack trong TDD |
| 1.1 | 2026-11-16 | Đồng bộ ADR TD-02 theo Decision Register v2 (DISC-04): bỏ "password credential" khỏi AdminAccount/Repository. Không đổi business rule. Bản v1.0 giữ tại `history/DDD-v1.0.md`. |
| 1.2 | 2026-11-17 | Đồng bộ Design Baseline theo Business MVP (`OD-01=C`, `OD-02=B`, `OD-03=B`, `CR-BW-01..07`, `CR-RG-03`): cập nhật `DR-P02`, thêm `DR-P09` (`ServiceCode`), `DR-M04`, cập nhật `DR-H01`, `DR-I01`, `DR-I06`, `DR-C01`, `DR-A01`, đánh dấu `DR-E01..05` hoãn sau MVP, và hợp nhất `DV-22..26` từ Phụ lục Candidate C1. |

---

## J. Ranh giới Ngôn ngữ Domain Nội bộ và Ngôn ngữ Giao diện

- **Trong Domain & Contracts (`DDD` / `TDD` / `OpenAPI` / `SQL`):** Giữ chính xác Ubiquitous Language và mã chuẩn (`ServiceCode`, `DRAFT`/`PUBLISHED`, `NEW`/`PROCESSED`, `ImportBatch`/`ImportRow`, `NotificationTask`, `RevisionConflict`).
- **Trên Giao diện Public & `/admin` (`DESIGN.md §7`):** Ánh xạ toàn bộ mã kỹ thuật sang tiếng Việt tự nhiên, dễ hiểu cho khách hàng và Solo Admin; không để rò rỉ từ khóa kỹ thuật (`record`, `enum`, `schema`, `trigger`, `payload`, `revision`) hay thông báo lỗi nội bộ ra UI.
- **Bảo toàn Invariants:** Ngôn ngữ hiển thị thân thiện ở UI không làm thay đổi hoặc nới lỏng bất kỳ quy tắc `DR-*` hay kịch bản kiểm chứng `DV-01..26` nào.

# KGX Monograph & Atelier — Software Design Document

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.4 |
| Ngày | 2026-11-17 (v1.4); 2026-11-16 (v1.3); 2026-11-14 (v1.0–1.2) |
| Trạng thái | DESIGN BASELINE SYNCHRONIZED (v1.4) — đã hợp nhất Business MVP (`OD-01=C`, `OD-02=B`, `OD-03=B`, `CR-BW-01..07`); chưa lập Implementation Plan; production NO-GO |
| Căn cứ nghiệp vụ | Output Phase 1 v1.0; `Business Need.md` (26 quyết định nghiệp vụ); phê duyệt thiết kế Business MVP ngày 2026-11-17 |
| Phạm vi | Showroom số (`/`, `/du-an/:slug`, `/gioi-thieu`, `/dich-vu`, `/lien-he`), CMS cho Solo Admin, CSV v2 + Bulk API (`serviceToken`), Inbox kèm 1 ghi chú ngắn, email thông báo; hoãn Khái toán (`OD-01=C`) |
| Quyết định công nghệ | Hiện đã chọn Workers/Hono + D1 ban đầu có điều kiện; production NO-GO. [ADR](./decisions/2026-11-15-workers-hono-d1-conditional.md) |
| Công việc đã thực hiện | Khảo sát file và tài liệu, đối chiếu cấu trúc HTML, tra cứu tài liệu kỹ thuật, đồng bộ design baseline v1.4 theo 26 Business Decisions; chưa triển khai ứng dụng hoặc kiểm định cloud/UAT |

**Điều hướng hiện hành:** [Bản đồ tài liệu](./README.md) phân biệt design baseline hiện hành (`SDD v1.4`, `DDD v1.2`, `TDD v2.4`), kiến trúc mục tiêu và raw evidence. Path 1 xóa Lead qua CLI ký số Ed25519 ([ADR 2026-11-16](./decisions/2026-11-16-lead-deletion-cli-and-zero-budget.md)) giữ nguyên; Path 2 tách riêng; production vẫn `NO-GO`. Không tạo bản `SDD-FINAL.md` cạnh tranh.

## 0. Quản lý tài liệu và nguyên tắc quyết định

### 0.1 Nguồn chuẩn và thứ tự ưu tiên

1. Quyết định `ProjectOwner` đã phê duyệt (26 Business Decisions, ADRs) và [Product Brief v1.0](./PRODUCT_BRIEF.md).
2. Hệ thống 5 tài liệu nền (`SDD v1.4`, `DDD v1.2`, `TDD v2.4`, `SoW v1.0.4`, `DoD v1.0.4`) và canonical contracts (`v2.1.0`) theo lĩnh vực trách nhiệm (không dùng đoạn mô tả tổng quát để ghi đè hợp đồng chuyên biệt đã duyệt).
3. [DESIGN.md](../DESIGN.md) & `design-system/tokens.json` cho quy chuẩn giao diện; mockup chỉ tham chiếu bố cục phù hợp phạm vi MVP (không biến phần tử mockup cũ như Khái toán thành chức năng MVP).
4. Các tài liệu và mã nguồn khảo sát cũ (`sandbox-lab/`, `kgx-app/`) chỉ là tham khảo/bằng chứng, không phải yêu cầu sản phẩm đã duyệt.

Mockup chuẩn được ánh xạ tới `kgx_interior_architecture_editorial_studio_redesign_v2.html`: title “Architectural Monograph & Studio Atelier”, mô tả v3.0, bốn surfaces và `--radius-editorial: 0px`. Tên file có `v2` nhưng nội dung xác định v3.0. SHA-256 tại lúc khảo sát: `A145C09B43C7B658487CCB9FC49CB80107E877040A9449AC1A359C1CF8A0F9F0`.

Không dùng các biến thể mockup khác làm nguồn thiết kế cạnh tranh. Không sao chép tài khoản demo, dữ liệu mẫu, control panel chỉnh giao diện hoặc logic lưu dữ liệu prototype vào sản phẩm mới.

### 0.2 Nhãn quyết định

- **Đã xác nhận:** phạm vi và quy tắc được người dùng duyệt tại Phase 1 hoặc bổ sung trực tiếp.
- **Đề xuất SDD:** cách thiết kế hoặc ngưỡng mới; các đề xuất trong bản 1.0 đã được người dùng duyệt, trừ hai điều chỉnh được ghi tại H.1 và lịch sử 1.1.
- **Chờ quyết định:** thiếu đầu vào hoặc cần kiểm chứng; không được âm thầm coi là yêu cầu đã chốt.

Các con số về dung lượng, hiệu năng, retry, retention và benchmark dưới đây là **đề xuất**, không phải kết quả đo hay quy định pháp lý.

### 0.3 Liên kết với các tài liệu nền và ghi chú lịch sử phase

**Hiện hành (`CURRENT — SDD v1.4`):** Hệ thống thiết kế đã đồng bộ gồm `SDD v1.4`, [DDD v1.2](./DDD.md), [TDD v2.4](./TDD.md) (`Technical Design Document`), [SCOPE_OF_WORK v1.0.4](./SCOPE_OF_WORK.md), [DEFINITION_OF_DONE v1.0.4](./DEFINITION_OF_DONE.md) và `docs/contracts/` (`v2.1.0`). Chi tiết API, SQL schema/indexes, CSV và state machine thuộc `TDD.md` cùng contracts đã duyệt.

*[HISTORICAL — Phase 2 (v1.0–1.2)]: Ghi chú “không tạo DDD, TDD trong Phase 2” chỉ phản ánh thời điểm soạn SDD ban đầu; hiện tại vẫn cấm tự lập Implementation Plan, viết code ứng dụng hoặc deploy khi chưa có lệnh mới của Owner.*

## A. System Overview

### A.1 Mục tiêu và giá trị

KGX cần một showroom trực tuyến thể hiện công trình và năng lực thiết kế–thi công–chế tác, giúp khách đánh giá sự phù hợp và gửi yêu cầu tư vấn. Một Admin tự cập nhật nội dung, quản lý ảnh và xem các liên hệ; không cần quy trình sales hoặc vận hành CRM nhiều cấp.

Kết quả chính: khách xem được công trình đẹp và thuận tiện trên mobile/desktop; form lưu liên hệ tin cậy; Admin tự duy trì website mà không phải sửa code để thay nội dung thông thường.

### A.2 Phạm vi và giới hạn

**Trong MVP — đã xác nhận:**

- Trang chủ tiếng Việt (`/`), danh mục công trình lọc theo loại công trình (`category`) và loại dịch vụ (`service` — 3 mã cố định `ServiceCode`), trang chi tiết `/du-an/:slug`, và 3 trang SSR `/gioi-thieu`, `/dich-vu`, `/lien-he` đọc lại section `about`, `services`, `contact` sẵn có.
- Hero slideshow nhiều ảnh có thứ tự (`slides[{mediaId, alt}]`) do Admin chọn và sắp xếp (tôn trọng `prefers-reduced-motion`); danh sách công trình nổi bật giữ cơ chế có thứ tự.
- Gallery, ảnh bìa, Before/After khi có dữ liệu, công trình liên quan, CTA tư vấn.
- CMS viết bài thủ công và import tạo bài nháp mới (`DRAFT` only, không ghi đè) qua cả 2 kênh: Excel/CSV v2 (24 cột) trên Admin UI và Bulk API tự động (`serviceToken` Cloudflare Access, giới hạn 500 dòng/batch).
- Form sửa nội dung các section cố định: hero (gồm `slides`), dịch vụ, bản sắc/xưởng, đánh giá, văn phòng, hotline, `zaloUrl`, bản đồ dạng link `mapUrl` (không nhúng iframe) và thông tin liên hệ.
- Thư viện Media; ảnh CSV/Bulk tham chiếu URL hoặc Media đã upload.
- Form liên hệ: bắt buộc `name` + `phone`, tùy chọn `interestedService` (có cấu trúc theo `ServiceCode`) và `message`; Inbox `NEW` / `PROCESSED` kèm đúng **1** ghi chú ngắn của Admin (`adminNote` ≤ 500 ký tự, không lịch sử, không phân công); email thông báo Admin tối thiểu PII.
- Một Admin người thật; nhân sự tư vấn làm việc ngoài hệ thống, không có tài khoản/quyền; cập nhật hiển thị ở lần tải lại/chuyển trang kế tiếp; xóa Lead qua Path 1 CLI ký số Ed25519 (R2 `ops-inbox`, Cron `T2`).

**Ngoài MVP (đã chốt hoãn / loại trừ):** Khái toán chi phí (`OD-01 = C`, giữ bảng DB dự phòng nhưng loại 7 API khỏi hợp đồng MVP), Tin tức/Kiến thức (`BW-DEC-23`), `/dich-vu/:slug` (trang riêng cho từng dịch vụ), RBAC nhiều cấp, quản lý nhân sự, phân công KTS, sales funnel, lịch hẹn có xác nhận, tự sinh BOQ, catalog bán hàng, thanh toán, page builder, realtime push, đa ngôn ngữ, import ZIP, CSV ghi đè, plugin marketplace, microservices, event bus tổng quát và quản trị lịch sử phiên bản giá.

Không thêm trang chi tiết từng dịch vụ (`/dich-vu/:slug`); trang `/dich-vu` chỉ hiển thị tổng quan từ section `services` sẵn có. Các nội dung mới hoặc sửa khác phạm vi cần change request.

### A.3 Actors

| Actor | Quyền và trách nhiệm |
|---|---|
| Visitor | Đọc nội dung xuất bản; lọc công trình theo loại và dịch vụ; gửi yêu cầu tư vấn |
| Admin | Quản lý toàn bộ nội dung, Media, CSV v2, Inbox (kèm 1 ghi chú ngắn) và địa chỉ nhận thông báo |
| Automation Service Token | Danh tính máy (Cloudflare Access Service Token) chỉ được phép đọc/tạo/validate/confirm/retry Bulk Import (`DRAFT` only); bị chặn `403` với mọi API khác (`OD-02 = B`) |
| Background processor | Xử lý ảnh, nhập dữ liệu, gửi lại email theo trạng thái được lưu bền vững |
| Email provider | Nhận yêu cầu gửi thông báo; lỗi provider không làm mất lead |
| Storage/image provider | Lưu và xử lý ảnh; không quyết định quyền truy cập nghiệp vụ |

Không có đăng ký khách hàng. Không có màn chọn role tại login. Tài khoản Admin được cấp qua quy trình vận hành an toàn, không dùng mật khẩu mẫu.

### A.4 Business rules kế thừa

| ID | Quy tắc đã xác nhận |
|---|---|
| BR-01 | Ưu tiên giới thiệu năng lực KGX và tiếp nhận yêu cầu tư vấn |
| BR-02 | Một Admin vận hành CMS và Inbox |
| BR-03 | Chỉ `PUBLISHED` được công khai; `DRAFT` không lộ qua route/API công khai |
| BR-04 | Công trình và nội dung quảng cáo dùng chung mẫu bài |
| BR-05 | Import CSV chỉ tạo bài nháp mới, không cập nhật bài có sẵn |
| BR-06 | Lưu liên hệ thành công trước khi thông báo email |
| BR-07 | *(DEFERRED POST-MVP — `OD-01=C`)* Khái toán là tham khảo, không phải báo giá hợp đồng hoặc BOQ kỹ thuật |
| BR-08 | *(DEFERRED POST-MVP — `OD-01=C`)* Được ra mắt với khái toán tắt |
| BR-09 | *(DEFERRED POST-MVP — `OD-01=C`)* Snapshot đã gửi không bị sửa khi cấu hình giá thay đổi |
| BR-10 | Bổ sung module cần giới hạn ảnh hưởng đến dữ liệu và hành vi cũ |

### A.5 Functional requirements

| ID | Yêu cầu | Khu vực thiết kế |
|---|---|---|
| FR-01 | Xem/lọc/mở hồ sơ đã xuất bản | B.2, C.1–C.4, E.1 |
| FR-02 | Chi tiết bài, gallery và phần tùy chọn có xử lý thiếu dữ liệu | C.3–C.4, D.2 |
| FR-03 | Before/After dùng được bằng chuột, cảm ứng và bàn phím | C.3–C.4 |
| FR-04 | Tạo, sửa, nháp/xuất bản; nội dung cập nhật ở lần đọc tiếp | B.2, D.3, E.1 |
| FR-05 | Form chỉnh nội dung trang chủ trong bố cục cố định | C.2–C.3, D.2 |
| FR-06 | CSV mẫu, xem trước, lỗi từng dòng, không ghi đè | D.4, E.4 |
| FR-07 | Upload, chọn, sắp xếp ảnh | B.6, C.3, E.3 |
| FR-08 | Kiểm tra form và chỉ báo thành công sau khi lưu | D.4, E.2 |
| FR-09 | Inbox danh sách/chi tiết, thời điểm, trạng thái, snapshot | C.3, D.2, E.2 |
| FR-10 | Email lỗi không mất lead; theo dõi và gửi lại | B.5, E.2, E.6 |
| FR-11 | *(DEFERRED POST-MVP — `OD-01=C`)* Admin bật/tắt khái toán; không bật nếu cấu hình thiếu | D.3, E.5 |
| FR-12 | *(DEFERRED POST-MVP — `OD-01=C`)* Cập nhật giá/tham số trong mô hình công thức được hỗ trợ | B.3, E.5 |
| FR-13 | Bảo vệ toàn bộ dữ liệu và thao tác quản trị | B.4, E.7 |

### A.6 Non-functional requirements

Các ngưỡng sau đề xuất để thiết kế và nghiệm thu; sẽ hiệu chỉnh theo sandbox, không tự hạ ngưỡng khi test không đạt.

| ID | Mục tiêu và phương pháp kiểm chứng đề xuất |
|---|---|
| NFR-01 | Design System v3.0, responsive, WCAG 2.2 AA; visual review và kiểm tra keyboard/focus/contrast/error messages |
| NFR-02 | Public HTML có nội dung đọc được trước JS; responsive WebP, lazy-load ảnh dưới màn hình; hero không lazy-load |
| NFR-03 | Phiên Admin an toàn, CSRF cho request dùng cookie, kiểm tra đầu vào/ảnh, không public secrets |
| NFR-04 | Rate limit, honeypot và idempotency cho form; không chặn người dùng thật chỉ bằng honeypot |
| NFR-05 | Backup DB và Media riêng; đề xuất RPO ≤24 giờ, RTO ≤4 giờ, có thử khôi phục |
| NFR-06 | Structured logs, request/job IDs, trạng thái lỗi ảnh và email; tránh ghi PII vào log |
| NFR-07 | Server-rendered metadata, canonical, sitemap chỉ bài xuất bản, robots/noindex cho Admin/preview |
| NFR-08 | Module không import trực tiếp adapter hạ tầng của module khác; không dùng cấu hình để thực thi code tùy ý |
| NFR-09 | Một ứng dụng vận hành chính; hạn chế dịch vụ phụ trợ; so sánh tổng chi phí và thời gian chăm sóc |
| NFR-10 | Mobile lab: LCP ≤2.5s, CLS ≤0.1; INP mục tiêu ≤200ms khi có đủ dữ liệu field; benchmark tương tác lab ghi riêng, không gọi là INP field |

Mục tiêu bổ sung đề xuất: API đọc p95 ≤500ms và tạo lead p95 ≤1s dưới tải sandbox; email không nằm trong đường phản hồi form. Không cam kết SLA 24/7 khi chưa chọn hosting, gói dịch vụ và ngân sách.

## B. System Architecture

### B.1 Kiến trúc tổng thể — đề xuất

Một **modular monolith**: public và Admin dùng chung application/domain rules, một relational database và các adapter cho storage, xử lý ảnh và email. Tác vụ nền dùng trạng thái bền vững trong DB; có thể chạy process riêng hoặc scheduled/serverless handler theo nền tảng. Chưa cần Redis, broker hoặc phân tách microservices.

```mermaid
flowchart LR
    V[Visitor] --> PUB[Public HTML + tương tác]
    A[Admin] --> ADM[Admin Workspace]
    PUB --> APP[Application modules]
    ADM --> AUTH[Authentication]
    AUTH --> APP
    APP --> DB[(Relational database)]
    APP --> STORE[Media storage adapter]
    APP --> JOB[(Durable job records)]
    JOB --> RUN[Job runner]
    RUN --> IMG[Image processor adapter]
    IMG --> STORE
    RUN --> MAIL[Email provider adapter]
    STORE --> DELIVERY[Authorized media delivery / CDN]
    DELIVERY --> PUB
```

Diagram là kiến trúc logic, không yêu cầu mỗi node là một dịch vụ triển khai riêng.

### B.2 Frontend và consistency khi đọc

- Public ưu tiên HTML được render phía server cho 5 route công khai MVP (`/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug`); JS chỉ phục vụ menu, filter, gallery, comparator và form liên hệ *(khái toán: DEFERRED POST-MVP — `OD-01=C`)*. Không yêu cầu SPA toàn trang.
- Admin dùng form và bảng dữ liệu, có loading/error/unsaved states; chưa lựa chọn React/Vue/Svelte hoặc giải pháp server-driven.
- Dùng chung design tokens và thành phần UI; không tải dữ liệu Admin vào bundle public.
- Public đọc nội dung đã commit; trang HTML và API nội dung đề xuất `no-store` trong MVP để bảo đảm thay đổi được thấy sau tải lại/chuyển trang. Có thể cache assets có fingerprint dài hạn.
- Nếu dùng read replica hoặc prerender cache ở giai đoạn sau, phải có cơ chế đọc nhất quán/invalidation trước khi báo publish thành công. Không hứa “ngay lập tức” với cache TTL chưa hết.
- Link chi tiết truy cập trực tiếp được, refresh không 404; navigation chuyển trang phải lấy dữ liệu mới, kể cả browser back/forward được phục hồi từ cache trình duyệt.
- Không dùng static export làm public source duy nhất nếu mỗi thay đổi nội dung phải chờ build/deploy.

### B.3 Ranh giới module và khả năng mở rộng

| Module | Sở hữu | Điểm giao tiếp logic |
|---|---|---|
| Identity | Admin và session | Xác thực, kiểm tra session, thu hồi phiên |
| Content | Bài, phân loại, section trang chủ, SEO | Đọc public, sửa/preview/publish, cập nhật section |
| Media | Asset, variants, quyền phục vụ, trạng thái xử lý | Nhận upload/import URL, resolve Media, readiness, delivery |
| Import | Batch CSV, lỗi dòng, kết quả nhập | Validate/preview/confirm; gọi use case tạo nháp của Content |
| Estimator *(DEFERRED POST-MVP — `OD-01=C`)* | Công tắc và cấu hình bộ tính *(hoãn khỏi MVP; chỉ giữ bảng DB dự phòng)* | Kiểm tra cấu hình, calculate, tạo dữ liệu snapshot xác thực *(chỉ khi mở CR sau MVP)* |
| Contact | Lead, trạng thái Inbox, `interestedService`, `adminNote` *(snapshot khái toán: DEFERRED POST-MVP)* | Submit contact, danh sách/chi tiết, đánh dấu xử lý |
| Notification | Email jobs và trạng thái gửi | Enqueue theo lead, retry, báo lỗi |

Nguyên tắc: route → application use case → rule/repository → adapter. Controller không tự viết lại công thức giá hay quy tắc xuất bản. DB không bị public client truy cập trực tiếp.

Đề xuất các port nhỏ: `MediaStore`, `ImageProcessor`, `EmailSender`, `JobRunner`, repository theo module. Chỉ tạo abstraction cho các khác biệt thực sự cần so sánh hoặc thay thế, không tạo framework plugin.

Module mới bổ sung route, use case, migration và UI riêng; dùng ID/giao tiếp công khai để liên kết dữ liệu. Nếu cần sửa contract hoặc business rule cũ, phải cập nhật tài liệu, migration và kiểm thử hồi quy. Không thể bảo đảm tích hợp tương lai hoàn toàn không sửa code.

### B.4 Authentication & Authorization

- Một Admin qua Cloudflare Access liên kết IdP có MFA, theo TD-02 được người dùng duyệt ngày15/11/2026; email là thuộc tính nhận diện/hiển thị, không phải password login nội bộ. Mọi quyền quản trị được xác minh phía server, subject được allowlist; không public signup, role selector hoặc tài khoản mẫu.
- Worker verify JWT signature/issuer/audience/expiry và danh tính; Access bảo vệ cả Admin UI/API, khóa mọi origin/route bypass. Không có local-password fallback; password hashing profiles cũ chỉ còn lịch sử sandbox. Flow auth chi tiết và local-test ở TDD B.8.
- Session ngẫu nhiên, server-side, cookie `HttpOnly`, `Secure` trên HTTPS, `SameSite=Lax`; lưu hash token thay vì raw cookie trong DB. Rotate sau đăng nhập, thu hồi khi logout/recovery; request Admin yêu cầu cả Access JWT và session app hợp lệ. Logout thu hồi session app, kết thúc Access session theo flow đã kiểm, không tự bootstrap lại; logout IdP toàn cục là thao tác riêng.
- CSRF token và kiểm tra Origin cho request thay đổi dữ liệu dùng cookie, bao gồm login/logout khi phù hợp. SameSite không thay thế toàn bộ CSRF protection.
- Đề xuất hết hạn không hoạt động 30 phút và tối đa 12 giờ; cảnh báo/lưu lại nội dung form trong bộ nhớ giao diện khi session hết hạn, không lưu PII/token vào localStorage.
- Rate limit bootstrap/login; thông báo lỗi an toàn. Khôi phục qua IdP và runbook vận hành xác minh chủ sở hữu, revoke app sessions; không thêm reset password nội bộ hoặc recovery backdoor. Test identity giả chỉ được inject trong local test harness, không có deployed bypass.
- Admin và preview dùng `no-store`, `noindex`; robots không thay thế authentication.

### B.5 Database và external integrations

Relational DB lưu metadata, nội dung, cấu hình, lead và durable jobs; không lưu ảnh binary. Logical schema tại D không phụ thuộc SQL vendor, nhưng transaction adapters phải chứng minh các tính chất tương đương trên từng ứng viên.

Tích hợp ngoài tối thiểu: email provider và, nếu chọn, object storage/image service. Tên miền nhận/gửi email được cấu hình; không hardcode địa chỉ trong source. Chọn provider và cấu hình xác thực tên miền ở TDD.

Email gửi đến Admin; không tự động gửi email marketing/xác nhận cho khách trong MVP. Job nên chứa lead ID và link Inbox, hạn chế sao chép số điện thoại/lời nhắn sang provider. Đề xuất email chứa mã liên hệ và thời điểm gửi; Admin đăng nhập để xem dữ liệu đầy đủ.

### B.6 Media storage và tối ưu ảnh

#### B.6.1 Quy trình chung

1. Admin upload hoặc cung cấp URL qua CSV; hệ thống cấp asset ID và lưu bản nguồn riêng tư.
2. Kiểm tra quyền, giới hạn byte/pixel, magic bytes, giải mã ảnh và hướng EXIF; loại file không hỗ trợ bị từ chối.
3. Chuẩn hóa orientation, loại metadata nhạy cảm (đặc biệt GPS), tạo WebP theo profile đã định nghĩa; không upscale mặc định.
4. Lưu variants và metadata kích thước/hash; chỉ đánh dấu `READY` khi các variant bắt buộc đã tồn tại.
5. Public dùng `srcset`, `sizes`, kích thước width/height rõ ràng; không tải ảnh gốc lớn cho thumbnail.
6. Media lỗi có trạng thái và nút thử lại; không chặn toàn bộ CMS. Không xuất bản bài nếu ảnh bắt buộc chưa sẵn sàng.

Đề xuất profile chiều rộng 480/960/1600/2400px, chất lượng WebP khởi điểm 80; kiểm tra trực quan vân gỗ, đường kẻ, màu và chi tiết kiến trúc trước khi chốt. Ảnh nguồn nhỏ chỉ sinh kích thước phù hợp. Không coi nén mạnh nhất là chất lượng tốt nhất.

Input JPEG/PNG/WebP tĩnh, tối đa **20.000.000 bytes (20MB decimal)** và40megapixel/ảnh; thay20MiB cũ theo quyết định provider-compatible được duyệt ngày15/11/2026. Chưa hỗ trợ SVG upload, ảnh động, HEIC, RAW hoặc PDF. Input PNG có alpha phải giữ trong output phù hợp. Logo thương hiệu là asset được kiểm soát khi triển khai.

#### B.6.2 Quyền truy cập và vòng đời

- Bucket hoặc thư mục nguồn không public; object key không phải bằng chứng ủy quyền.
- Variant của bài nháp chỉ được phục vụ qua endpoint Admin có session; MVP không cung cấp preview link chia sẻ không đăng nhập.
- Public media gateway chỉ phục vụ asset đang được tham chiếu bởi nội dung xuất bản hoặc section trang chủ đang hiển thị. Asset dùng chung vẫn public khi còn ít nhất một tham chiếu công khai hợp lệ.
- Khi gỡ xuất bản, request ảnh mới phải kiểm tra lại quyền; MVP không cache public media response theo cách bỏ qua kiểm tra này. CDN có thể giữ bytes nội bộ nhưng gateway phải kiểm tra quyền trước khi trả. Ảnh đã được tải xuống trước đó không thể thu hồi khỏi thiết bị khách.
- Variant có key bất biến theo hash; sửa ảnh tạo asset/variant mới. Giữ ảnh cũ nếu vẫn được tham chiếu. Chặn xóa asset đang được dùng; MVP không cần giao diện dọn/xóa media hàng loạt.
- Không dùng URL ký hết hạn làm tham chiếu lưu vĩnh viễn trong bài. URL nguồn nhập CSV chỉ là nguồn ingestion; sau tải/kiểm tra thành công, bài dùng asset do KGX quản lý, không hotlink mặc định.

#### B.6.3 So sánh lưu trữ và xử lý

| Phương án | Xử lý WebP/resize | Ưu điểm | Hạn chế / vận hành |
|---|---|---|---|
| Node.js + persistent local disk | Sharp tạo variants trước khi phục vụ | Ít nhà cung cấp, xử lý ảnh chủ động, dễ debug | Cần volume bền vững, backup ngoài máy, giám sát disk; mất host có thể ảnh hưởng cả DB và ảnh |
| Node.js + R2/S3-compatible storage | Sharp tạo variants rồi upload | Tách ảnh khỏi host; dễ chuyển storage adapter; resize không phụ thuộc dịch vụ ảnh | Thêm credentials, network và request/storage cost; ảnh/DB cần backup phối hợp |
| Workers + R2 + Cloudflare Images | Binding/transform API tạo hoặc phục vụ variants qua gateway | Giảm quản trị host, tích hợp storage/edge | R2 không tự resize; thêm phí/xác thực/quota dịch vụ ảnh; phải chứng minh private source, quyền ảnh nháp và cache |

Sharp hỗ trợ resize và output WebP [S1–S2]. Cloudflare có Images binding và biến đổi ảnh từ nguồn bên ngoài, bao gồm R2 [S3–S4]. Không giả định module native Sharp chạy nguyên trạng trong Workers: cần kiểm chứng runtime; Node compatibility không có nghĩa tương thích mọi thư viện [S5].

Đề xuất ưu tiên variants tạo trước để dự đoán chi phí và bảo đảm `READY`. Với Workers, sandbox phải chứng minh binding có thể xử lý nguồn riêng tư, tạo output cần thiết và lưu kết quả về R2. Nếu chọn biến đổi on-demand thay thế, phải cập nhật ý nghĩa readiness, giới hạn transform được phép và failure fallback; không triển khai URL transform tùy ý do khách điều khiển.

R2 tính storage và operations; tài liệu hiện nêu không tính phí egress trực tiếp, nhưng không đồng nghĩa toàn bộ pipeline miễn phí [S6]. Cloudflare Images có mô hình tính phí riêng [S7]. SDD không gán ngân sách cụ thể khi chưa có dung lượng/lưu lượng và tài khoản thực tế.

### B.7 Các ứng viên hạ tầng và trade-off

| Ứng viên | Cấu hình logic | Điểm mạnh | Điểm cần kiểm chứng |
|---|---|---|---|
| A | Node.js, SQLite WAL, Sharp; local persistent disk hoặc R2 | Runtime linh hoạt, image pipeline thống nhất, ứng dụng đơn giản | OS/runtime maintenance, backup, cạnh tranh CPU resize và API; SQLite single-host writer |
| B | Workers, D1, R2, Images, email HTTP API | Không quản lý host; static assets/edge thuận tiện | Transaction/session hashing, limits, image binding, durable jobs, chi phí transforms và tính nhất quán đọc |
| C | Bun/Hono, SQLite WAL, Sharp, local disk hoặc object storage | So sánh runtime TS khác với cùng domain contracts | Tương thích native dependencies, image/hash workload và vận hành cần đo |
| D | Go, SQLite WAL, libvips, local disk hoặc object storage | So sánh runtime/ngôn ngữ khác, backend gọn | Build native image dependencies; core nghiệp vụ cần triển khai tương đương qua contracts |

**[HISTORICAL — Phase 4 Sandbox Benchmark] Cập nhật khi khảo sát 4 ứng viên (nay đã chốt Workers/Hono + D1 có điều kiện theo ADR 2026-11-15):** thiết kế bốn sandbox A/B/C/D thay cho giới hạn A/B trước đó; TDD chuẩn hóa contracts, schema, adapters và benchmark. Trong các ứng viên self-hosted có thể thử local disk và R2 như biến thể storage, không tính là stack mới. Chọn một cấu hình production sau số liệu thực nghiệm; không duy trì bốn backend production. Không chốt frontend framework ở SDD; runtime compatibility, SSR và sự đơn giản của form/Admin là tiêu chí TDD. Managed PostgreSQL là phương án tương lai nếu xuất hiện nhu cầu; không thêm ứng viên thứ năm trong vòng benchmark này.

SQLite WAL thích hợp ứng viên một host; không đặt file SQLite dùng chung trên network filesystem để chạy nhiều writer hosts. Backup phải tạo snapshot nhất quán, không copy đơn lẻ file DB đang ghi và bỏ WAL [S8–S9]. D1 có Time Travel nhưng không backup object Media; thời gian retention phụ thuộc gói và cần kiểm tra lại khi triển khai [S10].

### B.8 Data flow và transaction boundaries

- Public: route → application query → dữ liệu xuất bản → render HTML; Media qua quyền phục vụ riêng.
- Admin: session/CSRF → validate → transaction cập nhật → commit → đọc lại; không báo thành công trước commit.
- Contact: validate → transaction lưu lead + snapshot + email job → commit → trả thành công → runner gọi email provider.
- Media: DB và storage không có transaction chung; dùng trạng thái pending/ready/failed, key bất biến và cleanup orphan có thời gian chờ.
- Import: validate dữ liệu và chuẩn bị ảnh ngoài write transaction; confirm kiểm tra lại xung đột, tạo bài nháp và đánh dấu kết quả trong transaction ngắn.

## C. UI/UX Design

### C.1 Các surfaces công khai & quản trị (5 public SSR routes + Admin)

| Surface / màn hình | Route logic | Nội dung |
|---|---|---|
| Public Monograph | `/` | Hero slideshow + công trình nổi bật, bộ lọc công trình (loại + dịch vụ), dịch vụ, bản sắc/đánh giá, xưởng/comparator, CTA tư vấn, liên hệ (hotline, Zalo, email, địa chỉ, form) |
| Giới thiệu | `/gioi-thieu` | Trang SSR đọc từ section `about` / bản sắc sẵn có |
| Dịch vụ | `/dich-vu` | Trang SSR đọc từ section `services` sẵn có (không có `/dich-vu/:slug`) |
| Liên hệ | `/lien-he` | Trang SSR đọc từ section `contact` sẵn có: hotline, link Zalo, email, địa chỉ, link bản đồ `mapUrl` (không nhúng iframe), form tư vấn |
| Project Monograph | `/du-an/:slug` | Breadcrumb, thông số, concept, vật liệu, gallery, comparator tùy chọn, liên quan, CTA |
| Login Gate | `/admin` khi chưa xác thực | Split-screen, nút đăng nhập qua IdP MFA/Access; không form password hoặc chọn role; chủ động bootstrap session sau xác thực |
| Admin Workspace | `/admin` khi đã xác thực | Landing điều hướng gọn: bài nháp/xuất bản và liên hệ mới, không dashboard sales |
| Hồ sơ | `/admin/projects` | Danh sách/filter trạng thái và tạo bài |
| Soạn bài | `/admin/projects/new`, `/admin/projects/:id` | Form nội dung, dịch vụ (1..3 mã), ảnh, metadata, preview, publish/unpublish |
| Import | `/admin/imports`, `/admin/imports/:id` | Upload mẫu CSV v2 (24 cột), xem batch từ Bulk API (`serviceToken`), preview lỗi, xác nhận, kết quả |
| Media | `/admin/media` | Upload, chọn ảnh, alt text, trạng thái xử lý |
| Nội dung trang chủ | `/admin/homepage` | Form cho các section cố định (gồm Hero `slides` và `zaloUrl`) |
| Inbox | `/admin/leads`, `/admin/leads/:id` | Danh sách/chi tiết, trạng thái `NEW`/`PROCESSED` và 1 ghi chú ngắn (`adminNote`) |

Các route Admin con là đề xuất navigation, không phải API endpoint đã chốt. Preview dùng route được bảo vệ trong Admin. 404 public không tiết lộ bài có tồn tại trong nội bộ hay không. Khái toán (`/admin/estimator`) được hoãn khỏi MVP (`OD-01 = C`).

### C.2 Navigation structure

Public: logo → trang chủ; menu điều hướng tới Giới thiệu (`/gioi-thieu`), Dịch vụ (`/dich-vu`), Liên hệ (`/lien-he`) và danh mục công trình; card → chi tiết; CTA → form liên hệ hoặc link Zalo.

Admin: sidebar theo chức năng Hồ sơ / Nhập CSV / Media / Trang chủ / Inbox; có Xem website và Đăng xuất. Bỏ KPI funnel, role switch, tab Khái toán và nhãn “đồng bộ 2 chiều tức thì” của prototype. Các nút không thuộc MVP không xuất hiện như chức năng giả.

### C.3 Wireframe văn bản và hành vi

**Trang chủ:** header/logo và điều hướng (Trang chủ, Giới thiệu, Dịch vụ, Công trình, Liên hệ); hero slideshow nhiều ảnh kèm danh sách công trình tiêu biểu có thứ tự; ba thông số năng lực; grid công trình có filter kết hợp loại công trình và loại dịch vụ (`ServiceCode`); services accordion kèm ảnh; ba triết lý và đánh giá; xưởng và cặp Before/After; CTA tư vấn (thay cho khái toán đã hoãn theo `OD-01=C`); danh bạ (kèm `zaloUrl`, link `mapUrl`) và form. Giữ màu `#236130`, `#F4F1EA`, `#FAF8F3`, `#141815`, góc `0px`, hairline grid; typography theo [DESIGN.md](../DESIGN.md): font duy nhất `'Be Vietnam Pro'` (quy định ba font của v1.2 đã SUPERSEDED, bản gốc lưu tại [history/SDD-v1.2.md](history/SDD-v1.2.md)). Không bê nguyên mọi chức năng demo vào production.

**Chi tiết:** breadcrumb → tên/mã hồ sơ → ảnh chính → bảng loại hình/vị trí/diện tích/năm/hiện trạng → mô tả và ý tưởng → gallery → vật liệu → comparator nếu có đủ cặp → liên quan → CTA. Phần không có dữ liệu không hiển thị tiêu đề rỗng. CTA dùng “Gửi yêu cầu tư vấn” hoặc nội dung tương đương, tránh hứa xác nhận lịch hẹn.

**Comparator:** hai ảnh cùng khung, giữ tỷ lệ/crop đã kiểm tra; có nhãn Trước/Sau, slider focusable, phím mũi tên/Home/End và giá trị có thể đọc. Thiếu một ảnh thì ẩn comparator, không ghép ảnh ngẫu nhiên.

**Login:** cột thương hiệu tối và vùng đăng nhập nền vellum, nút IdP/Access có accessible name và lỗi chung an toàn. Mobile xếp dọc; không để hình thương hiệu đẩy thao tác đăng nhập quá xa. Trang logged-out không tự tạo session mới; người dùng chủ động đăng nhập lại.

**Soạn bài:** tiêu đề, slug, mã hồ sơ, loại hình, dịch vụ (`1..3 ServiceCode`), thông số, tóm tắt, nội dung (`body` tùy chọn theo `CR-BW-03`), concept/vật liệu, ảnh bìa + tối thiểu `1` ảnh gallery (`CR-BW-03`) + comparator tùy chọn, SEO. Có lưu nháp, preview và xuất bản. Cho phép sửa slug cả sau xuất bản; trước khi lưu phải hiển thị cảnh báo đổi URL có thể làm hỏng link cũ đã chia sẻ. MVP không tự tạo redirect. Rich text giới hạn định dạng an toàn; không nhập JS hoặc HTML tùy ý. Cảnh báo rời trang khi chưa lưu; chưa thêm autosave phức tạp.

**Trang chủ Admin:** form theo section, sửa text/ảnh/contact và thứ tự các item trong giới hạn bố cục; không tạo section type mới hoặc kéo thả layout. Hero tham chiếu bài xuất bản; bỏ xuất bản bài đang dùng phải yêu cầu chọn thay thế hoặc bỏ tham chiếu trong cùng thao tác. Các item dịch vụ/đánh giá/văn phòng là dữ liệu có cấu trúc của section, không tạo module nghiệp vụ riêng.

**Import:** tải mẫu CSV v2 (`24` cột, gồm `services`) hoặc nhận batch từ Bulk API (`serviceToken`, `OD-02=B`) → bảng hàng với chỉ báo lỗi theo trường → tổng số hợp lệ/lỗi → xác nhận → trạng thái tiến độ → link đến bài nháp. Admin chọn Media trong thư viện để lấy ID điền CSV; không yêu cầu một giao diện remap ảnh hàng loạt mới trong MVP.

**Inbox:** bảng mã/ngày/tên/điện thoại/dịch vụ quan tâm (`interestedService`)/khu vực/trạng thái; filter `Mới` / `Đã xử lý`; chi tiết có thông tin khách, lời nhắn, nguồn công trình, trạng thái thông báo và đúng `1` ghi chú ngắn `adminNote` (`<= 500` ký tự, `CR-BW-02`; snapshot khái toán *DEFERRED POST-MVP*). Có đánh dấu xử lý hoặc trả về mới. Không thêm lịch sử nhiều ghi chú CRM, export sales hoặc phân công.

**Khái toán *(DEFERRED POST-MVP — `OD-01=C`; KHÔNG triển khai UI/API trong MVP)*:** *(Thiết kế tham khảo cho giai đoạn sau MVP khi Owner mở CR kích hoạt:)* công tắc trạng thái, banner “Chưa cấu hình/Chưa duyệt/Đang bật/Đã tắt”, form đơn giá/tham số theo schema được hỗ trợ, “Lưu bản cấu hình” và thao tác một bước “Lưu & Duyệt bật ngay” (validate toàn bộ, lưu cấu hình, duyệt đúng revision mới và bật trong cùng transaction; nếu lỗi thì không commit một phần; không đưa trình soạn biểu thức tổng quát cho Admin).

### C.4 Loading, empty, error và success

| Khu vực | Loading | Empty | Error | Success |
|---|---|---|---|---|
| Public grid | Giữ kích thước khung | Không có bài/filter không khớp, có xóa filter | Thông báo thử lại, không dựng dữ liệu mẫu | Grid và số kết quả thực |
| Chi tiết | HTML nội dung/placeholder ảnh có tỷ lệ | Ẩn phần tùy chọn | 404 chung cho slug không public; ảnh lỗi có fallback | Nội dung thật, gallery đọc được |
| Form | Disable submit khi gửi, giữ dữ liệu | Form trống có label | Lỗi cạnh trường + summary focusable; lỗi mạng giữ nội dung | Mã tiếp nhận sau commit; không nói email đã giao nếu chưa biết |
| Admin form | Chỉ báo tải/lưu | Hướng dẫn tạo nội dung | Lỗi validation/session/xung đột; giữ bản đang nhập | Báo lưu/xuất bản với thời điểm |
| Media | Tiến độ upload và xử lý riêng | Hướng dẫn upload | Lỗi từng asset, retry | Thumbnail + `READY` |
| CSV | Validation/processing có tiến độ | Chưa có batch | Dòng/cột/nguyên nhân, không ghi đè âm thầm | Số nháp tạo được và link kết quả |
| Inbox | Bảng loading | Chưa có yêu cầu | Retry tải; email lỗi không che lead | Trạng thái cập nhật |
| Khái toán *(DEFERRED POST-MVP — `OD-01=C`)* | *(Tham khảo sau MVP)* Tải cấu hình/tính | CTA tư vấn khi tắt | Không tính với cấu hình lỗi; không dùng giá cũ âm thầm | Giá tham khảo và phạm vi đã cấu hình |

Mọi form có label, thông báo qua live region phù hợp, focus rõ, không dùng chỉ màu để báo lỗi. Tôn trọng reduced motion; slider hero không tự chạy đến mức cản đọc. Kiểm tra contrast thật trên giao diện cuối; không kế thừa kết luận WCAG chỉ từ tài liệu prototype.

## D. Data Design

### D.1 Logical database schema

Đây là logical schema đủ định hướng triển khai. SQL types, indexes cụ thể, migration order và API schemas thuộc TDD. Không ràng buộc số bảng khoảng 15 từ prototype.

| Bảng logic | Trường chính và mục đích |
|---|---|
| `admin_users` | id, normalized_email unique, identity_issuer + identity_subject unique, active, created_at, updated_at; một active Admin trong MVP; canonical design v2, chưa migrate DB |
| `sessions` | id, admin_id FK, token_hash unique, csrf data, idle/absolute expiry, revoked_at |
| `project_categories` | id, code unique, label, sort_order; seed năm loại hình đã nêu |
| `projects` | id, project_code unique, slug unique, title, category_id FK nullable khi nháp, location, area_m2, completion_year, condition_label, summary, body_document, climate_concept, materials_document, SEO fields, status, published_at, revision, created_at, updated_at |
| `project_media` | id, project_id FK, media_id FK, usage `COVER/GALLERY/BEFORE/AFTER`, sort_order, contextual_alt |
| `media_assets` | id, source_kind, private_source_key, source_url nullable, original_filename, detected_type, byte_size, width, height, checksum, default_alt, status, safe_error, created_at |
| `media_variants` | id, media_id FK, profile, storage_key unique, format, width, height, byte_size, checksum; unique media/profile |
| `homepage_sections` | section_key PK theo allowlist, schema_version, content_document validated, revision, updated_at |
| `homepage_media_refs` | section_key FK, media_id FK, slot_path; tham chiếu chuẩn cho quyền phục vụ và chặn xóa |
| `homepage_project_refs` | section_key FK, project_id FK, slot_path; hero/featured phải tham chiếu bài public |
| `estimator_settings` | *(Bảng dự phòng DEFERRED POST-MVP — `OD-01=C`)* singleton id, enabled, formula_key nullable, config_document, config_schema_version, revision, approved_revision nullable, approved_at, updated_at |
| `leads` | id, public_receipt_code unique, idempotency_key unique, request_fingerprint, name, phone_normalized, email nullable, region nullable, interested_service nullable, message nullable, admin_note nullable (`<= 500`), source_project_id FK nullable, status, processed_at nullable, created_at |
| `lead_estimates` | *(Bảng dự phòng DEFERRED POST-MVP — `OD-01=C`)* lead_id PK/FK, captured_at, inputs_document, amount_vnd, breakdown_document (JSON hợp lệ bắt buộc; dùng JSON `null` khi không có breakdown, theo `schema.sqlite.sql`), disclaimer_text, configuration_snapshot, config_fingerprint, formula_key; immutable |
| `import_batches` | id, admin_id nullable FK, actor_type (`HUMAN_ADMIN`/`SERVICE_TOKEN`), service_token_id nullable, source_file_private_key, source_hash, schema_version (`1`/`2`), status, total_rows, error_count, validated_at, expires_at, created_at |
| `import_rows` | id, batch_id FK, row_number, normalized_document, validation_errors, state, created_project_id FK nullable; unique batch/row |
| `background_jobs` | id, job_type, aggregate_id, dedupe_key unique, payload_document, state, attempts, next_attempt_at, lease_until, last_error, provider_reference, created_at, completed_at |
| `audit_entries` | id, admin_id nullable FK, action, target_type, target_id, request_id, safe_change_summary, created_at |

`background_jobs` phục vụ ảnh, import và email bằng một cơ chế nhỏ; không thêm bảng event store hoặc hệ thống workflow tổng quát. Status notification hiển thị từ job gắn lead, không tạo bản sao trạng thái khó đồng bộ.

Các document JSON chỉ chứa cấu trúc được validate và có schema version. Quan hệ dự án/Media/lead quan trọng là FK, không giấu toàn bộ trong JSON. `homepage_*_refs` được cập nhật cùng transaction với section document; đây là danh sách tham chiếu có ràng buộc, không cho Admin sửa riêng.

### D.2 ERD

```mermaid
erDiagram
    ADMIN_USERS ||--o{ SESSIONS : authenticates
    ADMIN_USERS ||--o{ IMPORT_BATCHES : starts
    ADMIN_USERS o|--o{ AUDIT_ENTRIES : performs
    PROJECT_CATEGORIES o|--o{ PROJECTS : classifies
    PROJECTS ||--o{ PROJECT_MEDIA : uses
    MEDIA_ASSETS ||--o{ PROJECT_MEDIA : referenced_by
    MEDIA_ASSETS ||--o{ MEDIA_VARIANTS : generates
    HOMEPAGE_SECTIONS ||--o{ HOMEPAGE_MEDIA_REFS : has
    MEDIA_ASSETS ||--o{ HOMEPAGE_MEDIA_REFS : used_by
    HOMEPAGE_SECTIONS ||--o{ HOMEPAGE_PROJECT_REFS : has
    PROJECTS ||--o{ HOMEPAGE_PROJECT_REFS : featured_in
    PROJECTS o|--o{ LEADS : source
    LEADS ||--o| LEAD_ESTIMATES : captures
    IMPORT_BATCHES ||--o{ IMPORT_ROWS : contains
    PROJECTS o|--o| IMPORT_ROWS : created_from
```

`ESTIMATOR_SETTINGS` *(bảng dự phòng DEFERRED POST-MVP — `OD-01=C`)* là singleton độc lập. `BACKGROUND_JOBS` và `AUDIT_ENTRIES` có target logic đa loại nên không vẽ FK giả; runner phải kiểm tra target và TDD quy định referential behavior.

### D.3 Data constraints và state transitions

- `projects.status ∈ {DRAFT, PUBLISHED}`. Lưu nháp cho phép thiếu thông số; publish yêu cầu `title`, `slug`, `code`, `category`, `>= 1 ServiceCode`, `summary`, cover `READY` có alt text và `>= 1` ảnh `GALLERY` `READY` có alt text (`CR-BW-01`, `CR-BW-03`). `body`, diện tích, năm và vị trí tùy dữ liệu thực, không tự điền số giả cho bài quảng cáo.
- Slug chuẩn hóa và unique trên cả nháp/xuất bản. Admin được sửa slug sau xuất bản với cảnh báo ảnh hưởng link cũ; không có bảng redirect hoặc redirect tự động trong MVP. Link cũ không còn resolve nếu không được bài khác sử dụng; URL mới, canonical và sitemap phản ánh slug mới ở lần đọc tiếp. Liên kết nội bộ dùng project ID để không phụ thuộc slug đã thay đổi.
- Mỗi bài tối đa một cover, một before, một after; gallery có thứ tự ổn định. Không publish comparator chỉ có một phía; có thể bỏ comparator để publish.
- `PUBLISHED → DRAFT` gỡ khỏi public ngay ở lần đọc tiếp, kể cả API chi tiết, sitemap và media không còn tham chiếu public. Không hard delete bài trong MVP; quản lý bằng nháp.
- Hero references phải là bài public; tránh dangling references khi gỡ xuất bản bằng validate và cập nhật tham chiếu atomically.
- `leads.status ∈ {NEW, PROCESSED}`; chuyển hai chiều được. `processed_at` có khi PROCESSED, reset khi trở về NEW. Ghi audit thay đổi trạng thái.
- Không merge hoặc từ chối liên hệ chỉ vì trùng số điện thoại: cùng người có thể có nhu cầu khác. Chống request gửi lại bằng idempotency key, không bằng phone unique.
- `media.status: PENDING → PROCESSING → READY | FAILED`; retry FAILED quay về PENDING. Public không phục vụ trạng thái chưa READY.
- Import batch: `UPLOADED → VALIDATED | INVALID → CONFIRMED → PROCESSING → COMPLETED | FAILED`; file INVALID phải sửa và tải batch mới. Mỗi row có kết quả riêng; confirmed batch không sửa dữ liệu đầu vào.
- Jobs: `PENDING → RUNNING → SUCCEEDED | RETRY_WAIT | FAILED`; lease hết hạn cho phép tiếp tục, không mất job do restart.
- *(DEFERRED POST-MVP — `OD-01=C`)* Khái toán chỉ bật khi `formula_key` được runtime hỗ trợ, config hợp lệ và `approved_revision = revision`. Lưu dở tham số tài chính làm tăng revision, xóa duyệt và tắt công cụ cho tới khi duyệt lại. “Lưu & Duyệt bật ngay” thực hiện validate, lưu, tăng revision, duyệt revision mới và bật atomically; bên ngoài không nhìn thấy trạng thái tắt trung gian. Nếu validation hoặc transaction thất bại, giữ nguyên trạng thái đã commit trước đó.
- *(DEFERRED POST-MVP — `OD-01=C`)* Revision của `estimator_settings` là cơ chế kỹ thuật tránh ghi đè và gắn snapshot, không phải module quản trị phiên bản giá. Không cần UI duyệt lịch sử giá hoặc phục hồi cấu hình cũ.
- *(DEFERRED POST-MVP — `OD-01=C`)* `lead_estimates` là bảng dự phòng không có thao tác sửa riêng; nếu kích hoạt sau MVP, retention/xóa dữ liệu khách phải xử lý cả lead và snapshot theo chính sách được duyệt.

### D.4 Data validation

| Dữ liệu | Quy tắc đề xuất |
|---|---|
| Họ tên | Trim, bắt buộc, 1–120 ký tự, chấp nhận Unicode tiếng Việt |
| Điện thoại | Cho nhập khoảng trắng, dấu nối và `+84`; chuẩn hóa về một định dạng, kiểm tra mobile VN theo rule được TDD xác nhận; không dùng quy tắc cũ “mọi 10–11 số đều hợp lệ” |
| Email | Tùy chọn, kiểm tra cú pháp nếu có, tối đa 254 ký tự; không yêu cầu email để gửi form |
| Khu vực / lời nhắn | Tùy chọn, đề xuất 200 / 4.000 ký tự; render escaped |
| Bài viết | Giới hạn độ dài field và document, rich text allowlist; không nhận script, embed tùy ý hoặc event handler HTML |
| Thông số | Diện tích dương nếu có; năm hợp lý theo quy tắc TDD; không ép bài quảng cáo có diện tích |
| Trang chủ | Validate theo section schema; link chỉ giao thức cho phép; số điện thoại/email/address theo loại trường |
| CSV | UTF-8 có/không BOM, parser xử lý quote/newline; template version, header rõ ràng, thiếu/sai cột báo lỗi; không thực thi công thức spreadsheet |
| CSV trùng | Slug/code trùng trong file hoặc DB là lỗi; không tự đổi tên và không overwrite |
| CSV ảnh | Dùng Media ID hợp lệ hoặc HTTPS URL; asset phải đủ điều kiện trước publish; lỗi ảnh gắn đúng row |
| URL từ CSV | Admin-only fetch, giới hạn kích thước/thời gian/redirect; chặn loopback, private/link-local IP, metadata endpoints và DNS rebinding ở mỗi redirect; không tải URL tùy ý từ visitor |
| Khái toán *(DEFERRED POST-MVP — `OD-01=C`)* | *(Tham khảo sau MVP)* Validate server-side; số hữu hạn, không âm khi phù hợp; mã lựa chọn thuộc config; không tin tổng tiền client gửi |

Đề xuất CSV tối đa 500 dòng và 5MiB/batch; bỏ qua dòng trắng, báo số dòng vật lý/row dữ liệu rõ trong UI. Khi có bất kỳ lỗi validation, chặn confirm toàn batch để Admin sửa; không ngầm nhập một phần. Sau confirm, lỗi runtime vẫn có thể tạo kết quả một phần và phải báo chi tiết, retry idempotent.

Template logic gồm code, slug, title, category, location/area/year tùy chọn, summary/body/concept/materials, cover reference, gallery references và before/after references. TDD chốt tên cột, cách mã hóa danh sách ảnh, độ dài và ví dụ CSV; không xuất bản tự động dù file có cột trạng thái.

## E. System Behavior

### E.1 Xuất bản và đọc public

```mermaid
sequenceDiagram
    actor A as Admin
    participant UI as CMS
    participant S as Application
    participant DB as Database
    actor V as Visitor
    A->>UI: Xuất bản bài
    UI->>S: Submit + session + CSRF + revision
    S->>DB: Kiểm tra revision, field và Media READY
    alt Thiếu dữ liệu hoặc xung đột
        S-->>UI: Lỗi field hoặc conflict, chưa publish
    else Hợp lệ
        S->>DB: Transaction status + refs + audit
        DB-->>S: Commit
        S-->>UI: Thành công
        V->>S: Tải lại hoặc mở chi tiết
        S->>DB: Query PUBLISHED từ nguồn nhất quán
        S-->>V: HTML mới
    end
```

Preview dùng cùng renderer với public nhưng route được xác thực, dữ liệu không cache public. Edit bài đã public có hiệu lực sau lưu; không có draft revision song song cho bài đang public trong MVP. Nếu Admin muốn chuẩn bị thay đổi không công khai, chuyển bài về nháp hoặc yêu cầu bổ sung workflow ở giai đoạn sau.

### E.2 Tiếp nhận lead và email

```mermaid
sequenceDiagram
    actor V as Visitor
    participant S as Contact service
    participant DB as Database
    participant J as Job runner
    participant M as Email provider
    V->>S: Form + idempotency key + estimate proof nếu có
    S->>S: Validate, rate limit, kiểm tra proof
    S->>DB: Transaction lead + snapshot + email job
    DB-->>S: Commit
    S-->>V: Thành công + mã tiếp nhận
    J->>DB: Claim job với lease
    J->>M: Gửi thông báo và idempotency key nếu hỗ trợ
    alt Provider nhận thành công
        J->>DB: Lưu provider reference, SUCCEEDED
    else Timeout hoặc lỗi
        J->>DB: RETRY_WAIT hoặc FAILED
        Note over DB: Lead vẫn có trong Inbox
    end
```

Đề xuất retry theo backoff có jitter, tối đa 5 lần trong 24 giờ; lỗi vĩnh viễn dừng sớm, Admin thấy lỗi và có thể thử lại. Runner dùng lease/conditional update để hai process không gửi cùng job đồng thời. Giao hàng email là at-least-once: timeout sau provider nhận có thể gây trùng; dùng provider idempotency khi có, không hứa exactly-once hoặc vào inbox người nhận.

Request retry cùng key và cùng payload trả cùng receipt, không tạo thêm job. Cùng key nhưng payload khác trả conflict. Form tạo key cho một lần gửi, giữ key khi retry lỗi mạng; không dùng phone làm key.

Không public endpoint tra cứu lead qua mã receipt. Khi DB lưu thất bại, trả lỗi và giữ form để khách thử lại; không báo thành công dựa trên việc email đã gửi.

### E.3 Upload, xử lý và phục vụ ảnh

```mermaid
sequenceDiagram
    actor A as Admin
    participant S as Media service
    participant O as Private storage
    participant DB as Database
    participant J as Image runner
    A->>S: Upload có xác thực
    S->>S: Kiểm tra byte/type/size
    S->>O: Lưu source riêng tư, key bất biến
    S->>DB: PENDING asset + image job
    S-->>A: Đã nhận, đang xử lý
    J->>DB: Claim asset job
    J->>O: Đọc source
    J->>J: Decode, auto-orient, strip metadata, WebP resize
    J->>O: Ghi variants
    J->>DB: Transaction metadata + READY
    A->>S: Publish bài tham chiếu asset
    S->>DB: Kiểm tra READY và cập nhật public refs
```

Upload storage thành công nhưng DB lỗi tạo orphan: job cleanup chỉ xử lý object không còn tham chiếu và vượt thời gian chờ đề xuất 7 ngày. Job chết sau upload variants: retry cùng key/hash, không tạo asset trùng. Thất bại một variant bắt buộc chưa đánh dấu READY; giữ source để thử lại.

Đề xuất auto-orient/strip EXIF thực hiện trước khi phát sinh public variants. Original luôn riêng tư, không dùng làm fallback public vì có thể chứa GPS và kích thước quá lớn. Storage/provider lỗi khi đọc ảnh: trả placeholder an toàn, không vô tình mở origin riêng tư.

### E.4 Import CSV

1. Admin tải template và chuẩn bị CSV cùng Media IDs hoặc HTTPS URLs.
2. Server kiểm tra file, parse và lưu batch private; validate fields, loại hình, duplicate, refs và URL policy. Không tải hàng trăm ảnh trong request preview đồng bộ.
3. Preview hiển thị lỗi cấu trúc/nội dung theo dòng. Các URL chỉ mới kiểm tra cú pháp/policy được ghi “chưa tải ảnh”; preview không hứa URL chắc chắn tải được.
4. Chỉ cho confirm khi không có lỗi validation; lưu immutable normalized rows và fingerprint. Batch preview đề xuất hết hạn sau 24 giờ; confirm lại kiểm tra DB để phát hiện thay đổi từ lúc preview.
5. Runner tải/chuẩn hóa ảnh với timeout và retry; ảnh lỗi báo tại row. Với URL đã từng nhập, chỉ tái dùng asset khi quyền và checksum phù hợp, không suy luận chỉ từ tên file.
6. Khi row sẵn sàng, transaction tạo bài DRAFT + Media refs + liên kết created_project_id + row success. Unique constraints là lớp cuối chống trùng.
7. Row lỗi runtime không rollback bài đã tạo của row khác; kết quả phải ghi rõ phần thành công/thất bại. Retry cùng batch/row không tạo bài lần hai, không sửa bài đã tạo dù Admin đã chỉnh bài đó.
8. Admin xem bài nháp và xuất bản riêng. Không có “import và publish” một bước.

Không giữ transaction DB mở trong khi download/resize ảnh. TDD phải chứng minh việc đánh dấu row và tạo bài là atomic trên DB đã chọn, không giả định transaction API Node tương đương D1.

### E.5 Khái toán và snapshot *(DEFERRED POST-MVP — `OD-01 = C`)*

> **Trạng thái MVP:** Theo `OD-01 = C`, chức năng khái toán bị **hoãn hoàn toàn khỏi MVP** và `7` API khái toán đã loại khỏi `openapi.json v2.1.0`. Bảng `estimator_settings` và `lead_estimates` được giữ làm bảng dự phòng trong `schema.sqlite.sql v2.1.0`. Quy tắc dưới đây chỉ áp dụng khi Owner mở CR kích hoạt ở giai đoạn sau.

**Mô hình cấu hình đề xuất:** engine có `formula_key` trong danh sách được code hỗ trợ; config chứa đơn giá, các lựa chọn, hệ số/biên độ nếu có, giới hạn diện tích, phạm vi bao gồm/không bao gồm, nội dung tham khảo. Không chạy JavaScript/SQL hay biểu thức tùy ý nhập trong Admin.

Phạm vi được xác nhận hiện tại là khả năng tắt/bật và cập nhật cấu hình; chưa có công thức nghiệp vụ được duyệt. Không mặc định copy công thức, mức ±8%, tỷ trọng hoặc khấu trừ phí thiết kế từ mockup. Khi ra mắt OFF, schema có thể lưu draft cấu hình nhưng chưa có `formula_key` được duyệt thì không thể bật. Công thức mới vượt khả năng engine vẫn có thể cần code; không hứa cập nhật mọi mô hình qua form.

Luồng đề xuất khi bật:

1. Client lấy cấu hình public đã duyệt và các lựa chọn hợp lệ.
2. Server validate và tính, trả amount/breakdown/disclaimer cùng proof chống chỉnh sửa chứa snapshot, config fingerprint và thời điểm. Proof chỉ là chi tiết kỹ thuật, không tạo module price versioning.
3. Khi gửi form, server xác thực proof và lưu chính kết quả khách đã thấy; không tin amount do client tự gõ và không tính lại âm thầm bằng giá mới.
4. Đề xuất proof hết hạn sau 24 giờ. Nếu giá thay đổi/tắt trong thời gian đó, proof hợp lệ vẫn được nhận làm snapshot lịch sử, ghi rõ thời điểm tính; tắt công cụ ngăn tính mới. Nếu proof sai/hết hạn, trả lỗi rõ, giữ form và cho khách gửi liên hệ không kèm snapshot hoặc tính lại nếu còn bật.
5. Lưu snapshot gồm đầu vào, tiền VNĐ, breakdown nếu có, disclaimer, công thức và cấu hình tối thiểu để giải thích kết quả. Không cần giữ mọi bản cấu hình trong một bảng lịch sử giá.

Quy tắc proof và thời hạn đã được người dùng duyệt cùng SDD v1.0. Quy tắc duyệt lại khi sửa giá được bổ sung thao tác “Lưu & Duyệt bật ngay” theo xác nhận người dùng, ghi tại C.3 và D.3.

### E.6 Error handling và concurrency

| Tình huống | Hành vi |
|---|---|
| Dữ liệu không hợp lệ | Lỗi theo trường; không ghi một phần trong cùng use case |
| Hết phiên / CSRF sai | Từ chối; không tự retry thao tác ghi sau đăng nhập mà không Admin chủ động gửi lại |
| Revision cũ | Conflict; cho tải bản mới và giữ nội dung đang nhập để đối chiếu; không last-write-wins |
| Slug/code trùng | Conflict rõ ở bài/CSV; không tự đổi giá trị |
| DB busy / lỗi tạm | Retry giới hạn khi thao tác idempotent; trả lỗi có request ID nếu không hoàn tất |
| Storage/ảnh lỗi | Asset FAILED, giữ nguồn khi an toàn, retry; không publish với cover hỏng |
| Provider email lỗi | Lead vẫn tồn tại; job retry/failed hiển thị Admin |
| Job process restart | Lease hết hạn, tiếp tục theo trạng thái; dedupe tránh tạo lại kết quả |
| Quá giới hạn | Rate limit hoặc payload too large; thông báo thời điểm có thể thử lại |
| Dịch vụ ngoài timeout | Timeout hữu hạn; không giữ transaction DB hay request public vô thời hạn |

Chi tiết HTTP status/error code/request schema thuộc TDD; SDD yêu cầu error envelope nhất quán có code, message an toàn, field errors và request ID. Không gửi stack trace, SQL hoặc secrets cho client.

### E.7 Security requirements

- HTTPS; session và CSRF như B.4; secret chỉ phía server, tách sandbox/production.
- Prepared queries, rich text sanitization, output escaping, CSP phù hợp, kiểm tra Origin/CORS; không wildcard credentialed CORS.
- Kiểm tra magic bytes và decode ảnh; giới hạn pixel và tài nguyên tránh decompression bomb; file key do hệ thống cấp, không dùng filename làm đường dẫn.
- CSV/remote image download chỉ Admin; bảo vệ SSRF xuyên redirect/DNS, không rò credentials nguồn vào log. Nếu runtime không kiểm soát DNS/IP được, chỉ cho phép domain nguồn được cấu hình và đã kiểm chứng; không mở proxy URL tùy ý.
- Rate limit triển khai bền vững/phù hợp runtime; không dựa hoàn toàn vào in-memory map trên nhiều isolates/instances. TDD chọn platform rate limiter hoặc DB mechanism với tải phù hợp.
- [SUPERSEDED bởi P12 — ADR 2026-11-15, TDD §E.11] Đề xuất cũ 5 lần/10 phút/IP được thay bằng giới hạn lead 3 lần/10 phút và 10 lần/ngày theo trusted-IP bucket; kết hợp key và honeypot (hành vi honeypot: TDD §E.3a); hiệu chỉnh tránh chặn mạng NAT. Không triển khai CAPTCHA mặc định nếu chưa có bằng chứng cần thiết.
- Lead chỉ Admin đọc; tránh analytics và log chứa tên, phone, email, message hoặc estimate proof. Không đưa PII vào URL.
- TD-05 đã duyệt: lead giữ12tháng; yêu cầu xóa được ẩn ngay và hard-delete trong7ngày; jobs/audit/UNKNOWN giữ ít nhất30ngày. ProjectOwner chịu trách nhiệm notice/mục đích thu thập và xác minh thực thi trước production. Backup immutable hết hạn theo rolling14ngày; restore phải áp lại deletion ledger trước mở phục vụ, không phục hồi dữ liệu đã yêu cầu xóa để dùng lại.
- Audit mức tối thiểu: login/logout, thu hồi phiên/khôi phục Admin (thay "reset" vì không còn password nội bộ theo TD-02), publish/unpublish, đổi slug, sửa homepage *(và estimator nếu kích hoạt sau MVP — `OD-01=C`)*, confirm import và đổi trạng thái lead; không lưu toàn bộ PII/`adminNote`/password trong change summary.

### E.8 Logging, monitoring và recovery

Structured logs chứa timestamp, severity, request/job ID, module, action, duration và error code; UI chỉ hiển thị lỗi an toàn. Theo dõi API latency/error, số lead lưu thất bại, tuổi email job chưa gửi, image failures, import failures, dung lượng disk/storage và backup gần nhất.

Không xây dashboard monitoring riêng trong MVP. Dùng log/metrics của hạ tầng và trạng thái công việc trong Admin; cảnh báo email hỏng không chỉ dựa vào chính provider email đó. Log nền tảng hoặc kênh cảnh báo thay thế phải quan sát được khi email provider gián đoạn.

Backup baseline sửa theo TD-05 được người dùng duyệt ngày15/11/2026: DB snapshot nhất quán hằng ngày, **rolling14ngày thay30ngày**, bản sao khác failure domain; Media source + variants + manifest được sao lưu riêng, credentials được quản lý tách khỏi bản backup. Object storage bền vững hoặc D1 Time Travel không thay thế backup phối hợp và kiểm thử restore. Không suy ra gói Free cung cấp14ngày Time Travel; khả năng đạt baseline trong$0/tháng vẫn là release gate.

Restore phải đối chiếu DB refs với object manifest, kiểm tra cover/gallery, identity mapping/allowlist và lead count. Sau restore thu hồi session cũ, xác minh lại Access/IdP cấu hình, không tự gửi lại tất cả email job đã gửi; so sánh provider references/đánh dấu recovery để tránh spam. Chạy thử khôi phục trước production và định kỳ đề xuất mỗi quý.

Rollback app dùng artifact trước đó; migrations ưu tiên tương thích ngược. Rollback source không tự rollback DB hoặc Media. Lỗi migration phải có backup và đường phục hồi được TDD quy định.

## F. Sandbox benchmark — đầu vào thiết kế cho giai đoạn triển khai

### F.1 Mục tiêu và tính công bằng

*[HISTORICAL — Phase 2/4 Benchmark Framing]* Chưa chạy sandbox ở thời điểm Phase 2; theo yêu cầu khảo sát Phase 4, bộ tiêu chí được mở rộng cho A/B/C/D (kết quả đo thực tế đã lưu trong `reports/`); không ghi số liệu giả hoặc kết luận “tối ưu” khi chưa đo.

Đề xuất dataset: 200 bài, 2.000 ảnh nguồn có phân bố kích thước thực tế, một CSV 500 dòng và một số file lỗi có chủ đích. Đây là tải kiểm thử giả lập, không phải dự báo kinh doanh. Dùng ảnh được phép sử dụng và dữ liệu lead tổng hợp; không copy PII production.

Chạy cùng giao diện, dữ liệu, profiles ảnh, email workload và vùng đo. Ghi rõ runtime version, gói dịch vụ, máy/region, concurrency, cache cold/warm, network profile và ngày đo. Không so latency local với edge rồi kết luận về production.

### F.2 Kịch bản và tiêu chí đề xuất

| Kịch bản | Cách đánh giá |
|---|---|
| Public read | 20 khách đồng thời trong 10 phút, trang chủ + chi tiết; p50/p95, lỗi, dữ liệu mới sau publish |
| Contact | 5 submit/giây trong 60 giây; đủ lead tương ứng key, không mất/trùng do retry; dùng test mode riêng để không vô hiệu rate limit production |
| Mixed workload | Public read trong lúc import/resize; đo suy giảm API, memory/CPU và queue delay |
| Media | 100 ảnh đại diện, đo throughput, peak memory, byte giảm, chất lượng mắt thường; ảnh nháp không truy cập công khai |
| CSV | Batch 500 dòng + duplicate, URL lỗi, restart giữa chừng; xác minh kết quả từng dòng và retry không tạo thêm bài |
| Email failure | Provider timeout/5xx, runner restart; lead vẫn lưu, retries quan sát được |
| Recovery | Restore DB + Media trên môi trường sạch, đo RPO/RTO và kiểm tra references |
| Solo operations | Thử deploy, cập nhật secret, xem lỗi, backup/restore; ghi số bước và thời gian thực tế |

Mô hình chi phí báo cáo ba mức tải, ví dụ 1.000 / 10.000 / 50.000 lượt xem trang/tháng với cùng giả định ảnh/lượt, cache hit, storage và transforms. Tính cả host, DB, requests, lưu trữ, image processing, email và thời gian quản trị. Không coi các mức này là mục tiêu traffic đã xác nhận.

### F.3 Điều kiện lựa chọn

Loại phương án không bảo đảm quyền ảnh nháp, lưu lead + notification job atomic, khôi phục dữ liệu hoặc nội dung mới sau lần đọc tiếp. Với phương án đạt yêu cầu, chấm điểm theo trọng số đã được người dùng duyệt: vận hành/bảo trì 35%, độ tin cậy/restore 25%, tổng chi phí 20%, hiệu năng 20%. Không dùng điểm để bỏ qua lỗi bảo mật hoặc mất dữ liệu.

Kết quả sandbox phải dẫn tới quyết định một stack, ghi rõ dữ liệu đo và giới hạn. Nếu các ứng viên không đạt, điều tra nguyên nhân và báo cáo trước khi đề xuất thêm stack ngoài A/B/C/D.

## G. Traceability và kiểm chứng thiết kế

Đây là ánh xạ Product Brief → SDD và hướng kiểm chứng thiết kế *(kiểm chứng chuẩn tắc hiện hành xem thêm `SCOPE_OF_WORK.md` & `DEFINITION_OF_DONE.md`)*.

| Nguồn | Thiết kế SDD | Hướng kiểm chứng sau này |
|---|---|---|
| BR-01, FR-01/02, NFR-01/07 | A.1, B.2, C | Public journey, visual review, metadata/SEO |
| BR-02, FR-13, NFR-03 | B.4, C.1, E.7 | Session/CSRF/authorization, không public Admin data |
| BR-03, FR-04 | B.2, D.3, E.1 | Draft URL/API/media bị chặn, publish/unpublish nhất quán |
| BR-04/05, FR-06 | A.2, D.3–D.4, E.4 | CSV và bài thủ công cùng rule, retry không overwrite |
| FR-03/07, NFR-02 | B.6, C.3–C.4, E.3 | Keyboard/touch comparator, variants/metadata, upload failures |
| FR-05 | C.3, D.1, D.4 | Sửa từng section cố định, refs và validation |
| BR-06, FR-08/09/10 | D.1, E.2, E.6 | Transaction, idempotency, email outage, Inbox trạng thái |
| BR-07/08/09, FR-11/12 *(DEFERRED POST-MVP — `OD-01=C`)* | D.3, E.5 *(dự phòng sau MVP)* | Route inventory xác nhận không mở API khái toán ở MVP; OFF/ON/proof chỉ kiểm khi mở CR sau MVP |
| BR-10, NFR-08/09 | B.1, B.3, B.7, F | Adapter contracts và giới hạn module, vận hành thực tế |
| NFR-04 | D.4, E.7 | Rate limit, honeypot, legitimate retry |
| NFR-05/06/10 | A.6, E.8, F | Restore drill, logs không PII, benchmark |

## H. Quyết định baseline và vấn đề còn mở

### H.1 Các quyết định đã được duyệt cùng SDD

1. *[HISTORICAL → Đã chốt ADR Stack]* Modular monolith; public SSR; khảo sát bốn sandbox A/B/C/D ở Phase 4 và đã chốt có điều kiện `Workers/Hono + D1` theo ADR `2026-11-15`.
2. Media source riêng tư, quản lý tham chiếu public, ingest URL thay vì hotlink; profiles/giới hạn tại B.6.
3. Không cache HTML/content API trong MVP để đáp ứng đọc dữ liệu mới; kiểm tra quyền trước phục vụ ảnh.
4. CSV chặn confirm khi preview có lỗi, chỉ tạo nháp; xử lý lỗi runtime theo từng row và retry idempotent.
5. Cho sửa slug sau xuất bản và hiển thị cảnh báo ảnh hưởng link cũ; không có bảng redirect ở MVP. Sửa bài public có hiệu lực sau lưu, chưa có draft revision song song.
6. Lưu lead + notification job atomic, gửi email tối thiểu PII, retry có giới hạn và có khả năng nhận email trùng khi provider timeout.
7. *(DEFERRED POST-MVP — `OD-01=C`)* Thiết kế khái toán tham khảo đã lưu ở v1.1 (lưu dở mất duyệt/OFF, “Lưu & Duyệt bật ngay” atomic, snapshot proof có thời hạn) nay được hoãn hoàn toàn khỏi MVP; chỉ kích hoạt khi có CR mới của Owner.
8. Các ngưỡng dữ liệu/hiệu năng/backup và benchmark đã được duyệt làm baseline để kiểm chứng; chưa phải kết quả đo.

Người dùng đã duyệt toàn bộ danh sách với hai điều chỉnh ở #5 và #7, đồng thời duyệt trọng số sandbox F.3: vận hành/bảo trì 35%, tin cậy/restore 25%, chi phí 20%, hiệu năng 20%. Đây chưa phải kết quả benchmark.

### H.2 Đầu vào chưa có và gate tương ứng

| Vấn đề | Có chặn duyệt SDD không? | Phải giải quyết trước |
|---|---|---|
| Công thức/bảng giá/phạm vi khái toán *(DEFERRED POST-MVP — `OD-01=C`)* | Không (đã hoãn khỏi MVP) | Chỉ cần khi Owner mở CR kích hoạt Khái toán sau MVP |
| Stack/framework, email provider | Đã chốt hướng qua ADR/TD-02–04 | Workers/Hono + D1, Access/IdP MFA, R2/Images/Resend; capability/cost gates trước production |
| Domain, email nhận/gửi và credentials | Không | Kiểm thử tích hợp thật và production |
| Dữ liệu/ảnh thật và quyền sử dụng | Không | Xuất bản nội dung thật |
| Chính sách retention/xóa lead và nội dung thông báo dữ liệu | Retention đã chốt TD-05; notice cần hoàn thiện | Production readiness và kiểm chứng xóa/restore |
| Ngân sách hosting và quy mô traffic | TD-05 đã chốt | $0/tháng, Workers cap70k/ngày, peak<300/phút, D1 read3M/write50k/ngày; phải chứng minh headroom/capability trước release |
| Template CSV chi tiết, SQL/API, library versions | Đã đồng bộ tại `TDD v2.4` & `contracts v2.1.0` | Pin package versions khi lập bản build ứng dụng được duyệt |
| Chấp thuận các đề xuất H.1 | Đã hoàn tất (cập nhật Business MVP tại `v1.4`) | Đã đồng bộ sang `DDD v1.2` / `TDD v2.4` / `SoW & DoD v1.0.4` |

Các open items không được dùng để mở rộng phạm vi MVP âm thầm. *[HISTORICAL — Phase 2]* Ghi chú chuyển sang Phase 3 — DDD đã hoàn tất; hiện giữ cấm tự lập Implementation Plan, viết code hoặc deploy khi chưa có lệnh của Owner.

## I. Nguồn kỹ thuật

Tra cứu ngày 2026-11-14, chỉ nguồn chính thức. Tính năng, giới hạn và giá phải kiểm tra lại ở TDD/sandbox; các nhận định lựa chọn kiến trúc trong tài liệu là phân tích của dự án, không phải khuyến nghị trực tiếp từ nhà cung cấp.

- **S1:** [Sharp — Resizing images](https://sharp.pixelplumbing.com/api-resize/).
- **S2:** [Sharp — Output options](https://sharp.pixelplumbing.com/api-output/).
- **S3:** [Cloudflare Images — Optimize with Workers](https://developers.cloudflare.com/images/optimization/binding/).
- **S4:** [Cloudflare Images — Overview](https://developers.cloudflare.com/images/).
- **S5:** [Cloudflare Workers — Node.js compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/).
- **S6:** [Cloudflare R2 — Pricing](https://developers.cloudflare.com/r2/pricing/).
- **S7:** [Cloudflare Images — Pricing](https://developers.cloudflare.com/images/pricing/).
- **S8:** [SQLite — Write-Ahead Logging](https://www.sqlite.org/wal.html).
- **S9:** [SQLite — Online Backup API](https://www.sqlite.org/backup.html).
- **S10:** [Cloudflare D1 — Time Travel and backups](https://developers.cloudflare.com/d1/reference/time-travel/).

## J. Lịch sử thay đổi

| Phiên bản | Ngày | Thay đổi |
|---|---|---|
| 1.0 | 2026-11-14 | SDD đầu tiên theo Phase 1 được duyệt; bổ sung phân tích Media, kiến trúc module, CSV, snapshot và tiêu chí sandbox; chờ phê duyệt |
| 1.1 | 2026-11-14 | Ghi nhận phê duyệt v1.0; cho sửa slug sau xuất bản với cảnh báo, không redirect; bổ sung thao tác atomic “Lưu & Duyệt bật ngay”; xác nhận trọng số sandbox; được chuyển Phase 3 |
| 1.2 | 2026-11-14 | Theo chỉ định người dùng ở Phase 4, mở rộng từ hai thành bốn sandbox ứng viên, giữ hợp đồng nghiệp vụ và trọng số đã duyệt; TDD không chốt stack trước benchmark |
| 1.3 | 2026-11-16 | Biên tập theo Decision Register v2 do ProjectOwner phê duyệt (G-10, G-12, DISC-01/03/05/07): tham chiếu TDD v2.3, typography theo DESIGN.md, bỏ tiền tố số ở bảng surfaces, đánh dấu SUPERSEDED rate limit cũ, `breakdown_document` theo contract, audit theo TD-02. Không đổi nghiệp vụ. Bản v1.2 giữ tại `history/SDD-v1.2.md`. |
| 1.4 | 2026-11-17 | Đồng bộ Design Baseline theo 26 Business Decisions & phê duyệt `OD-01=C`, `OD-02=B`, `OD-03=B`, `CR-BW-01..07`: hoãn Khái toán khỏi MVP, thêm 3 trang SSR `/gioi-thieu`, `/dich-vu`, `/lien-he`, lọc theo dịch vụ (`ServiceCode`), Hero `slides`, `zaloUrl` & link `mapUrl`, 1 ghi chú ngắn `adminNote`, `interestedService`, và Bulk API (`serviceToken`). Giữ Path 1 CLI Ed25519. Hợp nhất Phụ lục Candidate C1 vào thân chính. |

---

## K. Nguyên tắc Hành vi UX cho Solo Admin & Chuẩn bị Plan

1. **Plain Language & Không lộ Engine Jargon:** Giao diện `/admin` diễn đạt mọi trạng thái và hành động bằng ngôn ngữ nghiệp vụ tiếng Việt tự nhiên cho Solo Admin; không hiển thị raw JSON, tên bảng DB, `enum` kỹ thuật hoặc stack nội bộ trong nhãn/nút bấm (`DESIGN.md §7`).
2. **Thao tác gọn, không Wizard dư thừa:** Sửa bài, gán Media, đổi trạng thái Lead (`Mới` ↔ `Đã xử lý`) và cập nhật `1` ghi chú ngắn `adminNote` thực hiện trực tiếp trên màn hình đối tượng; chỉ dùng modal xác nhận 1 CTA cho các tác vụ nhạy cảm (`unpublish` khi vướng Hero, `confirmImport`, `retryNotification`).
3. **Không dùng Emoji:** Toàn bộ icon trong Public và `/admin` dùng SVG nét mảnh chuẩn Design System.
4. **Điểm kiểm soát Plan:** Không thêm tính năng ngoài `SCOPE_OF_WORK.md v1.0.4` khi lập Implementation Plan; giữ nguyên `OD-01=C`, `OD-02=B`, `OD-03=B`, Path 1 CLI Ed25519 và `Production = NO-GO`.

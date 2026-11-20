# KGX Monograph & Atelier — Product Brief

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.0 |
| Phase | 1 — Discovery & Brainstorm |
| Trạng thái | Đã được người dùng phê duyệt trong hội thoại |
| Ngày ghi tài liệu | 2026-11-14 |
| Mục đích | Lưu Output Phase 1 v1.0 đã duyệt và các xác nhận bổ sung trước SDD |
| Tài liệu kế tiếp | [SDD.md](./SDD.md) — Phase 2, trạng thái phê duyệt độc lập |

## 1. Product Vision

Xây dựng showroom số KGX theo Design System v3.0, giúp khách hàng khám phá công trình, cảm nhận năng lực thiết kế–thi công–chế tác và gửi yêu cầu tư vấn; một Admin có thể tự quản trị nội dung và tiếp nhận liên hệ.

Sản phẩm dành cho Công ty Cổ phần Kiến trúc Không Gian Xanh (KGX). Thông tin doanh nghiệp do người dùng cung cấp: hoạt động từ năm 2011, phục vụ tại TP.HCM, Bà Rịa – Vũng Tàu, Đà Nẵng và có xưởng chế tác nội thất riêng rộng 2.500m². Các thông tin công khai phải được chủ sản phẩm kiểm tra trước xuất bản.

## 2. Problem Statement

KGX cần một nơi giới thiệu công trình chuyên nghiệp, thống nhất hình ảnh thương hiệu và chuyển sự quan tâm của khách thành yêu cầu liên hệ có thông tin rõ ràng.

Hệ thống cần giảm công sức đăng bài, quản lý ảnh và theo dõi liên hệ cho một người vận hành. Doanh nghiệp chưa có workflow sales/KTS cố định cần số hóa trong MVP.

Cả `kgx-app/` và `cloudflare-worker/` hiện có được xem là prototype tham khảo. Hệ thống mới được phân tích và thiết kế từ đầu, không bắt buộc kế thừa kiến trúc hoặc công nghệ cũ.

## 3. Target Users & User Personas

| Persona | Nhu cầu chính | Kết quả mong muốn |
|---|---|---|
| Khách đang tìm đơn vị thiết kế/thi công | Xem công trình, hình ảnh thực tế, dịch vụ và năng lực KGX | Đánh giá mức độ phù hợp và gửi yêu cầu tư vấn |
| Khách đã có nhu cầu tương đối rõ | Cung cấp loại hình, diện tích, ngân sách tham khảo khi công cụ được bật | Admin hiểu bối cảnh trước khi gọi lại |
| Solo Admin | Tự đăng nội dung, quản lý ảnh, cập nhật thông tin và xem liên hệ | Vận hành website thuận tiện, ít thao tác kỹ thuật |

Chưa xác định phân khúc khách hàng hoặc khu vực ưu tiên hẹp hơn; MVP phục vụ khách quan tâm các dịch vụ KGX đã mô tả.

## 4. Core Features & MVP Scope

| Nhóm | Chức năng trong MVP |
|---|---|
| Public Showcase | Trang chủ, lọc công trình theo loại hình, trang chi tiết, gallery, Before/After khi có dữ liệu, công trình liên quan, CTA liên hệ |
| Nội dung thương hiệu | Hero, dịch vụ, đánh giá khách hàng, năng lực xưởng, văn phòng và hotline |
| Admin CMS | Tạo và sửa bài; quản lý `DRAFT` / `PUBLISHED`; chọn ảnh bìa, sắp xếp gallery, quản lý cặp Before/After |
| Mẫu bài | Công trình và “sản phẩm quảng cáo” dùng chung mẫu nội dung; chưa có catalog sản phẩm riêng |
| Nhập CSV | Mẫu cố định; kiểm tra, xem trước, báo lỗi từng dòng; chỉ tạo bài nháp mới |
| Media | Upload và chọn ảnh từ thư viện; CSV tham chiếu ảnh bằng URL hoặc Media đã upload |
| Cấu hình nội dung | Admin sửa nội dung trong bố cục cố định; không có page builder |
| Form liên hệ | Họ tên và số điện thoại bắt buộc; email, khu vực, lời nhắn tùy chọn; snapshot khái toán nếu có |
| Admin Inbox | Xem danh sách và chi tiết yêu cầu; trạng thái `Mới` / `Đã xử lý` |
| Email | Báo cho Admin khi có liên hệ mới |
| Khái toán | Có trạng thái bật/tắt; chỉ bật khi đã cấu hình đủ và duyệt bảng giá; không tự sinh BOQ |
| Xác thực | Một tài khoản Admin chính; không có phân quyền bốn cấp trong MVP |

### 4.1 Bốn surfaces

1. **Public Monograph — `/`:** trang chủ showroom với các section cố định.
2. **Project Monograph — `/du-an/:slug`:** trang chi tiết hồ sơ công trình/nội dung quảng cáo theo mẫu chung.
3. **Login Gate — `/admin` khi chưa đăng nhập:** xác thực Admin.
4. **Admin Workspace — `/admin` khi đã đăng nhập:** CMS, Media, nội dung trang chủ, Inbox và cấu hình khái toán.

Các section cố định trên trang chủ gồm hero, công trình, dịch vụ, bản sắc/đánh giá, xưởng/Before–After, khái toán và liên hệ. Khi khái toán tắt, không hiển thị kết quả tiền chưa được xác nhận; vẫn có đường dẫn yêu cầu tư vấn.

### 4.2 Ngoài MVP

- CRM nhiều bước, phân công KTS và phễu bán hàng.
- RBAC bốn cấp và quản lý nhân sự nhiều vai trò.
- Đặt lịch có xác nhận.
- Tự sinh BOQ chi tiết hoặc dự toán kỹ thuật.
- Quản lý phiên bản giá phức tạp và báo cáo chuyển đổi nâng cao.
- Real-time push bằng WebSocket/SSE.
- Đa ngôn ngữ và page builder.
- Catalog sản phẩm riêng hoặc chức năng bán hàng.
- Nhập ZIP ảnh, CSV ghi đè hoặc cập nhật bài hiện có.
- Hệ thống plugin tổng quát hoặc microservices cho MVP.

## 5. User Flows

### 5.1 Khám phá và liên hệ

Khách mở trang chủ → lọc/xem công trình → mở chi tiết → gửi form → hệ thống lưu yêu cầu → hiển thị thành công → gửi email thông báo Admin.

### 5.2 Khái toán khi được bật

Khách chọn thông số → xem ngân sách tham khảo → chuyển sang form với snapshot → gửi yêu cầu → Admin xem cấu hình và số tiền khách đã thấy.

Khi khái toán tắt, website không hiển thị số tiền chưa được xác nhận và vẫn cung cấp đường dẫn tư vấn. Việc chưa có công thức không chặn ra mắt MVP.

### 5.3 Đăng bài thủ công

Admin đăng nhập → tạo bài nháp → nhập nội dung và ảnh → kiểm tra → xuất bản → khách thấy nội dung mới khi tải lại hoặc chuyển trang.

### 5.4 Import hàng loạt

Admin tải CSV → hệ thống kiểm tra và hiển thị xem trước/lỗi từng dòng → Admin xác nhận nhập → tạo các bài nháp → Admin kiểm tra và xuất bản.

### 5.5 Xử lý liên hệ

Admin nhận email hoặc mở Inbox → xem yêu cầu → liên hệ khách bên ngoài hệ thống → đánh dấu `Đã xử lý`.

## 6. Business Requirements

| ID | Yêu cầu |
|---|---|
| BR-01 | Website ưu tiên thể hiện năng lực KGX và tiếp nhận yêu cầu tư vấn |
| BR-02 | Một Admin tự vận hành nội dung và Inbox |
| BR-03 | Chỉ bài `PUBLISHED` được công khai; bài `DRAFT` không lộ qua trang chi tiết hoặc API công khai |
| BR-04 | Công trình và nội dung quảng cáo dùng chung mẫu bài |
| BR-05 | CSV chỉ tạo bài nháp mới, không cập nhật hoặc ghi đè bài hiện có |
| BR-06 | Mọi yêu cầu liên hệ hợp lệ được lưu trước khi thông báo email |
| BR-07 | Khái toán chỉ mang tính tham khảo; không phải dự toán kỹ thuật hoặc báo giá hợp đồng |
| BR-08 | Khái toán được phép tắt tại thời điểm ra mắt |
| BR-09 | Snapshot đã gửi không thay đổi khi Admin sửa đơn giá hoặc cấu hình |
| BR-10 | Bổ sung module sau này phải hạn chế ảnh hưởng đến chức năng và dữ liệu đang hoạt động |

## 7. Functional Requirements & Acceptance Criteria

| ID | Yêu cầu và điều kiện nghiệm thu chính |
|---|---|
| FR-01 | Khách xem, lọc và mở đúng hồ sơ công trình đã xuất bản |
| FR-02 | Trang chi tiết hiển thị nội dung và ảnh đã nhập; phần tùy chọn không có dữ liệu được xử lý phù hợp |
| FR-03 | Before/After hoạt động trên máy tính và thiết bị cảm ứng, có cách thao tác tiếp cận được |
| FR-04 | Admin tạo, sửa, lưu nháp và xuất bản bài; thay đổi xuất hiện sau khi khách tải lại/chuyển trang |
| FR-05 | Admin sửa được các nội dung trang chủ đã thống nhất trong bố cục cố định |
| FR-06 | CSV có mẫu, kiểm tra trước khi ghi, xem trước và chỉ rõ dòng/trường lỗi; không âm thầm ghi đè dữ liệu |
| FR-07 | Admin upload, chọn và sắp xếp ảnh cho bài |
| FR-08 | Form kiểm tra trường bắt buộc và định dạng; chỉ báo thành công sau khi lưu yêu cầu thành công |
| FR-09 | Inbox hiển thị thông tin liên hệ, thời điểm gửi, trạng thái và snapshot nếu có |
| FR-10 | Liên hệ đã lưu vẫn tồn tại nếu gửi email lỗi; có cơ chế gửi lại và theo dõi lỗi |
| FR-11 | Admin bật/tắt khái toán; không cho bật nếu thiếu cấu hình bắt buộc |
| FR-12 | Cấu hình khái toán hỗ trợ cập nhật đơn giá và các tham số trong mô hình công thức sẽ được xác nhận |
| FR-13 | Người chưa đăng nhập không thể truy cập dữ liệu hoặc thao tác quản trị |

Các quy tắc chi tiết về CSV trùng lặp, giới hạn ảnh và cấu hình khái toán được đặc tả ở các tài liệu thiết kế, có truy vết về những yêu cầu này.

## 8. Non-functional Requirements

| ID | Yêu cầu |
|---|---|
| NFR-01 | Giữ Design System v3.0, bố cục responsive và mục tiêu WCAG 2.2 AA |
| NFR-02 | Tối ưu ảnh và tốc độ hiển thị cho website thiên về hình ảnh |
| NFR-03 | Bảo vệ phiên Admin, kiểm soát truy cập, chống CSRF khi phù hợp, kiểm tra dữ liệu và upload |
| NFR-04 | Có biện pháp chống spam và giới hạn tần suất gửi form |
| NFR-05 | Có backup và quy trình khôi phục dữ liệu, ảnh và cấu hình |
| NFR-06 | Theo dõi được lỗi ứng dụng, lỗi gửi email và các thao tác quản trị quan trọng |
| NFR-07 | Nội dung công khai hỗ trợ SEO, URL ổn định và metadata chia sẻ |
| NFR-08 | Thiết kế module có trách nhiệm và giao tiếp rõ ràng, thuận tiện bổ sung tính năng |
| NFR-09 | Ưu tiên vận hành đơn giản và chi phí phù hợp với một Admin |
| NFR-10 | Ngưỡng hiệu năng, dung lượng và thời gian khôi phục phải được định lượng trước nghiệm thu |

“Đồng bộ tức thì” nghĩa là dữ liệu đã cập nhật được thấy khi tải lại hoặc chuyển trang; không cần đẩy thay đổi tới trang khách đang mở.

## 9. Định hướng kiến trúc để phân tích trong SDD

Định hướng ban đầu: một ứng dụng phân chia module rõ ràng, gồm Nội dung & Công trình, Media, Khái toán, Liên hệ, Thông báo và Xác thực.

Mục tiêu là giữ vận hành đơn giản và cho phép thêm module qua giao tiếp được xác định trước. Không cam kết mọi module tương lai đều có thể thêm mà không sửa code. Thay đổi nghiệp vụ hoặc mô hình công thức vượt khả năng cấu hình vẫn có thể cần phát triển thêm.

Node.js/SQLite, Workers/D1 và phương án khác chưa được chốt. SDD/TDD phải phân tích trade-off; sandbox benchmark ở giai đoạn triển khai sẽ kiểm chứng hiệu năng, chi phí và khả năng bảo trì cho một người quản trị. Không duy trì hai backend production chỉ vì đã có hai prototype.

## 10. Assumptions & Open Questions tại thời điểm duyệt Phase 1

| Nội dung | Trạng thái / thời điểm giải quyết |
|---|---|
| Công thức, phạm vi chi phí và bảng giá khái toán | Chờ cung cấp; không chặn ra mắt nếu công cụ tắt |
| Biên độ ±8% và tỷ trọng 52%–28%–20% | Chưa xác nhận; không coi là quy tắc mặc định đã duyệt |
| Khả năng cấu hình không cần code | Áp dụng trong mô hình công thức được hỗ trợ; công thức mới có thể cần phát triển thêm |
| File mockup chuẩn chính xác | Đã được người dùng xác nhận bổ sung; xem mục 11.1 |
| Chi tiết CSV, giới hạn media, xử lý URL ảnh | Chốt trong SDD/TDD |
| Nhà cung cấp email, tên miền và hạ tầng | Chốt sau phân tích trade-off |
| Số lượng bài/ảnh, lưu lượng dự kiến, ngưỡng hiệu năng | Cần định lượng trong thiết kế và benchmark |
| Thời hạn lưu lead, thao tác xóa và thông báo dữ liệu cá nhân | Cần xác định trước production |
| Nội dung thực tế, ảnh và quyền sử dụng | Cần kiểm tra trước xuất bản |

Chưa có hạn ra mắt, ngân sách vận hành hàng tháng hoặc yêu cầu nơi lưu trữ dữ liệu bắt buộc được đặt ra. Điều này không có nghĩa mặc định giữ dữ liệu khách vô hạn hoặc bỏ qua việc xác định chi phí vận hành.

## 11. Xác nhận bổ sung trước Phase 2

### 11.1 Mockup chuẩn duy nhất

Người dùng xác nhận HTML **KGX Monograph & Atelier v3.0**, bốn surfaces, Design System v3.0, góc vuông `0px`, là chuẩn giao diện duy nhất để tham chiếu trong SDD.

Trong workspace, SDD đã đối chiếu và ánh xạ tới [kgx_interior_architecture_editorial_studio_redesign_v2.html](../kgx_interior_architecture_editorial_studio_redesign_v2.html), có nội dung nhận diện v3.0 dù tên file có hậu tố `v2`. Đây là kết quả ánh xạ file của SDD, không phải một mockup mới do Product Brief lựa chọn.

Các token cốt lõi từ yêu cầu: KGX Green `#236130`, Archival Paper `#F4F1EA`, Vellum `#FAF8F3`, Charcoal `#141815`; typography Cormorant Garamond, Be Vietnam Pro và JetBrains Mono.

### 11.2 FR-05 — sửa nội dung bằng form

Admin cập nhật tiêu đề, mô tả, ảnh, số điện thoại và địa chỉ của các section cố định hiện có. Không cần page builder hoặc công cụ thay đổi layout tổng quát.

### 11.3 NFR-02 và NFR-05 — Media

SDD phải đánh giá rõ:

- Tự động nén và resize ảnh WebP.
- Lưu ảnh trên local disk so với Object Storage như Cloudflare R2.
- Sự phù hợp của từng pipeline ảnh với hạ tầng ứng viên.
- Backup/khôi phục và các tiêu chí cần kiểm chứng trong sandbox benchmark.

Xác nhận này yêu cầu phân tích phương án; không có nghĩa đã lựa chọn R2, local disk hoặc nhà cung cấp xử lý ảnh.

## 12. Tiêu chuẩn hoàn thành MVP

Khách xem được showroom đúng thiết kế và gửi liên hệ được lưu an toàn. Admin tự đăng bài thủ công hoặc qua CSV, quản lý ảnh, cập nhật nội dung và xử lý Inbox. Email được theo dõi khi gửi lỗi; chức năng quan trọng có kiểm thử và dữ liệu có thể khôi phục.

Khái toán được phép tắt khi ra mắt. Nếu bật, phải có cấu hình và bảng giá được duyệt; không dùng số liệu giả để hoàn thành giao diện.

## 13. Quy trình phê duyệt và truy vết

Product Brief ghi lại baseline Phase 1 đã được duyệt. Các đề xuất mới trong SDD — như giới hạn dung lượng, ngưỡng benchmark, chính sách cache, slug, retry hoặc thời hạn snapshot — không tự động trở thành yêu cầu đã duyệt chỉ vì được nhắc trong tài liệu kế tiếp.

Thực hiện các phase theo thứ tự: Phase 1 → SDD → DDD → Technical Design Document → Consistency Review → Implementation Plan → AI Coding Readiness. Mỗi phase chờ người dùng phê duyệt trước khi chuyển tiếp. Không viết code khi chưa được yêu cầu.

Các tài liệu sau sử dụng mã BR/FR/NFR ở đây để truy vết. Nếu phát hiện mâu thuẫn, phải nêu rõ và thống nhất cập nhật thay vì âm thầm đổi nghiệp vụ.

## 14. Lịch sử tài liệu

| Phiên bản | Ngày | Nội dung |
|---|---|---|
| 1.0 | 2026-11-14 | Ghi thành file Output Phase 1 v1.0 đã được duyệt trong hội thoại, kèm ba xác nhận bổ sung trước SDD; không bổ sung phạm vi nghiệp vụ mới |

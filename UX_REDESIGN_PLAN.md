# PHƯƠNG ÁN TÁI THIẾT KẾ TRẢI NGHIỆM & GIAO DIỆN (`UX_REDESIGN_PLAN.md`)

**Dự án:** Không Gian Xanh (KGX) — Public Website & Admin CMS  
**Nguyên tắc cốt lõi:** Bảo toàn trọn vẹn DNA *Architectural Editorial* của KGX, loại bỏ mọi thành phần giả lập, nâng chuẩn khả năng đọc (WCAG 2.2 AA), tối ưu hóa chuyển đổi (CRO) và kết nối đồng bộ với hệ thống quản trị `/admin`.

---

## 1. Chiến lược Thiết kế Tổng thể (Design Direction)

### 1.1. Giữ vững DNA Thương hiệu KGX
- **Bảng màu nền tảng:**
  - *Forest Green* (`#236130`) & *Deep Green* (`#15391D`): Điểm nhấn thương hiệu, CTA chủ đạo, trạng thái xác thực.
  - *Paper* (`#F4F1EA`) & *Limestone* (`#EAE5DA`): Bề mặt giấy mỹ thuật ấm áp, tôn vinh nhiếp ảnh kiến trúc và vật liệu tự nhiên.
  - *Ink* (`#171715`) & *Accessible Muted* (`#565249` — nâng cấp từ `#6B675E` để đạt chuẩn WCAG 2.2 AA trên mọi nền sáng): Chữ in sắc nét, dễ đọc cho mọi lứa tuổi.
- **Hệ chữ (Typography):**
  - *Cormorant Garamond*: Tiêu đề kiến trúc giàu chất cảm biên tập.
  - *Be Vietnam Pro*: Văn bản nội dung tiếng Việt rõ ràng, mạch lạc, hỗ trợ đầy đủ dấu tiếng Việt.
  - *JetBrains Mono* (`tabular-nums`): Mã hồ sơ, diện tích, đơn giá khái toán, thông số kỹ thuật.
- **Triết lý thị giác:** Không sử dụng gradient tím/neon, không lạm dụng glassmorphism hay hiệu ứng chuyển động rườm rà. Mọi đường kẻ `1px` đều mang tính cấu trúc như một cuốn chuyên khảo kiến trúc (*Architectural Monograph*).

### 1.2. Sự phân tách rõ ràng giữa 2 môi trường
1. **Public Website (`/`) — Cảm xúc, Tĩnh tại & Thuyết phục:**
   - Nhịp điệu bất đối xứng có chủ đích, ưu tiên hình ảnh thực tế khổ lớn (*Photography-first*), dẫn dắt khách hàng từ *Cảm hứng công trình → Năng lực thiết kế & xưởng mộc → Đối chiếu thực tế → Khái toán ngân sách → Đặt lịch tư vấn*.
2. **Admin Dashboard (`/admin`) — Hiệu suất, Mật độ thông tin & Chính xác:**
   - Tách biệt hoàn toàn mã nguồn và đường dẫn, yêu cầu đăng nhập bảo mật phía server.
   - Bố cục Sidebar cố định + Topbar điều hướng + Bảng dữ liệu mật độ cao, bộ lọc tức thì, biểu đồ SVG đạt chuẩn mù màu (CVD-safe) và thao tác CRUD có xác nhận an toàn.

---

## 2. Phương án Cải thiện Chi tiết cho Public Website

### 2.1. Header & Navigation
- **Cấu trúc 7 mục chuẩn:** `Trang chủ` • `Dự án` • `Dịch vụ` • `Về KGX` • `Xưởng sản xuất` • `Khái toán` • `Liên hệ`.
- **CTA nổi bật:** Nút **`Đặt lịch tư vấn`** luôn hiện diện trên cả Desktop và Mobile (trên Mobile thu gọn nhãn hợp lý để không chiếm diện tích chiều dọc, chiều cao thanh header mobile gọn `64px`, desktop `84px`).
- **Tương tác & Tiếp cận:** Tự động đánh dấu mục đang xem (`aria-current="true"`), hỗ trợ điều hướng hoàn toàn bằng phím `Tab`, đóng menu di động bằng phím `Escape` hoặc chạm ra ngoài.

### 2.2. Hero Section
- **Trả lời trọn vẹn 4 câu hỏi trong 5 giây đầu tiên:**
  1. *KGX là ai?* — Công ty Cổ phần Kiến trúc Không Gian Xanh (thành lập từ 2011 tại TP.HCM, Vũng Tàu, Đà Nẵng).
  2. *Cung cấp dịch vụ gì?* — Giải pháp khép kín: Tư vấn Thiết kế Kiến trúc, Nội thất May đo & Thi công Xây dựng trọn gói.
  3. *Điểm khác biệt là gì?* — Sở hữu trực tiếp xưởng chế tác nội thất quy mô lớn cùng quy trình đồng bộ một đầu mối từ bản vẽ đến bàn giao thực tế.
  4. *Hành động tiếp theo?* — **Primary CTA:** `Xem dự án` (nền Forest Green `#236130`) + **Secondary CTA:** `Nhận tư vấn` (viền Ink `#171715`).
- ** Tinh gọn thông tin:** Loại bỏ các con số quảng cáo phóng đại chưa kiểm chứng ở vùng đầu trang; thay bằng thanh chỉ mục công trình tiêu biểu (`01 / 02 / 03`) đồng bộ trực tiếp từ dữ liệu CMS đã xuất bản.

### 2.3. Portfolio / Hệ thống Dự án & Trang Chi tiết Công trình
- **6 bộ lọc chuyên biệt:** `Tất cả`, `Biệt thự`, `Nhà phố`, `Căn hộ`, `Penthouse`, `Công trình thương mại` — cập nhật bộ đếm theo thời gian thực và hỗ trợ `aria-live`.
- **Project Card chuẩn hóa:** Ảnh đại diện tỷ lệ biên tập, Tên dự án, Địa điểm, Diện tích (`m²`), Loại hình, Năm thực hiện, Nhãn trạng thái (`Đã bàn giao` / `Đang hoàn thiện`) và nút `Xem chi tiết hồ sơ →` hỗ trợ bàn phím.
- **Trang / Khung Chi tiết Dự án (Project Detail View):**
  - **Project Overview:** Thông số quy mô, địa điểm, năm, chủ trì thiết kế.
  - **Gallery:** Bộ sưu tập ảnh thực tế đa góc có chú thích và chọn ảnh lớn.
  - **Design Concept & Materials:** Ý tưởng không gian, giải pháp vi khí hậu và bảng vật liệu chủ đạo.
  - **Floor Plan:** Sơ đồ mặt bằng bố trí công năng (hiển thị khi dự án được cấp quyền công bố từ Admin).
  - **Before / After riêng của dự án:** Kéo so sánh trực tiếp ngay trong hồ sơ công trình.
  - **Construction Progress:** Cột mốc tiến độ từ khảo sát, thiết kế 3D, sản xuất xưởng đến nghiệm thu bàn giao.
  - **Related Projects & Contextual CTA:** Gợi ý các công trình cùng loại hình và nút `Yêu cầu tư vấn công trình tương tự` tự động điền ngữ cảnh vào form.

### 2.4. Hệ thống 6 Nhóm Dịch vụ & Trang Chi tiết Dịch vụ
- Chuẩn hóa thành **6 nhóm dịch vụ độc lập** giúp khách hàng định vị đúng nhu cầu ngay lập tức:
  1. **Thiết kế kiến trúc**
  2. **Thiết kế nội thất**
  3. **Thi công xây dựng**
  4. **Thi công nội thất**
  5. **Xưởng sản xuất**
  6. **Cải tạo công trình**
- Mỗi dịch vụ có khung xem nhanh trực quan (hiển thị tốt trên cả mobile lẫn desktop) VÀ nút mở **Trang Chi tiết Dịch vụ** gồm: *Giới thiệu chuyên sâu, Quy trình làm việc 5 bước, Hạng mục thực hiện, Hồ sơ sản phẩm bàn giao, Dự án liên quan thực tế* và *CTA Yêu cầu tư vấn dịch vụ*.

### 2.5. Xưởng Sản xuất & Before/After Comparator Trung thực
- **Chấm dứt sử dụng 1 ảnh áp filter giả lập:** Hệ thống lưu trữ và hiển thị 2 file ảnh hoàn toàn độc lập (`before_image_url` — hiện trạng thô / bản vẽ phối cảnh kỹ thuật, và `after_image_url` — không gian hoàn thiện thực tế).
- **Nâng cấp tương tác đa phương thức:**
  - Kéo mượt bằng chuột (`pointerdown/pointermove`) và cảm ứng di động (`touch-action: pan-y`).
  - Điều khiển chuẩn bàn phím (`role="slider"`, phím `←` / `→` dịch chuyển từng `5%`, `Home` / `End` về `10%` / `90%`).
  - Tự động đồng bộ kích thước bằng `ResizeObserver` và gắn nhãn `TRƯỚC` / `SAU` độ tương phản cao.

### 2.6. Công cụ Khái toán Ngân sách (Dynamic Cost Estimator)
- **5 nhóm tham số đầu vào trực quan:**
  1. *Loại công trình* (Căn hộ, Nhà phố, Biệt thự, Penthouse, Thương mại).
  2. *Diện tích sàn* (Thanh trượt kết hợp ô nhập số chính xác từ `40m²` đến `1.000m²`).
  3. *Phong cách thiết kế* (Modern Tropical, Indochine Đương đại, Wabi Sabi, Neo-Classic Tinh giản, Bespoke Luxury).
  4. *Chất lượng vật liệu* (Tiêu chuẩn E0 An Cường, Cao cấp Gỗ tự nhiên Sồi/Tần Bì, Tuyển chọn Óc Chó Bắc Mỹ & Đá tự nhiên).
  5. *Phạm vi thi công* (Thiết kế hồ sơ kỹ thuật, Thi công nội thất trọn gói, Thiết kế & Xây dựng + Nội thất chìa khóa trao tay).
- **Đầu ra minh bạch & trung thực:**
  - *Chi phí dự kiến* & *Khoảng ngân sách dự phòng (±8%)*.
  - *Bóc tách các hạng mục chính* (Thiết kế & Hồ sơ kỹ thuật, Phần thô/Cải tạo M&E, Nội thất liền tường & Đồ rời xưởng KGX, Đá/Kính/Ánh sáng & Phụ kiện).
  - *Các yếu tố ảnh hưởng đơn giá thực tế* & *Mã phiên bản bảng giá (`Price Version`)* lấy trực tiếp từ cơ sở dữ liệu Admin, kèm *Disclaimer* rõ ràng.
  - **CTA `Nhận dự toán chi tiết`:** Đính kèm toàn bộ JSON cấu hình khái toán + mã phiên bản bảng giá vào hồ sơ Lead gửi về CRM.

### 2.7. Form Tư vấn & Chuyển đổi Lead Tin cậy
- Thiết kế ngắn gọn, rõ ràng gồm 7 trường chuẩn + tùy chọn đặt lịch hẹn trực tiếp.
- Kiểm tra hợp lệ tức thì ở cả Client và Server (tên tối thiểu 2 ký tự, số điện thoại chuẩn đầu số Việt Nam `03/05/07/08/09`, email đúng chuẩn RFC nếu có nhập).
- Tích hợp trường bẫy bot ẩn (*honeypot*) và giới hạn tần suất gửi (*rate limiting*) phía server.
- **Cam kết trung thực tuyệt đối:** Chỉ hiển thị thông báo thành công kèm **Mã tham chiếu hồ sơ (VD: `LEAD-2026-0008`)** sau khi API trả về HTTP `201 Created` xác nhận bản ghi đã nằm an toàn trong SQLite.

---

## 3. Phương án Thiết kế Admin Dashboard (`/admin`)

- **Triết lý vận hành:** Tối ưu cho nhân viên nội bộ KGX làm việc liên tục 8 giờ/ngày (Ban giám đốc, Biên tập viên Marketing, Chuyên viên Kinh doanh/Tư vấn).
- **Luồng nghiệp vụ khép kín 1 — Quản lý Lead & Báo giá:**
  - Khách gửi form kèm khái toán trên trang chủ → Xuất hiện tức thì trong mục *Khách hàng / Leads* với trạng thái `New` và thông báo trên Topbar → Quản lý phân công cho Chuyên viên Tư vấn (`Assigned Staff`) → Tư vấn viên xem lại toàn bộ cấu hình khái toán khách đã chọn (đúng theo `Price Version` tại thời điểm khách bấm) → Ghi chú nội bộ & cập nhật tiến trình (`Contacted` → `Qualified` → `Quotation Sent` → `Negotiating` → `Won`/`Lost`) mà **không bao giờ ghi đè hay làm mất lịch sử trao đổi cũ** → Xuất báo cáo CSV phục vụ họp giao ban.
- **Luồng nghiệp vụ khép kín 2 — Biên tập & Xuất bản Công trình:**
  - Biên tập viên tải ảnh lên *Thư viện Media* (kiểm tra định dạng an toàn, gắn `alt text`) → Tạo công trình mới ở trạng thái `DRAFT` (hoàn toàn ẩn khỏi khách truy cập bên ngoài) → Bấm `Preview` để kiểm tra giao diện thực tế trên Public Website → Bấm `Publish` → Công trình lập tức xuất hiện trong danh mục dự án công khai.

---

## 4. Đo lường Hiệu quả Sau Tái Thiết kế (Success Metrics)

| Chỉ số đánh giá | Trước Redesign (Mockup cũ) | Sau Redesign (Hệ thống mới) |
| :--- | :--- | :--- |
| **Lưu trữ Lead thực tế** | 0% (Reset form giả lập) | **100%** lưu SQLite có xác nhận server & lịch sử CRM |
| **Độ trung thực Before/After** | Dùng trùng 1 ảnh áp filter xám | **2 ảnh độc lập** quản trị qua CMS + hỗ trợ bàn phím |
| **Tương phản chữ WCAG 2.2 AA** | Vi phạm ở chữ phụ & placeholder (2.05–4.21:1) | **Đạt chuẩn ≥ 4.5:1** trên toàn bộ văn bản nội dung |
| **Quản trị đơn giá Khái toán** | Hardcode trong JS frontend | **Động 100% từ Admin** có phiên bản giá & Audit Log |
| **Bảo mật Quản trị** | Không có `/admin` | **Session HttpOnly + Scrypt + CSRF + RBAC 4 vai trò** |
| **Hiệu năng CSS & SEO** | Phụ thuộc Tailwind CDN JIT, thiếu meta/Schema | **CSS tĩnh tối ưu, đầy đủ Meta OG & JSON-LD Schema** |

# ĐẶC TẢ YÊU CẦU HỆ THỐNG QUẢN TRỊ CMS & CRM (`ADMIN_REQUIREMENTS.md`)

**Dự án:** Hệ thống Quản trị Nội dung & Khách hàng Không Gian Xanh (KGX Admin)  
**Đường dẫn độc lập:** `/admin` (Tách biệt hoàn toàn khỏi giao diện khách hàng `/`)

---

## 1. Mục tiêu Vận hành

Xây dựng không gian làm việc tập trung cho đội ngũ nhân sự Không Gian Xanh (Ban Giám đốc, Biên tập viên Nội dung/Kiến trúc, Chuyên viên Tư vấn Kinh doanh) nhằm:
- Chủ động đăng tải, chỉnh sửa, lưu nháp, xem trước và xuất bản hồ sơ công trình thực tế mà không cần can thiệp mã nguồn.
- Kiểm soát chặt chẽ hình ảnh công trình, ảnh đối chiếu Trước/Sau và thông tin SEO.
- Tiếp nhận tức thì 100% yêu cầu tư vấn & khái toán từ khách hàng, phân công người phụ trách và lưu vết lịch sử chăm sóc xuyên suốt.
- Quản lý linh hoạt bảng đơn giá khái toán theo thời điểm biến động vật tư kèm cơ chế đóng băng phiên bản giá (`Price Version Snapshot`).

---

## 2. Đặc tả Chức năng Theo 10 Phân hệ

### 2.1. Tổng quan Hệ thống (Admin Dashboard)
- **8 Chỉ số KPI trực tiếp từ Database:**
  1. Tổng số công trình trong hệ thống.
  2. Số công trình đang hiển thị công khai (`PUBLISHED`).
  3. Số công trình bản nháp (`DRAFT`).
  4. Tổng số khách hàng tiềm năng (`Leads`).
  5. Số Lead mới chưa xử lý (`New`).
  6. Số lịch hẹn tư vấn sắp tới (`Appointments`).
  7. Số yêu cầu nhận dự toán chi tiết từ công cụ Khái toán.
  8. Phiên bản bảng giá hiện hành (`Active Price Version`).
- **Biểu đồ phân tích trực quan (SVG DataViz):** Phân bổ trạng thái phễu chuyển đổi Lead & cơ cấu dự án theo loại hình (bảng màu chuẩn mù màu OKLCH + `tabular-nums` + ghi chú nguồn dữ liệu).
- **Hoạt động gần đây & Thao tác nhanh (Quick Actions):** *Thêm công trình mới*, *Thêm bài viết/trang*, *Xem Lead mới*, *Cập nhật bảng giá*.

### 2.2. Quản lý Công trình (Project Management)
- **Dữ liệu quản trị:** Mã hồ sơ (`project_code`), Tên công trình, Đường dẫn tĩnh (`slug` tự sinh & kiểm tra trùng), Loại hình (`biet-thu`, `nha-pho`, `can-ho`, `penthouse`, `thuong-mai`), Địa điểm, Diện tích (`m²`), Năm hoàn thiện, Trạng thái thi công, Mô tả tổng quan, Ý tưởng thiết kế (`design_concept`), Danh mục vật liệu (`materials`), Sơ đồ mặt bằng (`floor_plan_url` + cờ cho phép công bố), Ảnh đại diện (`thumbnail`), Bộ sưu tập ảnh (`gallery`), Cặp ảnh Trước/Sau (`before_image`, `after_image`), Tiến độ thi công, Thẻ SEO (`meta_title`, `meta_description`).
- **Vòng đời xuất bản:** `DRAFT` → `Preview` (mở xem thử có xác thực phiên Admin) → `PUBLISHED` → `UNPUBLISH` (về `DRAFT`) → `ARCHIVED`.
- **An toàn vận hành:** Bắt buộc xác nhận tường minh trước khi Gỡ xuất bản (`Unpublish`), Lưu trữ (`Archive`) hoặc Xóa (`Delete`).

### 2.3. Thư viện Hình ảnh (Media Library)
- Tải lên một hoặc nhiều tệp ảnh cùng lúc; tự động kiểm tra chữ ký nhị phân (magic bytes) và danh sách trắng định dạng an toàn (`image/jpeg`, `image/png`, `image/webp`, `image/avif`), **chặn tuyệt đối** tệp thực thi hoặc mã độc (`.exe`, `.sh`, `.php`, `.js`, `.html`, `.svg` chứa script).
- Tích hợp nén/tối ưu sang `WebP` ngay khi tải lên trên trình duyệt hỗ trợ, đọc kích thước (`width × height`), dung lượng tệp (`KB`), phân loại danh mục ảnh (`Công trình`, `Xưởng mộc`, `Trước/Sau`, `Mặt bằng`, `Chung`), cập nhật `Alt Text` chuẩn SEO, thay thế tệp ảnh và xóa có xác nhận.

### 2.4. Quản lý Dịch vụ (Services Management)
- Quản lý 6 nhóm dịch vụ chuẩn: *Thiết kế kiến trúc, Thiết kế nội thất, Thi công xây dựng, Thi công nội thất, Xưởng sản xuất, Cải tạo công trình*.
- Trường dữ liệu: Tiêu đề, `Slug`, Tóm tắt ngắn, Mô tả chi tiết, Danh sách hạng mục thực hiện (`features`), Quy trình 5 bước (`process_steps`), Sản phẩm bàn giao (`deliverables`), Bộ ảnh minh họa, Công trình liên quan, Thứ tự hiển thị (`display_order`) và Trạng thái xuất bản.

### 2.5. Quản lý Khách hàng / CRM (Lead Management)
- **7 trạng thái chuẩn:** `New` → `Contacted` → `Qualified` → `Quotation Sent` → `Negotiating` → `Won` / `Lost`.
- **Hồ sơ chi tiết Lead:** Họ tên, Điện thoại, Email, Khu vực dự án, Loại công trình, Dịch vụ quan tâm, Ngân sách dự kiến, Cấu hình đầu vào Khái toán (`estimator_inputs_json`) kèm Mã phiên bản giá (`price_version_code`), Nội dung lời nhắn, Thời gian gửi, Nhân viên phụ trách (`assigned_to`), Ghi chú nội bộ.
- **Công cụ vận hành:** Tìm kiếm đa trường (tên, SĐT, mã hồ sơ), Lọc theo trạng thái & nhân viên phụ trách, Sắp xếp theo ngày/ngân sách, Phân công chuyên viên tư vấn, Ghi thêm nhật ký chăm sóc (**bất biến — không bao giờ xóa hoặc ghi đè lịch sử trao đổi trước đó**) và **Xuất tệp CSV** chuẩn UTF-8 BOM (mở tiếng Việt không lỗi font trong Microsoft Excel).

### 2.6. Quản lý Lịch hẹn Tư vấn (Appointments)
- Theo dõi lịch hẹn gặp Kiến trúc sư tại văn phòng (TP.HCM, Vũng Tàu, Đà Nẵng) hoặc lịch tham quan Xưởng sản xuất 2.500m²; cập nhật trạng thái `Pending`, `Confirmed`, `Completed`, `Cancelled`.

### 2.7. Quản lý Bảng giá Khái toán (Cost Estimator Management)
- Cấu hình toàn bộ tham số tính toán: Đơn giá cơ sở (`base_price`), Đơn giá thiết kế/m², Đơn giá thi công/m², Hệ số nhân theo loại công trình (`project_type_multipliers`), Bảng cấp độ vật liệu & phong cách (`material_grades`), Chính sách khấu trừ phí thiết kế khi thi công trọn gói (`turnkey_discount_pct`), Ngày hiệu lực (`effective_date`).
- **Quản trị Phiên bản & Kiểm toán:** Mỗi lần lưu cập nhật bảng giá sẽ sinh ra một **Phiên bản giá mới (`v2026.x`)** kèm bản ghi `Audit Log` (ai sửa, lúc nào, giá cũ vs giá mới). Các Lead đã gửi trước đó giữ nguyên tham chiếu đến phiên bản giá tại thời điểm khách thực hiện khái toán.

### 2.8. Quản trị Nội dung Website & SEO (CMS)
- Chỉnh sửa nội dung Trang chủ, Slide Hero, Giới thiệu Về KGX, Ý kiến khách hàng (`Testimonials`), Hệ thống địa chỉ 3 Văn phòng & Xưởng, Chân trang (`Footer`) và cấu hình SEO tổng thể. Chỉ nội dung có trạng thái `PUBLISHED` mới hiển thị ngoài giao diện công khai.

### 2.9. Quản lý Người dùng & Phân quyền RBAC (Server-Side Enforced)

| Chức năng / Tài nguyên | `SUPER_ADMIN` | `CONTENT_EDITOR` | `SALES_CONSULTANT` | `VIEWER` |
| :--- | :---: | :---: | :---: | :---: |
| Xem Dashboard KPI & Báo cáo tổng hợp | ✅ | ✅ | ✅ | ✅ |
| Thêm / Sửa / Publish / Archive Công trình | ✅ | ✅ | ❌ (Chỉ xem) | ❌ (Chỉ xem) |
| Upload / Thay thế / Xóa Media Library | ✅ | ✅ | ❌ (Chỉ xem) | ❌ (Chỉ xem) |
| Quản lý Dịch vụ, Bài viết, Nội dung CMS & SEO | ✅ | ✅ | ❌ (Chỉ xem) | ❌ (Chỉ xem) |
| Xem chi tiết Lead, Phân công, Đổi trạng thái, Ghi chú CRM & Xuất CSV | ✅ | ❌ | ✅ | ❌ (Chỉ xem thống kê) |
| Quản lý Lịch hẹn Tư vấn | ✅ | ❌ | ✅ | ❌ (Chỉ xem) |
| Cập nhật Bảng giá Khái toán (Tạo Price Version mới) | ✅ | ❌ | ❌ (Chỉ xem bảng giá) | ❌ (Chỉ xem) |
| Quản lý Tài khoản Người dùng & Gán quyền RBAC | ✅ | ❌ | ❌ | ❌ |
| Xem Nhật ký Kiểm toán Hệ thống (`Audit Logs`) | ✅ | ❌ | ❌ | ✅ |

> **Nguyên tắc bảo mật cốt lõi:** Mọi quyền hạn đều được xác minh trực tiếp tại Middleware phía Backend dựa trên phiên đăng nhập hợp lệ trong SQLite (`sessions` JOIN `users` JOIN `roles`). Giao diện chỉ ẩn/khóa nút bấm để hỗ trợ trải nghiệm, tuyệt đối không tự quyết định quyền truy cập.

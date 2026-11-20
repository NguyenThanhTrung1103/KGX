# ĐẶC TẢ HỢP ĐỒNG GIAO TIẾP API (`API_SPEC.md`)

**Kiến trúc:** RESTful JSON API chạy trên Node.js 24 TypeScript (`http` native + `node:sqlite`)  
**Cổng mặc định:** `http://127.0.0.1:4780`  
**Định dạng trao đổi:** `application/json; charset=utf-8` (và `text/csv; charset=utf-8` cho xuất báo cáo Lead)

---

## 1. Cơ chế Xác thực, Bảo mật & Quy ước Chung

### 1.1. Xác thực & Chống CSRF
- **Session Cookie:** Sau khi đăng nhập thành công tại `POST /api/auth/login`, máy chủ thiết lập cookie:
  `Set-Cookie: kgx_sid=<random_64_hex>; HttpOnly; Path=/; SameSite=Lax; Max-Age=28800`
- **CSRF Protection:** API đăng nhập và `GET /api/auth/me` trả về `csrfToken`. Mọi yêu cầu thay đổi dữ liệu quản trị (`POST`, `PUT`, `PATCH`, `DELETE` tới `/api/admin/*`) **bắt buộc** đính kèm header `X-CSRF-Token: <csrfToken>`. Thiếu hoặc sai mã sẽ bị từ chối với HTTP `403 Forbidden`.
- **Không sử dụng `localStorage`:** Tuyệt đối không lưu token đăng nhập hay quyền người dùng trong `localStorage`/`sessionStorage`.

### 1.2. Giới hạn Tần suất (Rate Limiting)
- `POST /api/auth/login`: Tối đa **10 lần thử / 15 phút / IP** (chống dò mật khẩu brute-force, vượt ngưỡng trả HTTP `429 Too Many Requests`).
- `POST /api/public/leads` & `POST /api/public/appointments`: Tối đa **8 yêu cầu / 10 phút / IP** kết hợp kiểm tra trường ẩn `_hp_website` (honeypot chống spam bot).

### 1.3. Cấu trúc Phản hồi Chuẩn
- **Thành công (`200 OK` / `201 Created`):**
  ```json
  {
    "ok": true,
    "data": { ... }
  }
  ```
- **Lỗi nghiệp vụ / Quyền hạn (`400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`):**
  ```json
  {
    "ok": false,
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Số điện thoại không đúng định dạng Việt Nam (10–11 chữ số).",
      "fields": { "phone": "Vui lòng nhập số điện thoại hợp lệ (VD: 0909888234)." }
    }
  }
  ```

---

## 2. Nhóm API Công khai (`/api/public/*`)

| Phương thức | Đường dẫn | Mô tả chức năng | Ghi chú bảo mật / Lọc dữ liệu |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/public/bootstrap` | Lấy trọn bộ dữ liệu khởi tạo trang chủ: Nội dung CMS (`PUBLISHED`), Danh sách dự án (`PUBLISHED`), 6 Dịch vụ (`PUBLISHED`), Đánh giá gia chủ & Cấu hình bảng giá Khái toán hiện hành. | Tự động loại bỏ mọi bản ghi `DRAFT` hoặc `ARCHIVED`. |
| `GET` | `/api/public/projects` | Lọc danh sách công trình theo `?category=biet-thu` hoặc từ khóa `?q=...`. | Chỉ trả về `status = 'PUBLISHED'`. |
| `GET` | `/api/public/projects/:slug` | Lấy chi tiết 1 công trình (Overview, Gallery, Concept, Vật liệu, Mặt bằng nếu `floor_plan_public = 1`, Before/After, Tiến độ & Dự án liên quan). | Hỗ trợ `?preview=1` **chỉ khi** người gọi có phiên đăng nhập Admin hợp lệ (`SUPER_ADMIN` / `CONTENT_EDITOR`). |
| `GET` | `/api/public/services/:slug` | Lấy chi tiết dịch vụ, quy trình 5 bước, sản phẩm bàn giao và các công trình thực tế thuộc nhóm dịch vụ đó. | Chỉ trả về dịch vụ `PUBLISHED`. |
| `POST` | `/api/public/estimator/calculate` | Tính toán ngân sách phía máy chủ dựa trên phiên bản giá hiện hành để đối chiếu minh bạch. | Trả về chi phí dự kiến, biên độ `±8%`, tỷ trọng hạng mục và mã `version_code`. |
| `POST` | `/api/public/leads` | Tiếp nhận yêu cầu tư vấn hoặc yêu cầu bảng BOQ từ công cụ Khái toán. | Validate chặt `customerName`, `phone`, `email`; lưu `price_version_id` + `estimator_inputs_json`; tạo `lead_activities` đầu tiên; trả về `leadCode` (`HTTP 201`). |
| `POST` | `/api/public/appointments` | Đặt lịch hẹn trực tiếp tại Văn phòng hoặc Xưởng mộc KGX. | Tự động liên kết hoặc khởi tạo hồ sơ Lead tương ứng. |

### Ví dụ Payload `POST /api/public/leads`
```json
{
  "customerName": "Trần Quốc Bảo",
  "phone": "0908123456",
  "email": "quocbao@example.com",
  "projectLocation": "Thảo Điền, TP.HCM",
  "projectType": "Biệt thự",
  "serviceInterest": "Thiết kế & Thi công Nội thất trọn gói",
  "message": "Biệt thự song lập bàn giao thô, dự kiến khởi công quý III.",
  "preferredDate": "2026-11-20",
  "officeLocation": "TP.HCM",
  "estimatorInputs": {
    "projectType": "biet-thu",
    "areaM2": 320,
    "style": "indochine",
    "materialGrade": "premium",
    "scope": "turnkey"
  },
  "_hp_website": ""
}
```

---

## 3. Nhóm API Xác thực (`/api/auth/*`)

| Phương thức | Đường dẫn | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Công khai (Rate-limited) | Kiểm tra `email` & `password` bằng `scrypt`, tạo phiên SQLite, gắn cookie `kgx_sid` (`HttpOnly`) và trả thông tin User + Role + `csrfToken`. |
| `POST` | `/api/auth/logout` | Đã đăng nhập | Xóa bản ghi phiên khỏi bảng `sessions`, hủy cookie `kgx_sid` và ghi `Audit Log`. |
| `GET` | `/api/auth/me` | Đã đăng nhập | Trả thông tin người dùng hiện tại, danh sách quyền RBAC và `csrfToken` làm việc. |

---

## 4. Nhóm API Quản trị (`/api/admin/*`)

Tất cả các đường dẫn dưới đây đều đi qua chuỗi kiểm soát: `requireAuth` → `verifyCsrf` (cho lệnh ghi) → `requireRole([...])`.

| Phân hệ | Phương thức & Đường dẫn | Vai trò được phép | Mô tả nghiệp vụ |
| :--- | :--- | :--- | :--- |
| **Dashboard** | `GET /api/admin/overview` | Cả 4 vai trò | Trả về 8 KPI, dữ liệu biểu đồ chuyển đổi, hoạt động mới nhất và thông báo Lead mới. |
| **Projects** | `GET /api/admin/projects` | Cả 4 vai trò | Danh sách toàn bộ công trình (`DRAFT`, `PUBLISHED`, `ARCHIVED`) kèm tìm kiếm & lọc. |
| **Projects** | `POST /api/admin/projects` | `SUPER_ADMIN`, `CONTENT_EDITOR` | Tạo công trình mới (mặc định `DRAFT` hoặc `PUBLISHED`), kiểm tra trùng `slug` và kiểm tra ảnh Before ≠ After. |
| **Projects** | `PUT /api/admin/projects/:id` | `SUPER_ADMIN`, `CONTENT_EDITOR` | Cập nhật toàn bộ hồ sơ công trình, Gallery, SEO metadata & ghi `Audit Log`. |
| **Projects** | `PATCH /api/admin/projects/:id/status` | `SUPER_ADMIN`, `CONTENT_EDITOR` | Chuyển trạng thái `DRAFT` / `PUBLISHED` / `ARCHIVED` & ghi `Audit Log`. |
| **Projects** | `DELETE /api/admin/projects/:id` | `SUPER_ADMIN`, `CONTENT_EDITOR` | Xóa công trình (khuyến nghị ưu tiên `ARCHIVED`) & ghi `Audit Log`. |
| **Media** | `GET /api/admin/media` | Cả 4 vai trò | Liệt kê thư viện hình ảnh theo danh mục. |
| **Media** | `POST /api/admin/media` | `SUPER_ADMIN`, `CONTENT_EDITOR` | Tải ảnh lên (kiểm tra magic-byte nhị phân, dung lượng `<= 8MB`, lưu vào `/uploads/`), ghi kích thước & `alt_text`. |
| **Media** | `PUT /api/admin/media/:id` | `SUPER_ADMIN`, `CONTENT_EDITOR` | Cập nhật `alt_text`, danh mục hoặc thay thế tệp ảnh (`replace`). |
| **Media** | `DELETE /api/admin/media/:id` | `SUPER_ADMIN`, `CONTENT_EDITOR` | Xóa ảnh khỏi thư viện (cảnh báo nếu đang gắn với công trình). |
| **Services** | `GET /api/admin/services` | Cả 4 vai trò | Danh sách 6 dịch vụ và cấu hình chi tiết. |
| **Services** | `POST /api/admin/services` | `SUPER_ADMIN`, `CONTENT_EDITOR` | Thêm mới dịch vụ chuyên môn. |
| **Services** | `PUT /api/admin/services/:id` | `SUPER_ADMIN`, `CONTENT_EDITOR` | Cập nhật nội dung, quy trình, sản phẩm bàn giao, thứ tự hiển thị & trạng thái xuất bản. |
| **Services** | `DELETE /api/admin/services/:id` | `SUPER_ADMIN` | Xóa dịch vụ & ghi `Audit Log`. |
| **Leads CRM** | `GET /api/admin/leads` | `SUPER_ADMIN`, `SALES_CONSULTANT`, `VIEWER` | Danh sách Lead có lọc trạng thái, người phụ trách, từ khóa & sắp xếp. (`CONTENT_EDITOR` bị chặn `403` để bảo mật dữ liệu khách hàng). |
| **Leads CRM** | `GET /api/admin/leads/export.csv` | `SUPER_ADMIN`, `SALES_CONSULTANT` | Xuất danh sách Lead ra tệp CSV chuẩn UTF-8 BOM. |
| **Leads CRM** | `GET /api/admin/leads/:id` | `SUPER_ADMIN`, `SALES_CONSULTANT`, `VIEWER` | Xem chi tiết Lead, Snapshot Khái toán & toàn bộ dòng thời gian `lead_activities`. |
| **Leads CRM** | `PATCH /api/admin/leads/:id` | `SUPER_ADMIN`, `SALES_CONSULTANT` | Cập nhật trạng thái CRM, gán nhân viên phụ trách, thêm ghi chú mới (tự động chèn bản ghi vào `lead_activities`, không xóa lịch sử cũ). |
| **Appointments** | `GET /api/admin/appointments` | `SUPER_ADMIN`, `SALES_CONSULTANT`, `VIEWER` | Danh sách lịch hẹn tư vấn tại văn phòng / xưởng. |
| **Appointments** | `PATCH /api/admin/appointments/:id` | `SUPER_ADMIN`, `SALES_CONSULTANT` | Xác nhận / hoàn thành / hủy lịch hẹn. |
| **Estimator** | `GET /api/admin/estimator` | Cả 4 vai trò | Xem cấu hình đơn giá hiện hành và lịch sử các phiên bản giá (`estimator_price_versions`). |
| **Estimator** | `POST /api/admin/estimator/versions` | `SUPER_ADMIN` | Phát hành phiên bản bảng giá mới, kích hoạt làm bảng giá hiện hành & ghi `Audit Log` chi tiết chênh lệch. |
| **CMS Content** | `GET /api/admin/content` | Cả 4 vai trò | Lấy toàn bộ khối nội dung trang (`pages`) và danh sách đánh giá khách hàng (`testimonials`). |
| **CMS Content** | `PUT /api/admin/content/:pageKey` | `SUPER_ADMIN`, `CONTENT_EDITOR` | Cập nhật nội dung Hero, Về KGX, Văn phòng, Footer, SEO & trạng thái `DRAFT`/`PUBLISHED`. |
| **Testimonials** | `POST` / `PUT` / `DELETE` `/api/admin/testimonials...` | `SUPER_ADMIN`, `CONTENT_EDITOR` | Quản lý chia sẻ thực tế từ gia chủ. |
| **Users RBAC** | `GET /api/admin/users` | `SUPER_ADMIN`, `SALES_CONSULTANT` (danh sách gọn để gán Lead) | Danh sách nhân sự & vai trò. |
| **Users RBAC** | `POST` / `PATCH` `/api/admin/users...` | `SUPER_ADMIN` | Tạo nhân viên mới (băm mật khẩu `scrypt`), đổi vai trò RBAC hoặc vô hiệu hóa tài khoản (thu hồi toàn bộ `sessions` đang mở). |
| **Audit Logs** | `GET /api/admin/audit-logs` | `SUPER_ADMIN`, `VIEWER` | Truy xuất nhật ký kiểm toán hệ thống mới nhất. |

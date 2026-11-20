# SƠ ĐỒ KIẾN TRÚC THÔNG TIN, SITEMAP & USER FLOWS (`SITEMAP.md`)

**Dự án:** Hệ thống Website & Admin CMS — Không Gian Xanh (KGX)

---

## 1. Sơ đồ Tổng thể Hệ thống (Public Website & Admin CMS)

```mermaid
flowchart TD
    subgraph PUBLIC["PUBLIC WEBSITE (/) — Giao diện Khách hàng"]
        HOME["Trang chủ (/)"]
        ABOUT["Về KGX (#ve-kgx)"]
        PROJECTS["Danh mục Dự án (#du-an)"]
        PROJ_DETAIL["Chi tiết Công trình (/?project=slug)"]
        SERVICES["Hệ sinh thái 6 Dịch vụ (#dich-vu)"]
        SERV_DETAIL["Chi tiết Dịch vụ (/?service=slug)"]
        FACTORY["Xưởng sản xuất & Đối chiếu Thực tế (#xuong-san-xuat)"]
        ESTIMATOR["Khái toán Ngân sách (#khai-toan)"]
        CONTACT["Liên hệ & Đặt lịch Tư vấn (#lien-he)"]
        PREVIEW["Chế độ Xem trước Bản nháp (/?previewProject=slug)"]

        HOME --> PROJECTS
        HOME --> SERVICES
        HOME --> ABOUT
        HOME --> FACTORY
        HOME --> ESTIMATOR
        HOME --> CONTACT
        PROJECTS --> PROJ_DETAIL
        SERVICES --> SERV_DETAIL
        PROJ_DETAIL --> ESTIMATOR
        PROJ_DETAIL --> CONTACT
        SERV_DETAIL --> CONTACT
        ESTIMATOR --> CONTACT
    end

    subgraph API_LAYER["BACKEND API & RBAC SECURITY (/api/*)"]
        PUB_API["Public Read/Lead APIs (/api/public/*)"]
        AUTH_API["Session Auth & CSRF (/api/auth/*)"]
        ADM_API["Protected Admin CRUD APIs (/api/admin/*)"]
        DB[("SQLite Relational DB (15 Bảng)")]
    end

    subgraph ADMIN["ADMIN DASHBOARD (/admin) — Hệ thống Quản trị Độc lập"]
        LOGIN["Đăng nhập Quản trị (/admin - Auth Gate)"]
        DASH["1. Tổng quan KPI & Hoạt động"]
        ADM_PROJ["2. Quản lý Công trình (Draft/Preview/Publish)"]
        ADM_MEDIA["3. Thư viện Media (Upload/Alt/Optimize)"]
        ADM_SERV["4. Quản lý Dịch vụ (6 Nhóm & Quy trình)"]
        ADM_CRM["5. Quản lý Khách hàng / Leads CRM & Xuất CSV"]
        ADM_APPT["6. Lịch hẹn Tư vấn Kiến trúc sư"]
        ADM_EST["7. Quản lý Bảng giá Khái toán & Price Versions"]
        ADM_CMS["8. Quản trị Nội dung Website & SEO"]
        ADM_USER["9. Người dùng & Phân quyền RBAC"]
        ADM_AUDIT["10. Nhật ký Kiểm toán (Audit Logs)"]

        LOGIN --> DASH
        DASH --> ADM_PROJ
        DASH --> ADM_MEDIA
        DASH --> ADM_SERV
        DASH --> ADM_CRM
        DASH --> ADM_APPT
        DASH --> ADM_EST
        DASH --> ADM_CMS
        DASH --> ADM_USER
        DASH --> ADM_AUDIT
    end

    PUBLIC <--> PUB_API
    PREVIEW <--> ADM_API
    ADMIN <--> AUTH_API
    ADMIN <--> ADM_API
    PUB_API <--> DB
    AUTH_API <--> DB
    ADM_API <--> DB
```

---

## 2. Hành trình Khách hàng & Luồng Chuyển đổi Trọng tâm (Customer Journey)

### Luồng 1: Xem dự án → Xem chi tiết → Ước tính chi phí → Gửi yêu cầu tư vấn → Xử lý CRM

```mermaid
sequenceDiagram
    actor Client as Gia chủ (Khách truy cập)
    participant Web as Public Website (/)
    participant API as Backend Server (/api)
    participant DB as SQLite Database
    actor Admin as Tư vấn viên / Quản lý (/admin)

    Client->>Web: 1. Lọc danh mục "Biệt thự" & mở Chi tiết Công trình
    Web->>API: GET /api/public/projects/lavida-residences-vung-tau
    API->>DB: Truy vấn Project (status = PUBLISHED) + Images + Related
    DB-->>Web: Trả hồ sơ chi tiết, Mặt bằng, Before/After & Vật liệu
    Client->>Web: 2. Chuyển sang Khái toán Ngân sách (360m², Bespoke Luxury)
    Web->>API: Tính toán dựa trên Price Version hiện hành (VD: v2026.1)
    Client->>Web: 3. Bấm "Nhận dự toán chi tiết" & điền Form tư vấn
    Web->>API: POST /api/public/leads (kèm Snapshot JSON + price_version_id)
    API->>API: Validate SĐT/Họ tên + Chống spam Rate Limit
    API->>DB: INSERT leads + lead_activities ("Khởi tạo từ Website")
    DB-->>Web: HTTP 201 Created (Trả mã hồ sơ LEAD-2026-xxxx)
    Web-->>Client: Hiển thị xác nhận chính thức kèm Mã hồ sơ
    Admin->>API: 4. Đăng nhập /admin & mở danh sách Leads mới
    Admin->>API: PATCH /api/admin/leads/:id (Phân công Sales + Đổi trạng thái Contacted)
    API->>DB: UPDATE leads + INSERT lead_activities + INSERT audit_logs
```

---

## 3. Luồng Xuất bản Nội dung An toàn (Admin Editorial Workflow)

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Tạo mới công trình / bài viết
    DRAFT --> DRAFT: Lưu nháp & gắn ảnh từ Media Library
    DRAFT --> PREVIEW_MODE: Admin bấm "Xem trước (Preview)"
    PREVIEW_MODE --> DRAFT: Chỉnh sửa bổ sung thông số / SEO
    DRAFT --> PUBLISHED: Phê duyệt & Bấm "Xuất bản (Publish)"
    PUBLISHED --> DRAFT: Gỡ xuất bản (Unpublish - Có hộp thoại xác nhận)
    PUBLISHED --> ARCHIVED: Lưu trữ hồ sơ cũ (Archive - Có xác nhận)
    ARCHIVED --> DRAFT: Khôi phục biên tập
```

- **Quy tắc bảo vệ hiển thị:** API công khai `/api/public/projects` luôn áp điều kiện cứng `WHERE status = 'PUBLISHED'`. Công trình ở trạng thái `DRAFT` hoặc `ARCHIVED` tuyệt đối không bao giờ lọt ra trang chủ hay kết quả tìm kiếm của khách vãng lai.

---

## 4. Phân cấp Kiến trúc Thông tin (Information Architecture Matrix)

### 4.1. Public Website (`/`)

| Khu vực / Trang | Đường dẫn / Neo | Mục tiêu thông tin | Hành động chuyển đổi (CTA) |
| :--- | :--- | :--- | :--- |
| **Header điều hướng** | Toàn trang | Định vị thương hiệu, chuyển nhanh tới 7 phân khu | `Đặt lịch tư vấn` |
| **Hero Section** | `#trang-chu` | Định vị KGX, năng lực Thiết kế – Xưởng – Thi công | `Xem dự án` / `Nhận tư vấn` |
| **Danh mục Dự án** | `#du-an` | Lọc theo 6 loại hình công trình thực tế | `Xem chi tiết hồ sơ` |
| **Chi tiết Dự án** | `?project=<slug>` | Tổng quan, Gallery, Concept, Vật liệu, Mặt bằng, Tiến độ | `Tư vấn công trình tương tự` |
| **Hệ sinh thái Dịch vụ** | `#dich-vu` | 6 nhóm dịch vụ cốt lõi của KGX | `Xem quy trình & bàn giao` |
| **Chi tiết Dịch vụ** | `?service=<slug>` | Giới thiệu, Quy trình 5 bước, Hạng mục, Sản phẩm bàn giao | `Đăng ký tư vấn dịch vụ` |
| **Về KGX** | `#ve-kgx` | Lịch sử từ 2011, đội ngũ KTS, cam kết bảo hành, đánh giá gia chủ | `Hẹn gặp Kiến trúc sư chủ trì` |
| **Xưởng & Đối chiếu** | `#xuong-san-xuat` | Năng lực xưởng mộc 2.500m², Before/After thực tế, 4 nhóm vật liệu | `Đăng ký tham quan xưởng` |
| **Khái toán Ngân sách** | `#khai-toan` | Ước tính ngân sách theo 5 tham số dựa trên bảng giá Admin | `Nhận dự toán chi tiết` |
| **Liên hệ & Văn phòng** | `#lien-he` | 3 văn phòng (TP.HCM, Vũng Tàu, Đà Nẵng) & Form tư vấn | `Gửi yêu cầu tư vấn` |

### 4.2. Admin Dashboard (`/admin`)

| Phân hệ Sidebar | Mã View | Quyền truy cập tối thiểu | Chức năng chính |
| :--- | :--- | :--- | :--- |
| **Tổng quan** | `dashboard` | `VIEWER` trở lên | 8 thẻ KPI, Biểu đồ SVG chuyển đổi Lead, Hoạt động mới, Quick Actions |
| **Công trình** | `projects` | `VIEWER` (xem) / `CONTENT_EDITOR` (sửa) | CRUD dự án, quản lý Gallery, Before/After, SEO, Draft/Preview/Publish |
| **Thư viện ảnh** | `media` | `VIEWER` (xem) / `CONTENT_EDITOR` (sửa) | Upload nhiều ảnh, nén/kiểm tra định dạng, sửa Alt text, thay thế & xóa |
| **Dịch vụ** | `services` | `VIEWER` (xem) / `CONTENT_EDITOR` (sửa) | Quản lý 6 nhóm dịch vụ, quy trình, sản phẩm bàn giao, thứ tự hiển thị |
| **Khách hàng / Leads** | `leads` | `VIEWER` (xem) / `SALES_CONSULTANT` (xử lý) | Tìm kiếm, lọc 7 trạng thái, phân công Sales, ghi chú lịch sử, xuất CSV |
| **Lịch hẹn** | `appointments` | `VIEWER` (xem) / `SALES_CONSULTANT` (xử lý) | Quản lý lịch hẹn tại văn phòng / xưởng mộc KGX |
| **Báo giá / Khái toán** | `estimator` | `VIEWER` (xem) / `SUPER_ADMIN` (cập nhật giá) | Cấu hình đơn giá m², hệ số loại hình, cấp vật liệu, lưu Price Version |
| **Nội dung Website** | `content` | `VIEWER` (xem) / `CONTENT_EDITOR` (sửa) | Quản lý Hero slides, Về KGX, Testimonials, Văn phòng, Footer & SEO |
| **Người dùng** | `users` | `SUPER_ADMIN` | Tạo tài khoản nhân viên, gán vai trò RBAC, khóa/mở tài khoản |
| **Nhật ký hệ thống** | `audit` | `SUPER_ADMIN` / `VIEWER` | Tra cứu toàn bộ lịch sử thay đổi dữ liệu và bảng giá |

# THIẾT KẾ CƠ SỞ DỮ LIỆU QUAN HỆ (`DATABASE_SCHEMA.md`)

**Hệ quản trị CSDL thực thi:** SQLite 3 (thông qua module gốc `node:sqlite` trên Node.js 24, tương thích chuẩn SQL để nâng cấp trực tiếp lên PostgreSQL khi mở rộng quy mô lớn).  
**Tệp khởi tạo & Seed:** [db.ts](file:///D:/VibeCode/KGX/kgx-app/server/db.ts)  
**Chế độ toàn vẹn:** `PRAGMA foreign_keys = ON;` • `PRAGMA journal_mode = WAL;`

---

## 1. Sơ đồ Thực thể Liên kết (ERD)

```mermaid
erDiagram
    ROLES ||--o{ USERS : "assigns"
    USERS ||--o{ SESSIONS : "authenticates"
    USERS ||--o{ AUDIT_LOGS : "records"
    USERS ||--o{ PROJECTS : "authors"
    USERS ||--o{ LEADS : "assigned_to"
    USERS ||--o{ LEAD_ACTIVITIES : "performs"
    MEDIA ||--o{ PROJECT_IMAGES : "attaches"
    PROJECTS ||--o{ PROJECT_IMAGES : "contains"
    ESTIMATOR_CONFIGURATIONS ||--o{ ESTIMATOR_PRICE_VERSIONS : "versions"
    ESTIMATOR_PRICE_VERSIONS ||--o{ LEADS : "snapshots"
    LEADS ||--o{ LEAD_ACTIVITIES : "logs_history"
    LEADS ||--o{ APPOINTMENTS : "schedules"

    ROLES {
        int id PK
        string code UK "SUPER_ADMIN | CONTENT_EDITOR | SALES_CONSULTANT | VIEWER"
        string name
        string permissions_json
    }
    USERS {
        int id PK
        string email UK
        string full_name
        string password_hash
        int role_id FK
        int is_active
        string last_login_at
        string created_at
    }
    SESSIONS {
        string id PK
        int user_id FK
        string csrf_token
        string ip_address
        string user_agent
        string expires_at
        string created_at
    }
    MEDIA {
        int id PK
        string filename
        string url
        string mime_type
        int file_size
        int width
        int height
        string alt_text
        string category
        int uploaded_by FK
        string created_at
    }
    PROJECTS {
        int id PK
        string project_code UK
        string name
        string slug UK
        string category "biet-thu | nha-pho | can-ho | penthouse | thuong-mai"
        string location
        int area_m2
        int completion_year
        string completion_status
        string summary
        string description
        string design_concept
        string materials
        string floor_plan_url
        int floor_plan_public
        string thumbnail_url
        string before_image_url
        string after_image_url
        string construction_progress_json
        string meta_title
        string meta_description
        string status "DRAFT | PUBLISHED | ARCHIVED"
        int featured
        int created_by FK
        string updated_at
    }
    PROJECT_IMAGES {
        int id PK
        int project_id FK
        int media_id FK
        string image_url
        string caption
        string image_role "GALLERY | BEFORE | AFTER | FLOORPLAN"
        int sort_order
    }
    SERVICES {
        int id PK
        string title
        string slug UK
        string numeral_code
        string short_summary
        string description
        string features_json
        string process_json
        string deliverables_json
        string cover_image_url
        string gallery_json
        string related_category
        int display_order
        string status "DRAFT | PUBLISHED"
        string updated_at
    }
    ESTIMATOR_CONFIGURATIONS {
        int id PK
        string config_key UK
        int active_version_id FK
        string updated_at
    }
    ESTIMATOR_PRICE_VERSIONS {
        int id PK
        int config_id FK
        string version_code UK "VD: KGX-PRC-2026.01"
        int base_fee_vnd
        int base_design_per_m2
        int base_build_per_m2
        string type_multipliers_json
        string style_multipliers_json
        string material_grades_json
        string scope_options_json
        int turnkey_discount_pct
        string effective_date
        string notes
        int created_by FK
        string created_at
    }
    LEADS {
        int id PK
        string lead_code UK "VD: LEAD-2026-0001"
        string customer_name
        string phone
        string email
        string project_location
        string project_type
        string service_interest
        int estimated_budget_vnd
        int price_version_id FK
        string estimator_inputs_json
        string message
        string source "CONTACT_FORM | COST_ESTIMATOR | PROJECT_DETAIL"
        string status "New | Contacted | Qualified | Quotation Sent | Negotiating | Won | Lost"
        int assigned_to FK
        string internal_notes
        string created_at
        string updated_at
    }
    LEAD_ACTIVITIES {
        int id PK
        int lead_id FK
        int actor_user_id FK
        string action_type "CREATED | STATUS_CHANGE | ASSIGNED | NOTE_ADDED | APPOINTMENT_BOOKED"
        string old_value
        string new_value
        string note
        string created_at
    }
    APPOINTMENTS {
        int id PK
        int lead_id FK
        string customer_name
        string phone
        string office_location "TP.HCM | Vũng Tàu | Đà Nẵng | Xưởng 2.500m²"
        string preferred_date
        string preferred_slot
        string status "Pending | Confirmed | Completed | Cancelled"
        string notes
        string created_at
    }
    TESTIMONIALS {
        int id PK
        string client_name
        string project_label
        string quote
        int display_order
        string status "DRAFT | PUBLISHED"
    }
    PAGES {
        int id PK
        string page_key UK "home_hero | about_kgx | factory_section | office_contacts | footer_seo"
        string title
        string content_json
        string meta_title
        string meta_description
        string status "DRAFT | PUBLISHED"
        int updated_by FK
        string updated_at
    }
    AUDIT_LOGS {
        int id PK
        int user_id FK
        string user_email
        string action
        string entity_type
        string entity_id
        string before_json
        string after_json
        string ip_address
        string created_at
    }
```

---

## 2. Chi tiết Các Bảng Trọng tâm & Ràng buộc Nghiệp vụ

### 2.1. Nhóm Phân quyền & Phiên Đăng nhập (`roles`, `users`, `sessions`)
- `users.password_hash`: Lưu theo định dạng `scrypt$<salt_hex>$<derived_key_hex>` (64 byte khóa dẫn xuất), tuyệt đối không lưu mật khẩu dạng văn bản thuần hoặc băm yếu MD5/SHA1.
- `sessions`: Quản lý phiên đăng nhập phía máy chủ, gắn với cookie `kgx_sid` (`HttpOnly`, `SameSite=Lax`, `Path=/`) và mã chống giả mạo yêu cầu `csrf_token` riêng cho từng phiên.

### 2.2. Nhóm Danh mục Công trình & Hình ảnh (`projects`, `project_images`, `media`)
- `projects.status`: Chỉ nhận giá trị trong tập `('DRAFT', 'PUBLISHED', 'ARCHIVED')` thông qua ràng buộc `CHECK`.
- `projects.before_image_url` và `projects.after_image_url`: Ràng buộc kiểm tra ở tầng ứng dụng không cho phép lưu trùng một đường dẫn khi xuất bản đối chiếu Trước/Sau.
- `projects.floor_plan_public`: Cờ kiểu số nguyên (`0` hoặc `1`) kiểm soát quyền công bố bản vẽ mặt bằng ra giao diện khách hàng.

### 2.3. Nhóm Phiên bản Giá Khái toán (`estimator_configurations`, `estimator_price_versions`)
- Bảng `estimator_price_versions` là **bảng chỉ thêm mới (`append-only`)**: mỗi khi Super Admin cập nhật đơn giá vật tư hoặc hệ số nhân, hệ thống tạo một dòng phiên bản mới (ví dụ `KGX-PRC-2026.02`) và trỏ `estimator_configurations.active_version_id` sang dòng mới đó.
- Nhờ vậy, mọi Lead cũ từng tính toán ở phiên bản `KGX-PRC-2026.01` vẫn giữ nguyên khóa ngoại `price_version_id` và `estimator_inputs_json` chính xác tuyệt đối để đối chiếu khi ký hợp đồng.

### 2.4. Nhóm CRM & Lịch sử Chăm sóc Bất biến (`leads`, `lead_activities`, `appointments`)
- `lead_activities` ghi nhận mọi biến động trên một hồ sơ khách hàng. Tầng API **không cung cấp bất kỳ phương thức `DELETE` hay `UPDATE` nào lên bảng `lead_activities`**, bảo đảm lịch sử trao đổi giữa các ca trực của nhân viên kinh doanh không bao giờ bị xóa mất.

---

## 3. Chiến lược Migration & Seed Data Cho Môi trường Phát triển

- Khi khởi chạy `server/index.ts`, mô-đun `initDatabase()` tự động thực thi:
  1. Tạo bảng theo thứ tự khóa ngoại an toàn (`CREATE TABLE IF NOT EXISTS ...`) và đánh chỉ mục (`CREATE INDEX`) trên các cột truy vấn thường xuyên: `projects(status, category)`, `projects(slug)`, `leads(status, created_at)`, `sessions(expires_at)`, `audit_logs(created_at)`.
  2. Kiểm tra nếu cơ sở dữ liệu mới khởi tạo sẽ tự động nạp **Seed Data thực tế tiếng Việt** gồm:
     - **4 Vai trò RBAC** & **4 Tài khoản mẫu** đại diện cho từng vai trò (mật khẩu tạo băm `scrypt` chuẩn).
     - **8 Công trình kiến trúc & nội thất** phủ kín 6 danh mục (*Biệt thự, Nhà phố, Căn hộ, Penthouse, Công trình thương mại*, bao gồm cả công trình `PUBLISHED` và `DRAFT` để kiểm thử luồng duyệt bài).
     - **6 Dịch vụ chuyên môn** kèm quy trình 5 bước & danh mục hồ sơ bàn giao.
     - **Phiên bản giá khởi tạo `KGX-PRC-2026.01`** đầy đủ hệ số loại hình, phong cách & cấp vật liệu.
     - **6 Hồ sơ Lead mẫu** trải đều các trạng thái CRM + lịch sử hoạt động + lịch hẹn tư vấn + đánh giá khách hàng & cấu hình trang CMS.

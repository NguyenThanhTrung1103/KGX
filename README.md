# KHÔNG GIAN XANH (KGX) — Hệ thống Website Kiến trúc & Nội thất Editorial + Admin CMS/CRM

> **Bắt đầu theo dõi dự án tại [Bản đồ tài liệu hiện hành](docs/README.md).** Hướng đã chốt có điều kiện: Workers/Hono + D1; production **NO-GO**. [Quyết định](docs/decisions/2026-11-15-workers-hono-d1-conditional.md) · [Kiến trúc hiện hành](docs/KGX-ARCHITECTURE.md) · [So sánh stack FINAL](KGX-FULL-TECHSTACK-REPORT.md).
>
> Phần hướng dẫn và cấu trúc bên dưới ghi lại prototype/lịch sử trước baseline mới. Các nhãn production, yêu cầu RBAC, schema và lệnh deploy/reset cũ không thay thế tài liệu hiện hành hoặc phê duyệt release. Xem `docs/README.md` để chọn đúng SDD, DDD, TDD, contracts và report.

Hệ thống tái thiết kế toàn diện trải nghiệm khách hàng (**Public Website** + **Standalone Redesign Mockup v3.0**) và hệ thống quản trị độc lập (**Admin CMS & CRM Dashboard tại `/admin`**) cho **Công ty Kiến trúc & Nội thất Không Gian Xanh (KGX)**, giữ trọn DNA thương hiệu *Architectural Editorial* và vận hành trên cơ sở dữ liệu quan hệ thực tế (cả **Node.js SQLite Local** lẫn **Cloudflare Workers + D1 Serverless**).

---

## 1. Liên kết Public trên Cloudflare Workers (Chia sẻ cho Đối tác / Khách hàng)

Hệ thống đã được triển khai trực tiếp lên **Cloudflare Workers + Cloudflare D1 (Region APAC)** để gửi cho người ngoài trải nghiệm trực tuyến:

- **Giao diện Khách hàng (D1 SQLite Production):** https://kgx-architecture-studio.trungnt-mcp.workers.dev/
- **Trang Chuyên khảo Chi tiết Công trình (Full-Page Sub-Page):** https://kgx-architecture-studio.trungnt-mcp.workers.dev/du-an/lavida-residences-biet-thu-vung-tau
- **Trang Chuyên khảo Dịch vụ (Full-Page Sub-Page):** https://kgx-architecture-studio.trungnt-mcp.workers.dev/dich-vu/thiet-ke-kien-truc
- **Cổng Xác thực Studio & Quản trị Atelier CMS/CRM:** https://kgx-architecture-studio.trungnt-mcp.workers.dev/admin (`admin@khonggianxanh.com` / `Kgx@Admin2026!`)
- **Bản Mockup Tương tác Độc lập v3.0 (Tích hợp 04 phân khu trên 1 trang):** https://kgx-architecture-studio.trungnt-mcp.workers.dev/mockup
- **Bản Mockup Gốc v1 (Đối chiếu Before/After):** https://kgx-architecture-studio.trungnt-mcp.workers.dev/mockup-v1
- **Health Check Endpoint:** https://kgx-architecture-studio.trungnt-mcp.workers.dev/api/health

### Vận hành, Cập nhật & Rollback trên Cloudflare Workers

```powershell
cd D:\VibeCode\KGX\cloudflare-worker

# 1. Đồng bộ code giao diện mới nhất từ kgx-app + mockup và deploy lên Cloudflare Edge
npm run deploy

# 2. Khởi tạo lại / nạp lại dữ liệu mẫu trên Cloudflare D1 (chỉ chạy khi muốn reset DB)
npm run db:remote

# 3. Rollback tức thì về phiên bản Worker ổn định trước đó nếu cần
npm run rollback
```

---

## 2. Cấu trúc thư mục dự án

```text
D:\VibeCode\KGX\
├── kgx_interior_architecture_editorial_studio_redesign.html      # [GỐC - BẢO TOÀN 100%] Mockup tham chiếu ban đầu (83,004 bytes)
├── kgx_interior_architecture_editorial_studio_redesign_v2.html   # [MỚI] Bản Mockup Redesign độc lập v3.0 (Tích hợp 04 phân khu)
│
├── UX_AUDIT.md                   # 01. Báo cáo UX/UI & Technical Audit chi tiết (22 vấn đề + vị trí dòng code)
├── UX_REDESIGN_PLAN.md           # 02. Kế hoạch tái thiết kế UX/UI & tối ưu chuyển đổi (CRO)
├── SITEMAP.md                    # 03. Sitemap, Kiến trúc thông tin (IA) & Luồng người dùng / Admin
├── DESIGN_SYSTEM.md              # 04. Hệ thống Design Tokens, Typography & kiểm chuẩn WCAG 2.2 AA
├── ADMIN_REQUIREMENTS.md         # 05. Đặc tả chức năng Admin CMS/CRM & Ma trận phân quyền RBAC 4 vai trò
├── DATABASE_SCHEMA.md            # 06. Thiết kế CSDL 15 bảng quan hệ, ERD Mermaid, Migration & Seed
├── API_SPEC.md                   # 07. Đặc tả REST API, Auth Cookie, CSRF, Rate Limiting & Validation
├── TEST_REPORT.md                # 10. Báo cáo kiểm thử tự động (Unit/Integration/Security/E2E) & Visual QA
├── README.md                     # 11. Hướng dẫn cài đặt, chạy dự án, Cloudflare Deploy & mở rộng
│
├── mockup-redesign/              # Bộ file Mockup Redesign đóng gói theo chuẩn Universal Design
│   ├── kgx_redesign_mockup.html
│   ├── kgx_redesign_mockup.standalone.html
│   ├── _d_meta.json
│   └── build-mockup.mjs
│
├── screenshots/                  # Ảnh chụp đối chiếu giao diện thực tế (Before v1 / After v2 / Mobile / Admin)
│
├── kgx-app/                      # 08 & 09. Mã nguồn Production Full-Stack Local (Node.js + SQLite)
│   ├── package.json
│   ├── shared/
│   │   └── design-tokens.css     # Hệ biến CSS Design System dùng chung
│   ├── server/
│   │   ├── index.ts              # HTTP & REST API Server (Public API + Auth + Admin CRUD + Static)
│   │   ├── db.ts                 # SQLite WAL (15 bảng quan hệ) + Migration & Seed dữ liệu thực tế KGX
│   │   ├── auth.ts               # scrypt password hashing, HttpOnly Session, CSRF, Rate Limit, Magic-byte Upload
│   │   └── estimator.ts          # Bộ máy tính toán Khái toán ngân sách & Price Version Snapshot phía Server
│   ├── public/                   # Giao diện Public Website (/) kết nối trực tiếp API & Database
│   │   ├── index.html
│   │   ├── styles.css
│   │   ├── app.js
│   │   └── tweaks-panel.js
│   ├── admin/                    # Giao diện Quản trị độc lập (/admin) — 10 phân hệ CMS/CRM + RBAC
│   │   ├── index.html
│   │   ├── admin.css
│   │   ├── admin.js
│   │   └── chart-stage.js
│   ├── data/                     # Thư mục lưu trữ SQLite (kgx_production.sqlite) & tệp Media tải lên
│   └── tests/
│       └── run-tests.ts          # Bộ 11 kịch bản kiểm thử tự động (Unit, Auth, CSRF, RBAC, Upload, E2E)
│
└── cloudflare-worker/            # Triển khai Serverless Production trên Cloudflare Workers + D1 SQLite
    ├── wrangler.toml             # Cấu hình Worker + Static Assets + Binding D1 (kgx-atelier-db)
    ├── package.json              # Scripts đồng bộ tài sản, migrate D1, deploy & rollback
    ├── sync-assets-and-seed.mjs  # Tự động đồng bộ giao diện Public/Admin/Mockup & xuất schema.sql
    ├── schema.sql                # Lược đồ 16 bảng D1 + dữ liệu khởi tạo chuẩn PBKDF2 WebCrypto
    └── src/
        ├── worker.ts             # Cloudflare Worker Edge API + Static Sub-route Router
        └── estimator.ts          # Bộ máy tính toán Khái toán ngân sách trên Edge
```

---

## 3. Khởi chạy hệ thống Local (Node.js >= 22.6 / 24.x)

```powershell
cd D:\VibeCode\KGX\kgx-app
npm start
```

Sau khi khởi động, truy cập:

- **Public Website (Khách hàng):** `http://127.0.0.1:4780/`
- **Admin Dashboard (Quản trị viên):** `http://127.0.0.1:4780/admin`
- **API Bootstrap:** `http://127.0.0.1:4780/api/public/bootstrap`

---

## 4. Tài khoản đăng nhập Admin Dashboard (`/admin`)

Hệ thống khởi tạo sẵn 4 tài khoản tương ứng với **4 vai trò RBAC** (hoạt động đồng nhất trên cả Local lẫn Cloudflare Workers):

| Vai trò (Role) | Email đăng nhập | Mật khẩu | Phạm vi quyền hạn chính |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `admin@khonggianxanh.com` | `Kgx@Admin2026!` | Toàn quyền hệ thống: Dự án, Dịch vụ, Media, CRM, Phiên bản đơn giá Khái toán, Nhân sự & Audit Logs. |
| **Content Editor** | `editor@khonggianxanh.com` | `Kgx@Editor2026!` | Quản lý Công trình (Draft/Preview/Publish), Dịch vụ, Thư viện Media, Trang tĩnh & Đánh giá khách hàng. Không được sửa bảng giá hoặc quản trị User. |
| **Sales / Consultant** | `sales@khonggianxanh.com` | `Kgx@Sales2026!` | Quản lý CRM Leads, cập nhật trạng thái tư vấn, ghi chú lịch sử bất biến, xuất CSV và quản lý Lịch hẹn. Không được sửa nội dung công trình/bảng giá. |
| **Viewer** | `viewer@khonggianxanh.com` | `Kgx@Viewer2026!` | Chế độ chỉ đọc (Read-only) toàn bộ số liệu Dashboard, danh sách Công trình và báo cáo. Mọi thao tác ghi (`POST`/`PUT`/`PATCH`/`DELETE`) bị chặn ở tầng API (`403 Forbidden`). |

---

## 5. Chạy bộ kiểm thử tự động (Automated Test Suite)

```powershell
cd D:\VibeCode\KGX\kgx-app
npm test
```

---

## 6. Điểm nhấn Kiến trúc & Bảo mật đã triển khai

- **Không dùng `localStorage` cho xác thực hoặc dữ liệu nghiệp vụ:** Phiên đăng nhập quản trị dùng Cookie `kgx_sid` (`HttpOnly; SameSite=Lax; Path=/; Secure`) đối chiếu bảng `sessions` kèm token chống giả mạo `X-CSRF-Token`.
- **Tối ưu CPU trên Cloudflare Workers Edge:** Sử dụng **Web Crypto API (`PBKDF2` SHA-256 100.000 vòng)** chạy ở tầng native C++ (`< 1ms` CPU time), đảm bảo đăng nhập và phân quyền RBAC vận hành mượt mà trên gói Cloudflare Workers tiêu chuẩn mà không bao giờ vượt ngưỡng giới hạn CPU.
- **Công cụ Khái toán quản trị động & lưu vết phiên bản giá (`Price Version Snapshot`):** Mọi hệ số đơn giá quản lý từ `/admin` và lưu cứng mã phiên bản giá (`KGX-PRC-2026.01`) vào hồ sơ Lead khi khách gửi yêu cầu.
- **Lịch sử trao đổi CRM bất biến (Append-only `lead_activities`) & Nhật ký kiểm toán (`audit_logs`):** Ghi nhận đầy đủ người thực hiện và thời điểm cho mọi thao tác quản trị.

### Menu trong mockup standalone

B?n `/mockup` c? 7 m?c: Trang ch?, Gi?i Thi?u, D?ch v?, D? ?n, H? S? & B?o Gi?, Tin T?c, Li?n H?. Trong ph?n khu Qu?n tr? Atelier, ch?n **Menu & Submenu** ?? s?a t?n, li?n k?t, th? t? ho?c th?m/x?a menu v? submenu, sau ?? b?m **L?u menu**. C?u h?nh mockup l?u b?ng localStorage (`kgx-navigation-v1`) tr?n tr?nh duy?t hi?n t?i, ch?a ghi v?o D1 hay ??ng b? gi?a ng??i truy c?p. M? ngu?n n?m ? `mockup-redesign/navigation-editor.js`, ???c nh?ng v?o c? hai b?n HTML khi ch?y `node mockup-redesign/build-mockup.mjs`.

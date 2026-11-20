# TEST REPORT — Hệ thống Website Không Gian Xanh (KGX) & Studio Atelier CMS/CRM (v3.0)

**Ngày kiểm thử:** 14/11/2026  
**Môi trường kiểm thử:** Windows PowerShell • Node.js `v24.14.1` • SQLite WAL (`node:sqlite`) • Microsoft Edge Headless CDP (`1440×960` Desktop & `390×844` Mobile)  
**Lệnh chạy kiểm thử tự động:** `cd kgx-app && npm test`

---

## 1. Tổng quan Kết quả Kiểm thử

| Hạng mục kiểm thử | Công cụ / Phương pháp | Số kịch bản | Kết quả |
| :--- | :--- | :---: | :---: |
| **Unit Tests (Nghiệp vụ Khái toán BOQ & Bảo mật lõi)** | `kgx-app/tests/run-tests.ts` | 4 | **PASS (4/4)** |
| **Authentication, Session Cookie & CSRF** | HTTP Integration Tests | 2 | **PASS (2/2)** |
| **Phân quyền RBAC 4 vai trò & Chặn Upload độc hại** | HTTP Integration Tests | 2 | **PASS (2/2)** |
| **E2E: Vòng đời Công trình (`Draft → Preview → Publish`)** | Full-stack SQLite E2E | 1 | **PASS (1/1)** |
| **E2E: Khái toán → Lead Snapshot → CRM History → CSV** | Full-stack SQLite E2E | 1 | **PASS (1/1)** |
| **Accessibility, Semantic HTML, SEO JSON-LD & Nguyên vẹn File gốc** | DOM / Byte Verification | 1 | **PASS (1/1)** |
| **Visual QA & Cross-Page Cohesion (`ak-ui-ux-pro-max` v3.0)** | Microsoft Edge CDP | 8 ảnh chụp | **PASS (0 lỗi tràn ngang, 0 lỗi JS)** |

> **Tổng kết bộ Test Tự động (`npm test`):** `11/11 PASSED` — `0 FAILED`.

---

## 2. Chi tiết 11 Kịch bản Kiểm thử Tự động (`tests/run-tests.ts`)

| Mã Test | Kịch bản kiểm thử | Nội dung xác minh thực tế | Trạng thái |
| :--- | :--- | :--- | :---: |
| **TC-01** | `Unit:Estimator Turnkey` | Tính chính xác đơn giá cơ sở, hệ số loại công trình (`Biệt thự`, `Penthouse`...), cấp vật liệu, chiết khấu trọn gói Design & Build, biên độ `±8%` và tỷ trọng từng hạng mục. | **PASS** |
| **TC-02** | `Unit:Estimator Design-Only` | Tính đúng chi phí hồ sơ thiết kế riêng biệt không cộng chi phí thi công. | **PASS** |
| **TC-03** | `Unit:Security Scrypt` | Băm mật khẩu bằng `crypto.scryptSync` với salt ngẫu nhiên 16-byte, so sánh hằng thời gian (`timingSafeEqual`). | **PASS** |
| **TC-04** | `Unit:Security Magic-Byte` | Chặn tuyệt đối tệp `.svg`/`.html`/`.exe` giả mạo đuôi `.png`/`.jpg` qua kiểm tra chữ ký nhị phân (Magic Bytes). | **PASS** |
| **TC-05** | `Integration:Public Bootstrap` | API `/api/public/bootstrap` chỉ trả về công trình `PUBLISHED`, ẩn hoàn toàn công trình `DRAFT` hoặc `ARCHIVED`. | **PASS** |
| **TC-06** | `Security:RBAC 401` | Mọi yêu cầu tới `/api/admin/*` không có Cookie phiên hợp lệ đều trả về `401 Unauthorized`. | **PASS** |
| **TC-07** | `Security:CSRF 403` | Mọi thao tác `POST`/`PUT`/`PATCH`/`DELETE` thiếu hoặc sai `X-CSRF-Token` đều bị chặn với mã `403 Forbidden`. | **PASS** |
| **TC-08** | `Security:RBAC Role Boundaries` | Thực thi phân quyền chặt chẽ giữa `SUPER_ADMIN`, `CONTENT_EDITOR`, `SALES_CONSULTANT` và `VIEWER`. | **PASS** |
| **TC-09** | `E2E:EditorialFlow` | Admin tạo Draft → Xem trước an toàn → Từ chối ảnh Before trùng ảnh After → Xuất bản lên Public Website. | **PASS** |
| **TC-10** | `E2E:LeadCrmFlow` | Khách gửi form tư vấn lưu thành công vào SQLite kèm `estimator_snapshot_json` & `price_version_code`; Sales cập nhật trạng thái ghi nối tiếp vào `lead_activities` bất biến; xuất CSV chuẩn UTF-8 BOM. | **PASS** |
| **TC-11** | `Audit:AccessibilityAndIntegrity` | Đầy đủ `:focus-visible`, `prefers-reduced-motion`, Schema.org `ArchitecturalBusiness` và giữ nguyên vẹn tuyệt đối file gốc `kgx_interior_architecture_editorial_studio_redesign.html` (`83,004 bytes`). | **PASS** |

---

## 3. Kiểm thử Trực quan & Đồng bộ Thẩm mỹ Xuyên Trang (`D:\VibeCode\KGX\screenshots\`)

Tất cả các mặt trang đã được kết xuất trên trình duyệt **Microsoft Edge (Chromium)** qua giao thức CDP ở độ phân giải Desktop (`1440×960`) và Điện thoại (`390×844`):

1. [public-website-desktop.png](file:///D:/VibeCode/KGX/screenshots/public-website-desktop.png) — Trang chủ Chuyên khảo (`http://127.0.0.1:4780/`): Header mục lục đánh số `01`–`06`, Hero bất đối xứng 1 Primary CTA + 1 liên kết gạch chân biên tập, Sổ cái 3 cột thông số.
2. [public-website-mobile.png](file:///D:/VibeCode/KGX/screenshots/public-website-mobile.png) — Giao diện Mobile (`390×844`): Không tràn ngang (`scrollW = 390 = clientW`), vùng chạm chuẩn `≥44px`, icon SVG nét mảnh.
3. [public-project-subpage-desktop.png](file:///D:/VibeCode/KGX/screenshots/public-project-subpage-desktop.png) — Trang Chuyên khảo Chi tiết Công trình toàn trang (`/du-an/lavida-residences-biet-thu-vung-tau`): Dùng chung Header, Thanh Folio Breadcrumb và Sổ cái 5 cột thông số kiến trúc.
4. [public-estimator-boq-desktop.png](file:///D:/VibeCode/KGX/screenshots/public-estimator-boq-desktop.png) — Bảng Khái toán Ngân sách BOQ: Lưới chọn cấu hình có ô vuông chỉ thị góc phải trên và Phiếu tổng hợp BOQ chuẩn bản vẽ kỹ thuật.
5. [admin-login-desktop.png](file:///D:/VibeCode/KGX/screenshots/admin-login-desktop.png) — Cổng Xác thực Studio Atelier (`/admin`): Bố cục chia đôi `5 : 7` Charcoal Timber & Archival Paper, nút `HIỆN/ẨN` mật khẩu và Sổ cái 4 vai trò RBAC liền viền `1px`.
6. [admin-dashboard-authenticated.png](file:///D:/VibeCode/KGX/screenshots/admin-dashboard-authenticated.png) — Không gian Quản trị Atelier (`/admin`): Logo vector KGX, 10 icon SVG nét mảnh `1.25px`, tiêu đề phân hệ `Cormorant Garamond`, Sổ cái 8 chỉ số KPI liền viền và biểu đồ thanh ngang Tonal KGX Forest/Slate vuông góc `0px` kèm tỷ trọng `%`.
7. [admin-leads-crm-desktop.png](file:///D:/VibeCode/KGX/screenshots/admin-leads-crm-desktop.png) — Sổ cái Khách hàng CRM (`/admin`): Nhãn trạng thái tiếng Việt vuông góc có chấm chỉ thị (`▪ Mới tiếp nhận`, `▪ Đã ký hợp đồng`) và nút xuất báo cáo CSV dùng icon SVG.
8. [after-mockup-v2-desktop.png](file:///D:/VibeCode/KGX/screenshots/after-mockup-v2-desktop.png) — Bản Mockup Độc lập v3.0 (`kgx_interior_architecture_editorial_studio_redesign_v2.html`): Tích hợp thanh chuyển đổi Folio 04 phân khu đồng nhất, loại bỏ hoàn toàn nút nổi `⚙ Tweaks`.

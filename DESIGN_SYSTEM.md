# BỘ QUY CHUẨN THIẾT KẾ ĐỒNG NHẤT v3.0 (`DESIGN_SYSTEM.md`)

> **[HISTORICAL / NON-NORMATIVE DESIGN REFERENCE]**
> Tài liệu này chỉ được lưu giữ làm **tài liệu tham khảo thiết kế lịch sử**, **KHÔNG phải Single Source of Truth (SSOT)** và **KHÔNG có hiệu lực pháp lý triển khai MVP**.
> Nguồn chuẩn duy nhất về giao diện và design tokens là [DESIGN.md](./DESIGN.md) + [design-system/tokens.json](./design-system/tokens.json) (đồng bộ với `docs/SDD.md` v1.4, `docs/DDD.md` v1.2, `docs/TDD.md` v2.4, `docs/SCOPE_OF_WORK.md` v1.0.4, `docs/DEFINITION_OF_DONE.md` v1.0.4).
> Các chỉ dẫn mockup cũ xuất hiện bên dưới **KHÔNG có hiệu lực triển khai MVP**, bao gồm nhưng không giới hạn ở:
> - Route `/dich-vu/:slug` *(MVP chỉ có `/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug`)*;
> - `Khái toán` / phiếu dự toán BOQ *(DEFERRED POST-MVP theo `OD-01=C`)*;
> - `font-serif` / `font-mono` / `JetBrains Mono` / `Cormorant Garamond` *(bị cấm tuyệt đối; MVP chỉ dùng duy nhất `'Be Vietnam Pro'` `--font-sans`)*;
> - Menu, bước hoặc nhãn có tiền tố đánh số *(bị cấm tuyệt đối)*;
> - Mật khẩu nội bộ *(thay bằng `Cloudflare Access + IdP MFA` theo `TD-02`)*;
> - RBAC `4` vai trò *(MVP chỉ có `1` Solo Admin và `serviceToken` giới hạn `8` import ops theo `OD-02=B`)*;
> - Mọi màu sắc, hex hoặc token cũ khác với [DESIGN.md](./DESIGN.md) & [design-system/tokens.json](./design-system/tokens.json).

**Dự án:** Không Gian Xanh (KGX) — Architectural Monograph & Studio Atelier Design System  
**Tiêu chuẩn khả năng tiếp cận:** WCAG 2.2 Level AA  
**Tài liệu phân cấp chi tiết:**
- [MASTER.md](file:///D:/VibeCode/KGX/design-system/MASTER.md) — Bộ quy tắc thiết kế gốc toàn hệ thống
- [public-monograph.md](file:///D:/VibeCode/KGX/design-system/pages/public-monograph.md) — Quy chuẩn Trang chủ & Trang chuyên khảo công trình/dịch vụ
- [admin-atelier.md](file:///D:/VibeCode/KGX/design-system/pages/admin-atelier.md) — Quy chuẩn Cổng xác thực Studio & Quản trị Atelier CMS/CRM
- [design-tokens.css](file:///D:/VibeCode/KGX/kgx-app/shared/design-tokens.css) — CSS Variables thực thi dùng chung 100%

---

## 1. Triết lý Hệ thống Thiết kế Đồng nhất (Zero AI-Slop / Zero Plastic SaaS)

Toàn bộ các mặt trang của Không Gian Xanh — từ **Trang chủ (`/`)**, **Trang chuyên khảo Công trình (`/du-an/:slug`)**, **Trang chuyên khảo Dịch vụ (`/dich-vu/:slug`)**, **Cổng Đăng nhập Studio (`/admin`)**, **Hệ thống Quản trị Atelier CMS/CRM (`/admin`)** đến **Bản Mockup Độc lập v2** — đều chia sẻ chung một DNA kiến trúc duy nhất:

1. **Kỷ luật Góc T-Square `0px` (`--radius-editorial: 0px`, `--radius-admin: 0px`):** Loại bỏ hoàn toàn thẻ trắng bo góc nổi bồng bềnh kiểu SaaS đại trà, bóng đổ mờ đục hay nút bấm viên thuốc (pill). Mọi phân vùng được định hình bằng hệ lưới đường kẻ mảnh `1px solid` như bản vẽ kỹ thuật kiến trúc.
2. **Chất cảm Vật liệu Tự nhiên (Archival Paper & Warm Vellum):** Nền giấy mỹ thuật ấm `#F4F1EA` kết hợp giấy can `#FAF8F3`, đá vôi mài mờ `#EAE5DA`, gỗ than tối `#141815` và sắc xanh rừng già thương hiệu `#236130`.
3. **Tuyệt đối không dùng Emoji làm Icon:** Toàn bộ icon điều hướng, chuông thông báo, thanh kéo đối chiếu Trước/Sau và nút tải báo cáo CSV sử dụng bộ vector nét mảnh `1.25px – 1.4px` đồng bộ.
4. **Biểu đồ Tonal Khoáng chất (Architectural DataViz):** Biểu đồ thanh ngang trong Admin Atelier sử dụng dải sắc độ KGX Forest (`#236130`) & Deep Slate (`#26546B`) vuông góc `0px` kèm nhãn số lượng và tỷ trọng `%` trực tiếp bằng `JetBrains Mono` — loại bỏ hoàn toàn bảng màu cầu vồng tím/hồng/cam kiểu dashboard AI.

---

## 2. Color Tokens & Kiểm định Tương phản WCAG 2.2 AA

| Token CSS | Tên vật liệu | Mã Hex | Ngữ cảnh sử dụng | Độ tương phản kiểm định |
| :--- | :--- | :--- | :--- | :--- |
| `--kgx-green` | KGX Forest | `#236130` | Màu thương hiệu chủ đạo, Primary CTA duy nhất mỗi vùng nhìn, trạng thái Xuất bản | **7.42:1** với `#FFFFFF` (AAA) |
| `--kgx-green-deep` | Deep Pine | `#15391D` | Trạng thái Hover/Active của nút chính | **12.18:1** với `#FFFFFF` (AAA) |
| `--kgx-paper` | Archival Paper | `#F4F1EA` | Bề mặt nền chính xuyên suốt Public & Admin Atelier | Bề mặt chuẩn |
| `--kgx-vellum` | Warm Vellum | `#FAF8F3` | Phiếu dự toán BOQ, bảng dữ liệu Admin, phiếu đăng nhập Studio | Tách lớp tinh tế không cần đổ bóng |
| `--kgx-limestone` | Honed Limestone | `#EAE5DA` | Nền phân khu Dịch vụ, tiêu đề cột bảng dữ liệu | Phân vùng thị giác dịu mắt |
| `--kgx-ink` | Technical Ink | `#141815` | Màu chữ chính & đường kẻ nhấn mạnh (`--kgx-line-strong`) | **16.40:1** trên `#F4F1EA` (AAA) |
| `--kgx-muted` | Warm Graphite | `#565249` | Chữ mô tả phụ, nhãn biểu mẫu, metadata kỹ thuật (`≥11px`) | **6.42:1** trên `#F4F1EA` (AA+) |
| `--kgx-line` | Drafting Hairline | `#CFC9BC` | Đường kẻ chia lưới bản vẽ dùng chung (`1px solid`) | Chuẩn xác, thanh lịch |
| `--kgx-charcoal` | Charcoal Timber | `#141815` | Phân khu Xưởng 2.500m², Footer, Cột trái Cổng đăng nhập & Sidebar Admin | Tương phản kiến trúc sâu |

### Bảng màu Ngữ nghĩa Khoáng chất (Mineral Semantic Status)
- **Xuất bản / Đã ký HĐ (`--status-success`):** `#1E562A` trên nền `#E6EFE8`
- **Mới tiếp nhận / Thông tin (`--status-info`):** `#26546B` trên nền `#E6EEF2`
- **Bản nháp / Đang thương thảo (`--status-warn`):** `#825614` trên nền `#F5EFE2`
- **Lưu trữ / Đã huỷ (`--status-danger`):** `#8E2822` trên nền `#F5E8E7`

---

## 3. Hệ thống Chữ viết (Typography Hierarchy)

1. **`--font-serif` (`'Cormorant Garamond', Georgia, serif`):** Dùng đồng bộ cho tiêu đề Hero, tiêu đề các phân khu Public Website, tiêu đề trang con chuyên khảo, tiêu đề Cổng xác thực Studio và tiêu đề lớn đầu mỗi phân hệ trong Admin Atelier (`.atelier-module-title`).
2. **`--font-sans` (`'Be Vietnam Pro', system-ui, sans-serif`):** Dùng cho văn bản thuyết minh tiếng Việt, điều hướng, biểu mẫu và nội dung bảng quản trị.
3. **`--font-mono` (`'JetBrains Mono', monospace` + `tabular-nums`):** Dùng cho đánh số thứ tự phân mục (`01` – `10`), mã hồ sơ (`#KGX—01`, `LEAD-2026-0001`), diện tích `m²`, đơn giá `VNĐ`, phiên bản giá `KGX-PRC-2026.01` và tỷ trọng biểu đồ.

---

## 4. Cấu trúc Đồng bộ Xuyên Trang (Cross-Page Architecture)

1. **Trang chủ Chuyên khảo (`/`):**
   - Header cố định gọn gàng với đánh số mục lục `01` – `06` và 1 nút CTA chính `ĐẶT LỊCH TƯ VẤN`.
   - Hero bất đối xứng: 1 nút đặc `XEM HỒ SƠ DỰ ÁN` + 1 liên kết gạch chân biên tập `NHẬN TƯ VẤN CÙNG KIẾN TRÚC SƯ` + Sổ cái 3 cột thông số thực chứng.
   - Danh mục dự án tỷ lệ triển lãm `7 : 5`, Dịch vụ Accordion đánh số kỹ thuật, Sổ cái Triết lý `I. II. III.` liền mạch `1px`, Trình đối chiếu Trước/Sau tại Xưởng 2.500m² kèm thước tỷ lệ, Phiếu Khái toán BOQ chuẩn định mức và Danh bạ Văn phòng.
2. **Trang Chuyên khảo Công trình & Dịch vụ (`/du-an/:slug`, `/dich-vu/:slug`):**
   - Thay thế hoàn toàn hộp thoại popup rời rạc bằng **Trang chuyên khảo toàn trang (Full-Page Monograph)** dùng chung Header, Thanh định vị Folio Breadcrumb, Bảng thông số kỹ thuật cố định và Footer với Trang chủ (hỗ trợ History API `pushState` / `popstate`).
3. **Cổng Xác thực Nhân sự & Quản trị Studio Atelier (`/admin`):**
   - Cổng đăng nhập chia đôi `5 : 7` (Cột trái Charcoal Timber mang tuyên ngôn Studio & logo trắng KGX + Cột phải phiếu xác thực Vellum kèm nút `HIỆN/ẨN` mật khẩu và lưới chọn nhanh 4 vai trò RBAC).
   - Không gian làm việc 10 phân hệ dùng Sidebar Charcoal Timber với 10 icon SVG nét mảnh `1.25px`, Sổ cái 8 chỉ số KPI chung đường viền `1px`, nhãn trạng thái tiếng Việt vuông góc có chấm vuông chỉ thị (`▪ Đang xuất bản`, `▪ Mới tiếp nhận`).

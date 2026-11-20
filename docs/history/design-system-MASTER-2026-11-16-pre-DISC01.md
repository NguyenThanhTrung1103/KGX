# KGX DESIGN SYSTEM MASTER — Architectural Monograph & Studio Atelier

> **Source of Truth (`ak-ui-ux-pro-max` Master Specification)**  
> Áp dụng đồng nhất tuyệt đối trên toàn bộ hệ sinh thái **Không Gian Xanh (KGX)**: Trang chủ Editorial (`/`), Trang Chi tiết Công trình (`/du-an/:slug`), Cổng Xác thực Quản trị (`/admin` Login), Hệ thống Quản trị CMS (`/admin`) và Bản Mockup Độc lập (`kgx_interior_architecture_editorial_studio_redesign_v2.html`).

---

## 1. Triết lý Thẩm mỹ Cốt lõi (Anti-AI-Slop Mandate)

1. **Một Ngôn ngữ Bản vẽ Kiến trúc Duy nhất (Unified Drafting Geometry):**
   - Mọi bề mặt từ Public Website đến Admin CMS đều sử dụng **góc vuông bản vẽ `0px` (`--radius: 0px`)** và **đường kẻ mảnh kỹ thuật `1px solid` (`--kgx-line`)**.
   - **CẤM TUYỆT ĐỐI** các dấu hiệu "nhôm nhựa AI": thẻ trắng bo góc `rounded-lg`/`rounded-xl` đổ bóng mờ kiểu SaaS đại trà, nút pill tròn `999px`, dải màu gradient cầu vồng/tím/hồng neon, hộp trích dẫn viền trái kiểu Notion/Markdown, dùng Emoji (`🔔`, `☰`, `⚙️`, `⬇`) thay cho icon vector, hoặc nút nổi `Tweaks` che khuất giao diện.
2. **Chất liệu Vật lý Tự nhiên (Tactile Architectural Palette):**
   - Nền chính toàn hệ thống (kể cả Admin Workspace) dùng **Giấy Mỹ thuật Ngà ấm (`--kgx-paper: #F4F1EA`)** và **Giấy Can Sáng (`--kgx-vellum: #FAF8F3`)**, kết hợp **Đá Vôi Mài (`--kgx-limestone: #EAE5DA`)**, **Gỗ Than Đậm (`--kgx-charcoal: #141815`)** và **Xanh Rừng KGX (`--kgx-green: #236130`)**.
3. **Hệ thống Icon Vector Kỹ thuật Đồng nhất (`1.25px` Stroke):**
   - Toàn bộ icon điều hướng, thông báo, bộ lọc, đóng/mở, tải xuống đều là inline SVG nét mảnh `1.25px`, `stroke-linecap="square"`, đồng bộ với nét bút kim kỹ thuật kiến trúc.

---

## 2. Hệ thống Màu sắc Ngữ nghĩa (WCAG 2.2 AA Verified)

| Token CSS | Mã Hex | Vai trò sử dụng | Độ tương phản kiểm chứng |
| :--- | :--- | :--- | :--- |
| `--kgx-paper` | `#F4F1EA` | Nền chính toàn hệ thống (Public & Admin Workspace) | Nền gốc |
| `--kgx-vellum` | `#FAF8F3` | Bề mặt tờ hồ sơ nổi nhẹ, bảng dữ liệu, ô nhập liệu | Tách lớp tinh tế với `#F4F1EA` |
| `--kgx-limestone` | `#EAE5DA` | Phân vùng chuyển tiếp, tiêu đề bảng dữ liệu, khung ảnh chờ | Tương phản chữ chính `14.1:1` |
| `--kgx-ink` | `#171715` | Chữ tiêu đề & nội dung chính | `15.8:1` trên `#F4F1EA` (AAA) |
| `--kgx-muted` | `#565249` | Chữ phụ, chú thích kỹ thuật, nhãn metadata | `6.42:1` trên Paper / `5.74:1` trên Limestone (AA) |
| `--kgx-green` | `#236130` | Màu nhận diện thương hiệu KGX, CTA chính, chỉ báo active | `7.43:1` với chữ `#FFFFFF` (AAA) |
| `--kgx-green-deep` | `#15391D` | Trạng thái `:hover` / `:active` của nút chính | `11.8:1` với chữ `#FFFFFF` (AAA) |
| `--kgx-charcoal` | `#141815` | Nền khối Xưởng 2.500m², Cột trái Login & Thanh bên Admin | `15.1:1` với `#F4F1EA` (AAA) |
| `--kgx-line` | `#D4CEC2` | Đường kẻ chia lưới bản vẽ kiến trúc `1px` | Rõ nét, không gây nhiễu thị giác |
| `--kgx-line-strong` | `#171715` | Đường kẻ nhấn đầu mục, khung bảng dự toán BOQ | Tương phản cao |

### Bảng màu Khoáng vật Kiến trúc cho Biểu đồ & Trạng thái (Zero Neon / Zero Rainbow)
- `--mineral-forest`: `#236130` (Xanh rừng KGX — Hoàn thành / Đã ký HĐ / Công bố)
- `--mineral-slate`: `#26546B` (Xanh lam bản vẽ — Hồ sơ mới / Đang xử lý)
- `--mineral-ochre`: `#8C5E14` (Vàng đất nung — Bản nháp / Chờ xác nhận)
- `--mineral-terracotta`: `#9A4322` (Đất nung ấm — Đang thương thảo / Báo giá)
- `--mineral-walnut`: `#5E493A` (Nâu gỗ Óc Chó — Phân loại công trình)
- `--mineral-oxide`: `#8F2822` (Đỏ oxit trầm — Cảnh báo / Khóa / Từ chối)

---

## 3. Hệ thống Chữ (Typography Scale & Rhythm)

1. **`Cormorant Garamond` (`--font-serif`, weights `500, 600`, normal & italic):**
   - Dùng cho tất cả Tiêu đề Trang, Tiêu đề Phân mục Public, Tiêu đề Trang Chi tiết Dự án/Dịch vụ, Tiêu đề Cổng Đăng nhập Admin và Tiêu đề Phân hệ trong Admin CMS (`26px–58px`, `line-height: 1.08–1.18`).
2. **`Be Vietnam Pro` (`--font-sans`, weights `400, 500, 600`):**
   - Dùng cho văn bản thuyết minh tiếng Việt (`15px–16px`, `line-height: 1.72`), nhãn nút bấm, nội dung bảng quản trị và biểu mẫu.
3. **`JetBrains Mono` (`--font-mono`, weights `400, 500, 600`, `font-variant-numeric: tabular-nums`):**
   - Dùng cho chỉ mục bản vẽ (`01`, `02`, `FOLIO #KGX-01`), diện tích `m²`, đơn giá `VNĐ`, ngày giờ, mã hồ sơ CRM và thông số kỹ thuật.

---

## 4. Quy tắc Tương tác, Chuyển động & Khả năng Tiếp cận (`ak-ui-ux-pro-max` §1–§10)

- **Một CTA Chính mỗi Khung nhìn (`primary-action`):** Nút chính nền `--kgx-green` chữ trắng; hành động phụ dùng kiểu liên kết gạch chân mảnh kiến trúc (`.btn-editorial-link`) hoặc khung mảnh `--kgx-line-strong`.
- **Vùng chạm tối thiểu (`touch-target-size`):** Mọi nút bấm, tab lọc, ô nhập liệu và điểm kéo trên mobile đạt tối thiểu `44×44px` với khoảng cách `≥ 8px`.
- **Chuyển động có ý nghĩa (`duration-timing` & `easing`):** Vi tương tác `180ms–260ms cubic-bezier(0.16, 1, 0.3, 1)` chỉ trên `transform` và `opacity`; tôn trọng tuyệt đối `@media (prefers-reduced-motion: reduce)`.
- **Điều hướng đồng nhất & Bảo toàn trạng thái (`state-preservation`):** Chuyển sang trang Chi tiết Dự án hoặc Chi tiết Dịch vụ giữ nguyên Header & Footer thương hiệu, hỗ trợ URL sạch (`/du-an/:slug`, `/dich-vu/:slug`), nút Quay lại khôi phục đúng vị trí cuộn trước đó.

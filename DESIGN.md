# KGX Design System — Single Source of Truth (`DESIGN.md`)

**Dự án:** Không Gian Xanh (`kgx-architecture-studio` / `kgx-app`)  
**Phạm vi áp dụng:** Toàn bộ Giao diện Công khai MVP (`/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug`), Cổng Xác thực & Quản trị Studio Atelier (`/admin`), và mọi bản dựng giao diện liên quan. MVP không có trang `/dich-vu/:slug` (`SDD §A.2`) và **hoãn hoàn toàn chức năng Khái toán chi phí (`DEFERRED POST-MVP — OD-01=C`)**; mọi phần tử mockup cũ ngoài phạm vi MVP đã duyệt (hoặc ghi chú lịch sử trong `DESIGN_SYSTEM.md`) không tạo thành yêu cầu chức năng MVP.  
**CSS Thực thi Gốc:** [design-tokens.css](file:///D:/VibeCode/KGX/kgx-app/shared/design-tokens.css)  
**Tiêu chuẩn Tiếp cận:** WCAG 2.2 Level AA

---

## 1. Color Tokens

Mọi màu sắc trên giao diện **bắt buộc** sử dụng CSS Variables từ `kgx-app/shared/design-tokens.css` theo bảng chuẩn sau:

| Vai trò (Role) | CSS Token | Hex | RGB / RGBA | Ngữ cảnh sử dụng |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Deep Green** | `--kgx-green` | `#236130` | `rgb(35, 97, 48)` | Màu thương hiệu chủ đạo, Primary CTA, active underline, section eyebrow |
| **Primary Hover / Deep** | `--kgx-green-deep` | `#15391D` | `rgb(21, 57, 29)` | Trạng thái hover/active của Primary CTA |
| **Accent (Light Tint / Dark)** | `--kgx-green-tint` / `--kgx-dark-accent` | `—` / `#9CC0A4` | `rgba(35, 97, 48, 0.08)` / `rgb(156, 192, 164)` | Nền nhấn nhẹ trên nền sáng / Điểm nhấn xanh trên nền tối |
| **Background Off-White** | `--kgx-paper` | `#F4F1EA` | `rgb(244, 241, 234)` | Màu nền chính xuyên suốt trang |
| **Background Limestone** | `--kgx-limestone` | `#EAE5DA` | `rgb(234, 229, 218)` | Nền phân khu dịch vụ / media placeholder |
| **Surface Card** | `--kgx-vellum` | `#FAF8F3` | `rgb(250, 248, 243)` | Bề mặt thẻ nổi, form tư vấn, subpage bar *(phiếu khái toán: DEFERRED POST-MVP — `OD-01=C`)* |
| **Surface Dark (Studio)** | `--kgx-charcoal` | `#141815` | `rgb(20, 24, 21)` | Phân khu Xưởng 2.500m², Footer, Sidebar Admin |
| **Text Primary** | `--kgx-ink` | `#171715` | `rgb(23, 23, 21)` | Chữ nội dung chính, tiêu đề trên nền sáng |
| **Text Primary (on Dark)** | `--kgx-dark-ink` | `#F4F1EA` | `rgb(244, 241, 234)` | Chữ chính trên nền tối `--kgx-charcoal` |
| **Text Muted** | `--kgx-muted` | `#565249` | `rgb(86, 82, 73)` | Chữ mô tả phụ, metadata, caption trên nền sáng |
| **Text Muted (on Dark)** | `--kgx-dark-muted` | `#B6B1A5` | `rgb(182, 177, 165)` | Chữ phụ trên nền tối |
| **Border (Hairline)** | `--kgx-line` | `#D4CEC2` | `rgb(212, 206, 194)` | Đường kẻ phân chia lưới `1px solid` |
| **Border (Strong)** | `--kgx-line-strong` | `#171715` | `rgb(23, 23, 21)` | Viền nút secondary, đường phân cách đầu mục |

### Mineral Semantic Status Tokens
- **Success (`--status-success` / `--status-success-bg`):** `#236130` (`rgb(35, 97, 48)`) trên `#E7F0E9`
- **Info (`--status-info` / `--status-info-bg`):** `#234F63` (`rgb(35, 79, 99)`) trên `#E6EEF2`
- **Warning (`--status-warn` / `--status-warn-bg`):** `#875912` (`rgb(135, 89, 18)`) trên `#F6EFE0`
- **Danger (`--status-danger` / `--status-danger-bg`):** `#8E251F` (`rgb(142, 37, 31)`) trên `#F9E9E8`

---

## 2. Typography Scale

**Font family duy nhất (Single Font Family):**  
`--font-sans: 'Be Vietnam Pro', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;`  
Google Fonts: `Be Vietnam Pro:ital,wght@0,400;0,500;0,600;0,700;1,400`

> Dùng đồng nhất 100% `'Be Vietnam Pro'` cho Navbar, Headings (`H1`, `H2`, `H3`), Body, Buttons, Cards, Inputs, Badges, Captions và Admin Atelier. Dùng `font-variant-numeric: tabular-nums` (class `.tabular-nums`) khi cần căn thẳng cột số liệu.

| Cấp độ (Level) | Selector / Vai trò | `font-size` | `font-weight` | `line-height` | `letter-spacing` | `text-transform` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Navbar Link** | `.nav-link` | `12.5px` | `500` | `1.4` | `0.07em` | `uppercase` |
| **H1 (Hero / Monograph)** | `.hero-title`, `.monograph-title` | `clamp(2.4rem, 4.05vw, 3.7rem)` (`~38px–59px`) | `500` | `1.12` | `-0.015em` | `none` |
| **H2 (Section Heading)** | `.section-heading` | `clamp(2.1rem, 3.3vw, 3.15rem)` (`~33.6px–50.4px`) | `500` | `1.14` | `-0.01em` | `none` |
| **H3 (Card / Sub-Heading)** | `.project-card-title`, `.philosophy-cell h3` | `23px` – `26px` | `500` – `600` | `1.25` | `0` | `none` |
| **Body** | `body`, `.hero-lead`, `.section-lead` | `15.5px` (Card summary `14.5px`) | `400` | `1.7` – `1.76` | `0` | `none` |
| **Caption / Eyebrow** | `.section-eyebrow`, `.project-meta-line`, `.plate-folio-tag` | `11px` – `12px` | `500` – `600` | `1.45` | `0.05em` – `0.18em` | `uppercase` |

---

## 3. Layout & Spacing

Mọi trang công khai MVP (`/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug` — không mở `/dich-vu/:slug`) **bắt buộc** dùng chung hệ thông số khung và khoảng cách:

- **Container `max-width`:** `1420px` (`--container-max: 1420px`)
- **Container Horizontal Padding:**
  - Desktop (`> 1024px`): `44px` (`--container-padding-x: 44px`)
  - Tablet (`<= 1024px`): `28px`
  - Mobile (`<= 768px`): `18px`
- **Header Height (Cố định 100% trên mọi trang):** `82px` (`--header-height: 82px`)
- **Navbar Item Gap:** `24px` (`.desktop-nav { gap: 24px; }`)
- **Grid Gap:** `24px` – `48px` (Lưới Portfolio 12 cột tỷ lệ `7 : 5` hoặc `6 : 6`)
- **Section Vertical Padding (Đồng nhất 100% giữa Trang chủ `.section-block` và Trang chi tiết `.subpage-body`):**
  - Desktop (`> 768px`): `96px` top & bottom (`--section-padding-y: 96px`)
  - Mobile (`<= 768px`): `64px` top & bottom (`--section-padding-y-mobile: 64px`)
- **Border Radius:** `0px` tuyệt đối trên mọi nút, thẻ, input, modal (`--radius-editorial: 0px`, `--radius-admin: 0px`).

---

## 4. Component Specs

### 4.1. Navbar (`.site-header`, `.desktop-nav`, `.nav-link`)
- **Thuần chữ (Pure Text):** Chỉ hiển thị nhãn văn bản tiếng Việt thuộc phạm vi MVP hiện hành (`Trang chủ`, `Giới thiệu`, `Dịch vụ`, `Công trình`, `Liên hệ` — tương ứng `/`, `/gioi-thieu`, `/dich-vu`, danh mục công trình và `/lien-he` theo `SDD §C.1–C.3`; **gỡ `Khái toán` khỏi Navbar, CTA và Sidebar Admin MVP** theo `OD-01=C` *DEFERRED POST-MVP*), **không** có số thứ tự, **không** có icon trang trí.
- **Trạng thái Active / Hover:** Chữ chuyển sang `--kgx-green` (`#236130`) kèm đường gạch chân `border-bottom: 1.5px solid var(--kgx-green)` (`aria-current="true"`).
- **Sticky:** `position: sticky; top: 0; z-index: 50;` với nền mờ nhẹ `color-mix(in srgb, var(--kgx-paper) 96%, transparent)` và viền dưới `1px solid var(--kgx-line)`.

### 4.2. Buttons (`.btn-primary`, `.btn-secondary`, `.btn-editorial-link`)
- **Primary Button (`.btn-primary`):** Nền `--kgx-green` (`#236130`), chữ `#FFFFFF`, viền `1px solid var(--kgx-green)`, `min-height: 46px`, `padding: 12px 24px`, `font-size: 12px`, `font-weight: 600`, `text-transform: uppercase`, `letter-spacing: 0.12em`, `border-radius: 0`. Hover chuyển sang `--kgx-green-deep` (`#15391D`).
- **Secondary Button (`.btn-secondary`):** Nền `transparent`, chữ `--kgx-ink`, viền `1px solid var(--kgx-line-strong)`, `min-height: 46px`, `border-radius: 0`.

### 4.3. Cards (`.project-card`, `.services-sticky-card`, `.form-box`)
- Không dùng `box-shadow` kiểu SaaS nổi bồng bềnh; phân lớp bằng nền `--kgx-vellum` (`#FAF8F3`) hoặc `--kgx-limestone` (`#EAE5DA`) và đường kẻ `1px solid var(--kgx-line)`.
- Ảnh trong card có tỷ lệ cố định (`aspect-ratio: 16 / 10.4` cho project card), `border: 1px solid var(--kgx-line)`, hiệu ứng zoom nhẹ `scale(1.028)` khi hover.

### 4.4. Section Headers (`.section-eyebrow` + `.section-heading`)
- Mỗi section gồm 1 nhãn `.section-eyebrow` (thuần chữ, `11.5px`, `uppercase`, `letter-spacing: 0.18em`, màu `--kgx-green` hoặc `--kgx-dark-accent` trên nền tối) ngay phía trên `.section-heading`.

---

## 5. Strict Anti-Patterns (Quy tắc CẤM tuyệt đối)

1. **CẤM dùng `font-mono` (`JetBrains Mono`, `monospace`) hoặc font không hỗ trợ đầy đủ dấu tiếng Việt (`Cormorant Garamond`, v.v.)** cho bất kỳ thành phần giao diện nào (văn bản, tiêu đề, nhãn, nút bấm, biểu đồ, bảng dữ liệu). Toàn bộ hệ thống chỉ sử dụng `'Be Vietnam Pro'`.
2. **CẤM thêm tiền tố số thứ tự (`01`, `02`, `03`, `01 /`, `01.`, `I.`, `II.`)** vào Navbar, Mobile Drawer, Footer Links, Section Headers, Sidebar Admin, KPI Labels *(hoặc Estimator Steps nếu kích hoạt sau MVP — DEFERRED POST-MVP `OD-01=C`)*.
3. **CẤM tự chế màu sắc, bo góc (`border-radius > 0`), đổ bóng mờ (`box-shadow`) hoặc cỡ chữ ngoài bảng Token** trong `DESIGN.md` và `kgx-app/shared/design-tokens.css`.
4. **CẤM tạo sự sai lệch về chiều cao Header (`82px`), cỡ chữ menu (`12.5px`), khoảng cách menu (`24px`) hoặc padding section (`96px` desktop / `64px` mobile)** giữa các trang.

---

<!-- TOKENS:START -->
## 6. Auto-Generated Token Reference (`design-system/tokens.json`)

> Bảng tra cứu này được sinh tự động bởi `npm run tokens:build` từ `design-system/tokens.json`. Không sửa tay phần nội dung bên trong khối token tự động này.

| Group | CSS Variable | Value | Role |
| :--- | :--- | :--- | :--- |
| color.brand | `--kgx-green` | `#236130` | Primary Deep Green / Brand CTA / Active Underline |
| color.brand | `--kgx-green-deep` | `#15391D` | Primary Hover / Active State |
| color.brand | `--kgx-green-tint` | `rgba(35, 97, 48, 0.08)` | Subtle Brand Tint |
| color.brand | `--kgx-green-tint-strong` | `rgba(35, 97, 48, 0.22)` | Active Sidebar Item Fill |
| color.brand | `--kgx-green-border-soft` | `rgba(35, 97, 48, 0.35)` | Soft Brand Border |
| color.brand | `--kgx-grey-logo` | `#888B8D` | Architectural Logo Secondary Bars |
| color.surface | `--kgx-paper` | `#F4F1EA` | Background Off-White (Archival Paper) |
| color.surface | `--kgx-vellum` | `#FAF8F3` | Surface Card / Estimate Sheet / Subpage Bar |
| color.surface | `--kgx-surface-elevated` | `#FAF8F3` | Elevated Surface Alias |
| color.surface | `--kgx-white` | `#FFFFFF` | Pure White (Text on Green CTA / Input Fill) |
| color.surface | `--kgx-limestone` | `#EAE5DA` | Honed Limestone Section / Media Placeholder |
| color.surface | `--kgx-limestone-deep` | `#DFD9CC` | Pressed / Hover Limestone Surface |
| color.text | `--kgx-ink` | `#171715` | Text Primary (Technical Ink) |
| color.text | `--kgx-muted` | `#565249` | Text Muted (Warm Graphite, >= 6.4:1 on Paper) |
| color.text | `--kgx-muted-brand` | `#6B675E` | Secondary Brand Caption |
| color.border | `--kgx-line` | `#D4CEC2` | Drafting Hairline 1px Border |
| color.border | `--kgx-line-subtle` | `rgba(23, 23, 21, 0.11)` | Subtle Hairline Divider |
| color.border | `--kgx-line-strong` | `#171715` | Strong Architectural Rule |
| color.dark | `--kgx-charcoal` | `#141815` | Charcoal Timber (Factory, Footer, Admin Sidebar) |
| color.dark | `--kgx-dark-bg` | `#141815` | Dark Section Background |
| color.dark | `--kgx-dark-deep` | `#0F1210` | Deepest Comparator Stage Background |
| color.dark | `--kgx-dark-elevated` | `#1C211D` | Elevated Dark Surface |
| color.dark | `--kgx-dark-ink` | `#F4F1EA` | Primary Text on Dark |
| color.dark | `--kgx-dark-muted` | `#B6B1A5` | Muted Text on Dark (8.45:1) |
| color.dark | `--kgx-dark-muted-soft` | `#D5D0C5` | Soft Light Text on Dark |
| color.dark | `--kgx-dark-muted-alt` | `#ADA79B` | Footer Legal Text on Dark (>6.8:1) |
| color.dark | `--kgx-dark-muted-dim` | `#8E8A80` | Dimmed Sidebar Metadata on Dark |
| color.dark | `--kgx-dark-hairline-alt` | `#CFCAC0` | Light Link on Dark Sidebar |
| color.dark | `--kgx-dark-accent` | `#9CC0A4` | Sage Green Accent on Dark |
| color.dark | `--kgx-dark-accent-tint` | `rgba(156, 192, 164, 0.08)` | Dark Accent Hover Tint |
| color.dark | `--kgx-dark-line` | `rgba(244, 241, 234, 0.14)` | Hairline Border on Dark |
| color.dark | `--kgx-dark-line-subtle` | `rgba(244, 241, 234, 0.05)` | Subtle Hover Fill on Dark |
| color.dark | `--kgx-dark-line-hover` | `rgba(244, 241, 234, 0.08)` | Elevated Hover Fill on Dark |
| color.dark | `--kgx-dark-grid-line` | `rgba(244, 241, 234, 0.03)` | Drafting Grid Overlay on Dark |
| color.dark | `--kgx-dark-scrim` | `rgba(20, 24, 21, 0.9)` | Comparator Badge Scrim |
| color.dark | `--kgx-dark-backdrop` | `rgba(20, 24, 21, 0.72)` | Modal Backdrop Scrim |
| color.dark | `--kgx-dark-border-soft` | `rgba(244, 241, 234, 0.35)` | Soft Light Border on Dark |
| color.status | `--status-success` | `#236130` | Success / Published |
| color.status | `--status-success-deep` | `#12351A` | Success Banner Text |
| color.status | `--status-success-bg` | `#E7F0E9` | Success Badge Background |
| color.status | `--status-info` | `#234F63` | Info / New Lead |
| color.status | `--status-info-bg` | `#E6EEF2` | Info Badge Background |
| color.status | `--status-warn` | `#875912` | Warning / Draft |
| color.status | `--status-warn-bg` | `#F6EFE0` | Warning Badge Background |
| color.status | `--status-danger` | `#8E251F` | Danger / Error |
| color.status | `--status-danger-deep` | `#7F1D1D` | Danger Banner Text |
| color.status | `--status-danger-bg` | `#F9E9E8` | Danger Badge Background |
| color.mineral | `--mineral-forest` | `#236130` | Chart Tonal Forest |
| color.mineral | `--mineral-pine` | `#35583D` | Chart Tonal Pine |
| color.mineral | `--mineral-slate` | `#26546B` | Chart Tonal Slate |
| color.mineral | `--mineral-ochre` | `#875912` | Chart Tonal Ochre |
| color.mineral | `--mineral-terracotta` | `#964222` | Chart Tonal Terracotta |
| color.mineral | `--mineral-walnut` | `#5E493A` | Chart Tonal Walnut |
| color.mineral | `--mineral-oxide` | `#8E251F` | Chart Tonal Oxide |
| typography | `--font-sans` | `'Be Vietnam Pro', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` | Single Vietnamese-Ready Font |
| spacing | `--kgx-space-1` | `4px` | 4px Grid Scale |
| spacing | `--kgx-space-2` | `8px` | 4px Grid Scale |
| spacing | `--kgx-space-3` | `12px` | 4px Grid Scale |
| spacing | `--kgx-space-4` | `16px` | 4px Grid Scale |
| spacing | `--kgx-space-5` | `20px` | 4px Grid Scale |
| spacing | `--kgx-space-6` | `24px` | 4px Grid Scale |
| spacing | `--kgx-space-8` | `32px` | 4px Grid Scale |
| spacing | `--kgx-space-10` | `40px` | 4px Grid Scale |
| spacing | `--kgx-space-11` | `44px` | 4px Grid Scale |
| spacing | `--kgx-space-12` | `48px` | 4px Grid Scale |
| spacing | `--kgx-space-16` | `64px` | 4px Grid Scale |
| spacing | `--kgx-space-24` | `96px` | 4px Grid Scale |
| layout | `--container-max` | `1420px` | Cross-Page Layout Token |
| layout | `--container-padding-x` | `44px` | Cross-Page Layout Token |
| layout | `--header-height` | `82px` | Cross-Page Layout Token |
| layout | `--section-padding-y` | `96px` | Cross-Page Layout Token |
| layout | `--section-padding-y-mobile` | `64px` | Cross-Page Layout Token |
| radius | `--radius-editorial` | `0px` | Sharp T-Square Geometry |
| radius | `--radius-admin` | `0px` | Sharp T-Square Geometry |
| motion | `--ease-architectural` | `cubic-bezier(0.16, 1, 0.3, 1)` | Architectural Motion |
| motion | `--dur-fast` | `180ms` | Architectural Motion |
| motion | `--dur-base` | `260ms` | Architectural Motion |
<!-- TOKENS:END -->

---

## 7. Nguyên tắc Hành vi UX cho Admin Atelier (`/admin`) *(Cookbook UX Principles)*

- **Ngôn ngữ tự nhiên, không lộ thuật ngữ kỹ thuật (Plain Language):** Không hiển thị từ khóa nội bộ như `record`, `enum`, `schema`, `trigger`, `payload`, `revision`, hoặc chuỗi JSON thô lên nút bấm, nhãn form hay thông báo của Solo Admin; dùng tiếng Việt nghiệp vụ rõ ràng (ví dụ: `"Lưu nháp"`, `"Xuất bản hồ sơ"`, `"Đánh dấu đã xử lý"`).
- **Ưu tiên thao tác tại chỗ & mặc định gọn (Object-First & Defaults):** Màn hình chi tiết hiển thị các trường cốt lõi trước (phần mở rộng/SEO thu gọn gọn gàng); không để trường tùy chọn thành điểm cụt không rõ cách nhập; chọn thao tác nhẹ nhất phù hợp dữ liệu (inline/select/popover trước khi mở modal).
- **Xác nhận tập trung một nút chính (Focused Modal):** Các thao tác có hệ quả lớn (bỏ xuất bản bài đang gắn Hero, xác nhận batch Import, gửi lại email thông báo) dùng modal xác nhận gọn với một Primary CTA rõ ràng; không dựng wizard nhiều bước để sửa dữ liệu đã có.
- **Iconography & Chuyển động UI:** Chỉ dùng icon SVG nét mảnh đồng bộ, **tuyệt đối không dùng emoji** ở bất kỳ nhãn/nút/bảng nào; phản hồi trạng thái (hover, save, modal) dùng `--dur-fast` (`180ms`) và `--ease-architectural`, không mang hiệu ứng trình diễn trang chủ vào `/admin`.

# BÁO CÁO ĐÁNH GIÁ HIỆN TRẠNG UX/UI & KỸ THUẬT (`UX_AUDIT.md`)

**Dự án:** Tái thiết kế Hệ thống Website & Admin CMS — Không Gian Xanh (KGX)  
**Tài liệu tham chiếu gốc:** [kgx_interior_architecture_editorial_studio_redesign.html](file:///D:/VibeCode/KGX/kgx_interior_architecture_editorial_studio_redesign.html) (1.278 dòng)  
**Vai trò thực hiện:** Principal UI/UX Designer • Solution Architect • Accessibility & Performance Specialist  

---

## 1. Tóm tắt điều hành (Executive Summary)

Bản mockup hiện tại ([kgx_interior_architecture_editorial_studio_redesign.html](file:///D:/VibeCode/KGX/kgx_interior_architecture_editorial_studio_redesign.html)) đã định hình rất tốt **DNA thẩm mỹ Architectural Editorial** (bảng màu giấy mỹ thuật `#F4F1EA`, xanh rừng `#236130`, cặp font *Cormorant Garamond* + *Be Vietnam Pro* + *JetBrains Mono*, bố cục bất đối xứng tinh tế và logo vector hóa sắc nét).

Tuy nhiên, dưới góc độ **trải nghiệm người dùng thực tế (UX), tỷ lệ chuyển đổi (CRO), khả năng tiếp cận (WCAG 2.2 AA), tính trung thực thương hiệu và kiến trúc vận hành (CMS/CRM)**, bản mockup đang tồn tại **22 vấn đề trọng yếu**, trong đó có **4 lỗi mức Critical** và **8 lỗi mức High**:

1. **Giả lập kết quả Before/After bằng cùng một bức ảnh** (chỉ áp bộ lọc CSS đen trắng), gây tổn hại nghiêm trọng đến uy tín studio kiến trúc thực chiến.
2. **Form tư vấn giả lập hoàn toàn (`e.target.reset()`)**: xóa trắng dữ liệu người dùng vừa nhập và hiển thị thông báo "đã chuyển đến Kiến trúc sư" dù không hề có xác nhận lưu trữ từ backend.
3. **Dữ liệu khái toán & công trình bị hardcode cứng trên client**, không có phiên bản giá (Price Version Snapshot), không gắn dữ liệu cấu hình khái toán có cấu trúc vào Lead.
4. **Thiếu hoàn toàn hệ thống quản trị `/admin`, cơ sở dữ liệu, phân quyền RBAC**, cũng như các trang chi tiết công trình (Project Detail), chi tiết dịch vụ (Service Detail) và chuẩn SEO/Accessibility.

---

## 2. Đánh giá chi tiết theo 17 tiêu chí chuyên môn

### 2.1. Visual Hierarchy & Layout Consistency
- **Điểm mạnh:** Lưới 12 cột (`max-w-[1400px]`), đường kẻ mảnh `1px` (`#D6D0C4` và `#171715`) tạo cảm giác bản vẽ kỹ thuật cao cấp.
- **Tồn tại:** Ở Hero Section (dòng `211–254`), cột trái chứa đồng thời eyebrow, tiêu đề lớn, đoạn văn dài, bảng 3 thông số và cụm 2 CTA khiến vùng nhìn đầu tiên trên màn hình laptop `1366×768` bị đẩy cụm CTA xuống sát mép dưới. Modal chi tiết công trình (`#workModal`, dòng `863`) dùng class `backdrop-blur-xs` không tồn tại trong Tailwind CSS v3 CDN.

### 2.2. Typography, White Space & Content Readability
- **Điểm mạnh:** Sự kết hợp giữa *Cormorant Garamond* cho tiêu đề và *Be Vietnam Pro* cho nội dung tiếng Việt rất sang trọng; khoảng trắng (white space) rộng rãi.
- **Tồn tại:** Lạm dụng cỡ chữ siêu nhỏ `text-[10px]` và `text-[11px]` viết hoa (`uppercase`) ở hơn 25 vị trí (dòng `231`, `307`, `485`, `566`, `897`, `1064`), gây mỏi mắt cho nhóm khách hàng chủ đầu tư biệt thự (độ tuổi 38–60). Đoạn mô tả dịch vụ dùng `font-light` (`font-weight: 300`) cỡ `14px` trên nền kem làm nét chữ mảnh, giảm độ sắc nét trên màn hình Windows không phải Retina.

### 2.3. Color Contrast & Accessibility (WCAG 2.2 AA)
- **Tồn tại:**
  - Chữ xám `#6B675E` (`muted`) đặt trên nền `#EAE5DA` (`limestone`) chỉ đạt tương phản **4.21:1** (< ngưỡng **4.5:1** của WCAG 2.2 AA cho chữ nhỏ).
  - Placeholder trong form (`placeholder:text-muted/50`, dòng `754`, `758`, `785`) giảm độ tương phản xuống **~2.05:1**.
  - Chữ bản quyền Footer `#7D7970` trên nền `#171715` (dòng `853`) đạt **4.18:1** ở cỡ `11px`.
  - Xóa viền focus bàn phím (`focus:outline-none` tại dòng `135`, `754`, `758`, `765` và `outline: none` tại dòng `96`) mà không cung cấp `:focus-visible` thay thế.
  - Không hỗ trợ `@media (prefers-reduced-motion: reduce)` cho hiệu ứng cuộn và phóng ảnh `1.1s`.

### 2.4. Responsive Design & Mobile Navigation
- **Tồn tại:**
  - Nút CTA chính trên Header (`Hẹn gặp Kiến trúc sư`, dòng `185`) bị ẩn hoàn toàn trên điện thoại (`hidden sm:inline-block`), khiến người dùng mobile mất điểm chạm chuyển đổi khi cuộn trang.
  - Menu mobile (`#mobileNav`, dòng `195–201`) thiếu mục *Trang chủ*, *Về KGX*; nút `Menu` (dòng `188`) thiếu `aria-expanded` và `aria-controls`.
  - Khu vực Dịch vụ (`#nang-luc`, dòng `338`): khung ảnh minh họa bị ẩn hoàn toàn trên tablet và mobile (`hidden lg:block`), khiến hàm `toggleService()` đổi ảnh trở nên vô nghĩa trên thiết bị di động.

### 2.5. CTA Placement, User Journey & Conversion Rate Optimization (CRO)
- **Tồn tại:**
  - Secondary CTA ở Hero (dòng `249`) dẫn tới `#khai-toan` thay vì hành động chuyển đổi trực tiếp `Nhận tư vấn`.
  - Danh mục dự án không có trang/khung chi tiết đầy đủ (thiếu Gallery nhiều góc, Mặt bằng công năng, Tiến độ thi công, Dự án liên quan).
  - Các dòng dịch vụ không có nút CTA chuyển đổi riêng cho từng nhóm nhu cầu (ví dụ khách chỉ cần *Cải tạo biệt thự* hoặc *Tham quan xưởng mộc*).

### 2.6. Form Usability, Trust Signals, Loading Performance & SEO
- **Form Usability:** Thiếu trường `Email (không bắt buộc)`, thiếu tách bạch `Loại công trình` và `Nhu cầu`, các thẻ `<label>` không gắn `for`/`id`, không kiểm tra định dạng số điện thoại Việt Nam, không có trạng thái `Loading` hay chống spam.
- **Trust Signals:** Dùng chung 1 ảnh Unsplash (`photo-1600607687939-ce8a6c25118c`) cho cả ảnh Trước và Sau ở dòng `478` và `492`; số liệu `450+ Nhà` (dòng `240`) chưa có chú thích xác thực hồ sơ.
- **Performance & SEO:** Tải runtime `<script src="https://cdn.tailwindcss.com"></script>` (dòng `9`) nặng và gây chặn hiển thị; ảnh Hero nạp kích thước `w=1000` ở HTML (dòng `260`) nhưng mảng JS nạp lại `w=1600` (dòng `920`); thiếu toàn bộ `<meta name="description">`, Open Graph, Canonical và `JSON-LD` (`ArchitecturalService`); danh sách dự án render hoàn toàn bằng JS `innerHTML` không thân thiện với bộ máy tìm kiếm.

---

## 3. Bảng tổng hợp Audit UX/UI & Kỹ thuật (22 Vấn đề)

| Thành phần | Hiện trạng | Vấn đề UX/UI | Mức độ ảnh hưởng | Giải pháp đề xuất |
| :--- | :--- | :--- | :--- | :--- |
| **1. Before / After Comparator** (`#compareBox`, dòng `476–509`, JS `1141–1172`) | Cả ảnh gốc (dòng `478`) và ảnh cắt lớp trái `#compareLeftImg` (dòng `492`) dùng chung URL `photo-1600607687939...`, chỉ dùng CSS `grayscale contrast-125` giả làm bản vẽ 3D. | Đánh mất niềm tin nghiêm trọng với khách hàng cao cấp khi phát hiện hai ảnh giống hệt từng chiếc lá; thanh kéo không hỗ trợ điều khiển bằng bàn phím (`ArrowLeft/Right`), thiếu `role="slider"`. | **Critical** | Tách biệt hoàn toàn trường `before_image` (hiện trạng thô / phối cảnh kỹ thuật) và `after_image` (thực tế bàn giao) quản trị từ Admin; bổ sung điều khiển bàn phím, cảm ứng mượt và nhãn đối chiếu trung thực. |
| **2. Contact & Lead Form** (`#studioForm`, dòng `750–801`, JS `1254–1258`) | Hàm `handleFormSubmit()` chỉ gọi `e.preventDefault(); e.target.reset()` và bật ngay `#formSuccessBanner` mà không gửi API hay lưu DB. | Mất 100% khách hàng tiềm năng (Lead loss); lừa người dùng rằng yêu cầu đã gửi thành công; xóa mất nội dung ghi chú khách vừa gõ nếu xảy ra lỗi. | **Critical** | Kết nối API `POST /api/public/leads` có kiểm tra dữ liệu 2 chiều (client + server), trạng thái đang gửi (`loading`), chống spam (honeypot + rate limit), chỉ báo thành công kèm mã hồ sơ khi SQLite đã lưu. |
| **3. Cost Estimator Engine** (`#khai-toan`, dòng `541–696`, JS `1175–1247`) | Đơn giá (`250.000đ`, `4.200.000đ`...) và hệ số nhân (`1.0`, `1.22`...) bị hardcode trong biến JS `ledger`; nút chuyển tiếp chỉ ghép chuỗi vào `<textarea>`. | Nhân sự KGX không thể cập nhật bảng giá khi vật tư biến động; Sales không nhận được dữ liệu cấu hình tách trường hay phiên bản giá (Price Version) để báo giá chuẩn. | **Critical** | Đưa toàn bộ công thức, đơn giá cơ sở, hệ số loại hình, cấp vật liệu vào bảng `estimator_price_versions` quản lý qua `/admin` có Audit Log; lưu snapshot JSON + `price_version_id` vào hồ sơ Lead. |
| **4. Kiến trúc CMS / Admin & Bảo mật** (Toàn bộ file đơn tĩnh) | Không có trang quản trị `/admin`, không có backend, không có database, render HTML bằng `innerHTML` không escape. | Không thể vận hành thực tế (thêm dự án Draft/Publish, quản lý CRM Lead, phân quyền nhân sự); nguy cơ XSS nếu nối dữ liệu động vào `innerHTML` (dòng `1049`). | **Critical** | Xây dựng hệ thống `/admin` độc lập kết nối backend TypeScript + SQLite, xác thực Session Cookie `HttpOnly` + `scrypt`, CSRF token, RBAC 4 cấp độ và hàm escape đầu ra chống XSS. |
| **5. Header & Mobile CTA** (`<header>`, dòng `131–202`) | Menu chỉ có 5 mục neo, thiếu *Trang chủ* và *Về KGX*; nút CTA `Hẹn gặp Kiến trúc sư` (dòng `185`) dùng `hidden sm:inline-block`. | Trên điện thoại (`<640px`), nút hành động quan trọng nhất biến mất khỏi thanh điều hướng cố định; không có trạng thái active mục đang xem. | **High** | Chuẩn hóa 7 mục điều hướng + nút `Đặt lịch tư vấn` hiển thị tinh gọn cả trên mobile/desktop; thêm scrollspy `aria-current`, hỗ trợ đóng menu bằng phím `Escape`. |
| **6. Hero Section & CTA** (`<section>`, dòng `207–290`, JS `915–953`) | Đặt bảng số liệu `450+ Nhà` chưa kiểm chứng ngay cột đầu; CTA phụ dẫn xuống `#khai-toan`; ảnh HTML (`w=1000`) lệch URL với slide 0 trong JS (`w=1600`). | Phân tán sự tập trung ở vùng Above-the-Fold; thiếu nút chuyển đổi trực tiếp `Nhận tư vấn`; tải thừa dung lượng ảnh khi bấm lại nút `01`. | **High** | Cô đọng thông điệp định vị (KGX là ai, giải pháp khép kín Thiết kế – Xưởng 2.500m² – Thi công), đặt rõ Primary CTA `Xem dự án` & Secondary CTA `Nhận tư vấn`; đồng bộ nguồn ảnh từ CMS. |
| **7. Portfolio Filters & Project Cards** (`#cong-trinh`, dòng `295–320`, JS `956–1072`) | Bộ lọc gộp chung *Penthouse & Căn hộ*, thiếu *Công trình thương mại*; thẻ `<article onclick="...">` không thể focus bằng bàn phím, thiếu Năm & Trạng thái. | Khách hàng phân khúc Penthouse hoặc Thương mại khó lọc đúng nhu cầu; người dùng bàn phím/screen reader không thể mở xem dự án. | **High** | Mở rộng đủ 6 bộ lọc (*Tất cả, Biệt thự, Nhà phố, Căn hộ, Penthouse, Công trình thương mại*); hiển thị đầy đủ Địa điểm, Diện tích, Loại hình, Năm, Trạng thái và nút/link chuẩn ngữ nghĩa. |
| **8. Project Detail Experience** (`#workModal`, dòng `863–908`, JS `1085–1107`) | Chỉ là popup nhỏ có 1 ảnh duy nhất + 3 dòng thông số; dùng class sai `backdrop-blur-xs`; không bẫy focus hay đóng bằng phím `Escape`. | Chưa đủ chiều sâu thuyết phục chủ đầu tư công trình tiền tỷ (thiếu bộ ảnh thực tế, ý tưởng thiết kế, mặt bằng, tiến độ thi công, dự án liên quan). | **High** | Thiết kế chế độ xem chi tiết công trình toàn diện (Overview, Gallery đa góc, Design Concept, Vật liệu, Mặt bằng kỹ thuật, Before/After, Tiến độ thi công, Dự án liên quan & CTA). |
| **9. Services Architecture** (`#nang-luc`, dòng `325–453`, JS `1117–1138`) | Chỉ có 4 hàng accordion viết bằng `<div onclick>`; thiếu mảng *Thi công xây dựng* tách biệt, *Xưởng sản xuất* riêng và *Cải tạo công trình*; ẩn ảnh trên mobile (`hidden lg:block`). | Khách hàng không nắm hết 6 nhóm dịch vụ cốt lõi và sản phẩm bàn giao cụ thể; người dùng di động chỉ thấy chữ khô khan khi bấm mở. | **High** | Tái cấu trúc thành 6 dịch vụ chuẩn, điều khiển bằng `<button aria-expanded>`, hiển thị hình ảnh trực quan trên cả mobile và mở được trang/khung chi tiết từng dịch vụ (Quy trình, Bàn giao, Dự án liên quan). |
| **10. Cấu trúc trường Form Tư vấn** (`#studioForm`, dòng `750–794`) | Thiếu trường `Email`, gộp chung loại công trình và nhu cầu vào 1 `<select>`, các thẻ `<label>` không liên kết `for` với `input`. | Bỏ lỡ kênh gửi hồ sơ năng lực/báo giá PDF qua Email; giảm khả năng tiếp cận khi bấm vào nhãn không focus vào ô nhập. | **High** | Thiết kế đầy đủ 7 trường chuẩn (*Họ tên*, *Số điện thoại*, *Email không bắt buộc*, *Khu vực*, *Loại công trình*, *Nhu cầu*, *Ghi chú*), liên kết `label[for]`, báo lỗi inline tức thì. |
| **11. Tương phản màu sắc (Color Contrast)** (`tailwind.config` & CSS, dòng `24`, `754`, `853`) | Màu `#6B675E` trên `#EAE5DA` (4.21:1), placeholder `muted/50` (~2.05:1), footer `#7D7970` trên `#171715` (4.18:1). | Vi phạm tiêu chuẩn WCAG 2.2 AA (yêu cầu ≥ 4.5:1 cho văn bản thường), khó đọc dưới ánh sáng mạnh hoặc màn hình độ sáng thấp. | **High** | Tinh chỉnh token màu chữ phụ sang `#565249` (đạt **5.74:1** trên `#EAE5DA` và **6.42:1** trên `#F4F1EA`) và chữ phụ nền tối sang `#A8A398` (đạt **7.15:1** trên `#171715`) mà vẫn giữ nguyên sắc độ ấm KGX. |
| **12. Hiệu năng tải & Tailwind CDN** (`<head>`, dòng `8–40`) | Nhúng trực tiếp `https://cdn.tailwindcss.com` biên dịch CSS bằng JavaScript ngay lúc mở trang. | Chậm First Contentful Paint (FCP), gây giật giao diện (FOUC), cảnh báo lỗi trên môi trường production và phụ thuộc mạng bên thứ ba. | **High** | Chuyển sang hệ thống CSS Design System biên dịch sẵn (`shared/design-tokens.css`, `public/styles.css`, `admin/admin.css`), dung lượng nhẹ (<35KB), tải tức thì. |
| **13. Khả năng điều hướng bàn phím (Focus States)** (Toàn trang, dòng `96`, `135`, `754`) | Xóa `outline` mặc định trên logo, thanh trượt diện tích và các ô input mà không định nghĩa kiểu focus mới. | Người dùng sử dụng bàn phím (`Tab`) hoàn toàn mất dấu vị trí con trỏ trên trang (lỗi WCAG 2.4.7 Focus Visible). | **Medium** | Áp dụng quy chuẩn `:focus-visible { outline: 2px solid #236130; outline-offset: 3px; }` nhất quán trên toàn bộ nút bấm, liên kết, tab và trường biểu mẫu. |
| **14. Cỡ chữ Micro-Typography** (Toàn trang, dòng `231`, `307`, `566`, `897`) | Nhiều nhãn thông số dùng `10px`–`11px` kết hợp `letter-spacing` rộng. | Khó đọc trên điện thoại màn hình nhỏ và người dùng trung niên. | **Medium** | Nâng sàn cỡ chữ metadata tối thiểu lên `12px` (`0.75rem`), body text chuẩn `15px–16px` (`font-weight: 400` thay vì `300` quá mảnh), áp dụng `font-variant-numeric: tabular-nums` cho mọi con số. |
| **15. Chi tiết đầu vào & đầu ra Cost Estimator** (`#khai-toan`, dòng `559–692`) | Thiếu tách biệt giữa *Phong cách thiết kế* và *Chất lượng vật liệu*; chỉ hiện 1 con số tổng duy nhất, thiếu khoảng ngân sách và bóc tách hạng mục. | Thực tế thi công luôn có biên độ dao động theo mặt bằng; việc chỉ hiện 1 số tròn dễ gây hiểu lầm là báo giá cố định. | **Medium** | Bổ sung đủ 5 tham số (*Loại công trình, Diện tích, Phong cách thiết kế, Chất lượng vật liệu, Phạm vi thi công*); hiển thị *Chi phí dự kiến*, *Khoảng ngân sách (±8%)*, *Tỷ trọng hạng mục chính* và *Các yếu tố ảnh hưởng giá*. |
| **16. Cấu trúc SEO & Dữ liệu có cấu trúc** (`<head>`, dòng `3–7`) | Chỉ có thẻ `<title>`, thiếu `meta description`, `canonical`, `og:*`, `Schema.org`, thẻ `alt` trong modal để rỗng (`alt=""`, dòng `873`). | Giảm khả năng xếp hạng từ khóa kiến trúc/nội thất tại TP.HCM, Vũng Tàu, Đà Nẵng; chia sẻ link qua Zalo/Facebook không có ảnh đại diện chuẩn. | **Medium** | Bổ sung trọn bộ thẻ SEO động quản trị từ CMS, dữ liệu có cấu trúc `JSON-LD` (`ArchitecturalService`), sitemap ngữ nghĩa (`<main>`, `<nav>`, `<article>`) và bắt buộc `alt` cho mọi ảnh từ Media Library. |
| **17. Thiếu phần Giới thiệu "Về KGX" độc lập** (Toàn trang) | Thông tin về lịch sử từ 2011, đội ngũ KTS và năng lực xưởng bị rải rác vài câu ngắn ở Hero và Dịch vụ. | Khách hàng mới chưa thấy rõ câu chuyện thương hiệu, quy mô nhân sự, quy trình kiểm soát chất lượng và cam kết bảo hành. | **Medium** | Bổ sung phân khu **Về KGX** rõ ràng (Triết lý thiết kế bền vững, Năng lực xưởng mộc 2.500m², Quy trình 6 bước minh bạch, Hệ thống 3 văn phòng). |
| **18. Chuyển động & Reduced Motion** (`<style>`, dòng `2`, `67`, `116`) | Cuộn mượt `scroll-smooth` và hiệu ứng zoom ảnh `1.1s` chạy cứng cho mọi người dùng. | Có thể gây khó chịu cho người dùng nhạy cảm tiền đình hoặc thiết bị cấu hình yếu. | **Low** | Bổ sung `@media (prefers-reduced-motion: reduce)` tự động tắt animation dài và chuyển sang hiển thị tức thời. |
| **19. Phản hồi tương tác bộ lọc Portfolio** (`#worksGrid`, dòng `1045–1083`) | Khi lọc danh mục, danh sách thay thế đột ngột không có thông báo số lượng kết quả cho trình đọc màn hình (`aria-live`) và không có Empty State dự phòng. | Nếu Admin tạm ẩn hết công trình thuộc 1 nhóm mới (ví dụ *Thương mại*), khung lưới sẽ trống trơn không lời giải thích. | **Low** | Bổ sung vùng `aria-live="polite"`, trạng thái `Empty State` lịch thiệp kèm nút xem danh mục khác hoặc liên hệ nhận hồ sơ riêng tư. |
| **20. Đồng bộ chiều rộng ảnh Before/After khi tải chậm** (`setupComparator`, dòng `1148–1152`) | Hàm `syncWidth()` chỉ chạy 1 lần lúc `DOMContentLoaded` và khi `window.resize`. | Nếu font/layout giãn nở sau khi tải xong hoặc mở trong tab ẩn (như trang chi tiết dự án), chiều rộng ảnh trái có thể lệch tỷ lệ so với khung chứa. | **Low** | Sử dụng `ResizeObserver` theo dõi trực tiếp kích thước `#compareBox` để khóa tỷ lệ ảnh trước/sau chính xác tuyệt đối trên mọi khung nhìn. |
| **21. Thiếu cơ chế xem trước (Draft Preview)** (Quy trình biên tập) | Chưa có luồng xem thử công trình nháp trên giao diện thật trước khi xuất bản. | Biên tập viên dễ đăng nhầm bài viết/dự án chưa hoàn thiện hình ảnh hoặc sai chính tả lên trang công khai. | **Medium** | Hỗ trợ trạng thái `DRAFT` -> `Preview` (chỉ Admin có phiên đăng nhập hợp lệ mới xem được bản xem trước với nhãn cảnh báo rõ ràng) -> `PUBLISHED` -> `ARCHIVED`. |
| **22. Liên kết ngoại & Thông tin liên hệ** (Dòng `742` & `849`) | Số hotline `href="tel:0909123456"` (dòng `742`) khác với số hiển thị bên ngoài `0909 888 234`! | Khách bấm gọi trên điện thoại sẽ gọi nhầm sang số điện thoại giả `0909123456` thay vì số hiển thị! | **High** | Đồng bộ dữ liệu liên hệ duy nhất từ cấu hình CMS (`pages` / `office_settings`), tự động sinh chuỗi `tel:` khớp 100% với số hiển thị. |

---

## 4. Đánh giá Nợ kỹ thuật (Technical Debt) & Chức năng Demo hiện tại

1. **Chức năng đang chỉ là Demo tĩnh:**
   - Mảng `heroSlides` (3 phần tử cố định trong JS).
   - Mảng `works` (6 công trình cố định trong JS, không có slug URL riêng).
   - Công cụ `recalcLedger()` (công thức tính nhẩm tại trình duyệt, không lưu lịch sử phiên bản giá).
   - Biểu mẫu `#studioForm` (chỉ ẩn/hiện thẻ `<div>` giả lập thành công).
   - Đối chiếu hiện trường `#compareBox` (dùng 1 ảnh duy nhất áp filter xám).
2. **Định hướng khắc phục triệt để trong bản Redesign & Production:**
   - **Giữ nguyên 100%** file gốc [kgx_interior_architecture_editorial_studio_redesign.html](file:///D:/VibeCode/KGX/kgx_interior_architecture_editorial_studio_redesign.html) để đối chiếu.
   - Phát triển bản **Mockup Redesign Tương tác v2** tại [kgx_redesign_mockup.html](file:///D:/VibeCode/KGX/mockup-redesign/kgx_redesign_mockup.html) (và bản đóng gói độc lập `.standalone.html`) phục vụ duyệt thiết kế nhanh.
   - Phát triển hệ thống **Full-Stack Production App** tại thư mục `kgx-app/` sử dụng **Node.js 24 TypeScript + Cơ sở dữ liệu quan hệ SQLite (`node:sqlite`)**, tách biệt hoàn toàn **Public Website (`/`)** và **Admin Dashboard (`/admin`)**, xác thực phiên máy chủ `HttpOnly`, phân quyền RBAC 4 vai trò và kiểm thử tự động đầu-cuối.

# Page Override — Public Monograph & Full-Page Detail Views (`/`, `/du-an/:slug`)

Kế thừa toàn bộ `design-system/MASTER.md` và áp dụng các quy tắc bố cục chuyên biệt cho giao diện khách hàng:

1. **Lưới Bất đối xứng Tạp chí Kiến trúc (`5 : 7` & `7 : 5` Staggered Grid):**
   - Hero chia tỷ lệ `5 cột tuyên ngôn : 7 cột ảnh kiến trúc tràn khung` ngăn cách bởi đường kẻ dọc `1px solid var(--kgx-line)`.
   - Danh mục Dự án hiển thị theo nhịp điệu triển lãm (`span-7` và `span-5` đan xen), tuyệt đối không xếp thành lưới thẻ hộp đều tăm tắp kiểu template thương mại điện tử.
2. **Trang Chi tiết Dự án Toàn trang (Full-Page Monograph View):**
   - Khi mở một công trình, chuyển sang chế độ **Trang Hồ sơ Chuyên khảo Toàn màn hình** (giữ nguyên Header và Footer thương hiệu, có thanh định vị `TRANG CHỦ / HỒ SƠ CÔNG TRÌNH / #KGX-01` và nút `← Quay lại danh mục`), thay thế hoàn toàn kiểu hộp thoại popup nổi rời rạc.
3. **Sổ cái Triết lý & Tiếng nói Gia chủ (Ledger Layout):**
   - Phần Về KGX và Đánh giá của Gia chủ trình bày dạng **Bảng Sổ cái Đường kẻ liền mạch (`1px` shared hairlines)** kết hợp dấu ngoặc kép cỡ lớn (vẫn dùng font `Be Vietnam Pro`), không dùng khung thẻ rời hay viền trái kiểu ghi chú.

# Page Override — Admin Atelier Login & CMS (`/admin`)

Kế thừa toàn bộ `design-system/MASTER.md` để xóa bỏ hoàn toàn khoảng cách thẩm mỹ giữa trang khách hàng và trang quản trị:

1. **Cổng Đăng nhập Quản trị (`5 : 7` Split Atelier Gate):**
   - Cột trái nền Gỗ Than Đậm (`#141815`) hiển thị biểu trưng KGX nguyên bản, triết lý vận hành xưởng 2.500m² bằng font `Cormorant Garamond` và tọa độ 3 văn phòng.
   - Cột phải nền Giấy Mỹ thuật (`#F4F1EA`) chứa biểu mẫu đăng nhập góc vuông `0px`, nút ẩn/hiện mật khẩu bằng SVG và bảng chọn nhanh 4 vai trò RBAC dạng danh mục hồ sơ.
2. **Không gian Làm việc Quản trị (`Admin Atelier Shell`):**
   - Sidebar cố định `264px` nền `#141815` với logo vector KGX và bộ 10 icon SVG nét mảnh `1.25px`. Mục đang chọn đánh dấu bằng thanh dọc `2px` màu `--kgx-green` và nền trầm tinh tế (không bo tròn pill).
   - Tiêu đề từng phân hệ sử dụng font `Cormorant Garamond` cỡ `28px` kèm chỉ mục `JetBrains Mono` (`PHÂN HỆ 01 / SỔ CÁI VẬN HÀNH`), đồng điệu 100% với trang Public.
   - Thẻ KPI xếp thành **Dải Sổ cái Kiến trúc liền mạch** (`border-collapse` / `1px` hairline grid trên nền Vellum `#FAF8F3`), số liệu dùng `Cormorant Garamond` / `JetBrains Mono` `tabular-nums`.
   - Biểu đồ thống kê dùng bảng màu khoáng vật trầm (`--mineral-*`), thanh ngang góc vuông `0px` sắc sảo, nhãn trạng thái hiển thị hoàn toàn bằng tiếng Việt chuẩn mực.

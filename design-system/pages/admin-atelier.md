# Page Override — Admin Atelier Login & CMS (`/admin`)

> **Đồng bộ theo [DESIGN.md](../../DESIGN.md), [SDD.md v1.3](../../docs/SDD.md) và [ADR 2026-11-16](../../docs/decisions/2026-11-16-lead-deletion-cli-and-zero-budget.md) (`DISC-01`, `DISC-02`, `DISC-04`):** Bản gốc trước khi gỡ bỏ các yếu tố ngoài MVP (ba font cũ, tiền tố số, form mật khẩu nội bộ, chọn vai trò RBAC, biểu đồ KPI sales) được bảo toàn tại `docs/history/design-system-admin-atelier-2026-11-16-pre-DISC.md`.

Kế thừa toàn bộ `DESIGN.md` và `design-system/MASTER.md` để giữ đồng nhất ngôn ngữ bản vẽ kiến trúc giữa trang khách hàng và trang quản trị của **Solo Admin**:

1. **Cổng Đăng nhập Quản trị (`5 : 7` Split Atelier Login Gate — `/admin` khi chưa xác thực):**
   - Cột trái nền Gỗ Than Đậm (`--kgx-charcoal: #141815`) hiển thị biểu trưng KGX nguyên bản, triết lý vận hành xưởng `2.500m²` và tọa độ 3 văn phòng bằng duy nhất font `'Be Vietnam Pro'` (`var(--font-sans)`).
   - Cột phải nền Giấy Mỹ thuật (`--kgx-paper: #F4F1EA`) góc vuông `0px` (`--radius-admin: 0px`) hiển thị nút đăng nhập chủ động qua **Cloudflare Access + IdP MFA** (`TD-02`, `SDD §C.1`); tuyệt đối không có ô nhập mật khẩu nội bộ và không có bảng chọn vai trò RBAC.
2. **Không gian Làm việc Quản trị (`Admin Atelier Shell` — `/admin` khi đã xác thực):**
   - Sidebar cố định `264px` nền `#141815` với logo vector KGX và icon SVG nét mảnh `1.25px`; mục điều hướng chỉ dùng chữ thuần `'Be Vietnam Pro'` (cấm đánh số thứ tự `01`, `02`), đánh dấu active bằng thanh dọc `2px` màu `--kgx-green` (`#236130`) không bo góc.
   - Tiêu đề từng màn hình quản trị (Công trình, Trang chủ, Thư viện Media, CSV Import, Khái toán, Inbox Liên hệ) dùng `'Be Vietnam Pro'` theo thang chữ `DESIGN.md` §2, không kèm tiền tố số.
   - Bảng dữ liệu và ô tóm tắt trạng thái vận hành (bài nháp/xuất bản, liên hệ `NEW`/`PROCESSED`, trạng thái job email/media/import) đặt trên nền Vellum (`#FAF8F3`) với đường kẻ mảnh `1px solid var(--kgx-line)`, căn cột số bằng `font-variant-numeric: tabular-nums`, dùng bảng màu trạng thái khoáng vật (`--mineral-*` trong `DESIGN.md`); không xây biểu đồ KPI/sales funnel ngoài MVP.

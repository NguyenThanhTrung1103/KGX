---
trigger: always_on
description: Bắt buộc tuân thủ Design System KGX trong DESIGN.md cho mọi tác vụ giao diện
---

# Quy tắc Design System KGX (Google Antigravity)

Trước khi thiết kế, chỉnh sửa hoặc tạo mới bất kỳ thành phần giao diện (HTML, CSS, JS, TS, SVG, Email/Admin UI) nào trong dự án này, bạn **BẮT BUỘC** phải đọc và tuân thủ tuyệt đối file gốc [DESIGN.md](file:///D:/VibeCode/KGX/DESIGN.md) và bộ token [design-tokens.css](file:///D:/VibeCode/KGX/kgx-app/shared/design-tokens.css).

## Các nguyên tắc bất di bất dịch

1. **Single Font Family:** Chỉ sử dụng duy nhất font `'Be Vietnam Pro'` (`var(--font-sans)`) cho toàn bộ Navbar, Headings, Body, Buttons, Cards, Captions và Admin UI. **CẤM** sử dụng `font-mono`, `JetBrains Mono`, `monospace` hoặc `Cormorant Garamond`.
2. **Không đánh số thứ tự:** **CẤM** thêm tiền tố số (`01`, `02`, `01 /`, `01.`, `I.`, `II.`) vào mục Navbar, Mobile Drawer, Footer Links, Section Headers, Estimator Steps hoặc Admin Sidebar/KPI.
3. **Đồng bộ Layout 100%:** Header luôn cao cố định `82px` (`--header-height`), Navbar Link `12.5px` uppercase với gạch chân active `#236130`, container `max-width: 1420px`, và padding section `96px` (desktop) / `64px` (mobile `<= 768px`) giống nhau trên mọi trang.
4. **Strict Token Compliance:** Chỉ sử dụng màu sắc, kích thước chữ, khoảng cách và góc vuông `0px` (`--radius-editorial: 0px`) đã định nghĩa trong `DESIGN.md`. Không tự ý thêm màu, bo góc hoặc `box-shadow` ngoài quy chuẩn.
5. **Kiểm chứng sau chỉnh sửa:** Sau mọi thay đổi giao diện trong `kgx-app` hoặc trong thư mục UI production được Implementation Plan đã duyệt xác định, phải chạy bộ test tương ứng (`cd kgx-app && npm test` cho prototype; lệnh verify của app production theo plan đã duyệt) và rà soát không để sót `font-mono` / `font-serif` / tiền tố số trong mọi thư mục UI. Nguồn token: `design-system/tokens.json`.

# D1 QUOTA ANALYSIS (`BS-02`) — CLOUDFLARE D1 FREE TIER (100,000 ROWS WRITTEN/DAY)

> **Cập nhật chuẩn quota (30/10/2026):** Cloudflare D1 Free tier cho phép **`100,000` rows written/ngày** (thay cho mốc cũ `50,000` trừ khi tài khoản có giới hạn riêng).

## 1. Phép Đo Thực Tế Trên Miniflare D1 (`BS02_D1_METRICS`)
Đo trực tiếp từ `packages/web/test/security-bs01-bs07.test.ts`:
- **`GET /` (Public SSR, cold IP):**
  - `rows_read`: `4` (queries `homepage_sections` + `projects`/`project_media`)
  - `rate_limit_windows` writes: **2 rows** (`pub_10s` + `pub_1m` upsert; lưu ý `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` trả về counter qua `.first()` nên `meta.rows_written` của wrapper Miniflare báo `0` dù thực tế đã ghi `2` dòng vào bảng `rate_limit_windows` — xác nhận qua `SELECT COUNT(*) FROM rate_limit_windows` tăng từ `0` → `2`, tổng `4` sau `POST /leads`).
  - Index write amplification: `rate_limit_windows` có `PRIMARY KEY(bucket_key, window_start)` (1 B-tree write/row).
- **`GET /api/v1/public/projects`:** `2` upsert writes vào `rate_limit_windows` (`pub_10s` + `pub_1m`).
- **`POST /api/v1/public/leads`:** `rows_read = 3`, `rows_written = 13` (atomic batch: `leads` + `background_jobs` + `transaction_assertions` + index writes) + `2` upsert writes `rate_limit_windows` (`lead_10m` + `lead_1d`).
- **Tác động `T3` Retention Cleanup (`BS-03`):** `DELETE ... LIMIT 500` giới hạn tối đa `500` rows written/bảng/lần chạy mỗi ngày (<= `1,000` rows/ngày cho cả `rate_limit_windows` + `sessions`).

## 2. So Sánh Phương Án (Theo `100,000 rows written/day`)

| Phương án | Capacity Public `GET` / ngày | Ưu điểm | Nhược điểm / Rủi ro | Khuyến nghị |
| --- | --- | --- | --- | --- |
| **A. Giữ D1 rate limiter cho mọi request** | ~`49,500` uncached `GET` (2 writes/req) | Bảo vệ đồng nhất ngay cả khi chưa có Edge WAF | Có thể chạm trần `100k/ngày` nếu bot phân tán IP dưới ngưỡng `10/10s` | **Giữ tạm thời trước khi WAF `M1` được kiểm chứng** |
| **B. Chuyển `R1_PUBLIC_READ` sang Cloudflare Edge WAF (`CR-01` `M1`)** | Không tốn D1 write cho `GET` public | Giảm ~95% D1 writes; đúng kiến trúc `CR-01` (`R2_LEAD_WRITE` giữ D1 exact) | Phụ thuộc WAF `M1` hoạt động đúng trên Cloudflare Staging | **Ưu tiên triển khai ở `DEL-00` Staging Spike** |
| **C. Cache public SSR có kiểm soát (`Cache-Control: public, s-maxage=...`)** | Gần như không giới hạn với Edge HIT | Giảm cả Worker CPU `<= 10ms` lẫn D1 reads/writes | Cần purge cache khi Admin publish/unpublish project hoặc sửa homepage | Cân nhắc kết hợp với Phương án B sau `DEL-00` |

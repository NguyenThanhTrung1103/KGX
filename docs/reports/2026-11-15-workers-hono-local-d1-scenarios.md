# B-workers-local sandbox scenario report

Run: 2026-11-15T02-29-29-082Z

Result: **MEASURED_SLICE_PASS**, implemented local slice only.

Adversarial cases pass: 26; fail: 0.

Detailed checks:
- UT01 PASS: Visitor truy cập quản trị
- UT02 PASS: Cùng người, hai nhu cầu
- UT03 NOT_IMPLEMENTED: Bot phân tán và rate limit
- UT04 NOT_IMPLEMENTED: Phiên Admin bị thu hồi
- IE01 PASS: JSON hợp lệ sai kiểu
- IE02 PASS: Unicode code-point boundary
- IE03 PASS: UTF-8 byte boundary
- IE04 PASS: UUID giả vượt regex
- TM01 PASS: Retry storm cùng payload
- TM02 PASS: Hai payload tranh một key
- TM03 PASS: Import race cùng mã
- TM04 PASS: Fencing token từng hợp lệ
- SC01 PASS: CSV501 records
- SC02 PASS: CSV không có data row
- SC03 PASS: Burst100 đọc đồng thời
- SC04 NOT_IMPLEMENTED: Pagination và filter boundary
- ST01 PASS: Crash state: RUNNING hết lease
- ST02 PASS: Retry budget đã cạn
- ST03 PASS: Job đã hoàn tất không replay
- ST04 NOT_IMPLEMENTED: Restart giữa import row commit
- EN01 PASS: CSV UTF-8 BOM
- EN02 PASS: Invalid UTF-8 JSON
- EN03 NOT_TESTED: Resource cap và peak process tree
- EN04 NOT_TESTED: Browser yếu/no-JS/cold start
- EC01 PASS: DB lỗi sau tạo lead/job
- EC02 ENVIRONMENT_BLOCKED: SQLite writer lock quá timeout
- EC03 NOT_IMPLEMENTED: Ảnh hỏng không poison service
- EC04 NOT_IMPLEMENTED: Provider accept rồi timeout
- AU01 PASS: Safe method không được mutation
- AU02 PASS: Thiếu Origin trên lab write
- AU03 PASS: Origin lookalike
- AU04 NOT_IMPLEMENTED: Media nháp/private nguồn
- DI01 PASS: Canonical fingerprint cross-language
- DI02 PASS: Snapshot immutable
- DI03 NOT_TESTED: Restore cùng count nhưng sai nội dung
- DI04 NOT_IMPLEMENTED: Race gỡ public và Media refs
- IN01 NOT_IMPLEMENTED: Response đúng OpenAPI
- IN02 NOT_IMPLEMENTED: CSV23 cột chuẩn
- IN03 NOT_IMPLEMENTED: Remote image redirect SSRF
- IN04 NOT_TESTED: Module-change drill
- DP01 NOT_TESTED: PII canary trong response/logs
- DP02 PASS: Error không lộ SQL/stack/credential
- DP03 NOT_TESTED: Retention/delete và backup
- DP04 NOT_IMPLEMENTED: Estimate proof và logs
- BL01 NOT_IMPLEMENTED: Estimator OFF mặc định
- BL02 NOT_IMPLEMENTED: Save-approve-enable conflict
- BL03 NOT_IMPLEMENTED: Proof còn hạn khi đổi giá
- BL04 PASS: Import không tự xuất bản

Open gaps: production auth/CSRF, rate limit, complete 23-column CSV, SSRF, image magic bytes/EXIF, deployed D1/Workers Free quota, ASVS L2 are not tested by this local slice.

Raw evidence: [complete results](../../sandbox-lab/sandbox-lab/results/2026-11-15T02-29-29-082Z/results.json), [run report](../../sandbox-lab/sandbox-lab/results/2026-11-15T02-29-29-082Z/REPORT.md), [architecture](../SANDBOX_ARCHITECTURE.md).

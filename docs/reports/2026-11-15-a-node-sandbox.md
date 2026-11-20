# KGX Sandbox — Node.js + Hono + SQLite WAL
Run: 2026-11-15T03-43-27-007Z

**Kết luận: MEASURED_SLICE_PASS trên measured slice local. Không phải production pass, Cloudflare deployed benchmark hay tuyên bố ASVS L2.**

| Hạng mục | Kết quả |
|---|---|
| Read p95 median (3 lượt, ms) | 2.44 |
| Throughput median (req/s) | 7883.48 |
| CSV fixture import (ms) | 533.40 |
| Image adapter | PASS |
| Backup fixture | PASS |
| Security slice | 12/12 PASS |
| Adversarial | 29 PASS, 14 NOT_IMPLEMENTED, 5 NOT_TESTED, 0 FAIL |

## Edge coverage mới
CSV fixture parser xử lý quoted comma/newline, doubled quotes, UTF-8 BOM, empty/header-only file, malformed quote, giới hạn 500 records và không tạo rows nếu request bị reject. Parser dùng chung Hono core cho Node/Bun/Worker; Go dùng `encoding/csv`.

## Giới hạn stack
Đo local Windows với SQLite và ảnh tổng hợp; không đại diện Linux container/deployment hay media production.

## Edge cases còn mở
Auth/session/CSRF production, HMAC EstimateProof, full CSV template 23 cột, magic-byte/EXIF/SSRF/DNS rebinding, rate limiting phân tán, backup restore DB+Media, D1/Workers thật, Free quotas và đầy đủ ASVS L1/L2 chưa được kiểm nghiệm trong slice này.

## Raw evidence
[`results.json`](../2026-11-15T03-43-27-007Z/results.json) · [`manifest.json`](../2026-11-15T03-43-27-007Z/manifest.json) · [full run report](../2026-11-15T03-43-27-007Z/REPORT.md)

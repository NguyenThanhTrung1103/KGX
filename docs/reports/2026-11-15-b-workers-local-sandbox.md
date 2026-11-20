# KGX Sandbox — Cloudflare Workers + Hono + local D1 (Miniflare)
Run: 2026-11-15T03-43-27-007Z

**Kết luận: MEASURED_SLICE_PASS trên measured slice local. Không phải production pass, Cloudflare deployed benchmark hay tuyên bố ASVS L2.**

| Hạng mục | Kết quả |
|---|---|
| Read p95 median (3 lượt, ms) | 28.88 |
| Throughput median (req/s) | 404.98 |
| CSV fixture import (ms) | 2301.93 |
| Image adapter | NOT_TESTED |
| Backup fixture | NOT_TESTED |
| Security slice | 12/12 PASS |
| Adversarial | 26 PASS, 15 NOT_IMPLEMENTED, 6 NOT_TESTED, 0 FAIL |

## Edge coverage mới
CSV fixture parser xử lý quoted comma/newline, doubled quotes, UTF-8 BOM, empty/header-only file, malformed quote, giới hạn 500 records và không tạo rows nếu request bị reject. Parser dùng chung Hono core cho Node/Bun/Worker; Go dùng `encoding/csv`.

## Giới hạn stack
Miniflare/D1 local không đo edge p95, production quotas, Free plan hay provider media. Resize image và DB+Media restore là NOT_TESTED.

## Edge cases còn mở
Auth/session/CSRF production, HMAC EstimateProof, full CSV template 23 cột, magic-byte/EXIF/SSRF/DNS rebinding, rate limiting phân tán, backup restore DB+Media, D1/Workers thật, Free quotas và đầy đủ ASVS L1/L2 chưa được kiểm nghiệm trong slice này.

## Raw evidence
[`results.json`](../2026-11-15T03-43-27-007Z/results.json) · [`manifest.json`](../2026-11-15T03-43-27-007Z/manifest.json) · [full run report](../2026-11-15T03-43-27-007Z/REPORT.md)

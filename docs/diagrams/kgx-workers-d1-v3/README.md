# KGX Workers/Hono + D1 Architecture Atlas v3 (Descriptive Slice — Non-Normative)

> **Lưu ý chuẩn tắc ([ADR 2026-11-16](../../decisions/2026-11-16-lead-deletion-cli-and-zero-budget.md)):** Atlas v3 là bản đồ trực quan mô tả kiến trúc slice khảo sát cục bộ (`sandbox-lab/`), **không phải nguồn chuẩn tắc (normative)** để suy ra yêu cầu nghiệp vụ, hợp đồng API/SQL hay chính sách bảo mật. Mọi quy tắc chuẩn tắc phải lấy từ [SDD.md v1.3](../../SDD.md), [DDD.md v1.1](../../DDD.md), [TDD.md v2.3 FINAL](../../TDD.md), `docs/contracts/` và các ADR đã duyệt (`Production NO-GO`).

Atlas kiến trúc tương tác minh họa slice readiness cục bộ (`sandbox-lab/`), đóng lỗ hổng trust-boundary `sendBudgetPlan`, chỉnh thông số scheduler `externalUnits <= 1` khớp `P08` và giữ nguyên ranh giới cổng cloud W3/W4 (`Production NO-GO`).

- **Xem trực tiếp:** [index.html](index.html)
- **Tài liệu kiến trúc đối ứng:** [docs/KGX-ARCHITECTURE.md](../../KGX-ARCHITECTURE.md)
- **Bản snapshot lịch sử được bảo toàn nguyên vẹn:** [Architecture Atlas v2](../kgx-workers-d1-v2/index.html)

## Danh mục 10 sơ đồ trong Atlas v3

| # | Tên sơ đồ | Archetype | Phạm vi kỹ thuật chính |
|---|---|---|---|
| 01 | [01-system-topology](01-system-topology.html) | `architecture` | Modular monolith pure Web-API, HTTP/edge/auth/domain/orchestrator & R2/W3–W4 gates |
| 02 | [02-admin-auth-session-csrf](02-admin-auth-session-csrf.html) | `sequence` | Access RS256 JWKS, `allowedSubjects` (`403 ACCESS_FORBIDDEN`), pre-CSRF, D1 session & logout |
| 03 | [03-public-edge-rate-limit-lead-admission](03-public-edge-rate-limit-lead-admission.html) | `sequence` | P12 `CF-Connecting-IP` IPv6 `/64` HMAC limiter, replay exemption & email quota admission |
| 04 | [04-streaming-media-r2-images-pipeline](04-streaming-media-r2-images-pipeline.html) | `workflow` | Streaming multipart cancel, static image guard (`413`/`415`), `PUT_UNKNOWN` -> 4 WebP resume & gateway `no-store` |
| 05 | [05-csv-v1-url-import-work-pins](05-csv-v1-url-import-work-pins.html) | `workflow` | CSV v1 23 cột, `IMPORT` `asset_work_pins` chống GC xóa nhầm & SSRF hop/DNS guard |
| 06 | [06-bounded-scheduler-orchestrator](06-bounded-scheduler-orchestrator.html) | `workflow` | Reclaim expired `RUNNING` only, SLA <=7d, `CONTACT_EMAIL` với `requireAdmissionProof: true`, `PROCESS_IMAGE`, GC |
| 07 | [07-deletion-ledger-anchor-restore-barrier](07-deletion-ledger-anchor-restore-barrier.html) | `dataflow` | Canonical 4-key `<=1024B` ledger, external Trust Anchor anti-rollback, 14d/30d gates & restore replay |
| 08 | [08-d1-sqlite-schema-migrations-m001-m003](08-d1-sqlite-schema-migrations-m001-m003.html) | `architecture` | Canonical schema + `M-001` (frozen) + `M-002` + `M-003` append-only triggers & SHA-256 tamper guard |
| 09 | [09-populated-db-backfill-cutover-gate](09-populated-db-backfill-cutover-gate.html) | `lifecycle` | Keyset backfill `media_assets` trước rồi mới scan `import_rows`, mixed-version `409` & `GC_CUTOVER='READY'` |
| 10 | [10-release-waves-w1-w4-verification-gate](10-release-waves-w1-w4-verification-gate.html) | `workflow` | Đối chiếu W1/W2 Local PASS (8/8 suites) và các gate cloud W3/W4 giữ `Production NO-GO` |

## Quy ước nhãn trên node

- `[L]` Verified Local / Multi-runtime (Node SQLite, Bun, Workers Miniflare D1)
- `[P]` Production Target Adapter / Cloud Component Design
- `[G]` Open Release Gate (W3/W4 cloud environment pending; `Production NO-GO`)

## Lệnh tái tạo & kiểm chứng

```powershell
node docs/diagrams/kgx-workers-d1-v3/author-diagrams.mjs
node docs/diagrams/kgx-workers-d1-v3/build-diagrams.mjs
node docs/diagrams/kgx-workers-d1-v3/verify-browser.mjs
```

Các file bằng chứng sinh tự động: `grounding.json`, `build-manifest.json` (gắn `architectureSHA256` & `p01p12DecisionSHA256`), `browser-validation.json`, và ảnh chụp kiểm chứng tại `previews/`.

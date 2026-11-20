# KGX Workers/Hono + D1 — Architecture Atlas v2

Mở [index.html](index.html) trong browser. Đây là atlas offline của hướng đã được chọn có điều kiện. **Production vẫn NO-GO.** Không có cloud resource mới hoặc application refactor trong lượt tạo tài liệu này.

## Mười góc nhìn — cập nhật TDD v2.1 FINAL

| # | Nội dung | Reader | SVG | Typed IR |
|---|---|---|---|---|
| 01 | Source/slice hiện có và phần chưa hiện thực | [HTML](01-source-slice.html) | [SVG](01-source-slice.svg) | [JSON](01-source-slice.json) |
| 02 | Kiến trúc mục tiêu Workers, D1, storage và provider | [HTML](02-target-platform.html) | [SVG](02-target-platform.svg) | [JSON](02-target-platform.json) |
| 03 | Module, port, adapter và composition registry | [HTML](03-modules-ports.html) | [SVG](03-modules-ports.svg) | [JSON](03-modules-ports.json) |
| 04 | Lead, atomic commit, receipt và notification | [HTML](04-lead-sequence.html) | [SVG](04-lead-sequence.svg) | [JSON](04-lead-sequence.json) |
| 05 | Original private, processing, READY và publish | [HTML](05-media-publishing.html) | [SVG](05-media-publishing.svg) | [JSON](05-media-publishing.json) |
| 06 | Future inbound webhook, signature, inbox và job | [HTML](06-webhook-integration.html) | [SVG](06-webhook-integration.svg) | [JSON](06-webhook-integration.json) |
| 07 | Provider timeout, retry budget và reconciliation | [HTML](07-provider-recovery.html) | [SVG](07-provider-recovery.svg) | [JSON](07-provider-recovery.json) |
| 08 | Thêm provider/module và đổi DB có kiểm soát | [HTML](08-extension-migration.html) | [SVG](08-extension-migration.svg) | [JSON](08-extension-migration.json) |
| 09 | Public read, indexed queries và no-store | [HTML](09-public-read.html) | [SVG](09-public-read.svg) | [JSON](09-public-read.json) |
| 10 | Orphan/retention GC, grace và deletion fencing | [HTML](10-orphan-retention-gc.html) | [SVG](10-orphan-retention-gc.svg) | [JSON](10-orphan-retention-gc.json) |

Sơ đồ02/03 tách Access+IdP MFA khỏi public abuse guard;04/07 thể hiện reclaim expired RUNNING leases và provider UNKNOWN reconciliation;05 thêm update/unpublish/ref-detach và GC. Giữ no-store content/media và private originals, không thêm content KV/cache, hard-delete Project hoặc Turnstile bắt buộc. Unpublish không tự khiến draft refs thành orphan. Những persistence/atomic plans mới cho GC còn là design gate, không phải source đã triển khai. Xem [TDD E.6–E.10](../../TDD.md).

[Giải thích kiến trúc và mức ảnh hưởng khi mở rộng](../../KGX-ARCHITECTURE.md) · [Quyết định có điều kiện](../../decisions/2026-11-15-workers-hono-d1-conditional.md).

## Scout và nguồn

Source hiện có: `sandbox-lab/worker.mjs` là fetch/D1 composition mỏng; `sandbox-lab/core.mjs` vẫn trộn Hono routes, use cases và SQL. Seam hiện thực gồm `db.all/get/atomic` và `imageProcessor`; chưa có EmailSender/CRM/Payment ports production hoặc generic plugin platform.

Canonical schema có background jobs/check constraints cố định, audit và các business tables. Nó chưa có inbox/payment/CRM delivery schema. TDD B.1–B.6 mô tả port/use-case/adapter và transaction assertions; SDD giữ MVP một Admin, không có payment/plugin marketplace. Các node tương lai chỉ minh họa thiết kế, không thêm tính năng.

[grounding.json](grounding.json) ánh xạ 130 entities tới file nguồn hoặc phần target design. Nhãn **S/T/F/G** lần lượt là source/test, target, future và gate; màu chỉ vai trò. Bản 02/03/08 mở bằng chapter Toàn cảnh, không mặc định làm mờ các phần ngoài một luồng.

## Build và kiểm tra

Từ workspace root:

```powershell
node docs/diagrams/kgx-workers-d1-v2/author-diagrams.mjs
node docs/diagrams/kgx-workers-d1-v2/build-diagrams.mjs
node docs/diagrams/kgx-workers-d1-v2/verify-browser.mjs
```

- Authoring script tạo mười typed JSON IR và grounding map bằng UTF-8; sửa encoding tại nguồn, không chỉ vá HTML xuất ra.
- Build dùng compiler offline từ skill `ak-diagram`; Ajv lấy từ dependencies local đã có. Không cài package mới.
- Kiểm JSON Schema, IR semantics, nguồn grounding, node bounds/overlap, edge bounds/obstacles, byte-deterministic SVG/HTML và không nhúng tài nguyên HTTP ngoài.
- [build-manifest.json](build-manifest.json) lưu topology, source hashes và artifact hashes.
- Browser check dùng Edge/Chrome headless đã cài, profile tạm riêng trong `.state`, không dùng profile cá nhân. Kiểm tám tabs, đúng số node, tìm kiếm, node focus, keyboard navigation, JS errors và HTTP resource requests. Đóng đúng browser do script tạo.
- [browser-validation.json](browser-validation.json) ghi kết quả. [Atlas preview](atlas-preview.png) và các PNG preview được chụp từ browser; static rasterizers có thể không hỗ trợ hết CSS variables của SVG.

Compiled HTML/SVG/JSON là local artifacts; không deploy app, không chạy smoke/benchmark lại và không thay billing. Tài liệu/diagram mô tả thiết kế, không chứng minh các target flows đã chạy production.

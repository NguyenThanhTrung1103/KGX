# KGX — Bản đồ tài liệu và tracking hiện hành

**Điểm bắt đầu đọc tài liệu dự án. Cập nhật: 16/11/2026.**

Review lịch sử: [KGX-TDD-FINAL-READINESS](../reports/KGX-TDD-FINAL-READINESS.md). Hiện **hệ 5 tài liệu baseline (`SDD v1.3`, `DDD v1.1`, `TDD v2.3 FINAL`, `SCOPE_OF_WORK v1.0.3`, `DEFINITION_OF_DONE v1.0.3`) đã đồng bộ theo Decision Register v2 ([ADR 2026-11-16](decisions/2026-11-16-lead-deletion-cli-and-zero-budget.md))** và đạt **`BASELINE CONDITIONALLY READY`**; production vẫn **NO-GO**.

Hướng đã chọn: **Workers/Hono + D1 ban đầu có điều kiện** trên ngân sách `$0/tháng`, TypeScript là hướng implementation production. Kiến trúc mục tiêu: modular monolith với module/port/adapter. **Production vẫn NO-GO.**

## 1. Câu trả lời nhanh: file nào là file chính?

| Bạn cần tìm | File chính | Trạng thái / vai trò |
|---|---|---|
| SDD hiện hành | [SDD.md](SDD.md) | `v1.3`, baseline thiết kế phần mềm đã duyệt ([snapshot v1.2](history/SDD-v1.2.md) lưu lịch sử) |
| Domain design | [DDD.md](DDD.md) | `v1.1`, đã duyệt ([snapshot v1.0](history/DDD-v1.0.md) lưu lịch sử); business rules, bounded contexts, invariants |
| TDD hiện hành | [TDD.md](TDD.md) | `v2.3`, **FINAL — thiết kế đã duyệt** ([snapshot v2.2](history/TDD-v2.2-FINAL.md) lưu lịch sử); chưa phải production GO |
| Scope of Work hiện hành | [SCOPE_OF_WORK.md](SCOPE_OF_WORK.md) | `v1.0.3`, phạm vi MVP & deliverables có trích dẫn cơ học `D-16` ([snapshot v1.0.2](history/SCOPE_OF_WORK-v1.0.2.md)) |
| Definition of Done hiện hành | [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md) | `v1.0.3`, `32` tiêu chí 5 cấp tách 3 lớp trạng thái ([snapshot v1.0.2](history/DEFINITION_OF_DONE-v1.0.2.md)) |
| Các ADR đã chốt | [decisions/README.md](decisions/README.md) | `4` ADR đã duyệt ([Stack](decisions/2026-11-15-workers-hono-d1-conditional.md), [TD-02–05](decisions/2026-11-15-tdd-auth-providers-slo.md), [P01–P12](decisions/2026-11-15-readiness-p01-p12-approved.md), [Phân xử 16/11](decisions/2026-11-16-lead-deletion-cli-and-zero-budget.md)) |
| System architecture (mô tả) | [KGX-ARCHITECTURE.md](KGX-ARCHITECTURE.md) | Tài liệu mô tả phi chuẩn tắc (có banner `G-18`); [bản v2.1](history/KGX-ARCHITECTURE-v2.1.md) và [v2.2](history/KGX-ARCHITECTURE-v2.2.md) giữ làm lịch sử |
| Sơ đồ kiến trúc hiện hành | [Architecture Atlas v3](diagrams/kgx-workers-d1-v3/index.html) | 10 sơ đồ post-readiness (`L/P/G`); [Atlas v2](diagrams/kgx-workers-d1-v2/index.html) giữ làm snapshot thiết kế v2.1 |
| Báo cáo hoàn thiện readiness | [KGX-READINESS-COMPLETION-REPORT.md](../reports/KGX-READINESS-COMPLETION-REPORT.md) | 8/8 suites PASS (Node + Bun + Workers D1), đối soát 48-case & 46-oracle (`NOT_IMPLEMENTED = 0`), OWASP 7 nhóm |
| So sánh tech stack FINAL | [KGX-FULL-TECHSTACK-REPORT.md](../KGX-FULL-TECHSTACK-REPORT.md) | Tổng hợp bốn stack, test đã/chưa làm, ưu/nhược, lịch sử và lựa chọn có điều kiện |
| Có được release production chưa? | [KGX-GO-NOGO.md](../reports/KGX-GO-NOGO.md) | **NO-GO** cho origin/vị trí/load đã thử; không phải verdict nội tại về mọi Workers deployment |
| Kết quả Cloudflare performance | [KGX-PERFORMANCE-VALIDATION.md](../reports/KGX-PERFORMANCE-VALIDATION.md) | Phân tích phép đo và giới hạn, bảng local/remote tách riêng |
| Raw evidence để kiểm tra số liệu | [CSV](../reports/KGX-CLOUDFLARE-BENCHMARK.csv) và [deployment evidence](../reports/KGX-DEPLOYMENT-EVIDENCE.json) | Từng trial, version, telemetry/quota, timeout và cleanup |

**Phân biệt ba việc:** SDD đã duyệt thiết kế sản phẩm; ADR đã chốt hướng công nghệ có điều kiện; production release vẫn chưa được thông qua. Không dùng chữ “FINAL” của báo cáo so sánh stack để suy ra TDD hoặc hệ thống đã production-ready.

## 2. Cây tài liệu: nhìn theo mục đích

Đây là cây chọn lọc các file cần tracking, không phải toàn bộ thư mục source/dependencies.

```text
KGX/
├── docs/README.md                         ← BẮT ĐẦU: bản đồ tài liệu / trạng thái
│
├── [A] YÊU CẦU VÀ THIẾT KẾ BASELINE
│   └── docs/
│       ├── PRODUCT_BRIEF.md               ← Làm sản phẩm gì, cho ai, phạm vi MVP (v1.0)
│       ├── SDD.md                         ← Thiết kế phần mềm / chức năng / NFR: APPROVED v1.3
│       ├── DDD.md                         ← Domain, use cases, invariants: APPROVED v1.1
│       ├── TDD.md                         ← Chi tiết kỹ thuật / API / DB / tests: FINAL v2.3
│       ├── SCOPE_OF_WORK.md               ← Phạm vi MVP, deliverables & giả định C-01..09: v1.0.3
│       └── DEFINITION_OF_DONE.md          ← 32 tiêu chí nghiệm thu 5 cấp: v1.0.3
│
├── [B] QUYẾT ĐỊNH VÀ KIẾN TRÚC HIỆN HÀNH
│   └── docs/
│       ├── decisions/                     ← 4 ADR đã phê duyệt (15/11 & 16/11/2026)
│       ├── KGX-ARCHITECTURE.md             ← Tài liệu mô tả kiến trúc phi chuẩn tắc (banner G-18)
│       ├── history/                       ← Snapshots lịch sử (SDD v1.2, DDD v1.0, TDD v2.2, SoW/DoD v1.0.2, Architecture v2.1/v2.2)
│       ├── diagrams/kgx-workers-d1-v3/     ← Atlas v3 hiện hành (10 sơ đồ post-readiness L/P/G)
│       │   ├── index.html
│       │   ├── ir/01..10-*.json           ← Typed JSON IR theo ak-diagram
│       │   ├── grounding.json / build-manifest.json / browser-validation.json
│       │   └── previews/ / README.md
│       └── diagrams/kgx-workers-d1-v2/     ← Snapshot thiết kế Atlas v2 (bảo toàn)
│
├── [C] CONTRACTS THIẾT KẾ CHUNG
│   └── docs/contracts/
│       ├── openapi.json                   ← Contract API/schema, chưa đồng nghĩa đã implement đủ
│       ├── schema.sqlite.sql              ← Canonical SQL contract, không phải DB đang chạy
│       └── projects-import-v1.csv          ← Mẫu contract CSV, không phải toàn bộ importer đã có
│
├── [D] SO SÁNH VÀ CHỌN TECH STACK
│   └── KGX-FULL-TECHSTACK-REPORT.md         ← Báo cáo tổng hợp FINAL để tra cứu
│
├── [E] KIỂM CHỨNG CLOUDFLARE MỚI NHẤT
│   └── reports/
│       ├── KGX-GO-NOGO.md                 ← Gate production / quyết định từ evidence
│       ├── KGX-PERFORMANCE-VALIDATION.md   ← Methodology, kết quả và phân tích
│       ├── KGX-CLOUDFLARE-BENCHMARK.csv    ← 52 trial records, gồm 1 ABORTED
│       ├── KGX-DEPLOYMENT-EVIDENCE.json    ← Deploy/version/telemetry/quota/cleanup
│       ├── KGX-PERFORMANCE-SCENARIOS.md    ← Các tình huống/rủi ro cần kiểm chứng
│       ├── KGX-LOCAL-HARNESS-VALIDATION.json
│       │                                  ← Test harness, không phải remote performance
│       ├── KGX-PREFLIGHT.json             ← Snapshot kiểm tra account/usage tại thời điểm chạy
│       ├── KGX-TELEMETRY-SCHEMA.json       ← Các field telemetry đã khám phá
│       ├── KGX-LOCAL-P95.svg              ← Biểu đồ dữ liệu local lịch sử
│       ├── KGX-CLOUDFLARE-P95.svg         ← Biểu đồ dữ liệu Cloudflare đo được
│       └── raw/cloudflare-2026-11-15T04-19-04-024Z/
│           ├── *.jsonl                    ← Từng request/ramp/warm-up sample
│           ├── *-summary.json             ← Summary từng lượt
│           ├── analysis-summary.json      ← Các số liệu tổng hợp có nguồn
│           └── *verification.json         ← Kiểm raw/identity/cleanup
│
├── [F] SANDBOX, VẬN HÀNH VÀ LỊCH SỬ
│   ├── sandbox-lab/
│   │   ├── core.mjs / worker.mjs          ← Experimental slice, chưa phải full production
│   │   ├── run.mjs / adversarial.mjs      ← Runner và probes bốn stack
│   │   ├── performance/                   ← Harness/config của phép đo đã thực hiện
│   │   └── results/<run-id>/              ← Raw local / staging auth theo từng thời điểm
│   └── docs/
│       ├── SANDBOX_DEPLOYMENT.md          ← Quy trình staging, trạng thái tài nguyên đã xóa
│       ├── SANDBOX_SCENARIOS.md           ← Catalogue scenario sandbox
│       ├── SANDBOX_ARCHITECTURE.md        ← Thiết kế thí nghiệm bốn stack trước khi chốt
│       ├── SANDBOX_REPORT.md              ← Pilot report cũ
│       ├── SANDBOX_ADVERSARIAL_REPORT.md  ← Baseline từng tìm thấy lỗi; không phải trạng thái mới nhất
│       ├── reports/                       ← Các bản retest/auth report lịch sử
│       ├── diagrams/kgx-cloudflare/       ← Atlas v1 lịch sử, không phải v2 hiện hành
│       └── journals/                      ← Nhật ký công việc, không thay spec/quyết định
│
└── [G] PROTOTYPE / THAM CHIẾU CŨ
    ├── kgx-app/ / cloudflare-worker/      ← Prototype, không suy ra production mới đã hoàn thiện
    ├── README.md                          ← Phần hướng dẫn cũ bên dưới banner hiện hành
    ├── API_SPEC.md / DATABASE_SCHEMA.md   ← Spec/schema prototype cũ
    ├── ADMIN_REQUIREMENTS.md              ← Yêu cầu Admin/RBAC cũ, có thể khác MVP một Admin
    ├── TEST_REPORT.md                     ← Test prototype cũ, không thay báo cáo hiện hành
    ├── UX_AUDIT.md / UX_REDESIGN_PLAN.md   ← Lịch sử UX, không phải implementation plan backend mới
    └── mockup / design-system / screenshots
                                       ← Tham chiếu giao diện theo baseline được duyệt
```

Trong thư mục diagram, `.*` gồm `.json` typed IR, `.svg` vector và `.html` reader. Nó không biểu diễn nhiều implementation hoặc nhiều dịch vụ đang chạy.

## 3. Nhiệm vụ và ranh giới của từng lớp tài liệu

| Lớp | Câu hỏi nó trả lời | Không dùng nó để kết luận |
|---|---|---|
| Product Brief | Sản phẩm phục vụ ai, làm gì và ngoài phạm vi gì? | Runtime/framework đã được chốt hoặc feature đã xây |
| SDD | Các phần chức năng và luồng hệ thống phải hoạt động thế nào? NFR là gì? | Tất cả ngưỡng đều đã đạt qua benchmark |
| DDD | Module nghiệp vụ sở hữu gì? Quy tắc/trạng thái/giao dịch nào phải được giữ? | Phải tách mỗi bounded context thành microservice |
| TDD | API, SQL, transaction, adapters, tests và cơ chế kỹ thuật cụ thể là gì? | Toàn bộ thiết kế đã được duyệt hoặc implement đủ khi header còn DRAFT |
| ADR | Người dùng đã quyết định gì, có điều kiện/gate nào? | Tự động duyệt billing, production release hoặc tính năng tương lai |
| Architecture hiện hành | Những phần nào kết nối, boundary và port ở đâu, mở rộng tác động gì? | Các node T/F đã được xây hoặc mọi provider có thể hot-plug |
| Atlas | Nhìn luồng/quan hệ trực quan, tra description/source từng node | Thay thế contract hoặc bằng chứng runtime |
| Báo cáo so sánh stack | Bốn ứng viên đã test gì, mạnh/yếu gì, khuyến nghị dựa bằng chứng nào? | Runtime local nhanh nhất chắc chắn là production tốt nhất |
| Go/No-Go | Gate nào đạt/chưa đạt trong scope đã đo? | Stack bị loại vĩnh viễn cho mọi môi trường hoặc user đã cho phép release |
| Raw/CSV/evidence | Thực sự chạy gì, kết quả từng mẫu/lượt và version nào? | Tự mở rộng scope PASS sang tính năng chưa hiện thực |
| Journal/report cũ | Lịch sử tại thời điểm thực hiện | Trạng thái hiện hành nếu có ADR/report mới hơn rõ ràng |

## 4. Luồng đọc và truy vết

```text
PRODUCT_BRIEF → SDD v1.3 → DDD v1.1 → TDD v2.3 FINAL (production NO-GO)
                              │
                sandbox + benchmark evidence
                              │
                KGX-FULL-TECHSTACK-REPORT
                              │
             ADR: chốt Workers/Hono + D1 có điều kiện
                              │
           KGX-ARCHITECTURE + Architecture Atlas v2
                              │
        Hoàn thiện implementation + kiểm chứng các gate
                              │
                  KGX-GO-NOGO: hiện NO-GO
                              │
           Chỉ release sau khi đủ evidence và được duyệt
```

Sơ đồ trên là quan hệ quyết định/tra cứu, không khẳng định mọi tài liệu được soạn theo đúng thứ tự thời gian đó. Raw performance mới nhất là một trong các căn cứ của quyết định có điều kiện.

**Nếu có nội dung khác nhau:**

1. Quyết định người dùng mới nhất có hiệu lực trong phạm vi đã quyết định; ADR ghi lại quyết định đó.
2. Baseline nghiệp vụ/SDD/DDD đã duyệt vẫn có hiệu lực nếu chưa có quyết định sửa phạm vi. Chốt stack không tự thêm payment/CRM/RBAC nhiều cấp.
3. TDD draft, kiến trúc mục tiêu và sơ đồ phải phản ánh baseline/quyết định, không tự ghi đè nghiệp vụ.
4. Với kết quả test, raw evidence của đúng run/scope là căn cứ khi summary mâu thuẫn. Nếu chưa xác định nguyên nhân khác biệt thì giữ nguyên raw và ghi nhận chênh lệch, không tự chọn số đẹp hơn.
5. Prototype và tài liệu cũ chỉ tham khảo khi khác phạm vi mới. Không chạy reset/deploy chỉ vì thấy lệnh trong README cũ.

## 5. Tracking trạng thái hiện tại

| Hạng mục | Trạng thái | Theo dõi ở đâu |
|---|---|---|
| Product Brief | Đã duyệt (`v1.0`) | [PRODUCT_BRIEF.md](PRODUCT_BRIEF.md) |
| SDD baseline | Đã duyệt (`v1.3`) | [SDD.md](SDD.md) |
| DDD baseline | Đã duyệt (`v1.1`) | [DDD.md](DDD.md) |
| TDD tổng thể | **FINAL `v2.3` / thiết kế đã duyệt** | [TDD.md](TDD.md) |
| SoW & DoD baseline | **`v1.0.3` (`BASELINE CONDITIONALLY READY`)** | [SCOPE_OF_WORK.md](SCOPE_OF_WORK.md), [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md) |
| Kiểm tra cơ học `D-16` | `PASS` (`696` citations, `223` links, `0` hash drift) | [verify-normative-sources.mjs](../scripts/verify-normative-sources.mjs) |
| Sandbox bốn stack + tổng hợp | Đã thực hiện trong scope lab | [Báo cáo FINAL](../KGX-FULL-TECHSTACK-REPORT.md) |
| Lựa chọn công nghệ & phân xử 16/11 | Đã chốt có điều kiện (`4` ADRs) | [decisions/README.md](decisions/README.md) |
| Kiến trúc & bản đồ hệ thống | Mô tả phi chuẩn tắc (local lab xong; W3/W4 cloud còn mở) | [Architecture](KGX-ARCHITECTURE.md), [Atlas v3](diagrams/kgx-workers-d1-v3/index.html) ([Atlas v2 bảo toàn](diagrams/kgx-workers-d1-v2/index.html)) |
| Readiness Migrations `M-001..003` | **`PROPOSED`** (chờ review độc lập `7` điểm + Owner duyệt) | [TDD.md §E.11](TDD.md) |
| Readiness Implementation & Local Audits | 8/8 suites lab JS PASS (`NOT_IMPLEMENTED = 0`), không phải app TS prod | [Completion Report](../reports/KGX-READINESS-COMPLETION-REPORT.md), [48-Case Audit](../reports/KGX-48-CASE-TEST-AUDIT.md), [Oracle Mapping](../reports/KGX-RELEASE-TEST-ORACLE-MAPPING.csv) |
| Performance Cloudflare | 51 complete, 1 aborted, 20 NOT_RUN; latency fail, một timeout | [Performance](../reports/KGX-PERFORMANCE-VALIDATION.md) |
| Production gate | **NO-GO** | [Go/No-Go](../reports/KGX-GO-NOGO.md) |
| Tài nguyên staging của các lần thử | Đã cleanup và xác minh | [Evidence](../reports/KGX-DEPLOYMENT-EVIDENCE.json) |
| Implementation Plan production hiện hành | Bản nháp cũ ở trạng thái **`DRAFT — NOT APPROVED`** (chờ Owner yêu cầu lập lại từ baseline `v1.3/v1.1/v2.3/v1.0.3`) | [plans/README.md](plans/README.md) |

Việc cần xử lý tiếp, không phải các việc đã được thực hiện:

- [x] Đồng bộ TDD v2.2 FINAL cho Workers/Hono + D1 và TD-02–05 đã duyệt; release gates còn giữ.
- [ ] Lập/duyệt implementation plan khi chuyển sang xây production; tách core/ports dần theo kiến trúc mục tiêu.
- [ ] Xác minh root cause latency/timeout; sửa tối thiểu nếu tái hiện được lỗi.
- [ ] Kiểm chứng lại performance và các phần chưa chạy trong một test scope/ngân sách được duyệt.
- [x] Hoàn thiện/kiểm chứng local multi-runtime cho auth/session/CSRF, rate limit HMAC, streaming multipart + image guard, CSV v1 + SSRF, R2/Images workflow, deletion ledger + restore barrier, backfill + cutover gate và orchestrator (`8/8 suites PASS`, `NOT_IMPLEMENTED = 0`).
- [ ] Diễn tập restore DB + Media trên cloud staging (W3/W4); đo live Worker CPU/wall time, Access/R2/Images/Resend thật & daily traffic/quota headroom.
- [ ] Cập nhật Go/No-Go từ evidence mới; chỉ release production sau khi gate đạt và được duyệt.

## 6. Quy tắc cập nhật để không bị rối file

| Khi có thay đổi | Cập nhật file nào? |
|---|---|
| Đổi yêu cầu/phạm vi sản phẩm | Product Brief/SDD theo quy trình duyệt; DDD/TDD liên quan theo sau |
| Đổi stack hoặc một quyết định kiến trúc quan trọng | Thêm ADR có ngày/điều kiện; cập nhật phần trạng thái của bản tổng hợp và architecture |
| Làm rõ cơ chế API/DB/transaction | TDD + contracts tương ứng; không sửa prototype spec để thay canonical contract |
| Đổi topology/ports/luồng | KGX-ARCHITECTURE.md; sửa authoring script/typed IR rồi build atlas, chạy validation |
| Có test mới | Lưu raw run mới; cập nhật report/CSV/evidence phù hợp; giữ nguyên raw cũ |
| Gate production đổi | KGX-GO-NOGO.md + evidence chứng minh; không chỉ sửa chữ trong README |
| Cần xem việc gì đã làm | Journal/report có ngày; dùng bảng trạng thái ở đây để tìm file chuẩn |

Không tạo thêm `SDD-final-v2`, `TDD-final-final` hoặc bản sao architecture cạnh tranh. Dùng file chính hiện có và lịch sử/ADR/evidence rõ ràng. Khi nói “FINAL”, luôn chỉ rõ là final báo cáo tổng hợp hay tài liệu đã được duyệt; hai khái niệm này không tương đương.

Chỉ mục này được lập qua routing **ak-find-skills → ak-docs**, hỗ trợ **ak-project-organization/ak-scout**. Đây là bản đồ tài liệu, không đổi code, contracts, billing hoặc trạng thái release.

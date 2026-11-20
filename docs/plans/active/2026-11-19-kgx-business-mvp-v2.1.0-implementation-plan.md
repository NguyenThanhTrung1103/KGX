# KGX Monograph & Atelier (`v2.1.0`) — Implementation Plan (FINAL)

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Mã Plan** | `KGX-PLAN-v2.1.0-FINAL` |
| **Ngày lập** | `2026-11-19` |
| **Trạng thái Plan** | **`CONTROLLED LOCAL BATCH COOK — PARTIAL / REVIEW_PENDING`** (Owner directive 2026-11-20; WP-01 local IMPLEMENTED/TESTED, NOT ACCEPTED; WP-02C/WP-03 BLOCKED; no cloud/deployment authorization) |
| **Baseline Chuẩn tắc** | `SDD v1.4` · `DDD v1.2` · `TDD v2.4` · `SCOPE_OF_WORK v1.0.4` · `DEFINITION_OF_DONE v1.0.4` · `DESIGN.md v3.0` · `AGENTS.md` |
| **Contracts (`v2.1.0`)** | `openapi.json` (`39` ops, `51` schemas) · `schema.sqlite.sql` (`22` canonical tables) · `projects-import-v1.csv` (`v2`, `24` cột) |
| **Quyết định khóa** | `OD-01=C` · `OD-02=B` · `OD-03=B` · `CR-BW-01..07` · `CR-RG-02/03` · `Path 1 CLI Ed25519` · `Path 2 = NOT APPROVED` · `RT-01A (Conditional)` |
| **Open Gates** | Independent-review availability/provenance PENDING · `DEL-00 = NO-GO` · `DEL-03 = PENDING` (`M-next-readiness-001..003` + `M-001a` PROPOSED) · `CR-01 = BLOCKED` · `ISSUE-02/03 = OPEN` · `HIGH-3 = Application Gate` |
| **Release Verdict** | **`Production = NO-GO`** (`readinessProfile.productionEnabled === false`) |

### Owner Decision Record — Pre-Cook Gate (`2026-11-20`)

**SEQ-LOCAL-01 — đề xuất để Owner ký riêng | PENDING.** Dòng “Điểm dừng cứng” bên dưới khóa cả việc bắt đầu WP-02C và WP-03. Tiền lệ miễn thứ tự cho WP-01 chỉ bao phủ WP-01. Owner có thể duyệt lịch phát triển local sau đây bằng một quyết định. Phạm vi kết thúc khi chuyển sang môi trường dùng chung, staging hoặc production.

- **Development.** Sau chữ ký, cho phép phát triển WP-02C trên D1 Miniflare dùng một lần, rồi WP-03 theo baseline P12 hiện hành. WP-04 theo sau WP-03, WP-05 sau WP-04, WP-06 sau WP-05. WP-07 có thể chạy khi phần WP-02 và WP-03 cần thiết đã được kiểm thử local. Cho phép dùng bản sao SQL PROPOSED chỉ trong fixture local. WP-08 vẫn cần quyết định riêng RT-01 tại WP-02B. WP-09 chỉ tích hợp các thành phần đã hoàn thành theo dependency, các luồng phụ thuộc WP-08 tiếp tục chờ. Áp dụng Model Routing hiện hành.
- **Điểm bắt đầu sau chữ ký.** Xác minh runner WP-02C trên DB local rỗng và có dữ liệu, gồm checksum, atomicity và rollback. Sau đó viết test RED cho operation auth đầu tiên của WP-03 theo OpenAPI. Fixture JWKS local phải đi qua cùng bước xác minh chữ ký và claims của ứng dụng. Mỗi handler cần test qua entrypoint, với persistence và quyền truy cập đúng contract.
- **Acceptance.** Chữ ký chỉ mở lịch code/test local. Mỗi WP ghi IMPLEMENTED, TESTED, REVIEW_PENDING cho đến review độc lập và đủ tiêu chí. DEL-03 vẫn cần review bảy điểm và chữ ký Owner trước promotion. CR-01, HIGH-3, ISSUE-02/03 và các quyết định bảo mật riêng tiếp tục theo baseline.
- **Staging và Production.** DEL-00 vẫn cần bằng chứng Free runtime, staging vẫn cần offline workerd và phê duyệt tương ứng. Mọi thay đổi cloud, DB thật, chi phí và triển khai nằm ngoài phạm vi. Production vẫn NO-GO.

**Nội dung ký đề xuất:** “Tôi duyệt SEQ-LOCAL-01 theo đúng phạm vi trong Implementation Plan, chỉ cho phát triển và kiểm thử local.”

**Current execution override (Owner Batch Cook directive, 2026-11-20):** continue approved local slices A→E after passing checks; preserve existing dirty files; no repeated permission request between authorized slices. M1 direction C is research only, not deployment approval. No normative contract edits, real Cloudflare resource changes, cost, migration promotion or automatic gate acceptance. Older quota snapshots below are historical; current review quota/provenance must be verified separately. Current execution receipts and next step: `docs/ai-memory/handoff.md` and `reports/batch-cook-progress.md`.

1. **Model & Quota (`1A` — `BLOCKED / PAUSED`):** Không dùng Gemini khi quota chỉ còn `1%` để triển khai `High-Risk`; tạm dừng mọi hoạt động coding và review yêu cầu `Claude Opus 5.5` hoặc reviewer độc lập (`Opus 5.5 = 0%`, reset `2026-11-25T07:15:20Z`; `Gemini = 1%`, reset `2026-11-25T00:00:05Z`). Khi quota phục hồi, tiếp tục đúng Model Routing `FINAL v1.1`; cấm tự đổi model, hạ chuẩn review, bỏ qua cổng Level-3, hoặc tự đánh dấu `PASS` cho `DEL-03` / `DOD-L5-01` khi chưa đủ bằng chứng và phê duyệt hợp lệ.
2. **Thứ tự Thực thi (`2A` — `WP-00A` First):** Khi được phép tiếp tục, chạy **`WP-00A`** trước theo đúng thứ tự Plan (`Read-Only Cloudflare Capability Probe` xác minh `C-07`, `C-09` và bindings; `0` tạo tài nguyên Cloudflare, `0` bật dịch vụ trả phí, `0` đổi cấu hình Production). Chỉ sang `WP-01` sau khi `WP-00A` đạt acceptance criteria và đáp ứng đủ các cổng bắt buộc.
3. **Git Baseline Có Điều Kiện (`APPROVED & EXECUTED`):** Đã kiểm tra sạch `0` `.git` cũ, `0` secrets/tokens/private keys/PII, loại trừ `.wrangler/`, `node_modules/`, `.env*`, `.dev.vars*`, `*.sqlite*`, `sandbox-lab/.tools/`, `kgx-go.exe*`, `scripts/bin/harness*`, và khởi tạo root commit sạch `74b382b` (`branch: main`, `core.autocrlf=false`, `775` files). Mọi WP tiếp theo bắt buộc có `git diff` và surgical rollback độc lập.
4. **Phương án Lưu trữ `RT-01` (`RT-01A` Có Điều Kiện):** Chọn có điều kiện **`RT-01A`** (tái sử dụng bảng canonical `command_receipts`, phân tách `cli-plan`, `cli-plan-used`, `cli-nonce` theo `scope`, không sửa canonical schema hay tự tạo migration mới). Trước khi triển khai (`WP-02A/B` → `WP-08`), bắt buộc chứng minh đáp ứng trọn vẹn uniqueness, concurrency, replay protection, idempotency, transaction atomicity và retention; nếu không đạt contract/acceptance criteria, phải **STOP** báo Owner và đề xuất Change Request (**cấm** tự động chuyển sang `RT-01B`).
6. **Owner Final Decision (`2026-11-20T14:58+07:00`) — Phương án C Hybrid Local-First + Review (b):**
   - **Miễn trừ có điều kiện thứ tự `WP-00C → WP-01`:** Cho phép bắt đầu `WP-01` trên LOCAL (TDD, `0` tài nguyên cloud). Chỉ đổi thứ tự thực hiện; **không** miễn trừ acceptance criteria, security requirements hay Level-3 Gates.
   - **`WP-00B` sau khung Hono:** Khi `WP-01` có khung Hono chạy được, chuẩn bị `WP-00B` (Worker + D1 tạm, Free `$0`, cleanup `100%`); chỉ tạo tài nguyên Cloudflare sau khi xác minh điều kiện Free **và** có phê duyệt riêng của Owner.
   - **Điểm dừng cứng:** `WP-00B` + `WP-00C` phải `PASS` trước `WP-02C` và `WP-03`.
   - **Model Routing (Review (b)):** Coding = `Gemini 3.8 Flash`; Independent Review = `Claude Opus 5.5`. Cấm self-review thay independent review; nếu model coding thiếu quota → `BLOCKED`, không tự đổi model.
   - **Giữ nguyên:** `DEL-03`, `RT-01A`, `DOD-L5-01..04`, `Production = NO-GO`.
   - **Trạng thái thực thi tại thời điểm ghi nhận:** `WP-00A = COMPLETED` (`40fd064`); `WP-01 = BLOCKED` (`Gemini 3.8 Flash` quota `0%`, reset `2026-11-25T00:00:05Z`).
5. **Execution Guardrails:** Tuân thủ tuyệt đối `AGENTS-v3.1-global.md`, Model Routing `FINAL v1.1`, và Plan này (`Correctness > Security > Contract Compliance > Independent Verification > Speed`); không dùng self-review thay independent review; khi quota phục hồi vẫn **không tự động vượt** các cổng yêu cầu Owner phê duyệt riêng.

---

## 1. Phase A — Discovery, Planning Brief & Baseline Separation (`ak-advise`)

1. **Workspace & Trạng thái Hiện hành:**
   - Root: `D:\VibeCode\KGX` (chưa khởi tạo `.git`; kiểm chứng chuẩn tắc qua `node scripts/verify-normative-sources.mjs` PASS `exit 0`, `15` immutable files, `231` links, `622` citations).
   - **Đã hoàn tất:** `SSOT ALIGNMENT COMPLETE — OWNER ACKNOWLEDGED` và `DESIGN & SANDBOX STAGE COMPLETE` (`DOD-L1-01..05` = `5/5 PASS` ở `Trạng thái Tổng`).
   - **Chưa triển khai:** Toàn bộ `DEL-00..DEL-07` cho ứng dụng **Production TypeScript mới** (`packages/core-ts`, `packages/web`, thin adapters D1/R2/Images/Access/Resend, CLI Ed25519). Thư mục `packages/` chưa tồn tại.
   - **Phân tách Prototype cũ vs. Production:** `cloudflare-worker/src/worker.ts` (`3.059` dòng), `kgx-app/` (`11` E2E + `6` DS Hard Gates), và `sandbox-lab/` (JS ESM) **chỉ là prototype/lab tham khảo** (`HISTORICAL PROTOTYPE GAP` — có 4-role RBAC, password nội bộ, estimator cũ). **Cấm** sao chép mù `worker.ts` làm Production; chỉ tái sử dụng bài học kỹ thuật và `kgx-app` UI/Design System Hard Gate specs.
   - **Phân tách 3 Ranh giới SQL / Migration (`TDD §D.2, §E.11`):**
     1. *Canonical Schema & Migration đã khóa (`LOCKED / APPROVED`):* `docs/contracts/schema.sqlite.sql` (`v2.1.0`, `22` bảng, khóa SHA-256 trong `verify-normative-sources.mjs`) và `docs/contracts/migrations/M-2.0.0-to-2.1.0-business-mvp.sql` (`version=2`, nâng cấp `v2.0.0 -> v2.1.0`). Tuyệt đối giữ nguyên, không ghi đè.
     2. *Proposed Readiness Migrations (`PROPOSED`):* `sandbox-lab/readiness/migrations/M-next-readiness-001.sql`, `-002-approved-profile.sql`, `-003-full-readiness.sql` (`VERIFIED ON COPY` trên SQLite local; chứa các bảng readiness và triggers `CR-RG-02`/`CR-RG-03`). Chưa phải contract production cho tới khi hoàn tất `DEL-03` (review độc lập 7 điểm + chữ ký văn bản của Owner).
     3. *Application Executable Migrations (tương lai, `TDD §D.2`):* Bộ runner đánh số thứ tự + kiểm chứng SHA-256 trong pipeline triển khai ứng dụng TS, dẫn xuất trung thực từ canonical SQL + migrations đã được Owner duyệt (không tạo bản SQL tự biên tập cạnh tranh SSOT).
2. **Đầu vào & Capabilities phân kỳ theo Cổng (`NO SECRETS IN PLAN`):**
   - **Trước `WP-00A/B` (Spike khả thi):** Chỉ cần quyền đọc trạng thái tài khoản Cloudflare + tạo/xóa Worker & D1 staging cô lập trên gói Free (`$0/tháng`). Chưa bắt buộc có `Resend` live key, `Access + IdP MFA` hay `Custom Domain` để bắt đầu đo CPU/RAM/D1/Cron slots; các lát cắt phụ thuộc `R2`/`Images`/Zone nếu chưa bật sẽ được báo cáo trung thực là `BLOCKED (Account Capability)`.
   - **Trước các Cổng Full-Cloud (`WP-00B` full provider slice / `WP-03`–`WP-10` Staging):** Owner bật `R2` (`media`, `recovery`, `ops-inbox`), `Cloudflare Images`, `Cloudflare Access + IdP MFA` (allowlist `subject` + Service Token), `Resend` API key + domain SPF/DKIM/DMARC, hộp thư ngoài nhận checkpoint digest, và xác nhận `Custom Domain` (`M1` vs fallback `M2`).
   - **Trước `WP-08` & Go-Live (`WP-10`):** Public key Ed25519 của Owner (private key chỉ nằm trên máy Owner); văn bản **Privacy Notice**, nội dung công trình & bản quyền ảnh thật (`DOD-L5-02`).

---

## 2. Dependency & Phase Map (`6` Phases — `11` Work Packages)

```text
[Phase 0: DEL-00 Feasibility & Readiness] (WP-00: WP-00A Probe -> WP-00B Spike -> WP-00C Go/No-Go)
                 │ (Owner Go/No-Go Checkpoint trên C-01..C-09: Technical Feasibility vs Account Capability)
                 ▼
[Phase 1: Foundation, Contracts & Persistence]
   ├── WP-01: TS/Hono Core, AST Boundary (NFR-08), 39-op Principal-Aware OpenAPI Validator, Redacted Logger
   └── WP-02: WP-02A (7-pt Opus Review + RT-01 T2 Storage Options) -> WP-02B (Owner DEL-03 + RT-01 Decision) -> WP-02C (Controlled D1 App)
                 │ (DEL-03 Mandatory Approval Gate + OWNER_DECISION_REQUIRED cho RT-01 trước WP-08)
                 ▼
[Phase 2: Identity, Access, Principal-Split CSRF/Origin (Admin vs ServiceToken) & Rate Limits] (WP-03)
                 │
        ┌────────┴────────────────────────────┐
        ▼                                     ▼
[Phase 3: SSR, CMS & Media]          [Phase 4: Import, Inquiry/HIGH-3 & Path 1 CLI]
  ├── WP-04: 5 SSR Routes + CMS        ├── WP-06: CSV v2 + Bulk API + IMPORT Work Pins
  └── WP-05: Media + GC Component      ├── WP-07: Lead + Tombstone Filter + Unified HIGH-3 Module + ISSUE-02 Comp
        (ISSUE-03 stays OPEN)          └── WP-08: Path 1 Ed25519 CLI + ops-inbox (chờ quyết định RT-01 ở WP-02B)
        └────────┬────────────────────────────┘
                 ▼
[Phase 5: Cron T1–T4 Integration, Docker workerd Lab, Cloud Staging & Release]
  ├── WP-09: Cron T1–T4 (5-enum Checkpoints + Stateless Age Purge + Unified HIGH-3) + ISSUE-02/03 Integration (OPEN)
  └── WP-10: Docker Lab -> Cloud Staging (2A Prod-Identical + ISSUE-02/03 Closure | 2B Undistorted BM-01/05/06) -> ASVS L2
                 │ (Tech Gate: 27 PASS + 1 N/A [L1–L4] + DOD-L5-03 PASS)
                 ▼
  [DOD-L5-01 Opus Audit + DOD-L5-02 Owner Content/Privacy -> DOD-L5-04 Owner Production GO]
        (31 PASS + 1 NOT_APPLICABLE [DOD-L2-07] trên tổng 32 tiêu chí DoD; Production = NO-GO cho tới khi ký)
```

---

## 3. Chi tiết Work Packages (`WP-00` → `WP-10`)

### Phase 0 — `DEL-00`: Feasibility & Runtime Readiness

#### `WP-00`: Cloudflare Free-Tier Spike (`C-01..C-09`) & Staged Capability Probe (`WP-00A` → `WP-00B` → `WP-00C`)
- **Mục tiêu:** Xác minh tách bạch **Account Capability** (trạng thái dịch vụ/quota `L1`/Cron slots) và **Technical Feasibility** (`CPU <= 10ms`, `RAM <= 128MB`, D1 `rows_written`) trên gói `$0/tháng` mà không tạo phụ thuộc vòng tròn bắt kích hoạt toàn bộ dịch vụ ngoài trước khi đo.
- **Source Traceability:** `SDD §H.2` · `TDD §E.9–E.10, §E.11 (P08–P09), §E.12, §H.5–H.5a` · `SoW §7 DEL-00, §8.1–8.2` · `DoD DOD-L4-02, L4-03, L4-05, §8.2` · `ADR 2026-11-16`.
- **Inputs & Dependencies theo Substep (Phân tích `C-01..C-09`):**
  - *Chạy ngay không cần `R2`/`Images`/`Access`/`Resend`/`Custom Domain`:* `C-07` (đọc quota `L1` Cloudflare/Resend; nếu API billing `403` thì Owner xác nhận qua ảnh chụp Dashboard), `C-09` (kiểm tra tổng Cron Triggers toàn account còn trống `>= 4` trong trần `5`/account Free), và phần lõi Worker + D1 của `C-01` (HTTP, SSR, streaming parser `20.000.000B`, `4` Cron `T1–T4`), `C-02` (`<= 128MB` RAM), `C-03` (`rate_limit_windows` `meta.rows_written`), `C-04` (mô hình phân phối traffic content vs `/media/*`), `C-05` fallback (`M2` Workers Rate Limiting binding `0` D1 writes), `C-06` (CPU verify `Ed25519` trong tick `T2`).
  - *Cần `R2` + `Images` Free được bật trên account để đo trọn vẹn lát cắt media/storage:* Lát cắt `R2`/`Images` orchestration của `C-01`/`C-02` và phép đo `C-08` (`R2` Class A `<= 700k` / Class B `<= 7M`).
  - *Cần `Custom Domain` (zone) để đo `M1` thật:* `C-05` (`M1` WAF `1` rule/zone `10s`); nếu chưa có domain ở Phase 0 thì ghi `M1 = NOT_TESTED/BLOCKED (no zone)` và kiểm chứng `M2` theo `TDD §E.9`.
  - *Chưa cần ở `WP-00`:* `Resend` live API key / SPF-DKIM-DMARC và `Cloudflare Access` IdP/Service Token live (chỉ bắt buộc trước các cổng Cloud Staging từ Phase 2–5).
- **Files/Modules dự kiến:** `scripts/phase0-spike/` (read-only capability probe + ephemeral spike worker & deterministic cleanup script, tách biệt khỏi `packages/`).
- **In-Scope / Out-of-Scope:** *In:* Ba bước có cổng kiểm soát `WP-00A` → `WP-00B` → `WP-00C` cho `C-01..C-09`. *Out:* Không viết tính năng nghiệp vụ, không chạm D1/R2 hiện hữu, **cấm** tự kích hoạt billing hoặc dịch vụ trả phí.
- **Steps (Future Implementation — 3 Substeps có Checkpoint):**
  1. **`WP-00A` — Readiness & Capability Discovery (Read-Only Probe):** Kiểm tra quyền token/wrangler, đếm Workers/D1 hiện hữu và số Cron slots trống (`C-09`), đọc quota `L1` (`C-07`), kiểm tra trạng thái kích hoạt `R2`, `Images`, `Access`, `Zone` mà không thay đổi cấu hình cloud hay bật billing; lập danh sách missing bindings/blockers báo Owner.
  2. **`WP-00B` — Isolated Technical Spike (Ephemeral + Cleanup 100%):** Chỉ thực thi các phép đo có đủ prerequisites được Owner cho phép trên Worker/D1 (và R2/Images tạm nếu đã bật): đo GraphQL `workersInvocationsAdaptive` `cpuTime` p95/p99 (cold `>= 10`, warm `>= 3`) cho HTTP/SSR/`20MB` stream/`Ed25519` `T2`/`T1–T4` (`C-01`, `C-06`), RAM isolate (`C-02`), `meta.rows_written` của `rate_limit_windows` (`C-03`), phân phối `C-04`, `M1`/`M2` (`C-05`), R2 ops (`C-08`); xóa sạch `100%` tài nguyên tạm ngay sau khi chạy và xác nhận `Absent: true`.
  3. **`WP-00C` — Findings & Go/No-Go Synthesis:** Tổng hợp bảng kết quả đơn trị `PASS / FAIL / BLOCKED / NOT_TESTED` cho từng `C-01..C-09`, tách rõ **Technical Feasibility** (ví dụ CPU `10ms`, RAM `128MB`, D1 writes) với **Account Capability** (ví dụ `R2`/`Images` chưa bật trên Dashboard); trình Owner quyết định trước Phase 1 (và chạy bù lát cắt `R2`/`Images` ngay khi Owner bật Free binding).
- **Acceptance Criteria:** Mọi chiều đã đo đạt `<= L2` (`L2 <= 70% L1`), CPU `<= 10ms`, RAM `<= 128MB`, đủ `4` Cron slots; **tuyệt đối không coi dịch vụ chưa bật (`403`/missing) là `PASS`** (phải ghi `BLOCKED`); nếu bất kỳ phép đo kỹ thuật nào `FAIL` trần `$0/tháng` → **STOP** trình Owner (cấm tự nâng Paid); đóng trọn `DEL-00` yêu cầu cả `9/9` mục `C-01..C-09` đạt `PASS` (với `C-05` cho phép `M2` có ghi nhận rủi ro nếu chưa có Custom Domain theo `TDD §E.9`).
- **Test-First (`RED -> GREEN -> REFACTOR`):** *RED:* Probe/runner test khẳng định fail-closed sang `BLOCKED` (không giả `PASS`) khi thiếu binding/telemetry, và chặn xóa nhầm resource ngoài prefix spike. *GREEN:* Runner thu thập đủ metrics `C-01..C-09` khả dụng và verify cleanup `0` orphan.
- **Test Cases:** Positive (cold/warm SSR, `20MB` stream, `Ed25519` verify `T2`, `rate_limit_windows` batch); Negative (`403/10042` missing R2 -> `BLOCKED`, `> 20MB` stream abort `413`); Boundary (`20.000.000B`, `5` Cron ceiling, `L3 = 35.000` D1 writes).
- **Commands dự kiến:** Read-only account probe script, `wrangler deploy --env spike`, GraphQL `workersInvocationsAdaptive` query, cleanup & verify-absent script.
- **Expected Evidence:** `reports/phase0-capability-probe.json` (`WP-00A`) + `reports/phase0-spike-receipt.json` (`WP-00B/C`, gắn nhãn `REAL CLOUD RUNTIME` vs `BLOCKED`).
- **Risks & Blockers:** `sandbox-lab` JS lịch sử từng đo `fullSession p95 = 30.057ms, p99 = 48.132ms > 10ms` (`DOD-L4-03`); `R2 403/10042`, `Images 403`, `Billing 403` lịch sử.
- **Rollback / Stop Condition:** Cleanup toàn bộ Worker/D1/R2 tạm; nếu Technical Feasibility `FAIL` (`> 10ms` CPU hoặc `> 128MB` RAM sau tối ưu trong baseline), **HALT** xin quyết định Owner trước khi viết Phase 1.
- **Owner Approval Gate:** **Go/No-Go Checkpoint (`WP-00C`)** do Owner quyết định trước khi mở Phase 1.

---

### Phase 1 — Foundation, Architecture, Contracts & Persistence (`DEL-01`, `DEL-02`, `DEL-03`)

#### `WP-01`: TypeScript + Hono Modular Monolith Foundation & OpenAPI `v2.1.0` Envelope
- **Mục tiêu:** Dựng khung `packages/core-ts` và `packages/web`, tách Domain/Application/Ports/Adapters, validator `39` ops (`51` schemas) nhận thức đúng ngữ cảnh principal (`RT-03`), và structured logging `0` PII.
- **Source Traceability:** `SDD §B.1–B.3, NFR-06, NFR-08` · `TDD §B.1–B.3, §C.1–C.3, P10, §OWASP #3` · `SoW DEL-01, DEL-02, §6.5` · `DoD DOD-L1-01..05, DOD-L2-07, DOD-L2-09, DOD-L3-01, DOD-L3-03, DOD-L5-03` · `openapi.json v2.1.0`.
- **Inputs & Dependencies:** `WP-00` Go/No-Go cho phép vào Phase 1; `openapi.json v2.1.0` (giữ nguyên bất biến SHA-256).
- **Files/Modules dự kiến:** `packages/core-ts/{domain,application,ports}`, `packages/web/{routes,middleware,validators}`, `scripts/check-ast-boundaries.mjs`.
- **In-Scope / Out-of-Scope:** *In:* Core ports, JSON Schema validation (`additionalProperties: false`), xử lý phân tách header `X-CSRF-Token` theo principal cho các route dual-auth mà **không sửa `openapi.json`** (`RT-03`: chạy sau bước nhận diện principal ở `WP-03` để không chặn nhầm `SERVICE_TOKEN` trên `validateImport`/`confirmImport`/`retryImportRows` khi vắng `X-CSRF-Token`, đồng thời vẫn ép buộc `X-CSRF-Token` `32..128` ký tự cho mọi write dùng cookie `kgx_sid` kể cả `createBulkImport`), `P10` safe error envelopes, redacted logger (`timestamp, severity, requestId/jobId, module, action, duration, code`), route-inventory guard (`0` Estimator routes theo `OD-01=C`, `0` `/lab/*`, `0` HTTP `DELETE` lead). *Out:* Không dùng `worker.ts` cũ, không tự sửa `openapi.json`, không thêm Estimator/Path 2 routes.
- **Steps:** (1) Khởi tạo workspace TS pinned versions (không dùng `latest`); (2) Viết port interfaces + principal-aware OpenAPI schema/header validator; (3) Viết AST import-graph gate (`NFR-08`) + route-inventory check (`DOD-L2-07`) + PII-canary logger.
- **Acceptance Criteria:** `tsc --noEmit` `0` lỗi; `0` vi phạm `NFR-08` AST boundary; `0` PII trong logs/errors; route inventory khớp đúng `39` OpenAPI ops + `5` SSR routes (`0` route Khái toán); `verify-normative-sources.mjs` giữ `PASS` (`DOD-L1-01..05`).
- **Test-First:** *RED:* AST test bắt cross-adapter import, schema test reject extra property & unauthorized route (`/estimates`, `DELETE /admin/leads/:id`), test validator không reject `serviceToken` thiếu `X-CSRF-Token` nhưng reject `kgx_sid` thiếu `X-CSRF-Token`. *GREEN:* Implement ports/validator pass `100%`.
- **Test Cases:** Positive (`39` schema shapes, dual-auth import header validation); Negative (extra property `422`, malformed JSON `400`, PII canary trong error log, forbidden estimator/delete-lead route `404`); Security (stack trace/SQL redaction `500`).
- **Commands dự kiến:** `npm run typecheck`, `npm run lint`, `node scripts/check-ast-boundaries.mjs`, `npm test`, `node scripts/verify-normative-sources.mjs`.
- **Expected Evidence:** Typecheck/AST receipt, schema & route-inventory receipt (`NEW APPLICATION LOCAL`).
- **Risks & Blockers:** Bundle size/cold-start vượt `10ms` nếu dùng thư viện schema quá nặng (ưu tiên pre-compiled/lightweight validator).
- **Rollback / Stop Condition:** Rollback cục bộ từng package; không tự bỏ `additionalProperties: false` và không sửa `openapi.json`.

#### `WP-02`: `DEL-03` Migration Governance (`REVIEW → OWNER APPROVAL → CONTROLLED APPLICATION`), `RT-01` CLI Storage Gate & D1 Adapter
- **Mục tiêu:** Thực thi nghiêm ngặt cổng quản trị migration `DEL-03` tách bạch 3 bước (`REVIEW → OWNER APPROVAL → CONTROLLED APPLICATION`), trình phân xử phương án lưu trữ `plan`/`confirmCode`/`nonce` của Cron `T2` (`RT-01` — **`OWNER_DECISION_REQUIRED`**), và xây dựng D1 `batch()` adapter + `transaction_assertions` + `expectedRevision` mà không làm trôi canonical baseline hay tạo SSOT cạnh tranh.
- **Source Traceability:** `SDD §D.1–D.3` · `TDD §B.5, §D.1–D.3, §E.11, §E.12, §M` · `SoW §2.4, §4, §5, §6.5, DEL-03, §9` · `DoD DOD-L1-03, DOD-L3-01, DOD-L3-02, DOD-L3-07` · `ADR 2026-11-16 §1, §9`.
- **Hiện trạng & Phân loại Chính xác Các File SQL/Migration:**
  1. `docs/contracts/schema.sqlite.sql` (`v2.1.0`, `22` bảng, SHA-256 ghim cứng trong `verify-normative-sources.mjs`): **CANONICAL SCHEMA (`LOCKED`)** — giữ nguyên tuyệt đối, cấm sửa.
  2. `docs/contracts/migrations/M-2.0.0-to-2.1.0-business-mvp.sql` (`version=2`, `project_services`, `leads.interested_service/admin_note`, atomic rebuild `import_batches` + `import_rows` với `PRAGMA foreign_keys=ON`): **CANONICAL UPGRADE MIGRATION (`APPROVED DESIGN SYNC`)** — giữ nguyên tuyệt đối, cấm ghi đè.
  3. `sandbox-lab/readiness/migrations/M-next-readiness-001.sql`, `-002-approved-profile.sql`, `-003-full-readiness.sql`: **READINESS MIGRATIONS (`PROPOSED`)** — chỉ mới `VERIFIED ON COPY` trên SQLite local; bản gốc trong `sandbox-lab/` phải giữ nguyên làm bằng chứng lịch sử.
- **Điểm Quyết định Thiết kế Cần Chốt Tại Cổng `DEL-03` (`RT-01` — `OWNER_DECISION_REQUIRED` trước `WP-08`):**
  - `TDD §E.12:507–509` yêu cầu Cron `T2` thực thi D1 `batch()` có `transaction_assertions` kiểm tra *"plan còn hạn và chưa dùng, mã xác nhận đúng"* và *"ghi nhận nonce đã dùng để chống replay"*, nhưng `schema.sqlite.sql` và `M-next-readiness-001..003.sql` hiện chưa có bảng riêng cho `planId`/`confirmCode`/`expiresAt`/`nonce`. **Plan tuyệt đối không tự chọn phương án hay tự sửa SQL**, mà đưa **2 phương án** vào cổng `WP-02A/B` (`DEL-03`) để Independent Reviewer (`Claude Opus 5.5`) đánh giá và `ProjectOwner` quyết định trước khi code `WP-08`:
    - *Phương án `RT-01A` (Không thêm bảng — Dùng namespace trên bảng canonical `command_receipts`):* Mã hóa tách biệt `scope = 'cli-plan'` (`idempotency_key = planId`, `request_fingerprint = sha256(confirmCode || ':' || expiresAt || ':' || receiptCode)`, `result_id = leadId`, `created_at = expiresAt`), `scope = 'cli-plan-used'` (`idempotency_key = planId`) và `scope = 'cli-nonce'` (`idempotency_key = nonce`) ngay trên `command_receipts` (`schema.sqlite.sql:244–251`), kiểm tra nguyên tử bằng `transaction_assertions` mà không cần mở CR thêm bảng.
    - *Phương án `RT-01B` (Migration bổ sung có duyệt — `M-next-readiness-004`):* Thiết kế bảng chuyên biệt có cột/CHECK tường minh (`ops_inbox_plans`, `ops_inbox_nonces`), chỉ được tạo và áp dụng nếu Owner phê duyệt Change Request bằng văn bản tại `WP-02B` (`SoW §4, §9`).
- **Inputs & Dependencies:** `WP-01`; các file SQL ở trên; hạn mức `Claude Opus 5.5` được Owner giữ riêng cho lượt review độc lập `DEL-03` (`MODEL_SWITCH_REQUIRED`) và phê duyệt văn bản của `ProjectOwner`.
- **Files/Modules dự kiến:**
  - *Giữ nguyên bất biến:* `docs/contracts/schema.sqlite.sql`, `docs/contracts/migrations/M-2.0.0-to-2.1.0-business-mvp.sql`, `sandbox-lab/readiness/migrations/M-next-readiness-001..003.sql`.
  - *Chỉ tạo sau khi có phê duyệt văn bản của Owner ở `WP-02B` (`SoW §7 DEL-03, §9`, `DOD-L3-01`):* Các bản readiness được duyệt + `manifest.sha256` trong `docs/contracts/migrations/` (theo đúng quyết định của Owner cho `M-001..003` và `RT-01`, tuyệt đối không ghi đè file cũ).
  - *Tạo ở `WP-02C` (Application Layer):* `packages/core-ts/adapters/d1/{batch-runner.ts,migration-runner.ts,audit-writer.ts}` (runner đối chiếu trực tiếp SHA-256 với file canonical đã duyệt — **cấm** nhân bản nội dung SQL tự sửa tay trong `packages/` gây cạnh tranh SSOT).
- **In-Scope / Out-of-Scope:** *In:* Quy trình 3 bước `WP-02A` → `WP-02B` → `WP-02C`; đánh giá 2 phương án `RT-01A/B` và ràng buộc `CHECK` 5 giá trị của `maintenance_checkpoints.task_kind` (`RT-04`); `db.batch()` + `transaction_assertions`; `""` cho `NOT NULL` strings; `[]`/`null` cho `json_valid`; atomic audit writer (`DOD-L3-07`). *Out:* **Cấm** tự động chuyển `PROPOSED` → `APPROVED`, **cấm** tự chọn `RT-01A` hay `RT-01B` khi chưa có quyết định của Owner, **cấm** mặc định sao chép/ghi đè `docs/contracts/migrations/`, **cấm** chạy `PRAGMA WAL`/`busy_timeout` hoặc `DROP TABLE + reseed` trên D1 (`TDD §D.2`).
- **Steps (Phân tách 3 Giai đoạn Có Cổng Khóa):**
  1. **`WP-02A` — `REVIEW` (Read-Only 7-Point Independent Audit + `RT-01` Evaluation):** Dừng worker phase và thực hiện `MODEL_SWITCH_REQUIRED` sang `Claude Opus 5.5` để kiểm toán độc lập `M-next-readiness-001..003.sql` đủ `7` điểm `TDD §E.11`: (1) không trùng/xung đột `schema.sqlite.sql v2.1.0` & `M-2.0.0-to-2.1.0-business-mvp.sql`; (2) FK/CHECK/enum khớp `TDD` (`4` `job_type`, `lease_until`, `5` giá trị `maintenance_checkpoints.task_kind` `RT-04`, và các mã `last_error` mới tại `TDD §M:954`); (3) chỉ mục khớp predicate & chi phí `rows_written` (`<= 50.000`/ngày); (4) tương thích D1 (`foreign_keys=ON`, không `PRAGMA` tắt FK, apply atomic); (5) chạy lại an toàn trên cả fresh DB và DB đang có dữ liệu `v1`/`v2`, có phương án backup/rollback, `0` destructive cleanup; (6) triggers append-only/immutable (`G1–G4`, `CR-RG-03`, ledger `<= 1KiB` `0` PII) khớp `P01–P12` + đánh giá so sánh 2 phương án `RT-01A` vs `RT-01B` cho `T2`; (7) xuất biên bản review độc lập kèm SHA-256 từng file.
  2. **`WP-02B` — `OWNER APPROVAL` (`DEL-03` Mandatory Gate + `OWNER_DECISION_REQUIRED` cho `RT-01`):** Trình biên bản 7 điểm và so sánh `RT-01A/B` lên `ProjectOwner`. **HALT** chờ phê duyệt văn bản của Owner (`SoW §9`) chốt: (i) duyệt `M-next-readiness-001..003` (cùng các mã `TDD §M:954`) và (ii) chọn chính thức `RT-01A` hoặc `RT-01B`. Chỉ thực hiện đúng thao tác promote + `manifest.sha256` được Owner ký duyệt và chạy lại `verify-normative-sources.mjs` (`0` drift trên `15` file ghim cứng).
  3. **`WP-02C` — `CONTROLLED APPLICATION` (D1 Adapter & Checkpointed Migration Execution):** Triển khai D1 `batch()` adapter, single migration lock (`TDD §D.2`), `readiness_migration_checksums`, `transaction_assertions` (gồm check `existing_ledger_bounds` của `M-002` và `cutover_gates` của `M-003`), và kiểm chứng đầy đủ trước/sau migration trên Miniflare D1 local rồi mới tới D1 staging cô lập (sau khi đã snapshot backup trước migration).
- **Acceptance Criteria:** Biên bản `DEL-03` đủ 7 điểm từ Reviewer độc lập + phê duyệt văn bản của Owner (bao gồm quyết định chốt `RT-01`); SHA-256 checksum khớp `100%` trước/sau; dữ liệu trước/sau migration (`v1` import rows, projects, media, leads) bảo toàn `100%` (`0` lỗi `PRAGMA foreign_key_check`); `transaction_assertions` rollback toàn bộ `batch()` khi predicate sai; `409 REVISION_CONFLICT` khi đụng độ `2` tab; diễn tập rollback/restore về snapshot trước migration thành công.
- **Test-First:** *RED:* Test chặn runner khi lệch SHA-256 hoặc chưa mở gate `DEL-03`; test `M-002` fail-closed khi có ledger `> 1024B`; test `maintenance_checkpoints` reject `task_kind` lạ (`RT-04`); concurrency test `2` tab sửa cùng project; assertion failure rollback toàn bộ `batch()`. *GREEN:* D1 adapter & controlled migration runner pass trên fresh DB + populated upgrade DB.
- **Test Cases:** Positive (fresh install `22` canonical + approved readiness tables; upgrade `v2.0.0 -> v2.1.0 -> readiness` bảo toàn `v1` batch); Negative (tampered SQL checksum abort, stale revision `409`, `NULL` vào `body_document`, `PRAGMA` cấm trên D1, invalid `task_kind`); Recovery (restore snapshot khi giả lập lỗi giữa chừng cutover).
- **Commands dự kiến:** `npm test -- d1-persistence-migrations`, `node scripts/verify-normative-sources.mjs`.
- **Expected Evidence:** Biên bản `DEL-03` 7-point review (`Opus`) + văn bản Owner sign-off (`DEL-03` + `RT-01`) + `manifest.sha256` + Pre/Post Migration Data & Rollback Receipt.
- **Risks & Blockers:** Khác biệt hành vi `batch()`/`PRAGMA` trên D1 remote so với SQLite local; quyết định `OWNER_DECISION_REQUIRED` cho `RT-01` và các mã safe code mới trong `M-001` (`TDD §M:954`) tại `WP-02B`.
- **Rollback / Stop Condition:** Nếu `WP-02A` có bất kỳ điểm `FAIL` hoặc chưa có chữ ký Owner ở `WP-02B` → giữ nguyên `M-next-readiness-001..003 = PROPOSED`, **cấm** chạm `docs/contracts/migrations/`, **cấm** apply lên D1 staging/prod và **cấm** bắt đầu `WP-08`. Khi apply trên D1 có dữ liệu sẵn phải có snapshot backup trước khi chạy; lỗi assertion/cutover → dừng ở `cutover_gates='LOCKED'` và khôi phục từ snapshot.
- **Owner Approval Gate:** **Cổng bắt buộc `DEL-03` + Quyết định `RT-01` (`WP-02B`)** trước khi promote readiness migrations và trước khi mở `WP-08`.

---

### Phase 2 — Identity, Access & Edge Security Boundaries (`DEL-02`, `DEL-05`)

#### `WP-03`: Cloudflare Access JWT/JWKS, `kgx_sid`, Principal-Split CSRF/Origin (`RT-03`), Service Token (`OD-02=B`) & Rate Limits (`P12` / `M1`–`M2`)
- **Mục tiêu:** Bảo vệ toàn diện Admin UI, Bulk Import API (`serviceToken`), phân tách chính xác cơ chế CSRF/Origin giữa **Human Admin Session** và **Service Token** mà không sửa `openapi.json` (`RT-03`), và bảo vệ lớp edge `/media/*` + content routes kèm `audit_entries` (`DOD-L3-07`).
- **Source Traceability:** `DDD DR-A01, DV-22, DV-26` · `TDD §B.8, §C.2, §E.9, P10–P12, §OWASP #2–#3, #6` · `SoW SOW-F08` · `DoD DOD-L2-08, L3-03, L3-04, L3-07` · `ADR TD-02`.
- **Inputs & Dependencies:** `WP-01`, `WP-02`; kiểm thử component/local chạy bằng Mock JWKS (`NEW APPLICATION LOCAL`), kiểm thử staging (`DOD-L2-08`/`DOD-L4-02`) cần Cloudflare Access app + IdP MFA + Service Token allowlist thật.
- **Files/Modules dự kiến:** `packages/core-ts/auth/{access-jwks.ts,service-token.ts,session.ts}`, `packages/web/middleware/{auth.ts,csrf-origin.ts,rate-limit.ts}`.
- **In-Scope / Out-of-Scope:** *In:*
  - Access JWT/JWKS (`TTL 5m`, `2` refresh/m, `2s` deadline, `64KiB`, `8` keys, `30s` skew, `subject` allowlist);
  - Cookie `kgx_sid` (`HttpOnly; Secure; SameSite=Lax`, SHA-256 hash trong `sessions`, `30m`/`12h`);
  - **Phân tách CSRF & `Origin` theo Principal (`RT-03`, giữ nguyên `openapi.json`):**
    1. *Principal `HUMAN_ADMIN` (xác thực bằng cookie `kgx_sid`):* Bắt buộc kiểm tra `X-CSRF-Token` khớp `sessions.csrf_hash` (hoặc pre-auth CSRF với `POST /api/v1/auth/login`) **VÀ** `Origin` khớp đúng origin tin cậy trên **100% thao tác ghi (`POST`/`PUT`/`PATCH`/`DELETE`), bao gồm cả `POST /api/v1/admin/imports/bulk` (`createBulkImport`)** dù `openapi.json:1523` không khai báo tham số `Csrf` (`TDD §OWASP #3:772`, `DOD-L3-03`).
    2. *Principal `SERVICE_TOKEN` (`CF-Access-Client-Id` + `CF-Access-Client-Secret` + `Cf-Access-Jwt-Assertion` khớp `service_token_id` allowlist, hoàn toàn không có cookie):* Chỉ cho phép trên đúng `8` import ops (`importTemplate`, `listImports`, `createBulkImport`, `getImport`, `getImportRows`, `validateImport`, `confirmImport`, `retryImportRows`); chặn cứng `403 ACCESS_FORBIDDEN` nếu gửi kèm cookie `kgx_sid` (anti-mixed-session) hoặc gọi ngoài `8` ops; vì xác thực bằng header tường minh (không có ambient browser cookie hay dòng `sessions`), middleware không kiểm `sessions.csrf_hash`/`Origin` trình duyệt và cho phép gọi `validateImport`/`confirmImport`/`retryImportRows` không cần `X-CSRF-Token`;
  - `audit_entries` cho `login`/`logout`/revoke; `P12` (`3/10m`, `10/d` lead; `60/m`, `10/10s` read) & `M1`/`M2` `/media/*`.
  - *Out:* Không password nội bộ, không 4-role RBAC, không sửa `openapi.json`.
- **Steps:** (1) Implement JWKS verifier + fail-closed principal resolver (`0` test bypass adapter trong prod bundle); (2) Implement `getCsrf`/`login`/`currentAdmin`/`logout`, `Service Token` guard & principal-split CSRF/Origin middleware (`RT-03`); (3) Implement `P12` trusted-IP HMAC bucket & `M1`/`M2` config.
- **Acceptance Criteria:** `100%` endpoint `/admin/*` fail-closed khi thiếu/sai JWT; mọi write bằng `kgx_sid` (kể cả `createBulkImport`) thiếu/sai `X-CSRF-Token` hoặc sai `Origin` bị chặn `403` (`CSRF_INVALID` / `ORIGIN_FORBIDDEN`); `serviceToken` hoạt động đủ `8/8` import ops mà không cần cookie/`X-CSRF-Token`, bị chặn `403` trên `uploadImport`/ngoài cụm import và khi trộn `kgx_sid`; `P12` không vượt `L2 = 50.000` D1 writes/ngày. *(Lưu ý: `WP-03` đóng `COMPONENT/LOCAL VERIFICATION`; `DOD-L2-08` chỉ chuyển `PASS` sau khi có trace Access + IdP MFA thật trên Staging ở `WP-10`).*
- **Test-First:** *RED:* Bộ negative tests forged JWT, wrong `aud`/`iss`, `kgx_sid` gọi `createBulkImport` thiếu `X-CSRF-Token` hoặc sai `Origin`, `serviceToken` gọi `createProject`/`uploadImport`, mixed `kgx_sid + serviceToken`, và positive test `serviceToken` gọi `validateImport`/`confirmImport`/`retryImportRows` không có `X-CSRF-Token`. *GREEN:* Middleware xử lý chính xác `100%` không tạo side-effect.
- **Test Cases:** Positive (`getCsrf -> login -> logout` + `audit_entries`; `serviceToken` `8/8` ops); Negative (`forged JWT`, `revoked serviceToken`, `kgx_sid` missing CSRF on `createBulkImport` -> `403`, `workers.dev` host bypass, `10/10s` không áp nhầm lên lead); Boundary (`64KiB` JWKS, `35.000` D1 write alert `L3`).
- **Commands dự kiến:** `npm test -- auth-security`, `npm test -- rate-limit`.
- **Expected Evidence:** Local receipt negative auth/principal-CSRF/rate-limit (`NEW APPLICATION LOCAL`); live Access/MFA browser trace đối chiếu tại `WP-10`.
- **Risks & Blockers:** Khác biệt claim `common_name` vs `sub` của Access Service Token JWT thực tế; `10ms` CPU khi verify RS256 cold JWKS.
- **Rollback / Stop Condition:** Nếu JWKS/Access chưa xác minh được → fail-closed `401`/`503`, tuyệt đối không fallback local auth.

---

### Phase 3 — Publishing, Public SSR, Admin CMS & Media Pipeline (`DEL-04`, `ISSUE-03` Component)

#### `WP-04`: `5` Public SSR Routes, Project/Homepage CMS, `DESIGN.md` & Cookbook UX (`§7`)
- **Mục tiêu:** Xây dựng `5` trang SSR công khai, API public filter (`category + ServiceCode`, signed cursor), Admin CMS, tuân thủ 100% `DESIGN.md` & `WCAG 2.2 AA`.
- **Source Traceability:** `SDD §C.1–C.3, §K` · `DDD DR-P01..09, DR-H01, DV-01..07, DV-21..23` · `TDD §A.3, §C.1–C.3, §E.1, §E.6` · `DESIGN.md §1–7` · `SoW SOW-F01, SOW-F02, DEL-04` · `DoD DOD-L2-01, L2-02, L2-03, L2-09, L3-07`.
- **Inputs & Dependencies:** `WP-01`, `WP-02`, `WP-03`; `design-system/tokens.json` & `DESIGN.md`.
- **Files/Modules dự kiến:** `packages/core-ts/{publishing,homepage}/`, `packages/web/{ssr,admin-ui,public-assets}/`.
- **In-Scope / Out-of-Scope:** *In:* SSR `/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug` (`Cache-Control: no-store`, đọc được khi tắt JS, Hero không lazy-load, comparator accessible), `previewProject` (`noindex`), `sitemap`/`robots`, Admin CRUD + `publish`/`unpublish` (`DR-P02`, `acknowledgeUrlChange`) + `audit_entries` (`publish`, `unpublish`, đổi `slug`, sửa `homepage`), `5` homepage sections (Hero `slides`, Contact `zaloUrl` + `mapUrl`), `DESIGN.md §7` plain Vietnamese UX copy (`0` jargon, `0` emoji, 1-CTA modal). *Out:* Không `/dich-vu/:slug`, không Khái toán (`OD-01=C`), không hard-delete Project, không redirect table.
- **Steps:** (1) Implement domain `Project` & `HomepageSection` + coordinators; (2) Render SSR HTML + light JS (comparator, filter `category + service`, slideshow); (3) Build Admin CMS views dùng chung tokens `design-system/tokens.json` và chạy kiểm định `DESIGN.md` (trên cả `kgx-app/` lẫn `packages/web`) + `axe-core`.
- **Acceptance Criteria:** `100%` Hard Gates `DESIGN.md` PASS (`0` `font-mono`/`font-serif`, `0` tiền tố số, `0px` radius, `82px` header, `1420px`, `96px/64px`); `0` vi phạm `WCAG 2.2 AA`; SSR đọc đủ khi tắt JS; `DRAFT -> 404`; `unpublish` vướng Hero -> `409 HOMEPAGE_REFERENCE_CONFLICT`.
- **Test-First:** *RED:* Playwright test tắt JS (`javaScriptEnabled: false`), test `DRAFT` leakage `404`, test `DR-P02` thiếu `ServiceCode`/gallery, test `DESIGN.md` anti-pattern scanner trên `packages/web`. *GREEN:* Implement SSR & CMS pass `100%`.
- **Test Cases:** Positive (`category + ServiceCode` intersection, slug update + `acknowledgeUrlChange`); Negative (`unpublish` hero without replace `409`, XSS rich-text `422`, comparator thiếu 1 phía bị ẩn); A11y (keyboard comparator, contrast `>= 4.5:1`).
- **Commands dự kiến:** `npm test -- publishing-ssr`, `cd kgx-app && npm run verify`, `npm run test:ds:prod`, `npx playwright test`.
- **Expected Evidence:** Playwright SSR/a11y report + `DESIGN.md` Hard Gate receipt (prototype + production) + UX copy review (`DESIGN.md §7`).
- **Risks & Blockers:** Cold-start SSR rendering > `10ms` nếu dùng framework nặng (giữ Hono JSX/template nhẹ).
- **Rollback / Stop Condition:** Nếu vi phạm `DESIGN.md` hoặc lộ `DRAFT` → chặn merge/staging.

#### `WP-05`: Media Pipeline (`R2` Private + `Images` Binding), Streaming Multipart & `ISSUE-03` Component-Level Guards
- **Mục tiêu:** Triển khai upload ảnh `20MB` streaming, sinh `4` biến thể WebP `q80` (`<= 8MB`, đặt chỗ `52MB`), private gateway `PublicReferencePolicy`, và **kiểm chứng cấp thành phần (`COMPONENT VERIFICATION`)** cho lifecycle/ref-reset của `ISSUE-03` (chưa đóng `ISSUE-03` vì còn phụ thuộc `WP-06`, `WP-09` Cron `T3/T4` và `WP-10` Cloud Staging).
- **Source Traceability:** `SDD §B.6, §E.3` · `DDD DR-M01..04, DV-07, DV-25` · `TDD §E.6–E.7, §E.10, P05–P07, §M C1.1` · `SoW SOW-F03` · `DoD DOD-L2-05, L3-05`.
- **Inputs & Dependencies:** `WP-02` (đã qua `DEL-03` cho các bảng `asset_generations`, `gc_candidates`, `asset_work_pins`), `WP-03`, `WP-04`; Miniflare R2 + Image adapter local cho `COMPONENT VERIFICATION` (binding `R2` + `Images` thật sẽ kiểm chứng full-cloud tại `WP-10`).
- **Files/Modules dự kiến:** `packages/core-ts/media/{multipart-stream.ts,pipeline.ts,gateway.ts,gc-domain.ts}`, `packages/core-ts/adapters/{r2-media.ts,cf-images.ts}`.
- **In-Scope / Out-of-Scope:** *In:* Magic bytes + decode check (`JPEG`/`PNG`/`WebP` tĩnh, `<= 20.000.000B`, `<= 40MP`, `<= 16.384px`), xóa EXIF/GPS, immutable R2 keys, `4` variants trước `READY`, gateway check `PublicReferencePolicy` (`no-store`), `UPLOAD`/`IMAGE` work pins, và domain/SQLite/Miniflare component tests cho các ca ref-reset cục bộ của `ISSUE-03` (`GC-01..04, 06, 07, 10..13`; các ca phụ thuộc `IMPORT` pin `GC-05` và `backup_asset_pins` `GC-08, 09` chạy với test fixture ở mức unit, chờ tích hợp thật ở `WP-09`). *Out:* Không public bucket `r2.dev`, không route public cho original, **cấm tuyên bố đóng `ISSUE-03` hay `DOD-L2-05 = PASS` tại `WP-05`**.
- **Steps:** (1) Implement streaming multipart parser (`P05–P07` byte/header/timeout caps); (2) Implement `Images` binding adapter + R2 storage reservation `52MB`; (3) Implement gateway `PublicReferencePolicy` + `gc-domain.ts` (logic mark/sweep dùng cho Cron `T3` ở `WP-09`); (4) Chạy `COMPONENT VERIFICATION` cho upload guards, gateway và ref-reset triggers trên Miniflare local.
- **Acceptance Criteria (`COMPONENT VERIFICATION` ONLY):** Dừng stream ngay khi vượt `20.000.000B` (`413`); ảnh động/SVG/polyglot bị reject (`415`); EXIF/GPS = `0`; draft-only media trả `404`; component tests xác nhận `project_media`/`homepage_media_refs`/`UPLOAD` work-pin reset đúng `unreferenced_since` và từ chối attach khi `DELETING` (`MEDIA_REFERENCE_INVALID`). **`ISSUE-03` bắt buộc giữ trạng thái `OPEN`** chuyển tiếp sang `WP-09` (Cron integration) và đóng cuối cùng tại `WP-10` (Real Cloud D1 + R2).
- **Test-First:** *RED:* Stream bomb `20.000.001B`, SVG XSS disguised as `.jpg`, attach while `DELETING`, unreferenced reset when swapped on homepage/project. *GREEN:* Parser + pipeline + gateway + local ref-reset pass.
- **Test Cases:** Positive (JPEG/PNG/WebP -> 4 WebP `READY`); Negative (animated WebP, `> 40MP`, `16.385px`, `10s` idle timeout); Boundary (`day7 - 1ms` vs `day7` trên domain clock local).
- **Commands dự kiến:** `npm test -- media-component`.
- **Expected Evidence:** Media multipart/gateway/ref-reset component receipt (`COMPONENT VERIFICATION — NEW APPLICATION LOCAL`; `ISSUE-03 = OPEN`).
- **Risks & Blockers:** `128MB` isolate RAM & `10ms` CPU khi parse multipart `20MB` + invoke `Images` binding thật (sẽ xác nhận trên Cloud ở `WP-00B`/`WP-10`).
- **Rollback / Stop Condition:** Lỗi lưu R2/DB không được mark `READY`; tuyệt đối không đánh dấu đóng `ISSUE-03` khi chưa có Cron `T3/T4` (`WP-09`) và D1/R2 thật (`WP-10`).

---

### Phase 4 — Content Import, Inquiry, Notifications (`HIGH-3` / `ISSUE-02` Component) & Path 1 CLI (`DEL-01`, `DEL-02`)

#### `WP-06`: CSV v2 (`24` cột), Automated Bulk JSON API (`createBulkImport`, `OD-02=B`) & `IMPORT` Work Pins
- **Mục tiêu:** Triển khai `9` Import operations (Admin UI `uploadImport` + `8` ops cho `serviceToken`), `template_version=2` (`24` cột), R2 source persistence + checksum, `Idempotency-Key` scoped theo principal qua `command_receipts.scope`, và gắn/nhả `asset_work_pins` (`owner_type='IMPORT'`) phục vụ `GC-05` (`ISSUE-03`).
- **Source Traceability:** `SDD §D.4, §E.4` · `DDD DR-C01..04, DV-17..19, DV-26` · `TDD §C.2, §E.1–E.2, §M C1.1 (GC-05)` · `SoW SOW-F04` · `DoD DOD-L2-04, L2-08, L3-03, L3-04, L3-07` · `projects-import-v1.csv v2`.
- **Inputs & Dependencies:** `WP-02`, `WP-03` (`RT-03` principal-split CSRF/Origin), `WP-05`; `schema_version IN (1,2)` trong `import_batches`.
- **Files/Modules dự kiến:** `packages/core-ts/import/{csv-v2-parser.ts,bulk-import.ts,ssrf-fetch.ts,row-processor.ts}`.
- **In-Scope / Out-of-Scope:** *In:* Từ chối upload `v1` mới (`400 UNSUPPORTED_TEMPLATE_VERSION`), giữ batch `v1` cũ đọc được; quote-aware CSV (`<= 5MiB`, `<= 500` dòng, chống formula injection); `createBulkImport` lưu JSON source vào R2 + verify checksum trước `validate`/`confirm`/recovery; `Idempotency-Key` scoped theo namespace `command_receipts.scope` (`bulk-import:token:<service_token_id>` tách biệt hoàn toàn với `bulk-import:admin:<admin_id>`); kiểm tra quyền sở hữu batch (`serviceToken` chỉ đọc/thao tác batch có đúng `service_token_id` của mình); gắn `asset_work_pins` (`IMPORT`) cho ảnh tham chiếu trong batch đang sống; SSRF-safe fetch ảnh CSV ngoài write tx; tạo `DRAFT` mới + ghi `audit_entries` khi `confirm`. *Out:* Không import ZIP, không overwrite bài cũ, không auto-publish.
- **Steps:** (1) Implement CSV v2 parser & validator; (2) Implement `createBulkImport` + R2 source checksum verification + principal-namespaced `command_receipts`; (3) Implement `validateImport`/`confirmImport`/`retryImportRows` + `IMPORT` work-pin lifecycle + SSRF-safe image fetcher (`20s`, `<= 3` redirects, chặn private/link-local/IPv6/DNS rebinding).
- **Acceptance Criteria:** `9/9` Import ops khớp OpenAPI `v2.1.0` & quy tắc `RT-03` (`kgx_sid` gọi `createBulkImport` bắt buộc `X-CSRF-Token` + `Origin`; `serviceToken` gọi `validateImport`/`confirmImport`/`retryImportRows` hoạt động không cần cookie/`X-CSRF-Token`); `serviceToken` A không đọc/replay được batch/idempotency của token B hay của Admin; preview hết hạn `24h` trả `409 IMPORT_PREVIEW_EXPIRED`; `100%` SSRF private/metadata URL bị chặn; `IMPORT` work pin giữ và reset grace đúng cho ảnh trong batch.
- **Test-First:** *RED:* Cross-token idempotency replay, `kgx_sid` gọi `createBulkImport` thiếu CSRF (`403`), `serviceToken` gọi `validateImport` không có `X-CSRF-Token` (`202`), `v1` upload `400`, `501` rows `413`, SSRF `302 -> 127.0.0.1`, crash giữa `confirm` tạo `2` batch, gắn/tháo `IMPORT` work pin (`GC-05` component). *GREEN:* Pass toàn bộ matrix.
- **Test Cases:** Positive (`500` rows valid, partial row failure + `retryImportRows`, `serviceToken` `8/8` ops); Negative (CSV `=CMD|...`, missing R2 source object, checksum mismatch, cross-principal batch access `403`/`404`); Boundary (`5MiB`, `500` rows, `24h` TTL, `196` gallery / `200` placements).
- **Commands dự kiến:** `npm test -- import-bulk-ssrf`.
- **Expected Evidence:** Receipt `9/9` Import ops + cross-token idempotency + dual-auth CSRF (`RT-03`) + SSRF negative test receipt (`NEW APPLICATION LOCAL`).
- **Risks & Blockers:** R2 timeout khi ghi/đọc source bulk JSON; worker CPU khi parse `500` dòng CSV.
- **Rollback / Stop Condition:** Batch `INVALID` tuyệt đối chặn `confirm`; crash không được tạo duplicate `Project`.

#### `WP-07`: Lead Capture, Honeypot, Tombstone-Aware Inbox (`RT-06`), Unified `HIGH-3` Provenance (`RT-02`) & `ISSUE-02` Component Verification
- **Mục tiêu:** Triển khai `submitLead` (`interestedService`), honeypot `NOTIFICATION_SUPPRESSED`, Admin Inbox (`adminNote <= 500`) **tự động ẩn ngay Lead đã tombstone hoặc quá hạn `12` tháng (`RT-06`)**, Resend outbox (`P04`), thiết lập **một cơ chế provenance duy nhất (`contact-email-last-error.ts`) cho mọi thao tác ghi `background_jobs.last_error` (`HIGH-3` / `RT-02`)**, và thực hiện **`COMPONENT VERIFICATION`** cho `ISSUE-02` (chưa đóng `ISSUE-02`).
- **Source Traceability:** `SDD §E.2, §E.3a` · `DDD DR-I01..06, DR-N01, DV-08..10, DV-20, DV-24` · `TDD §E.3, §E.3a, §E.7, §E.8, P04, §H.3, §M C1.2 & M.4` · `SoW SOW-F05, SOW-F06` · `DoD DOD-L2-06, L3-07, L3-08`.
- **Inputs & Dependencies:** `WP-02` (`DEL-03` duyệt `lead_deletion_requests`, `lead_suppressions`, `provider_intents`, `provider_attempts`, `G1–G4`), `WP-03`; Mock Resend fault-injector cho `COMPONENT VERIFICATION` (live `Resend` sẽ kiểm chứng tại `WP-10`).
- **Files/Modules dự kiến:** `packages/core-ts/inquiry/{submit-lead.ts,inbox.ts}`, `packages/core-ts/notification/{resend-adapter.ts,contact-email-last-error.ts,outbox-service.ts}`, `scripts/check-high3-provenance.mjs`.
- **In-Scope / Out-of-Scope:** *In:*
  - SĐT `^\+84[35789][0-9]{8}$`, `public_receipt_code` độc lập UUID (`<= 80` chars), atomic `leads + background_jobs`, honeypot `website` (`FAILED`/`NOTIFICATION_SUPPRESSED` + `LEAD_NOTIFICATION_SUPPRESSED` audit + `0` gọi Resend + `409` retry), `adminNote <= 500` (cấm lọt email/log/audit);
  - **Ẩn ngay Lead bị Tombstone hoặc Hết hạn Retention trong Inbox (`RT-06`):** Do `leads.status` chỉ nhận `('NEW','PROCESSED')`, mọi truy vấn đọc/ghi của Inbox (`listLeads`, `getLead`, `setLeadStatus`, `retryNotification`) **bắt buộc** gắn điều kiện lọc `NOT EXISTS (SELECT 1 FROM lead_deletion_requests d WHERE d.lead_id = leads.id)`, `NOT EXISTS (SELECT 1 FROM lead_suppressions s WHERE s.lead_id = leads.id)` và chưa quá hạn retention `12` tháng từ `created_at` (`getLead`/`setLeadStatus` trả `404 NOT_FOUND`; `retryNotification` trả `409 NOTIFICATION_NOT_RETRYABLE` / `404`), bảo đảm Lead biến mất khỏi Inbox tức thì mà không lộ trong cửa sổ chờ `<= 7` ngày xóa vật lý;
  - **Cơ chế Provenance Thống nhất Duy nhất cho `background_jobs.last_error` (`HIGH-3` / `RT-02`):** Gom toàn bộ quy tắc chuyển đổi `last_error` của `CONTACT_EMAIL` vào **duy nhất module `contact-email-last-error.ts`** (kèm đúng một D1 statement helper độc quyền được phép ghi cột `last_error` cho `CONTACT_EMAIL`), bao phủ đủ `5` nhánh nguồn gốc hợp lệ toàn hệ thống:
    1. *Honeypot suppression (`submitLead`):* `'NOTIFICATION_SUPPRESSED'`;
    2. *Lead deletion / expiry suppression (`T2` CLI xóa Lead & `T3` quá hạn `12m`):* `'LEAD_DELETED_SUPPRESSED'`;
    3. *Allowlisted explicit provider 4xx (`400/401/403/404/422` có body lỗi xác định):* `'PROVIDER_REJECTED_400' .. 'PROVIDER_REJECTED_422'`;
    4. *Ambiguous runtime, Cron & restore transitions (`408/409/429/5xx`, timeout/network-reset/lost-response, `T1` hết cửa sổ `23h`/reclaim `CALL_STARTED` [`R-17`], `T4`/restore hủy `CALL_STARTED` [`R-16`], và `T3` ngày `90` mang sang job [`R-14`]):* `'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW'`;
    5. *Unstarted day-90 retention carry (`T3` ngày `90` khi `first_attempt_at IS NULL` [`R-18`]):* `'NOTIFICATION_NOT_STARTED'`;
  - Predicate `retryNotification` (`TDD §M:941–951`) và component tests cho `R-01..18` & `G1–G4`.
  - *Out:* Không `lead_estimates` active ở MVP (`OD-01=C`), không tự gửi lại email khi đổi `NEW <-> PROCESSED`, **cấm tuyên bố đóng `ISSUE-02` hay `DOD-L2-06 = PASS` tại `WP-07`**.
- **Steps:** (1) Implement `submitLead` & tombstone/retention-filtered `inbox.ts` (`RT-06`); (2) Implement `contact-email-last-error.ts` (`RT-02` unified provenance cho cả HTTP, Cron `T1/T2/T3`, và restore `T4`); (3) Viết AST/SQL static audit script `check-high3-provenance.mjs` (cấm mọi câu SQL `INSERT`/`UPDATE` chạm `background_jobs.last_error` của `CONTACT_EMAIL` bên ngoài helper độc quyền của `contact-email-last-error.ts`) + chạy component fault-injection tests.
- **Acceptance Criteria (`COMPONENT VERIFICATION` ONLY):** `check-high3-provenance.mjs` PASS (`0` điểm ghi `last_error` ngoài `contact-email-last-error.ts`); Lead bị đánh dấu trong `lead_deletion_requests`/`lead_suppressions` hoặc quá hạn `12` tháng biến mất ngay khỏi `listLeads` và trả `404` trên `getLead`/`setLeadStatus` (`RT-06`); component fault-injection pass `100%` (bao gồm cả `NOTIFICATION_NOT_STARTED` `R-18` và `R-16/17`); `0` PII/`adminNote` trong logs/email/`safe_change_summary`. **`ISSUE-02` bắt buộc giữ trạng thái `OPEN`** chuyển tiếp sang `WP-09` và đóng tại `WP-10`.
- **Test-First:** *RED:* Static check bắt trực tiếp câu SQL ghi `last_error` ở file bất kỳ ngoài `contact-email-last-error.ts`; test Lead có dòng `TOMBSTONED` hoặc `created_at = now - 12m - 1s` vẫn lọt vào `listLeads`/`getLead`; fault-injection `408`/`409`/`429`/`500`/timeout làm rò `PROVIDER_REJECTED_*` hoặc cấp new idempotency key; test rò `adminNote` vào email/audit. *GREEN:* Toàn bộ pass đúng invariant.
- **Test Cases:** Positive (honeypot suppress, valid `422` allowlisted, active lead visible); Negative (`408/409/429/500`, tombstoned/expired lead `404` in Inbox, `FK=OFF` tamper guard, `409 concurrent_idempotent_requests` vs `invalid_idempotent_request`); Boundary (`adminNote` `500` vs `501` chars, `12m - 1ms` vs `12m`, `P04` `70/d` & `23h` stop).
- **Commands dự kiến:** `npm test -- inquiry-notification-component`, `node scripts/check-high3-provenance.mjs`.
- **Expected Evidence:** `HIGH-3` unified provenance static report + tombstone Inbox filter receipt + component fault-injection receipt (`COMPONENT VERIFICATION — NEW APPLICATION LOCAL`; `ISSUE-02 = OPEN`).
- **Risks & Blockers:** Phản ứng thực tế của Resend trên mạng thật với `Idempotency-Key` ở `408`/`409`/`422` (`RUNTIME UNVERIFIED` tới `WP-10`).
- **Rollback / Stop Condition:** Khi quota `P04` chạm trần hoặc trạng thái `UNKNOWN` → dừng gửi mới (`503 CAPACITY_EXHAUSTED` / `MANUAL_REVIEW`), **không** làm mất Lead; không đóng `ISSUE-02` trước `WP-10`.

#### `WP-08`: Path 1 Internal Signed CLI Lead Deletion (`Ed25519` + R2 `ops-inbox` + Cron `T2` Handler)
- **Mục tiêu:** Xây dựng CLI TypeScript ký số Ed25519 phía Owner và logic xử lý `ops-inbox` cho Cron `T2` thực hiện `plan`/`apply` xóa Lead & `adminNote` bền vững theo đúng phương án lưu trữ `RT-01` được duyệt tại `DEL-03`.
- **Source Traceability:** `SDD §E.7, §E.12` · `DDD DR-I06, DV-24` · `TDD §E.12, P01–P03` · `SoW SOW-F05, DEL-01, DEL-07` · `DoD DOD-L2-06, L3-07, L3-08` · `ADR 2026-11-16`.
- **Inputs & Dependencies:** **`WP-02B` hoàn tất quyết định `OWNER_DECISION_REQUIRED` cho `RT-01` (`RT-01A` dùng `command_receipts` hoặc `RT-01B` dùng `M-next-readiness-004` được duyệt cùng `DEL-03`)**, `WP-07` (`contact-email-last-error.ts` & Inbox tombstone filter); Ed25519 keypair test cho local (Owner public key thật + R2 `ops-inbox` bucket thật kiểm chứng tại `WP-10`).
- **Files/Modules dự kiến:** `packages/cli-delete/` (Owner CLI), `packages/core-ts/ops-inbox/{verify-ed25519.ts,deletion-processor.ts}`.
- **In-Scope / Out-of-Scope:** *In:* Lookup chỉ bằng `receiptCode`; verify Ed25519 + TTL `<= 15m` + anti-replay nonce theo đúng thiết kế `RT-01` đã được Owner ký ở `WP-02B`; handler `T2` dùng `transaction_assertions` ghi `lead_deletion_requests` (`TOMBSTONED`) + `lead_suppressions` (ẩn ngay khỏi Inbox theo `RT-06`), xóa sạch `adminNote`/nullable PII và tối thiểu hóa PII trên payload job/`UNKNOWN` thông qua `contact-email-last-error.ts` (`LEAD_DELETED_SUPPRESSED`, tuân thủ `RT-02`); ghi deletion ledger `<= 1KiB` (`0` PII) & `audit_entries` `LEAD_DELETION_REQUESTED` (+ audit đổi/thu hồi khóa CLI); hard-delete `<= 7d`. *Out:* **Cấm** tự chọn phương án lưu `plan`/`nonce` khi chưa qua `WP-02B`, **cấm** mở `DELETE /api/v1/admin/leads/{id}` (Path 2 `NOT APPROVED`).
- **Steps:** (1) Xây dựng `packages/cli-delete` sinh payload ký Ed25519 đẩy lên `ops-inbox`; (2) Xây dựng `deletion-processor.ts` theo phương án `RT-01` đã duyệt, gọi `contact-email-last-error.ts` (`RT-02`) và gắn vào Cron `T2` ở `WP-09`; (3) Viết đủ 11 test cases theo `TDD §E.12` + kiểm tra ẩn ngay trên Inbox (`RT-06`) & `check-high3-provenance.mjs`.
- **Acceptance Criteria:** `11/11` ca kiểm thử CLI Ed25519 PASS ở mức local/adapter; replay nonce/plan cũ, chữ ký giả, sai `confirmCode` hoặc hết hạn `> 15m` bị reject trong `transaction_assertions`; ngay sau `apply`, Lead trả `404` trên Admin Inbox (`RT-06`); `adminNote` & PII bị xóa sạch (`0` trong email/audit/ledger); `check-high3-provenance.mjs` giữ PASS (`RT-02`); không tồn tại HTTP `DELETE` lead route.
- **Test-First:** *RED:* Replay nonce cũ, dùng lại `planId` lần 2, sai `confirmCode`, chữ ký giả, payload hết hạn > `15m`, sai `receiptCode`, lỗi D1 giữa batch, thử đọc lại Lead trên Inbox ngay sau `apply`. *GREEN:* Reject/rollback an toàn; valid request ẩn Lead ngay và ghi ledger `<= 1KiB`.
- **Test Cases:** Đủ 11 ca `TDD §E.12` + `DV-24` PII-canary sau xóa Lead + Inbox immediate-hide (`RT-06`).
- **Commands dự kiến:** `npm test -- cli-ed25519-deletion`, `node scripts/check-high3-provenance.mjs`.
- **Expected Evidence:** Local receipt `11/11` ca `TDD §E.12` + Inbox tombstone visibility receipt + bản thảo Runbook xóa Lead CLI (`DEL-07`).
- **Risks & Blockers:** Chưa chốt `RT-01` tại `WP-02B` (`OWNER_DECISION_REQUIRED`); `C-06` CPU `<= 10ms` khi verify Ed25519 trong Cron `T2` trên Workers Free.
- **Rollback / Stop Condition:** Chưa có quyết định `RT-01` của Owner tại `WP-02B` → **STOP**, không triển khai `WP-08`; sai chữ ký/nonce → từ chối ngay, giữ nguyên DB.

---

### Phase 5 — Background Cron (`T1–T4`), Security Lab, Cloud Staging & Release Readiness (`DEL-05`, `DEL-06`, `DEL-07`)

#### `WP-09`: `4` Staggered Cron Triggers (`T1–T4`), Strict Checkpoint/Stateless Retention (`RT-04`), Backup/DR (`BM-09`) & `ISSUE-02/03` Integration Verification
- **Mục tiêu:** Lắp ghép hoàn chỉnh `4` Cron Triggers độc lập lệch phút (`<= 1` external unit/tick), retention tự động tuân thủ nghiêm `CHECK` constraint của `maintenance_checkpoints` (`RT-04`) và cơ chế provenance thống nhất (`RT-02`), backup D1 + R2 `14d` rolling + synchronous `1`–`1` digest email, diễn tập restore `BM-09`, và hoàn tất **`INTEGRATION VERIFICATION` toàn trình cho `ISSUE-02` (`R-01..R-18`) & `ISSUE-03` (`GC-01..GC-13`)**.
- **Source Traceability:** `SDD §E.8` · `TDD §E.7–E.8, P01–P03, P08–P09, §H.3–H.4, BM-09, §M C1.1–C1.2` · `SoW §6.4, DEL-06, DEL-07` · `DoD DOD-L3-02, L3-07, L3-08, L4-03, L4-06` · `ADR 2026-11-16`.
- **Inputs & Dependencies:** `WP-04`, `WP-05`, `WP-06`, `WP-07`, `WP-08` hoàn tất.
- **Files/Modules dự kiến:** `packages/web/scheduled/{t1-dispatcher.ts,t2-ops-inbox.ts,t3-retention-gc.ts,t4-backup-digest.ts}`, `packages/core-ts/recovery/{backup.ts,restore-replay.ts}`, `docs/runbooks/`.
- **In-Scope / Out-of-Scope:** *In:*
  - `T1` Dispatcher (`1m`, `page 10`, `1` external unit, lease fencing `lease_until <= now`, dừng auto-retry ở `23h`, chuyển `CALL_STARTED` hết cửa sổ `23h`/reclaim [`R-17`] sang `EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW` qua `contact-email-last-error.ts` [`RT-02`], `0` gọi provider cho honeypot qua nhiều tick);
  - `T2` `ops-inbox` (`WP-08` processor + ledger export);
  - `T3` Retention & GC:
    - **Tuân thủ cứng `maintenance_checkpoints.task_kind` (`RT-04`):** Chỉ sử dụng đúng `5` giá trị trong `CHECK` đã duyệt `('LEDGER_EXPORT','LEAD_DELETE','GC_MARK','GC_SWEEP','LEASE_RECLAIM')` (`M-001:91`); **tuyệt đối không** ghi bất kỳ `task_kind` nào ngoài 5 giá trị này. Các tác vụ dọn theo tuổi (`12m` lead expiry detection, `7d` terminal CSV/import & expired `asset_work_pins`, `90d` purge `provider_attempts` -> `provider_intents` -> completed/resolved `background_jobs`, `365d` `audit_entries`) thực thi bằng truy vấn chỉ mục không trạng thái theo lô nhỏ (`WHERE <timestamp_col> <= :cutoff ORDER BY <timestamp_col> ASC, id ASC LIMIT :chunkSize`);
    - Mang outcome ngày `90` (`R-13, R-14, R-18` gồm `'NOTIFICATION_NOT_STARTED'`) và suppression hết hạn `12m` (`'LEAD_DELETED_SUPPRESSED'`) sang `background_jobs.last_error` **chỉ thông qua `contact-email-last-error.ts` (`RT-02`)** dưới guards `G1–G4`; ẩn ngay Lead quá hạn `12m` khỏi Inbox (`RT-06`) trước khi hard-delete `<= 7d`; escalate `UNKNOWN` chưa giải quyết;
  - `T4` Backup + checkpoint + `backup_asset_pins` + `1`–`1` digest email (`0` KV; `45d` Bucket Lock chỉ trên Prod, Staging unlocked) + `restore-replay.ts` (chuyển `CALL_STARTED -> CANCELLED` [`R-16`] kèm ghi `EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW` qua `contact-email-last-error.ts` [`RT-02`], replay deletion ledger, thu hồi `sessions`).
  - *Out:* Không dùng KV, không thêm giá trị `task_kind` ngoài `CHECK` constraint, không vượt `5` Cron slots/account (`C-09`), **vẫn giữ `ISSUE-02` và `ISSUE-03` = `OPEN` cho tới khi pass trên Cloudflare D1/R2/Resend thật ở `WP-10`**.
- **Steps:** (1) Implement & nối 4 scheduled entrypoints `T1–T4` + `restore-replay.ts` dùng chung `contact-email-last-error.ts` (`RT-02`) và giới hạn `5` `task_kind` (`RT-04`); (2) Chạy suite **`INTEGRATION VERIFICATION`** fake-clock xuyên suốt `WP-04..WP-09` cho **trọn bộ `13/13` ca `GC-01..GC-13`** và **trọn bộ `18/18` ca `R-01..R-18`** + chạy lại `check-high3-provenance.mjs` trên toàn repo; (3) Chạy local DR drill `BM-09` + hoàn thiện bộ runbooks (`DEL-07`).
- **Acceptance Criteria (`INTEGRATION VERIFICATION`):** Fake-clock retention PASS đủ mốc `7d/30d/90d/12m/365d` với `0` lỗi `CHECK` trên `maintenance_checkpoints` (`RT-04`) và Lead hết hạn `12m` ẩn ngay khỏi Inbox (`RT-06`); `check-high3-provenance.mjs` PASS trên toàn bộ `packages/` kể cả `T1–T4` & `restore-replay.ts` (`RT-02`); **`13/13` ca `GC-01..GC-13` và `18/18` ca `R-01..R-18` + `G1–G4` PASS end-to-end với scheduler `T1–T4` tích hợp**; local `BM-09` restore sai digest/rollback → fail-closed, `0` replay email cũ; bộ catalog `audit_entries` (`DOD-L3-07`) đạt `100%` actions & `0` PII. (`ISSUE-02/03` giữ nhãn `OPEN` tới `WP-10` Bước `2A`).
- **Test-First:** *RED:* Thử ghi `task_kind` lạ vào `maintenance_checkpoints` (`RT-04`), thử ghi trực tiếp `last_error` trong `t3-retention-gc.ts`/`restore-replay.ts` bị `check-high3-provenance.mjs` bắt (`RT-02`), `T3` ngày `90` xóa `provider_attempts` khi chưa mang outcome (bị `G1/G2` chặn), sweep ảnh đang giữ bởi `IMPORT` pin (`GC-05`)/`backup_asset_pins` (`GC-08`), restore bỏ sót `R-16`. *GREEN:* Toàn bộ `T1–T4` + restore + `GC-01..13` + `R-01..18` + provenance check pass đồng bộ.
- **Test Cases:** Full `GC-01..GC-13`, full `R-01..R-18`, fake-clock `7d/30d/90d/12m/365d` (`RT-04`, `RT-06`), lease reclaim fencing (`BM-07/08`), `BM-09` tamper digest/rollback, `DOD-L3-07` full audit catalog + PII-canary.
- **Commands dự kiến:** `npm test -- cron-retention-dr`, `npm test -- issue02-issue03-integration`, `node scripts/check-high3-provenance.mjs`.
- **Expected Evidence:** `ISSUE-02` (`18/18`) & `ISSUE-03` (`13/13`) Integrated Scheduler Receipt + Whole-Repo `HIGH-3` Provenance Receipt + Retention & Audit Catalog Receipt (`INTEGRATION VERIFICATION — NEW APPLICATION LOCAL`).
- **Risks & Blockers:** R2 Class A/B operations (`C-08`: `<= 700k`/`7M`) khi liệt kê/copy backup `2.000+` ảnh; CPU mỗi tick `T1–T4 <= 10ms` trên Cloud thật.
- **Rollback / Stop Condition:** Backup/digest lỗi → cảnh báo kênh độc lập; sai digest khi restore → fail-closed, tuyệt đối không mở traffic.

#### `WP-10`: Docker `workerd` Security Lab, Ephemeral Cloud Staging (`2A` Security/Cloud Closure & `2B` Undistorted SLO `RT-05`), `ASVS 5.0.0 L2` & Exact `32`-Criteria DoD Gate
- **Mục tiêu:** Thực thi kiểm thử bảo mật offline trong Docker `workerd`, sau đó chạy **`REAL CLOUD RUNTIME VERIFICATION`** trên Cloudflare Ephemeral Staging để **đóng dứt điểm `ISSUE-02` & `ISSUE-03`**, đo chính xác `BM-01..11` mà **không bị `P12` rate limit làm sai lệch số liệu và tuyệt đối không đưa bypass bảo mật vào bản Production (`RT-05`)**, và nghiệm thu theo **đúng công thức `32` tiêu chí của `DEFINITION_OF_DONE.md v1.0.4`**.
- **Source Traceability:** `SDD §F, §H.2` · `TDD §G.1–G.2 (đặc biệt d.583), §H.1–H.5a, §OWASP, §M, §N` · `SoW DEL-05, DEL-06, DEL-07` · `DoD §1–9 (DOD-L1-01..DOD-L5-04, tổng 32 tiêu chí)`.
- **Inputs & Dependencies:** `WP-00..WP-09` hoàn tất; `DOCKER-WORKERD-SECURITY-TEST-LOGIC.md`; đầy đủ Cloud bindings thật (`R2` `media`/`recovery`/`ops-inbox`, `Images`, `Access + IdP MFA` + `Service Token`, `Resend` + digest mailbox) cho Bước 2; Privacy Notice + dữ liệu/bản quyền ảnh thật từ Owner cho `DOD-L5-02`.
- **Files/Modules dự kiến:** `docker/security-lab/` (chỉ tạo khi triển khai), `scripts/staging-benchmark/` (harness đo `BM-01..11` tách biệt khỏi prod bundle), `reports/asvs-5.0.0-matrix.md`, `reports/KGX-GO-NOGO.md` *(chỉ cập nhật thành `GO` khi có chữ ký Owner)*.
- **In-Scope / Out-of-Scope:** *In:*
  - *Bước 1 (`INTEGRATION / SECURITY LAB` — Offline):* SAST/SCA/`gitleaks`/`semgrep`/AST/`HIGH-3` + Docker `workerd` cô lập (Mock JWKS/Resend/SSRF + ZAP/Nuclei + fault-injection `R-01..18`/`GC-01..13` + PII-canary).
  - *Bước 2 (`REAL CLOUD RUNTIME VERIFICATION` — Ephemeral Cloudflare Staging tách 2 lượt `2A` & `2B` theo `RT-05`, Cleanup `100%`):*
    1. **Lượt `2A` — Bản Build Production Nguyên bản (`APP_ENV='production'` trên bindings Staging cô lập, `0` override):** Kiểm chứng end-to-end với `D1`, `R2`, `Images`, `Access + IdP MFA`, `Resend` và `4` Cron `T1–T4` thật; cưỡng chế nguyên trạng `P12` theo `CF-Connecting-IP` thật + kiểm tra âm bản `429 RATE_LIMITED` (`DOD-L3-04`) và kiểm tra fail-closed `GATE-7` (`503 UNSAFE_AUTH_COMPOSITION` nếu cố truyền biến cấu hình staging override vào `APP_ENV='production'`, `DOD-L3-03`); **chạy xác nhận runtime cuối cùng để đóng `ISSUE-03` (D1 triggers + R2 GC + pins) và `ISSUE-02` (D1 `G1–G4` + `HIGH-3` + live Resend idempotency/`4xx`/`429`/timeout)**; chạy `BM-02`, `BM-03`, `BM-04`, `BM-07..11` (gồm `BM-09` full-cloud DR & `BM-10` runbook drill).
    2. **Lượt `2B` — Đo Tải Cao SLO Không Nhiễu `P12` & Không Bypass Production (`BM-01`, `BM-05`, `BM-06` theo `TDD §G.2:583`, `RT-05`):** Để `BM-05` (`5` leads/s × `60s` = `300` leads) và `BM-01`/`BM-06` (`20` VUs × `10m`) không bị chặn giả `429` khi bắn từ ít IP nhưng **vẫn giữ nguyên chi phí ghi/đọc D1 thực tế của `rate_limit_windows` và không nhúng bất kỳ bypass nào vào code Production**, thực thi theo thứ tự ưu tiên: **(i)** phát tải từ pool IP phân tán kiểm soát sao cho mỗi IP luôn dưới ngưỡng `P12` (`<= 2` leads/`10m` trên `>= 150` IP cho `BM-05`; `<= 50` reads/phút cho `BM-01`) ngay trên bản build Production của Lượt `2A`; **hoặc (ii)** nếu hạ tầng phát tải không có đủ `>= 150` IP thật, triển khai một Worker benchmark tạm thời độc lập (`kgx-bench-*`) nạp adapter phân vùng `bucket_key` theo định danh VU ký HMAC chỉ dùng cho harness `scripts/staging-benchmark/` (**vẫn thực thi đầy đủ mọi câu SQL `rate_limit_windows` trên D1, không tắt rate limiter**), trong khi entrypoint/bundle Production tuyệt đối không import adapter này (kiểm tra cơ học bằng AST/bundle grep + `GATE-7`). Kết thúc Bước 2 xóa sạch `100%` tài nguyên tạm của cả `2A` và `2B`.
  - *Bước 3 (Ma trận `ASVS 5.0.0 L1/L2` & Pre-Sign-off Audit `DOD-L5-01..03`):* Hoàn thiện ma trận `ASVS 5.0.0 L2` (`7` nhóm `TDD §OWASP`); chuyển lượt `MODEL_SWITCH_REQUIRED` sang `Claude Opus 5.5` để kiểm toán độc lập `DOD-L5-01`; kiểm tra nội dung thật & Privacy Notice của Owner (`DOD-L5-02`).
  - *Bước 4 (`DOD-L5-04` — Owner `Production GO` Gate):* Trình toàn bộ hồ sơ để `ProjectOwner` quyết định ký `GO`.
  - *Out:* **Cấm** chạy scanner/fuzzing lên URL public Cloudflare; **cấm** đưa code/cờ tắt rate-limit hay synthetic IP header vào bundle Production (`RT-05`); **cấm** tự đổi `NOT_APPLICABLE` thành `PASS`; **cấm** tự chuyển `Production = GO` hoặc sửa `productionEnabled = true` khi chưa có chữ ký Owner.
- **Công thức Nghiệm thu DoD Chính xác (`DEFINITION_OF_DONE.md v1.0.4` — Tổng `32` Tiêu chí, Không False PASS):**
  - Tập trạng thái hợp lệ đơn trị cho mỗi tiêu chí: `{ PASS, FAIL, BLOCKED, NOT_TESTED, NOT_APPLICABLE }` (tuyệt đối không gộp `NOT_APPLICABLE` vào tử số `PASS`, không lấy kết quả `SANDBOX`/`PROTOTYPE` thay cho `Kết quả App TS Production`).
  - **1. Cổng Kỹ thuật & Vận hành của Engineering (Điều kiện hoàn tất kỹ thuật `WP-10` trước khi trình Opus & Owner):**
    - `Cấp 1 — Design & Architecture (5 tiêu chí: DOD-L1-01..05)`: `Trạng thái Tổng = 5/5 PASS` (`Kết quả App TS Production = 5/5 NOT_APPLICABLE` do là tài liệu thiết kế theo `DoD G-16`), `verify-normative-sources.mjs` exit `0`.
    - `Cấp 2–4 — Tiêu chí Ứng dụng & Cloud Áp dụng (22 tiêu chí hoạt động: DOD-L2-01..06, L2-08, L2-09; DOD-L3-01..08; DOD-L4-01..06)`: **`22/22 PASS`** ở cả `Kết quả App TS Production` và `Trạng thái Tổng` (`0 FAIL`, `0 BLOCKED`, `0 NOT_TESTED`). *(Lưu ý trong `DOD-L4-04`: `LCP <= 2.5s` và `CLS <= 0.1` bắt buộc `PASS`; riêng chỉ số phụ `INP <= 200ms` là `NOT_APPLICABLE` trước go-live theo `DoD:70`, theo dõi sau phát hành).*
    - `Cấp 2 — Tiêu chí Hoãn Hợp lệ (1 tiêu chí: DOD-L2-07 Budget Estimator theo OD-01=C)`: Giữ nguyên **`NOT_APPLICABLE`** ở cả `Kết quả App TS Production` và `Trạng thái Tổng`, kèm bằng chứng route-inventory = `0` endpoint khái toán (**cấm** tự đổi thành `PASS`).
    - *Tổng kết Cấp 1–4 (`28` tiêu chí) ở `Trạng thái Tổng`:* **`27 PASS` + `1 NOT_APPLICABLE` (`DOD-L2-07`), `0 FAIL`, `0 BLOCKED`, `0 NOT_TESTED`**.
    - `Cấp 5 Kỹ thuật Vận hành (DOD-L5-03)`: **`PASS`** (logs `0` PII `NFR-06`, cảnh báo `L3 = 70% L2`, tách biệt staging/prod, hoàn tất `BM-10` & runbooks).
  - **2. Cổng Kiểm toán Độc lập & Nội dung Pre-Release (`DOD-L5-01` & `DOD-L5-02`):**
    - `DOD-L5-01 = PASS`: Reviewer độc lập (`Claude Opus 5.5`, `MODEL_SWITCH_REQUIRED`) xác nhận trọn bộ `28` tiêu chí Cấp 1–4 đạt đúng `27 PASS + 1 NOT_APPLICABLE` trên raw receipts + SHA-256.
    - `DOD-L5-02 = PASS`: `ProjectOwner` cung cấp và duyệt Privacy Notice + dữ liệu/bản quyền ảnh thật, xóa sạch dữ liệu mẫu trên môi trường đích.
  - **3. Cổng Quyết định Phát hành Cuối cùng (`DOD-L5-04` — Thuộc thẩm quyền duy nhất của `ProjectOwner`):**
    - Chỉ khi `DOD-L5-01`, `DOD-L5-02`, `DOD-L5-03` đều `PASS` (`30 PASS + 1 NOT_APPLICABLE` + `DOD-L5-04` chờ ký), `ProjectOwner` mới xem xét (kèm rủi ro `M2` nếu chưa có Custom Domain) và ký chuyển `KGX-GO-NOGO.md` sang `GO` → khi đó `DOD-L5-04 = PASS` (tổng cuối cùng trên `32` tiêu chí DoD: **`31 PASS` + `1 NOT_APPLICABLE` [`DOD-L2-07`], `0 FAIL`, `0 BLOCKED`, `0 NOT_TESTED`**) và mới được bật `productionEnabled = true`.
- **Test-First:** *RED:* AST/bundle check bắt mọi import benchmark-bucket trong prod entrypoint (`RT-05`), `GATE-7` fail-closed `503` khi có override trong prod mode, canary leak test, SSRF/ZAP high-severity trap, `ISSUE-02/03` cloud regression trap, `BM-01/05` SLO regression. *GREEN:* `0` lỗi High/Critical, `ISSUE-02/03` đóng trên Cloud thật, `BM-01..11` đo sạch không nhiễu `429`, `22/22` tiêu chí active `L2–L4` đạt `PASS`.
- **Test Cases:** Full `39`-op conformance, `DV-01..10`, `DV-17..26`, `GC-01..13` & `R-01..18` trên Cloud Staging (`2A`), negative `429` `P12` & `GATE-7` (`2A`), undistorted `BM-01/05/06` (`2B`), `ASVS` 7 nhóm, staging cleanup verify (`Absent: true`).
- **Commands dự kiến:** `docker compose -f docker/security-lab/compose.yml up --abort-on-container-exit`, staging `2A` & `2B` runners + bundle-purity check + cleanup verify, `node scripts/verify-normative-sources.mjs`, `g8s doctor --anti-pattern-catalog`, `g8s doctor --tdd-trap-check`.
- **Expected Evidence:** Docker Security Lab receipt + Ephemeral Staging `2A` receipt (đóng `ISSUE-02/03` + `P12` `429` + `GATE-7` + prod bundle purity) + Staging `2B` `BM-01..11` histograms + `ASVS 5.0.0` matrix + Opus Audit (`DOD-L5-01`) + Owner Content/Privacy (`DOD-L5-02`) + Owner `GO` sign-off (`DOD-L5-04`).
- **Risks & Blockers:** Thiếu Privacy Notice/ảnh thật từ Owner (`DOD-L5-02`); `BM-01`/`BM-02`/`DOD-L4-03` không đạt trên gói Free; `M1` chưa có Custom Domain (phải dùng `M2` + ghi nhận rủi ro trong Go/No-Go).
- **Rollback / Stop Condition:** Bất kỳ tiêu chí nào trong `27` tiêu chí bắt buộc `L1–L4` hoặc `DOD-L5-01..03` còn `FAIL`/`BLOCKED`/`NOT_TESTED` → giữ cứng **`Production = NO-GO`**.
- **Owner Approval Gate:** **Independent Opus Review (`DOD-L5-01`) + Owner Content/Privacy Approval (`DOD-L5-02`) + Owner Ký `Production GO` (`DOD-L5-04`)**.

---

## 4. Traceability Matrix (`Requirement / Deliverable / 32 DoD Criteria → WP → Verification Tier`)

| Nguồn / Deliverable & DoD (`32` tiêu chí) | Work Package | Điều kiện Nghiệm thu & Điểm Đóng Cuối Cùng | Tầng & Nhóm Kiểm Thử Bắt Buộc |
| :--- | :---: | :--- | :--- |
| **Baseline & Contracts** (`DOD-L1-01..05`) | `WP-01`, `WP-02`, `WP-10` | Bảo toàn `5/5 PASS` ở `Trạng thái Tổng` (`NOT_APPLICABLE` ở cột App TS), `0` hash/citation drift (`15` files, `622` citations, không sửa `openapi.json`) | `verify-normative-sources.mjs` (`BASELINE ARTIFACT`) |
| `DEL-00` (`C-01..C-09`, `DOD-L4-03`, `DOD-L4-05`) | `WP-00` (`00A->00B->00C`) | Tách Account Capability vs Technical Feasibility; `CPU <= 10ms`, `RAM <= 128MB`, `<= L2`, `4` Cron slots; unavailable provider = `BLOCKED` (không giả `PASS`) | Read-Only Probe (`00A`) + Ephemeral Spike (`00B`, `REAL CLOUD`) |
| `DEL-01`, `DEL-02`, `NFR-06/08` (`DOD-L2-09`, `DOD-L3-01`, `DOD-L5-03`) | `WP-01` (+ `WP-10`) | `39` ops / `51` schemas (`additionalProperties: false`, principal-aware `Csrf` header `RT-03`), `0` AST cross-adapter, structured logs `0` PII | Unit, AST, OpenAPI Schema & Canary (`COMPONENT` -> `INTEGRATION`) |
| `DEL-03`, `RT-01` (`DOD-L3-01`, `DOD-L3-02`, `DOD-L3-07`) | `WP-02` (`02A->02B->02C`) | `REVIEW` 7-pt Opus + so sánh `RT-01A/B` (`02A`) → `OWNER APPROVAL` + chốt `RT-01` (`02B`, `OWNER_DECISION_REQUIRED`) → `CONTROLLED APP` checksum, `transaction_assertions`, rollback (`02C`) | Independent Audit (`02A`) + Migration Rebuild/Concurrency/Rollback (`02C`) |
| `SOW-F08`, `DR-A01`, `P10–P12`, `RT-03` (`DOD-L2-08`, `DOD-L3-03`, `DOD-L3-04`, `DOD-L3-07`) | `WP-03` → đóng Cloud tại `WP-10` | Access JWKS fail-closed, `kgx_sid` (`100%` write kiểm CSRF+Origin kể cả `createBulkImport`), `serviceToken` đúng `8` ops (không cookie/CSRF), `P12` + `M1`/`M2`; `DOD-L2-08` đóng ở `WP-10` | Negative Auth/Principal-Split CSRF/ServiceToken (`COMPONENT` `WP-03` → `REAL CLOUD` `WP-10`) |
| `SOW-F01/F02`, `DEL-04` (`DOD-L2-01..03`, `DOD-L2-09`, `DOD-L3-07`) | `WP-04` (+ `WP-10`) | `5` SSR routes (`no-store`, không `/dich-vu/:slug`), CMS, `DR-P02`, `DESIGN.md §1–7` & `WCAG 2.2 AA` trên cả `kgx-app/` và `packages/web` | SSR No-JS, Playwright E2E/A11y, DS Hard Gates (`COMPONENT` -> `REAL CLOUD`) |
| `SOW-F03`, `ISSUE-03`, `P05–P07` (`DOD-L2-05`, `DOD-L3-05`, `DOD-L3-08`) | `WP-05` (Comp) → `WP-09` (Int) → **`WP-10` (Đóng)** | Streaming `20MB`/`40MP`, 4 WebP `q80`, EXIF=0, `PublicReferencePolicy`; **`ISSUE-03` (`GC-01..13`):** component ref-reset (`WP-05`), nối `IMPORT` pin (`WP-06`) + Cron `T3/T4` (`WP-09`), **chỉ đóng tại `WP-10` Lượt `2A`** | Multipart/Gateway (`WP-05`) → Integrated `GC-01..13` (`WP-09`) → Live `R2+Images+D1` (`WP-10`) |
| `SOW-F04`, `OD-02=B`, `RT-03` (`DOD-L2-04`, `DOD-L2-08`, `DOD-L3-03`, `DOD-L3-04`, `DOD-L3-07`) | `WP-06` (+ `WP-09/10`) | CSV v2 `24` cols (`v1 -> 400`), `createBulkImport` R2+checksum+namespaced `command_receipts.scope`, dual-auth CSRF (`RT-03`), `IMPORT` work pin (`GC-05`), SSRF guard | Import Matrix (`DV-17..19, 26`), Dual-Auth CSRF, SSRF Negative (`COMPONENT` -> `INTEGRATION`) |
| `SOW-F05/F06`, `OD-03=B`, `HIGH-3`, `ISSUE-02`, `RT-02`, `RT-06` (`DOD-L2-06`, `DOD-L3-07`, `DOD-L3-08`) | `WP-07` (Comp) → `WP-09` (Int) → **`WP-10` (Đóng)** | `interestedService`, `adminNote <= 500`, honeypot, **ẩn ngay Lead tombstone/quá hạn `12m` khỏi Inbox (`RT-06`)**, **1 module provenance `contact-email-last-error.ts` duy nhất toàn repo (`RT-02` / `HIGH-3`)**; **`ISSUE-02` chỉ đóng tại `WP-10` Lượt `2A`** | Static Provenance `HIGH-3` + Tombstone Filter + Fault Injection (`WP-07`) → Integrated `R-01..18` (`WP-09`) → Live `Resend+D1` (`WP-10`) |
| `ADR 2026-11-16` Path 1, `RT-01` (`DOD-L2-06`, `DOD-L3-07`, `DOD-L3-08`) | `WP-02B` → `WP-08` → `WP-09` → `WP-10` | Ed25519 CLI `ops-inbox` + Cron `T2` lưu `plan`/`confirmCode`/`nonce` theo đúng phương án `RT-01` Owner duyệt ở `WP-02B`, ẩn ngay khỏi Inbox (`RT-06`), ledger `<= 1KiB`, `0` HTTP `DELETE` lead | `11` ca `TDD §E.12` + `DV-24` PII-Canary (`WP-08/09`) + Live R2 `ops-inbox` (`WP-10`) |
| `DEL-06`, `DEL-07`, `P01–P03`, `P08–P09`, `RT-04` (`DOD-L3-07`, `DOD-L3-08`, `DOD-L4-03`, `DOD-L4-06`) | `WP-09` → `WP-10` | `T1–T4` bounded (`<= 10ms` CPU), **`maintenance_checkpoints` chỉ dùng đúng `5` `task_kind` (`RT-04`)** + xóa tuổi `7d/90d/365d/12m` qua index không trạng thái, full `audit_entries`, backup `14d` + `45d` Prod lock + `1-1` digest (`BM-09`) | Fake-Clock Retention, Checkpoint `CHECK` & Integrated `GC/R` (`WP-09`) + Full-Cloud `BM-09` DR (`WP-10`) |
| `DEL-05`, `DEL-07`, `RT-05` (`DOD-L3-06`, `DOD-L4-01..06`, `DOD-L5-01..04`) | `WP-10` | Docker `workerd` Lab + Cloud Staging (`2A` Prod-Identical + `GATE-7` & `2B` Undistorted `BM-01/05/06` không bypass prod `RT-05`) + `ASVS L2`; Tech Gate `27 PASS + 1 N/A` + `L5-03` → Opus `L5-01` + Owner `L5-02` → Owner ký `GO` `L5-04` (`31 PASS + 1 N/A` / `32`) | Offline Security Lab (`INTEGRATION`) + Staging `2A`/`2B` (`REAL CLOUD`) + Opus Audit & Owner UAT |
| `SOW-F07` (`OD-01=C`) (`DOD-L2-07`) | *(Deferred — Kiểm ở `WP-01` & `WP-10`)* | Khái toán hoãn sau MVP; **giữ nguyên `DOD-L2-07 = NOT_APPLICABLE`** (cấm đổi thành `PASS`), chứng minh bằng route inventory = `0` endpoint | Route Inventory Negative Check (`WP-01`, `WP-10`) |

---

## 5. Phân tầng Bằng chứng, Cấp Kiểm chứng & Quy tắc Tính Điểm DoD (`TDD Strategy`)

| Tầng Bằng chứng / Kiểm chứng | Phạm vi & Mục đích | Giới hạn Pháp lý Nghiệm thu (Chống False PASS) |
| :--- | :--- | :--- |
| **`HISTORICAL PROTOTYPE`** | `cloudflare-worker/`, `kgx-app/` (`11` E2E + `6` DS) | Chỉ giữ tham chiếu UI/DS và cảnh báo rủi ro lịch sử; **không** tính cho `Kết quả App TS Production`. |
| **`SANDBOX`** | `EV5`, `EV6`, `EV11..14` (SQLite in-memory / JS ESM) | Chứng minh thiết kế SQL/triggers `VERIFIED ON COPY`; **không** chứng minh app TS hay D1/R2/Resend thật. |
| **`COMPONENT VERIFICATION`** | Unit, AST (`NFR-08`), Schema `39`-op, `HIGH-3` unified provenance audit, local module harness (`WP-01..WP-08`) | Xác nhận logic từng module cô lập; **cấm** dùng để đóng `ISSUE-02/03` hoặc tuyên bố `PASS` các tiêu chí phụ thuộc Cron/Cloud. |
| **`INTEGRATION VERIFICATION`** | Đa module + Scheduler `T1–T4` fake-clock (`WP-09`) + Docker `workerd` Offline Security Lab (`WP-10` Bước 1) | Xác nhận `GC-01..13`, `R-01..18`, `RT-02/04/06` chạy đúng cùng `T1–T4`, pins và restore; **vẫn giữ `ISSUE-02/03 = OPEN`** tới khi qua Cloud thật. |
| **`REAL CLOUD RUNTIME VERIFICATION`** | `WP-00B` Spike + `WP-10` Bước 2 Ephemeral Cloudflare Staging (`2A` Prod-Identical & `2B` Undistorted SLO `RT-05`) | **Điểm đóng bắt buộc duy nhất** cho `ISSUE-02`, `ISSUE-03` và `22` tiêu chí active `DOD-L2..L4` (`0` mock, `0` prod bypass, cleanup `100%`). |
| **`PRODUCTION RELEASE GATE`** | `DOD-L5-01..04` (`32` tiêu chí `DEFINITION_OF_DONE.md v1.0.4`) | Cấp 1–4 (`28` mục) phải đạt **`27 PASS + 1 NOT_APPLICABLE` (`DOD-L2-07`)**; chỉ khi `DOD-L5-01..03 = PASS` và Owner ký `DOD-L5-04 = PASS` (tổng **`31 PASS + 1 NOT_APPLICABLE`**) mới mở `Production = GO`. |

---

## 6. Risk & Gate Register + Staged Pending Owner Inputs

### A. Risk & Gate Register
1. **`HIGH` — `DEL-00` CPU `10ms` Free Limit (`C-01`, `C-06`):** `sandbox-lab` JS lịch sử từng vượt `10ms` (`p95 = 30.057ms`, `p99 = 48.132ms`). *Giảm thiểu:* Tách `WP-00A` (probe) → `WP-00B` (spike sớm trên Worker+D1 trước cả khi bật Resend/Access) → `WP-00C` (Go/No-Go); dùng Hono nhẹ + streaming thuần.
2. **`HIGH` — `RT-01` Lưu trữ `plan`/`confirmCode`/`nonce` của Cron `T2` & Cổng `DEL-03` (`OWNER_DECISION_REQUIRED` tại `WP-02B`):** `M-next-readiness-001..003.sql` chưa có bảng riêng cho trạng thái `plan`/`nonce` của Path 1 CLI (`TDD §E.12:507–509`) và chứa các mã `last_error` mới (`TDD §M:954`). *Giảm thiểu:* Đưa cả 2 phương án `RT-01A` (`command_receipts` namespace, `0` bảng mới) và `RT-01B` (`M-next-readiness-004` có CR duyệt) vào lượt review độc lập `Claude Opus 5.5` (`WP-02A`, dùng phần quota Opus được Owner giữ riêng) và trình Owner ký quyết định tại `WP-02B` trước khi mở `WP-08`; tuân thủ cứng `5` giá trị `CHECK` của `maintenance_checkpoints` (`RT-04`).
3. **`HIGH` — `ISSUE-02/03` (`OPEN`), Unified `HIGH-3` Provenance (`RT-02`) & Tombstone Inbox (`RT-06`):** `GC-05/08/09` và `R-13/14/16/17/18` đi xuyên nhiều WP và Cron `T1–T4`. *Giảm thiểu:* Khóa mọi thao tác ghi `background_jobs.last_error` của `CONTACT_EMAIL` (HTTP, Cron, restore, deletion) vào duy nhất `contact-email-last-error.ts` kiểm tra bằng `check-high3-provenance.mjs` (`RT-02`), lọc ẩn tức thì Lead tombstone/quá hạn `12m` trên Inbox (`RT-06`), chạy `INTEGRATION VERIFICATION` ở `WP-09`, và chỉ đóng `ISSUE-02/03` ở `WP-10` Lượt `2A`.
4. **`HIGH` — Cloud Account Capabilities (`R2`, `Images`, `Access`, `Resend`, `Billing` từng `403`/missing):** Chặn các cổng Full-Cloud (`DOD-L2-05/06/08`, `DOD-L4-02/05/06`). *Giảm thiểu:* Không coi provider chưa bật là `PASS` (ghi `BLOCKED`); chạy trước toàn bộ kiểm thử logic/pentest trong Docker `workerd` cô lập (`WP-10` Bước 1).
5. **`MEDIUM/CONDITIONAL` — Tương tác `RT-03` (Dual-Auth `Csrf`), `RT-05` (`P12` vs `BM-01/05` Load) & `Service Token` Claim / `Custom Domain` (`M1` vs `M2`):** Phân tách CSRF theo principal mà không sửa `openapi.json` (`RT-03`); tách Staging `2A` (prod nguyên bản + `GATE-7`) và `2B` (IP pool phân tán hoặc worker benchmark cô lập không chạm prod bundle, `RT-05`); xác minh claim `service_token_id` và áp dụng `M2` có ghi nhận rủi ro nếu chưa có Custom Domain (`TDD §E.9`).

### B. Staged Pending Owner Inputs & Decisions (`NO SECRETS IN CHAT`)
- **`STAGE 1 — Trước WP-00A/B` (Khởi động Phase 0 Spike):** Cho phép chạy read-only probe + tạo/xóa Worker & D1 tạm trên gói Free (`$0/tháng`); cung cấp ảnh chụp trang Quota/Billing `L1` nếu API billing trả `403` (`C-07`). *(Để đóng nốt lát cắt media/storage `C-01/02/08` trong `WP-00`, cần bật Free `R2` và `Cloudflare Images` trên Dashboard).*
- **`STAGE 2 — Tại WP-02B` (`DEL-03` Gate — `OWNER_DECISION_REQUIRED` cho `RT-01`):** Xem xét biên bản review độc lập 7 điểm của `Claude Opus 5.5`, ký phê duyệt văn bản cho `M-next-readiness-001..003` (kèm các mã `TDD §M:954`) **và chọn chính thức Phương án `RT-01A` (`command_receipts` namespace) hoặc Phương án `RT-01B` (`M-next-readiness-004` CR)** trước khi triển khai `WP-08`.
- **`STAGE 3 — Trước WP-08 & WP-10 Bước 2` (Full-Cloud Staging):** Public key Ed25519 của Owner (`ops-inbox`); kích hoạt đủ `3` private R2 buckets (`media`, `recovery`, `ops-inbox`), `Cloudflare Images`, `Cloudflare Access + IdP MFA` (`subject` + Service Token allowlist), `Resend` live key + SPF/DKIM/DMARC, hộp thư ngoài nhận digest, và xác nhận `Custom Domain` (`M1` hay dùng `M2`).
- **`STAGE 4 — Trước Go-Live` (`DOD-L5-02` & `DOD-L5-04`):** Văn bản **Privacy Notice**, dữ liệu công trình & xác nhận bản quyền ảnh thật, và chữ ký văn bản `Production GO`.
- **`ASSUMPTION` (Git / Worktree):** Workspace `D:\VibeCode\KGX` hiện chưa có `.git` (tuyệt đối không tự `git init` ở lượt lập plan này); trước khi vào Phase 1 implementation, đề xuất xin phép Owner khởi tạo Git để kiểm soát rollback từng WP và xuất diff chuẩn cho `Claude Opus 5.5`.

---

## 7. Deep TDD & Red-Team Plan Review Report (`ak:plan` Remediation Round 3)

### A. Tool Capability & Reviewer Identity (`AGENTS.md §4.C` & Owner Waiver)
- **AgentKit CLI (`ak 3.1.0-beta.7`):** CLI chỉ hỗ trợ `ak plan validate <dir>` cho cấu trúc thư mục `plan.md + phase-*.md`, không có CLI flags `--deep --tdd` hay subcommand `red-team` (`TOOL_CAPABILITY_UNVERIFIED` cho CLI flags) → thực thi Deep TDD Review + Adversarial Red-Team + `Whole-Plan Consistency Sweep` theo rubric của skill `ak:plan`.
- **Phân loại Reviewer & Trạng thái Độc lập:** **`SELF_REVIEW_ONLY — NOT INDEPENDENT`** (`Independent Review = PENDING`; thực hiện trên `Gemini 4 Carbon (Medium)` theo ủy quyền của Owner nhằm bảo toàn `1%` quota `Claude Opus 5.5` cho cổng bắt buộc `DEL-03` / `WP-02A`).

### B. Nhật ký Xử lý Các Đợt Review (`Finding Resolution Summary`)
- **Đợt 1 (`FINDING 01..04` — Đã đóng):** (1) Tách 3 tầng SQL & `WP-02A -> WP-02B -> WP-02C`; (2) Tách 3 cấp kiểm chứng `COMPONENT` (`WP-05/07`) → `INTEGRATION` (`WP-09`) → `REAL CLOUD CLOSURE` (`WP-10`) cho `ISSUE-02/03`; (3) Áp dụng đúng công thức `32` tiêu chí DoD (`27 PASS + 1 NOT_APPLICABLE` cho `L1–L4`; `31 PASS + 1 NOT_APPLICABLE` sau chữ ký `DOD-L5-04`); (4) Tách `WP-00A -> WP-00B -> WP-00C`.
- **Đợt 2 (`RT-01..RT-06` Adversarial Red-Team — Đã khắc phục trọn vẹn ở cấp Plan):**
  1. **`RT-01` (`HIGH` — Lưu trữ `plan`/`confirmCode`/`nonce` của Cron `T2`):** Không tự sửa schema/migration; ghi rõ 2 phương án `RT-01A` (`command_receipts` namespace) và `RT-01B` (`M-next-readiness-004` CR) vào cổng `WP-02A/B` (`DEL-03` — gắn nhãn **`OWNER_DECISION_REQUIRED`**) và khóa `WP-08` chờ quyết định này.
  2. **`RT-02` (`MEDIUM` — Unified `HIGH-3` Provenance):** Thống nhất toàn bộ thao tác ghi `background_jobs.last_error` của `CONTACT_EMAIL` (HTTP, honeypot, Cron `T1/T2/T3` gồm `R-17`/`R-18` `NOTIFICATION_NOT_STARTED`, và restore `T4` `R-16`) vào duy nhất `contact-email-last-error.ts`, kiểm tra xuyên suốt bằng `check-high3-provenance.mjs` ở cả `WP-07`, `WP-08`, `WP-09`, `WP-10`.
  3. **`RT-03` (`MEDIUM` — Phân tách CSRF/Origin theo Principal):** Khóa rõ mọi write dùng cookie `kgx_sid` (kể cả `createBulkImport`) bắt buộc `X-CSRF-Token` + `Origin`, còn `SERVICE_TOKEN` (không cookie, khóa cứng `8` import ops) không áp kiểm tra `sessions.csrf_hash` và không bị chặn nhầm trên `validateImport`/`confirmImport`/`retryImportRows`, giữ nguyên `openapi.json`.
  4. **`RT-04` (`MEDIUM` — `maintenance_checkpoints` `CHECK` Constraint):** Cấm dùng `task_kind` ngoài đúng `5` giá trị đã duyệt trong `M-001:91`; các bước xóa theo tuổi (`7d`/`90d`/`365d`/`12m`) chạy truy vấn chỉ mục không trạng thái theo lô nhỏ.
  5. **`RT-05` (`MEDIUM` — Đo `BM-01`/`BM-05`/`BM-06` không nhiễu `P12` & `0` Prod Bypass):** Tách Staging thành Lượt `2A` (bản build prod nguyên bản kiểm `P12` `429` + `GATE-7` + đóng `ISSUE-02/03`) và Lượt `2B` (IP pool phân tán dưới ngưỡng `P12` hoặc worker benchmark cô lập vẫn giữ nguyên tải D1 `rate_limit_windows`, kiểm tra cơ học `0` code bypass trong prod bundle).
  6. **`RT-06` (`LOW` — Ẩn tức thì Lead Tombstone / Hết hạn `12m` trên Inbox):** Bắt buộc mọi query/mutation Inbox ở `WP-07` loại trừ ngay các `lead_id` trong `lead_deletion_requests`/`lead_suppressions` hoặc quá hạn `12` tháng (`404 NOT_FOUND`).

### C. Kết quả Cross-Check 14 Điểm & Whole-Plan Consistency Sweep (`14/14 PASS`)

| # | Tiêu chí Kiểm tra Bắt buộc | Trạng thái | Bằng chứng đối chiếu cụ thể trong Plan |
| :---: | :--- | :---: | :--- |
| 1 | Dependency Map `6` phases / `11` work packages nhất quán | **PASS** | Mục 2 phản ánh đúng `WP-00A/B/C`, `WP-02A/B/C` (`RT-01` -> `WP-08`), `RT-02..06`, và chuỗi `WP-05/07 -> WP-09 -> WP-10`. |
| 2 | Traceability toàn bộ `DEL-00..07` & đủ `32` tiêu chí DoD | **PASS** | Mục 4 ánh xạ đầy đủ `DEL-00..07`, `RT-01..06` và toàn bộ `DOD-L1-01..DOD-L5-04` (`32/32` tiêu chí). |
| 3 | Khóa đúng `39` OpenAPI operations và `51` schemas (`v2.1.0`) | **PASS** | Header, `WP-01`, `WP-03`, `WP-10`, Mục 4 (`additionalProperties: false`, không sửa `openapi.json`). |
| 4 | CSV v2 `24` cột & `serviceToken` đúng `8` operations (`OD-02=B`) | **PASS** | `WP-03` & `WP-06` (principal-split CSRF `RT-03`, R2 source checksum, namespaced `command_receipts.scope`). |
| 5 | Khái toán hoàn toàn `DEFERRED POST-MVP` (`OD-01=C`) | **PASS** | `WP-01`, `WP-04`, `WP-10`, Mục 4: giữ `DOD-L2-07 = NOT_APPLICABLE`, kiểm route inventory = `0` endpoint. |
| 6 | Đúng `5` public SSR routes, cấm `/dich-vu/:slug` | **PASS** | `WP-01`, `WP-04`, Mục 4 (`/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug`, `Cache-Control: no-store`). |
| 7 | `HIGH-3` là Application Gate thống nhất toàn repo (`RT-02`) | **PASS** | `WP-07`, `WP-08`, `WP-09`, `WP-10` dùng duy nhất `contact-email-last-error.ts` + `check-high3-provenance.mjs`. |
| 8 | `ISSUE-02/03` giữ `OPEN` đến đúng cổng Cloud Runtime | **PASS** | `WP-05/07` (`COMPONENT`), `WP-09` (`INTEGRATION`), chỉ đóng ở `WP-10` Bước `2A` (`REAL CLOUD RUNTIME`). |
| 9 | Migrations `PROPOSED` & `RT-01` chỉ qua cổng `DEL-03` + Owner | **PASS** | `WP-02A -> WP-02B -> WP-02C` khóa cứng review 7 điểm + quyết định `OWNER_DECISION_REQUIRED` cho `RT-01`. |
| 10 | Path 1 CLI Ed25519 giữ nguyên; Path 2 `NOT APPROVED` | **PASS** | Header, `WP-01`, `WP-08`, Mục 4 (`11` ca `TDD §E.12`, ẩn ngay trên Inbox `RT-06`, `0` HTTP `DELETE` lead). |
| 11 | TDD `RED -> GREEN -> REFACTOR` trong từng Work Package | **PASS** | Đầy đủ mục `Test-First` và `Test Cases` cụ thể (gồm cả `RT-01..06`) trong `11/11` Work Packages. |
| 12 | Mỗi acceptance criterion có evidence & phương pháp kiểm chứng | **PASS** | Đủ `Acceptance Criteria`, `Commands dự kiến`, `Expected Evidence` cho toàn bộ `WP-00..WP-10`. |
| 13 | Không dùng Sandbox/Prototype làm App PASS & `0` Prod Bypass | **PASS** | Mục 1, Mục 5 và `WP-10` (`2A`/`2B` + `GATE-7` `RT-05`) chống cả False PASS lẫn lọt test bypass vào prod. |
| 14 | Không tự thay đổi Release Verdict hay trạng thái Plan | **PASS** | Plan giữ `READY FOR OWNER REVIEW`; `Independent Review = PENDING`; hệ thống giữ cứng `Production = NO-GO`. |

- **Whole-Plan Consistency Sweep (`ak:plan` Gate):**
  - *Files reread:* `docs/plans/active/2026-11-19-kgx-business-mvp-v2.1.0-implementation-plan.md` (toàn bộ file).
  - *Decision deltas checked:* `6` (`RT-01` `T2` storage options tại `DEL-03`, `RT-02` unified `contact-email-last-error.ts`, `RT-03` principal-split CSRF/Origin, `RT-04` `5`-enum `maintenance_checkpoints` + stateless age purge, `RT-05` Staging `2A`/`2B` undistorted SLO, `RT-06` immediate tombstone/expiry Inbox filter).
  - *Reconciled stale references:* Đã cập nhật đồng bộ tên module `error-classifier.ts` cũ sang `contact-email-last-error.ts` trên toàn bộ `WP-07`, `WP-08`, `WP-09`, Mục 4 và Mục 6; không còn bất kỳ mâu thuẫn chéo nào giữa các WP.
  - *Unresolved contradictions:* **`0`** *(điểm quyết định thiết kế `RT-01A` vs `RT-01B` đã được đóng khung tường minh thành cổng `OWNER_DECISION_REQUIRED` tại `WP-02B` / `DEL-03` trước `WP-08`)*.

### D. Lệnh Kiểm chứng Thực tế & Trạng thái Thực thi
- `node D:\VibeCode\KGX\scripts\verify-normative-sources.mjs` → **`PASS`** (`exit 0`, `15` immutable files, `231` links, `622` citations, `productionEnabled: false`).
- Static SHA-256 + UTF-8 + Markdown Linter → **`PASS`** (`0` lỗi định dạng, bảng, code fence hay backtick/bold).
- `D:\VibeCode\KGX\scripts\bin\harness.exe doctor` → **`PASS`** (`exit 0`).
- `g8s doctor` → **`HEALTHY`** (`exit 0`).
- `APPLICATION TESTS` → **`NOT_RUN`** (đúng phạm vi `PLAN-ONLY REMEDIATION`).

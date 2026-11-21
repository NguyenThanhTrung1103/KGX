# PRE-STAGING SECURITY GATE — KGX (`fix/uat-security-hardening`)

- **Ngày đánh giá:** `2026-11-21`
- **Nhánh & Commit cuối đã kiểm chứng:** `fix/uat-security-hardening` @ `f042c18`
- **Kiến trúc mục tiêu:** Cloudflare Workers + Cloudflare D1 + Cloudflare R2 + Cloudflare Access/JWKS + Cloudflare Edge Security *(Docker UAT chỉ là môi trường giả lập kiểm thử trước Staging, không phải kiến trúc Production).*

---

## 1. Source Commit Cuối & Artifact Digests

| Thành phần | Giá trị xác minh |
| --- | --- |
| **Git Branch / HEAD** | `fix/uat-security-hardening` @ `f042c18` |
| **Chuỗi commit remediation** | `22a3b62` (Docker hardening + HTTP headers) → `69d4438` (Admin CSP per-request nonce + gap-closure tests) → `9baa927` (AI Memory) → `f042c18` (CSRF header + `415` test fix) |
| **Docker UAT Image Digest (`kgx-uat-kgx-workerd:latest`)** | `sha256:a86262b843e6dfe3bf88fc561743237e2d753f7693637d69a2ccec02e98de24e` (rebuilt từ `f042c18` trên `uat-lan`) |
| **Worker Bundle (`/app/dist/worker.js` trong UAT image)** | `sha256:f38e6994efb782787489468b5b3a99b2bfc3d8d04af0741b46572b734c506e7c` |
| **Production Bundle (`check:bundle`)** | `835,906` bytes raw / `114,606` bytes gzip (`PASS`, giới hạn cứng `3,000,000` B) |
| **Wrangler Staging Dry-Run (`wrangler.staging.example.toml`)** | `815.90 KiB` upload / `111.87 KiB` gzip |
| **Background Tasks** | `0` task chạy nền còn treo (các task cũ `task-930`, `task-956` đã hủy; stack `kgx-uat` trên `uat-lan` đã `down` sạch; `/opt/kdp3d` và `/srv/exam-platform` nguyên vẹn) |

---

## 2. Kết Quả Kiểm Thử & Gate Trên Commit `f042c18`

| Gate / Suite | Lệnh thực thi | Exit Code | Kết quả (PASS / FAIL / SKIPPED) | Phạm vi xác minh |
| --- | --- | :---: | --- | --- |
| **Full Verify (`tsc` + `AST` + `node --test` + `normative`)** | `npm run verify` | `0` | **188 PASS / 0 FAIL / 0 SKIPPED** (`check:ast` `41/41`, `verify-normative-sources` PASS `productionEnabled=false`) | `VERIFIED ON f042c18` |
| **Real Chromium Browser E2E** | `node --test packages/web/test/real-browser-e2e.test.ts` | `0` | **1 PASS / 0 FAIL / 0 SKIPPED** | `VERIFIED ON f042c18` |
| **Local Workerd Runtime** | `node scripts/verify-local-workerd-runtime.mjs` | `0` | **PASS** (`security-lab`, `ssr-5`, `seo-2`, `public-api`, `lead-p12-429`) | `VERIFIED ON f042c18` |
| **Docker UAT `security-runner`** | `docker compose -p kgx-uat ... run --rm security-runner` | `0` | **PASS** (`auth-401`, `forbidden-404`, `ssr-5-seo-2`, `admin-gate`, `contract-400-422`, `p12-429`) | `VERIFIED IN DOCKER UAT (f042c18)` |
| **HIGH-3 Provenance** | `node scripts/check-high3-provenance.mjs` | `0` | **PASS** (`43` files, duy nhất `contact-email-last-error.ts`) | `VERIFIED ON f042c18` |
| **Bundle Size Gate** | `npm run check:bundle` | `0` | **PASS** (`835,906` B / `114,606` B gzip) | `VERIFIED ON f042c18` |
| **Release Readiness Gate** | `npm run check:release` | `0` | **PASS** (`unimplemented: 0`) | `VERIFIED ON f042c18` |
| **TDD Trap Gate** | `g8s doctor --tdd-trap-check` | `0` | **PASS** (`0` fabricated symbols, `0` impl detail locks) | `VERIFIED ON f042c18` |
| **Wrangler Dry-Run** | `npx wrangler deploy --dry-run -c wrangler.staging.example.toml` | `0` | **PASS** (`815.90 KiB / gzip 111.87 KiB`) | `VERIFIED ON f042c18` |
| **Whitespace / Diff Check** | `git diff --check` | `0` | **PASS** | `VERIFIED ON f042c18` |

---

## 3. Phân Loại CVE Tồn Tại (`TRIVY_OS_CVE.json` — Trivy `0.76.2`)

Quét trên image `kgx-uat-kgx-workerd:latest` (`sha256:ca2ee4133a7f858f0f86a90e06b400767070ee2fcf053378b3cebfe26d66a273`, cùng base `node:24-bookworm-slim` với image `a86262b8...` vì không thay đổi `package.json`/`Dockerfile`/OS layers):

### 3.1. Debian `12.15` OS Packages (`1` Critical, `37` High — `fixed=NONE` từ Debian 12)

| CVE ID | Severity | Package(s) & Version | Upstream Fix | Reachability & Phân tích | Trạng thái |
| --- | :---: | --- | --- | --- | --- |
| `CVE-2023-45853` | **CRITICAL** | `zlib1g 1:1.2.13.dfsg-1` | `NONE` | Lỗi trong `minizip` (`zipOpenNewFileInZip4_6`). KGX Worker & Miniflare không gọi `minizip` hoặc xử lý file ZIP. | **`NOT AFFECTED`** |
| `CVE-2026-85091` | **HIGH** | `zlib1g 1:1.2.13.dfsg-1` | `NONE` | Heap overflow trong `gz_vacate()` khi đọc/ghi `.gz` stream qua `zlib` C API. Container không tiếp nhận file `.gz` untrusted vào `zlib` CLI; Worker chỉ dùng Web APIs / `workerd`. | **`MITIGATED` (UAT-only)** |
| `CVE-2026-53613`, `CVE-2026-53615`, `CVE-2026-78410` | **HIGH** (18 findings trên 6 pkg) | `util-linux`, `util-linux-extra`, `mount`, `bsdutils`, `libblkid1`, `libmount1`, `libsmartcols1`, `libuuid1` (`2.38.1-5+deb12u3`) | `NONE` | Lỗi TOCTOU/mount/DOS partition trong `mount` / `libmount`. Container chạy `USER node` (`uid=1000`), `cap_drop: ALL`, `no-new-privileges: true`, `read_only: true` — không thể gọi `mount(2)`. | **`MITIGATED` (UAT-only)** |
| `CVE-2025-6020` | **HIGH** (4 findings) | `libpam-modules`, `libpam-modules-bin`, `libpam-runtime`, `libpam0g` (`1.5.2-6+deb12u2`) | `NONE` | PAM directory traversal. Container chạy single-process `node`, không bật SSH/login/PAM service. | **`NOT AFFECTED`** |
| `CVE-2026-16742` | **HIGH** (2 findings) | `libsystemd0`, `libudev1` (`252.39-1~deb12u2`) | `NONE` | Lỗi trong `systemd-homed` signature check. Container không chạy `systemd` hay `systemd-homed`. | **`NOT AFFECTED`** |
| `CVE-2025-69720` | **HIGH** (3 findings) | `libtinfo6`, `ncurses-base`, `ncurses-bin` (`6.4-4`) | `NONE` | Lỗi buffer overflow trong `ncurses` CLI/terminfo. Không nhận untrusted terminal input trong runtime `workerd`. | **`MITIGATED` (UAT-only)** |
| `CVE-2026-41992` | **HIGH** | `gzip 1.12-1` | `NONE` | LZH decompression buffer overflow trong `gzip` CLI. Ứng dụng không gọi binary `gzip`. | **`NOT AFFECTED`** |
| `CVE-2026-54369` | **HIGH** | `libacl1 2.3.1-3` | `NONE` | Symlink traversal trong `libacl`. Container chạy `read_only: true`, `USER node`, không xử lý untrusted local filesystem ACL. | **`MITIGATED` (UAT-only)** |
| `CVE-2026-9538` | **HIGH** | `perl-base 5.36.0-7+deb12u4` | `NONE` | DoS trong `perl-Archive-Tar`. Ứng dụng không dùng Perl hay `Archive::Tar`. | **`NOT AFFECTED`** |

*Lưu ý nâng cấp base image:* `node:24-bookworm-slim` đã ở bản Debian 12.15 mới nhất; các CVE trên có `FixedVersion = NONE` ở upstream Debian 12. Không tồn tại trong Cloudflare Workers production runtime (`workerd` managed by Cloudflare).

### 3.2. Node.js Packages (`node-pkg`: `15` High — chỉ trong `devDependencies` UAT)

Kiểm tra cây phụ thuộc thực tế (`npm ls miniflare sharp undici brace-expansion`):
- `miniflare@4.20260730.0` (đã là bản mới nhất) kéo theo `sharp@0.35.2` và `undici@7.28.0` (+ `undici@6.28.0` / `brace-expansion@5.0.9` transitive).
- **Không có package nào trong số này nằm trong `dependencies` production hay trong bundle `dist/worker.js` (`815.90 KiB`).**

| Package & Version | CVEs / GHSAs | Fixed Version | Reachability & Đánh giá nâng cấp | Trạng thái |
| --- | --- | --- | --- | --- |
| `sharp@0.35.2` | `GHSA-rgj7-g3m4-5g8c` (`libheif`), `GHSA-wq5f-xc86-pv6w` (`librsvg` `CVE-2026-96889`) | `0.35.4`, `0.35.5` | `cf-images.ts` không gọi `sharp`; `media-image-guard.ts` chặn mọi file không phải JPEG/PNG/WebP tĩnh theo magic bytes. Chỉ là `devDependency` của `miniflare` (UAT-only). | **`MITIGATED` (dev-only)** |
| `undici@6.28.0`, `7.28.0` | `CVE-2026-109383`, `109829`, `109869`, `13697`, `19534`, `84961`, `87018` | `6.29.1`, `7.30.1`, `8.12.2` | Chỉ chạy trong `miniflare` test/UAT harness trên mạng `kgx-lab-net` (`internal: true`, chặn egress). Không có trong Cloudflare Worker production. | **`MITIGATED` (dev-only)** |
| `brace-expansion@5.0.9` | `CVE-2026-102276`, `CVE-2026-102278` (DoS regex/recursion) | `5.0.10`, `5.0.11` | Chỉ dùng bởi tooling/test CLI local, không nhận user input HTTP và không vào Worker bundle. | **`MITIGATED` (dev-only)** |

---

## 4. Risk Acceptance Proposal (Chờ Owner Phê Duyệt)

1. **Rủi ro #1 — Debian 12 (`node:24-bookworm-slim`) `fixed=NONE` CVEs (`1` Critical `NOT AFFECTED`, `37` High `NOT AFFECTED`/`MITIGATED`) trong Docker UAT image:**
   - **Phạm vi:** Chỉ ảnh hưởng môi trường giả lập Docker UAT nội bộ (`/opt/kgx-uat`, `internal: true`), **0%** ảnh hưởng Cloudflare Workers Production.
   - **Biện pháp giảm thiểu:** `USER node`, `cap_drop: ALL`, `no-new-privileges: true`, `read_only: true`, mạng `internal: true`, không publish port ra ngoài.
   - **Đề xuất:** Owner phê duyệt chấp nhận rủi ro có điều kiện cho phạm vi UAT nội bộ và rà soát định kỳ khi Debian/Node phát hành bản vá.
2. **Rủi ro #2 — `sharp@0.35.2`, `undici@6.28.0/7.28.0`, `brace-expansion@5.0.9` trong `devDependencies` (`miniflare@4.20260730.0`):**
   - **Phạm vi:** Test/UAT harness only; `0` bytes trong `dist/worker.js` / Wrangler upload.
   - **Biện pháp giảm thiểu:** Không dùng `sharp` để decode untrusted image; `undici` chạy trong mạng `internal: true`; không dùng `npm audit fix --force` để tránh downgrade `miniflare` gây regression.
   - **Đề xuất:** Owner phê duyệt chấp nhận tạm thời cho đến khi `miniflare` phát hành bản nâng cấp chính thức cho `sharp`/`undici`.

---

## 5. Governance Blockers (`docs/DEFINITION_OF_DONE.md`, `docs/SCOPE_OF_WORK.md`, `docs/TDD.md`)

| Blocker | Trạng thái hiện tại | Lý do chặn & Yêu cầu đóng |
| --- | :---: | --- |
| **`DEL-00`** | **OPEN / NOT_EXECUTED** | Phase 0 Spike thực nghiệm trên Cloudflare Staging (`$0/month`, `C-01..C-09`: CPU `<= 10ms`, RAM `<= 128MB`, D1 `rate_limit_windows <= 50.000/day`, `4` Cron `T1–T4`, WAF `M1`/fallback `M2`, R2 Class A/B). Chưa được phép chạy vì chưa có phê duyệt Staging từ Owner. |
| **`DEL-03`** | **OPEN (`PROPOSED`)** | Readiness migrations (`M-next-readiness-001..003`) cần biên bản Independent 7-point Review + Owner sign-off trước khi promote vào `docs/contracts/migrations/`. |
| **`CR-01`** | **PROPOSED (`CR-2026-11-20-01 r2`)** | Chính sách route-policy cho Cloudflare Free WAF (`M1`) vs D1 (`R2_LEAD_WRITE`) vs Access (`R3_ADMIN`), chưa phải normative, chưa deploy. |
| **`DOD-L5`** | **OPEN / BLOCKED** | `DOD-L5-01` (28/28 tiêu chí Cấp 1–4 trên Cloud thật + Independent Review), `DOD-L5-02` (Privacy Notice & nội dung/bản quyền thật), `DOD-L5-03` (Structured Logs `0` PII + `L3` monitoring + `BM-10` runbooks), `DOD-L5-04` (Owner ký `Production GO`). |
| **`Independent Review`** | **PENDING_MANUAL_HANDOFF** | Theo `AGENTS.md §4.C` & `AGENTS-ANTIGRAVITY_MODEL_ROUTING_FINAL_v1.1.md`, Coding Worker (`Gemini 3.8 Flash`) không được tự ký Independent Review. Cần handoff sang **Claude Opus 5.5 (Thinking)** ở turn riêng. |

---

## 6. Independent Security Review Verdict

- **Trạng thái:** **`PENDING_MANUAL_HANDOFF (MODEL_SWITCH_REQUIRED)`**
- **Lý do tuân thủ (`AGENTS.md §4.C`):** Turn hiện tại do Coding Worker thực hiện. Phiên review độc lập bằng **Claude Opus 5.5 (Thinking)** cần được kích hoạt ở turn tiếp theo (chuyển model selector sang `Claude Opus 5.5 (Thinking)`) để kiểm toán độc lập toàn bộ diff `22a3b62..f042c18`, D1 idempotency, CORS/CSRF, JWT/JWKS, CSP nonce, SSRF/validation, Docker isolation, `TRIVY_OS_CVE.json`, tính toàn vẹn test evidence, và Cloudflare architecture preservation.

---

## 7. Hạng Mục Chỉ Có Thể Kiểm Thử Trên Cloudflare Staging Thật

1. **Cloudflare Access / JWKS & MFA thật:** Xác thực token RS256 thực tế từ `<TEAM_DOMAIN>.cloudflareaccess.com`, kiểm tra policy MFA & email allowlist.
2. **Cloudflare Edge WAF / Rate Limiting (`M1`):** Hành vi thực tế của 1 rule Free-plan (`10s` window, `ip.src`) cho `/media/*` và public routes.
3. **`CF-Connecting-IP` Trust Boundary:** Xác nhận edge stripping/ghi đè header `CF-Connecting-IP` chống spoofing khi đi qua Cloudflare Proxy thật.
4. **Cloudflare D1 Bindings & Workload Limits:** Áp dụng migrations lên D1 thật, đo CPU time (`<= 10ms`), số rows written của `rate_limit_windows` so với `L2 = 50.000/day`.
5. **Cloudflare R2 Access, Lifecycle & IAM:** Kiểm tra `MEDIA_BUCKET` private binding, retention/GC `T3`, và `45d` prod lock policy.
6. **Worker Secrets & Deployment Permissions:** Quản lý `wrangler secret` (`ACCESS_ISSUER`, `ACCESS_AUDIENCE`, `CURSOR_HMAC_SECRET`, SMTP/Email, CLI Ed25519 key) và RBAC tài khoản Cloudflare.
7. **Backup / Restore, Rollback & Monitoring (`L3`):** Diễn tập `BM-10`, cảnh báo `L3 = 70% L2`, digest email.
8. **Staging vs Production Isolation:** Tách biệt hoàn toàn `kgx-staging-db` / `kgx-staging-media` / secrets / domain `staging.khonggianxanh79.io.vn` khỏi Production.

---

## 8. Staging Verdict

> **`CONDITIONAL GO — ĐANG CHẶN BỞI INDEPENDENT REVIEW & OWNER SIGN-OFF`**
> - Toàn bộ kiểm thử kỹ thuật & bảo mật trên commit `f042c18` (local `188/188`, Real Chromium E2E, `workerd` runtime, Docker UAT `security-runner`, `wrangler --dry-run`) đã đạt **100% PASS**.
> - **Điều kiện bắt buộc trước khi Owner bấm nút deploy Staging:**
>   1. Hoàn tất **Independent Security Review** bởi **Claude Opus 5.5 (Thinking)** ở turn riêng (`VERDICT: PASS / CONDITIONAL PASS`).
>   2. Owner phê duyệt **Risk Acceptance Proposal** (Mục 4).
>   3. Owner cấp phép chạy **`DEL-00` Staging Spike (`C-01..C-09`)** trên môi trường tách biệt `kgx-staging-*`.

---

## 9. Production Verdict

> **`PRODUCTION = NO-GO`** (`readinessProfile.productionEnabled === false`)
> - Tuyệt đối không mở Production khi chưa đóng đủ `DEL-00`, `DEL-03`, `CR-01`, `DOD-L5-01..04`, `BM-10` và chưa có chữ ký `Production GO` của Owner.

---

## 10. Kế Hoạch Triển Khai Staging, Rollback & Kiểm Chứng Sau Triển Khai *(Chỉ lập kế hoạch, KHÔNG tự thực thi)*

1. **Pre-Deploy Staging:**
   - Hoàn tất Independent Review (`Claude Opus 5.5 Thinking`) + Owner ký chấp thuận Risk Acceptance & `DEL-00`.
   - Tạo tài nguyên Staging cô lập (`kgx-staging-db`, `kgx-staging-media`), cấu hình `wrangler secret` và Cloudflare Access Application cho `staging.khonggianxanh79.io.vn`.
2. **Deploy & Migrate Staging:**
   - Apply canonical D1 schema (`schema.sqlite.sql`) lên `kgx-staging-db` và xác minh bảng/index.
   - `npx wrangler deploy -c wrangler.staging.toml` (sau khi có file config Staging chính thức từ `wrangler.staging.example.toml`).
3. **Post-Deploy Verification (`DEL-00` `C-01..C-09`):**
   - Kiểm tra 5 SSR routes + SEO (`robots.txt`, `sitemap.xml`), `401` khi thiếu Access JWT, `403` khi sai `Origin`/CSRF, `429` cho `POST /api/v1/public/leads`, `CF-Connecting-IP` trust, R2 upload/fetch `/media/*`, và đo CPU `<= 10ms`.
4. **Rollback Plan:**
   - Worker: `npx wrangler rollback -c wrangler.staging.toml` về version trước đó ngay lập tức.
   - D1: Khôi phục từ snapshot pre-deploy của `kgx-staging-db` (`wrangler d1 time-travel restore` / snapshot export) nếu migration gặp lỗi; xóa tài nguyên tạm nếu hủy spike `DEL-00`.

# INDEPENDENT REVIEW & BLIND-SPOT VERDICT — KGX

## Lưu ý Tuân thủ Governance (`AGENTS.md §4.C`)
- Báo cáo này được thực hiện trong **chế độ `READ-ONLY FIRST – NO AUTO FIX`** (không sửa source, không triển khai Staging/Production) để tìm các security blind spots, mô hình hóa STRIDE và đối chiếu ma trận ASVS/Authorization/Cloudflare.
- Theo `AGENTS.md §4.C` và `AGENTS-ANTIGRAVITY_MODEL_ROUTING_FINAL_v1.1.md`, phiên này vẫn cần **Independent Sign-off ở một turn riêng bằng `Claude Opus 5.5 (Thinking)`** (`MODEL_SWITCH_REQUIRED`) trước khi coi là `INDEPENDENT REVIEW` hoàn chỉnh.

---

## Trả Lời 10 Câu Hỏi Quyết Định (Final Decision)

1. **Những nhóm lỗi nào KGX chưa từng kiểm thử?**
   - `BS-01`: JWKS refresh budget exhaustion (`JWKS_MAX_REFRESH_PER_MIN = 2`) bằng `kid` giả mạo khi Access xoay khóa.
   - `BS-03`: Tăng trưởng vô hạn của bảng `rate_limit_windows` và `sessions` do thiếu cleanup trong `T3`.
   - `BS-06`: Tự động hóa CI/CD security pipeline (`.github/` chưa tồn tại).
   - `BS-07`: Race `validateImport` vs `confirmImport`, hết hạn `PREVIEW_TTL_MS` (24h), `charset=utf-16` / `X-HTTP-Method-Override`.
   - Toàn bộ hạng mục Edge/Cloud thật (`REQUIRES CLOUDFLARE STAGING`).

2. **Những nhóm nào đã kiểm tra nhưng bằng chứng chưa đủ?**
   - **Access/JWKS & MFA:** Mới kiểm chứng bằng mock JWKS/RSA; chưa kiểm chứng token/MFA/rotation thật của Cloudflare Access.
   - **Rate Limiting (`P12` / `M1`):** Mới kiểm chứng burst `429` ngắn hạn trên 1 IP; chưa kiểm chứng hạn mức `50,000 rows/day` của D1 trước public `GET` write amplification (`BS-02`).
   - **Supply Chain / CVE:** `TRIVY_OS_CVE.json` đã quét đủ, nhưng Risk Acceptance Proposal chưa có chữ ký Owner.

3. **Có finding Critical/High mới được xác nhận không?**
   - **Critical mới:** **Không** (`0` Critical mới trong app code; `CVE-2023-45853` trong Debian `zlib1g` là `NOT AFFECTED`).
   - **High mới (Blind Spots phát hiện từ phân tích code):** **2** findings:
     - `BS-01` (**High**, theoretical/code-confirmed): Unauthenticated JWKS refresh exhaustion (`Admin Lockout DoS` trong tối đa 60s khi Access xoay `kid`).
     - `BS-02` (**High**, architecture/quota): D1 Public `GET` rate-limit write amplification (`2` D1 writes mỗi public `GET`, nguy cơ cạn `50,000 rows/day` nếu thiếu WAF `M1` trên Edge).

4. **Có vấn đề nào chỉ tồn tại ở Docker?**
   - `CVE-2023-45853` (Critical, `NOT AFFECTED`) và `37` High Debian `12.15` CVEs (`fixed=NONE`), cùng `15` High `node-pkg` CVEs (`sharp@0.35.2`, `undici@6.28.0/7.28.0`, `brace-expansion@5.0.9` trong `devDependencies` của `miniflare`). Không tồn tại trong Cloudflare Workers production runtime.

5. **Có vấn đề nào ảnh hưởng Worker/D1/R2 trên Cloudflare thật?**
   - **Có:** `BS-01` (JWKS refresh lockout trên Worker), `BS-02` (D1 `50,000 rows/day` write amplification trên public `GET`), `BS-03` (`rate_limit_windows` & `sessions` không có cleanup trong `T3`), `BS-04` (`X-Forwarded-For` fallback), `BS-05` (`RECOVERY_BUCKET` fallback sang `MEDIA_BUCKET` khi thiếu binding).

6. **Top 10 security gaps đáng ưu tiên nhất là gì?**
   1. `BS-01` — JWKS `kid`-miss refresh exhaustion (`access-jwks.ts`).
   2. `BS-02` — D1 public `GET` write amplification vs `50,000 rows/day` (`rate-limit.ts` + WAF `M1`).
   3. `GOV-01` — Chưa có Independent Review riêng turn bởi `Claude Opus 5.5 (Thinking)`.
   4. `CLOUDFLARE-ACCESS` — Chưa kiểm chứng Access/JWKS/MFA thật trên Staging.
   5. `CLOUDFLARE-WAF-EDGE` — Chưa kiểm chứng `CF-Connecting-IP` & WAF `M1` trên Edge thật.
   6. `BS-05` — Thiếu `RECOVERY_BUCKET` & `OPS_INBOX_BUCKET` trong Staging config (`T4` fallback `MEDIA_BUCKET`).
   7. `BS-03` — `T3` chưa dọn `rate_limit_windows` & `sessions` hết hạn.
   8. `BS-04` — `rate-limit.ts` fallback sang `X-Forwarded-For` (client-spoofable nếu lộ origin).
   9. `BS-06` — Thiếu CI/CD security pipeline (`.github/workflows/`).
   10. `BS-07` — Thiếu test race `validateImport`/`confirmImport`, `PREVIEW_TTL_MS`, `SSR_CSP` (`object-src 'none'; base-uri 'self'`).

7. **Có cần sửa code không, hay chỉ bổ sung test?**
   - **Không có lỗi Critical exploitable phải vá gấp để chặn UAT**, nhưng **nên sửa có kiểm soát (khi Owner phê duyệt)** 4 điểm nhỏ cho Cloud Staging/Prod: `BS-01` (`access-jwks.ts`), `BS-03` (`cron-tasks.ts`), `BS-04` (`rate-limit.ts`), `BS-05` (`worker.ts` + Staging config); và bổ sung test cho `BS-07`.

8. **Có gì ngăn cản Cloudflare Staging?**
   - (a) Chưa hoàn tất **Independent Review** bằng `Claude Opus 5.5 (Thinking)` (`AGENTS.md §4.C`).
   - (b) Chưa có **Owner Approval** cho Risk Acceptance Proposal + phép chạy `DEL-00` Staging Spike (`C-01..C-09`).
   - (c) Cần điền đủ bindings (`RECOVERY_BUCKET`, `OPS_INBOX_BUCKET`, `OWNER_ED25519_PUBLIC_KEY`) khi lập `wrangler.staging.toml` thật.

9. **Những rủi ro nào cần Owner phê duyệt?**
   - Chấp nhận tạm thời `devDependencies` High CVEs (`miniflare`/`sharp`/`undici`/`brace-expansion`) và Debian 12 `fixed=NONE` CVEs trong phạm vi Docker UAT.
   - Quyết định có sửa `BS-01`/`BS-02`/`BS-03`/`BS-04`/`BS-05` trước hay trong đợt Staging `DEL-00`.

10. **UAT security verdict hiện tại có cần điều chỉnh không?**
    - **Docker UAT:** Giữ nguyên **`PASS / APPROVED FOR ISOLATED LAN UAT ONLY`**.
    - **Cloudflare Staging:** Giữ **`CONDITIONAL GO (BLOCKED BY INDEPENDENT REVIEW & OWNER APPROVAL)`**, đồng thời ghi nhận thêm 2 High blind spots (`BS-01`, `BS-02`) cần đóng hoặc xác minh trong `DEL-00` Staging Spike.
    - **Cloudflare Production:** Giữ nguyên **`NO-GO`** (`DEL-00`, `DEL-03`, `CR-01`, `DOD-L5` chưa đóng).

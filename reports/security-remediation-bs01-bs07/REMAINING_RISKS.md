# REMAINING RISKS & GOVERNANCE STATUS

1. **`RISK ACCEPTANCE REQUIRED` — Docker UAT OS & `devDependencies` CVEs:**
   - Debian `12.15` (`CVE-2023-45853` Critical `NOT AFFECTED` + `37` High `fixed=NONE`) và Node `devDependencies` (`miniflare@4.20260730.0` → `sharp@0.35.2`, `undici@6.28.0/7.28.0`, `brace-expansion@5.0.9`) chỉ tồn tại trong môi trường test/UAT Docker, `0` bytes trong production Worker bundle. Cần Owner ký Risk Acceptance Proposal.
2. **`REQUIRES CLOUDFLARE STAGING` — Các hạng mục chỉ kiểm chứng được trên Cloud thật:**
   - Cloudflare Access / JWKS & MFA thật; WAF `M1` Free-tier rate limiting; `CF-Connecting-IP` stripping trên Edge Proxy thật; D1 `100,000 rows written/day` & CPU `<= 10ms` (`DEL-00`); R2 private IAM & `45d` lock; `T2`/`T4` với bucket thật; Staging/Production isolation.
3. **`FINAL GOVERNANCE` (Chưa tự động mở Staging / Production):**
   - **Independent Review:** Cần **Claude Opus 5.5 (Thinking)** thực hiện ở turn riêng (`MODEL_SWITCH_REQUIRED`, `AGENTS.md §4.C`).
   - **Blockers giữ nguyên trạng thái:** `DEL-00`, `DEL-03`, `CR-01`, `DOD-L5` tiếp tục `OPEN`/`BLOCKED` cho đến khi có bằng chứng đóng trên Cloud thật.
   - **Production Verdict:** **`NO-GO`** (`readinessProfile.productionEnabled === false`).

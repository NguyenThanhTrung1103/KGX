# SECRETS & SUPPLY CHAIN REVIEW — KGX

| Hạng mục rà soát | Bằng chứng kiểm tra | Trạng thái | Finding / Ghi chú |
| --- | --- | :---: | --- |
| **1. Source Code & Git History** | Rà soát `packages/`, `wrangler.staging.example.toml`, `git log -n 20` | `VERIFIED` | Không phát hiện hardcoded API key, JWT secret, hay private key trong source/config (chỉ dùng placeholder `<OWNER_PROVISIONED_D1_ID>`, `<TEAM_DOMAIN>`). |
| **2. CI/CD Configuration** | Kiểm tra `.github/` | `NOT TESTED` | **GAP (`BS-06`):** Không có `.github/workflows/*` — thiếu automated verify, secret scanning và dependency audit trên PR. |
| **3. Docker Layers & Build Artifacts** | `docker/security-lab/Dockerfile`, `.dockerignore`, `a86262b8...` | `VERIFIED` | Multi-stage build loại `esbuild` khỏi runtime; `USER node`, `cap_drop: ALL`, `read_only: true`; `.dockerignore` loại `.git`, `.env*`, `reports`, `docs/ai-memory`. |
| **4. Cloudflare Deployment Tokens** | `wrangler.staging.example.toml`, `worker.ts` | `REQUIRES CLOUDFLARE STAGING` | Không có token trong repo; quyền deploy (`wrangler`) chưa kiểm chứng trên Cloudflare account thật. |
| **5. `SERVICE_TOKEN` Scope** | `auth-service.ts:149-156`, `contract-guard.ts`, `import-service.ts` | `VERIFIED` | Khóa cứng vào 8 import ops, cô lập `service_token_id` ở SQL, chặn `uploadImport` & cookie mixing. |
| **6. Local Environment & Logs / Reports** | `logger.ts` PII canary test, `HIGH-3` provenance (`43/43`), UAT reports | `VERIFIED` | Không ghi raw IP, token, password, hay secret vào logs hoặc security reports. |
| **7. Lockfile, Dependencies & SBOM** | `package-lock.json`, `SBOM_UPDATED.json` (`36` components), `npm ls` | `VERIFIED` | `package-lock.json` khóa chặt qua `npm ci`; production Worker bundle (`815.90 KiB`) không chứa `devDependencies`. |
| **8. Pending Critical / High CVEs** | `TRIVY_OS_CVE.json` (Trivy `0.76.2`) | `PARTIALLY VERIFIED` | Debian `12.15`: `1` Critical (`CVE-2023-45853` `NOT AFFECTED`) + `37` High (`fixed=NONE`, `NOT AFFECTED`/`MITIGATED` UAT-only). Node `node-pkg`: `15` High (`sharp@0.35.2`, `undici@6.28.0/7.28.0`, `brace-expansion@5.0.9`) chỉ nằm trong `devDependencies` (`miniflare@4.20260730.0`). Chờ Owner duyệt Risk Acceptance Proposal. |

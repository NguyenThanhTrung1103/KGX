# REMEDIATION CHANGELOG — `fix/security-bs01-bs07`

| File | Finding | Thay đổi tối thiểu đã thực hiện |
| --- | :---: | --- |
| `packages/core-ts/src/application/access-jwks.ts` | `BS-01` | Thêm `inflightRefresh` single-flight coalescing, `unknownKids` negative cache (`60s` TTL, cap `64`), kiểm tra `kid.length <= 128` và `signature.byteLength >= 128` trước khi force-refresh. |
| `packages/core-ts/src/application/rate-limit.ts` | `BS-04` | Thêm `trustForwardedFor = false` mặc định; khi `false`, chỉ đọc `CF-Connecting-IP` và fail-closed `DEPENDENCY_TIMEOUT` (`503`) nếu thiếu. |
| `packages/core-ts/src/application/cron-tasks.ts` | `BS-03` | Thêm bounded `DELETE ... LIMIT 500` cho `rate_limit_windows` hết hạn và `sessions` hết hạn hoặc revoked > 30 ngày trong `runT3RetentionGc`. |
| `packages/web/src/worker.ts` | `BS-04`, `BS-05` | Truyền `trustForwardedFor: false` cho `createD1RateLimiter`; bỏ fallback `RECOVERY_BUCKET ?? MEDIA_BUCKET` ở `T4`, fail-closed + log JSON an toàn khi thiếu `RECOVERY_BUCKET` (`T4`) hoặc `OPS_INBOX_BUCKET`/`OWNER_ED25519_PUBLIC_KEY` (`T2`). |
| `wrangler.staging.example.toml` | `BS-05` | Bổ sung placeholder bindings `OPS_INBOX_BUCKET`, `RECOVERY_BUCKET` và secret `OWNER_ED25519_PUBLIC_KEY`. |
| `packages/web/src/ssr/public-pages.ts` | `BS-07` | Bổ sung `object-src 'none'; base-uri 'self'` vào `SSR_CSP`. |
| `.github/workflows/security-ci.yml` | `BS-06` | Thêm GitHub Actions security & verification gate workflow (`contents: read`, không deploy). |
| `docker/security-lab/run-security-lab.mjs`, `scripts/verify-local-workerd-runtime.mjs`, `packages/web/test/phase2-reliability.test.ts`, `packages/web/test/wp03-security-hardening.test.ts` | `BS-04` | Cập nhật synthetic test harnesses gửi `CF-Connecting-IP` hoặc bật `trustForwardedFor: true` tường minh trong unit test. |
| `packages/web/test/security-bs01-bs07.test.ts` | `BS-01..07` | Thêm 4 bộ regression & quota measurement tests cho toàn bộ `BS-01..BS-07`. |

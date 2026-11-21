# PRIORITIZED SECURITY BACKLOG — KGX

| Priority | Finding ID | Hạng mục | Loại hành động | Ảnh hưởng Cloudflare Architecture |
| :---: | :---: | --- | --- | --- |
| **P1** | `BS-01` | Chống JWKS refresh exhaustion (`kid`-miss) trong `access-jwks.ts` | Sửa code nhỏ + thêm negative test (khi Owner duyệt) | Không đổi kiến trúc; tăng độ bền Access/JWKS |
| **P1** | `BS-02` | Xác minh `DEL-00` D1 write budget (`rate_limit_windows` trên public GET) & bật WAF `M1` (`CR-01`) trước khi mở traffic thật | Kiểm chứng Staging (`DEL-00`) + tinh chỉnh policy nếu vượt `L2` | Khớp đúng `CR-01` |
| **P1** | `GOV-01` | Thực hiện **Independent Security Review** bởi **Claude Opus 5.5 (Thinking)** ở turn riêng (`AGENTS.md §4.C`) | Quy trình bắt buộc | Bảo vệ governance |
| **P2** | `BS-03` | Bổ sung cleanup `rate_limit_windows` & `sessions` hết hạn vào `T3` (`runT3RetentionGc`) | Sửa code nhỏ + thêm test `T3` (khi Owner duyệt) | Giảm phình D1 |
| **P2** | `BS-05` | Bổ sung `RECOVERY_BUCKET`, `OPS_INBOX_BUCKET`, `OWNER_ED25519_PUBLIC_KEY` vào Staging config & bỏ fallback `MEDIA_BUCKET` cho `T4` | Cấu hình Staging + hardening `worker.ts` | Đúng chuẩn `NFR-05` |
| **P2** | `BS-04` | Loại bỏ fallback `X-Forwarded-For` trong `rate-limit.ts` ở môi trường Cloud thật (chỉ tin `CF-Connecting-IP`) | Kiểm chứng Staging + sửa nhỏ | Chặt trust boundary Edge → Worker |
| **P2** | `BS-06` | Thiết lập CI/CD pipeline (`.github/workflows/`) chạy `verify`, `check-high3-provenance`, `check:bundle`, `npm audit --omit=dev` | Thêm CI workflow | Bảo vệ supply chain |
| **P3** | `BS-07` | Bổ sung test `validateImport`/`confirmImport` race, `PREVIEW_TTL_MS`, `updateMetadata` audit, `SSR_CSP` (`object-src 'none'; base-uri 'self'`) | Bổ sung test + tinh chỉnh nhỏ | Không đổi kiến trúc |

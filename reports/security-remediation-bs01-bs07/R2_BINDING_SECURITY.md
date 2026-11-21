# R2 BINDING SECURITY & BACKUP ISOLATION (`BS-05`)

- **Phát hiện trước sửa:** `worker.ts:360` cho phép `T4` backup fallback `env.RECOVERY_BUCKET ?? env.MEDIA_BUCKET`, và `wrangler.staging.example.toml` thiếu `RECOVERY_BUCKET`, `OPS_INBOX_BUCKET`, `OWNER_ED25519_PUBLIC_KEY`.
- **Thay đổi đã áp dụng:**
  - `worker.ts`: Bỏ hoàn toàn fallback `MEDIA_BUCKET`. Khi `RECOVERY_BUCKET` vắng mặt trên `30 3 * * *`, `T4` fail-closed và log JSON an toàn (`code: "RECOVERY_BUCKET_MISSING"`). Khi `OPS_INBOX_BUCKET` hoặc `OWNER_ED25519_PUBLIC_KEY` vắng mặt trên `*/2 * * * *`, `T2` fail-closed (`code: "OPS_INBOX_CONFIG_MISSING"`).
  - `wrangler.staging.example.toml`: Khai báo đủ 3 R2 bucket bindings riêng biệt (`MEDIA_BUCKET`, `OPS_INBOX_BUCKET`, `RECOVERY_BUCKET`) và `OWNER_ED25519_PUBLIC_KEY`.
- **Kiểm chứng (`security-bs01-bs07.test.ts` TASK 3):**
  - Thiếu `RECOVERY_BUCKET`: `mediaBucket.store.size === 0` (`PASS`).
  - Có đủ 3 R2 mock riêng biệt: `T4` ghi duy nhất vào `recoveryBucket` (`size = 1`), `mediaBucket` giữ nguyên `0` (`PASS`).
  - Format backup/restore (`recovery/backup-<ts>.json` + SHA-256 digest) và chính sách xóa/retention giữ nguyên 100%.

# AUTHORIZATION MATRIX — KGX

| Tài nguyên / Thao tác | `ANONYMOUS` | `ACCESS_IDENTITY` (chưa login session) | `HUMAN_ADMIN` (Access + `kgx_sid` + `Origin` + `X-CSRF-Token`) | `SERVICE_TOKEN` (Access + Client ID/Secret) | Kiểm soát & Trạng thái kiểm chứng |
| --- | :---: | :---: | :---: | :---: | --- |
| **5 Public SSR + `/robots.txt` + `/sitemap.xml` + Public API (`GET`)** | Allow | Allow | Allow | Allow | Chỉ đọc `PUBLISHED` (`VERIFIED`) |
| **`POST /api/v1/public/leads`** | Allow (`P12` + `Idempotency-Key`) | Allow | Allow | Allow | Atomic idempotency + honeypot (`VERIFIED`) |
| **`GET /media/:id/:profile` (`publicMediaVariant`)** | Allow (chỉ nếu `isPubliclyReferenced`) | Allow | Allow | Allow | Nếu chỉ gắn `DRAFT`, trả `404` (`VERIFIED`) |
| **`GET /api/v1/admin/media/:id/variants/:profile` (`privateMediaVariant`)** | `401` | `401` | Allow | `401` | `contractGuard` (`VERIFIED`) |
| **`GET /admin/login` & `GET /admin`** | Login HTML | Login HTML | Admin Shell (`HUMAN_ADMIN` only) | Login HTML | `admin-pages.ts:969-972` (`VERIFIED`) |
| **`GET /api/v1/auth/csrf`, `POST /login`, `GET /me`, `POST /logout`** | `401` | `csrf`/`login` Allow (`Origin`+preauth CSRF) | `me`/`logout` Allow (`Origin`+session CSRF) | `401` | `auth-integration.test.ts` (`VERIFIED`) |
| **Homepage & Projects (`GET/POST/PUT/publish/unpublish/preview`)** | `401` | `401` | Allow (`expectedRevision` + `Origin` + CSRF) | `401` | `401` for `SERVICE_TOKEN` (`VERIFIED`) |
| **Leads (`listLeads`, `getLead`, `setLeadStatus`, `retryNotification`)** | `401` | `401` | Allow (tombstone & 12m filter) | `401` | Không có HTTP `DELETE /leads` (`VERIFIED`) |
| **Media (`listMedia`, `uploadMedia`, `getMedia`, `updateMetadata`, `retryMedia`)** | `401` | `401` | Allow (`expectedRevision` on metadata/retry) | `401` | `updateMetadata` thiếu `audit_entries` (`NOT TESTED` gap) |
| **`POST /api/v1/admin/imports` (`uploadImport` CSV)** | `401` | `401` | Allow | **`401`** | Chặn `SERVICE_TOKEN` theo `OD-02=B` (`VERIFIED`) |
| **8 Import Ops (`importTemplate`, `list/get/getRows`, `createBulkImport`, `validate`, `confirm`, `retryRows`)** | `401` | `401` | Allow (xem mọi batch) | Allow (cô lập theo `serviceTokenId` qua `assertBatchAccess`) | Chưa test concurrent `validateImport` vs `confirmImport` (`PARTIALLY VERIFIED`) |
| **Lead Deletion (`T2` Cron + `OPS_INBOX_BUCKET`)** | `N/A` | `N/A` | `N/A` | `N/A` | Chỉ chạy nội bộ qua Ed25519 + confirm code (`VERIFIED` local; `REQUIRES CLOUDFLARE STAGING` cho R2 thật) |

### Đánh giá IDOR / BOLA / BFLA & State Transitions
- **IDOR / BOLA:** `SERVICE_TOKEN` bị khóa cứng ở SQL & `assertBatchAccess` (`actor_type='SERVICE_TOKEN' AND service_token_id=?`), và `Idempotency-Key` cũng scope theo `bulk-import:token:<serviceTokenId>`.
- **BFLA:** `contractGuard` chặn `SERVICE_TOKEN` khỏi mọi endpoint Projects, Leads, Media, Homepage và `uploadImport`.
- **State Transitions:** `projects` (`DRAFT` ↔ `PUBLISHED` với `DR-P02` & `acknowledgeUrlChange`), `leads` (`NEW` → `CONTACTED`/`CLOSED`, tombstone ẩn khỏi inbox), `import_batches` (`expectedRevision` lạc quan).

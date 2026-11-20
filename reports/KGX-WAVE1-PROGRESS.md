# KGX — Wave 1 migration, core guards và deterministic local tests

**Historical report:** P01–P12 đã được Owner duyệt ở lượt tiếp theo và core đã được nối opt-in vào entrypoints. Xem [integration final](KGX-READINESS-INTEGRATION-FINAL.md) để biết trạng thái hiện hành; các số liệu/lý do chặn bên dưới thuộc run cũ, raw receipt không đổi.

Ngày15/11/2026. **Production NO-GO; Wave1 PARTIAL — P01–P12 chưa duyệt.** TDD v2.1 FINAL, atlas, coverage baseline và historical receipts giữ nguyên. Routing ak-find-skills → ak-databases / ak-backend-development / ak-test. Không deploy, không gọi cloud resources, không cài package.

## Kết quả lượt cuối

Run `2026-11-15T11-27-35-875Z`, [raw receipt](raw/wave1-2026-11-15T11-27-35-875Z/receipt.json).

| Runtime | B/D assertion groups PASS | FAIL | Pxx assertion dependencies BLOCKED_PENDING_OWNER_APPROVAL |
|---|---:|---:|---:|
| Node-inprocess-SQLite |33|0|48|
| Workers-Miniflare-D1 |33|0|48|

Tổng66 nhóm assertion PASS và96 blocked dependency assertions trên hai runtime. Đây không phải66scenario hay96quyết định Owner: mỗi nhóm có nhiều checks, mỗi case có thể phụ thuộc nhiều Pxx, cùng dependency được kiểm kê ở cả hai runtime. **36/36 scenario có W1 trong requiredWaves có ít nhất một B/D assertion được chạy**; các requiredWaves khác chưa hoàn tất, không đánh dấu full scenario PASS. PRAGMA foreign_key_check không có violations trên cả hai DB; scratch transaction_assertions không rò hàng sau test.

`sourceBefore/sourceAfter` khớp trong lượt chạy;53 protected file fingerprints không đổi, bao gồm toàn bộ atlas, TDD, contracts và receipt cũ. Mỗi nhóm có barrier/fault trace, DB before/after projections, key/object state và assertions; receipt chỉ dùng synthetic data, không credential production. SQLite in-memory và Miniflare được close/dispose ở finally. Worker compatibilityDate2025-04-01 là local tool constraint, không đại diện runtime deployed.

## Đã triển khai thật

- [Migration](../sandbox-lab/readiness/migrations/M-next-readiness-001.sql):15 bảng được yêu cầu, thêm2bảng backup/pins; index reclaim, immutable intent timestamp/window, no asset resurrection, deletion-phase monotonicity, exact ledger JSON fields và no generic PII payload; FK/index/check constraints.
- [Persistence service](../sandbox-lab/readiness/service.mjs): U1/U5/U6, lead+prepared intent+receipt atomic, optional first-send quota reservations trong cùng batch, begin/finish/send caller, tombstone/hard-delete/replay, mark/sweep/object reconcile/finalize, bounded lease reclaim/checkpoint.
- UNKNOWN quota không refund; provider CALL_STARTED mất lease chuyển UNKNOWN; cutoff23h chuyển manual; suppression không biến UNKNOWN thành CANCELLED, không kích hoạt send mới. Provider key `contact-email/<leadUUID>/v1` và digest receipt-only không chứa customer PII.
- Lifecycle/reference guards bảo vệ draft/homepage/work/import/backup pins; DELETING không attach, immutable keys/generation. Head timeout không làABSENT, stale token không checkpoint/finalize.
- Hard-delete chỉ sauLEDGERED + suppression; xóa lead/snapshot, redact job payload/receipt fingerprint; giữ opaque receipt tombstone ngăn replay tạo lại lead đã xóa.
- [Local guards](../sandbox-lab/readiness/guards.mjs): real RS256 verification bằng WebCrypto, issuer/audience/subject/expiry, local context/session/CSRF decisions, actual streamed20MB boundary, source URL allowlist. Không claim JWKS refresh/MFA/SSRF DNS/provider conformance từ unit fixtures.
- [Runner riêng](../sandbox-lab/wave1-deterministic-test.mjs): FakeClock, DeterministicBarriers, real service trên Node và bundled Miniflare Worker; fault adapters chỉ kiểm caller logic. Không ghi đè scenario-review-test.mjs.

## Nhóm chứng minh trọng yếu

| Nhóm | Oracle đã chạy |
|---|---|
| TM01/TM02 |Attach thắng thì cancelMARKED/resetgrace; sweep thắng thì422; owner mới sau leaseexpiry khiến token cũ bị409; không ACTIVE lại |
| ST05/EC03 |Dừng sauDELETING, sau từngobjectdelete, trướcfinalize; resume exactkeys; DELETE/HEAD timeout giữUNKNOWN; allABSENT mớiDELETED |
| DI01/DI02 |Draft/homepage/import/work/backup pins ngănGC; stale revision409; fault giữa detach/insert rollback refs/revision; total200 overflow422; outbox fault rollback lead/job/receipt |
| ST03/EC02 |ChỉREADY khi source+4profilesVERIFIED; retry upload operation giữ generation/key và workpinUNKNOWN; không cấpgeneration mới để quên orphan |
| ST04/IN01 |Intent persisted trước fault-provider send; timeoutUNKNOWN; stale complete denied; immutablefirstAttempt và23h; cutoffMANUAL_REVIEW; suppressedUNKNOWN không gọi adapter |
| CO01–CO04/DI03 |Ledger thêmPIIfield bịreject; schema không có cộtname/email/phone/message; tombstone hides; harddelete gated; snapshot/job/receipt PII redacted; replay2lần không hồi sinh lead |
| BL03/BL05/EC05 |Quota fixture overflow rollback, idempotent replay không tiêu hai lần; UNKNOWN khôngrefund; không approve70/day/2100month hay finite backlog policy |
| Auth/read/stream |Signature và claim negatives, local session revoke/no auto-login, Origin/rate arithmetic, unpublish fresh-query denial, actual file-byte stream cap. Browser/Access, multipart/decoder và real storage còn gate |

## Failures và các lượt trước

Lượt đầu `2026-11-15T11-00-23-291Z`: Node15PASS; Worker14PASS/1FAIL do oracle so sánh missingrowundefined ở SQLite vớinull ởD1. Sửa normalization trong test, không đổi application predicate để làmPASS. Raw receipt giữ nguyên. Các lượt bổ sung sau lần lượt20/23/26/32 groups mỗi runtime; không cộng lặp những lượt đó vào tổng lượt cuối. Không xóa failure receipt và không gọi nó là lỗi production.

## Những giới hạn chưa được chứng nhận

- Migration mới được áp lên local canonical schema. Resumable backfill cho DB đã có media/import, checksum-controlled migration deployment, mixed-version cutover và restore runbook vẫn cần W2/W3; thiếu manifest sẽ fail closed. Không tự kích hoạt GC cho dữ liệu cũ.
- New commands chưa nối vào `core.mjs`/Worker hiện hành hoặc production UI/routes. Auth context booleans là internal verified-context contract, tuyệt đối không nhận trực tiếp từ body visitor ở production. Local test entrypoint không được deploy.
- Independent ledger/catalog/trust-anchor, retention expiry/copies14d, actual R2 DELETE/HEAD/PUT consistency, Images output/decoder/resource bounds và Resend replay/delivery không được chứng minh bởi fault adapters.
- `objectFootprint` chỉ tính records local, chưa phải account-wide GB-month/operations; quota fixtures chỉ chứng minh counter invariants, chưa prove shared-account usage, calendar rollover, retry budget accounting hay $0.
- HTTP error contract/no-store middleware, cookie behavior, Access+IdP MFA/logout và alternate origin deployment vẫn cần integration; test return objects không thay HTTP/Browser assertions. Homepage refs có sẵn khiến unpublish fail closed; full atomic homepage-document update command chưa được tích hợp.
- Mọi case chỉ ghi LOCAL_INVARIANTS_ONLY hoặc PARTIAL_BLOCKED_PENDING_OWNER_APPROVAL theo từng assertion; full W1/W2/W3/W4 closure không được suy từ sốPASS. Không đo codecoverage/CPU/cloudquota ở lượt này.

## P01–P12 cần Owner chốt

1. P01–P03: ledger record/1KiB, independent checkpoint/storage/credentials và retention/pins expiry.
2. P04: new-lead admission khi email budget thiếu, first-dispatch15min/backlog70, quota freshness60s; user-facing business behavior chưa duyệt.
3. P05–P07: multipart overhead/metadata, maxaxis16.384px, output8MB/profile và reservation52MB+backup model.
4. P08–P09: maintenance cadence/chunks, upload/idle/provider deadlines và retry-after.
5. P10–P12: HTTP codes mới, JWKS cache/refresh/skew profile và numeric rate limits/trusted proxy policy.

Tất cả config vẫn **PROPOSED_PROFILE**, không tự APPROVED. Chưa có permission cloud hoặc paid upgrade được suy từ việc chạy Wave1. Bước tiếp: Owner disposition cácPxx, hoàn thiện W2 adapter/backfill/integration và chỉ chạy staging khi có phạm vi/tài nguyên/ngân sách được duyệt.

Tái tạo từ repository root: `node --no-warnings sandbox-lab/wave1-deterministic-test.mjs`. [Latest pointer](KGX-WAVE1-LATEST.json) · [Module notes](../sandbox-lab/readiness/README.md).

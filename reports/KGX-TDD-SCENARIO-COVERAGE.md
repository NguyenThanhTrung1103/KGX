# KGX — TDD FINAL scenario coverage và Production GO test backlog

Baseline TDD v2.1 FINAL; ak-scenario one-shot, 5 scenarios cho mỗi12dimensions, không chạy saturation. Không sửa TDD/atlas/application/contracts, không deploy. Production **NO-GO**. Severity là hậu quả tiềm tàng nếu invariant thất bại, không phải60 lỗi mới được xác minh.

## Kết quả

Tổng **60** scenario: **10 đã phủ bởi historical slice**, **46 cần bổ sung trước release**, **4 ngoài MVP**. New application test executions: **0**. Không có PASS mới từ việc sinh kịch bản.

Severity: Critical: 32; High: 26; Medium: 2. Toàn bộ12dimensions phù hợp; không dimension nào bị bỏ. Không dùng60case/12dimensions làm chứng nhận đầy đủ hoặc %productioncoverage.

## Hai rà soát chéo trọng tâm

1. **20MB/40MP và R2:** 4 profiles WebP (không phải4account). TDD đã giới hạn gallery196 và tổng placements<=200; giới hạn đó chưa bảo đảm storage. SC01/SC02/BL02 đo unique objects, nguồn và4outputs, shared/draft refs, orphan7d, backup14d, tăng trưởng nhiều tháng và operations. 200 nguồn gần20MB đã gần4GB originals/công trình trước variants/backup; đây chỉ arithmetic illustration, không benchmark. Thử cả1/20/50/100/200placements, boundary201 theo hợp đồng; chốt cap thấp hơn nếu measurements yêu cầu, cần ownerduyệt, không tự đổi baseline. R2planning7GB tổngfootprint để giữ30% của10GB phải phân biệt GB-month và ingress/tháng.

2. **Deletionledger:** CO01/CO02/DI03/CO04 yêu cầu allowlist trường: LeadID opaque hoặc định danh được thiết kế tối thiểu, timestamp/generation/outcome chỉ khi cần replay. Tuyệt đối không tên/email/phone/message/rawrequest. Hash có thể linkable, không tự gọi anonymous. Ledger lưu ở nơi không bị rollback về thời điểm snapshot; giữ đủ lâu hơn mọi restore-set có thể chứa lead; replay trước mởUI/public/notification. LeadID cũng phải hạn chế truy cập và retention; metadata không có quyền tồn tại vô hạn.

## Coverage matrix

| Dimension | Covered slice | Release required | Outside MVP |
|---|---:|---:|---:|
| User Types | 1 | 3 | 1 |
| Input Extremes | 1 | 4 | 0 |
| Timing | 2 | 3 | 0 |
| Scale | 0 | 4 | 1 |
| State Transitions | 2 | 3 | 0 |
| Environment | 1 | 4 | 0 |
| Error Cascades | 1 | 4 | 0 |
| Authorization | 0 | 5 | 0 |
| Data Integrity | 1 | 4 | 0 |
| Integration | 0 | 4 | 1 |
| Compliance | 1 | 4 | 0 |
| Business Logic | 0 | 4 | 1 |

## Đã phủ bởi test slice hiện có

| ID / dimension | Severity / gate | Given: tiền điều kiện | When: kích hoạt | Then: oracle / giới hạn coverage | Evidence |
|---|---|---|---|---|---|
| KGX-UT01 · User Types | Critical · Auth | Lab app có key hợp lệ | Guest thiếu/sai capability gọi lab Admin | 401, không mutation; chỉ lab capability, không chứng minh Access/session production | [UT01](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| KGX-IE04 · Input Extremes | High · Input validation | Lead endpoint sandbox | Gửi JSON null/array/sai kiểu trường qua probe hiện có | Reject theo slice, không tạo lead/job; không suy đầy đủ production schema conformance | [IE01](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| KGX-TM04 · Timing | Critical · Lease fencing | Lab job được claim rồi re-claim theo fixture | Owner cũ gửi completion với token từng hợp lệ | Completion bị409 và state không bị owner cũ thay; slice chưa chứng minh external provider fencing | [TM04](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| KGX-TM05 · Timing | Critical · Lead atomic/idempotency | Hai client dùng cùng idempotency key | Retry storm cùng payload và hai payload tranh key | Cùng payload replay cùng receipt, một lead/job; payload khác conflict, không partial writes | [TM01,TM02](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| KGX-ST01 · State Transitions | Critical · Lease reclaim | Fixture RUNNING và lease_until đã hết | Claim lại qua lab job API | Token/lease mới được cấp; stale owner không có quyền; không phải proof scheduled production runner tự hoạt động | [ST01](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| KGX-ST02 · State Transitions | High · Retry budget | Fixture attempts đã cạn | Reclaim expired RUNNING/due job theo existing probe | Không vượt attempts budget; state/result phù hợp probe; production email-window policy chưa được phủ | [ST02](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| KGX-EN05 · Environment | Medium · CSV slice | Three-column lab CSV fixture | UTF-8 BOM rồi import | Fixture parse được; không suy full23-column/import SSRF đã phủ | [EN01](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| KGX-EC01 · Error Cascades | Critical · D1 atomicity | Lab injected transaction failure sau lead/job mutation | Kích hoạt /lab/fail-lead | 503 safe và lead/job counts không đổi; chỉ fixed slice rollback | [EC01](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| KGX-DI05 · Data Integrity | Critical · Snapshot integrity | Synthetic lead_estimates fixture | UPDATE amount qua DB probe | DB từ chối sửa snapshot; chỉ immutable fixture không phải real formula/HMAC proof | [DI02](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |
| KGX-CO05 · Compliance | High · Safe error slice | Lab injectedDB failure | Đọc response lỗi503 từ probe | Không SQL/stack/credential theo existingregex; không chứng minh toàn bộ Worker/provider logs hay ledger đã redact | [DP02](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |

## Cần bổ sung vào test suite trước release

| ID / dimension | Severity / gate | Given: tiền điều kiện | When: kích hoạt | Then: oracle / giới hạn coverage | Evidence |
|---|---|---|---|---|---|
| KGX-UT02 · User Types | Critical · Auth | Access staging; IdP test có MFA và allowlist một subject | Đúng Admin / cùng domain nhưng subject khác / Admin bị disable | Chỉ actor allowlist+active được phép; không tự provisioning theo email/domain | NOT_EXECUTED |
| KGX-UT03 · User Types | High · Quota/Public abuse | Public lead/read; nhiều IP hợp lệ và bot mô phỏng | Bot đổi IP, forged forwarding headers, replay receipt và polling liên tục | Proxy-IP trust đúng; limiter bền vững/bounded; 429 an toàn; không cạn shared quota hoặc mất lead đã commit | NOT_EXECUTED |
| KGX-UT04 · User Types | Critical · Auth | Admin hostname đã bảo vệ Access | Gọi cùng Admin route qua workers.dev, preview, origin phụ, public alias | Không bypass; JWT thiếu/giả bị từ chối dù route ngoài Access; public reads vẫn hoạt động | NOT_EXECUTED |
| KGX-IE01 · Input Extremes | High · Media bounds | Ảnh tĩnh hợp lệ có actual file bytes đã đo | 19.999.999 /20.000.000 /20.000.001 bytes; multipart overhead riêng | Hai giá trị đầu chỉ qua byte guard nếu các guard khác đạt; giá trị cuối bị reject trước transform, không để object public/READY | NOT_EXECUTED |
| KGX-IE02 · Input Extremes | High · Media bounds | JPEG/PNG/WebP thực, không chỉ header khai báo | Pixel product 39.999.999 /40.000.000 /40.000.001; source rất dài/hẹp; EXIF orientation | <=40MP qua pixel guard nếu valid, >40MP reject; dimension overflow/aspect extremes bounded; không cấp phát theo untrusted header | NOT_EXECUTED |
| KGX-IE03 · Input Extremes | Critical · Stream bounds | Stream chunked không Content-Length hoặc khai nhỏ giả | Chunk cuối vượt20M; slow stream; client abort giữa PUT; body chứa nhiều file | Count actual file bytes, cap envelope/file count/duration; abort bounded IO; non-READY; partial objects private có journal để GC | NOT_EXECUTED |
| KGX-IE05 · Input Extremes | High · Media security | Corpus synthetic hợp lệ và malformed | Fake MIME, truncated image, animated WebP/GIF disguise, decompression-heavy input | Server xác minh content, static-only/CPU/memory bounds; reject an toàn; request sau vẫn sống, không raw error/PII | NOT_EXECUTED |
| KGX-TM01 · Timing | Critical · GC race | Asset hết grace, không ref; GC và Admin attach đồng bộ barrier | Attach commit trước mark; mark trước attach; attach sau DELETING | Có một thứ tự hợp lệ: live ref thắng thì GC hủy/reset grace; DELETING thắng thì attach conflict; không ref tới object bị xóa | NOT_EXECUTED |
| KGX-TM02 · Timing | Critical · GC fencing | Hai GC runner cùng candidate/generation | Runner A hết lease, B claim; A delete/finalize muộn; attach/backup pin cùng lúc | Token cũ không finalize; exclusion DELETING ngăn resurrect; chỉ key immutable thuộc generation; active ref/pin không bị mất | NOT_EXECUTED |
| KGX-TM03 · Timing | High · Publishing privacy | Hai tab Admin, shared media, public reader đang chạy | Update image/unpublish race với publish và stale revision | Một atomic outcome; stale409; homepage refs nhất quán; read mới sau commit không lộ draft; request đã authorize trước commit được ghi giới hạn | NOT_EXECUTED |
| KGX-SC01 · Scale | High · R2 capacity | Dataset ảnh được cấp phép; phân bố bytes/pixel low/median/high; 200 placements hiện hành | Tăng unique images/project, shared refs, số project và source gần20M; tạo đủ4 profiles | Đo original+variant bytes, unique keys thay vì đếm placement; giữ<=200 placements, từ capacity xác định có cần cap unique images/project thấp hơn bằng quyết định owner | NOT_EXECUTED |
| KGX-SC02 · Scale | High · R2/backup quota | Live originals+variants, orphan grace7d, backup14d, shared-account usage | Mô phỏng/đo storage tăng theo nhiều tháng, pin backup và GC backlog | Báo total footprint/GB-month/ClassA/B; envelope7GB upload/tháng không tự là7GB storage; >=30% headroom mọi quota hoặc gate FAIL, không số giả định thành measurement | NOT_EXECUTED |
| KGX-SC03 · Scale | High · D1/read capacity | Canonical published dataset, signed cursors; no-store | 50k–70k requests/day envelope, peak<300/min; bots và pagination max100 | Đo rows/read/write cả sessions/ref checks/GC, indexes; <=3M/50k budgets; không cache để che latency; p95/rows theo endpoint và headroom account | NOT_EXECUTED |
| KGX-SC04 · Scale | High · Cron capacity | Backlog jobs/GC/leads deletion tăng, checkpoint đã persist | Giới hạn chunk rồi kill/restart; vừa reclaim vừa retention deadline | Mỗi tick bounded CPU10ms/rows/objects; tiếp tục không skip; deadline hard-delete7d ưu tiên; backlog age alert; không dựa Cron chạy30s Free | NOT_EXECUTED |
| KGX-ST03 · State Transitions | High · Image recovery | Original private;4 output keys có version/checksum | Kill sau variant1/2/3, sau variant4 trước READY; retry source nhỏ tạo bytes giống nhau | Resume checkpoint; kiểm checksum/key/profile; đủ4 outputs rồi READY; không dangling READY hoặc nhân số object mỗi retry | NOT_EXECUTED |
| KGX-ST04 · State Transitions | Critical · Provider intent/recovery | Persist send intent+firstAttemptAt+key+payload hash | Kill trước send, sau accepted, sau result trước complete; job lease expires | Ambiguous result reconcile stable key trong window; không suy chưa gửi vì không reference; stale owner không complete; ngoài window manual | NOT_EXECUTED |
| KGX-ST05 · State Transitions | Critical · GC crash recovery | Durable candidate đã mark/quarantine | Kill trước/sau DELETE, trước finalize, mất checkpoint | Giữ tombstone, reconcile absent/present, retry exact keys; finalize FK-safe một lần, không attach lại deleting asset | NOT_EXECUTED |
| KGX-EN01 · Environment | Critical · Auth local/staging | Unit harness có fake verifier; production build và config riêng | Đưa fake header/test key/env flag vào deployed build; local tests PASS nhưng Access staging fail | Không có deployed bypass; issuer/aud/key test không được prod tin; local stub không thay real MFA/logout gate | NOT_EXECUTED |
| KGX-EN02 · Environment | High · CPU telemetry | Actual Free runtime, cached và uncached JWKS, Images managed service | JWT verify + body validation + image orchestration trong HTTP và Cron | Đo WorkerCPU riêng service duration/wall; CPU10ms limit, headroom; telemetry thiếu=>NOT_AVAILABLE và gate chưa đạt, không lấy avg thấp chứng minh max an toàn | NOT_EXECUTED |
| KGX-EN03 · Environment | High · Memory/stream | Bounded concurrency; source20M/40MP và4 variants | Upload/transform đồng thời với read/JWT; slow output R2 | Không buffer cả original+4 outputs; memory128MB và backpressure bounded; peak không đo được phải ghi thiếu evidence; không giả source5MB chắc1102 | NOT_EXECUTED |
| KGX-EN04 · Environment | Medium · Client preflight | Admin browser yếu/no preflight; opt-in compression | Client khai sai dimensions hoặc sửa original trước upload | Server revalidates mọi guard; original không âm thầm bị thay; hủy UX có thể tiếp tục/retry an toàn; không coi client validation là security | NOT_EXECUTED |
| KGX-EC02 · Error Cascades | Critical · Object/DB reconciliation | R2 PUT đã commit, D1 timeout có thể đã commit | Mất response rồi retry upload/metadata commit | Reconcile operationId/checksum; không duplicate metadata/object hoặc delete nhầm committed ref; private journal giữ tới grace | NOT_EXECUTED |
| KGX-EC03 · Error Cascades | High · R2 delete unknown | GC owns exact immutable keys và current fence | DELETE timeout/5xx; HEAD cũng tạm fail | Không suy absent khi HEAD lỗi; giữ tombstone và bounded retry; chỉ finalize khi absent xác nhận | NOT_EXECUTED |
| KGX-EC04 · Error Cascades | Critical · Retention reliability | D1 read/write quota bị chặn, deletion deadline gần hết | GC/delete job không persist được trong một hay nhiều tick | Không báo xóa thành công; alert độc lập, checkpoint không mất; deadline risk chặnGO/incident; không bỏ qua yêu cầu xóa để giữ jobs | NOT_EXECUTED |
| KGX-EC05 · Error Cascades | High · Quota exhaustion | Images/R2/Resend allowance gần ngưỡng; lead đã commit | Provider429/quota failure, retries gây cascade | Backoff/jitter/budget tổng gồm SDK; không public original fallback; lead durable không mất; không tự bậtPaid hoặc provider khác | NOT_EXECUTED |
| KGX-AU01 · Authorization | Critical · Access/JWKS | Access staging và allowed local Admin active | JWT giả, wrong issuer/aud/subject, expired, unknown kid; refresh storm | Fail closed, bounded JWKS refresh; không tin email header; correct Access token vẫn cần app session/quyền | NOT_EXECUTED |
| KGX-AU02 · Authorization | Critical · Logout/recovery | Access JWT và session app còn sống | POST logout, back/refresh/open tab cũ, revisit logged-out page, disable Admin | Revoke app session+clear cookie+top-level Access logout; không autoPOST login; old session denied; IdP global logout riêng và recovery có runbook | NOT_EXECUTED |
| KGX-AU03 · Authorization | Critical · Public/Admin guards | Authenticated Admin và anonymous lead visitor | Mutation thiếu/sai CSRF/Origin; public lead mang fake Access header; optional Turnstile invalid | Admin mutation cầnJWT+session+CSRF; public không yêu cầu AdminJWT nhưng bounded abuse checks; Turnstile nếu bật phải serververify, không thay limiter | NOT_EXECUTED |
| KGX-AU04 · Authorization | Critical · Unpublish/read privacy | Một published project dùng variant, no other public refs | Cache priming rồi unpublish, reuse old media URL; errors404/401/403 | Fresh reads denied/no-store; không CDN/KV/service-worker content hit bypass; bytes đã tải không thu hồi; shared published ref vẫn cho phép đúng | NOT_EXECUTED |
| KGX-AU05 · Authorization | Critical · Media origin isolation | R2 private source/variant và fingerprint assets | Truy cập trực tiếp R2/original, preview token hết hạn; static asset path thử traversal | Original không public; variants qua current-ref guard; content/media/error no-store; chỉ fingerprint static immutable | NOT_EXECUTED |
| KGX-DI01 · Data Integrity | Critical · GC references | Asset dùng bởi draft, homepage, import active, job hoặc backup pin | Unpublish bài A/thay ảnh ở A, bài B còn dùng; chạy GC sau7d | Không xóa object còn bất kỳ live ownership/pin; mới thiếu mọi ref thì mark/grace; không coi PUBLISHED filter là all-reference query | NOT_EXECUTED |
| KGX-DI02 · Data Integrity | Critical · Update atomicity | READY ảnh mới/old refs, expectedRevision; homepage placements | D1 assertion fail ở giữa replace/publish/unpublish plan | All-or-nothing revision/placements/homepage; media nonREADY không attach để publish; old source không bị GC do partial commit | NOT_EXECUTED |
| KGX-DI03 · Data Integrity | Critical · Deletion-ledger restore | Backup chứa lead đã yêu cầu xóa sau snapshot; ledger mới hơn snapshot, độc lập/được bảo vệ | Restore DB+media rồi replay ledger2lần; crash giữa replay; runner định gửi email cũ | Deletion replay idempotent, FK-safe, resume; không mở traffic/notification trước hoàn tất; không dùng ledger cũ cùngsnapshot làm mất deletion events mới | NOT_EXECUTED |
| KGX-DI04 · Data Integrity | Critical · Schema/persistence | Schema v2 chưa có đủ GC/ledger/typed intent/checkpoint | Review/migrate rollout giữa app version cũ/mới, pending jobs/candidates | Versioned migrations/indexes/atomicplans/backfill; unsupported version fail readiness; rollback không resurrect refs/PII; không giả enum UNKNOWN đã tồn tại | NOT_EXECUTED |
| KGX-IN01 · Integration | Critical · Resend dedupe | Stable key/payload/template, firstAttemptAt cố định | Retry ở22h59/23h/24h+, đổi recipient/template cùng key | Auto-send dừng tại23h; samekey/payload khi eligible; conflict không đổi key mù; manual reconcile ngoài window, không claim exactly-once | NOT_EXECUTED |
| KGX-IN02 · Integration | High · Provider outcome | Resend stub fault schedule và real-provider controlled smoke được duyệt sau | 202/accepted, bounce, 429 Retry-After,401/403/422,5xx,timeout | Accepted khác delivered; transient boundedretry; permanent/cfg lỗi dừng+alert; Unknown không failover, noPII raw bodies | NOT_EXECUTED |
| KGX-IN03 · Integration | Critical · Import SSRF | URL ingest corpus DNS/redirect test controlled | HTTPS redirect tới private IP, rebinding, credentials query, stream quá lớn | Allowlist/DNS/IPpolicy mọi hop và actualbytes bound; không log credential; không bypass20M/40MP qua import | NOT_EXECUTED |
| KGX-IN04 · Integration | High · Images conformance | Real binding staging+synthetic/representative images approved | Source EXIF/GPS/alpha/orientation/smallimage;4 fixed profiles | WebP480/960/1600/2400 actualwidth min; quality80/no-upscale; stripGPS, alpha đúng; outputs đo/checksum; localSharp PASS không thay providerPASS | NOT_EXECUTED |
| KGX-CO01 · Compliance | Critical · Ledger minimization | Proposed deletion_ledger schema/serialization/logging và synthetic canaryPII | Ghi deletion request, dump table+backups+logs+error/event payload | Chỉ opaque LeadID hoặc định danh tối thiểu và metadata replay cần thiết; không tên/email/phone/message/raw request; schema allowlist reject unknownfields, canary không xuất hiện | NOT_EXECUTED |
| KGX-CO02 · Compliance | Critical · Ledger pseudonymization | Nếu dùng hash làm key; original DB snapshot chứa IDs | Thử dictionary/linkage, keyrotation, đối chiếu restore và tenant/domain namespace | Không hash email/phone thường rồi coi anonymous; ưu tiên opaque UUID; nếu hash cần keyed/domain-separated mapping tương thích restore, secret tách ledger; retention/access vẫn hạn chế | NOT_EXECUTED |
| KGX-CO03 · Compliance | Critical · Deletion deadlines | Frozenclock; lead12mo, requestt0; queued/UNKNOWN notifications và snapshots | Hide t0, tick ngày6/7/8, worker giữ payload cũ trong memory | Không PII quaUI/sends sau tombstone; liveDB payload/snapshot hard-delete<=7d; tối thiểu audit30d không giữ lại PII; fence worker cũ trước outbound dispatch | NOT_EXECUTED |
| KGX-CO04 · Compliance | Critical · Backup retention | Daily backups14d, harddelete vào ngày7, ledger giữ xuyên cửa sổ restore | Restore snapshot sát expiry; expiry pin; ledger expiry hoặc bị mất | Timeline có thể gần21d từrequest được công bố; deletionledger không expire trước mọi restore-set liên quan; expired backups/pins có bằng chứng xóa, không phục hồi lead đã xóa | NOT_EXECUTED |
| KGX-BL01 · Business Logic | High · Estimator OFF | Registry công thức chưa được duyệt | GET config/estimate, submit lead kèm fabricated amount/proof | OFF đúng contract, không dùng syntheticformula production; invalid proof/amount không write; full estimatorOFF NOT_IMPLEMENTED cũ không đổi thànhPASS | NOT_EXECUTED |
| KGX-BL02 · Business Logic | High · Free capacity combined | 200placements nhưng uniqueassets/project khác nhau; transforms budget3500/tháng | Thêm ảnh tới placementcap, duplicate/sharedsrc, reprocess/changeprofile; backup/GC concurrent | Budget cả uniqueR2 bytes+ops+transforms;4profile×875sources=3500 chỉ arithmetic ceiling, không thực đo; nếu không fit đề xuất cap/project/account và ownerduyệt, không tự hạ20M hay4profiles | NOT_EXECUTED |
| KGX-BL03 · Business Logic | High · Email headroom | Cap100/day và3000/month; tổngaccountusage đã biết | 70leads/day trong31d + retry/manual sends | 2170>2100planningceiling70%; gateFAILnếu>=30%headroom không đạt; không discard lead hoặc postpone email vô hạn để giảPASS; đề nghị owner đổicapacity/budget | NOT_EXECUTED |
| KGX-BL05 · Business Logic | High · Budget enforcement | Productionbudget0; alert70%, delayed billing/quota telemetry | Usage accountkhác tăng, retryoverrun, alerts trễ hoặc provider free limit thay đổi | Alertkhác hardcap; request/rows/transforms/storage dùng budgets tổng; dừng optionalingestion antoàn, không bỏ lead đãcommit; Paid cần phêduyệt; thiếu telemetry=>gate chưa đạt | NOT_EXECUTED |

## Ngoài phạm vi MVP

| ID / dimension | Severity / gate | Given: tiền điều kiện | When: kích hoạt | Then: oracle / giới hạn coverage | Evidence |
|---|---|---|---|---|---|
| KGX-UT05 · User Types | High · Scope | MVP một Admin | Đề nghị multi-tenant/multi-role RBAC | Ghi ngoài MVP; cần domain/schema/ADR và test mới, không tự mở role trong baseline | FUTURE / excluded |
| KGX-SC05 · Scale | High · Scope | Modular monolith một write source | Active-active đa region/microservices auto-sharding | Ngoài MVP, không test như capability hiện hành; D1 migration/consistency cần thiết kế riêng | FUTURE / excluded |
| KGX-IN05 · Integration | Critical · Scope | Future webhook/payment/CRM diagram | Provider replay/outoforder, refund hoặc CRM export | Ngoài MVP, giữF; cần domain/signature/inbox/reconciliation design riêng, không dùng làm blocker MVP đã giới hạn | FUTURE / excluded |
| KGX-BL04 · Business Logic | High · Scope | MVP giữ Project DRAFT/unpublish | Admin yêu cầu cascade hard-delete Project và toàn bộ shared media | Ngoài MVP; không thêm endpoint/cascade; xóaasset chỉ theoownership/GC đã duyệt | FUTURE / excluded |

## Evidence và cách diễn giải

- [Raw local run](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) đối chiếu probe IDs và candidate outcomes, xem source [adversarial.mjs](../sandbox-lab/adversarial.mjs). 10case slice chọn trong báo cáo có PASS trên4candidate; chúng không đại diện auth/provider/schema v2 conformance. TM05 ánh xạ2probe nhưng chỉ tính1scenario; không cộng lịch sử thành testmới.
- Lịch sử adversarial192outcomes:112PASS/0FAIL/58NOT_IMPLEMENTED/21NOT_TESTED/1ENVIRONMENT_BLOCKED giữ nguyên; nó khác mẫu60scenario review mới. Coreauth7PASS,Workersauth6PASS vàremote smoke9PASS giữ như evidence lịch sử, không rerun.
- DP01 Workers local thiếu capturelogs vẫnNOT_TESTED; CO05 chỉ safe-errorresponse DP02, không gắn PASS cho ledger/providerlogs. EstimatorOFF BL01 cũNOT_IMPLEMENTED nên KGX-BL01 bắt buộc bổ sung.
- LocalSharp image synthetic vàDBsnapshot roundtrip không chứng minh Images binding/privateR2/deletionledger restore. Atlas browserPASS chỉ kiểm reader, không tính applicationcoverage.
- Remotebenchmark51complete/1aborted/20NOT_RUN, technicalSLOFAIL giữ nguyên; missingmixed/timeout/quotatelemetry không biến PASS từ scenario review. [Go/No-Go](KGX-GO-NOGO.md).

## Gate backlog và thứ tự thực thi

1. **Persistence/design readiness:** DI04 trước implementationGC/ledger/intent: migration/index/atomicplan/versionedpayload/checkpoint và ownerphêduyệt schema. Không sửa code/schema ở lượt này.
2. **Critical correctness:** TM01/TM02/TM03, ST03/ST04/ST05, EC02/EC04, DI01–DI04, CO01–CO04. Unit/model deterministic barriers+fakeclock, sau đó adapterD1 vàfaultinjection staging có quyền. Critical nghĩa cần fail-closed oracle, không claim data loss đang tồn tại.
3. **Identity/privacy:** UT02/UT04,AU01–AU05,EN01; fakeverifier ởlocal không thay Access+IdP MFA/logout thật. No-store/header/ref checks cần browser vàdirectHTTP, nhiều tabs/origins.
4. **Provider/media:** IE01–IE03/IE05,EN02–EN04,IN01–IN04,EC03/EC05. Boundary corpus+controlledfaults trước realprovider smoke; dùng syntheticdata và recipientkiểmsoát.
5. **Quota/capacity/performance:** SC01–SC04,BL02/BL03/BL05 và UT03; ledger/GC trên cùng operatingenvelope. Chốt dataset/photos, location, pacing, counts,duration,3validrepeats,quotaestimate vàstoprules trước remote execution. VU1/5/10/20 chỉ trong scope/ngân sách được duyệt; không chạy stress vô hạn.
6. **Decision:** tất cảin-scopeCritical/High bắt buộc PASS hoặc dispositionđượcownerduyệt; metric NOT_AVAILABLE không được điền0; quotaheadroom chưa chứng minh thì không GO. OwnerProjectOwner; executionowner QA/Backend/DevOps giao khi lậpplan. Không dùng riskacceptance để ghi performancePASS hoặc bỏ cứngprivacyinvariant.

## Test result schema / bàn giao

Mỗi execution lưu caseId, baseline+fixturehash, environment/plan/region, attempt/repetition, clock+faultschedule, expected/actual, statusPASS/FAIL/BLOCKED/NOT_IMPLEMENTED/NOT_TESTED, request/job/candidateIDs khôngPII, CPU/wall/SQL/clientlatency riêng, D1rows/R2objects+bytes+operations/Imagestransforms/emailattempts, rawpaths và cleanup. Không lưu secret hay canaryPII thật; canary tổnghợp phải được kiểm và redact trong evidence xuất bản.

[Machine-readable cases](KGX-TDD-SCENARIO-CASES.json) · [CSV backlog](KGX-PRODUCTION-GATE-TEST-CASES.csv). BaselineSHA256 nằm trongJSON để giữ TDD vàatlas không đổi. Không tuyên bố saturation hoặc không còn tình huống bỏsót.

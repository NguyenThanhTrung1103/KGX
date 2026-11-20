# KGX — Design-to-Test Readiness Spec

Version 1.0 — 15/11/2026. **DESIGN SPEC — NOT IMPLEMENTED / NOT EXECUTED. Production NO-GO.** Baseline bất biến: TDD v2.1 FINAL, atlas, coverage 60 case (10 slice / 46 release / 4 future), [QA review](KGX-TDD-SCENARIO-QA-REVIEW.md), [QA matrix](KGX-TDD-SCENARIO-QA-MATRIX.json), [receipt2026-11-15T08-23-40-231Z](raw/scenario-review-2026-11-15T08-23-40-231Z/receipt.json).

Routing ak-find-skills: **ak-databases** cho relational persistence/migration (giữ D1/SQLite, không chuyển PostgreSQL), **ak-test** cho oracle/waves; ak-ask cho trade-off. Chỉ tạo spec/mapping; không sửa canonical schema, API, application, TDD/atlas hoặc receipt; không gọi tài nguyên cloud. Tra cứu tài liệu công khai nhà cung cấp không phải truy cập account/deploy.

## 0. Quyền quyết định và invariant

**B** = baseline đã duyệt; **D** = chi tiết thiết kế được đặc tả ở đây để implementation tiếp theo có mục tiêu; **Pxx** = thay đổi/giới hạn mới phải Owner duyệt trước khi dùng làm acceptance production. FINAL của TDD không tự duyệt Pxx. Các wave có thể soạn test theo proposed profile nhưng không được chứng nhận GO khi quyết định tương ứng chưa đóng.

1. D1 atomicity chỉ trong một batch; R2/Resend/Images là side effects ngoài transaction. Không có exactly-once xuyên HTTP. Mọi outcome không rõ giữ evidence và reconcile.
2. D1 dùng **fixed prepared statements + assertions rollback toàn batch**, không interactive transaction callback qua nhiều await. `SELECT` trước batch chỉ là hint; mọi predicate an toàn phải kiểm lại trong batch. Zero-row UPDATE không phải failure mặc định.
3. Tất cả time là UTC epoch milliseconds integer, lấy clock có kiểm soát trong unit; production dùng clock server. Instant equality: lease hợp lệ khi `lease_until > now`, expire khi `<=now`; email retry admissible khi `now < auto_retry_until`.
4. Giữ jobs enum `PENDING/RUNNING/RETRY_WAIT/SUCCEEDED/FAILED`. `UNKNOWN` là state của **provider intent mới**, không lén thêm vào `background_jobs.state`. `media_assets.status` readiness tách lifecycle ownership/GC.
5. Opaque IDs không được tái sử dụng; object generation đã DELETING không trở lại ACTIVE. No-store mọi content/API/media/error; original private; chỉ static fingerprint immutable.
6. Những cấu trúc mới có thể là maintenance tables/runner entrypoint, không cần thêm business endpoint/job_typeGC để mở rộng MVP. Project hard-delete, CRM/payment, generic plugins vẫn ngoài scope.

## 1. Persistence và schema migration blueprint

### 1.1 Ledger xóa: authoritative record ngoài vòng rollback DB

**D — chọn opaque Lead UUID**, không dùng email/phone hash. Phương án key-versioned hash chỉ là alternative chưa chọn: nếu cần phải HMAC định danh opaque với namespace/keyVersion, giữ key tới hết mọi restore-set và chứng minh cross-version lookup. Hash email/phone thường bị cấm; opaque ID vẫn là dữ liệu linkable cần kiểm soát truy cập.

Hai lớp, không được nhầm D1 projection là authoritative ledger:

| Cấu trúc đề xuất | Cột / constraint / index | Trách nhiệm |
|---|---|---|
| `lead_deletion_requests` trong D1 live | `lead_id TEXT PK` không FK tới leads; `event_id TEXT UNIQUE`; `requested_at INTEGER NOT NULL`; `hard_delete_due_at`; `phase CHECK(TOMBSTONED,LEDGER_PENDING,LEDGERED,HARD_DELETED)`; `ledger_key TEXT UNIQUE`; `ledger_digest`; `ledger_verified_at`; `hard_deleted_at`; `revision>=0`; index `(phase,hard_delete_due_at,lead_id)` | Suppress live reads/dispatch ngay; resume export/hard-delete. Không tên/email/message/request body hoặc free-text reason |
| `lead_suppressions` D1 | `lead_id PK`; `event_id UNIQUE`; `effective_at`; `revision`; không FK leads | Tombstone còn tồn tại sau hard-delete và trong restore projection. Không xóa theo cascadelead |
| `ledger_exports` D1 | `event_id PK`; `state CHECK(PENDING,VERIFY_PENDING,VERIFIED,FAILED)`; `attempts`; `next_attempt_at`; `lease_until/token`; `safe_error enum`; indexdue | Gửi record tới storage độc lập; table có thể rollback, authoritative objects thì không |
| Private recovery-ledger object | Key `deletion-ledger/v1/<lead_uuid>/<event_uuid>.json`; exact JSON allowlist `{schemaVersion:1,eventId:UUID,leadId:UUID,requestedAt:integer}`; max1.024bytes (**P01**); canonical bytes+SHA256; envelope integrity signature có keyId do recovery credentials quản lý | Immutable append event. Không generic JSON extras, raw headers/IP/email/name/phone/message, filename hoặc actor free text. Ghi cùng key+bytes khi retry; conflict khác bytes dừng |
| Recovery catalog/control plane | `catalog_epoch`, latest signed checkpoint digest, trusted publication time, object-manifest hash/count, restore session ID, validation result | Lưu ngoài DB được restore và ngoài snapshot cùng thời điểm. Backup writer không có quyền xóa ledger; app không có quyền sửa checkpoint lịch sử |

**P02 — vị trí/credentials/trust anchor cần Owner duyệt:** đề xuất private R2 recovery namespace/bucket tách media, không restore/replace namespace ledger khi restore app DB. Signed checkpoint mới nhất còn phải có bản xác nhận ngoài failure domain/credentials của app (owner-held recovery record hoặc approved backup-control store). Không tự tạo bucket/database hoặc cam kết $0. R2 cùng account không phải protection tuyệt đối trước account compromise; thiếu trusted current anchor thì restore fail closed. Signature chỉ phát hiện sửa nội dung, không tự chứng minh không bị mất suffix của log.

**Quy trình authoritative write:** D1 tombstone+suppression+export intent atomic → R2 conditional create immutable event → GET bytes/hash verify (**HEAD chỉ kiểm tồn tại chưa đủ**) → publish catalog checkpoint có integrity/trusted anchor → D1 LEDGERED. R2 timeout: đọc exact key và verify; không coi not-yet-verified là deleted-complete. Request xóa không được thông báo “đã xóa sạch” ở TOMBSTONED/LEDGER_PENDING. Nếu ledger outage, live UI/notification vẫn suppress; alert và deadline hard-delete không được gia hạn âm thầm.

Không cần global sequence giả từ D1 cũ: events dùng UUID và monotonic recovery catalog epoch do recovery writer duy nhất/CAS quản lý. Checkpoint commit xác nhận đầy đủ tập events đã ledgered tại cut; app chỉ ack LEDGERED sau checkpoint. Khi restore, tạm đóng writes/deletion acceptance, drain/reconcile pending deletion export từ nguồn live nếu còn, rồi đọc current independent catalog. Không thể khôi phục event chưa từng durable ngoài một DB đã bị mất: ghi đây là durability window, operator phải đối soát yêu cầu xóa chưa ledgered; nếu không chứng minh đủ thì không mở phục vụ.

**Lifecycle ledger/pins:**

- Backup set có `set_id PK`, `captured_at`, `expires_at=captured_at+14d` (B), `state CAPTURING/VERIFIED/EXPIRING/DELETED/FAILED`, manifest digest, required catalog epoch, restore format version, `deleted_confirmed_at`. Pin `backup_asset_pins(set_id,asset_id,generation)` PK và index `(asset_id,generation,set_id)`; active pin khi set chưa xác nhậnDELETED. FK/controlled cleanup ngăn dangling pin.
- Hết14d chỉ tạo yêu cầu expire, không release pin khi backup DELETE unknown. Check chính xác object manifest+delete receipts rồi mới release. Failed expiry kéo dài footprint và phải alert; không tự coi expired timestamp là đã xóa vật lý.
- **P03 ledger expiry:** minimum30d kể từ request, đồng thời không tồn tại backup/active restore có thể chứa lead, không pending export/replay, mọi snapshot liên quan đã xác nhận xóa. `purge_after=max(requestedAt+30d, latest confirmed relevant restore-set deletion)`; chưa biết liên quan thì retain+alert, không purge. Không cần lưu PII để tính: dùng thời điểm snapshot và khả năng chứa LeadID, hoặc conservative mọi snapshot trước hard-delete. Metadata record cuối và key-retirement không được purge trước dữ liệu cần replay.
- Capture pin race: backup-set membership và pin insert kiểm `asset_lifecycle='ACTIVE'` cùng batch; GC chỉ DELETING nếu không active pin. Nếu pin thắng GC phải defer; nếu GC thắng, capture phải fail/restart hoặc dùng bản copy đã verified, không đánh backupVERIFIED với source thiếu.
- Ledger/control state có retention/access/audit riêng; không giữ mãi mặc định. Minimum30d là đề xuất cho ledger, B30d hiện áp job/audit/UNKNOWN, không tự kế thừa thành quyết định đã duyệt cho ledger.

**Restore barrier:** stop notification/writes + isolate clean restore → verify backup manifest/schema → fetch independent latest checkpoint và ledger objects, verify complete set/signatures → page/replay deletion IDs idempotently → suppress+hard-delete dependent PII theo atomic delete plans → verify FK/no PII + sessions revoked + jobs reconciliation → mark `restore_ready(epoch,digest)` → only then permit UI/public/dispatcher. Replay progress gắn restoreSession+epoch, persisted ngoài DB snapshot; epoch tăng trong restore phải catch-up trước mở. Missing/stale/malformed ledger, unavailable key hoặc inconsistent backup => gateBLOCKED, không bỏ qua. Replay hai lần không tạo email hoặc tái tạo lead.

### 1.2 Asset generation, reference ownership và GC

| Cấu trúc | Blueprint |
|---|---|
| `asset_generations` | `(asset_id,generation) PK`, generationUUID bất biến; `lifecycle CHECK(ACTIVE,DELETING,DELETED)`; `revision>=0`; `unreferenced_since`; `eligible_after`; `delete_token`; `delete_lease_until`; `delete_started_at/deleted_at`; `readiness` tiếp tục do media_assets quản lý. DELETED tombstone còn giữ qua key-replay/recovery horizon |
| `asset_objects` | `(asset_id,generation,profile) PK`, profileSOURCE/w480/w960/w1600/w2400; `object_key UNIQUE`; expected/actualbytes, checksum; `state RESERVED/PUT_UNKNOWN/VERIFIED/DELETE_UNKNOWN/ABSENT`; index `(state,asset_id,generation)`; không key người dùng cung cấp |
| `asset_operation_journal` | `operation_id PK`, idempotency fingerprint, asset/generation, stageRESERVED/UPLOADING/VERIFYING/PROCESSING/READY/FAILED; lease/token; safe_error; reservedbytes/actualbytes; checkpointVersion; index(stage,next_due,id). Mỗi output có record trước PUT |
| `asset_work_pins` | `(asset_id,generation,owner_type,owner_id) PK`; owner_typeIMPORT/IMAGE/UPLOAD; deadline và authoritative owner state; deadline cũ không tự xóa pin nếu output outcome cònUNKNOWN |
| `gc_candidates` | `(asset_id,generation) PK`; `candidate_version`, `eligible_after`; phaseMARKED/DELETING/FINALIZING/DONE; worker lease/token, attempt/next_due, safe_error; index(phase,eligible_after,next_due,asset_id). MARKED có thể cancel; asset lifecycle vẫnACTIVE khi chỉMARKED |
| `maintenance_checkpoints` | `task_kind PK` allowlistLEDGER_EXPORT/LEAD_DELETE/GC_MARK/GC_SWEEP/LEASE_RECLAIM; keyset cursor, schemaVersion, lease/token, updated_at; không offset-pagination bỏ hàng sau delete |

Key mẫu `media/<assetUUID>/<generationUUID>/source` và `.../w480.webp`; params/profileVersion/checksum trong journal. Không overwrite key bằng upload khác hoặc tái sử dụng generation đã xóa. Một mediaREADY chỉ khi đủ4profileVERIFIED và sourcechecksum; actualsize của ảnh nhỏ vẫn có4keys dù bytes có thể giống nhau.

**Reference authority:** canonical `project_media`, `homepage_media_refs` + live import ownership + work pins + backup pins. Không dùng mỗi `projects.status=PUBLISHED` để đếm ownership. Public exposure là predicate riêng: ít nhất một current public reference hợp lệ. Refs/import/pin inserts phải validate lifecycleACTIVE trong cùng batch; publish kiểmREADY và revision. Counter có thể là projection để tối ưu, không thay authoritative NOT EXISTS khi destructive GC. Mark eligible sau7d continuous unreferenced (B); ref mới khiACTIVE cancelMARKED/resetgrace atomic. TransitionACTIVE→DELETING chỉ khi no refs/no work pin/no backup pin, graceđạt, token đúng; từ đó mọi attach/pin conflict. DELETING→DELETED chỉ sau tất cảownedobjectABSENT đã xác minh và fence đúng. Không transition ngược.

**External DELETE unknown:** timeout/5xx/HEAD error không phảiABSENT. Retry exact key idempotently; direct origin HEAD/GET không cache xác nhận404/absent mới checkpointABSENT. ETag không mặc định bằngSHA256; HEAD tồn tại vớichecksum mismatch dừng/quarantine, không xóa nhầm generation khác. Stale worker có thể đã phát DELETE ra ngoài, D1 fencing không thu hồiHTTP; an toàn dựa trên immutable key+DELETING không-resurrection được giữ tới completion. Tất cả attach paths phải được migrate cùng guard trước khi bậtGC.

### 1.3 Provider intents, job outbox và checkpoints

**Late PUT safety:** hết lease hoặc abort ở client không chứng minh R2 PUT đã ngừng. Work pin của upload/output UNKNOWN không được giải phóng chỉ vì deadline; phải có bằng chứng operation đã kết thúc và reconcile object trước khi generation đủ điều kiện GC. Nếu không chứng minh được, quarantine + manual review + tính nguyên reservation vào quota, không finalize DELETED rồi chấp nhận một PUT muộn làm object xuất hiện lại. Stale writer không được cấp generation/key mới; đối chiếu manifest/tombstone khi xử lý late results. Deadline của application attempt không phải cam kết provider cancellation.

| Cấu trúc | Cột và invariant |
|---|---|
| `provider_intents` | `intent_id PK`, `job_id FK background_jobs ON DELETE RESTRICT`, `provider CHECK(RESEND,IMAGES)`, `operation_kind`, `aggregate_id opaque`, `operation_key UNIQUE`, `payload_version`, `payload_digest`, `template_version`, `state CHECK(PREPARED,CALL_STARTED,UNKNOWN,CONFIRMED,PERMANENT_FAILURE,MANUAL_REVIEW,CANCELLED)`, `first_attempt_at`, `auto_retry_until`, `attempt_count`, `provider_reference`, `last_safe_code`, `next_reconcile_at`, `lease_token`, `revision`. Index(state,next_reconcile_at,intent_id); state change requiresCASrevision+jobtoken |
| `provider_attempts` | `(intent_id,attempt_no) PK`; `started_at`, `deadline_at`, `finished_at`, `outcome CHECK(STARTED,UNKNOWN,CONFIRMED,RETRYABLE,PERMANENT)`; jobtoken; budgetreservationID; nonPII reference/code. Không raw response JSON. STARTED không finished sau crash =>UNKNOWN |
| `job_outbox_checkpoints` | `job_id PK`, handlerVersion, step enum theojob, currentintent_id, checkpoint_sequence, revision; parser reject unsupported version; không generic arbitrary JSON containingPII |
| Existing job columns | Giữ enum hiện hành; thêm index `(state,lease_until,id)` cho reclaim và CHECK/validation typedpayloadversion. JobFAILED/manual có safe reason; chưa có workflow operator endpoint mới nếu chưa duyệt |
| `quota_windows` / `quota_reservations` | Windows PK(scope,dimension,UTCperiodStart), limit/admitted/reserved/charged, observedaccountotherusage+freshness. Reservation PKoperationKey+dimension+window, stateRESERVED/STARTED/UNKNOWN/CHARGED/RELEASED, amount>=0, expires_at. Atomic CHECK tổng<=limit và CASrevision; indexexpired/due. UNKNOWN không được refund mù |

**Resend:** deterministic operationkey `contact-email/<leadUUID>/v1` <=256chars, cùng recipient/sender/template/payload bytes suốt retry; không lấy recipient từ visitor. first_attempt_at SET một lần trong batch ngay trước call thứ nhất, `auto_retry_until=first_attempt_at+23h`; trigger/plan cấm UPDATE hai giá trị này sau khi set, kể cả manual/reclaim. PREPARED chưa gọi có first_attempt_atNULL; CALL_STARTED phải có timestamp/window và attemptrecord. Persist CALL_STARTED/attempt/budget STARTED **trước** HTTP. Result accepted =>CONFIRMED là provideraccepted, khôngdelivered. Timeout/crash=>UNKNOWN. Trongwindow, cùngkey/payload có thể reconcile qua resend replay; nó là external call có side effect nếu lần đầu chưa được nhận, nên vẫn phải qua suppression/quota gate. Ngoàiwindow =>MANUAL_REVIEW, no automaticcall; manual không tạo key/window mới để giảdedupe còn hiệu lực. Attempts<=5 trong24h job budget(B), đồng thời phải thỏa23hwindow và quota; điều kiện sớm hơn thắng.

**Images:** không giả định có Resend-style Idempotency-Key header/window. One intent/profile: operationkey hash(assetUUID,generation,sourceSHA256,profileVersion,params). Đảm bảo local dedupe/immutableoutput/checksum; Image API retry có thể chạy lại/có usage, không tuyên bố exactly-once. R2 outputPUT unknown=>verifyexactkey. Persist progress từngprofile, không buffer4outputs. JobPROCESS_IMAGE đủ4intentCONFIRMED mớiREADY. `auto_retry_until`23h chỉ choRESEND; Images dùng attempts/deadline theo image job, không cài cửa sổprovider không tồn tại.

**PII:** provider intent không chứa visitor name/email/phone/message; emailnotification chỉ receipt/link/leadID theobaseline. Nếu payload chứa PII từ versioncũ, migration phải redact/delete theoledger. Encrypted blob chứaPII vẫn làPII, không coi encryption thay deletion. No raw provider error hoặc request body trong attempt/audit.

### 1.4 Migration sequence, rollback và assertion pattern

DDL author phải bổ sung các ràng buộc sau, không chỉ application if-statements: UNIQUE object_key/operation_key/event_id; FK asset_objects→generation và intents→job; CHECK bytes/attempts/revision/timestamps không âm; CHECK state enums; CALL_STARTED/UNKNOWN/CONFIRMED của RESEND phải có first_attempt_at và auto_retry_until; `auto_retry_until=first_attempt_at+82.800.000`; trigger cấm đổi first_attempt_at/auto_retry_until đã set. Trigger cấm lifecycleDELETING/DELETED→ACTIVE hoặc thay generation/key của operation đã có side effect. Lead deletion tables không FK tới live lead; tombstone không bị mất khi lead hard-delete. JSON chứa ledger nếu được mirror phải `json_valid`, `json_type` đúng, exact field allowlist, max1KiB và không additionalProperties; typed table không có generic body/metadata text để lách allowlist.

State transitions được phép: deletionrequest TOMBSTONED→LEDGER_PENDING→LEDGERED→HARD_DELETED, retry giữ phase không lùi; provider PREPARED→CALL_STARTED→CONFIRMED/PERMANENT_FAILURE/UNKNOWN, UNKNOWN→CALL_STARTED chỉ nếu same-key window/suppression/budget đạt, UNKNOWN→MANUAL_REVIEW khi không đủ điều kiện, PREPARED→CANCELLED nếu bị suppress; assetACTIVE→DELETING→DELETED. Thêm `dispatch_suppressed_at` độc lập với outcome: UNKNOWN bị suppress vẫn phải giữ UNKNOWN/MANUAL_REVIEW để đối soát, không chuyển CANCELLED rồi quên side effect. Không replay POST Resend sau deletion dù vẫn trong23h vì request chưa từng được nhận có thể trở thành send mới; chỉ dùng bằng chứng read-only/provider reference hoặc manual review. CONFIRMED không retry gửi lại. Guard failure không bị gán state thành công. Chỉ recovery operator được sửa disposition có audit nonPII; không sửa timestamp đầu hoặc resurrect key.

Migration blueprint tên `M-next-readiness-*`, không gán version đã deploy: (1)addtables/indexes/readinessgateflagOFF; (2)backfill generation/objectmanifest đúng private keys hiện có, tạoownership/pins; (3)typedproviderpayload/defaultUNKNOWN cho attempts không xác định, không suyunsent; (4)deploy tất cả attach/publish/capture paths có lifecycleguard, deletion-suppressionguard vàCAS; (5)verify manifests/FKs/payloads/capacity; (6)chỉ lúc đó enable boundedGC/recovery theo approval. Unsupported old app có thể attach bypass=>readinessFAIL, không bậtGC trong mixedversionperiod.

Rollback app không rollbackdeleteddata hoặc timestamps; giữguards và tombstones. Có destructivephysicaldelete thì rollback không “undelete”; cần restoreconsistentset và replayledger. Migration version/checksum, backups+manifest, manifestdrift, indexplans và backfillresume phải được kiểm trên localSQL rồi real D1 sau approval. Spec này không cung cấp executable migration đã chạy.

**Fixed assertion example (pseudocode, chưa áp dụng):**

```sql
-- All statements below must execute in ONE D1 batch.
INSERT INTO transaction_assertions(operation_id, assertion_key, ok)
SELECT :operation_id, 'attach_revision_lifecycle', CASE WHEN EXISTS (
  SELECT 1 FROM projects WHERE id=:project AND revision=:expected
) AND EXISTS (
  SELECT 1 FROM asset_generations
  WHERE asset_id=:asset AND generation=:generation AND lifecycle='ACTIVE'
) THEN 1 ELSE 0 END;
-- These three assertion-table columns match the current canonical schema.
-- CHECK(ok=1) must fail for false, NOT SELECT ... WHERE predicate yielding zero rows.
-- Then validate READY, permissions, every pin, revision, placement cap and budget;
-- mutate refs/revision, cancel MARKED and persist receipt atomically.
DELETE FROM transaction_assertions WHERE operation_id=:operation_id;
```

`transaction_assertions` dùng đúng ba cột hiện có; `asset_generations` là bảng mới được đề xuất, chưa tồn tại trong canonical schema. Bind mọi giá trị, không nhận SQL từ client. Map lỗi theo safe domain code, không trả raw SQL. Claims dùng conditional UPDATE RETURNING với due/attempt/token predicates; zero-row phải được xử lý rõ, không coi là batch failure tự động.

## 2. Atomic plans và crash-point matrix

Notation `A#`=one D1 batch atomic; `X#`=external call not in transaction; `V#`=read/verify, `C#`=checkpoint batch. Idempotent receipts checked first; caller retry after response lost does not create a new operation/generation. Any stated failure beforebatchcommit =>all its mutationsrollback. Rows/readbudget reserve actual index writes once measured; no universal rows/op invented.

### 2.1 Upload, process và attach

| Step | Plan / boundary | Invariant |
|---|---|---|
| U0 | Auth+CSRF/Origin, request/file/envelope/count/resourcepreflight | Clientpreflight khôngtrusted; reject trước unboundedbuffer. File mới không được publish |
| U1=A | Check operation receipt/lifecycle; reserve accountstorage/transformbudget; insertassetACTIVE/readinessPENDING, generation, SOURCEobjectRESERVED, journal+work pin | Reservation thành công mới đượcstreamPUT; retry reuseoperation; no externalcall trongbatch |
| U2=X | Stream source to exactprivate R2key, actual byte cap/hash; cancel on invalid | Partial/unknown object vẫnprivate; khôngREADY |
| U3=V/C | Verify content/magic/dimensions qua approved boundedimageadapter; R2 source hash/size; checkpointVERIFIED, jobPROCESS_IMAGE+4intent metadata | Invalid source=>FAILED+gcjournal; noCPUfullbufferdecode fallback |
| U4=X/C | For eachprofile: persistintent→Imagescall→streamPUT output→verify→CAScheckpoint | Nextprofile sauoutputcheckpoint; bốn profiles cốđịnh |
| U5=A | Assert4outputsVERIFIED/sourcevalid/token/generationACTIVE; READY, releasework pin/settlereservation | KhôngREADYpartial |
| U6=A | Expectedrevision+readiness+ACTIVE+placements<=200+allrefs; cancelMARKED/resetgrace; attach/replace refs, reviseproject, receipt | Oldrefs detached atomic; khôngR2delete ngay; draft refs làownership |

| Crash point | Recovery bắt buộc / oracle |
|---|---|
| BeforeU1commit | Zero new asset/reservation/object sideeffects |
| AfterU1 beforePUT | JournalRESERVED đượcreclaim; release only provably unusedreservation; không mấtoperation ID |
| DuringPUT / response lost | Reconcileexactkey+hash, do notcreate newgeneration blindly; HEAD error notABSENT |
| AfterR2commit beforeU3 | Journal tìm đượcobject; checkpoint hoặc markorphan sau noownership/pins/grace; không xóa ngay |
| AfterImageaccept/outputPUT beforecheckpoint | Check outputkey andchecksum; rerender only boundedwithusagebudget, không giảImagesdedupe |
| AfterU5 beforeattach | READYassetunattached giữ journal/grace; khôngpublic |
| DuringU6 assertion failure / response lost | Atomicold/newrefs; receipt+revision xác định outcome; nếuGC đãDELETING thì422MEDIA_REFERENCE_INVALID, khôngresurrect |

### 2.2 Lead + email + budget

| Step | Plan / boundary | Invariant |
|---|---|---|
| L0 | ValidatepublicOrigin/body/rate/proof; fingerprint; lookupreceipt | Replayreceipt không tiêuquota lần2; payloadconflict409 |
| L1=A | Recheckidempotency/rate/globalbudget; reserve first send admission slot+DB budget; insertLead+snapshot+CONTACT_EMAILjob+PREPAREDintent+receipt | Commit all hoặc none. **P04** rejectionnew lead khi không cònfirst sendcapacity được duyệt trước áp dụng |
| L2 | Return201receipt onlyafter commit | Không chờemail; lostresponse replayidempotent |
| L3=A | Claimjoblease; suppression/deadline/currentbudget check; firstattempt once; attemptSTARTED+quota STARTED+CALL_STARTED+checkpoint | Exactlyone eligibleowner ghiintent; suppressionwins trướcbatch=>nocall |
| L4=X | Resendcall stablekey/payload with10sdeadline | DB không giữ transaction quaHTTP; callinflight không thể revoke bằng D1token |
| L5=A | Token/CASrecord outcome; acceptedCONFIRMED, timeoutUNKNOWN, permanenterrorPERMANENT_FAILURE; jobcomplete/retry/manual; conservativequota charge | Worker cũ không đèresult; unknown khôngrefund, no PII |

| Crash point | Recovery / oracle |
|---|---|
| BeforeL1 / rollback | NoLead/snapshot/job/receipt/reservation; HTTPsafeerror |
| AfterL1 before201 | Onecommitted lead+job; retryreturnsreceipt, nosecondslot |
| Afterclaim beforeL3 | Leaseexpiry reclaim; attempts budget; nointentSTARTED thì chưaexternalcall theo protocol |
| AfterL3 before/duringL4 | Có thể chưa hoặc đãsend; treatUNKNOWN; cùngkey replay trongwindow vàbudget/suppression nếueligible, không ghiunsent suy đoán |
| Afteraccept beforeL5 | UNKNOWN until evidence; no newprovider/key; after23h manual |
| Tombstone beforeL3 | Cancel/suppressjob, no call, release only neverSTARTEDreservation |
| Tombstone afterL3/callalreadyinflight | Không hứa unsend. Markcancellation+UNKNOWN, don't initiate anothercall/retry; minimizePII, reconcileprovideraccepted; exposeaudit metadata only |
| Day/month rollover before call | Rebookactual sendUTCwindow atomic before call, not assume slot tạoLead hômqua cover hômnay; cannotreserve=>manual/finitewait, not infinitequeue |

### 2.3 Delete và unpublish

Hai commands khác nhau, không nhập thành hard deleteProject mới:

- **P-unpublish A:** session+CSRF/expectedRevision → assert published/currenthomepageconstraints → statusDRAFT+homepagerefupdates+revision+audit/receipt atomic. Không xóa draftmediaownership hoặcR2. Newread saucommit dùngcurrentref; no-store. Lostresponse resolve receipt/revision; zero externalpurge trongbaseline.
- **D1 tombstone A:** verifiedrequest hoặcretentionexpiry → idempotentdeletionevent+suppressions+deletionrequest+LEDGERexportintent; hideallUIreads và cancel futuredispatch; audit chỉopaqueIDs. Hard delete_due<=request+7d.
- **D2 external:** persist/verify independentledger+trustedcheckpoint như1.1. Hard delete chỉ sauledgerverified; mấtledger threatens7d=>incident+NO-GO, không tự xóa evidence làmrestoreunsafe.
- **D3 hard delete A:** reassertLEDGERED/token/suppression → redact/deletejobs payloads/typedPII, remove relevantreceiptsPII/fingerprintpolicy, deletelead_estimates (FKcascadeđượckiểm), deletelead. `no_estimate_update` không cản DELETE; không UPDATE snapshotimmutable để lách. Intent/jobterminalmetadataopaque có thểretain>=30d; noFK buộc giữLeadPII. MarkHARD_DELETED và auditminimal cùngbatch.

Crash beforeD1commit=>noackdeleted; afterD1=>hidemustpersist+dispatchblocked; afterD2objectaccept beforecheckpoint=>verifyexactevent thenpublishcheckpoint; afterD2 beforeD3=>resumehard delete; afterD3 response lost=>ledger/tombstone chứngminhidempotentdone. Restoreold DB beforeallledgerreplay=>readinessclosed, không allowdispatcher chạy dùjobdue. Deletebudgetoutage không được chuyển thành200success.

### 2.4 CronGC, reclaim và checkpoint

Tick acquires maintenancelease, then bounded units: (R1)reclaimexpiredjobs; (R2)dueledgerexport/hard delete; (R3)GCmark; (R4)GCsweep; persistkeysetprogress. Các loại không starveletiondeadline. Cadence/chunk bounds xem3.1, gateFreeCPU10ms không được bypass bằngwaitUntil.

1. ReclaimA: assertRUNNING+`lease_until<=now`+eligibleattempts; issue newtoken/lease, incrementattempt; attempts>=5 =>FAILED, completed_at set, leasefieldsNULL. Dispatchhandler đọctypedintent trướccall. Expiredtoken complete409LEASE_LOST nội bộ, không tựmapraAPIbusiness nếuendpoint không có.
2. MarkA: noownership/work pin/backup pin, setunreferenced_since once; eligible_after=since+7d. Newrefcancel/resetin attachbatch; MARKED khôngkhóaattach.
3. SweepA: recheckallrefs/grace, token andlifecycleACTIVE; transitionDELETING, fencegeneration, enumerate immutableownedkeys boundedfrommanifest. Active backup pin=>defer, không bỏpin.
4. ExternalDELETE/verify từngkey; CcheckpointABSENT onlyonpositiveproofabsence; unknown persistsDELETE_UNKNOWN; failedHTTP giữcandidate.
5. FinalizeA: correctfence+allkeysABSENT+no refs; deletevariants/media metadataFKsafe, lifecycleDELETEDtombstone; release storage reservation onlywhenphysicalabsenceknown. Backupcopies không xóa bởi liveGC; riêngbackupexpiryworkflow.

| Crash point | Required invariant |
|---|---|
| Beforeclaim / afterclaim beforehandler | Newtoken giữ quyền; lease expires thìreclaim, staleowner can'tcomplete |
| Aftermark beforegrace / newattach | CancelMARKED atomic; original cònretained; noDELETE |
| AfterDELETING beforefirstDELETE | Attach/pinconflict; samegenerationreclaim resumes |
| AfteroneDELETE beforecheckpoint | Retryexactkey/reconcile; ABSENTidempotent, không newkey |
| AfterallDELETE beforefinalize | SafeFKfinalize afterverify; ledger/progress surviveworkerrestart |
| Reclaimercrash / D1unavailable | Cursor/tokens persisted; noclaimgap skip, alertbacklog, notspinunbounded |
| Twoowners / expiringbackup pin | TokenCAS + DELETINGexclusion; only confirmedbackupdeletionreleasespin; staleexternalDELETE không nhắm asset đangACTIVE lại |

## 3. Quantitative bounds và errors

### 3.1 Hằng số test profile

| Constant | Giá trị / origin | Boundary oracle |
|---|---|---|
| File bytes |20.000.000B, B |19.999.999/20.000.000 passbyteguard;20.000.001 reject413. Acceptance toànpipeline còn cần type/decode/pixels |
| Multipart envelope |20.065.536B =file+65.536B overhead, **P05** |Countentirestream; atcap allowed nếuvalid, +1reject413. Exactlyonefilefield; extra/nonfilefields rejected422; headers/boundary parsing bounded |
| Multipart metadata |Totalpartheaders<=16.384B, filename<=255UTF8bytes, boundary<=70ASCIIchars, **P05** |Filename không làmR2key; header/boundaryinvalid=>422/400parser theoerrorbelow; recordUTF8bytes khôngJScharlength |
| Pixels |width×height<=40.000.000, B |Integer arithmetic trướcallocation; overflow/nonpositive invalid; above413IMAGE_PIXEL_LIMIT |
| Width / height |Each<=16.384px, **P06** |Validproduct<=40MP nhưng oneaxis16.385reject413IMAGE_PIXEL_LIMIT; no-imagebufferdecode trongWorker để kiểm |
| Output profiles |4WebP widths480/960/1600/2400,q80, B |actualwidth=min(source,target), sourcealpha/orientation/EXIF/GPSconformance; noAVIFextra |
| Outputbytes bound |<=8.000.000B perprofile, **P07** |stream output+1abort/nonREADY; purposeboundedreservation/memory, khôngsecuritybypass. Có thểrejectảnh hợp lệbaseline=>Owner duyệt |
| Project placements |<=200total, gallery<=196,B |200accept nếuslotsotherconstraintsđạt;201reject422VALIDATION_FAILED; countplacements khácuniqueassets |
| Project unique asset cap |Không thêm sốthấp mới; uniqueattached<=placements, D |Accountadmissionbytes mới làlimitingpredicate; measuringaveragephoto count chưa phải quyền hạbaseline |
| Storage reservation |New asset pessimistic52.000.000B(source20M+4×8M), **P07** |Reserveước lượng trênmaxacceptedoutputs; settleactual khiVERIFIED; retry same keys khôngreserve2lần; outputoversizefailcapability |
| Account storage planning |<=7GB totalplannedaverage/live+variants+orphans+backupshare; >=30% everyquotaheadroom, Binterpretation |7GBnewupload/month khôngphải7GBtotal. Backup14d có thể cầnverifiedcopies/checksums; không mặc định mộtbackupcopy haydedupe50% |
| GC / backup |orphan7d;backup14d,B |Grace liên tục khôngref; pins khôngexpirechỉvìtimestamp; storageactualincludesfaileddeletes |
| Lead deletion |12calendar months fromreceivedAt; hideimmediate; hard delete<=7drequest,B |CalendarUTCclampday:31Jan+12mo handlesleapdeterministically; requestfirsttombstoneidempotent; no PIIpostdelete |
| Email planning |70/day,2.100/month, ceiling70% của100/3.000, Bderived |Calendar31d70/day=2.170>2.100=>rejectnewadmissionwhenwindow full, notGO; sharedaccount usage tínhchung |
| Retry |<=5attempts/24h; autoResendwindow23h,B |now>=first+23h =>no autoexternalcall; FIRSTimmutable;10srequestdeadline khôngreleaseunknownquota |
| Firstdispatch backlog |Startwithin15min ofLeadcommit; max70undispatchednotifications, **P04** |Noqueueforever: beyonddeadline/manual+alert, freezeadmissionwhenbacklogbreached; retries giữ23hwindow, khôngphải mọiemailphảiDELIVERED15min |
| Job lease |email60s,image120s,heartbeatbefore1/3,Bproposedexisting |Expiry<=now; eventloopkillstillpossible; clock/latencyboundcheckfirstattemptdeadline |
| Maintenance scheduler |tickevery1min; max1externalobject/profileunit perhandler; reclaim/page10rows, checkpointyielduponbudget, **P08** |Test1/10/11rows+restart; đâykhôngcamkếtfit10ms. MeasureotherwiseNO-GO, khôngtựnângchunk/paid |
| Stream timeout |Maxuploadwall60s, idle10s, transformattempt30s,R2attempt15s, **P09** |Timeoutabortcancellationbest-effort, externalmaycontinue=>UNKNOWN. DistinctfromCPU andlease |
| Runtime |FreeHTTP/Cron10msCPU,128MBmemory,Bverifiedconstraint |CPU population/limiterrors; NOT_AVAILABLE khôngđiền0; managedImagesdurationseparate |
| SLO |BM01readp95<=500ms;BM05lead<=1s;technicalindexed<=200ms/write<=350ms;success>=99,9%, B |Nochange; measuredvalidtrial,errors/timeoutsinclude; incomplete=>insufficientevidence |

Không lấy filecompressedbytes để suy decodedmemory. Clientvalidation/compressionoptional khôngthayserverguard; đối với malformed/decompression-heavy ảnh, decoder capability phải đượcverify bằngrealbinding trước GO. ProposalP05–P09 là test profile, chưasửaTDDacceptedinput set; spec không thể biến mọi định lượng mới thànhAPPROVED chỉbằng ghiFINAL.

### 3.2 Budget admission: không infinite queue

QuotaWindows gồm UTCday/month, monotonicused và reservations; nhữngcounter này vẫn có thểrollback theoD1 snapshot nên **restore phải rebuild/reconcile từ independentprovider/account usage trước mở writes/dispatcher**. Unknown telemetry hoặc epochconflict=>capacityunverified, blockadmission; khôngrestoreDBcũrồi coiquota về0.

Đề xuất **P04**: max age account-quota snapshot60s; local reservations/attempts là counter authoritative cho KGX, delayed external metrics chỉ để reconcile chứ không thay local count. Nếu account có workload khác không có bounded shared-use feed thì không thể chứng minh headroom30%; block capacity gate, không giả quota còn trống. Độ trễ provider dashboard có thể làm profile60s không khả thi: phải Owner duyệt profile mới hoặc bố trí isolation/measurement, không âm thầm dùng stale data.

New Lead L1 đặtfirst sendreservationmộtunit cho period dựkiếncall; actual send phải revalidateperiod. RetrysameResendkey vẫn reserveconservatively cho mỗiexternalattempt trừkhi có bằngchứngproviderkhôngcharge/sendmới; khôngrefundUNKNOWN. Release reservation chỉ PREPARED/provablyunsent cancelled; STARTED bị giữđếnreconcile. Retrybudget5 là maximum, khônghứa70leadsđềuđược5attempt trongFree. Allsdkretries tắt hoặcđếmchungattemptbudget.

**P04 business decision:** khi không còn first sendadmission slot/accounttelemetryfresh hoặcqueuebacklogdeadlinebreached, reject **new** submission trước commit503CAPACITY_EXHAUSTED (new codeP10), `Retry-After:60`seconds (**P09**), UIgiữform và thông báo chưa nhậnlead. Cùngidempotencykeyđãcommit phải replay201receipt, khôngreject vìquota giờđầy. Rateabuse429kháccapacity503. Không có emailproviderrequest trong LeadHTTP. Existingcommitted lead vẫndurable; cóbudgetcho retry thìchạy bounded; hếtbudget/window thìMANUAL_REVIEW+alert, khôngdropLead, no autofailover/newkey. Owner phảichấpnhận loss-of-admission behavior này hoặcphê duyệtalternative boundednotificationpolicy trước implementation; không âm thầm đổi businessflow.

R2admission checksbytes/ops/transforms/day/month tổng account+knownothersusage trướcU1. Unknown/delete/pinnedstorage khôngrefund; reserve52MB chưa gồm sốcopiesbackup thực. Recoverybackupplan phảireservepeakstorage ngaytrướccopy vàđừngmarkbackupVERIFIED khi khôngđủbudget. New assetrejected nếupredictheadroom<30%; source20Mkhôngbịâmthầmhạ nhưng lượngassetđượcnhận cóthểbịcapacitygate. Chi phí$0 khônghardbillingcapprovider; stoprules vàoperatorapproval táchbiệt.

### 3.3 HTTP / safe error contract

Admission U1 còn phải dành đủ **future mandatory backup overhead**, không đợi đến giờ backup mới phát hiện không đủ dung lượng rồi vi phạm RPO. Reservation = live-object bound + verified backup-copy multiplicity × object bound + per-set manifest/DB snapshot growth + retained orphan/UNKNOWN reservations + other-account usage. Không giả định14 ngày nghĩa14 bản media đầy đủ, cũng không giả định đã có content-addressed dedupe một-copy: multiplicity chỉ giảm khi backup adapter/manifest/restore chứng minh tái sử dụng immutable objects an toàn. Chưa biết multiplicity thì capacity gate BLOCKED. Allowance và headroom phải tính cả snapshots D1, ledger/catalog và media trên cùng account; backup ở failure-domain khác cần budget riêng. P02 phải đóng trước admission production.

Giữ envelope `{error:{code,message,requestId,fieldErrors?}}`; requestIdUUID, fieldErrorsJSONPointer/mã/message, khôngraw input/providerbody/SQL/stack. Genericlocalizedmessages từallowlist. No-store cả2xx/4xx/5xx doapp; Access/edge-generatederrors phải kiểmriêng, khôngclaimappmiddlewarekiểmsoátđượcedgeerrors. Appunknownerror500 không lột thànhvalidation422 đểtestPASS.

| Condition | HTTP / code | Origin / retry oracle |
|---|---|---|
| MalformedJSON |400MALFORMED_JSON |B;zero mutation |
| Invalid/truncatedmultipartsyntax |400MALFORMED_MULTIPART |**P10new code**, no parserdetail/raw filename |
| File/envelope too large |413PAYLOAD_TOO_LARGE |Bcode; stopstream, privateorphanjournal ifPUTbegun |
| Pixels/axislimit |413IMAGE_PIXEL_LIMIT |Bcode, axisextensionP06 |
| MIME/formatunsupported |415UNSUPPORTED_MEDIA_TYPE |B |
| Corrupt/animated/disalloweddecode |415INVALID_IMAGE_CONTENT |Bcode; no decoderstack |
| Extrafile/metadata/placementlimit |422VALIDATION_FAILED |B; fieldErrors `/file` orcontractpath, noechoPII |
| ACTIVE/READY/refpredicate fails |422MEDIA_NOT_READY orMEDIA_REFERENCE_INVALID |B, exactbranchidinternalnotSQL |
| Stalerevision |409REVISION_CONFLICT |B;no partial refs |
| Idempotencypayload mismatch |409IDEMPOTENCY_PAYLOAD_CONFLICT |B;no secondreservation |
| Absent/draft/nonpublicmedia |404NOT_FOUND |B; don't distinguishexistence |
| Missing/invalidAccessJWT orapp session |401AUTH_REQUIRED; expiredapp session401SESSION_EXPIRED |Bcodes; headerpresencealoneinsufficient; samegenericauthmessage |
| Subjectknownbutnotallowed/disabled |403ACCESS_FORBIDDEN |**P10new code**; alternatively existinggeneric403authpolicyneedscontractdecision; cannot inventreturnedimplementedcode |
| InvalidOrigin/CSRF |403ORIGIN_FORBIDDEN /CSRF_INVALID |B;no auto mutationretry |
| Invalidcursor |400INVALID_CURSOR |B;signature/filter/versioncheck |
| Abusethrottle |429RATE_LIMITED |B; boundedRetry-After, no PIIratekey |
| Capacitybudget/backlog unavailable |503CAPACITY_EXHAUSTED |**P04/P10**;new leadnotcommitted, exceptionidempotentreplay |
| D1busy/storageoutage/providerdeadline in syncIO |503DATABASE_BUSY /STORAGE_UNAVAILABLE /DEPENDENCY_TIMEOUT |B; do notclaim emailfailedHTTPforalreadyleadcommitted; use asyncjobstate |
| EstimatorOFF /invalidproof |409ESTIMATOR_UNAVAILABLE /422INVALID_ESTIMATE_PROOF /EXPIRED_ESTIMATE_PROOF |B;noformula syntheticproduction |
| Unhandledinternal |500INTERNAL_ERROR |B; no stack, SQL,secrets,PII |

Lease lost, provider UNKNOWN và GC DELETE_UNKNOWN là internal typed outcomes, không phải HTTP business endpoint mới. Job codes LEASE_LOST/IMAGE_PROCESSING_FAILED/EMAIL_PROVIDER_TEMPORARY/PERMANENT tiếp tục dùng safe reason; provider401 do secret sai không được trả401 cho visitor như thể visitor chưa đăng nhập. Không gửi201 nếu D1 commit chưa xác định; retry cùng key để resolve outcome.

## 4. Security / auth / isolation verification spec

| Boundary | Fixtures / exactchecks | Expected / evidence |
|---|---|---|
| JWTunit |Unsigned/alg-none/wrong alg, invalid signature, issuer/audstring-or-array mismatch, exp<=now, future nbf, missing/invalid subject, disabledlocalAdmin |Fixedallowlistalg+issuer+aud+claims parser; no token/bodylogs; known subjectmapsstableAdminId; noemaildomainprovision |
| JWKSunitcold/warm |Coldvalidkid fetch; warmcache; keyrotationnewkid; badkidstorm; upstreamtimeout/invalidJSON/oversizedJWK |**P11** proposecacheTTL5min, bounded2fetch/min/issuer, fetchdeadline2s, max64KiBJWKS/max8keys; coalesceconcurrentrefresh; unknownkiddeniedifcannotrefresh; noarbitraryjku/x5uURLfollow |
| Clockunit |exp/nbfequality, +/-drift, retry23h edge |**P11** skewallowance30s forJWTclaims only; doesn'textendemail23h orsessionabsolute12h; actualrevocation/JWKSwindowdocumented |
| Localisolation |Testissuer/keys/fake clock/verifier injection; inspect productioncomposition; sendfakeheader/envflag |No deployedbypass orlocalstubtrusted; fixturesneverproductionsecrets; fakeverifierunitPASS not AccessPASS |
| ActualAccess+IdPstaging |AllowedAdminMFA, noMFA, wrong subject/domain, recovery/revoke; recordpolicyAUD/issuer testvaluesmasked |MFAenforced, subjectallowlist+appactive; actualpolicy/accesssessionrevocationobserved; oldcachedJWT validuntilpolicy/claimsunlessapplocallyrevoked |
| Originbypass |workers.dev/preview/customalias/directHTTProute, wrongHost/XForwardedHeaders; actualAdminUI/API/media |DisablealternateoriginorJWTfailclosedatapp; TLS/hostallowlist; publicroutes cannotaliasAdmin. BrowserredirectAccess vsAPI401 documented |
| Session+CSRF |FreshbootstrapPOST, crosssitesubmission, wrongCSRF/Origin, twoTabs, idle30min/absolute12h, sessionrotate |CSRFrequiredascontract; GETneverbootstrap/mutate; sameSiteLaxnotsoledefense; tokenshashedDB, no PIIlocalStorage |
| Logout |Apprevoke+cookieclear; top-levelsamehostAccesslogout; refresh/back, oldtab, explicitloginagain, IdPsessionstillalive |NoautoPOSTlogin afterlogout; old app sessiondenied; IdPglobalLogoutseparate; noarbitraryreturnURL/openredirect |
| Publicwrite |PublicOrigin/rate/body/idempotency/proof, forgedAccessheader, distributedbots, trustedproxyIP |NoAdminJWTrequirementforlead; limiterstableoutsideisolate; Turnstileiflaterchosenmustserververifyaction/hostname, notmandatorynewdependency |
| Read/privacy/cache |2xx/4xx/5xx appheaders, mediaoldURLpostunpublish, sharedpublishedrefs,originalR2direct,serviceworker/CDNoverride |no-storecontent/media/errors; onlyfingerprintstaticimmutable; no contentKVcache. Freshreadafter commitdeniesprivate, alreadydownloadedbytesnotrecallable |

Staging tests không được dùng account/URL đãcleanup. Wave3 cầnnewexplicitexecutionapproval/resources/budget; spec không cấp phépdeploy. Access-controllederrors vàbrowserredirects phải được capture riêngvớiapp-generatedHTTP; không ngụy trangedgebehavior bằngfakeHTTPmock.

**P12 — abuse test profile cần duyệt:** lead per trusted-IP HMAC bucket tối đa3 new submissions/10min và10/ngày, idempotent replay không tính new admission; public reads60/phút/IP, burst10/10s; account-wide envelope vẫn dưới300requests/phút, không hứa bottraffic vô hạn. Atomic count bằng rate_limit_windows, hash key có namespace/keyVersion và expiry; không lưu rawIP trong ledger/job. Test limit-1/limit/limit+1, clock rollover, hai isolates, spoofedforwardingheader và NAT nhiều khách; profile có thể cần điều chỉnh trước release, không coi thông số này là baseline đã duyệt. Baseline URL import giữ timeout20s/max3redirects và same20MB/40MP guards; mỗi hop kiểm source allowlist/IP, không cố implement DNS pinning nếu runtime không chứng minh được. Estimator registry rỗng phải OFF, inputSchema null; không thêm formula để chạy test.

## 5. Wave plan và execution contract

Mapping phụ lục JSON/CSV có **đúng46RELEASE_REQUIRED**, một primarywave/case, có secondarywave khi cần. 10slice và4future không biếnthành46targetPASS. Case có unitPASS nhưngstagingrequired chưađạt vẫn`PARTIAL`, khôngfullPASS.

| Wave | Scope / entry | Exit criteria | Stop rules |
|---|---|---|---|
| W1LocalDeterministic |Owner dispositionP01–P12 cho casebịảnhhưởng; migration/handlersđãimplement đểtestthật; unitbarriers/fake clock vớicode thật, khôngmôhìnhtựviếtđểcertifyabsentcode |Allassignedassertions PASS onpinnedsource; criticalrace/crashordersenumerated; separateNOT_IMPLEMENTED forabsenthandler; rejectPIIfields; immutablefirstAttempt |Anydata-loss/privacy/fencingcounterexample=>stopaffectedflow, retaintrace. Unsupportedprofile/proposalnotapproved=>BLOCKED, khôngrelaxoracle |
| W2D1/StreamContract |W1relevantPASS; versionedmigrationDDLready+backfill/recovery; localSQLite+MiniflareD1; streamfixtures/expectedHTTP/body; no newnetworkprovider |Realhandlers+adapter batchrollback, FK/index/assertions/races, triggerincludingfalse-zero-rowguard; actualstreamlimit/partialPUTrecovery usingavailableownedadapter. MissingR2/ImagesrealproofremainsW3 |Partialcommit, keyresurrection, PIIleak, 1unboundedscan/streamalloc=>stop; nofullfeaturePASSfromstub; no remote callwithoutW3approval |
| W3ApprovedStaging |Explicitnamedresources/cleanup+budgetapproval; W1/W2relevantPASS, knownpinnedbuild/schema/providerconfig andvalidAccesshostname; telemetryready |ActualD1/R2/Images/Resend+AccessMFA/logout/directorigin,ledgerrestorewithindependentanchor, providerunknown/crashandprivacy; everyassertion linksrawHTTP/DB/objects+logsredacted |Unexplained5xx/1102, quota/PII/deletionloss/crossresourceimpact,budgetrisk=>haltnewload; preserve/reconcileinflight; cleanupownedresourcesonlyasperapproval |
| W4Capacity/SLO |W3functional/securityPASS; targetphoto/data/serviceweights, sharedusage+allquotasfresh; approvedboundedloadlocation/duration3validrepeats; W4budget/stopplanaccepted |Full6workloadmatrixVU1/5/10/20 asapproved; BM01/BM05protocolsseparate; <=allbaselineSLO, >=99,9%eachtrial, >=30%eachquotadimension, noauthregression, restore/capacityevidencecomplete |Anyquotaerror/uncertainbudget/abnormal5xx/timeout/CPUlimit/memorypressure orimpactotherresources=>stopgroup, abortkept; telemetrymissing=>INSUFFICIENTEVIDENCE, nofill0; no50/100VUwithoutapproval |

W1fake clock/barriers là côngcụ điều khiển schedule củaimplementation thật; providerfaultadapter chỉkiểm callerlogic, khôngcertifyResend/Image/D1capability. Không chạyW1nhưsimulator khi persistence chưa đượccode. W2local D1khôngtựchứngminhproductionregionCPU/quota. W3/W4 có thể cần nhiều đợt để nằm trong budget; notrunkhácfail.

**Chỉ tiêu execution mỗicase:** caseID, profile/proposalversions, requirementauthority, Givenfixture hash+PIIcanarysynthetic, Whenbarrier/clock/faultsequence, expectedstatus/code/DBdiff/objectdiff/providerattemptcount, actual+rawreceiptpaths, source/config/schemahashbefore/after, actualruntime/plan/region/timezone, token/keyredaction, metricsCPU/wall/SQL/clientlatency riêng, D1rows/R2bytes+ops/Imageoperations/emailattempts, ownedcleanup. Teststatuses `PASS/FAIL/BLOCKED/NOT_IMPLEMENTED/NOT_TESTED/PARTIAL`; FAILtạihistoricalreceipt không bịoverwrite.

NoGOuntilallmandatorygatesverified; acceptedriskkhông đổiSLOFAILthànhPASS, cũngkhôngcho bypassPIIdeletion/authinvariant. OwnerProjectOwner duyệtproposals và mới execution; QAownsoracles, Backendownsmigrations/atomicplans, DevOpsownstelemetry/quota/restore khi được giao; đây làđề xuất phân công, khônggửimessage bên ngoài.

## 6. Owner decisions cần đóng trước implementation/test gate tương ứng

| ID | Quyết định đề xuất ngoài baseline | Gate bị chặn nếu chưa duyệt |
|---|---|---|
| P01 |Ledgerexactrecordallowlist/max1KiB, opaqueLeadID mặc định, không PII; metadatafields đượcgiữnhư1.1 |CO01/CO02/DI03 |
| P02 |Independentledger/controlcheckpoint/credentials/recoverylocation ngoàiD1rollback; storageplan$0 vàfailure-domainkhông đượcgiảđịnh |DI03/CO04/restore, noresourcecreationauthorized |
| P03 |Ledgerminimum30d vàconditionalexpiry/pins lifecycle, khôngunboundedretention |CO01–CO04 |
| P04 |Failclosednew leadadmission theoemailcapacity; firstdispatch15min/backlog70; already committed leadsreconcile/manual |BL03/BL05/ST04/CO03; đây làbusinessbehavior cầnchốt |
| P05 |Multipart20.065.536B, headers16KiB/filename255B/boundary70chars, exactlyonefile |IE01/IE03/IE05 |
| P06 |Maxwidth/height16.384px bổsung40MP |IE02/IE05/mediaacceptance |
| P07 |Output8MB/profile và52MBnew assetreservation, capacitymodelbackupactual; no newlowerphoto-countcapyet |SC01/SC02/BL02/IN04 |
| P08 |Maintenancecadence1min/max1externalunit/page10; stillmustmeasure10ms |SC04/EN02/EC04 |
| P09 |Upload60s/idle10s/R2attempt15s/image30s, fixedcapacityRetry-After60s vàclock/deadlinespolicy |IE03/EC02/EC03/SC04 |
| P10 |NewHTTPcodesMALFORMED_MULTIPART/ACCESS_FORBIDDEN/CAPACITY_EXHAUSTED, subsequentcanonicalAPIamendmentseparate |HTTPoraclemappingcasefamilyaffected |
| P11 |JWKS5minTTL/2refreshperminute/2s/64KiB/8keys/JWTskew30s; sessionrevocationwindowverified |AU01/EN01/EN02/UT04 |
| P12 |Numeric rate-limit profile cho lead/public reads và trusted proxy-IP budget như mục4 |UT03/AU03/SC03; NAT và actual traffic cần được Owner xem xét |

“Giải quyết dứt điểm” ở spec nghĩa mọi ranhgiới cólựa chọn cụ thể và predicate/oracle; không cóplaceholder ngầmthayOwner approval. Proposedprofile có thểbịOwner đổi trướccode; sửa spec/mappingversionmới, khôngghiđèTDD/old receipt đểtạoPASS.

## 7. Sources và traceability

- [TDD](../docs/TDD.md), E.6–E.10 vàC.3, canonical [SQL](../docs/contracts/schema.sqlite.sql)/[OpenAPI](../docs/contracts/openapi.json), [cases60](KGX-TDD-SCENARIO-CASES.json); source hash trongmappingmới.
- [D1batch](https://developers.cloudflare.com/d1/worker-api/d1-database/): sequentialpreparedstatements/batch transaction rollback, khônginteractivecallbackawait.
- [R2consistency](https://developers.cloudflare.com/r2/reference/consistency/): originobjectoperationsconsistency khôngbiến thànhD1/R2distributedtransaction; cache/publicdelivery semantics khác, baselinekhôngcachecontent.
- [Resendidempotency](https://resend.com/docs/dashboard/emails/idempotency-keys): keywindow24h vàsame key replay; local policy23h không đượcextendkhiretry. Không suyImages cócùngAPIguarantee.

Chỉ kiểm tra tính đầyđủ mapping và fingerprints ở lượt này; khôngmigrationexecution, không newtestPASS, khôngproofhandler/providerchưa tồn tại. Filemới khôngphủđịnhTDD2.1FINAL, atlas hoặccoveragebaseline.

## Phụ lục — Mapping46scenario, primarywave và approvals

Primarywave là điểm bắt đầu proof, không là fullPASS nếu requiredWaves trongJSON chưa hoàn tất. Các thông số mới Pxx phải được Owner duyệt; không cần Owner phê duyệt lại những invariant B.

| Case | Primary wave | Required waves | Spec sections | Owner dependencies |
|---|---|---|---|---|
| KGX-UT02 | W3 | W1, W3 | 4 | P11 |
| KGX-UT03 | W4 | W1, W2, W3, W4 | 3.2, 4 | P04, P12 |
| KGX-UT04 | W3 | W1, W3 | 4 | P11 |
| KGX-IE01 | W2 | W2, W3 | 2.1, 3.1 | P05 |
| KGX-IE02 | W2 | W2, W3 | 3.1 | P06 |
| KGX-IE03 | W2 | W1, W2, W3 | 2.1, 3.1 | P05, P09 |
| KGX-IE05 | W2 | W2, W3, W4 | 2.1, 3.1 | P05, P06, P07 |
| KGX-TM01 | W1 | W1, W2, W3 | 1.2, 2.1, 2.4 | Không thêm thông số mới |
| KGX-TM02 | W1 | W1, W2, W3 | 1.2, 2.4 | Không thêm thông số mới |
| KGX-TM03 | W1 | W1, W2, W3 | 2.1, 2.3 | P10 |
| KGX-SC01 | W4 | W2, W3, W4 | 3.1 | P07 |
| KGX-SC02 | W4 | W1, W3, W4 | 1.1, 3.1, 3.2 | P02, P03, P07 |
| KGX-SC03 | W4 | W2, W3, W4 | 3.1, 3.2, 4 | P04, P12 |
| KGX-SC04 | W4 | W1, W2, W3, W4 | 2.4, 3.1 | P08, P09 |
| KGX-ST03 | W1 | W1, W2, W3 | 1.2, 1.3, 2.1 | P07 |
| KGX-ST04 | W1 | W1, W2, W3 | 1.3, 2.2 | P04 |
| KGX-ST05 | W1 | W1, W2, W3 | 1.2, 2.4 | Không thêm thông số mới |
| KGX-EN01 | W1 | W1, W2, W3 | 4 | P11 |
| KGX-EN02 | W4 | W3, W4 | 3.1, 4 | P08, P11 |
| KGX-EN03 | W4 | W2, W3, W4 | 2.1, 3.1 | P05, P06, P07, P08 |
| KGX-EN04 | W2 | W2, W3 | 3.1 | P05, P06 |
| KGX-EC02 | W1 | W1, W2, W3 | 1.2, 2.1 | P07, P09 |
| KGX-EC03 | W1 | W1, W2, W3 | 1.2, 2.4 | P09 |
| KGX-EC04 | W1 | W1, W2, W3, W4 | 1.1, 2.3, 2.4 | P02, P03, P08 |
| KGX-EC05 | W3 | W1, W3, W4 | 1.3, 3.2 | P04 |
| KGX-AU01 | W1 | W1, W3 | 4 | P11 |
| KGX-AU02 | W3 | W1, W3 | 4 | Không thêm thông số mới |
| KGX-AU03 | W3 | W1, W2, W3 | 4 | P12 |
| KGX-AU04 | W3 | W1, W2, W3 | 2.3, 4 | Không thêm thông số mới |
| KGX-AU05 | W3 | W2, W3 | 4 | Không thêm thông số mới |
| KGX-DI01 | W1 | W1, W2, W3 | 1.1, 1.2, 2.4 | Không thêm thông số mới |
| KGX-DI02 | W1 | W1, W2, W3 | 2.1, 2.3 | Không thêm thông số mới |
| KGX-DI03 | W1 | W1, W2, W3 | 1.1, 2.3 | P01, P02, P03 |
| KGX-DI04 | W2 | W1, W2, W3 | 1.4 | Không thêm thông số mới |
| KGX-IN01 | W1 | W1, W2, W3 | 1.3, 2.2, 3.1 | Không thêm thông số mới |
| KGX-IN02 | W3 | W1, W3 | 1.3, 3.3 | P04, P09 |
| KGX-IN03 | W2 | W1, W2, W3 | 4 | P05, P06 |
| KGX-IN04 | W3 | W2, W3, W4 | 1.3, 2.1, 3.1 | P07 |
| KGX-CO01 | W1 | W1, W2, W3 | 1.1, 1.4 | P01, P03 |
| KGX-CO02 | W1 | W1, W2, W3 | 1.1 | P01, P02, P03 |
| KGX-CO03 | W1 | W1, W2, W3 | 1.1, 1.3, 2.3 | P01, P02, P03, P04 |
| KGX-CO04 | W1 | W1, W2, W3 | 1.1, 2.3 | P02, P03 |
| KGX-BL01 | W2 | W1, W2, W3 | 4 | Không thêm thông số mới |
| KGX-BL02 | W4 | W1, W3, W4 | 3.1, 3.2 | P07 |
| KGX-BL03 | W1 | W1, W2, W3, W4 | 2.2, 3.2 | P04, P09, P10 |
| KGX-BL05 | W4 | W1, W2, W3, W4 | 3.2, 5 | P04, P08 |

[JSON oracle mapping](KGX-RELEASE-TEST-ORACLE-MAPPING.json) · [CSV oracle mapping](KGX-RELEASE-TEST-ORACLE-MAPPING.csv). ST01/ST02/TM05 đã-covered slice là regression dependencies trong các plans2.2/2.4, không được tính lại vào46release-case.

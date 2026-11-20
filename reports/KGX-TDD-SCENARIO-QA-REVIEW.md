# KGX — ak-test: thực thi local và review 60 scenario

Ngày15/11/2026. Kết luận: **local slice retest đạt trong phạm vi nêu dưới; chưa đủ evidence Production GO**. Giữ TDD v2.1 FINAL và atlas nguyên trạng, production **NO-GO**. `-- advise` được hiểu là yêu cầu phân tích/tư vấn đi kèm execution, không phải CLI flag có sẵn trong ak-test.

## Kết quả đã chạy thật

| Lượt kiểm tra | Kết quả mới | Giới hạn |
|---|---|---|
| `npm run test:auth` | Core7PASS + Workers6PASS | Lab key fail-closed, không phải Access/JWT/session/CSRF production; output đã quan sát trong terminal |
| Node in-process Hono + SQLite, existing48scenario probes | 26PASS /0FAIL /15NOT_IMPLEMENTED /6NOT_TESTED /1ENVIRONMENT_BLOCKED | Không public HTTP server, không capture processlogs đầy đủ, không image adapter hoặc external writer-lock fixture |
| Workers Miniflare + localD1, existing48scenario probes | 26PASS /0FAIL /15NOT_IMPLEMENTED /6NOT_TESTED /1ENVIRONMENT_BLOCKED | CompatibilityDate2025-04-01, không phải deployed runtime/CPU/quota; không provider thật |
| Bổ sung retry exhaustion terminal-state | 2PASS, một mỗi runtime | Assert stateFAILED, attempts5, completed_at tồn tại, lease_token/lease_untilNULL sau claim |
| Bổ sung completion đúng token nhưng lease đã hết | 2PASS, một mỗi runtime | 409 và giữ stateRUNNING cho tới recovery; chứng minh token đúng chưa đủ quyền complete khi hết lease |

Tổng trong **lượt cuối**:52existing-probePASS +4additionalPASS =56PASS checks,0FAIL; cộng13authPASS chạy riêng trước đó =69PASS check executions thuộc nhiều suite. **Đây không phải69/60 scenario PASS**, không phải tổng unique scenarios, không phải coverage code. Hai runtime tạo96catalog outcomes, trong đó30NOT_IMPLEMENTED/12NOT_TESTED/2ENVIRONMENT_BLOCKED vẫn được giữ rõ.

[Latest execution pointer](KGX-SCENARIO-RETEST-LATEST.json) dẫn receipt có source-before/after SHA256, runtime, từng probe, supplemental assertions và environment limitations. Không sửa historical results hoặc latest pointer của sandbox benchmark cũ. Không có instrumented line/branch coverage; không thể đưa %coverage production. Không có request cloud/billing mới; local CPU/wall của workload không được đo như benchmark.

### Các lượt lỗi được giữ nguyên

1. `scenario-review-2026-11-15T08-19-37-586Z`: Node26PASS, Worker setup HARNESS_ERROR vì táchSQL theo dấu`;` làm hỏng comments/trigger. Sửa test harness nạp statements theo cơ chế runner hiện hữu.
2. `scenario-review-2026-11-15T08-20-42-117Z`: Worker29probeFAIL do Miniflare không nhận native NodeRequest, báo `Failed to parse URL from [object Request]`; đây là lỗi đường dispatch test, không evidence29appbugs. Sửa truyền URL/init qua boundary Request implementations.
3. `scenario-review-2026-11-15T08-22-26-267Z`: hai runtime26PASS mỗi runtime,0FAIL sau sửa harness.
4. Lượt cuối `scenario-review-2026-11-15T08-23-40-231Z`: cùng existing probes và4supplemental checksPASS. Các failure trước không bị xóa hoặc đổi thànhPASS; phân loại rootcause được ghi riêng.

Các receipt nằm dưới `reports/raw/scenario-review-<runId>/receipt.json`. Owned Miniflare được dispose, SQLite in-memory được close trong finally; không có cloud resource để cleanup. Harness mới [scenario-review-test.mjs](../sandbox-lab/scenario-review-test.mjs) chỉ phục vụ localQA, không thay appcode hoặc mockprovider để tuyên bố productionPASS.

## Review classification của 60 scenario

Giữ phân nhóm **10COVERED_SLICE /46RELEASE_REQUIRED /4OUT_OF_MVP**. Đã ánh xạ lại10case slice với raw probes vừa chạy trên hai runtime. Một sốcaseRELEASE_REQUIRED có negative checks nhỏ đã chạy, nhưng invariant tổng chưa có implementation/evidence nên không nâng coverage.

- Ví dụ KGX-TM05 ánh xạTM01 vàTM02; hai probes/mỗi runtime không biến thành hai targetcase mới.
- KGX-ST02 trước đây dựa probeST02 chỉ assert job không được claim quá attempts. Assertion terminalFAILED mới chạy bổ sung; target production retry/provider windows vẫn phải kiểm riêng.
- KGX-ST01/TM04 được retest claim/fencing local; không chứng minh scheduled runner tự chạy hoặc provider side effect không bị lặp.
- DP01 receipt/log-canary ở harness này vẫnNOT_TESTED do không capturelogs; không suy từ noPII response thành noPII Worker/providerlogs.
- EstimatorOFF BL01 cũNOT_IMPLEMENTED; KGX-BL01 vẫn cần thêm suite, không dùng việc clientamount bị reject để thay OFF/proof conformance.

## Những điểm cần siết oracle trước khi triển khai suite release

| Case IDs | Đánh giá / điều chỉnh acceptance cần thiết | Test level và evidence phải có |
|---|---|---|
| SC01,SC02,BL02 | Cap200placements chỉ là contractcapacity, không phải storagecap. Tách uniqueassets khỏisharedplacements, originals/4variants, orphan7d, pinnedbackup14d và multi-monthgrowth. Cần cả per-project và account-wide admission budget; quota đã gần hết thì cap/project riêng không cứu được | Datasets1/20/50/100/200placements và201reject; nhiềuproject/sharedmedia; đo bytes/key/GB-month/ClassA/B/transform và headroomaccount; ownerduyệt cap mới nếu cần |
| IE01,IE02,IE03,IE05 | Byte boundary chỉ kiểm actualfilebytes; multipart envelope có bound riêng cần định lượng trước implementation. Boundary20M và40MP phải dùng valid corpus kiểm được, không chỉ sửa header/padding rồi gọiPASS.40MP không giới hạn một chiều dài/hẹp; cần decoder dimension/resource safeguards | Unitparser + stream faultinjection + bindingconformance. Ghi expectedstatus theo errorcontract, không inventstatus để khớp implementation; rejectoversize không tạoREADY |
| CO01,CO02,DI03,CO04 | OpaqueLeadID ưu tiên; nếuhash phải định nghĩa mapping ổn định qua restore/keyrotation. ID/hash có thể linkable, không anonymous. Schemaallowlist không tên/email/phone/message/rawrequest; journal/events/errorlogs cũng phải kiểm. Ledger mới hơn snapshot, không rollback/lost khirestore | Schema/serialization negativecases vàcanarysynthetic; restoreDBcũ+ledgerhiện hành, replay2lần+crash. Không mởtraffic/dispatcher khiledger thiếu/corrupt/stale; ledger/pins expiry sau mọi restore-set cần dùng |
| CO03,ST04,AU02 | Cần phân biệt trước externalcall và call đang in-flight. Không thể thu hồi email mà provider đã nhận hay bytes người dùng đã tải trước deletion/logout. Oracle “không gửi sautombstone” phải kiểm ở authorization/dispatch boundary; outcomeaccepted trước đó phải reconcile và công bố giới hạn | Deterministic barriers trướcpersistintent/trướcsend/sauprovideraccept; disable/revoke/tombstone trước dispatch phải chặn; call đãaccept không được retry thành sendmới; worker giữpayloadcũ không được cấp phép lại |
| TM01,TM02,ST05,EC03,DI01 | Chỉ kiểmabsence refs trước await không đủ. Attach phải check deletionexclusion cùngatomicplan; DELETING không được resurrect. Không có distributedtxnD1/R2; staleGC chỉ an toàn nếu keygeneration bất biến và marker giữ tới finalize | Barrier permutations attach/mark/delete/finalize, haiGCowners, backup-pinrace, R2DELETE/HEAD timeout; enumerate every crashpoint, assert live refs không bịdangling |
| ST01,ST02,ST04,IN01 | Lease expiry có code local; providerintent/checkpoint và manualUNKNOWN chưa đủ persistence. Auto retry dừng23h, không resetfirstAttemptAt khimanualretry hoặcreclaim. Hếtattempts phải terminal/observable, khôngRUNNINGvĩnhviễn | Local2assertions mới là regressionseed; stagedD1+providerfaultschedule mới chứng minh outcome. Test t22h59/t23h/t24h, backoffRetryAfter vượtwindow vàclockskew/schedulerlate |
| EN02,EN03,SC04,BL05 | Không lấy meanCPU hoặc serviceimagewalltime làm proof<=10ms. Cần kiểm HTTP vàCron riêng, JWT/JWKS cold/warm, parser/stream orchestration, backlog vàstarvation. Hardcap không tự được đảm bảo bằng alert70% | Platformtelemetry có population rõ; max/tail/limiterrors, memory nếu available; thiếu metric ghiNOT_AVAILABLE vàchưađạtevidence. Không tựgiảmsecuritywork hoặc bậtPaid |
| AU01–AU05,UT02–UT04,EN01 | AuthlabPASS không chứng minh Access. NativeRequest mismatch là harnessbug, không được đổi auth/Origin để làm testPASS. Publicwrite negativechecks không thay durable/distributedratelimiter | Unitverifier sau đó actualAccess+IdPMFA/logout/directoriginbypass/browserCSRF; testprivateorigin/no-store cảerrorresponses; fixturekeys táchproduction |
| BL03,BL05 |70leads×31=2170, lớn hơn2100monthlyplanningceiling; retries/manualsends/usagekhác còn tốn budget. Queuing vôhạn để nhìn có vẻfree không làPASS | Calendar31days vàrolloverfakeclock, budgetsday/month/account, ageSLO vàalertindependent. Nếu targetkhôngfit phải gateFAIL/ownerdecision, khôngdiscardlead |

Các điểm trên là **refinement và thiếu bằng chứng**, không tự đổi TDD, không xác nhận vulnerability đang xảy ra. Chưa có numeric cap mới cho sốuniquephotos/project: phải đo trước, rồi ownerchốt. SchemaGC/ledger/providerintent chưa tồn tại đầy đủ là dependency cần giải quyết trước các test release tương ứng; không viết mô hình tự tạo rồi dùng nó chứng nhận code chưa có.

## Thứ tự chạy tiếp và lời khuyên

1. **Design-to-test readiness:** chốt persistence/atomicplans/schema migration cho GC/ledger/providerintent, errororacles và resourcebounds định lượng. Không bỏ qua hard-deletePII/FK và backup/deletion-ledger lifecycle.
2. **Critical correctness local:** deterministicfakeclock/barriers, deletion/fencing/leasecrash permutations; fakeprovider chỉ chứng minh logic đã implement, không chứng minh provider thật.
3. **Contract/conformance:** app session/Access, no-store/refguards, stream/corpus, realD1 transactions và checkpoints. Giữ nguồnT/S/F/G trên atlas, không lấyreaderPASS thay APIE2E.
4. **Approved staging:** chỉ sau scope/quota/budget phù hợp, chạy actualAccess/MFA/logout, R2/Images/Resend, failover/unknown và restore drills. Lượt này không dùng quyền cũ để gọi endpoint đãxóa hoặc tạoresource.
5. **Capacity/performance:** đo đúngdataset/locations/protocol, đủ3lượt hợp lệ vàmixed, ledger/GC/jobs đồngthời; stoprules rows/CPU/transforms/storage/email trước mỗi nhóm. SLOkhông nới sau đo; thiếu30%headroom hoặctechnicalSLOFAIL thì giữNO-GO.

Không khuyến nghị nâng từNO-GO sau retest này. Nó xác nhận lab regression vẫn hoạt động trên source hiện tại;46scenario target còn cần implementation/conformance/provider evidence. [Machine review từngcase](KGX-TDD-SCENARIO-QA-MATRIX.json) giữ phân loại cũ và fresh probe mappings; [coverage report gốc](KGX-TDD-SCENARIO-COVERAGE.md) không bị sửa lịch sử.

## Tái tạo

```powershell
# CWD D:\VibeCode\KGX\sandbox-lab
npm run test:auth
# CWD D:\VibeCode\KGX
node --no-warnings sandbox-lab/scenario-review-test.mjs
```

Harness dùng dependencies đã có, không cài package. RuntimeNode và schema/source fingerprints nằm trongreceipt; NodeHono dùngSQLite in-memory, Workers dùngMiniflareD1ephemeral. Không re-run fullbenchmark, Go/Bun hoặc legacyprototype scan vì không giúp chứng minh cơ chế mới còn thiếu.

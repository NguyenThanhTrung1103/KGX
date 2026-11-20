# KGX — Adversarial Test & Stack Decision Report v1.2

Run: **2026-11-14T16-15-52-807Z**. Nguồn: [TDD](./TDD.md), [pilot report cũ](./SANDBOX_REPORT.md), [48 scenarios](./SANDBOX_SCENARIOS.md).

## Kết luận

**Chưa có stack đủ điều kiện được chọn làm production winner.** Bộ test khó kiểm tra implementation thật và tìm lỗi trước khi chấm tốc độ. FAIL ở pilot không chứng minh ngôn ngữ/runtime đó vốn thiếu an toàn.

Catalogue có48 tình huống độc lập trên12 dimensions; ghi nhận192/192 ô case×candidate. Có120 probe callbacks được dispatch, bao gồm probes chỉ kiểm được một phần rồi trả NOT_*. Trong đó112 ô có kết quả kết luận PASS/FAIL; các ô còn lại thiếu implementation/evidence/môi trường, không được gọi là test đạt. Kết quả: PASS=85, NOT_IMPLEMENTED=58, FAIL=27, NOT_TESTED=21, ENVIRONMENT_BLOCKED=1. Có11 scenario IDs thất bại trên ít nhất một ứng viên.

Report cũ “70 checks pass” là10 tình huống ×7 biến thể. Lượt mới không coi các phép lặp là tình huống độc lập và không biến missing feature thành PASS. Oracle1.1 đã sửa hai false positives của trial1.0: chấp nhận403 không mutation và canonicalize tên sau trim; raw trial cũ vẫn giữ. Implementation không được sửa trong lượt adversarial.
Oracle1.2 sửa token fixture TM04 và preconditions của schema/PII/image-health probes. IE03 là diagnostic về ngưỡng8192bytes thử nghiệm của pilot, chưa phải production request limit đã duyệt; case này không dùng riêng để chặn production. Những lỗi invariant khác được đánh giá độc lập.
Scope chính xác: SC02 executable probe gửi header-only CSV, chưa thử riêng zero-byte file; TM02 dùng Promise.all concurrent dispatch, không có server-side barrier quyết định lịch interleaving. Một lần PASS không bác bỏ race đã xuất hiện ở trial khác.

## Bảng kết quả

| Stack | PASS | FAIL | NOT_IMPLEMENTED | NOT_TESTED | ENVIRONMENT_BLOCKED | Production gate | Read p95 median/ms |
|---|---:|---:|---:|---:|---:|---|---:|
|A-node|23|6|14|5|0|BLOCKED_BY_INVARIANT_FAILURE|4.98|
|B-workers-local|20|6|15|6|1|BLOCKED_BY_INVARIANT_FAILURE|51.13|
|C-bun|23|6|14|5|0|BLOCKED_BY_INVARIANT_FAILURE|2.39|
|D-go|19|9|15|5|0|BLOCKED_BY_INVARIANT_FAILURE|5.20|

FAIL là oracle bị vi phạm; NOT_IMPLEMENTED là feature pilot chưa có; NOT_TESTED là chưa đủ fixture/policy/môi trường; ENVIRONMENT_BLOCKED không được trộn với lỗi domain hoặc cộng điểm. Scenario severity là tác động tiềm năng; severity finding phải đọc theo phạm vi thực sự chứng minh được.

## Các lỗi đã quan sát bằng test

| ID | Scenario severity | Ứng viên FAIL | Oracle | Evidence rút gọn |
|---|---|---|---|---|
|IE02|High|A-node, B-workers-local, C-bun|120 accepted;121 rejected theo JSON Schema maxLength.|[{"stack":"A-node","message":"Unicode code-point boundary differs from schema","status120":422,"status121":422,"expected":[201,422]},{"stack":"B-workers-local","message":"Unicode code-point boundary differs from schema","status120":422,"status121":422,"expected":[201,422]},{"stack":"C-bun","message":"Unicode code-point boundary differs from schema","status120":422,"status121":422,"expected":[201,422]}]|
|IE03|High|A-node, B-workers-local, C-bun|413 trước validation domain; đọc có giới hạn byte.|[{"stack":"A-node","message":"UTF-8 byte cap not enforced before domain validation","bytes":8432,"utf16Units":4232,"status":422,"expected":413},{"stack":"B-workers-local","message":"UTF-8 byte cap not enforced before domain validation","bytes":8432,"utf16Units":4232,"status":422,"expected":413},{"stack":"C-bun","message":"UTF-8 byte cap not enforced before domain validation","bytes":8432,"utf16Units":4232,"status":422,"expected":413}]|
|IE04|High|A-node, B-workers-local, C-bun, D-go|422; không tạo lead/job.|[{"stack":"A-node","message":"Non-UUID idempotency key accepted","status":201,"expected":422},{"stack":"B-workers-local","message":"Non-UUID idempotency key accepted","status":201,"expected":422},{"stack":"C-bun","message":"Non-UUID idempotency key accepted","status":201,"expected":422},{"stack":"D-go","message":"Non-UUID idempotency key accepted","status":201,"expected":422}]|
|ST01|High|A-node, B-workers-local, C-bun, D-go|Reclaim cùng job/token mới; không kẹt RUNNING.|[{"stack":"A-node","message":"Expired RUNNING job was not reclaimed","claimedExpectedId":false,"state":"RUNNING","attempts":1},{"stack":"B-workers-local","message":"Expired RUNNING job was not reclaimed","claimedExpectedId":false,"state":"RUNNING","attempts":1},{"stack":"C-bun","message":"Expired RUNNING job was not reclaimed","claimedExpectedId":false,"state":"RUNNING","attempts":1},{"stack":"D-go","message":"Expired RUNNING job was not reclaimed","claimedExpectedId":false,"state":"RUNNING","attempts":1}]|
|ST02|High|A-node, B-workers-local, C-bun, D-go|Không chạy attempt6; trạng thái terminal/quan sát được.|[{"stack":"A-node","message":"Retry budget exceeded","claimed":true,"attempts":6,"state":"RUNNING"},{"stack":"B-workers-local","message":"Retry budget exceeded","claimed":true,"attempts":6,"state":"RUNNING"},{"stack":"C-bun","message":"Retry budget exceeded","claimed":true,"attempts":6,"state":"RUNNING"},{"stack":"D-go","message":"Retry budget exceeded","claimed":true,"attempts":6,"state":"RUNNING"}]|
|EN02|High|A-node, B-workers-local, C-bun, D-go|400 malformed input; không silently thay bằng replacement char rồi lưu.|[{"stack":"A-node","message":"Invalid UTF-8 accepted/replaced silently","status":201,"expected":400},{"stack":"B-workers-local","message":"Invalid UTF-8 accepted/replaced silently","status":201,"expected":400},{"stack":"C-bun","message":"Invalid UTF-8 accepted/replaced silently","status":201,"expected":400},{"stack":"D-go","message":"Invalid UTF-8 accepted/replaced silently","status":201,"expected":400}]|
|IE01|Medium|D-go|422 thống nhất, không nhầm parse error400.|[{"stack":"D-go","message":"Valid JSON with wrong type must be validation422","statuses":[422,400,400,400]}]|
|TM03|High|D-go|Không overwrite/duplicate, outcomes201 hoặc409 rõ ràng.|[{"stack":"D-go","message":"Concurrent import lacks explicit conflict handling","statuses":[201,500,500,500],"importDelta":8,"expectedDelta":8}]|
|EN01|Medium|D-go|Import một nháp, không lỗi header.|[{"stack":"D-go","message":"UTF-8 BOM rejected","status":422}]|
|AU01|High|D-go|403/404/405 và state không đổi;403 là từ chối hợp lệ khi thiếu Origin.|[{"stack":"D-go","message":"Safe HTTP method mutated job","observations":[{"method":"GET","status":200,"state":"RUNNING"},{"method":"HEAD","status":403,"state":"PENDING"},{"method":"OPTIONS","status":403,"state":"PENDING"}]}]|
|DI01|High|D-go|TS/Go cùng hash, không false-conflict khi migrate/replay.|[{"stack":"D-go","message":"Canonical fingerprint differs across languages","status":201,"fingerprintMatches":false}]|

Các test thao tác fixture DB disposable qua control port nội bộ runner; không có endpoint nhận raw SQL từ HTTP. Ví dụ job expiry/attempt budget là mô phỏng trạng thái bền vững sau crash, chưa phải kill -9 toàn hệ thống. Writer-lock case dùng connection thật ở SQLite; D1 không có external connection nên giữ ENVIRONMENT_BLOCKED.

### Race đã từng tái hiện nhưng lượt cuối PASS

- D-go/TM02 từng FAIL ở [run 2026-11-14T16-08-40-604Z](../sandbox-lab/results/2026-11-14T16-08-40-604Z/results.json): {"message":"Conflicting payload race returned wrong status/outcome","statusCounts":{"201":32,"409":31,"503":1},"mismatches":1,"leadDelta":1}. Implementation Go có cùng source hash; PASS lượt cuối không có nghĩa lỗi đã được sửa.

## Coverage12 dimensions

| Dimension | Unique cases | Executions | PASS | FAIL | Chưa đạt/thiếu evidence |
|---|---:|---:|---:|---:|---:|
|User Types|4|16|8|0|8|
|Input Extremes|4|16|5|11|0|
|Timing|4|16|15|1|0|
|Scale|4|16|12|0|4|
|State Transitions|4|16|4|8|4|
|Environment|4|16|3|5|8|
|Error Cascades|4|16|9|0|7|
|Authorization|4|16|11|1|4|
|Data Integrity|4|16|7|1|8|
|Integration|4|16|0|0|16|
|Data Protection|4|16|7|0|9|
|Business Logic|4|16|4|0|12|

## Phản biện chéo và trả lời bằng evidence

Ba reviewer agents đã review độc lập và trao đổi chéo trước suite: runtime_challenger (Node/Bun), database_challenger (Workers/Go), independent_judge. Root tổng hợp và thực thi; không giả vờ runtime tự có AI. Database reviewer có một probe Node in-memory; kết quả chính thức bên trên đến từ suite bốn ứng viên.

Bảng sau là12 cặp challenge có hướng, phản hồi được sinh từ raw test evidence, **không phải12 cuộc hội thoại AI tự phát hoặc ý kiến marketing của runtime**.

| Challenger → Respondent | Câu hỏi | Trả lời bằng case IDs/status | Judge |
|---|---|---|---|
|A-node → B-workers-local|D1 có phục hồi RUNNING hết lease và cùng error semantics khi tranh writer không?|ST01:FAIL; EC02:ENVIRONMENT_BLOCKED|CHALLENGE_CONFIRMED|
|A-node → C-bun|Bun dùng chung core thì có cùng bug Unicode/byte cap với Node không?|IE02:FAIL; IE03:FAIL|CHALLENGE_CONFIRMED|
|A-node → D-go|Go giữ safe HTTP methods và canonical fingerprint như contracts chưa?|AU01:FAIL; DI01:FAIL|CHALLENGE_CONFIRMED|
|B-workers-local → A-node|SQLite self-host xử lý lock timeout và đo peak memory process tree ra sao?|EC02:PASS; EN03:NOT_TESTED|UNRESOLVED_MISSING_EVIDENCE|
|B-workers-local → C-bun|Bun có reclaim crash state và chặn retry budget đã cạn không?|ST01:FAIL; ST02:FAIL|CHALLENGE_CONFIRMED|
|B-workers-local → D-go|Go có cùng conflict status và canonical vectors khi concurrent retry không?|TM02:PASS; DI01:FAIL|CHALLENGE_CONFIRMED|
|C-bun → A-node|Node có số đo lặp ổn định và footprint cùng completeness, không chỉ source sharing không?|SC03:PASS; EN03:NOT_TESTED|UNRESOLVED_MISSING_EVIDENCE|
|C-bun → B-workers-local|Emulator đã đủ response contract và pipeline ảnh thật để so tốc độ chưa?|IN01:NOT_IMPLEMENTED; EC03:NOT_IMPLEMENTED|UNRESOLVED_MISSING_EVIDENCE|
|C-bun → D-go|Go và TS có thống nhất JSON type errors và Unicode maxLength không?|IE01:FAIL; IE02:PASS|CHALLENGE_CONFIRMED|
|D-go → A-node|Node có canonical hash và UUID validation đúng thay vì regex lỏng không?|DI01:PASS; IE04:FAIL|CHALLENGE_CONFIRMED|
|D-go → B-workers-local|D1 có cùng domain recovery và PublicProject schema không?|ST01:FAIL; IN01:NOT_IMPLEMENTED|CHALLENGE_CONFIRMED|
|D-go → C-bun|Bun xử lý import race và exhausted retries như nào?|TM03:PASS; ST02:FAIL|CHALLENGE_CONFIRMED|

## Nhanh / nhẹ / mở rộng: tiêu chí ra quyết định

- **Nhanh:** số local read chỉ để chẩn đoán. Read p95 chiếm6% tổng rubric gốc (20% performance ×30% read). Không đủ để lấn át failure recovery hoặc thiếu Media/provider.
- **Nhẹ:** chưa đo peakRSS/CPU của process tree dưới cùng resource cap và cùng image completeness. Không so Go binary thiếu libvips với toàn node_modules của lab nhiều stack.
- **Mở rộng:** cần cùng module-change drill (IN04), bao gồm schema/API/adapter/test changes và regression. Shared TS core là bằng chứng giảm duplication, không phải kết quả drill.
- **Vận hành:** deploy/rollback, rotate secrets, DB+Media restore và cost theo traffic chưa đủ dữ liệu; giữ trọng số35/25/20/20, không rescale phần đo được thành100%.

Node/Bun là hai ứng viên thuận tiện tiếp tục trên codebase TS và đã có Sharp slice; Go/Workers tiếp tục cần pipeline ảnh/restore/deployed conformance. Đây là định hướng vòng kiểm chứng tiếp theo, không quyết định production hoặc yêu cầu viết lại sản phẩm.

## Điều kiện để có winner đáng tin

1. Lưu baseline thất bại này; sửa bug pilot bằng cùng invariants cho mọi adapter, không nới oracle để test xanh.
2. Chạy lại các regression IDs đã fail; giữ run cũ và source hashes để so trước/sau. Không xóa trial không đẹp.
3. Hoàn thiện hard-gate features còn thiếu: auth/session, full CSV, Media private/EXIF, proof/estimator, provider faults và DB+Media restore.
4. Đo dài, warmup đúng TDD, đảo thứ tự, cùng resource policy; không compile/audit/vet trong lúc benchmark.
5. Thực hiện ops và module-change drill; chấm đủ rubric rồi người dùng duyệt production stack. Một implementation được sửa tốt hơn không tự chứng minh runtime đó tốt nhất.

## Artifacts và chạy lại

- [Raw results](../sandbox-lab/results/2026-11-14T16-15-52-807Z/results.json)
- [Manifest/hash của catalogue, source và schema](../sandbox-lab/results/2026-11-14T16-15-52-807Z/manifest.json)
- [Frozen source snapshot](../sandbox-lab/results/2026-11-14T16-15-52-807Z/source-snapshot/scenarios.json)
- [Scenario summary](../sandbox-lab/results/2026-11-14T16-15-52-807Z/scenario-summary.json)
- [12 evidence responses](../sandbox-lab/results/2026-11-14T16-15-52-807Z/cross-interviews.json)
- [Catalogue48 cases](./SANDBOX_SCENARIOS.md)
- [Executable tests](../sandbox-lab/adversarial.mjs)

```powershell
cd D:VibeCodeKGXsandbox-lab
node --no-warnings run.mjs --adversarial --seconds=3
node adversarial-report.mjs 2026-11-14T16-15-52-807Z
```

Runner trả exit code1 nếu có invariant FAIL; đây là kết quả test, không có nghĩa script không chạy. Chỉ loopback/disposable state/synthetic PII. Không public pentest, gửi email thật, deploy hoặc chọn stack tự động. Baseline implementation không được sửa để che lỗi trong lượt này.

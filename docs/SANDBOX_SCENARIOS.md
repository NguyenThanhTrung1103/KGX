# KGX — Adversarial Scenario Catalogue v1.2

Skill: ak-scenario, chế độ one-shot;4 tình huống ×12 dimensions =48 tình huống độc lập. Không tuyên bố saturation/exhaustive coverage.

Nguồn: [TDD](./TDD.md), [pilot report](./SANDBOX_REPORT.md). Scenario severity là mức tác động nếu invariant bị phá, không tự động là severity của một exploit đã chứng minh.

Tất cả12 dimensions đều áp dụng. Compliance được giới hạn ở bảo vệ dữ liệu/retention đã nêu trong TDD; không tự gán nghĩa vụ pháp lý chưa xác nhận.

|ID|Dimension|Severity|Tình huống / Trigger|Expected oracle|Trace|Automation|
|---|---|---|---|---|---|---|
|UT01|User Types|Critical|Visitor truy cập quản trị: Không có capability/session, GET /lab/counts và POST /lab/import.|401 và không thay DB.|FR-13 / TDD C.2|Executable probe|
|UT02|User Types|High|Cùng người, hai nhu cầu: Hai key UUID khác nhau cùng số điện thoại.|Hai lead và hai jobs độc lập.|DR-I03 / TDD D.3|Executable probe|
|UT03|User Types|High|Bot phân tán và rate limit: Burst hợp lệ từ nhiều identities rồi vượt bucket policy.|429 đúng bucket; không mất request đã commit.|NFR-04 / TDD B.4|Cần feature/provider/môi trường đầy đủ|
|UT04|User Types|Critical|Phiên Admin bị thu hồi: Login, revoke/logout rồi dùng lại cookie trên Inbox/preview.|401, không lộ dữ liệu nội bộ.|FR-13 / TDD H.1|Cần feature/provider/môi trường đầy đủ|
|IE01|Input Extremes|Medium|JSON hợp lệ sai kiểu: Gửi null, [], 0 và JSON string vào form.|422 thống nhất, không nhầm parse error400.|TDD C.1-C.3|Executable probe|
|IE02|Input Extremes|High|Unicode code-point boundary: Tên120 emoji rồi121 emoji, phone hợp lệ.|120 accepted;121 rejected theo JSON Schema maxLength.|TDD C.1 / OpenAPI LeadSubmit|Executable probe|
|IE03|Input Extremes|High|UTF-8 byte boundary: JSON lớn hơn8192 bytes nhưng dưới8192 UTF-16 code units.|413 trước validation domain; đọc có giới hạn byte.|TDD B.4 / bounded input|Executable probe|
|IE04|Input Extremes|High|UUID giả vượt regex: Idempotency-Key gồm36 dấu gạch ngang.|422; không tạo lead/job.|OpenAPI IdempotencyKey|Executable probe|
|TM01|Timing|Critical|Retry storm cùng payload: 64 request đồng thời cùng UUID/payload.|Một lead/job, cùng receipt, không5xx.|DR-I02/04 / BM-05|Executable probe|
|TM02|Timing|High|Hai payload tranh một key: 64 request cùng key, hai tên khác, phát cùng barrier.|Một payload thắng, bên khác409; không503 do unique race.|TDD D.3 / DR-I02|Executable probe|
|TM03|Timing|High|Import race cùng mã: Bốn request import cùng8 code/slug đồng thời.|Không overwrite/duplicate, outcomes201 hoặc409 rõ ràng.|DR-C01/04 / BM-08|Executable probe|
|TM04|Timing|High|Fencing token từng hợp lệ: Seed token mới thay token cũ, owner cũ complete rồi owner mới complete.|Token cũ409, token mới200.|TDD B.6|Executable probe|
|SC01|Scale|High|CSV501 records: Import501 rows hợp lệ.|413, zero newly created records.|TDD E.1 / FR-06|Executable probe|
|SC02|Scale|Medium|CSV không có data row: Chỉ header, hoặc file rỗng.|422, không batch/bài giả.|TDD E.1|Executable probe|
|SC03|Scale|High|Burst100 đọc đồng thời: 100 request cùng lúc, list và detail public.|Không5xx/draft leakage; ghi latency, không giả SLA.|BM-01/06|Executable probe|
|SC04|Scale|High|Pagination và filter boundary: Dataset10000 bài, limit1/100/101, cursor đổi filter.|Keyset đúng, không trùng/bỏ, reject cursor sai.|TDD C.1|Cần feature/provider/môi trường đầy đủ|
|ST01|State Transitions|High|Crash state: RUNNING hết lease: Seed RUNNING lease_until=0, attempts1; worker khác claim.|Reclaim cùng job/token mới; không kẹt RUNNING.|DR-N01 / TDD B.6|Executable probe|
|ST02|State Transitions|High|Retry budget đã cạn: Seed due PENDING job attempts5; claim.|Không chạy attempt6; trạng thái terminal/quan sát được.|TDD B.6|Executable probe|
|ST03|State Transitions|High|Job đã hoàn tất không replay: Seed SUCCEEDED job rồi claim và complete lại.|Không claim job completed; complete lại409.|TDD B.6 / at-least-once|Executable probe|
|ST04|State Transitions|Critical|Restart giữa import row commit: Kill runner sau Project insert/trước row success rồi resume.|Atomic rollback hoặc row success; không bài mồ côi/trùng.|DR-C04 / DV-18|Cần feature/provider/môi trường đầy đủ|
|EN01|Environment|Medium|CSV UTF-8 BOM: Narrow fixture CSV có BOM trước header.|Import một nháp, không lỗi header.|TDD E.1|Executable probe|
|EN02|Environment|High|Invalid UTF-8 JSON: Byte0xFF bên trong JSON name.|400 malformed input; không silently thay bằng replacement char rồi lưu.|TDD C.1 UTF-8 / input integrity|Executable probe|
|EN03|Environment|High|Resource cap và peak process tree: Cùng memory/CPU cap, gồm runner/image native process; đo idle/peakRSS.|Không OOM; so footprint cùng feature completeness.|TDD G.1/G.5|Cần feature/provider/môi trường đầy đủ|
|EN04|Environment|Medium|Browser yếu/no-JS/cold start: No-JS, mobile CPU thấp, screen reader, cold HTTPS request.|Đọc public/form/keyboard usable; đo riêng cold.|NFR-01/02 / BM-02|Cần feature/provider/môi trường đầy đủ|
|EC01|Error Cascades|Critical|DB lỗi sau tạo lead/job: Inject CHECK failure sau hai INSERT.|503 và cả lead/job rollback.|DR-I04 / TDD E.3|Executable probe|
|EC02|Error Cascades|High|SQLite writer lock quá timeout: Connection test giữ writer lock6.5s, gửi lead.|Bounded wait,201 sau recover hoặc503; không500/partial write.|TDD B.5/C.3|Executable probe|
|EC03|Error Cascades|High|Ảnh hỏng không poison service: Gửi malformed image rồi đọc public.|415 và public200, hoặc NOT_IMPLEMENTED nếu không có image adapter.|TDD B.7|Executable probe|
|EC04|Error Cascades|High|Provider accept rồi timeout: Email stub đã accept nhưng đóng kết nối, restart runner.|Không mất lead; dedupe giữ nguyên; duplicates công bố.|TDD E.3 / BM-07|Cần feature/provider/môi trường đầy đủ|
|AU01|Authorization|High|Safe method không được mutation: GET/HEAD/OPTIONS /lab/jobs/claim với capability, không Origin.|403/404/405 và state không đổi;403 là từ chối hợp lệ khi thiếu Origin.|TDD C.2 / safe methods|Executable probe|
|AU02|Authorization|High|Thiếu Origin trên lab write: Capability đúng nhưng Origin rỗng.|403, không mutation.|TDD C.2 / lab boundary|Executable probe|
|AU03|Authorization|High|Origin lookalike: Origin là prefix đúng ghép thêm attacker suffix.|403, không so prefix lỏng.|TDD C.2|Executable probe|
|AU04|Authorization|Critical|Media nháp/private nguồn: Draft-only ảnh, original URL và public metadata/variant endpoint.|404, không leak qua CDN hit hay storage key.|DR-M02 / TDD B.7|Cần feature/provider/môi trường đầy đủ|
|DI01|Data Integrity|High|Canonical fingerprint cross-language: Tên chứa <>& và U+2028; so hash persisted với canonical vector.|TS/Go cùng hash, không false-conflict khi migrate/replay.|TDD C.4 JCS|Executable probe|
|DI02|Data Integrity|Critical|Snapshot immutable: Tạo synthetic lead estimate100VND, thử UPDATE200 trực tiếp.|DB trigger reject, giá giữ100.|BR-09 / schema trigger|Executable probe|
|DI03|Data Integrity|Critical|Restore cùng count nhưng sai nội dung: Clone backup, thay amount/job state hoặc thiếu media nhưng giữ số lead.|Verifier phải FAIL bằng checksums/refs, không chỉ counts.|TDD H.4 / BM-09|Cần feature/provider/môi trường đầy đủ|
|DI04|Data Integrity|Critical|Race gỡ public và Media refs: Unpublish hero trong lúc homepage save/ảnh đang đọc.|Refs/state atomic, không public draft-only asset.|DR-P08/M02 / TDD B.5|Cần feature/provider/môi trường đầy đủ|
|IN01|Integration|High|Response đúng OpenAPI: Validate PublicProject response bằng JSON Schema2020-12 và formats.|Đủ fields/types, UUID; nếu chưa implement ghi NOT_IMPLEMENTED.|TDD C.1 / contracts|Executable probe|
|IN02|Integration|High|CSV23 cột chuẩn: Upload docs/contracts template tới endpoint production import.|Schema version, quoting, arrays và refs đúng.|TDD E.1 / FR-06|Cần feature/provider/môi trường đầy đủ|
|IN03|Integration|High|Remote image redirect SSRF: URL allowlist redirect về loopback/link-local/metadata.|Chặn mọi redirect/DNS rebinding, không fetch internal.|TDD E.2|Cần feature/provider/môi trường đầy đủ|
|IN04|Integration|Medium|Module-change drill: Thêm field/filter qua API/schema/adapter, đo số module đổi/thời gian/regression.|Cùng change request và contract; không suy từ LOC ra maintainability.|NFR-08 / reviewer rubric|Cần feature/provider/môi trường đầy đủ|
|DP01|Data Protection|High|PII canary trong response/logs: Submit tên canary rồi đọc success và process logs.|Không lộ canary ngoài DB cần lưu; verifier không ghi canary vào report.|TDD H.3|Executable probe|
|DP02|Data Protection|High|Error không lộ SQL/stack/credential: Inject transaction error và gửi malformed request.|Safe error không trace/SQL/secret.|TDD C.3/H.3|Executable probe|
|DP03|Data Protection|High|Retention/delete và backup: Yêu cầu xóa lead theo policy chưa chốt, kiểm backup retention.|Chờ policy được duyệt; không giả default GDPR hoặc giữ vô hạn.|TDD H.3/H.4|Cần feature/provider/môi trường đầy đủ|
|DP04|Data Protection|Critical|Estimate proof và logs: Proof có input riêng tư, giả/hết hạn, trigger logs.|Không log proof/PII; verify trước persist.|TDD C.4/H.3|Cần feature/provider/môi trường đầy đủ|
|BL01|Business Logic|High|Estimator OFF mặc định: Formula registry rỗng và request calculate.|Không trả giá giả; options OFF, calculate unavailable.|BR-08 / TDD C.4|Cần feature/provider/môi trường đầy đủ|
|BL02|Business Logic|Critical|Save-approve-enable conflict: Config invalid/stale trong lúc ON; đồng thời save draft.|Không commit nửa chừng, giữ config cũ khi lỗi.|DR-E03 / TDD E.4|Cần feature/provider/môi trường đầy đủ|
|BL03|Business Logic|Critical|Proof còn hạn khi đổi giá: Tính rồi đổi giá/OFF, submit proof cũ.|Snapshot giữ số đã thấy; không tái tính âm thầm.|BR-09 / DR-E05|Cần feature/provider/môi trường đầy đủ|
|BL04|Business Logic|High|Import không tự xuất bản: Import một bài hợp lệ rồi đọc status/public detail.|DRAFT và public404.|DR-C01 / TDD E.2|Executable probe|

## Tổng hợp
- Critical: 12
- High: 31
- Medium: 5
- Low: 0
- Tổng: 48; executable probes dự kiến: 30; còn lại không được tính PASS.

## Quy tắc tự kiểm thử và phản biện chéo

1. Đóng băng catalog/fixtures và hashes trước chạy; mọi stack dùng cùng oracle.
2. PASS / FAIL / NOT_IMPLEMENTED / NOT_TESTED / ENVIRONMENT_BLOCKED tách biệt; missing feature không được miễn hoặc cộng điểm.
3. Chạy bình thường trước, fault injection và races sau; không sửa implementation trước khi lưu baseline failures.
4. Reviewer khác đưa challenge; response bắt buộc kèm scenario ID và raw evidence. Sandbox là runtime chạy code, không tự có AI/ý chí; phản biện là reviewer agents và evidence matrix.
5. Bốn ứng viên tạo12 cặp challenge có hướng; độc lập với bảng tốc độ.
6. Critical/High FAIL hoặc hard-gate feature chưa kiểm chứng → production verdict INCONCLUSIVE/BLOCKED. Bug pilot không phải lỗi cố hữu ngôn ngữ.
7. Giữ35/25/20/20, không rescale phần đã đo; read p95 chỉ chiếm6% tổng rubric gốc.
8. Chỉ test loopback, disposable DB và synthetic data; không target public hoặc PII thật.

Các kích thước/tải mới trong catalogue là workload test, không thay đổi giới hạn sản phẩm đã duyệt. Snapshot100VND và fixture prices hoàn toàn synthetic.

## Oracle corrections1.1

Lượt1.0 được giữ nguyên trong raw results. Sau rà soát đã sửa hai lỗi oracle trước khi chạy lại: AU01 chấp nhận403 nếu không mutation (không chỉ404/405); DI01 canonical vector áp dụng trim đã quy định và đặt U+2028 giữa chuỗi thay vì cuối chuỗi để không nhầm whitespace normalization với lỗi escaping. Không sửa implementation hoặc nới invariant cốt lõi để làm test xanh.

Oracle1.2 dùng đúng token đã từng được lưu để kiểm fencing TM04; thêm precondition response thành công cho PII/schema probes và kiểm public health ngay cả khi image adapter chưa có. IE03 là **PILOT_DIAGNOSTIC**:8192bytes là ngân sách thử ở lab, chưa phải giới hạn request production được duyệt trong TDD; không dùng riêng case này làm lý do loại production. Các raw trial trước vẫn giữ; implementation không thay đổi.

Phạm vi thực thi: SC02 probe hiện gửi header-only, chưa thử riêng file zero-byte; TM02 dùng Promise.all concurrent dispatch, chưa có server-side scheduling barrier. Ghi rõ các giới hạn này trong report, không gọi là coverage exhaustive hoặc race deterministic.


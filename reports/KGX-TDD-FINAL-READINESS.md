# KGX — Review điều kiện chốt TDD FINAL

Ngày review: 15/11/2026. Kết luận tại thời điểm review: **NOT_READY_FOR_TDD_FINAL**. Cập nhật hiện hành: **CLOSED — TDD v2.0 FINAL**, chủ dự án đã duyệt TD-02–05 và baseline thiết kế. **Production vẫn NO-GO**.

Cập nhật sau review: chủ dự án đã duyệt TD-02/03/04/05 theo [ADR mới](../docs/decisions/2026-11-15-tdd-auth-providers-slo.md), cung cấp operating envelope và chấp nhận gate xác minh trước GO. Đã đồng bộ TDD/SDD/architecture/contracts và chỉ mục. Các mục bên dưới giữ nguyên lập luận review lịch sử, không còn là trạng thái quyết định hiện hành. Lịch sử test v1 không được tính thành conformance v2. Chưa chạy ak-scenario theo chỉ thị lượt này.

## 1. Phạm vi và routing

Theo ak-find-skills: ak-ask cho review kiến trúc/quyết định; ak-docs cho tài liệu tracking, ak-project-organization để đặt report cùng nhóm reports hiện có. ak-scenario là bước có điều kiện sau khi đủ chốt thiết kế. Review này không triển khai code, gọi staging cũ hoặc thay đổi tài nguyên Cloudflare.

Đã đối chiếu [ADR](../docs/decisions/2026-11-15-workers-hono-d1-conditional.md), [kiến trúc](../docs/KGX-ARCHITECTURE.md), [atlas v2](../docs/diagrams/kgx-workers-d1-v2/index.html), [so sánh stack](../KGX-FULL-TECHSTACK-REPORT.md), [performance](KGX-PERFORMANCE-VALIDATION.md), [Go/No-Go](KGX-GO-NOGO.md) với [TDD hiện hành](../docs/TDD.md). Atlas phân biệt S/T/F/G; browser-validation PASS chỉ chứng minh kiểm tra atlas đã ghi, không chứng minh hệ thống mục tiêu đã được implement.

## 2. Những gì đã đủ rõ để giữ nguyên

- Backend mục tiêu TypeScript/Hono trên Workers; D1 ban đầu có điều kiện, binding DB, migration có version. Sandbox hiện là JavaScript ESM.
- Modular monolith, use case/domain và port/adapter là kiến trúc mục tiêu. Sandbox chưa có toàn bộ các ranh giới này.
- Một Admin trong MVP; mở rộng provider qua contract cụ thể. CRM, payment và plugin marketplace không tự trở thành yêu cầu MVP.
- Canonical API/SQL/CSV, expectedRevision, idempotency, job lease/fencing, media nguồn private, nội dung nhạy cảm no-store là các invariant đã được mô tả.
- Estimator có thể OFF với registry rỗng khi chưa có công thức được duyệt; không cần phát minh công thức để chốt thiết kế.
- Giữ nguyên lịch sử: core auth 7 PASS; Workers auth 6 PASS; remote smoke 9 PASS; adversarial 112 PASS, 0 FAIL, 58 NOT_IMPLEMENTED, 21 NOT_TESTED, 1 ENVIRONMENT_BLOCKED. Đây là phạm vi test đã có, không phải chứng nhận an toàn toàn diện.

## 3. Khoảng trống trước khi gắn nhãn TDD FINAL

| ID | Bằng chứng / khoảng trống | Việc cần đóng trong TDD | Tiêu chí đóng |
|---|---|---|---|
| TD-01 | TDD header vẫn DRAFT; A/G/I còn ngữ cảnh chọn bốn stack, G.1 nói chưa có benchmark, I.1 nói chưa chọn production | Đồng bộ phần thiết kế hiện hành với ADR; chuyển nội dung so sánh bốn runtime thành lịch sử/phụ lục, dẫn evidence mới | Không còn hai nguồn quyết định stack hoặc trạng thái benchmark mâu thuẫn; giữ nguyên raw lịch sử |
| TD-02 | TDD B, phần password, còn nhánh PBKDF2 Workers có điều kiện runtime hoặc managed identity cần duyệt | Chốt đường auth cho implementation, hoặc ghi rõ spike có giới hạn, kết quả chấp nhận và phương án khi không đạt | Contract login/session/CSRF/recovery khớp lựa chọn; không giảm work factor âm thầm; nhánh chưa kiểm chứng chặn release được chỉ rõ |
| TD-03 | MediaStore/ImageProcessor/EmailSender có contract mục tiêu; lựa chọn provider và năng lực runtime còn cần xác minh | Ghi provider mục tiêu hoặc tiêu chí lựa chọn có giới hạn, capability spike và cách xử lý khi không đáp ứng | Có mapping giới hạn input/output, timeout/retry, unknown outcome, dedupe/reconcile và compensation; không coi adapter minh họa là đã tồn tại |
| TD-04 | TDD G BM-01/BM-05 có ngưỡng read 500ms/lead 1s; remote validation dùng indexed GET 200ms/write 350ms và protocol khác | Chốt tầng SLO nào là tiêu chí sản phẩm, tầng nào là ngưỡng chẩn đoán; mapping workload và protocol | Không chọn ngưỡng dễ hơn sau khi thấy kết quả; incomplete/aborted/missing telemetry có quy tắc xử lý rõ |
| TD-05 | TDD H/I còn traffic/ngân sách, retention/xóa lead và notice cần đầu vào | Lập decision register với owner, thời điểm đóng và gate bị chặn cho từng mục | Chốt giá trị, hoặc người có thẩm quyền chấp nhận hoãn rõ ràng trước một gate; không để open item vô thời hạn rồi gọi FINAL |
| TD-06 | TDD chưa được phê duyệt cùng bộ contracts theo quy trình hiện hành | Đối chiếu một hướng Workers với API/SQL/CSV, traceability và phiên bản baseline | Review consistency hoàn tất; các ngoại lệ/deferral có disposition; chủ dự án phê duyệt baseline TDD |

TD-02/03 không đồng nghĩa phải implement hoàn chỉnh mọi provider trước khi viết FINAL. Có thể đóng bằng quyết định thiết kế và một gate khả thi cụ thể được chấp nhận. API key, tên miền thật hoặc thông tin đăng nhập không cần xuất hiện trong TDD; chúng thuộc cấu hình triển khai an toàn. Thiếu công thức khi estimator OFF không phải blocker. Không bắt buộc chọn framework frontend mới nếu giữ SSR/HTML và JS nhẹ đúng phạm vi đã mô tả.

## 4. Gate release tách riêng khỏi việc chốt thiết kế

TDD FINAL có thể mô tả hệ thống chưa triển khai, miễn quyết định/giới hạn/acceptance đã rõ. Không cần mọi benchmark PASS mới được chốt tài liệu. Tuy nhiên, không được dùng việc chốt tài liệu để vượt qua các gate sau:

| Gate production | Evidence hiện tại | Cần bổ sung trước release |
|---|---|---|
| Hiệu năng mục tiêu | 51 complete, 1 aborted, 20 NOT_RUN; các lượt indexed GET/write hoàn tất vượt SLO remote | Chẩn đoán bằng telemetry, giải thích timeout, đo lại matrix phù hợp; không sửa app theo suy đoán |
| Workload hỗn hợp | Toàn bộ mixed chưa chạy | Đo đọc/ghi cùng tải nền theo protocol được chốt |
| Auth và API đầy đủ | Regression lab auth/smoke chỉ phủ slice | Conformance auth production, session/CSRF, pagination/CRUD và negative cases thực tế |
| D1 atomic/job recovery | Thiết kế fixed assertion batch và fencing đã mô tả | Chứng minh rollback, race, lease loss và retry trên adapter/runtime triển khai |
| Media/email/import/SSR | Các nhánh còn NOT_IMPLEMENTED/NOT_TESTED | Kiểm tra provider thật và end-to-end theo contract, không thay bằng kết quả emulator |
| Restore và quota | Chưa chứng minh RPO/RTO đầy đủ hoặc 30% headroom ở traffic kinh doanh | Restore set DB+media, kiểm tra quyền riêng tư sau phục hồi; traffic/budget thực và quota đo được |

Aggregate 6.541/6.542 request thành công không xóa failure ở trial update bị abort; trial đó 59/60. Không có HTTP 5xx/quota error quan sát được cũng không giải thích được timeout hoặc xác nhận server chưa commit. Report Go/No-Go hiện hành tiếp tục là nguồn gate chính.

## 5. Xử lý yêu cầu ak-scenario

Điều kiện người dùng đặt là **nếu đủ chốt FINAL thì chạy ak-scenario**. Điều kiện chưa đạt nên chưa thực hiện một sweep ak-scenario mới và không tạo số PASS mới. Đã nhận diện các catalog sẵn có: [sandbox scenarios](../docs/SANDBOX_SCENARIOS.md), [scenario definitions](../sandbox-lab/scenarios.json) và [performance scenarios](KGX-PERFORMANCE-SCENARIOS.md). Chúng là đầu vào tái sử dụng, không phải bằng chứng mọi hành vi production đã được kiểm tra.

Khi đóng TD-01–06, sweep tiếp theo cần đối chiếu coverage cũ trước khi bổ sung các câu hỏi dưới đây. Đây là **câu hỏi cần kiểm chứng**, chưa phải bug mới được xác minh và không mặc nhiên là tình huống chưa từng được nghĩ tới:

| Nhóm | Tình huống cần tìm evidence / case tương ứng | Invariant cần bảo vệ |
|---|---|---|
| Kết quả ghi không xác định | Client timeout sau DB commit; retry cùng key nhưng payload khác; crash trước trả response | Không tạo lead/job trùng; conflict và replay đúng contract |
| Lease và provider | Worker cũ chạy tiếp sau mất lease; email được provider nhận trước crash; manual retry đua scheduled retry | Fencing ngăn stale DB writes; unknown provider outcome phải reconcile; không tuyên bố exactly-once HTTP |
| Deployment và secret | Worker cũ/mới cùng tồn tại khi schema đổi; rotate proof/cursor/session secret | Migration tương thích; proof còn hạn có chính sách verify; không dùng chung secret giữa các mục đích |
| Nội dung và media | Upload object thành công nhưng DB fail; variant thiếu; unpublish/đổi slug trong lúc cache hoặc link cũ còn tồn tại | Orphan cleanup có grace; chỉ publish media READY; không lộ draft/original |
| Backup và dữ liệu | Restore DB cũ với media mới/xóa; job email cũ sống lại; xóa lead nhưng bản export vẫn còn | Restore set nhất quán; sessions bị thu hồi; dispatcher dừng để reconcile; retention gồm cả backup theo chính sách |
| Import và SSRF | URL redirect tới đích bị cấm, DNS thay đổi, file quá lớn/giải nén nặng, confirm lặp sau crash | Policy áp dụng từng bước fetch; bounded resources; import chỉ tạo DRAFT và không overwrite |
| Tải và đo lường | Concurrent writes với import/resize; telemetry reset lẫn benchmark; client abort nhưng server tiếp tục | Budget tính cả setup/retry; raw có ranh giới; không gán CPU/DB time cho request khác |

Sweep scenario chỉ phát hiện/đề xuất test và đánh giá coverage. Kết quả sinh tình huống không được ghi thành test execution PASS; không có sweep hữu hạn nào bảo đảm không còn lỗi.

## 6. Thứ tự hoàn thiện tối thiểu

1. Đồng bộ TDD với ADR và evidence hiện hành; giữ lịch sử bốn stack ở phần tham khảo.
2. Đóng các quyết định auth/provider và phân cấp SLO; ghi open-item owner, acceptance và gate cho các hoãn có chủ đích.
3. Review consistency TDD ↔ SDD/DDD ↔ API/SQL/CSV; chốt baseline phiên bản để chủ dự án phê duyệt.
4. Khi đủ điều kiện, chạy ak-scenario cho baseline đó, phân loại case đã phủ/thiếu/ngoài scope và cập nhật thiết kế nếu tìm thấy thiếu sót.
5. Implementation và bằng chứng release xử lý riêng; giữ production NO-GO cho đến khi các gate đạt hoặc có disposition hợp lệ.

Không cần đổi stack, xây lại MVP hoặc thêm kiến trúc plugin tổng quát để xử lý các điểm trên. Review này không tự sửa trạng thái TDD thành FINAL hoặc thay quyết định NO-GO.

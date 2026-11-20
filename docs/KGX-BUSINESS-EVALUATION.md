# KGX — Business Evaluation v1.0 (CANDIDATE — PENDING OWNER REVIEW)

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Trạng thái** | `CANDIDATE` — chưa được Owner duyệt; không phải tiêu chí DoD có hiệu lực; mọi Eval ở trạng thái `NOT_TESTED` hoặc `BLOCKED` |
| **Ngày** | 2026-11-16 |
| **Nguồn nghiệp vụ** | [Business Need.md](Business%20Need.md) (26 câu, Owner xác nhận nội dung — `sha256 3eb2133d…af52`) · [Business Workflow v1.0 - Draft.md](Business%20Workflow%20v1.0%20-%20Draft.md) (`DRAFT`, `sha256 abac086b…c81e`) |
| **Nguồn kỹ thuật đối chiếu** | [PRODUCT_BRIEF.md](PRODUCT_BRIEF.md) v1.0 · [SDD.md](SDD.md) v1.3 · [DDD.md](DDD.md) v1.1 · [TDD.md](TDD.md) v2.3 · [SCOPE_OF_WORK.md](SCOPE_OF_WORK.md) v1.0.3 · [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md) v1.0.3 · [openapi.json](contracts/openapi.json) v2.0.0 · [schema.sqlite.sql](contracts/schema.sqlite.sql) v2.0.0 · [projects-import-v1.csv](contracts/projects-import-v1.csv) |
| **Production** | `NO-GO` |

> **Quy ước định danh:** Hai file nguồn nghiệp vụ không chứa chuỗi `BW-DEC-xx`. Tài liệu này dùng `BW-DEC-NN` để chỉ đúng **Câu NN** trong `Business Need.md` (ví dụ `BW-DEC-03` = Câu 03). Không có quyết định nào ngoài 26 câu này được thêm vào.
>
> **Nhãn trạng thái dùng thống nhất:** `OWNER APPROVED` (đã có ADR/văn bản duyệt) · `CANDIDATE` (đề xuất tài liệu, chờ duyệt) · `PROPOSED CR` (thay đổi hợp đồng/migration chờ duyệt) · `DESIGN VERIFIED` (đối chiếu nhất quán trên tài liệu/hợp đồng thiết kế, chưa kiểm thực thi) · `VERIFIED ON COPY` (đã kiểm bằng script trên bản sao/SQLite in-memory, **không** phải môi trường thật) · `APPLICATION NOT TESTED` (chưa chạy trên mã ứng dụng TS) · `RUNTIME UNVERIFIED` (cần đo/thử trên cloud/provider thật) · `NOT IMPLEMENTED` (chưa có mã production).

---

## 1. Danh mục 26 Business Decisions (trích nguyên lựa chọn của Owner)

| BW-DEC | Nội dung lựa chọn của Owner (Business Need.md) | Phân loại so với baseline hiện hành |
| :---: | :--- | :---: |
| 01 | D — Kết hợp thương hiệu, trải nghiệm khách, Admin đủ đơn giản; ưu tiên thương hiệu và trải nghiệm | `SUPPORTED` |
| 02 | C — Trang chủ lấy công trình làm điểm nhấn, dịch vụ vẫn dễ tìm | `SUPPORTED` |
| 03 | C — Lọc kết hợp loại công trình **và** loại dịch vụ | `GAP` |
| 04 | B — Hồ sơ có câu chuyện thiết kế, ưu tiên hình ảnh | `SUPPORTED` |
| 05 | C — Gọi điện/Zalo hoặc form, không ép điền form | `GAP` (Zalo) |
| 06 | B — Họ tên + SĐT bắt buộc; dịch vụ quan tâm + lời nhắn tùy chọn | `GAP` (dịch vụ quan tâm) |
| 07 | C — Email thông báo + Admin Inbox; `MỚI / ĐÃ XỬ LÝ`; lỗi email không mất Lead | `SUPPORTED` |
| 08 | B — `ĐÃ XỬ LÝ` chỉ khi đã trao đổi hoặc xác nhận không cần theo dõi | `SUPPORTED` |
| 09 | B — Admin quản lý website; nhân sự khác tư vấn ngoài website; không tự suy ra tài khoản/phân quyền mới | `SUPPORTED` (quy trình vận hành) |
| 10 | B — Hai trạng thái + ghi chú ngắn của Admin, không CRM | `CONFLICT` |
| 11 | B — Nháp → Xem trước → Xuất bản | `SUPPORTED` |
| 12 | B — Nhiều ảnh, chọn ảnh đại diện, chủ động sắp xếp, thay/xóa | `SUPPORTED` (phụ thuộc ISSUE-03) |
| 13 | B — Mẫu có cấu trúc nhưng linh hoạt, cho bỏ trống | `SUPPORTED` |
| 14 | B — Bắt buộc Tên, Loại công trình, Dịch vụ, Ảnh đại diện, Bộ ảnh, Giới thiệu ngắn; phần khác tùy chọn | `CONFLICT` |
| 15 | B — Sửa, tạm ẩn, khôi phục; không hard-delete hằng ngày | `SUPPORTED` |
| 16 | B — Bố cục trang chủ cố định, nội dung linh hoạt | `SUPPORTED` |
| 17 | B — Admin chọn và sắp xếp công trình nổi bật | `SUPPORTED` |
| 18 | B — Hero nhiều ảnh dạng slideshow, Admin chọn và sắp xếp | `GAP` |
| 19 | B — Admin cập nhật giới thiệu, tên, mô tả, ảnh, thứ tự dịch vụ trong bố cục cố định | `SUPPORTED` |
| 20 | B — Liên hệ quản lý tập trung, đồng bộ toàn site | `GAP` (Zalo) |
| 21 | B — Trang Liên hệ riêng: hotline, Zalo, email, địa chỉ, bản đồ, form | `CONFLICT` (route) |
| 22 | B — Một trang Giới thiệu và một trang Dịch vụ riêng | `CONFLICT` (route) |
| 23 | C — Tin tức / Kiến thức để giai đoạn sau | `SUPPORTED` (không có trong baseline) |
| 24 | C — Khái toán chi phí để giai đoạn sau | `CONFLICT` |
| 25 | Hai hướng: Excel/CSV + Admin, và bulk qua API/công cụ tự động; không vượt quyền, không tự xuất bản | `GAP` (hướng API) |
| 26 | B — Nâng cấp trải nghiệm tổng thể so với website cũ | `UNVERIFIED` (cần Owner UAT) |

**Tổng:** `SUPPORTED` 14 · `GAP` 6 · `CONFLICT` 5 · `UNVERIFIED` 1 = **26/26**. *(Bản đầu xếp BW-DEC-09 là CONFLICT; reviewer độc lập chỉ ra Owner chỉ yêu cầu nhân sự tư vấn làm việc ngoài website, không yêu cầu đưa PII vào email — đã sửa thành SUPPORTED và bỏ OD-04.)*

---

## 2. Business Evaluation Scenarios (15 Eval)

Mọi Eval hiện ở trạng thái `NOT_TESTED` (chưa có ứng dụng production) hoặc `BLOCKED` (phụ thuộc CR chưa duyệt). Các Eval thẩm mỹ/thương hiệu **bắt buộc** có bước Owner UAT; AI không được tự gán `PASS`.

### BE-01 — Thương hiệu và trải nghiệm mobile
- **BW-DEC:** 01, 26 · **Persona:** Khách mới trên điện thoại · **Evaluator:** Owner (UAT) + QA (đo lường)
- **Preconditions:** Có ≥ 6 công trình thật đã xuất bản, nội dung/ảnh đã được Owner duyệt bản quyền.
- **Given** khách mở trang chủ trên điện thoại (viewport 360–414px, mạng 4G mô phỏng) **When** cuộn từ Hero tới form liên hệ **Then** nhận diện được KGX, thấy công trình nổi bật, tìm thấy nút gọi/Zalo/form trong ≤ 2 thao tác.
- **Positive:** chữ đọc được, ảnh WebP responsive, Hero không lazy-load. **Negative:** ảnh vỡ bố cục, CTA bị che, cần zoom để đọc.
- **PASS/FAIL:** PASS khi Owner ký xác nhận UAT **và** BM-02 mobile lab đạt LCP ≤ 2.5s, CLS ≤ 0.1 (ngưỡng hiện hành TDD G.2); thiếu một trong hai → FAIL.
- **Evidence:** biên bản UAT có chữ ký Owner + raw report Lighthouse/lab ≥ 5 lượt. · **Status:** `NOT_TESTED`

### BE-02 — Hero và công trình nổi bật
- **BW-DEC:** 02, 16, 17, 18 · **Persona:** Admin, Khách mới · **Evaluator:** QA + Owner UAT
- **Preconditions:** CR-BW-05 (Hero slides) được duyệt; ISSUE-03 fix được duyệt.
- **Given** Admin chọn 3 ảnh Hero theo thứ tự A,B,C và 4 công trình nổi bật theo thứ tự P2,P1,P4,P3 **When** lưu trang chủ **Then** trang chủ hiển thị slideshow đúng A→B→C và lưới nổi bật đúng P2,P1,P4,P3.
- **Positive:** đổi thứ tự rồi lưu → lần tải sau phản ánh thứ tự mới. **Negative:** chọn công trình `DRAFT` làm nổi bật → bị từ chối; gỡ xuất bản công trình đang nổi bật mà chưa thay → `409 HOMEPAGE_REFERENCE_CONFLICT`; `prefers-reduced-motion` → slideshow không tự chạy.
- **PASS/FAIL:** cả positive và negative đúng → PASS.
- **Evidence:** test API/E2E + ảnh chụp thứ tự + UAT. · **Status:** `BLOCKED` (CR-BW-05, CR-RG-03)

### BE-03 — Tìm công trình theo loại công trình + loại dịch vụ
- **BW-DEC:** 03 · **Persona:** Khách tìm công trình · **Evaluator:** QA
- **Preconditions:** CR-BW-01 được duyệt; dữ liệu mẫu có tổ hợp biệt thự×thi công, nhà phố×nội thất…
- **Given** khách chọn `Biệt thự` + `Thi công` **When** áp bộ lọc **Then** chỉ hiện công trình `PUBLISHED` có đúng cả hai thuộc tính; phân trang ổn định.
- **Positive:** chỉ một chiều lọc vẫn đúng. **Negative:** mã dịch vụ không hợp lệ → `422`; cursor của bộ lọc cũ dùng cho bộ lọc mới → `400 INVALID_CURSOR`; công trình `DRAFT` không xuất hiện.
- **PASS/FAIL:** kết quả = phép giao đúng trên dữ liệu mẫu → PASS.
- **Evidence:** test hợp đồng + E2E. · **Status:** `BLOCKED` (CR-BW-01)

### BE-04 — Hồ sơ công trình có câu chuyện thiết kế
- **BW-DEC:** 04, 13 · **Persona:** Khách tìm công trình · **Evaluator:** Owner UAT + QA
- **Given** công trình có ảnh lớn, nhu cầu, ý tưởng, giải pháp/vật liệu **When** mở `/du-an/:slug` **Then** ảnh là trọng tâm, câu chuyện dễ đọc; mục trống không hiển thị khung rỗng.
- **Negative:** tắt JS vẫn đọc được nội dung chính (NFR-02); công trình `DRAFT` → `404`.
- **PASS/FAIL:** QA đạt + Owner ký UAT. · **Evidence:** E2E (JS on/off) + UAT. · **Status:** `NOT_TESTED`

### BE-05 — Hotline, Zalo và form đơn giản
- **BW-DEC:** 05, 06 · **Persona:** Khách mới · **Evaluator:** QA
- **Preconditions:** CR-BW-04 (Zalo) được duyệt; OD-03 (dịch vụ quan tâm) được Owner chọn phương án.
- **Given** khách mở trang bất kỳ **When** chọn gọi / Zalo / form **Then** gọi mở `tel:`, Zalo mở link đã cấu hình, form chỉ bắt buộc Họ tên + SĐT.
- **Positive:** gửi form có/không dịch vụ quan tâm và lời nhắn đều thành công (`201`). **Negative:** thiếu tên/SĐT hoặc SĐT sai định dạng → `422` giữ dữ liệu đã nhập; honeypot điền → `201` nhưng thông báo bị chặn; vượt rate limit → `429`.
- **PASS/FAIL:** tất cả đúng → PASS. · **Evidence:** API + E2E. · **Status:** `BLOCKED` (CR-BW-04, OD-03)

### BE-06 — Lead: email + Inbox + trạng thái
- **BW-DEC:** 07, 08 · **Persona:** Khách, Admin · **Evaluator:** QA + Owner UAT (quy tắc nghiệp vụ)
- **Given** khách gửi form **When** nhà cung cấp email lỗi/timeout **Then** Lead vẫn ở Inbox với trạng thái `MỚI`, notification hiện trạng thái lỗi/đang thử lại.
- **Positive:** khách chưa nghe máy → Admin giữ `MỚI`; đã trao đổi → chuyển `ĐÃ XỬ LÝ`, có thể chuyển ngược. **Negative:** hai tab sửa trạng thái cùng lúc → `409 REVISION_CONFLICT`; không gửi lại email trùng khi kết quả gửi chưa rõ (xem ISSUE-02).
- **PASS/FAIL:** không mất Lead trong mọi ca lỗi email → PASS. · **Evidence:** fault-injection test + DV-10, DV-20. · **Status:** `NOT_TESTED` (`RUNTIME UNVERIFIED` với Resend thật)

### BE-07 — Ghi chú Lead tối thiểu
- **BW-DEC:** 10 · **Persona:** Admin · **Evaluator:** QA + Owner UAT
- **Preconditions:** CR-BW-02 được duyệt.
- **Given** Lead `MỚI` **When** Admin ghi “Khách chưa nghe máy” **Then** ghi chú lưu cùng Lead, hiển thị trong Inbox; không có lịch sử nhiều lần gọi, không có phân công.
- **Negative:** ghi chú > 500 ký tự → `422`; ghi chú không xuất hiện trong email, log, `audit_entries.safe_change_summary`; khi Lead bị xóa, ghi chú bị xóa cùng PII.
- **PASS/FAIL:** đủ positive + negative → PASS. · **Evidence:** API + PII-canary scan. · **Status:** `BLOCKED` (CR-BW-02)

### BE-08 — Draft / Preview / Publish / Unpublish / Khôi phục
- **BW-DEC:** 11, 13, 15 · **Persona:** Admin · **Evaluator:** QA
- **Given** Admin tạo bản nháp **When** xem trước rồi xuất bản, sau đó tạm ẩn, sau đó xuất bản lại **Then** preview `noindex`/`no-store`; tạm ẩn → `404` công khai nhưng nội dung và ảnh vẫn còn trong Admin; xuất bản lại khôi phục đúng nội dung.
- **Negative:** không có thao tác hard-delete Project; tạm ẩn công trình đang ở trang chủ mà chưa thay → `409`.
- **PASS/FAIL:** đúng toàn bộ → PASS. · **Evidence:** API/E2E (DV-02..06). · **Status:** `NOT_TESTED`

### BE-09 — Gallery, ảnh đại diện, thứ tự, thay/xóa ảnh
- **BW-DEC:** 12 · **Persona:** Admin · **Evaluator:** QA
- **Preconditions:** ISSUE-03 fix (CR-RG-03) được duyệt.
- **Given** công trình có 8 ảnh **When** đổi ảnh đại diện, sắp lại thứ tự, thay 1 ảnh, gỡ 1 ảnh **Then** công khai hiển thị đúng thứ tự mới; ảnh bị gỡ không còn công khai.
- **Negative:** ảnh vừa gỡ **không** bị dọn trước 7 ngày liên tục không tham chiếu (GC-01..GC-05); ảnh đang được tham chiếu không bao giờ bị dọn (GC-06..GC-08); quá 200 vị trí → `422`.
- **PASS/FAIL:** đúng → PASS. · **Evidence:** E2E + bảng GC matrix trên D1. · **Status:** `BLOCKED` (CR-RG-03)

### BE-10 — Điều kiện xuất bản tối thiểu
- **BW-DEC:** 14 · **Persona:** Admin · **Evaluator:** QA
- **Preconditions:** CR-BW-01 và CR-BW-03 được duyệt.
- **Given** bản nháp thiếu lần lượt từng trường: Tên, Loại công trình, Dịch vụ, Ảnh đại diện (READY + alt), ≥ 1 ảnh gallery, Giới thiệu ngắn **When** xuất bản **Then** `422 PUBLICATION_REQUIREMENTS_NOT_MET` với `fieldErrors` chỉ đúng trường thiếu; bài vẫn `DRAFT`.
- **Positive:** đủ 6 trường, để trống địa điểm/diện tích/năm/câu chuyện → xuất bản thành công.
- **PASS/FAIL:** 6/6 ca thiếu bị chặn và ca đủ thành công → PASS. · **Evidence:** test domain + API. · **Status:** `BLOCKED` (CR-BW-01, CR-BW-03)

### BE-11 — Trang Giới thiệu, Dịch vụ, Liên hệ
- **BW-DEC:** 19, 21, 22 · **Persona:** Khách mới · **Evaluator:** Owner UAT + QA
- **Preconditions:** CR-BW-06 được duyệt.
- **Given** Admin cập nhật section `about`, `services`, `contact` **When** khách mở `/gioi-thieu`, `/dich-vu`, `/lien-he` **Then** nội dung đúng như Admin nhập; trang chủ chỉ hiện bản rút gọn; trang Liên hệ có hotline, Zalo, email, địa chỉ, link bản đồ, form.
- **Negative:** không có trang riêng cho từng dịch vụ (`/dich-vu/:slug` vẫn ngoài phạm vi); trang đọc được khi tắt JS.
- **PASS/FAIL:** QA đạt + Owner ký UAT. · **Evidence:** E2E + UAT. · **Status:** `BLOCKED` (CR-BW-06, CR-BW-04)

### BE-12 — Thông tin liên hệ tập trung
- **BW-DEC:** 20, 05 · **Persona:** Admin · **Evaluator:** QA
- **Given** Admin đổi hotline và Zalo tại section `contact` **When** khách tải lại header, footer, trang Liên hệ, CTA trên hồ sơ công trình **Then** mọi điểm hiển thị cùng giá trị mới.
- **Negative:** không có nơi thứ hai lưu hotline/Zalo; nhập link Zalo không phải `https://` → `422`.
- **PASS/FAIL:** 100% điểm hiển thị đồng nhất. · **Evidence:** E2E quét các vị trí. · **Status:** `BLOCKED` (CR-BW-04)

### BE-13 — Excel/CSV và nhập hàng loạt hỗ trợ bằng công cụ
- **BW-DEC:** 25 · **Persona:** Admin · **Evaluator:** QA + Security reviewer
- **Given** Admin có tệp danh sách công trình **When** tải CSV v1 hoặc dùng công cụ sinh CSV v1 rồi tải lên qua luồng import hiện có **Then** hệ thống kiểm tra, xem trước, chỉ tạo bản nháp mới; Admin tự bổ sung ảnh/câu chuyện và xuất bản từng bài.
- **Negative:** 501 dòng → bị chặn; preview quá 24h → `409 IMPORT_PREVIEW_EXPIRED`; có lỗi → `409 IMPORT_NOT_CONFIRMABLE`; không ghi đè bài cũ; không tự xuất bản; không có danh tính máy (service token) nào được thêm khi chưa có OD-02.
- **PASS/FAIL:** đúng toàn bộ. · **Evidence:** fixture CSV (DV-17..19). · **Status:** `NOT_TESTED` (hướng CSV); hướng API máy-với-máy `BLOCKED` (OD-02)

### BE-14 — Các hạng mục hoãn không lọt vào MVP công khai
- **BW-DEC:** 23, 24 · **Persona:** Khách mới · **Evaluator:** QA
- **Given** bản build MVP **When** duyệt toàn bộ điều hướng và trang chủ **Then** không có mục Tin tức; không có công cụ khái toán công khai (khu vực “ngân sách” được thay bằng CTA tư vấn như SDD C.1 cho phép).
- **Negative:** Lead gửi không kèm `estimateProof` vẫn lưu được (`201`); proof sai hoặc hết hạn xử lý đúng quy tắc hiện hành TDD §C.4 dòng 271 (`422`, giữ form, cho gửi không snapshot). Eval này **không** thêm quy tắc mới “từ chối mọi proof” — quy tắc đó trái TDD dòng 271 và chỉ có thể đến từ một CR riêng.
- **PASS/FAIL:** đúng → PASS. · **Evidence:** route inventory + E2E. · **Status:** `BLOCKED` (OD-01 cách xử lý hợp đồng estimator)

### BE-15 — Cải thiện trải nghiệm tổng thể so với website hiện tại
- **BW-DEC:** 26, 01 · **Persona:** Owner · **Evaluator:** Owner (UAT bắt buộc)
- **Given** cùng 5 hành trình (BW-01..BW-05 của Business Workflow) trên website cũ và mới **When** Owner thực hiện trên điện thoại và máy tính **Then** Owner xác nhận bản mới tốt hơn ở hình ảnh, tốc độ, mobile, tìm công trình và quản trị.
- **PASS/FAIL:** chỉ PASS khi Owner ký; chỉ số kỹ thuật không thay thế chữ ký này.
- **Evidence:** biên bản so sánh có chữ ký. · **Status:** `NOT_TESTED`

---

## 3. Business-to-Technical Traceability Matrix (26/26)

Ký hiệu tác động: `S`=SDD · `D`=DDD · `T`=TDD · `W`=SoW · `O`=DoD · `A`=OpenAPI · `Q`=SQL · `C`=CSV · `R`=ADR · `E`=Eval.

| BW-DEC | Phân loại | Bằng chứng baseline hiện hành | Phương án KISS đề xuất | Tác động | CR / OD | Eval |
| :---: | :---: | :--- | :--- | :---: | :---: | :---: |
| 01 | SUPPORTED | SDD A.1 (dòng 46–48); NFR-01/02 (SDD 118–119) | Giữ nguyên; thêm Owner UAT | E | — | BE-01, BE-15 |
| 02 | SUPPORTED | Bố cục trang chủ SDD 290; section cố định TDD 223 | Giữ nguyên | E | — | BE-02 |
| 03 | GAP | `listPublicProjects` chỉ có tham số `category` (openapi.json 201–214); `projects` chỉ có `category_id` (schema 46) | Thêm tập dịch vụ cố định 3 mã, lưu bảng nối `project_services`, thêm tham số lọc `service` | S D T W O A Q C E | CR-BW-01 | BE-03, BE-10 |
| 04 | SUPPORTED | `ProjectInput` có summary, body, climateConcept, materials, location, areaM2, completionYear (openapi.json 2058–2205) | Câu chuyện dùng body blocks heading2/paragraph | E | — | BE-04 |
| 05 | GAP | `ContactSection` có hotline, email, offices; **không có Zalo** (openapi.json 2934–3009) | Thêm `zaloUrl` vào tài liệu JSON section `contact` (không đổi SQL) | S T W O A E | CR-BW-04 | BE-05, BE-12 |
| 06 | GAP | `LeadSubmit` chỉ bắt buộc name, phone (openapi.json 3506–3509); **không có trường dịch vụ quan tâm** | Phương án A (không đổi hợp đồng): ô chọn dịch vụ được ghép vào đầu `message`. Phương án B: thêm trường có cấu trúc (CR) | S T E (A) / + A Q (B) | OD-03 | BE-05 |
| 07 | SUPPORTED | DR-I04 (DDD 249); P04 (TDD 486); DV-10 | Giữ nguyên | E | — | BE-06 |
| 08 | SUPPORTED | DR-I06 (DDD 251), không suy ra kết quả bán hàng | Quy tắc vận hành + UAT | E | — | BE-06 |
| 09 | SUPPORTED | Email tối thiểu PII: chỉ receipt/thời gian/link Admin (TDD 379); không có tài khoản nhân sự (SoW 61) | Quy trình vận hành: Admin đọc Inbox và chuyển thông tin cho nhân sự tư vấn ngoài hệ thống; email giữ tối thiểu PII | E | — | BE-06 |
| 10 | CONFLICT | SoW §4 loại “ghi chú/export sales trong Inbox” (SoW 60); `leads` không có cột ghi chú (schema 143–160) | Thêm 1 cột `admin_note` ≤ 500 ký tự + trường tùy chọn `adminNote` trong `LeadStatusUpdate`; không bảng lịch sử | S D T W O A Q E | CR-BW-02 | BE-07 |
| 11 | SUPPORTED | 7 Admin Project ops + preview (SoW 45) | Giữ nguyên | E | — | BE-08 |
| 12 | SUPPORTED | `MediaPlacement.sortOrder`, một COVER (openapi.json 1981–2014; schema 106) | Giữ nguyên; bắt buộc ISSUE-03 fix | Q (migration) E | CR-RG-03 | BE-09 |
| 13 | SUPPORTED | ContentDocument 4 loại block (TDD 235) | Giữ nguyên | E | — | BE-04, BE-08 |
| 14 | CONFLICT | DR-P02 bắt buộc title, slug, code, category, summary, **body**, cover (DDD 235); không bắt buộc gallery, không có dịch vụ | Sửa DR-P02: thêm dịch vụ (≥1) và ≥1 ảnh GALLERY; body trở thành tùy chọn | D T W O E | CR-BW-03 (+CR-BW-01) | BE-10 |
| 15 | SUPPORTED | Không hard-delete Project (SoW 45, 63) | Giữ nguyên | E | — | BE-08 |
| 16 | SUPPORTED | 5 section cố định (schema 110) | Giữ nguyên | E | — | BE-02 |
| 17 | SUPPORTED | `HeroSection.featuredProjectIds` là mảng có thứ tự, tối đa 10 (openapi.json 2717–2724) | Giữ nguyên | E | — | BE-02 |
| 18 | GAP | `HeroSection` không có danh sách ảnh (openapi.json 2702–2755); `homepage_media_refs` dùng `slot_path` tự do (schema 116–121) | Thêm `slides[{mediaId, alt}]` có thứ tự vào HeroSection; refs qua `homepage_media_refs`, không đổi SQL | S T W O A E | CR-BW-05 (+CR-RG-03) | BE-02 |
| 19 | SUPPORTED | `ServicesSection.items[TextItem{title,description,mediaId}]` tối đa 6 (openapi.json 2756–2785) | Giữ nguyên | E | — | BE-11 |
| 20 | GAP | Một bản ghi `contact` duy nhất (schema 110) nhưng thiếu Zalo | Gộp với CR-BW-04 | như 05 | CR-BW-04 | BE-12 |
| 21 | CONFLICT | Public surfaces chỉ `/` và `/du-an/:slug` (SoW 44; SDD 268) | Thêm route SSR `/lien-he` đọc section `contact` sẵn có; bản đồ = link `mapUrl` (không nhúng iframe) | S T W O E | CR-BW-06 | BE-11 |
| 22 | CONFLICT | SDD A.2: “Không thêm trang dịch vụ riêng… MVP thể hiện dịch vụ trong section cố định” (SDD 65) | Thêm route SSR `/gioi-thieu`, `/dich-vu` đọc section `about`, `services`; vẫn cấm `/dich-vu/:slug` | S T W O E | CR-BW-06 | BE-11 |
| 23 | SUPPORTED | Không có Tin tức/Kiến thức trong PRODUCT_BRIEF v1.0, SDD v1.3, DDD v1.1, TDD v2.3, SoW v1.0.3 — kiểm bằng máy trên **bản snapshot trước phụ lục** (ev8 `noNewsInBaseline`); phụ lục C1 chỉ nhắc Tin tức để ghi nhận là hoãn | Giữ nguyên | E | — | BE-14 |
| 24 | CONFLICT | SDD A.2 đưa khái toán vào MVP (SDD 60); SOW-F07 LOCKED 7 operations (SoW 50) | Owner đã chọn về nghiệp vụ (Câu 24 = C, giai đoạn sau). Cách xử lý hợp đồng là OD-01, trình bày trung lập ở §4 | S D T W O A(R) E | OD-01 / CR-BW-07 | BE-14 |
| 25 | GAP | CSV v1 8 ops chỉ tạo DRAFT (SoW 47); không có danh tính máy cho API | Hướng API = công cụ sinh CSV v1, Admin tự tải lên qua luồng hiện có; không thêm endpoint/identity | W O E (nếu thêm identity: A R T) | OD-02 | BE-13 |
| 26 | UNVERIFIED | Không có chỉ số nào thay được UAT | Owner UAT bắt buộc | E | — | BE-15 |

**Kiểm tra bao phủ:** 26/26 BW-DEC có ít nhất 1 Eval; 15/15 Eval truy ngược về ít nhất 1 BW-DEC. Tất cả mục MUST HAVE của Business Workflow §3 đều có Eval (showroom BE-01/02, Hero BE-02, lọc/hồ sơ BE-03/04, trang riêng BE-11, Liên hệ BE-05/11/12, Inbox+email+ghi chú BE-06/07, CMS BE-08/09/10, media BE-09, CSV BE-13). Hai mục LATER (23, 24) chỉ có Eval phủ định (BE-14), không bị tính là bắt buộc triển khai.

## 4. Owner Decisions mở (OD) — không tự quyết thay Owner

| OD | Câu hỏi | Phương án | Khuyến nghị |
| :---: | :--- | :--- | :--- |
| OD-01 | Câu 24 đã chốt về nghiệp vụ: khái toán **để giai đoạn sau** (C). Owner đã **không** chọn phương án “giữ nhưng tắt” (Câu 24-B). Business Need dòng 246 ghi rõ quyết định này chưa có hiệu lực loại bỏ hợp đồng estimator cũ. Câu hỏi còn lại chỉ là: **xử lý 7 operations estimator trong hợp đồng thế nào?** | **A** — Giữ hợp đồng nguyên vẹn, triển khai đủ 7 ops ở trạng thái OFF. Hệ quả: tốn công triển khai tính năng đã hoãn; về hành vi rất gần phương án “giữ nhưng tắt” mà Owner đã loại. · **B** — Giữ schema/bảng (`estimator_settings`, `lead_estimates`, `Lead.estimate` nullable); MVP chỉ triển khai `estimatorOptions` (trả OFF) và `calculateEstimate` (`409`); 5 Admin ops đánh dấu giai đoạn sau qua CR. Hệ quả: ít công hơn A, không đổi schema dữ liệu; **nhưng ở bề mặt công khai vẫn tương tự “giữ nhưng tắt”** (endpoint tồn tại, trả OFF). · **C** — CR bỏ cả 7 ops khỏi phiên bản hợp đồng MVP (schema/bảng giữ để tương thích dữ liệu). Hệ quả: khớp nhất với lựa chọn “giai đoạn sau”; phải nâng phiên bản OpenAPI và cập nhật SoW/DoD/verifier nhiều hơn. | **Không khuyến nghị thay Owner.** A, B, C đều không làm yếu invariant an toàn nào. Chênh lệch nằm ở công triển khai (A > B ≈ C) và mức độ khớp với Câu 24 (C > B > A). Chỉ nên chọn B nếu Owner chấp nhận rằng nó gần với phương án đã loại ở phần công khai. |
| OD-02 | “Bulk bằng API” (BW-DEC-25) có thuộc phạm vi MVP hay hoãn? (Lưu ý: sinh CSV vẫn là quy trình Admin tải lên, **không** tương đương nhập trực tiếp tự động qua API) | A: trong MVP chỉ giữ Excel/CSV + công cụ sinh CSV (Admin tải lên), hoãn API nhập trực tiếp tự động sang sau MVP · B: mở API nhập hàng loạt trực tiếp ngay trong MVP kèm Cloudflare Access service token + chính sách quyền riêng (CR bảo mật/OpenAPI) | **A** nếu ưu tiên đóng MVP nhanh không mở bề mặt tấn công mới; **B** nếu Owner cần tự động hóa đẩy dữ liệu trực tiếp không qua bước Admin bấm tải CSV |
| OD-03 | “Dịch vụ quan tâm” (BW-DEC-06) lưu thế nào? | A: ghép vào `message` · B: trường có cấu trúc (CR OpenAPI + SQL) | **A** |

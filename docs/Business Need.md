# KGX — BUSINESS NEED
## Biên bản 26 câu hỏi phỏng vấn và lựa chọn của ProjectOwner

**Phiên bản:** v1.0 — Owner xác nhận nội dung 26 lựa chọn nghiệp vụ  
**Ngày tổng hợp:** 16/11/2026  
**Sản phẩm:** KGX Monograph & Atelier  
**Website hiện tại dùng làm tham chiếu nghiệp vụ:** https://khonggianxanh.com/  
**Phạm vi hiệu lực:** Ghi nhận nhu cầu kinh doanh và trải nghiệm người dùng. **Không phải** phê duyệt Change Request, API, database, implementation, sửa baseline kỹ thuật hoặc Production GO.

> **Cách đọc:** Mỗi câu ghi lại bối cảnh/câu hỏi, tất cả lựa chọn được đưa ra trong cuộc phỏng vấn, và **lựa chọn thực tế** của Owner. Nội dung phương án được biên tập lại tối thiểu để dễ lưu trữ, không phải bản chép từng ký tự của UI. Những chỗ quyết định chỉ xác nhận nhu cầu mà chưa chốt giải pháp kỹ thuật được ghi rõ. Câu 25 được Owner bổ sung yêu cầu *hai con đường nhập dữ liệu*, thay cho việc chỉ chọn một phương án trắc nghiệm.

---

## PHẦN A — MỤC TIÊU VÀ TRẢI NGHIỆM KHÁCH HÀNG

### Câu 01 — Mục tiêu quan trọng nhất của website KGX mới là gì?

**Câu hỏi:** Nếu so với website đang hoạt động, bạn muốn cải thiện điều gì nhất khi xây website KGX mới?

- **A — Nâng tầm thương hiệu:** Website đẹp, sang trọng, hình ảnh công trình nổi bật, chuyên nghiệp và đáng tin.
- **B — Tăng khách hàng liên hệ:** Khách tìm dịch vụ/công trình thuận tiện, dễ gọi điện hoặc gửi yêu cầu tư vấn.
- **C — Dễ quản lý nội dung:** Người phụ trách có thể tự đăng bài, thay ảnh, chỉnh trang chủ mà không phụ thuộc lập trình viên.
- **D — Kết hợp cả ba:** Ưu tiên thương hiệu và trải nghiệm khách hàng, đồng thời có Admin đủ đơn giản để vận hành.
- **E — Mục tiêu khác:** Owner mô tả tùy ý.

**OWNER CHỌN: D — Kết hợp cả ba, ưu tiên thương hiệu và trải nghiệm khách hàng.**

### Câu 02 — Khách nên khám phá KGX theo hướng nào?

**Câu hỏi:** Trang chủ nên lấy công trình làm trung tâm hay đặt dịch vụ lên trước?

- **A — Ưu tiên công trình:** Khách nhìn thấy ảnh, câu chuyện và hồ sơ công trình trước; giới thiệu dịch vụ ngắn gọn.
- **B — Ưu tiên dịch vụ:** Khách chọn Thiết kế kiến trúc, Nội thất, Thi công trước rồi xem công trình liên quan.
- **C — Kết hợp, lấy công trình làm điểm nhấn:** Trang chủ nổi bật hình ảnh/câu chuyện công trình, nhưng dịch vụ vẫn dễ tìm.

**OWNER CHỌN: C — Kết hợp, lấy công trình làm điểm nhấn.**

### Câu 03 — Khách nên lọc công trình theo cách nào?

**Câu hỏi:** Tìm công trình theo loại hình xây dựng, theo dịch vụ KGX thực hiện, hay kết hợp?

- **A — Theo loại công trình:** Ví dụ Biệt thự, Nhà phố, Căn hộ, Penthouse, Thương mại; dịch vụ giới thiệu riêng.
- **B — Theo loại dịch vụ:** Thiết kế kiến trúc, Thiết kế nội thất, Thi công; khách xem dự án ứng với dịch vụ.
- **C — Kết hợp hai cách lọc:** Khách có thể lọc cả loại công trình lẫn loại dịch vụ.

**OWNER CHỌN: C — Kết hợp cả loại công trình và loại dịch vụ.**

**Chưa chốt kỹ thuật:** Cách biểu diễn taxonomy và hợp đồng lọc phải được đánh giá tác động riêng.

### Câu 04 — Hồ sơ chi tiết của một công trình cần sâu đến đâu?

**Câu hỏi:** Khi khách mở một dự án, bạn muốn họ thấy mức nội dung nào?

- **A — Hồ sơ ngắn gọn, tập trung hình ảnh:** Tên, vị trí, diện tích, loại công trình, dịch vụ, bộ ảnh, liên hệ; ít chữ.
- **B — Hồ sơ có câu chuyện thiết kế:** Thông tin cơ bản, ảnh lớn, nhu cầu khách, ý tưởng, giải pháp/vật liệu nổi bật và kết quả khi có dữ liệu; hình ảnh vẫn là trọng tâm.
- **C — Hồ sơ chuyên sâu:** Thêm nhiều thông số, tiến độ thi công, bản vẽ, vật liệu, tài liệu chuyên môn.

**OWNER CHỌN: B — Hồ sơ có câu chuyện thiết kế, ưu tiên hình ảnh.**

### Câu 05 — Khách nên liên hệ KGX theo cách nào?

**Câu hỏi:** Khi khách muốn được tư vấn, ưu tiên gọi điện/Zalo hay gửi form?

- **A — Ưu tiên gọi điện hoặc Zalo:** Nút gọi/Zalo nổi bật, form là lựa chọn phụ.
- **B — Ưu tiên form tư vấn:** Khách điền thông tin, KGX chủ động gọi lại.
- **C — Kết hợp cả hai:** Gọi điện/Zalo ngay hoặc gửi form, không ép khách điền form.

**OWNER CHỌN: C — Kết hợp gọi điện/Zalo và form tư vấn.**

### Câu 06 — Form tư vấn cần những trường thông tin nào?

**Câu hỏi:** Cần form tối giản hay lấy nhu cầu chi tiết ngay?

- **A — Tối giản:** Bắt buộc Họ tên và Số điện thoại.
- **B — Đơn giản nhưng đủ thông tin:** Họ tên, Số điện thoại **bắt buộc**; Dịch vụ quan tâm và Lời nhắn **tùy chọn**.
- **C — Chi tiết:** Họ tên, số điện thoại, email, dịch vụ, địa điểm, diện tích, ngân sách và lời nhắn.

**OWNER CHỌN: B — Họ tên và số điện thoại bắt buộc; dịch vụ và lời nhắn tùy chọn.**

---

## PHẦN B — LEAD VÀ QUY TRÌNH TIẾP NHẬN TƯ VẤN

### Câu 07 — KGX nhận và theo dõi form tư vấn bằng cách nào?

- **A — Chỉ email:** Gửi form → KGX nhận email → gọi lại; không theo dõi trạng thái trên website.
- **B — Chỉ Admin Inbox:** Lead lưu trong Admin; nhân sự đăng nhập xem và đánh dấu đã xử lý.
- **C — Email + Admin Inbox:** Có email thông báo và lưu Lead trong Inbox; hai trạng thái **MỚI / ĐÃ XỬ LÝ**.

**OWNER CHỌN: C — Email thông báo + Admin Inbox, trạng thái MỚI / ĐÃ XỬ LÝ.**

**Nguyên tắc nghiệm thu:** Lỗi gửi email không được làm mất Lead đã lưu.

### Câu 08 — Khi nào đánh dấu Lead là ĐÃ XỬ LÝ?

- **A — Đã thực hiện cuộc gọi:** Dù khách chưa nghe máy vẫn có thể đánh dấu đã xử lý.
- **B — Đã liên hệ và trao đổi được:** Hoặc đã xác nhận không cần tiếp tục theo dõi; khách chưa nghe máy vẫn là MỚI.
- **C — Đã hoàn tất tư vấn:** Chỉ khi tư vấn xong/chuyển báo giá, hợp đồng mới coi là đã xử lý.

**OWNER CHỌN: B — Đã trao đổi với khách hoặc xác nhận không cần tiếp tục theo dõi mới là ĐÃ XỬ LÝ.**

### Câu 09 — Ai quản lý website và ai tư vấn khách?

- **A — Một người làm toàn bộ:** Admin nhận Lead, liên hệ và cập nhật trạng thái.
- **B — Hai vai trò vận hành tách biệt:** Admin quản lý website/Inbox; nhân sự khác nhận thông tin và tư vấn khách ngoài website.
- **C — Nhiều người cùng nhận/xử lý:** Có phân công khách, có thể cần quản lý nhóm.

**OWNER CHỌN: B — Admin quản lý website, nhân sự khác tư vấn khách.**

**Giới hạn:** Không tự suy ra phải có tài khoản nhân viên hoặc phân quyền mới trong website.

### Câu 10 — Mức độ theo dõi kết quả tư vấn cần đến đâu?

- **A — Hai trạng thái:** MỚI / ĐÃ XỬ LÝ, không ghi chú.
- **B — Hai trạng thái + ghi chú ngắn:** Admin có thể ghi “Khách chưa nghe máy”, “Hẹn gọi lại”, “Đã tư vấn”; không cần CRM.
- **C — Lịch sử tư vấn chi tiết:** Từng lần gọi, nhân viên phụ trách, lịch hẹn và kết quả.

**OWNER CHỌN: B — MỚI / ĐÃ XỬ LÝ, kèm ghi chú ngắn của Admin.**

**Chưa chốt kỹ thuật:** Baseline cũ có điểm loại trừ ghi chú bán hàng; cần impact assessment/CR nếu chưa có hỗ trợ.

---

## PHẦN C — ADMIN QUẢN LÝ HỒ SƠ CÔNG TRÌNH

### Câu 11 — Admin đăng một công trình mới bằng quy trình nào?

- **A — Đăng trực tiếp:** Nhập thông tin, ảnh, mô tả và xuất bản ngay.
- **B — Bản nháp → Xem trước → Xuất bản:** Soạn từng phần, lưu nháp, sắp ảnh, preview và chỉ công khai khi chủ động chọn.
- **C — Có người duyệt:** Nhân viên tạo, người khác/Owner duyệt trước khi xuất bản.

**OWNER CHỌN: B — Tạo bản nháp, xem trước rồi xuất bản.**

### Câu 12 — Admin quản lý bộ ảnh công trình như thế nào?

- **A — Đơn giản:** Tải nhiều ảnh, chọn ảnh đại diện; các ảnh khác giữ thứ tự upload.
- **B — Chủ động sắp xếp:** Tải nhiều ảnh, chọn ảnh đại diện, đổi thứ tự, thay/xóa ảnh theo nhu cầu.
- **C — Biên tập chuyên sâu:** Nhóm theo không gian như ngoại thất/nội thất/phòng khách, xen kẽ các đoạn nội dung.

**OWNER CHỌN: B — Tải nhiều ảnh, chọn ảnh đại diện và chủ động sắp xếp thứ tự.**

### Câu 13 — Biên tập nội dung công trình theo mẫu hay tự do?

- **A — Mẫu cố định:** Tên, địa điểm, diện tích, dịch vụ, mô tả ngắn và ảnh; cùng một bố cục.
- **B — Mẫu có cấu trúc nhưng linh hoạt:** Thông tin cơ bản, mô tả, ý tưởng, giải pháp và ảnh; mục không có thông tin được bỏ trống.
- **C — Trình biên tập tự do:** Tự thêm tiêu đề, đoạn văn, hình ảnh, khối nội dung và bố cục.

**OWNER CHỌN: B — Mẫu có cấu trúc nhưng linh hoạt, cho phép bỏ trống mục không cần thiết.**

### Câu 14 — Một công trình cần có gì mới được xuất bản?

- **A — Tối thiểu:** Tên, loại công trình, ít nhất một ảnh đại diện và mô tả ngắn.
- **B — Đủ để giới thiệu chuyên nghiệp:** Bắt buộc **Tên công trình, Loại công trình, Dịch vụ KGX thực hiện, Ảnh đại diện, Bộ ảnh, Giới thiệu ngắn**; địa điểm, diện tích, năm và câu chuyện sâu hơn là tùy chọn.
- **C — Hồ sơ đầy đủ:** Tất cả tên, loại, dịch vụ, địa điểm, diện tích, năm, nội dung và ảnh đều bắt buộc.

**OWNER CHỌN: B — Đủ thông tin tối thiểu để giới thiệu chuyên nghiệp; các phần khác tùy chọn.**

### Câu 15 — Quản lý công trình đã xuất bản ra sao?

- **A — Sửa hoặc xóa trực tiếp:** Admin thay đổi và có thể xóa công trình.
- **B — Sửa, tạm ẩn và khôi phục:** Không hard-delete trong thao tác hằng ngày; dữ liệu và ảnh vẫn còn trong Admin.
- **C — Thêm xóa vĩnh viễn có xác nhận:** Ngoài ẩn/khôi phục còn có hard-delete.

**OWNER CHỌN: B — Chỉnh sửa, tạm ẩn và khôi phục; không cần xóa vĩnh viễn hằng ngày.**

---

## PHẦN D — TRANG CHỦ VÀ NỘI DUNG THƯƠNG HIỆU

### Câu 16 — Admin được thay đổi trang chủ đến mức nào?

- **A — Gần như cố định:** Chỉ sửa ảnh nổi bật, tiêu đề, giới thiệu, liên hệ; dự án hiển thị theo quy tắc cố định.
- **B — Bố cục cố định, nội dung linh hoạt:** Thay Hero, giới thiệu, chọn/sắp công trình nổi bật, sửa dịch vụ và liên hệ.
- **C — Tự do thiết kế trang chủ:** Thêm, xóa, kéo thả khối nội dung và cấu trúc trang.

**OWNER CHỌN: B — Bố cục cố định, nội dung linh hoạt.**

### Câu 17 — Chọn công trình nổi bật bằng cách nào?

- **A — Tự động mới nhất:** Trang chủ lấy dự án đăng gần nhất.
- **B — Admin chọn và sắp xếp:** Tuyển chọn công trình đã xuất bản và đặt thứ tự theo định hướng thương hiệu.
- **C — Kết hợp:** Trên là dự án chọn tay, dưới tự lấy dự án mới nhất.

**OWNER CHỌN: B — Admin chủ động chọn và sắp xếp công trình nổi bật.**

### Câu 18 — Hero trang chủ nên vận hành thế nào?

- **A — Một ảnh lớn:** Admin thay ảnh, tiêu đề và giới thiệu của một Hero duy nhất.
- **B — Nhiều ảnh dạng slideshow:** Admin chọn nhiều ảnh và chủ động sắp thứ tự trình chiếu.
- **C — Hero lấy từ một công trình:** Chọn công trình đã xuất bản; dùng ảnh đại diện và nội dung của bài làm Hero liên kết tới chi tiết.

**OWNER CHỌN: B — Nhiều ảnh Hero dạng slideshow, Admin chọn và sắp xếp.**

### Câu 19 — Quản lý phần giới thiệu KGX và các dịch vụ như thế nào?

- **A — Gần như cố định:** Admin chỉnh tiêu đề và mô tả khi cần; danh sách dịch vụ định sẵn.
- **B — Quản lý nội dung từng dịch vụ:** Admin chỉnh giới thiệu, tên, mô tả ngắn, ảnh minh họa và thứ tự hiển thị trong bố cục cố định.
- **C — Trang chi tiết từng dịch vụ:** Mỗi dịch vụ là một trang/bài riêng có nội dung và công trình liên quan.

**OWNER CHỌN: B — Admin cập nhật giới thiệu, tên, mô tả, ảnh và thứ tự dịch vụ trong bố cục cố định.**

### Câu 20 — Thông tin liên hệ được quản lý ra sao?

- **A — Cố định:** Hotline, Zalo, email, địa chỉ được cấu hình ban đầu; thay đổi cần kỹ thuật.
- **B — Quản lý tập trung:** Admin sửa hotline, số/link Zalo, email, địa chỉ tại một nơi và đồng bộ toàn website.
- **C — Nhiều văn phòng/đầu mối:** Admin cấu hình riêng chi nhánh, số điện thoại và người phụ trách theo địa điểm/dịch vụ.

**OWNER CHỌN: B — Admin cập nhật liên hệ tập trung, đồng bộ toàn website.**

### Câu 21 — Trang Liên hệ riêng cần có gì?

- **A — Tối giản:** Hotline, Zalo, email và form; không cần bản đồ hoặc văn phòng chi tiết.
- **B — Đầy đủ nhưng gọn:** Hotline, Zalo, email, địa chỉ văn phòng, bản đồ chỉ đường và form tư vấn đơn giản.
- **C — Chuyên sâu:** Thêm giờ làm việc, nhiều văn phòng, nhiều đầu mối và hướng dẫn đặt lịch.

**OWNER CHỌN: B — Trang liên hệ đầy đủ nhưng gọn gàng, có bản đồ chỉ đường.**

### Câu 22 — Có cần trang Giới thiệu và Dịch vụ riêng không?

- **A — Chỉ trên trang chủ:** Hai nội dung ở section trang chủ, không mở trang riêng.
- **B — Hai trang riêng:** Một trang Giới thiệu KGX và một trang Dịch vụ; trang chủ chỉ giới thiệu ngắn.
- **C — Trang riêng cho từng dịch vụ:** Có Giới thiệu và trang chi tiết riêng của Thiết kế kiến trúc/Nội thất/Thi công.

**OWNER CHỌN: B — Có một trang Giới thiệu KGX và một trang Dịch vụ riêng.**

---

## PHẦN E — TÍNH NĂNG GIAI ĐOẠN ĐẦU / GIAI ĐOẠN SAU

### Câu 23 — Có tiếp tục phần Tin tức / Kiến thức không?

- **A — Không cần:** Tập trung thương hiệu, công trình, dịch vụ, liên hệ.
- **B — Có mục tin tức đơn giản:** Admin đăng tiêu đề, ảnh, chuyên mục và nội dung.
- **C — Để giai đoạn sau:** MVP hoàn thiện showroom trước; bổ sung khi KGX có năng lực duy trì nội dung.

**OWNER CHỌN: C — Tin tức / Kiến thức để giai đoạn sau.**

### Câu 24 — Công cụ khái toán chi phí nên xuất hiện khi nào?

- **A — Ngay MVP:** Khách nhập thông số và nhận khoảng chi phí tham khảo, có lưu ý không phải báo giá chính thức.
- **B — Giữ nhưng tắt:** Chức năng vẫn trong phạm vi kỹ thuật, chưa công khai đến khi có đơn giá/quy tắc phù hợp.
- **C — Giai đoạn sau:** MVP tập trung công trình, dịch vụ, liên hệ; tư vấn chi phí trực tiếp với nhân sự KGX.

**OWNER CHỌN: C — Công cụ khái toán để giai đoạn sau.**

**Chưa chốt kỹ thuật:** Đây là quyết định về thứ tự ưu tiên nghiệp vụ, chưa có hiệu lực loại bỏ các hợp đồng estimator cũ.

### Câu 25 — Nhập dữ liệu công trình qua Admin/Excel hay công cụ tự động?

**Câu hỏi ban đầu:** Admin nhập công trình từng bài, import Excel/CSV thường xuyên, hay chỉ import một lần khi chuyển website?

- **A — Nhập từng công trình:** Admin tạo bài và tải ảnh thủ công.
- **B — Kết hợp Excel/CSV và Admin:** Import hàng loạt, kiểm tra danh sách, bổ sung ảnh/câu chuyện, xuất bản từng bài.
- **C — CSV chỉ khi chuyển đổi ban đầu:** Dùng import một lần; về sau thêm bài qua Admin.

**OWNER XÁC NHẬN MỞ RỘNG THAY CHO MỘT LỰA CHỌN ĐƠN:**

**Hướng 1 — Excel/CSV + Admin:** Admin nhập danh sách công trình hàng loạt, kiểm tra dữ liệu, chỉnh sửa/bổ sung nội dung và hình ảnh, sau đó xem trước, xuất bản.

**Hướng 2 — Bulk bằng API/công cụ tự động:** Có khả năng nhập/đăng nhiều công trình thông qua API hoặc phương thức tự động phù hợp; Owner giao kỹ sư lựa chọn cách kỹ thuật.

**ĐIỀU KIỆN:** Cả hai hướng phải tôn trọng kiểm tra dữ liệu, quyền quản trị, không tự ý ghi đè hoặc xuất bản nội dung không qua kiểm soát. **Chưa phê duyệt endpoint/API mới hay cách tự động xuất bản cụ thể.**

### Câu 26 — Website mới cần cải thiện nhất điều gì so với website cũ?

- **A — Hình ảnh và thẩm mỹ:** Sang trọng, tối giản, mang phong cách kiến trúc.
- **B — Trải nghiệm tổng thể:** Giữ giá trị tốt của website cũ, nâng cấp hình ảnh, tốc độ, mobile, tìm công trình và Admin.
- **C — Quản trị và tự động hóa:** Cập nhật nhanh, nhập bulk, ít phụ thuộc lập trình viên.
- **D — Một định hướng khác:** Owner mô tả riêng.

**OWNER CHỌN: B — Nâng cấp trải nghiệm tổng thể.**  
**Ghi chú Owner:** Không có.

---

## PHẦN F — XÁC NHẬN VÀ NGUYÊN TẮC ÁP DỤNG

**Owner đã xác nhận:** “Đồng ý với nội dung 26 quyết định nghiệp vụ”. Xác nhận này chỉ áp dụng **nội dung nghiệp vụ được ghi nhận ở trên** và cho phép lập bản đánh giá tác động ở trạng thái đề xuất.

**Chưa được phê duyệt:**

1. Thay đổi Product Brief, SDD, DDD, TDD, SoW, DoD, ADR hoặc các contracts hiện hành.
2. Thêm/bỏ hoặc đổi hoạt động của OpenAPI, SQL, migrations hay chức năng triển khai.
3. Cho phép viết code, lập Implementation Plan, Technical Spike, tạo cloud resource hoặc deployment.
4. Production GO; tình trạng hiện tại vẫn **NO-GO**.

**Cách xử lý khác biệt:** Lập Business-to-Technical Impact Assessment, chỉ rõ yêu cầu nào baseline đã đáp ứng, yêu cầu nào cần làm rõ, yêu cầu nào cần Change Request; trình Owner duyệt riêng trước khi chỉnh tài liệu.

**Gợi ý kiểm tra khi rà soát:** Chú ý BW-DEC-03 (lọc hai chiều), 06 (form), 10 (ghi chú Lead), 14 (publish rules), 18 (Hero slideshow), 19–22 (nội dung/trang riêng), 24 (hoãn estimator), 25 (hai hướng bulk import).

# KGX — BUSINESS WORKFLOW v1.0
## Bản tổng hợp nghiệp vụ & đánh giá tác động sơ bộ

**Trạng thái:** DRAFT — 26 quyết định nghiệp vụ đã được ProjectOwner xác nhận nội dung. **Chưa phải Change Request được duyệt.**  
**Ngày:** 16/11/2026  
**Nguồn tham chiếu:** `Business Need.md` (biên bản phỏng vấn 26 câu), website hiện tại https://khonggianxanh.com/, và baseline kỹ thuật KGX đã trao đổi.

## 1. Định nghĩa sản phẩm

KGX Monograph & Atelier là showroom kiến trúc lấy hình ảnh, hồ sơ và câu chuyện công trình làm trọng tâm. Khách có thể khám phá công trình theo loại công trình và dịch vụ, tìm hiểu doanh nghiệp, liên hệ qua hotline/Zalo hoặc form. Một Admin cập nhật nội dung và quản lý Lead bằng quy trình đơn giản. Ưu tiên (1) thương hiệu, (2) trải nghiệm khách, (3) quản trị thuận tiện.

## 2. Các hành trình kinh doanh cốt lõi

| Mã | Người sử dụng | Mục tiêu và hành trình | Điều kiện xác nhận của Owner | Ưu tiên đề xuất |
|---|---|---|---|---|
| BW-01 | Khách mới | Trang chủ → Hero → công trình tiêu biểu → dịch vụ/giới thiệu | Thấy năng lực KGX, dễ định hướng, mobile tốt | MUST |
| BW-02 | Khách tìm công trình | Lọc loại công trình + loại dịch vụ → hồ sơ → ảnh/câu chuyện → CTA | Lọc đúng, ảnh đẹp, nội dung rõ | MUST |
| BW-03 | Khách + nhân sự tư vấn + Admin | Form hoặc hotline/Zalo → lưu Lead + email → tư vấn ngoài site → Admin ghi chú/đổi trạng thái | Không mất Lead khi email lỗi; MỚI chỉ đổi khi đã trao đổi hoặc không cần theo dõi | MUST |
| BW-04 | Admin | Tạo DRAFT → nhập nội dung/ảnh → preview → publish → edit/unpublish/republish | Trường bắt buộc đầy đủ; ẩn không mất nội dung | MUST |
| BW-05 | Admin | Cập nhật Hero slideshow, bài nổi bật, giới thiệu, dịch vụ, thông tin liên hệ | Bố cục nhất quán; dữ liệu liên hệ đồng bộ | MUST |
| BW-06 | Admin/công cụ được cho phép | Import CSV hoặc bulk automation → kiểm tra → tạo DRAFT → biên tập → xuất bản | Không ghi đè/sai dữ liệu/tự xuất bản ngoài quyền | CSV MUST; bulk API cần impact review |

## 3. Đề xuất phạm vi sản phẩm

**MUST HAVE:** showroom/trang chủ công trình; Hero slideshow; danh sách/lọc và hồ sơ công trình; Giới thiệu và Dịch vụ riêng; Liên hệ có bản đồ, hotline/Zalo/form; Inbox + email + ghi chú ngắn; CMS draft/preview/publish/unpublish; media; nội dung trang chủ; Excel/CSV import.

**Cần đánh giá để xác định MUST hay SHOULD:** Khả năng nhập hàng loạt qua API/automation, vì Owner đã xác nhận nhu cầu nhưng chưa có lựa chọn kỹ thuật và bằng chứng hợp đồng hiện có.

**LATER:** Tin tức/kiến thức, khái toán chi phí. Đây là ưu tiên nghiệp vụ, không tự động có hiệu lực bỏ estimator khỏi baseline đã thiết kế.

**Điều kiện kỹ thuật nền tiếp tục giữ:** auth/MFA, kiểm soát dữ liệu, email outbox, retention/recovery, chi phí $0, thử nghiệm giới hạn cloud; không dùng việc giản lược UI để suy ra giản lược các ràng buộc an toàn.

## 4. Gap Assessment sơ bộ so với baseline hiện hành

| Quyết định | Đánh giá sơ bộ | Việc cần đối chiếu/giải quyết trước CR |
|---|---|---|
| DEC-01/02/04 | Phù hợp | Có showroom, Monograph, gallery, concept |
| DEC-03 | **Khác phạm vi rõ** | Baseline có loại công trình; chưa chứng minh có taxonomy/bộ lọc dịch vụ kết hợp |
| DEC-05–07 | Phù hợp chính | Kiểm tra trường LeadSubmit và việc không đòi thêm trường ngoài quyết định 06 |
| DEC-08/09 | Phù hợp về workflow | Chốt quy tắc xử lý hai trạng thái; nhân sự tư vấn không cần thêm quyền web |
| DEC-10 | **Khác phạm vi rõ** | SoW cũ loại ghi chú sales trong Inbox; đề xuất ghi chú tối thiểu cần CR |
| DEC-11–13 | Phù hợp chính | Kiểm tra gallery order, cover, content document và preview |
| DEC-14 | Cần kiểm tra | Đối chiếu validation publish hiện có với trường bắt buộc mới |
| DEC-15 | Phù hợp | Publish/unpublish, no hard-delete; rà soát homepage refs |
| DEC-16–18 | Cần kiểm tra | Hero đa ảnh và sort, featured order, mobile/reduced-motion |
| DEC-19/20 | Cần kiểm tra | Section dịch vụ, dữ liệu ảnh/sort và nguồn liên hệ dùng chung |
| DEC-21/22 | **Khác public route/scope** | Trang Giới thiệu, Dịch vụ, Liên hệ riêng chưa được xác nhận trong public surfaces gốc; cần CR nếu thêm route |
| DEC-23 | Không phát sinh MVP | Tin tức sang LATER |
| DEC-24 | **Thay đổi ưu tiên/scope** | Estimator có trong kỹ thuật cũ; phân biệt hoãn triển khai hay giữ nhưng tắt; Owner duyệt CR riêng |
| DEC-25 CSV | Phù hợp chính | CSV 23 cột, validate/confirm, chỉ tạo DRAFT |
| DEC-25 bulk API | **Chưa có contract được duyệt** | Xem khả năng reuse API/import đã có, security, duplicate, staging/draft và ranh giới auth; không tự thêm endpoint |
| DEC-26 | Cần Business Acceptance | Owner kiểm tra website mới bằng kịch bản thực tế, không tự coi chỉ số kỹ thuật là đủ |

## 5. Business Acceptance Criteria (đề xuất, chưa thay DoD)

| ID | Điều kiện nghiệm thu bởi Owner |
|---|---|
| BA-01 | Khách trên điện thoại hiểu KGX và thấy công trình đẹp, liên hệ dễ |
| BA-02 | Lọc công trình theo hai chiều loại công trình + dịch vụ |
| BA-03 | Xem hồ sơ gồm ảnh và câu chuyện thiết kế dễ đọc |
| BA-04 | Form chỉ bắt buộc tên/số điện thoại; gửi xong Lead xuất hiện Inbox |
| BA-05 | Email lỗi không làm mất Lead |
| BA-06 | Khách chưa nghe máy: Lead vẫn MỚI, có thể ghi chú |
| BA-07 | Khi tư vấn xong hoặc không cần theo dõi, Admin chuyển ĐÃ XỬ LÝ |
| BA-08 | Admin tạo nháp, quản lý ảnh, xem trước, xuất bản không cần code |
| BA-09 | Thiếu trường tối thiểu: không thể xuất bản, lỗi rõ ràng |
| BA-10 | Công trình ẩn không còn công khai và có thể khôi phục |
| BA-11 | Hero, featured, dịch vụ cập nhật mà bố cục không hỏng |
| BA-12 | Sửa hotline/Zalo một nơi, các điểm hiển thị thống nhất |
| BA-13 | Import kiểm tra trước, tạo nháp; bulk tự động không vượt quyền |
| BA-14 | Giới thiệu/Dịch vụ/Liên hệ có nội dung, định hướng rõ |
| BA-15 | Owner xác nhận website mới tốt hơn hiện tại qua hành trình thực tế |

## 6. Quy trình tiếp theo (chưa được khởi động)

1. Owner đã xác nhận nội dung 26 quyết định nghiệp vụ.
2. **Chỉ tiếp theo được lập Impact Assessment ở dạng đề xuất**, kiểm từng điểm với Product Brief, SDD, DDD, TDD, SoW, DoD, OpenAPI, SQL và ADR.
3. Chỉ khi Owner duyệt CR riêng mới chỉnh baseline và đồng bộ test/acceptance; không tự thêm/bỏ route, table hay API.
4. Chưa cho phép code, Implementation Plan, Technical Spike, cloud resources hoặc deployment; **Production NO-GO**.

**Tài liệu đối chiếu đầy đủ câu hỏi/phương án/lựa chọn:** `Business Need.md`.

# ADR — Auth, providers và tầng SLO cho TDD

Ngày 15/11/2026. **APPROVED TD-02/03/04/05**, baseline **TDD v2.0 FINAL**, theo xác nhận và thông số chủ dự án cung cấp trong hội thoại. Production **NO-GO**. Quyết định này không xác nhận implementation hoặc test đã hoàn tất.

- TD-02: Cloudflare Access + IdP có MFA cho một Admin; Worker xác minh JWT, allowlist và session app server-side; giữ CSRF/Origin. Không quản lý password cục bộ. IdP/subject/AUD cụ thể là cấu hình cần xác minh trước release, không ghi secret vào tài liệu.
- TD-03: R2 private / Images binding / Resend; áp dụng failure matrix, bounded retries, unknown-outcome reconciliation và compensation tại [đề xuất chi tiết](../../reports/KGX-TDD-DECISION-PROPOSALS.md). Email retry dừng trước cửa sổ idempotency 24h, đề xuất margin 1h; không đổi provider/key khi chưa rõ kết quả.
- TD-04: BM-01 read 500ms và BM-05 lead 1s là acceptance sản phẩm; indexed GET 200ms/write 350ms là technical release gates riêng vẫn giữ. Không diễn giải benchmark slice thành product PASS, không nới ngưỡng để hợp thức kết quả.

## Logout và local-test

Login là POST chủ động có pre-auth CSRF sau khi Access xác thực, không tự bootstrap app session từ mọi GET. Logout POST thu hồi app session, clear cookie, rồi client thực hiện top-level navigation tới logout Access cùng hostname quản trị. Không dùng background fetch thay cho browser navigation, không cho return URL tùy ý. Logout Access không được mô tả là logout IdP toàn cục. Trang logged-out không tự gọi POST login; người dùng phải chủ động đăng nhập lại. Revoke/disable app identity kiểm phía server; JWT TTL và IdP recovery phải được kiểm trên staging.

Local unit/adapter tests inject identity verifier stub chỉ qua test harness; không dùng header tự khai báo làm danh tính trong deployed Worker và không có production env flag để bypass. Test keys/issuer/audience riêng; test cả missing/forged/expired/wrong-audience token. Local stub không chứng minh Access/MFA/logout thật hoạt động; cần staging hostname bảo vệ bằng Access và IdP test trước release.

## Contract và phê duyệt FINAL

Design contract v2 bỏ password login, map external issuer + subject duy nhất sang Admin. App session vẫn server-side. Schema v2 là baseline cho implementation mới, không phải migration production được chạy; database hiện có cần migration có version/backfill và kế hoạch rollback tương thích trước áp dụng.

TD-05 đã được cung cấp và duyệt: 50.000–70.000 Worker requests/ngày, peak<300/phút; D1 reads3M/writes50k/ngày; 50–70 leads/ngày; R2<7GB media/tháng; ngân sách$0/tháng; cảnh báo70%; lead12tháng, ẩn ngay/hard-delete<=7ngày khi yêu cầu; job/audit/UNKNOWN>=30ngày; backup rolling14ngày thay30ngày. OwnerProjectOwner. [Decision register](../../reports/KGX-TDD-DECISION-PROPOSALS.md) ghi caveat quota, storage, email headroom và deletion timing; các caveat này là release gates, không phải cam kết$0 đã kiểm chứng.

Upload giới hạn20.000.000bytes (20MB decimal),40MP, JPEG/PNG/WebP tĩnh, thay20MiB cũ. Canonical contracts v2 đồng bộ giới hạn này. TDD FINAL là baseline thiết kế được phê duyệt; implementation, quota/capacity, restore và performance tiếp tục chặn Production GO.

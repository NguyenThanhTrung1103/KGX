# KGX isolated sandbox lab

Kiến trúc/threat model: [SANDBOX_ARCHITECTURE.md](../docs/SANDBOX_ARCHITECTURE.md). TDD F–G là baseline đầy đủ; lab hiện tại là executable vertical slice, không phải toàn bộ ứng dụng.

## Chạy lại trên Windows

```powershell
cd D:\VibeCode\KGX\sandbox-lab
npm.cmd ci --ignore-scripts --no-fund --no-audit
# Tùy chọn, chuẩn bị Go portable trong .tools; có checksum từ go.dev:
.\prepare-go.ps1
node --no-warnings run.mjs --seconds=2
# Đo riêng một ứng viên (không nhận external target URL):
node --no-warnings run.mjs --seconds=2 --only=B-workers-local
# Bộ48 scenarios và report phản biện chéo:
node --no-warnings run.mjs --adversarial --seconds=3
node adversarial-report.mjs
# Kiểm tra build/crypto/D1 local và tạo đề xuất theo target Workers+D1:
node --no-warnings cloudflare-fit.mjs
node cloudflare-retest-report.mjs
```

Mỗi lượt tạo DB mới dưới `.state/<runId>` và raw JSON/report dưới `results/<runId>`. `results/latest.json` chỉ tới report gần nhất; lượt --only không có nghĩa mọi stack đã được đo. Parent runner kill các process con do chính nó tạo sau khi đo; không dừng server của người dùng.

Dependencies được pin bằng package.json/package-lock.json. Bun Windows executable nằm trong optional npm package; các nền tảng khác cần điều chỉnh runtime path, không giả định script đã portable Linux. Go dùng module checksums/go.sum. Có thể dùng Go đã cài nhưng runner mặc định chỉ chạy binary được build trong go-lab.

## Giới hạn để đọc report đúng

- 200 bài tổng hợp, 180 public/20 draft; fixture không phải content production đầy đủ và không vượt toàn bộ publication eligibility checks.
- Public reads và Lead+job dùng DB thật theo SQL schema chung. Các route lab được bảo vệ bằng capability ngẫu nhiên, không thay thế login/session/CSRF production.
- CSV executable fixture chỉ có ba cột, test 500 per-row transactions và duplicate rejection; chưa phải parser CSV v1 đầy đủ 23 cột trong docs/contracts.
- WebP Node/Bun dùng Sharp thật nhưng ảnh synthetic màu phẳng; chưa test chất lượng ảnh công trình/GPS/alpha sau decode trên fixture đầy đủ. Go libvips và Workers Images chưa có thì NOT_TESTED, không giả mô phỏng tốc độ resize bằng sleep.
- Job claim/fencing và transaction failure injection chạy thật; không gửi email thật, chưa test provider outage/retry đủ 24h.
- Snapshot SQLite local có kiểm integrity/count; chưa phải restore DB+Media trên production. D1 remote không được benchmark bằng local emulator rồi suy ra chi phí/latency Cloudflare.
- Performance: closed-loop10 clients, ba repeats ngắn. Đây là smoke/preliminary benchmark, không thay BM-01 20 users/10 phút hoặc chấm production35/25/20/20.
- Original prototypes chỉ đọc/quét pattern, không dùng credentials, không sửa code, không gọi endpoint đang public. Pattern flags là REVIEW_REQUIRED, không phải lỗ hổng đã chứng minh.
- Advisory audit phải đọc theo file audit và lockfile cùng run. Không kết luận không có risk từ việc test pass hoặc audit0.

## R0 và R1

R0 prepare query mỗi lần; R1 reuse prepared read statements ở Node/Bun/Go. Cùng parameterization, indices, public filter và transaction invariants. Không cache nội dung public, không bỏ auth. R1 không đo riêng ở local D1 vì cached client wrapper không chứng minh server prepared-plan reuse.

Mỗi run ghi raw samples, runtime, seed/schema/lock hashes. Các lượt tune dependency/runtime setup phải được giữ nguyên, không xóa trial thất bại để chỉ trình bày kết quả đẹp.

## Adversarial suite và evidence interviews

[Catalogue48 cases](../docs/SANDBOX_SCENARIOS.md) dùng12 dimensions. `scenarios.json` là catalogue machine-readable, `adversarial.mjs` thực hiện30 probes có thể chạy trên lát cắt. Một số probe chuyển NOT_IMPLEMENTED/NOT_TESTED/ENVIRONMENT_BLOCKED khi adapter/feature/fixture chưa đủ; không coi48×4 ô kết quả là192 tests đều đã thực thi.

`--adversarial` chạy R1 cho Node/Bun/Go và R0 cho local D1, trên DB mới; return code1 khi có invariant FAIL. Không tự sửa implementation hay thay oracle theo ưu điểm từng stack. Fixture DB control chỉ nằm trong runner, không public raw SQL endpoint. Không chạy build/vet/audit cùng thời gian benchmark.

`adversarial-report.mjs` tạo report tổng hợp ở `docs/SANDBOX_ADVERSARIAL_REPORT.md`, raw `scenario-summary.json` và `cross-interviews.json`.12 directed challenges dùng response được sinh từ evidence thật, không giả vờ bốn runtime tự có AI. Reviewer agents độc lập của phiên này đã phản biện source và oracle; dữ liệu cuối vẫn do suite thực thi kiểm chứng.

Oracle1.1 sửa hai false positives của trial1.0: HEAD/OPTIONS bị403 không mutation là rejection hợp lệ; canonical vector áp dụng trim và đặt Unicode separator giữa chuỗi. Raw trial1.0 được giữ nguyên. Implementation không được sửa để che lỗi trong lượt adversarial.

Lượt ak-test kế tiếp đã sửa implementation ở core/transport/Go/Worker rồi chạy lại cùng executable oracle1.2. Xem `docs/cloudflare-stack-recommendation.md` và report timestamp trong `docs/reports/`; baseline lỗi trước sửa vẫn giữ nguyên. Report generator xác minh hashes của oracle trước/sau và source freshness trước khi đóng băng snapshot. Khuyến nghị target Workers/D1 không đồng nghĩa mọi production gate đã được kiểm chứng.

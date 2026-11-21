# JWKS ROTATION & REFRESH HARDENING TEST RESULTS (`BS-01`)

Thực thi trong `packages/web/test/security-bs01-bs07.test.ts` (TASK 1):

| Kịch bản kiểm thử | Kết quả | Bằng chứng |
| --- | :---: | --- |
| **Known valid `kid` (`k1`)** | **PASS** | `fetchCount = 1`, verify thành công `owner@kgx.vn`. |
| **Unknown `kid` + Concurrent requests (`5` đồng thời)** | **PASS** | Single-flight `inflightRefresh` gộp 5 request thành **1** `fetchJwks` (`fetchCount: 1 → 2`). |
| **Replay cùng unknown `kid` trong 60s** | **PASS** | `unknownKids` negative cache chặn ngay, `fetchCount` giữ nguyên `2` (không đốt refresh slot). |
| **JWKS Key Rotation (`k1` → `k2`)** | **PASS** | Sau khi hết 60s hoặc còn slot, `k2` verify thành công (`fetchCount = 3`). |
| **JWKS `500` / Failure với stale cached key** | **PASS** | `k1` vẫn verify thành công trong TTL khi endpoint JWKS trả `500`. |
| **Refresh Budget Exhaustion (`JWKS_MAX_REFRESH_PER_MIN = 2`)** | **PASS** | Request unknown `kid` thứ 3 trong cùng phút bị chặn ở trần `2/min` (`fetchCount` giữ nguyên `4`). |
| **Multi-isolate simulation (`isolate2`)** | **PASS** | Isolate độc lập tự fetch JWKS riêng và verify `jwt2` thành công, không phụ thuộc global cross-isolate state. |

---
trigger: always_on
description: "Bắt buộc mọi prompt và quá trình thực thi phải đi qua bộ tracking: Global Constitution v3.1, Model Routing v1.1, Spec Kit, Repository Harness và g8s Gatekeeper"
---

# Mandatory Governance & Tracking Gate (Harness + g8s + Model Routing)

Mọi prompt và mọi tác vụ thực thi trong dự án **KGX** **BẮT BUỘC** tuân thủ bộ ba trụ cột kiểm soát sau:

1. **Global Constitution v3.1 & Model Routing v1.1 (SSOT):**
   - Đọc và tuân thủ `D:\VibeCode\Clone\spec-kit-main\AGENTS-v3.1-global.md` và `D:\VibeCode\Clone\spec-kit-main\AGENTS-ANTIGRAVITY_MODEL_ROUTING_FINAL_v1.1.md`.
   - Tuân thủ phân vai Coding Worker (Gemini Flash 3.8) và Independent Reviewer/Verifier (Claude Opus 5.5 Thinking) theo giao thức `MODEL_SWITCH_REQUIRED` khi bàn giao review.
2. **Spec Kit (`.specify/memory/constitution.md`):**
   - Mọi thay đổi phải bám sát Spec và Hiến pháp dự án, không scope drift.
3. **Repository Harness (`harness.db` & `scripts/bin/`):**
   - Phân luồng rủi ro (`tiny`/`normal`/`high-risk`), ghi nhận bằng chứng kiểm thử và cập nhật `docs/ai-memory/Journal.md` / `docs/ai-memory/handoff.md` khi có quyết định kiến trúc.
4. **g8s Gatekeeper (`g8s`):**
   - Kiểm tra an toàn thực thi (`g8s doctor`), quét anti-patterns (`g8s doctor --anti-pattern-catalog`) và kiểm tra bẫy TDD (`g8s doctor --tdd-trap-check`) trước khi kết luận hoàn thành.
5. **Design System Hard Gate:**
   - Mọi thay đổi trong `kgx-app/` phải chạy `cd kgx-app && npm run verify` và PASS 100%.

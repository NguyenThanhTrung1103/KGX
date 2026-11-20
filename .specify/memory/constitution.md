# Project Constitution — KGX Architecture Studio (`.specify/memory/constitution.md`)

**Governing Global Constitution:** `D:\VibeCode\Clone\spec-kit-main\AGENTS-v3.1-global.md` (v3.1 Global)  
**Model Routing Policy:** `D:\VibeCode\Clone\spec-kit-main\AGENTS-ANTIGRAVITY_MODEL_ROUTING_FINAL_v1.1.md` (FINAL v1.1)  
**Design System SSoT:** [DESIGN.md](../../DESIGN.md) & [tokens.json](../../design-system/tokens.json)

---

## Core Engineering Principles

1. **Specification-Driven Development (SDD):** All non-trivial features and architectural changes trace to approved specifications and acceptance criteria before implementation.
2. **Test-Driven Development (TDD) & Hard Gates:** Changes in `kgx-app/` must pass `cd kgx-app && npm run verify` (token build + 11 functional/security E2E tests + 6 Design System Hard Gate tests) without skipping or weakening assertions.
3. **Separation of Concerns (SoC):**
   - Design Tokens live in `design-system/tokens.json` and compile to `design-system/tokens.css` + `kgx-app/shared/design-tokens.css`.
   - Public Monograph UI (`kgx-app/public/`), Studio Atelier Admin (`kgx-app/admin/`), and Express/Node API (`kgx-app/server/`) remain cleanly separated.
4. **Zero-Trust Execution & Anti-Pattern Gate (`g8s` + `harness`):**
   - Every task runs through Repository Harness (`harness.db`) and `g8s` verification (`g8s doctor`, `--anti-pattern-catalog`, `--tdd-trap-check`).
5. **Dual-Model Handoff Discipline:**
   - Coding Worker: Gemini Flash 3.8.
   - Independent Review / Verification: Claude Opus 5.5 (Thinking) via manual handoff (`MODEL_SWITCH_REQUIRED`) when switching turns.

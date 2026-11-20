# AGENTS.md — Cross-Agent Engineering, Governance & Design System Rules

## 0. Dual-Layer Governance & Model Routing (Project Extension Layer)

Every AI agent (Google Antigravity, OpenAI Codex, Claude Code, Agy CLI, Cursor, OpenCode) working in this repository **MUST** obey:
1. **Upstream Global Constitution (v3.1 Global):** `D:\VibeCode\Clone\spec-kit-main\AGENTS-v3.1-global.md` (authoritative higher-level governance; read directly when accessible — this file maps it to KGX and NEVER replaces, abridges-as-substitute, or overrides it)
2. **Antigravity Model Routing (FINAL v1.1 — Additive Execution Policy Only):** `D:\VibeCode\Clone\spec-kit-main\AGENTS-ANTIGRAVITY_MODEL_ROUTING_FINAL_v1.1.md`
   - Preferred Coding Worker: Gemini 3.8 Flash | Preferred Independent Reviewer / Formal Verifier: Claude Opus 5.5 (Thinking) via manual handoff (`MODEL_SWITCH_REQUIRED` / `MANUAL_HANDOFF_REQUIRED`; see §4.C).
3. **Tri-Pillar Gatekeepers & 5-Doc Baseline:**
   - **Spec Kit:** `.specify/memory/constitution.md` | **5 Core Docs:** `docs/SDD.md`, `docs/DDD.md`, `docs/TDD.md`, `docs/SCOPE_OF_WORK.md`, `docs/DEFINITION_OF_DONE.md`
   - **Repository Harness:** `scripts/bin/harness.exe` & `harness.db` (see §4.B read-only / auto-bootstrap safety) | **Normative Verifier:** `node scripts/verify-normative-sources.mjs`
   - **g8s Gatekeeper:** `g8s doctor`, `g8s doctor --anti-pattern-catalog`, `g8s doctor --tdd-trap-check`
   - **UI SSOT:** `DESIGN.md` + `design-system/tokens.json` (`DESIGN_SYSTEM.md` is `HISTORICAL / NON-NORMATIVE` reference only) | **AI Memory:** `docs/ai-memory/Journal.md` & `docs/ai-memory/handoff.md`

---

This repository (`kgx-architecture-studio` / `kgx-app`) enforces a strict Single Source of Truth for UI and Design Systems: [DESIGN.md](./DESIGN.md) + [design-system/tokens.json](./design-system/tokens.json). Every AI coding agent **MUST** read [DESIGN.md](./DESIGN.md) before modifying any frontend, admin, HTML, CSS, JS, or TS file ([DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) is **HISTORICAL / NON-NORMATIVE** reference only, never a competing SSOT).

## Mandatory Design System Compliance

1. **Follow `DESIGN.md` + `design-system/tokens.json` as UI SSOT:** All color tokens, typography scales, layout dimensions, component specs, and anti-patterns are governed exclusively by `DESIGN.md` and `design-system/tokens.json` (built into `kgx-app/shared/design-tokens.css` and into any production UI package defined by an approved Implementation Plan). Any legacy mockup notes in `DESIGN_SYSTEM.md` (`/dich-vu/:slug`, `Khái toán`, `font-mono`/`JetBrains Mono`/`font-serif`, numbered menus, internal passwords, 4-role RBAC, or differing tokens) are **NOT valid MVP requirements**.
2. **Single Vietnamese-Ready Font (`Be Vietnam Pro`):**
   - Use ONLY `var(--font-sans)` (`'Be Vietnam Pro', system-ui, ...`) across all Navbar links, Headings (`H1`–`H3`), Body text, Buttons, Cards, Captions, and Admin Atelier views.
   - **FORBIDDEN:** Never introduce `font-mono`, `JetBrains Mono`, `monospace`, `font-serif`, or `Cormorant Garamond`.
3. **Zero Numeric Prefixes:**
   - **FORBIDDEN:** Never add numeric prefixes (`01`, `02`, `01 /`, `01.`, `I.`, `II.`) to Navbar links, mobile drawer links, footer links, section eyebrows/headings, admin sidebar/KPI labels *(or estimator steps if activated post-MVP — `DEFERRED POST-MVP` per `OD-01=C`)*.
4. **100% Cross-Page Layout Consistency:**
   - Fixed Header height: `82px` (`--header-height`).
   - Navbar link: pure text (`Khái toán` removed in MVP per `OD-01=C`), `12.5px`, `font-weight: 500`, `uppercase`, `letter-spacing: 0.07em`, active/hover bottom border `1.5px solid var(--kgx-green)` (`#236130`).
   - Section vertical padding: `96px` desktop (`--section-padding-y`), `64px` mobile `<= 768px` (`--section-padding-y-mobile`) across all 5 public SSR routes (`/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug` — no `/dich-vu/:slug`), home sections (`.section-block`), and sub-pages (`.subpage-body`).
   - Container max-width: `1420px` (`--container-max`).
   - Sharp `0px` architectural geometry (`--radius-editorial: 0px`, `--radius-admin: 0px`).
5. **No Ad-Hoc Styling:** Do not invent colors, font sizes, border radii, or SaaS drop shadows outside `DESIGN.md`, `design-system/tokens.json`, and `kgx-app/shared/design-tokens.css`.

## Verification Before Completing Any Task

After any authorized code or UI change in `kgx-app/` or in any production UI directory defined by an approved Implementation Plan:
1. Run the corresponding test suite (`cd kgx-app && npm test` for the prototype; `npm run verify` / the production verify command defined by the approved plan) — must pass 100%.
2. Verify zero occurrences of `font-mono`, `font-serif`, `JetBrains`, `Cormorant`, or `monospace` in all UI source directories (prototype and production).

---

## 1. Relationship to Upstream Global Constitution & `TDD` Disambiguation

1. **Non-Replacement Mandate (`AGENTS-v3.1-global.md`):**
   - `D:\VibeCode\Clone\spec-kit-main\AGENTS-v3.1-global.md` is the **unchanged, higher-level Universal AI Agent Constitution (`v3.1 Global`)**.
   - This repository's `AGENTS.md` is the **Project Extension Layer** (`AGENTS-v3.1-global.md §1`). It **does NOT** copy, abridge-as-replacement, compete with, or override any clause of `AGENTS-v3.1-global.md`. Whenever `AGENTS-v3.1-global.md` is accessible on the host, agents must read it directly; if instructions conflict, apply the stricter safety rule and follow Section 2 below.
2. **Mandatory Disambiguation of `TDD` in KGX:**
   - **`docs/TDD.md` = Technical Design Document:** The normative technical design artifact (`v2.4`) governing runtime architecture, API/SQL/CSV contracts, state machines, security guardrails (`ASVS 5.0.0 L2`), and performance/recovery envelopes.
   - **TDD Methodology = Test-Driven Development (`RED -> GREEN -> REFACTOR`):** The engineering discipline from Global Constitution `§6` governing **Owner-authorized code/test implementation turns only**. Never misinterpret references to `TDD` to turn a documentation, audit, or alignment task into unauthorized `/cook` coding.

---

## 2. Dual Source-of-Truth Hierarchies & Conflict Resolution

KGX strictly separates **Instruction Authority** (who may direct agent behavior) from **Information Source of Truth** (what defines system truth):

### A. Instruction Authority — Who Commands Agent Action?
1. **Safety Constraints & Data Preservation Invariants:** Preserving uncommitted work, secret/PII protection, non-destructive rollbacks, and refusing unauthorized destructive migrations or remote installers cannot be overridden by prompt.
2. **Active Human (`ProjectOwner`) Direction:** Explicit Owner instructions within the authorized scope of the current turn.
3. **Global Constitution `v3.1` (`AGENTS-v3.1-global.md`):** Universal autonomy boundaries, verification standards, Karpathy micro-engineering discipline, and safety gates.
4. **Project `AGENTS.md` & Project Constitution (`.specify/memory/constitution.md`):** KGX-specific scope locks, Design System Hard Gates, and Tri-Pillar gatekeepers.
5. **Model Routing (`FINAL v1.1`) / AgentKit / Tooling Conventions:** Strictly **additive execution policy** — Model Routing and skill defaults **NEVER** override the Global Constitution, Owner decisions, or approved business scope, and **NEVER** grant authorization to Plan, Code, Migrate, or Deploy.

### B. Information Source of Truth — What Defines System Truth?
1. **Approved Owner Decisions & 26 Business Decisions:** Formally recorded in normative baseline documents and signed-off ADRs (`docs/decisions/*.md`).
2. **Five Core Baseline Documents & Approved ADRs (Scoped by Domain Responsibility):**
   - [docs/SDD.md](./docs/SDD.md) (`v1.4`), [docs/DDD.md](./docs/DDD.md) (`v1.2`), [docs/TDD.md](./docs/TDD.md) (`v2.4`), [docs/SCOPE_OF_WORK.md](./docs/SCOPE_OF_WORK.md) (`v1.0.4`), [docs/DEFINITION_OF_DONE.md](./docs/DEFINITION_OF_DONE.md) (`v1.0.4`), and `docs/decisions/*.md`.
   - **Non-Mechanical Rule:** Do NOT apply a rigid linear rank that lets a high-level overview paragraph overwrite a specialized approved contract or domain rule.
3. **Current Canonical Contracts (`v2.1.0` / `v2`):** [docs/contracts/openapi.json](./docs/contracts/openapi.json) (`39` operations, `51` schemas), [docs/contracts/schema.sqlite.sql](./docs/contracts/schema.sqlite.sql) (`22` canonical tables), [docs/contracts/projects-import-v1.csv](./docs/contracts/projects-import-v1.csv) (`template_version=2`, `24` columns), and approved migrations under `docs/contracts/migrations/`.
4. **UI & Design System SSOT:** [DESIGN.md](./DESIGN.md) and [design-system/tokens.json](./design-system/tokens.json) ([DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) is **HISTORICAL / NON-NORMATIVE DESIGN REFERENCE** only, not a competing SSOT).
5. **Supporting Evidence & Continuity (Non-Normative for New Scope):** Owner-approved work packages (`docs/plans/*` — note unapproved drafts are non-binding), sandbox/test outputs, descriptive architecture (`docs/KGX-ARCHITECTURE.md`, Atlas v3), and AI Memory (`docs/ai-memory/Journal.md`, `docs/ai-memory/handoff.md`).

### Mandatory Domain-Scoped Conflict Resolution
- **Business scope & product features:** Follow Owner decisions + `SDD.md` / `DDD.md` / `SCOPE_OF_WORK.md`.
- **API, Database schema & State machines:** Follow `docs/TDD.md` and approved canonical contracts (`docs/contracts/*`).
- **UI colors, typography, spacing & components:** Follow `DESIGN.md` and `design-system/tokens.json`.
- **Acceptance criteria & release gates:** Follow `DEFINITION_OF_DONE.md`.
- **Agent workflow, permissions & action limits:** Follow Global Constitution `v3.1` + this `AGENTS.md`.
- **Same-Domain Conflict Rule:** If two normative sources within the **same** domain genuinely conflict, **STOP and report the exact discrepancy to the Owner** — never silently pick one interpretation to implement.
- **Chat History Invariant:** Chat history is NEVER a substitute for the formally recorded baseline.

---

## 3. Locked Business MVP Scope & Open Gates (Anti-Drift Anchor)

Every agent planning, reviewing, or (when explicitly authorized) implementing KGX **MUST** preserve these locked boundaries:

- **`OD-01 = C` (Cost Estimator `DEFERRED POST-MVP`):** Estimator is completely deferred from MVP (`7` Estimator APIs removed from `openapi.json v2.1.0`; removed from MVP Navbar, CTA, and Admin Sidebar; only `estimator_settings` and `lead_estimates` remain in `schema.sqlite.sql v2.1.0` as dormant reserve tables). Never implement or require Estimator UI/API/tests in MVP.
- **`OD-02 = B` (CSV v2 + Automated Bulk Import API):** Admin Excel/CSV (`24` columns, `template_version=2`) + Bulk JSON API (`POST /api/v1/admin/imports/bulk`) via Cloudflare Access Service Token (`8` import operations only; `uploadImport` restricted to Human Admin UI; `Idempotency-Key` scoped to verified `service_token_id`; creates `DRAFT` only, zero overwrite/auto-publish).
- **`OD-03 = B` (Structured `interestedService`):** Optional `ServiceCode` field on Lead submission alongside `1` short internal `adminNote` (`<= 500` chars, PII-scrubbed on Lead deletion, excluded from email/log/audit).
- **`CR-BW-01..07` (`APPROVED DESIGN BASELINE`):** Synchronized across the 5 core docs and `v2.1.0` contracts, including `5` public SSR routes (`/`, `/gioi-thieu`, `/dich-vu`, `/lien-he`, `/du-an/:slug` — `/dich-vu/:slug` remains forbidden), `DR-P02` (`body` optional, `>= 1 ServiceCode`, `>= 1 GALLERY` image), Hero `slides`, and Contact `zaloUrl` + `mapUrl`.
- **`CR-RG-02` & `CR-RG-03` (`PROPOSED` Readiness Migrations):** Triggers reside in `sandbox-lab/readiness/migrations/M-next-readiness-001.sql` (`VERIFIED ON COPY` in local SQLite only). **`ISSUE-02` and `ISSUE-03` remain `OPEN` at application/runtime.**
- **Lead Deletion Path 1 vs. Path 2:** **Path 1** (Ed25519-signed internal CLI via R2 `ops-inbox` + Cron `T2`, `ADR 2026-11-16`, zero HTTP `DELETE` lead route) is the active baseline. **Path 2** (`CR-2026-11-16-01`) is a separate operational CR and is **`NOT APPROVED`**.
- **Mandatory Open Gates & Release Verdict:**
  - **`HIGH-3`** (provenance audit + negative tests on all writers of `background_jobs.last_error`) remains a mandatory **Application Gate**.
  - **`DEL-03`** (independent 7-point review + Owner sign-off before promoting `M-next-readiness-001..003` to `docs/contracts/migrations/`) and **`DEL-00`** (`C-01..C-09` `$0/month` runtime spike) remain open gates.
  - **`Production = NO-GO`** (`readinessProfile.productionEnabled === false`). No unapproved Implementation Plan, `/cook`, cloud migration, or deployment.

---

## 4. Governance Operationalization: Constitution, Auto-Bootstrap & Model Routing

### A. Global Constitution Operational Discipline
Agents apply the full micro-engineering and safety laws of `AGENTS-v3.1-global.md`:
- **Three Risk Lanes:** Classify every task into `Tiny`, `Normal`, or `High-Risk` before acting (`AGENTS-v3.1-global.md §4`).
- **Clean Architecture Boundary (`SoC` & `DDD`):** `Domain Core <-- Application Services <-- Infrastructure <-- Interface Adapters <-- UI / Surfaces` (`§5`).
- **Karpathy Micro-Engineering (`§7`):** Think Before Coding, Simplicity First (YAGNI/KISS), Surgical Changes (minimum diff, zero drive-by edits), Reproduction-First & Orphan Hygiene, Root Cause Before Fix, Verification Before Completion, and Tri-State Evidence-Based Reporting (*Implemented* / *Verified* / *Unverified or Skipped*).
- **Worktree Preservation & Surgical Rollback (`§8`):** Never run destructive commands (`git reset --hard`, `git clean -fd`), never overwrite user edits outside task scope, never reset `harness.db`, and halt after two stuck iterations on a failing command.
- **Decision Autonomy Matrix (`§10`):** Level 1 (Autonomous localized fixes/checks) · Level 2 (Propose & Justify within approved module boundaries) · Level 3 (**Hard Stop — Owner Approval Required** for scope expansion, contract/schema/migration changes, auth/security changes, external/paid dependencies, or overwriting user work).

### B. Repository Harness & Auto-Bootstrap Safety Guardrail
- Global Constitution `§4` specifies an automatic Repository Harness startup check that can download/execute a remote installer (`install-harness.ps1` / `install-harness.sh`) and initialize `harness.db` when missing.
- **Strict Authorization Guardrail in KGX:**
  1. Never execute remote network installers, modify system binaries, or initialize/mutate `harness.db` during **read-only, audit, or documentation-only tasks**, or whenever the Owner's active turn restricts file/system changes (Instruction Authority `#1` & `#2` govern).
  2. Perform **read-only detection** (`scripts/bin/harness.exe`, `harness.db`, `docs/HARNESS.md`). If full auto-bootstrap would require actions outside the current authorization, **DO NOT execute them** — record **`BLOCKED_BY_CURRENT_AUTHORIZATION`** and report clearly to the Owner.
  3. Do NOT silently edit `AGENTS-v3.1-global.md` to remove its bootstrap clause; any change to the global auto-install policy requires a separate explicit Owner decision.

### C. Antigravity Model Routing (`FINAL v1.1`) Execution Protocol
 Governed by `D:\VibeCode\Clone\spec-kit-main\AGENTS-ANTIGRAVITY_MODEL_ROUTING_FINAL_v1.1.md`:
1. **Single Orchestrator, Sequential Phases:**
   - Preferred Implementation Worker: **`Gemini 3.8 Flash`** (authorized minimum diff, developer Test-Driven Development checks).
   - Preferred Independent Reviewer & Formal Verifier: **`Claude Opus 5.5 (Thinking)`** (read-only diff/architecture/security audit + non-destructive formal verification).
   - Exactly **one** Antigravity agent orchestrates; Worker and Reviewer are **phases across separate turns**, NOT concurrent background agents. Do NOT require or invoke external `claude`, `codex`, or `grok` CLIs.
   - Model Routing **never** grants permission to write application code, run migrations, or deploy.
2. **No Unverified Auto-Switch Claims (`MANUAL_HANDOFF_REQUIRED`):**
   - Automatic per-phase model switching from a Markdown rule is **NOT VERIFIED** (changing the model selector applies only on a subsequent turn).
   - Unless an official, locally verified switching mechanism is proven with logs, **STOP before the reviewer phase**, request a manual handoff to `Claude Opus 5.5 (Thinking)` for the next turn, record actual model identity from UI/provider evidence, and label a review **`INDEPENDENT`** **only** when Opus actually performs the review on a distinct turn.
3. **Strict Quota-Only Fallback Gate:**
   - Fallback to `Gemini 3.8 Flash` for review/verification is permitted **ONLY** when UI/provider evidence explicitly confirms Opus quota/rate exhaustion -> record timestamp/message and mark **`FALLBACK_QUOTA_CONFIRMED`** and **`REVIEW_NOT_INDEPENDENT`** (for `High-Risk` gates, defer final sign-off / require explicit human approval).
   - **Never** treat timeouts, network errors, unavailable models, plan restrictions, or permission errors as quota exhaustion -> mark **`BLOCKED_OPUS_UNAVAILABLE_NON_QUOTA`** and halt for Owner guidance.

---

## 5. Task Completion & Verification Gate (Project DoD)

An authorized task in KGX is complete if and only if:
1. **SSOT & Scope Alignment:** Changes strictly match authorized scope, Owner decisions (`OD-01..03`, `CR-BW-01..07`), the 5 core baseline docs, `DESIGN.md`, and canonical contracts (`v2.1.0`).
2. **Mechanical Verification Executed (Truthful Exit Codes):**
   - Documentation / baseline / citation edits: `node scripts/verify-normative-sources.mjs` passes (`exit 0`) without modifying the verifier to force a pass.
   - Authorized UI / `kgx-app/` edits: corresponding UI & Design System Hard Gate suite passes `100%` (`0` forbidden fonts or numeric prefixes).
   - Authorized application / test edits: Test-Driven Development suite + `g8s doctor` (`--anti-pattern-catalog`, `--tdd-trap-check`) + Harness trace pass without relaxed assertions.
3. **AI Memory & Evidence Report:** Update `docs/ai-memory/Journal.md` / `docs/ai-memory/handoff.md` when stage/governance decisions change, and report exact changed files, semantic diffs, commands + exit codes (`PASS` / `FAIL` / `BLOCKED` / `NOT_TESTED`), and remaining open gates/risks.
4. **Plan & Cook Readiness Discipline (Observable "Done-Means"):** Every Implementation Plan work package and `/cook` slice must define observable *"Done-means"* criteria upfront, enforce `DESIGN.md §7` (plain Vietnamese UX copy in `/admin`, zero exposed engine jargon/raw JSON/emojis, focused 1-CTA confirmation modals), and pass offline `workerd` security negative checks (`docs/DOCKER-WORKERD-SECURITY-TEST-LOGIC.md`) before Cloudflare Staging.

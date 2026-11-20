# WP-02A — DEL-03 Independent 7-Point Migration Review + RT-01 Evaluation

- Date: 2026-11-20 · Scope: READ-ONLY review (no migration promoted, no schema/contract edited) · Plan: `KGX-PLAN-v2.1.0-FINAL` §WP-02A, TDD v2.4 §E.11 checklist, §E.12, §M
- Reviewer: **Claude Opus 5.5**. Migrations were authored in earlier sessions (not in this conversation); the authoring model is not recorded in the repo → independence from the author is **likely but provenance-unverified**. This review does **not** sign off DEL-03 — Owner decision at WP-02B.
- Evidence harness: `scripts/wp02a/migrations-rt01a.test.mjs` (Node `node:sqlite`, in-memory, `foreign_keys=ON`) → **12/12 PASS** — `VERIFIED ON COPY (SQLite)`, **not D1 runtime**.

## Files reviewed (SHA-256)
| File | SHA-256 |
| :--- | :--- |
| `sandbox-lab/readiness/migrations/M-next-readiness-001.sql` | `92869b7cc2ef2162b8b82236885d18e20330708ae58adf2472924554c0732eca` |
| `sandbox-lab/readiness/migrations/M-next-readiness-002-approved-profile.sql` | `651899ebde99e05db728571c7a4c8425b21c9b48edf66e5da85ccfce70a55d58` |
| `sandbox-lab/readiness/migrations/M-next-readiness-003-full-readiness.sql` | `3ce758e30513cf2abfb8054322c10a57964de9e41301a780da942f47320c0d03` |
| `docs/contracts/schema.sqlite.sql` (canonical v2.1.0) | `261e0ef0e67cdd017564acb5d34cd8a507c2541855e3134e1ce1b373d77da08f` |
| `docs/contracts/migrations/M-2.0.0-to-2.1.0-business-mvp.sql` | `c1b3c524c331ca0f5dcaf47b20298a1439470d59bdbc20d020fe7ce2bc733459` |

## 7-point checklist (TDD §E.11)
| # | Point | Result | Evidence |
| :---: | :--- | :---: | :--- |
| 1 | No duplicate/conflict with canonical v2.1.0 & M-2.0.0→2.1.0 | **PASS** | 0 name collisions; additive only (17 + 7 new tables); adds triggers/index on canonical tables `project_media`, `homepage_media_refs`, `background_jobs`. Fresh install = 46 tables. |
| 2 | FK/CHECK/enum match TDD (`job_type`, `task_kind` 5 values RT-04, new `last_error` codes) | **PASS with findings** | `task_kind` exactly 5 (tested); `job_type` untouched. Findings **H-2**, **M-1**. |
| 3 | Indexes match predicates & rows_written cost | **PARTIAL** | Due/state indexes match their worker predicates. Extra write amplification (index `readiness_jobs_reclaim`, GC reset triggers on every media-ref write) **not measured on D1** → **M-3**. |
| 4 | D1 compatibility (FK on, no PRAGMA, atomic apply) | **PASS (SQLite copy)** | No PRAGMA; each migration applies atomically with `foreign_keys=ON`; 0 `foreign_key_check` rows. D1 runtime NOT_TESTED. |
| 5 | Safe re-run, fresh + populated upgrade, backup/rollback, no destructive cleanup | **FAIL (populated) / PASS (fresh)** | Fresh OK. M-002 fails closed on oversized legacy ledger (tested). **H-1** populated-DB block; **M-2** not re-runnable; no down-migration → rollback = pre-apply snapshot only. |
| 6 | Append-only/immutable triggers, ledger ≤ 1 KiB no PII, P01–P12, RT-01 comparison | **PASS** | Ledger 4-key allowlist + ≤ 1024 B (M-002); deletion phase no-regression; ledger/recovery checkpoint immutability; RT-01 below. |
| 7 | Review record with SHA-256 per file | **DONE** | This document. |

## Findings
**CRITICAL:** none.

**HIGH**
- **H-1 Populated-DB upgrade blocked by lifecycle triggers.** M-001 activates `project_media_active_*`, `homepage_media_active_*` immediately. Any existing `media_assets` row without an `asset_generations` row makes **every insert *and* update** (even `sort_order`) of its references fail `MEDIA_REFERENCE_INVALID` (proved by test). `cutover_gates` (M-003) does not gate these triggers. Needs either an atomic backfill of `asset_generations` for all existing media in the same apply, or an Owner decision that production starts on a **fresh D1** (then H-1 is not triggered).
- **H-2 Unapproved safe codes hard-coded in triggers.** `EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW`, `PROVIDER_REJECTED_400/401/403/404/422` (and app-level `NOTIFICATION_NOT_STARTED`, `LEAD_DELETED_SUPPRESSED`) are not in TDD §C.3 (TDD §M:954 marks them "cần duyệt"). Promoting M-001 implicitly fixes them as contract → Owner must approve the codes together with DEL-03.

**MEDIUM**
- **M-1 Normative inconsistency G1/G3/retry predicate.** TDD §M lines 924, 931, 950 use `LIKE 'PROVIDER_REJECTED_4%'`; M-001 uses the explicit 5-code allowlist (CR-RG-02). Same domain, different rules → Owner picks one (recommend the explicit list: stricter, matches CR-RG-02) and TDD §M is aligned in the same change.
- **M-2 Not re-runnable / atomicity delegated to runner.** No `IF NOT EXISTS`/version guard (second apply fails, tested); M-002's assertion only protects if the whole file runs in one transaction/D1 batch. WP-02C runner must enforce single lock + checksum + one atomic batch per file.
- **M-3 Write amplification unmeasured.** Reset triggers add an `asset_generations` UPDATE + `gc_candidates` DELETE on each media-ref write; extra index on `background_jobs`. Must be measured against L2 50.000 rows/day in WP-02C (C-03 is already tight).

**LOW**
- L-1 Two migration ledgers (`schema_migrations` INTEGER vs `readiness_migrations` TEXT, `applied_at=0` placeholders; checksums only in M-003 table). Runner must write real time + SHA-256.
- L-2 `lead_suppressions.lead_id` only checks length 36; `event_id` unchecked (weaker than `lead_deletion_requests`).
- L-3 `ledger_export_signatures.key_version` has no FK to `key_versions`.
- L-4 `asset_generations.asset_id UNIQUE` allows one generation per asset (generation column effectively informational).

## RT-01 — `plan` / `confirmCode` / `nonce` storage for Cron T2 (TDD §E.12:507–509)
Simulated T2 apply batch on canonical `command_receipts` (`PRIMARY KEY(scope,idempotency_key)`) with `transaction_assertions`:

| Requirement | RT-01A result | Evidence |
| :--- | :---: | :--- |
| Uniqueness | **PASS** | PK on `(scope, key)` for `cli-plan`, `cli-plan-used`, `cli-nonce`. |
| Replay protection | **PASS** | Reused nonce → PK violation → whole batch aborts, D1 unchanged (tested). Expiry enforced by `created_at > now`. |
| Plan single-use | **PASS** | Second apply (new nonce) → assertion fails, first result kept (tested). |
| Confirm code / expiry / unknown plan | **PASS** | Wrong fingerprint, `now > expiresAt`, unknown planId → abort (tested). |
| Concurrency | **PASS (SQLite)** | Two applies of one plan → exactly one commits (tested); D1 single-writer semantics to confirm in WP-02C. |
| Transaction atomicity | **PASS** | FK failure mid-batch rolls back deletion, suppression, nonce and plan-used (tested). |
| Idempotency ("apply hai lần → idempotent") | **CONDITIONAL** | DB correctly rejects the second apply; the T2 handler must translate it into an idempotent "already applied" result (lookup `lead_deletion_requests` by lead) instead of an error. |
| Retention | **CONDITIONAL** | Needs a stateless T3 purge of `cli-*` rows after `expiresAt` + margin; `created_at` is overloaded as `expiresAt` for `cli-*` scopes and must be excluded from any generic receipt-retention rule. |

**Verdict: RT-01A = CONDITIONAL PASS — meets the contract without schema change**, subject to conditions **C1** idempotent-apply handling, **C2** documented `created_at = expiresAt` semantics + exclusion from generic receipt retention, **C3** T3 age purge of `cli-*` rows, **C4** `confirmCode` ≥ 128-bit random and compared via its digest. RT-01B (new migration `M-next-readiness-004`) is **not required**.

## Decisions for Owner at WP-02B
1. DEL-03: approve M-001..003 **as-is for a fresh D1 only**, or require a revised migration with atomic `asset_generations` backfill (H-1) before promotion.
2. Approve (or reject) the new safe codes into TDD §C.3 (H-2).
3. Choose the normative rule for G1/G3/retry predicate: explicit 5-code list vs `LIKE` (M-1), and align TDD §M.
4. Adopt RT-01A with conditions C1–C4.
5. Rollback strategy for WP-02C: mandatory pre-apply snapshot (D1 export/Time Travel) + runner guarantees in M-2.

## Not done (out of scope / blocked)
- No promotion to `docs/contracts/migrations/`, no `manifest.sha256`, no D1 apply (WP-02B/WP-02C).
- D1 runtime behaviour, write amplification and populated-upgrade backfill: NOT_TESTED.

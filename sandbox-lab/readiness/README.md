# Readiness persistence — local Wave 1

Additive migration `migrations/M-next-readiness-001.sql` targets canonical schema v2. It creates15 requested maintenance tables plus backup-set/pin support tables, constraints, triggers and reclaim index. Apply once to an isolated local database after canonical schema. The test runner applies actual SQL to SQLite and Miniflare D1; it never modifies the canonical artifact or applies it remotely.

`M-next-readiness-002-approved-profile.sql` adds approved ledger1KiB/opaque-ID bounds without modifying M001. Apply each migration atomically, validate existing rows and record checksums before real cutover. Enabled entrypoints require both versions; a failed or missing migration blocks writes. No migration was run remotely.

`service.mjs` contains actual persistence commands using prepared SQL, fixed atomic batches and injected Clock. External calls use injected adapters. `guards.mjs` contains local unit-testable signature/context/stream/source guards. `local-worker.mjs` is only a Miniflare test entrypoint, is not referenced by Wrangler, and rejects non-loopback hosts. It must never be wired into production. Context booleans and test JWKS inputs are trusted unit harness inputs, not an HTTP authentication protocol. Production composition must derive them from verified JWT/session/CSRF; no local fixture/header is a bypass.

`profile.mjs` is now `APPROVED_DESIGN_PROFILE`, `productionEnabled:false`; Owner approved P01–P12 in the subsequent conversation. This is design approval, not provider/capacity proof. Tests use tiny numeric quota fixtures to verify arithmetic/rollback, not production headroom.

Real `worker.mjs` / `server.mjs` entrypoints now select readiness composition with `READINESS_ENABLED='true'`, default off. Migration and fresh account quota windows are required before writes. No ledger-attestation or provider-send HTTP endpoint is exposed. Scheduler remains fail-closed without verified ports/orchestration. `access-verifier.mjs` implements bounded JWKS validation; real Access integration remains a release gate.

Run from repository root:

```powershell
node --no-warnings sandbox-lab/wave1-deterministic-test.mjs
```

Receipts are new files under reports/raw/wave1-<timestamp>. Do not overwrite historical results. `scenario-review-test.mjs` remains unchanged. Entrypoint tests are in `readiness-entrypoint-test.mjs`; cache/policy tests are in `readiness-policy-test.mjs`.

Migration currently gates older media without a generation manifest: attaching such media fails closed. Before any nonempty real database upgrade, implement and verify resumable generation/object/pin backfill and checksum-recorded migration orchestration. Do not apply this SQL directly to production. Existing full-import/media adapters must create work pins; the narrow legacy importer is not upgraded here. Provider/asset external adapters, independent ledger trust anchor and browser/Access integration are later conformance gates.

`ledgerVerified`/`replayDeletion` consume trusted verification outcomes; synthetic digests in local tests exercise state transitions only and do not certify independent ledger integrity. `objectFootprint` counts local object records, not R2 GB-month or backup billing. Resend fault adapters verify caller behavior and UNKNOWN preservation, not provider delivery. `sessionAllowed`/`logout` verify local session persistence, not real Access/IdP logout or browser cookie handling.

Hard-delete redacts the receipt fingerprint to `DELETED` and retains only opaque idempotency key/result ID, so retry cannot recreate deleted PII. Its retention/expiry remains P03/release policy. Internal outcomes `LEAD_DELETED`, `LEDGER_NOT_VERIFIED`, `UNKNOWN_RESERVATION` are not additions to the canonical HTTP contract. Do not expose them without the appropriate API review.

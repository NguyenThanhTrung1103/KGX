# Local integration preparation and staging gates

Status: **LOCAL PREPARATION ONLY / STAGING NO-GO**. No WP-03/09/10 acceptance. Synthetic test handlers are not product handlers. No staging, production, remote database or cloud mutation is executed.

## Runnable local boundary harness

`node --test packages/web/test/foundation-d1.integration.test.ts`

The harness creates a disposable Miniflare D1 in memory, applies a copy of the canonical schema through the existing splitter, and seeds one synthetic counter. No proposed migration is promoted or required. Hono injection exercises actual `runAtomic`, rollback, safe HTTP envelope, no-store, diagnostic logging and constraint-backed optimistic conflict; source composition still lacks 44 handlers. Instances are disposed in finally. No real IP, token, credential or customer data used. This is a foundation seam test, not functional category/rate-limit implementation.

Existing populated media/migration fixtures remain in `scripts/wp02a/d1-local-remediation.test.mjs` and `packages/core-ts/test/d1-migration-runner.test.ts`; same-unit M-001/M-001a checks remain local evidence only. Do not copy their manifests to production.

## Prepared integration scenarios that cannot yet run meaningfully

| Scenario | Concrete fixture/fault and expected oracle | Blocking dependency / status |
| --- | --- | --- |
| Access/session auth | Ephemeral JWKS: expired/wrong aud/iss/signature; no route business mutation, safe 401/503 | WP-03 BLOCKED, NOT_TESTED |
| Dual principal CSRF | Cookie writes incl bulk require verified CSRF/Origin; eight service-token imports use isolated ownership | WP-03/WP-06, NOT_TESTED beyond current header unit tests |
| Lead contention | Synthetic IP-HMAC buckets at 3/10min, 10/day, exact boundary/concurrency; no partial lead/job writes on 429/503 | CR-01/DEL-00/WP-03/WP-07, NOT_TESTED |
| M1 media/content | One page + fan-out, shared NAT, distributed colo, unknown/encoded path and HEAD/OPTIONS | WAF inventory + authorized bounded live plan, NOT_TESTED |
| Worker ingress bypass | workers.dev and version/alias previews denied; chosen custom domain protected; alternate hosts and service bindings accounted | Domain/routing approval, NOT_TESTED |
| HIGH-3 provider outcomes | 400/401/403/404/422 vs 408/409/429/500/timeout/network fault; all last_error writers use safe provenance module | WP-07/WP-09 and HIGH-3, NOT_TESTED at runtime |
| Media SSRF/import | Redirect to loopback/link-local/IPv4-mapped IPv6, 20MB+ stream, SVG/animated upload; deny without object publish | WP-05/WP-06, NOT_TESTED |
| GC lifecycle | Referenced/newly referenced asset, generation DELETING, pin/retry race; no removal of live data | DEL-03/WP-05/WP-09; ISSUE-03 OPEN |
| Signed deletion Path 1 | Ephemeral Ed25519, expired/reused plan, wrong code, nonce replay, failed audit; atomic rollback/no duplicate delete | DEL-03 + conditional RT-01A + WP-08, NOT_TESTED at runtime |
| Cron/restore | Four staggered ticks, budget bounds, T4 barrier/tombstones and external digest mismatch fail-closed | WP-09/WP-10 + R2/Resend + DEL-00, NOT_TESTED |

Do not create empty or always-passing tests for these rows. Implement executable fixtures with the owning WP after its gate opens, and record NOT_TESTED until then. No synthetic 501 response counts as business acceptance.

## Required before any staging command

- DEL-00 C-01..C-09 evidence and Owner GO; CR-01 completed/approved and quota/bypass conflict resolved.
- DEL-03 seven-point independent review with provenance + Owner sign-off; M-001a remains PROPOSED until promotion authorized.
- WP-01 independent review must include `61631f8` resolver finalization and `b718338` validation privacy changes; subsequent pinned review snapshot supersedes Batch B snapshot.
- Approved implementation/deployment scope and actual production composition handlers; release checker must reach zero. Current 44 missing handlers keeps release FAIL.
- Offline Docker workerd security negative suite per `docs/DOCKER-WORKERD-SECURITY-TEST-LOGIC.md`, including HIGH-3 and SSRF/JWKS/provider mocks; no external network/pull/install presumed authorized by these fixtures.
- Actual Access/IdP MFA, service-token isolation, private R2/Images/Resend setup, email DNS and trusted ingress prerequisites; any activation/resource change needs its own approval.
- Staging 2A production-identical negative checks separated from 2B load measurement; no prod-bundle test bypass, no blanket no-op auth resolver.
- DOD-L5-01 independent audit, L5-02 content/privacy, L5-03 operational evidence and L5-04 separate Production GO remain unclosed. This checklist signs none of them.

Next actionable Owner input: sanitized Dashboard WAF rule inventory and a qualified separate-turn reviewer with observed identity/quota (or human), followed by explicit CR/DEL-03 decisions only after evidence is complete. Do not request a token in chat.

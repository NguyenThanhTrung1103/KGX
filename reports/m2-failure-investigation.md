# M2 Failure Investigation (CR-2026-11-20-01) — READ-ONLY

- Date: 2026-11-20T21:50+07:00 · Method: ak:fix structured diagnosis on existing evidence only (no deploy, no new traffic, no new resource)
- Status: **ROOT_CAUSE_UNCONFIRMED** · M2 result stays **FAIL** · CR-01 **BLOCKED**

## 1. Exact symptom (from `reports/m2-spike-receipt.json`)
Same key `k10`, binding `RL10` (limit 5 / 10 s): 12 sequential requests in 1 759 ms → **12 × HTTP 200, 0 × 429**; 2 more after 11 s → 200. Binding `RL60` (5 / 60 s): 10 requests in 3 589 ms → **10 × 200**; 2 more 11 s later (same window) → 200. All responses from colo **SIN**, single client.

## 2. Checks against the source/config (evidence-based)
| Check | Result | Evidence |
| :--- | :--- | :--- |
| Wrangler binding config | Correct: `[[ratelimits]] name="RL10" namespace_id="9101" simple={limit=5, period=10}`; RL60 `9102`, `period=60` | `scripts/phase0-spike/m2-spike.mjs#writeConfig`; dry-run output listed `env.RL10 (5 requests/10s)` and `env.RL60 (5 requests/60s)` |
| Binding names vs code | Match (`env.RL10`, `env.RL60`) | `m2-spike-worker.js` |
| Binding present at runtime | Yes — a missing binding throws → 503 (seen only on `/broken`); `/rl10` returned 200 with JSON body from our Worker | receipt `bindingFailure` 3 × 503 vs `period10` 12 × 200 |
| Request reached the right Worker/route | Yes — responses carry our JSON `{success, colo}`; no-token request got our 403 | receipt `noToken` |
| `limit()` call | `await env.RLx.limit({ key })` — matches documented API | worker source |
| Key | Constant per test (`k10`, `k60` random per run, reused for every request of that test) | runner `burst(p, key, n)` |
| Result interpretation | 200 only if `success === true`, else 429 | worker source |
| Simulated vs runtime | `/broken` proves only our fail-closed handler; Cloudflare binding failure is NOT tested | receipt |

No defect found in configuration, binding wiring, key choice or result mapping.

## 3. Instrumentation gap (real defect in the spike tooling — fixed locally, not re-run)
The receipt stored only HTTP status + colo. It did **not** record per request: the raw `success` value, an isolate identifier, `cf-ray`, or exact timestamps. Without these we cannot distinguish "several isolates each with their own local cache" from "namespace not yet active". Fix applied in `m2-spike-worker.js` / `m2-spike.mjs` (records `success`, per-isolate id, ray, timestamp for every request); **not executed** — a re-run needs Owner approval.

## 4. Hypotheses (none confirmed)
| Hypothesis | Supporting | Against / missing |
| :--- | :--- | :--- |
| H1 Documented permissive, locally cached, asynchronously synchronised counting (Cloudflare docs) lets bursts through | Docs state counts are cached per location, synced in the background, and requests "can exceed" the limit | 12/12 and 10/10 (2.4×, 2×) plus the 60 s window still allowing after 11 s is a strong overshoot; no isolate data |
| H2 Newly created namespace not effective for the first minutes after deploy | Worker was 0–60 s old | No Cloudflare statement found; not measured |
| H3 Requests spread across several isolates in SIN, each with its own cache | Plausible under docs | Isolate id not recorded |

→ **ROOT_CAUSE_UNCONFIRMED.** Evidence needed: instrumented run (§3) with sustained traffic on a warm namespace.

## 5. Security consequence (independent of cause)
For R1 the requirement is anti-abuse for public reads; the measured behaviour shows M2 **cannot be relied on to stop short bursts**. Treat M2 at most as best-effort, never as the only control.

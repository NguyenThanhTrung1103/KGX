// M2 spike Worker (CR-2026-11-20-01 evidence). Token-protected; no D1, no data. Deployed as kgx-spike-<ts>, deleted after.
// Binding failure path (/broken uses a binding that does not exist) exercises OUR fail-closed handler only.
// Instrumentation (added after the 2026-11-20 FAIL, not yet re-run): raw `success`, per-isolate id, timestamp,
// so isolate spread vs namespace activation can be distinguished in a future approved run.
const ISOLATE_ID = crypto.randomUUID();
let isolateCalls = 0;
export default {
  async fetch(req, env) {
    if (req.headers.get('authorization') !== `Bearer ${env.SPIKE_TOKEN}`) return new Response('forbidden', { status: 403 });
    const url = new URL(req.url);
    const bindings = { '/rl10': env.RL10, '/rl60': env.RL60, '/broken': env.RL_MISSING };
    if (!(url.pathname in bindings)) return new Response('not found', { status: 404 });
    const meta = { colo: req.cf?.colo ?? null, isolate: ISOLATE_ID, isolateCall: ++isolateCalls, at: Date.now() };
    try {
      const { success } = await bindings[url.pathname].limit({ key: url.searchParams.get('k') ?? 'k' });
      return Response.json({ success, ...meta }, { status: success ? 200 : 429 });
    } catch {
      return Response.json({ error: { code: 'DEPENDENCY_TIMEOUT' }, ...meta }, { status: 503 });
    }
  }
};

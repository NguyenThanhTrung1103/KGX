// WP-00B ephemeral spike Worker. Wraps the real WP-01 app and adds 2 token-protected measurement routes.
// Synthetic data only. Deployed as kgx-spike-<timestamp>, deleted at the end of the run.
import { createApp } from '../../packages/web/src/app.ts';

interface SpikeEnv {
  DB: { prepare(sql: string): { bind(...v: unknown[]): { run(): Promise<{ meta: { rows_written: number; rows_read: number } }> } } };
  SPIKE_TOKEN: string;
  ED_PUB: string;
  ED_SIG: string;
  ED_MSG: string;
}

const app = createApp({ logSink: { write: () => {} } });
const b64 = (s: string) => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));

async function d1RateLimit(env: SpikeEnv): Promise<Response> {
  const now = Date.now();
  const windowStart = now - (now % 600000); // 10-minute lead window (P12)
  const bucket = `spike:${crypto.randomUUID()}`; // synthetic bucket, no IP/PII
  const r = await env.DB
    .prepare('INSERT INTO rate_limit_windows(bucket_key,window_start,counter,expires_at) VALUES(?1,?2,1,?3) ON CONFLICT(bucket_key,window_start) DO UPDATE SET counter=counter+1')
    .bind(bucket, windowStart, windowStart + 600000)
    .run();
  return Response.json({ rowsWritten: r.meta.rows_written, rowsRead: r.meta.rows_read });
}

async function ed25519(env: SpikeEnv, n: number): Promise<Response> {
  const key = await crypto.subtle.importKey('raw', b64(env.ED_PUB), { name: 'Ed25519' }, false, ['verify']);
  const sig = b64(env.ED_SIG);
  const msg = b64(env.ED_MSG);
  let ok = 0;
  for (let i = 0; i < n; i++) if (await crypto.subtle.verify({ name: 'Ed25519' }, key, sig, msg)) ok++;
  return Response.json({ verified: ok, n });
}

export default {
  async fetch(req: Request, env: SpikeEnv): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/__spike/')) {
      if (req.method !== 'POST' || req.headers.get('authorization') !== `Bearer ${env.SPIKE_TOKEN}`) return new Response('forbidden', { status: 403 });
      if (url.pathname === '/__spike/d1-rate-limit') return d1RateLimit(env);
      if (url.pathname === '/__spike/ed25519') return ed25519(env, Math.min(10, Math.max(1, Number(url.searchParams.get('n') ?? 1) || 1)));
      return new Response('not found', { status: 404 });
    }
    return app.fetch(req);
  }
};

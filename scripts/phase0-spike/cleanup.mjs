// WP-00B cleanup with fail-closed verification. Pure orchestration over an injected `api` so every failure
// mode (expired token, 403/5xx, timeout, partial deletion, stale listing) is unit-testable.
import { assertSpikeName, verifyAbsent } from './classify.mjs';

async function safeCall(api, route, init) {
  try {
    return await api(route, init);
  } catch (e) {
    return { status: 0, data: null, error: String(e?.cause?.code || e?.message || e).slice(0, 80) };
  }
}

/**
 * @returns {Promise<{status:'CLEANUP_PASS'|'CLEANUP_FAILED'|'CLEANUP_UNVERIFIED', ...}>}
 *  CLEANUP_PASS       : both lists HTTP 200 success, spike names absent, pre-existing sets unchanged.
 *  CLEANUP_FAILED     : a verified list still shows the spike resource after retries.
 *  CLEANUP_UNVERIFIED : any list call failed / timed out, so absence cannot be proven.
 */
export async function cleanupSpike({ api, refreshToken, accountPath, name, dbId, created, before, sleep = ms => new Promise(r => setTimeout(r, ms)), verifyAttempts = 4 }) {
  assertSpikeName(name);
  const report = { deletes: {}, verify: {} };
  try {
    await refreshToken();
  } catch (e) {
    report.tokenRefreshError = String(e?.message || e).slice(0, 80);
  }
  if (created.worker) {
    const r = await safeCall(api, `${accountPath}/workers/scripts/${encodeURIComponent(name)}?force=true`, { method: 'DELETE' });
    report.deletes.worker = { status: r.status, ok: r.status === 200 || r.status === 404 };
  }
  if (created.d1 && dbId) {
    const r = await safeCall(api, `${accountPath}/d1/database/${dbId}`, { method: 'DELETE' });
    report.deletes.d1 = { status: r.status, ok: r.status === 200 || r.status === 404 };
  }

  let vw;
  let vd;
  for (let i = 0; i < verifyAttempts; i++) {
    if (i > 0) await sleep(5000);
    vw = verifyAbsent(await safeCall(api, `${accountPath}/workers/scripts`), name);
    vd = verifyAbsent(await safeCall(api, `${accountPath}/d1/database?per_page=100`), name);
    // stop early only on a fully verified clean state; stale listings get retried
    if (vw.verified && vd.verified && vw.absent && vd.absent) break;
  }
  report.verify = { worker: { verified: vw.verified, absent: vw.absent }, d1: { verified: vd.verified, absent: vd.absent } };

  if (!vw.verified || !vd.verified) return { status: 'CLEANUP_UNVERIFIED', ...report };
  if (!vw.absent || !vd.absent) return { status: 'CLEANUP_FAILED', ...report };
  const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  report.preExistingUnchanged = same(before.scripts, vw.names) && same(before.d1, vd.names);
  if (!report.preExistingUnchanged) return { status: 'CLEANUP_FAILED', reason: 'pre-existing resource set changed', ...report };
  return { status: 'CLEANUP_PASS', ...report };
}

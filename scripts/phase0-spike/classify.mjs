// WP-00A pure classification logic (no I/O). Fail-closed: anything not proven available is BLOCKED.
// Sources: SoW §8.2 C-07/C-09, TDD §E.9–E.10, ADR 2026-11-16 (4 Cron T1–T4 within 5/account Free, L2 = 70% L1).

export const CRON_ACCOUNT_CEILING = 5;
export const CRON_REQUIRED = 4;

// L1 = Free daily limits; L2 = acceptance cap (D1 writes 50.000/day per ADR 2026-11-16; others 70% of L1).
export const L1 = { workerRequests: 100000, d1RowsRead: 5000000, d1RowsWritten: 100000 };
export const L2 = { workerRequests: 70000, d1RowsRead: 3500000, d1RowsWritten: 50000 };

export function classifyResponse({ httpStatus, data, error } = {}) {
  if (error) return { state: 'BLOCKED', reason: `request error: ${String(error.message || error).slice(0, 120)}` };
  if (httpStatus === 200 && data && data.success === true) return { state: 'AVAILABLE', reason: 'HTTP 200 success' };
  const codes = Array.isArray(data?.errors) ? data.errors.map(e => e.code).filter(c => c !== undefined) : [];
  return { state: 'BLOCKED', reason: `HTTP ${httpStatus ?? 'n/a'}${codes.length ? ` codes=${codes.join(',')}` : ''}` };
}

export function assertReadOnlyRequest({ method, route, query }, accountId) {
  if (method === 'POST' && route === '/graphql') {
    if (typeof query !== 'string' || /\bmutation\b/i.test(query)) throw new Error('read-only guard: GraphQL mutation forbidden');
    return;
  }
  if (method !== 'GET') throw new Error(`read-only guard: method ${method} forbidden`);
  const okAccount = route.startsWith(`/accounts/${accountId}/`);
  const okZones = route.startsWith('/zones?') && route.includes(`account.id=${accountId}`);
  if (!okAccount && !okZones) throw new Error('account guard: route outside authenticated account');
}

export function evaluateC09({ known, totalCrons }) {
  if (!known) return { status: 'BLOCKED', freeSlots: null, reason: 'cron schedules not fully readable' };
  const freeSlots = CRON_ACCOUNT_CEILING - totalCrons;
  return {
    status: freeSlots >= CRON_REQUIRED ? 'PASS' : 'FAIL',
    freeSlots,
    reason: `${totalCrons} existing cron trigger(s); ${freeSlots} free of ${CRON_ACCOUNT_CEILING}; need ${CRON_REQUIRED}`
  };
}

export function evaluateC07(usage) {
  const keys = ['workerRequests', 'd1RowsRead', 'd1RowsWritten'];
  if (!usage || keys.some(k => !Number.isFinite(usage[k]))) {
    return { status: 'BLOCKED', reason: 'L1 usage telemetry unavailable; Owner dashboard screenshot required' };
  }
  const over = keys.filter(k => usage[k] > L2[k]);
  return {
    status: over.length ? 'FAIL' : 'PASS',
    usage,
    l2: L2,
    reason: over.length ? `over L2: ${over.join(',')}` : 'current daily usage within L2 (70% L1)'
  };
}

// ---------------- WP-00B (ephemeral spike) helpers ----------------

// Only resources created by this run may ever be touched by create/delete.
export const SPIKE_NAME = /^kgx-spike-\d{8,14}$/;
export function assertSpikeName(name) {
  if (typeof name !== 'string' || !SPIKE_NAME.test(name)) throw new Error(`spike guard: refusing to touch non-spike resource '${name}'`);
  return name;
}

// Free-plan gate: resources may be created only with Owner evidence that the account is on Workers Free.
export function freePlanGate({ evidencePath, evidenceExists }) {
  if (!evidencePath) return { ok: false, reason: 'no Free-plan evidence provided (billing API 403 for this token)' };
  if (!evidenceExists) return { ok: false, reason: `Free-plan evidence file not found: ${evidencePath}` };
  return { ok: true, reason: `Owner evidence: ${evidencePath}` };
}

export const CPU_LIMIT_US = 10000; // Workers Free 10 ms CPU (C-01 / C-06)

export function evaluateCpu(quantiles, minSamples) {
  if (!quantiles || !Number.isFinite(quantiles.cpuTimeP99) || !Number.isFinite(quantiles.requests)) {
    return { status: 'NOT_TESTED', reason: 'no cpuTime telemetry returned' };
  }
  if (quantiles.requests < minSamples) return { status: 'NOT_TESTED', reason: `only ${quantiles.requests}/${minSamples} samples in analytics`, quantiles };
  return {
    status: quantiles.cpuTimeP99 <= CPU_LIMIT_US ? 'PASS' : 'FAIL',
    reason: `p99 cpuTime ${quantiles.cpuTimeP99}us vs limit ${CPU_LIMIT_US}us`,
    quantiles
  };
}

// C-03: projected daily rate_limit_windows writes from measured rows_written per admission.
export const C03_ALERT = 35000;
export const C03_CAP = 50000;
export function evaluateC03(rowsWrittenPerAdmission, admissionsPerDay) {
  if (!Number.isFinite(rowsWrittenPerAdmission) || !Number.isFinite(admissionsPerDay)) return { status: 'NOT_TESTED', reason: 'no meta.rows_written measured' };
  const projected = rowsWrittenPerAdmission * admissionsPerDay;
  return {
    status: projected <= C03_CAP ? 'PASS' : 'FAIL',
    alert: projected > C03_ALERT,
    rowsWrittenPerAdmission,
    admissionsPerDay,
    projectedRowsWrittenPerDay: projected,
    reason: `${rowsWrittenPerAdmission} rows/admission x ${admissionsPerDay}/day = ${projected} (alert ${C03_ALERT}, cap ${C03_CAP})`
  };
}

// Cleanup verification must be fail-closed: a failed/unsuccessful list call is NOT proof of absence.
export function verifyAbsent(listResponse, name) {
  if (!listResponse || listResponse.status !== 200 || listResponse.data?.success !== true || !Array.isArray(listResponse.data.result)) {
    return { verified: false, absent: null, reason: `list call failed (HTTP ${listResponse?.status ?? 'n/a'})` };
  }
  const names = listResponse.data.result.map(r => r.id ?? r.name);
  return { verified: true, absent: !names.includes(name), names };
}

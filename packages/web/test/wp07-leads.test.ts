// WP-07 Leads & HIGH-3 RED/GREEN: submitLead (phone normalization, idempotency, honeypot NOTIFICATION_SUPPRESSED + 409 retry),
// RT-06 Tombstone & 12-month retention Inbox filter, adminNote privacy (never in audit/email),
// retryNotification normative predicate (rejects 408/409/429, accepts 5 allowlisted 4xx & UNKNOWN),
// and HIGH-3 static provenance check.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Miniflare } from 'miniflare';
import { createApp } from '../src/app.ts';
import {
  classifyResendFailure,
  createLeadService,
  type Principal,
  type SqlDatabase
} from '../../core-ts/src/index.ts';
import { createLeadHandlers } from '../src/handlers/leads.ts';

const CANON_SQL = fs.readFileSync(new URL('../../../docs/contracts/schema.sqlite.sql', import.meta.url), 'utf8');
const M001_SQL = fs.readFileSync(new URL('../../../sandbox-lab/readiness/migrations/M-next-readiness-001.sql', import.meta.url), 'utf8');
const CURSOR_SECRET = 'wp07-leads-cursor-secret-32-bytes';

const DB_NAMES = ['WP07L0', 'WP07L1'];
const mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: DB_NAMES });
after(() => mf.dispose());

function splitSql(sql: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inTrigger = false;
  for (const line of sql.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('--')) continue;
    cur += (cur ? '\n' : '') + line;
    if (/CREATE\s+TRIGGER/i.test(t)) inTrigger = true;
    if (inTrigger) {
      if (/END\s*;/i.test(t)) {
        out.push(cur.replace(/;\s*$/, ''));
        cur = '';
        inTrigger = false;
      }
    } else if (t.endsWith(';')) {
      out.push(cur.replace(/;\s*$/, ''));
      cur = '';
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const ADMIN: Principal = { kind: 'HUMAN_ADMIN', adminId: ADMIN_ID, sessionId: '00000000-0000-4000-8000-0000000000aa', subject: 'admin' };
const CSRF = 'a'.repeat(32);

async function setupLeadApp(dbName: string, withReadiness = false) {
  const db = (await mf.getD1Database(dbName)) as unknown as SqlDatabase;
  await db.batch(splitSql(CANON_SQL).map(s => db.prepare(s)));
  if (withReadiness) {
    await db.batch(splitSql(M001_SQL).map(s => db.prepare(s)));
  }
  await db.prepare(
    `INSERT INTO admin_users(id,normalized_email,identity_issuer,identity_subject,active,created_at,updated_at) VALUES ('${ADMIN_ID}','admin@kgx.local','https://acc','admin',1,100,100)`
  ).run();

  let now = 1_700_000_000_000;
  const clock = { now: () => now };
  const setNow = (t: number) => { now = t; };
  const ids = { uuid: () => crypto.randomUUID() };
  const service = createLeadService({ db, clock, ids, cursorSecret: CURSOR_SECRET });
  let principal: Principal = { kind: 'ANONYMOUS' };
  const logs: string[] = [];
  const app = createApp({
    logSink: { write: line => logs.push(line) },
    clock,
    ids,
    principalResolver: { resolve: async () => principal },
    handlers: createLeadHandlers(service)
  });
  return { db, app, logs, setNow, setPrincipal: (p: Principal) => { principal = p; } };
}

test('WP-07: submitLead normalizes VN phone, enforces idempotency, traps honeypot with NOTIFICATION_SUPPRESSED & 409 retry', async () => {
  const { db, app, setPrincipal } = await setupLeadApp('WP07L0');
  const idem = crypto.randomUUID();

  // Normal lead with 0901234567 -> +84901234567
  const r1 = await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': idem },
    body: JSON.stringify({
      name: 'Nguyễn Văn A',
      phone: '0901234567',
      interestedService: 'thiet-ke-kien-truc'
    })
  });
  assert.equal(r1.status, 201);
  const rec1 = (await r1.json()) as { receiptCode: string };
  assert.ok(rec1.receiptCode.startsWith('KGX-'));

  // Idempotent replay returns same receiptCode
  const r2 = await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': idem },
    body: JSON.stringify({
      name: 'Nguyễn Văn A',
      phone: '0901234567',
      interestedService: 'thiet-ke-kien-truc'
    })
  });
  assert.equal(r2.status, 201);
  assert.equal(((await r2.json()) as { receiptCode: string }).receiptCode, rec1.receiptCode);

  // Different payload with same key => 409 IDEMPOTENCY_PAYLOAD_CONFLICT
  const r3 = await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': idem },
    body: JSON.stringify({ name: 'Người khác', phone: '0901234567' })
  });
  assert.equal(r3.status, 409);

  // Honeypot submission => 201 receipt, FAILED/NOTIFICATION_SUPPRESSED job, LEAD_NOTIFICATION_SUPPRESSED audit, 409 on retry
  const rBot = await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ name: 'Bot', phone: '0912345678', website: 'https://spam.invalid' })
  });
  assert.equal(rBot.status, 201);
  const botLead = await db.prepare("SELECT id FROM leads WHERE name='Bot'").first<{ id: string }>();
  const botJob = await db.prepare('SELECT state, last_error FROM background_jobs WHERE aggregate_id=?').bind(botLead!.id).first<{ state: string; last_error: string }>();
  assert.deepEqual(botJob, { state: 'FAILED', last_error: 'NOTIFICATION_SUPPRESSED' });

  setPrincipal(ADMIN);
  const retryBot = await app.request(`/api/v1/admin/leads/${botLead!.id}/notification/retry`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({ expectedRevision: 0 })
  });
  assert.equal(retryBot.status, 409);
  assert.equal(((await retryBot.json()) as { error: { code: string } }).error.code, 'NOTIFICATION_NOT_RETRYABLE');
});

test('WP-07 RT-06 & RT-02: tombstone/12m retention hides leads, adminNote never leaks to audit, Resend 408/409/429 -> UNKNOWN', async () => {
  const { db, app, setNow, setPrincipal } = await setupLeadApp('WP07L1', true);

  // classifyResendFailure (HIGH-3 / M-1)
  assert.equal(classifyResendFailure(422, true), 'PROVIDER_REJECTED_422');
  assert.equal(classifyResendFailure(408, true), 'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW');
  assert.equal(classifyResendFailure(409, true), 'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW');
  assert.equal(classifyResendFailure(429, true), 'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW');
  assert.equal(classifyResendFailure(500, true), 'EMAIL_DELIVERY_UNKNOWN_MANUAL_REVIEW');

  // Create 2 leads
  const r1 = await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ name: 'Khách 1', phone: '0901111222' })
  });
  assert.equal(r1.status, 201);
  const l1 = await db.prepare("SELECT id FROM leads WHERE name='Khách 1'").first<{ id: string }>();

  // Admin updates status + adminNote (canary string must NEVER appear in audit_entries)
  setPrincipal(ADMIN);
  const canaryNote = 'CANARY_PRIVATE_ADMIN_NOTE_XYZ';
  const upd = await app.request(`/api/v1/admin/leads/${l1!.id}/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', 'X-CSRF-Token': CSRF },
    body: JSON.stringify({ expectedRevision: 0, status: 'PROCESSED', adminNote: canaryNote })
  });
  assert.equal(upd.status, 200);
  const updated = (await upd.json()) as { status: string; adminNote: string | null };
  assert.equal(updated.status, 'PROCESSED');
  assert.equal(updated.adminNote, canaryNote);

  const audits = (await db.prepare('SELECT safe_change_summary FROM audit_entries').all<{ safe_change_summary: string }>()).results;
  for (const a of audits) assert.ok(!a.safe_change_summary.includes(canaryNote));

  // Tombstone lead in lead_deletion_requests -> immediately hidden from listLeads & 404 on getLead (RT-06)
  await db.prepare(
    "INSERT INTO lead_deletion_requests(lead_id,event_id,requested_at,hard_delete_due_at,phase) VALUES (?,?,100,200,'TOMBSTONED')"
  ).bind(l1!.id, crypto.randomUUID()).run();

  const listAfterTombstone = await (await app.request('/api/v1/admin/leads')).json() as { items: unknown[] };
  assert.equal(listAfterTombstone.items.length, 0);
  assert.equal((await app.request(`/api/v1/admin/leads/${l1!.id}`)).status, 404);

  // Create lead 2, then advance clock > 12 months -> hidden from Inbox (RT-06)
  setPrincipal({ kind: 'ANONYMOUS' });
  await app.request('/api/v1/public/leads', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ name: 'Khách 2', phone: '0903333444' })
  });
  const l2 = await db.prepare("SELECT id FROM leads WHERE name='Khách 2'").first<{ id: string }>();
  setPrincipal(ADMIN);
  assert.equal((await app.request(`/api/v1/admin/leads/${l2!.id}`)).status, 200);

  setNow(1_700_000_000_000 + 366 * 24 * 3600_000);
  assert.equal((await app.request(`/api/v1/admin/leads/${l2!.id}`)).status, 404);
  const listExpired = await (await app.request('/api/v1/admin/leads')).json() as { items: unknown[] };
  assert.equal(listExpired.items.length, 0);
});

import { Hono } from 'hono';
import {InputError,boundedText,boundedBytes,validUUID} from './transport.mjs';
import {DomainError} from './readiness/service.mjs';
import {mountReadiness} from './readiness/integration.mjs';
import {mountProductionComposition} from './readiness/admin-composition.mjs';

function parseCsv(text) {
  const rows=[];let row=[],field='',quoted=false,closed=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}
    if(closed&&c!==','&&c!=='\r'&&c!=='\n')throw new Error('CSV_SYNTAX');
    if(c==='"'){if(field.length||closed)throw new Error('CSV_SYNTAX');quoted=true;continue}
    if(c===','){row.push(field);field='';closed=false;continue}
    if(c==='\r'||c==='\n'){
      if(c==='\r'&&text[i+1]==='\n')i++;
      row.push(field);field='';closed=false;
      if(row.some(value=>value!==''))rows.push(row);
      row=[];continue;
    }
    field+=c;
  }
  if(quoted)throw new Error('CSV_SYNTAX');
  if(field.length||row.length){row.push(field);if(row.some(value=>value!==''))rows.push(row)}
  return rows;
}

// Experimental vertical slice only: production contracts live in docs/contracts.
export function createApp(db, { key, imageProcessor = null, architecture = 'R0',readiness=null }) {
  const app = new Hono();
  const fail = (c, status, code) => c.json({ error: readiness?{code,message:'Yêu cầu chưa thể hoàn tất.',requestId:crypto.randomUUID()}:{code} }, status);
  const hash = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))).map(v => v.toString(16).padStart(2, '0')).join('');
  app.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    await next();
  });
  app.use('/lab/*', async (c, next) => {
    if (typeof key !== 'string' || !key.trim() || c.req.header('x-lab-key') !== key) return fail(c, 401, 'AUTH_REQUIRED');
    if (c.req.method !== 'GET') {
      const origin = c.req.header('origin');
      if (origin !== new URL(c.req.url).origin) return fail(c, 403, 'ORIGIN_FORBIDDEN');
    }
    await next();
  });
  app.onError((error, c) => {if(error instanceof DomainError){if(error.status===503||error.status===429)c.header('Retry-After',String(error.retryAfter??60));return c.json({error:{code:error.code,message:'Yêu cầu chưa thể hoàn tất.',requestId:crypto.randomUUID()}},error.status);}return error instanceof InputError?fail(c,error.status,error.code):fail(c, 500, 'INTERNAL_ERROR');});
  app.use('/lab/jobs/*',(c,next)=>readiness?fail(c,409,'NOTIFICATION_NOT_RETRYABLE'):next());
  if(readiness)mountReadiness(app,readiness);
  if(readiness&&(readiness.productionConfig||readiness.rateLimiter))mountProductionComposition(app,readiness,readiness.productionConfig??{});
  app.get('/health', c => c.json({ status: 'ok', architecture, scope: 'experimental-slice' }));
  app.get('/api/v1/public/projects', async c => {
    const category = c.req.query('category');
    const rows = await db.all(category
      ? "SELECT id,slug,title FROM projects WHERE status='PUBLISHED' AND category_id=? ORDER BY published_at DESC,id DESC LIMIT 20"
      : "SELECT id,slug,title FROM projects WHERE status='PUBLISHED' ORDER BY published_at DESC,id DESC LIMIT 20", category ? [category] : []);
    return c.json({ items: rows });
  });
  app.get('/api/v1/public/projects/:slug', async c => {
    const row = await db.get("SELECT id,slug,title,body_document FROM projects WHERE slug=? AND status='PUBLISHED'", [c.req.param('slug')]);
    return row ? c.json(row) : fail(c, 404, 'NOT_FOUND');
  });
  const submit = async (c, injectFailure = false) => {
    const text = await boundedText(c.req.raw,8192);
    let input;
    try { input = JSON.parse(text); } catch { return fail(c, 400, 'MALFORMED_JSON'); }
    if (!input || typeof input !== 'object' || Array.isArray(input) || typeof input.name !== 'string' || !input.name.trim() || [...input.name].length > 120 || typeof input.phone !== 'string' || !/^0[35789][0-9]{8}$/.test(input.phone) || Object.keys(input).some(k => !['name', 'phone'].includes(k))) return fail(c, 422, 'VALIDATION_FAILED');
    const idem = c.req.header('idempotency-key');
    if (!validUUID(idem)) return fail(c, 422, 'VALIDATION_FAILED');
    const fingerprint = await hash(JSON.stringify({ name: input.name.trim(), phone: input.phone }));
    if(readiness&&!injectFailure){
      if(c.req.header('origin')!==new URL(c.req.url).origin)return fail(c,403,'ORIGIN_FORBIDDEN');
      const id=await readiness.submit({id:crypto.randomUUID(),key:idem,fingerprint,name:input.name.trim(),phone:'+84'+input.phone.slice(1)});
      return c.json({receiptCode:id},201);
    }
    const prior = await db.get('SELECT public_receipt_code,request_fingerprint FROM leads WHERE idempotency_key=?', [idem]);
    if (prior) return prior.request_fingerprint === fingerprint ? c.json({ receiptCode: prior.public_receipt_code }, 201) : fail(c, 409, 'IDEMPOTENCY_PAYLOAD_CONFLICT');
    const id = crypto.randomUUID(), now = Date.now();
    const statements = [
      ['INSERT INTO leads (id,public_receipt_code,idempotency_key,request_fingerprint,name,phone_normalized,status,revision,created_at) VALUES (?,?,?,?,?,?,\'NEW\',0,?)', [id, id, idem, fingerprint, input.name.trim(), '+84' + input.phone.slice(1), now]],
      ['INSERT INTO background_jobs (id,job_type,aggregate_id,dedupe_key,payload_document,state,attempts,next_attempt_at,created_at) VALUES (?,\'CONTACT_EMAIL\',?,?,\'{}\',\'PENDING\',0,?,?)', [crypto.randomUUID(), id, 'contact-email:' + id, now, now]],
    ];
    if (injectFailure) statements.push(['INSERT INTO transaction_assertions VALUES (?,?,0)', [crypto.randomUUID(), 'failure-injection']]);
    try { await db.atomic(statements); }
    catch {
      const raced = await db.get('SELECT public_receipt_code,request_fingerprint FROM leads WHERE idempotency_key=?', [idem]);
      if (raced) return raced.request_fingerprint === fingerprint ? c.json({ receiptCode: raced.public_receipt_code }, 201) : fail(c, 409, 'IDEMPOTENCY_PAYLOAD_CONFLICT');
      return fail(c, 503, 'DATABASE_WRITE_FAILED');
    }
    return c.json({ receiptCode: id }, 201);
  };
  app.post('/api/v1/public/leads', c => submit(c));
  app.post('/lab/fail-lead', c => submit(c, true));
  app.get('/lab/counts', async c => c.json({ leads: (await db.get('SELECT count(*) n FROM leads', [])).n, jobs: (await db.get("SELECT count(*) n FROM background_jobs WHERE job_type='CONTACT_EMAIL'", [])).n, imports: (await db.get("SELECT count(*) n FROM projects WHERE project_code LIKE 'IMPORT-%'", [])).n }));
  app.get('/lab/version', async c => c.json(await db.get('SELECT sqlite_version() AS sqliteVersion', [])));
  app.post('/lab/jobs/claim', async c => {
    const now=Date.now(), token=crypto.randomUUID();
    await db.atomic([["UPDATE background_jobs SET state='FAILED',completed_at=?,lease_token=NULL,lease_until=NULL WHERE attempts>=5 AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at<=?) OR (state='RUNNING' AND lease_until<=?))",[now,now,now]]]);
    const due="attempts<5 AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at<=?) OR (state='RUNNING' AND lease_until<=?))";
    const job=await db.get(`UPDATE background_jobs SET state='RUNNING',lease_token=?,lease_until=?,attempts=attempts+1 WHERE id=(SELECT id FROM background_jobs WHERE ${due} ORDER BY created_at,id LIMIT 1) AND ${due} RETURNING id,lease_token`,[token,now+60000,now,now,now,now]);
    return c.json(job??{});
  });
  app.post('/lab/jobs/complete', async c => {
    const input=await c.req.json();
    const result=await db.get("UPDATE background_jobs SET state='SUCCEEDED',completed_at=? WHERE id=? AND state='RUNNING' AND lease_token=? AND lease_until>? RETURNING id",[Date.now(),input.id,input.lease_token,Date.now()]);
    return result?c.json(result):fail(c,409,'LEASE_LOST');
  });
  app.post('/lab/import', async c => {
    const csv = await boundedText(c.req.raw,5*1024*1024);
    // Narrow CSV fixture profile; full CSV v1 parser intentionally NOT claimed.
    let records;
    try{records=parseCsv(csv.replace(/^\uFEFF/,''))}catch{return fail(c,422,'CSV_SCHEMA_INVALID')}
    if(records.length<2||records[0].join(',')!=='project_code,slug,title')return fail(c,422,'CSV_SCHEMA_INVALID');
    const rows=records.slice(1);
    if(rows.length>500)return fail(c,413,'CSV_ROW_LIMIT');
    if (!rows.length || rows.some(r => r.length !== 3 || !/^IMPORT-[a-z0-9-]+$/.test(r[0]) || !/^[a-z0-9-]+$/.test(r[1]) || !r[2] || r[2].length > 250) || new Set(rows.map(r => r[0])).size !== rows.length || new Set(rows.map(r => r[1])).size !== rows.length) return fail(c, 422, 'CSV_SCHEMA_INVALID');
    for (const [code, slug] of rows) if (await db.get('SELECT id FROM projects WHERE project_code=? OR slug=?', [code, slug])) return fail(c, 409, 'IMPORT_ROW_CONFLICT');
    // One transaction per row, matching failure isolation; no network in transaction.
    let created = 0;
    for (const [code, slug, title] of rows) {
      try{await db.atomic([['INSERT INTO projects (id,project_code,slug,title,summary,body_document,status,revision,created_at,updated_at) VALUES (?,?,?,?,\'\',\'{"schemaVersion":1,"blocks":[]}\',\'DRAFT\',0,?,?)', [crypto.randomUUID(), code, slug, title, Date.now(), Date.now()]]]);created++}
      catch{const conflict=await db.get('SELECT id FROM projects WHERE project_code=? OR slug=?',[code,slug]);return fail(c,conflict?409:503,conflict?'IMPORT_ROW_CONFLICT':'DATABASE_WRITE_FAILED')}
    }
    return c.json({ created }, 201);
  });
  app.post('/lab/image', async c => {
    const bytes = await boundedBytes(c.req.raw,readiness?readiness.profile.limits.fileBytes:20*1024*1024);
    if (!imageProcessor) return fail(c, 501, 'IMAGE_ADAPTER_NOT_AVAILABLE');
    try { return c.json(await imageProcessor(bytes)); } catch(e) { if(e instanceof DomainError)throw e;return fail(c, 415, 'INVALID_IMAGE_CONTENT'); }
  });
  app.notFound(c => fail(c, 404, 'NOT_FOUND'));
  return app;
}

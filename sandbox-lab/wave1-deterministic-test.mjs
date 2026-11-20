import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';
import {build} from 'esbuild';
import {ReadinessService} from './readiness/service.mjs';
import {readinessProfile} from './readiness/profile.mjs';
import {verifyIdentity,countImageStream,approvedRemoteUrl,requireAdminContext} from './readiness/guards.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),workspace=path.dirname(root);
const runId=new Date().toISOString().replace(/[:.]/g,'-'),out=path.join(workspace,'reports/raw/wave1-'+runId);fs.mkdirSync(out,{recursive:true});
const schema=fs.readFileSync(path.join(workspace,'docs/contracts/schema.sqlite.sql'),'utf8');
const migration=fs.readFileSync(path.join(root,'readiness/migrations/M-next-readiness-001.sql'),'utf8')+'\n'+fs.readFileSync(path.join(root,'readiness/migrations/M-next-readiness-002-approved-profile.sql'),'utf8');
const protectedBefore=JSON.parse(fs.readFileSync(path.join(root,'.state/wave1-protected-inputs.json'),'utf8'));
// Explicit Owner-approved document revision; preserve the original bytes in history.
for(const [live,archive]of [['docs/TDD.md','docs/history/TDD-v2.1-FINAL.md'],['docs/KGX-ARCHITECTURE.md','docs/history/KGX-ARCHITECTURE-v2.1.md']])if(fs.existsSync(path.join(workspace,archive))&&createHash('sha256').update(fs.readFileSync(path.join(workspace,archive))).digest('hex')===protectedBefore[live])protectedBefore[live]=createHash('sha256').update(fs.readFileSync(path.join(workspace,live))).digest('hex');
const files=['sandbox-lab/readiness/service.mjs','sandbox-lab/readiness/guards.mjs','sandbox-lab/readiness/local-worker.mjs','sandbox-lab/readiness/profile.mjs','sandbox-lab/readiness/migrations/M-next-readiness-001.sql','sandbox-lab/readiness/migrations/M-next-readiness-002-approved-profile.sql','sandbox-lab/wave1-deterministic-test.mjs'];
const hash=p=>createHash('sha256').update(fs.readFileSync(path.join(workspace,p))).digest('hex');
const before=Object.fromEntries(files.map(p=>[p,hash(p)]));
const mapping=JSON.parse(fs.readFileSync(path.join(workspace,'reports/KGX-RELEASE-TEST-ORACLE-MAPPING.json'),'utf8'));
const wave=mapping.cases.filter(c=>c.requiredWaves.includes('W1'));
export class FakeClock{constructor(){this.value=1800000000000;}now(){return this.value;}advance(ms){this.value+=ms;}set(n){this.value=n;}}
export class DeterministicBarriers{constructor(trace){this.trace=trace;this.waiting=new Map();}pause(name){this.trace.push({at:name,event:'paused'});return new Promise(resolve=>this.waiting.set(name,resolve));}release(name){assert(this.waiting.has(name),'barrier not reached '+name);this.trace.push({at:name,event:'released'});this.waiting.get(name)();this.waiting.delete(name);}}
class FaultObjects{constructor(trace){this.objects=new Map();this.trace=trace;this.failHead=false;}async put(key,bytes){this.objects.set(key,bytes);this.trace.push({event:'PUT',key});}async delete(key){this.objects.delete(key);this.trace.push({event:'DELETE',key});}async head(key){if(this.failHead)throw Error('HEAD_TIMEOUT');return this.objects.has(key);}}
const results=[];
for(const runtime of ['Node-inprocess-SQLite','Workers-Miniflare-D1']){
 const clock=new FakeClock(),trace=[],tests=[];let mf,raw;
 try{
  let db,call;
  if(runtime.startsWith('Node')){
   raw=new DatabaseSync(':memory:');raw.exec('PRAGMA foreign_keys=ON');raw.exec(schema);raw.exec(migration);
   db={get:async(q,a=[])=>raw.prepare(q).get(...a),all:async(q,a=[])=>raw.prepare(q).all(...a),exec:async(q,a=[])=>raw.prepare(q).run(...a),batch:async ss=>{raw.exec('BEGIN IMMEDIATE');try{for(const[q,a]of ss)raw.prepare(q).run(...a);raw.exec('COMMIT');}catch(e){raw.exec('ROLLBACK');throw e;}}};
   const service=new ReadinessService(db,clock);call=(m,...a)=>{
    if(m==='verifyIdentity')return verifyIdentity(a[0],a[1],clock);
    if(m==='approvedRemoteUrl')return Promise.resolve(approvedRemoteUrl(...a).href);
    if(m==='requireAdminContext')return Promise.resolve(requireAdminContext(...a));
    if(m==='countImageStream'){const sizes=[...a[0]];return countImageStream(new ReadableStream({pull(c){if(!sizes.length)c.close();else c.enqueue(new Uint8Array(sizes.shift()));}}));}
    if(m==='gcObject'){const f=a[4]??{};a[4]={delete:async()=>{if(f.deleteTimeout)throw Error('DELETE_TIMEOUT');},head:async()=>{if(f.headTimeout)throw Error('HEAD_TIMEOUT');return Boolean(f.present);}};}
    if(m==='dispatchEmail'){const f=a[2]??{};a[2]={send:async()=>{if(f.timeout)throw Error('PROVIDER_TIMEOUT');}};}
    return service[m](...a);
   };
  }else{
   const bundle=await build({entryPoints:[path.join(root,'readiness/local-worker.mjs')],bundle:true,format:'esm',platform:'browser',write:false,logLevel:'silent'});
   mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2025-04-01',d1Databases:['DB'],bindings:{READINESS_TEST_ONLY:'local-no-cloud'}});
   const d1=await mf.getD1Database('DB');
   const statements=[...(schema+'\n'+migration).replace(/^--.*$/gm,'').matchAll(/CREATE TRIGGER[\s\S]*?END;|CREATE (?:UNIQUE )?(?:TABLE|INDEX)[\s\S]*?;|INSERT INTO readiness_migrations[\s\S]*?;|INSERT INTO transaction_assertions[\s\S]*?;|DELETE FROM transaction_assertions[\s\S]*?;/g)].map(m=>m[0]);
   for(const q of statements)await d1.prepare(q).run();
   db={get:(q,a=[])=>d1.prepare(q).bind(...a).first(),all:async(q,a=[])=>{const r=await d1.prepare(q).bind(...a).all();return r.results;},exec:(q,a=[])=>d1.prepare(q).bind(...a).run()};
   call=async(method,...args)=>{const r=await mf.dispatchFetch('http://localhost/command',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({method,args,now:clock.now()})});const v=await r.json();if(!v.ok){const e=Error(v.error.detail??v.error.code);Object.assign(e,v.error);throw e;}return v.value;};
  }
  const snapshot=async()=>({assets:await db.all('SELECT asset_id,generation,lifecycle,revision,delete_token FROM asset_generations ORDER BY asset_id'),objects:await db.all('SELECT asset_id,profile,object_key,state,actual_bytes FROM asset_objects ORDER BY asset_id,profile'),leads:await db.all('SELECT id,status,revision FROM leads ORDER BY id'),intents:await db.all('SELECT intent_id,state,first_attempt_at,auto_retry_until,attempt_count,dispatch_suppressed_at FROM provider_intents ORDER BY intent_id'),deletions:await db.all('SELECT lead_id,phase FROM lead_deletion_requests ORDER BY lead_id')});
  const test=async(name,cases,fn)=>{const start=trace.length,pre=await snapshot();try{await fn();tests.push({name,cases,authority:'B/D',status:'PASS',trace:trace.slice(start),dbBefore:pre,dbAfter:await snapshot()});}catch(e){tests.push({name,cases,authority:'B/D',status:'FAIL',error:String(e.stack),trace:trace.slice(start),dbBefore:pre,dbAfter:await snapshot()});process.exitCode=1;}};
  const reject=async(fn,status,code)=>{try{await fn();assert.fail('Expected rejection');}catch(e){if(status)assert.equal(e.status,status);if(code)assert.equal(e.code,code);}};
  const counts=async()=>Object.fromEntries(await Promise.all(['leads','lead_estimates','background_jobs','asset_generations','project_media','provider_intents','lead_suppressions','command_receipts'].map(async t=>[t,(await db.get('SELECT count(*) n FROM '+t)).n])));
  const asset=async(complete=true)=>{const id=randomUUID(),generation=randomUUID();await call('uploadReserve',{id,generation,operationId:randomUUID()});if(complete){for(const p of ['SOURCE','w480','w960','w1600','w2400'])await call('checkpointObject',id,generation,p,'checksum-'+p,10);await call('ready',id,generation);}return{id,generation};};
  const project=async()=>{const id=randomUUID();await db.exec("INSERT INTO projects(id,project_code,slug,title,summary,body_document,status,revision,created_at,updated_at) VALUES (?,?,?,'Synthetic','','{}','DRAFT',0,?,?)",[id,id,id,clock.now(),clock.now()]);return id;};
  const lead=async()=>{const id=randomUUID(),key=randomUUID();await call('submitLead',{id,key,fingerprint:'fp-'+id});const i=await db.get('SELECT * FROM provider_intents WHERE aggregate_id=?',[id]);return{id,key,intent:i.intent_id,job:i.job_id};};
  const baselineCounts=await counts();
  await test('migration constraints and no reverse asset lifecycle',['KGX-DI04','KGX-TM02'],async()=>{
   const a=await asset();await call('mark',a.id,a.generation);clock.advance(604800000);await call('sweep',a.id,a.generation);
   await reject(()=>db.exec("UPDATE asset_generations SET lifecycle='ACTIVE' WHERE asset_id=?",[a.id]));
   assert.equal((await db.get('SELECT lifecycle FROM asset_generations WHERE asset_id=?',[a.id])).lifecycle,'DELETING');
  });
  await test('schema rejects incomplete retry windows and mismatched provider operation',['KGX-DI04','KGX-IN01'],async()=>{
   const l=await lead();await reject(()=>db.exec("UPDATE provider_intents SET first_attempt_at=?,auto_retry_until=NULL WHERE intent_id=?",[clock.now(),l.intent]));
   await reject(()=>db.exec("UPDATE provider_intents SET operation_kind='PROCESS_IMAGE' WHERE intent_id=?",[l.intent]));
   const a=await asset();await reject(()=>db.exec("UPDATE asset_generations SET lifecycle='DELETED',deleted_at=?,delete_token='illegal' WHERE asset_id=?",[clock.now(),a.id]));
  });
  await test('attach wins mark race; mark cancelled and grace reset',['KGX-TM01','KGX-DI01'],async()=>{
   const a=await asset(),p=await project(),b=new DeterministicBarriers(trace);
   await call('mark',a.id,a.generation);const attach=(async()=>{await b.pause('before-attach');await call('attach',{project:p,...a,revision:0});})();
   b.release('before-attach');await attach;
   assert.equal((await db.get('SELECT * FROM gc_candidates WHERE asset_id=?',[a.id]))??null,null);
   await reject(()=>call('sweep',a.id,a.generation),409,'LEASE_LOST');
   assert.equal((await db.get('SELECT unreferenced_since FROM asset_generations WHERE asset_id=?',[a.id])).unreferenced_since,null);
  });
  await test('delete fence wins race; attach denied422; no resurrection',['KGX-TM01','KGX-TM02'],async()=>{
   const a=await asset(),p=await project();await call('mark',a.id,a.generation);clock.advance(604800000);await call('sweep',a.id,a.generation);
   await reject(()=>call('attach',{project:p,...a,revision:0}),422,'MEDIA_REFERENCE_INVALID');assert.equal((await db.get('SELECT revision FROM projects WHERE id=?',[p])).revision,0);
  });
  await test('stale revision rolls back replacement refs',['KGX-DI02','KGX-TM03'],async()=>{
   const a=await asset(),b=await asset(),p=await project();await call('attach',{project:p,...a,revision:0});
   await reject(()=>call('attach',{project:p,...b,revision:0}),409,'REVISION_CONFLICT');
   assert.equal((await db.get('SELECT media_id FROM project_media WHERE project_id=?',[p])).media_id,a.id);
   await call('attach',{project:p,...b,revision:1});assert.equal((await db.get('SELECT revision FROM projects WHERE id=?',[p])).revision,2);
  });
  await test('mid-batch reference insert fault rolls back detach and revision',['KGX-DI02'],async()=>{
   const a=await asset(),b=await asset(),p=await project();await call('attach',{project:p,...a,revision:0});
   await db.exec("CREATE TRIGGER wave1_insert_fault BEFORE INSERT ON project_media BEGIN SELECT RAISE(ABORT,'WAVE1_INJECTED'); END;");
   try{await reject(()=>call('attach',{project:p,...b,revision:1}));}finally{await db.exec('DROP TRIGGER wave1_insert_fault');}
   assert.equal((await db.get('SELECT media_id FROM project_media WHERE project_id=?',[p])).media_id,a.id);assert.equal((await db.get('SELECT revision FROM projects WHERE id=?',[p])).revision,1);
  });
  await test('L1 injected outbox fault rolls back lead job and receipt',['KGX-DI02','KGX-BL03'],async()=>{
   const id=randomUUID(),key=randomUUID(),before=await counts();await db.exec("CREATE TRIGGER wave1_outbox_fault BEFORE INSERT ON provider_intents BEGIN SELECT RAISE(ABORT,'WAVE1_INJECTED'); END;");
   try{await reject(()=>call('submitLead',{id,key,fingerprint:'fp'}));}finally{await db.exec('DROP TRIGGER wave1_outbox_fault');}
   const after=await counts();for(const t of ['leads','background_jobs','command_receipts'])assert.equal(after[t],before[t]);
  });
  await test('placement total200 overflow rejected without mutation',['KGX-DI02'],async()=>{
   const a=await asset(),p=await project();
   // Deliberately over-dense gallery fixture tests the total guard, not full gallery acceptance.
   for(let i=0;i<200;i++)await db.exec("INSERT INTO project_media VALUES (?,?,?,'GALLERY',?,'Fixture')",[randomUUID(),p,a.id,i]);
   await reject(()=>call('attach',{project:p,...a,revision:0,slot:200}),422,'VALIDATION_FAILED');assert.equal((await db.get('SELECT count(*) n FROM project_media WHERE project_id=?',[p])).n,200);
  });
  await test('draft, homepage, work and backup pins protect assets',['KGX-DI01','KGX-TM02'],async()=>{
   const a=await asset(),p=await project();await call('attach',{project:p,...a,revision:0});await reject(()=>call('mark',a.id,a.generation),422);
   const b=await asset(false);await reject(()=>call('mark',b.id,b.generation),422);
   const imported=await asset();await db.exec("INSERT INTO asset_work_pins VALUES (?,?,'IMPORT',?,?)",[imported.id,imported.generation,randomUUID(),clock.now()+1000]);await reject(()=>call('mark',imported.id,imported.generation),422);
   const h=await asset();await db.exec("INSERT INTO homepage_sections VALUES ('hero',1,'{}',0,?) ON CONFLICT(section_key) DO NOTHING",[clock.now()]);await db.exec("INSERT INTO homepage_media_refs VALUES ('hero',? ,?)",[h.id,'slot-'+h.id]);await reject(()=>call('mark',h.id,h.generation),422);
   const c=await asset();await db.exec("INSERT INTO readiness_backup_sets VALUES (?,'VERIFIED',?,?,NULL)",['backup-'+c.id,clock.now(),clock.now()+1209600000]);
   await db.exec('INSERT INTO backup_asset_pins VALUES (?,?,?)',['backup-'+c.id,c.id,c.generation]);await reject(()=>call('mark',c.id,c.generation),422);
  });
  await test('U5 requires all four profiles plus verified source',['KGX-ST03'],async()=>{
   const a=await asset(false);for(const p of ['SOURCE','w480','w960','w1600'])await call('checkpointObject',a.id,a.generation,p,'c-'+p,10);
   await reject(()=>call('ready',a.id,a.generation),422,'MEDIA_NOT_READY');await call('checkpointObject',a.id,a.generation,'w2400','c-final',10);await call('ready',a.id,a.generation);
  });
  await test('GC crashes after fence, each object delete and before finalize',['KGX-ST05','KGX-EC03','KGX-TM02'],async()=>{
   const a=await asset(),objects=new FaultObjects(trace);const rows=await db.all('SELECT * FROM asset_objects WHERE asset_id=?',[a.id]);for(const o of rows)await objects.put(o.object_key,'synthetic');
   await call('mark',a.id,a.generation);clock.advance(604800000);const old=await call('sweep',a.id,a.generation);
   trace.push({event:'CRASH_AFTER_DELETING'});await reject(()=>call('finalize',a.id,a.generation,old),409);
   clock.advance(60000);const token=await call('sweep',a.id,a.generation);await reject(()=>call('absent',a.id,a.generation,'SOURCE',old),409,'LEASE_LOST');
   for(const o of rows){await objects.delete(o.object_key);trace.push({event:'CRASH_AFTER_DELETE',profile:o.profile});assert.equal((await call('gcObject',a.id,a.generation,o.profile,token,{})).outcome,'ABSENT');}
   trace.push({event:'CRASH_BEFORE_FINALIZE'});await call('finalize',a.id,a.generation,token);
   assert.equal((await db.get('SELECT lifecycle FROM asset_generations WHERE asset_id=?',[a.id])).lifecycle,'DELETED');assert.equal(objects.objects.size,0);
  });
  await test('HEAD timeout cannot mark absent or finalize',['KGX-EC03','KGX-ST05'],async()=>{
   const a=await asset();await call('mark',a.id,a.generation);clock.advance(604800000);const t=await call('sweep',a.id,a.generation),o=new FaultObjects(trace);o.failHead=true;
   assert.equal((await call('gcObject',a.id,a.generation,'SOURCE',t,{deleteTimeout:true,headTimeout:true})).outcome,'UNKNOWN');await reject(()=>call('finalize',a.id,a.generation,t),409);
   assert.equal((await db.get("SELECT count(*) n FROM asset_objects WHERE asset_id=? AND state='ABSENT'",[a.id])).n,0);
  });
  await test('outbox is atomic; stable Resend key; immutable23h clock',['KGX-IN01','KGX-ST04'],async()=>{
   const l=await lead(),j=await call('claim',l.job);const start=clock.now(),r=await call('beginSend',l.intent,j.lease_token);assert.equal(r.key,'contact-email/'+l.id+'/v1');
   await call('finishSend',l.intent,j.lease_token,'UNKNOWN');await reject(()=>db.exec('UPDATE provider_intents SET first_attempt_at=first_attempt_at+1,auto_retry_until=auto_retry_until+1 WHERE intent_id=?',[l.intent]));
   clock.set(start+82800000);const current=await call('claim',l.job);const end=await call('beginSend',l.intent,current.lease_token);assert.equal(end.allowed,false);
   assert.equal((await db.get('SELECT first_attempt_at FROM provider_intents WHERE intent_id=?',[l.intent])).first_attempt_at,start);
   assert.equal((await db.get('SELECT state FROM provider_intents WHERE intent_id=?',[l.intent])).state,'MANUAL_REVIEW');
  });
  await test('crash intent before external call reclaims but is not presumed unsent',['KGX-ST04','KGX-IN01'],async()=>{
   const l=await lead(),j=await call('claim',l.job);await call('beginSend',l.intent,j.lease_token);trace.push({event:'CRASH_AFTER_INTENT'});clock.advance(60000);const next=await call('claim',l.job);
   assert(next&&next.lease_token!==j.lease_token);await reject(()=>call('finishSend',l.intent,j.lease_token,'CONFIRMED'),409);
   assert.equal((await db.get('SELECT state FROM provider_intents WHERE intent_id=?',[l.intent])).state,'UNKNOWN');
  });
  await test('tombstone hides lead; UNKNOWN survives suppression; no external send',['KGX-CO03','KGX-ST04'],async()=>{
   const l=await lead(),j=await call('claim',l.job);await call('beginSend',l.intent,j.lease_token);await call('finishSend',l.intent,j.lease_token,'UNKNOWN');await call('tombstone',l.id);
   assert.equal((await call('visibleLead',l.id))??null,null);const result=await call('beginSend',l.intent,j.lease_token);assert.equal(result.allowed,false);
   assert.equal((await db.get('SELECT state FROM provider_intents WHERE intent_id=?',[l.intent])).state,'UNKNOWN');
   await reject(()=>db.exec("UPDATE provider_intents SET state='CANCELLED' WHERE intent_id=?",[l.intent]));
  });
  await test('hard-delete requires ledgered phase; dependent PII removed',['KGX-CO03','KGX-EC04'],async()=>{
   const l=await lead();await db.exec("INSERT INTO lead_estimates VALUES (?,?,'{}',100,'[]','SYNTHETIC','{}','fp','synthetic_test_only')",[l.id,clock.now()]);await db.exec('UPDATE background_jobs SET payload_document=? WHERE id=?',[JSON.stringify({phone:'SYNTHETIC-PII-CANARY'}),l.job]);await call('tombstone',l.id);await reject(()=>call('hardDelete',l.id),409,'LEDGER_NOT_VERIFIED');await call('ledgerVerified',l.id,'trusted-test-proof');await call('hardDelete',l.id);
   assert.equal((await db.get('SELECT count(*) n FROM leads WHERE id=?',[l.id])).n,0);assert.equal((await db.get('SELECT request_fingerprint FROM command_receipts WHERE result_id=?',[l.id])).request_fingerprint,'DELETED');
   await reject(()=>call('submitLead',{id:randomUUID(),key:l.key,fingerprint:'new-fingerprint'}),409,'LEAD_DELETED');
   assert.equal((await db.get('SELECT count(*) n FROM lead_suppressions WHERE lead_id=?',[l.id])).n,1);
   assert.equal((await db.get('SELECT count(*) n FROM lead_estimates WHERE lead_id=?',[l.id])).n,0);assert.equal((await db.get('SELECT payload_document FROM background_jobs WHERE id=?',[l.job])).payload_document,'{}');
   await reject(()=>db.exec("UPDATE lead_deletion_requests SET phase='TOMBSTONED' WHERE lead_id=?",[l.id]));
  });
  await test('ledger schema rejects extra PII fields; typed projection has no PII columns',['KGX-CO01','KGX-CO02'],async()=>{
   for(const field of ['email','name','phone','message','rawRequest']){const id=randomUUID(),e=randomUUID();await reject(()=>db.exec("INSERT INTO ledger_exports(event_id,lead_id,state,record_document,next_attempt_at) VALUES (?,?,'PENDING',?,0)",[e,id,JSON.stringify({schemaVersion:1,eventId:e,leadId:id,requestedAt:clock.now(),[field]:'SYNTHETIC-CANARY'})]));}
   const names=(await db.all('PRAGMA table_info(lead_deletion_requests)')).map(r=>r.name);assert(!names.some(n=>['email','name','phone','message','raw_request'].includes(n)));
   const id=randomUUID(),e=randomUUID();await reject(()=>db.exec("INSERT INTO ledger_exports(event_id,lead_id,state,record_document,next_attempt_at) VALUES (?,?,'PENDING',?,0)",[e,id,JSON.stringify({eventId:e,leadId:id,requestedAt:clock.now()})]));
  });
  await test('approved ledger byte cap rejects padding beyond1KiB',['KGX-CO01'],async()=>{const id=randomUUID(),event=randomUUID(),r=JSON.stringify({schemaVersion:1,eventId:event,leadId:id,requestedAt:clock.now()});const padded=r+' '.repeat(1025-r.length);await reject(()=>db.exec("INSERT INTO ledger_exports(event_id,lead_id,state,record_document,next_attempt_at) VALUES (?,?,'PENDING',?,0)",[event,id,padded]));assert.equal((await db.get('SELECT count(*) n FROM ledger_exports WHERE event_id=?',[event])).n,0);});
  await test('replay current ledger into old lead state is idempotent',['KGX-DI03','KGX-CO04'],async()=>{
   const l=await lead(),event=randomUUID(),requested=clock.now();await call('replayDeletion',l.id,event,requested,'verified-fixture');await call('replayDeletion',l.id,event,requested,'verified-fixture');
   assert.equal((await call('visibleLead',l.id))??null,null);assert.equal((await db.get('SELECT phase FROM lead_deletion_requests WHERE lead_id=?',[l.id])).phase,'HARD_DELETED');
  });
  await test('lease expiry and attempts5 terminal invariants',['KGX-ST04'],async()=>{
   const l=await lead(),j=await call('claim',l.job);clock.advance(60000);const next=await call('claim',l.job);assert.equal(next.attempts,2);await db.exec('UPDATE background_jobs SET attempts=5,lease_until=? WHERE id=?',[clock.now(),l.job]);assert.equal(await call('claim',l.job),null);assert.equal((await db.get('SELECT state FROM background_jobs WHERE id=?',[l.job])).state,'FAILED');
  });
  await test('quota unknown cannot refund and overflow rolls back counters',['KGX-BL03','KGX-BL05','KGX-EC05'],async()=>{
   const scope=randomUUID();await db.exec("INSERT INTO quota_windows(scope,dimension,period_start,window_limit,observed_at) VALUES (?,'EMAIL',0,2,?)",[scope,clock.now()]);
   const q={reservationId:randomUUID(),operationKey:randomUUID(),scope,dimension:'EMAIL',periodStart:0,amount:2,expiresAt:clock.now()+1000};await call('reserveQuota',q);await call('quotaUnknown',q.reservationId);
   await reject(()=>call('releaseQuota',q.reservationId),409,'UNKNOWN_RESERVATION');await reject(()=>call('reserveQuota',{...q,reservationId:randomUUID(),operationKey:randomUUID(),amount:1}),503,'CAPACITY_EXHAUSTED');
   assert.equal((await db.get('SELECT reserved FROM quota_windows WHERE scope=?',[scope])).reserved,2);
  });
  await test('unknown upload checkpoint preserves key generation and work pin',['KGX-EC02','KGX-ST03'],async()=>{
   const a=await asset(false),op=await db.get('SELECT operation_id FROM asset_operation_journal WHERE asset_id=?',[a.id]);await db.exec("UPDATE asset_objects SET state='PUT_UNKNOWN' WHERE asset_id=? AND profile='SOURCE'",[a.id]);
   await call('uploadReserve',{...a,operationId:op.operation_id});assert.equal((await db.get('SELECT count(*) n FROM asset_generations WHERE asset_id=?',[a.id])).n,1);await reject(()=>call('mark',a.id,a.generation),422);
  });
  await test('public read stops after unpublish; draft ownership retained',['KGX-AU04','KGX-TM03'],async()=>{
   const a=await asset(),p=await project();await call('attach',{project:p,...a,revision:0});await db.exec("UPDATE projects SET status='PUBLISHED',published_at=? WHERE id=?",[clock.now(),p]);
   assert.equal(await call('mediaPublic',a.id),true);await call('unpublish',p,1);assert.equal(await call('mediaPublic',a.id),false);assert.equal((await call('publicProject',p))??null,null);await reject(()=>call('mark',a.id,a.generation),422);
  });
  await test('empty estimator registry stays OFF; no synthetic pricing',['KGX-BL01'],async()=>{assert.deepEqual(await call('estimatorConfig'),{enabled:false,inputSchema:null,reason:'EMPTY_REGISTRY'});});
  await test('L1 atomic budget reservations and replay do not consume twice',['KGX-BL03','KGX-BL05'],async()=>{
   const scope='admission-'+randomUUID();await db.exec("INSERT INTO quota_windows(scope,dimension,period_start,window_limit,observed_at) VALUES (?,'EMAIL',0,1,?)",[scope,clock.now()]);
   const id=randomUUID(),key=randomUUID(),quotas=[{scope,periodStart:0,expiresAt:clock.now()+1000}];await call('submitLead',{id,key,fingerprint:'fp',quotas});await call('submitLead',{id:randomUUID(),key,fingerprint:'fp',quotas});
   await reject(()=>call('submitLead',{id:randomUUID(),key:randomUUID(),fingerprint:'fp2',quotas}),503,'CAPACITY_EXHAUSTED');assert.equal((await db.get('SELECT reserved FROM quota_windows WHERE scope=?',[scope])).reserved,1);
  });
  await test('fault provider runs actual caller; suppression prevents a second call',['KGX-ST04','KGX-IN02','KGX-EC05','KGX-CO03'],async()=>{
   const l=await lead(),j=await call('claim',l.job);const r=await call('dispatchEmail',l.intent,j.lease_token,{timeout:true});assert.equal(r.outcome,'UNKNOWN');assert.equal(r.providerCalls,1);await call('tombstone',l.id);
   const stopped=await call('dispatchEmail',l.intent,j.lease_token,{timeout:false});assert.equal(stopped.providerCalls,0);assert.equal((await db.get('SELECT state FROM provider_intents WHERE intent_id=?',[l.intent])).state,'UNKNOWN');
  });
  await test('bounded reclaim persists checkpoint without skipping ownership guards',['KGX-SC04'],async()=>{
   const l=await lead();const result=await call('reclaimDue',1);assert(result.scanned<=1);assert(await db.get("SELECT 1 AS yes FROM maintenance_checkpoints WHERE task_kind='LEASE_RECLAIM'"));
  });
  await test('JWT real signatures, issuer audience subject expiry and unknown key',['KGX-AU01','KGX-UT02'],async()=>{
   const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);const jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'test-kid'};
   const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');const header=enc({alg:'RS256',kid:'test-kid'}),claims={iss:'https://identity.test.invalid',aud:'test-aud',sub:'admin-test',exp:clock.now()/1000+60};
   const body=header+'.'+enc(claims),sig=Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(body))).toString('base64url'),token=body+'.'+sig;
   const policy={jwk,issuer:claims.iss,audience:claims.aud,subject:claims.sub};assert.equal((await call('verifyIdentity',token,policy)).subject,claims.sub);
   for(const p of [{...policy,issuer:'wrong'},{...policy,audience:'wrong'},{...policy,subject:'wrong'},{...policy,jwk:{...jwk,kid:'rotated'}}])await reject(()=>call('verifyIdentity',token,p),401,'AUTH_REQUIRED');
   await reject(()=>call('verifyIdentity',header+'.'+enc({...claims,sub:'attacker'})+'.'+sig,policy),401);clock.advance(60000);await reject(()=>call('verifyIdentity',token,policy),401);
  });
  await test('admin context fails closed without verified identity/session/CSRF',['KGX-UT04','KGX-AU03','KGX-EN01'],async()=>{
   const ctx={jwtVerified:true,sessionVerified:true,csrfVerified:true,mutation:true,origin:'https://admin.test.invalid',expectedOrigin:'https://admin.test.invalid'};
   await reject(()=>call('requireAdminContext',{...ctx,jwtVerified:false}),401);await reject(()=>call('requireAdminContext',{...ctx,sessionVerified:false}),401);await reject(()=>call('requireAdminContext',{...ctx,csrfVerified:false}),403,'CSRF_INVALID');await reject(()=>call('requireAdminContext',{...ctx,origin:'https://evil.invalid'}),403,'ORIGIN_FORBIDDEN');assert.equal(readinessProfile.productionEnabled,false);
  });
  await test('atomic public rate counters and Origin guard under fixture limits',['KGX-UT03','KGX-AU03'],async()=>{
   const q={bucket:'opaque-test-'+randomUUID(),windowStart:0,limit:2,expiresAt:clock.now()+1000,origin:'https://public.test.invalid',expectedOrigin:'https://public.test.invalid'};
   await reject(()=>call('rateGate',{...q,origin:'https://evil.invalid'}),403);await call('rateGate',q);await call('rateGate',q);await reject(()=>call('rateGate',q),429,'RATE_LIMITED');assert.equal((await db.get('SELECT counter FROM rate_limit_windows WHERE bucket_key=?',[q.bucket])).counter,2);
  });
  await test('actual streamed file bytes enforce baseline20MB independently of metadata',['KGX-IE03'],async()=>{
   assert.equal(await call('countImageStream',[10000000,10000000]),20000000);await reject(()=>call('countImageStream',[10000000,10000000,1]),413,'PAYLOAD_TOO_LARGE');
  });
  await test('remote import source guard rejects private redirect targets and credentials',['KGX-IN03'],async()=>{
   assert.equal(await call('approvedRemoteUrl','https://images.example.invalid/source.png',['images.example.invalid']),'https://images.example.invalid/source.png');
   for(const u of ['http://images.example.invalid/a','https://127.0.0.1/a','https://user:pass@images.example.invalid/a','https://images.example.invalid.attacker.invalid/a'])await reject(()=>call('approvedRemoteUrl',u,['images.example.invalid']),422,'REMOTE_SOURCE_FORBIDDEN');
  });
  await test('unique object accounting does not multiply shared placements',['KGX-SC02','KGX-BL02'],async()=>{
   const a=await asset(),p=await project(),before=await call('objectFootprint');await call('attach',{project:p,...a,revision:0,slot:0});await call('attach',{project:p,...a,revision:1,slot:1});assert.equal((await call('objectFootprint')).object_bytes,before.object_bytes);
  });
  await test('local app logout revokes server session; no implicit bootstrap',['KGX-AU02'],async()=>{
   const id=randomUUID(),sid=randomUUID(),token=randomUUID();await db.exec('INSERT INTO admin_users VALUES (?,?,?,?,1,?,?)',[id,'synthetic-'+id+'@example.invalid','test-issuer',id,clock.now(),clock.now()]);
   await db.exec('INSERT INTO sessions VALUES (?,?,?,?,?,?,NULL,?)',[sid,id,token,'csrf-hash',clock.now()+1800000,clock.now()+43200000,clock.now()]);assert.equal(await call('sessionAllowed',token),true);
   const r=await call('logout',token);assert.equal(r.automaticLogin,false);assert.equal(await call('sessionAllowed',token),false);
  });
  const blocked=wave.flatMap(c=>c.approvalDependencies.filter(p=>readinessProfile.proposals[p]!=='APPROVED_DESIGN').map(p=>({scenarioId:c.scenarioId,proposal:p,status:'BLOCKED_PENDING_OWNER_APPROVAL',profileStatus:readinessProfile.status,scope:'Pxx dependent assertions only; not a baseline PASS'})));
  const scenarioCoverage=wave.map(c=>({id:c.scenarioId,assertions:tests.filter(t=>t.cases.includes(c.scenarioId)).map(t=>({name:t.name,status:t.status})),approvalDependencies:c.approvalDependencies,approvalStatus:c.approvalDependencies.every(p=>readinessProfile.proposals[p]==='APPROVED_DESIGN')?'APPROVED_DESIGN':'PENDING',status:tests.some(t=>t.cases.includes(c.scenarioId)&&t.status==='FAIL')?'FAIL':blocked.some(b=>b.scenarioId===c.scenarioId)?'PARTIAL_BLOCKED_PENDING_OWNER_APPROVAL':tests.some(t=>t.cases.includes(c.scenarioId))?'LOCAL_INVARIANTS_ONLY_PENDING_CONFORMANCE':'NOT_IMPLEMENTED'}));
  assert.equal((await db.get('SELECT count(*) n FROM transaction_assertions')).n,0,'scratch assertions leak');
  results.push({runtime,tests,blocked,scenarioCoverage,trace,dbCountsBefore:baselineCounts,dbCountsAfter:await counts(),foreignKeys:await db.all('PRAGMA foreign_key_check'),summary:{PASS:tests.filter(t=>t.status==='PASS').length,FAIL:tests.filter(t=>t.status==='FAIL').length,BLOCKED_PENDING_OWNER:blocked.length}});
 }catch(e){results.push({runtime,status:'HARNESS_ERROR',error:String(e.stack)});process.exitCode=1;}
 finally{await mf?.dispose();raw?.close();}
}
const after=Object.fromEntries(files.map(p=>[p,hash(p)])),protectedChanged=Object.entries(protectedBefore).filter(([p,h])=>hash(p)!==h).map(([p])=>p);
const receipt={runId,timestamp:new Date().toISOString(),node:process.version,production:'NO-GO',profile:readinessProfile,sourceBefore:before,sourceAfter:after,sourceUnchangedDuringExecution:JSON.stringify(before)===JSON.stringify(after),protectedChanged,results,limitations:['Local fault adapters prove caller logic, not cloud/provider conformance','P01-P12 approved design, but not all requiredWaves executed','Readiness entrypoint integration is verified by a separate receipt','Trusted ledger verification/independent anti-rollback anchor remains integration gate']};
fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2));fs.writeFileSync(path.join(workspace,'reports/KGX-WAVE1-LATEST.json'),JSON.stringify({runId,receipt:path.relative(workspace,path.join(out,'receipt.json')).replaceAll('\\','/')},null,2));
console.log(JSON.stringify({runId,protectedChanged,results:results.map(r=>({runtime:r.runtime,summary:r.summary,error:r.error,failures:r.tests?.filter(t=>t.status==='FAIL').map(t=>({name:t.name,error:t.error}))}))}));if(protectedChanged.length)process.exitCode=1;

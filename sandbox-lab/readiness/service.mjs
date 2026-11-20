// Persistence commands shared by Node and Workers. External side effects are injected IO.
import {readinessProfile} from './profile.mjs';
export class DomainError extends Error {constructor(status,code,details=null){super(code);this.status=status;this.code=code;this.details=details;if(details?.retryAfter!==undefined)this.retryAfter=details.retryAfter;}}
const day=86400000;
export class ReadinessService {
 constructor(db,clock){this.db=db;this.clock=clock;}
 now(){return this.clock.now();}
 async plan(code,pred,args,statements,status=409){
  const op=crypto.randomUUID();
  try{return await this.db.batch([
   ['INSERT INTO transaction_assertions(operation_id,assertion_key,ok) SELECT ?,?,CASE WHEN '+pred+' THEN 1 ELSE 0 END',[op,code,...args]],
   ...statements,['DELETE FROM transaction_assertions WHERE operation_id=?',[op]]
  ]);}catch(e){if(/CHECK constraint|constraint failed|CHECK_CONSTRAINT|MEDIA_REFERENCE_INVALID|GENERATION_IMMUTABLE/i.test(String(e)))throw new DomainError(status,code);throw e;}
 }
 async uploadReserve({id,generation,operationId,bytes=0}){
  const prior=await this.db.get('SELECT asset_id,generation FROM asset_operation_journal WHERE operation_id=?',[operationId]);
  if(prior){if(prior.asset_id!==id||prior.generation!==generation)throw new DomainError(409,'IDEMPOTENCY_PAYLOAD_CONFLICT');return prior;}
  const key=`media/${id}/${generation}/`,now=this.now();
  await this.plan('MEDIA_REFERENCE_INVALID','NOT EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=?)',[id],[
   ["INSERT INTO media_assets(id,source_kind,private_source_key,original_filename,default_alt,status,revision,created_at,updated_at) VALUES (?,'UPLOAD',?,'private-upload','', 'PENDING',0,?,?)",[id,key+'source',now,now]],
   ["INSERT INTO asset_generations(asset_id,generation) VALUES (?,?)",[id,generation]],
   ...['SOURCE','w480','w960','w1600','w2400'].map(p=>["INSERT INTO asset_objects(asset_id,generation,profile,object_key,state) VALUES (?,?,?,?,'RESERVED')",[id,generation,p,key+(p==='SOURCE'?'source':p+'.webp')]]),
   ["INSERT INTO asset_operation_journal(operation_id,fingerprint,asset_id,generation,stage,reserved_bytes) VALUES (?,?,?,?,'RESERVED',?)",[operationId,id+':'+generation,id,generation,bytes]],
   ["INSERT INTO asset_work_pins VALUES (?,?,'UPLOAD',?,?)",[id,generation,operationId,now+120000]]
  ],422);return{id,generation};
 }
 async checkpointObject(id,generation,profile,checksum,bytes){
  await this.plan('MEDIA_REFERENCE_INVALID',"EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=? AND generation=? AND lifecycle='ACTIVE')",[id,generation],[
   ["UPDATE asset_objects SET state='VERIFIED',checksum=?,actual_bytes=? WHERE asset_id=? AND generation=? AND profile=? AND state IN ('RESERVED','PUT_UNKNOWN','VERIFIED')",[checksum,bytes,id,generation,profile]]
  ],422);
 }
 async ready(id,generation){await this.plan('MEDIA_NOT_READY',"EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=? AND generation=? AND lifecycle='ACTIVE') AND (SELECT count(*) FROM asset_objects WHERE asset_id=? AND generation=? AND state='VERIFIED')=5",[id,generation,id,generation],[
  ["UPDATE media_assets SET status='READY',updated_at=? WHERE id=?",[this.now(),id]],
  ["UPDATE asset_operation_journal SET stage='READY' WHERE asset_id=? AND generation=?",[id,generation]],
  ['DELETE FROM asset_work_pins WHERE asset_id=? AND generation=?',[id,generation]]
 ],422);}
 async attach({project,id,generation,revision,slot=0}){
  const mediaAssertion=crypto.randomUUID(),placementAssertion=crypto.randomUUID();
  // Error priority is revalidated inside the write batch; preliminary reads are hints only.
  const a=await this.db.get('SELECT lifecycle FROM asset_generations WHERE asset_id=? AND generation=?',[id,generation]);
  if(!a||a.lifecycle!=='ACTIVE')throw new DomainError(422,'MEDIA_REFERENCE_INVALID');
  const m=await this.db.get('SELECT status FROM media_assets WHERE id=?',[id]);if(m?.status!=='READY')throw new DomainError(422,'MEDIA_NOT_READY');
  const existing=await this.db.get("SELECT 1 AS yes FROM project_media WHERE project_id=? AND usage='GALLERY' AND sort_order=?",[project,slot]);
  const size=await this.db.get("SELECT count(*) AS n FROM project_media WHERE project_id=?",[project]);
  if(!existing&&size.n>=200)throw new DomainError(422,'VALIDATION_FAILED');
  try{await this.plan('REVISION_CONFLICT',"EXISTS(SELECT 1 FROM projects WHERE id=? AND revision=?)",[project,revision],[
   ["INSERT INTO transaction_assertions SELECT ?, 'media_active', CASE WHEN EXISTS(SELECT 1 FROM asset_generations g JOIN media_assets m ON m.id=g.asset_id WHERE g.asset_id=? AND g.generation=? AND g.lifecycle='ACTIVE' AND m.status='READY') THEN 1 ELSE 0 END",[mediaAssertion,id,generation]],
   ["DELETE FROM project_media WHERE project_id=? AND usage='GALLERY' AND sort_order=?",[project,slot]],
   ["INSERT INTO transaction_assertions SELECT ?, 'placements', CASE WHEN (SELECT count(*) FROM project_media WHERE project_id=?)<200 THEN 1 ELSE 0 END",[placementAssertion,project]],
   ["INSERT INTO project_media VALUES (?,?,?,'GALLERY',?,'Synthetic alt')",[crypto.randomUUID(),project,id,slot]],
   ['UPDATE projects SET revision=revision+1 WHERE id=?',[project]],
   ["DELETE FROM gc_candidates WHERE asset_id=? AND generation=? AND phase='MARKED'",[id,generation]],
   ['UPDATE asset_generations SET unreferenced_since=NULL,eligible_after=NULL WHERE asset_id=? AND generation=?',[id,generation]],
   // Assertions are transaction-local scratch; no concurrent batch can observe them.
   ['DELETE FROM transaction_assertions WHERE operation_id IN (?,?)',[mediaAssertion,placementAssertion]]
  ]);}catch(e){
   const current=await this.db.get('SELECT lifecycle FROM asset_generations WHERE asset_id=? AND generation=?',[id,generation]);
   if(current?.lifecycle!=='ACTIVE')throw new DomainError(422,'MEDIA_REFERENCE_INVALID');
   throw e;
  }
 }
 refs(id,generation){return{sql:"NOT EXISTS(SELECT 1 FROM project_media WHERE media_id=?) AND NOT EXISTS(SELECT 1 FROM homepage_media_refs WHERE media_id=?) AND NOT EXISTS(SELECT 1 FROM asset_work_pins WHERE asset_id=? AND generation=?) AND NOT EXISTS(SELECT 1 FROM backup_asset_pins p JOIN readiness_backup_sets b ON b.set_id=p.set_id WHERE p.asset_id=? AND p.generation=? AND b.state!='DELETED')",args:[id,id,id,generation,id,generation]};}
 async mark(id,generation){const r=this.refs(id,generation),n=this.now();await this.plan('MEDIA_REFERENCE_INVALID',"EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=? AND generation=? AND lifecycle='ACTIVE') AND "+r.sql,[id,generation,...r.args],[
  ['UPDATE asset_generations SET unreferenced_since=coalesce(unreferenced_since,?),eligible_after=coalesce(eligible_after,?) WHERE asset_id=? AND generation=?',[n,n+7*day,id,generation]],
  ["INSERT INTO gc_candidates(asset_id,generation,eligible_after,phase) SELECT asset_id,generation,eligible_after,'MARKED' FROM asset_generations WHERE asset_id=? AND generation=? ON CONFLICT(asset_id,generation) DO NOTHING",[id,generation]]
 ],422);}
 async sweep(id,generation){const r=this.refs(id,generation),token=crypto.randomUUID(),n=this.now();await this.plan('LEASE_LOST',"EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=? AND generation=? AND ((lifecycle='ACTIVE' AND eligible_after<=?) OR (lifecycle='DELETING' AND delete_lease_until<=?))) AND "+r.sql,[id,generation,n,n,...r.args],[
  ["UPDATE asset_generations SET lifecycle='DELETING',delete_token=?,delete_lease_until=?,delete_started_at=coalesce(delete_started_at,?),revision=revision+1 WHERE asset_id=? AND generation=?",[token,n+60000,n,id,generation]],
  ["UPDATE gc_candidates SET phase='DELETING',lease_token=?,lease_until=?,attempts=attempts+1 WHERE asset_id=? AND generation=?",[token,n+60000,id,generation]]
 ]);return token;}
 async absent(id,generation,profile,token){await this.plan('LEASE_LOST',"EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=? AND generation=? AND lifecycle='DELETING' AND delete_token=? AND delete_lease_until>?)",[id,generation,token,this.now()],[
  ["UPDATE asset_objects SET state='ABSENT' WHERE asset_id=? AND generation=? AND profile=?",[id,generation,profile]]
 ]);}
 async gcObject(id,generation,profile,token,store){
  const row=await this.db.get('SELECT object_key FROM asset_objects WHERE asset_id=? AND generation=? AND profile=?',[id,generation,profile]);
  const owner=await this.db.get("SELECT 1 AS yes FROM asset_generations WHERE asset_id=? AND generation=? AND lifecycle='DELETING' AND delete_token=? AND delete_lease_until>?",[id,generation,token,this.now()]);
  if(!row||!owner)throw new DomainError(409,'LEASE_LOST');
  try{await store.delete(row.object_key);}catch{/* Timeout may have committed; reconcile exact key. */}
  try{const headResult=await store.head(row.object_key);if(headResult&&headResult.present!==false)return{outcome:'PRESENT'};}catch{
   await this.plan('LEASE_LOST',"EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=? AND generation=? AND delete_token=? AND delete_lease_until>?)",[id,generation,token,this.now()],[
    ["UPDATE asset_objects SET state='DELETE_UNKNOWN' WHERE asset_id=? AND generation=? AND profile=? AND state!='ABSENT'",[id,generation,profile]]
   ]);return{outcome:'UNKNOWN'};
  }
  await this.absent(id,generation,profile,token);return{outcome:'ABSENT'};
 }
 async finalize(id,generation,token){const r=this.refs(id,generation);await this.plan('LEASE_LOST',"EXISTS(SELECT 1 FROM asset_generations WHERE asset_id=? AND generation=? AND lifecycle='DELETING' AND delete_token=? AND delete_lease_until>?) AND NOT EXISTS(SELECT 1 FROM asset_objects WHERE asset_id=? AND generation=? AND state!='ABSENT') AND "+r.sql,[id,generation,token,this.now(),id,generation,...r.args],[
  ['DELETE FROM media_variants WHERE media_id=?',[id]],['DELETE FROM media_assets WHERE id=?',[id]],
  ["UPDATE asset_generations SET lifecycle='DELETED',deleted_at=? WHERE asset_id=? AND generation=?",[this.now(),id,generation]],
  ["UPDATE gc_candidates SET phase='DONE' WHERE asset_id=? AND generation=?",[id,generation]]
 ]);}
 async submitLead({id,key,fingerprint,name='Synthetic',phone='+84901234567',quotas=[],admission=null}){
  const deleted=await this.db.get("SELECT 1 AS yes FROM command_receipts WHERE scope='LEAD' AND idempotency_key=? AND request_fingerprint='DELETED'",[key]);
  if(deleted||await this.db.get('SELECT 1 AS yes FROM lead_suppressions WHERE lead_id=?',[id]))throw new DomainError(409,'LEAD_DELETED');
  const old=await this.db.get('SELECT id,request_fingerprint FROM leads WHERE idempotency_key=?',[key]);if(old){if(old.request_fingerprint!==fingerprint)throw new DomainError(409,'IDEMPOTENCY_PAYLOAD_CONFLICT');return old.id;}
  const job=crypto.randomUUID(),intent=crypto.randomUUID(),now=this.now(),quotaAssertions=[];
  const payloadDigest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({receipt:id,leadId:id,templateVersion:'v1'}))))).map(b=>b.toString(16).padStart(2,'0')).join('');
  const quotaStatements=quotas.flatMap(q=>{const op=crypto.randomUUID();quotaAssertions.push(op);return[
   ['INSERT INTO transaction_assertions SELECT ?,\'quota_admission\',CASE WHEN EXISTS(SELECT 1 FROM quota_windows WHERE scope=? AND dimension=\'EMAIL\' AND period_start=? AND reserved+charged+1<=window_limit AND (? IS NULL OR observed_at>=?) AND (? IS NULL OR observed_at<=?) AND (? IS NULL OR window_limit<=?)) THEN 1 ELSE 0 END',[op,q.scope,q.periodStart,q.freshAfter??null,q.freshAfter??null,q.notFuture??null,q.notFuture??null,q.maxLimit??null,q.maxLimit??null]],
   ["UPDATE quota_windows SET reserved=reserved+1,revision=revision+1 WHERE scope=? AND dimension='EMAIL' AND period_start=?",[q.scope,q.periodStart]],
   ["INSERT INTO quota_reservations VALUES (?,?,?,'EMAIL',?,'RESERVED',1,?)",[crypto.randomUUID(),'contact-email/'+id+'/v1',q.scope,q.periodStart,q.expiresAt]]
  ];});
  const admissionOp=crypto.randomUUID();
  try{await this.plan('IDEMPOTENCY_PAYLOAD_CONFLICT','NOT EXISTS(SELECT 1 FROM leads WHERE idempotency_key=?) AND NOT EXISTS(SELECT 1 FROM lead_suppressions WHERE lead_id=?)',[key,id],[
   ...(admission?[["INSERT INTO transaction_assertions SELECT ?,'admission',CASE WHEN (SELECT count(*) FROM provider_intents WHERE state IN ('PREPARED','CALL_STARTED','UNKNOWN') AND dispatch_suppressed_at IS NULL)<? AND NOT EXISTS(SELECT 1 FROM provider_intents p JOIN background_jobs j ON j.id=p.job_id WHERE p.state='PREPARED' AND p.dispatch_suppressed_at IS NULL AND j.created_at<?) THEN 1 ELSE 0 END",[admissionOp,admission.maxPending,admission.oldestAllowed]]]:[]),
   ...quotaStatements,
   ["INSERT INTO leads(id,public_receipt_code,idempotency_key,request_fingerprint,name,phone_normalized,status,revision,created_at) VALUES (?,?,?,?,?,?,'NEW',0,?)",[id,id,key,fingerprint,name,phone,now]],
   ["INSERT INTO background_jobs(id,job_type,aggregate_id,dedupe_key,payload_document,state,attempts,next_attempt_at,created_at) VALUES (?,'CONTACT_EMAIL',?,?,'{}','PENDING',0,?,?)",[job,id,'contact-email:'+id,now,now]],
   ["INSERT INTO provider_intents(intent_id,job_id,provider,operation_kind,aggregate_id,operation_key,payload_version,payload_digest,template_version,state) VALUES (?,?,'RESEND','CONTACT_EMAIL',?,?,1,?,'v1','PREPARED')",[intent,job,id,'contact-email/'+id+'/v1',payloadDigest]],
   ["INSERT INTO job_outbox_checkpoints(job_id,handler_version,step,current_intent_id) VALUES (?,1,'PREPARED',?)",[job,intent]],
   ["INSERT INTO command_receipts VALUES ('LEAD',?,?,?,?)",[key,fingerprint,id,now]],
   ...quotaAssertions.map(op=>['DELETE FROM transaction_assertions WHERE operation_id=?',[op]]),['DELETE FROM transaction_assertions WHERE operation_id=?',[admissionOp]]
  ]);}catch(e){
   const replay=await this.db.get('SELECT id,request_fingerprint FROM leads WHERE idempotency_key=?',[key]);if(replay){if(replay.request_fingerprint===fingerprint)return replay.id;throw new DomainError(409,'IDEMPOTENCY_PAYLOAD_CONFLICT');}
   for(const q of quotas){const w=await this.db.get("SELECT reserved,charged,window_limit,observed_at FROM quota_windows WHERE scope=? AND dimension='EMAIL' AND period_start=?",[q.scope,q.periodStart]);if(!w||w.reserved+w.charged+1>w.window_limit||(q.freshAfter!=null&&w.observed_at<q.freshAfter)||(q.notFuture!=null&&w.observed_at>q.notFuture)||(q.maxLimit!=null&&w.window_limit>q.maxLimit))throw new DomainError(503,'CAPACITY_EXHAUSTED');}
   if(admission){const q=await this.db.get("SELECT count(*) AS n,min(CASE WHEN p.state='PREPARED' THEN j.created_at ELSE NULL END) AS oldest FROM provider_intents p JOIN background_jobs j ON j.id=p.job_id WHERE p.state IN ('PREPARED','CALL_STARTED','UNKNOWN') AND p.dispatch_suppressed_at IS NULL",[]);if(q.n>=admission.maxPending||(q.oldest!==null&&q.oldest<admission.oldestAllowed))throw new DomainError(503,'CAPACITY_EXHAUSTED');}
   throw e;
  }return id;
 }
 async claim(job){const n=this.now(),token=crypto.randomUUID();await this.db.batch([
  ["UPDATE provider_attempts SET outcome='UNKNOWN' WHERE outcome='STARTED' AND intent_id IN (SELECT p.intent_id FROM provider_intents p JOIN background_jobs j ON j.id=p.job_id WHERE j.id=? AND j.state='RUNNING' AND j.lease_until<=?)",[job,n]],
  ["UPDATE provider_intents SET state='UNKNOWN' WHERE state='CALL_STARTED' AND job_id IN (SELECT id FROM background_jobs WHERE id=? AND state='RUNNING' AND lease_until<=?)",[job,n]],
  ["UPDATE background_jobs SET state='FAILED',completed_at=?,lease_token=NULL,lease_until=NULL WHERE id=? AND attempts>=5 AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at<=?) OR (state='RUNNING' AND lease_until<=?))",[n,job,n,n]],
  ["UPDATE background_jobs SET state='RUNNING',lease_token=?,lease_until=?,attempts=attempts+1 WHERE id=? AND attempts<5 AND ((state IN ('PENDING','RETRY_WAIT') AND next_attempt_at<=?) OR (state='RUNNING' AND lease_until<=?))",[token,n+60000,job,n,n]]
 ]);const row=await this.db.get('SELECT * FROM background_jobs WHERE id=?',[job]);return row?.lease_token===token?row:null;}
 async reclaimDue(limit){if(!Number.isSafeInteger(limit)||limit<1)throw new DomainError(422,'VALIDATION_FAILED');const rows=await this.db.all("SELECT id FROM background_jobs WHERE (state='RUNNING' AND lease_until<=?) OR (state IN ('PENDING','RETRY_WAIT') AND next_attempt_at<=?) ORDER BY created_at,id LIMIT ?",[this.now(),this.now(),limit]);const claimed=[];for(const r of rows){const j=await this.claim(r.id);if(j)claimed.push(j.id);}await this.db.batch([["INSERT INTO maintenance_checkpoints(task_kind,cursor_key,schema_version,updated_at) VALUES ('LEASE_RECLAIM',?,1,?) ON CONFLICT(task_kind) DO UPDATE SET cursor_key=excluded.cursor_key,updated_at=excluded.updated_at",[rows.at(-1)?.id??null,this.now()]]]);return{scanned:rows.length,claimed};}
 async beginSend(intent,token,options={}){let n=this.now();const row=await this.db.get('SELECT * FROM provider_intents WHERE intent_id=?',[intent]);
  if(!row)throw new DomainError(404,'NOT_FOUND');
  if(['CONFIRMED','PERMANENT_FAILURE','MANUAL_REVIEW','CANCELLED'].includes(row.state))return{allowed:false,reason:'TERMINAL'};
  const suppressed=await this.db.get('SELECT 1 AS yes FROM lead_suppressions WHERE lead_id=?',[row.aggregate_id]);
  n=this.now();
  if(suppressed||(row.auto_retry_until!==null&&n>=row.auto_retry_until)){
   await this.db.batch([["UPDATE provider_intents SET state=CASE WHEN state='UNKNOWN' AND ?=1 THEN 'UNKNOWN' WHEN state='PREPARED' AND ?=1 THEN 'CANCELLED' ELSE 'MANUAL_REVIEW' END,dispatch_suppressed_at=CASE WHEN ?=1 THEN ? ELSE dispatch_suppressed_at END,revision=revision+1 WHERE intent_id=? AND revision=? AND state IN ('PREPARED','CALL_STARTED','UNKNOWN') AND EXISTS(SELECT 1 FROM background_jobs j WHERE j.id=provider_intents.job_id AND j.state='RUNNING' AND j.lease_token=? AND j.lease_until>?)",[suppressed?1:0,suppressed?1:0,suppressed?1:0,n,intent,row.revision,token,this.now()]]]);return{allowed:false,reason:suppressed?'SUPPRESSED':'RETRY_WINDOW_EXPIRED'};
  }
  const budget=await this.sendBudgetPlan(row,n,options);if(budget===false)return{allowed:false,reason:'CAPACITY_EXHAUSTED'};
  const preparedAt=n;n=this.now();
  if(row.auto_retry_until!==null&&n>=row.auto_retry_until){await this.db.batch([["UPDATE provider_intents SET state='MANUAL_REVIEW',revision=revision+1 WHERE intent_id=? AND revision=? AND state IN ('PREPARED','UNKNOWN') AND EXISTS(SELECT 1 FROM background_jobs j WHERE j.id=provider_intents.job_id AND j.state='RUNNING' AND j.lease_token=? AND j.lease_until>?)",[intent,row.revision,token,n]]]);return{allowed:false,reason:'RETRY_WINDOW_EXPIRED'};}
  if(Math.floor(preparedAt/day)!==Math.floor(n/day))return{allowed:false,reason:'UTC_WINDOW_CHANGED'};
  // Refresh quota freshness predicates as well as lease/window authorization after IO.
  for(const[q,args]of budget)if(q.includes("'send_budget'")){args[3]=n-readinessProfile.limits.quotaFreshMs;args[4]=n;}
  await this.plan('LEASE_LOST',"EXISTS(SELECT 1 FROM background_jobs j JOIN provider_intents p ON p.job_id=j.id WHERE p.intent_id=? AND j.state='RUNNING' AND j.lease_token=? AND j.lease_until>? AND p.state IN ('PREPARED','UNKNOWN') AND (p.auto_retry_until IS NULL OR p.auto_retry_until>?) AND NOT EXISTS(SELECT 1 FROM lead_suppressions s WHERE s.lead_id=p.aggregate_id))",[intent,token,n,n],[
   ...budget,
   ["UPDATE provider_intents SET state='CALL_STARTED',first_attempt_at=coalesce(first_attempt_at,?),auto_retry_until=coalesce(auto_retry_until,?),attempt_count=attempt_count+1,lease_token=?,revision=revision+1 WHERE intent_id=?",[n,n+82800000,token,intent]],
   ["INSERT INTO provider_attempts(intent_id,attempt_no,started_at,deadline_at,outcome,job_token) SELECT intent_id,attempt_count,?,?,'STARTED',? FROM provider_intents WHERE intent_id=?",[n,n+10000,token,intent]],
   ["UPDATE job_outbox_checkpoints SET step='CALL_STARTED',checkpoint_sequence=checkpoint_sequence+1 WHERE current_intent_id=?",[intent]]
   ,["UPDATE quota_reservations SET state='STARTED' WHERE operation_key=(SELECT CASE WHEN attempt_count=1 THEN operation_key ELSE operation_key||'/attempt/'||attempt_count END FROM provider_intents WHERE intent_id=?) AND state='RESERVED'",[intent]]
  ]);return{allowed:true,key:row.operation_key};
 }
 async sendBudgetPlan(intent,now,options={}){
  const originals=await this.db.all('SELECT * FROM quota_reservations WHERE operation_key=?',[intent.operation_key]);
  // Production orchestrator passes requireAdmissionProof=true so bare fixture intents without admission fail closed.
  if(!originals.length){
   if(options.requireAdmissionProof)throw new DomainError(503,'MISSING_ADMISSION_RESERVATION');
   return[];
  }
  const L=readinessProfile.limits,d=new Date(now),periods=[['EMAIL_DAY',Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()),L.emailDay],['EMAIL_MONTH',Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1),L.emailMonth]];
  const operationKey=intent.attempt_count===0?intent.operation_key:intent.operation_key+'/attempt/'+(intent.attempt_count+1),statements=[];
  for(const[scope,period,cap]of periods){
   const window=await this.db.get("SELECT * FROM quota_windows WHERE scope=? AND dimension='EMAIL' AND period_start=?",[scope,period]);
   const reservation=await this.db.get("SELECT * FROM quota_reservations WHERE operation_key=? AND scope=? AND dimension='EMAIL' AND period_start=?",[operationKey,scope,period]);
   if(!window||window.observed_at<now-L.quotaFreshMs||window.observed_at>now||window.window_limit>cap||(reservation&&reservation.state!=='RESERVED')||window.reserved+window.charged+(reservation?0:1)>window.window_limit)return false;
   const assertion=crypto.randomUUID();
   statements.push(['INSERT INTO transaction_assertions SELECT ?,\'send_budget\',CASE WHEN EXISTS(SELECT 1 FROM quota_windows WHERE scope=? AND dimension=\'EMAIL\' AND period_start=? AND observed_at>=? AND observed_at<=? AND window_limit<=? AND reserved+charged+?<=window_limit) THEN 1 ELSE 0 END',[assertion,scope,period,now-L.quotaFreshMs,now,cap,reservation?0:1]]);
   if(!reservation){statements.push(["UPDATE quota_windows SET reserved=reserved+1,revision=revision+1 WHERE scope=? AND dimension='EMAIL' AND period_start=?",[scope,period]],["INSERT INTO quota_reservations VALUES (?,?,?,'EMAIL',?,'RESERVED',1,?)",[crypto.randomUUID(),operationKey,scope,period,now+L.retryMs]]);}
   else statements.push(['INSERT INTO transaction_assertions SELECT ?,\'send_reservation\',CASE WHEN EXISTS(SELECT 1 FROM quota_reservations WHERE reservation_id=? AND state=\'RESERVED\') THEN 1 ELSE 0 END',[assertion+'-reservation',reservation.reservation_id]],['DELETE FROM transaction_assertions WHERE operation_id=?',[assertion+'-reservation']]);
   statements.push(['DELETE FROM transaction_assertions WHERE operation_id=?',[assertion]]);
  }
  // Rebook only provably unsent old-period slots. UNKNOWN/STARTED reservations stay held.
  if(intent.attempt_count===0)for(const r of originals)if(r.state==='RESERVED'&&periods.some(([scope,period])=>scope===r.scope&&period!==r.period_start))statements.push([
   'UPDATE quota_windows SET reserved=reserved-(SELECT amount FROM quota_reservations WHERE reservation_id=? AND state=\'RESERVED\') WHERE scope=? AND dimension=? AND period_start=?',[r.reservation_id,r.scope,r.dimension,r.period_start]],
   ["UPDATE quota_reservations SET state='RELEASED' WHERE reservation_id=? AND state='RESERVED'",[r.reservation_id]]);
  return statements;
 }
 async dispatchEmail(intent,token,provider,options={}){
  const permit=await this.beginSend(intent,token,options);
  if(!permit.allowed)return{allowed:false,reason:permit.reason,providerCalls:0};
  let result;
  try{result=await provider.send({key:permit.key,intentId:intent});}
  catch{await this.finishSend(intent,token,'UNKNOWN');return{allowed:true,outcome:'UNKNOWN',providerCalls:1};}
  const outcome=result&&typeof result==='object'&&typeof result.outcome==='string'?result.outcome:'CONFIRMED';
  const meta={reference:result?.reference??null,safeCode:result?.safeCode??null,retryAfterMs:result?.retryAfterMs??null};
  await this.finishSend(intent,token,outcome,meta);
  return{allowed:true,outcome,providerCalls:1,reference:meta.reference,safeCode:meta.safeCode};
 }
 async finishSend(intent,token,outcome,meta={}){
  if(!['CONFIRMED','UNKNOWN','PERMANENT_FAILURE','RETRYABLE_FAILURE'].includes(outcome))throw new DomainError(422,'VALIDATION_FAILED');
  const n=this.now();
  const intentState=outcome==='RETRYABLE_FAILURE'?'UNKNOWN':outcome;
  const attemptOutcome=outcome==='PERMANENT_FAILURE'?'PERMANENT':outcome==='RETRYABLE_FAILURE'?'RETRYABLE':outcome;
  const jobState=outcome==='CONFIRMED'?'SUCCEEDED':outcome==='PERMANENT_FAILURE'?'FAILED':'RETRY_WAIT';
  const outboxStep=outcome==='PERMANENT_FAILURE'?'MANUAL_REVIEW':outcome==='RETRYABLE_FAILURE'?'UNKNOWN':outcome;
  const delayMs=outcome==='RETRYABLE_FAILURE'?Math.max(1000,Number.isSafeInteger(meta?.retryAfterMs)?meta.retryAfterMs:1000):1000;
  const nextAttempt=outcome==='CONFIRMED'||outcome==='PERMANENT_FAILURE'?n:n+delayMs;
  const completedAt=outcome==='CONFIRMED'||outcome==='PERMANENT_FAILURE'?n:null;
  const safeCode=typeof meta?.safeCode==='string'?meta.safeCode:null;
  const ref=typeof meta?.reference==='string'?meta.reference:null;
  const settleFilter=outcome==='CONFIRMED'?"('STARTED','UNKNOWN')":"('STARTED')";
  const opExpr="(SELECT CASE WHEN attempt_count=1 THEN operation_key ELSE operation_key||'/attempt/'||attempt_count END FROM provider_intents WHERE intent_id=?)";
  await this.plan('LEASE_LOST',"EXISTS(SELECT 1 FROM provider_intents p JOIN background_jobs j ON j.id=p.job_id WHERE p.intent_id=? AND p.lease_token=? AND j.lease_token=? AND j.state='RUNNING' AND j.lease_until>?)",[intent,token,token,n],[
   ['UPDATE provider_intents SET state=?,provider_reference=coalesce(?,provider_reference),last_safe_code=?,next_reconcile_at=?,revision=revision+1 WHERE intent_id=?',[intentState,ref,outcome==='CONFIRMED'?null:safeCode,nextAttempt,intent]],
   ['UPDATE provider_attempts SET outcome=?,finished_at=? WHERE intent_id=? AND attempt_no=(SELECT attempt_count FROM provider_intents WHERE intent_id=?)',[attemptOutcome,n,intent,intent]],
   ["UPDATE background_jobs SET state=?,next_attempt_at=?,completed_at=?,lease_token=CASE WHEN ? IN ('SUCCEEDED','FAILED') THEN NULL ELSE lease_token END,lease_until=CASE WHEN ? IN ('SUCCEEDED','FAILED') THEN NULL ELSE lease_until END,last_error=?,provider_reference=coalesce(?,provider_reference) WHERE id=(SELECT job_id FROM provider_intents WHERE intent_id=?)",[jobState,nextAttempt,completedAt,jobState,jobState,safeCode,ref,intent]],
   ['UPDATE job_outbox_checkpoints SET step=? WHERE current_intent_id=?',[outboxStep,intent]],
   ...(outcome==='UNKNOWN'||outcome==='RETRYABLE_FAILURE'
    ?[["UPDATE quota_reservations SET state='UNKNOWN' WHERE operation_key="+opExpr+" AND state='STARTED'",[intent]]]
    :[
      ["UPDATE quota_windows SET reserved=reserved-(SELECT coalesce(sum(r.amount),0) FROM quota_reservations r WHERE r.scope=quota_windows.scope AND r.dimension=quota_windows.dimension AND r.period_start=quota_windows.period_start AND r.operation_key="+opExpr+" AND r.state IN "+settleFilter+"),charged=charged+(SELECT coalesce(sum(r.amount),0) FROM quota_reservations r WHERE r.scope=quota_windows.scope AND r.dimension=quota_windows.dimension AND r.period_start=quota_windows.period_start AND r.operation_key="+opExpr+" AND r.state IN "+settleFilter+")",[intent,intent]],
      ["UPDATE quota_reservations SET state='CHARGED' WHERE operation_key="+opExpr+" AND state IN "+settleFilter,[intent]]
     ])
  ]);
 }
 async tombstone(id){const n=this.now(),event=crypto.randomUUID();await this.db.batch([
  ["INSERT INTO lead_deletion_requests(lead_id,event_id,requested_at,hard_delete_due_at,phase) VALUES (?,?,?,?,'TOMBSTONED') ON CONFLICT(lead_id) DO NOTHING",[id,event,n,n+7*day]],
  ['INSERT INTO lead_suppressions(lead_id,event_id,effective_at) SELECT lead_id,event_id,requested_at FROM lead_deletion_requests WHERE lead_id=? ON CONFLICT(lead_id) DO NOTHING',[id]],
  ["UPDATE provider_intents SET dispatch_suppressed_at=?,state=CASE WHEN state='PREPARED' THEN 'CANCELLED' ELSE state END WHERE aggregate_id=?",[n,id]],
  ["INSERT INTO ledger_exports(event_id,lead_id,state,record_document,next_attempt_at) SELECT event_id,lead_id,'PENDING',json_object('schemaVersion',1,'eventId',event_id,'leadId',lead_id,'requestedAt',requested_at),? FROM lead_deletion_requests WHERE lead_id=? ON CONFLICT(event_id) DO NOTHING",[n,id]]
 ]);}
 async visibleLead(id){return this.db.get('SELECT id,name FROM leads WHERE id=? AND NOT EXISTS(SELECT 1 FROM lead_suppressions WHERE lead_id=leads.id)',[id]);}
 async rateGate({bucket,windowStart,limit,expiresAt,origin,expectedOrigin}){if(origin!==expectedOrigin)throw new DomainError(403,'ORIGIN_FORBIDDEN');await this.plan('RATE_LIMITED','coalesce((SELECT counter FROM rate_limit_windows WHERE bucket_key=? AND window_start=?),0)<?',[bucket,windowStart,limit],[
  ['INSERT INTO rate_limit_windows VALUES (?,?,1,?) ON CONFLICT(bucket_key,window_start) DO UPDATE SET counter=counter+1',[bucket,windowStart,expiresAt]]
 ],429);}
 async objectFootprint(){return this.db.get("SELECT coalesce(sum(coalesce(actual_bytes,expected_bytes,0)),0) AS object_bytes FROM asset_objects WHERE state!='ABSENT'",[]);}
 async sessionAllowed(tokenHash){return Boolean(await this.db.get('SELECT 1 AS yes FROM sessions s JOIN admin_users a ON a.id=s.admin_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.idle_expires_at>? AND s.absolute_expires_at>? AND a.active=1',[tokenHash,this.now(),this.now()]));}
 async logout(tokenHash){await this.db.batch([['UPDATE sessions SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL',[this.now(),tokenHash]]]);return{next:'ACCESS_LOGOUT_NAVIGATION',automaticLogin:false};}
 async estimatorConfig(){const s=await this.db.get('SELECT enabled,formula_key,revision,approved_revision FROM estimator_settings WHERE id=1',[]);return{enabled:false,inputSchema:null,reason:s?.enabled?'UNAPPROVED_FORMULA':'EMPTY_REGISTRY'};}
 async publicProject(id){return this.db.get("SELECT id,slug FROM projects WHERE id=? AND status='PUBLISHED'",[id]);}
 async mediaPublic(id){return Boolean(await this.db.get("SELECT 1 AS yes FROM media_assets m JOIN asset_generations g ON g.asset_id=m.id WHERE m.id=? AND m.status='READY' AND g.lifecycle='ACTIVE' AND (EXISTS(SELECT 1 FROM project_media r JOIN projects p ON p.id=r.project_id WHERE r.media_id=m.id AND p.status='PUBLISHED') OR EXISTS(SELECT 1 FROM homepage_media_refs h WHERE h.media_id=m.id)) LIMIT 1",[id]));}
 async unpublish(project,revision){const op=crypto.randomUUID();await this.plan('REVISION_CONFLICT','EXISTS(SELECT 1 FROM projects WHERE id=? AND revision=?)',[project,revision],[
  ['INSERT INTO transaction_assertions SELECT ?,\'homepage_refs\',CASE WHEN NOT EXISTS(SELECT 1 FROM homepage_project_refs WHERE project_id=?) THEN 1 ELSE 0 END',[op,project]],
  ["UPDATE projects SET status='DRAFT',revision=revision+1,updated_at=? WHERE id=?",[this.now(),project]],
  ['DELETE FROM transaction_assertions WHERE operation_id=?',[op]]
 ]);}
 async reserveQuota({reservationId,operationKey,scope,dimension,periodStart,amount,expiresAt}){await this.plan('CAPACITY_EXHAUSTED','EXISTS(SELECT 1 FROM quota_windows WHERE scope=? AND dimension=? AND period_start=? AND reserved+charged+?<=window_limit)',[scope,dimension,periodStart,amount],[
  ['UPDATE quota_windows SET reserved=reserved+?,revision=revision+1 WHERE scope=? AND dimension=? AND period_start=?',[amount,scope,dimension,periodStart]],
  ["INSERT INTO quota_reservations VALUES (?,?,?,?,?, 'RESERVED',?,?)",[reservationId,operationKey,scope,dimension,periodStart,amount,expiresAt]]
 ],503);}
 async quotaUnknown(id){await this.db.batch([["UPDATE quota_reservations SET state='UNKNOWN' WHERE reservation_id=? AND state IN ('RESERVED','STARTED')",[id]]]);}
 async releaseQuota(id){await this.plan('UNKNOWN_RESERVATION',"EXISTS(SELECT 1 FROM quota_reservations WHERE reservation_id=? AND state='RESERVED')",[id],[
  ['UPDATE quota_windows SET reserved=reserved-(SELECT amount FROM quota_reservations WHERE reservation_id=?) WHERE (scope,dimension,period_start)=(SELECT scope,dimension,period_start FROM quota_reservations WHERE reservation_id=?)',[id,id]],
  ["UPDATE quota_reservations SET state='RELEASED' WHERE reservation_id=?",[id]]
 ]);}
 async ledgerVerified(id,digest){await this.plan('LEDGER_NOT_VERIFIED',"EXISTS(SELECT 1 FROM lead_deletion_requests WHERE lead_id=? AND phase IN ('TOMBSTONED','LEDGER_PENDING'))",[id],[
  ["UPDATE lead_deletion_requests SET phase='LEDGERED',ledger_digest=?,ledger_verified_at=?,revision=revision+1 WHERE lead_id=?",[digest,this.now(),id]],
  ["UPDATE ledger_exports SET state='VERIFIED' WHERE lead_id=?",[id]]
 ]);}
 async hardDelete(id){await this.plan('LEDGER_NOT_VERIFIED',"EXISTS(SELECT 1 FROM lead_deletion_requests d JOIN lead_suppressions s ON s.lead_id=d.lead_id WHERE d.lead_id=? AND d.phase='LEDGERED')",[id],[
  ["UPDATE background_jobs SET payload_document='{}',last_error=NULL WHERE aggregate_id=?",[id]],
  ["UPDATE command_receipts SET request_fingerprint='DELETED' WHERE result_id=?",[id]],['DELETE FROM lead_estimates WHERE lead_id=?',[id]],['DELETE FROM leads WHERE id=?',[id]],
  ["UPDATE provider_intents SET dispatch_suppressed_at=?,state=CASE WHEN state='PREPARED' THEN 'CANCELLED' ELSE state END WHERE aggregate_id=?",[this.now(),id]],
  ["UPDATE lead_deletion_requests SET phase='HARD_DELETED',hard_deleted_at=?,revision=revision+1 WHERE lead_id=?",[this.now(),id]]
 ]);}
 async replayDeletion(id,event,requestedAt,digest){await this.plan('LEDGER_EVENT_CONFLICT',"NOT EXISTS(SELECT 1 FROM lead_deletion_requests WHERE lead_id=?) OR EXISTS(SELECT 1 FROM lead_deletion_requests WHERE lead_id=? AND event_id=? AND requested_at=? AND (ledger_digest IS NULL OR ledger_digest=?))",[id,id,event,requestedAt,digest],[
  ["INSERT INTO lead_deletion_requests(lead_id,event_id,requested_at,hard_delete_due_at,phase,ledger_digest,ledger_verified_at) VALUES (?,?,?,?,'LEDGERED',?,?) ON CONFLICT(lead_id) DO NOTHING",[id,event,requestedAt,requestedAt+7*day,digest,this.now()]],
  ['INSERT INTO lead_suppressions(lead_id,event_id,effective_at) VALUES (?,?,?) ON CONFLICT(lead_id) DO NOTHING',[id,event,requestedAt]]
 ]);const r=await this.db.get('SELECT * FROM lead_deletion_requests WHERE lead_id=?',[id]);
 if(r.event_id!==event||r.requested_at!==requestedAt||(r.ledger_digest!==null&&r.ledger_digest!==digest))throw new DomainError(409,'LEDGER_EVENT_CONFLICT');
 if(r.phase==='HARD_DELETED')return;
 await this.plan('LEDGER_EVENT_CONFLICT',"EXISTS(SELECT 1 FROM lead_deletion_requests WHERE lead_id=? AND event_id=? AND requested_at=? AND revision=? AND phase IN ('TOMBSTONED','LEDGER_PENDING','LEDGERED') AND (ledger_digest IS NULL OR ledger_digest=?))",[id,event,requestedAt,r.revision,digest],[
  ["UPDATE lead_deletion_requests SET phase='LEDGERED',ledger_digest=?,ledger_verified_at=?,revision=revision+1 WHERE lead_id=?",[digest,this.now(),id]],
  ["UPDATE ledger_exports SET state='VERIFIED' WHERE event_id=?",[event]]
 ]);
 await this.hardDelete(id);
 }
}

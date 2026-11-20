import {ReadinessService} from './service.mjs';
import {createReadinessRuntime} from './integration.mjs';
import {createApp} from '../core.mjs';
import worker from '../worker.mjs';

export async function runAdditionalChecks(binding,otherBinding){
 const db={get:(q,a=[])=>binding.prepare(q).bind(...a).first(),all:async(q,a=[])=>{const r=await binding.prepare(q).bind(...a).all();return r.results;},exec:(q,a=[])=>binding.prepare(q).bind(...a).run(),batch:s=>binding.batch(s.map(([q,a])=>binding.prepare(q).bind(...a)))};
 const clock={value:Date.UTC(2026,10,20,12),now(){return this.value;}};let hook=null;const trace=[],checks=[];
 const wrapped={...db,batch:async ss=>{if(hook&&ss.some(([q])=>q.includes('INSERT INTO leads'))){const h=hook;hook=null;await h();}return db.batch(ss);}};
 const runtime=createReadinessRuntime(wrapped,{clock}),service=runtime.service;
 const assert=(v,message)=>{if(!v)throw Error(message);};
 const expectCode=async(fn,code)=>{try{await fn();throw Error('Expected '+code);}catch(e){if(e.code!==code)throw e;}};
 const snapshot=async()=>({leads:await db.all('SELECT id,status FROM leads ORDER BY id'),jobs:await db.all('SELECT id,state,attempts,lease_token FROM background_jobs ORDER BY id'),intents:await db.all('SELECT intent_id,state,dispatch_suppressed_at FROM provider_intents ORDER BY intent_id'),quotas:await db.all('SELECT scope,period_start,reserved,charged FROM quota_windows ORDER BY scope,period_start')});
 const test=async(id,name,fn)=>{const before=await snapshot(),start=trace.length;try{await fn();checks.push({id,name,status:'PASS',before,after:await snapshot(),trace:trace.slice(start)});}catch(e){checks.push({id,name,status:'FAIL',error:String(e.message),before,after:await snapshot(),trace:trace.slice(start)});}finally{hook=null;}};
 async function seedWindows(){const d=new Date(clock.now()),now=clock.now();for(const [scope,start,limit]of [['EMAIL_DAY',Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()),70],['EMAIL_MONTH',Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1),2100]])await db.exec("INSERT INTO quota_windows(scope,dimension,period_start,window_limit,observed_at) VALUES (?,'EMAIL',?,?,?) ON CONFLICT(scope,dimension,period_start) DO UPDATE SET observed_at=excluded.observed_at",[scope,start,limit,now]);}
 const submit=()=>runtime.submit({id:crypto.randomUUID(),key:crypto.randomUUID(),fingerprint:crypto.randomUUID(),name:'Synthetic audit',phone:'+84901234567'});

 await test('INT-TM3','stale quota injected after precheck rolls back whole batch',async()=>{
  await seedWindows();const before=(await db.get('SELECT count(*) n FROM leads')).n;
  hook=async()=>{trace.push({barrier:'after-precheck-before-D1-batch',fault:'quota observation becomes stale'});await db.exec('UPDATE quota_windows SET observed_at=?',[clock.now()-60001]);};
  await expectCode(submit,'CAPACITY_EXHAUSTED');assert((await db.get('SELECT count(*) n FROM leads')).n===before,'Lead committed on stale quota');assert((await db.get('SELECT coalesce(sum(reserved),0) n FROM quota_windows')).n===0,'Quota partially reserved');
 });
 await test('INT-EN1','same Worker module isolates DB key flag bindings across env objects',async()=>{
  const a={DB:binding,LAB_KEY:'ephemeral-a',ARCH:'R0',READINESS_ENABLED:'true'},b={DB:otherBinding,LAB_KEY:'ephemeral-b',ARCH:'R1',READINESS_ENABLED:'false'};
  const fetch=(env,key,path='/lab/readiness/status')=>worker.fetch(new Request('http://localhost'+path,{headers:{'x-lab-key':key}}),env);
  assert((await fetch(a,'ephemeral-a')).status===200,'EnvA status failed');assert((await fetch(b,'ephemeral-b')).status===404,'Flag leaked to envB');assert((await fetch(a,'ephemeral-b')).status===401,'KeyB authorized envA');assert((await fetch(b,'ephemeral-a')).status===401,'KeyA authorized envB');
  const h1=await(await worker.fetch(new Request('http://localhost/health'),a)).json(),h2=await(await worker.fetch(new Request('http://localhost/health'),b)).json();assert(h1.architecture==='R0'&&h2.architecture==='R1','Architecture cache leaked');
 });
 await test('INT-EC2','scheduled export and ports-shaped runtime deny before claim',async()=>{
  const id=crypto.randomUUID();await service.submitLead({id,key:crypto.randomUUID(),fingerprint:'scheduler-test'});const before=JSON.stringify(await db.all('SELECT id,state,attempts FROM background_jobs ORDER BY id'));
  await expectCode(()=>worker.scheduled({}, {DB:binding,READINESS_ENABLED:'true'}),'READINESS_PROVIDER_GATES_UNVERIFIED');
  const shaped=createReadinessRuntime(db,{clock,ports:{ledger:{},objects:{},email:{},conformanceVerified:true}});await expectCode(()=>shaped.tick(),'READINESS_PROVIDER_GATES_UNVERIFIED');
  assert(JSON.stringify(await db.all('SELECT id,state,attempts FROM background_jobs ORDER BY id'))===before,'Jobs claimed without verified orchestrator');
 });
 await test('INT-EC4','app-generated404 413 422 500 503 have no-store safe envelopes',async()=>{
  let inject=false;const faulty={...db,atomic:db.batch,all:async(q,a)=>{if(inject)throw Error('SYNTHETIC_SECRET_SQL_CANARY');return db.all(q,a);}};
  const app=createApp(faulty,{key:'ephemeral-local',readiness:createReadinessRuntime(faulty,{clock})});
  const samples=[
   [404,new Request('http://localhost/lab/readiness/leads/'+crypto.randomUUID(),{headers:{'x-lab-key':'ephemeral-local'}})],
   [422,new Request('http://localhost/lab/readiness/projects/'+crypto.randomUUID()+'/attach',{method:'POST',headers:{'x-lab-key':'ephemeral-local',origin:'http://localhost','content-type':'application/json'},body:'{}'})],
   [413,new Request('http://localhost/lab/image',{method:'POST',headers:{'x-lab-key':'ephemeral-local',origin:'http://localhost'},body:new Uint8Array(20000001)})],
   [503,new Request('http://localhost/api/v1/public/leads',{method:'POST',headers:{origin:'http://localhost','content-type':'application/json','idempotency-key':crypto.randomUUID()},body:JSON.stringify({name:'Synthetic',phone:'0901234567'})})]
  ];
  for(const [expected,req]of samples){const r=await app.fetch(req);const body=await r.json();assert(r.status===expected,'Wrong status '+r.status+' expected '+expected);assert(r.headers.get('cache-control')==='no-store','Cache header absent');assert(body.error?.requestId&&body.error?.code&&body.error?.message,'Error envelope incomplete');assert(!JSON.stringify(body).includes('SYNTHETIC_SECRET'),'Canary leaked');trace.push({expected,status:r.status,code:body.error.code});}
  inject=true;const r=await app.fetch(new Request('http://localhost/api/v1/public/projects'));const text=await r.text();assert(r.status===500&&r.headers.get('cache-control')==='no-store','500 handling');assert(!text.includes('CANARY')&&!text.includes('stack'),'Internal detail leaked');assert(JSON.parse(text).error.requestId,'500 requestId missing');
 });
 await test('INT-CO4','provider accepted before tombstone cannot be unsent but cannot resend',async()=>{
  const id=crypto.randomUUID();await service.submitLead({id,key:crypto.randomUUID(),fingerprint:'inflight'});const intent=await db.get('SELECT * FROM provider_intents WHERE aggregate_id=?',[id]),job=await service.claim(intent.job_id);let entered,release,calls=0;
  const invoked=new Promise(r=>entered=r),result=new Promise(r=>release=r);
  const provider={send:async()=>{calls++;trace.push({barrier:'external-invocation-before-tombstone',event:'accepted'});entered();await result;}};
  const sending=service.dispatchEmail(intent.intent_id,job.lease_token,provider);await invoked;await service.tombstone(id);release();await sending;
  const again=await service.dispatchEmail(intent.intent_id,job.lease_token,provider);assert(calls===1&&again.providerCalls===0,'Extra send after tombstone');assert(!await service.visibleLead(id),'Deleted lead visible');
 });
 await test('INT-CO4','suppression barrier before call prevents any external invocation',async()=>{
  const id=crypto.randomUUID();await service.submitLead({id,key:crypto.randomUUID(),fingerprint:'before-call'});const intent=await db.get('SELECT * FROM provider_intents WHERE aggregate_id=?',[id]),job=await service.claim(intent.job_id);await service.tombstone(id);let calls=0;const r=await service.dispatchEmail(intent.intent_id,job.lease_token,{send:async()=>{calls++;}});assert(calls===0&&r.providerCalls===0,'Suppressed notification sent');
 });
 await test('INT-CO4','stale owner policy branch cannot downgrade a confirmed result',async()=>{
  const id=crypto.randomUUID();await service.submitLead({id,key:crypto.randomUUID(),fingerprint:'stale-policy'});const intent=await db.get('SELECT * FROM provider_intents WHERE aggregate_id=?',[id]),oldJob=await service.claim(intent.job_id);let reached,release;
  const atRead=new Promise(r=>reached=r),resume=new Promise(r=>release=r);const oldService=new ReadinessService({...db,get:async(q,a=[])=>{if(q.includes('SELECT 1 AS yes FROM lead_suppressions')&&a[0]===id){reached();await resume;}return db.get(q,a);}},clock);
  const pending=oldService.beginSend(intent.intent_id,oldJob.lease_token);await atRead;clock.value+=60000;const newJob=await service.claim(intent.job_id);await service.beginSend(intent.intent_id,newJob.lease_token);await service.finishSend(intent.intent_id,newJob.lease_token,'CONFIRMED');await service.tombstone(id);release();await pending;
  assert((await db.get('SELECT state FROM provider_intents WHERE intent_id=?',[intent.intent_id])).state==='CONFIRMED','UNSAFE: stale policy writer downgraded confirmed intent');
 });
 await test('INT-CO2','current matching ledger advances an existing pending projection',async()=>{
  const id=crypto.randomUUID();await service.submitLead({id,key:crypto.randomUUID(),fingerprint:'pending-replay'});await service.tombstone(id);const d=await db.get('SELECT * FROM lead_deletion_requests WHERE lead_id=?',[id]);
  await service.replayDeletion(id,d.event_id,d.requested_at,'trusted-current-fixture');assert(!(await db.get('SELECT id FROM leads WHERE id=?',[id])),'Restored lead PII remained');assert((await db.get('SELECT phase FROM lead_deletion_requests WHERE lead_id=?',[id])).phase==='HARD_DELETED','Pending replay not completed');await service.replayDeletion(id,d.event_id,d.requested_at,'trusted-current-fixture');
 });
 await test('INT-CO4','lease expiring during budget reads cannot authorize dispatch',async()=>{
  const id=crypto.randomUUID();await service.submitLead({id,key:crypto.randomUUID(),fingerprint:'slow-budget'});const intent=await db.get('SELECT * FROM provider_intents WHERE aggregate_id=?',[id]),job=await service.claim(intent.job_id);const delayed=new ReadinessService(db,clock),prepare=delayed.sendBudgetPlan.bind(delayed);delayed.sendBudgetPlan=async(...args)=>{const p=await prepare(...args);clock.value+=120000;return p;};let calls=0;
  await expectCode(()=>delayed.dispatchEmail(intent.intent_id,job.lease_token,{send:async()=>{calls++;}}),'LEASE_LOST');assert(calls===0,'Expired lease sent externally');
 });
 await test('INT-BL3','UTC boundary crossed during preparation never uses prior-period plan',async()=>{
  clock.value=Date.UTC(2026,10,30,23,59,59);await seedWindows();const id=crypto.randomUUID();await service.submitLead({id,key:crypto.randomUUID(),fingerprint:'utc-read-boundary'});const intent=await db.get('SELECT * FROM provider_intents WHERE aggregate_id=?',[id]),job=await service.claim(intent.job_id);const delayed=new ReadinessService(db,clock),prepare=delayed.sendBudgetPlan.bind(delayed);delayed.sendBudgetPlan=async(...args)=>{const p=await prepare(...args);clock.value+=2000;return p;};let calls=0;const r=await delayed.dispatchEmail(intent.intent_id,job.lease_token,{send:async()=>{calls++;}});assert(!r.allowed&&calls===0,'Cross-period preparation sent');
 });
 await test('INT-DI4','23h cutoff crossed during preparation prevents external call',async()=>{
  const id=crypto.randomUUID();await service.submitLead({id,key:crypto.randomUUID(),fingerprint:'retry-read-boundary'});const intent=await db.get('SELECT * FROM provider_intents WHERE aggregate_id=?',[id]);let job=await service.claim(intent.job_id);await service.beginSend(intent.intent_id,job.lease_token);await service.finishSend(intent.intent_id,job.lease_token,'UNKNOWN');const row=await db.get('SELECT auto_retry_until FROM provider_intents WHERE intent_id=?',[intent.intent_id]);clock.value=row.auto_retry_until-1;job=await service.claim(intent.job_id);
  const delayed=new ReadinessService(db,clock),prepare=delayed.sendBudgetPlan.bind(delayed);delayed.sendBudgetPlan=async(...args)=>{const p=await prepare(...args);clock.value+=2;return p;};let calls=0;const r=await delayed.dispatchEmail(intent.intent_id,job.lease_token,{send:async()=>{calls++;}});assert(!r.allowed&&calls===0,'Late retry sent');
 });
 await test('INT-BL3','UTC month rollover must not send against yesterday reservations',async()=>{
  await db.exec("UPDATE provider_intents SET state='CANCELLED',dispatch_suppressed_at=? WHERE state='PREPARED'",[clock.now()]);
  clock.value=Date.UTC(2026,10,30,23,59,59);await seedWindows();const id=await submit();const intent=await db.get('SELECT * FROM provider_intents WHERE aggregate_id=?',[id]);clock.value+=2000;const j=await service.claim(intent.job_id);let calls=0;
  const result=await service.dispatchEmail(intent.intent_id,j.lease_token,{send:async()=>{calls++;}});trace.push({event:'send-attempt-after-UTC-rollover',calls,result,windows:await db.all('SELECT scope,period_start,reserved,charged FROM quota_windows ORDER BY scope,period_start')});
  assert(calls===0,'UNSAFE: provider invoked without current UTC day/month reservation');
  await seedWindows();const sent=await service.dispatchEmail(intent.intent_id,j.lease_token,{send:async()=>{calls++;}});assert(sent.outcome==='CONFIRMED'&&calls===1,'Fresh current-period windows did not permit safe rebooking');
  const nowDay=Date.UTC(2026,11,1),oldDay=Date.UTC(2026,10,30);const current=await db.get("SELECT reserved,charged FROM quota_windows WHERE scope='EMAIL_DAY' AND period_start=?",[nowDay]),previous=await db.get("SELECT reserved,charged FROM quota_windows WHERE scope='EMAIL_DAY' AND period_start=?",[oldDay]);assert(current.reserved===0&&current.charged===1&&previous.reserved===0,'Wrong calendar window settled');
 });
 await test('INT-BL3','unknown retry needs conservative attempt reservation not one-slot reuse',async()=>{
  await db.exec("UPDATE provider_intents SET state='CANCELLED',dispatch_suppressed_at=? WHERE state='PREPARED'",[clock.now()]);
  clock.value=Date.UTC(2026,11,2,12);await seedWindows();const id=await submit();const intent=await db.get('SELECT * FROM provider_intents WHERE aggregate_id=?',[id]);let job=await service.claim(intent.job_id),calls=0;
  await service.dispatchEmail(intent.intent_id,job.lease_token,{send:async()=>{calls++;throw Error('UNKNOWN');}});clock.value+=1000;job=await service.claim(intent.job_id);
  await service.dispatchEmail(intent.intent_id,job.lease_token,{send:async()=>{calls++;}});
  const w=await db.get("SELECT reserved,charged FROM quota_windows WHERE scope='EMAIL_DAY' AND dimension='EMAIL' AND period_start=?",[Date.UTC(2026,11,2)]);trace.push({event:'two-provider-attempts',calls,reserved:w.reserved,charged:w.charged});assert(w.reserved+w.charged>=calls,'UNSAFE: two external attempts accounted as one budget slot');
 });
 await test('INT-BL3','retry quota exhaustion keeps UNKNOWN held and prevents external call',async()=>{
  clock.value=Date.UTC(2026,11,3,12);await seedWindows();await db.exec("UPDATE quota_windows SET window_limit=1 WHERE scope='EMAIL_DAY' AND period_start=?",[Date.UTC(2026,11,3)]);const id=await submit(),intent=await db.get('SELECT * FROM provider_intents WHERE aggregate_id=?',[id]);let job=await service.claim(intent.job_id),calls=0;
  await service.dispatchEmail(intent.intent_id,job.lease_token,{send:async()=>{calls++;throw Error('UNKNOWN');}});clock.value+=1000;job=await service.claim(intent.job_id);const denied=await service.dispatchEmail(intent.intent_id,job.lease_token,{send:async()=>{calls++;}});assert(calls===1&&denied.allowed===false,'Exhausted retry still sent');assert((await db.get('SELECT state FROM provider_intents WHERE intent_id=?',[intent.intent_id])).state==='UNKNOWN','Unknown lost');
 });
 return{checks,trace,scope:'Actual code/DB with deterministic clock and fault ports; no cloud-provider or edge-generated-error conformance',clockEnd:clock.now()};
}

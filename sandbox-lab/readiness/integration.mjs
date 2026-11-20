import {ReadinessService,DomainError} from './service.mjs';
import {readinessProfile} from './profile.mjs';
import {boundedText,validUUID} from '../transport.mjs';
import {createPublicRateLimiter} from './rate-limiter.mjs';
import {createBoundedOrchestrator} from './orchestrator.mjs';
const L=readinessProfile.limits;
export function createReadinessRuntime(db,{clock={now:()=>Date.now()},ports={},rateLimitConfig=null,productionConfig=null}={}){
 const sharedDb={...db,batch:db.batch??db.atomic};
 const service=new ReadinessService(sharedDb,clock);
 const rateLimiter=rateLimitConfig?createPublicRateLimiter(sharedDb,{clock,...rateLimitConfig}):null;
 async function assertReady(){
  try{if((await db.get("SELECT count(*) AS n FROM readiness_migrations WHERE version IN ('M-next-readiness-001','M-next-readiness-002-approved-profile')",[]))?.n!==2)throw Error();}
  catch{throw new DomainError(503,'READINESS_MIGRATION_REQUIRED');}
 }
 async function assertFullReady(){
  try{if((await db.get("SELECT count(*) AS n FROM readiness_migrations WHERE version IN ('M-next-readiness-001','M-next-readiness-002-approved-profile','M-next-readiness-003-full-readiness')",[]))?.n!==3)throw Error();}
  catch{throw new DomainError(503,'READINESS_MIGRATION_REQUIRED');}
 }
 async function submit(input){
  await assertReady();const now=clock.now(),d=new Date(now);
  // Never silently recreate empty account counters after restore/rollover.
  const quotas=[{scope:'EMAIL_DAY',periodStart:Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()),expiresAt:now+L.firstDispatchMs},{scope:'EMAIL_MONTH',periodStart:Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1),expiresAt:now+L.firstDispatchMs}].map(q=>({...q,freshAfter:now-L.quotaFreshMs,notFuture:now,maxLimit:q.scope==='EMAIL_DAY'?L.emailDay:L.emailMonth}));
  const existing=await db.get('SELECT id,request_fingerprint FROM leads WHERE idempotency_key=?',[input.key]);
  if(existing){if(existing.request_fingerprint!==input.fingerprint)throw new DomainError(409,'IDEMPOTENCY_PAYLOAD_CONFLICT');return existing.id;}
  const deleted=await db.get("SELECT 1 AS yes FROM command_receipts WHERE scope='LEAD' AND idempotency_key=? AND request_fingerprint='DELETED'",[input.key]);if(deleted)throw new DomainError(409,'LEAD_DELETED');
  for(const q of quotas){const w=await db.get("SELECT * FROM quota_windows WHERE scope=? AND dimension='EMAIL' AND period_start=?",[q.scope,q.periodStart]);
   if(!w||w.observed_at<now-L.quotaFreshMs||w.observed_at>now||w.window_limit>(q.scope==='EMAIL_DAY'?L.emailDay:L.emailMonth))throw new DomainError(503,'CAPACITY_EXHAUSTED');
  }
  return service.submitLead({...input,quotas,admission:{now,maxPending:L.maxPendingNotifications,oldestAllowed:now-L.firstDispatchMs}});
 }
 async function tick(options={}){
  await assertReady();
  // Independent anchor/provider capabilities cannot be substituted by lab keys.
  if(!ports.ledger||!ports.objects||!ports.email)throw new DomainError(503,'READINESS_PROVIDER_GATES_UNVERIFIED');
  // Feature gate stays closed until W2/W3 verify adapters and the recovery anchor.
  if(!ports.conformanceVerified)throw new DomainError(503,'READINESS_PROVIDER_GATES_UNVERIFIED');
  if(typeof ports.runBounded==='function')return ports.runBounded({service,clock,pageSize:L.pageSize,externalUnits:L.externalUnits,...options});
  if(ports.useOrchestrator){await assertFullReady();return createBoundedOrchestrator(sharedDb,{service,clock,ports}).runTick(options);}
  throw new DomainError(503,'READINESS_PROVIDER_GATES_UNVERIFIED');
 }
 return{service,assertReady,assertFullReady,submit,tick,rateLimiter,productionConfig,profile:readinessProfile};
}
export function mountReadiness(app,runtime){
 const json=async c=>{const text=await boundedText(c.req.raw,8192);let b;try{b=JSON.parse(text);}catch{throw new DomainError(400,'MALFORMED_JSON');}if(!b||Array.isArray(b)||typeof b!=='object'||!Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<0)throw new DomainError(422,'VALIDATION_FAILED');return b;};
 app.use('/lab/readiness/*',async(c,next)=>{if(c.req.param('id')&&!validUUID(c.req.param('id')))throw new DomainError(422,'VALIDATION_FAILED');await next();});
 app.get('/lab/readiness/status',async c=>{await runtime.assertReady();return c.json({designProfile:runtime.profile.status,production:'NO-GO',integration:'LOCAL_ENTRYPOINT',providerConformance:'NOT_VERIFIED'});});
 app.get('/lab/readiness/leads/:id',async c=>{await runtime.assertReady();const lead=await runtime.service.visibleLead(c.req.param('id'));if(!lead)throw new DomainError(404,'NOT_FOUND');return c.json(lead);});
 app.post('/lab/readiness/leads/:id/tombstone',async c=>{await runtime.assertReady();await runtime.service.tombstone(c.req.param('id'));return c.json({status:'TOMBSTONED',ledger:'PENDING'},202);});
 app.post('/lab/readiness/projects/:id/attach',async c=>{await runtime.assertReady();const b=await json(c);if(!validUUID(b.mediaId)||!validUUID(b.generation)||!Number.isSafeInteger(b.slot??0)||(b.slot??0)<0||(b.slot??0)>=L.gallery)throw new DomainError(422,'VALIDATION_FAILED');await runtime.service.attach({project:c.req.param('id'),id:b.mediaId,generation:b.generation,revision:b.expectedRevision,slot:b.slot??0});return c.json({status:'ATTACHED'});});
 app.post('/lab/readiness/projects/:id/unpublish',async c=>{await runtime.assertReady();const b=await json(c);await runtime.service.unpublish(c.req.param('id'),b.expectedRevision);return c.json({status:'DRAFT'});});
}

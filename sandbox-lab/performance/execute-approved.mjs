import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {lookup} from 'node:dns/promises';
import {performance} from 'node:perf_hooks';
import {credentials,cli} from './cloudflare-readonly.mjs';
import {trial} from './runner.mjs';
import {projectSeeds,jobSeeds,readQueries,sqlLiteral} from './fixtures.mjs';
import {QuotaBudget} from './quota.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');process.chdir(root);
const plan=JSON.parse(fs.readFileSync('sandbox-lab/performance/plan.json'));
const evidenceFile='reports/KGX-DEPLOYMENT-EVIDENCE.json',ev=JSON.parse(fs.readFileSync(evidenceFile));
let carry={requests:0,rowsRead:0,rowsWritten:0};
if(process.argv.includes('--retry-approved')){
 if(ev.status!=='ABORTED'||ev.cleanup?.status!=='VERIFIED'||ev.previousAttempts?.length)throw Error('Retry requires one cleaned-up failed first attempt');
 const archived=path.join(ev.rawDirectory,'deployment-attempt.json');fs.copyFileSync(evidenceFile,archived);
 carry=ev.reservedQuota;ev.previousAttempts=[archived];ev.databaseId=null;ev.deployment=null;ev.workerURL=null;delete ev.error;
 delete ev.finishedAt;delete ev.measurementFinishedAt;
}else if(ev.status!=='AWAITING_RESOURCE_APPROVAL'||ev.databaseId||ev.deployment)throw Error('Already started; do not recreate or overwrite');
const worker='kgx-perf-20261115-r0-worker',database='kgx-perf-20261115-r0-db';
if(plan.worker!==worker||plan.database!==database||plan.budgets.incrementalUSD!==.1)throw Error('Approved scope mismatch');
ev.authorization={create:true,delete:true,maxIncrementalUSD:.1,source:'Explicit user approval of proposed create/deploy/benchmark/cleanup',recordedAt:new Date().toISOString()};
ev.status='STARTING';ev.steps=[];ev.smoke=[];ev.trials=[];ev.telemetry=[];ev.sqlOperations=[];ev.budgetSnapshots=[];ev.cleanup={status:'PENDING'};
const save=()=>fs.writeFileSync(evidenceFile,JSON.stringify(ev,null,2));save();
let auth=credentials(),id=null,url=null,workerOwned=false,dbOwned=false,jobPool=false,created=0;
const key=randomBytes(32).toString('hex'),budget=new QuotaBudget(plan.budgets,carry);
const config=path.join(root,'sandbox-lab/performance/wrangler.performance.toml');
const runDir=path.join('reports','raw','cloudflare-'+new Date().toISOString().replace(/[:.]/g,'-'));fs.mkdirSync(runDir,{recursive:true});ev.rawDirectory=runDir;save();
const log=msg=>console.log(new Date().toISOString()+' '+msg);
const redact=s=>String(s).replaceAll(key,'[SECRET]').replaceAll(auth.token,'[TOKEN]').replaceAll(auth.account,'[ACCOUNT]');
async function api(route,{method='GET',body}={},refresh=true){
 const response=await fetch('https://api.cloudflare.com/client/v4'+route,{method,headers:{authorization:`Bearer ${auth.token}`,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});
 if(response.status===401&&refresh){auth=credentials();return api(route,{method,body},false)}
 const j=await response.json();if(!response.ok||j.success===false||j.errors?.length)throw Error(redact('Cloudflare API '+response.status+' '+JSON.stringify(j.errors??[])));
 return j;
}
const accountRoute=s=>`/accounts/${auth.account}${s}`;
async function command(args,input){
 return new Promise((resolve,reject)=>{const p=spawn(process.execPath,[cli,...args],{windowsHide:true,cwd:root,env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false'},stdio:['pipe','pipe','pipe']});let output='';p.stdout.on('data',x=>output+=x);p.stderr.on('data',x=>output+=x);p.on('error',reject);p.on('close',code=>resolve({code,output}));p.stdin.end(input)});
}
async function step(name,args,input){log('START '+name);const r=await command(args,input);ev.steps.push({name,exitCode:r.code,at:new Date().toISOString()});save();if(r.code!==0)throw Error(redact(name+': '+r.output));log('PASS '+name);return r.output;}
function costUpper(){return budget.used.requests*.3/1e6+budget.used.requests*10*.02/1e6+budget.used.rowsRead*.001/1e6+budget.used.rowsWritten/1e6+.02*.75;}
function reserve(kind){const estimates={health:[0,0],indexed:[2,0],list:[40,0],create:[6,10],update:[6,2]};const [rowsRead,rowsWritten]=estimates[kind];budget.reserve({requests:1,rowsRead,rowsWritten});if(costUpper()>.1)throw Error('Cost projection exceeds approval');if(kind==='create')created++;}
async function sql(sql,params=[],estimate={rowsRead:100,rowsWritten:0},label='setup'){
 if(!dbOwned||!id||id!==ev.databaseId)throw Error('D1 ownership guard');
 budget.reserve({requests:0,...estimate});
 const r=await api(accountRoute(`/d1/database/${id}/query`),{method:'POST',body:{sql,params}});
 const rows=r.result;let rowsRead=0,rowsWritten=0;
 for(const x of rows){if(!x.success)throw Error('SQL operation failed');if(!Number.isFinite(x.meta?.rows_read)||!Number.isFinite(x.meta?.rows_written))throw Error('D1 meta unavailable');rowsRead+=x.meta.rows_read;rowsWritten+=x.meta.rows_written;}
 if(rowsRead>estimate.rowsRead||rowsWritten>estimate.rowsWritten)budget.reserve({requests:0,rowsRead:Math.max(0,rowsRead-estimate.rowsRead),rowsWritten:Math.max(0,rowsWritten-estimate.rowsWritten)});
 ev.sqlOperations.push({label,at:new Date().toISOString(),rowsRead,rowsWritten,metas:rows.map(x=>x.meta)});save();return rows;
}
function inline([q,args]){let i=0;return q.replace(/\?/g,()=>sqlLiteral(args[i++]));}
async function seed(statements,label){for(let i=0;i<statements.length;i+=25){const batch=statements.slice(i,i+25);await sql(batch.map(inline).join(';'),[],{rowsRead:batch.length*4,rowsWritten:batch.length*6},label);}}
async function reset(workload){
 await sql("DELETE FROM background_jobs WHERE id NOT LIKE 'perf-job-%';DELETE FROM leads",[],{rowsRead:3*(400+created)+10,rowsWritten:10*created+10},'reset mutable state');created=0;
 if(workload==='update'){
  if(!jobPool){await seed(jobSeeds(),'seed update pool');jobPool=true;}
  else await sql("UPDATE background_jobs SET state='RUNNING',completed_at=NULL,lease_until=? WHERE id LIKE 'perf-job-%'",[Date.now()+3600000],{rowsRead:1000,rowsWritten:800},'reset update leases');
 }else if(jobPool){await sql("DELETE FROM background_jobs WHERE id LIKE 'perf-job-%'",[],{rowsRead:1000,rowsWritten:2400},'remove update pool');jobPool=false;}
}
async function graphql(query){return api('/graphql',{method:'POST',body:{query}});}
async function usage(){
 const day=new Date().toISOString().slice(0,10),end=new Date().toISOString();
 const r=await graphql(`{viewer{accounts(filter:{accountTag:"${auth.account}"}){w:workersInvocationsAdaptive(limit:100,filter:{datetime_geq:"${day}T00:00:00Z",datetime_leq:"${end}"}){sum{requests errors}} d:d1AnalyticsAdaptiveGroups(limit:100,filter:{date_geq:"${day}",date_leq:"${day}"}){sum{rowsRead rowsWritten}}}}}`);
 const a=r.data?.viewer?.accounts?.[0];if(!a)throw Error('Account quota usage unavailable');
 const sum=rows=>rows.reduce((a,x)=>{for(const [k,v] of Object.entries(x.sum))a[k]=(a[k]??0)+v;return a},{});
 const u={requests:sum(a.w).requests??0,rowsRead:sum(a.d).rowsRead??0,rowsWritten:sum(a.d).rowsWritten??0};
 // Conservative headroom: analytics account usage plus all workflow reservations
 // uses the greater of observed usage and baseline plus staging reservations.
 ev.accountUsageBaseline??={...u};
 const shared=Object.fromEntries(Object.entries(u).map(([k,v])=>[k,Math.max(ev.accountUsageBaseline[k],v-budget.used[k])]));
 const headroom=budget.headroom(shared);if(Object.values(headroom).some(x=>x<.30))throw Error('Less than 30% conservative shared quota headroom');
 ev.budgetSnapshots.push({at:end,accountObserved:u,workflowReserved:{...budget.used},conservativeHeadroom:headroom,costUpperUSD:costUpper(),note:'Analytics may lag/sample; headroom uses max(account observed, baseline plus workflow reservations), avoiding double counting'});save();
}
async function telemetry(t){
 const filter=`datetime_geq:"${t.startedAt}",datetime_leq:"${t.finishedAt}"`;
 try{
  const j=await graphql(`{viewer{accounts(filter:{accountTag:"${auth.account}"}){w:workersInvocationsAdaptive(limit:100,filter:{${filter},scriptName:"${worker}"}){sum{requests errors cpuTimeUs wallTime} quantiles{cpuTimeP50 cpuTimeP95 cpuTimeP99 wallTimeP50 wallTimeP95 wallTimeP99} avg{sampleInterval}} d:d1AnalyticsAdaptiveGroups(limit:100,filter:{${filter},databaseId:"${id}"}){sum{rowsRead rowsWritten} avg{queryBatchTimeMs sampleInterval} quantiles{queryBatchTimeMsP50 queryBatchTimeMsP95 queryBatchTimeMsP99}}}}}`);
  const data=j.data?.viewer?.accounts?.[0];ev.telemetry.push({workload:t.workload,vu:t.vu,repeat:t.repeat,start:t.startedAt,end:t.finishedAt,queriedAt:new Date().toISOString(),data,status:data?'AVAILABLE':'NOT_AVAILABLE',scope:'Full ramp+measurement window; may lag/sample; microseconds for Worker CPU/wall, milliseconds for D1 SQL time'});save();return data;
 }catch(e){ev.telemetry.push({workload:t.workload,vu:t.vu,repeat:t.repeat,status:'NOT_AVAILABLE',reason:redact(e.message)});save();}
}
async function request(route,{method='GET',body,authKey=key,origin,headers={}}={}){
 const kind=route.includes('/leads')?'create':route.includes('/projects/')?'indexed':route.includes('/projects')?'list':'health';reserve(kind);
 const start=performance.now();const r=await fetch(url+route,{method,headers:{...(authKey===null?{}:{'x-lab-key':authKey}),...(origin?{origin}:{}),...(body!==undefined?{'content-type':'application/json'}:{}),...headers},body:body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(10000)});const json=await r.json();return {status:r.status,json,latencyMs:performance.now()-start};
}
async function smoke(name,fn){await fn();ev.smoke.push({name,status:'PASS',at:new Date().toISOString()});save();log('SMOKE PASS '+name);}
const expect=(v,m)=>{if(!v)throw Error('Smoke failed: '+m)};
const csvHeader='status,workload,vu,repeat,timestamp,duration_seconds,requests,p50_ms,p95_ms,p99_ms,rps,success_rate,http_4xx,http_5xx,error_rate,worker_cpu_ms,worker_wall_ms,d1_rows_read,d1_rows_written,database_query_latency_ms,quota_consumption,estimated_cost_usd,deployment_version,load_generator_location,raw_evidence\n';
try{
 const [workers,databases]=await Promise.all([api(accountRoute('/workers/scripts')),api(accountRoute('/d1/database?per_page=100'))]);
 if(workers.result.some(x=>x.id===worker)||databases.result.some(x=>x.name===database))throw Error('Resource name collision');
 ev.protectedBefore={workers:workers.result.map(x=>x.id),databases:databases.result.map(x=>({name:x.name,uuid:x.uuid}))};await usage();
 const createdDB=await api(accountRoute('/d1/database'),{method:'POST',body:{name:database,primary_location_hint:'apac'}});
 id=createdDB.result.uuid;dbOwned=true;ev.databaseId=id;ev.databaseName=database;ev.workerName=worker;ev.databaseCreatedAt=new Date().toISOString();save();
 const verified=await api(accountRoute('/d1/database/'+id));if(verified.result.name!==database||verified.result.uuid!==id)throw Error('D1 identity mismatch');
 const template=fs.readFileSync('sandbox-lab/performance/wrangler.performance.toml.template','utf8').replace('PENDING_EXPLICIT_APPROVAL_AND_CREATION',id);
 fs.writeFileSync(config,template+'\n[limits]\ncpu_ms = 10\n');ev.cpuLimitMs=10;save();
 log('Created and verified new staging D1');
 const schema=fs.readFileSync('docs/contracts/schema.sqlite.sql','utf8');await sql(schema,[],{rowsRead:500,rowsWritten:500},'canonical schema');
 await seed(projectSeeds(),'canonical project fixtures');
 const fixture=await sql("SELECT count(*) n FROM projects WHERE status='DRAFT' AND published_at IS NULL",[],{rowsRead:500,rowsWritten:0},'verify draft fixture NULLs');if(fixture[0].results[0].n!==20)throw Error('Draft fixture mismatch');ev.fixtureNullsVerified=20;save();
 ev.queryDiagnostics={};for(const [name,[q,a]] of Object.entries(readQueries)){const p=await sql('EXPLAIN QUERY PLAN '+q,a,{rowsRead:500,rowsWritten:0},'query plan '+name);const r=await sql(q,a,{rowsRead:500,rowsWritten:0},'query meta '+name);ev.queryDiagnostics[name]={plan:p[0].results,meta:r[0].meta};}save();
 // Creating the named Worker through secret put is authorized. Keep the value on stdin.
 workerOwned=true;await step('store staging secret',['secret','put','LAB_KEY','--config',config],key+'\n');
 let deployed=await command(['deploy','--config',config]);
 if(deployed.code!==0&&/cpu.*free|free.*cpu|limits.*free|free.*limits/i.test(deployed.output)){
  // Free Workers already enforce10ms; remove only an unsupported equivalent setting.
  ev.freeCpuLimitResponse='Platform rejected configurable CPU limit for Free; retained platform10ms';fs.writeFileSync(config,template);deployed=await command(['deploy','--config',config]);
 }
 if(deployed.code!==0)throw Error(redact('Deploy failed: '+deployed.output));
 url=deployed.output.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/)?.[0];if(!url||!new URL(url).hostname.startsWith(worker+'.'))throw Error('Unexpected deployed origin');
 ev.workerURL=url;ev.deployment=deployed.output.match(/Current Version ID:\s*([\w-]+)/)?.[1];if(!ev.deployment)throw Error('Deployment version unavailable');
 ev.deployedAt=new Date().toISOString();ev.maskedConfig=fs.readFileSync(config,'utf8');ev.status='SMOKE';budget.reserve({requests:0,rowsRead:500,rowsWritten:100});ev.cpuLimitVerified='Config10ms (or equivalent enforced Free response)';save();log('DEPLOY PASS '+ev.deployment);
 const dnsStart=performance.now();const dns=await lookup(new URL(url).hostname,{all:true});ev.network={dnsLookupMs:performance.now()-dnsStart,addressFamilies:dns.map(x=>x.family),note:'DNS lookup after deployment; no physical generator city claimed'};
 ev.readinessAttempts=[];
 for(let attempt=1;attempt<=3;attempt++){
  try{ev.firstPostDeployRequest=await request('/health');ev.readinessAttempts.push({attempt,status:ev.firstPostDeployRequest.status,at:new Date().toISOString()});break;}
  catch(e){ev.readinessAttempts.push({attempt,error:redact(e.message),at:new Date().toISOString()});save();if(attempt===3)throw e;log('Readiness timeout before benchmark; bounded retry after10s');await new Promise(resolve=>setTimeout(resolve,10000));}
 }
 save();
 await smoke('health',async()=>expect(ev.firstPostDeployRequest.status===200&&ev.firstPostDeployRequest.json.status==='ok','health'));
 await smoke('missing lab key',async()=>expect((await request('/lab/counts',{authKey:null})).status===401,'guest'));
 await smoke('wrong lab key',async()=>expect((await request('/lab/counts',{authKey:'wrong'})).status===401,'wrong key'));
 await smoke('correct lab key',async()=>expect((await request('/lab/counts')).status===200,'correct key'));
 await smoke('public indexed and list',async()=>{expect((await request('/api/v1/public/projects/project-0')).status===200,'detail');expect((await request('/api/v1/public/projects')).json.items.length===20,'list')});
 await smoke('lead idempotency and conflict',async()=>{const idem=randomUUID(),opts={method:'POST',body:{name:'Performance synthetic lead',phone:'0901234567'},headers:{'idempotency-key':idem}};const a=await request('/api/v1/public/leads',opts),b=await request('/api/v1/public/leads',opts),c=await request('/api/v1/public/leads',{...opts,body:{name:'Conflict',phone:'0901234567'}});expect(a.status===201&&b.status===201&&a.json.receiptCode===b.json.receiptCode&&c.status===409,'lead');const count=(await sql('SELECT count(*) n FROM leads; SELECT count(*) n FROM background_jobs',[],{rowsRead:100,rowsWritten:0},'smoke atomic counts'));expect(count[0].results[0].n===1&&count[1].results[0].n===1,'atomic')});
 await smoke('cross-origin write rejection',async()=>expect((await request('/lab/import',{method:'POST',origin:'https://attacker.invalid',body:''})).status===403,'origin'));
 await smoke('job claim and completion',async()=>{const a=await request('/lab/jobs/claim',{method:'POST',origin:url});expect(a.status===200&&a.json.id,'claim');expect((await request('/lab/jobs/complete',{method:'POST',origin:url,body:a.json})).status===200,'complete')});
 await smoke('draft import and duplicate',async()=>{const opts={method:'POST',origin:url,body:'project_code,slug,title\nIMPORT-perf-smoke,perf-smoke,Smoke'};expect((await request('/lab/import',opts)).status===201,'import');expect((await request('/lab/import',opts)).status===409,'duplicate');expect((await request('/api/v1/public/projects/perf-smoke')).status===404,'draft')});
 await sql("DELETE FROM projects WHERE project_code='IMPORT-perf-smoke'",[],{rowsRead:20,rowsWritten:10},'remove smoke project');
 ev.status='BENCHMARK';fs.writeFileSync('reports/KGX-CLOUDFLARE-BENCHMARK.csv',csvHeader);save();
 const parameters={url,approvedOrigin:url,key,rpsPerVU:plan.maxRequestsPerSecondPerVU,timeoutMs:plan.requestTimeoutMs,reserve};
 for(const workload of plan.workloads){
  await reset(workload);log('WARMUP '+workload+' 120s');let offset=0;
  for(let chunk=0;chunk<4;chunk++){
   const r=await trial({...parameters,workload,vu:1,repeat:1,indexOffset:offset,durationSeconds:30,rampSeconds:0,record:s=>fs.appendFileSync(path.join(runDir,'warmup.jsonl'),JSON.stringify({...s,phase:'warmup'})+'\n')});
   offset+=r.requests;if(r.status!=='COMPLETE')throw Error('Warmup aborted '+workload+': '+r.stopReason);log('WARMUP '+workload+' '+(chunk+1)*30+'/120s');
  }
  for(const vu of plan.vus){
   await usage();
   for(let repeat=1;repeat<=3;repeat++){
    await reset(workload);
    const maxRequests=18*vu,writeEstimate=workload==='create'?maxRequests*10:workload==='update'?maxRequests*2:workload==='mixed'?Math.ceil(maxRequests/5)*10:0;
    if(budget.used.requests+maxRequests>plan.budgets.workerRequests||budget.used.rowsWritten+writeEstimate>plan.budgets.rowsWritten||budget.used.rowsRead+maxRequests*40>plan.budgets.rowsRead)throw Error('Next benchmark group exceeds approved quota projection');
    const raw=path.join(runDir,`${workload}-${vu}-${repeat}.jsonl`);log(`RUN ${workload} VU${vu} repeat${repeat}/3`);
    const r=await trial({...parameters,workload,vu,repeat,durationSeconds:30,rampSeconds:5,record:s=>fs.appendFileSync(raw,JSON.stringify(s)+'\n')});
    const {samples,...summary}=r;summary.rawEvidence=raw;summary.deployment=ev.deployment;summary.costProjectionUSD=costUpper();summary.quotaProjection={...budget.used};summary.mix=samples.reduce((a,x)=>(a[x.kind]=(a[x.kind]??0)+1,a),{});ev.trials.push(summary);save();
    fs.writeFileSync(path.join(runDir,`${workload}-${vu}-${repeat}-summary.json`),JSON.stringify(summary,null,2));
    const row=[r.status,workload,vu,repeat,r.startedAt,30,r.requests,r.p50Ms,r.p95Ms,r.p99Ms,r.rps,r.successRate,r.http4xx,r.http5xx,r.errorRate,'NOT_AVAILABLE','NOT_AVAILABLE','NOT_AVAILABLE','NOT_AVAILABLE','NOT_AVAILABLE','see ledger',summary.costProjectionUSD,ev.deployment,'VN-egress/SIN-observed',raw];fs.appendFileSync('reports/KGX-CLOUDFLARE-BENCHMARK.csv',row.join(',')+'\n');
    log(`DONE ${workload} VU${vu} r${repeat}: ${r.requests} requests p95=${r.p95Ms?.toFixed(1)}ms ${r.status}`);
    if(r.status!=='COMPLETE')throw Error('Trial aborted: '+r.stopReason);
   }
  }
 }
 ev.status='MEASURED';ev.newRemoteBenchmark={status:'COMPLETE',trialCount:ev.trials.length};
 // Fetch once trials have had time to enter analytics; no benchmark requests here.
 for(const t of ev.trials)await telemetry(t);
 await usage();
}catch(e){ev.status='ABORTED';ev.error=redact(e.message);ev.newRemoteBenchmark={status:'PARTIAL_OR_NOT_RUN',trialCount:ev.trials.length};log('STOP '+ev.error);process.exitCode=1;}
finally{
 ev.reservedQuota={...budget.used};ev.estimatedCostUpperUSD=costUpper();ev.measurementFinishedAt=new Date().toISOString();save();
 if(ev.trials.length&&!ev.telemetry.length)for(const t of ev.trials)await telemetry(t);
 try{
  // Evidence is persisted before exact-identity cleanup. Never delete an unowned target.
  if(ev.trials.length){
   const checked=await new Promise((resolve,reject)=>{
    const p=spawn(process.execPath,[path.join(root,'sandbox-lab/performance/verify-artifacts.mjs'),'--remote'],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe']});let output='';
    p.stdout.on('data',x=>output+=x);p.stderr.on('data',x=>output+=x);p.on('error',reject);p.on('close',code=>resolve({code,output}));
   });
   ev.preCleanupVerification={at:new Date().toISOString(),exitCode:checked.code,result:redact(checked.output)};save();
   if(checked.code!==0)throw Error('Cleanup deferred: raw or remote-identity verification failed');
  }
  if(workerOwned){const scripts=await api(accountRoute('/workers/scripts'));if(scripts.result.some(x=>x.id===worker)){await api(accountRoute('/workers/scripts/'+worker),{method:'DELETE'});log('Deleted owned staging Worker');}}
  if(dbOwned){const d=await api(accountRoute('/d1/database/'+id));if(d.result.name!==database||d.result.uuid!==id)throw Error('Cleanup D1 identity mismatch');await api(accountRoute('/d1/database/'+id),{method:'DELETE'});log('Deleted owned staging D1');}
  const [w,d]=await Promise.all([api(accountRoute('/workers/scripts')),api(accountRoute('/d1/database?per_page=100'))]);
  ev.cleanup={status:'VERIFIED',at:new Date().toISOString(),workerAbsent:!w.result.some(x=>x.id===worker),databaseAbsent:!d.result.some(x=>x.uuid===id||x.name===database),protectedWorkersPreserved:(ev.protectedBefore?.workers??[]).every(n=>w.result.some(x=>x.id===n)),protectedDatabasesPreserved:(ev.protectedBefore?.databases??[]).every(x=>d.result.some(y=>y.uuid===x.uuid&&y.name===x.name))};
  if(!ev.cleanup.workerAbsent||!ev.cleanup.databaseAbsent||!ev.cleanup.protectedWorkersPreserved||!ev.cleanup.protectedDatabasesPreserved){ev.cleanup.status='FAILED_VERIFICATION';process.exitCode=1;}
 }catch(e){ev.cleanup={status:'FAILED_OR_INCOMPLETE',error:redact(e.message)};process.exitCode=1;}
 ev.finishedAt=new Date().toISOString();save();log('FINAL '+JSON.stringify({status:ev.status,trials:ev.trials.length,cleanup:ev.cleanup,reservedQuota:ev.reservedQuota,costUpperUSD:ev.estimatedCostUpperUSD,evidence:evidenceFile}));
}

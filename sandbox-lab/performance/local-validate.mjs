import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';
import {build} from 'esbuild';
import {projectSeeds,jobSeeds,readQueries,sqlLiteral} from './fixtures.mjs';
import {trial,summarize} from './runner.mjs';
import {QuotaBudget} from './quota.mjs';
import {createApp} from '../core.mjs';
import {operation} from './runner.mjs';
const lab=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');process.chdir(lab);
const output=path.resolve('../reports/KGX-LOCAL-HARNESS-VALIDATION.json');
const {outputFiles}=await build({absWorkingDir:lab,entryPoints:['worker.mjs'],bundle:true,format:'esm',platform:'browser',write:false});
const key='local-validation-only';
const mf=new Miniflare({modules:true,script:outputFiles[0].text,compatibilityDate:'2025-04-01',d1Databases:['DB'],bindings:{LAB_KEY:key,ARCH:'R0'}});
const report={at:new Date().toISOString(),scope:'Harness validation only; not remote performance',compatibilityDate:'2025-04-01',remoteCompatibilityDate:'2026-11-15',checks:[],queries:{},trials:[]};
try{
 assert.equal(sqlLiteral(null),'NULL');assert.equal(sqlLiteral("a'b"),"'a''b'");report.checks.push('SQL fixture NULL and quote serialization');
 const db=await mf.getD1Database('DB');
 const schema=fs.readFileSync('../docs/contracts/schema.sqlite.sql','utf8').replace(/^--.*$/gm,'');
 for(const m of schema.matchAll(/CREATE TRIGGER[\s\S]*?END;|CREATE (?:UNIQUE )?(?:TABLE|INDEX)[\s\S]*?;/g))await db.prepare(m[0]).run();
 const seeds=projectSeeds(),seedHash=createHash('sha256').update(JSON.stringify(seeds)).digest('hex');
 const prior=JSON.parse(fs.readFileSync('results/2026-11-15T03-43-27-007Z/manifest.json'));
 assert.equal(seedHash,prior.seedHash);report.seedHash=seedHash;report.checks.push('Identical project seed hash');
 for(let i=0;i<seeds.length;i+=25)await db.batch(seeds.slice(i,i+25).map(([q,a])=>db.prepare(q).bind(...a)));
 const jobs=jobSeeds();for(let i=0;i<jobs.length;i+=25)await db.batch(jobs.slice(i,i+25).map(([q,a])=>db.prepare(q).bind(...a)));
 // Calibrate query accounting without changing the deployed adapter.
 const tally={rowsRead:0,rowsWritten:0};
 const account=responses=>{for(const r of responses){tally.rowsRead+=r.meta.rows_read;tally.rowsWritten+=r.meta.rows_written;}};
 const measuredDB={all:async(q,a=[])=>{const r=await db.prepare(q).bind(...a).all();account([r]);return r.results;},get:async(q,a=[])=>{const r=await db.prepare(q).bind(...a).all();account([r]);return r.results[0]??null;},atomic:async statements=>{const r=await db.batch(statements.map(([q,a])=>db.prepare(q).bind(...a)));account(r);return r;}};
 const app=createApp(measuredDB,{key,architecture:'R0'});report.localQuotaCalibration={};
 for(const workload of ['health','indexed','list','create','update']){
  tally.rowsRead=0;tally.rowsWritten=0;const op=operation(workload,399);
  const r=await app.request('http://localhost'+op.route,{...op.opts,headers:{...op.opts.headers,'x-lab-key':key,origin:'http://localhost'}});
  assert.equal(r.status,op.expected);report.localQuotaCalibration[workload]={...tally};
 }
 const reset=await db.prepare("UPDATE background_jobs SET state='RUNNING',completed_at=NULL,lease_until=? WHERE id LIKE 'perf-job-%'").bind(Date.now()+3600000).run();
 report.localQuotaCalibration.reset400Jobs={rowsRead:reset.meta.rows_read,rowsWritten:reset.meta.rows_written};
 const cleanup=await db.batch([db.prepare("DELETE FROM background_jobs WHERE id NOT LIKE 'perf-job-%'"),db.prepare('DELETE FROM leads')]);
 report.localQuotaCalibration.cleanupOneLeadAndJob={rowsRead:cleanup.reduce((a,x)=>a+x.meta.rows_read,0),rowsWritten:cleanup.reduce((a,x)=>a+x.meta.rows_written,0)};
 for(const [name,[q,a]] of Object.entries(readQueries)){
  const plan=await db.prepare('EXPLAIN QUERY PLAN '+q).bind(...a).all();
  const response=await db.prepare(q).bind(...a).all();
  report.queries[name]={plan:plan.results,meta:response.meta,scope:'Local D1 diagnostic; never Cloudflare query-latency evidence'};
 }
 for(const vu of [1,5,10,20])for(const workload of ['health','indexed','list','create','update','mixed']){
  if(workload==='update')await db.prepare("UPDATE background_jobs SET state='RUNNING',completed_at=NULL WHERE id LIKE 'perf-job-%'").run();
  const r=await trial({url:'http://localhost',key,workload,vu,repeat:1,durationSeconds:.05,rampSeconds:0,fetcher:(url,opts)=>mf.dispatchFetch(url,opts)});
  assert.equal(r.status,'COMPLETE',`${workload}/${vu}: ${r.stopReason}`);assert(r.requests>=1);report.trials.push({workload,vu,status:'PASS',requests:r.requests});
 }
 const stats=summarize([{latencyMs:10,status:200,ok:true},{latencyMs:30,status:503,ok:false}],1000);
 assert.equal(stats.p95Ms,30);assert.equal(stats.errorRate,.5);assert.equal(stats.rps,2);report.checks.push('Percentiles/status/error/RPS arithmetic');
 let requests=0;
 const blocked=await trial({url:'http://localhost',key,workload:'health',vu:1,repeat:1,durationSeconds:.05,rampSeconds:0,reserve:()=>{throw Error('Budget exhausted')},fetcher:()=>{requests++;throw Error('Must never execute')}});
 assert.equal(requests,0);assert.equal(blocked.status,'ABORTED');report.checks.push('Budget exhaustion stops before request');
 assert.equal(blocked.requests,0);assert(blocked.elapsedMs>=0);
 const rampAbort=await trial({url:'http://localhost',key,workload:'health',vu:1,repeat:1,durationSeconds:.05,rampSeconds:5,reserve:()=>{throw Error('Budget exhausted')}});assert.equal(rampAbort.elapsedMs,0);assert.equal(rampAbort.requests,0);report.checks.push('Ramp abort has no negative duration or phantom request');
 await assert.rejects(trial({url:'https://unapproved.invalid',key,workload:'health',vu:1,repeat:1}),/approved origin/);report.checks.push('Unapproved HTTPS origin rejected before dispatch');
 const budget=new QuotaBudget({workerRequests:1,rowsRead:2,rowsWritten:3});budget.reserve({rowsRead:2,rowsWritten:3});assert.throws(()=>budget.reserve({}),/quota projection/);assert.equal(budget.used.requests,1);assert.throws(()=>budget.headroom(null),/unavailable/);report.checks.push('Atomic quota reservation and unknown-usage rejection');
 for(const value of [NaN,Infinity,-1,.5])assert.throws(()=>budget.reserve({requests:value}),/Invalid/);assert.equal(budget.used.requests,1);report.checks.push('NaN/infinite/negative/fractional quota rejected without mutation');
 const broken=await trial({url:'http://localhost',key,workload:'health',vu:1,repeat:1,durationSeconds:.05,rampSeconds:0,fetcher:async()=>new Response('{}',{status:503})});assert.equal(broken.status,'ABORTED');report.checks.push('Unexpected 5xx stops group');
 report.status='PASS';
}catch(e){report.status='FAIL';report.error=e.message;process.exitCode=1}finally{await mf.dispose();fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,checks:report.checks,trials:report.trials.length,error:report.error,output},null,2))}


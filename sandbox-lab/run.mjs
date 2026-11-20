import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {performance} from 'node:perf_hooks';
import {Miniflare} from 'miniflare';
import {build} from 'esbuild';
import sharp from 'sharp';

const root=path.dirname(fileURLToPath(import.meta.url)),workspace=path.dirname(root);
process.chdir(root);
const seconds=Number(process.argv.find(s=>s.startsWith('--seconds='))?.split('=')[1]??2);
if(!Number.isFinite(seconds)||seconds<1||seconds>30)throw new Error('--seconds must be 1..30; local preliminary run only');
const runId=new Date().toISOString().replace(/[:.]/g,'-'),resultDir=path.join(root,'results',runId),state=path.join(root,'.state',runId);
fs.mkdirSync(resultDir,{recursive:true});fs.mkdirSync(state,{recursive:true});
const schemaPath=path.join(workspace,'docs/contracts/schema.sqlite.sql'),schema=fs.readFileSync(schemaPath,'utf8');
const key=randomBytes(32).toString('hex'); // Never written to reports.
const adversarial=process.argv.includes('--adversarial');
const results=[];
const hash=v=>createHash('sha256').update(v).digest('hex');
function seedStatements(){
 const statements=[];
 for(let i=0;i<5;i++)statements.push(['INSERT INTO project_categories VALUES (?,?,?,?)',['cat-'+i,'type-'+i,'Category '+i,i]]);
 for(let i=0;i<200;i++)statements.push(['INSERT INTO projects (id,project_code,slug,title,category_id,summary,body_document,status,published_at,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,0,?,?)',['p-'+i,'PROJECT-'+i,'project-'+i,'Project '+i,'cat-'+(i%5),'Synthetic data',JSON.stringify({schemaVersion:1,blocks:[{type:'paragraph',text:'Synthetic project '+i}]}),i<180?'PUBLISHED':'DRAFT',i<180?1000+i:null,1000,1000]]);
 return statements;
}
const seeds=seedStatements();
function initFile(file){const db=new DatabaseSync(file);db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL');db.exec(schema);db.exec('BEGIN');for(const [q,a]of seeds)db.prepare(q).run(...a);db.exec('COMMIT');db.close();}
function safeUrl(value){const u=new URL(value);if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port||u.username||u.password)throw new Error('Refusing non-loopback target');return u.origin;}
async function startChild(command,args,file,architecture){
 const start=performance.now();
 const child=spawn(command,args,{cwd:root,windowsHide:true,env:{...process.env,KGX_LAB_DB:file,KGX_LAB_KEY:key,KGX_LAB_ARCH:architecture},stdio:['ignore','pipe','pipe']});
 let stderr='',stdout='';child.stderr.on('data',b=>{stderr=(stderr+b.toString()).slice(-4000)});
 const ready=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{child.kill();reject(new Error('server start timeout: '+stderr))},30000);
  child.on('error',e=>{clearTimeout(timer);reject(e)});
  child.on('exit',code=>{clearTimeout(timer);reject(new Error('server exited '+code+': '+stderr))});
  child.stdout.on('data',b=>{stdout+=b.toString();for(const line of stdout.split('\n')){try{const v=JSON.parse(line);if(v.ready){clearTimeout(timer);resolve(v);return}}catch{}}});
 });
 const control={
  get:async(sql,args=[])=>{const connection=new DatabaseSync(file);try{return connection.prepare(sql).get(...args)}finally{connection.close()}},
  execute:async(sql,args=[])=>{const connection=new DatabaseSync(file);connection.exec('PRAGMA foreign_keys=ON');try{return connection.prepare(sql).run(...args)}finally{connection.close()}},
  lock:async()=>{const connection=new DatabaseSync(file);connection.exec('PRAGMA busy_timeout=100; BEGIN IMMEDIATE');let released=false;return ()=>{if(!released){released=true;connection.exec('ROLLBACK');connection.close()}}},
 };
 return {url:safeUrl(ready.url),runtime:ready.runtime,startMs:performance.now()-start,control,captureLogs:()=>stdout+'\n'+stderr,stop:async()=>{if(child.exitCode===null){await new Promise(resolve=>{child.once('exit',resolve);child.kill();setTimeout(resolve,3000).unref()})}},dbFile:file};
}
async function startWorker(architecture){
 const start=performance.now();const out=path.join(state,'worker.js');
 if(!fs.existsSync(out))await build({entryPoints:[path.join(root,'worker.mjs')],bundle:true,format:'esm',platform:'browser',outfile:out,logLevel:'silent'});
 const mf=new Miniflare({modules:true,scriptPath:out,compatibilityDate:'2025-04-01',host:'127.0.0.1',port:0,d1Databases:{DB:'kgx-lab'},d1Persist:path.join(state,'d1-'+architecture),bindings:{LAB_KEY:key,ARCH:architecture}});
 try{
  const d1=await mf.getD1Database('DB');
  const stripped=schema.replace(/^--.*$/gm,'');
  const stmts=[...stripped.matchAll(/CREATE TRIGGER[\s\S]*?END;|CREATE (?:UNIQUE )?(?:TABLE|INDEX)[\s\S]*?;/g)].map(m=>m[0]);
  for(const sql of stmts)await d1.prepare(sql).run();
  for(let i=0;i<seeds.length;i+=25)await d1.batch(seeds.slice(i,i+25).map(([q,a])=>d1.prepare(q).bind(...a)));
  const url=safeUrl((await mf.ready).toString());
  return {url,runtime:'workerd local / Miniflare '+JSON.parse(fs.readFileSync(path.join(root,'node_modules/miniflare/package.json'),'utf8')).version,startMs:performance.now()-start,control:{get:async(sql,args=[])=>d1.prepare(sql).bind(...args).first(),execute:async(sql,args=[])=>d1.prepare(sql).bind(...args).run()},stop:()=>mf.dispose()};
 }catch(e){await mf.dispose();throw e;}
}
async function request(server,route,{method='GET',body,admin=false,headers={}}={}){
 const url=safeUrl(server.url)+route;
 const response=await fetch(url,{method,headers:{...(admin?{'x-lab-key':key,origin:server.url}:{}),...(body!==undefined?{'content-type':'application/json'}:{}),...headers},body:body===undefined?undefined:typeof body==='string'||body instanceof Uint8Array?body:JSON.stringify(body),signal:AbortSignal.timeout(15000),redirect:'error'});
 const text=await response.text();let json;try{json=JSON.parse(text)}catch{json=null};return {status:response.status,json,headers:response.headers,bytes:Buffer.byteLength(text)};
}
async function security(server){
 const checks=[];
 async function check(name,fn){try{const detail=await fn();checks.push({name,status:'PASS',detail:detail??null})}catch(e){checks.push({name,status:'FAIL',detail:String(e.message)})}}
 const expect=(condition,message)=>{if(!condition)throw new Error(message)};
 await check('admin capability required',async()=>expect((await request(server,'/lab/counts')).status===401,'Admin endpoint accessible'));
 await check('cross-origin write blocked',async()=>expect((await request(server,'/lab/import',{method:'POST',admin:true,body:'',headers:{origin:'https://attacker.invalid'}})).status===403,'Cross-origin accepted'));
 await check('draft detail private',async()=>expect((await request(server,'/api/v1/public/projects/project-190')).status===404,'Draft leaked'));
 await check('OWASP negative: forged capability rejected',async()=>expect((await request(server,'/lab/counts',{headers:{'x-lab-key':'forged-capability'}})).status===401,'Forged capability accepted'));
 await check('OWASP negative: client-supplied estimate amount rejected without writes',async()=>{
  const before=(await request(server,'/lab/counts',{admin:true})).json;
  const r=await request(server,'/api/v1/public/leads',{method:'POST',body:{name:'Security fixture',phone:'0901234567',totalAmount:1},headers:{'idempotency-key':randomUUID()}});
  const after=(await request(server,'/lab/counts',{admin:true})).json;
  expect(r.status===422&&before.leads===after.leads&&before.jobs===after.jobs,'Untrusted amount accepted or writes occurred');
 });
 await check('SQL injection filter parameterized',async()=>{const r=await request(server,"/api/v1/public/projects?category="+encodeURIComponent("' OR 1=1 --"));expect(r.status===200&&r.json.items.length===0,'Injection changes query')});
 await check('invalid contact rejected',async()=>expect((await request(server,'/api/v1/public/leads',{method:'POST',body:{name:'',phone:'123'},headers:{'idempotency-key':randomUUID()}})).status===422,'Invalid lead accepted'));
 await check('malformed JSON safe error',async()=>{const r=await request(server,'/api/v1/public/leads',{method:'POST',body:'{',headers:{'idempotency-key':randomUUID()}});expect(r.status===400&&!JSON.stringify(r.json).includes('SELECT'),'Malformed JSON leaks detail')});
 await check('lead idempotency concurrent + atomic job',async()=>{
  const before=(await request(server,'/lab/counts',{admin:true})).json;const idem=randomUUID();
  const responses=await Promise.all(Array.from({length:8},()=>request(server,'/api/v1/public/leads',{method:'POST',body:{name:'Lab lead',phone:'0901234567'},headers:{'idempotency-key':idem}})));
  const after=(await request(server,'/lab/counts',{admin:true})).json;
  expect(responses.every(r=>r.status===201)&&new Set(responses.map(r=>r.json.receiptCode)).size===1,'Retry failed or different receipt');expect(after.leads-before.leads===1&&after.jobs-before.jobs===1,'Duplicate/partial lead+job');
  const conflict=await request(server,'/api/v1/public/leads',{method:'POST',body:{name:'Different',phone:'0901234567'},headers:{'idempotency-key':idem}});expect(conflict.status===409,'Key payload conflict accepted');
 });
 await check('injected transaction failure rolls back lead and job',async()=>{
  const before=(await request(server,'/lab/counts',{admin:true})).json;
  const r=await request(server,'/lab/fail-lead',{method:'POST',admin:true,body:{name:'Rollback',phone:'0901234567'},headers:{'idempotency-key':randomUUID()}});
  const after=(await request(server,'/lab/counts',{admin:true})).json;expect(r.status===503&&before.leads===after.leads&&before.jobs===after.jobs,'Partial commit');
 });
 await check('job claim exclusive + stale token rejected',async()=>{
  const claims=await Promise.all(Array.from({length:8},()=>request(server,'/lab/jobs/claim',{method:'POST',admin:true})));
  const leased=claims.map(r=>r.json).filter(v=>v?.id);expect(leased.length===1,'One pending job claimed repeatedly');
  const j=leased[0];expect((await request(server,'/lab/jobs/complete',{method:'POST',admin:true,body:{id:j.id,lease_token:randomUUID()}})).status===409,'Stale owner completed');
  expect((await request(server,'/lab/jobs/complete',{method:'POST',admin:true,body:j})).status===200,'Current owner cannot complete');
 });
 await check('no-store + nosniff response headers',async()=>{const r=await request(server,'/api/v1/public/projects');expect(r.headers.get('cache-control')==='no-store'&&r.headers.get('x-content-type-options')==='nosniff','Missing security header')});
 return checks;
}
const percentile=(v,p)=>{const s=[...v].sort((a,b)=>a-b);return s[Math.min(s.length-1,Math.ceil(s.length*p)-1)]??null};
async function load(server,repeat){
 const samples=[];let errors=0,requests=0;const deadline=performance.now()+seconds*1000,start=performance.now();
 await Promise.all(Array.from({length:10},async(_,i)=>{while(performance.now()<deadline){const t=performance.now();try{const route=(requests++%2)?'/api/v1/public/projects/project-'+(i%100):'/api/v1/public/projects';const r=await request(server,route);if(r.status!==200)errors++;}catch{errors++}samples.push(performance.now()-t)}}));
 return {repeat,concurrency:10,requestedSeconds:seconds,elapsedMs:performance.now()-start,requests:samples.length,errors,p50Ms:percentile(samples,.5),p95Ms:percentile(samples,.95),p99Ms:percentile(samples,.99),rps:samples.length/((performance.now()-start)/1000),samples};
}
async function importTest(server){
 const prefix=randomUUID().slice(0,8);const csv=['project_code,slug,title',...Array.from({length:500},(_,i)=>`IMPORT-${prefix}-${i},import-${prefix}-${i},Imported ${i}`)].join('\n');
 const before=(await request(server,'/lab/counts',{admin:true})).json;const t=performance.now();const r=await request(server,'/lab/import',{method:'POST',admin:true,body:csv});const elapsedMs=performance.now()-t;
 const after=(await request(server,'/lab/counts',{admin:true})).json;const retry=await request(server,'/lab/import',{method:'POST',admin:true,body:csv});
 const tooMany=await request(server,'/lab/import',{method:'POST',admin:true,body:csv+'\nIMPORT-extra,extra,Extra'});
 return {scope:'narrow three-column fixture, NOT full CSV v1',status:r.status===201&&after.imports-before.imports===500&&retry.status===409&&tooMany.status===413?'PASS':'FAIL',elapsedMs,created:after.imports-before.imports,retryStatus:retry.status,overLimitStatus:tooMany.status};
}
const image=await sharp({create:{width:2400,height:1600,channels:4,background:{r:35,g:97,b:48,alpha:.7}}}).png().toBuffer();
async function imageTest(server){
 const t=performance.now();const r=await request(server,'/lab/image',{method:'POST',admin:true,body:image,headers:{'content-type':'image/png'}});
 if(r.status===501)return {status:'NOT_TESTED',reason:'Native/managed image adapter unavailable in this local slice'};
 const invalid=await request(server,'/lab/image',{method:'POST',admin:true,body:'not-an-image'});
 return {status:r.status===200&&r.json?.variants?.length===4&&invalid.status===415?'PASS':'FAIL',elapsedMs:performance.now()-t,inputBytes:image.length,variants:r.json?.variants,scope:'synthetic solid-color RGBA; not representative photo quality/EXIF test'};
}
function backupTest(file){if(!file)return {status:'NOT_TESTED',reason:'Local D1 provider backup/restore not implemented; no remote backup test'};const t=performance.now();const raw=new DatabaseSync(file);const out=file+'.backup';raw.prepare('VACUUM INTO ?').run(out);const source=raw.prepare('SELECT count(*) n FROM leads').get().n;raw.close();const restored=new DatabaseSync(out);const ok=restored.prepare('PRAGMA integrity_check').get().integrity_check==='ok'&&restored.prepare('SELECT count(*) n FROM leads').get().n===source;restored.close();return {status:ok?'PASS':'FAIL',elapsedMs:performance.now()-t,bytes:fs.statSync(out).size,scope:'local DB snapshot roundtrip only; Media/production restore NOT_TESTED'}};
function scanExisting(){
 const findings=[];let scanned=0;
 const roots=['kgx-app/server','kgx-app/public','kgx-app/admin','cloudflare-worker/src'];
 const rules=[['HARDCODED_CREDENTIAL_REVIEW',/(?:password|passwd|pwd)\s*[:=]\s*['"][^'"]{8,}['"]/i],['DYNAMIC_HTML_REVIEW',/\.innerHTML\s*=/],['DYNAMIC_EXECUTION_REVIEW',/\beval\s*\(|new\s+Function\s*\(/],['STRUCTURED_SECRET_REVIEW',/AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9_]{36,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/]];
 for(const rel of roots){const folder=path.join(workspace,rel);if(!fs.existsSync(folder))continue;for(const name of fs.readdirSync(folder,{recursive:true})){const file=path.join(folder,name);if(!fs.statSync(file).isFile()||!/[.](ts|js|mjs)$/.test(file))continue;scanned++;const lines=fs.readFileSync(file,'utf8').split('\n');lines.forEach((line,i)=>{for(const [code,pattern]of rules)if(pattern.test(line))findings.push({file:path.relative(workspace,file).replaceAll('\\','/'),line:i+1,code,status:'REVIEW_REQUIRED',note:'Pattern only; no secret value or source snippet stored.'})})}}
 return {scanned,findings,scope:'Read-only pattern scan of legacy prototypes; not confirmed exploitability. Original source not modified.'};
}
const bun=path.join(root,'node_modules/@oven/bun-windows-x64/bin/bun.exe'),goBinary=path.join(root,'go-lab/kgx-go.exe');
const only=process.argv.find(s=>s.startsWith('--only='))?.split('=')[1];
const candidates=[{id:'A-node',command:process.execPath,args:['--no-warnings',path.join(root,'server.mjs')]},{id:'B-workers-local',worker:true},{id:'C-bun',command:bun,args:[path.join(root,'server.mjs')]},{id:'D-go',command:goBinary,args:[]}].filter(c=>!only||c.id===only);
if(!candidates.length)throw new Error('Unknown --only candidate');
const manifest={runId,scope:'local preliminary architecture slice; not production ranking',host:{platform:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model,logicalCpus:os.cpus().length,totalMemoryBytes:os.totalmem(),node:process.version},secondsPerRepeat:seconds,repeats:3,concurrency:10,schemaHash:hash(schema),seedHash:hash(JSON.stringify(seeds)),openapiHash:hash(fs.readFileSync(path.join(workspace,'docs/contracts/openapi.json'))),architectureDocHash:hash(fs.readFileSync(path.join(workspace,'docs/SANDBOX_ARCHITECTURE.md'))),packageLockHash:hash(fs.readFileSync(path.join(root,'package-lock.json'))),dataset:{projects:200,published:180,draft:20},knownLimitations:['No Docker engine/resource cap','Windows local only; same-host load generator','Synthetic image only; no real portfolio photo quality evaluation','No Cloudflare remote D1/R2/Images quotas or deployed latency','Not all 45 API operations implemented','Lab capability token is not production session/CSRF authentication','Full CSV template/estimator/Media privacy/UI conformance not implemented','No real email delivery/provider outage or cold deploy/ops cost tests']};
manifest.adversarial=adversarial;
fs.writeFileSync(path.join(resultDir,'manifest.json'),JSON.stringify(manifest,null,2));
manifest.sourceHashes=Object.fromEntries(['core.mjs','transport.mjs','sqlite-adapter.mjs','server.mjs','worker.mjs','run.mjs','adversarial.mjs','scenarios.json','go-lab/main.go','go-lab/go.mod','go-lab/go.sum'].filter(f=>fs.existsSync(path.join(root,f))).map(f=>[f,hash(fs.readFileSync(path.join(root,f)))]));
manifest.goBinary=fs.existsSync(goBinary)?{bytes:fs.statSync(goBinary).size,sha256:hash(fs.readFileSync(goBinary))}:null;
fs.writeFileSync(path.join(resultDir,'manifest.json'),JSON.stringify(manifest,null,2));
for(const candidate of candidates){
 const architectures=candidate.worker?['R0']:adversarial?['R1']:candidate.id==='C-bun'?['R0','R1']:['R1','R0'];
 for(const architecture of architectures){
  const row={candidate:candidate.id,architecture,status:'NOT_TESTED'};let server;
  console.log(`START ${candidate.id} ${architecture}`);
  try{
   if(!candidate.worker&&!fs.existsSync(candidate.command))throw new Error('Runtime/binary unavailable');
   let file;if(!candidate.worker){file=path.join(state,candidate.id+'-'+architecture+'.sqlite');initFile(file)}
   server=candidate.worker?await startWorker(architecture):await startChild(candidate.command,candidate.args,file,architecture);
   row.runtime=server.runtime;row.engine=(await request(server,'/lab/version',{admin:true})).json;row.startupMs=server.startMs;row.security=await security(server);row.import=await importTest(server);row.image=await imageTest(server);
   if(adversarial){const {runAdversarial}=await import('./adversarial.mjs');row.adversarial=await runAdversarial({server,request,root,workspace,progress:message=>console.log(candidate.id+' '+message)});}
   try { await request(server,'/api/v1/public/projects'); } catch(e) {
    row.warmupConnectionWarning=String(e.cause?.message??e.message);
    await request(server,'/api/v1/public/projects');
   }
   row.performance=[];for(let repeat=1;repeat<=3;repeat++){row.performance.push(await load(server,repeat));console.log(`MEASURED ${candidate.id} ${architecture} repeat ${repeat}`)}
   row.status=row.security.every(c=>c.status==='PASS')&&row.import.status==='PASS'&&row.performance.every(p=>p.errors===0)&&row.image.status!=='FAIL'?'MEASURED_SLICE_PASS':'MEASURED_SLICE_FAIL';
   if(row.adversarial?.some(c=>c.status==='FAIL'))row.status='ADVERSARIAL_FAIL';
  }catch(e){row.error=String(e.message+(e.cause?' / '+String(e.cause.message??e.cause):'')).replaceAll(key,'[REDACTED]');row.status=server?'ERROR':'UNAVAILABLE'}
  finally{if(server){await server.stop();try{row.backup=backupTest(server.dbFile)}catch(e){row.backup={status:'FAIL',reason:String(e.message)}}}}
  results.push(row);fs.writeFileSync(path.join(resultDir,'results.json'),JSON.stringify(results,null,2));console.log(`DONE ${candidate.id} ${architecture}: ${row.status}`);
 }
}
const scan=scanExisting();fs.writeFileSync(path.join(resultDir,'static-review.json'),JSON.stringify(scan,null,2));
for(const file of ['audit.json','audit-before-overrides.json','package-lock.json','package.json'])if(fs.existsSync(path.join(root,file)))fs.copyFileSync(path.join(root,file),path.join(resultDir,file));
let audit;try{audit=JSON.parse(fs.readFileSync(path.join(root,'audit.json'),'utf8').replace(/^\uFEFF/,''))}catch{audit={status:'NOT_TESTED'}}
const lines=['# KGX Sandbox Experiment Report',`Run: ${runId}`,'','**Preliminary local slice only. No production winner or "no risk" conclusion.**','','Architecture written before test: [SANDBOX_ARCHITECTURE.md](../../../docs/SANDBOX_ARCHITECTURE.md).','','| Candidate | Variant | Status | Median read p95 ms | Median req/s | CSV500 ms | Image | DB snapshot |','|---|---|---|---:|---:|---:|---|---|'];
for(const r of results){const med=k=>r.performance?percentile(r.performance.map(v=>v[k]),.5)?.toFixed(2):'—';lines.push(`| ${r.candidate} | ${r.architecture} | ${r.status} | ${med('p95Ms')} | ${med('rps')} | ${r.import?.elapsedMs?.toFixed(2)??'—'} | ${r.image?.status??'NOT_TESTED'} | ${r.backup?.status??'NOT_TESTED'} |`)}
lines.push('','## Measured security checks');for(const r of results){lines.push('',`### ${r.candidate} ${r.architecture}`);if(r.error)lines.push(`- Setup/runtime error: ${r.error.replaceAll('\n',' ')}`);for(const c of r.security??[])lines.push(`- ${c.status}: ${c.name}${c.status==='FAIL'?': '+c.detail:''}`)}
lines.push('','## Architecture interpretation','R1 changes prepared-statement reuse only; core, indices, query results and transaction rules stay the same. Worker R1 is not measured because recreating client statement objects is not equivalent to a server prepared-plan cache. Differences are micro-optimization evidence, not proof of a better overall architecture.','No maintainability/extensibility winner: source/toolchain inventory is observable, but production module-change/deploy drills are NOT_TESTED.','', '## Security and dependency review',`Legacy pattern scan: ${scan.scanned} files, ${scan.findings.length} review flags. Values intentionally not printed; see static-review.json. Patterns are not confirmed vulnerabilities.`, `Dependency audit: ${JSON.stringify(audit.metadata?.vulnerabilities??audit.error??audit.status??'See audit.json')}.`, '', '## Limitations',...manifest.knownLimitations.map(x=>'- '+x),'','The full TDD 35/25/20/20 score is NOT_TESTED. Real provider tests, Media+DB recovery, deployed security review, complete contract conformance and Solo Admin deployment drills remain necessary before production selection.','','## Raw evidence','manifest.json; results.json (including latency samples); static-review.json; package-lock.json in sandbox-lab.');
fs.writeFileSync(path.join(resultDir,'REPORT.md'),lines.join('\n')+'\n');fs.writeFileSync(path.join(root,'results','latest.json'),JSON.stringify({runId,report:path.relative(workspace,path.join(resultDir,'REPORT.md'))},null,2));
console.log('REPORT '+path.join(resultDir,'REPORT.md'));
if(results.some(r=>r.status==='MEASURED_SLICE_FAIL'||r.status==='ADVERSARIAL_FAIL'||r.status==='ERROR'))process.exitCode=1;

if(results.length===4){
 const labels={'A-node':'Node.js + Hono + SQLite WAL','B-workers-local':'Cloudflare Workers + Hono + local D1 (Miniflare)','C-bun':'Bun + Hono + SQLite WAL','D-go':'Go + SQLite'};
 for(const r of results){
  const safe=r.candidate.replace(/[^a-z0-9-]/gi,'-').toLowerCase();
  const med=k=>r.performance?percentile(r.performance.map(v=>v[k]),.5)?.toFixed(2):'NOT_TESTED';
  const failed=(r.adversarial??[]).filter(x=>x.status==='FAIL');
  const body=['# KGX Sandbox — '+labels[r.candidate],`Run: ${runId}`,'','**Kết luận: '+r.status+' trên measured slice local. Không phải production pass, Cloudflare deployed benchmark hay tuyên bố ASVS L2.**','','| Hạng mục | Kết quả |','|---|---|',`| Read p95 median (3 lượt, ms) | ${med('p95Ms')} |`,`| Throughput median (req/s) | ${med('rps')} |`,`| CSV fixture import (ms) | ${r.import?.elapsedMs?.toFixed(2)??'NOT_TESTED'} |`,`| Image adapter | ${r.image?.status??'NOT_TESTED'} |`,`| Backup fixture | ${r.backup?.status??'NOT_TESTED'} |`,`| Security slice | ${(r.security??[]).filter(x=>x.status==='PASS').length}/${r.security?.length??0} PASS |`,`| Adversarial | ${(r.adversarial??[]).filter(x=>x.status==='PASS').length} PASS, ${(r.adversarial??[]).filter(x=>x.status==='NOT_IMPLEMENTED').length} NOT_IMPLEMENTED, ${(r.adversarial??[]).filter(x=>x.status==='NOT_TESTED').length} NOT_TESTED, ${failed.length} FAIL |`,'','## Edge coverage mới','CSV fixture parser xử lý quoted comma/newline, doubled quotes, UTF-8 BOM, empty/header-only file, malformed quote, giới hạn 500 records và không tạo rows nếu request bị reject. Parser dùng chung Hono core cho Node/Bun/Worker; Go dùng `encoding/csv`.','', '## Giới hạn stack',r.candidate==='B-workers-local'?'Miniflare/D1 local không đo edge p95, production quotas, Free plan hay provider media. Resize image và DB+Media restore là NOT_TESTED.':r.candidate==='D-go'?'Image resize adapter chưa được cài; giữ NOT_IMPLEMENTED, không quy đổi thành pass.': 'Đo local Windows với SQLite và ảnh tổng hợp; không đại diện Linux container/deployment hay media production.','', '## Edge cases còn mở','Auth/session/CSRF production, HMAC EstimateProof, full CSV template 23 cột, magic-byte/EXIF/SSRF/DNS rebinding, rate limiting phân tán, backup restore DB+Media, D1/Workers thật, Free quotas và đầy đủ ASVS L1/L2 chưa được kiểm nghiệm trong slice này.','', '## Raw evidence','[`results.json`](../'+runId+'/results.json) · [`manifest.json`](../'+runId+'/manifest.json) · [full run report](../'+runId+'/REPORT.md)',''];
  fs.writeFileSync(path.join(workspace,'docs','reports',`${runId.slice(0,10)}-${safe}-sandbox.md`),body.join('\n'));
 }
}

import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
const worker='kgx-benchmark-20261115-worker',database='kgx-benchmark-20261115-db',id='b8355d5c-e1a0-4fe1-80dc-b94f05acef5a',config='wrangler.benchmark.toml';
const cli=path.join(process.env.APPDATA,'npm/node_modules/wrangler/bin/wrangler.js');
const text=fs.readFileSync(config,'utf8');
if(!text.includes(`name = "${worker}"`)||!text.includes(`database_id = "${id}"`)||!text.includes(`database_name = "${database}"`)||text.includes('LAB_KEY'))throw Error('Target guard failed');
const dir=path.join('results','staging-'+new Date().toISOString().replace(/[:.]/g,'-'));fs.mkdirSync(dir,{recursive:true});
const evidence={startedAt:new Date().toISOString(),worker,database,databaseId:id,config:{ARCH:'R0',LAB_KEY:'[secret; never persisted]',workers_dev:true},schemaSha256:createHash('sha256').update(fs.readFileSync('../docs/contracts/schema.sqlite.sql')).digest('hex'),steps:[],tests:[],cleanup:{}};
const save=()=>fs.writeFileSync(path.join(dir,'evidence.json'),JSON.stringify(evidence,null,2));
async function run(args,input){return await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[cli,...args,'--config',config],{windowsHide:true,env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false'},stdio:['pipe','pipe','pipe']});let output='';child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);child.on('error',reject);child.on('close',code=>resolve({code,output}));child.stdin.end(input);});}
async function required(label,args,input){console.log('START '+label);const r=await run(args,input);evidence.steps.push({label,exitCode:r.code,at:new Date().toISOString()});save();if(r.code!==0)throw Error(label+' failed: '+r.output.replaceAll(secret,'[REDACTED]').replace(/[a-f0-9]{32}/g,'[identifier]'));console.log('PASS '+label);return r.output;}
const secret=randomBytes(32).toString('hex');let touched=false, ownershipVerified=false;
try{
 const before=JSON.parse(await required('verify D1 ownership',['d1','list','--json']));
 if(!before.some(x=>x.uuid===id&&x.name===database))throw Error('D1 identity mismatch');
 ownershipVerified=true;
 evidence.protectedDatabasesBefore=before.filter(x=>['kgx-atelier-db','oopsla-db'].includes(x.name)).map(x=>({name:x.name,uuid:x.uuid}));save();
 await required('apply canonical schema',['d1','execute',database,'--remote','--file','../docs/contracts/schema.sqlite.sql','--yes']);
 touched=true;
 await required('store LAB_KEY secret',['secret','put','LAB_KEY'],secret+'\n');
 const deployed=await required('deploy staging',['deploy']);
 const url=deployed.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/)?.[0];
 if(!url||!new URL(url).hostname.startsWith(worker+'.'))throw Error('Unexpected staging URL');
 evidence.url=url;evidence.deploymentId=deployed.match(/Current Version ID:\s*([\w-]+)/)?.[1]??null;save();
 async function req(route,{method='GET',body,auth=false,headers={}}={}){const r=await fetch(url+route,{method,headers:{...(auth?{'x-lab-key':secret,origin:url}:{}),...(body?{'content-type':'application/json'}:{}),...headers},body:body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)});let json;try{json=await r.json()}catch{}return {status:r.status,json};}
 async function check(name,fn){try{await fn();evidence.tests.push({name,status:'PASS'});console.log('PASS '+name)}catch(e){evidence.tests.push({name,status:'FAIL',error:e.message});throw e}finally{save()}}
 const expect=(v,m)=>{if(!v)throw Error(m)};
 await check('health',async()=>expect((await req('/health')).json?.status==='ok','health'));
 await check('guest missing key 401',async()=>expect((await req('/lab/counts')).status===401,'missing key'));
 await check('wrong key 401',async()=>expect((await req('/lab/counts',{headers:{'x-lab-key':'wrong'}})).status===401,'wrong key'));
 await check('correct secret 200',async()=>expect((await req('/lab/counts',{auth:true})).status===200,'secret'));
 await check('public projects',async()=>expect((await req('/api/v1/public/projects')).status===200,'projects'));
 await check('lead create, replay and conflict',async()=>{const key=randomUUID(),opts={method:'POST',body:{name:'Synthetic staging smoke',phone:'0901234567'},headers:{'idempotency-key':key}};const a=await req('/api/v1/public/leads',opts),b=await req('/api/v1/public/leads',opts),c=await req('/api/v1/public/leads',{...opts,body:{name:'Conflict',phone:'0901234567'}});expect(a.status===201&&b.status===201&&a.json.receiptCode===b.json.receiptCode&&c.status===409,'lead idempotency');const counts=await req('/lab/counts',{auth:true});expect(counts.json.leads===1&&counts.json.jobs===1,'atomic lead+job')});
 await check('project create and duplicate conflict',async()=>{const opts={method:'POST',auth:true,body:'project_code,slug,title\nIMPORT-staging-smoke,staging-smoke,Smoke'};expect((await req('/lab/import',opts)).status===201,'import');expect((await req('/lab/import',opts)).status===409,'duplicate');expect((await req('/api/v1/public/projects/staging-smoke')).status===404,'draft visibility')});
 await check('job claim and complete update',async()=>{const a=await req('/lab/jobs/claim',{method:'POST',auth:true});expect(a.status===200&&a.json.id,'claim');expect((await req('/lab/jobs/complete',{method:'POST',auth:true,body:a.json})).status===200,'complete')});
 await check('cross origin rejected',async()=>expect((await req('/lab/import',{method:'POST',auth:true,body:'',headers:{origin:'https://attacker.invalid'}})).status===403,'origin'));
 evidence.limitations=['Experimental slice only; no generic project update/delete API exists. Resource deletion is cleanup, not API CRUD coverage.','No production endpoints used; no billing changes.'];
}catch(e){evidence.error=String(e.message).replaceAll(secret,'[REDACTED]');console.log('FAILED '+evidence.error);process.exitCode=1;}
finally{
 save();
 if(touched){const r=await run(['delete',worker], 'y\n');evidence.cleanup.workerDeleteExitCode=r.code;console.log('Worker delete exit '+r.code);const verify=await run(['deployments','list','--name',worker]);evidence.cleanup.workerAbsent=verify.code!==0&&/not found|does not exist|10007/i.test(verify.output);}
 if(ownershipVerified){
  const current=await run(['d1','list','--json']);
  if(current.code===0&&JSON.parse(current.output).some(x=>x.uuid===id&&x.name===database)){
   const deleted=await run(['d1','delete',database,'--skip-confirmation']);evidence.cleanup.d1DeleteExitCode=deleted.code;
  }else evidence.cleanup.d1DeleteSkipped='Identity could not be reverified';
 }
 const after=await run(['d1','list','--json']);if(after.code===0){const rows=JSON.parse(after.output);evidence.cleanup.d1Absent=!rows.some(x=>x.uuid===id||x.name===database);evidence.cleanup.protectedDatabasesPreserved=(evidence.protectedDatabasesBefore??[]).every(x=>rows.some(y=>y.uuid===x.uuid&&y.name===x.name));}
 evidence.finishedAt=new Date().toISOString();save();console.log(JSON.stringify({evidence:path.resolve(dir,'evidence.json'),tests:evidence.tests,cleanup:evidence.cleanup}));
 if(!evidence.cleanup.d1Absent||(touched&&!evidence.cleanup.workerAbsent))process.exitCode=1;
}

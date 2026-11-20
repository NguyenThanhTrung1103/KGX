// Local-only QA harness. Reuses existing probes; never calls cloud or writes legacy reports.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {Miniflare} from 'miniflare';
import {build} from 'esbuild';
import {createApp} from './core.mjs';
import {sqliteAdapter} from './sqlite-adapter.mjs';
import {runAdversarial} from './adversarial.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),workspace=path.dirname(root);
const runId=new Date().toISOString().replace(/[:.]/g,'-');
const out=path.join(workspace,'reports/raw/scenario-review-'+runId);fs.mkdirSync(out,{recursive:true});
const tracked=['docs/TDD.md','docs/contracts/openapi.json','docs/contracts/schema.sqlite.sql','docs/diagrams/kgx-workers-d1-v2/build-manifest.json','sandbox-lab/core.mjs','sandbox-lab/worker.mjs','sandbox-lab/adversarial.mjs','sandbox-lab/scenarios.json','reports/KGX-TDD-SCENARIO-CASES.json','sandbox-lab/scenario-review-test.mjs'];
const hashes=()=>Object.fromEntries(tracked.map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(workspace,f))).digest('hex')]));
const before=hashes(),schema=fs.readFileSync(path.join(workspace,'docs/contracts/schema.sqlite.sql'),'utf8'),key=randomBytes(32).toString('hex');
const summary=xs=>Object.fromEntries([...new Set(xs.map(x=>x.status))].map(s=>[s,xs.filter(x=>x.status===s).length]));
const results=[];
for(const runtime of ['Node-inprocess-SQLite','Workers-Miniflare-D1']){
 let mf,raw;
 try{
  let db,fetcher;
  if(runtime.startsWith('Node')){
   raw=new DatabaseSync(':memory:');raw.exec('PRAGMA foreign_keys=ON');raw.exec(schema);
   db={get:async(q,a=[])=>raw.prepare(q).get(...a),execute:async(q,a=[])=>raw.prepare(q).run(...a)};
   const app=createApp(sqliteAdapter(raw,'R1'),{key,architecture:'R1'});fetcher=r=>app.fetch(r);
  }else{
   const bundle=await build({entryPoints:[path.join(root,'worker.mjs')],bundle:true,format:'esm',platform:'browser',write:false,logLevel:'silent'});
   mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2025-04-01',d1Databases:['DB'],bindings:{LAB_KEY:key,ARCH:'R0'}});
   const d1=await mf.getD1Database('DB');
   const stripped=schema.replace(/^--.*$/gm,'');
   const statements=[...stripped.matchAll(/CREATE TRIGGER[\s\S]*?END;|CREATE (?:UNIQUE )?(?:TABLE|INDEX)[\s\S]*?;/g)].map(m=>m[0]);
   for(const q of statements)await d1.prepare(q).run();
   db={get:async(q,a=[])=>d1.prepare(q).bind(...a).first(),execute:async(q,a=[])=>d1.prepare(q).bind(...a).run()};
   // Miniflare uses its own Request class; pass URL/init across this boundary.
   fetcher=async r=>mf.dispatchFetch(r.url,{method:r.method,headers:Object.fromEntries(r.headers),...(!['GET','HEAD'].includes(r.method)?{body:await r.arrayBuffer()}:{})});
  }
  for(let i=0;i<5;i++)await db.execute('INSERT INTO project_categories VALUES (?,?,?,?)',['cat-'+i,'type-'+i,'Category '+i,i]);
  for(let i=0;i<200;i++)await db.execute('INSERT INTO projects (id,project_code,slug,title,category_id,summary,body_document,status,published_at,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,0,?,?)',['p-'+i,'PROJECT-'+i,'project-'+i,'Project '+i,'cat-'+i%5,'Synthetic data',JSON.stringify({schemaVersion:1,blocks:[{type:'paragraph',text:'Synthetic project '+i}]}),i<180?'PUBLISHED':'DRAFT',i<180?1000+i:null,1000,1000]);
  const server={url:'http://localhost',control:db};
  const request=async(server,route,{method='GET',body,admin=false,headers={}}={})=>{
   if(!route.startsWith('/')||route.startsWith('//'))throw Error('Nonlocal route');
   const req=new Request(server.url+route,{method,headers:{...(admin?{'x-lab-key':key,origin:server.url}:{}),...(body!==undefined?{'content-type':'application/json'}:{}),...headers},body:body===undefined?undefined:typeof body==='string'||body instanceof Uint8Array?body:JSON.stringify(body)});
   const r=await fetcher(req),text=await r.text();let json=null;try{json=JSON.parse(text)}catch{}return{status:r.status,json,headers:r.headers,bytes:Buffer.byteLength(text)};
  };
  const probes=await runAdversarial({server,request,root,workspace,progress:()=>{}});
  const additional=[];
  for(const [name,fn] of [
   ['retry budget exhausted reaches FAILED',async()=>{
    await db.execute("UPDATE background_jobs SET state='SUCCEEDED',completed_at=?",[Date.now()]);
    const id=randomUUID();await db.execute("INSERT INTO background_jobs (id,job_type,aggregate_id,dedupe_key,payload_document,state,attempts,next_attempt_at,created_at) VALUES (?,'CONTACT_EMAIL',?,?, '{}','PENDING',5,0,0)",[id,randomUUID(),'qa:'+id]);
    await request(server,'/lab/jobs/claim',{method:'POST',admin:true});
    const row=await db.get('SELECT state,attempts,completed_at,lease_token,lease_until FROM background_jobs WHERE id=?',[id]);
    if(row.state!=='FAILED'||row.attempts!==5||row.completed_at===null||row.lease_token!==null||row.lease_until!==null)throw Error('Exhaustion not terminal');
   }],
   ['correct token cannot complete expired lease',async()=>{
    const id=randomUUID(),token=randomUUID();await db.execute("INSERT INTO background_jobs (id,job_type,aggregate_id,dedupe_key,payload_document,state,attempts,next_attempt_at,created_at,lease_until,lease_token) VALUES (?,'CONTACT_EMAIL',?,?, '{}','RUNNING',1,0,0,0,?)",[id,randomUUID(),'qa:'+id,token]);
    const r=await request(server,'/lab/jobs/complete',{method:'POST',admin:true,body:{id,lease_token:token}});
    const row=await db.get('SELECT state FROM background_jobs WHERE id=?',[id]);if(r.status!==409||row.state!=='RUNNING')throw Error('Expired lease accepted');
   }],
  ]){try{await fn();additional.push({name,status:'PASS'})}catch(e){additional.push({name,status:'FAIL',error:String(e.message)});process.exitCode=1;}}
  const record={runtime,environment:'in-process request dispatch, no public HTTP server; no cloud; no process log capture, no native image adapter, no external writer lock fixture',compatibilityDate:mf?'2025-04-01':null,results:probes,summary:summary(probes),additional};
  results.push(record);fs.writeFileSync(path.join(out,runtime+'.json'),JSON.stringify(record,null,2));console.log(runtime,JSON.stringify(record.summary));
 }catch(e){results.push({runtime,status:'HARNESS_ERROR',error:String(e.stack)});console.error(runtime,String(e.message));process.exitCode=1;}
 finally{if(mf)await mf.dispose();raw?.close();}
}
const after=hashes();const receipt={runId,node:process.version,platform:process.platform,sourceBefore:before,sourceAfter:after,unchanged:JSON.stringify(before)===JSON.stringify(after),results,limitations:['Existing 48-probe catalog, not execution of 60 target scenarios','No Access/MFA, R2/Images/Resend or cloud CPU/quota measurement','No coverage instrumentation; no production coverage percentage inferred','No application changes; provider/GC/ledger not implemented'],cost:'Cloud usage: no cloud calls; local CPU/time not measured'};
fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2));
fs.writeFileSync(path.join(workspace,'reports/KGX-SCENARIO-RETEST-LATEST.json'),JSON.stringify({receipt:path.relative(workspace,path.join(out,'receipt.json')).replaceAll('\\','/'),runId},null,2));
if(!receipt.unchanged||results.some(x=>x.status==='HARNESS_ERROR'||x.results?.some(x=>x.status==='FAIL')))process.exitCode=1;
console.log('Receipt:',path.relative(workspace,path.join(out,'receipt.json')));

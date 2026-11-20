import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {build} from 'esbuild';
import {Miniflare} from 'miniflare';
const root=path.dirname(fileURLToPath(import.meta.url));
const output=await build({entryPoints:[path.join(root,'worker.mjs')],bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,write:false,metafile:true,logLevel:'silent'});
const bytes=output.outputFiles[0].contents,inputs=Object.keys(output.metafile.inputs);
const forbidden=inputs.filter(v=>/node_modules\/(sharp|ajv|miniflare|@hono\/node-server)|bun:sqlite|node:sqlite/.test(v.replaceAll('\\','/')));
if(forbidden.length)throw new Error('Unexpected runtime dependency in Worker bundle: '+forbidden.join(','));
const mf=new Miniflare({modules:true,script:`export default {async fetch(){const started=performance.now();const input=new TextEncoder().encode('synthetic-runtime-readiness-only');const key=await crypto.subtle.importKey('raw',input,'PBKDF2',false,['deriveBits']);try{const hash=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new Uint8Array(16).fill(7),iterations:600000,hash:'SHA-256'},key,256);return Response.json({algorithm:'PBKDF2-HMAC-SHA256',iterations:600000,bits:hash.byteLength*8,status:'PASS_LOCAL_ONLY',elapsedMs:performance.now()-started})}catch(error){return Response.json({status:'UNSUPPORTED_LOCAL',name:error.name,message:error.message})}}}`,compatibilityDate:'2025-04-01',host:'127.0.0.1',port:0,d1Databases:{DB:'fit-d1'}});
let cryptoProbe,d1Assertions;
const started=performance.now();
try{
 const ready=await mf.ready;const parsed=new URL(ready);if(parsed.hostname!=='127.0.0.1')throw new Error('Non-local compatibility probe');
 cryptoProbe=await (await fetch(ready,{signal:AbortSignal.timeout(15000)})).json();
 const db=await mf.getD1Database('DB');
 await db.prepare('CREATE TABLE changes(id TEXT PRIMARY KEY,value INTEGER NOT NULL)').run();
 await db.prepare('CREATE TABLE guards(id TEXT PRIMARY KEY,ok INTEGER CHECK(ok=1))').run();
 let rejected=false;try{await db.batch([db.prepare('INSERT INTO changes VALUES (?,?)').bind('should-rollback',1),db.prepare('INSERT INTO guards VALUES (?,?)').bind('guard',0)])}catch{rejected=true}
 const count=await db.prepare('SELECT count(*) AS n FROM changes').first();
 d1Assertions={status:rejected&&count.n===0?'PASS':'FAIL',constraintRejected:rejected,rowsAfterRollback:count.n,scope:'real local D1 binding batch, not deployed D1'};
}finally{await mf.dispose()}
const report={date:new Date().toISOString(),bundle:{bytes:bytes.length,gzipBytes:gzipSync(bytes).length,modules:inputs.length,runtimeDependencies:['hono'],forbiddenRuntimeModules:forbidden,scope:'minified experimental Worker slice only; not full production app'},d1Assertions,cryptoProbe,elapsedMs:performance.now()-started,productionStatus:'NOT_TESTED',important:'Local PBKDF2 success does not prove deployed Workers limits. See Cloudflare workerd PR7550. Never lower password work factor to make tests pass.'};
const out=path.join(root,'results','cloudflare-fit-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2));console.log(JSON.stringify({file:out,...report},null,2));
if(d1Assertions.status!=='PASS')process.exitCode=1;

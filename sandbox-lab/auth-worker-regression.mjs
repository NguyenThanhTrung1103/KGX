import {Miniflare} from 'miniflare';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
const {outputFiles}=await build({entryPoints:['worker.mjs'],bundle:true,format:'esm',platform:'browser',write:false});
for(const [name,bindings,header,expected] of [['missing config',{},undefined,401],['empty config',{LAB_KEY:''},'',401],['whitespace config',{LAB_KEY:'   '},'   ',401],['missing header',{LAB_KEY:'test-key'},undefined,401],['wrong header',{LAB_KEY:'test-key'},'wrong',401],['correct header',{LAB_KEY:'test-key'},'test-key',200]]){
 const mf=new Miniflare({modules:true,script:outputFiles[0].text,compatibilityDate:'2025-04-01',d1Databases:['DB'],bindings});
 try{
  const db=await mf.getD1Database('DB');
  for(const sql of ['CREATE TABLE leads(id TEXT)','CREATE TABLE background_jobs(job_type TEXT)','CREATE TABLE projects(project_code TEXT)'])await db.prepare(sql).run();
  const r=await mf.dispatchFetch('http://localhost/lab/counts',{headers:header===undefined?{}:{'x-lab-key':header}});
  assert.equal(r.status,expected,name);console.log('PASS Workers '+name);
 }finally{await mf.dispose()}
}

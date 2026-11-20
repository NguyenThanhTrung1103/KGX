import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {credentials,readAPI} from './cloudflare-readonly.mjs';
import {summarize} from './runner.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');process.chdir(root);
const e=JSON.parse(fs.readFileSync('reports/KGX-DEPLOYMENT-EVIDENCE.json'));
const report={at:new Date().toISOString(),trials:[],deployment:e.deployment,databaseId:e.databaseId};
for(const t of e.trials){
 const raw=fs.readFileSync(t.rawEvidence,'utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x));
 const measured=raw.filter(x=>x.phase==='measure'&&x.dispatched);
 const stats=summarize(measured,t.elapsedMs);
 for(const k of ['requests','p50Ms','p95Ms','p99Ms','http4xx','http5xx','networkErrors'])assert.equal(stats[k],t[k],`${t.workload}/${t.vu}/${t.repeat}/${k}`);
 report.trials.push({workload:t.workload,vu:t.vu,repeat:t.repeat,samplesVerified:measured.length,status:'PASS'});
}
if(process.argv.includes('--require72'))assert.equal(e.trials.length,72,'Full matrix required');
if(process.argv.includes('--remote')){
 const a=credentials();const [d,w]=await Promise.all([
  readAPI(a,`/accounts/${a.account}/d1/database/${e.databaseId}`),
  readAPI(a,`/accounts/${a.account}/workers/scripts/${e.workerName}/deployments`)
 ]);
 assert.equal(d.httpStatus,200);assert.equal(d.data.result.uuid,e.databaseId);assert.equal(d.data.result.name,e.databaseName);
 const deployments=w.data.result?.deployments??w.data.result;
 assert(Array.isArray(deployments),'Deployment list response');
 const latest=deployments[0];assert(latest.versions.some(x=>x.version_id===e.deployment&&x.percentage===100),'Active deployment version mismatch');
 report.remoteIdentity={status:'PASS',activeVersion:e.deployment,databaseName:e.databaseName,databaseUUID:e.databaseId,checkedAt:new Date().toISOString()};
 fs.writeFileSync(path.join(e.rawDirectory,'remote-identity-verification.json'),JSON.stringify(report.remoteIdentity,null,2));
}
report.status='PASS';report.fullMatrix=e.trials.length===72;
fs.writeFileSync(path.join(e.rawDirectory,'artifact-verification.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({status:report.status,trialsVerified:report.trials.length,fullMatrix:report.fullMatrix,remoteIdentity:report.remoteIdentity?.status}));

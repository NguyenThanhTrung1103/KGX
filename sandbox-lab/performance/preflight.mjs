import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {credentials,readAPI,wrangler} from './cloudflare-readonly.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const auth=credentials(),day=new Date().toISOString().slice(0,10);
const out={timestamp:new Date().toISOString(),authenticated:true,accountCount:auth.who.accounts.length,accountIdentifier:'[withheld]',permissions:auth.who.tokenPermissions,wrangler:wrangler(['--version'])};
const [workers,d1,billing]=await Promise.all([
 readAPI(auth,`/accounts/${auth.account}/workers/scripts`),
 readAPI(auth,`/accounts/${auth.account}/d1/database?per_page=100`),
 readAPI(auth,`/accounts/${auth.account}/subscriptions`)
]);
out.workers={httpStatus:workers.httpStatus,names:workers.data.result?.map(x=>x.id)??[],errors:workers.data.errors?.map(x=>({code:x.code,message:x.message}))};
out.d1={httpStatus:d1.httpStatus,databases:d1.data.result?.map(x=>({name:x.name,uuid:x.uuid,bytes:x.file_size}))??[],errors:d1.data.errors?.map(x=>({code:x.code,message:x.message}))};
out.billing={httpStatus:billing.httpStatus,subscriptions:billing.data.result?.map(x=>({state:x.state,plan:x.rate_plan?.id,currency:x.currency,price:x.price,frequency:x.frequency}))??[],errors:billing.data.errors?.map(x=>({code:x.code,message:x.message}))};
const queries={
 d1:`{ viewer { accounts(filter:{accountTag:"${auth.account}"}) { d1AnalyticsAdaptiveGroups(limit:100,filter:{date_geq:"${day}",date_leq:"${day}"}) { sum { rowsRead rowsWritten } } } } }`,
 workers:`{ viewer { accounts(filter:{accountTag:"${auth.account}"}) { workersInvocationsAdaptive(limit:100,filter:{datetime_geq:"${day}T00:00:00Z",datetime_leq:"${new Date().toISOString()}"}) { sum { requests errors } } } } }`
};
out.usage={};
for(const [key,query] of Object.entries(queries)){
 const r=await readAPI(auth,'/graphql',query);
 const rows=r.data.data?.viewer?.accounts?.[0]?.[key==='d1'?'d1AnalyticsAdaptiveGroups':'workersInvocationsAdaptive'];
 out.usage[key]={httpStatus:r.httpStatus,status:rows?'AVAILABLE':'NOT_AVAILABLE',totals:rows?.reduce((a,x)=>{for(const [k,v] of Object.entries(x.sum))a[k]=(a[k]??0)+v;return a},{}),errors:r.data.errors?.map(x=>({message:x.message}))};
}
out.proposal={worker:'kgx-perf-20261115-r0-worker',database:'kgx-perf-20261115-r0-db',collision:out.workers.names.includes('kgx-perf-20261115-r0-worker')||out.d1.databases.some(x=>x.name==='kgx-perf-20261115-r0-db')};
out.creationPermission='Scopes inspected only; resource creation not attempted before approval';
fs.mkdirSync(path.join(root,'reports'),{recursive:true});
fs.writeFileSync(path.join(root,'reports/KGX-PREFLIGHT.json'),JSON.stringify(out,null,2));
console.log(JSON.stringify(out,null,2));

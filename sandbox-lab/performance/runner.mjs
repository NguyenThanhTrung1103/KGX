import {performance} from 'node:perf_hooks';
import {randomUUID} from 'node:crypto';
export const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function percentile(values,p){if(!values.length)return null;const s=[...values].sort((a,b)=>a-b);return s[Math.max(0,Math.ceil(s.length*p)-1)];}
export function summarize(samples,elapsedMs){
 const latencies=samples.map(x=>x.latencyMs),success=samples.filter(x=>x.ok).length;
 return {requests:samples.length,p50Ms:percentile(latencies,.5),p95Ms:percentile(latencies,.95),p99Ms:percentile(latencies,.99),rps:elapsedMs>0?samples.length/(elapsedMs/1000):null,successRate:samples.length?success/samples.length:null,errorRate:samples.length?(samples.length-success)/samples.length:null,http4xx:samples.filter(x=>x.status>=400&&x.status<500).length,http5xx:samples.filter(x=>x.status>=500).length,networkErrors:samples.filter(x=>x.status===0).length,elapsedMs};
}
export function operation(workload,index){
 if(workload==='mixed')return operation(index%5===4?'create':index%2?'list':'indexed',index);
 const headers={},opts={method:'GET',headers};let route='/health',expected=200;
 if(workload==='indexed')route='/api/v1/public/projects/project-'+index%100;
 if(workload==='list')route='/api/v1/public/projects';
 if(workload==='create'){route='/api/v1/public/leads';expected=201;opts.method='POST';headers['content-type']='application/json';headers['idempotency-key']=randomUUID();opts.body=JSON.stringify({name:'Performance synthetic lead',phone:'0901234567'});}
 if(workload==='update'){route='/lab/jobs/complete';opts.method='POST';headers['content-type']='application/json';opts.body=JSON.stringify({id:'perf-job-'+index,lease_token:'perf-lease-'+index});}
 return {route,expected,opts,kind:workload};
}
export async function trial({url,approvedOrigin,key,workload,vu,repeat,indexOffset=0,durationSeconds=30,rampSeconds=5,rpsPerVU=.5,timeoutMs=10000,fetcher=fetch,reserve=()=>{},record=()=>{},guard=()=>{}}){
 const target=new URL(url);
 if(target.username||target.password||target.search||target.pathname!=='/'||!['https:','http:'].includes(target.protocol))throw Error('Invalid benchmark origin');
 if(target.protocol==='http:'&&!['127.0.0.1','localhost'].includes(target.hostname))throw Error('Non-loopback HTTP forbidden');
 if(target.protocol==='https:'&&target.origin!==approvedOrigin)throw Error('Exact approved origin required');
 if(!['health','indexed','list','create','update','mixed'].includes(workload)||![durationSeconds,rampSeconds,rpsPerVU,timeoutMs].every(Number.isFinite)||!Number.isSafeInteger(repeat)||repeat<1||![1,5,10,20].includes(vu)||durationSeconds<=0||durationSeconds>30||rampSeconds<0||rampSeconds>5||timeoutMs<=0||timeoutMs>10000||rpsPerVU<=0||rpsPerVU>.5)throw Error('Plan limits exceeded');
 if(!Number.isSafeInteger(indexOffset)||indexOffset<0)throw Error('Invalid index offset');
 let index=indexOffset,stopped=false,stopReason=null;const samples=[];
 const base=performance.now(),measureStart=base+rampSeconds*1000,deadline=measureStart+durationSeconds*1000;
 await Promise.all(Array.from({length:vu},async(_,v)=>{
  await sleep(v*rampSeconds*1000/vu);
  while(!stopped&&performance.now()<deadline){
   const begin=performance.now(),phase=begin<measureStart?'ramp':'measure';
   const i=index++,op=operation(workload,i),at=new Date().toISOString();
   let status=0,json,headers,error=null,dispatched=false;
   try{
    reserve(op.kind);
    dispatched=true;
    const response=await fetcher(target.origin+op.route,{...op.opts,headers:{...op.opts.headers,'x-lab-key':key,origin:target.origin},redirect:'error',signal:AbortSignal.timeout(timeoutMs)});
    status=response.status;headers=response.headers;const body=await response.text();try{json=JSON.parse(body)}catch{}
    const valid=op.kind==='health'?json?.status==='ok':op.kind==='indexed'?json?.slug==='project-'+i%100:op.kind==='list'?Array.isArray(json?.items)&&json.items.length===20:op.kind==='create'?typeof json?.receiptCode==='string':op.kind==='update'?json?.id==='perf-job-'+i:false;
    if(status!==op.expected||!valid)error='Unexpected status/body';
    if(/HIT|STALE|UPDATING/i.test(headers.get('cf-cache-status')??''))error='Cache masked DB latency';
    if(headers.get('cache-control')!=='no-store')error='Cache policy mismatch';
   }catch(e){error=e.name==='TimeoutError'?'Timeout':String(e.message);}
   const sample={at,workload,kind:op.kind,vu,repeat,phase,dispatched,latencyMs:performance.now()-begin,status,ok:!error,error,colo:headers?.get('cf-ray')?.split('-').at(-1)??null,quotaError:/quota|limit exceeded|D1_ERROR/i.test(json?.error?.code??'')};
   record(sample);if(phase==='measure'&&dispatched)samples.push(sample);
   try{guard(sample)}catch(e){stopped=true;stopReason=String(e.message)}
   if(error||sample.quotaError){stopped=true;stopReason??=error??'quota error';}
   const wait=Math.min(1000/rpsPerVU-(performance.now()-begin),deadline-performance.now());if(wait>0&&!stopped)await sleep(wait);
  }
 }));
 return {workload,vu,repeat,startedAt:new Date(Date.now()-(performance.now()-base)).toISOString(),finishedAt:new Date().toISOString(),status:stopped?'ABORTED':'COMPLETE',stopReason,...summarize(samples,Math.max(0,performance.now()-measureStart)),cpuTimeMs:'NOT_AVAILABLE',workerWallTimeMs:'NOT_AVAILABLE',d1RowsRead:'NOT_AVAILABLE',d1RowsWritten:'NOT_AVAILABLE',databaseQueryLatencyMs:'NOT_AVAILABLE',samples};
}

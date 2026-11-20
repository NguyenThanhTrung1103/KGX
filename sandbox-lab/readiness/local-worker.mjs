// Test entrypoint only. Not referenced by any Wrangler/deployment configuration.
import {ReadinessService} from './service.mjs';
import {verifyIdentity,countImageStream,approvedRemoteUrl,requireAdminContext} from './guards.mjs';
const methods=new Set(['uploadReserve','checkpointObject','ready','attach','mark','sweep','absent','finalize','submitLead','claim','beginSend','finishSend','tombstone','visibleLead','ledgerVerified','hardDelete','replayDeletion','estimatorConfig','publicProject','mediaPublic','unpublish','reserveQuota','quotaUnknown','releaseQuota']);
methods.add('gcObject');
methods.add('sessionAllowed');methods.add('logout');
methods.add('dispatchEmail');methods.add('reclaimDue');
for(const m of ['verifyIdentity','countImageStream','approvedRemoteUrl','requireAdminContext','rateGate','objectFootprint'])methods.add(m);
export default {async fetch(request,env){
 if(!['localhost','127.0.0.1'].includes(new URL(request.url).hostname))return new Response('Local tests only',{status:403});
 if(env.READINESS_TEST_ONLY!=='local-no-cloud')return new Response('Disabled',{status:403});
 const {method,args,now}=await request.json();if(!methods.has(method)||!Number.isSafeInteger(now))return new Response('Invalid command',{status:400});
 const db={get:(q,a=[])=>env.DB.prepare(q).bind(...a).first(),all:async(q,a=[])=>{const r=await env.DB.prepare(q).bind(...a).all();return r.results;},batch:s=>env.DB.batch(s.map(([q,a])=>env.DB.prepare(q).bind(...a)))};
 if(method==='gcObject'){
  const fault=args[4]??{};
  args[4]={delete:async()=>{if(fault.deleteTimeout)throw Error('DELETE_TIMEOUT');},head:async()=>{if(fault.headTimeout)throw Error('HEAD_TIMEOUT');return Boolean(fault.present);}};
 }
 if(method==='dispatchEmail'){const fault=args[2]??{};args[2]={send:async()=>{if(fault.timeout)throw Error('PROVIDER_TIMEOUT');}};}
 try{
  let value;
  if(method==='verifyIdentity')value=await verifyIdentity(args[0],args[1],{now:()=>now});
  else if(method==='countImageStream'){const sizes=args[0];value=await countImageStream(new ReadableStream({pull(c){if(!sizes.length)c.close();else c.enqueue(new Uint8Array(sizes.shift()));}}));}
  else if(method==='approvedRemoteUrl')value=approvedRemoteUrl(...args).href;
  else if(method==='requireAdminContext')value=requireAdminContext(...args);
  else value=await new ReadinessService(db,{now:()=>now})[method](...args);
  return Response.json({ok:true,value});
 }catch(e){return Response.json({ok:false,error:{status:e.status??500,code:e.code??'INTERNAL_ERROR',detail:e.status?undefined:String(e.message)}});}
}};

import {createAccessVerifier} from './access-verifier.mjs';
import {readinessProfile} from './profile.mjs';
import {verifyIdentity} from './guards.mjs';
export async function runPolicyChecks(){
 const checks=[];const assert=(v,m)=>{if(!v)throw Error(m);};
 const test=async(name,fn)=>{try{await fn();checks.push({name,status:'PASS'})}catch(e){checks.push({name,status:'FAIL',error:String(e.message)})}};
 const reject=async fn=>{let denied=false;try{await fn();}catch(e){denied=e.code==='AUTH_REQUIRED';}assert(denied,'Expected fail-closed auth error');};
 const clock={value:1000000,now(){return this.value;}};
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'k1'},jwk2={...jwk,kid:'k2'},issuer='https://identity.example.invalid';
 const enc=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 async function token(kid='k1',extra={},claims={}){const header={alg:'RS256',kid,...extra};const payload={iss:issuer,aud:'admin',sub:'solo',exp:10000,...claims};const b=enc(new TextEncoder().encode(JSON.stringify(header)))+'.'+enc(new TextEncoder().encode(JSON.stringify(payload)));return b+'.'+enc(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(b))));}
 const policy=load=>createAccessVerifier({issuer,audience:'admin',subject:'solo',clock,load});
 const t1=await token(),t2=await token('k2'),bad=await token('unknown'),tokenWithJku=await token('k1',{jku:'https://evil.invalid/jwks'});let calls=0,keys=[jwk];
 const verifier=policy(async(url,options)=>{assert(url===issuer+'/cdn-cgi/access/certs','Fixed URL');assert(options.redirect==='error','No redirects');calls++;return Response.json({keys});});
 await test('approved design does not enable production',async()=>{assert(readinessProfile.status==='APPROVED_DESIGN_PROFILE','approval status');assert(!readinessProfile.productionEnabled,'Production disabled');assert(Object.values(readinessProfile.proposals).every(x=>x==='APPROVED_DESIGN'),'All twelve approved');});
 await test('missing fixed audience and subject cannot accept signed missing claims',async()=>{const missing=await token('k1',{}, {aud:undefined,sub:undefined});let denied=false;try{const v=createAccessVerifier({issuer,clock,load:async()=>Response.json({keys:[jwk]})});await v.verify(missing);}catch{denied=true;}assert(denied,'Signed token accepted with missing policy and missing claims');});
 await test('low-level verifier requires nonempty policy audience and subject',async()=>{const missing=await token('k1',{}, {aud:undefined,sub:undefined});await reject(()=>verifyIdentity(missing,{jwk,issuer},clock));});
 await test('JWKS cold concurrent requests coalesce one refresh',async()=>{await Promise.all(Array.from({length:6},()=>verifier.verify(t1)));assert(calls===1,'Duplicate cold refresh');});
 await test('JWKS warm valid key does not refresh',async()=>{await verifier.verify(t1);assert(calls===1,'Warm fetch');});
 await test('new kid refresh uses rotated key and fixed endpoint',async()=>{keys=[jwk,jwk2];await verifier.verify(t2);assert(calls===2,'Expected second refresh');});
 await test('unknown kid storm cannot exceed two refreshes per minute',async()=>{for(let i=0;i<5;i++)await reject(()=>verifier.verify(bad));assert(calls===2,'Unbounded refresh');});
 await test('new minute allows bounded refresh but unknown key still denied',async()=>{clock.value+=60000;await reject(()=>verifier.verify(bad));assert(calls===3,'Refresh window');});
 await test('token supplied jku never drives a fetch',async()=>{let n=0;const v=policy(async()=>{n++;return Response.json({keys:[jwk]});});await reject(()=>v.verify(tokenWithJku));assert(n===0,'Untrusted URL fetched');});
 async function malformedKeys(document){return policy(async()=>Response.json(document)).verify(t1);}
 await test('duplicate key IDs rejected',async()=>reject(()=>malformedKeys({keys:[jwk,jwk]})));
 await test('more than eight keys rejected',async()=>reject(()=>malformedKeys({keys:Array.from({length:9},(_,i)=>({...jwk,kid:'key'+i}))})));
 await test('actual JWKS body over64KiB rejected',async()=>reject(()=>policy(async()=>new Response(' '.repeat(65537))).verify(t1)));
 await test('expired cache not reused after refresh failure',async()=>{let healthy=true;const v=policy(async()=>{if(!healthy)throw Error('unavailable');return Response.json({keys:[jwk]});});await v.verify(t1);clock.value+=300001;healthy=false;await reject(()=>v.verify(t1));});
 await test('header/load stall bounded by2s deadline',async()=>reject(()=>policy(()=>new Promise(()=>{})).verify(t1)));
 await test('JWKS body stall also bounded by2s and cancelled',async()=>{let cancelled=false;const v=policy(async()=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"keys":['));},cancel(){cancelled=true;}})));await reject(()=>v.verify(t1));assert(cancelled,'Body not cancelled');});
 return checks;
}

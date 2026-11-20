import {readinessProfile} from './profile.mjs';
import {verifyIdentity,verifyIdentityClaims} from './guards.mjs';
import {DomainError} from './service.mjs';
export function createAccessVerifier({issuer,audience,subject,allowedSubjects=null,clock,load}){
 const u=new URL(issuer);const subjects=Array.isArray(allowedSubjects)?allowedSubjects:(typeof subject==='string'&&subject.trim()?[subject]:[]);
 if(typeof issuer!=='string'||typeof audience!=='string'||!audience.trim()||!subjects.length||!subjects.every(s=>typeof s==='string'&&s.trim())||u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!['','/'].includes(u.pathname)||typeof load!=='function')throw Error('Invalid fixed identity configuration');
 const endpoint=new URL('/cdn-cgi/access/certs',u).href,L=readinessProfile.limits;
 let cache=null,expires=0,inflight=null,windowStart=0,refreshes=0;
 async function refresh(){
  if(inflight)return inflight;
  const now=clock.now(),minute=Math.floor(now/60000)*60000;if(minute!==windowStart){windowStart=minute;refreshes=0;}
  if(refreshes>=L.jwksRefreshPerMinute)throw new DomainError(401,'AUTH_REQUIRED');refreshes++;
  inflight=(async()=>{
   const controller=new AbortController();let timer,activeReader;
   try{
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();activeReader?.cancel().catch(()=>{});reject(new DomainError(401,'AUTH_REQUIRED'));},L.jwksDeadlineMs);});
    const r=await Promise.race([load(endpoint,{signal:controller.signal,redirect:'error'}),timeout]);if(!r.ok)throw Error();
    const reader=activeReader=r.body.getReader();let size=0;const chunks=[];try{for(;;){const{done,value}=await Promise.race([reader.read(),timeout]);if(done)break;size+=value.byteLength;if(size>L.jwksBytes){await reader.cancel();throw Error();}chunks.push(value);}}finally{reader.releaseLock();}
    const bytes=new Uint8Array(size);let offset=0;for(const x of chunks){bytes.set(x,offset);offset+=x.byteLength;}
    const document=JSON.parse(new TextDecoder().decode(bytes));if(!Array.isArray(document.keys)||!document.keys.length||document.keys.length>L.jwksKeys)throw Error();
    const keys=new Map();for(const key of document.keys){if(key.kty!=='RSA'||typeof key.kid!=='string'||keys.has(key.kid)||!key.n||!key.e||key.d||(key.alg&&key.alg!=='RS256')||(key.use&&key.use!=='sig'))throw Error();keys.set(key.kid,key);}
    cache=keys;expires=clock.now()+L.jwksTtlMs;
   }catch{throw new DomainError(401,'AUTH_REQUIRED');}finally{clearTimeout(timer);}
  })();try{await inflight;}finally{inflight=null;}
 }
 return{async verify(token){
  let header;try{const bytes=token.split('.')[0].replaceAll('-','+').replaceAll('_','/');header=JSON.parse(atob(bytes));if(header.alg!=='RS256'||typeof header.kid!=='string'||header.jku||header.x5u)throw Error();}catch{throw new DomainError(401,'AUTH_REQUIRED');}
  if(!cache||clock.now()>=expires||!cache.has(header.kid))await refresh();
  const jwk=cache?.get(header.kid);if(!jwk||clock.now()>=expires)throw new DomainError(401,'AUTH_REQUIRED');
  return verifyIdentity(token,{jwk,issuer,audience,subject:subjects[0],skewSeconds:L.jwtSkewSeconds},clock);
 },async verifyDetailed(token){
  let header;try{if(typeof token!=='string')throw Error();const bytes=token.split('.')[0].replaceAll('-','+').replaceAll('_','/');header=JSON.parse(atob(bytes));if(header.alg!=='RS256'||typeof header.kid!=='string'||header.jku||header.x5u)throw Error();}catch{throw new DomainError(401,'AUTH_REQUIRED');}
  if(!cache||clock.now()>=expires||!cache.has(header.kid))await refresh();
  const jwk=cache?.get(header.kid);if(!jwk||clock.now()>=expires)throw new DomainError(401,'AUTH_REQUIRED');
  return verifyIdentityClaims(token,{jwk,issuer,audience,allowedSubjects:subjects,skewSeconds:L.jwtSkewSeconds},clock);
 }};
}

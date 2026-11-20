import {DomainError} from './service.mjs';
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
export async function verifyIdentity(token,{jwk,issuer,audience,subject,skewSeconds=0},clock){
 try{
  if(typeof issuer!=='string'||!issuer.trim()||typeof audience!=='string'||!audience.trim()||typeof subject!=='string'||!subject.trim()||!Number.isFinite(skewSeconds)||skewSeconds<0||skewSeconds>30)throw Error();
  const parts=token.split('.');if(parts.length!==3)throw Error();
  const header=JSON.parse(new TextDecoder().decode(decode(parts[0]))),claims=JSON.parse(new TextDecoder().decode(decode(parts[1])));
  if(header.alg!=='RS256'||header.kid!==jwk.kid||header.jku||header.x5u)throw Error();
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))throw Error();
  const now=clock.now()/1000;
  const audiences=Array.isArray(claims.aud)?claims.aud:[claims.aud];
  if(claims.iss!==issuer||!audiences.length||!audiences.every(a=>typeof a==='string'&&a.trim())||!audiences.includes(audience)||typeof claims.sub!=='string'||!claims.sub.trim()||claims.sub!==subject||!Number.isFinite(claims.exp)||claims.exp<=now-skewSeconds||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now+skewSeconds)))throw Error();
  return{subject:claims.sub};
 }catch{throw new DomainError(401,'AUTH_REQUIRED');}
}
export async function verifyIdentityClaims(token,{jwk,issuer,audience,allowedSubjects,skewSeconds=0},clock){
 let claims;
 try{
  if(typeof token!=='string'||typeof issuer!=='string'||!issuer.trim()||typeof audience!=='string'||!audience.trim()||!Array.isArray(allowedSubjects)||!allowedSubjects.length||!Number.isFinite(skewSeconds)||skewSeconds<0||skewSeconds>30)throw Error();
  const parts=token.split('.');if(parts.length!==3)throw Error();
  const header=JSON.parse(new TextDecoder().decode(decode(parts[0])));claims=JSON.parse(new TextDecoder().decode(decode(parts[1])));
  if(header.alg!=='RS256'||header.kid!==jwk.kid||header.jku||header.x5u)throw Error();
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))throw Error();
  const now=clock.now()/1000;
  const audiences=Array.isArray(claims.aud)?claims.aud:[claims.aud];
  if(claims.iss!==issuer||!audiences.length||!audiences.every(a=>typeof a==='string'&&a.trim())||!audiences.includes(audience)||typeof claims.sub!=='string'||!claims.sub.trim()||!Number.isFinite(claims.exp)||claims.exp<=now-skewSeconds||(claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now+skewSeconds)))throw Error();
 }catch{throw new DomainError(401,'AUTH_REQUIRED');}
 if(!allowedSubjects.includes(claims.sub))throw new DomainError(403,'ACCESS_FORBIDDEN');
 return{issuer:claims.iss,subject:claims.sub,email:typeof claims.email==='string'?claims.email:null};
}
export async function countImageStream(stream){let count=0;const reader=stream.getReader();try{for(;;){const{done,value}=await reader.read();if(done)return count;count+=value.byteLength;if(count>20000000)throw new DomainError(413,'PAYLOAD_TOO_LARGE');}}catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}}
export function approvedRemoteUrl(value,hosts){let u;try{u=new URL(value);}catch{throw new DomainError(422,'REMOTE_SOURCE_FORBIDDEN');}if(u.protocol!=='https:'||u.username||u.password||u.port||!hosts.includes(u.hostname)||/^(localhost|127\.|169\.254\.|10\.|192\.168\.|\[)/.test(u.hostname))throw new DomainError(422,'REMOTE_SOURCE_FORBIDDEN');return u;}
export function requireAdminContext({jwtVerified,sessionVerified,csrfVerified,origin,expectedOrigin,mutation}){if(!jwtVerified||!sessionVerified)throw new DomainError(401,'AUTH_REQUIRED');if(mutation&&origin!==expectedOrigin)throw new DomainError(403,'ORIGIN_FORBIDDEN');if(mutation&&!csrfVerified)throw new DomainError(403,'CSRF_INVALID');return true;}

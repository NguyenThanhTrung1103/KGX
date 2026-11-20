import {spawnSync} from 'node:child_process';
import path from 'node:path';
export const cli=path.join(process.env.APPDATA,'npm/node_modules/wrangler/bin/wrangler.js');
export function wrangler(args){
 const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8',windowsHide:true,timeout:60000,env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
 if(r.status!==0)throw new Error(`Wrangler ${args[0]} failed (exit ${r.status}); credentials/output withheld`);
 return r.stdout.trim();
}
export function credentials(){
 const who=JSON.parse(wrangler(['whoami','--json']));
 if(!who.loggedIn||who.accounts.length!==1)throw Error('Expected one authenticated account; explicit selection required otherwise');
 const {token}=JSON.parse(wrangler(['auth','token','--json']));
 return {who,account:who.accounts[0].id,token};
}
export async function readAPI(auth,route,query){
 if(query===undefined&&!route.startsWith(`/accounts/${auth.account}/`))throw Error('Account route guard');
 const r=await fetch('https://api.cloudflare.com/client/v4'+route,{method:query?'POST':'GET',headers:{authorization:`Bearer ${auth.token}`,'content-type':'application/json'},...(query?{body:JSON.stringify({query})}:{}),signal:AbortSignal.timeout(30000)});
 const j=await r.json();
 return {httpStatus:r.status,data:j};
}

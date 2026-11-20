import assert from 'node:assert/strict';
import {createApp} from './core.mjs';
const db={get:async()=>({n:0})};
const cases=[['missing config',undefined,undefined,401],['empty config','','',401],['invalid config',42,'42',401],['whitespace config','   ','   ',401],['missing header','test-key',undefined,401],['wrong header','test-key','wrong',401],['correct header','test-key','test-key',200]];
let failed=0;
for(const [name,key,header,status] of cases){
 const app=createApp(db,{key});
 const response=await app.request('/lab/counts',{headers:header===undefined?{}:{'x-lab-key':header}});
 try{assert.equal(response.status,status);console.log('PASS '+name)}catch{failed++;console.log(`FAIL ${name}: expected ${status}, actual ${response.status}`)}
}
process.exitCode=failed?1:0;

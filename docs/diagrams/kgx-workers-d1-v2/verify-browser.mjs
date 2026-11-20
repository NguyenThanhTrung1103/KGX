import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../../..');
const browser=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(x=>fs.existsSync(x));
if(!browser)throw Error('No local Chromium browser available');
const profile=path.join(root,'sandbox-lab/.state','architecture-preview-'+Date.now());fs.mkdirSync(profile,{recursive:true});
const proc=spawn(browser,['--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=1600,1100','about:blank'],{windowsHide:true,stdio:['ignore','ignore','ignore']});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let ws;const checks=[],errors=[],network=[];let counter=0;const pending=new Map();
try{
 const active=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(active);i++)await wait(100);if(!fs.existsSync(active))throw Error('Headless browser did not start');
 const [port,suffix]=fs.readFileSync(active,'utf8').trim().split('\n');ws=new WebSocket('ws://127.0.0.1:'+port+suffix);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text+': '+(m.params.exceptionDetails.exception?.description??''));else if(m.method==='Network.requestWillBeSent')network.push(m.params.request.url);});
 function send(method,params={},sessionId){return new Promise((resolve,reject)=>{const id=++counter,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method))},10000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
 const target=await send('Target.createTarget',{url:'about:blank'}),session=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
 const call=(method,params={})=>send(method,params,session);
 await call('Page.enable');await call('Runtime.enable');await call('Network.enable');await call('Emulation.setDeviceMetricsOverride',{width:1600,height:1100,deviceScaleFactor:1,mobile:false});
 const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 await call('Page.navigate',{url:pathToFileURL(path.join(here,'index.html')).href});await wait(1200);
 assert.equal(await evaluate("document.querySelectorAll('[role=tab]').length"),10);checks.push('Ten atlas tabs');
 const manifest=JSON.parse(fs.readFileSync(path.join(here,'build-manifest.json')));
 for(let i=0;i<10;i++){
  await evaluate(`document.getElementById('tab-${i}').click()`);await wait(120);
  const state=await evaluate(`(()=>{const p=document.getElementById('panel-${i}');return {visible:!p.hidden,nodes:p.querySelectorAll('.ak-node').length,svg:p.querySelector('svg')?.getBoundingClientRect().width??0}})()`);
  assert(state.visible);assert.equal(state.nodes,manifest.artifacts[i].nodes);assert(state.svg>100);checks.push('Tab '+(i+1)+' visible with correct node count');
 }
 await evaluate("location.hash='#10'");await wait(150);assert.equal(await evaluate("document.getElementById('panel-9').hidden"),false);checks.push('GC deep link #10 works');
 assert.equal(await evaluate("document.body.innerText.includes('L?u original') || document.body.innerText.includes('To?n c?nh') || document.body.innerText.includes('undefined')"),false);checks.push('No known broken encoding or undefined labels');
 await evaluate("document.getElementById('tab-1').click()");await wait(300);
 assert.equal(await evaluate("document.querySelectorAll('#panel-1 .ak-node.is-dimmed').length"),0);checks.push('Overview starts with all nodes visible');
 const found=await evaluate("(()=>{const p=document.getElementById('panel-1'),s=p.querySelector('.ak-diagram-search-input');s.value='D1';s.dispatchEvent(new Event('input',{bubbles:true}));return p.querySelectorAll('.ak-node.is-focused').length})()");assert(found>0);checks.push('Search highlights matching nodes');
 await evaluate("(()=>{const s=document.querySelector('#panel-1 .ak-diagram-search-input');s.value='';s.dispatchEvent(new Event('input',{bubbles:true}));const n=document.querySelector('#panel-1 .ak-node[data-node-id=app]');n.dispatchEvent(new MouseEvent('click',{bubbles:true}))})()");
 assert.equal(await evaluate("document.querySelector('#panel-1 .ak-node[data-node-id=app]').classList.contains('is-focused')"),true);checks.push('Node click focuses application');
 await evaluate("document.querySelector('#panel-1 .ak-node[data-node-id=app]').dispatchEvent(new MouseEvent('click',{bubbles:true}))");
 await evaluate("document.getElementById('tab-1').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))");assert.equal(await evaluate("document.getElementById('panel-2').hidden"),false);checks.push('Keyboard tab navigation');
 await evaluate("document.getElementById('tab-1').click()");await wait(150);
 const shot=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(here,'atlas-preview.png'),Buffer.from(shot.data,'base64'));
 // Capture standalone maps in a browser; librsvg does not execute CSS entrance animations.
 for(const name of ['02-target-platform','03-modules-ports','04-lead-sequence','05-media-publishing','08-extension-migration','09-public-read','10-orphan-retention-gc']){
  await call('Page.navigate',{url:pathToFileURL(path.join(here,name+'.html')).href});await wait(1200);
  const screenshot=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(here,name+'-preview.png'),Buffer.from(screenshot.data,'base64'));
 }
 assert.equal(errors.length,0,'Browser JavaScript errors');assert.equal(network.filter(x=>/^https?:/.test(x)).length,0,'Unexpected remote page resource');checks.push('No JavaScript errors / no HTTP page requests');
 const result={status:'PASS',browser:path.basename(browser),checks,errors,remoteRequests:network.filter(x=>/^https?:/.test(x)),note:'New temporary headless profile; no personal browser profile or app process used'};
 fs.writeFileSync(path.join(here,'browser-validation.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 await send('Browser.close');
}finally{
 ws?.close();for(const p of pending.values())clearTimeout(p.timer);
 if(proc.exitCode===null){await Promise.race([new Promise(r=>proc.once('exit',r)),wait(3000)]);if(proc.exitCode===null)proc.kill();}
}

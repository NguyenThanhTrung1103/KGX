import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const here=path.dirname(fileURLToPath(import.meta.url)),workspace=path.resolve(here,'../../..');
const skill=process.env.AK_DIAGRAM_DIR??path.join(os.homedir(),'.codex/skills/ak-diagram');
const {compile,validateIR,layoutScene}=await import(pathToFileURL(path.join(skill,'scripts/compiler/compile.mjs')).href);
const require=createRequire(path.join(workspace,'sandbox-lab/package.json'));
const Ajv=require('ajv'),ajv=new Ajv({strict:false,allErrors:true});
for(const name of ['common','architecture','dataflow','sequence','workflow','lifecycle'])ajv.addSchema(JSON.parse(fs.readFileSync(path.join(skill,'schemas',name+'.schema.json'),'utf8')));
const maps=fs.readdirSync(here).filter(n=>/^\d{2}-.+\.json$/.test(n)).sort();
const grounding=JSON.parse(fs.readFileSync(path.join(here,'grounding.json'),'utf8'));
const sha=v=>createHash('sha256').update(v).digest('hex');
const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
function hits(p,q,n){const x0=n.x+1,x1=n.x+n.w-1,y0=n.y+1,y1=n.y+n.h-1;
 if(Math.abs(p.y-q.y)<.01)return p.y>y0&&p.y<y1&&Math.max(p.x,q.x)>x0&&Math.min(p.x,q.x)<x1;
 if(Math.abs(p.x-q.x)<.01)return p.x>x0&&p.x<x1&&Math.max(p.y,q.y)>y0&&Math.min(p.y,q.y)<y1;
 return false;
}
const artifacts=[];
for(const file of maps){
 const raw=fs.readFileSync(path.join(here,file),'utf8'),spec=JSON.parse(raw);
 const schema=ajv.getSchema(`https://agentkit.best/schemas/diagram/${spec.diagram_type}.schema.json`);
 if(!schema(spec))throw new Error(file+' schema: '+JSON.stringify(schema.errors));
 const type=validateIR(spec),scene=layoutScene(type,spec),vb=scene.viewBox;
 const inside=p=>p.x>=vb.x-.5&&p.x<=vb.x+vb.w+.5&&p.y>=vb.y-.5&&p.y<=vb.y+vb.h+.5;
 for(let i=0;i<scene.nodes.length;i++){
  const node=scene.nodes[i];if(!inside(node)||!inside({x:node.x+node.w,y:node.y+node.h}))throw new Error(file+' node outside viewport: '+node.id);
  for(let j=i+1;j<scene.nodes.length;j++)if(overlap(node,scene.nodes[j]))throw new Error(file+' overlapping nodes');
  const source=grounding.nodes.find(n=>n.diagram===file.slice(0,-5)&&n.id===node.id);
  if(!source||!fs.existsSync(path.join(workspace,source.source.split(' ')[0])))throw new Error(file+' ungrounded node '+node.id);
 }
 for(const edge of scene.edges){
  if(edge.points.some(p=>!inside(p)))throw new Error(file+' edge outside viewport');
  if(scene.kind!=='sequence')for(let i=0;i<edge.points.length-1;i++)for(const node of scene.nodes){if(node.id!==edge.source&&node.id!==edge.target&&hits(edge.points[i],edge.points[i+1],node))throw new Error(`${file} route crosses ${node.id}`)}
 }
 const html=compile(raw,{format:'html'}),svg=compile(raw,{format:'svg'});
 const fragment=compile(raw,{format:'fragment'}).replace(/<script>[\s\S]*?<\/script>/g,'');
 if(svg!==compile(raw,{format:'svg'}))throw new Error('Non-deterministic SVG');
 if(/<(script|img|iframe)[^>]+src\s*=\s*["']https?:|<link[^>]+href\s*=\s*["']https?:/i.test(html))throw new Error('Unexpected remote resource');
 const basename=file.slice(0,-5);fs.writeFileSync(path.join(here,basename+'.html'),html);fs.writeFileSync(path.join(here,basename+'.svg'),svg);
 artifacts.push({name:basename,title:spec.meta.title,type,nodes:scene.nodes.length,edges:scene.edges.length,viewBox:vb,irSHA256:sha(raw),svgSHA256:sha(svg),htmlSHA256:sha(html),html,fragment});
 console.log(`${basename}: schema / grounding / geometry / deterministic SVG OK`);
}
const labels=['Tech stack','Traffic & dữ liệu','Submit lead','Function map','Media workflow'];
let html=`<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KGX · Cloudflare Architecture Atlas</title>
<style>*{box-sizing:border-box}body{margin:0;background:#F4F1EA;color:#141815;font:14px/1.5 system-ui,"Segoe UI",sans-serif}header{padding:24px 32px 20px;border-bottom:1px solid #b8b6aa;display:flex;justify-content:space-between;gap:28px;align-items:center}h1{font:500 32px/1.1 Georgia,serif;margin:6px 0 10px}.eyebrow{font:11px ui-monospace,monospace;letter-spacing:2px;color:#236130}.meta{font:12px ui-monospace,monospace;max-width:360px;color:#565249}.lede{margin:0;max-width:900px;color:#565249}.legend{padding:12px 32px;display:flex;gap:14px;flex-wrap:wrap;background:#FAF8F3;border-bottom:1px solid #b8b6aa}.badge{display:inline-block;padding:3px 9px;border:1px solid currentColor;font:12px ui-monospace,monospace}.l{color:#236130}.p{color:#26546b}.g{color:#825614}.tabs{display:flex;flex-wrap:wrap;padding:0 32px;background:#141815;gap:0}.tabs button{border:0;border-right:1px solid #545a52;border-radius:0;background:transparent;color:#F4F1EA;padding:14px 20px;font:13px system-ui;cursor:pointer}.tabs button[aria-selected=true]{background:#236130;color:white}.tabs button:focus-visible{outline:3px solid #f5cf78;outline-offset:-3px}.panel{padding:12px 16px 0}.panel[hidden]{display:none}.note{padding:8px 16px;color:#565249;font-size:12px}iframe{display:block;width:100%;height:72vh;min-height:540px;border:1px solid #b8b6aa;background:white}.downloads{display:flex;gap:14px;padding:10px 0;font-size:12px}a{color:#236130}footer{padding:18px 32px;border-top:1px solid #b8b6aa;color:#565249;font-size:12px}footer strong{color:#141815}@media(max-width:800px){header{padding:18px;display:block}.meta{margin-top:12px}.legend,.tabs{padding-left:18px;padding-right:18px}.tabs button{padding:12px}.panel{padding:8px}iframe{height:72vh;min-height:460px}h1{font-size:27px}}</style></head>
<body><header><div><div class="eyebrow">KGX / TECHNICAL MONOGRAPH / CLOUD ARCHITECTURE</div><h1>Cloudflare Architecture Atlas</h1><p class="lede">Tech stack, traffic, dữ liệu và function map của KGX. Kiến trúc mục tiêu được đối chiếu với retest report; không phải sơ đồ một deployment production đã hoàn tất.</p></div><div class="meta">Source report · 261114-2337<br>Retest · 112 PASS / 0 FAIL trong scope đã chạy<br>Bundle slice · 26.987 bytes / gzip 11.041 bytes</div></header>
<div class="legend"><span class="badge l">L · Đã kiểm chứng local</span><span class="badge p">P · Thiết kế/đề xuất production</span><span class="badge g">G · Gate cần xác minh</span><span>Nhấp node để xem mô tả; màu node biểu thị vai trò, nhãn L/P/G biểu thị mức bằng chứng.</span></div>
<nav class="tabs" role="tablist" aria-label="Các sơ đồ KGX">${artifacts.map((a,i)=>`<button id="tab-${i}" role="tab" aria-selected="${i===0}" aria-controls="panel-${i}" tabindex="${i===0?0:-1}" data-index="${i}">${String(i+1).padStart(2,'0')} · ${labels[i]}</button>`).join('')}</nav>
${artifacts.map((a,i)=>`<section id="panel-${i}" class="panel" role="tabpanel" aria-labelledby="tab-${i}" ${i?'hidden':''}><div class="note">${i===4?'R2/Images flow là target design chưa được test production.':'L chỉ chứng minh local slice; không có chứng nhận toàn bộ auth, Media, email hoặc restore production.'} Trong reader: / tìm kiếm · R xem đường đi · L lọc vai trò · F trình chiếu · [ / ] đổi chapter.</div><iframe title="${escape(a.title)}" sandbox="allow-scripts allow-downloads" loading="${i?'lazy':'eager'}" srcdoc="${escape(a.html)}"></iframe><div class="downloads"><a href="${a.name}.html" target="_blank" rel="noopener">Mở reader riêng</a><a href="${a.name}.svg" download>SVG</a><a href="${a.name}.json" download>JSON IR</a></div></section>`).join('')}
<footer><strong>Giới hạn:</strong> 58 NOT_IMPLEMENTED, 21 NOT_TESTED và 1 ENVIRONMENT_BLOCKED không tính thành PASS. Formula khái toán chưa duyệt thì OFF. Session/hashing deployment, Access/MFA, Images/R2 và provider email còn gate riêng. <a href="../../reports/261114-2337-cloudflare-stack-retest.md">Report nguồn</a> · <a href="README.md">Scout / function mapping / cách build</a></footer>
<script>const tabs=[...document.querySelectorAll('[role=tab]')];function show(i){tabs.forEach((t,j)=>{t.setAttribute('aria-selected',String(i===j));t.tabIndex=i===j?0:-1;document.getElementById('panel-'+j).hidden=i!==j})}tabs.forEach((t,i)=>{t.addEventListener('click',()=>show(i));t.addEventListener('keydown',e=>{if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){e.preventDefault();let j=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;show(j);tabs[j].focus()}})});</script></body></html>`;
// Embed official compiler fragments directly so local-file viewers do not depend on srcdoc frames.
let fragmentIndex=0;
html=html.replace(/<iframe\b[^>]*><\/iframe>/g,()=>artifacts[fragmentIndex++].fragment);
if(fragmentIndex!==artifacts.length)throw new Error('Fragment embedding count mismatch');
const readerRuntime=fs.readFileSync(path.join(skill,'assets/reader.js'),'utf8').replace("document.addEventListener('keydown', (e) => {","document.addEventListener('keydown', (e) => { if(!root.isConnected || root.closest('[hidden]')) return;");
html=html.replace('</body>',`<style>.panel .ak-diagram-root{width:100%;max-width:none;border-radius:0;min-height:520px}.panel .ak-diagram-viewport{min-height:440px}.panel .ak-diagram-toolbar{flex-wrap:wrap}.panel .ak-diagram-title{max-width:48%;white-space:normal}.panel .ak-diagram-controls{flex-wrap:wrap}@media(max-width:800px){.panel .ak-diagram-title{max-width:100%}}</style><script>function routeTab(){const match=/^#([1-5])$/.exec(location.hash);if(match)show(Number(match[1])-1)}routeTab();window.addEventListener('hashchange',routeTab);tabs.forEach((t,i)=>t.addEventListener('click',()=>history.replaceState(null,'','#'+(i+1))));</script><script>${readerRuntime}</script></body>`);
fs.writeFileSync(path.join(here,'index.html'),html);
fs.writeFileSync(path.join(here,'build-manifest.json'),JSON.stringify({sourceReport:'docs/reports/261114-2337-cloudflare-stack-retest.md',sourceReportSHA256:sha(fs.readFileSync(path.join(workspace,grounding.report))),generator:'ak-diagram 3.0 typed IR compiler',preset:'editorial',theme:'light',embedding:'official fragments + one reader runtime; keyboard scoped to visible panel',validation:['JSON Schema','IR semantics','grounded source files','node bounds/overlap','edge bounds/obstacles','deterministic SVG','no external resource embeds'],artifacts:artifacts.map(({html,fragment,...a})=>a),atlasSHA256:sha(html)},null,2));
console.log('Atlas: '+path.join(here,'index.html'));

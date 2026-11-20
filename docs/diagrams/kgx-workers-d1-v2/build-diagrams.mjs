import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const here=path.dirname(fileURLToPath(import.meta.url)),workspace=path.resolve(here,'../../..');
const skill=process.env.AK_DIAGRAM_DIR??path.join(os.homedir(),'.codex/skills/ak-diagram');
const {compile,validateIR,layoutScene}=await import(pathToFileURL(path.join(skill,'scripts/compiler/compile.mjs')).href);
const require=createRequire(path.join(workspace,'sandbox-lab/package.json')),Ajv=require('ajv'),ajv=new Ajv({strict:false,allErrors:true});
for(const name of ['common','architecture','dataflow','sequence','workflow','lifecycle'])ajv.addSchema(JSON.parse(fs.readFileSync(path.join(skill,'schemas',name+'.schema.json'),'utf8')));
const grounding=JSON.parse(fs.readFileSync(path.join(here,'grounding.json'),'utf8'));
const hash=s=>createHash('sha256').update(s).digest('hex');
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
function hits(p,q,n){const x0=n.x+1,x1=n.x+n.w-1,y0=n.y+1,y1=n.y+n.h-1;if(Math.abs(p.y-q.y)<.01)return p.y>y0&&p.y<y1&&Math.max(p.x,q.x)>x0&&Math.min(p.x,q.x)<x1;if(Math.abs(p.x-q.x)<.01)return p.x>x0&&p.x<x1&&Math.max(p.y,q.y)>y0&&Math.min(p.y,q.y)<y1;return false;}
const artifacts=[];
for(const name of fs.readdirSync(here).filter(x=>/^\d{2}-.+\.json$/.test(x)).sort()){
 const raw=fs.readFileSync(path.join(here,name),'utf8'),spec=JSON.parse(raw),check=ajv.getSchema(`https://agentkit.best/schemas/diagram/${spec.diagram_type}.schema.json`);
 if(!check(spec))throw Error(name+' schema '+JSON.stringify(check.errors));
 const scene=layoutScene(validateIR(spec),spec),vb=scene.viewBox,inside=p=>p.x>=vb.x-.5&&p.x<=vb.x+vb.w+.5&&p.y>=vb.y-.5&&p.y<=vb.y+vb.h+.5;
 for(let i=0;i<scene.nodes.length;i++){
  const n=scene.nodes[i];if(!inside(n)||!inside({x:n.x+n.w,y:n.y+n.h}))throw Error(name+' node outside viewport: '+n.id);
  for(let j=i+1;j<scene.nodes.length;j++)if(overlap(n,scene.nodes[j]))throw Error(name+' node overlap: '+n.id);
  const source=grounding.nodes.find(x=>x.diagram===name.slice(0,-5)&&x.id===n.id);if(!source||!fs.existsSync(path.join(workspace,source.source)))throw Error(name+' ungrounded node '+n.id);
 }
 for(const e of scene.edges){if(e.points.some(p=>!inside(p)))throw Error(name+' edge outside viewport');if(scene.kind!=='sequence')for(let i=0;i<e.points.length-1;i++)for(const n of scene.nodes)if(n.id!==e.source&&n.id!==e.target&&hits(e.points[i],e.points[i+1],n))throw Error(name+' edge crosses node '+n.id);}
 const html=compile(raw,{format:'html'}),svg=compile(raw,{format:'svg'}),fragment=compile(raw,{format:'fragment'}).replace(/<script>[\s\S]*?<\/script>/g,'');
 if(svg!==compile(raw,{format:'svg'})||html!==compile(raw,{format:'html'}))throw Error(name+' nondeterministic output');
 if(/<(script|img|iframe)[^>]+src\s*=\s*["']https?:|<link[^>]+href\s*=\s*["']https?:/i.test(html))throw Error('External resource embed');
 const basename=name.slice(0,-5);fs.writeFileSync(path.join(here,basename+'.html'),html);fs.writeFileSync(path.join(here,basename+'.svg'),svg);
 artifacts.push({name:basename,title:spec.meta.title,subtitle:spec.meta.subtitle,kind:spec.diagram_type,nodes:scene.nodes.length,edges:scene.edges.length,viewBox:vb,irSHA256:hash(raw),htmlSHA256:hash(html),svgSHA256:hash(svg),fragment});
 console.log(`${basename}: schema / grounding / geometry / offline / deterministic OK`);
}
const labels=['Hiện có','Tổng thể','Cổng & module','Lead → email','Media → publish','Webhook vào','Retry / lỗi','Mở rộng / đổi DB','Public read','GC / retention'];
const notes=[
 'S là source hoặc test slice. core.mjs vẫn chứa SQL và nghiệp vụ; không có plugin engine production.',
 'T là target design. Các box trong Worker là module của một ứng dụng, không phải tám microservices.',
 'Port là interface nghiệp vụ. Adapter chọn trong allowlist khi build/deploy; không cho nạp code tùy ý.',
 'Lead + job atomic trước khi trả receipt. Provider HTTP ngoài transaction; at-least-once, có nguy cơ duplicate.',
 'Ảnh private → xử lý → READY → publish. R2/Images production vẫn còn gate; không public object để bypass quyền.',
 'FUTURE ngoài MVP. Webhook signature/replay → durable inbox + job → ACK → xử lý idempotently.',
 'Timeout có thể đã thực hiện. Đối soát trước khi retry/failover thao tác có tác dụng nghiệp vụ.',
 'Giữ core nếu port được triển khai đúng; thay adapter/schema/migrate/tests. Không hứa đổi DB chỉ sửa config.',
 'Public HTML/API/media no-store; chỉ fingerprinted assets cache immutable. Indexed query và giới hạn abuse, không thêm cache nội dung.',
 'Unpublish không tự tạo orphan. GC bounded + grace7ngày + ref/job/backup pins + deletion fence; retention không khôi phục lead đã xóa.'
];
const runtime=fs.readFileSync(path.join(skill,'assets/reader.js'),'utf8').replace("document.addEventListener('keydown', (e) => {","document.addEventListener('keydown', (e) => { if(!root.isConnected || root.closest('[hidden]')) return;");
const html=`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KGX | Kiến trúc Workers + D1</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f5f1;color:#183127;font:15px/1.55 system-ui,'Segoe UI',sans-serif}header{padding:26px 30px 20px;background:#fff;border-bottom:1px solid #d6dfd7}.eyebrow{font:11px ui-monospace,monospace;letter-spacing:2px;color:#456958}h1{font:600 33px/1.2 system-ui;margin:9px 0}header p{max-width:980px;margin:8px 0;color:#526159}.state{display:flex;gap:10px;flex-wrap:wrap;margin:16px 0}.badge{border:1px solid #a3bcae;padding:4px 10px;font-size:12px;border-radius:4px;background:#edf5ef}.blocked{color:#8c2f24;border-color:#dcb0a7;background:#fff0ec}.links{display:flex;flex-wrap:wrap;gap:18px;font-size:13px}a{color:#17603e}.legend{padding:12px 30px;display:flex;flex-wrap:wrap;gap:14px;font-size:12px;background:#e8eee7;border-bottom:1px solid #cfdbcf}.tabs{padding:0 20px;display:flex;flex-wrap:wrap;background:#183127}.tabs button{background:transparent;border:0;border-right:1px solid #456050;padding:14px 13px;color:#eaf3ea;font:13px system-ui;cursor:pointer}.tabs button[aria-selected=true]{background:#cce5cc;color:#183127;font-weight:650}.tabs button:focus-visible{outline:3px solid #e6b64a;outline-offset:-3px}.panel{padding:14px 20px}.panel[hidden]{display:none}.note{background:white;border-left:4px solid #577d5f;padding:11px 16px;margin-bottom:12px;max-width:1400px}.downloads{display:flex;gap:18px;flex-wrap:wrap;font-size:13px;padding:10px 0}.ak-diagram-root{max-width:none!important;width:100%!important;border-radius:5px!important}.ak-diagram-viewport{min-height:510px!important}.ak-diagram-title{max-width:52%;white-space:normal!important}.ak-diagram-toolbar,.ak-diagram-controls{flex-wrap:wrap!important}footer{padding:20px 30px;border-top:1px solid #ccd8cd;font-size:13px;color:#526159}footer strong{color:#183127}@media(max-width:700px){header{padding:18px}h1{font-size:25px}.legend{padding:10px 18px}.tabs{padding:0 8px}.tabs button{padding:12px 9px}.panel{padding:10px}.ak-diagram-title{max-width:100%}.ak-diagram-viewport{min-height:440px!important}}
</style></head><body>
<header><div class="eyebrow">KGX / ARCHITECTURE ATLAS V2 / 15.11.2026</div><h1>Workers/Hono + D1 — kiến trúc và điểm mở rộng</h1><p>Hướng đã được chọn có điều kiện: một ứng dụng có ranh giới module và adapter. Phân biệt source đã chạy với target design và tích hợp tương lai.</p><div class="state"><span class="badge">BACKEND · WORKERS / HONO</span><span class="badge">DATABASE BAN ĐẦU · D1</span><span class="badge blocked">PRODUCTION · NO-GO</span></div><div class="links"><a href="../../KGX-ARCHITECTURE.md">Giải thích chi tiết / có phải xây lại?</a><a href="../../../KGX-FULL-TECHSTACK-REPORT.md">Báo cáo chọn stack</a><a href="../../decisions/2026-11-15-workers-hono-d1-conditional.md">Quyết định có điều kiện</a><a href="README.md">Scout / nguồn / cách build</a></div></header>
<div class="legend"><span><strong>S</strong> · Source/test slice</span><span><strong>T</strong> · Target cần xây và test</span><span><strong>F</strong> · Future ngoài MVP</span><span><strong>G</strong> · Gate chưa đạt</span><span>Màu thể hiện vai trò; nhãn thể hiện bằng chứng.</span></div>
<nav class="tabs" role="tablist" aria-label="10 architecture views">${artifacts.map((a,i)=>`<button id="tab-${i}" role="tab" aria-controls="panel-${i}" aria-selected="${i===1}" tabindex="${i===1?0:-1}" data-index="${i}">${String(i+1).padStart(2,'0')} ${labels[i]}</button>`).join('')}</nav>
${artifacts.map((a,i)=>`<section id="panel-${i}" class="panel" role="tabpanel" aria-labelledby="tab-${i}" ${i===1?'':'hidden'}><div class="note"><strong>${escape(a.title)}</strong><br>${escape(notes[i])}<br><small>Nhấp node để xem mô tả · / tìm kiếm · R đường đi · L vai trò · F toàn màn hình · [ / ] guided view · kéo/zoom để đọc sơ đồ lớn.</small></div>${a.fragment}<div class="downloads"><a href="${a.name}.html">Reader riêng</a><a href="${a.name}.svg" download>SVG vector</a><a href="${a.name}.json" download>JSON IR</a></div></section>`).join('')}
<footer><strong>Không cần viết lại toàn bộ khi thêm provider phù hợp, nhưng cần adapter, contract tests và đôi khi migration/nghiệp vụ mới.</strong> Webhook/payment/CRM chỉ minh họa tương lai; không thêm feature hoặc nạp plugin tùy ý. Source hiện tại còn cần tách seam; không có cam kết migration DB bằng một config. Staging cũ đã cleanup. Performance NO-GO vẫn giữ nguyên.</footer>
<script>const tabs=[...document.querySelectorAll('[role=tab]')];function show(i){tabs.forEach((t,j)=>{t.setAttribute('aria-selected',String(i===j));t.tabIndex=i===j?0:-1;document.getElementById('panel-'+j).hidden=i!==j});window.dispatchEvent(new Event('resize'))}tabs.forEach((t,i)=>{t.addEventListener('click',()=>{show(i);history.replaceState(null,'','#'+(i+1))});t.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;show(j);tabs[j].focus()}})});function routeTab(){const m=/^#(10|[1-9])$/.exec(location.hash);if(m)show(Number(m[1])-1)}routeTab();window.addEventListener('hashchange',routeTab);</script><script>${runtime}</script></body></html>`;
fs.writeFileSync(path.join(here,'index.html'),html);
fs.writeFileSync(path.join(here,'build-manifest.json'),JSON.stringify({generator:'ak-diagram 3.0 typed IR compiler',decision:grounding.decision,decisionSHA256:hash(fs.readFileSync(path.join(workspace,grounding.decision))),architecture:grounding.architecture,architectureSHA256:hash(fs.readFileSync(path.join(workspace,grounding.architecture))),validation:['AJV JSON Schema','IR semantics','source-grounded entities','node bounds/overlap','edge bounds/obstacles','deterministic HTML/SVG','no remote resource embeds'],artifacts:artifacts.map(({fragment,...a})=>a),atlasSHA256:hash(html)},null,2)+'\n');
console.log('Atlas built: '+path.join(here,'index.html'));

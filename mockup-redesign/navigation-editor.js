// Navigation is shared by desktop, mobile and the mockup menu editor.
const menuKey = 'kgx-navigation-v1';
const existingGroups = [...document.querySelectorAll('.desktop-nav .nav-group')].map(group => ({
  label: group.querySelector('.nav-toggle').childNodes[0].textContent.trim(),
  href: '#', children: [...group.querySelectorAll('.nav-dropdown a')].map(a => ({label:a.textContent, href:a.getAttribute('href'), action:a.dataset.navAction || ''}))
}));
const defaults = [
  {label:'Trang chủ',href:'#m-hero',children:[]},
  {label:'Giới Thiệu',href:'#m-about',children:[]},
  existingGroups[0], existingGroups[1], existingGroups[3], existingGroups[2],
  {label:'Liên Hệ',href:'#m-contact',children:[]}
];
let menus = structuredClone(defaults);
try { const saved=JSON.parse(localStorage.getItem(menuKey)); if(Array.isArray(saved) && saved.length && saved.every(m=>typeof m.label==='string' && typeof m.href==='string' && Array.isArray(m.children) && m.children.every(c=>typeof c.label==='string' && typeof c.href==='string'))) menus=saved; } catch {}
function safeHref(href) {
  const value=String(href || '').trim();
  if (/^#[\w-]+$/.test(value)) return value;
  try { const url=new URL(value,location.href); if(['https:','http:'].includes(url.protocol)) return url.href; } catch {}
  return '#m-hero';
}
function closeNav(except) {
 document.querySelectorAll('.nav-group').forEach(g=>{ if(g===except)return; g.querySelector('.nav-toggle')?.setAttribute('aria-expanded','false'); const panel=g.querySelector('.nav-dropdown'); if(panel)panel.hidden=true; });
}
function renderMenus() {
 const link=item=>'<a class="nav-link" href="'+esc(safeHref(item.href))+'" data-menu-link data-nav-action="'+esc(item.action || '')+'">'+esc(item.label)+'</a>';
 for(const [selector,prefix] of [['.desktop-nav','desktop'],['.mobile-drawer-links','mobile']]) {
  document.querySelector(selector).innerHTML=menus.map((m,i)=>m.children.length?'<div class="nav-group"><button type="button" class="nav-link nav-toggle" aria-expanded="false" aria-controls="'+prefix+'-submenu-'+i+'">'+esc(m.label)+'<span class="nav-chevron" aria-hidden="true"></span></button><div class="nav-dropdown" id="'+prefix+'-submenu-'+i+'" hidden>'+m.children.map(link).join('')+'</div></div>':link(m)).join('');
 }
 document.querySelectorAll('.nav-toggle').forEach(trigger=>{
  const group=trigger.closest('.nav-group'), panel=group.querySelector('.nav-dropdown');
  trigger.onclick=()=>{const open=panel.hidden;closeNav();panel.hidden=!open;trigger.setAttribute('aria-expanded',String(open));};
  trigger.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();closeNav(group);panel.hidden=false;trigger.setAttribute('aria-expanded','true');panel.querySelector('a').focus();}};
  group.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeNav();trigger.focus();}};
  group.onfocusout=()=>setTimeout(()=>{if(!group.contains(document.activeElement)){panel.hidden=true;trigger.setAttribute('aria-expanded','false');}},0);
 });
 document.querySelectorAll('[data-menu-link]').forEach(a=>a.onclick=e=>{
  const href=a.getAttribute('href'); if(!href.startsWith('#'))return;
  e.preventDefault(); const action=a.dataset.navAction || '';
  if(action.startsWith('service:')){activeSvc=Number(action.split(':')[1]);renderServices();const svc=store.services[activeSvc];if(svc){document.getElementById('mSvcImg').src=svc.img;document.getElementById('mSvcCaption').textContent='CHUYÊN MÔN — '+svc.title.toUpperCase();}}
  if(action.startsWith('project:')){store.activeCat='all';store.projectDiscipline=action.split(':')[1];}
  if(action.startsWith('quote:'))store.est.scope=action==='quote:design'?'design':'turnkey';
  switchSurface('home'); closeNav();document.getElementById('mMobileDrawer').classList.remove('open');document.getElementById('mMobileBtn').setAttribute('aria-expanded','false');
  requestAnimationFrame(()=>document.querySelector(href)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
 });
}
renderMenus();
document.addEventListener('click',e=>{if(!e.target.closest('.nav-group'))closeNav();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeNav();const drawer=document.getElementById('mMobileDrawer');if(drawer.classList.contains('open')){drawer.classList.remove('open');const b=document.getElementById('mMobileBtn');b.setAttribute('aria-expanded','false');b.focus();}}});
const menuButton=document.createElement('button');menuButton.type='button';menuButton.className='side-nav-btn';menuButton.textContent='Menu & Submenu';menuButton.id='pMenuEditorBtn';document.querySelector('.sidebar-nav').append(menuButton);
menuButton.onclick=()=>renderMenuEditor();
function renderMenuEditor(message='') {
 document.getElementById('pBreadcrumb').textContent='MENU & SUBMENU';
 document.querySelectorAll('[data-pview]').forEach(b=>b.removeAttribute('aria-current'));menuButton.setAttribute('aria-current','page');
 const main=document.getElementById('pAdminMain');
 const row=(item,i,j)=>'<div class="menu-editor-row" data-parent="'+i+'" data-child="'+j+'"><label>Tên hiển thị<input class="field-input" data-menu-field="label" value="'+esc(item.label)+'" required maxlength="100"></label><label>Liên kết<input class="field-input" data-menu-field="href" value="'+esc(item.href)+'" required placeholder="#m-contact hoặc https://..."></label><div class="menu-row-actions"><button type="button" class="adm-btn" data-menu-up aria-label="Chuyển '+esc(item.label)+' lên">↑</button><button type="button" class="adm-btn" data-menu-down aria-label="Chuyển '+esc(item.label)+' xuống">↓</button><button type="button" class="adm-btn" data-menu-remove>Xóa</button></div></div>';
 main.innerHTML='<section class="atelier-module"><h1 class="section-heading">Menu & Submenu</h1><p>Chỉnh tên, liên kết và thứ tự menu. Thay đổi được lưu trên trình duyệt này và dùng chung cho desktop, mobile cùng trang chi tiết.</p><p>Dùng liên kết #m-hero, #m-about, #m-services, #m-projects, #m-estimator, #m-contact hoặc URL http/https.</p><p role="status" id="menuEditorStatus">'+esc(message)+'</p><form id="menuEditorForm">'+menus.map((m,i)=>'<fieldset class="menu-editor-group"><legend>'+esc(m.label)+'</legend>'+row(m,i,-1)+'<div class="menu-editor-children">'+m.children.map((c,j)=>row(c,i,j)).join('')+'</div><button type="button" class="adm-btn" data-add-child="'+i+'">Thêm submenu</button></fieldset>').join('')+'<div class="menu-editor-actions"><button type="submit" class="btn-primary">Lưu menu</button><button type="button" class="adm-btn" id="addMainMenu">Thêm menu chính</button><button type="button" class="adm-btn" id="resetMenus">Khôi phục mặc định</button></div></form></section>';
 function collect(){main.querySelectorAll('.menu-editor-row').forEach(r=>{const m=menus[+r.dataset.parent];const item=+r.dataset.child<0?m:m.children[+r.dataset.child];const newLabel=r.querySelector('[data-menu-field="label"]').value.trim(),newHref=r.querySelector('[data-menu-field="href"]').value.trim();if(item.href!==newHref)delete item.action;item.label=newLabel;item.href=newHref;});}
 main.querySelectorAll('[data-add-child]').forEach(b=>b.onclick=()=>{collect();menus[+b.dataset.addChild].children.push({label:'Mục con mới',href:'#m-contact'});renderMenuEditor();});
 main.querySelectorAll('[data-menu-up],[data-menu-down],[data-menu-remove]').forEach(b=>b.onclick=()=>{collect();const r=b.closest('.menu-editor-row'),i=+r.dataset.parent,j=+r.dataset.child;const list=j<0?menus:menus[i].children,index=j<0?i:j;if(b.hasAttribute('data-menu-remove'))list.splice(index,1);else{const next=index+(b.hasAttribute('data-menu-up')?-1:1);if(next>=0&&next<list.length)[list[index],list[next]]=[list[next],list[index]];}renderMenuEditor();});
 document.getElementById('addMainMenu').onclick=()=>{collect();menus.push({label:'Menu mới',href:'#m-contact',children:[]});renderMenuEditor();};
 document.getElementById('resetMenus').onclick=()=>{menus=structuredClone(defaults);renderMenuEditor('Đã khôi phục bản mặc định. Bấm Lưu menu để áp dụng.');};
 document.getElementById('menuEditorForm').onsubmit=e=>{e.preventDefault();collect();const items=menus.flatMap(m=>m.children.length ? m.children : [m]);if(!menus.length || items.some(m=>!m.label || !m.href || safeHref(m.href)!==m.href && !/^https?:\/\//.test(m.href))){document.getElementById('menuEditorStatus').textContent='Nhập tên và liên kết hợp lệ cho tất cả các mục; cần ít nhất một menu chính.';return;}try{localStorage.setItem(menuKey,JSON.stringify(menus));renderMenus();renderMenuEditor('Đã lưu menu và submenu.');}catch{document.getElementById('menuEditorStatus').textContent='Không thể lưu trong trình duyệt này. Hãy cho phép lưu trữ và thử lại.';}};
}

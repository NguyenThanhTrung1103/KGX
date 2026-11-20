import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const design='docs/KGX-ARCHITECTURE.md',core='sandbox-lab/core.mjs',worker='sandbox-lab/worker.mjs',schema='docs/contracts/schema.sqlite.sql';
const grounding=[];let current='';
const meta=(title,subtitle,views=[])=>({title,subtitle,description:'Workers/Hono + D1 được chọn có điều kiện. S: source/test slice; T: target; F: tương lai; G: gate. Production NO-GO; staging cũ đã cleanup.',locale:'vi',visual_preset:'classic',theme:'light',animation:'none',views});
const node=(id,label,role,layer,description,status='T',source=design)=>{grounding.push({diagram:current,id,status,source,claim:description});return {id,label:`[${status}] ${label}`,role,layer,description,tags:[status]};};
const edge=(from,to,label='',kind='sync')=>({from,to,label,kind});
function write(name,type,body,title,subtitle,views=[]){evolve(name,body);const spec={schema_version:1,diagram_type:type,meta:meta(title,subtitle,views.length?[{id:'overview',title:'Toàn cảnh',narrative:'Hiện toàn bộ topology. Chọn chapter khác để tập trung vào từng luồng.',focus_nodes:[]},...views]:[]),...body};fs.writeFileSync(path.join(here,name+'.json'),JSON.stringify(spec,null,2)+'\n');}
const view=(id,title,narrative,focus_nodes)=>({id,title,narrative,focus_nodes});

current='01-source-slice';
write(current,'architecture',{
 components:[
  node('client','HTTP test client','frontend',0,'Client benchmark/smoke; không phải public/Admin UI production đã hoàn thiện.','S','sandbox-lab/run.mjs'),
  node('fetch','Worker fetch','worker',1,'worker.mjs nhận request/env, dựng adapter DB và tái dùng Hono app trong isolate.','S',worker),
  node('lab','Lab key + Origin','auth',2,'Middleware lab fail closed; không thay production session, CSRF và permissions.','S',core),
  node('routes','Hono / core.mjs','backend',2,'Route, validation, use case và SQL vẫn ở chung file; health/public read/lead/job/import subset.','S',core),
  node('db','all / get / atomic','backend',3,'Seam IO hiện có; không phải toàn bộ repository/use-case ports đã tách.','S',worker),
  node('image','Image processor hook','backend',3,'createApp nhận imageProcessor; Worker hiện không truyền adapter image.','S',core),
  node('d1','D1 binding DB','database',4,'D1 all/first/batch; lead và CONTACT_EMAIL job commit cùng batch. Staging đã cleanup.','S',worker),
  node('jobs','Job rows + lease','queue',4,'Durable job contract; lab claim/complete có test. Chưa có scheduled provider runner production.','S',schema),
  node('missing','Image unavailable','external',4,'Worker không có imageProcessor nên endpoint image trả 501; Sharp chỉ test ở Node/Bun local.','G',core),
  node('gates','Production NO-GO','auth',5,'Latency vượt SLO, update timeout, mixed chưa chạy; full auth/Media/provider/restore còn thiếu.','G','reports/KGX-GO-NOGO.md')
 ],connections:[edge('client','fetch','request'),edge('fetch','routes','app.fetch'),edge('routes','lab','ch? /lab/*'),edge('routes','db','SQL vẫn trong core'),edge('routes','image','optional hook'),edge('db','d1','D1 API'),edge('d1','jobs','durable rows'),edge('image','missing','không có Worker adapter'),edge('jobs','gates','runner/provider còn gate','fallback')]
},'01 · Source hiện có','Slice đã chạy ≠ kiến trúc production đã hoàn thiện',[
 view('present','Đã có','Đọc đường request và seam DB hiện thực.',['client','fetch','routes','db','d1']),
 view('missing','Còn thiếu','Chưa có provider runner hoặc plugin platform production.',['image','missing','jobs','gates'])
]);

current='02-target-platform';
write(current,'architecture',{
 components:[
  node('visitor','Khách / public UI','frontend',0,'Đọc công trình đã publish, dùng khái toán khi bật, gửi lead.'),
  node('admin','Solo Admin','frontend',0,'CMS, Media, import, Inbox; một Admin trong MVP.'),
  node('edge','HTTPS / edge policy','gateway',1,'Traffic vào Worker; edge policy không thay application authorization.'),
  node('hono','Hono HTTP adapters','gateway',2,'Route mỏng, bounded body/schema; public/Admin/media tách quyền.'),
  node('auth','Session / permission','auth',2,'Production session, CSRF/Origin và rate limits; lab key không được dùng thay.'),
  node('app','Application + Domain','backend',3,'Publishing, Inquiry, Media, Import, Estimation, Identity, Notification trong một modular monolith.'),
  node('db-adapter','D1 command / query','backend',4,'Prepared query và fixed atomic operation plans theo port, không generic SQL từ client.'),
  node('d1','D1 primary + jobs','database',5,'DB ban đầu; transaction assertions, receipts, audit, jobs. Read replication chưa tự bật.'),
  node('media','Media gateway / store','backend',4,'Kiểm current public ref hoặc Admin permission trước khi phân phối ảnh.'),
  node('r2','R2 private','storage',5,'Original/variants private; không công khai origin để bypass quyền.'),
  node('resize','Image adapter','backend',4,'Chuyển ảnh theo profile/metadata contract; provider chưa chốt bằng deployed test.'),
  node('images','Image provider','external',5,'Cloudflare Images là ứng viên; cần kiểm chất lượng, limits và bảo mật.'),
  node('cron','Scheduled entrypoint','worker',2,'Inbound scheduled handler; gọi runner bounded, không chứa domain logic.'),
  node('runner','Job runner / leases','worker',3,'Claim, handler theo job type, retry budget, complete bằng fencing token.'),
  node('email','EmailSender adapter','backend',4,'Normalized email request/result, timeout, idempotency và lỗi phân loại.'),
  node('provider','Email provider','external',5,'Không gọi trong lead transaction; provider accepted không có nghĩa delivered.'),
  node('ops','Logs / restore / gates','auth',5,'Request/job IDs redact PII, backup DB+Media, rollback drill; NO-GO chưa giải quyết.','G'),
  node('future','CRM / payment (tương lai)','external',5,'Không có trong MVP; chỉ thêm sau khi duyệt domain/contracts/integration riêng.','F')
 ],boundaries:[{id:'monolith',label:'Một ứng dụng Worker: nhiều module, không phải nhiều microservices',role:'cluster',components:['hono','auth','app','db-adapter','media','resize','cron','runner','email']}],connections:[
  edge('visitor','edge','HTTPS'),edge('admin','edge','HTTPS'),edge('edge','hono','ingress'),edge('hono','auth','Admin / cookie write guard'),edge('hono','app','public query / validated lead'),edge('auth','app','Admin command + verified actor'),edge('app','db-adapter','commands + durable jobs'),edge('db-adapter','d1','binding DB'),edge('app','media','MediaStore'),edge('media','r2','authorized IO'),edge('resize','images','processor API'),edge('cron','runner','scheduled use case'),edge('runner','db-adapter','claim / complete'),edge('runner','email','CONTACT_EMAIL'),edge('email','provider','provider request'),edge('runner','resize','PROCESS_IMAGE'),edge('app','ops','observability'),edge('runner','future','future adapters, chưa bật','fallback')
 ]
},'02 · Kiến trúc mục tiêu','Workers/Hono + D1 có điều kiện; toàn bộ topology này chưa phải production deployment',[
 view('public','Public','Browser không truy cập D1/R2 trực tiếp.',['visitor','edge','hono','app','db-adapter','d1','media','r2']),
 view('background','Xử lý nền','Commit durable job trước; provider IO ngoài DB transaction.',['cron','runner','db-adapter','d1','email','provider','resize','images']),
 view('trust','Quyền và gate','Auth/Media privacy/ops là gate riêng.',['auth','media','ops','future'])
]);

current='03-modules-ports';
write(current,'architecture',{
 components:[
  node('entry','HTTP / Cron / future hook','gateway',0,'Inbound adapters xác minh transport rồi gọi application.'),
  node('publishing','Publishing + Import','backend',1,'Publication/revision/Media READY; import chỉ tạo draft; domain không import env.DB.'),
  node('inquiry','Inquiry + Estimation','backend',1,'Lead/idempotency/snapshot/proof, notification sau commit.'),
  node('media','Media','backend',1,'Quyền original/variant, readiness và manifest.'),
  node('identity','Identity','auth',1,'Actor/session/permission; auth provider mới giữ contract đã duyệt.'),
  node('notification','Notification','worker',1,'Lease/retry/delivery state; không tự sửa lead business status.'),
  node('atomic','Atomic command / Query port','backend',2,'Port theo use case, không expose raw SQL cho HTTP; D1 không có transaction callback nhiều await.'),
  node('store','MediaStore port','storage',2,'Immutable put/readPrivate/manifest/checksum; quyền thuộc domain/gateway.'),
  node('image','ImageProcessor port','backend',2,'Profile, EXIF/alpha/no-upscale; không che khác biệt semantics.'),
  node('auth-port','Identity / crypto port','auth',2,'Implementation crypto/auth phải được xác minh trên Worker.'),
  node('mail','EmailSender port','backend',2,'DTO nghiệp vụ, typed result và failure classes.'),
  node('registry','Composition registry','backend',3,'Factory allowlist trong build; secret từ binding, không dynamic code/plugin download.'),
  node('d1-adapter','D1 adapter','backend',3,'Query SQL + fixed atomic plan; mapping domain error.'),
  node('r2-adapter','R2 adapter','backend',3,'Object storage IO; R2/D1 không có chung transaction.'),
  node('image-adapter','Image service adapter','backend',3,'Mapping API/limits/response về profile contract.'),
  node('auth-adapter','Auth / crypto adapter','auth',3,'Session/hasher implementation theo policy; chưa chốt provider mới.'),
  node('email-a','Email adapter A/B','backend',3,'Có thể bổ sung adapter; outcome UNKNOWN không tự fallback.'),
  node('data','D1','database',4,'Provider ban đầu có điều kiện.'),
  node('services','Object / image / email APIs','external',4,'Mỗi connection có config, credential, timeout và tests riêng.'),
  node('future-port','CRM / Payment ports','backend',2,'Nghiệp vụ mới và adapters tương lai, chưa có schema/feature.','F')
 ],boundaries:[{id:'domain',label:'Application + Domain: business contract ổn định',role:'cluster',components:['publishing','inquiry','media','identity','notification']},{id:'ports',label:'Ports theo năng lực nghiệp vụ',role:'trust-boundary',components:['atomic','store','image','auth-port','mail','future-port']}],connections:[
  ...['publishing','inquiry','media','identity','notification'].map(x=>edge('entry',x,'use case')),
  edge('publishing','atomic','query / command'),edge('inquiry','atomic','lead + job atomic'),edge('media','store','object contract'),edge('media','image','profile contract'),edge('identity','auth-port','identity contract'),edge('notification','mail','email contract'),edge('atomic','d1-adapter','implemented by'),edge('store','r2-adapter','implemented by'),edge('image','image-adapter','implemented by'),edge('auth-port','auth-adapter','implemented by'),edge('mail','email-a','implemented by'),edge('d1-adapter','data','SQL/batch'),edge('r2-adapter','services','object IO'),edge('image-adapter','services','resize IO'),edge('email-a','services','email IO'),edge('registry','email-a','allowlisted selection'),edge('registry','image-adapter','composition'),edge('inquiry','future-port','future integration DTO','fallback')
 ]
},'03 · Module, port và adapter','Hướng phụ thuộc code đi vào core; adapter biết provider, domain không biết SDK',[
 view('seams','Chỗ cắm','Port là interface nhỏ theo nghiệp vụ, không phải endpoint cho arbitrary plugin.',['mail','store','image','auth-port','atomic','future-port']),
 view('providers','Đổi provider','Đổi adapter + config + contract tests; không bảo đảm semantics mọi provider giống nhau.',['registry','email-a','image-adapter','r2-adapter','services'])
]);

const participant=(id,label,role='service',status='T',source=design)=>{grounding.push({diagram:current,id,status,source,claim:label});return {id,label:`[${status}] ${label}`,role};};
const msg=(from,to,label,kind='sync-call',note)=>({from,to,label,kind,...(note?{note}:{})});
current='04-lead-sequence';
write(current,'sequence',{
 participants:[participant('browser','Visitor','client'),participant('http','Hono / guards','gateway'),participant('app','Inquiry use case'),participant('db','D1 + jobs','database','S',schema),participant('runner','Scheduled runner'),participant('provider','Email provider','external')],
 messages:[
  msg('browser','http','POST lead + idempotency UUID'),msg('http','http','Bounded input / schema / rate policy','self-call'),msg('http','app','Validated lead + verified proof if any'),msg('app','db','Lookup fingerprint / receipt'),msg('db','app','Replay receipt / conflict / continue','return'),msg('app','db','Atomic lead + snapshot + job'),msg('db','app','Commit success or domain error','return'),msg('app','http','Receipt only after commit','return'),msg('http','browser','201 receipt; no email wait','return'),msg('runner','db','Claim due job + fencing token'),msg('db','runner','Lease or no job','return'),msg('runner','provider','Send with stable delivery key'),msg('provider','runner','Accepted / retryable / UNKNOWN','return'),msg('runner','db','Persist result; complete if lease valid'),msg('db','runner','Complete / retry state / stale lease','return')
 ]
},'04 · Lead → commit → notification','Lead+job có slice; provider/scheduled flow là target. At-least-once, không hứa exactly-once');

const lane=(id,label,role)=>({id,label,role});
const step=(id,label,laneId,kind='action',description='',status='T',source=design)=>{grounding.push({diagram:current,id,status,source,claim:description||label});return {id,label:`[${status}] ${label}`,lane:laneId,kind,description,tags:[status]};};
const transition=(from,to,label='',kind='normal')=>({from,to,label,kind});
current='05-media-publishing';
write(current,'workflow',{
 lanes:[lane('admin','Admin / import','user'),lane('app','Application / D1 / storage','orchestrator'),lane('background','Background adapter','worker')],
 steps:[step('source','Upload / CSV refs','admin','start','CSV full contract và URL ingestion còn gate.'),step('guard','Auth + byte/type/pixel checks','app','decision','URL ingestion cần SSRF policy/allowlist; browser write cần CSRF.'),step('reject','Reject; không publish','app','terminal-failure'),step('original','Lưu original private','app','action','Object/DB không chung transaction; cần orphan reconciliation.'),step('job','D1 metadata + job atomic','app','action','Job type PROCESS_IMAGE theo contract; runner production còn thiếu.'),step('claim','Claim lease','background'),step('process','Resize / sanitize metadata','background','subprocess','ImageProcessor adapter đáp ứng profile và security contract.'),step('variants','Persist đủ variants','background','decision','Thất bại giữ non-READY, retry budget hoặc FAILED.'),step('failed','Retry / FAILED observable','background','terminal-failure'),step('ready','Media READY','app'),step('draft','Import / edit DRAFT','admin','action','Import chỉ tạo draft mới; không overwrite.'),step('publish','Revision + refs → atomic publish','app','decision','READY không tự có nghĩa public; cần publication command.'),step('public','Gateway kiểm quyền → serve','app','terminal-success','Kiểm current published reference trước storage delivery; no-store.')],
 transitions:[transition('source','guard'),transition('guard','reject','không hợp lệ','branch-false'),transition('guard','original','hợp lệ','branch-true'),transition('original','job'),transition('job','claim'),transition('claim','process'),transition('process','variants'),transition('variants','failed','chưa đủ / lỗi','branch-false'),transition('variants','ready','đủ contract','branch-true'),transition('ready','draft'),transition('draft','publish'),transition('publish','reject','conflict / invalid ref','branch-false'),transition('publish','public','commit thành công','branch-true')]
},'05 · Media, import và publishing','Target workflow; không đánh đồng Sharp local PASS với Cloudflare image pipeline PASS');

current='06-webhook-integration';
write(current,'sequence',{
 participants:[participant('external','Provider','external','F'),participant('hook','Webhook adapter','gateway','F'),participant('verify','Provider verifier','service','F'),participant('inbox','D1 inbox + job','database','F'),participant('runner','Integration runner','service','F'),participant('domain','Domain use case','service','F')],
 messages:[msg('external','hook','Signed delivery + raw bytes'),msg('hook','verify','Bounded raw bytes / connection ID'),msg('verify','verify','Signature + provider replay policy','self-call'),msg('verify','hook','Verified identity or reject','return'),msg('hook','hook','Parse API version → internal event v1','self-call'),msg('hook','inbox','Atomic dedupe receipt + process job'),msg('inbox','hook','Already persisted / committed / failure','return'),msg('hook','external','ACK only after durable persist','return','Invalid request rejects; persist failure must not acknowledge success.'),msg('runner','inbox','Claim lease + event identity'),msg('inbox','runner','Event + current lease','return'),msg('runner','domain','Idempotent command / order policy'),msg('domain','inbox','Atomic guarded mutation + outcome'),msg('inbox','domain','Success / conflict / already processed','return'),msg('domain','runner','Typed outcome','return'),msg('runner','inbox','Complete / retry / reconciliation')]
},'06 · Nhiều cổng webhook vào','FUTURE: chưa có inbox/schema/provider. Chữ ký và dedupe phải theo semantics từng cổng');

current='07-provider-recovery';
write(current,'workflow',{
 lanes:[lane('runner','Job runner','worker'),lane('provider','Provider adapter','system'),lane('ops','Operator / reconciliation','approver')],
 steps:[step('start','Claim due delivery','runner','start','Job durable, một lease/token hợp lệ.'),step('select','Select allowlisted adapter','runner','action','Theo connection/config; không arbitrary SDK hay URL.'),step('send','Bounded provider request','provider','subprocess','Không nằm trong DB transaction; stable idempotency key nếu provider hỗ trợ.'),step('classify','Classify outcome','provider','decision','Accepted khác delivered. Timeout có thể đã thực hiện.'),step('done','Persist + complete with token','runner','terminal-success'),step('retry','Retryable + budget còn?','runner','decision'),step('wait','Persist backoff / retry time','runner','wait'),step('unknown','UNKNOWN → reconcile','ops','subprocess','Không tự chuyển provider khi có nguy cơ tác dụng kép, đặc biệt thu tiền.'),step('manual','FAILED / manual review','ops','terminal-failure'),step('resolve','Verified result','ops','decision','Không có bằng chứng thì giữ trạng thái cần đối soát, không giả success.')],
 transitions:[transition('start','select'),transition('select','send'),transition('send','classify'),transition('classify','done','accepted & recorded','branch-true'),transition('classify','retry','retryable','branch-false'),transition('classify','unknown','timeout / outcome unknown','exception'),transition('retry','wait','còn budget','branch-true'),transition('retry','manual','vĩnh viễn / hết budget','branch-false'),transition('wait','start','đến hạn, claim lại','retry'),transition('unknown','resolve'),transition('resolve','done','confirmed accepted','branch-true'),transition('resolve','manual','chưa biết / cần xử lý','branch-false')]
},'07 · Provider lỗi, retry và đối soát','Target policy; không có exactly-once xuyên DB và provider HTTP');

current='08-extension-migration';
write(current,'architecture',{
 components:[
  node('api','Public / Admin API contracts','gateway',0,'Giữ contract khi có thể; API breaking change cần version/migration.'),
  node('core','Domain / use cases','backend',1,'Mục tiêu giữ business rules độc lập provider; hiện core.mjs cần tách dần.'),
  node('new-module','New CRM / Payment module','backend',1,'Thêm domain/schema/UI khi có nghiệp vụ thật; không đụng toàn bộ CMS.','F'),
  node('query','Atomic command / Query ports','backend',2,'Không hứa mọi DB hỗ trợ cùng transaction semantics.'),
  node('delivery','Email / CRM / Payment ports','backend',2,'Narrow capabilities và typed errors; contract khác nhau theo nghiệp vụ.'),
  node('media','MediaStore / ImageProcessor','backend',2,'Stable Media IDs và output policy; dữ liệu vẫn phải migrate.'),
  node('d1','D1 adapter ban đầu','backend',3,'Triển khai SQL/atomic plans đã chọn có điều kiện.'),
  node('pg','PostgreSQL adapter mới','backend',3,'SQL/schema/conformance/cutover riêng, không chỉ sửa env var.','F'),
  node('provider-a','Adapter provider A','backend',3,'Allowlisted provider được test; chỗ cắm interface không tự tạo adapter.'),
  node('provider-b','Adapter provider B','backend',3,'Thêm adapter + mapping/secret/tests; không blind failover.','F'),
  node('storage-a','R2 / image adapter','backend',3,'Thiết kế mục tiêu, chưa có full deployed Media evidence.'),
  node('storage-b','Storage / image adapter khác','backend',3,'Copy, checksum, ACL, URL transition và rollback.','F'),
  node('d1db','D1 source of truth','database',4,'Một write source ở mỗi giai đoạn cutover.'),
  node('pgdb','DB mới sau migration','database',4,'Backfill, invariant tests, kiểm chứng tải/restore, cutover có kiểm soát.','F'),
  node('providers','External providers','external',4,'Không có transaction chung với DB; delivery/reconciliation cần riêng.'),
  node('storage','Object / image services','storage',4,'Không gắn storage key/provider URL vào domain như public identity.')
 ],connections:[edge('api','core','stable commands/DTOs'),edge('api','new-module','future routes','fallback'),edge('core','query','DB port'),edge('core','delivery','provider port'),edge('core','media','media port'),edge('new-module','delivery','new capabilities','fallback'),edge('query','d1','ban đầu'),edge('query','pg','future adapter + tests','fallback'),edge('delivery','provider-a','select A'),edge('delivery','provider-b','future select B','fallback'),edge('media','storage-a','ban đầu'),edge('media','storage-b','future migration','fallback'),edge('d1','d1db','prepared SQL/batch'),edge('pg','pgdb','new transaction semantics','fallback'),edge('provider-a','providers','typed external IO'),edge('provider-b','providers','provider-specific IO','fallback'),edge('storage-a','storage','object contract'),edge('storage-b','storage','migration + verification','fallback')]
},'08 · Mở rộng và thay hạ tầng','Giữ phần ổn định, thay phần phụ thuộc. Multi-tenant/DB migration vẫn là thay đổi đáng kể',[
 view('provider','Thêm cổng','Giữ use cases/ports phù hợp; thêm adapters và kiểm chứng semantics.',['core','delivery','provider-a','provider-b','providers']),
 view('database','Đổi database','Giữ domain khi tách đúng; viết SQL/migration/conformance/cutover mới.',['core','query','d1','pg','d1db','pgdb']),
 view('domain','Nghiệp vụ mới','Payment không chỉ là email provider khác: cần module và contracts mới.',['api','new-module','core','delivery'])
]);
current='09-public-read';
write(current,'workflow',{
 lanes:[lane('client','Browser','user'),lane('app','Worker guards / queries','orchestrator'),lane('io','D1 / private R2','system')],
 steps:[step('get','GET public / media','client','start'),step('static','Fingerprinted asset?','app','decision'),step('immutable','Static immutable cache','client','terminal-success','CSS/JS/fonts only; no content or media authorization bypass.'),step('limit','Bounded query / abuse limits','app','action','Signed cursor, max100, canonical contract routes; rate policy and budget include bots.'),step('query','Indexed published query','io','action','Prepared D1 query checks current PUBLISHED state; no content KV/Cache API.'),step('kind','Media request?','app','decision'),step('response','HTML/API no-store','client','terminal-success'),step('ref','Current published ref exists?','io','decision','Draft/other project refs retain storage but do not grant public access.'),step('hidden','404 / no-store','client','terminal-failure'),step('object','Read private variant','io','action','Never serve original as fallback; private R2 cannot bypass gateway.'),step('media','Variant no-store','client','terminal-success','No CDN cache override or browser max-age; prior downloaded bytes cannot be recalled.')],
 transitions:[transition('get','static'),transition('static','immutable','static','branch-true'),transition('static','limit','content','branch-false'),transition('limit','query'),transition('query','kind'),transition('kind','response','HTML / API','branch-false'),transition('kind','ref','media','branch-true'),transition('ref','hidden','no current ref','branch-false'),transition('ref','object','authorized','branch-true'),transition('object','media')]
},'09 · Public read và cache policy','Giữ no-store đã chốt; không thêm KV hoặc cache nội dung để che latency D1');

current='10-orphan-retention-gc';
write(current,'workflow',{
 lanes:[lane('cron','Bounded scheduled chunks','worker'),lane('db','D1 / fencing / retention','orchestrator'),lane('r2','R2 / reconciliation','system')],
 steps:[step('tick','Cron / saved cursor','cron','start','Free CPU10ms applies; bounded work, durable progress, never one unbounded scan.'),step('scan','Mark eligible candidates','db','action','No draft/public/import/job/backup pins; 7day orphan grace, no hard project DELETE MVP.'),step('fence','Recheck + deletion fence','db','decision','Atomic candidate mark; attach/publish must reject candidates already marked deleting. New durable GC metadata needs reviewed migration.'),step('keep','Keep / defer candidate','db','terminal-success','Unpublish alone is not orphan; active refs and restore-set pins retain object.'),step('delete','Delete exact owned object keys','r2','subprocess','External IO outside D1 transaction; unknown delete checks HEAD and retries idempotently, never bucket-wide delete.'),step('verify','Deletion confirmed?','r2','decision'),step('retry','Persist progress / bounded retry','cron','wait'),step('finish','Finalize metadata with fence','db','terminal-success','Only after absent objects; FK-safe cleanup, no resurrection or stale worker finalization.'),step('retention','Lead expiry / deletion request','db','action','12mo retention; hide immediately and suppress notification. Hard-delete within7days of request; dependent PII minimized.'),step('ledger','Deletion ledger / backup expiry','db','terminal-success','Jobs/audit/UNKNOWN metadata >=30days without deleted PII; backup rolling14days, replay deletion ledger before restored service.')],
 transitions:[transition('tick','scan'),transition('scan','fence'),transition('fence','keep','ref / pin / not due','branch-false'),transition('fence','delete','eligible + fenced','branch-true'),transition('delete','verify'),transition('verify','retry','unknown / failure','branch-false'),transition('verify','finish','confirmed absent','branch-true'),transition('tick','retention'),transition('retention','ledger')]
},'10 · Orphan & retention GC','Target maintenance workflow; deletion fence và ledger chưa phải schema/code đã triển khai');

function evolve(name,b){
 const alter=(id,label,description)=>{const n=b.components?.find(x=>x.id===id)||b.steps?.find(x=>x.id===id);if(n){n.label='[T] '+label;n.description=description;const g=grounding.find(x=>x.diagram===name&&x.id===id);if(g)g.claim=description;}};
 if(name==='01-source-slice')b.connections.find(x=>x.from==='routes'&&x.to==='lab').label='chỉ /lab/*';
 if(name==='02-target-platform'){
  b.components.push(node('access','Access + IdP MFA','auth',1,'Admin hostname only; allowlist subject, no public signup. Alternate origins cannot bypass verified JWT.'),node('public-guard','Public abuse guard','auth',2,'Lead: Origin/schema/rate limit/idempotency; Turnstile optional server-verified defense, not Admin identity.'));
  b.connections=b.connections.filter(x=>!(x.from==='admin'&&x.to==='edge'));
  b.connections.push(edge('admin','access','Admin HTTPS'),edge('access','hono','verified Access ingress'),edge('hono','public-guard','public lead write'),edge('public-guard','app','bounded Inquiry input'));
  alter('auth','JWT + session + CSRF','Verify JWT issuer/aud/expiry/subject, app session and Origin/CSRF. Logout revokes app session and ends Access flow; no automatic rebootstrap.');
  alter('images','Images binding service','Managed transform compute separate from Worker CPU. Four WebP profiles, stream source; input<=20,000,000bytes and40MP. Capability gate remains.');
  alter('provider','Resend','Stable key/payload;24h provider dedupe, stop automatic retry at23h; accepted not delivered.');
  alter('runner','Lease reclaim + GC runner','Bounded scheduled reclaim expired leases; ambiguous provider outcome reconcile, not blind resend. Orphan/retention GC see10.');
  b.connections.find(x=>x.from==='hono'&&x.to==='app').label='public READ only; no-store';
 }
 if(name==='03-modules-ports'){
  alter('auth-adapter','Access JWT + app session','No password fallback. JWKS/issuer/audience/expiry/subject allowlist plus session, CSRF and controlled logout.');
  alter('image-adapter','Images binding adapter','Four fixed WebP profiles; stream private source, no arbitrary formats; managed image CPU distinct from Worker CPU.');
  alter('email-a','Resend adapter','Approved default; stable idempotency key within24h, UNKNOWN reconciliation before any retry beyond window.');
  b.components.push(node('public-policy','Public abuse policy','auth',1,'Origin and bounded schema/rate budget for lead writes. Optional Turnstile never replaces server validation.'));
  b.connections.push(edge('entry','public-policy','public write guards'),edge('public-policy','inquiry','validated command'));
 }
 if(name==='04-lead-sequence'){
  b.messages.splice(9,0,msg('runner','db','Sweep expired leases; CAS new fence token'),msg('db','runner','No provider call / ambiguous previous attempt','return'),msg('runner','runner','Ambiguous send: reconcile stable key; no blind resend','self-call'));
 }
 if(name==='05-media-publishing'){
  alter('guard','Server byte/type/pixel guard','<=20,000,000 actual filebytes;40MP; static JPEG/PNG/WebP; optional client validation not trusted.');
  alter('process','Images binding / fixed profiles','Four WebP widths480/960/1600/2400, quality80, no-upscale/EXIF/GPS/alpha conformance. Stream, no full-image buffer; measure WorkerCPU independently.');
  b.steps.push(step('client-check','Client preflight (optional)','admin','action','Validate dimensions/type before upload; optional compression explicit opt-in, no automatic source replacement.'),step('edit','Update / replace image','admin','action','expectedRevision; new READY media before attach/publish; old refs detached atomically.'),step('unpublish','Unpublish → DRAFT','admin','action','No hard-delete project in MVP. Current public query/ref checks deny old links on next request; no-store.'),step('detach','Recompute refs / mark candidates','app','action','Draft/other project/import/job/backup pins retain objects; unpublish alone is not GC eligibility.'),step('gc','Orphan grace + fenced GC','background','terminal-success','See10: grace7days, recheck refs, mark deleting before external R2 delete; bounded retry/reconcile.'));
  b.transitions=b.transitions.filter(x=>!(x.from==='source'&&x.to==='guard'));
  b.transitions.push(transition('source','client-check'),transition('client-check','guard'),transition('draft','edit'),transition('edit','publish'),transition('edit','detach'),transition('public','unpublish'),transition('unpublish','detach'),transition('detach','gc'));
  b.steps.find(x=>x.id==='public').kind='action';
 }
 if(name==='07-provider-recovery'){
  b.steps.push(step('sweep','Reclaim expired lease','runner','action','Select bounded expired RUNNING rows with lease_until<now, guarded update assigns new lease/token; stale owners cannot complete.'),step('possible','Provider call may have started?','runner','decision','Crash may occur after send and before persist; absence of response is not proof unsent.'));
  b.transitions=b.transitions.filter(x=>!(x.from==='start'&&x.to==='select'));
  b.transitions.push(transition('start','sweep'),transition('sweep','possible'),transition('possible','select','provably unsent','branch-false'),transition('possible','unknown','ambiguous','branch-true'));
  alter('unknown','UNKNOWN → reconcile','Resend same key+payload within provider window; stopauto at23h, manual beyond. No provider fallback; logical outcome maps to existing schema, not new enum claimed.');
 }
}
fs.writeFileSync(path.join(here,'grounding.json'),JSON.stringify({decision:'docs/decisions/2026-11-15-tdd-auth-providers-slo.md',architecture:design,nodes:grounding},null,2)+'\n');
console.log('Authored 10 typed IR diagrams with '+grounding.length+' grounded entities');

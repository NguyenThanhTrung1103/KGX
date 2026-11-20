import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url)),workspace=path.dirname(root);
const runId=process.argv[2]??JSON.parse(fs.readFileSync(path.join(root,'results/latest.json'),'utf8')).runId;
if(!/^[0-9TZ-]+$/.test(runId))throw new Error('Invalid run ID');
const folder=path.join(root,'results',runId),manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8')),rows=JSON.parse(fs.readFileSync(path.join(folder,'results.json'),'utf8'));
if(rows.length!==4||rows.some(r=>r.adversarial?.length!==48))throw new Error('Need completed four-stack retest');
const baselineId='2026-11-14T16-15-52-807Z';
const old=JSON.parse(fs.readFileSync(path.join(root,'results',baselineId,'results.json'),'utf8'));
const fitName=fs.readdirSync(path.join(root,'results')).filter(n=>/^cloudflare-fit-.*\.json$/.test(n)).sort().at(-1);
const fit=JSON.parse(fs.readFileSync(path.join(root,'results',fitName),'utf8'));
const oldManifest=JSON.parse(fs.readFileSync(path.join(root,'results',baselineId,'manifest.json'),'utf8'));
if(oldManifest.sourceHashes['scenarios.json']!==manifest.sourceHashes['scenarios.json']||oldManifest.sourceHashes['adversarial.mjs']!==manifest.sourceHashes['adversarial.mjs'])throw new Error('Oracle changed between baseline and retest');
for(const [name,expected] of Object.entries(manifest.sourceHashes)){
 const bytes=fs.readFileSync(path.join(root,name));if(createHash('sha256').update(bytes).digest('hex')!==expected)throw new Error('Source freshness failure: '+name);
 const destination=path.join(folder,'source-snapshot',name);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,bytes);
}
const cells=rows.flatMap(r=>r.adversarial),count=s=>cells.filter(c=>c.status===s).length;
const diagnostics=rows.flatMap(r=>r.adversarial.filter(c=>c.status==='FAIL').map(c=>({candidate:r.candidate,...c})));
const med=v=>[...v].sort((a,b)=>a-b)[Math.floor(v.length/2)],fmt=n=>n==null?'—':n.toFixed(2);
const resultTable=['| Candidate | FAIL trước → sau | PASS sau | Thiếu implementation | Chưa test / blocked | Median read p95 ms |','|---|---:|---:|---:|---:|---:|',...rows.map(r=>{const prior=old.find(o=>o.candidate===r.candidate);return `|${r.candidate}|${prior.adversarial.filter(c=>c.status==='FAIL').length} → ${r.adversarial.filter(c=>c.status==='FAIL').length}|${r.adversarial.filter(c=>c.status==='PASS').length}|${r.adversarial.filter(c=>c.status==='NOT_IMPLEMENTED').length}|${r.adversarial.filter(c=>['NOT_TESTED','ENVIRONMENT_BLOCKED'].includes(c.status)).length}|${fmt(r.performance?.length?med(r.performance.map(p=>p.p95Ms)):null)}|`})];
const evidence={runId,baselineId,oracleUnchanged:true,assessments:cells.length,probeInvocations:cells.filter(c=>c.probeDispatched).length,definitivePass:count('PASS'),definitiveFail:count('FAIL'),notImplemented:count('NOT_IMPLEMENTED'),notTested:count('NOT_TESTED'),environmentBlocked:count('ENVIRONMENT_BLOCKED'),recommendedForTarget:'Cloudflare Workers + TypeScript + Hono + D1 + R2 + Cloudflare Images',productionCertified:false,fit,remainingFailures:diagnostics};
fs.writeFileSync(path.join(folder,'cloudflare-retest-summary.json'),JSON.stringify(evidence,null,2));
const report=[
'# Cloudflare Workers + D1 — Kiểm thử lại và đề xuất stack','',
`Run: ${runId}; baseline: ${baselineId}. Outcome: **${diagnostics.length?'còn FAIL cần giải quyết':'đã sửa và vượt các assertions thực thi trong scope lab'}**. Không có chứng nhận pentest/security production.`,
'',
'## Đề xuất cho mục tiêu của bạn','',
'**Chọn hướng Cloudflare Workers + TypeScript + Hono + D1**, kèm **R2 lưu Media, Cloudflare Images resize/WebP**. Public ưu tiên SSR/HTML/CSS và JS tương tác nhỏ theo mockup; Admin dùng forms. Dùng prepared SQL và batch/assertions cho D1, chưa cần ORM hoặc microservices.',
'',
'Đây là khuyến nghị phù hợp nhất với ràng buộc Workers/D1 trong bốn ứng viên hiện có, không phải tuyên bố nhẹ nhất hoặc bảo mật nhất trong mọi công nghệ. Hono có entrypoint Workers chính thức; Workers cung cấp Web APIs và chỉ một phần Node APIs. Bun/Node hữu ích cho development/build, không thay Workers runtime khi deploy [S1–S2].',
'',
'## Kết quả kiểm thử lại','',
`48 scenarios được đánh giá trên4 stack =${cells.length} ô. Có${cells.filter(c=>c.probeDispatched).length} probe invocations; ${count('PASS')} kết quả PASS, ${count('FAIL')} FAIL. ${count('NOT_IMPLEMENTED')} NOT_IMPLEMENTED, ${count('NOT_TESTED')} NOT_TESTED, ${count('ENVIRONMENT_BLOCKED')} ENVIRONMENT_BLOCKED không được cộng thành PASS.`,
'',...resultTable,'',
'Một số probes đã gọi HTTP/validate schema trước khi trả NOT_* vì feature chưa đủ; không gọi192 ô là192 tests đầy đủ. Read là benchmark local ngắn sau chaos tests, không phải production load/SLA. Worker local emulator không đại diện latency edge/D1 production.',
'',
'## Lỗi đã sửa','',
'- Shared core: Unicode code-point limit; UUID đúng cấu trúc; bounded byte stream và strict UTF-8 thay đọc hết rồi đếm code units.',
'- Job leases: reclaim RUNNING hết hạn với fencing token mới; attempts cạn chuyển FAILED, không chạy attempt6.',
'- Go: chặn GET mutation; phân biệt malformed JSON400 với sai type422; canonical JSON strings nhất quán với TS; UTF-8 BOM; race cùng key và import conflict trả409 thay5xx.',
'- Workers: tạo Hono application một lần trong isolate thay vì mỗi request. Không cache dữ liệu public hoặc bỏ auth để làm nhanh.',
'',
'Đã giữ nguyên catalogue và executable oracle của baseline: SHA-256 scenarios.json và adversarial.mjs khớp. Old failures/raw runs còn nguyên, không giảm assertions để xanh. Phạm vi canonical string encoder Go chỉ hai fields string của lab, chưa phải triển khai JCS tổng quát cho mọi JSON.',
'',
'## Build, dependency và độ gọn','',
`Worker bundle minified: **${fit.bundle.bytes}bytes**, gzip **${fit.bundle.gzipBytes}bytes**, ${fit.bundle.modules} modules. Runtime dependency package: Hono; không kéo Sharp, node:sqlite, bun:sqlite, Node HTTP server, AJV hoặc Miniflare vào artifact Worker. Đây chỉ là bundle slice thử nghiệm, không phải kích thước ứng dụng production đầy đủ.`,
'',
`D1 local CHECK-assertion/batch rollback: **${fit.d1Assertions.status}**, rows sau rollback=${fit.d1Assertions.rowsAfterRollback}. Node syntax checks và Go build/vet được chạy trước benchmark. Audit npm nằm cùng run; advisory0 không thay kiểm tra code, dependency Go hoặc production configuration. Không có line/branch coverage toàn app; không bịa tỷ lệ coverage.`,
'',
'Không so16MiB binary Go chưa gồm libvips với toàn node_modules lab để chốt “nhẹ nhất”. PeakRSS/CPU cùng resource cap và deploy footprint đầy đủ chưa đo. Với Workers, bỏ host riêng, native SQLite driver và native resize khỏi Worker là lựa chọn thiết kế giảm vận hành; mức chi phí thực tế vẫn cần đo.',
'',
'## Bảo mật: điểm đã chứng minh và gate còn thiếu','',
'Các assertions auth boundary của lab, input validation, idempotency, atomic Lead+job, fencing/reclaim, snapshot trigger và safe errors có evidence raw. Lab capability token không thay login/session/CSRF production. Chưa hoàn thiện full45 API, full CSV, gateway Media nháp, estimator/proof, email provider thật, DB+Media restore, UI/a11y và ops drills.',
'',
`PBKDF2-HMAC-SHA256600000 iterations local: **${fit.cryptoProbe.status}**, elapsed=${fit.cryptoProbe.elapsedMs??'—'}ms. Chỉ chứng minh local runtime. Primary source workerd PR7550 mô tả default100k cap và khác biệt enforcement giữa local server/test fixture với deployment; trạng thái PR hiện phải kiểm lại trước triển khai [S4]. **Không giảm về100k hoặc coi local PASS là bảo đảm production.**`,
'',
'Đề xuất bảo vệ Admin bằng MFA tại Cloudflare Access/IdP như lớp ngoài; nếu muốn thay hẳn email/password bằng managed identity thì phải duyệt cập nhật SDD/auth flow. Trước production vẫn cần xác minh hashing/provider tương thích, server-side authorization, Secure/HttpOnly session, CSRF/Origin, rate limit, private R2 và kiểm quyền trước cache/media delivery. Không tự đổi cơ chế xác thực đã duyệt trong lần test này.',
'',
'## So sánh theo đích triển khai','',
'| Ứng viên | Với Workers + D1 | Kết luận |','|---|---|---|',
'| Workers/Hono | Fetch/Web Crypto/D1 bindings native, bundle đã build | Đề xuất cho production target sau readiness gates |',
'| Node/Hono/SQLite | Source TS core dùng lại được; Node server/native SQLite của lab không phải Worker deployment | Dùng làm dev/reference, chuyển sang adapter Workers/D1 |',
'| Bun/Hono/SQLite | Local runtime có thể nhanh; bun:sqlite không phải D1 binding | Có thể dùng tooling, không chọn Bun server làm runtime Workers |',
'| Go/net-http/SQLite | Bản lab là executable riêng, không deploy trực tiếp như Module Worker | WASM/sidecar là thiết kế khác chưa test, tăng scope không cần cho MVP |',
'',
'Bảo mật không được xếp hạng chỉ theo ngôn ngữ. Sau sửa, nếu selected assertions cùng PASS thì không có bằng chứng nói một runtime “an toàn hơn tuyệt đối”; lợi thế của hướng đề xuất là fit nền tảng, ít runtime adapters trong production và vận hành gọn cho Solo Admin.',
'',
'## Bằng chứng và chạy lại','',
`- [Raw results](../../sandbox-lab/results/${runId}/results.json)`,
`- [Manifest/source hashes](../../sandbox-lab/results/${runId}/manifest.json)`,
`- [Frozen source snapshot](../../sandbox-lab/results/${runId}/source-snapshot/scenarios.json)`,
`- [Retest summary](../../sandbox-lab/results/${runId}/cloudflare-retest-summary.json)`,
`- [Cloudflare build/crypto/D1 fit probe](../../sandbox-lab/results/${fitName})`,
`- [Baseline failures](../../sandbox-lab/results/${baselineId}/results.json)`,
'',
'```powershell','cd D:\VibeCode\KGX\sandbox-lab','node --no-warnings cloudflare-fit.mjs','node --no-warnings run.mjs --adversarial --seconds=3','node cloudflare-retest-report.mjs','```','',
'Không build/vet/audit song song với benchmark. Dữ liệu mới trong .state/<runId>, chỉ loopback. Runner dừng process do nó tạo; không dùng DB/cookie/PII production, không deploy hoặc pentest website public. Test-scope PASS không tự mở production gate còn missing.',
'',
'## Nguồn chính thức','',
'- S1: [Hono — Cloudflare Workers](https://hono.dev/docs/getting-started/cloudflare-workers).',
'- S2: [Workers — Node.js compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/).',
'- S3: [D1 — Database API/batch](https://developers.cloudflare.com/d1/worker-api/d1-database/).',
'- S4: [workerd PR7550 — PBKDF2 cap/local enforcement](https://github.com/cloudflare/workerd/pull/7550).',
'- S5: [Cloudflare Images — Optimize with Workers](https://developers.cloudflare.com/images/optimization/binding/).',
'',
'Ngày nguồn được kiểm:2026-11-14. Recommendation là nhận định kỹ thuật của dự án dựa target mới và evidence, không phải vendor chứng nhận hay kết quả deployed benchmark.',
];
const reportDir=path.join(workspace,'docs','reports');fs.mkdirSync(reportDir,{recursive:true});
const date=new Date(runId.slice(0,10)+'T'+runId.slice(11,19).replaceAll('-',':')+'Z');
const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Bangkok',year:'2-digit',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
const reportName=`${parts.year}${parts.month}${parts.day}-${parts.hour}${parts.minute}-cloudflare-stack-retest.md`;
fs.writeFileSync(path.join(reportDir,reportName),report.join('\n')+'\n');
fs.writeFileSync(path.join(workspace,'docs','cloudflare-stack-recommendation.md'),`# Đề xuất tech stack cho Cloudflare Workers + D1\n\n**Đề xuất: TypeScript + Hono + Workers + D1 + R2 + Cloudflare Images.**\n\n[Report kiểm thử lại, số liệu và giới hạn](./reports/${reportName}).\n\nSelected assertions: ${count('PASS')} PASS / ${count('FAIL')} FAIL; chưa chứng nhận production hoặc bảo mật tuyệt đối. Local benchmark không thay deployed/auth/Media/restore readiness.\n`);
console.log(JSON.stringify({report:path.join(reportDir,reportName),recommendation:path.join(workspace,'docs','cloudflare-stack-recommendation.md'),...evidence},null,2));
if(diagnostics.length)process.exitCode=1;

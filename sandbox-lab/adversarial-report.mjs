import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url)),workspace=path.dirname(root);
const runId=process.argv[2]??JSON.parse(fs.readFileSync(path.join(root,'results/latest.json'),'utf8')).runId;
if(!/^[0-9TZ-]+$/.test(runId))throw new Error('Invalid run ID');
const folder=path.join(root,'results',runId),rows=JSON.parse(fs.readFileSync(path.join(folder,'results.json'),'utf8'));
const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'));
if(!manifest.adversarial||new Set(rows.map(r=>r.candidate)).size!==4)throw new Error('Need completed four-candidate adversarial evidence');
for(const [name,expectedHash] of Object.entries(manifest.sourceHashes??{})){
 const source=path.join(root,name),bytes=fs.readFileSync(source);
 if(createHash('sha256').update(bytes).digest('hex')!==expectedHash)throw new Error('Source changed since run; refusing to freeze mismatched artifact: '+name);
 const destination=path.join(folder,'source-snapshot',name);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,bytes);
}
const catalog=JSON.parse(fs.readFileSync(path.join(root,'scenarios.json'),'utf8')).scenarios;
const hist=v=>Object.fromEntries([...new Set(v)].map(k=>[k,v.filter(x=>x===k).length]));
const scenarioResults=rows.flatMap(r=>(r.adversarial??[]).map(s=>({...s,candidate:r.candidate})));
const missingRows=rows.filter(r=>!r.adversarial||r.adversarial.length!==48);
const stateCounts=hist(scenarioResults.map(r=>r.status));
const failures=scenarioResults.filter(r=>r.status==='FAIL');
const uniqueFailures=[...new Set(failures.map(r=>r.id))];
const historicalRaces=[];
for(const entry of fs.readdirSync(path.join(root,'results'),{withFileTypes:true})){
 if(!entry.isDirectory()||entry.name>=runId)continue;
 const previousFolder=path.join(root,'results',entry.name);
 try{
  const oldManifest=JSON.parse(fs.readFileSync(path.join(previousFolder,'manifest.json'),'utf8'));
  if(!oldManifest.adversarial||oldManifest.sourceHashes?.['go-lab/main.go']!==manifest.sourceHashes?.['go-lab/main.go'])continue;
  const oldRows=JSON.parse(fs.readFileSync(path.join(previousFolder,'results.json'),'utf8'));
  for(const old of oldRows)for(const c of old.adversarial??[]){
   if(['TM02','TM03'].includes(c.id)&&c.status==='FAIL'&&rows.find(r=>r.candidate===old.candidate)?.adversarial?.find(r=>r.id===c.id)?.status==='PASS')historicalRaces.push({candidate:old.candidate,scenarioId:c.id,runId:entry.name,evidence:c.evidence});
  }
 }catch{}
}
const base=`../sandbox-lab/results/${runId}`;
const median=v=>[...v].sort((a,b)=>a-b)[Math.floor(v.length/2)];
const fmt=n=>n==null?'—':n.toFixed(2);
const readMedian=r=>r.performance?.length?median(r.performance.map(p=>p.p95Ms)):null;
const summary=rows.map(r=>({candidate:r.candidate,scope:'pilot implementation only',cases:hist((r.adversarial??[]).map(s=>s.status)),productionVerdict:(r.adversarial?.length!==48)?'ENVIRONMENT_BLOCKED':r.adversarial.some(s=>s.status==='FAIL'&&s.gate!=='PILOT_DIAGNOSTIC'&&['Critical','High'].includes(s.severity))?'BLOCKED_BY_INVARIANT_FAILURE':'INCONCLUSIVE_MISSING_GATES',readMedianP95Ms:readMedian(r)}));
const prompts={
 'A-node:B-workers-local':[['ST01','EC02'],'D1 có phục hồi RUNNING hết lease và cùng error semantics khi tranh writer không?'],
 'A-node:C-bun':[['IE02','IE03'],'Bun dùng chung core thì có cùng bug Unicode/byte cap với Node không?'],
 'A-node:D-go':[['AU01','DI01'],'Go giữ safe HTTP methods và canonical fingerprint như contracts chưa?'],
 'B-workers-local:A-node':[['EC02','EN03'],'SQLite self-host xử lý lock timeout và đo peak memory process tree ra sao?'],
 'B-workers-local:C-bun':[['ST01','ST02'],'Bun có reclaim crash state và chặn retry budget đã cạn không?'],
 'B-workers-local:D-go':[['TM02','DI01'],'Go có cùng conflict status và canonical vectors khi concurrent retry không?'],
 'C-bun:A-node':[['SC03','EN03'],'Node có số đo lặp ổn định và footprint cùng completeness, không chỉ source sharing không?'],
 'C-bun:B-workers-local':[['IN01','EC03'],'Emulator đã đủ response contract và pipeline ảnh thật để so tốc độ chưa?'],
 'C-bun:D-go':[['IE01','IE02'],'Go và TS có thống nhất JSON type errors và Unicode maxLength không?'],
 'D-go:A-node':[['DI01','IE04'],'Node có canonical hash và UUID validation đúng thay vì regex lỏng không?'],
 'D-go:B-workers-local':[['ST01','IN01'],'D1 có cùng domain recovery và PublicProject schema không?'],
 'D-go:C-bun':[['TM03','ST02'],'Bun xử lý import race và exhausted retries như nào?'],
};
const interviews=Object.entries(prompts).map(([pair,[ids,question]])=>{const [challenger,respondent]=pair.split(':');const evidence=ids.map(id=>{const outcome=rows.find(r=>r.candidate===respondent)?.adversarial?.find(s=>s.id===id);return {scenarioId:id,status:outcome?.status??'NOT_TESTED',evidence:outcome?.evidence??{reason:'No evidence'}}});return {challenger,respondent,question,responseType:'DETERMINISTIC_EVIDENCE_RESPONSE_NOT_RUNTIME_AI',evidence,judge:evidence.some(e=>e.status==='FAIL')?'CHALLENGE_CONFIRMED':evidence.every(e=>e.status==='PASS')?'SUPPORTED_FOR_TESTED_SCOPE':'UNRESOLVED_MISSING_EVIDENCE'}});
fs.writeFileSync(path.join(folder,'cross-interviews.json'),JSON.stringify(interviews,null,2));
fs.writeFileSync(path.join(folder,'scenario-summary.json'),JSON.stringify({runId,scenarioCount:48,assessmentCells:scenarioResults.length,probeDispatches:scenarioResults.filter(s=>s.probeDispatched).length,definitiveOutcomes:scenarioResults.filter(s=>['PASS','FAIL'].includes(s.status)).length,stateCounts,uniqueFailedScenarios:uniqueFailures,historicalRaces,summary,productionWinner:null,missingRows:missingRows.map(r=>r.candidate)},null,2));
const lines=[
'# KGX — Adversarial Test & Stack Decision Report v1.2','',
`Run: **${runId}**. Nguồn: [TDD](./TDD.md), [pilot report cũ](./SANDBOX_REPORT.md), [48 scenarios](./SANDBOX_SCENARIOS.md).`,
'',
'## Kết luận',
'',
'**Chưa có stack đủ điều kiện được chọn làm production winner.** Bộ test khó kiểm tra implementation thật và tìm lỗi trước khi chấm tốc độ. FAIL ở pilot không chứng minh ngôn ngữ/runtime đó vốn thiếu an toàn.',
'',
`Catalogue có48 tình huống độc lập trên12 dimensions; ghi nhận${scenarioResults.length}/192 ô case×candidate. Có${scenarioResults.filter(s=>s.probeDispatched).length} probe callbacks được dispatch, bao gồm probes chỉ kiểm được một phần rồi trả NOT_*. Trong đó${scenarioResults.filter(s=>['PASS','FAIL'].includes(s.status)).length} ô có kết quả kết luận PASS/FAIL; các ô còn lại thiếu implementation/evidence/môi trường, không được gọi là test đạt. Kết quả: ${Object.entries(stateCounts).map(([s,n])=>`${s}=${n}`).join(', ')}. Có${uniqueFailures.length} scenario IDs thất bại trên ít nhất một ứng viên.`,
'',
'Report cũ “70 checks pass” là10 tình huống ×7 biến thể. Lượt mới không coi các phép lặp là tình huống độc lập và không biến missing feature thành PASS. Oracle1.1 đã sửa hai false positives của trial1.0: chấp nhận403 không mutation và canonicalize tên sau trim; raw trial cũ vẫn giữ. Implementation không được sửa trong lượt adversarial.',
'Oracle1.2 sửa token fixture TM04 và preconditions của schema/PII/image-health probes. IE03 là diagnostic về ngưỡng8192bytes thử nghiệm của pilot, chưa phải production request limit đã duyệt; case này không dùng riêng để chặn production. Những lỗi invariant khác được đánh giá độc lập.',
'Scope chính xác: SC02 executable probe gửi header-only CSV, chưa thử riêng zero-byte file; TM02 dùng Promise.all concurrent dispatch, không có server-side barrier quyết định lịch interleaving. Một lần PASS không bác bỏ race đã xuất hiện ở trial khác.',
'',
'## Bảng kết quả',
'',
'| Stack | PASS | FAIL | NOT_IMPLEMENTED | NOT_TESTED | ENVIRONMENT_BLOCKED | Production gate | Read p95 median/ms |',
'|---|---:|---:|---:|---:|---:|---|---:|',
...summary.map(s=>`|${s.candidate}|${s.cases.PASS??0}|${s.cases.FAIL??0}|${s.cases.NOT_IMPLEMENTED??0}|${s.cases.NOT_TESTED??0}|${s.cases.ENVIRONMENT_BLOCKED??0}|${s.productionVerdict}|${fmt(s.readMedianP95Ms)}|`),
'',
'FAIL là oracle bị vi phạm; NOT_IMPLEMENTED là feature pilot chưa có; NOT_TESTED là chưa đủ fixture/policy/môi trường; ENVIRONMENT_BLOCKED không được trộn với lỗi domain hoặc cộng điểm. Scenario severity là tác động tiềm năng; severity finding phải đọc theo phạm vi thực sự chứng minh được.',
'',
'## Các lỗi đã quan sát bằng test',
'',
'| ID | Scenario severity | Ứng viên FAIL | Oracle | Evidence rút gọn |',
'|---|---|---|---|---|',
...uniqueFailures.map(id=>{const c=catalog.find(s=>s.id===id),f=failures.filter(s=>s.id===id);return `|${id}|${c.severity}|${f.map(s=>s.candidate).join(', ')}|${c.expected}|${JSON.stringify(f.map(s=>({stack:s.candidate,...s.evidence}))).replaceAll('|','/')}|`}),
'',
'Các test thao tác fixture DB disposable qua control port nội bộ runner; không có endpoint nhận raw SQL từ HTTP. Ví dụ job expiry/attempt budget là mô phỏng trạng thái bền vững sau crash, chưa phải kill -9 toàn hệ thống. Writer-lock case dùng connection thật ở SQLite; D1 không có external connection nên giữ ENVIRONMENT_BLOCKED.',
'',
'### Race đã từng tái hiện nhưng lượt cuối PASS',
'',
...(historicalRaces.length?historicalRaces.map(h=>`- ${h.candidate}/${h.scenarioId} từng FAIL ở [run ${h.runId}](../sandbox-lab/results/${h.runId}/results.json): ${JSON.stringify(h.evidence)}. Implementation Go có cùng source hash; PASS lượt cuối không có nghĩa lỗi đã được sửa.`):['Không có race lịch sử cùng implementation được xác định trong dữ liệu đã lưu.']),
'',
'## Coverage12 dimensions',
'',
'| Dimension | Unique cases | Executions | PASS | FAIL | Chưa đạt/thiếu evidence |',
'|---|---:|---:|---:|---:|---:|',
...[...new Set(catalog.map(s=>s.dimension))].map(d=>{const v=scenarioResults.filter(s=>s.dimension===d);return `|${d}|${catalog.filter(s=>s.dimension===d).length}|${v.length}|${v.filter(s=>s.status==='PASS').length}|${v.filter(s=>s.status==='FAIL').length}|${v.filter(s=>!['PASS','FAIL'].includes(s.status)).length}|`}),
'',
'## Phản biện chéo và trả lời bằng evidence',
'',
'Ba reviewer agents đã review độc lập và trao đổi chéo trước suite: runtime_challenger (Node/Bun), database_challenger (Workers/Go), independent_judge. Root tổng hợp và thực thi; không giả vờ runtime tự có AI. Database reviewer có một probe Node in-memory; kết quả chính thức bên trên đến từ suite bốn ứng viên.',
'',
'Bảng sau là12 cặp challenge có hướng, phản hồi được sinh từ raw test evidence, **không phải12 cuộc hội thoại AI tự phát hoặc ý kiến marketing của runtime**.',
'',
'| Challenger → Respondent | Câu hỏi | Trả lời bằng case IDs/status | Judge |',
'|---|---|---|---|',
...interviews.map(i=>`|${i.challenger} → ${i.respondent}|${i.question}|${i.evidence.map(e=>e.scenarioId+':'+e.status).join('; ')}|${i.judge}|`),
'',
'## Nhanh / nhẹ / mở rộng: tiêu chí ra quyết định',
'',
'- **Nhanh:** số local read chỉ để chẩn đoán. Read p95 chiếm6% tổng rubric gốc (20% performance ×30% read). Không đủ để lấn át failure recovery hoặc thiếu Media/provider.',
'- **Nhẹ:** chưa đo peakRSS/CPU của process tree dưới cùng resource cap và cùng image completeness. Không so Go binary thiếu libvips với toàn node_modules của lab nhiều stack.',
'- **Mở rộng:** cần cùng module-change drill (IN04), bao gồm schema/API/adapter/test changes và regression. Shared TS core là bằng chứng giảm duplication, không phải kết quả drill.',
'- **Vận hành:** deploy/rollback, rotate secrets, DB+Media restore và cost theo traffic chưa đủ dữ liệu; giữ trọng số35/25/20/20, không rescale phần đo được thành100%.',
'',
'Node/Bun là hai ứng viên thuận tiện tiếp tục trên codebase TS và đã có Sharp slice; Go/Workers tiếp tục cần pipeline ảnh/restore/deployed conformance. Đây là định hướng vòng kiểm chứng tiếp theo, không quyết định production hoặc yêu cầu viết lại sản phẩm.',
'',
'## Điều kiện để có winner đáng tin',
'',
'1. Lưu baseline thất bại này; sửa bug pilot bằng cùng invariants cho mọi adapter, không nới oracle để test xanh.',
'2. Chạy lại các regression IDs đã fail; giữ run cũ và source hashes để so trước/sau. Không xóa trial không đẹp.',
'3. Hoàn thiện hard-gate features còn thiếu: auth/session, full CSV, Media private/EXIF, proof/estimator, provider faults và DB+Media restore.',
'4. Đo dài, warmup đúng TDD, đảo thứ tự, cùng resource policy; không compile/audit/vet trong lúc benchmark.',
'5. Thực hiện ops và module-change drill; chấm đủ rubric rồi người dùng duyệt production stack. Một implementation được sửa tốt hơn không tự chứng minh runtime đó tốt nhất.',
'',
'## Artifacts và chạy lại',
'',
`- [Raw results](${base}/results.json)`,
`- [Manifest/hash của catalogue, source và schema](${base}/manifest.json)`,
`- [Frozen source snapshot](${base}/source-snapshot/scenarios.json)`,
`- [Scenario summary](${base}/scenario-summary.json)`,
`- [12 evidence responses](${base}/cross-interviews.json)`,
'- [Catalogue48 cases](./SANDBOX_SCENARIOS.md)',
'- [Executable tests](../sandbox-lab/adversarial.mjs)',
'',
'```powershell','cd D:\VibeCode\KGX\sandbox-lab','node --no-warnings run.mjs --adversarial --seconds=3',`node adversarial-report.mjs ${runId}`,'```',
'',
'Runner trả exit code1 nếu có invariant FAIL; đây là kết quả test, không có nghĩa script không chạy. Chỉ loopback/disposable state/synthetic PII. Không public pentest, gửi email thật, deploy hoặc chọn stack tự động. Baseline implementation không được sửa để che lỗi trong lượt này.',
];
fs.writeFileSync(path.join(workspace,'docs/SANDBOX_ADVERSARIAL_REPORT.md'),lines.join('\n')+'\n');
console.log(JSON.stringify({report:path.join(workspace,'docs/SANDBOX_ADVERSARIAL_REPORT.md'),runId,stateCounts,uniqueFailures,summary},null,2));

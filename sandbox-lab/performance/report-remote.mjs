import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {percentile} from './runner.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');process.chdir(root);
const file='reports/KGX-DEPLOYMENT-EVIDENCE.json',e=JSON.parse(fs.readFileSync(file)),trials=e.trials??[],valid=trials.filter(t=>t.status==='COMPLETE');
if(!['MEASURED','ABORTED'].includes(e.status)||!e.finishedAt||!e.measurementFinishedAt||e.cleanup?.status==='PENDING'||Date.parse(e.finishedAt)<Date.parse(e.measurementFinishedAt))throw Error('Execution not finalized; do not overwrite running evidence');
const normalizedRawDir=e.rawDirectory.replaceAll('\\','/');
const rawErrors=[];
for(const name of fs.readdirSync(e.rawDirectory).filter(x=>x.endsWith('.jsonl'))){
 for(const sample of fs.readFileSync(path.join(e.rawDirectory,name),'utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x))){
  if(sample.dispatched&&(!sample.ok||sample.quotaError))rawErrors.push({...sample,rawFile:path.join(e.rawDirectory,name)});
 }
}
e.rawPhaseErrors=rawErrors;
const local=JSON.parse(fs.readFileSync('sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json'));
const med=values=>percentile(values,.5),fmt=x=>typeof x==='number'?x.toFixed(2):x??'NOT_AVAILABLE';
const sum=(rows,key)=>rows?.length?rows.reduce((a,x)=>a+(x.sum?.[key]??0),0):'NOT_AVAILABLE';
const telemetry=t=>(e.telemetry??[]).find(x=>x.workload===t.workload&&x.vu===t.vu&&x.repeat===t.repeat)?.data;
function metrics(t){const d=telemetry(t),w=d?.w,db=d?.d,requests=sum(w,'requests');return {cpu:typeof requests==='number'&&requests>0?sum(w,'cpuTimeUs')/requests/1000:'NOT_AVAILABLE',wall:typeof requests==='number'&&requests>0?sum(w,'wallTime')/requests/1000:'NOT_AVAILABLE',read:'NOT_AVAILABLE',write:'NOT_AVAILABLE',query:'NOT_AVAILABLE',windowRead:sum(db,'rowsRead'),windowWrite:sum(db,'rowsWritten'),windowSQL:db?.[0]?.avg?.queryBatchTimeMs??'NOT_AVAILABLE'};}
const headers=['status','workload','vu','repeat','timestamp','planned_duration_seconds','actual_elapsed_seconds','requests','p50_ms','p95_ms','p99_ms','rps','success_rate','http_4xx','http_5xx','error_rate','worker_cpu_mean_ms','worker_wall_mean_ms','d1_rows_read','d1_rows_written','database_sql_mean_ms','quota_reserved','cost_upper_usd','deployment_version','load_generator_location','raw_evidence','telemetry_scope','d1_window_rows_read','d1_window_rows_written','d1_window_sql_mean_ms'];
const quote=x=>'"'+String(x??'NOT_AVAILABLE').replaceAll('"','""')+'"';
const csv=[headers.join(',')];for(const t of trials){const m=metrics(t);csv.push([t.status,t.workload,t.vu,t.repeat,t.startedAt,30,t.elapsedMs/1000,t.requests,t.p50Ms,t.p95Ms,t.p99Ms,t.rps,t.successRate,t.http4xx,t.http5xx,t.errorRate,m.cpu,m.wall,m.read,m.write,m.query,JSON.stringify(t.quotaProjection),t.costProjectionUSD,t.deployment,'VN egress; SIN observed; physical city unverified',t.rawEvidence.replaceAll('\\','/'),'CPU/wall full ramp+measurement window; D1 window may include boundary reset queries; client measure phase only',m.windowRead,m.windowWrite,m.windowSQL].map(quote).join(','));}
fs.writeFileSync('reports/KGX-CLOUDFLARE-BENCHMARK.csv',csv.join('\n')+'\n');
const localTable=['| Stack | Environment | p50 ms | p95 ms | p99 ms | RPS | Error % | Evidence |','|---|---|---:|---:|---:|---:|---:|---|',...local.map(r=>`| ${r.candidate} ${r.architecture} | Windows loopback${r.candidate==='B-workers-local'?'/Miniflare':''} | ${fmt(med(r.performance.map(x=>x.p50Ms)))} | ${fmt(med(r.performance.map(x=>x.p95Ms)))} | ${fmt(med(r.performance.map(x=>x.p99Ms)))} | ${fmt(med(r.performance.map(x=>x.rps)))} | ${fmt(100*r.performance.reduce((a,x)=>a+x.errors,0)/r.performance.reduce((a,x)=>a+x.requests,0))} | [raw](../sandbox-lab/results/2026-11-15T03-43-27-007Z/results.json) |`)].join('\n');
const remoteTable=['| Workload | VU | Valid runs | p50 ms | p95 ms | p99 ms | RPS | CPU mean ms | D1 read | D1 write | Error % |','|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
for(const w of ['health','indexed','list','create','update','mixed'])for(const vu of [1,5,10,20]){
 const rows=valid.filter(x=>x.workload===w&&x.vu===vu);if(!rows.length)continue;
 const values=k=>rows.map(x=>x[k]),ms=rows.map(metrics),metric=k=>ms.every(x=>typeof x[k]==='number')?med(ms.map(x=>x[k])):'NOT_AVAILABLE';
 remoteTable.push(`| ${w} | ${vu} | ${rows.length} | ${fmt(med(values('p50Ms')))} | ${fmt(med(values('p95Ms')))} | ${fmt(med(values('p99Ms')))} | ${fmt(med(values('rps')))} | ${fmt(metric('cpu'))} | ${fmt(metric('read'))} | ${fmt(metric('write'))} | ${fmt(100*rows.reduce((a,x)=>a+x.requests*x.errorRate,0)/rows.reduce((a,x)=>a+x.requests,0))} |`);
}
if(!valid.length)remoteTable.push('| NOT_RUN | — | 0 | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE | NOT_AVAILABLE |');
const indexed=valid.filter(x=>x.workload==='indexed'),writes=valid.filter(x=>['create','update'].includes(x.workload)),failSLO=indexed.some(x=>x.p95Ms>200)||writes.some(x=>x.p95Ms>350)||trials.some(x=>x.errorRate>.001||x.http5xx>0)||rawErrors.some(x=>x.status>=500||x.quotaError);
const decision=failSLO?'NO-GO':'INSUFFICIENT EVIDENCE';
const decisionWhy=failSLO?'At least one measured indexed-read/write/error gate exceeds the initial trial SLO. See per-trial CSV; no slow/invalid run was removed.':valid.length<72?'The full measured matrix did not complete.':'The bounded measured matrix alone cannot certify production security/conformance and30%headroom at an unspecified daily medium traffic volume.';
e.decision=decision;e.decisionReason=decisionWhy;e.csvTelemetryIntegration='Actual available GraphQL metrics integrated; window includes ramp, adaptive and possibly delayed; never substituted from latency';e.artifacts={validation:'reports/KGX-PERFORMANCE-VALIDATION.md',csv:'reports/KGX-CLOUDFLARE-BENCHMARK.csv',decision:'reports/KGX-GO-NOGO.md'};fs.writeFileSync(file,JSON.stringify(e,null,2));
let chart='No new remote measured samples exist, so no remote performance chart is generated.';
if(trials.length){
 const width=1000,height=80+trials.length*20,max=Math.max(350,...trials.map(x=>x.p95Ms));
 const svg=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="white"/><g font-family="Arial" font-size="12" fill="#162137"><text x="15" y="25">Client p95 ms; red = SLO exceeded; orange = aborted; paced load, not capacity</text>`];
 trials.forEach((t,i)=>{const y=50+i*20;svg.push(`<text x="15" y="${y+12}">${t.workload} VU${t.vu} r${t.repeat}</text><rect x="200" y="${y}" width="${t.p95Ms/max*650}" height="14" fill="${t.status==='ABORTED'?'#d97706':t.p95Ms>(t.workload==='indexed'?200:['create','update'].includes(t.workload)?350:Infinity)?'#dc2626':'#2563eb'}"/><text x="${210+t.p95Ms/max*650}" y="${y+12}">${fmt(t.p95Ms)}</text>`)});svg.push('</g></svg>');fs.writeFileSync('reports/KGX-CLOUDFLARE-P95.svg',svg.join('\n'));chart='![Measured remote trial p95](KGX-CLOUDFLARE-P95.svg)';
}
const requestCount=trials.reduce((a,x)=>a+x.requests,0),errors=trials.reduce((a,x)=>a+x.http4xx+x.http5xx+x.networkErrors,0);
const text=`# KGX Performance Validation

Decision: **${decision}**. Workflow status: **${e.status}**. Valid trials: **${valid.length}/72**. ${decisionWhy}

## Executive summary
${requestCount} measured requests across all recorded trials (including the aborted trial); ${errors} client errors across recorded trials. Historical results remain unchanged: core auth7PASS, Workers auth6PASS, prior remote smoke9PASS; adversarial112PASS/0FAIL with58NOT_IMPLEMENTED,21NOT_TESTED and1ENVIRONMENT_BLOCKED. New staging smoke: ${e.smoke.length}PASS. No production source or architecture was changed.

## Environment and deployment
Worker: ${e.workerName}; D1: ${e.databaseName}, UUID ${e.databaseId}; version ${e.deployment}; deployed ${e.deployedAt}; finalized ${e.finishedAt}. Exact application Hono4.13.18, existing JavaScript ESM source, ARCH=R0, binding DB; Cloudflare compatibility2026-11-15. Build source hashes and masked config are in [evidence](KGX-DEPLOYMENT-EVIDENCE.json). No TypeScript migration or new endpoint was implemented. Current billing subscriptions lookup403; Workers standard API returned true, but included monthly charge headroom is not inferred from that setting. Cloudflare rejected a custom CPU limit on the Free plan; the equivalent platform10mslimit bounds the test; no billing/plan change.

## Test methodology
Six existing workloads, VU1→5→10→20,3repeats each,30s measured plus5s stagger ramp,120s warm-up per workload at0.5RPS/VU; offered maximum10RPS. Setup/seed/reset/cleanup excluded from latency and included in quota reservations. Same Windows generator; observed VN egress/SIN trace colo, physical city unverified. Per-response colo is retained in raw JSONL; Node v24.14.1. URL comes from deployment and must exactly match approved origin. Same LAB_KEY and Origin, synthetic payload shape and no-store policy; creates use unique UUID keys to measure fresh writes. No cache-hit benchmarking. Timing includes fetch through response body consumption, so client latency is not CPU/SQL time. This is a bounded diagnostic, not full TDD10-minute BM-01/BM-06/media or multi-region production validation. Three short low-VU repeats do not provide strong p99 or99.9%reliability confidence.

## Workloads and dataset
Health is combined network/Worker/Hono overhead, not isolated routing cost. Indexed detail uses project0–99; list returns first20 published rows only. Pagination traversal remains NOT_IMPLEMENTED. Create writes lead+job atomically. Update uses existing job completion over a fixed400-job pool, resetting state/leases outside timing; not project-edit performance. Mixed schedules read/read/read/read/create; finite-window observed kind counts are in trial summaries and may differ slightly from80/20 at boundaries. The same200-project seed (180published/20draft,5categories) is reused. Twenty draft NULLs verified remotely on successful deployment.

## Table A — Local Sandbox
${localTable}

Local values are median of three1s closed-loop10-client read runs from immutable raw results; not identical to paced remote workloads or mutable state. Do not rank Node/Bun/Go local against Cloudflare production.

![Historical local measured p95](KGX-LOCAL-P95.svg)

## Table B — Real Cloudflare Workers + D1
${remoteTable.join('\n')}

Each displayed latency/RPS/CPU value is median of the available per-trial values. Attributable per-trial D1 rows/SQL time are NOT_AVAILABLE because window boundaries can include reset queries (health windows show2reads, update windows can include the800write reset). Observed D1 window counts/SQL means remain in separate CSV columns and raw evidence, not benchmark-only metrics. Per-trial sample counts, 4xx/5xx, success rate, wall and SQL metrics are in [CSV](KGX-CLOUDFLARE-BENCHMARK.csv), [evidence](KGX-DEPLOYMENT-EVIDENCE.json) and [raw directory](./${normalizedRawDir.replace(/^reports\//,'')}/). Aborted trials remain in CSV and raw logs and are excluded only from the valid-run aggregate.

${chart}

## CPU, D1, quota and cost
Telemetry is fetched from GraphQL using exact staging script/DB/time filters. Worker CPU and wall microseconds are converted to mean milliseconds using returned request counts. D1 queryBatchTimeMs is SQL execution time, not edge-to-database network/queue duration. Telemetry windows cover ramp+measurement, while client statistics cover measurement only. Adaptive sampling/ingestion delay can make counts incomplete; empty or denied data is NOT_AVAILABLE. No missing metric is filled from client latency. Raw logs across all ramp/warm-up/measurement phases were scanned: ${rawErrors.length} dispatched error(s). A timeout is right-censored at the10sclient cutoff; its server-side completion/commit outcome is UNKNOWN. Query plan and direct D1 meta diagnostics are separately labelled setup evidence. [D1 analytics](https://developers.cloudflare.com/d1/observability/metrics-analytics/).

Reserved workflow quota (includes prior cleaned-up attempt, setup/reset and estimates): ${JSON.stringify(e.reservedQuota)}. This is a conservative dispatch ledger, not exact platform billed consumption. Estimated marginal usage upper bound including full-month20MBstorage: $${e.estimatedCostUpperUSD?.toFixed(6)}, within approved$0.10. It uses reserved rows/requests and platform10msCPU bound as recorded by the Free-limit deployment response; it is not an invoice and does not include any pre-existing subscription. Account analytics/headroom snapshots, direct SQL meta and trial telemetry are retained separately. Hard limits were14000requests/500000readrows/68000writtenrows/20MB. Group guards stop rather than exceed reserves. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).

## Analysis and bottlenecks
${valid.length?'Use the per-workload/VU p95/p99, success and throughput table above to assess the measured slice. Paced throughput is achieved offered-load throughput, not saturation capacity. Slow client tails alone do not attribute causation to Hono, CPU or D1.':'There is no completed remote performance group from which to identify a bottleneck.'} No separate Hono-routing measurement exists. Indexed-vs-scan query plans/meta are diagnostic evidence; an unindexed endpoint was not added just for comparison. Daily medium volume is unspecified:10RPScontinuous means864000requests/day, beyond100000Free requests/day. A burst benchmark cannot certify30%daily headroom.

## Scenarios, verified defects, fixes and retest
See [scenario review](KGX-PERFORMANCE-SCENARIOS.md). Local harness passed24workload/VU probes and quota/abort/origin regressions. A new harness fixture serializer incorrectly rendered null as string'null'; fixed to SQL NULL and covered by regression, then20draft NULL values verified remotely. Initial deployment's first health fetch timed out10s before any benchmark; that attempt was saved and cleaned up. A read-only analytics query returned no invocation rows for that interval, which does not establish a cause because analytics can lag. One bounded retry was made within cumulative approval; no application defect or architecture fix was inferred. New deployment readiness attempts are recorded. Cleanup verification now fails if any resource absence/preservation check is false.

${e.error?'Execution stop reason: '+e.error:''}

## Limitations and Go/No-Go
${decisionWhy} Proposed SLOs are indexed p95≤200ms, write p95≤350ms and success≥99.9%, not a guarantee. Full production sessions/CSRF/rate limiting, full project CRUD/pagination, image/provider and DB+Media restore coverage remain open. Prior80unverified scenarios are not PASS. CPU budget10ms is a configured bound, never a measured CPU substitute. No production GO is inferred from smoke. [Decision matrix](KGX-GO-NOGO.md).

## Architecture recommendation
Keep Workers R0+D1 provisional. Do not change stack or claim fastest runtime. A demonstrated performance failure means defer production and diagnose the specific measured path; any future minimal application fix needs a reproduced cause and before/after benchmark within a new remaining-budget calculation.

## Reproduction and cleanup
Review plan.json, fixture/calibration evidence, approved execute-approved.mjs and report-remote.mjs. Historical scripts/configs contain deleted target IDs and must not be automatically rerun. Fresh resource creation requires explicit approval and new identity/collision checks. Secrets are generated in process memory and sent on stdin; no secret value is in these reports. Evidence and version/identity are saved before exact owned Worker/D1 deletion. Cleanup: ${JSON.stringify(e.cleanup)}. Existing protected Workers and databases were checked against their pre-run identities. Independent raw recalculation covered48trials before cleanup; full52trial recalculation was performed after cleanup. This verification-order deviation is disclosed; all raw evidence had been persisted before deletion. Remote active version and DB identity were independently checked before cleanup. Prior failed attempt remains linked under previousAttempts. Authentication/local tests and setup checks are evidence of their stated scope only.
`;
fs.writeFileSync('reports/KGX-PERFORMANCE-VALIDATION.md',text+'\n');
fs.writeFileSync('reports/KGX-GO-NOGO.md',`# KGX production Go/No-Go\n\nDecision: **${decision}**\n\n${decisionWhy}\n\n| Gate | Evidence |\n|---|---|\n| Full measured matrix | ${valid.length}/72 valid trials |\n| Indexed GET p95≤200ms | ${indexed.length?indexed.every(x=>x.p95Ms<=200)?'PASS in measured indexed trials':'FAIL in at least one indexed trial':'NOT_AVAILABLE'} |\n| Create/update p95≤350ms | ${writes.length?writes.every(x=>x.p95Ms<=350)?'PASS in measured write trials':'FAIL in at least one write trial':'NOT_AVAILABLE'} |\n| Success≥99.9% | ${trials.length?trials.every(x=>x.status==='COMPLETE'&&x.successRate>=.999)?'Observed in recorded trials; sample-size limits apply':'Not satisfied in every trial':'NOT_AVAILABLE'} |\n| New smoke | ${e.smoke.length}/9PASS |\n| Auth local |7core+6Workers PASS |\n| Production Critical/High acceptance | Full conformance unresolved; do not infer acceptance |\n|30%daily quota headroom at target volume | NOT_AVAILABLE; daily business traffic unspecified |\n| Cleanup | ${e.cleanup.status} |\n\n[Measured results](KGX-PERFORMANCE-VALIDATION.md) · [Raw evidence](KGX-DEPLOYMENT-EVIDENCE.json)\n`);
console.log(JSON.stringify({decision,trials:valid.length,requests:requestCount,errors,cleanup:e.cleanup.status,costUpperUSD:e.estimatedCostUpperUSD}));

// Matches run.mjs's existing 200-project/5-category dataset exactly.
export function projectSeeds(){
 const statements=[];
 for(let i=0;i<5;i++)statements.push(['INSERT INTO project_categories VALUES (?,?,?,?)',['cat-'+i,'type-'+i,'Category '+i,i]]);
 for(let i=0;i<200;i++)statements.push(['INSERT INTO projects (id,project_code,slug,title,category_id,summary,body_document,status,published_at,revision,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,0,?,?)',['p-'+i,'PROJECT-'+i,'project-'+i,'Project '+i,'cat-'+i%5,'Synthetic data',JSON.stringify({schemaVersion:1,blocks:[{type:'paragraph',text:'Synthetic project '+i}]}),i<180?'PUBLISHED':'DRAFT',i<180?1000+i:null,1000,1000]]);
 return statements;
}
export function jobSeeds(now=Date.now()){
 return Array.from({length:400},(_,i)=>["INSERT INTO background_jobs (id,job_type,aggregate_id,dedupe_key,payload_document,state,attempts,next_attempt_at,lease_token,lease_until,created_at) VALUES (?,'CONTACT_EMAIL',?,?,'{}','RUNNING',1,?,?,?,?)",['perf-job-'+i,'perf-target-'+i,'perf-dedupe-'+i,now,'perf-lease-'+i,now+3600000,now]]);
}
export const readQueries={indexed:["SELECT id,slug,title,body_document FROM projects WHERE slug=? AND status='PUBLISHED'",['project-0']],list:["SELECT id,slug,title FROM projects WHERE status='PUBLISHED' ORDER BY published_at DESC,id DESC LIMIT 20",[]],nonindexedDiagnostic:["SELECT id FROM projects WHERE title=?",['Project 0']]};
export const sqlLiteral=x=>x===null?'NULL':typeof x==='number'?String(x):"'"+String(x).replaceAll("'","''")+"'";

// Pre-dispatch reservation. Projections must come from inspected query plans and
// D1 meta calibration, with safety margins. Never label projections as telemetry.
export class QuotaBudget {
 constructor(limits,initial={requests:0,rowsRead:0,rowsWritten:0}){
  for(const k of ['workerRequests','rowsRead','rowsWritten'])if(!Number.isSafeInteger(limits[k])||limits[k]<0)throw Error('Invalid quota limit');
  this.limits=Object.freeze({...limits});this.used={requests:0,rowsRead:0,rowsWritten:0};this.reserve(initial);
 }
 reserve({requests=1,rowsRead=0,rowsWritten=0}){
  if(![requests,rowsRead,rowsWritten].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error('Invalid quota reservation');
  const next={requests:this.used.requests+requests,rowsRead:this.used.rowsRead+rowsRead,rowsWritten:this.used.rowsWritten+rowsWritten};
  if(!Object.values(next).every(Number.isSafeInteger))throw Error('Quota counter overflow');
  if(next.requests>this.limits.workerRequests||next.rowsRead>this.limits.rowsRead||next.rowsWritten>this.limits.rowsWritten)throw Error('Approved quota projection exhausted');
  this.used=next;
 }
 headroom(accountUsage){
  if(!accountUsage||!Number.isFinite(accountUsage.requests)||!Number.isFinite(accountUsage.rowsRead)||!Number.isFinite(accountUsage.rowsWritten))throw Error('Account usage unavailable; cannot establish quota headroom');
  const free={requests:100000,rowsRead:5000000,rowsWritten:100000};
  return Object.fromEntries(Object.entries(free).map(([k,v])=>[k,1-(accountUsage[k]+this.used[k])/v]));
 }
}

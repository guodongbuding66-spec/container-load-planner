import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { cpus, platform, arch } from 'node:os';
import { register } from 'node:module';
const args=process.argv.slice(2), arg=(name,fallback)=>args.find(a=>a.startsWith(name+'='))?.slice(name.length+1)??fallback;
const count=Number(arg('--count','100')),start=Number(arg('--start','0')),seed=Number(arg('--seed','20261201')),out=arg('--out','solver-stress-report.json'),offline=args.includes('--offline-label-guard');
if(!Number.isSafeInteger(count)||count<1||count>10000||!Number.isSafeInteger(start)||start<0||start+count>1000001||!Number.isSafeInteger(seed))throw Error('Invalid stress arguments');
if(offline)register('./offline-label-dependency-guard.mjs',import.meta.url);
const {stressCase}=await import('../lib/packing/stress-corpus.ts');
const {packLoadingWorkflow}=await import('../lib/packing/pack-loading.ts');
const {verifyPackingOracle}=await import('../lib/packing/benchmark-oracle.ts');
const {auditPackingResult}=await import('../lib/packing/result-audit.ts');
const {ENGINE_VERSION}=await import('../lib/packing/engine.ts');
const seen=new Set(),rows=[];
for(let i=start;i<start+count;i++){
 const c=stressCase(i,seed),hash=createHash('sha256').update(JSON.stringify(c.request)).digest('hex');
 if(seen.has(hash)){rows.push({id:c.id,index:i,hash,family:c.family,status:'duplicate'});continue;}seen.add(hash);
 try{
  const t=performance.now(),res=packLoadingWorkflow(c.request),ms=performance.now()-t;
  const oracle=verifyPackingOracle(res,c.request),audit=auditPackingResult(res,c.request.products);
  const exactPass=c.exactCount===undefined?null:res.metrics.loadedCount===c.exactCount;
  const ok=oracle.passed&&res.validation.valid&&!audit.hasErrors&&audit.completeCoordinates&&exactPass!==false;
  rows.push({id:c.id,index:i,hash,family:c.family,status:ok?'pass':'fail',ms,loaded:res.metrics.loadedCount,requested:res.metrics.requestedCount,exactCount:c.exactCount,exactPass,utilization:res.metrics.volumeUtilization,oracle,engineValid:res.validation.valid,engineErrors:res.validation.errors,auditFailures:audit.checks.filter(x=>x.state==='fail'),auditUnverified:audit.checks.filter(x=>x.state==='unverified').map(x=>x.id)});
 }catch(e){rows.push({id:c.id,index:i,hash,family:c.family,status:'error',error:String(e)});}
 if((i-start+1)%100===0)console.error(`${i-start+1}/${count}`);
}
const times=rows.filter(r=>Number.isFinite(r.ms)).map(r=>r.ms).sort((a,b)=>a-b),pct=p=>times.length?times[Math.ceil(times.length*p)-1]:null;
const report={schema:'cargofit-stress-v1',engineVersion:ENGINE_VERSION,seed,start,count,offlineLabelGuard:offline,environment:{node:process.version,platform:platform(),arch:arch(),cpu:cpus()[0]?.model},coverage:'Synthetic direct rectangular cartons; no pallet, irregular, external commercial, real factory or label claims',unique:seen.size,passed:rows.filter(r=>r.status==='pass').length,failed:rows.filter(r=>r.status==='fail').length,errors:rows.filter(r=>r.status==='error').length,duplicates:rows.filter(r=>r.status==='duplicate').length,exactCases:rows.filter(r=>r.exactPass!==null&&r.exactPass!==undefined).length,exactPassed:rows.filter(r=>r.exactPass===true).length,p50Ms:pct(.5),p95Ms:pct(.95),p99Ms:pct(.99),rows};
writeFileSync(out,JSON.stringify(report,null,2));console.log(JSON.stringify({...report,rows:undefined},null,2));if(report.failed||report.errors||report.duplicates)process.exitCode=1;

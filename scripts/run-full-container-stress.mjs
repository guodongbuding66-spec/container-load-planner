import {register} from 'node:module';
import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {cpus} from 'node:os';
const args=process.argv.slice(2),offline=args.includes('--offline-label-guard');
if(offline)register('./offline-label-dependency-guard.mjs',import.meta.url);
const {TRANSPORT_PRESETS}=await import('../lib/packing/transport-library.ts');
const {packLoadingWorkflow}=await import('../lib/packing/pack-loading.ts');
const {verifyPackingOracle}=await import('../lib/packing/benchmark-oracle.ts');
const {auditPackingResult}=await import('../lib/packing/result-audit.ts');
const {ENGINE_VERSION}=await import('../lib/packing/engine.ts');
const out=args.find(a=>a.startsWith('--out='))?.slice(6)??'full-container-stress.json';
const rows=[],seen=new Set();
function sku(id,l,w,h,weight,quantity,extra={}) {return {id,sku:id,name:id,length:l,width:w,height:h,weight,quantity,priority:50,rotationPolicy:'upright',stackable:true,maxStackLayers:0,color:'#337788',...extra};}
for(const type of ['20gp','40gp','40hq','45hq']){
 const container=structuredClone(TRANSPORT_PRESETS.find(p=>p.id===type));
 for(const family of ['volume-grid','dense-grid','payload-grid','mixed-sku','long-kit','practical-mixed']){
  const req={container,products:[],mode:'mixed',workflow:'direct',strategy:family==='practical-mixed'?'practical':'maximum',clearance:0};let exactCount=null;
  if(family.endsWith('grid')){const side=family==='dense-grid'?250:family==='volume-grid'?400:500,weight=family==='payload-grid'?350:4;const capacity=Math.floor(container.length/side)*Math.floor(container.width/side)*Math.floor(container.height/side);exactCount=Math.min(capacity,Math.floor(container.maxWeight/weight));req.products=[sku('GRID',side,side,side,weight,capacity+25,{rotationPolicy:'fixed'})];}
  else if(family==='long-kit'){const q=type==='20gp'?24:48;req.products=[sku('A',2100,550,190,40,q,{setCode:'KIT',unitsPerSet:1}),sku('B',1150,450,150,17,q*2,{setCode:'KIT',unitsPerSet:2}),sku('C',520,430,330,11,q,{setCode:'KIT',unitsPerSet:1})];}
  else {const multiplier=type==='20gp'?1:2;req.products=Array.from({length:6},(_,i)=>sku('SKU'+i,650+i*130,430+i*35,280+i*31,12+i*4,(19+i*4)*multiplier,{rotationPolicy:i%2?'upright':'any'}));}
  const id=type+'-'+family,hash=createHash('sha256').update(JSON.stringify(req)).digest('hex');if(seen.has(hash))throw Error('Duplicate input');seen.add(hash);
  const t=performance.now();try{const res=packLoadingWorkflow(req),solveMs=performance.now()-t;const o=verifyPackingOracle(res,req),audit=auditPackingResult(res,req.products);const exactPass=exactCount===null?null:res.metrics.loadedCount===exactCount;const ok=res.validation.valid&&o.passed&&!audit.hasErrors&&audit.completeCoordinates&&exactPass!==false&&res.metrics.loadedCount>0;rows.push({id,family,input:req,hash,status:ok?'pass':'fail',solveMs,loaded:res.metrics.loadedCount,requested:res.metrics.requestedCount,volumePct:res.metrics.volumeUtilization*100,weightPct:res.metrics.weightUtilization*100,exactCount,exactPass,oracle:o,engineErrors:res.validation.errors,auditFailures:audit.checks.filter(x=>x.state==='fail'),auditUnverified:audit.checks.filter(x=>x.state==='unverified').map(x=>x.id)});}catch(e){rows.push({id,family,input:req,hash,status:'error',error:String(e)});}
  console.log(id,rows.at(-1).status,rows.at(-1).loaded,Math.round(performance.now()-t));
  writeFileSync(out,JSON.stringify({schema:'cargofit-full-container-v1',engineVersion:ENGINE_VERSION,offlineLabelGuard:offline,environment:{node:process.version,cpu:cpus()[0]?.model},coverage:'Synthetic rectangular carton orders on existing 20GP/40GP/40HQ/45HQ reference presets; not physical field validation. Fixed cubic grid exact upper bound by axis intervals and payload.',count:rows.length,passed:rows.filter(r=>r.status==='pass').length,rows},null,2));
 }
}
if(rows.some(r=>r.status!=='pass'))process.exitCode=1;

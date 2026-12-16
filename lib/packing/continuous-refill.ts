import {auditAccess} from "./access";
import {bearingLimit,bearingLoads} from "./bearing";
import {cartonFootprints} from "./carton-footprints";
import {rebuildPlacementLayers} from "./engine";
import {refillProducts} from "./refill-products";
import {auditPackingResult} from "./result-audit";
import {supportsRowTrial} from "./row-trial";
import {scan} from "./row-shifts";
import {inspectSupportedStrip,type ClearRun} from "./supported-strip";
import type {TransportGap} from "./transport-gaps";
import type {PackingResult,PlacedBox,ProductInput} from "./types";
import {parseWorkspaceBackup,restoreWorkspacePlans,serializeWorkspaceBackup} from "./workspace-file";

export type RefillRequest={backup:string;productId:string;gapId:string;limit:number};
type Site=ClearRun & {runX:number;runY:number};
const eps=1e-5;
const overlap=(x:number,dx:number,y:number,dy:number)=>Math.max(0,Math.min(x+dx,y+dy)-Math.max(x,y));
function contact(s:Site,g?:TransportGap){
  return !g?1:overlap(s.x,s.dx,g.x,g.dx)*overlap(s.y,s.dy,g.y,g.dy)*overlap(s.z,s.dz,g.z,g.dz);
}

// A gap is a search hint, not the boundary of a slot. Intersect the chosen
// patch but test the entire carton against all cells, occupancy and supports.
function sitesFor(plan:PackingResult,products:ProductInput[],p:ProductInput,g?:TransportGap){
  const candidates=new Map<string,Site>();
  let clipped=false;
  const report=inspectSupportedStrip(plan,products,{...p,minimumSupportRatio:1},r=>{
    if(g&&!overlap(r.z,r.dz,g.z,g.dz))return;
    const anchors=(a:number,end:number,near?:number)=>new Set([a,end,...(near===undefined?[]:[Math.max(a,Math.min(end,near))])]);
    for(const x of anchors(r.x,r.x+r.span-r.dx,g?.x))for(const y of anchors(r.y,r.y+r.band-r.dy,g?.y)){
      const site={...r,x,y,runX:r.x,runY:r.y};
      if(!contact(site,g))continue;
      if(candidates.size>=3000){clipped=true;return;}
      candidates.set([x,y,r.z,r.orientation].join("/"),site);
    }
  });
  const sites=[...candidates.values()].sort((a,b)=>contact(b,g)-contact(a,g)||a.z-b.z||a.x-b.x||a.y-b.y);
  return {report,sites,clipped};
}

function measures(p:PackingResult,products:ProductInput[]){
  const loads=bearingLoads(p.placements,products);
  const limits=new Map(products.map(item=>[item.id,item]));
  const review=scan(p,p.placements);
  const missing=p.placements.filter(b=>(loads.get(b.id)??0)>eps&&bearingLimit(b,limits.get(b.productId))===undefined);
  return {review,loads,missing,summary:{count:p.metrics.loadedCount,weight:p.metrics.grossWeight,
    peak:Math.max(0,...loads.values()),unknown:missing.length,bridges:cartonFootprints(p.placements).bridges.length,
    z:p.metrics.centerOfGravity.z,affected:review.affectedCartons,internal:review.largestInternalMm,
    side:review.largestSideMm,reviewSide:review.reviewSideAreaMm2/100,wideSide:review.wideSideAreaMm2/100,
    end:review.largestEndMm,area:review.longEndAreaMm2/100,longest:review.longestEndAreaMm2/100}};
}

export function continuousRefill({backup,productId,gapId,limit}:RefillRequest){
  const input=parseWorkspaceBackup(backup);
  const plan=restoreWorkspacePlans(backup,input);
  if(!plan||!supportsRowTrial(plan)||!Number.isInteger(limit)||limit<1||limit>8||
    auditPackingResult(plan,input.products).hasErrors)throw Error("Invalid source");
  const p=refillProducts(plan,input.products).find(t=>t.id===productId);
  if(!p)throw Error("Unsupported line");
  const original=measures(plan,input.products);
  const g=original.review.examples.find(e=>e.id===gapId);
  if(!original.review.complete||(gapId&&!g))throw Error("Stale gap");
  const prior=plan.placements.filter(b=>b.productId===p.id);
  const shortage=plan.summaries.find(row=>row.productId===p.id)?.unloaded??0;
  const max=Math.min(limit,shortage||limit,650-plan.placements.length);
  const remaining=plan.metrics.requestedCount-plan.metrics.loadedCount;
  if(remaining&&!shortage)throw Error("Missing order first");
  const sourcePath=auditAccess(plan);
  const failures={access:0,validation:0,gap:0,target:0};
  const added:{id:string;site:Site}[]=[];
  let current=plan,copy="",attempts=0,clipped=false,unavailable=false;
  let first:ReturnType<typeof inspectSupportedStrip>;
  let candidates=0;
  for(let round=0;round<max;round++){
    const found=sitesFor(current,input.products,p,g);
    if(!round){first=found.report;candidates=found.sites.length;}
    if(!found.report){unavailable=true;break;}
    clipped||=found.clipped;
    if(!sourcePath.valid||!found.sites.length)break;
    const products=input.products.map(t=>t.id===p.id&&!shortage?{...t,quantity:t.quantity+round+1}:t);
    const nextInput={...input,products,strategy:plan.strategy};
    const seq=prior.length+round+1;
    let id="refill-"+seq;
    while(current.placements.some(b=>b.id===id))id+="-";
    const code=p.setCode?.trim();
    const sets=code?new Set(current.placements.filter(b=>b.setCode===code).map(b=>b.setNumber)):undefined;
    let setNumber=1;
    while(sets?.has(setNumber))setNumber++;
    let accepted=false;
    for(const site of found.sites){
      if(attempts>=48){clipped=true;break;}
      attempts++;
      const {x,y,z,dx,dy,dz,orientation}=site;
      const extra:PlacedBox={id,productId,sku:p.sku,name:p.name,color:p.color,weight:p.weight,
        x,y,z,dx,dy,dz,orientation,layer:1,...(code?{setCode:code,setNumber,setItemNumber:1}:{})};
      try{
        const rows=rebuildPlacementLayers([...current.placements,extra],[],products,plan.loadingRules,plan.container,plan.clearance);
        const raw=serializeWorkspaceBackup(nextInput,plan.engineVersion,{...plan,placements:rows},{});
        const checked=restoreWorkspacePlans(raw,parseWorkspaceBackup(raw));
        if(!checked||!checked.validation.valid||checked.metrics.loadedCount!==rows.length||
          checked.metrics.requestedCount!==plan.metrics.requestedCount+(shortage?0:round+1)||
          auditPackingResult(checked,products).hasErrors){failures.validation++;continue;}
        const index=new Map(checked.placements.map(b=>[b.id,b]));
        if(index.size!==rows.length||rows.some(b=>{
          const other=index.get(b.id);
          return !other||other.productId!==b.productId||other.x!==b.x||other.y!==b.y||other.z!==b.z||
            other.orientation!==b.orientation||other.setNumber!==b.setNumber||other.setItemNumber!==b.setItemNumber||
            other.setCode!==b.setCode||!!other.locked!==!!b.locked||other.weight!==b.weight||
            JSON.stringify(other.orientationSigns)!==JSON.stringify(b.orientationSigns);
        })){failures.validation++;continue;}
        const metrics=checked.metrics;
        if(metrics.weightUtilization*100>input.targetWeightPercent+eps||metrics.volumeUtilization*100>input.targetVolumePercent+eps||
          (plan.metrics.centerOfGravity.balanced&&!metrics.centerOfGravity.balanced)){failures.target++;continue;}
        if(!auditAccess(checked).valid){failures.access++;continue;}
        const a=original.review,b=scan(checked,checked.placements);
        if(!b.complete||b.largestInternalMm>a.largestInternalMm||b.maxCumulativeMm>a.maxCumulativeMm||
          b.internalExposedAreaMm2>a.internalExposedAreaMm2||b.largestClearTravelMm>a.largestClearTravelMm||
          b.largestSideMm>a.largestSideMm||b.largestEndMm>a.largestEndMm||
          b.floorSideMm>a.floorSideMm||b.floorEndMm>a.floorEndMm){failures.gap++;continue;}
        // Store the actual loading sequence. Layer rebuilding can sort by
        // height, which would otherwise disagree with the displayed numbers.
        copy=serializeWorkspaceBackup(nextInput,checked.engineVersion,checked,{});
        current=checked;added.push({id,site});accepted=true;break;
      }catch{failures.validation++;}
    }
    if(!accepted)break;
  }
  if(copy){
    const saved=restoreWorkspacePlans(copy,parseWorkspaceBackup(copy));
    if(!saved||!saved.validation.valid||saved.placements.length!==current.placements.length||
      saved.placements.some((b,i)=>b.id!==current.placements[i].id))throw Error("Draft order mismatch");
    current=saved;
  }
  const after=measures(current,input.products);
  const {contacts}=cartonFootprints(current.placements);
  const unverified=after.missing.filter(b=>(after.loads.get(b.id)??0)>(original.loads.get(b.id)??0)+eps)
    .map(b=>current.placements.indexOf(b)+1);
  const increases=input.products.flatMap(item=>{
    const peak=(rows:PlacedBox[],loads:Map<string,number>)=>Math.max(0,...rows.filter(b=>b.productId===item.id).map(b=>loads.get(b.id)??0));
    const was=peak(plan.placements,original.loads),now=peak(current.placements,after.loads);
    return now>was+eps?[{sku:item.sku,was,now}]:[];
  });
  const moves=added.map(({id,site})=>{
    const i=current.placements.findIndex(b=>b.id===id);
    return {site,number:i+1,supports:contacts[i].map(t=>t.index+1)};
  });
  return {copy,first,increases,sku:p.sku,shortage,remaining,attempts,failures,clipped,unavailable,candidates,
    pathBlocked:!sourcePath.valid,unassigned:!sourcePath.complete,unverified,moves,
    before:original.summary,after:after.summary,limited:max<limit&&!shortage};
}
export type RefillResult=ReturnType<typeof continuousRefill>;

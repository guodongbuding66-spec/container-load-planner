import { doorLeft } from "./uld-profile";
import {cartonFootprints} from "./carton-footprints";
import {adjacentPairs,relocate,type Transfer} from "./layer-pairs";
import {usableCargoLength} from "./site-exclusions";
import {auditAccess} from "./access";
import {bearingLimit,bearingLoads,contactArea} from "./bearing";
import {revisePackingResult} from "./engine";
import {auditPackingResult} from "./result-audit";
import {supportsRowTrial} from "./row-trial";
import {scan} from "./row-shifts";
import type {PackingResult,PlacedBox,ProductInput} from "./types";
import {parseWorkspaceBackup,restoreWorkspacePlans,serializeWorkspaceBackup} from "./workspace-file";

const top=(b:PlacedBox)=>b.z+b.dz;
const same=(b:PlacedBox,a:PlacedBox)=>a.productId===b.productId&&a.orientation===b.orientation&&
  a.dx===b.dx&&a.dy===b.dy&&a.dz===b.dz&&JSON.stringify(a.orientationSigns)===JSON.stringify(b.orientationSigns);
const through=(p:PackingResult)=>auditAccess(p).issues.every(i=>i.reason==="unassigned");
const position=(b:PlacedBox)=>[b.x,b.y,b.z];
const eps=1e-5;
function margin(p:PackingResult){
  const end=p.container.width-2*p.clearance;
  const left=doorLeft(p.container),right=p.container.width-p.container.doorWidth-left;
  return Math.min(...p.placements.map(b=>Math.min(b.y-left,end-right-b.y-b.dy)));
}
const geometry=(boxes:PlacedBox[])=>boxes.map(b=>[b.x,b.y,b.z,b.dx,b.dy,b.dz] as const);

function pressures(boxes:PlacedBox[],products:ProductInput[]){
  const rules=new Map(products.map(p=>[p.id,p]));
  const loads=bearingLoads(boxes,products);
  const peaks=new Map<string,number>();
  let peak=0,unknown=0;
  for(const b of boxes){
    const load=loads.get(b.id)??0;
    if(!load)continue;
    peak=Math.max(peak,load);
    peaks.set(b.productId,Math.max(peaks.get(b.productId)??0,load));
    if(bearingLimit(b,rules.get(b.productId))===undefined)unknown++;
  }
  return {peaks,loads,peak,unknown};
}
function on(box:PlacedBox,base:PlacedBox):Transfer{
  return {box,to:{x:base.x,y:base.y,z:top(base)}};
}
type Gap=ReturnType<typeof scan>;
function better(a:Gap,b:Gap){
  return a.complete&&b.complete&&a.closedWalls&&b.closedWalls&&b.largestInternalMm<=a.largestInternalMm&&b.maxCumulativeMm<=a.maxCumulativeMm&&
    b.internalExposedAreaMm2<=a.internalExposedAreaMm2&&b.largestClearTravelMm<=a.largestClearTravelMm&&
    b.floorEndMm<=a.floorEndMm&&b.floorSideMm<=a.floorSideMm&&b.largestSideMm<=a.largestSideMm&&
    b.largestEndMm<=a.largestEndMm&&b.longestEndAreaMm2<=a.longestEndAreaMm2&&b.longEndAreaMm2<=a.longEndAreaMm2&&
    (b.largestSideMm<a.largestSideMm||b.largestEndMm<a.largestEndMm||b.longEndAreaMm2<a.longEndAreaMm2||
      b.largestInternalMm<a.largestInternalMm||b.longestEndAreaMm2<a.longestEndAreaMm2);
}

// Only lift a free cap or the top two cartons of a single uninterrupted column.
// Destinations are distinct, fully exposed, matching top faces. No bridging.
export function topTrial(backup:string,strict=false,layers=false){
  const input=parseWorkspaceBackup(backup);
  const plan=restoreWorkspacePlans(backup,input);
  if(!plan||!supportsRowTrial(plan)||!through(plan)||input.products.some(p=>p.nestingDeltaHeightMm||p.palletBaseHeight))
    throw Error("Unsupported trial");
  const boxes=plan.placements;
  if(strict&&layers)throw Error("Conflicting modes");
  const bridges=cartonFootprints(boxes).bridges.length;
  const before=scan(plan,boxes);
  if(!before.complete)throw Error("Incomplete scan");
  const old=pressures(boxes,input.products);
  const ceiling=Math.max(...boxes.map(top)),door=margin(plan);
  const exposed=(b:PlacedBox,except?:PlacedBox)=>!boxes.some(a=>a!==except&&a.z>=top(b)-eps&&contactArea(a,b)>0);
  const free=boxes.filter(b=>!b.locked&&exposed(b));
  const donors=free.filter(b=>b.z>0).sort((a,b)=>b.x-a.x||top(b)-top(a));
  const proposals:{steps:Transfer[];after:Gap}[][]=[[],[],[]];
  const counts=[0,0,0],budgets=[96,96,160];
  const pairs:{box:PlacedBox;base:PlacedBox}[]=[];
  let restricted=0;
  const weight=plan.metrics.grossWeight;
  if(!weight||boxes.some(b=>b.weight<=0))throw Error("Missing carton weights");
  const center=plan.metrics.centerOfGravity;
  const halfX=usableCargoLength(plan.container,plan.clearance)/2,halfY=plan.container.width/2-plan.clearance;
  function consider(steps:Transfer[],i=steps.length-1){
    if(counts[i]>=budgets[i])return;
    // Pre-filter obvious losses before a full face scan.
    let x=center.x,y=center.y;
    for(const {to:base,box} of steps){
      x+=(base.x-box.x)*box.weight/weight;
      y+=(base.y-box.y)*box.weight/weight;
    }
    if(Math.abs(x-halfX)>Math.abs(center.x-halfX)+eps||Math.abs(y-halfY)>Math.abs(center.y-halfY)+eps)return;
    counts[i]++;
    const after=scan(plan!,relocate(boxes,steps));
    if(!better(before,after))return;
    if(strict&&(after.wholeEndMm>before.wholeEndMm+eps||after.wholeSideMm>before.wholeSideMm+eps||
      after.broadEndMm>before.broadEndMm+eps||after.broadSideMm>before.broadSideMm+eps||
      after.reviewSideAreaMm2>before.reviewSideAreaMm2+eps||
      after.wideSideAreaMm2>before.wideSideAreaMm2+eps||after.affectedCartons>before.affectedCartons||
      steps.reduce((sum,{box,to})=>sum+(to.z-box.z)*box.weight,0)>eps)){
      restricted++;
      return;
    }
    proposals[i].push({steps,after});
  }
  for(const box of donors){
    if(counts[0]>=budgets[0]&&counts[1]>=budgets[1]&&pairs.length>=256)break;
    const bases=free.filter(a=>a!==box&&same(box,a)&&top(a)+box.dz<=ceiling)
      .sort((a,b)=>Math.abs(a.x-box.x)-Math.abs(b.x-box.x)).slice(0,16);
    for(const base of bases){
      if(pairs.length<256)pairs.push({box,base});
      consider([on(box,base)]);
    }
    const lower=boxes.find(a=>a.z>0&&!a.locked&&top(a)===box.z&&same(a,box)&&a.x===box.x&&a.y===box.y);
    if(!lower||!exposed(lower,box))continue;
    for(const [i,base] of bases.entries())for(const next of bases.slice(i+1))
      consider([on(box,base),on(lower,next)]);
  }
  // Try top cartons from two different columns together. Either move alone
  // may fail the balance test. Prioritize the sources at the largest gaps.
  const focus=new Set(before.examples.slice(0,4).map(e=>e.cartonId));
  pairs.sort((a,b)=>Number(focus.has(b.box.id))-Number(focus.has(a.box.id))||
    Number(b.base.x<b.box.x)-Number(a.base.x<a.box.x)||a.base.x-b.base.x||
    (top(a.base)-a.box.z)-(top(b.base)-b.box.z));
  outer:for(const [i,a] of pairs.entries()){
    for(let j=i+1;j<pairs.length;j++){
      if(counts[2]>=budgets[2])break outer;
      const b=pairs[j];
      if(a.box===b.box||a.base===b.base||a.box===b.base||a.base===b.box)continue;
      consider([on(a.box,a.base),on(b.box,b.base)],2);
    }
  }
  let layerAttempts=0;
  // Keep a two-carton end-focused comparison separate from the expanded
  // moves. It goes through the same round-trip, access and bearing checks.
  if(layers)proposals.push(proposals.flat().filter(({steps,after})=>steps.length===2&&
    after.wholeEndMm<before.wholeEndMm-eps&&after.broadEndMm<=before.broadEndMm+eps&&
    after.wholeSideMm<=before.wholeSideMm+eps&&after.broadSideMm<=before.broadSideMm+eps));
  const options=proposals.flatMap((group,kind)=>{
    const endComparison=kind===3;
    group.sort((a,b)=>(endComparison?a.after.wholeEndMm-b.after.wholeEndMm:0)||a.after.largestInternalMm-b.after.largestInternalMm||a.after.largestEndMm-b.after.largestEndMm||
      a.after.largestSideMm-b.after.largestSideMm||a.after.longEndAreaMm2-b.after.longEndAreaMm2||
      a.after.longestEndAreaMm2-b.after.longestEndAreaMm2||a.after.affectedCartons-b.after.affectedCartons);
    const seeds=group.slice(0,12);
    const expanded:typeof group=[];
    if(layers&&!endComparison){
      const seen=new Set<string>();
      for(const seed of seeds){
        const rows=relocate(boxes,seed.steps);
        const gap=seed.after.examples.find(e=>e.kind==="side-wall"&&e.distanceMm===seed.after.largestSideMm);
        if(!gap)continue;
        const used=new Set(seed.steps.map(s=>s.box.id));
        for(const pair of adjacentPairs(rows,gap.cartonId,used,ceiling,2*halfY)){
          const steps=[...seed.steps,...pair];
          const next=relocate(boxes,steps);
          const key=JSON.stringify(next.map(position));
          if(seen.has(key))continue;
          seen.add(key);
          layerAttempts++;
          const after=scan(plan,next);
          if(!better(seed.after,after)||!better(before,after))continue;
          expanded.push({steps,after});
        }
      }
      expanded.sort((a,b)=>a.after.largestSideMm-b.after.largestSideMm||
        a.after.longEndAreaMm2-b.after.longEndAreaMm2||a.after.affectedCartons-b.after.affectedCartons);
    }
    for(const {steps} of (layers&&!endComparison?expanded.slice(0,12):seeds)){
      const trial=relocate(boxes,steps);
      let draft:PackingResult;
      try{draft=revisePackingResult(plan,trial,input.products);}catch{continue;}
      if(!draft.validation.valid||!through(draft)||margin(draft)<door-eps)continue;
      let copy=serializeWorkspaceBackup({...input,strategy:plan.strategy},plan.engineVersion,draft,{});
      let checked;
      try{checked=restoreWorkspacePlans(copy,parseWorkspaceBackup(copy));}catch{continue;}
      if(!checked||!checked.validation.valid||!through(checked)||auditPackingResult(checked,input.products).hasErrors)continue;
      // Persist the actual loading order used for the displayed carton IDs.
      copy=serializeWorkspaceBackup({...input,strategy:plan.strategy},checked.engineVersion,checked,{});
      const saved=restoreWorkspacePlans(copy,parseWorkspaceBackup(copy));
      const order=checked.placements.map(t=>t.id);
      if(!saved||!saved.validation.valid||saved.placements.length!==order.length||
        saved.placements.some((t,i)=>t.id!==order[i])||!through(saved))continue;
      checked=saved;
      const next=checked.placements,byId=new Map(next.map((b,i)=>[b.id,{b,num:i+1}]));
      if(byId.size!==trial.length||trial.some(b=>{
        const r=byId.get(b.id)?.b;
        return !r||!same(b,r)||b.weight!==r.weight||r.x!==b.x||r.y!==b.y||r.z!==b.z||
          b.setNumber!==r.setNumber||b.setItemNumber!==r.setItemNumber||b.setCode!==r.setCode||!!b.locked!==!!r.locked;
      }))continue;
      const after=scan(checked,next),c=checked.metrics.centerOfGravity;
      if(!better(before,after)||Math.abs(c.x-halfX)>Math.abs(center.x-halfX)+eps||
        Math.abs(c.y-halfY)>Math.abs(center.y-halfY)+eps||(center.balanced&&!c.balanced))continue;
      const updated=pressures(next,input.products);
      const links=cartonFootprints(next);
      if(updated.peak>old.peak+eps||updated.unknown>old.unknown+(layers?1:0)||
        links.bridges.length>bridges+(layers?1:0))continue;
      if(steps.some(({box})=>Math.abs(100-links.contacts[byId.get(box.id)!.num-1]
        .reduce((s,v)=>s+v.percent,0))>eps))continue;
      const increases=input.products.flatMap(p=>{
        const was=old.peaks.get(p.id)??0,now=updated.peaks.get(p.id)??0;
        return now>was+eps?[{sku:p.sku,was,now}]:[];
      });
      const changes=next.flatMap((b,i)=>{
        const was=old.loads.get(b.id)??0,now=updated.loads.get(b.id)??0;
        if(now<=was+eps)return [];
        const limit=bearingLimit(b,input.products.find(p=>p.id===b.productId));
        return [{sku:b.sku,number:i+1,was,now,limit}];
      });
      const unverified=changes.filter(b=>b.limit===undefined).length;
      if(strict&&(increases.length||unverified||c.z>center.z+eps||after.affectedCartons>before.affectedCartons)){
        restricted++;
        continue;
      }
      const moves=steps.map(({box})=>{
        const r=byId.get(box.id)!;
        return {sku:box.sku,set:box.setNumber,number:boxes.indexOf(box)+1,newNumber:r.num,
          from:position(box),to:position(r.b),bases:links.contacts[r.num-1].map(t=>({number:t.index+1,percent:t.percent})),
          base:links.contacts[r.num-1][0].index+1};
      });
      return [{moves,after,copy,endComparison,bridges:links.bridges.length,unassigned:!auditAccess(checked).complete,joint:kind===2,geometry:geometry(next),increases,changes,unverified,unknown:updated.unknown,z:c.z,peak:updated.peak,margin:margin(checked)}];
    }
    return [];
  });
  const last=options.at(-1);
  if(last?.endComparison&&options.some(o=>!o.endComparison&&o.after.wholeEndMm<=last.after.wholeEndMm+eps))options.pop();
  // Compare geometry first. For equivalent gains prefer fewer unrated
  // increases, a lower centre of gravity and fewer exposed cartons.
  if(layers)options.sort((a,b)=>Number(a.endComparison)-Number(b.endComparison)||a.after.largestInternalMm-b.after.largestInternalMm||
    a.after.largestEndMm-b.after.largestEndMm||a.after.largestSideMm-b.after.largestSideMm||
    a.after.longEndAreaMm2-b.after.longEndAreaMm2||a.unverified-b.unverified||
    a.after.wholeEndMm-b.after.wholeEndMm||a.after.wholeSideMm-b.after.wholeSideMm||
    a.after.wideSideAreaMm2-b.after.wideSideAreaMm2||a.after.reviewSideAreaMm2-b.after.reviewSideAreaMm2||
    a.bridges-b.bridges||a.z-b.z||a.after.affectedCartons-b.after.affectedCartons);
  return {before,options,strict,restricted,layers,layerAttempts,bridges,geometry:geometry(boxes),length:plan.container.length,
    width:plan.container.width,clearance:plan.clearance,usableLength:2*halfX,
    minEdge:Math.min(...boxes.map(b=>Math.min(b.dx,b.dy,b.dz))),
    jointAttempts:counts[2],attempts:layerAttempts+counts[0]+counts[1]+counts[2],z:center.z,peak:old.peak,unknown:old.unknown,margin:door};
}
export type TopTrial=ReturnType<typeof topTrial>;

import { doorLeft } from "./uld-profile";
import type {PackingResult,PlacedBox} from "./types";
import {scanTransportGaps,type TransportGapReport} from "./transport-gaps";
type Geometry=Pick<PackingResult,"placements"|"container"|"clearance">;
// Cut only at planes that no carton crosses. A rigid transverse translation
// preserves every vertical contact, including supports that span multiple bases.
function bands(boxes:PlacedBox[]){
  const rows:{start:number;end:number;lo:number;hi:number;mass:number;locked:boolean}[]=[];
  for(const b of [...boxes].sort((a,b)=>a.x-b.x)){
    let r=rows.at(-1);
    if(!r||r.end<=b.x){
      r={start:b.x,end:b.x+b.dx,lo:b.y,hi:b.y+b.dy,mass:0,locked:false};
      rows.push(r);
    }
    r.end=Math.max(r.end,b.x+b.dx);
    r.lo=Math.min(r.lo,b.y);
    r.hi=Math.max(r.hi,b.y+b.dy);
    r.mass+=b.weight;
    r.locked ||= !!b.locked;
  }
  return rows;
}

const measures=["largestInternalMm","maxCumulativeMm","largestClearTravelMm","internalExposedAreaMm2",
  "floorSideMm","floorEndMm","wholeSideMm","wholeEndMm","broadSideMm","broadEndMm","openPatchSideMm","openPatchEndMm","largestSideMm","largestEndMm","longestEndAreaMm2","longEndAreaMm2","affectedCartons"] as const;
export function improvesGapReport(a:TransportGapReport,b:TransportGapReport){
  return a.complete&&b.complete&&a.closedWalls&&b.closedWalls&&measures.every(k=>b[k]<=a[k]+1e-5)&&
    measures.slice(0,-1).some(k=>b[k]<a[k]-1e-5);
}

type Shift={start:number;end:number;dy:number};
export function shift(boxes:PlacedBox[],s:Shift){
  return boxes.map(b=>b.x>=s.start&&b.x+b.dx<=s.end?{...b,y:b.y+s.dy}:b);
}
export const scan=(p:Geometry,boxes:PlacedBox[])=>scanTransportGaps(boxes,p.container,p.clearance);

export function compareRows(plan:Geometry,budget=48,fresh=false){
  const boxes=plan.placements,rows=bands(boxes),before=scan(plan,boxes);

  const width=plan.container.width-2*plan.clearance;
  const inset=doorLeft(plan.container), right=plan.container.width-plan.container.doorWidth-inset;
  const doorMargin=(items:PlacedBox[])=>Math.min(...items.map(b=>Math.min(b.y-inset,width-b.y-b.dy-right)));
  const moment=boxes.reduce((sum,b)=>sum+b.weight*(b.y+b.dy/2-width/2),0);
  const mass=boxes.reduce((sum,b)=>sum+b.weight,0);
  const offset=(m:number)=>mass?Math.abs(m/mass):0;
  const candidates:{s:Shift;g:TransportGapReport;balance:number}[]=[];
  let attempts=0;
  // Bound work even on highly fragmented plans. Evaluate adjacent
  // rows as one before trying a single row in isolation.
  search:for(const span of [2,1,3,4])for(let i=0;i+span<=rows.length;i++){
    const group=rows.slice(i,i+span);
    if(group.some(r=>r.locked))continue;
    const start=group[0].start,end=group.at(-1)!.end;
    const lo=Math.min(...group.map(r=>r.lo)),hi=Math.max(...group.map(r=>r.hi));
    const m=group.reduce((sum,r)=>sum+r.mass,0);
    const min=Math.ceil(inset-lo),max=Math.floor(width-right-hi);
    const steps=new Set([m?Math.round(-moment/m):0,min,max,Math.round((width-lo-hi)/2)]);
    for(const r of [rows[i-1],rows[i+span]])if(r)for(const v of [r.lo-lo,r.hi-hi])steps.add(Math.round(v));
    for(const dy of steps){
      const balance=offset(moment+dy*m);
      if(!dy||dy<min||dy>max||balance>offset(moment)+1e-5)continue;
      if(!before.complete||(fresh&&!before.largestInternalMm&&before.largestEndMm<=3000)||attempts>=budget)break search;
      attempts++;
      const s={start,end,dy},g=scan(plan,shift(boxes,s));
      if(improvesGapReport(before,g))candidates.push({s,g,balance});
    }
  }
  candidates.sort((a,b)=>a.g.largestInternalMm-b.g.largestInternalMm||a.g.largestEndMm-b.g.largestEndMm||
    a.g.longestEndAreaMm2-b.g.longestEndAreaMm2||a.g.longEndAreaMm2-b.g.longEndAreaMm2||
    a.g.largestSideMm-b.g.largestSideMm||a.balance-b.balance);
  return {attempts,candidates,boxes,before,original:offset(moment),doorMargin};
}

// Fresh practical plans may close a large internal or end gap only if the entry
// margin is preserved. Saved plans use an independent draft instead.
export function improveFreshRows(plan:Geometry){
  const {candidates,boxes,before,doorMargin}=compareRows(plan,12,true);
  const margin=doorMargin(boxes);
  for(const {s,g} of candidates){
    const internal=g.largestInternalMm<before.largestInternalMm&&g.internalExposedAreaMm2<before.internalExposedAreaMm2;
    const end=before.largestEndMm>3000&&g.largestEndMm<before.largestEndMm;
    if(!internal&&!end)continue;
    const trial=shift(boxes,s);
    if(doorMargin(trial)>=Math.max(0,margin))return trial;
  }
}

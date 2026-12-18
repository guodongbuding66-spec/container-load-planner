import {scanTransportGaps,TRANSPORT_GAP_REVIEW_MM,type TransportGapReport} from "./transport-gaps";
import type {PackingResult,PlacedBox} from "./types";
const EPS=1e-5;
/** Product review policy for ordinary direct-load cartons, not a transport certificate. */
export function internalVoidRisk(g:TransportGapReport) {
 return Math.max(g.largestInternalMm,g.maxCumulativeMm);
}
/** rank only equal-order candidates; never move the problem to a broad wall/end gap. */
export function preferTighterCargoBlock(before:TransportGapReport,after:TransportGapReport) {
 if(!before.complete||!after.complete||internalVoidRisk(before)<TRANSPORT_GAP_REVIEW_MM-EPS)return false;
 if(!before.closedWalls||!after.closedWalls)return false;
 const protectedMeasures=["largestInternalMm","maxCumulativeMm","largestClearTravelMm","floorSideMm","floorEndMm",
  "broadSideMm","broadEndMm","openPatchSideMm","openPatchEndMm","longEndAreaMm2"] as const;
 return protectedMeasures.every(k=>after[k]<=before[k]+EPS) && internalVoidRisk(after)<internalVoidRisk(before)-EPS;
}
type Geometry=Pick<PackingResult,"placements"|"container"|"clearance">;
/** Only move bands separated by a clear longitudinal plane. No carton or vertical
 * support can bridge that plane, so a rigid translation retains the block. */
export function closeLongitudinalCargoGaps(plan:Geometry):PlacedBox[][] {
 const boxes=plan.placements;
 if(boxes.length<2||boxes.length>650||boxes.some(b=>b.locked||b.supportOnly||b.nestedDepth||b.palletIds?.length))return [];
 const baseline=scanTransportGaps(boxes,plan.container,plan.clearance);
 if(!baseline.complete||!baseline.closedWalls||internalVoidRisk(baseline)<TRANSPORT_GAP_REVIEW_MM-EPS)return [];
 const sorted=[...boxes].sort((a,b)=>a.x-b.x);
 let edge=sorted[0].x+sorted[0].dx;
 const cuts:{at:number;prefixEnd:number;gap:number}[]=[];
 for(let i=1;i<sorted.length;i++){
  const b=sorted[i],gap=b.x-edge;
  if(gap>EPS)cuts.push({at:b.x,prefixEnd:edge,gap});
  edge=Math.max(edge,b.x+b.dx);
 }
 const origin=(plan.container.length-2*plan.clearance)/2;
 const mass=boxes.reduce((n,b)=>n+b.weight,0);
 const center=(items:PlacedBox[])=>mass===0?origin:items.reduce((n,b)=>n+b.weight*(b.x+b.dx/2),0)/mass;
 const beforeBalance=Math.abs(center(boxes)-origin);
 const proposals:{placements:PlacedBox[];risk:number;balance:number}[]=[];
 for(const cut of cuts.sort((a,b)=>b.gap-a.gap).slice(0,3)){
  for(const fraction of [1,.5])for(const side of ["prefix","suffix"] as const){
   const delta=cut.gap*fraction;
   const placements=boxes.map(b=>side==="prefix"&&b.x+b.dx<=cut.prefixEnd?{...b,x:b.x+delta}:side==="suffix"&&b.x>=cut.at?{...b,x:b.x-delta}:b);
   const balance=Math.abs(center(placements)-origin);
   if(balance>beforeBalance+EPS)continue;
   const report=scanTransportGaps(placements,plan.container,plan.clearance);
   if(preferTighterCargoBlock(baseline,report))proposals.push({placements,risk:internalVoidRisk(report),balance});
  }
 }
 proposals.sort((a,b)=>a.risk-b.risk||a.balance-b.balance);
 return proposals.map(p=>p.placements);
}

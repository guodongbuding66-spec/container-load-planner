import {cartonFootprints,footprintLabel} from "./carton-footprints";
import type {BoundsBox} from "./inspection";
import type {PlacedBox} from "./types";
import {BROAD_FACE_RATIO,type TransportGapReport} from "./transport-gaps";

export type ReviewPick={kind:"gap"|"support";id:string;lowerId?:string};
export type ReviewMark=BoundsBox & {id:string;color:string;caption:string;surface?:boolean};
type Carton={box:PlacedBox;number:number};
export type SupportPatch=Carton & {region:ReviewMark;percent:number};
export type Bridge=Carton & {patches:SupportPatch[]};

export function sharedSupports(rows:PlacedBox[]):Bridge[]{
  const {contacts,bridges}=cartonFootprints(rows);
  return bridges.map(i=>{
    const upper=rows[i];
    const patches=contacts[i].map(({index,percent})=>{
      const lower=rows[index],x=Math.max(upper.x,lower.x),y=Math.max(upper.y,lower.y);
      const dx=Math.min(upper.x+upper.dx,lower.x+lower.dx)-x;
      const dy=Math.min(upper.y+upper.dy,lower.y+lower.dy)-y;
      const region={id:"contact-"+i+"-"+index,x,y,z:upper.z,dx,dy,dz:0,surface:true,
        color:"#f28c18",caption:"#"+(index+1)+" · "+footprintLabel(percent)};
      return {box:lower,number:index+1,region,percent};
    });
    return {box:upper,number:i+1,patches};
  });
}

export function resolveReviewFocus(report:TransportGapReport|undefined,bridges:Bridge[],pick?:ReviewPick){
  if(!pick||!report)return;
  if(pick.kind==="gap"){
    const index=report.examples.findIndex(g=>g.id===pick.id);
    const gap=report.examples[index];
    if(!gap)return;
    const max=gap.kind==="between-cargo"?report.largestInternalMm:
      gap.kind==="side-wall"?report.largestSideMm:report.largestEndMm;
    const wholeMaximum=!!(report.complete&&gap.wholeFace&&
      gap.distanceMm===(gap.kind==="side-wall"?report.wholeSideMm:report.wholeEndMm));
    const broadMaximum=report.complete&&(gap.faceFraction??0)>=BROAD_FACE_RATIO&&
      gap.distanceMm===(gap.kind==="side-wall"?report.broadSideMm:report.broadEndMm);
    const maximum=report.complete&&(gap.distanceMm===max||wholeMaximum||broadMaximum);
    const mark:ReviewMark={...gap,color:maximum?"#dc2626":"#db670f",caption:gap.axis.toUpperCase()+" · "+Number(gap.distanceMm.toFixed(2))+" mm"};
    return {kind:"gap" as const,mark,gap,complete:report.complete,maximum,wholeMaximum,broadMaximum,index,ids:report.examples.map(g=>g.id)};
  }
  if(!report.complete||!report.supportReview)return;
  const index=bridges.findIndex(b=>b.box.id===pick.id);
  const bridge=bridges[index];
  if(!bridge)return;
  const patch=pick.lowerId===undefined?bridge.patches[0]:bridge.patches.find(p=>p.box.id===pick.lowerId);
  if(!patch)return;
  return {kind:"support" as const,mark:patch.region,bridge,patch,index,ids:bridges.map(b=>b.box.id)};
}
export type ReviewFocus=NonNullable<ReturnType<typeof resolveReviewFocus>>;

// Keep the source carton and the far end of a gap in the same camera frame.
export function focusBounds(b:BoundsBox,r?:BoundsBox):BoundsBox{
  if(!r)return b;
  const x=Math.min(b.x,r.x),y=Math.min(b.y,r.y),z=Math.min(b.z,r.z);
  return {x,y,z,dx:Math.max(b.x+b.dx,r.x+r.dx)-x,dy:Math.max(b.y+b.dy,r.y+r.dy)-y,dz:Math.max(b.z+b.dz,r.z+r.dz)-z};
}

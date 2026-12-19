import { DEFAULT_PACKAGING, packagingLidThickness, packagingParts, packagingRailCount, type PackagingPart } from "./packaging";
import { palletQuarterTurns,rotateDeckRect } from "./deck-support";
import type { PlacedPallet } from "./types";
export type FrameVector=[number,number,number];
export type FrameAxes={up:FrameVector;face:FrameVector};
export type VisualPackagingPart=PackagingPart&{visualAxes?:FrameAxes; visualSize?:FrameVector; detailKind?:"brace"|"joint"|"fastener"};
/** Decorative detail stays inside the already reserved wall strips; it is not used by the solver,
 * tare/centre-of-mass, fork sweeps or stacking evidence. Real materials and engineered joints require review. */
export function crateVisualParts(p:PlacedPallet,detail=true):VisualPackagingPart[]{
 const spec=p.packaging??DEFAULT_PACKAGING, cross=p.orientation==="WLH",l=cross?p.dy:p.dx,w=cross?p.dx:p.dy;
 const h=Math.max(0,(p.enclosureHeight??p.dz)-p.dz-packagingLidThickness(spec));
 const style=spec.frameBracing,t=spec.wallThickness,rails=packagingRailCount(spec),rh=spec.railHeight??Math.min(t,h/rails*.65);
 const braced=detail&&!!style&&(spec.enclosure==="slatted"||spec.enclosure==="frame")&&h>rh*2+24&&Math.min(l,w)>2*t+45;
 const parts:VisualPackagingPart[]=packagingParts(l,w,p.dz,spec,h).map<VisualPackagingPart>(b=>{
  if(!braced)return b;
  if(b.kind==="lid")return {...b,finish:"plywood"};
  if(b.kind!=="wall")return b;
  if(b.bearingRole==="post")return {...b,finish:"wood"};
  // Cross-braces lie outside the cladding, but both layers stay in the configured wall thickness.
  const long=b.y===0||b.y===w-t, depth=t*.42;
  return long?{...b,y:b.y===0?t-depth:w-t,dy:depth,finish:"wood"}:{...b,x:b.x===0?t-depth:l-t,dx:depth,finish:"wood"};
 });
 const add=(center:FrameVector,size:FrameVector,axes:FrameAxes,kind:VisualPackagingPart["detailKind"],steel=false)=>{
  const [cx,cy,cz]=center,[dx,dz,dy]=size;
  parts.push({x:cx-dx/2,y:cy-dy/2,z:cz-dz/2,dx,dy,dz,kind:"wall",visualSize:size,visualAxes:axes,detailKind:kind,...(steel?{finish:"steel" as const,visualShape:"cylinder" as const}:{finish:"wood" as const})});
 };
 if(braced){
  for(const side of [0,1,2,3]){
   const long=side<2,near=side%2===0,span=long?l:w,wall=long?w:l;
   const boardWidth=Math.min(90,Math.max(18,t*1.22),(span-2*t)*.17,(h-2*rh)*.28),thickness=t*.22;
   const lo=t+boardWidth*.52,hi=span-lo,low=p.dz+Math.max(rh*.42,boardWidth*.52),high=p.dz+h-Math.max(rh*.42,boardWidth*.52);
   const toWorld=(u:number,level:number,depth:number):FrameVector=>long?[u,depth,level]:[depth,u,level];
   for(let n=0;n<(style==="cross"?2:1);n++){
    const depth=t*(n?.405:.16),axisDepth=near?depth:wall-depth;
    const rising=n===0?near:!near;
    const a=toWorld(lo,rising?low:high,axisDepth),b=toWorld(hi,rising?high:low,axisDepth);
    const dy=b[1]-a[1],dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dy,dz);
    const face:FrameVector=long?[0,near?-1:1,0]:[near?-1:1,0,0];
    add([(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],[boardWidth,length,thickness],{up:[dx,dy,dz],face},"brace");
    // Spacers physically meet the brace's back face and the inset horizontal rails.
    // They are visible joinery, never infer a fastening schedule or a strength rating.
    const innerFace=depth+thickness/2, spacerDepth=t*.58-innerFace;
    const spacerCenter=near?(innerFace+t*.58)/2:wall-(innerFace+t*.58)/2;
    const jointWidth=boardWidth*.70, jointInset=Math.min(boardWidth*.12,rh*.22);
    for(const [k,end] of [a,b].entries()){
     const lowEnd=(k===0)===rising, edge=lowEnd?p.dz:p.dz+h;
     const jointMin=lowEnd?edge:end[2]-jointInset,jointMax=lowEnd?end[2]+jointInset:edge;
     add(toWorld(k?hi:lo,(jointMin+jointMax)/2,spacerCenter),[jointWidth,jointMax-jointMin,spacerDepth],{up:[0,0,1],face},"joint");
    }
    // Flush-fitted hardware is represented by small caps within the outermost post envelope.
    if(n===0&&t>=18&&boardWidth>=18){
     const radius=Math.min(5,boardWidth*.16),cap=.95,depthOut=axisDepth+(near?-1:1)*(thickness/2+cap*.34);
     for(const p0 of [.035,.965]){
      const z=a[2]+p0*dz,u=lo+p0*(hi-lo);
      add(toWorld(u,z,depthOut),[radius*2,cap,radius*2],{up:face,face:[0,0,1]},"fastener",true);
     }
    }
   }
  }
 }
 const turns=((palletQuarterTurns(p)%4)+4)%4;
 const vec=(v:FrameVector):FrameVector=>turns===1?[v[1],-v[0],v[2]]:turns===2?[-v[0],-v[1],v[2]]:turns===3?[-v[1],v[0],v[2]]:v;
 return parts.map(b=>{
  const r=rotateDeckRect(b,l,w,turns);
  return {...r,x:p.x+r.x,y:p.y+r.y,z:p.z+b.z,...(b.visualAxes?{visualAxes:{up:vec(b.visualAxes.up),face:vec(b.visualAxes.face)}}:{})};
 });
}
/** In scene coordinates (X=length, Y=up, Z=width), keep depth normal to the wall. */
export function frameSceneBasis({up,face}:FrameAxes):[FrameVector,FrameVector,FrameVector]{
 const scene=(v:FrameVector):FrameVector=>[v[0],v[2],v[1]];
 const normal=(v:FrameVector):FrameVector=>{const n=Math.hypot(...v);return [v[0]/n,v[1]/n,v[2]/n];};
 const cross=(a:FrameVector,b:FrameVector):FrameVector=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const y=normal(scene(up)),x=normal(cross(y,scene(face))),z=cross(x,y);
 return [x,y,z];
}

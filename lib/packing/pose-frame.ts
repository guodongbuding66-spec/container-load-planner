import {hasPose,rotatedBounds} from "./rotation-math";
import {normalizedYaw,studioLocalPointToWorld,studioWorldPointToLocal} from "./studio-rotation";
import type {PlacedBox,PlacedPallet} from "./types";
import type {V3} from "./solid-math";

export type Frame=Pick<PlacedBox,"x"|"y"|"z"|"dx"|"dy"|"dz"|"rollDeg"|"pitchDeg"|"yawDeg"|"unrotated">;
export function physicalSize(b:Pick<Frame,"dx"|"dy"|"dz"|"unrotated">):V3 {
  return b.unrotated??[b.dx,b.dy,b.dz];
}
export function yawFields(b:Pick<Frame,"rollDeg"|"pitchDeg"|"yawDeg"|"unrotated">){
  return !hasPose(b)?{}:{...(b.rollDeg?{rollDeg:b.rollDeg}:{}),...(b.pitchDeg?{pitchDeg:b.pitchDeg}:{}),...(b.yawDeg?{yawDeg:b.yawDeg}:{}),unrotated:b.unrotated};
}
export function yawBounds([w,h,dz]:V3,yawDeg:number) {
  const angle=yawDeg*Math.PI/180;
  const cos=Math.abs(Math.cos(angle)),sin=Math.abs(Math.sin(angle));
  const c=cos<1e-14?0:cos,s=sin<1e-14?0:sin;
  return {dx:w*c+h*s,dy:w*s+h*c,dz};
}
/** Convert around the physical centre, never a corner of the enlarged world bounds.
 * The pallet's signed quarter turns are handled separately by the carton orientation. */
export function inDeckFrame<T extends Frame>(b:T,p:PlacedPallet,toLocal:boolean):T{
  if(!p.yawDeg)return {...b,x:b.x+(toLocal?-p.x:p.x),y:b.y+(toLocal?-p.y:p.y),z:b.z+(toLocal?-1:1)*(p.z+p.dz)};
  const yawDeg=normalizedYaw((b.yawDeg??0)+(toLocal?-1:1)*p.yawDeg);
  const physical=physicalSize(b);
  const size=rotatedBounds(physical,{...b,yawDeg});
  const [cx,cy,z]=(toLocal?studioWorldPointToLocal:studioLocalPointToWorld)(p,[b.x+b.dx/2,b.y+b.dy/2,b.z]);
  const result={...b,...size,x:cx-size.dx/2,y:cy-size.dy/2,z:z+(toLocal?-p.dz:p.dz)};
  if(yawDeg||b.rollDeg||b.pitchDeg)return {...result,yawDeg:yawDeg||undefined,unrotated:physical};
  delete result.yawDeg;delete result.unrotated;
  return result;
}

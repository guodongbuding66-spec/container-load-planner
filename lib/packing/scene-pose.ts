import {hasPose,type Angles} from "./rotation-math";
import {crateVisualParts,type VisualPackagingPart} from "./crate-frame-visual";
import {embeddedPalletGeometry} from "./embedded-pallet-geometry";
import {physicalSize,type Frame} from "./pose-frame";
import {studioRotatedPart} from "./studio-rotation";
import type {PlacedBox,PlacedPallet} from "./types";

// Generate boards, fasteners and labels in their physical frame. A turned
// pallet's wider world bounds are never the dimensions of its timber.
export function beforeYaw<T extends Frame>(b:T):T{
  if(!hasPose(b))return b;
  const [dx,dy,dz]=physicalSize(b);
  const local={...b,x:0,y:0,z:0,dx,dy,dz};
  delete local.rollDeg;delete local.pitchDeg;delete local.yawDeg;delete local.unrotated;
  return local;
}
export function scenePart<T extends Frame>(b:Frame,part:T):T & Frame{
  return hasPose(b)?{...part,...studioRotatedPart(b,part)}:part;
}
export type SceneBoard=VisualPackagingPart & Frame;
export function sceneCrateParts(pallet:PlacedPallet,detail:boolean):SceneBoard[]{
  return crateVisualParts(beforeYaw(pallet),detail).map(part=>scenePart(pallet,part));
}
export function sceneCargoGeometry(box:PlacedBox,height?:number,includeParts=true){
  const {body,parts}=embeddedPalletGeometry(beforeYaw(box),height,includeParts);
  return {body:scenePart(box,body),parts:parts.map(part=>scenePart(box,part))};
}
// Planner (x, y, z) maps to Three.js (x, z, y), reversing handedness.
export const sceneYaw=(b:Pick<Frame,"yawDeg">)=>-(b.yawDeg??0)*Math.PI/180;
export function sceneRotation(b:Angles):[number,number,number,"YZX"]{
  const rad=-Math.PI/180;
  return [(b.rollDeg??0)*rad,(b.yawDeg??0)*rad,(b.pitchDeg??0)*rad,"YZX"];
}

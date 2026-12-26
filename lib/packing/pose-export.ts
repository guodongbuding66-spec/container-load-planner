import {hasPose} from "./rotation-math";
import type {PackingResult,PlacedBox,PlacedPallet} from "./types";
import {physicalSize} from "./pose-frame";

export function hasYaw(plan:PackingResult){
  return !!(plan.pallets?.some(b=>b.yawDeg)||plan.placements.some(hasPose));
}
/** Keep the legacy columns as world bounds. These additional fields reconstruct
 * each mesh about its centre, independent of the display unit and language. */
export const poseColumns=["Rz (°)","Xc (mm)","Yc (mm)","Zc (mm)","L₀ (mm)","W₀ (mm)","H₀ (mm)","±XYZ","↻90° ×","Rx (°)","Ry (°)"];
export function poseValues(b?:PlacedBox|PlacedPallet){
  if(!b)return poseColumns.map(()=>"");
  return [b.yawDeg??0,b.x+b.dx/2,b.y+b.dy/2,b.z+b.dz/2,...physicalSize(b),
    "productId" in b?b.orientationSigns?.join("/")??"":"",
    "presetId" in b?b.quarterTurns??Number(b.orientation==="WLH"):"",b.rollDeg??0,b.pitchDeg??0];
}

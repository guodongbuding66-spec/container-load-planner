import type { PackingResult } from "./types";

/** Stable across workspace export/restore, carton-ID regeneration and row order. */
export function samePhysicalSlots(a:PackingResult,b:PackingResult){
  if(a.placements.length!==b.placements.length)return false;
  const slotKey=(p:PackingResult)=>p.placements.map(x=>JSON.stringify([
    x.productId,x.x,x.y,x.z,x.dx,x.dy,x.dz,x.orientation,x.orientationSigns??null,
  ])).sort().join("\n");
  return slotKey(a)===slotKey(b);
}

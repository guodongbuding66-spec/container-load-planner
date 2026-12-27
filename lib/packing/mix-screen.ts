import type {PackingResult,PlacedBox} from "./types";
import type {PlanReview,ReviewState} from "./plan-review";
import {doorLeft,uldProfile} from "./uld-profile";
import {palletLoadEnvelope} from "./unit-envelope";
import {transportWallScreenDepths} from "./transport-gaps";

/** Physical distances in mm. These are envelopes at the final Y/Z, not machine clearances. */
export type MixScreen = {
  door?: {left:number; right:number; top:number; extraSide:number; head:number; rear:number};
  gaps?: {single:number; cumulative:number; walls?:{sideMm:number;endMm:number}};
  /** Static top load from the same complete support review as the displayed layout. */
  support?: {peakKg:number; peakSku:string; unknown:number};
  securing:ReviewState;
};

function rearDoor(plan:PackingResult):MixScreen["door"]{
  const c=plan.container;
  if(c.loadingAccess==="open"||uldProfile(c)||plan.accessConfig?.maneuver||
    !plan.placements.length||plan.placements.length!==plan.metrics.loadedCount)return;
  const contents=new Map<string,PlacedBox[]>();
  const start=doorLeft(c),end=start+c.doorWidth;
  let left=Infinity,right=Infinity,top=Infinity,head=Infinity,rear=Infinity;
  function include(b:Pick<PlacedBox,"x"|"y"|"z"|"dx"|"dy"|"dz">){
    // Effective coordinates already exclude the wall reserve, but the floor is at z=0.
    left=Math.min(left,b.y+plan.clearance-start);
    right=Math.min(right,end-b.y-b.dy-plan.clearance);
    top=Math.min(top,c.doorHeight-b.z-b.dz);
    head=Math.min(head,b.x+plan.clearance);
    rear=Math.min(rear,c.length-plan.clearance-b.x-b.dx);
  }
  for(const b of plan.placements){
    include(b);
    if(plan.palletization)for(const id of b.palletIds??[]){
      const rows=contents.get(id);
      if(rows)rows.push(b);else contents.set(id,[b]);
    }
  }
  if(plan.palletization)for(const deck of plan.pallets??[]){
    try{include(palletLoadEnvelope(deck,contents.get(deck.id)??[]));}
    catch{return;} // A changed measured envelope has no usable door figure.
  }
  if([left,right,top,head,rear].every(Number.isFinite))
    return {left,right,top,head,rear,extraSide:Math.min(left,right)-plan.clearance};
}

export function mixScreen(plan:PackingResult,checks:PlanReview):MixScreen{
  const g=checks.transportGaps;
  return {
    door:rearDoor(plan),
    gaps:g?.complete?{
      single:g.largestInternalMm,cumulative:g.maxCumulativeMm,
      walls:g.closedWalls?transportWallScreenDepths(g):undefined,
    }:undefined,
    support:g?.complete&&g.supportReview ? {
      peakKg:g.supportReview.peakKg,peakSku:g.supportReview.peakSku,unknown:g.supportReview.unknown,
    }:undefined,
    securing:checks.checks.find(c=>c.id==="securing")?.state??"unverified",
  };
}

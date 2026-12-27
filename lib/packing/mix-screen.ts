import type {PackingResult,PlacedBox,ProductInput} from "./types";
import {bearingLimit,bearingLoads} from "./bearing";
import type {PlanReview,ReviewState} from "./plan-review";
import {doorLeft,uldProfile} from "./uld-profile";
import {palletLoadEnvelope} from "./unit-envelope";
import {transportWallScreenDepths} from "./transport-gaps";

/** Physical distances in mm. These are envelopes at the final Y/Z, not machine clearances. */
export type MixScreen = {
  door?: {left:number; right:number; top:number; extraSide:number; head:number; rear:number};
  gaps?: {single:number; cumulative:number; walls?:{sideMm:number;endMm:number}};
  /** Static top load from the same complete support review as the displayed layout. */
  support?: {peakKg:number; peakSku:string; unknown:number; rated?:RatedPressure};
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

export type RatedPressure={sku:string;productId:string;loadKg:number;limitKg:number;ratio:number};

/** The heaviest load and the tightest measured margin may be on different
 * products. Always match the order-line ID, including duplicate SKU labels. */
export function ratedPressure(boxes:PlacedBox[],products:ProductInput[],loads?:Map<string,number>){
  if(!products.some(p=>p.maxTopLoadKg!==undefined||p.topLoadByVerticalAxis))return;
  const byId=new Map(products.map(p=>[p.id,p]));
  const actual=loads??bearingLoads(boxes,products);
  let worst:RatedPressure|undefined;
  for(const b of boxes){
    const limitKg=bearingLimit(b,byId.get(b.productId));
    if(limitKg===undefined)continue;
    const loadKg=actual.get(b.id)??0;
    // A no-load carton is compliant only while empty. A failed layout
    // must never be reported with a zero utilisation for that carton.
    if(limitKg===0&&loadKg>0)return;
    const ratio=loadKg===0?0:loadKg/limitKg;
    if(!worst||ratio>worst.ratio)worst={sku:b.sku,productId:b.productId,loadKg,limitKg,ratio};
  }
  return worst;
}

export function mixScreen(plan:PackingResult,checks:PlanReview,products?:ProductInput[]):MixScreen{
  const g=checks.transportGaps;
  const rated=g?.complete&&g.supportReview&&products?ratedPressure(plan.placements,products):undefined;
  return {
    door:rearDoor(plan),
    gaps:g?.complete?{
      single:g.largestInternalMm,cumulative:g.maxCumulativeMm,
      walls:g.closedWalls?transportWallScreenDepths(g):undefined,
    }:undefined,
    support:g?.complete&&g.supportReview ? {
      peakKg:g.supportReview.peakKg,peakSku:g.supportReview.peakSku,unknown:g.supportReview.unknown,
      ...(rated?{rated}:{}),
    }:undefined,
    securing:checks.checks.find(c=>c.id==="securing")?.state??"unverified",
  };
}

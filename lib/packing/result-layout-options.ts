import type { LoadingRules, PackingResult, ProductInput } from "./types";
import { reviewPlan } from "./plan-review";
import { hasBlockingInternalCargoGap, hasBlockingWallVoid } from "./transport-gaps";

export const RESULT_LAYOUTS = [
  {id:"auto", zh:"自动布局", en:"Automatic"},
  {id:"deep-first", zh:"纵深优先", en:"Deep first"},
  {id:"layers", zh:"逐层填充", en:"By layers"},
  {id:"compact-stacks", zh:"紧凑堆叠", en:"Compact stacks"},
] as const satisfies ReadonlyArray<{id:LoadingRules["layout"];zh:string;en:string}>;

export type ResultLayout = typeof RESULT_LAYOUTS[number]["id"];

/** A layout's stored coordinate snapshot is reusable only for the same input
 * revision and the same actual layout. Never reuse in-flight partial plans. */
export function cacheableResultLayout(result: PackingResult|null, layout: ResultLayout) {
  return !!result?.validation.valid && result.loadingRules?.layout===layout &&
    !result.deliveryIdentity && !result.palletization && !result.pallets?.length &&
    !result.placements.some(b=>b.locked) &&
    Object.values(result.strategyPlans??{}).every(p=>p?.validation.valid && p.loadingRules?.layout===layout
      && !p.deliveryIdentity && !p.placements.some(b=>b.locked));
}


export type LayoutSwitchRejection="quantity"|"gap"|"geometry"|"unverified"|"incomplete"|"duplicate";
export type LayoutSwitchCheck={ok:boolean;count:number;requested:number;issues:LayoutSwitchRejection[]};

export function reviewLayoutSwitch(next:PackingResult|null,layout:ResultLayout,products:ProductInput[]):LayoutSwitchCheck{
  const requested=products.reduce((n,p)=>n+p.quantity,0);
  const practical=next?.strategyPlans?.practical;
  const maximum=next?.strategyPlans?.maximum;
  const count=practical&&maximum?Math.min(practical.metrics.loadedCount,maximum.metrics.loadedCount):practical?.metrics.loadedCount??next?.metrics.loadedCount??0;
  const issues=new Set<LayoutSwitchRejection>();
  if(!next||!practical||!maximum)return {ok:false,count,requested,issues:["incomplete"]};
  if(!cacheableResultLayout(next,layout))issues.add("geometry");
  for(const plan of [practical,maximum]){
    const tally=new Map<string,number>();
    for(const box of plan.placements)tally.set(box.productId,(tally.get(box.productId)??0)+1);
    if(plan.placements.length!==requested||plan.metrics.loadedCount!==requested||
      products.some(p=>(tally.get(p.id)??0)!==p.quantity)||
      plan.setSummaries.some(s=>s.loadedSets!==s.requestedSets))issues.add("quantity");
    if(!plan.validation.valid)continue;
    const review=reviewPlan(plan,products),gaps=review.transportGaps;
    if(!gaps?.complete||!gaps.closedWalls)issues.add("unverified");
    if(hasBlockingInternalCargoGap(gaps)||hasBlockingWallVoid(gaps))issues.add("gap");
    if(review.checks.some(c=>c.id!=="securing"&&c.state==="fail"))issues.add("geometry");
  }
  return {ok:issues.size===0,count,requested,issues:[...issues]};
}


/** Stable across workspace export/restore, carton-ID regeneration and row order. */
export function samePhysicalSlots(a:PackingResult,b:PackingResult){
  if(a.placements.length!==b.placements.length)return false;
  const slotKey=(p:PackingResult)=>p.placements.map(x=>JSON.stringify([
    x.productId,x.x,x.y,x.z,x.dx,x.dy,x.dz,x.orientation,x.orientationSigns??null,
  ])).sort().join("\n");
  return slotKey(a)===slotKey(b);
}

// Both strategies must coincide before the whole layout is a duplicate.
export function sameResultLayout(a:PackingResult,b:PackingResult){
  return (["practical","maximum"] as const).every(strategy=>{
    const l=a.strategyPlans?.[strategy],r=b.strategyPlans?.[strategy];
    return !!l&&!!r&&samePhysicalSlots(l,r);
  });
}

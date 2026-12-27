import type { LoadingRules, PackingResult, PackingStrategy, ProductInput } from "./types";
import { validatePacking } from "./engine-core";
import { applyTypeSupport } from "./loading-rules";
import { orderDelivery } from "./order-lines";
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

export type LayoutStrategyChecks=Record<PackingStrategy,LayoutSwitchCheck>;

/** Legacy workspaces and manual plans may provide a single plain snapshot. */
export function resultLayoutSnapshot(bundle:PackingResult|null|undefined,strategy:PackingStrategy){
  return bundle?.strategyPlans?.[strategy]??(bundle?.strategy===strategy?bundle:undefined);
}

export type LayoutCacheChoice={action:"retry"|"blocked"}|{action:"adopt";bundle:PackingResult};
export function chooseCachedResultLayout(bundle:PackingResult,checks:LayoutStrategyChecks,strategy:PackingStrategy):LayoutCacheChoice{
  const chosen=resultLayoutSnapshot(bundle,strategy),check=checks[strategy];
  if(!check.ok)return {action:check.issues.includes("incomplete")?"retry":"blocked"};
  if(!chosen)return {action:"retry"};
  const strategyPlans:NonNullable<PackingResult["strategyPlans"]>={[strategy]:chosen};
  const peer=strategy==="practical"?"maximum":"practical";
  const peerPlan=resultLayoutSnapshot(bundle,peer);
  if(peerPlan&&checks[peer].ok)strategyPlans[peer]=peerPlan;
  return {action:"adopt",bundle:{...chosen,strategyPlans}};
}

/** Screen the exact strategy snapshot, never its peer. A passing screen permits
 * comparison/adoption, not formal execution or sign-off. The selected snapshot
 * must still go through the full engineering review and release policy. */
export function reviewResultLayoutStrategy(next:PackingResult|null,layout:ResultLayout,
    products:readonly ProductInput[],strategy:PackingStrategy):LayoutSwitchCheck {
  const plan=next?.strategyPlans ? next.strategyPlans[strategy]??null : next;
  const requested=products.reduce((n,p)=>n+p.quantity,0),count=plan?.metrics.loadedCount??0;
  if(!plan)return {ok:false,count,requested,issues:["incomplete"]};
  const issues=new Set<LayoutSwitchRejection>();
  if(plan.strategy!==strategy||!cacheableResultLayout(plan,layout))issues.add("geometry");
  // A trial cannot silently drop a source row's delivery data to avoid a
  // multi-stop access conflict. Legacy result-only delivery is checked by the
  // caller's same-input revision/scope.
  try{
    const derived=orderDelivery(products,plan.delivery),actual=plan.delivery??{};
    if(Object.entries(derived??{}).some(([id,value])=>{
      const row=actual[id];return !row||row.stop!==value.stop||row.customer!==value.customer||row.destination!==value.destination;
    }))issues.add("geometry");
  }catch{issues.add("geometry");}
  const tally=new Map<string,number>();
  for(const box of plan.placements)tally.set(box.productId,(tally.get(box.productId)??0)+1);
  if(count<=0||plan.placements.length!==requested||count!==requested||
    products.some(p=>(tally.get(p.id)??0)!==p.quantity)||
    plan.setSummaries.some(s=>s.loadedSets!==s.requestedSets))issues.add("quantity");
  if(plan.validation.valid){
    const resolved=applyTypeSupport([...products],plan.loadingRules);
    if(!validatePacking(plan.placements,plan.container,plan.clearance,resolved,
      strategy,plan.mode,plan.pallets??[],plan.floorPallets,plan.palletization).valid)issues.add("geometry");
    const review=reviewPlan(plan,products),gaps=review.transportGaps;
    if(!gaps?.complete||!gaps.closedWalls)issues.add("unverified");
    if(hasBlockingInternalCargoGap(gaps)||hasBlockingWallVoid(gaps))issues.add("gap");
    if(review.checks.some(c=>c.id!=="securing"&&c.state==="fail"))issues.add("geometry");
  }
  return {ok:issues.size===0,count,requested,issues:[...issues]};
}

export function reviewLayoutSwitch(next:PackingResult|null,layout:ResultLayout,products:ProductInput[]):LayoutSwitchCheck{
  const requested=products.reduce((n,p)=>n+p.quantity,0);
  const practical=next?.strategyPlans?.practical;
  const maximum=next?.strategyPlans?.maximum;
  const count=practical&&maximum?Math.min(practical.metrics.loadedCount,maximum.metrics.loadedCount):practical?.metrics.loadedCount??next?.metrics.loadedCount??0;
  if(!next||!practical||!maximum)return {ok:false,count,requested,issues:["incomplete"]};
  const issues=new Set<LayoutSwitchRejection>();
  if(!cacheableResultLayout(next,layout))issues.add("geometry");
  for(const result of [reviewResultLayoutStrategy(practical,layout,products,"practical"),reviewResultLayoutStrategy(maximum,layout,products,"maximum")]){
    result.issues.forEach(issue=>issues.add(issue));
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

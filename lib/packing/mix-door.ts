import {accessReviewLimit, auditAccess} from "./access";
import {restorePackingSnapshot} from "./engine";
import {packLoadingWorkflow} from "./pack-loading";
import {reviewPlan} from "./plan-review";
import type {PackingRequest,PackingResult} from "./types";
import {doorLeft,uldProfile} from "./uld-profile";

// Packing may place a row against the inside wall, just outside a narrower
// door. Translate the complete load rigidly. Never move a locked item,
// floor fixture or part of a pallet independently.
export function alignMixDoor(request:PackingRequest, plan:PackingResult, allowRetry:()=>boolean=()=>true):PackingResult {
  const c=plan.container;
  if (!plan.validation.valid || !plan.placements.length || request.floorPallets || plan.floorPallets ||
      request.preparedPalletLayout || plan.dimensionScenario || plan.accessConfig?.maneuver || request.accessConfig?.maneuver || plan.handlingTasks?.length ||
      c.exclusions?.length || c.loadingAccess==="open" || uldProfile(c) ||
      plan.placements.some(b=>b.locked)) return plan;
  const pallets=plan.pallets??[];
  if ((pallets.length+looseCount(plan))>accessReviewLimit(plan)) return plan;
  let lo=Infinity,hi=-Infinity,overHeight=false;
  for (const b of [...plan.placements,...pallets]) {
    if (b.z+b.dz>c.doorHeight-plan.clearance+.0001) overHeight=true;
    lo=Math.min(lo,b.y);
    hi=Math.max(hi,b.y+b.dy);
  }
  const left=doorLeft(c), right=left+c.doorWidth-2*plan.clearance;
  if (!overHeight && lo>=left-.0001 && hi<=right+.0001) return plan;
  let dy=(left+right-lo-hi)/2, placements=plan.placements;
  try {
    if (overHeight || hi-lo>right-left+.0001) {
      // Repack inside the straight rear-door corridor only. Never widen
      // a container, substitute SKUs, or consume a second pallet allocation.
      if (plan.palletization || pallets.length || request.workflow!=="direct" ||
          c.width<c.doorWidth || c.height<c.doorHeight || request.products.some(p=>p.solidModel||
            p.cargoShape && p.cargoShape!=="box" || p.nestingDeltaHeightMm || p.longSupport) || !allowRetry()) return plan;
      const counts=new Map(plan.summaries.map(s=>[s.productId,s.loaded]));
      const products=request.products.map(p=>({...p,quantity:counts.get(p.id)??0,autoQuantity:false}));
      const corridor=packLoadingWorkflow({...request,products,container:{...c,width:c.doorWidth,height:c.doorHeight}});
      if (!corridor.validation.valid || corridor.placements.length!==plan.placements.length ||
        corridor.summaries.some(s=>s.loaded!==(counts.get(s.productId)??0))) return plan;
      placements=corridor.placements;
      dy=left;
    }
    const shift=<T extends {y:number}>(v:T)=>({...v,y:v.y+dy});
    const moved=restorePackingSnapshot(request,{strategy:plan.strategy,workflow:plan.workflow,
      accessConfig:plan.accessConfig??request.accessConfig,delivery:plan.delivery??request.delivery,
      placements:placements.map(shift),pallets:pallets.map(shift),palletization:plan.palletization});
    if (!moved.validation.valid || !auditAccess(moved).valid) return plan;
    const after=reviewPlan(moved,request.products);
    const before=reviewPlan(plan,request.products);
    if (after.checks.some(check=>check.state==="fail" &&
      !before.checks.some(old=>check.id===old.id && old.state==="fail"))) return plan;
    return {...moved,warnings:plan.warnings};
  } catch {
    // An unsupported snapshot or an incomplete audit leaves the original
    // configuration and its route warning intact.
    return plan;
  }
}

function looseCount(plan:PackingResult) {
  return plan.placements.reduce((n,b)=>n+Number(!b.palletIds?.length),0);
}

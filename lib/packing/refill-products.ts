import type {PackingResult,ProductInput} from "./types";

// Do not round a kit to one component or add extra demand to a short order.
export function refillProducts(plan:PackingResult,products:ProductInput[]){
  if(plan.placements.length>=650||plan.mode!=="mixed"||plan.workflow!=="direct"||plan.singleCartonLimit!==undefined||
    products.some(p=>p.autoQuantity||p.palletBaseHeight||p.nestingDeltaHeightMm))return [];
  const missing=plan.summaries.filter(r=>r.unloaded>0);
  return products.filter(p=>{
    const code=p.setCode?.trim();
    if(code&&((p.unitsPerSet??1)!==1||products.some(q=>q!==p&&q.setCode?.trim()===code)))return false;
    return p.quantity>0&&p.weight>0&&!p.source&&!p.orderLine&&p.rotationPolicy!=="any"&&
      (!p.allowedOrientations||p.allowedOrientations.every(o=>o==="LWH"||o==="WLH"))&&
      (!missing.length||missing.some(s=>s.productId===p.id));
  });
}

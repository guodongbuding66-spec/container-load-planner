import type {PackingResult,ProductSummary} from './types';
import type {PlanReview} from './plan-review';

/** Display-only interpretation; never changes the plan, review or export gates. */
export function resultOverview(plan:Pick<PackingResult,'mode'|'metrics'|'setSummaries'|'validation'|'singleCartonLimit'>,review:PlanReview|null, pending=false,auditError=false){
 const {metrics:m}=plan;
 const countValid=Number.isSafeInteger(m.loadedCount)&&m.loadedCount>=0&&Number.isSafeInteger(m.requestedCount)&&m.requestedCount>=0;
 const kit=plan.mode==='single'?plan.setSummaries[0]:undefined;
 const state=pending?'pending':auditError||!plan.validation.valid||review?.failed||review?.state==='fail'?'fail':!countValid||!review||!review.checks.length?'unknown':m.loadedCount===0?'empty':review.unverified||review.state==='unverified'?'unverified':review.passed===0?'not-applicable':'pass';
 // Single capacity searches can have synthetic requested quantities, not a real order shortfall.
 const unmet=plan.mode==='mixed'&&countValid?Math.max(0,m.requestedCount-m.loadedCount):null;
 return {state,unmet,quantityKind:plan.mode==='mixed'?'order':plan.singleCartonLimit!==undefined?'target':'capacity',quantity:kit?kit.loadedSets:m.loadedCount,unit:kit?'set':'carton',volumeApproximate:m.solidVolumeApproximate===true,notApplicable:review?.checks.filter(c=>c.state==='not-applicable').length??0} as const;
}
export function utilizationBar(ratio:number):number|null{
 return Number.isFinite(ratio)&&ratio>=0?Math.min(100,ratio*100):null;
}
export function skuSummaryRecords(summaries:readonly ProductSummary[]){
 return summaries.map(item=>({item,search:[item.sku,item.name,item.productId].join(' ')}));
}
export function skuCompletion(item:Pick<ProductSummary,'requested'|'loaded'>):number|null{
 if(!Number.isSafeInteger(item.requested)||!Number.isSafeInteger(item.loaded)||item.requested<=0||item.loaded<0)return null;
 return item.loaded/item.requested;
}


// Use the same cargo-volume numerator with the full internal dimensions.
// The pallet-only view uses a virtual inspection envelope, not a vehicle interior.
export function grossInteriorVolumeRatio(plan:Pick<PackingResult,"container"|"workflow"|"metrics">):number|null{
 if(plan.workflow==="pallet-only"||plan.container.category==="pallet") return null;
 const {length,width,height}=plan.container;
 const loaded=plan.metrics.loadedVolume;
 if(![length,width,height].every(n=>Number.isFinite(n)&&n>0)||!Number.isFinite(loaded)||loaded<0)return null;
 const denominator=length*width*height;
 const ratio=loaded/denominator;
 return Number.isFinite(denominator)&&denominator>0&&Number.isFinite(ratio)?ratio:null;
}

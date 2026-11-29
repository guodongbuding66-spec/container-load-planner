import {it,expect} from 'vitest';
import {computeLandedCostBreakdown} from './landed-cost';
import {packLoadingWorkflow} from './pack-loading';
import {SAMPLE_PRODUCTS,CONTAINER_PRESETS} from './presets';
const products=[0,1,2].map(i=>({...SAMPLE_PRODUCTS[0],id:String(i),sku:'SKU'+i,length:100,width:100,height:100,weight:1,quantity:1}));
const plan=packLoadingWorkflow({workflow:'direct',mode:'mixed',strategy:'maximum',container:CONTAINER_PRESETS[2],clearance:0,products});
const input={currency:'USD',oceanFreight:100,truckingFee:0,customsAndPortFee:0,insuranceFee:0,dutyRatePercent:10,allocationBasis:'cbm' as const};
it('allocates cents exactly even for three identical shares and one-cent budgets',()=>{
 for(const amount of [100,4150,.01,.02,0]){const r=computeLandedCostBreakdown(plan,products,{...input,oceanFreight:amount});expect(r.rows.reduce((n,l)=>n+Math.round(l.allocatedLogistics*100),0)).toBe(Math.round(amount*100));}
});
it('does not turn unentered goods values into zero-duty approval',()=>{
 const r=computeLandedCostBreakdown(plan,products,input);expect(r.estimatedDutyTotal).toBeNull();expect(r.logisticsPlusDuty).toBeNull();expect(r.rows.every(r=>r.estimatedDutyPerCarton===null)).toBe(true);
});
it('uses entered values and rate in the expressly declared illustrative duty budget',()=>{
 const r=computeLandedCostBreakdown(plan,products,input,{SKU0:100,SKU1:100,SKU2:100});
 expect(r.estimatedDutyTotal).toBe(40);expect(r.logisticsPlusDuty).toBe(140);
 const higher=computeLandedCostBreakdown(plan,products,{...input,dutyRatePercent:20},{SKU0:100,SKU1:100,SKU2:100});expect(higher.estimatedDutyTotal).toBe(80);
});
it('does not allocate a failed zero-loaded order as if it shipped',()=>{
 const r=computeLandedCostBreakdown({...plan,placements:[],metrics:{...plan.metrics,loadedCount:0}},products,input);expect(r.rows).toEqual([]);expect(r.estimatedDutyTotal).toBeNull();
});

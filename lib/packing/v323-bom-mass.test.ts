import {it,expect} from 'vitest';
import {computePackagingBom} from './packaging-bom';
import {packLoadingWorkflow} from './pack-loading';
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from './presets';
import {DEFAULT_PALLET_BUILD} from './loading-workflow';
it('counts each actual loaded pallet tare once in BOM net/gross mass balance',()=>{
 const products=[{...SAMPLE_PRODUCTS[0],length:600,width:400,height:300,weight:10,quantity:6}];
 const plan=packLoadingWorkflow({container:CONTAINER_PRESETS[2],clearance:10,mode:'mixed',workflow:'palletized',strategy:'maximum',products,palletBuild:{...DEFAULT_PALLET_BUILD,config:{...DEFAULT_PALLET_BUILD.config,length:1200,width:800,weight:37,maxCargoHeight:1200}}});
 expect(plan.metrics.loadedCount).toBe(6);
 const tare=plan.pallets!.reduce((s,p)=>s+p.weight,0),r=computePackagingBom(plan,products,{containerDunnageWeightKg:0});
 expect(r.levels.find(x=>x.level===4)!.materialTareKg).toBe(tare);
 expect(r.grossShippedWeightKg).toBe(plan.metrics.grossWeight);
 expect(r.netProductWeightKg+r.totalPackagingTareKg).toBeCloseTo(r.grossShippedWeightKg,5);
});
it('does not invent pallets for direct-carton loading',()=>{
 const products=[{...SAMPLE_PRODUCTS[0],length:600,width:400,height:300,weight:10,quantity:6}];
 const plan=packLoadingWorkflow({container:CONTAINER_PRESETS[2],clearance:10,mode:'mixed',workflow:'direct',strategy:'maximum',products});
 const r=computePackagingBom(plan,products,{containerDunnageWeightKg:0});
 expect(r.palletCount).toBe(0);expect(r.grossShippedWeightKg).toBe(60);
});

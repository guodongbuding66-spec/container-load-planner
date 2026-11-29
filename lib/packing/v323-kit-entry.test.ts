import {it,expect} from 'vitest';
import {withSetCode} from './set-utils';
import {packLoadingWorkflow} from './pack-loading';
import {SAMPLE_PRODUCTS} from './presets';
it('materializes the displayed default ratio on kit-code entry so 1:2 order passes actual solver validation',()=>{
 const a=withSetCode({...SAMPLE_PRODUCTS[0],length:600,width:400,height:300,weight:10,quantity:3,unitsPerSet:undefined},'QA-KIT');
 const b=withSetCode({...a,id:'b',sku:'B',quantity:6,unitsPerSet:2},'QA-KIT');
 expect(a.unitsPerSet).toBe(1);expect(b.unitsPerSet).toBe(2);
 const plan=packLoadingWorkflow({workflow:'direct',mode:'mixed',strategy:'maximum',container:{id:'qa18',name:'QA18',length:1200,width:1200,height:900,doorWidth:1200,doorHeight:900,maxWeight:10000},clearance:0,products:[a,b]});
 expect(plan.metrics.loadedCount).toBe(9);expect(plan.metrics.grossWeight).toBe(90);expect(plan.validation.valid).toBe(true);
 expect(plan.summaries.map(s=>s.loaded)).toEqual([3,6]);
});
it('does not change an explicit invalid ratio or unrelated loose-cargo data',()=>{
 const p={...SAMPLE_PRODUCTS[0],unitsPerSet:0};expect(withSetCode(p,'KIT').unitsPerSet).toBe(0);
 expect(withSetCode({...p,unitsPerSet:undefined},'').unitsPerSet).toBeUndefined();
});

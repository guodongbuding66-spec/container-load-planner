import {expect,it} from "vitest";
import {pack} from "./engine";
import {recommendCatalogGapFill} from "./catalog-gap-recommender";
import type {PackingRequest} from "./types";
const req:PackingRequest={mode:"mixed",strategy:"maximum",workflow:"direct",clearance:0,container:{id:"c",name:"C",length:1500,width:1000,height:1000,doorWidth:1000,doorHeight:1000,maxWeight:1000},products:[{id:"p",name:"P",sku:"P",length:100,width:100,height:100,weight:1.25,quantity:1,priority:50,rotationPolicy:"fixed",stackable:false,maxStackLayers:1,color:"#123456"}]};
it.each([[2.489,1.24,0],[2.49,1.24,1],[2.491,1.24,1],[208.449999,29.6,6],[208.45,29.6,7],[208.450001,29.6,7]])("does not round remaining payload before calculating refill units: %.6f, %.3f -> %d",(maxWeight,weight,expected)=>{
 const plan=pack({...req,container:{...req.container,maxWeight}});
 expect(plan.metrics.loadedCount).toBe(1);expect(plan.metrics.grossWeight).toBe(1.25);
 const result=recommendCatalogGapFill(plan,[{...req.products[0],id:"f",sku:"F",weight}]);
 expect(result.recommendations[0]?.maxAdditionalUnits??0).toBe(expected);
});
it("keeps milligram-scale mass, refuses missing/nonpositive mass and clipped virtual plans",()=>{
 const p=pack({...req,container:{...req.container,maxWeight:1.250015}});
 const f={...req.products[0],id:"f",sku:"F",weight:.000005};
 const r=recommendCatalogGapFill(p,[f,{...f,id:"invalid",weight:NaN},{...f,id:"zero",weight:0}]);
 expect(r.recommendations).toHaveLength(1);expect(r.remainingPayloadKg).toBe(.000015);
 expect(r.recommendations[0].maxAdditionalUnits).toBe(3);
 expect(r.recommendations[0].addedWeightKg).toBe(.000015);
 expect(recommendCatalogGapFill({...p,placements:[]},[f]).recommendations).toHaveLength(0);
});

import {expect,it} from "vitest";
import {pack} from "./engine";
import {auditPackingResult} from "./result-audit";
import {probeEmptySpace} from "./free-space";
import {packLoadingWorkflow} from "./pack-loading";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {initialPalletRecipeCartons} from "./pallet-recipe";
import type {PackingRequest} from "./types";

const request:PackingRequest={mode:"mixed",strategy:"maximum",workflow:"direct",clearance:0,container:{id:"s",name:"Synthetic",length:2000,width:500,height:500,doorWidth:500,doorHeight:500,maxWeight:177.6},products:[{id:"A",sku:"A",name:"A",quantity:6,weight:29.6,length:100,width:100,height:100,rotationPolicy:"fixed",stackable:false,maxStackLayers:1,priority:60,color:"#334455"}]};
it("recomputes gross payload independently of display and geometric epsilon",()=>{
 const p=pack(request);expect(p.metrics.grossWeight).toBe(177.6);
 const capacity=(c:typeof p)=>auditPackingResult(c,request.products).checks.find(x=>x.id==="capacity")?.state;
 expect(capacity(p)).toBe("pass");
 const oldSummary={...p,summaries:p.summaries.map(s=>({...s,loadedWeight:6*29.6}))};
 expect(auditPackingResult(oldSummary).checks.find(c=>c.id==="capacity")?.state).toBe("pass");
 expect(auditPackingResult({...oldSummary,container:{...p.container,maxWeight:177.599999}}).checks.find(c=>c.id==="capacity")?.state).toBe("fail");
 const changed={...p,container:{...p.container,maxWeight:177.599999}};
 expect(capacity(changed)).toBe("fail");
 // A stale or tampered displayed gross cannot turn this physical order into a pass.
 expect(capacity({...changed,metrics:{...changed.metrics,grossWeight:177.599999,weightUtilization:1}})).toBe("fail");
 const shorter=pack({...request,products:[{...request.products[0],quantity:5}]});
 expect(probeEmptySpace({...shorter,container:changed.container},request.products,"A",[]).status).toBe("weight");
});
it("rechecks separate source/tare/accessory rows without double counting; pallet-only keeps the right basis",()=>{
 const floor={...DEFAULT_PALLET_BUILD.config,length:700,width:400,height:80,weight:.1,maxLoad:.6,maxCargoHeight:200,count:1};
 const goods=[{...request.products[0],quantity:6,weight:.1}];const zone={id:"material",name:"Material",kind:"obstacle" as const,x:1900,y:400,z:0,dx:10,dy:10,dz:10,accessory:{type:"desiccant" as const,quantity:3,unitWeightKg:.1,phase:"after-cargo" as const,relatedProductIds:[],afterAccessoryIds:[],source:"QA",revision:"1",note:""}};
 const newReq={...request,products:goods,container:{...request.container,maxWeight:1,exclusions:[zone]},floorPallets:floor};
 const p=pack(newReq);expect(p.metrics.loadedCount).toBe(6);
 const state=(plan:typeof p)=>auditPackingResult(plan,goods).checks.find(c=>c.id==="capacity")?.state;
 expect(state(p)).toBe("pass");expect(state({...p,container:{...p.container,maxWeight:.999999}})).toBe("fail");
 const prep={...request,workflow:"pallet-only" as const,products:goods,palletBuild:{...DEFAULT_PALLET_BUILD,config:floor,stackLayers:1}};
 const only=packLoadingWorkflow(prep);
 expect(only.metrics.loadedCount).toBe(6);expect(state(only)).toBe("pass");
 const spec={id:"s",name:"Spec",productIds:["A"],config:{...floor,maxLoad:.599999},maxPallets:10,stackLayers:1,maxTopLoadKg:0};
 expect(initialPalletRecipeCartons(prep,spec)).toBe(5);
});

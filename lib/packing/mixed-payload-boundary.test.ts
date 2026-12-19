import {describe, expect, it} from "vitest";
import {pack, validatePacking, calculateReverseCounts} from "./engine";
import {packLoadingWorkflow} from "./pack-loading";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import type {PackingRequest,ProductInput,FloorPalletConfig} from "./types";
const carton:ProductInput={id:"p",name:"Carton",sku:"C",length:100,width:100,height:100,quantity:16,weight:29.6,priority:50,rotationPolicy:"fixed",stackable:false,maxStackLayers:1,color:"#005522"};
const base:PackingRequest={container:{id:"test",name:"Test",category:"container",loadingAccess:"rear",length:1800,width:600,height:500,doorWidth:600,doorHeight:500,maxWeight:177.6},clearance:0,mode:"mixed",strategy:"maximum",workflow:"direct",products:[carton]};
const floor:FloorPalletConfig={presetId:"custom",name:"Floor",length:1000,width:500,height:100,weight:0.1,maxLoad:1000,count:1,gap:0,layout:"long",allowFloorCargo:false};
const region={id:"acc",name:"Desiccant",kind:"obstacle" as const,x:1790,y:590,z:0,dx:10,dy:10,dz:10,accessory:{type:"desiccant" as const,quantity:3,unitWeightKg:0.1,phase:"before-cargo" as const,relatedProductIds:[],afterAccessoryIds:[],source:"Synthetic",revision:"1",note:""}};
describe("exact net payload in mixed orders and tare",()=>{
 for(const strategy of ["practical","maximum"] as const) {
   it("honors mixed and independent validation boundaries "+strategy,()=>{
     const req={...base,strategy}; const good=pack(req);expect(good.metrics.loadedCount).toBe(6);expect(good.metrics.grossWeight).toBe(177.6);
     const bad={...req,container:{...req.container,maxWeight:177.599999}};
     expect(pack(bad).metrics.loadedCount).toBe(5);
     expect(validatePacking(good.placements,bad.container,0,bad.products,strategy,"mixed").valid).toBe(false);
   });
   it("keeps whole sets and rolls back their exact mass if the last carton cannot fit "+strategy,()=>{
     const a={...carton,id:"a",sku:"A",weight:0.1,quantity:2,setCode:"KIT",unitsPerSet:1};
     const b={...a,id:"b",sku:"B",weight:0.2};const loose={...carton,id:"loose",sku:"L",weight:0.19,quantity:1};
     for(const [cap,sets,count] of [[.6,2,4],[.599999,1,3]]) {
       const out=pack({...base,strategy,container:{...base.container,maxWeight:cap},products:[a,b,loose]});
       expect(out.validation.valid).toBe(true);expect(out.setSummaries[0].loadedSets).toBe(sets);expect(out.metrics.loadedCount).toBe(count);
       expect(out.metrics.grossWeight).toBeLessThanOrEqual(cap);
     }
   });
   it("counts floor tare and fractional accessory quantities exactly once "+strategy,()=>{
     for(const mode of ["single","mixed"] as const) for(const [maxWeight,expected] of [[1.299999,8],[1.3,9],[1.300001,9]]) {
       const req={...base,mode,strategy,products:[{...carton,weight:0.1}],container:{...base.container,maxWeight,exclusions:[region]},floorPallets:floor};
       expect(calculateReverseCounts(req,1,1).weightLimitedTotal).toBe(expected);
       const plan=pack(req);expect(plan.validation.valid).toBe(true);expect(plan.metrics.loadedCount).toBe(expected);expect(plan.metrics.grossWeight).toBe(expected===8?1.2:1.3);
     }
   });
   it("prebuilt unit keeps cargo and 0.1kg tare separate at a 0.3kg boundary "+strategy,()=>{
     for(const [maxWeight,expected] of [[.299999,0],[.3,1],[.300001,1]]){
       const req:PackingRequest={...base,strategy,workflow:"palletized",products:[{...carton,weight:.2,quantity:1}],container:{...base.container,maxWeight},palletBuild:{...DEFAULT_PALLET_BUILD,config:{...DEFAULT_PALLET_BUILD.config,length:500,width:400,height:100,weight:.1,maxCargoHeight:200},stackLayers:1}};
       const plan=packLoadingWorkflow(req);expect(plan.validation.valid).toBe(true);expect(plan.metrics.loadedCount).toBe(expected);
     }
   });
 }
});

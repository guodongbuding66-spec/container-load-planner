import {expect,it} from "vitest";
import {explainUnloaded} from "./engine";
import {packLoadingWorkflow} from "./pack-loading";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {getPublicResultFormatter} from "./public-result-formatter";
import type {PackingRequest} from "./types";
const src:PackingRequest={mode:"mixed",workflow:"palletized",strategy:"maximum",clearance:0,container:{id:"c",name:"C",length:1000,width:1000,height:1000,doorWidth:1000,doorHeight:1000,maxWeight:0,exclusions:[{id:"wood",name:"Wood",kind:"obstacle",x:900,y:900,z:0,dx:100,dy:100,dz:100,accessory:{type:"timber",quantity:2,unitWeightKg:7.345,phase:"before-cargo",relatedProductIds:["p"],afterAccessoryIds:[],source:"synthetic",revision:"r1",note:"test"}}]},products:[{id:"p",sku:"P",name:"P",length:200,width:200,height:200,weight:24.35,quantity:8,priority:50,rotationPolicy:"fixed",stackable:true,maxStackLayers:0,maxTopLoadKg:1000,color:"#123456"}],palletBuild:{...DEFAULT_PALLET_BUILD,config:{...DEFAULT_PALLET_BUILD.config,length:400,width:400,height:100,weight:12.37,maxLoad:200,maxCargoHeight:200},maxPallets:1}};
it.each([[148.809999,true],[148.81,false],[148.810001,false]] as const)("counts 4 cartons, 1 pallet, 2 accessory units before diagnosing fifth carton @ %s kg",(maxWeight,blocked)=>{
 for(const strategy of ["practical","maximum"] as const){
 const input={...src,strategy,container:{...src.container,maxWeight}};const r=packLoadingWorkflow(input);
 expect(r.validation.valid).toBe(true);expect(r.metrics.loadedCount).toBe(4);expect(r.pallets?.length).toBe(1);expect(r.metrics.grossWeight).toBe(124.46);
 expect(explainUnloaded(r,input.products)[0].reasons.some(x=>x.includes("剩余载重不足"))).toBe(blocked);
 }
});
it.each("zh zh-TW en de fr es pt ja ko ar ru it pl nl".split(" "))("does not round any nonzero tiny result to literal locale zero: %s",(locale)=>{
 const fmt=getPublicResultFormatter(locale);
 const vals=[Number.MIN_VALUE,1e-50,1e-21,1e-10,1e-9,1e-6,0.99999e-5,1e-5,1.00001e-5];
 for (const v of vals) for(const n of [v,-v]) expect(fmt(n)).not.toBe(fmt(n<0?-0:0));
});

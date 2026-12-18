import { expect,it } from "vitest";
import {packLoadingWorkflow} from "./pack-loading";
import {combineStrategyResults,restorePackingSnapshot} from "./engine";
import {reviewLayoutSwitch,sameResultLayout,samePhysicalSlots} from "./result-layout-options";
import type {PackingRequest, ProductInput} from "./types";

const a:ProductInput={id:"a",sku:"A",name:"A",length:300,width:300,height:300,weight:10,quantity:1,
 priority:100,rotationPolicy:"upright",mustLoad:true,stackable:false,maxStackLayers:0,color:"#369"};
const b:ProductInput={...a,id:"b",sku:"B",name:"B"};
const request:PackingRequest={workflow:"direct",mode:"mixed",strategy:"practical",clearance:0,products:[a,b],
 practicalTargetUtilization:.95,loadingRules:{layout:"deep-first",cargoOrder:"auto",search:"smart"},
 container:{id:"box",name:"Box",length:650,width:320,height:320,doorHeight:320,doorWidth:320,maxWeight:100}};
const pair=(q:PackingRequest)=>combineStrategyResults(packLoadingWorkflow(q),packLoadingWorkflow({...q,strategy:"maximum"}));

it("accepts a complete, tight two-strategy layout but not a lone calculated result",()=>{
 expect(reviewLayoutSwitch(pair(request),"deep-first",request.products)).toMatchObject({ok:true,count:2,requested:2,issues:[]});
 expect(reviewLayoutSwitch(packLoadingWorkflow(request),"deep-first",request.products).issues).toEqual(["incomplete"]);
});
it("rejects a complete load alongside a broad unrestrained side void",()=>{
 const q={...request,container:{...request.container,width:1300,doorWidth:1300}};
 const baseline=packLoadingWorkflow(request);
 const p=restorePackingSnapshot(q,{strategy:"practical",placements:baseline.placements,pallets:[]});
 const m=restorePackingSnapshot(q,{strategy:"maximum",placements:baseline.placements,pallets:[]});
 const r=reviewLayoutSwitch(combineStrategyResults(p,m),"deep-first",request.products);
 expect(r).toMatchObject({ok:false,count:2,requested:2});
 expect(r.issues).toContain("gap");
});
it("does not accept the same number of cartons with the wrong SKU mix",()=>{
 const q={...request,products:[{...a,quantity:2},{...b,quantity:0}]};
 const r=reviewLayoutSwitch(pair(q),"deep-first",request.products);
 expect(r).toMatchObject({ok:false,count:2,requested:2});
 expect(r.issues).toContain("quantity");
});

it("does not treat a regenerated ID or a different layout name as a new set of carton positions",()=>{
 const aPair=pair(request);
 const bPair=structuredClone(aPair);
 bPair.strategyPlans!.practical!.placements.forEach((box,i)=>{box.id="new"+i;});
 expect(sameResultLayout(aPair,bPair)).toBe(true);
 bPair.strategyPlans!.maximum!.placements[0].x+=10;
 expect(sameResultLayout(aPair,bPair)).toBe(false);
});

it("recognizes the restored high-density snapshot's identical positions without inventing solver provenance",()=>{
 const original=pair(request).strategyPlans!.practical!;
 const snapshot=JSON.parse(JSON.stringify({strategy:"maximum",pallets:[],placements:[...original.placements].reverse()}));
 const restored=restorePackingSnapshot(request,snapshot);
 expect(restored.strategy).toBe("maximum");
 expect(restored.strategyComparison).toBeUndefined();
 expect(samePhysicalSlots(original,restored)).toBe(true);
 restored.placements[0].x+=10;
 expect(samePhysicalSlots(original,restored)).toBe(false);
});

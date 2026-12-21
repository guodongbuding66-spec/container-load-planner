import {expect,it,vi} from "vitest";
import {pack} from "./engine";
import {scanTransportGaps} from "./transport-gaps";
import type {PackingRequest,ProductInput} from "./types";

// Keep production's 95 ms fence. Give the mixed-block search reproducible
// time readings so the higher-volume ineligible candidate is actually visited.
vi.mock("./multi-sku-block-solver",async importOriginal=>{
  const actual=await importOriginal<typeof import("./multi-sku-block-solver")>();
  return {...actual,solveMultiSkuBlockPacking:(ctx:Parameters<typeof actual.solveMultiSkuBlockPacking>[0])=>{
    let time=0;
    const clock=vi.spyOn(Date,"now").mockImplementation(()=>time+=29);
    try { return actual.solveMultiSkuBlockPacking(ctx); }
    finally { clock.mockRestore(); }
  }};
});
it("keeps the adoptable practical layout when a higher-volume block loses a loaded SKU",()=>{
  const products:ProductInput[]=[
    ["required",1040,825,630,18,10],
    ["tall",1430,802,1228,6,15],
    ["flat",1480,960,525,11,20],
    ["narrow",270,710,515,18,11],
  ].map(([id,length,width,height,quantity,weight])=>{
    const sku=String(id);
    return {id:sku,name:sku,sku,length:Number(length),width:Number(width),height:Number(height),quantity:Number(quantity),weight:Number(weight),mustLoad:sku==="required",priority:sku==="required"?80:50,color:"#827192",stackable:true,maxStackLayers:0,rotationPolicy:"upright"};
  });
  const request:PackingRequest={products,
    container:{id:"custom-1612",name:"Partial load 20GP",category:"container",length:5900,width:2350,height:2390,doorWidth:2340,doorHeight:2280,maxWeight:880,loadingAccess:"rear"},
    mode:"mixed",workflow:"direct",strategy:"practical",clearance:0};
  const plan=pack(request);
  expect(plan.validation.valid).toBe(true);
  expect(plan.placements).toHaveLength(48);
  expect(plan.placements.filter(p=>p.productId==="required")).toHaveLength(18);
  expect(plan.placements.filter(p=>p.productId==="tall")).toHaveLength(1);
  expect(plan.metrics.grossWeight).toBe(613);
  expect(scanTransportGaps(plan.placements,request.container,0,{internalOnly:true}).largestInternalMm).toBe(345);
});

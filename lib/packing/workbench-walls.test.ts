import {describe,expect,it} from "vitest";
import {workbenchWalls} from "./workbench-walls";
import {packLoadingWorkflow} from "./pack-loading";
import {auditAccess} from "./access";
import {restorePackingSnapshot} from "./engine";
import {mixScreen} from "./mix-screen";
import {reviewPlan} from "./plan-review";
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from "./presets";
import {EMPTY_ORDER_LINE} from "./order-lines";
import {RESULT_LAYOUTS,reviewResultLayoutStrategy,samePhysicalSlots} from "./result-layout-options";
import type {PackingRequest,PackingResult} from "./types";

function request():PackingRequest{
  const dimensions=[
    [1810,530,150,24,50],[1230,560,310,35,50],[1870,380,190,34,50],
    [1270,550,250,39,50],[1850,550,170,31,50],[1270,660,110,21,50],[1540,660,110,29,30],
  ];
  return {
    container:CONTAINER_PRESETS.find(c=>c.id==="40hq")!,clearance:10,
    workflow:"direct",mode:"mixed",strategy:"practical",practicalTargetUtilization:.805,
    loadingRules:{layout:"auto",search:"smart",cargoOrder:"auto",supportByType:{carton:1}},
    products:dimensions.map(([length,width,height,weight,quantity],i)=>({
      ...SAMPLE_PRODUCTS[0],id:"line-"+i,sku:"SKU-"+i,name:"Order line "+i,
      length,width,height,weight,quantity,minimumSupportRatio:1,mustLoad:true,
      rotationPolicy:"upright",setCode:i<3?"kit-1":i<5?"kit-2":"single-"+i,unitsPerSet:1,
      orderLine:{...EMPTY_ORDER_LINE,orderReference:"order",lineReference:String(i),stop:1},
    })),
  };
}

describe("workbench wall alternatives",()=>{
  for(const strategy of ["practical","maximum"] as const){
    it("keeps four distinct executable 330-carton layouts for "+strategy,()=>{
      const r=request();
      const previous:PackingResult[]=[];
      for(const {id} of RESULT_LAYOUTS){
        const input={...r,strategy,loadingRules:{...r.loadingRules!,layout:id}};
        const before=JSON.stringify(input);
        const plan=packLoadingWorkflow(input,workbenchWalls);
        expect(JSON.stringify(input)).toBe(before);
        expect(plan.metrics).toMatchObject({loadedCount:330,requestedCount:330,grossWeight:10070});
        expect(new Set(plan.placements.map(b=>b.id)).size).toBe(330);
        const restored=restorePackingSnapshot(input,JSON.parse(JSON.stringify(plan)));
        expect(samePhysicalSlots(plan,restored)).toBe(true);
        expect(restored.placements.map(b=>b.id)).toEqual(plan.placements.map(b=>b.id));
        expect(reviewResultLayoutStrategy(restored,id,input.products,strategy)).toMatchObject({ok:true,count:330});
        expect(previous.some(p=>samePhysicalSlots(p,plan))).toBe(false);
        previous.push(plan);
        expect(auditAccess(restored).valid).toBe(true);
        const screen=mixScreen(restored,reviewPlan(restored,input.products),input.products);
        expect(screen.gaps!.walls!.sideMm).toBeLessThanOrEqual(280);
        expect(screen.gaps!.cumulative).toBeLessThanOrEqual(140);
        expect(screen.door!.rear).toBeGreaterThanOrEqual(id==="layers"?222:602);
        expect(screen.door!.top).toBeGreaterThanOrEqual(127);
        expect(screen.support!.unknown).toBeGreaterThan(0);
        if(id!=="compact-stacks")expect(screen.support!.peakKg).toBeLessThanOrEqual(469.21);
        // Finish the first wall at the head before starting a later course.
        const end=plan.placements.findIndex(b=>b.x>plan.placements[0].x);
        const first=plan.placements.slice(0,end);
        expect(first.at(-1)!.z+first.at(-1)!.dz).toBeGreaterThanOrEqual(2400);
        expect(plan.placements.slice(end).every(b=>b.x>first[0].x)).toBe(true);
      }
    },90000);
  }
  it("defers ineligible layouts and honours pressure, target and route constraints",()=>{
    const r=request();
    expect(workbenchWalls({...r,searchPass:0})).toBeUndefined();
    expect(workbenchWalls({...r,comparisonTrial:true})).toBeUndefined();
    expect(workbenchWalls({...r,practicalTargetUtilization:.5})).toBeUndefined();
    expect(workbenchWalls({...r,products:r.products.map((p,i)=>i?p:{...p,orderLine:{...p.orderLine!,stop:2}})})).toBeUndefined();
    expect(workbenchWalls({...r,products:r.products.map((p,i)=>i?p:{...p,maxStackLayers:1})})).toBeUndefined();
    expect(workbenchWalls({...r,products:r.products.map(p=>({...p,maxTopLoadKg:0}))})).toBeUndefined();
  });
});

import { expect,it } from "vitest";
import {packLoadingWorkflow} from "./pack-loading";
import {combineStrategyResults,restorePackingSnapshot} from "./engine";
import {chooseCachedResultLayout,resultLayoutSnapshot,reviewResultLayoutStrategy,reviewLayoutSwitch,sameResultLayout,samePhysicalSlots} from "./result-layout-options";
import { DEMO_PRODUCTS } from "./demo-order";
import { CONTAINER_PRESETS } from "./presets";
import { reviewPlan } from "./plan-review";
import { auditPackingResult } from "./result-audit";
import { computePlanFingerprint, evaluateReleasePolicy } from "./release-policy";
import { TRANSPORT_GAP_REVIEW_MM } from "./transport-gaps";
import type {PackingRequest, ProductInput} from "./types";
import {restoreWorkspaceForEditing, serializeWorkspaceBackup} from "./workspace-file";
import {selectStrategyResult} from "./calculation-state";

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

it("keeps a blocked peer visible for review without contaminating safe-strategy screening or formal release",()=>{
 const q={...request,container:{...request.container,category:"container" as const,loadingAccess:"rear" as const,length:800}};
 const seed=packLoadingWorkflow(q);
 const slots=(gap:number)=>seed.placements.map((p,i)=>({...p,x:i?(p.dx+gap):0,y:10,z:0}));
 const practical=restorePackingSnapshot(q,{strategy:"practical",placements:slots(TRANSPORT_GAP_REVIEW_MM-1),pallets:[]});
 const maximum=restorePackingSnapshot(q,{strategy:"maximum",placements:slots(TRANSPORT_GAP_REVIEW_MM),pallets:[]});
 expect(reviewResultLayoutStrategy(practical,"deep-first",q.products,"practical").ok).toBe(true);
 expect(reviewResultLayoutStrategy(practical,"deep-first",q.products,"maximum").issues).toContain("geometry");
 expect(reviewResultLayoutStrategy(maximum,"deep-first",q.products,"maximum")).toMatchObject({ok:false,count:2,requested:2,issues:["gap"]});
 expect(reviewLayoutSwitch(combineStrategyResults(practical,maximum),"deep-first",q.products)).toMatchObject({ok:false,issues:["gap"]});
 const audit=auditPackingResult(maximum,q.products);
 const review=reviewPlan(maximum,q.products,audit,{securing:{planFingerprint:computePlanFingerprint(maximum)!,
  reviewerName:"QA",reviewerRole:"QA supervisor",methods:["lashing-straps"],ratedCapacityKg:200,standardRef:"QA fixture",
  onSiteVerified:true,verifiedAt:"2026-12-22T00:00:00Z",dynamicSecuringVerified:true}});
 expect(review.checks.find(c=>c.id==="securing")).toMatchObject({state:"fail",model:"blocking-internal-cargo-gap"});
 expect(evaluateReleasePolicy({result:maximum,resultAudit:audit,planReview:review,dirty:false,
  hasPendingDimensionChanges:false,importingOrder:false})).toMatchObject({canFormalRelease:false,canExportDraft:true,draftStamp:"DRAFT_REVIEW_FAILED"});
});

it("recognizes an incomplete or scan-inconclusive strategy as comparison-only",()=>{
 const q={...request,container:{...request.container,height:450,doorHeight:450,exclusions:[
  {id:"beam",name:"Upper beam",kind:"obstacle" as const,x:5,y:5,z:400,dx:20,dy:20,dz:40}
 ]}};
 const plan=packLoadingWorkflow(q);
 expect(plan.placements).toHaveLength(2);
 expect(reviewResultLayoutStrategy(null,"deep-first",q.products,"practical").issues).toEqual(["incomplete"]);
 expect(reviewResultLayoutStrategy(plan,"deep-first",q.products,"practical")).toMatchObject({ok:false,issues:["unverified"]});
});

it("screens the production 144-carton case per strategy and reproduces the observed 1180 mm layout",()=>{
 const q={...request,loadingRules:{...request.loadingRules!,layout:"auto" as const},container:CONTAINER_PRESETS[2],
  products:DEMO_PRODUCTS,clearance:10,practicalTargetUtilization:.88};
 const bundle=pair(q);
 expect(reviewResultLayoutStrategy(bundle,"auto",q.products,"practical")).toMatchObject({ok:true,count:144,requested:144});
 expect(reviewResultLayoutStrategy(bundle,"auto",q.products,"maximum")).toMatchObject({ok:false,count:144,requested:144});
 const picked=bundle.strategyPlans!.practical!;
 expect(reviewResultLayoutStrategy({...picked,delivery:undefined},"auto",q.products,"practical").issues).toContain("geometry");
 const changedStop=Object.fromEntries(Object.entries(picked.delivery!).map(([id,d],i)=>[id,{...d,stop:i+1}]));
 expect(reviewResultLayoutStrategy({...picked,delivery:changedStop},"auto",q.products,"practical").issues).toContain("geometry");
 const deep=packLoadingWorkflow({...q,loadingRules:{...q.loadingRules,layout:"deep-first"}});
 expect(reviewPlan(deep,q.products).transportGaps).toMatchObject({largestInternalMm:1180,maxCumulativeMm:1180});
 expect(reviewResultLayoutStrategy(deep,"deep-first",q.products,"practical").issues).toContain("gap");
});

it("does not trust a worker's valid flag for overlapping, locked, or wrong-layout snapshot data",()=>{
 const plan=packLoadingWorkflow(request);
 const overlap={...plan,placements:plan.placements.map((b,i)=>i===0?b:{...b,x:plan.placements[0].x,y:plan.placements[0].y,z:plan.placements[0].z})};
 expect(overlap.validation.valid).toBe(true);
 expect(reviewResultLayoutStrategy(overlap,"deep-first",request.products,"practical").issues).toContain("geometry");
 const locked={...plan,placements:plan.placements.map((b,i)=>i===0?{...b,locked:true}:b)};
 expect(reviewResultLayoutStrategy(locked,"deep-first",request.products,"practical").issues).toContain("geometry");
 expect(reviewResultLayoutStrategy(plan,"auto",request.products,"practical").issues).toContain("geometry");
});

it("switches back to the exact legacy single-strategy coordinates without adopting its missing or failed peer",()=>{
 const inputs={...request,strategy:"practical" as const,products:request.products.map(p=>({...p,color:"#336699"})),
  practicalTargetPercent:95,customContainers:[],targetVolumePercent:90,targetWeightPercent:90,
  lengthUnit:"mm" as const,weightUnit:"kg" as const};
 const original=packLoadingWorkflow(inputs);
 const oldFile=JSON.parse(serializeWorkspaceBackup(inputs,original.engineVersion,original));
 delete oldFile.coordinatePlans;
 const legacy=restoreWorkspaceForEditing(JSON.stringify(oldFile)).plan!;
 expect(legacy.strategyPlans).toBeUndefined();
 expect(samePhysicalSlots(legacy,original)).toBe(true);
 const before=JSON.stringify(legacy);
 const practical=reviewResultLayoutStrategy(resultLayoutSnapshot(legacy,"practical")??null,"deep-first",inputs.products,"practical");
 const maximum=reviewResultLayoutStrategy(resultLayoutSnapshot(legacy,"maximum")??null,"deep-first",inputs.products,"maximum");
 expect(practical.ok).toBe(true);
 expect(maximum.issues).toEqual(["incomplete"]);
 const choice=chooseCachedResultLayout(legacy,{practical,maximum},"practical");
 expect(choice.action).toBe("adopt");
 if(choice.action!=="adopt")throw Error("The old workspace is selectable");
 expect(choice.bundle.strategyPlans).toEqual({practical:legacy});
 expect(selectStrategyResult(choice.bundle,"practical")?.placements).toEqual(original.placements);
 expect(selectStrategyResult(choice.bundle,"maximum")).toBeNull();
 expect(chooseCachedResultLayout(legacy,{practical,maximum},"maximum")).toEqual({action:"retry"});
 const failed={...maximum,issues:["gap" as const]};
 expect(chooseCachedResultLayout({...legacy,strategyPlans:{maximum:{...legacy,strategy:"maximum"}}},
  {practical,maximum:failed},"maximum")).toEqual({action:"blocked"});
 // A stale success receipt cannot invent the missing strategy.
 expect(chooseCachedResultLayout(legacy,{practical,maximum:practical},"maximum")).toEqual({action:"retry"});
 expect(JSON.stringify(legacy)).toBe(before);
});

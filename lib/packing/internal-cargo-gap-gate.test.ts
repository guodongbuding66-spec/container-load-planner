import {expect,it} from "vitest";
import {pack,restorePackingSnapshot} from "./engine";
import {packLoadingWorkflow} from "./pack-loading";
import {auditPackingResult} from "./result-audit";
import {computePlanFingerprint,evaluateReleasePolicy} from "./release-policy";
import {reviewPlan} from "./plan-review";
import {hasBlockingInternalCargoGap,reviewTransportGaps,TRANSPORT_GAP_REVIEW_MM} from "./transport-gaps";
import type {PackingRequest,ProductInput} from "./types";
const product:ProductInput={id:"a",sku:"A",name:"A",length:300,width:300,height:300,weight:10,quantity:2,priority:50,rotationPolicy:"fixed",stackable:false,maxStackLayers:0,color:"#116677"};
it("holds an internal gap above the product threshold even with a known securing sign-off",()=>{
 const plan=pack({workflow:"direct",mode:"mixed",strategy:"practical",container:{id:"qa",name:"QA",length:1100,width:300,height:300,doorHeight:300,doorWidth:300,maxWeight:100},clearance:0,products:[product]});
 expect(plan.placements).toHaveLength(2);
 plan.placements[0]={...plan.placements[0],x:0,y:0,z:0};
 plan.placements[1]={...plan.placements[1],x:650,y:0,z:0};
 const audit=auditPackingResult(plan,[product]);
 const securing={planFingerprint:computePlanFingerprint(plan)!,reviewerName:"QA Reviewer",reviewerRole:"Cargo supervisor",methods:["lashing-straps" as const],ratedCapacityKg:300,standardRef:"Synthetic QA only",onSiteVerified:true,verifiedAt:"2026-12-18T00:00:00Z",dynamicSecuringVerified:true};
 const review=reviewPlan(plan,[product],audit,{securing});
 expect(review.transportGaps?.largestInternalMm).toBe(350);
 expect(review.checks.find(c=>c.id==="securing")).toMatchObject({state:"fail",model:"blocking-internal-cargo-gap"});
 expect(evaluateReleasePolicy({result:plan,resultAudit:audit,planReview:review,dirty:false,hasPendingDimensionChanges:false,importingOrder:false})).toMatchObject({canFormalRelease:false,canExportDraft:true,draftStamp:"DRAFT_REVIEW_FAILED"});
 plan.placements[0]={...plan.placements[0],x:245};
 plan.placements[1]={...plan.placements[1],x:555};
 const admissible=reviewPlan(plan,[product],auditPackingResult(plan,[product]),{securing:{...securing,planFingerprint:computePlanFingerprint(plan)!}});
 expect(admissible.transportGaps?.largestInternalMm).toBe(10);
 expect(admissible.checks.find(c=>c.id==="securing")?.state).toBe("pass");
});
it("does not confuse an incomplete scan or a small designed clearance with a known blocking internal gap",()=>{
 expect(hasBlockingInternalCargoGap({complete:false,largestInternalMm:999})).toBe(false);
 expect(hasBlockingInternalCargoGap({complete:true,largestInternalMm:TRANSPORT_GAP_REVIEW_MM-1})).toBe(false);
 expect(hasBlockingInternalCargoGap({complete:true,largestInternalMm:TRANSPORT_GAP_REVIEW_MM})).toBe(true);
});

it("holds a broad wall void even when the order is full and the internal gap is zero",()=>{
 const container={id:"qa",name:"QA",length:650,width:900,height:320,doorHeight:320,doorWidth:900,maxWeight:100};
 for(const layout of ["auto","deep-first","layers","compact-stacks"] as const){
   const plan=pack({workflow:"direct",mode:"mixed",strategy:"practical",container,clearance:0,products:[product],
     loadingRules:{layout,cargoOrder:"auto",search:"smart"}});
   plan.placements[0]={...plan.placements[0],x:0,y:0,z:0};
   plan.placements[1]={...plan.placements[1],x:300,y:0,z:0};
   const audit=auditPackingResult(plan,[product]);
   const review=reviewPlan(plan,[product],audit,{securing:{planFingerprint:computePlanFingerprint(plan)!,reviewerName:"QA",reviewerRole:"QA supervisor",methods:["lashing-straps"],ratedCapacityKg:200,standardRef:"QA fixture",onSiteVerified:true,verifiedAt:"2026-12-18T00:00:00Z",dynamicSecuringVerified:true}});
   expect(plan.metrics.loadedCount).toBe(2);
   expect(review.transportGaps?.largestInternalMm).toBe(0);
   expect(review.transportGaps?.broadSideMm).toBe(600);
   expect(review.checks.find(c=>c.id==="securing")).toMatchObject({state:"fail",model:"blocking-wall-void"});
   expect(evaluateReleasePolicy({result:plan,resultAudit:audit,planReview:review,dirty:false,hasPendingDimensionChanges:false,importingOrder:false})).toMatchObject({canFormalRelease:false,canExportDraft:true,draftStamp:"DRAFT_REVIEW_FAILED"});
 }
});
it("keeps an unfilled required order out of formal release even without a large void",()=>{
 const required={...product,mustLoad:true,bearing:{maxTopLoadKg:0}};
 const plan=packLoadingWorkflow({workflow:"direct",mode:"mixed",strategy:"practical",practicalTargetUtilization:.95,
   container:{id:"qa",name:"QA",length:350,width:350,height:350,doorHeight:350,doorWidth:350,maxWeight:100},
   clearance:0,products:[required]});
 const audit=auditPackingResult(plan,[required]);
 const review=reviewPlan(plan,[required],audit);
 expect(plan.metrics.loadedCount).toBe(1);
 expect(review.checks.find(c=>c.id==="data")).toMatchObject({state:"fail",items:["mustLoadShortage:A:1"]});
 expect(evaluateReleasePolicy({result:plan,resultAudit:audit,planReview:review,dirty:false,hasPendingDimensionChanges:false,importingOrder:false}).canFormalRelease).toBe(false);
});

it.each([0,1])("holds a 600 mm wall aperture with %i mm of ordinary carton protection clearance",(protectionGap)=>{
 const face={...product,sku:"FACE",name:"Face",length:400,width:1000,height:1000,quantity:1};
 const shutter={...product,id:"b",sku:"BASE",name:"Base",length:500,width:1000,height:101,quantity:1,protectionGap};
 const products=[face,shutter];
 const container={id:"qa",name:"QA",length:1000,width:1000,height:1100,doorHeight:1100,doorWidth:1000,maxWeight:100};
 const request:PackingRequest={workflow:"direct",mode:"mixed",strategy:"practical",container,clearance:0,products};
 const seed=pack(request);
 expect(seed.placements).toHaveLength(2);
 const configured=seed.placements.find(p=>p.productId===shutter.id)!;
 expect([configured.dx,configured.dy,configured.dz]).toEqual([500,1000,101]);
 const placed=seed.placements.map(p=>({...p,x:p.sku==="FACE"?0:500,y:0,z:0}));
 const plan=restorePackingSnapshot(request,{...seed,placements:placed});
 expect(plan.validation.valid).toBe(true);
 expect(plan.cargoDetails?.b?.protectionGap).toBe(protectionGap);
 if(protectionGap)expect(()=>restorePackingSnapshot(request,{...seed,placements:placed.map(p=>
   p.productId===shutter.id?{...p,x:400.5}:p)})).toThrow(/重叠/);
 const audit=auditPackingResult(plan,products);
 const review=reviewPlan(plan,products,audit,{securing:{planFingerprint:computePlanFingerprint(plan)!,
  reviewerName:"QA",reviewerRole:"QA supervisor",methods:["lashing-straps"],ratedCapacityKg:200,standardRef:"QA fixture",
  onSiteVerified:true,verifiedAt:"2026-12-18T00:00:00Z",dynamicSecuringVerified:true}});
 expect(review.transportGaps).toMatchObject({complete:true,largestInternalMm:100,broadEndMm:0,broadSideMm:0,floorSideMm:0,floorEndMm:0,openPatchEndMm:600});
 expect(review.checks.find(c=>c.id==="securing")).toMatchObject({state:"fail",model:"blocking-wall-void",items:expect.arrayContaining(["openPatchEndMm:600"])});
 expect(evaluateReleasePolicy({result:plan,resultAudit:audit,planReview:review,dirty:false,hasPendingDimensionChanges:false,importingOrder:false})).toMatchObject({canFormalRelease:false,canExportDraft:true,draftStamp:"DRAFT_REVIEW_FAILED"});
});

it("does not let site confirmation bypass an exclusion-interrupted closed carton gap scan",()=>{
 const one={...product,length:300,width:300,height:300,quantity:1};
 const container={id:"qa",name:"QA",length:320,width:320,height:500,doorHeight:500,doorWidth:320,maxWeight:100,
  exclusions:[{id:"beam",name:"Upper beam",kind:"obstacle" as const,x:5,y:5,z:450,dx:20,dy:20,dz:40}]};
 const plan=pack({workflow:"direct",mode:"mixed",strategy:"practical",container,clearance:0,products:[one]});
 expect(plan.placements).toHaveLength(1);
 const audit=auditPackingResult(plan,[one]);
 const review=reviewPlan(plan,[one],audit,{securing:{planFingerprint:computePlanFingerprint(plan)!,
  reviewerName:"QA",reviewerRole:"QA supervisor",methods:["lashing-straps"],ratedCapacityKg:200,
  standardRef:"QA fixture",onSiteVerified:true,verifiedAt:"2026-12-18T00:00:00Z",dynamicSecuringVerified:true}});
 expect(review.transportGaps).toMatchObject({complete:false,incompleteReason:"exclusions"});
 expect(review.checks.find(c=>c.id==="securing")).toMatchObject({state:"unverified",model:"incomplete-transport-gap-scan",items:["exclusions"]});
 expect(evaluateReleasePolicy({result:plan,resultAudit:audit,planReview:review,dirty:false,hasPendingDimensionChanges:false,importingOrder:false})).toMatchObject({canFormalRelease:false,canExportDraft:true,draftStamp:"DRAFT_UNVERIFIED"});
});


it("does not classify an unsupported curved body as an exact rectangular scan",()=>{
 const cylinder:ProductInput={...product,cargoShape:"cylinder",shapeAxis:"H",length:300,width:300,height:300,quantity:1,protectionGap:1};
 const plan=pack({workflow:"direct",mode:"mixed",strategy:"practical",clearance:0,products:[cylinder],
  container:{id:"qa-curved",name:"QA curved",length:1000,width:1000,height:1000,doorHeight:1000,doorWidth:1000,maxWeight:100}});
 expect(plan.placements.length).toBe(1);
 expect(plan.cargoDetails?.a?.cargoShape).toBe("cylinder");
 expect(reviewTransportGaps(plan)).toBeUndefined();
});

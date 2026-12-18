import {expect,it} from "vitest";
import {pack,restorePackingSnapshot} from "./engine";
import {auditPackingResult} from "./result-audit";
import {computePlanFingerprint,evaluateReleasePolicy} from "./release-policy";
import {reviewPlan,type SecuringConfirmation} from "./plan-review";
import {hasBlockingInternalCargoGap,hasBlockingWallVoid,scanTransportGaps,screenedRearRecess,transportWallScreenDepths} from "./transport-gaps";
import {profileRearDoor} from "./rear-door-profile";
import type {ContainerSpec,PackingRequest,ProductInput} from "./types";

const box=(name:string,x:number,y:number,z:number,dx:number,dy:number,dz:number)=>({id:name,sku:name,x,y,z,dx,dy,dz});
const container:ContainerSpec={id:"qa-rear",name:"QA rear",category:"container",length:1600,width:600,height:1000,
  doorWidth:600,doorHeight:1000,maxWeight:1000};
const referenceProduct:ProductInput={id:"qa",sku:"QA",name:"QA",length:300,width:600,height:300,weight:10,quantity:2,priority:50,rotationPolicy:"fixed",stackable:false,maxStackLayers:0,color:"#116677"};
const when="2026-12-18T00:00:00Z";
function fixture(xs:number[],width=600){
  const p={...referenceProduct,width};
  const req:PackingRequest={workflow:"direct",mode:"mixed",strategy:"practical",container,clearance:0,products:[p]};
  const result=pack(req);
  expect(result.placements).toHaveLength(xs.length);
  const plan=restorePackingSnapshot(req,{...result,placements:result.placements.map((b,i)=>({...b,x:xs[i],y:0,z:0}))});
  const audit=auditPackingResult(plan,req.products);
  const fingerprint=computePlanFingerprint(plan)!;
  const securing:SecuringConfirmation={planFingerprint:fingerprint,reviewerName:"QA test reviewer",reviewerRole:"Fixture",methods:["lashing-straps"],ratedCapacityKg:100,
    standardRef:"Non-field QA fixture",onSiteVerified:true,verifiedAt:when,dynamicSecuringVerified:true};
  const path={planFingerprint:fingerprint,reviewerName:"QA test reviewer",singleStopDirectUnload:true,verifiedAt:when};
  return {plan,audit,p,securing,path};
}

it("separates only the uniform suffix beyond all freight; raw door readings are not erased",()=>{
  const input=[box("front",0,0,0,300,600,400),box("back",300,0,0,300,600,400)];
  const r=scanTransportGaps(input,container,0);
  expect(r).toMatchObject({complete:true,broadEndMm:1000,floorEndMm:1000,openPatchEndMm:1000,largestInternalMm:0,
    endBoundaries:{cargoRearX:600,doorPlaneX:1600,clearRearMm:1000,fixedHead:{largestMm:0},rearIntrusion:{largestMm:0}}});
  expect(transportWallScreenDepths(r)).toEqual({sideMm:0,endMm:0});
  expect(hasBlockingWallVoid(r)).toBe(false);
  expect(r.examples).toContainEqual(expect.objectContaining({endBoundary:"rear-door",distanceMm:1000,cargoRegionDepthMm:0}));
});

it("does not reclassify the opposite fixed head when cargo is mirrored",()=>{
  const r=scanTransportGaps([box("front",1000,0,0,300,600,400),box("door",1300,0,0,300,600,400)],{...container,loadingAccess:"rear"},0);
  expect(r.endBoundaries).toMatchObject({clearRearMm:0,fixedHead:{broadMm:1000,floorMm:1000,openPatchMm:1000}});
  expect(hasBlockingWallVoid(r)).toBe(true);
  expect(r.examples).toContainEqual(expect.objectContaining({endBoundary:"fixed-head",distanceMm:1000,cargoRegionDepthMm:1000}));
});

it.each([299,300,301])("keeps the original wall threshold for a rear-facing cargo-zone notch of %i mm",(length)=>{
  const r=scanTransportGaps([box("tall",0,0,0,400,600,700),box("low",400,0,0,length,600,200)],container,0);
  expect(r.endBoundaries).toMatchObject({clearRearMm:1200-length,rearIntrusion:{largestMm:length,openPatchMm:length}});
  expect(r.broadEndMm).toBeGreaterThan(300);
  expect(hasBlockingWallVoid(r)).toBe(length>=300);
});

it("combines adjoining aperture tiles inside cargo even if a broad door face already preempted the raw aperture search",()=>{
  const rows=[
    box("top-a",0,0,0,400,225,1000),box("top-b",0,225,0,420,225,1000),
    box("lower",430,0,0,570,450,600),
  ];
  const r=scanTransportGaps(rows,{...container,width:450},0);
  expect(r.largestInternalMm).toBe(30);
  expect(r.endBoundaries).toMatchObject({clearRearMm:600,
    rearIntrusion:{broadMm:0,floorMm:0,openPatchMm:580}});
  expect(hasBlockingWallVoid(r)).toBe(true);
});

it("keeps a side corridor that opens into a normal rear suffix blocked",()=>{
  const {plan,audit,p,securing,path}=fixture([0,300],300);
  const review=reviewPlan(plan,[p],audit,{securing,path});
  expect(review.transportGaps).toMatchObject({largestInternalMm:0,broadSideMm:300,endBoundaries:{clearRearMm:1000}});
  expect(review.checks.find(a=>a.id==="securing")).toMatchObject({state:"fail",model:"blocking-wall-void"});
  expect(evaluateReleasePolicy({result:plan,resultAudit:audit,planReview:review,dirty:false,hasPendingDimensionChanges:false,importingOrder:false}).canFormalRelease).toBe(false);
});

it("keeps an internal gap even when its cross-section opens into a door-connected side passage",()=>{
  const {plan,audit,p,securing,path}=fixture([0,475],400);
  const review=reviewPlan(plan,[p],audit,{securing,path});
  expect(review.transportGaps).toMatchObject({largestInternalMm:175,broadSideMm:200,endBoundaries:{clearRearMm:825}});
  expect(hasBlockingInternalCargoGap(review.transportGaps)).toBe(true);
  expect(hasBlockingWallVoid(review.transportGaps)).toBe(false);
  expect(review.checks.find(a=>a.id==="securing")).toMatchObject({state:"fail",model:"blocking-internal-cargo-gap"});
});

it("retains the previous conservative screen for unidentified, open, and legacy evidence",()=>{
  const input=[box("cargo",0,0,0,600,600,400)];
  const unclassified=scanTransportGaps(input,{length:1600,width:600},0);
  expect(unclassified.endBoundaries).toBeUndefined();
  expect(hasBlockingWallVoid(unclassified)).toBe(true);
  const known=scanTransportGaps(input,container,0);
  const legacy={...known,endBoundaries:undefined};
  expect(hasBlockingWallVoid(legacy)).toBe(true);
  const open=scanTransportGaps(input,{...container,loadingAccess:"open"},0);
  expect(open.endBoundaries).toBeUndefined();
  expect(open.closedWalls).toBe(false);
});

it("does not promote a pure door allowance without fresh site review, path and bearing checks",()=>{
  const {plan,audit,p,securing,path}=fixture([0,300]);
  const pre=reviewPlan(plan,[p],audit);
  expect(pre.transportGaps).toMatchObject({endBoundaries:{clearRearMm:1000}});
  expect(pre.checks.find(a=>a.id==="securing")).toMatchObject({state:"unverified",model:"box-face-gap-screen"});
  const evaluate=(review:typeof pre,reviewedPlan=plan,reviewedAudit=audit)=>evaluateReleasePolicy({result:reviewedPlan,resultAudit:reviewedAudit,planReview:review,dirty:false,hasPendingDimensionChanges:false,importingOrder:false});
  expect(evaluate(pre)).toMatchObject({canFormalRelease:false,draftStamp:"DRAFT_UNVERIFIED"});
  const changedReserve={...plan,container:{...plan.container,rearDoorClearanceMm:100}};
  expect(computePlanFingerprint(changedReserve)).not.toBe(computePlanFingerprint(plan));
  const late=reviewPlan(changedReserve,[p],auditPackingResult(changedReserve,[p]),{securing,path});
  expect(late.checks.find(a=>a.id==="securing")?.state).toBe("unverified");
  const fresh=reviewPlan(plan,[p],audit,{securing,path});
  expect(fresh.checks.find(a=>a.id==="securing")?.state).toBe("pass");
  // All physical sign-off data present here are explicitly synthetic test inputs.
  expect(fresh.checks.find(a=>a.id==="path")?.state).toBe("pass");
  expect(evaluate(fresh)).toMatchObject({canFormalRelease:true,draftStamp:"FORMAL_VALIDATED"});
});

it("leaves exclusion-unknown screening fail closed even when the observed suffix is pure",()=>{
  const {plan,p,securing}=fixture([0,300]);
  const withExclusion={...plan,container:{...plan.container,
    exclusions:[{id:"beam",name:"Unknown fixture",kind:"obstacle" as const,x:900,y:0,z:900,dx:50,dy:50,dz:50}]}};
  const audit=auditPackingResult(withExclusion,[p]);
  const review=reviewPlan(withExclusion,[p],audit,{securing:{...securing,planFingerprint:computePlanFingerprint(withExclusion)!}});
  expect(review.transportGaps).toMatchObject({complete:false,incompleteReason:"exclusions"});
  expect(review.checks.find(a=>a.id==="securing")).toMatchObject({state:"unverified",model:"incomplete-transport-gap-scan"});
});

function measuredFinal(input:ReturnType<typeof box>[],c:ContainerSpec=container){
  const r=scanTransportGaps(input,c,0);
  expect(r.endBoundaries).toBeDefined();
  r.endBoundaries!.heightProfile=profileRearDoor(input,r.endBoundaries!.doorPlaneX,300);
  return r;
}

it("accepts a normal whole-width two-height rear step only with a complete current profile",()=>{
  const input=[box("bottom",0,0,0,1000,600,400),box("top",0,0,400,380,600,400)];
  const r=measuredFinal(input);
  expect(r.broadEndMm).toBe(1220);
  expect(r.endBoundaries).toMatchObject({clearRearMm:600,rearIntrusion:{broadMm:620}});
  expect(screenedRearRecess(r.endBoundaries!)).toEqual({method:"same-height",mm:0});
  expect(hasBlockingWallVoid(r)).toBe(false);
  r.endBoundaries!.heightProfile!.screenRevision=undefined;
  expect(screenedRearRecess(r.endBoundaries!)).toEqual({method:"conservative",mm:620});
  expect(hasBlockingWallVoid(r)).toBe(true);
  r.endBoundaries!.heightProfile={complete:false};
  expect(hasBlockingWallVoid(r)).toBe(true);
});

it.each([299,300,301])("holds true same-height recesses at %i mm without masking a door-connected central corridor",(depth)=>{
  const input=[box("face",0,0,0,400,600,400),box("left",400,0,0,depth,100,400),box("right",400,500,0,depth,100,400)];
  const r=measuredFinal(input);
  expect(r.endBoundaries?.heightProfile).toMatchObject({largestContinuousRelativeRecessMm:depth,broadRelativeMm:0,floorRelativeMm:0});
  expect(transportWallScreenDepths(r)).toEqual({sideMm:0,endMm:depth});
  expect(hasBlockingWallVoid(r)).toBe(depth>=300);
  expect(hasBlockingInternalCargoGap(r)).toBe(true); // remains blocked even when the wall metric is 299
});

it("does not hide a fixed head void even if a complete rear profile qualifies",()=>{
  const r=measuredFinal([box("far",1000,0,0,600,600,400)]);
  expect(screenedRearRecess(r.endBoundaries!)).toEqual({method:"same-height",mm:0});
  expect(r.endBoundaries?.fixedHead.broadMm).toBe(1000);
  expect(hasBlockingWallVoid(r)).toBe(true);
});

it("preserves broad observed ordinary step data but rejects physically unsafe lengthwise gapping with current path and securing records",()=>{
  const {plan,audit,p,securing,path}=fixture([0,500]);
  const r=reviewPlan(plan,[p],audit,{securing,path});
  expect(r.transportGaps?.endBoundaries?.heightProfile).toMatchObject({complete:true,largestContinuousRelativeRecessMm:0});
  expect(r.checks.find(c=>c.id==="securing")).toMatchObject({state:"fail",model:"blocking-internal-cargo-gap"});
  expect(evaluateReleasePolicy({result:plan,resultAudit:audit,planReview:r,dirty:false,hasPendingDimensionChanges:false,importingOrder:false}).canFormalRelease).toBe(false);
});

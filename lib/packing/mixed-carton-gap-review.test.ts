import { describe,expect,it } from "vitest";
import { pack,restorePackingSnapshot } from "./engine";
import { offlineFieldHtml,customerReport } from "./field-report";
import { auditPackingResult } from "./result-audit";
import { computePlanFingerprint,evaluateReleasePolicy } from "./release-policy";
import { reviewPlan,type PlanReviewEvidence } from "./plan-review";
import { hasBlockingInternalCargoGap,hasBlockingWallVoid,reviewTransportGaps } from "./transport-gaps";
import type { PackingRequest, ProductInput } from "./types";
const carton:ProductInput={id:"box",sku:"BOX",name:"Carton",length:300,width:300,height:300,weight:10,quantity:2,
  priority:50,rotationPolicy:"fixed",stackable:false,maxStackLayers:0,maxTopLoadKg:0,color:"#116677"};
const cylinder:ProductInput={...carton,id:"shape",sku:"DRUM",name:"Cylinder",cargoShape:"cylinder",shapeAxis:"H",quantity:1};
const container={id:"test-rear",name:"Synthetic test",category:"container" as const,loadingAccess:"rear" as const,length:1500,width:600,height:320,doorHeight:320,doorWidth:600,maxWeight:100};
type Point=[number,number,number?];
function fixture(boxes:Point[],shape:Point|undefined,override:Partial<typeof container>={},body:ProductInput=cylinder){
  const products:ProductInput[]=[{...carton,quantity:boxes.length},...(shape?[body]:[])];
  const req:PackingRequest={workflow:"direct",mode:"mixed",strategy:"practical",clearance:0,container:{...container,...override},products};
  const seed=pack(req);let i=0;
  expect(seed.placements).toHaveLength(boxes.length+Number(!!shape));
  const plan=restorePackingSnapshot(req,{...seed,placements:seed.placements.map(b=>{
    const [x,y,z=0]=b.productId==="box"?boxes[i++]:shape!;return {...b,x,y,z};})});
  expect(plan.validation.valid).toBe(true);
  const audit=auditPackingResult(plan,products),fingerprint=computePlanFingerprint(plan)!;
  const when="2026-12-22T00:00:00Z";
  const evidence:PlanReviewEvidence={securing:{planFingerprint:fingerprint,reviewerName:"QA fixture",reviewerRole:"Synthetic only",
    methods:["lashing-straps"],ratedCapacityKg:100,standardRef:"Synthetic test, not site data",onSiteVerified:true,
    verifiedAt:when,dynamicSecuringVerified:true},path:{planFingerprint:fingerprint,reviewerName:"QA fixture",singleStopDirectUnload:true,verifiedAt:when}};
  const review=reviewPlan(plan,products,audit,evidence);
  return {plan,products,report:review.transportGaps!,review,audit,policy:evaluateReleasePolicy({result:plan,resultAudit:audit,planReview:review,dirty:false,hasPendingDimensionChanges:false,importingOrder:false})};
}
describe("ordinary carton witnesses in closed mixed-shape plans",()=>{
  it.each([149,150,300])("screens only a real unobstructed %i mm internal gap",gap=>{
    const f=fixture([[0,0],[300+gap,0]],[300,300],{width:550,doorWidth:550},{...cylinder,width:250});
    expect(f.report).toMatchObject({complete:false,largestInternalMm:gap});
    expect(hasBlockingInternalCargoGap(f.report)).toBe(gap>=150);
    expect(f.review.checks.find(x=>x.id==="securing")?.state).toBe(gap>=150?"fail":"unverified");
    expect(f.policy.canFormalRelease).toBe(false);expect(f.policy.canExportDraft).toBe(true);
  });
  it("detects two confirmed same-line 80mm gaps; removing one does not fabricate a cumulative violation",()=>{
    const f=fixture([[0,0],[380,0],[760,0]],[300,300]);
    expect(f.report).toMatchObject({complete:false,largestInternalMm:80,maxCumulativeMm:160});
    expect(f.review.checks.find(c=>c.id==="securing")?.model).toBe("blocking-internal-cargo-gap");
  });
  it("makes wide side and fixed-head openings blocking even when there is no space between cartons",()=>{
    const side=fixture([[0,0],[300,0]],[650,300],{width:900,doorWidth:900});
    const head=fixture([[320,0],[620,0]],[300,300]);
    for(const f of [side,head]){
      expect(f.report.largestInternalMm).toBe(0);
      expect(hasBlockingWallVoid(f.report)).toBe(true);
      expect(f.review.checks.find(c=>c.id==="securing")).toMatchObject({state:"fail",model:"blocking-wall-void"});
      expect(f.policy.canFormalRelease).toBe(false);
    }
  });
  it("never counts an obstructing curved body's full bounding box as an ordinary contact face",()=>{
    const f=fixture([[0,0],[600,0]],[300,0]);
    expect(f.report.largestInternalMm).toBe(0);
    // This arrangement still has an actual wide side gap, independent of its cylindrical neighbour.
    expect(f.review.checks.find(c=>c.id==="securing")?.model).toBe("blocking-wall-void");
  });
  it("only marks uncertain shapes unverified; a long clear rear suffix is not a fixed-head violation",()=>{
    const f=fixture([[0,0],[300,0]],[0,300],{width:590,doorWidth:590},{...cylinder,width:290});
    expect(hasBlockingWallVoid(f.report)).toBe(false);expect(hasBlockingInternalCargoGap(f.report)).toBe(false);
    expect(f.report).toMatchObject({complete:false,incompleteReason:"mixed-geometry",endBoundaries:{clearRearMm:900}});
    expect(f.policy).toMatchObject({canExportDraft:true,canFormalRelease:false,draftStamp:"DRAFT_UNVERIFIED"});
    expect(f.review.checks.find(c=>c.id==="securing")).toMatchObject({state:"unverified",model:"mixed-geometry-gap-review"});
  });
  it.each([149,150])("writes current clearance findings into both generated HTML reports (%i mm)",gap=>{
    const f=fixture([[0,0],[300+gap,0]],[300,300],{width:550,doorWidth:550},{...cylinder,width:250});
    const state=gap<150?"unverified":"fail";
    const offline=offlineFieldHtml(f.plan,f.products);
    const report=customerReport(f.plan,f.products,{language:"en",customer:"Fixture",order:"QA",currency:"USD",freight:null});
    for(const html of [offline,report]){
      expect(html).toContain(`data-review-check="securing" data-review-state="${state}"`);
      expect(html).not.toContain('data-review-check="securing" data-review-state="pass"');
    }
  });
  it("preserves the established all-carton threshold and rear-suffix rule",()=>{
    const f=fixture([[0,0],[300,0]],undefined,{width:300,doorWidth:300});
    expect(f.report).toMatchObject({complete:true,endBoundaries:{clearRearMm:900}});
    expect(f.policy.canFormalRelease).toBe(true);
  });
  it("does not mistake an interlocking U-cradle for a clear 200 mm ray",()=>{
    const u:ProductInput={...cylinder,id:"u",length:400,width:200,height:200,cargoShape:"u-profile",shapeWallRatio:.2,shapeWallHeightRatio:.2,
      stackable:true,maxStackLayers:5,maxTopLoadKg:100};
    const a:ProductInput={...carton,id:"a",length:100,width:200,height:100,quantity:1};
    const b:ProductInput={...a,id:"b",height:160};
    const products=[u,a,b],req:PackingRequest={workflow:"direct",mode:"mixed",strategy:"practical",clearance:0,
      container:{...container,length:800,width:200,height:300,doorWidth:200,doorHeight:300},products};
    const seed=pack(req);const plan=restorePackingSnapshot(req,{...seed,placements:seed.placements.map(q=>({...q,
      ...(q.productId==="u"?{x:0,y:0,z:0,layer:1}:q.productId==="a"?{x:150,y:0,z:40,layer:2}:{x:450,y:0,z:0,layer:1})}))});
    expect(plan.validation.valid).toBe(true);
    expect(reviewTransportGaps(plan)).toMatchObject({complete:false,incompleteReason:"mixed-geometry",largestInternalMm:0,examples:[]});
  });
});

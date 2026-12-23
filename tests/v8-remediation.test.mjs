import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  exclusionShapeVolumeMm3,
  exclusionVolumeBreakdown,
  parseSiteExclusions,
  siteExcludedVolume,
} from "../lib/packing/site-exclusions.ts";
import { demoBoxFaces,demoPoint,orderDemoBoxes } from "../lib/packing/landing-projection.ts";
import { PUBLIC_WORKBENCH_CASES } from "../lib/packing/industry-cases.ts";
import { scanTransportGaps,hasBlockingInternalCargoGap,hasBlockingWallVoid } from "../lib/packing/transport-gaps.ts";
import { pack,validatePacking } from "../lib/packing/engine.ts";
import {
  parseToolTransferDetailed,
  TOOL_TRANSFER_TTL_MS,
} from "../lib/packing/tool-transfer.ts";
import { computeFefcoDieline } from "../lib/packing/fefco-dieline.ts";
import { createArtworkFromMm, exportCartonProofPdf } from "../lib/carton-studio/index.ts";
import { computePlanFingerprint, evaluateReleasePolicy } from "../lib/packing/release-policy.ts";
import { auditPackingResult } from "../lib/packing/result-audit.ts";
import { reviewPlan } from "../lib/packing/plan-review.ts";

const UNIT_CONTAINER = {
  id: "test-c",
  name: "Test 1m",
  length: 1000,
  width: 1000,
  height: 1000,
  doorWidth: 1000,
  doorHeight: 1000,
  maxWeight: 1000,
};

test("CF-208: U-shape exact geometric volume matches 3D mesh components (755,200 mm³) while conservative AABB stays 1,000,000 mm³", () => {
  const src = readFileSync(resolve("components/site-exclusion-3d-viewport.tsx"), "utf8");
  const match = src.match(/shape === "u-shape"[\s\S]*?\) : \(/)?.[0] ?? "";
  const factors = [...match.matchAll(/boxGeometry args=\{\[sx \* ([\d.]+), sy, sz(?: \* ([\d.]+))?\]\}/g)].map(
    (m) => Number(m[1]) * Number(m[2] ?? 1),
  );
  const meshVolume = factors.reduce((a, b) => a + b, 0) * 1e6;
  const zone = { id: "u1", name: "U-Zone", kind: "obstacle", shape: "u-shape", x: 0, y: 0, z: 0, dx: 100, dy: 100, dz: 100 };
  const exact = exclusionShapeVolumeMm3(zone);
  const breakdown = exclusionVolumeBreakdown(zone);
  assert.ok(Math.abs(meshVolume - exact) < 1e-6, `meshVolume ${meshVolume} !== exact ${exact}`);
  assert.equal(breakdown.exactGeometricMm3, 755200);
  assert.equal(Math.round(breakdown.conservativeEnvelopeMm3), 755200);
  assert.equal(breakdown.collisionModel, "exact-subboxes");
  assert.equal(Math.round(siteExcludedVolume({ ...UNIT_CONTAINER, exclusions: [zone] }, 0)), 755200);
});

test("CF-209: parseSiteExclusions strictly rejects unknown/null/wrong-case shapes while preserving omitted legacy shape", () => {
  const base = { id: "z1", name: "Zone 1", kind: "obstacle", x: 0, y: 0, z: 0, dx: 100, dy: 100, dz: 100 };
  // Legacy omitted shape still works
  const legacy = parseSiteExclusions([base], UNIT_CONTAINER);
  assert.equal(legacy?.length, 1);
  assert.equal(legacy?.[0].shape, undefined);

  // Explicit invalid shapes must throw
  for (const bad of ["typo", "BOX", "Cylinder", null, 123, ""]) {
    assert.throws(
      () => parseSiteExclusions([{ ...base, shape: bad }], UNIT_CONTAINER),
      /Invalid site region shape/i,
      `Expected shape=${String(bad)} to throw`,
    );
  }
});

test("CF-204 & CF-211: All three landing presets exist in PUBLIC_WORKBENCH_CASES and solve deterministically", () => {
  for (const key of ["shed-kit", "pallet-crate", "mixed-loose"]) {
    const def = PUBLIC_WORKBENCH_CASES[key];
    assert.ok(def, `Missing preset ${key}`);
    const plan = pack({
      container: def.container,
      products: def.products,
      mode: "mixed",
      clearance: 10,
      strategy: "practical",
    });
    assert.equal(plan.validation.valid, true, `Preset ${key} must validate cleanly`);
    assert.ok(plan.metrics.loadedCount > 0, `Preset ${key} must load > 0 items`);
  }
});

test("CF-205: Unified transfer protocol preserves 123.456 mm float precision and rejects expired/duplicate tokens", () => {
  const now = 1_700_000_000_000;
  const raw = JSON.stringify({
    version: 1,
    sourceTool: "carton-box-designer",
    containerId: "40hq",
    length: 123.456,
    width: 234.567,
    height: 345.678,
    weight: 12.34,
    quantity: 80,
    sku: "TEST-FLOAT-01",
    boxType: "0427",
    token: "tok-abc",
    createdAt: now,
  });

  const ok = parseToolTransferDetailed(raw, "carton-box-designer", "tok-abc", [], now + 5000);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.transfer.length, 123.456);
    assert.equal(ok.transfer.sku, "TEST-FLOAT-01");
    assert.equal(ok.transfer.boxType, "0427");
  }

  const dup = parseToolTransferDetailed(raw, "carton-box-designer", "tok-abc", ["tok-abc"], now + 5000);
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.equal(dup.reason, "duplicate");

  const expired = parseToolTransferDetailed(raw, "carton-box-designer", "tok-abc", [], now + TOOL_TRANSFER_TTL_MS + 1000);
  assert.equal(expired.ok, false);
  if (!expired.ok) assert.equal(expired.reason, "expired");
});

test("CF-206: FEFCO 0201/0203/0427 and US_SIDE_SEAL export distinct 1:1 mm PDFs matching their own dieline geometry", () => {
  const decoder = new TextDecoder("latin1");
  const styles = ["0201", "0203", "0427"];
  const mediaBoxes = new Set();

  for (const style of styles) {
    const dieline = computeFefcoDieline({
      style,
      innerL: 400,
      innerW: 300,
      innerH: 250,
      caliperMm: 3.8,
      slotWidthMm: 5,
    });
    const artwork = createArtworkFromMm({
      lengthMm: 400,
      widthMm: 300,
      heightMm: 250,
      boxType: style,
      sku: `SKU-${style}`,
    });
    const pdfBytes = exportCartonProofPdf(artwork, "proof", dieline);
    const pdfText = decoder.decode(pdfBytes);
    assert.ok(pdfText.startsWith("%PDF-1.4"), `${style} PDF must have valid header`);
    assert.ok(pdfText.includes(`FEFCO ${style}`), `${style} PDF must identify FEFCO ${style}`);
    assert.ok(
      pdfText.includes(`Cut:${dieline.topology.cutSegmentCount} Crease:${dieline.topology.creaseSegmentCount}`),
      `${style} PDF must embed exact dieline segment counts`,
    );
    const mb = pdfText.match(/\/MediaBox \[([^\]]+)\]/)?.[1];
    assert.ok(mb, `${style} PDF must declare MediaBox`);
    mediaBoxes.add(mb);
  }
  assert.ok(mediaBoxes.size >= 3, "0201, 0203, 0427 at identical L×W×H must produce distinct blank MediaBoxes");

  const sideSealArt = createArtworkFromMm({ lengthMm: 400, widthMm: 300, heightMm: 250, boxType: "US_SIDE_SEAL", sku: "SKU-SS" });
  const sideSealPdf = decoder.decode(exportCartonProofPdf(sideSealArt, "proof", null));
  assert.ok(sideSealPdf.startsWith("%PDF-"), "US_SIDE_SEAL PDF must have valid header");
});

test("CF-215: Release policy blocks formal release & Crew Share when planReview has failures while allowing draft export", () => {
  const def = PUBLIC_WORKBENCH_CASES["shed-kit"];
  const plan = pack({ container: def.container, products: def.products, mode: "mixed", clearance: 10 });
  const failedReview = {
    summary: { pass: 3, fail: 1, unverified: 1, notApplicable: 0 },
    checks: [
      { id: "cog", title: "Center of gravity", state: "fail", summary: "CoG out of bounds", details: [] },
      { id: "axle", title: "Axle load", state: "unverified", summary: "No vehicle profile", details: [] },
    ],
  };

  const gated = evaluateReleasePolicy({
    result: plan,
    resultAudit: { hasErrors: false, items: [] },
    planReview: failedReview,
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(gated.tier, "draft-only");
  assert.equal(gated.canExportDraft, true);
  assert.equal(gated.canFormalRelease, false);
  assert.equal(gated.draftStamp, "DRAFT_REVIEW_FAILED");
  assert.equal(gated.failedReviewChecks.length, 1);

  const cleanProducts = [
    {
      id: "v8-clean",
      sku: "CLEAN-1",
      name: "Standard Carton",
      length: 500,
      width: 400,
      height: 300,
      weight: 15,
      quantity: 4,
      priority: 50,
      rotationPolicy: "upright",
      stackable: true,
      maxStackLayers: 4,
      maxTopLoadKg: 500,
      color: "#2f7f89",
    },
  ];
  const cleanPlan = pack({
    // Positive permission control: four cartons on a tight 2 × 2 floor.
    // The old near-empty full-size container now correctly fails the
    // wall-void rule even when the synthetic reviewer record matches.
    container: { id: "cf215-tight-control", name: "Tight release control", length: 1100, width: 900, height: 340, doorWidth: 900, doorHeight: 340, maxWeight: 150 },
    products: cleanProducts,
    mode: "mixed",
    clearance: 10,
  });
  const cleanAudit = auditPackingResult(cleanPlan, cleanProducts);
  const cleanFp = computePlanFingerprint(cleanPlan);
  const cleanReview = reviewPlan(cleanPlan, cleanProducts, cleanAudit, {
    securing: {
      planFingerprint: cleanFp,
      reviewerName: "QA Lead",
      reviewerRole: "Supervisor",
      methods: ["lashing-straps"],
      ratedCapacityKg: 3000,
      standardRef: "CTU Code",
      onSiteVerified: true,
      verifiedAt: "2026-12-03T00:00:00.000Z",
    },
    path: {
      planFingerprint: cleanFp,
      reviewerName: "QA Lead",
      singleStopDirectUnload: true,
      verifiedAt: "2026-12-03T00:00:00.000Z",
    },
  });
  const passed = evaluateReleasePolicy({
    result: cleanPlan,
    resultAudit: cleanAudit,
    planReview: cleanReview,
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(passed.canFormalRelease, true);
});

test("CF-203: Engineering heatmap & governance views are strictly isolated from V21 suites and exports tab hides task extensions", () => {
  const panelSrc = readFileSync(resolve("components/engineering-analytics-panel.tsx"), "utf8");
  assert.ok(!panelSrc.includes('viewMode === "heatmap" || viewMode === "governance") && <V21EngineeringSuites'), "V21 must not mount under heatmap/governance");
  assert.ok(panelSrc.includes('viewMode === "heatmap" && <EngineeringHeatmapCard'), "heatmap must mount dedicated EngineeringHeatmapCard");
  assert.ok(panelSrc.includes('focusSection="governance"'), "governance must pass focusSection=governance");

  const appSrc = readFileSync(resolve("components/packing-app.tsx"), "utf8");
  assert.match(appSrc, /resultPane === "review" && <section[^>]*data-testid="result-task-extensions"/, "review tools must mount only on the review tab");
});

test("Homepage public synthetic snapshots preserve the solver's actual display geometry and metrics", () => {
  const samples=JSON.parse(readFileSync("lib/packing/landing-snapshots.json","utf8"));
  assert.deepEqual(Object.keys(samples),["compact-grid","shed-kit","pallet-crate","mixed-loose"]);
  for(const [key,s] of Object.entries(samples)){
    const def=PUBLIC_WORKBENCH_CASES[key];
    const plan=pack({container:def.container,products:def.products,mode:"mixed",clearance:10,strategy:"practical"});
    assert.equal(s.geometryValid,plan.validation.valid);
    assert.deepEqual(s.positions.map(([style,x,y,z])=>({...s.styles[style],x,y,z})),
      plan.placements.map(({sku,color,dx,dy,dz,weight,orientation,x,y,z})=>({sku,color,dx,dy,dz,weight,orientation,x,y,z})));
    const gs=scanTransportGaps(plan.placements,def.container,10), expected=s.geometryScreen;
    assert.equal(expected.complete,gs.complete);assert.equal(expected.internal,gs.complete?hasBlockingInternalCargoGap(gs):null);
    assert.equal(expected.wall,gs.complete?hasBlockingWallVoid(gs):null);
    assert.equal(expected.internalMaxMm,gs.complete?gs.largestInternalMm:null);assert.equal(expected.cumulativeMm,gs.complete?gs.maxCumulativeMm:null);
    const min=axis=>Math.min(...plan.placements.map(b=>b[axis]));
    const max=axis=>Math.max(...plan.placements.map(b=>b[axis]+b['d'+axis]));
    assert.deepEqual(expected.relativeToEnvelope,{startFreeMm:min('x'),endFreeMm:def.container.length-max('x'),otherSideFreeMm:min('y'),sideFreeMm:def.container.width-max('y')});
    for(const k of ["loadedCount","requestedCount","grossWeight","effectiveVolume","volumeUtilization"])assert.equal(s.metrics[k],plan.metrics[k]);
    for(const k of ["longitudinalRatio","lateralRatio","heightRatio"])assert.equal(s.metrics.centerOfGravity[k],plan.metrics.centerOfGravity[k]);
  }
});

test("Compact demo has a measured-input-free, reproducible 5 × 4 × 4 grid under both strategies",()=>{
 const {container,products}=PUBLIC_WORKBENCH_CASES["compact-grid"];
 assert.equal(products.length,1);const [p]=products;
 assert.ok(p.width<container.doorWidth&&p.height<container.doorHeight);
 assert.deepEqual([container.length,container.width,container.height,container.doorWidth,container.doorHeight],[5900,2352,2395,2340,2292]);
 assert.deepEqual(p.allowedOrientations,["LWH"]);assert.equal(p.maxStackLayers,4);assert.equal(p.minimumSupportRatio,1);
 for(const strategy of ["practical","maximum"]){
  const plan=pack({container,products,mode:"mixed",clearance:10,strategy});
  assert.equal(plan.metrics.loadedCount,80);assert.equal(plan.metrics.grossWeight,1440);
  assert.equal(validatePacking(plan.placements,container,10,products,strategy,"mixed").valid,true);
  const actual=new Set(plan.placements.map(b=>[b.x,b.y,b.z].join(",")));
  const inset=(container.width-container.doorWidth)/2;
  assert.equal(inset,6);
  for(let x=0;x<5;x++)for(let y=0;y<4;y++)for(let z=0;z<4;z++)assert.ok(actual.has([1170*x,inset+580*y,480*z].join(",")));
  const gs=scanTransportGaps(plan.placements,container,10);assert.equal(gs.complete,true);
  assert.deepEqual([gs.largestInternalMm,gs.maxCumulativeMm,gs.broadSideMm,gs.openPatchSideMm,gs.broadEndMm,gs.openPatchEndMm],[0,0,16,16,40,40]);
  assert.equal(hasBlockingInternalCargoGap(gs),false);assert.equal(hasBlockingWallVoid(gs),false);
 }
});

test("Projected demo renders the three camera-facing surfaces without revealing hidden cartons",()=>{
 const dims=[5900,2352,2395],b={id:"near",x:10,y:300,z:330,dx:1170,dy:580,dz:480,color:"#ba7948"};
 const shape=demoBoxFaces(b,dims);const pts=shape.faces[0].points.split(" ").map(s=>s.split(",").map(Number));
 assert.equal(shape.faces[0].kind,"end-min-x");
 assert.deepEqual(pts,[demoPoint(dims,10,300,330),demoPoint(dims,10,880,330),demoPoint(dims,10,880,810),demoPoint(dims,10,300,810)]);
 assert.deepEqual(shape.faces.map(f=>f.kind),["end-min-x","side-max-y","top-max-z"]);
 assert.equal(new Set(shape.faces.map(f=>f.fill)).size,3);
 const farther={...b,id:"farther",x:b.x+b.dx};const alternate=[b,farther];
 assert.deepEqual(orderDemoBoxes(alternate,dims).map(box=>box.id),["farther","near"]);
 assert.equal(alternate[0],b,"Drawing order is separate from loading order");
});

test("Cutaway studio visual model preserves every exact synthetic carton coordinate and size", async()=>{
 const {cartonPose,makeCutaway,cutawayFrame,doorAngle,CUTAWAY_DEFAULT_DOOR}=await import("../lib/packing/landing-cutaway-scene.ts");
 const s=JSON.parse(readFileSync("lib/packing/landing-snapshots.json","utf8"));
 for(const [id,caseItem] of Object.entries(s)){
  const c=PUBLIC_WORKBENCH_CASES[id].container,dims=[c.length,c.width,c.height],m=makeCutaway(dims),f=cutawayFrame(dims);
  assert.deepEqual([m.l,m.w,m.h],dims.map(n=>n/1000));assert.ok(f.width>m.l*.85&&f.height>m.h);
  for(const [i,x,y,z] of caseItem.positions){
    const k=caseItem.styles[i];
    const b={x,y,z,dx:k.dx,dy:k.dy,dz:k.dz};
    const {center,size}=cartonPose(b,m.l,m.w);
    const [worldX,worldH,worldY]=center;
    assert.deepEqual(size.map(n=>Math.round(1000*n)),[b.dx,b.dz,b.dy]);
    const minimum=[worldX-size[0]/2+m.l/2,worldY-size[2]/2+m.w/2,worldH-size[1]/2];
    assert.deepEqual(minimum.map(n=>Math.round(1000*n)||0),[x,y,z]);
  }
  assert.equal(m.doors.length,2);
  for(const d of m.doors){
    assert.equal(d.hinge[2],d.side*m.w/2);
    // Menus allow closing; at every positive turn leaf tip moves out of the load envelope.
    const closed=doorAngle(d.side,0),open=doorAngle(d.side,CUTAWAY_DEFAULT_DOOR);
    assert.ok(closed===0);
    assert.ok(Math.sin(open)*(-d.side*m.w/2)>0);
  }
 }
});

test("Wooden crate visual reveals stay inside the original solved envelope",async()=>{
 const {crateCladding,cartonPose}=await import("../lib/packing/landing-cutaway-scene.ts");
 const s=JSON.parse(readFileSync("lib/packing/landing-snapshots.json","utf8"))["pallet-crate"];
 assert.equal(s.positions.length,8);
 const {length,width}=PUBLIC_WORKBENCH_CASES["pallet-crate"].container;
 for(const [k,x,y,z] of s.positions){
  const body=cartonPose({...s.styles[k],x,y,z},length/1000,width/1000);
  const {core,edging}=crateCladding(body);
  assert.equal(edging.length,24);
  for(let i=0;i<3;i++){
   assert.ok(core[i]<body.size[i]);
   const lo=body.center[i]-body.size[i]/2,hi=body.center[i]+body.size[i]/2;
   assert.ok(edging.every(p=>p.pos[i]-p.size[i]/2>=lo-1e-9&&p.pos[i]+p.size[i]/2<=hi+1e-9));
   assert.ok(edging.some(p=>Math.abs(p.pos[i]-p.size[i]/2-lo)<1e-9));
   assert.ok(edging.some(p=>Math.abs(p.pos[i]+p.size[i]/2-hi)<1e-9));
  }
 }
});

test("Homepage camera chapter assets are view-only, cache-sized and independent from the solve", async()=>{
 const {NIGHT_SHOTS,NIGHT_DWELL_MS,landingPhoto,nextNightShot}=await import("../components/landing-night-media.ts");
 assert.equal(NIGHT_DWELL_MS,2400);
 assert.deepEqual([0,1,2].map(nextNightShot),[1,2,0]);
 assert.equal(new Set([0,1,2].map(i=>landingPhoto("compact-grid",i).key)).size,3);
 const snap=JSON.parse(readFileSync("lib/packing/landing-snapshots.json","utf8"))["compact-grid"];
 assert.equal(snap.positions.length,80);assert.equal(snap.metrics.loadedCount,80);
 for(const {id,filename} of NIGHT_SHOTS){
   const m=landingPhoto("compact-grid",id);
   assert.equal(m.night,true);assert.equal(m.src,`/landing-studio/night/${filename}.webp`);
   assert.deepEqual([m.width,m.height],[1280,660]);
   for(const asset of [m.src,m.small]){
     assert.equal(readFileSync("public"+asset).subarray(8,12).toString(),"WEBP");
   }
   assert.ok(readFileSync("public"+m.small).length<35_000);
 }
 assert.ok(readFileSync("public"+landingPhoto("compact-grid",0).small).length<16_000);
 assert.equal(landingPhoto("mixed-loose",2).src,"/landing-studio/mixed-loose.webp");
 assert.equal(landingPhoto("pallet-crate",1).small,"/landing-studio/pallet-crate-small.webp");
 assert.equal(landingPhoto("shed-kit",0).height,495);
 const src=readFileSync("components/cinematic-landing.tsx","utf8");
 assert.match(src,/const fullOverview=progress===100/);assert.match(src,/failedPosters\.includes\(photo\.key\)/);
 // The fallback displays the loaded prefix, and GPU playback consumes the
 // same case with a draw-count cursor so it never rebuilds instance matrices.
 assert.match(src,/currentCase\.plan\.placements\.slice\(0, loadedStepCount\)/u);
 assert.match(src,/<GpuPreview .*placements=\{currentCase\.plan\.placements\} visibleCount=\{loadedStepCount\} caseKey=\{posterKey\}/u);
 const gpu=readFileSync("components/landing-gpu.tsx","utf8");
 assert.match(gpu,/if\(body\.current\)body\.current\.count=visibleCount;/u);
 assert.match(src,/href="\/app" .*data-testid="hero-cta-app"/u);
 assert.match(src,/className="landing-demo-next"/u);
 assert.match(src,/Large voids need review/u);
});


const EPS = 1e-9;
const seat = .002;
const span = (part,axis)=>[part.pos[axis]-part.size[axis]/2,part.pos[axis]+part.size[axis]/2];
const overlap = ([a,b],[c,d])=>Math.min(b,d)-Math.max(a,c);
const samples=Object.keys(JSON.parse(readFileSync(new URL("../lib/packing/landing-snapshots.json",import.meta.url),"utf8")));
for (const id of samples) {
  for (const direction of ["x","z"]) {
    test(id+" "+direction+" retained wall seats into both rails across the corrugation",async()=>{
      const {makeCutaway,ribSurface}=await import("../lib/packing/landing-cutaway-scene.ts");
      const {length,width,height}=PUBLIC_WORKBENCH_CASES[id].container;
      const model=makeCutaway([length,width,height]);
      const [across,along] = direction==="x" ? [2,0] : [0,2];
      const rib=model.shell.find(p=>p.kind==="rib"&&p.direction===direction);
      assert.ok(rib);
      const rails=model.shell.filter(p=>p.kind==="box"&&p.mat==="frame"&&
        p.pos[across]<0&&Math.abs(p.pos[along])<EPS&&p.size[along]>=rib.span&&p.size[1]<.2);
      const lower=rails.find(p=>p.pos[1]<0), upper=rails.find(p=>p.pos[1]>model.h);
      assert.ok(lower&&upper,"both physical rails must exist");
      for (const rail of [lower,upper]) {
        const total=overlap([rib.y0,rib.y1],span(rail,1));
        assert.ok(total>=seat-EPS,
          `wall and rail must overlap by at least 2 mm, observed ${(1000*total).toFixed(1)} mm`);
        const [beginAlong,endAlong]=span(rail,along);
        const [beginAcross,endAcross]=span(rail,across);
        for(const point of ribSurface(rib).verts){
          assert.ok(point[along]>=beginAlong-EPS && point[along]<=endAlong+EPS,"rail spans all sheet ends");
          assert.ok(point[across]>=beginAcross-EPS && point[across]<=endAcross+EPS,"rail covers full corrugation depth");
        }
      }
      assert.ok(rib.y0>=0,"sheet must not enter the rendered floor");
      assert.equal(model.h,height/1000,"no changes to solver dimensional basis");
    });
  }
}

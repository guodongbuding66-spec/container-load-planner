import {describe, expect, it} from "vitest";
import {auditPackingResult} from "./result-audit";
import {unratedStackBases} from "./unit-stacking";
import {auditAccess} from "./access";
import {restorePackingSnapshot} from "./engine";
import {PUBLIC_WORKBENCH_CASES} from "./industry-cases";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {palletizeThenPack} from "./palletize";
import {CONTAINER_PRESETS} from "./presets";
import {allocateFleet,optimizeFleetTail,reviewFleet} from "./fleet";
import {validateFleet} from "./fleet-validation";
import type {PackingRequest, PalletBuildOptions, ProductInput} from "./types";

// Synthetic identifiers; two kits and two narrow products, each using a
// different deck. Four full units fit the interior but exceed the rear opening.
function fixture(): PackingRequest {
  const grid = PUBLIC_WORKBENCH_CASES["compact-grid"];
  const carton = (id: string, length: number, width: number, height: number, weight: number, quantity = 50): ProductInput =>
    ({...grid.products[0], id, sku: id, name: id, length, width, height, weight, quantity,
      setCode: id[0], unitsPerSet: 1, maxStackLayers: 0, allowedOrientations: undefined});
  const config = (length: number, width: number, maxCargoHeight: number) =>
    ({...DEFAULT_PALLET_BUILD.config, length, width, maxCargoHeight, unitStacking: {enabled: true, maxLayers: 0}});
  const extra = (id: string, productIds: string[], length: number, width: number, height: number) =>
    ({id, productIds, config: config(length, width, height), maxPallets: 200, cartonLimit: 4, stackLayers: 1, maxTopLoadKg: 0});
  const palletBuild: PalletBuildOptions = {...DEFAULT_PALLET_BUILD, config: config(1870, 1470, 310), maxPallets: 200,
    primaryRule: {maxPallets: 200, productIds: ["a1", "a2", "a3"], cartonLimit: 3},
    additionalSpecs: [extra("s2", ["b1", "b2"], 1850, 1100, 500), extra("s3", ["c"], 1270, 660, 440),
      extra("s4", ["d"], 1540, 660, 440)]};
  return {mode: "mixed", strategy: "practical", workflow: "palletized", container: grid.container, clearance: 10,
    loadingRules: {cargoOrder: "auto", layout: "deep-first", search: "smart", supportByType: {carton: 1}},
    practicalTargetUtilization: .805, palletBuild,
    products: [
      carton("a1", 1810, 530, 150, 24), carton("a2", 1230, 560, 310, 35), carton("a3", 1870, 380, 190, 34),
      carton("b1", 1270, 550, 250, 39), carton("b2", 1850, 550, 170, 31),
      carton("c", 1270, 660, 110, 21), carton("d", 1540, 660, 110, 29, 30),
    ]};
}

function solve(q: PackingRequest) {
  const build = q.palletBuild!;
  return palletizeThenPack(q, build.config, build.mix, build.maxPallets, build);
}

describe("whole pallet straight rear entry", () => {
  it.each(["practical", "maximum"] as const)("fits complete sets and pallet envelopes under %s", strategy => {
    const request = {...fixture(), strategy};
    const {plan, prepared, loadedPallets, unloadedPallets} = solve(request);
    expect(prepared).toHaveLength(96);
    expect([loadedPallets, unloadedPallets]).toEqual([23, 73]);
    expect(plan.summaries.map(s => s.loaded)).toEqual([1, 1, 1, 2, 2, 50, 30]);
    expect(plan.metrics).toMatchObject({requestedCount: 330, loadedCount: 87, grossWeight: 2728});
    expect(plan.metrics.centerOfGravity.balanced).toBe(true);
    expect(plan.summaries.reduce((n, s) => n + s.unloaded, 0)).toBe(243);
    for (const p of plan.pallets!) {
      expect(p.y).toBeGreaterThanOrEqual(6);
      expect(p.y + p.dy).toBeLessThanOrEqual(2326);
      const cargo = plan.placements.filter(b => b.palletIds?.includes(p.id));
      expect(cargo.length).toBeGreaterThan(0);
      expect(Math.max(...cargo.map(b => b.z + b.dz))).toBeLessThanOrEqual(2282);
    }
    expect(plan.validation.valid).toBe(true);
    const review = auditAccess(plan);
    expect(review.valid).toBe(true);
    expect(review.complete).toBe(false); // No delivery stops were provided.
    expect(review.issues.every(i => i.reason === "unassigned")).toBe(true);
    const restored = restorePackingSnapshot(request, plan);
    expect(restored.validation.valid && auditAccess(restored).valid).toBe(true);
    expect(restored.summaries).toEqual(plan.summaries);
  });

  it("centres a narrow single-row remainder without splitting its kits", () => {
    const request=fixture();
    request.products.forEach((p,i)=>{p.quantity=i<3?3:0;});
    const {plan}=solve(request);
    expect(plan.metrics.loadedCount).toBe(9);
    expect(plan.metrics.centerOfGravity.balanced).toBe(true);
    expect(auditAccess(plan).valid).toBe(true);
  });

  it("turns an intact kit row even when the original longitudinal layout clears the door", () => {
    const request=fixture();
    request.products.forEach((p,i)=>{p.quantity=i<3?4:0;});
    const {plan}=solve(request);
    expect(plan.metrics.loadedCount).toBe(12);
    expect(plan.pallets).toHaveLength(4);
    expect(plan.pallets!.every(p=>p.orientation==="WLH" && p.z===0)).toBe(true);
    for(const p of plan.pallets!){
      expect(plan.placements.filter(b=>b.palletIds?.includes(p.id)).map(b=>b.productId).sort()).toEqual(["a1","a2","a3"]);
    }
    expect(auditAccess(plan).valid).toBe(true);
    expect(plan.metrics.centerOfGravity.balanced).toBe(true);
    // No apparent saving when the turn is disallowed or clearance is short.
    request.palletBuild!.config.layout="long";
    expect(solve(request).plan.metrics.loadedCount).toBe(9);
    request.palletBuild!.config.layout="auto";
    request.clearance=11;
    expect(solve(request).plan.metrics.loadedCount).toBe(9);
  });

  it("finishes a stack with a short tail under the door and observes residual top load including tare",()=>{
    const request=fixture();
    request.products.forEach(p=>{p.quantity=p.id==="c"?14:0;});
    request.container={...request.container,length:1290,width:700,doorWidth:680};
    const {plan}=solve(request);
    expect(plan.metrics.loadedCount).toBe(14);
    expect(plan.pallets!.map(p=>p.z).sort((a,b)=>a-b)).toEqual([0,584,1168,1752]);
    const last=plan.pallets!.find(p=>p.z===1752)!;
    expect(plan.placements.filter(b=>b.palletIds?.includes(last.id))).toHaveLength(2);
    expect(auditAccess(plan).valid).toBe(true);
    expect(unratedStackBases(plan)).toHaveLength(3);
    const ratedCartons=request.products.map(p=>({...p,maxTopLoadKg:1000}));
    const review=auditPackingResult(plan,ratedCartons).checks.find(c=>c.id==="strength");
    expect(review?.state).toBe("unverified");
    expect(review?.items).toEqual(expect.arrayContaining(unratedStackBases(plan)));
    // One full upper unit weighs 4*21+25=109. Two full + one tail weigh
    // 285; a 218 kg ceiling admits only two full upper units at most.
    const config=request.palletBuild!.additionalSpecs![1].config;
    config.unitStacking={enabled:true,maxLayers:4,maxTopLoadKg:218};
    const limited=solve(request).plan;
    expect(unratedStackBases(limited)).toEqual([]);
    expect(limited.metrics.loadedCount).toBeLessThanOrEqual(12);
    expect(limited.pallets!.length).toBeLessThanOrEqual(3);
    expect(auditAccess(limited).valid).toBe(true);
    config.unitStacking={enabled:false,maxLayers:0};
    expect(solve(request).plan.pallets).toHaveLength(1);
  });

  it("loads later delivery stops at the nose and replays earlier stops first",()=>{
    const request=fixture();
    request.products.forEach((p,i)=>{p.quantity=i<3?1:i<5?2:0;});
    request.delivery=Object.fromEntries(request.products.map(p=>[p.id,
      {customer:"",destination:"",stop:p.id.startsWith("a")?1:2}]));
    const {plan}=solve(request);
    expect(plan.metrics.loadedCount).toBe(7);
    const review=auditAccess(plan);
    expect(review.valid).toBe(true);
    expect(review.complete).toBe(true);
    expect(review.order).toHaveLength(2);
    expect(review.order[0].x).toBeGreaterThan(review.order[1].x);
    expect(plan.placements[0].productId.startsWith("b")).toBe(true);
    expect(plan.placements.at(-1)!.productId.startsWith("a")).toBe(true);
    expect(auditAccess(restorePackingSnapshot(request,plan)).valid).toBe(true);
  });

  it.each(["40gp","40hq"])("replays the original 96 units across a balanced %s fleet",id=>{
    const request=fixture();
    const container=CONTAINER_PRESETS.find(c=>c.id===id)!;
    const options=[{container,cost:0,available:10}];
    const result=allocateFleet(request,options,10,"count");
    expect(validateFleet(request,result,options,10).valid).toBe(true);
    expect(result.complete).toBe(true);
    expect(result.loads.length).toBeLessThanOrEqual(9);
    expect(result.loads.reduce((n,l)=>n+l.plan.metrics.loadedCount,0)).toBe(330);
    expect(result.loads.reduce((n,l)=>n+l.plan.pallets!.length,0)).toBe(96);
    expect(reviewFleet(result)).toMatchObject({pathIssues:0,unassigned:96,balanceWarnings:0,pathUnverified:0});
    for(const {plan} of result.loads){
      const counts=plan.summaries.map(s=>s.loaded);
      expect(counts[0]).toBe(counts[1]);
      expect(counts[1]).toBe(counts[2]);
      expect(counts[3]).toBe(counts[4]);
    }
  });

  it("shrinks a fully delivered tail without a freight quote, never a locked or more expensive one",()=>{
    const request=fixture();
    request.products.forEach((p,i)=>{p.quantity=i<3?3:0;});
    const large={container:CONTAINER_PRESETS.find(c=>c.id==="40gp")!,cost:0,available:1};
    const small={container:request.container,cost:0,available:1};
    const start=allocateFleet(request,[large],1,"count");
    const reduced=optimizeFleetTail(request,start,[large,small],"count");
    expect(reduced.loads[0].plan.container.id).toBe(small.container.id);
    expect(allocateFleet(request,[large,small],1,"count").loads[0].plan.container.id).toBe(small.container.id);
    expect(reduced.complete&&auditAccess(reduced.loads[0].plan).valid).toBe(true);
    expect(reduced.loads[0].plan.placements).toHaveLength(9);
    expect(start.loads[0].plan.container.id).toBe(large.container.id);
    const locked={...start,loads:start.loads.map(l=>({...l,frozen:{selection:"ordered" as const}}))};
    expect(optimizeFleetTail(request,locked,[large,small],"count")).toBe(locked);
    expect(optimizeFleetTail(request,start,[large,{...small,cost:200}],"count")).toBe(start);
  });

  it("preserves explicitly prioritized kits and reports unresolved door conflicts", () => {
    const request = fixture();
    for (const product of request.products) if (product.setCode === "a") product.priority = 100;
    const {plan} = solve(request);
    expect(plan.summaries.slice(0, 3).map(s => s.loaded)).toEqual([3, 3, 3]);
    expect(plan.validation.valid).toBe(true);
    expect(auditAccess(plan).issues.some(i => i.reason === "door")).toBe(true);
  });

  it("does not silently override a specified cargo order", () => {
    const request = fixture();
    request.loadingRules!.cargoOrder = "large-first";
    const {plan} = solve(request);
    expect(plan.summaries.slice(0, 3).map(s => s.loaded)).toEqual([3, 3, 3]);
    expect(plan.loadingRules?.cargoOrder).toBe("large-first");
  });
});

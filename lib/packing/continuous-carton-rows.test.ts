import { expect, it } from "vitest";
import { auditAccess } from "./access";
import { verifyPackingOracle } from "./benchmark-oracle";
import { DEMO_PRODUCTS } from "./demo-order";
import { packLoadingWorkflow } from "./pack-loading";
import { reviewPlan } from "./plan-review";
import { CONTAINER_PRESETS } from "./presets";
import { hasBlockingInternalCargoGap, hasBlockingWallVoid, reviewTransportGaps, transportWallScreenDepths } from "./transport-gaps";
import type { PackingRequest } from "./types";

const request:PackingRequest={container:CONTAINER_PRESETS[2],products:DEMO_PRODUCTS,clearance:10,
  workflow:"direct",mode:"mixed",strategy:"practical",loadingRules:{layout:"auto",search:"smart",cargoOrder:"auto"}};

it("replans actual 144-carton direct demo: each row retained, zero intervening voids, door clearance, balanced mass, no shipment sign-off",()=>{
  const plan=packLoadingWorkflow(request);
  const counts=request.products.map(p=>plan.placements.filter(b=>b.productId===p.id).length);
  expect(counts).toEqual([30,66,48]);
  expect(plan.metrics.grossWeight).toBe(4611);
  expect(plan.validation.valid).toBe(true);
  expect(verifyPackingOracle(plan,request)).toMatchObject({passed:true,collisions:0,oobCount:0,floatingCount:0});
  expect(plan.metrics.executionComplexity).toMatchObject({maxOrientationsPerSku:1,partialSupportCount:0,tippedCartonCount:0});
  expect(plan.metrics.centerOfGravity.balanced).toBe(true);
  const g=reviewTransportGaps(plan)!;
  expect(g.complete).toBe(true);
  expect([g.largestInternalMm,g.maxCumulativeMm]).toEqual([0,0]);
  expect(transportWallScreenDepths(g)).toEqual({sideMm:155,endMm:10});
  expect(hasBlockingWallVoid(g)||hasBlockingInternalCargoGap(g)).toBe(false);
  expect(auditAccess(plan).issues).toEqual([]);
  expect(reviewPlan(plan,request.products).checks.map(c=>[c.id,c.state])).toEqual([
    ["data","pass"],["geometry","pass"],["bearing","unverified"],["path","pass"],["securing","unverified"]]);
});

it("does not silently rearrange a multi-stop order into the single-stop demonstration solution",()=>{
  const multi={...request,products:DEMO_PRODUCTS.map((p,i)=>({...p,orderLine:{...p.orderLine!,stop:i+1}}))};
  const plan=packLoadingWorkflow(multi), gaps=reviewTransportGaps(plan)!;
  expect(plan.delivery && Object.values(plan.delivery).map(d=>d.stop)).toEqual([1,2,3]);
  expect(plan.metrics.loadedCount).toBe(144);
  expect(hasBlockingInternalCargoGap(gaps)).toBe(true);
  expect(reviewPlan(plan,multi.products).checks.find(c=>c.id==="securing")?.state).toBe("fail");
});

import { describe, expect, it } from "vitest";
import { DEMO_PRODUCTS } from "./demo-order";
import { calculateReverseCounts, recommendedPracticalTarget } from "./engine";
import { packLoadingWorkflow } from "./pack-loading";
import { reviewPlan } from "./plan-review";
import { CONTAINER_PRESETS } from "./presets";
import { TRANSPORT_PRESETS } from "./transport-library";
import { reviewTransportGaps, transportWallScreenDepths } from "./transport-gaps";
import type { PackingRequest } from "./types";

describe("rear clearance of the built-in workbench freight containers", () => {
  it.each(CONTAINER_PRESETS)("keeps the default $id consistent with the vehicle picker", (preset) => {
    expect(preset).toMatchObject({ category: "container", loadingAccess: "rear" });
    expect(TRANSPORT_PRESETS.find(p => p.id === preset.id)).toMatchObject(preset);
  });
  it("does not report the upper 3962 mm clear rear suffix of the 260-carton SHED-101 order as a fixed wall void", () => {
    const container = { ...CONTAINER_PRESETS[2] };
    const request: PackingRequest = { container, products: [DEMO_PRODUCTS[0]], workflow: "single-capacity",
      mode: "single", strategy: "practical", clearance: 10, practicalTargetUtilization: recommendedPracticalTarget(container) };
    const limit = calculateReverseCounts(request, .85, .90).recommendedTotal;
    expect(limit).toBe(260);
    const plan = packLoadingWorkflow({ ...request, singleCartonLimit: limit });
    expect(plan.placements).toHaveLength(260);
    const g = reviewTransportGaps(plan)!;
    expect(g.complete).toBe(true);
    expect(g.largestInternalMm).toBe(0);
    expect(g.endBoundaries?.clearRearMm).toBe(242);
    expect(g.endBoundaries?.heightProfile?.bands).toContainEqual({ z0: 2340, z1: 2520, cargoRearX: 8060, clearRearMm: 3962 });
    expect(transportWallScreenDepths(g)).toEqual({ sideMm: 140, endMm: 10 });
    expect(reviewPlan(plan,request.products).checks.find(c => c.id === "securing")?.state).toBe("unverified");
    // An ID or outline alone does not establish the door on a custom or historical space.
    const unknown = { ...plan, container: { ...plan.container, category: undefined, loadingAccess: undefined } };
    const historical = reviewTransportGaps(unknown)!;
    expect(historical.endBoundaries).toBeUndefined();
    expect(transportWallScreenDepths(historical).endMm).toBe(3962);
    expect(reviewPlan(unknown,request.products).checks.find(c=>c.id==="securing")?.state).toBe("fail");
  }, 20000);
});

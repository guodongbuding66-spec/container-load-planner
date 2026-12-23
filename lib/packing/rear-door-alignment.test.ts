import {describe, expect, it} from "vitest";
import {auditAccess} from "./access";
import {pack, restorePackingSnapshot, validatePacking} from "./engine";
import {PUBLIC_WORKBENCH_CASES} from "./industry-cases";
import type {PackingRequest} from "./types";

const order: PackingRequest = {
  ...PUBLIC_WORKBENCH_CASES["compact-grid"],
  mode: "mixed", workflow: "direct", strategy: "practical", clearance: 10,
};

describe("fresh rear door alignment", () => {
  it.each(["practical", "maximum"] as const)("moves the 80-carton grid intact in %s", strategy => {
    const request = {...order, strategy};
    const plan = pack(request);
    expect(plan.validation.valid).toBe(true);
    expect(plan.metrics.loadedCount).toBe(80);
    expect([...new Set(plan.placements.map(b => b.y))]).toEqual([6, 586, 1166, 1746]);
    expect(plan.metrics.centerOfGravity.lateralRatio).toBeCloseTo(.5, 10);
    expect(validatePacking(plan.placements, order.container, 10, order.products, strategy, "mixed").valid).toBe(true);
    expect(auditAccess(plan).issues.filter(i => i.reason !== "unassigned")).toEqual([]);

    // Replaying archived coordinates must still expose the historical error.
    const original = plan.placements.map(b => ({...b, y: b.y - 6}));
    const saved = restorePackingSnapshot(request, {strategy, placements: original});
    expect(saved.placements.map(b => b.y)).toEqual(original.map(b => b.y));
    const issues = auditAccess(saved).issues.filter(i => i.reason === "door");
    for (const phase of ["load", "unload"]) expect(issues.filter(i => i.phase === phase)).toHaveLength(20);
  });

  it("uses the actual inset even for fractional, nonstandard widths", () => {
    const plan = pack({...order, container: {...order.container, width: 2367}});
    expect(Math.min(...plan.placements.map(b => b.y))).toBe(13.5);
    expect(auditAccess(plan).valid).toBe(true);
  });

  it("keeps a direct, prebuilt pallet intact including its base and weight", () => {
    const pallet = {...order.products[0], cargoType: "pallet" as const, palletBaseHeight: 144,
      length: 1270, width: 660, height: 584, quantity: 3, weight: 109, stackable: false};
    const plan = pack({...order, products: [pallet]});
    expect(plan.validation.valid).toBe(true);
    expect(plan.metrics.grossWeight).toBe(327);
    expect(plan.placements).toHaveLength(3);
    expect(plan.placements.every(b => b.y >= 6 && b.dz === 584 && b.z === 0)).toBe(true);
    expect(plan.cargoDetails?.[pallet.id].palletBaseHeight).toBe(144);
    expect(auditAccess(plan).valid).toBe(true);
  });

  it("keeps the full order and reports conflicts if no common shift exists", () => {
    const plan = pack({...order, container: {...order.container, doorWidth: 2339}});
    expect(plan.metrics.loadedCount).toBe(80);
    expect(plan.validation.valid).toBe(true);
    expect(auditAccess(plan).issues.some(i => i.reason === "door")).toBe(true);
  });

  it("does not shift an open load or hide a height conflict", () => {
    const open = pack({...order, container: {...order.container, loadingAccess: "open"}});
    expect(Math.min(...open.placements.map(b => b.y))).toBe(0);
    expect(auditAccess(open).valid).toBe(true);
    const low = pack({...order, container: {...order.container, doorHeight: 1900}});
    expect(auditAccess(low).issues.some(i => i.reason === "door")).toBe(true);
  });
});

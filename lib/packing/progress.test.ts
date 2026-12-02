import { describe, expect, it } from "vitest";
import { buildPalletPlaybackSteps, packingCapacityPrefixes, palletStepIndexForCount, summarizePackingProgress } from "./progress";
import type { PackingResult, PlacedBox } from "./types";

function box(id: string, setNumber: number, setItemNumber: number): PlacedBox {
  return {
    id,
    productId: setItemNumber === 1 ? "a" : "b",
    sku: setItemNumber === 1 ? "A" : "B",
    name: "测试箱",
    color: "#2f7f89",
    x: 0,
    y: 0,
    z: 0,
    dx: 100,
    dy: 100,
    dz: 100,
    weight: 1,
    orientation: "L×W×H",
    layer: 1,
    setCode: "KIT",
    setNumber,
    setItemNumber,
  };
}

const result = {
  mode: "single",
  placements: [box("a-1", 1, 1), box("a-2", 2, 1), box("b-1", 1, 2), box("b-2", 2, 2)],
  setSummaries: [{ setCode: "KIT", loadedSets: 2, cartonsPerSet: 2 }],
} as PackingResult;

describe("packing progress", () => {
  it("accumulates actual shape volume and fixture-inclusive weight in loading order",()=>{
    const r={...result,summaries:[{productId:'a',loaded:2,loadedVolume:600000},{productId:'b',loaded:2,loadedVolume:200000}]} as PackingResult;
    const totals=packingCapacityPrefixes(r);
    expect(totals.volumes).toEqual([0,300000,600000,700000,800000]);
    expect(totals.weights).toEqual([0,1,2,3,4]);
  });
  it("uses completed sets as the primary count without losing carton-level loading order", () => {
    expect(summarizePackingProgress(result, 2)).toMatchObject({
      isSetMode: true,
      visibleCartons: 2,
      totalCartons: 4,
      completedSets: 0,
      totalSets: 2,
      currentSetNumber: 2,
      currentSetItemNumber: 1,
      currentSetCartons: 2,
    });
    expect(summarizePackingProgress(result, 3)).toMatchObject({
      completedSets: 1,
      currentSetNumber: 1,
      currentSetItemNumber: 2,
    });
    expect(summarizePackingProgress(result, 4)).toMatchObject({
      completedSets: 2,
      totalSets: 2,
      visibleCartons: 4,
      totalCartons: 4,
    });
  });

  it("groups palletized placements into whole pallet-by-pallet playback steps", () => {
    const p1a = { ...box("p1-1", 1, 1), palletIds: ["pal-1"] };
    const p1b = { ...box("p1-2", 1, 2), palletIds: ["pal-1"] };
    const p2a = { ...box("p2-1", 2, 1), palletIds: ["pal-2"] };
    const p2b = { ...box("p2-2", 2, 2), palletIds: ["pal-2"] };
    const p2c = { ...box("p2-3", 2, 3), palletIds: ["pal-2"] };
    const loose = { ...box("l-1", 3, 1), palletIds: undefined };
    const palletizedResult = {
      ...result,
      workflow: "palletized",
      pallets: [
        { id: "pal-1", presetId: "eu", name: "托盘 #1", x: 0, y: 0, z: 0, dx: 1200, dy: 800, dz: 144, weight: 25, maxLoad: 1500, orientation: "LWH" },
        { id: "pal-2", presetId: "eu", name: "托盘 #2", x: 1200, y: 0, z: 0, dx: 1200, dy: 800, dz: 144, weight: 25, maxLoad: 1500, orientation: "LWH" },
      ],
      placements: [p1a, p1b, p2a, p2b, p2c, loose],
    } as unknown as PackingResult;

    const plan = buildPalletPlaybackSteps(palletizedResult);
    expect(plan.isPalletMode).toBe(true);
    expect(plan.totalPallets).toBe(2);
    expect(plan.steps).toHaveLength(3);
    expect(plan.steps[0]).toMatchObject({ kind: "pallet", palletId: "pal-1", cartonCount: 2, visibleCount: 2 });
    expect(plan.steps[1]).toMatchObject({ kind: "pallet", palletId: "pal-2", cartonCount: 3, visibleCount: 5 });
    expect(plan.steps[2]).toMatchObject({ kind: "loose", cartonCount: 1, visibleCount: 6 });
    expect(palletStepIndexForCount(plan, 0)).toBe(0);
    expect(palletStepIndexForCount(plan, 2)).toBe(1);
    expect(palletStepIndexForCount(plan, 5)).toBe(2);
    expect(palletStepIndexForCount(plan, 6)).toBe(3);
  });
});

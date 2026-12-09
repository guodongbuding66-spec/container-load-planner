import { expect, it } from "vitest";
import { calculateCbmManifest, type CbmLine } from "./cbm-manifest";

const cartons: CbmLine = { length: 100, width: 50, height: 40, unit: "cm", cartons: 10, weightPerCartonKg: 20 };
it("reproduces the 2 cubic metre checklist example", () => {
  const result = calculateCbmManifest([cartons], 6000)!;
  expect(result.volumeM3).toBe(2);
  expect(result.actualKg).toBe(200);
  expect(result.chargeableKg).toBeCloseTo(333.333333);
});
it("totals mixed units and bases the theoretical charge on the totals", () => {
  const result = calculateCbmManifest([cartons, { ...cartons, unit: "in", length: 10, width: 10, height: 10, cartons: 1, weightPerCartonKg: 250 }], 6000)!;
  expect(result.volumeM3).toBeCloseTo(2.016387064);
  expect(result.cartons).toBe(11);
  expect(result.actualKg).toBe(450);
  expect(result.chargeableKg).toBe(450);
});
it.each([0, -1, 1.2, Infinity, NaN])("rejects %s cartons without passing a partial subtotal", count => {
  expect(calculateCbmManifest([cartons, { ...cartons, cartons: count }], 6000)).toBeNull();
});
it("requires a real divisor", () => {
  expect(calculateCbmManifest([cartons], 0)).toBeNull();
});

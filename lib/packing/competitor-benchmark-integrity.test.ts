import { describe, expect, it, vi } from "vitest";
import { evaluateCompetitorSubmission, runCargoFitCompetitorBaseline, type CompetitorBenchmarkScenario, type CompetitorSubmission } from "./competitor-benchmark-harness";
import * as benchmark from "./public-benchmarks";
import type { PlacedBox, ProductInput } from "./types";

const sku: ProductInput = {
  id: "a", sku: "A", name: "Carton A", length: 100, width: 100, height: 100,
  weight: 10, quantity: 3, priority: 50, rotationPolicy: "any", stackable: true,
  maxStackLayers: 0, maxTopLoadKg: 100, color: "#336699",
};
const scenario: CompetitorBenchmarkScenario = {
  scenarioId: "integrity-1", title: "Independent benchmark accounting",
  timeBudgetMs: 1000, clearanceMm: 0,
  container: { id: "c", name: "Test", length: 1000, width: 1000, height: 1000,
    doorWidth: 1000, doorHeight: 1000, maxWeight: 25 },
  products: [sku, { ...sku, id: "b", sku: "B" }],
};
function box(id: string, x: number, z = 0, productId = "a"): PlacedBox {
  return { id, productId, sku: productId.toUpperCase(), name: "Carton",
    color: "#336699", x, y: 0, z, dx: 100, dy: 100, dz: 100, weight: 10,
    orientation: "LWH", layer: 1 };
}
function submission(placements: PlacedBox[], elapsedMs = 10): CompetitorSubmission {
  return { software: "Custom", softwareVersion: "test", scenarioId: scenario.scenarioId,
    elapsedMs, placements };
}
describe("competitor benchmark integrity", () => {
  it("accounts for every imported SKU instead of the seed solution", () => {
    const result = evaluateCompetitorSubmission(scenario, submission([box("1",0), box("2",100,0,"b")]));
    expect(result.quantityConservationErrors).toBe(0);
    expect(result.hardConstraintsPassed).toBe(true);
  });
  it("fails an unsupported floating box", () => {
    const result = evaluateCompetitorSubmission(scenario, submission([box("1",0,300)]));
    expect(result.unsupportedViolations).toBe(1);
    expect(result.hardConstraintsPassed).toBe(false);
  });
  it("fails imported payload overload using submitted weight", () => {
    const result = evaluateCompetitorSubmission(scenario, submission([box("1",0),box("2",100),box("3",200)]));
    expect(result.engineeringRuleViolations).toBeGreaterThan(0);
    expect(result.hardConstraintsPassed).toBe(false);
  });
  it("does not pass robustness when elapsed time exceeds the requested budget", () => {
    const result = evaluateCompetitorSubmission(scenario, submission([box("1",0)],1001));
    expect(result.hardConstraintsPassed).toBe(true);
    expect(result.largeScaleRobustnessPassed).toBe(false);
  });
  it("rejects mismatched scenarios, unknown products and non-finite coordinates", () => {
    expect(() => evaluateCompetitorSubmission(scenario, {...submission([]), scenarioId:"different"})).toThrow();
    expect(() => evaluateCompetitorSubmission(scenario, submission([box("1",0,0,"unknown")]))).toThrow();
    expect(() => evaluateCompetitorSubmission(scenario, submission([box("1",NaN)]))).toThrow();
  });
  it("does not let a later passing run erase an earlier failure", () => {
    const pass = { collisions:0, oobCount:0, floatingCount:0, weightOverLimit:false, conservationErrors:0, kitIntegrityErrors:0, passed:true };
    const spy = vi.spyOn(benchmark,"verifyPackingOracle").mockReturnValueOnce({...pass,floatingCount:1,passed:false}).mockReturnValue(pass);
    try {
      const result = runCargoFitCompetitorBaseline(scenario,2);
      expect(spy).toHaveBeenCalledTimes(2);
      expect(result.unsupportedViolations).toBe(1);
      expect(result.hardConstraintsPassed).toBe(false);
    } finally { spy.mockRestore(); }
  });
});

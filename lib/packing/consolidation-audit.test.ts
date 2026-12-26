import { describe, expect, it } from "vitest";
import { compareMix, mixCompare, type MixInput, type MixLine, type MixPlan } from "./consolidation";
import { mixWords } from "./mix-copy";
import { CONTAINER_PRESETS, SAMPLE_PRODUCTS } from "./presets";
import { SUPPORTED_LANGUAGES } from "./ui-registry";

// One-lane loads make the expected assignments independently checkable by hand.
function lane(metres: number) {
  return {
    ...CONTAINER_PRESETS[0], id: `lane-${metres}`, length: metres * 1000,
    width: 1000, height: 1000, doorWidth: 1000, doorHeight: 1000,
  };
}

function cargo(id: string, quantity = 1, length = 1000, edits: Partial<MixLine> = {}): MixLine {
  return {
    product: {
      ...SAMPLE_PRODUCTS[0], id, sku: id, length, width: 1000, height: 1000,
      quantity, weight: 100, priority: 50, rotationPolicy: "fixed",
    },
    required: true, extra: false, group: "", handling: "inherit", stop: 0, loose: quantity,
    ...edits,
  };
}

function order(lines: MixLine[], rates: [number, number][], limit = 1): MixInput {
  const options = rates.map(([metres, rate]) => ({ container: lane(metres), rate }));
  return {
    scope: "all", lines, options, limit,
    request: {
      container: options[0].container, clearance: 0, mode: "mixed",
      workflow: "direct", strategy: "maximum", products: lines.map(l => l.product),
    },
  };
}

function verifyPhysicalCounts(input: MixInput, plan: MixPlan) {
  const boxes = plan.loads.flatMap(l => l.plan.placements);
  expect(plan.loads.length).toBeLessThanOrEqual(input.limit);
  expect(plan.loads.every(l => l.plan.validation.valid)).toBe(true);
  for (const [i, line] of input.lines.entries()) {
    const count = boxes.filter(b => b.productId === line.product.id).length;
    expect(plan.left[i]).toBeGreaterThanOrEqual(0);
    expect(count + plan.left[i]).toBe(line.product.quantity);
  }
  for (const group of new Set(input.lines.map(l => l.group).filter(Boolean))) {
    const members = input.lines.filter(l => l.group === group);
    const counts = plan.loads.map(l => l.plan.placements.filter(
      b => members.some(m => m.product.id === b.productId),
    ).length).filter(Boolean);
    if (counts.length) expect(counts).toEqual([members.reduce((n, m) => n + m.product.quantity, 0)]);
  }
}

describe("consolidation cross-checks", () => {
  it("keeps unassigned stops visible without using their count as a freight penalty", () => {
    const q = order([cargo("A", 4)], [[2, 90], [4, 230]], 2);
    const plans = compareMix(q).plans;
    const [cheapest] = plans.slice().sort((a, b) => mixCompare("money", a, b));
    expect(cheapest.freight).toBe(180);
    expect(cheapest.unknown).toBe(2);
    expect(cheapest.loads.every(l => l.route === "unknown" && l.routeReason === "unassigned")).toBe(true);
    expect(plans.slice().sort((a, b) => mixCompare("space", a, b))[0].loads).toHaveLength(1);
    verifyPhysicalCounts(q, cheapest);
  });

  it("does not rank a six-load quote ahead of an equal single-load quote due to rounding", () => {
    const q = order([cargo("A", 12)], [[2, 99.99], [12, 599.94]], 6);
    const plans = compareMix(q).plans.sort((a, b) => mixCompare("money", a, b));
    expect(plans[0].loads).toHaveLength(1);
    expect(plans[0].freight).toBe(599.94);
    expect(plans.find(plan => plan.loads.length === 6)?.freight).toBe(599.94);
  });

  it("projects the narrow door onto both side walls without widening the opening", () => {
    const row = cargo("door", 2, 1000, { stop: 1 });
    const q = order([row], [[2, 50]]);
    q.options[0].container.doorWidth = 900;
    row.product.width = 900;
    const [best] = compareMix(q).plans;
    expect(best.loads[0].route).toBe("ok");
    expect(best.loads[0].plan.placements.map(b => b.y)).toEqual([50, 50]);
    verifyPhysicalCounts(q, best);
    row.product.width = 901;
    expect(() => compareMix(q)).toThrow("none");
  });

  it("finds the cheapest pair of different vehicles regardless of quote order", () => {
    const quotes: [number, number][] = [[2, 80], [3, 120], [4, 200]];
    for (const rates of [quotes, quotes.slice().reverse()]) {
      const q = order([cargo("A", 5)], rates, 2);
      const [best] = compareMix(q).plans.sort((a, b) => mixCompare("money", a, b));
      expect(best.missing).toBe(0);
      expect(best.freight).toBe(200);
      expect(best.loads.map(l => l.plan.container.length).sort()).toEqual([2000, 3000]);
      verifyPhysicalCounts(q, best);
    }
  });

  it("keeps a feasible optional group when another group would fragment", () => {
    const q = order([
      cargo("base"),
      cargo("too-many", 3, 500, { group: "B", required: false, extra: true }),
      cargo("fits", 2, 500, { group: "C", required: false, extra: true }),
    ], [[2, 50]]);
    q.scope = "fill";
    const plans = compareMix(q).plans;
    const [best] = plans.sort((a, b) => mixCompare("space", a, b));
    expect(best.left).toEqual([0, 3, 0]);
    expect(best.utilization).toBeCloseTo(1);
    for (const plan of plans) verifyPhysicalCounts(q, plan);
  });

  it("can choose a complete optional group over a single ungrouped carton", () => {
    const q = order([
      cargo("C", 1, 1000, { required: false }),
      cargo("A", 1, 1000, { required: false, group: "pair" }),
      cargo("B", 1, 1000, { required: false, group: "pair" }),
    ], [[2, 50]]);
    const plans = compareMix(q).plans;
    expect(plans.sort((a, b) => mixCompare("space", a, b))[0].left).toEqual([1, 0, 0]);
    for (const plan of plans) verifyPhysicalCounts(q, plan);
  });

  it("fills around intact groups on both vehicles even when SKU labels repeat", () => {
    const q = order([
      cargo("A", 2, 1000, { group: "A" }),
      cargo("B", 2, 1000, { group: "B" }),
      cargo("C", 2),
    ], [[3, 80]], 2);
    q.lines[1].product.sku = q.lines[0].product.sku;
    const plans = compareMix(q).plans;
    expect(plans.sort((a, b) => mixCompare("space", a, b))[0].left).toEqual([0, 0, 0]);
    for (const plan of plans) verifyPhysicalCounts(q, plan);
  });

  it("keeps a required first delivery at the door ahead of an optional second delivery", () => {
    const q = order([
      cargo("first", 1, 1000, { stop: 1 }),
      cargo("later", 1, 1000, { stop: 2, extra: true, required: false }),
    ], [[2, 50]]);
    q.scope = "fill";
    const [best] = compareMix(q).plans.sort((a, b) => mixCompare("handling", a, b));
    expect(best.left).toEqual([0, 0]);
    expect(best.loads[0].route).toBe("ok");
    expect(best.loads[0].plan.placements.find(b => b.productId === "first")?.x).toBe(1000);
    verifyPhysicalCounts(q, best);
  });

  it("keeps interruption, route and input diagnostics localized and distinct", () => {
    for (const { code } of SUPPORTED_LANGUAGES) {
      const t = mixWords(code);
      const messages = [t.failed, t.invalid, t.none, t.kit, t.blocked, t.unknown, t.unassigned, t.clearRate];
      expect(new Set(messages).size, code).toBe(messages.length);
      if (code !== "en") expect(messages, code).not.toContain(mixWords("en").clearRate);
    }
    expect(mixWords("zh").failed).toContain("重试");
    expect(mixWords("en").failed).toMatch(/retry/i);
  });
});

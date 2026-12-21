import { describe, expect, it } from "vitest";
import { canCopyCurrentContainerCartons, compareAnnualContainerFreight, comparisonCartonsFromPlan, formatFreightCents, parseFreightRate } from "./annual-freight-comparison";

const scenario = {
  unit: "cartons" as const, currency: "USD" as const,
  annualQuantity: 1000, originalQuantityPerContainer: 100, revisedQuantityPerContainer: 125,
  originalRateCents: BigInt(250050), revisedRateCents: BigInt(250050),
};

describe("annual full container freight comparison", () => {
  it("rounds each required container count up, before multiplying separately quoted rates", () => {
    const out = compareAnnualContainerFreight({ ...scenario, annualQuantity: 1001, revisedRateCents: BigInt(260050) });
    expect(out).toEqual({
      originalContainers: BigInt(11), revisedContainers: BigInt(9),
      originalCostCents: BigInt(2750550), revisedCostCents: BigInt(2340450), differenceCents: BigInt(410100),
    });
  });

  it("gains, loses and breaks even under explicitly entered costs", () => {
    expect(compareAnnualContainerFreight(scenario)?.differenceCents).toBe(BigInt(500100));
    expect(compareAnnualContainerFreight({ ...scenario, revisedRateCents: BigInt(350050) })?.differenceCents).toBe(BigInt(-299900));
    expect(compareAnnualContainerFreight({ ...scenario, revisedQuantityPerContainer: 100 })?.differenceCents).toBe(BigInt(0));
    expect(compareAnnualContainerFreight({ ...scenario, revisedQuantityPerContainer: 100, revisedRateCents: BigInt(260050) })?.differenceCents).toBe(BigInt(-100000));
    expect(compareAnnualContainerFreight({ ...scenario, originalRateCents: BigInt(0), revisedRateCents: BigInt(0) })?.differenceCents).toBe(BigInt(0));
  });

  it("uses the same chosen quantity unit throughout, never assuming missing values", () => {
    expect(compareAnnualContainerFreight({ ...scenario, unit: "sets" })).toEqual(compareAnnualContainerFreight(scenario));
    for (const field of Object.keys(scenario) as (keyof typeof scenario)[]) {
      expect(compareAnnualContainerFreight({ ...scenario, [field]: null })).toBeNull();
    }
    for (const count of [0, -1, Infinity, NaN, 1.2, 1000000001]) {
      expect(compareAnnualContainerFreight({ ...scenario, revisedQuantityPerContainer: count })).toBeNull();
    }
    expect(compareAnnualContainerFreight({ ...scenario, revisedRateCents: BigInt(-1) })).toBeNull();
  });

  it("allows only actual positive carton counts from valid plans", () => {
    expect(comparisonCartonsFromPlan(true, 144)).toBe(144);
    expect(comparisonCartonsFromPlan(false, 144)).toBeNull();
    expect(comparisonCartonsFromPlan(true, 0)).toBeNull();
    expect(comparisonCartonsFromPlan(true, Infinity)).toBeNull();
  });

  it("keeps keyboard decimals and cents exact, including Arabic, without accepting grouping", () => {
    for (const [input, locale] of [["2500.50", "en"], ["2500,50", "de"], ["٢٥٠٠٫٥٠", "ar"]]) {
      expect(parseFreightRate(input, locale)).toBe(BigInt(250050));
    }
    for (const [input, locale] of [["2.500,50", "de"], ["2,500.50", "en"], ["٢٬٥٠٠٫٥٠", "ar"], ["-1", "en"], ["", "zh"], ["0.001", "en"]]) {
      expect(parseFreightRate(input, locale)).toBeNull();
    }
    expect(parseFreightRate("0.1", "en")).toBe(BigInt(10));
    expect(parseFreightRate("0.00", "en")).toBe(BigInt(0));
    expect(parseFreightRate("999999999999.99", "en")).toBe(BigInt("99999999999999"));
    expect(parseFreightRate("1000000000000.00", "en")).toBeNull();
  });

  it("never loses a cent beyond safe double magnitudes and keeps the sign below one unit", () => {
    const out = compareAnnualContainerFreight({ ...scenario, annualQuantity: 1000000000, originalQuantityPerContainer: 1,
      originalRateCents: BigInt("99999999999999"), revisedRateCents: BigInt(0) });
    expect(out?.originalCostCents).toBe(BigInt("99999999999999000000000"));
    expect(formatFreightCents(BigInt(-1), "USD", "en")).toBe("-USD 0.01");
    expect(formatFreightCents(BigInt("900719925474099301"), "EUR", "de")).toBe("9.007.199.254.740.993,01 EUR");
    expect(formatFreightCents(BigInt(-1), "USD", "ar-u-nu-arab")).toContain("٠٫٠١");
  });
});

it("does not avoid a paid container for partial demand, and handles an exact full container", () => {
  for (const annualQuantity of [1,100]) {
    const result = compareAnnualContainerFreight({...scenario, annualQuantity, revisedRateCents: BigInt(260050)});
    expect(result?.originalContainers).toBe(BigInt(1));
    expect(result?.revisedContainers).toBe(BigInt(1));
    expect(result?.differenceCents).toBe(BigInt(-10000));
  }
});


it("allows classic implicit-category container presets, not other spaces or non-cartons", () => {
  for (const id of ["20gp","40gp","40hq"]) {
    expect(canCopyCurrentContainerCartons(true, {id}, [{}])).toBe(true);
  }
  expect(canCopyCurrentContainerCartons(true, {id:"custom-unknown"}, [{}])).toBe(false);
  expect(canCopyCurrentContainerCartons(true, {id:"custom-1",category:"container"}, [{cargoType:"carton",cargoShape:"box"}])).toBe(true);
  for (const category of ["truck", "pallet", "other"] as const) {
    expect(canCopyCurrentContainerCartons(true, {id:"40hq",category}, [{}])).toBe(false);
  }
  expect(canCopyCurrentContainerCartons(true, {id:"custom-1",category:"container"}, [{},{cargoType:"crate"}])).toBe(false);
  expect(canCopyCurrentContainerCartons(true, {id:"custom-1",category:"container"}, [{cargoType:"carton",cargoShape:"cylinder"}])).toBe(false);
  expect(canCopyCurrentContainerCartons(false, {id:"40hq",category:"container"}, [{}])).toBe(false);
  expect(canCopyCurrentContainerCartons(true, {id:"custom-1",category:"container"}, [])).toBe(false);
});

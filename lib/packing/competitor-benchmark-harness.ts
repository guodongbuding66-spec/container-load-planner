import { packLoadingWorkflow } from "./pack-loading";
import { verifyPackingOracle } from "./benchmark-oracle";
import { validateBenchmarkScenario, volumeUpperBoundRatio, summarizeBenchmarkChecks, type CompetitorBenchmarkScenario, type TwelveMetricScorecard } from "./benchmark-integrity";
export * from "./benchmark-integrity";
import type { PackingRequest, PackingResult } from "./types";

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

/**
 * Evaluates CargoFit itself on a standardized competitor scenario across multiple repeat runs
 * (default 3 repeats) to measure all 12 metrics objectively.
 */
export function runCargoFitCompetitorBaseline(
  scenario: CompetitorBenchmarkScenario,
  repeatRuns = 3,
): TwelveMetricScorecard {
  const req: PackingRequest = {
    container: scenario.container,
    products: scenario.products,
    mode: "mixed",
    strategy: "maximum",
    clearance: scenario.clearanceMm,
  };

  validateBenchmarkScenario(scenario);
  if (!Number.isInteger(repeatRuns) || repeatRuns < 1 || repeatRuns > 10) throw new Error("Invalid benchmark repeat count");
  const checks: ReturnType<typeof verifyPackingOracle>[] = [];
  let allValid = true;
  const latencies: number[] = [];
  const utils: number[] = [];
  let lastResult: PackingResult | null = null;

  const runs = Math.max(1, Math.min(10, repeatRuns));
  for (let r = 0; r < runs; r++) {
    const t0 = performance.now();
    const res = packLoadingWorkflow(req);
    latencies.push(performance.now() - t0);
    utils.push(res.metrics.volumeUtilization * 100);
    checks.push(verifyPackingOracle(res, req));
    allValid = allValid && res.validation.valid;
    lastResult = res;
  }

  const res = lastResult!;
  const oracle = summarizeBenchmarkChecks(checks);
  const sortedLat = [...latencies].sort((a, b) => a - b);
  const variancePct = utils.length > 1 ? Number((Math.max(...utils) - Math.min(...utils)).toFixed(3)) : 0;

  const containerVol = scenario.container.length * scenario.container.width * scenario.container.height;
  const ratioToUpper = volumeUpperBoundRatio(scenario,res.metrics.volumeUtilization*containerVol);
  const engineeringViolations = (oracle.weightOverLimit ? 1 : 0) + oracle.kitIntegrityErrors;
  const hardPassed = allValid && oracle.passed;

  return {
    software: "CargoFit",
    softwareVersion: res.engineVersion,
    scenarioId: scenario.scenarioId,
    overlapCount: oracle.collisions,
    outOfBoundsCount: oracle.oobCount,
    quantityConservationErrors: oracle.conservationErrors,
    unsupportedViolations: oracle.floatingCount,
    engineeringRuleViolations: engineeringViolations,
    volumeUtilizationPct: Number((res.metrics.volumeUtilization * 100).toFixed(2)),
    fieldErrorCalibrationStatus: "待导入 ≥100 份独立工厂实装样本验证（目标 ±3%，不作未验证承诺）",
    stabilityVariancePct: runs>1 ? variancePct : null,
    latencyP50Ms: percentile(sortedLat, 50),
    latencyP95Ms: percentile(sortedLat, 95),
    latencyP99Ms: percentile(sortedLat, 99),
    theoreticalUpperBoundRatioPct: ratioToUpper,
    largeScaleRobustnessPassed: null,
    timingBudgetPassed: latencies.every(ms=>ms<=scenario.timeBudgetMs),
    repeatCount:runs,loadedCount:res.metrics.loadedCount,requestedCount:scenario.products.reduce((s,p)=>s+p.quantity,0),coverage:"aabb-and-basic-support",
    fieldExecutabilityStatus: "待现场装柜班组实装复核；未证明轴荷或固缚合规",
    hardConstraintsPassed: hardPassed,
  };
}

/**
 * Exports a unified CSV + JSON benchmark packet so external commercial tools
 * (EasyCargo, Goodloading, CargoWiz, Cargo-Planner) receive identical inputs.
 */
export function exportCompetitorBenchmarkPacket(scenario: CompetitorBenchmarkScenario): {
  json: string;
  csv: string;
} {
  const header = "SKU,Name,Length_mm,Width_mm,Height_mm,Weight_kg,Quantity,KeepUpright,Fragile,MaxTopLoad_kg,DeliveryStop";
  const rows = scenario.products.map((p) =>
    [
      p.sku,
      `"${p.name.replace(/"/g, '""')}"`,
      p.length,
      p.width,
      p.height,
      p.weight,
      p.quantity,
      p.rotationPolicy !== "any" ? "YES" : "NO",
      !p.stackable || p.maxTopLoadKg === 0 ? "YES" : "NO",
      p.maxTopLoadKg ?? "",
      "",
    ].join(","),
  );
  return {
    json: JSON.stringify(
      {
        schema: "cargofit-competitor-benchmark-v1",
        targetCompetitors: ["CargoFit", "EasyCargo", "Goodloading", "CargoWiz", "Cargo-Planner"],
        ...scenario,
      },
      null,
      2,
    ),
    csv: [header, ...rows].join("\n"),
  };
}

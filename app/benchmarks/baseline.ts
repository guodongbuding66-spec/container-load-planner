import { buildPublicBenchmarkSuite, runPublicBenchmarkSuite, verifyPackingOracle } from "../../lib/packing/public-benchmarks";
import { INDUSTRY_CASES } from "../../lib/packing/industry-cases";
import { packLoadingWorkflow } from "../../lib/packing/pack-loading";
import { runCargoFitCompetitorBaseline } from "../../lib/packing/competitor-benchmark-harness";
import { BUILD_METADATA } from "../../lib/packing/version-meta";

function evaluateIndustryCases() {
  return INDUSTRY_CASES.map((ic) => {
    const req = {
      mode: "mixed" as const,
      workflow: "direct" as const,
      strategy: "maximum" as const,
      clearance: 0,
      container: ic.container,
      products: ic.products,
    };
    const res = packLoadingWorkflow(req);
    const oracle = verifyPackingOracle(res, req);
    return {
      id: ic.id,
      industry: ic.industry,
      title: ic.title,
      titleEn: ic.titleEn,
      containerName: ic.container.name,
      loadedCount: res.metrics.loadedCount,
      volumeUtilPct: Number((res.metrics.volumeUtilization * 100).toFixed(2)),
      grossWeightKg: Number(res.metrics.grossWeight.toFixed(1)),
      provenance: ic.provenance,
      source: ic.source,
      notes: ic.notes,
      notesEn: ic.notesEn,
      oraclePassed: oracle.passed && res.validation.valid,
      collisions: oracle.collisions,
      oob: oracle.oobCount,
    };
  });
}

export function buildBenchmarkBaseline() {
  const leadIndustryCase = INDUSTRY_CASES[0];
  const competitorScenario = {
    scenarioId: "cargofit-public-std-01",
    title: leadIndustryCase.titleEn,
    timeBudgetMs: 5000,
    container: leadIndustryCase.container,
    products: leadIndustryCase.products,
    clearanceMm: 0,
    notes: `Public reproducible CargoFit v${BUILD_METADATA.appVersion} benchmark scenario`,
  };
  return {
    brAndExtremeSummary: runPublicBenchmarkSuite(buildPublicBenchmarkSuite(12, 20261130), "maximum"),
    industryRows: evaluateIndustryCases(),
    competitorScenario,
    cargoFitScorecard: runCargoFitCompetitorBaseline(competitorScenario),
  };
}

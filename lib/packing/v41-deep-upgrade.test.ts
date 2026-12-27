import { describe, expect, it } from "vitest";
import packageMetadata from "../../package.json";
import {
  PROFESSIONAL_COMPUTE_MODES,
  repackWithMinimalPerturbation,
  runCompetitiveSolverSuite,
} from "./optimality-proof";
import {
  buildIndustrialIrregularMesh,
  generatePackagingWorkstationPlan,
  runThreeTierMeshCollisionCheck,
  type FefcoCode,
  type IndustrialIrregularKind,
} from "./packaging-engineering-v2";
import {
  generateFullCargoSecuringPlan,
  runHeatmapAutoRebalance,
} from "./transport-safety-v2";
import {
  generateShipmentExportDocument,
  SHIPMENT_EXPORT_KIT_SPECS,
} from "./v4-ai-trade-engine";
import {
  buildPublicBenchmarkSuite,
  runPublicBenchmarkSuite,
  verifyPackingOracle,
} from "./public-benchmarks";
import { packLoadingWorkflow } from "./pack-loading";
import { CONTAINER_PRESETS } from "./presets";
import { SUPPORTED_LANGUAGES, translateLocaleFromEnglish } from "./ui-locales";
import { BUILD_METADATA } from "./version-meta";
import { prepareUiLanguage } from "./ui-supplement";
import type { PackingRequest, ProductInput } from "./types";

const container40Hq =
  CONTAINER_PRESETS.find((c) => c.id.includes("40hq") || c.name.includes("40HQ")) ??
  CONTAINER_PRESETS[0];

const sampleProducts: ProductInput[] = [
  {
    id: "sku-heavy",
    sku: "STEEL-01",
    name: "Heavy Steel Panel",
    length: 1200,
    width: 600,
    height: 360,
    weight: 42,
    quantity: 35,
    priority: 1,
    rotationPolicy: "upright",
    stackable: true,
    maxStackLayers: 6,
    color: "#2563eb",
  },
  {
    id: "sku-light",
    sku: "FOAM-02",
    name: "Light Trim Box",
    length: 600,
    width: 400,
    height: 300,
    weight: 10,
    quantity: 40,
    priority: 2,
    rotationPolicy: "any",
    stackable: true,
    maxStackLayers: 10,
    color: "#10b981",
  },
];

const baseRequest: PackingRequest = {
  mode: "mixed",
  workflow: "direct",
  strategy: "maximum",
  container: container40Hq,
  clearance: 0,
  products: sampleProducts,
};

describe("CargoFit v4.1.0 Deep Upgrade Verification (All 10 Source Gaps)", () => {
  it("Gap 1: runs true 6-way heterogeneous solver race wired to hybrid-solver with custom budget & checkpoint pause/resume", () => {
    expect(BUILD_METADATA.appVersion).toBe(packageMetadata.version);
    expect(PROFESSIONAL_COMPUTE_MODES).toHaveLength(5);

    const pausedReport = runCompetitiveSolverSuite(baseRequest, {
      mode: "custom",
      seed: 101,
      customBudgetMs: 6000,
      maxSolversThisStep: 3,
    });
    expect(pausedReport.paused).toBe(true);
    expect(pausedReport.competitorsRun.length).toBe(3);
    expect(pausedReport.checkpoint.remainingSolvers.length).toBe(3);

    const resumed = runCompetitiveSolverSuite(baseRequest, {
      resumeFromCheckpoint: pausedReport.checkpoint,
      customBudgetMs: 12000,
    });
    expect(resumed.resumedFromCheckpoint).toBe(true);
    expect(resumed.paused).toBe(false);
    expect(resumed.competitorsRun.length).toBe(6);
    expect(resumed.convergence.length).toBe(6);
    expect(resumed.hybridMetaStats.totalCandidatesEvaluated).toBeGreaterThanOrEqual(6);
    expect(resumed.checklist.spatialCollisions).toBe(0);
  });

  it("Gap 2: truly locks 3D placement coordinates and repacks add-order / shortage in residual space with 0 collisions", () => {
    const baseResult = packLoadingWorkflow(baseRequest);
    const lockedSlice = baseResult.placements.slice(0, 20);
    const lockedIds = lockedSlice.map((p) => p.id);

    const addOrderReq: PackingRequest = {
      ...baseRequest,
      products: sampleProducts.map((p, idx) =>
        idx === 0 ? { ...p, quantity: p.quantity + 8 } : { ...p }
      ),
    };

    const report = repackWithMinimalPerturbation(
      baseRequest,
      baseResult,
      addOrderReq,
      lockedIds,
      2.5,
      1.5,
      "add-order"
    );

    expect(report.lockedCount).toBe(20);
    expect(report.keptUnchangedCount).toBe(20);
    expect(report.collisions).toBe(0);
    expect(report.oraclePassed).toBe(true);

    // Verify all 20 locked placements kept their exact original (x, y, z) coordinates
    for (const lp of lockedSlice) {
      const match = report.repackedResult.placements.find(
        (p) =>
          p.id === lp.id &&
          Math.abs(p.x - lp.x) < 0.01 &&
          Math.abs(p.y - lp.y) < 0.01 &&
          Math.abs(p.z - lp.z) < 0.01
      );
      expect(match).toBeDefined();
    }
  });

  it("Gap 3: generates FEFCO 0201, 0203, and 0421 dieline SVGs, board cost, strapping, wooden crate BOM & shipping mark linkage", () => {
    const codes: FefcoCode[] = ["0201", "0203", "0421"];
    for (const code of codes) {
      const plan = generatePackagingWorkstationPlan({
        fefcoCode: code,
        sku: "SHED-PANEL-A",
        productName: "Steel Roof Panel",
        innerLengthMm: 1200,
        innerWidthMm: 520,
        innerHeightMm: 140,
        grossWeightKg: 26,
        orderQty: 100,
        fluteId: "bc-double",
        foldProgressPct: 60,
      });
      expect(plan.dielineSvg).toContain("<svg");
      expect(plan.dielineSvg).toContain(`FEFCO ${code}`);
      expect(plan.boardAreaPerBoxM2).toBeGreaterThan(0.5);
      expect(plan.totalCartonCostUsd).toBeGreaterThan(0);
      expect(plan.woodenCrateBom.plywoodAreaM2).toBeGreaterThan(0);
      expect(plan.shippingMarkPayload.sku).toBe("SHED-PANEL-A");
    }
  });

  it("Gap 4: builds real 3D triangle meshes for all 4 industrial irregular categories and runs hierarchical BVH 3-tier collision", () => {
    const kinds: IndustrialIrregularKind[] = [
      "c-u-steel",
      "corrugated-sheet",
      "tapered-plastic",
      "aluminum-profile",
    ];
    for (const kind of kinds) {
      const mA = buildIndustrialIrregularMesh(kind, `${kind}-A`, { x: 0, y: 0, z: 0 }, false);
      const mBDisjoint = buildIndustrialIrregularMesh(kind, `${kind}-B`, { x: 0, y: 0, z: 200 }, true);
      const mBOverlap = buildIndustrialIrregularMesh(kind, `${kind}-C`, { x: 0, y: 0, z: 2 }, false);

      expect(mA.vertices.length).toBeGreaterThanOrEqual(12);
      expect(mA.indices.length).toBeGreaterThanOrEqual(12);

      const disjointRes = runThreeTierMeshCollisionCheck(mA, mBDisjoint);
      expect(disjointRes.colliding).toBe(false);

      const overlapRes = runThreeTierMeshCollisionCheck(mA, mBOverlap);
      expect(overlapRes.tier1AabbOverlap).toBe(true);
      expect(overlapRes.tier2BvhNodesVisited).toBeGreaterThan(1);
      expect(overlapRes.tier2BvhTreeDepth).toBeGreaterThanOrEqual(2);
    }
  });

  it("Gap 5 & Gap 7: generates complete cargo securing plan and runs real heatmap auto-rebalance with before/after comparison", () => {
    const baseResult = packLoadingWorkflow(baseRequest);
    const securing = generateFullCargoSecuringPlan(baseResult, {
      mode: "sea-area-c",
      frictionMu: 0.35,
    });
    expect(securing.lashingZones).toHaveLength(3);
    expect(securing.materials.length).toBeGreaterThanOrEqual(5);
    expect(securing.totalMaterialCostUsd).toBeGreaterThan(0);
    expect(securing.securingSequence).toHaveLength(5);

    const rebalance = runHeatmapAutoRebalance(baseRequest, baseResult, sampleProducts);
    expect(rebalance.oraclePassed).toBe(true);
    expect(rebalance.beforeHeatmaps.floorLoad.cells.length).toBe(20);
    expect(rebalance.afterHeatmaps.floorLoad.cells.length).toBe(20);
    expect(rebalance.rebalancedResult.metrics.loadedCount).toBeGreaterThan(0);
  });

  it("keeps rounded zone loads, strap estimates, protection and material costs consistent", () => {
    const base = packLoadingWorkflow(baseRequest);
    for (const [weight, rating] of [[43, 2000], [6000, 2000], [12000, 200], [20000, 1500]]) {
      const result = { ...base, placements: [{ ...base.placements[0], weight }] };
      const { ctuReport, materials, lashingZones, securingSequence, totalMaterialCostUsd } =
        generateFullCargoSecuringPlan(result, { strapLcDan: rating });
      const straps = lashingZones.reduce((sum, zone) => sum + zone.strapCount, 0);
      expect(straps).toBe(Math.max(3, Math.ceil(ctuReport.requiredLashingCapacityDan / (rating * 0.75))));
      expect(ctuReport.recommendedStrapsCount).toBe(straps);
      expect(ctuReport.cornerProtectorsCount).toBe(straps * 2);
      expect(materials.find((m) => m.id === "corner-protectors")?.qty).toBe(straps * 2);
      const belts = materials.find((m) => m.id === "lashing-straps");
      expect(belts?.qty).toBe(straps);
      expect(belts?.specEn).toContain("LC " + rating);
      if (rating !== 2000) expect(belts?.nameEn).not.toContain("2000");
      expect(materials.find((m) => m.id === "timber-chocking")?.nameZh).toContain("热处理");
      expect(totalMaterialCostUsd).toBeCloseTo(materials.reduce((s, m) => s + m.qty * m.unitCostUsd, 0), 4);
      expect(lashingZones.reduce((sum, z) => sum + z.allocatedResidualDan, 0))
        .toBeCloseTo(ctuReport.requiredLashingCapacityDan, 6);
      expect(securingSequence[3].detailTemplate.values).toEqual([straps, straps * 2, ctuReport.requiredLashingCapacityDan]);
      expect(ctuReport.dataCompletenessWarningsEn.length).toBeGreaterThan(0);
    }
    for (const strapLcDan of [0, -10, NaN, Infinity, Number.MIN_VALUE]) {
      expect(() => generateFullCargoSecuringPlan(base, { strapLcDan })).toThrow(RangeError);
    }
  });

  it("localizes the five securing steps without dropping quantities or changing technical identifiers", async () => {
    const plan = generateFullCargoSecuringPlan(packLoadingWorkflow(baseRequest));
    const labels = [
      "Estimated residual force by zone", "Straight top removal", "Straight rear-door removal",
      "Candidate-wide bearing review", "Geometry only; restraint and bearing unverified",
      ...plan.lashingZones.flatMap((z) => [z.zoneLabelEn, z.lashingTypeEn]),
      ...plan.securingSequence.flatMap((s) => [s.titleEn, s.detailTemplate.en]),
      ...plan.materials.map((m) => m.nameEn), plan.disclaimerEn,
    ];
    const slots = (text: string) => text.match(/\{\d+\}/g)?.sort() ?? [];
    for (const { code } of SUPPORTED_LANGUAGES) {
      if (code === "zh" || code === "en") continue;
      await prepareUiLanguage(code);
      for (const key of labels) {
        const value = translateLocaleFromEnglish(key, code);
        expect(value, code + " " + key).toBeTruthy();
        expect(value).not.toBe(key);
        expect(slots(value!)).toEqual(slots(key));
        if (key.includes("ISPM-15")) expect(value).toMatch(/ISPM-15.*HT/);
        if (key.includes("LC 2000")) expect(value).toContain("LC 2000 daN");
        if (key.includes("bearing")) expect(value).not.toMatch(/rodamientos|palier|軸受|подшипник|Lagerprüfung/i);
      }
    }
  });

  it("Gap 8 & Gap 9: supports 14 languages including Arabic RTL and generates real plan-driven exports for all 11 shipment documents", () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(14);
    const arMeta = SUPPORTED_LANGUAGES.find((l) => l.code === "ar");
    expect(arMeta?.dir).toBe("rtl");
    expect(translateLocaleFromEnglish("CargoFit Studio", "ar")).toBeTruthy();

    const baseResult = packLoadingWorkflow(baseRequest);
    expect(SHIPMENT_EXPORT_KIT_SPECS).toHaveLength(11);
    for (const spec of SHIPMENT_EXPORT_KIT_SPECS) {
      const doc = generateShipmentExportDocument(spec.id, {
        result: baseResult,
        products: sampleProducts,
        freightUsd: 4000,
      });
      expect(doc.filename.length).toBeGreaterThan(5);
      expect(doc.content.length).toBeGreaterThan(100);
      if (doc.id === "weight-cog") {
        expect(doc.filename).toMatch(/^cargofit-draft-weight-cog/);
        expect(doc.content).toContain("不是 VGM 申报，不可用于签发");
        expect(doc.content).toContain("no VGM total is provided");
        expect(doc.content).toContain(baseResult.metrics.grossWeight.toFixed(1) + " kg");
        expect(doc.content).not.toContain("3800 kg");
        expect(doc.content).not.toContain("VGM Method 2 Est.");
      }
    }
  });

  it("Gap 10: passes Bischoff–Ratcliff + 500+ seeded random stress suite with 0 collisions, 0 OOB, 0 floating", () => {
    const suite = buildPublicBenchmarkSuite(500, 20261130);
    expect(suite.length).toBeGreaterThanOrEqual(500);
    const summary = runPublicBenchmarkSuite(suite, "practical");
    expect(summary.totalRuns).toBeGreaterThanOrEqual(500);
    expect(summary.totalCollisions).toBe(0);
    expect(summary.totalOob).toBe(0);
    expect(summary.totalFloating).toBe(0);
    expect(summary.totalWeightViolations).toBe(0);
    expect(summary.passedRuns).toBe(summary.totalRuns);

    // Extra sanity oracle check
    const singleCheck = verifyPackingOracle(packLoadingWorkflow(baseRequest), baseRequest);
    expect(singleCheck.passed).toBe(true);
  }, 180_000);
});

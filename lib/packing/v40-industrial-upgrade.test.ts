import { describe, expect, it } from "vitest";
import packageMetadata from "../../package.json";
import { pack, ENGINE_VERSION } from "./engine";
import { API_SCHEMA_VERSION, LEGACY_API_SCHEMA_VERSIONS } from "./api-contract";
import { CONTAINER_PRESETS } from "./presets";
import { BUILD_METADATA } from "./version-meta";
import {
  PROFESSIONAL_COMPUTE_MODES,
  computeProvableUpperBound,
  runIndependentProofChecklist,
  runCompetitiveSolverSuite,
  runRobustTolerancePacking,
  explainUnpackedCartons,
  verifyBottleneckRelief,
  repackWithMinimalPerturbation,
} from "./optimality-proof";
import {
  simulatePackagingRoi,
  evaluateMultiCartonKitSplitStrategies,
  DEFAULT_SHED_KIT_PARTS,
  runThreeTierMeshCollisionCheck,
  recommendPackagingStrengthFromPlan,
  type TriangleMesh3D,
} from "./packaging-engineering-v2";
import {
  runDynamicStabilitySimulation,
  GLOBAL_TRANSPORT_REGULATIONS,
  auditGlobalTransportRegulations,
} from "./transport-safety-v2";
import {
  executeAiLoadCommand,
  parseOrderDocumentWithConfidence,
  evaluateFclVsLclAndMoq,
  buildSkuLogisticsProfiles,
  SHIPMENT_EXPORT_KIT_SPECS,
  generateInteractive3dPlanHtml,
} from "./v4-ai-trade-engine";
import { SUPPORTED_LANGUAGES, getLanguageMeta, translateLocaleFromEnglish } from "./ui-locales";
import { GLOBAL_SEO_TOOLS, getSeoToolBySlug, computeQuickContainerLoad } from "./seo-tools-engine";
import type { PackingRequest, ProductInput } from "./types";

const HC40 = CONTAINER_PRESETS.find((c) => c.id === "40HQ") ?? CONTAINER_PRESETS[2];
const GP20 = CONTAINER_PRESETS.find((c) => c.id === "20GP") ?? CONTAINER_PRESETS[0];

const SAMPLE_PRODUCTS: ProductInput[] = [
  {
    id: "sku-a",
    sku: "SKU-A",
    name: "Metal Shed Panel A",
    length: 1200,
    width: 600,
    height: 400,
    weight: 28,
    quantity: 40,
    priority: 1,
    stackable: true,
    maxStackLayers: 6,
    rotationPolicy: "upright",
    color: "#3b82f6",
  },
  {
    id: "sku-b",
    sku: "SKU-B",
    name: "Hardware Carton B",
    length: 600,
    width: 400,
    height: 350,
    weight: 16,
    quantity: 60,
    priority: 2,
    stackable: true,
    maxStackLayers: 8,
    rotationPolicy: "any",
    color: "#10b981",
  },
];

const SAMPLE_REQUEST: PackingRequest = {
  container: HC40,
  products: SAMPLE_PRODUCTS,
  clearance: 5,
  mode: "mixed",
};

function makeBoxMesh(id: string, x0: number, y0: number, z0: number, size: number): TriangleMesh3D {
  const x1 = x0 + size;
  const y1 = y0 + size;
  const z1 = z0 + size;
  return {
    id,
    vertices: [
      { x: x0, y: y0, z: z0 }, // 0
      { x: x1, y: y0, z: z0 }, // 1
      { x: x1, y: y1, z: z0 }, // 2
      { x: x0, y: y1, z: z0 }, // 3
      { x: x0, y: y0, z: z1 }, // 4
      { x: x1, y: y0, z: z1 }, // 5
      { x: x1, y: y1, z: z1 }, // 6
      { x: x0, y: y1, z: z1 }, // 7
    ],
    indices: [
      [0, 1, 2], [0, 2, 3], // bottom
      [4, 6, 5], [4, 7, 6], // top
      [0, 4, 5], [0, 5, 1], // front
      [2, 6, 7], [2, 7, 3], // back
      [0, 3, 7], [0, 7, 4], // left
      [1, 5, 6], [1, 6, 2], // right
    ],
  };
}

describe("CargoFit v4.0.0 Industrial Upgrade Verification", () => {
  it("keeps version metadata, engine version, and API schema strictly synchronized with the current release", () => {
    expect(ENGINE_VERSION).toBe(packageMetadata.version);
    expect(BUILD_METADATA.appVersion).toBe(packageMetadata.version);
    expect(BUILD_METADATA.engineVersion).toBe(packageMetadata.version);
    expect(API_SCHEMA_VERSION).toBe("cargo-fit-api-v4.1");
    expect(BUILD_METADATA.apiSchemaVersion).toBe("cargo-fit-api-v4.1");
    expect(LEGACY_API_SCHEMA_VERSIONS).toContain("cargo-fit-api-v3.2");
  });

  it("provides 5 professional compute modes, provable upper bound, 6-solver competition, and honest factory checklist", () => {
    expect(PROFESSIONAL_COMPUTE_MODES).toHaveLength(5);
    const baseResult = pack(SAMPLE_REQUEST);
    const ub = computeProvableUpperBound(SAMPLE_REQUEST, baseResult);
    expect(ub.provableUpperBound).toBeGreaterThanOrEqual(ub.feasibleLoaded);
    expect(ub.optimalityGapPct).toBeGreaterThanOrEqual(0);
    expect(ub.optimalityGapPct).toBeLessThanOrEqual(100);

    const checklist = runIndependentProofChecklist(SAMPLE_REQUEST, baseResult);
    expect(checklist.spatialCollisions).toBe(0);
    expect(checklist.outOfBounds).toBe(0);
    expect(checklist.factoryVerificationStatus).toBe("pending");

    const report = runCompetitiveSolverSuite(SAMPLE_REQUEST, { mode: "standard", seed: 42 });
    expect(report.competitorsRun.length).toBeGreaterThanOrEqual(4);
    expect(report.convergence.length).toBeGreaterThan(0);
    expect(report.seed).toBe(42);
    expect(report.upperBound.provableUpperBound).toBeGreaterThanOrEqual(
      report.upperBound.feasibleLoaded,
    );
  });

  it("runs 7D robust tolerance Monte Carlo verification, unpacked root-cause + solver re-verify, and minimal perturbation", () => {
    const baseResult = pack(SAMPLE_REQUEST);
    const robust = runRobustTolerancePacking(SAMPLE_REQUEST, {
      cartonLengthTolMm: 4,
      cartonWidthTolMm: 4,
      cartonHeightTolMm: 4,
      cartonBulgeSideMm: 3,
      cartonBulgeTopMm: 2,
      wrapAndStrapThicknessMm: 2,
      palletDeformationMm: 3,
      containerWallDeflectionMm: 4,
      batchVariationPct: 1.5,
      manualHandlingClearanceMm: 6,
      monteCarloSamples: 12,
      seed: 7,
    });
    expect(robust.sampleCounts).toHaveLength(12);
    expect(robust.recommendedSuccessProbabilityPct).toBeGreaterThanOrEqual(0);
    expect(robust.recommendedSuccessProbabilityPct).toBeLessThanOrEqual(100);

    const tightReq: PackingRequest = {
      container: GP20,
      products: [
        {
          id: "oversize-test",
          sku: "TIGHT-1",
          name: "Tight Box",
          length: 1200,
          width: 800,
          height: 600,
          weight: 45,
          quantity: 120,
          priority: 1,
          stackable: true,
          maxStackLayers: 5,
          rotationPolicy: "upright",
          color: "#f59e0b",
        },
      ],
      clearance: 10,
      mode: "mixed",
    };
    const tightRes = pack(tightReq);
    const explanations = explainUnpackedCartons(tightReq, tightRes);
    expect(explanations.length).toBeGreaterThan(0);
    const relief = verifyBottleneckRelief(
      tightReq,
      tightRes,
      explanations[0].productId,
      explanations[0].reliefAction,
    );
    expect(typeof relief.oraclePassed).toBe("boolean");
    expect(relief.afterLoaded).toBeGreaterThanOrEqual(relief.beforeLoaded);

    const perturbedReq: PackingRequest = {
      ...SAMPLE_REQUEST,
      products: [
        { ...SAMPLE_PRODUCTS[0], quantity: 38 },
        { ...SAMPLE_PRODUCTS[1], quantity: 62 },
      ],
    };
    const lockedIds = baseResult.placements.slice(0, 5).map((p) => p.id);
    const minPerturb = repackWithMinimalPerturbation(
      SAMPLE_REQUEST,
      baseResult,
      perturbedReq,
      lockedIds,
    );
    expect(minPerturb.lockedCount).toBe(5);
    expect(minPerturb.totalLoadedAfter).toBeGreaterThan(0);
  });

  it("computes interactive packaging ROI, 2/3/5 kit split strategies, 3-tier exact mesh collision, and reverse strength rec", () => {
    const roi = simulatePackagingRoi({
      baselineSetsPerContainer: 120,
      optimizedSetsPerContainer: 136,
      freightPerContainerUsd: 3200,
      annualVolumeSets: 14400,
    });
    expect(roi.loadGainPct).toBeGreaterThan(0);
    expect(roi.annualFreightSavedUsd).toBeGreaterThan(0);

    const splits = evaluateMultiCartonKitSplitStrategies(HC40, DEFAULT_SHED_KIT_PARTS);
    expect(splits.map((s) => s.cartonsPerSet)).toEqual([2, 3, 5]);
    for (const s of splits) {
      expect(s.cartons).toHaveLength(s.cartonsPerSet);
    }

    const separated = runThreeTierMeshCollisionCheck(
      makeBoxMesh("m1", 0, 0, 0, 100),
      makeBoxMesh("m2", 500, 0, 0, 100),
    );
    expect(separated.colliding).toBe(false);
    expect(separated.tier1AabbOverlap).toBe(false);

    const penetrating = runThreeTierMeshCollisionCheck(
      makeBoxMesh("m1", 0, 0, 0, 100),
      makeBoxMesh("m2", 50, 50, 50, 100),
    );
    expect(penetrating.tier1AabbOverlap).toBe(true);
    expect(penetrating.colliding).toBe(true);
    expect(penetrating.tier3ExactTriangleIntersections).toBeGreaterThan(0);

    const baseResult = pack(SAMPLE_REQUEST);
    const strengthRecs = recommendPackagingStrengthFromPlan(baseResult, SAMPLE_PRODUCTS);
    expect(strengthRecs.length).toBeGreaterThan(0);
    expect(strengthRecs[0].recommendedMinEctKnM).toBeGreaterThan(0);
    expect(strengthRecs[0].recommendedPalletDeckMm).toBeGreaterThanOrEqual(15);
  });

  it("simulates 6 transport regimes with honest unverified friction/CTU boundaries and blocks unverified regulation regions", () => {
    const baseResult = pack(SAMPLE_REQUEST);
    const sim = runDynamicStabilitySimulation(baseResult, SAMPLE_PRODUCTS, {
      frictionVerified: false,
      bctVerified: false,
    });
    expect(sim.regimes).toHaveLength(6);
    expect(sim.frictionVerified).toBe(false);
    expect(sim.ctuDisclaimerEn).toContain("CTU Code");

    expect(GLOBAL_TRANSPORT_REGULATIONS.length).toBeGreaterThanOrEqual(6);
    const usCheck = auditGlobalTransportRegulations("US", "road", 18000);
    expect(usCheck.canIssueFormalConclusion).toBe(true);
    const unknownCheck = auditGlobalTransportRegulations("UNVERIFIED_REGION_XX", "road", 18000);
    expect(unknownCheck.canIssueFormalConclusion).toBe(false);
    expect(unknownCheck.blockingReasonEn).toBeTruthy();
  });

  it("uses a reference pallet only for AI comparisons without a configured pallet", () => {
    const direct: PackingRequest = {
      ...SAMPLE_REQUEST,
      products: [{ ...SAMPLE_PRODUCTS[0], length: 600, width: 400, height: 300, quantity: 4 }],
    };
    const compare = (request: PackingRequest) => executeAiLoadCommand("40HQ 对比打托与不打托运费差异", request);
    const result = compare(direct);
    expect(result.comparisons.map(row => row.request.workflow)).toEqual(["direct", "palletized"]);
    const reference = result.comparisons[1];
    expect(reference.request.palletBuild?.config).toMatchObject({
      presetId: "epal-2", length: 1200, width: 1000, height: 162, weight: 35,
    });
    expect(reference.loadedCount).toBe(4);
    expect(direct.palletBuild).toBeUndefined();
    const preset = reference.request.palletBuild!;
    const custom = { ...preset, config: { ...preset.config, presetId: "custom", width: 990 } };
    const configured = compare({ ...direct, palletBuild: custom });
    expect(configured.comparisons[1].request.palletBuild).toEqual(custom);
    expect(configured.steps.at(-1)?.detailEn).toContain("990 mm");
  });

  it("executes AI commands through real solver+oracle, enforces anti-hallucination order parsing, and exports 11 shipment docs + interactive HTML", () => {
    const aiRun = executeAiLoadCommand(
      "按20GP和40HQ对比，并尝试箱高减20mm",
      SAMPLE_REQUEST,
      3600,
    );
    expect(aiRun.steps.length).toBeGreaterThan(0);
    expect(aiRun.comparisons.length).toBeGreaterThanOrEqual(2);
    expect(aiRun.comparisons.every((c) => typeof c.oraclePassed === "boolean")).toBe(true);

    const parsed = parseOrderDocumentWithConfidence(
      "SKU-101, 600x400x350mm, 15kg, 100pcs\nSKU-BAD, missing dims, 50pcs",
    );
    expect(parsed).toHaveLength(2);
    expect(parsed[0].needsHumanConfirmation).toBe(false);
    expect(parsed[1].needsHumanConfirmation).toBe(true);
    expect(parsed[1].blockedReasonEn).toBeTruthy();

    const baseResult = pack(SAMPLE_REQUEST);
    const fclLcl = evaluateFclVsLclAndMoq(SAMPLE_PRODUCTS, baseResult.placements.length, 3200, 95);
    expect(fclLcl.totalCbm).toBeGreaterThan(0);
    expect(["FCL", "LCL"]).toContain(fclLcl.recommendation);

    const profiles = buildSkuLogisticsProfiles(SAMPLE_PRODUCTS, 3200);
    expect(profiles).toHaveLength(SAMPLE_PRODUCTS.length);

    expect(SHIPMENT_EXPORT_KIT_SPECS).toHaveLength(11);
    const html = generateInteractive3dPlanHtml(baseResult, "Test Interactive 3D Plan");
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("<canvas");
  });

  it("supports all 14 languages including Arabic RTL and all 12 independent SEO calculators", () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(14);
    const ar = getLanguageMeta("ar");
    expect(ar.dir).toBe("rtl");
    expect(translateLocaleFromEnglish("Calculate", "ar")).toBeTruthy();
    expect(translateLocaleFromEnglish("Container", "de")).toBe("Container");
    expect(translateLocaleFromEnglish("Cargo", "ja")).toBe("貨物");

    expect(GLOBAL_SEO_TOOLS).toHaveLength(12);
    expect(getSeoToolBySlug("container-load-calculator")).toBeDefined();
    const quick = computeQuickContainerLoad(600, 400, 350, 15, "40HQ");
    expect(quick.maxCartons).toBeGreaterThan(0);
    expect(quick.utilPct).toBeGreaterThan(0);
  });
});

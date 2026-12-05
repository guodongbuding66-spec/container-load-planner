import { describe, expect, it } from "vitest";
import { buildCtuSecuringPlan } from "./ctu-securing-planner";
import { compareEconomicPalletPlans, generatePalletLayerPatterns } from "./pallet-economics-optimizer";
import { buildWarehouseExecutionPlan, exportWarehouseExecutionCsv } from "./warehouse-execution";
import { importOrderWithByoAi, parseOrderTextHeuristic } from "./byo-ai-order-importer";
import { preprocessCadMesh } from "./cad-mesh-preprocessor";
import { PBR_MATERIAL_SPECS, buildPbrMaterial, disposePbrMaterial } from "./pbr-scene-materials";
import { solveCylinderClosePacking, solveHollowTubeNesting, solveLShapeInterlockPairing } from "./irregular-packing-solvers";
import { packLoadingWorkflow } from "./pack-loading";
import { CONTAINER_PRESETS } from "./presets";
import type { ProductInput } from "./types";

const container40hq = CONTAINER_PRESETS.find((c) => c.id === "40hq")!;

const sampleProduct: ProductInput = {
  id: "sku-1",
  sku: "SKU-001",
  name: "Export Carton",
  length: 400,
  width: 300,
  height: 300,
  weight: 12,
  quantity: 120,
  priority: 50,
  rotationPolicy: "upright",
  stackable: true,
  maxStackLayers: 0,
  color: "#2f8592",
};

describe("remediation 6 modules + CTU + Pallet Economics integration", () => {
  it("computes economic pallet plans and 4 layer patterns", () => {
    const patterns = generatePalletLayerPatterns(sampleProduct, 1200, 1000, 20);
    expect(patterns.length).toBeGreaterThanOrEqual(3);
    const options = compareEconomicPalletPlans(sampleProduct, container40hq, { containerFreightUsd: 3500 });
    expect(options.length).toBeGreaterThanOrEqual(5);
    expect(options[0].totalCartonsPerContainer).toBeGreaterThan(0);
    expect(options[0].costPerCartonUsd).toBeGreaterThan(0);
  });

  it("builds CTU Code securing plan and Warehouse Execution SOP", () => {
    const plan = packLoadingWorkflow({
      mode: "mixed",
      workflow: "direct",
      strategy: "practical",
      clearance: 10,
      container: container40hq,
      products: [sampleProduct],
    });
    const ctu = buildCtuSecuringPlan(plan, { mode: "sea" });
    expect(ctu.materials.length).toBeGreaterThanOrEqual(3);
    expect(ctu.complianceStatus).toBe("advisory-only-unverified");

    const sop = buildWarehouseExecutionPlan(plan, [sampleProduct]);
    expect(sop.totalCartons).toBe(plan.metrics.loadedCount);
    expect(sop.steps.length).toBeGreaterThan(0);
    expect(sop.estimatedMinutes).toBeGreaterThanOrEqual(10);
    const csv = exportWarehouseExecutionCsv(sop);
    expect(csv).toContain("ScanCode");
    expect(csv).toContain("SKU-001");
  });

  it("parses unstructured order text via BYO-AI heuristic fallback including blank auto-fill", async () => {
    const raw = `
      A100 蓝牙音箱 60x40x35cm 12.5kg 120箱
      B200 户外折叠椅 550x500x820mm 18kg
    `;
    const rows = parseOrderTextHeuristic(raw);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ sku: "A100", lengthMm: 600, widthMm: 400, heightMm: 350, quantity: 120 });
    expect(rows[1]).toMatchObject({ sku: "B200", lengthMm: 550, widthMm: 500, heightMm: 820, quantity: null });

    const imported = await importOrderWithByoAi(raw);
    expect(imported.source).toBe("local-heuristic");
    expect(imported.products[1].autoQuantity).toBe(true);
  });

  it("preprocesses CAD triangle mesh with exact volume & center of mass", () => {
    // Unit cube 100x100x100 cm -> 1000x1000x1000 mm
    const positions = new Float32Array([
      0,0,0, 100,0,0, 100,100,0, 0,100,0,
      0,0,100, 100,0,100, 100,100,100, 0,100,100,
    ]);
    const indices = new Uint32Array([
      0,2,1, 0,3,2,
      4,5,6, 4,6,7,
      0,1,5, 0,5,4,
      2,3,7, 2,7,6,
      1,2,6, 1,6,5,
      3,0,4, 3,4,7,
    ]);
    const res = preprocessCadMesh({ positions, indices, unit: "cm" });
    expect(res.boundsMm).toEqual({ length: 1000, width: 1000, height: 1000 });
    expect(res.volumeMm3).toBeCloseTo(1e9, -2);
    expect(res.centerOfMassMm).toEqual({ x: 500, y: 500, z: 500 });
    expect(res.watertightHint).toBe(true);
  });

  it("provides PBR material presets and builds/disposes Three.js materials", () => {
    expect(Object.keys(PBR_MATERIAL_SPECS)).toContain("industrial-floor");
    const mat = buildPbrMaterial("industrial-floor");
    expect(mat.roughness).toBeCloseTo(0.72, 2);
    disposePbrMaterial(mat);
  });

  it("solves irregular cylinder hexagonal packing, L-shape pairing, and hollow tube nesting", () => {
    const cyl = solveCylinderClosePacking(580, 900, container40hq, { clearanceMm: 10 });
    expect(cyl.totalCount).toBeGreaterThan(0);
    expect(cyl.layers).toBe(2);

    const lPair = solveLShapeInterlockPairing(
      { lengthMm: 1200, widthMm: 900, heightMm: 800, legLengthMm: 450, legWidthMm: 450 },
      container40hq,
    );
    expect(lPair.volumeSavedPct).toBeGreaterThan(20);
    expect(lPair.maxUnitsInContainer).toBeGreaterThan(0);

    const tubes = solveHollowTubeNesting(
      { innerDiameterMm: 220, lengthMm: 2000, count: 20 },
      { outerDiameterMm: 180, lengthMm: 1800, count: 15 },
    );
    expect(tubes.innerNestedCount).toBe(15);
    expect(tubes.totalNestedUnits).toBe(35);
  });
});

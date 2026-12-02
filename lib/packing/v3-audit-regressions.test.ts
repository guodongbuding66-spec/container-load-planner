import { describe, expect, it } from "vitest";
import {
  addBoxFromUnloadedPool,
  alignSelection,
  diagnoseMoveFailure,
  distributeSelection,
  editPlan,
  moveToAbsolutePosition,
  removeSelectedToUnloadedPool,
  rotateSelection,
  snapGroupTranslation,
  snapGroupTranslationDetailed,
} from "./plan-edit";
import { computeQuickContainerLoad } from "./seo-tools-engine";
import { buildDielineDxf, buildDielineSvg, computeFefcoDieline } from "./fefco-dieline";
import { generateBatchMarks } from "./batch-marks";
import { pack } from "./engine";
import { packLoadingWorkflow } from "./pack-loading";
import { DEFAULT_PALLET_BUILD } from "./loading-workflow";
import type { PackingRequest, PackingResult, ProductInput } from "./types";

function makeCadFixture(): { plan: PackingResult; products: ProductInput[] } {
  const products: ProductInput[] = [
    {
      id: "prod-a",
      sku: "BOX-A",
      name: "Box A",
      length: 500,
      width: 400,
      height: 300,
      weight: 10,
      quantity: 5,
      priority: 50,
      rotationPolicy: "upright",
      stackable: true,
      maxStackLayers: 0,
      color: "#0f766e",
    },
  ];
  const req: PackingRequest = {
    mode: "mixed",
    workflow: "direct",
    strategy: "maximum",
    clearance: 0,
    container: {
      id: "cad-test",
      name: "CAD Test 3000x2000x2000",
      length: 3000,
      width: 2000,
      height: 2000,
      doorWidth: 2000,
      doorHeight: 2000,
      maxWeight: 5000,
    },
    products: [{ ...products[0], quantity: 2 }],
  };
  const base = pack(req);
  // Place A at (100,100,0) and B at (1200,100,0)
  const placements = [
    { ...base.placements[0], id: "A", x: 100, y: 100, z: 0, dx: 500, dy: 400, dz: 300 },
    { ...base.placements[1], id: "B", x: 1200, y: 100, z: 0, dx: 500, dy: 400, dz: 300 },
  ];
  return { plan: { ...base, placements }, products };
}

describe("V3 Audit Regressions: SNAP-REMOTE, TOOL-NEGATIVE, TOOL-DOOR", () => {
  it("SNAP-REMOTE: does not magnetically attract a box to a distant unrelated box on another Y lane", () => {
    const { plan } = makeCadFixture();
    const boxA = { ...plan.placements[0], id: "A", x: 0, y: 0, z: 0, dx: 100, dy: 100, dz: 100 };
    const remoteBox = { ...plan.placements[1], id: "REMOTE", x: 510, y: 850, z: 0, dx: 100, dy: 100, dz: 100 };
    const testPlan: PackingResult = { ...plan, placements: [boxA, remoteBox] };

    // Moving A to target X=400 with tolerance=20 must NOT snap to remoteBox (510 - 100 = 410) because Y=850 is far away
    const snapped = snapGroupTranslation(testPlan, [boxA], { x: 400, y: 0, z: 0 }, 0, 20);
    expect(snapped.x).toBe(400);
    expect(snapped.y).toBe(0);
    expect(snapped.z).toBe(0);

    // Whereas an adjacent box on the SAME Y lane (Y=0) SHOULD snap cleanly to X=410
    const nearBox = { ...remoteBox, id: "NEAR", y: 0 };
    const nearPlan: PackingResult = { ...plan, placements: [boxA, nearBox] };
    const nearSnap = snapGroupTranslationDetailed(nearPlan, [boxA], { x: 400, y: 0, z: 0 }, 0, 20);
    expect(nearSnap.delta.x).toBe(410);
    expect(nearSnap.snaps[0]?.sourceId).toBe("NEAR");
  });

  it("TOOL-NEGATIVE: negative, zero, or NaN dimensions return 0 capacity", () => {
    expect(computeQuickContainerLoad(-1, 400, 350, 10, "20GP").maxCartons).toBe(0);
    expect(computeQuickContainerLoad(600, 0, 350, 10, "20GP").maxCartons).toBe(0);
    expect(computeQuickContainerLoad(600, 400, Number.NaN, 10, "20GP").maxCartons).toBe(0);
    expect(computeQuickContainerLoad(600, 400, 350, -5, "20GP").maxCartons).toBe(0);
  });

  it("TOOL-DOOR: upright 2380mm carton cannot enter 20GP reference door (2280mm)", () => {
    const res = computeQuickContainerLoad(500, 500, 2380, 10, "20GP");
    expect(res.maxCartons).toBe(0);
    expect(res.geomMax).toBe(0);
  });
});

describe("V3 CAD 3ds Max / Blender Transform Contract (CAD-01..CAD-12)", () => {
  it("CAD-02 & CAD-09: absolute coordinate move + relative offset + 1mm precision without silent grid swallowing", () => {
    const { plan, products } = makeCadFixture();
    const afterAbs = moveToAbsolutePosition(plan, products, ["A"], "selection", { x: 300 });
    expect(afterAbs.placements.find((b) => b.id === "A")?.x).toBe(300);

    const afterOffset = editPlan(afterAbs, products, ["A"], "selection", { x: -50, y: 0, z: 0 }, 0, 0);
    expect(afterOffset.placements.find((b) => b.id === "A")?.x).toBe(250);

    const after1mm = moveToAbsolutePosition(afterOffset, products, ["A"], "selection", { x: 251 });
    expect(after1mm.placements.find((b) => b.id === "A")?.x).toBe(251);
  });

  it("CAD-03, CAD-04, CAD-05: diagnoses collision IDs, exact out-of-bounds overflow, and unsupported float", () => {
    const { plan, products } = makeCadFixture();
    const col = diagnoseMoveFailure(plan, products, ["A"], "selection", { x: 1100, y: 0, z: 0 });
    expect(col.type).toBe("collision");
    expect(col.conflictIds).toContain("B");

    const oob = diagnoseMoveFailure(plan, products, ["A"], "selection", { x: 2600, y: 0, z: 0 });
    expect(oob.type).toBe("out-of-bounds");
    expect(oob.overflowMm).toBe(200);

    const floating = diagnoseMoveFailure(plan, products, ["A"], "selection", { x: 0, y: 0, z: 100 });
    expect(floating.type).toBe("unsupported");
  });

  it("CAD-06: selecting canonical palletId moves full pallet + contents rigidly by +200mm", () => {
    const req: PackingRequest = {
      workflow: "palletized",
      mode: "mixed",
      strategy: "practical",
      clearance: 0,
      container: { id: "c1", name: "Test", length: 4000, width: 2000, height: 2000, doorWidth: 2000, doorHeight: 2000, maxWeight: 10000 },
      palletBuild: {
        ...DEFAULT_PALLET_BUILD,
        maxPallets: 1,
        config: { ...DEFAULT_PALLET_BUILD.config, length: 1200, width: 800, height: 150, weight: 25, maxCargoHeight: 1000 },
      },
      products: [
        {
          id: "p1",
          sku: "SKU-1",
          name: "Carton",
          length: 400,
          width: 400,
          height: 300,
          weight: 10,
          quantity: 2,
          priority: 50,
          rotationPolicy: "upright",
          stackable: true,
          maxStackLayers: 0,
          color: "#0f766e",
        },
      ],
    };
    const plan = packLoadingWorkflow(req);
    const pallet = plan.pallets?.[0];
    expect(pallet).toBeDefined();
    const beforeX = pallet!.x;
    const beforeBoxX = plan.placements[0].x;

    // Pass canonical pallet ID directly (as when clicking opaque wooden crate shell)
    const moved = editPlan(plan, req.products, [pallet!.id], "pallet", { x: 200, y: 0, z: 0 }, 0, 0);
    expect(moved.pallets![0].x).toBe(beforeX + 200);
    expect(moved.placements[0].x).toBe(beforeBoxX + 200);
  });

  it("CAD-10 & CAD-12: 90° rotation, alignment, distribution & inventory-conserving unloaded pool", () => {
    const { plan, products } = makeCadFixture();
    const rotated = rotateSelection(plan, products, ["A"], "selection", 1);
    const boxA = rotated.placements.find((b) => b.id === "A")!;
    expect(boxA.dx).toBe(400);
    expect(boxA.dy).toBe(500);

    const aligned = alignSelection(plan, products, ["A"], "selection", "minX");
    expect(aligned.placements.find((b) => b.id === "A")?.x).toBe(0);

    // Add 1 carton from unloaded pool (order qty = 5, loaded 2 -> 3)
    const added = addBoxFromUnloadedPool(plan, products, "prod-a");
    expect(added.placements.length).toBe(3);

    // Distribute 3 boxes evenly along X
    const spread = distributeSelection(added, products, added.placements.map((b) => b.id), "x");
    expect(spread.placements.length).toBe(3);

    // Return 1 carton to unloaded pool (3 -> 2)
    const removed = removeSelectedToUnloadedPool(added, products, ["A"], "selection");
    expect(removed.placements.length).toBe(2);
    expect(removed.placements.some((b) => b.id === "A")).toBe(false);
  });
});

describe("V3 Packaging Engineering: FEFCO Dieline & Batch Marks", () => {
  it("computes exact FEFCO 0201 blank dimensions, SVG mm units & CAD DXF layers", () => {
    const geo = computeFefcoDieline({ style: "0201", innerL: 500, innerW: 350, innerH: 300, caliperMm: 3.8, glueTabMm: 35 });
    expect(geo.outerL).toBeCloseTo(507.6, 1);
    expect(geo.blankWidthMm).toBeGreaterThan(1700);
    expect(geo.blankAreaM2).toBeGreaterThan(1.0);
    const svg = buildDielineSvg(geo);
    expect(svg).toContain("mm");
    expect(svg).toContain("#dc2626");
    expect(svg).toContain("#2563eb");
    const dxf = buildDielineDxf(geo);
    expect(dxf).toContain("ENTITIES");
    expect(dxf).toContain("CUT");
    expect(dxf).toContain("CREASE");
  });

  it("generates 100 batch shipping marks without cross-row leakage and preserves Chinese text", () => {
    const header = "SKU,PO,CARTON_NO,ORIGIN";
    const rows = Array.from({ length: 100 }, (_, i) => `SHED-${i + 1},PO-2026-${i + 1},${i + 1}/100,中国制造`);
    const res = generateBatchMarks([header, ...rows].join("\n"), "SKU: {{SKU}} | PO: {{PO}} | C/NO: {{CARTON_NO}} | {{ORIGIN}}");
    expect(res.errors).toHaveLength(0);
    expect(res.rendered).toHaveLength(100);
    expect(res.rendered[0].text).toBe("SKU: SHED-1 | PO: PO-2026-1 | C/NO: 1/100 | 中国制造");
    expect(res.rendered[99].text).toBe("SKU: SHED-100 | PO: PO-2026-100 | C/NO: 100/100 | 中国制造");
  });
});

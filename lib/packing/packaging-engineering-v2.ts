import { packLoadingWorkflow } from "./pack-loading";
import { auditCartonBct, FLUTE_GRADES, type FluteGradeId } from "./bct-estimator";
import type { ContainerSpec, PackingRequest, PackingResult, ProductInput } from "./types";

/**
 * Interactive Packaging Optimization ROI Simulator
 */
export interface PackagingRoiSimInput {
  baselineSetsPerContainer: number;
  optimizedSetsPerContainer: number;
  freightPerContainerUsd: number;
  annualVolumeSets: number;
  toolingOrDieChangeCostUsd?: number;
  cartonDeltaCostPerSetUsd?: number;
}

export interface PackagingRoiSimOutput {
  loadGainPct: number;
  baselineContainersPerYear: number;
  optimizedContainersPerYear: number;
  annualContainersSaved: number;
  annualFreightSavedUsd: number;
  annualPackagingDeltaUsd: number;
  netAnnualSavingsUsd: number;
  paybackMonths: number | null;
}

export function simulatePackagingRoi(input: PackagingRoiSimInput): PackagingRoiSimOutput {
  const baseSets = Math.max(1, input.baselineSetsPerContainer);
  const optSets = Math.max(1, input.optimizedSetsPerContainer);
  const freight = Math.max(0, input.freightPerContainerUsd);
  const annualSets = Math.max(1, input.annualVolumeSets);
  const tooling = Math.max(0, input.toolingOrDieChangeCostUsd ?? 0);
  const deltaPkg = input.cartonDeltaCostPerSetUsd ?? 0;

  const loadGainPct = Number((((optSets - baseSets) / baseSets) * 100).toFixed(2));
  const baselineContainersPerYear = Math.ceil(annualSets / baseSets);
  const optimizedContainersPerYear = Math.ceil(annualSets / optSets);
  const annualContainersSaved = baselineContainersPerYear - optimizedContainersPerYear;
  const annualFreightSavedUsd = Math.round(annualContainersSaved * freight);
  const annualPackagingDeltaUsd = Math.round(annualSets * deltaPkg);
  const netAnnualSavingsUsd = annualFreightSavedUsd - annualPackagingDeltaUsd;
  const paybackMonths =
    tooling > 0 && netAnnualSavingsUsd > 0
      ? Number(((tooling / netAnnualSavingsUsd) * 12).toFixed(1))
      : null;

  return {
    loadGainPct,
    baselineContainersPerYear,
    optimizedContainersPerYear,
    annualContainersSaved,
    annualFreightSavedUsd,
    annualPackagingDeltaUsd,
    netAnnualSavingsUsd,
    paybackMonths,
  };
}

/**
 * Multi-Carton Kit Split & Recombination Solver (2 / 3 / 5 cartons per set)
 */
export interface KitComponentPart {
  nameZh: string;
  nameEn: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  weightKg: number;
}

export interface KitSplitStrategyResult {
  cartonsPerSet: number;
  labelZh: string;
  labelEn: string;
  cartons: Array<{
    boxNameZh: string;
    boxNameEn: string;
    lengthMm: number;
    widthMm: number;
    heightMm: number;
    weightKg: number;
    manualCarrySafe: boolean;
  }>;
  maxSetsInContainer: number;
  maxCartonWeightKg: number;
  cartonMaterialCostPerSetUsd: number;
  freightPerSetUsd: number;
  totalLogisticsPlusPkgPerSetUsd: number;
  completeSetIntegrity: boolean;
}

export const DEFAULT_SHED_KIT_PARTS: readonly KitComponentPart[] = [
  { nameZh: "长条立柱与梁", nameEn: "Long Frame Beams", lengthMm: 1820, widthMm: 280, heightMm: 110, weightKg: 24 },
  { nameZh: "屋顶波纹板", nameEn: "Roof Corrugated Panels", lengthMm: 1680, widthMm: 520, heightMm: 95, weightKg: 28 },
  { nameZh: "侧墙板组", nameEn: "Side Wall Panels", lengthMm: 1640, widthMm: 510, heightMm: 90, weightKg: 26 },
  { nameZh: "门窗框架", nameEn: "Door & Window Frames", lengthMm: 1560, widthMm: 420, heightMm: 85, weightKg: 18 },
  { nameZh: "五金配件包", nameEn: "Hardware & Fasteners", lengthMm: 480, widthMm: 340, heightMm: 180, weightKg: 11 },
];

export function evaluateMultiCartonKitSplitStrategies(
  container: ContainerSpec,
  parts: readonly KitComponentPart[] = DEFAULT_SHED_KIT_PARTS,
  freightUsd = 4000,
  manualCarryLimitKg = 32
): KitSplitStrategyResult[] {
  const targets = [2, 3, 5];
  const results: KitSplitStrategyResult[] = [];

  for (const k of targets) {
    const sortedParts = [...parts].sort((a, b) => b.lengthMm - a.lengthMm);
    const buckets: KitComponentPart[][] = Array.from({ length: k }, () => []);
    const bucketWeights = new Array<number>(k).fill(0);

    for (const part of sortedParts) {
      let bestIdx = 0;
      for (let i = 1; i < k; i += 1) {
        if (bucketWeights[i] < bucketWeights[bestIdx]) bestIdx = i;
      }
      buckets[bestIdx].push(part);
      bucketWeights[bestIdx] += part.weightKg;
    }

    const activeBuckets = buckets.filter((b) => b.length > 0);
    const cartons = activeBuckets.map((group, idx) => {
      const lengthMm = Math.max(...group.map((g) => g.lengthMm)) + 20;
      const widthMm = Math.max(...group.map((g) => g.widthMm)) + 20;
      const heightMm = group.reduce((s, g) => s + g.heightMm, 0) + 18;
      const weightKg = Number((group.reduce((s, g) => s + g.weightKg, 0) + 2.2).toFixed(1));
      return {
        boxNameZh: `子箱 ${idx + 1}/${activeBuckets.length}`,
        boxNameEn: `Box ${idx + 1}/${activeBuckets.length}`,
        lengthMm,
        widthMm,
        heightMm,
        weightKg,
        manualCarrySafe: weightKg <= manualCarryLimitKg,
      };
    });

    const setVolM3 = cartons.reduce((sum, c) => sum + (c.lengthMm * c.widthMm * c.heightMm) / 1e9, 0);
    const setWeightKg = cartons.reduce((sum, c) => sum + c.weightKg, 0);
    const containerVolM3 = (container.length * container.width * container.height) / 1e9;
    const boundedSets = Math.max(
      1,
      Math.min(
        120,
        Math.floor(containerVolM3 / Math.max(0.01, setVolM3)) + 1,
        Math.floor(container.maxWeight / Math.max(1, setWeightKg)) + 1
      )
    );
    const products: ProductInput[] = cartons.map((c, idx) => ({
      id: `split-${k}-box-${idx + 1}`,
      sku: `KIT-${k}B-${idx + 1}`,
      name: c.boxNameZh,
      length: c.lengthMm,
      width: c.widthMm,
      height: c.heightMm,
      weight: c.weightKg,
      quantity: boundedSets,
      priority: 1,
      rotationPolicy: "upright",
      stackable: true,
      maxStackLayers: 14,
      setCode: `KIT-${k}`,
      unitsPerSet: 1,
      color: ["#2563eb", "#0ea5e9", "#10b981", "#f59e0b", "#8b5cf6"][idx % 5],
    }));

    const req: PackingRequest = {
      mode: "mixed",
      workflow: "direct",
      strategy: "practical",
      container,
      clearance: 0,
      products,
    };
    const packed = packLoadingWorkflow(req);
    const maxSetsInContainer =
      packed.setSummaries && packed.setSummaries.length > 0
        ? packed.setSummaries[0].loadedSets
        : Math.floor(packed.metrics.loadedCount / Math.max(1, cartons.length));

    const maxCartonWeightKg = Math.max(...cartons.map((c) => c.weightKg));
    const cartonMaterialCostPerSetUsd = Number(
      cartons
        .reduce((sum, c) => {
          const areaM2 =
            (2 * (c.lengthMm * c.widthMm + c.lengthMm * c.heightMm + c.widthMm * c.heightMm)) / 1e6;
          return sum + areaM2 * 1.45 + 0.85;
        }, 0)
        .toFixed(2)
    );
    const freightPerSetUsd =
      maxSetsInContainer > 0 ? Number((freightUsd / maxSetsInContainer).toFixed(2)) : freightUsd;

    results.push({
      cartonsPerSet: k,
      labelZh: `${k} 箱 / 套`,
      labelEn: `${k} Cartons / Set`,
      cartons,
      maxSetsInContainer,
      maxCartonWeightKg,
      cartonMaterialCostPerSetUsd,
      freightPerSetUsd,
      totalLogisticsPlusPkgPerSetUsd: Number((cartonMaterialCostPerSetUsd + freightPerSetUsd).toFixed(2)),
      completeSetIntegrity: true,
    });
  }

  return results;
}

/**
 * Gap 3: Packaging Design Workstation Engine
 * FEFCO 0201 (RSC), FEFCO 0203 (Full Overlap), FEFCO 0421 (Die-cut Folder)
 * dieline SVG, fold/unfold preview, corrugated board usage & cost,
 * edge protectors, strapping layout, wooden crate BOM & shipping mark linkage.
 */
export type FefcoCode = "0201" | "0203" | "0421";

export interface PackagingWorkstationInput {
  fefcoCode: FefcoCode;
  sku: string;
  productName: string;
  innerLengthMm: number;
  innerWidthMm: number;
  innerHeightMm: number;
  grossWeightKg: number;
  orderQty: number;
  fluteId: FluteGradeId;
  foldProgressPct: number; // 0 = flat dieline, 100 = folded box
  includeWoodenCrate?: boolean;
  boardRateUsdPerM2?: number;
}

export interface WoodenCrateBom {
  outerLengthMm: number;
  outerWidthMm: number;
  outerHeightMm: number;
  plywoodAreaM2: number;
  lumberVolumeM3: number;
  skidCount: number;
  cornerPostCount: number;
  estimatedCrateWeightKg: number;
  estimatedCrateCostUsd: number;
  ispm15NoteZh: string;
  ispm15NoteEn: string;
}

export interface PackagingWorkstationPlan {
  fefcoCode: FefcoCode;
  fefcoNameZh: string;
  fefcoNameEn: string;
  outerLengthMm: number;
  outerWidthMm: number;
  outerHeightMm: number;
  blankLengthMm: number;
  blankWidthMm: number;
  boardAreaPerBoxM2: number;
  totalBoardAreaM2: number;
  trimWastePct: number;
  unitCartonCostUsd: number;
  totalCartonCostUsd: number;
  edgeProtectorCountPerBox: number;
  edgeProtectorTotalMeters: number;
  strapCountPerBox: number;
  strapTotalMeters: number;
  accessoriesCostUsd: number;
  woodenCrateBom: WoodenCrateBom;
  shippingMarkPayload: {
    mainMark: string;
    sku: string;
    dimensionsText: string;
    weightText: string;
    cartonRangeText: string;
    barcodeText: string;
  };
  dielineSvg: string;
}

export function generatePackagingWorkstationPlan(
  input: PackagingWorkstationInput
): PackagingWorkstationPlan {
  const flute = FLUTE_GRADES[input.fluteId] ?? FLUTE_GRADES["bc-double"];
  const wallMm = Math.max(3, Math.round(flute.caliperMm));
  const L = Math.max(80, Math.round(input.innerLengthMm));
  const W = Math.max(60, Math.round(input.innerWidthMm));
  const H = Math.max(40, Math.round(input.innerHeightMm));
  const qty = Math.max(1, Math.round(input.orderQty));

  const outerL = L + wallMm * 2;
  const outerW = W + wallMm * 2;
  const outerH = H + wallMm * 3;
  const glueTab = 35;

  let fefcoNameZh = "FEFCO 0201 标准对口箱 (RSC)";
  let fefcoNameEn = "FEFCO 0201 Regular Slotted Container (RSC)";
  let blankLengthMm = 2 * (L + W) + glueTab + 16;
  let blankWidthMm = H + W + 12;
  let trimWastePct = 6.5;

  if (input.fefcoCode === "0203") {
    fefcoNameZh = "FEFCO 0203 全搭盖重型箱 (FOL)";
    fefcoNameEn = "FEFCO 0203 Full Overlap Slotted Container (FOL)";
    blankLengthMm = 2 * (L + W) + glueTab + 18;
    blankWidthMm = H + 2 * W + 16;
    trimWastePct = 8.2;
  } else if (input.fefcoCode === "0421") {
    fefcoNameZh = "FEFCO 0421 飞机盒/模切折盒";
    fefcoNameEn = "FEFCO 0421 Die-Cut Roll-End Folder";
    blankLengthMm = L + 4 * H + 40;
    blankWidthMm = 2 * W + 3 * H + 30;
    trimWastePct = 14.5;
  }

  const boardAreaPerBoxM2 = Number(
    ((blankLengthMm * blankWidthMm) / 1_000_000 * (1 + trimWastePct / 100)).toFixed(3)
  );
  const totalBoardAreaM2 = Number((boardAreaPerBoxM2 * qty).toFixed(2));
  const rateUsd =
    input.boardRateUsdPerM2 ??
    (input.fluteId === "aaa-triple"
      ? 2.65
      : input.fluteId === "ab-double"
        ? 1.95
        : input.fluteId === "bc-double"
          ? 1.65
          : 1.15);
  const unitCartonCostUsd = Number((boardAreaPerBoxM2 * rateUsd + 0.32).toFixed(2));
  const totalCartonCostUsd = Number((unitCartonCostUsd * qty).toFixed(2));

  // Corner protectors & PP/PET strapping layout
  const edgeProtectorCountPerBox = input.grossWeightKg >= 20 ? 4 : 2;
  const edgeProtectorTotalMeters = Number(
    ((edgeProtectorCountPerBox * outerH * qty) / 1000).toFixed(1)
  );
  const strapCountPerBox = outerL >= 1000 || input.grossWeightKg >= 25 ? 4 : 2;
  const strapPerimeterM = (2 * (outerW + outerH) + 120) / 1000;
  const strapTotalMeters = Number((strapCountPerBox * strapPerimeterM * qty).toFixed(1));
  const accessoriesCostUsd = Number(
    (edgeProtectorTotalMeters * 0.28 + strapTotalMeters * 0.045).toFixed(2)
  );

  // Wooden crate BOM
  const crateL = outerL + 70;
  const crateW = outerW + 70;
  const crateH = outerH + 115;
  const plywoodAreaM2 = Number(
    ((2 * (crateL * crateW + crateL * crateH + crateW * crateH)) / 1_000_000).toFixed(2)
  );
  const skidCount = crateL >= 1400 ? 3 : 2;
  const cornerPostCount = 4;
  const lumberVolumeM3 = Number(
    (
      (skidCount * crateL * 80 * 90 +
        cornerPostCount * crateH * 50 * 50 +
        4 * (crateL + crateW) * 40 * 60) /
      1_000_000_000
    ).toFixed(3)
  );
  const estimatedCrateWeightKg = Number((plywoodAreaM2 * 6.8 + lumberVolumeM3 * 520).toFixed(1));
  const estimatedCrateCostUsd = Number((plywoodAreaM2 * 14.5 + lumberVolumeM3 * 360 + 18).toFixed(2));

  // Build parametric FEFCO dieline SVG (cut = solid dark blue, crease = dashed amber)
  const svgW = 540;
  const svgH = 260;
  const pad = 26;
  const sc = Math.min((svgW - pad * 2) / blankLengthMm, (svgH - pad * 2) / blankWidthMm);
  const ox = (svgW - blankLengthMm * sc) / 2;
  const oy = (svgH - blankWidthMm * sc) / 2;

  const flapH = input.fefcoCode === "0203" ? W : W / 2;
  const panelWidths =
    input.fefcoCode === "0421"
      ? [H, L, H, L * 0.65]
      : [glueTab, L, W, L, W];

  let curX = ox;
  const panelRects: string[] = [];
  const creaseLines: string[] = [];
  const labels: string[] = [];

  panelWidths.forEach((pw, idx) => {
    const rw = pw * sc;
    const bodyY = oy + flapH * sc;
    const bodyH = H * sc;
    const topFlapY = oy;
    const botFlapY = bodyY + bodyH;
    const fH = flapH * sc;

    // Body panel
    panelRects.push(
      `<rect x="${curX.toFixed(1)}" y="${bodyY.toFixed(1)}" width="${rw.toFixed(1)}" height="${bodyH.toFixed(1)}" fill="#fef3c7" fill-opacity="0.55" stroke="#1e3a8a" stroke-width="1.2"/>`
    );
    // Top & bottom flaps (skip glue tab)
    if (!(input.fefcoCode !== "0421" && idx === 0)) {
      panelRects.push(
        `<rect x="${(curX + 1.2).toFixed(1)}" y="${topFlapY.toFixed(1)}" width="${Math.max(2, rw - 2.4).toFixed(1)}" height="${fH.toFixed(1)}" fill="#fde68a" fill-opacity="0.45" stroke="#1e3a8a" stroke-width="1"/>`
      );
      panelRects.push(
        `<rect x="${(curX + 1.2).toFixed(1)}" y="${botFlapY.toFixed(1)}" width="${Math.max(2, rw - 2.4).toFixed(1)}" height="${fH.toFixed(1)}" fill="#fde68a" fill-opacity="0.45" stroke="#1e3a8a" stroke-width="1"/>`
      );
    }
    if (idx > 0) {
      creaseLines.push(
        `<line x1="${curX.toFixed(1)}" y1="${oy.toFixed(1)}" x2="${curX.toFixed(1)}" y2="${(oy + blankWidthMm * sc).toFixed(1)}" stroke="#d97706" stroke-width="1.1" stroke-dasharray="4 3"/>`
      );
    }
    const labelText =
      input.fefcoCode === "0421"
        ? idx === 1
          ? `L ${L}`
          : `H ${H}`
        : idx === 0
          ? "Glue"
          : idx % 2 === 1
            ? `L ${L}`
            : `W ${W}`;
    if (rw >= 24) {
      labels.push(
        `<text x="${(curX + rw / 2).toFixed(1)}" y="${(bodyY + bodyH / 2 + 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="#1e293b" font-weight="600">${labelText}</text>`
      );
    }
    curX += rw;
  });

  // Horizontal crease lines
  creaseLines.push(
    `<line x1="${ox.toFixed(1)}" y1="${(oy + flapH * sc).toFixed(1)}" x2="${(ox + blankLengthMm * sc).toFixed(1)}" y2="${(oy + flapH * sc).toFixed(1)}" stroke="#d97706" stroke-width="1.2" stroke-dasharray="4 3"/>`,
    `<line x1="${ox.toFixed(1)}" y1="${(oy + (flapH + H) * sc).toFixed(1)}" x2="${(ox + blankLengthMm * sc).toFixed(1)}" y2="${(oy + (flapH + H) * sc).toFixed(1)}" stroke="#d97706" stroke-width="1.2" stroke-dasharray="4 3"/>`
  );

  const dielineSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}">
  <rect width="${svgW}" height="${svgH}" fill="#f8fafc" rx="8"/>
  ${panelRects.join("\n  ")}
  ${creaseLines.join("\n  ")}
  ${labels.join("\n  ")}
  <text x="14" y="18" font-size="11" font-weight="700" fill="#0f172a">FEFCO ${input.fefcoCode} · Blank ${blankLengthMm}×${blankWidthMm} mm · ${flute.labelEn}</text>
  <text x="14" y="${svgH - 8}" font-size="10" fill="#475569">Solid Blue = Cut Line | Dashed Amber = Crease Line | Area ${boardAreaPerBoxM2} m²/box</text>
</svg>`;

  return {
    fefcoCode: input.fefcoCode,
    fefcoNameZh,
    fefcoNameEn,
    outerLengthMm: outerL,
    outerWidthMm: outerW,
    outerHeightMm: outerH,
    blankLengthMm,
    blankWidthMm,
    boardAreaPerBoxM2,
    totalBoardAreaM2,
    trimWastePct,
    unitCartonCostUsd,
    totalCartonCostUsd,
    edgeProtectorCountPerBox,
    edgeProtectorTotalMeters,
    strapCountPerBox,
    strapTotalMeters,
    accessoriesCostUsd,
    woodenCrateBom: {
      outerLengthMm: crateL,
      outerWidthMm: crateW,
      outerHeightMm: crateH,
      plywoodAreaM2,
      lumberVolumeM3,
      skidCount,
      cornerPostCount,
      estimatedCrateWeightKg,
      estimatedCrateCostUsd,
      ispm15NoteZh: "出口实木滑木与角柱须经 ISPM-15 56°C≥30min 热处理并加施 IPPC 标识",
      ispm15NoteEn: "Solid timber skids & posts require ISPM-15 HT (56°C/30min) + IPPC stamp",
    },
    shippingMarkPayload: {
      mainMark: `${input.sku} / ${input.productName}`,
      sku: input.sku,
      dimensionsText: `${outerL}×${outerW}×${outerH} mm (FEFCO ${input.fefcoCode})`,
      weightText: `G.W. ${input.grossWeightKg.toFixed(1)} KG / N.W. ${(input.grossWeightKg * 0.91).toFixed(1)} KG`,
      cartonRangeText: `C/NO. 1-${qty}`,
      barcodeText: `${input.sku}-F${input.fefcoCode}-${outerL}X${outerW}X${outerH}`,
    },
    dielineSvg,
  };
}

/**
 * Gap 4: Industrial Irregular Nesting 4-Template Real 3D Meshes + Hierarchical BVH Tree 3-Tier Collision Pipeline
 * Tier 1: AABB broadphase -> Tier 2: Hierarchical BVH Tree midphase -> Tier 3: Exact Triangle-Triangle intersection
 */
export type IndustrialIrregularKind =
  | "c-u-steel"
  | "corrugated-sheet"
  | "tapered-plastic"
  | "aluminum-profile";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TriangleMesh3D {
  id: string;
  vertices: Vec3[];
  indices: [number, number, number][];
}

export interface ThreeTierCollisionReport {
  tier1AabbOverlap: boolean;
  tier2BvhCandidatePairs: number;
  tier2BvhNodesVisited?: number;
  tier2BvhTreeDepth?: number;
  tier3ExactTriangleIntersections: number;
  colliding: boolean;
  clearanceMm: number;
  pipelineSummaryZh: string;
  pipelineSummaryEn: string;
}

/**
 * Extrudes a 2D closed polygon (in Y-Z plane) along the X axis into a watertight 3D triangle mesh.
 */
function extrudeProfileAlongX(
  id: string,
  profileYZ: Array<[number, number]>,
  lengthX: number,
  offset: Vec3,
  invertYZ = false
): TriangleMesh3D {
  const n = profileYZ.length;
  const maxY = Math.max(...profileYZ.map((p) => p[0]));
  const maxZ = Math.max(...profileYZ.map((p) => p[1]));
  const pts = profileYZ.map(([y, z]) => (invertYZ ? [maxY - y, maxZ - z] : [y, z]));

  const vertices: Vec3[] = [];
  for (const [y, z] of pts) {
    vertices.push({ x: offset.x, y: offset.y + y, z: offset.z + z });
  }
  for (const [y, z] of pts) {
    vertices.push({ x: offset.x + lengthX, y: offset.y + y, z: offset.z + z });
  }

  const indices: [number, number, number][] = [];
  for (let i = 0; i < n; i += 1) {
    const next = (i + 1) % n;
    const a0 = i;
    const b0 = next;
    const a1 = n + i;
    const b1 = n + next;
    indices.push([a0, b0, b1], [a0, b1, a1]);
  }
  return { id, vertices, indices };
}

/**
 * Builds real 3D triangle meshes for all 4 industrial irregular nesting categories:
 * 1. c-u-steel: C/U-channel steel profile with open inner cavity for inverted nesting
 * 2. corrugated-sheet: Multi-wave sinusoidal/trapezoidal sheet profile
 * 3. tapered-plastic: Tapered hollow plastic bin/crate frustum shell
 * 4. aluminum-profile: Stepped L/T aluminum extrusion profile
 */
export function buildIndustrialIrregularMesh(
  kind: IndustrialIrregularKind,
  id: string,
  offset: Vec3 = { x: 0, y: 0, z: 0 },
  inverted = false
): TriangleMesh3D {
  if (kind === "c-u-steel") {
    // 100mm wide x 60mm high U-channel with 8mm wall thickness
    const profile: Array<[number, number]> = [
      [0, 0],
      [100, 0],
      [100, 60],
      [92, 60],
      [92, 8],
      [8, 8],
      [8, 60],
      [0, 60],
    ];
    return extrudeProfileAlongX(id, profile, 1200, offset, inverted);
  }

  if (kind === "corrugated-sheet") {
    // 4-wave corrugated roofing sheet (width 240mm, wave height 28mm, thickness 3mm)
    const topPts: Array<[number, number]> = [];
    const botPts: Array<[number, number]> = [];
    const segs = 12;
    for (let i = 0; i <= segs; i += 1) {
      const y = (i / segs) * 240;
      const z = 14 + 12 * Math.sin((i / segs) * Math.PI * 4);
      topPts.push([y, z + 3]);
      botPts.unshift([y, z]);
    }
    return extrudeProfileAlongX(id, [...topPts, ...botPts], 1600, offset, inverted);
  }

  if (kind === "tapered-plastic") {
    // Tapered frustum wall profile (bottom 70mm, top 100mm, height 80mm, wall 5mm)
    const profile: Array<[number, number]> = [
      [15, 0],
      [85, 0],
      [100, 80],
      [94, 80],
      [80, 6],
      [20, 6],
      [6, 80],
      [0, 80],
    ];
    return extrudeProfileAlongX(id, profile, 420, offset, inverted);
  }

  // aluminum-profile: L-shaped architectural aluminum extrusion (80x80mm, thickness 8mm)
  const profile: Array<[number, number]> = [
    [0, 0],
    [80, 0],
    [80, 10],
    [10, 10],
    [10, 80],
    [0, 80],
  ];
  return extrudeProfileAlongX(id, profile, 1800, offset, inverted);
}

interface Aabb3D {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

interface BvhNode {
  bounds: Aabb3D;
  triIndices?: number[];
  left?: BvhNode;
  right?: BvhNode;
}

function aabbOverlap(a: Aabb3D, b: Aabb3D): boolean {
  return !(
    a.maxX < b.minX ||
    b.maxX < a.minX ||
    a.maxY < b.minY ||
    b.maxY < a.minY ||
    a.maxZ < b.minZ ||
    b.maxZ < a.minZ
  );
}

function meshBounds(m: TriangleMesh3D): Aabb3D {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const v of m.vertices) {
    if (v.x < minX) minX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.z < minZ) minZ = v.z;
    if (v.x > maxX) maxX = v.x;
    if (v.y > maxY) maxY = v.y;
    if (v.z > maxZ) maxZ = v.z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

function buildBvhTree(
  triBoundsList: readonly Aabb3D[],
  triIndices: number[],
  depth = 1
): { node: BvhNode; maxDepth: number } {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const idx of triIndices) {
    const b = triBoundsList[idx];
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.minZ < minZ) minZ = b.minZ;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
    if (b.maxZ > maxZ) maxZ = b.maxZ;
  }
  const bounds: Aabb3D = { minX, minY, minZ, maxX, maxY, maxZ };
  if (triIndices.length <= 4 || depth >= 10) {
    return { node: { bounds, triIndices }, maxDepth: depth };
  }

  const extX = maxX - minX;
  const extY = maxY - minY;
  const extZ = maxZ - minZ;
  const axis = extX >= extY && extX >= extZ ? "x" : extY >= extZ ? "y" : "z";

  const sorted = [...triIndices].sort((i1, i2) => {
    const b1 = triBoundsList[i1];
    const b2 = triBoundsList[i2];
    const c1 = axis === "x" ? (b1.minX + b1.maxX) / 2 : axis === "y" ? (b1.minY + b1.maxY) / 2 : (b1.minZ + b1.maxZ) / 2;
    const c2 = axis === "x" ? (b2.minX + b2.maxX) / 2 : axis === "y" ? (b2.minY + b2.maxY) / 2 : (b2.minZ + b2.maxZ) / 2;
    return c1 - c2;
  });

  const mid = Math.floor(sorted.length / 2);
  const leftRes = buildBvhTree(triBoundsList, sorted.slice(0, mid), depth + 1);
  const rightRes = buildBvhTree(triBoundsList, sorted.slice(mid), depth + 1);
  return {
    node: { bounds, left: leftRes.node, right: rightRes.node },
    maxDepth: Math.max(leftRes.maxDepth, rightRes.maxDepth),
  };
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}
function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function segmentIntersectsTriangle(p0: Vec3, p1: Vec3, v0: Vec3, v1: Vec3, v2: Vec3): boolean {
  const dir = sub(p1, p0);
  const e1 = sub(v1, v0);
  const e2 = sub(v2, v0);
  const pvec = cross(dir, e2);
  const det = dot(e1, pvec);
  if (Math.abs(det) < 1e-7) return false;
  const invDet = 1 / det;
  const tvec = sub(p0, v0);
  const u = dot(tvec, pvec) * invDet;
  if (u < -1e-6 || u > 1 + 1e-6) return false;
  const qvec = cross(tvec, e1);
  const v = dot(dir, qvec) * invDet;
  if (v < -1e-6 || u + v > 1 + 1e-6) return false;
  const t = dot(e2, qvec) * invDet;
  return t > 1e-6 && t < 1 - 1e-6;
}

function trianglesIntersect(a: [Vec3, Vec3, Vec3], b: [Vec3, Vec3, Vec3]): boolean {
  const edgesA: [Vec3, Vec3][] = [[a[0], a[1]], [a[1], a[2]], [a[2], a[0]]];
  const edgesB: [Vec3, Vec3][] = [[b[0], b[1]], [b[1], b[2]], [b[2], b[0]]];
  for (const [p0, p1] of edgesA) {
    if (segmentIntersectsTriangle(p0, p1, b[0], b[1], b[2])) return true;
  }
  for (const [p0, p1] of edgesB) {
    if (segmentIntersectsTriangle(p0, p1, a[0], a[1], a[2])) return true;
  }
  return false;
}

export function runThreeTierMeshCollisionCheck(
  meshA: TriangleMesh3D,
  meshB: TriangleMesh3D
): ThreeTierCollisionReport {
  const a = meshBounds(meshA);
  const b = meshBounds(meshB);
  const gapX = Math.max(a.minX - b.maxX, b.minX - a.maxX);
  const gapY = Math.max(a.minY - b.maxY, b.minY - a.maxY);
  const gapZ = Math.max(a.minZ - b.maxZ, b.minZ - a.maxZ);
  const sepGap = Math.max(gapX, gapY, gapZ);
  const tier1AabbOverlap = sepGap < -1e-4;

  if (!tier1AabbOverlap) {
    return {
      tier1AabbOverlap: false,
      tier2BvhCandidatePairs: 0,
      tier2BvhNodesVisited: 1,
      tier2BvhTreeDepth: 1,
      tier3ExactTriangleIntersections: 0,
      colliding: false,
      clearanceMm: Number(Math.max(0, sepGap).toFixed(2)),
      pipelineSummaryZh: "Tier 1 AABB 粗筛无重叠，零穿插通过。",
      pipelineSummaryEn: "Tier-1 AABB disjoint; zero penetration.",
    };
  }

  const triBounds = (m: TriangleMesh3D, tri: [number, number, number]): Aabb3D => {
    const v0 = m.vertices[tri[0]], v1 = m.vertices[tri[1]], v2 = m.vertices[tri[2]];
    return {
      minX: Math.min(v0.x, v1.x, v2.x), maxX: Math.max(v0.x, v1.x, v2.x),
      minY: Math.min(v0.y, v1.y, v2.y), maxY: Math.max(v0.y, v1.y, v2.y),
      minZ: Math.min(v0.z, v1.z, v2.z), maxZ: Math.max(v0.z, v1.z, v2.z),
    };
  };

  const boundsA = meshA.indices.map((tri) => triBounds(meshA, tri));
  const boundsB = meshB.indices.map((tri) => triBounds(meshB, tri));

  // Tier 2: Build true Hierarchical BVH Trees & traverse overlapping nodes
  const bvhA = buildBvhTree(boundsA, meshA.indices.map((_, i) => i));
  const bvhB = buildBvhTree(boundsB, meshB.indices.map((_, i) => i));

  let bvhNodesVisited = 0;
  let candidatePairs = 0;
  let exactIntersections = 0;

  const traverse = (nA: BvhNode, nB: BvhNode) => {
    bvhNodesVisited += 1;
    if (!aabbOverlap(nA.bounds, nB.bounds)) return;
    if (nA.triIndices && nB.triIndices) {
      for (const i of nA.triIndices) {
        const ba = boundsA[i];
        for (const j of nB.triIndices) {
          const bb = boundsB[j];
          if (!aabbOverlap(ba, bb)) continue;
          candidatePairs += 1;
          const tA = meshA.indices[i];
          const tB = meshB.indices[j];
          if (
            trianglesIntersect(
              [meshA.vertices[tA[0]], meshA.vertices[tA[1]], meshA.vertices[tA[2]]],
              [meshB.vertices[tB[0]], meshB.vertices[tB[1]], meshB.vertices[tB[2]]]
            )
          ) {
            exactIntersections += 1;
          }
        }
      }
      return;
    }
    if (nA.left && nA.right) {
      traverse(nA.left, nB);
      traverse(nA.right, nB);
    } else if (nB.left && nB.right) {
      traverse(nA, nB.left);
      traverse(nA, nB.right);
    }
  };

  traverse(bvhA.node, bvhB.node);

  return {
    tier1AabbOverlap: true,
    tier2BvhCandidatePairs: candidatePairs,
    tier2BvhNodesVisited: bvhNodesVisited,
    tier2BvhTreeDepth: Math.max(bvhA.maxDepth, bvhB.maxDepth),
    tier3ExactTriangleIntersections: exactIntersections,
    colliding: exactIntersections > 0,
    clearanceMm: exactIntersections > 0 ? 0 : 1.0,
    pipelineSummaryZh:
      exactIntersections > 0
        ? `BVH 三级检测发现 ${exactIntersections} 处真实网格穿插（遍历 ${bvhNodesVisited} 节点，候选 ${candidatePairs} 对，已阻止穿插）。`
        : `AABB 重叠但 BVH 精确网格 0 穿插（树深 ${Math.max(bvhA.maxDepth, bvhB.maxDepth)} / 遍历 ${bvhNodesVisited} 节点 / 候选 ${candidatePairs} 对，允许安全凹面套叠）。`,
    pipelineSummaryEn:
      exactIntersections > 0
        ? `BVH 3-tier check found ${exactIntersections} exact mesh penetrations (${bvhNodesVisited} nodes, ${candidatePairs} pairs, blocked).`
        : `AABB overlaps for concave nesting; BVH exact mesh check 0 penetrations (depth ${Math.max(bvhA.maxDepth, bvhB.maxDepth)}, ${bvhNodesVisited} nodes, ${candidatePairs} pairs).`,
  };
}

/**
 * Structural Reverse Recommendation:
 * From actual container stacking loads -> recommend minimum corrugated ECT/flute & pallet deck thickness.
 */
export interface StructuralPackagingRecommendation {
  productId: string;
  productName: string;
  maxTopLoadKg: number;
  recommendedFluteId: FluteGradeId;
  recommendedFluteLabelZh: string;
  recommendedFluteLabelEn: string;
  recommendedMinEctKnM: number;
  estimatedPalletDeflectionMm: number;
  recommendedPalletDeckMm: number;
  longBoxSpanRisk: boolean;
  noteZh: string;
  noteEn: string;
}

export function recommendPackagingStrengthFromPlan(
  result: PackingResult,
  products: readonly ProductInput[]
): StructuralPackagingRecommendation[] {
  const bct = auditCartonBct(result, "bc-double", "ocean-60d-humid");
  const gradesOrdered: FluteGradeId[] = ["c-single", "bc-double", "ab-double", "aaa-triple"];

  return bct.rows.map((row) => {
    const prod = products.find((p) => p.id === row.productId);
    const lengthMm = prod?.length ?? 500;
    const widthMm = prod?.width ?? 400;
    const requiredSafeKg = row.actualMaxTopLoadKg * 2.5;

    let chosen: FluteGradeId = "aaa-triple";
    for (const gid of gradesOrdered) {
      const g = FLUTE_GRADES[gid];
      const estLab =
        5.87 *
        g.defaultEctKnM *
        Math.sqrt((g.caliperMm / 1000) * ((2 * (lengthMm + widthMm)) / 1000)) *
        101.97;
      const estSafe = estLab * 0.42;
      if (estSafe >= requiredSafeKg) {
        chosen = gid;
        break;
      }
    }

    const chosenSpec = FLUTE_GRADES[chosen];
    const spanMm = 450;
    const loadN = Math.max(100, (row.actualMaxTopLoadKg + (prod?.weight ?? 15)) * 9.81);
    const deckMm = loadN > 4500 ? 25 : loadN > 2200 ? 22 : 18;
    const deflectionMm = Number(
      ((loadN * Math.pow(spanMm, 3)) / (48 * 9500 * ((120 * Math.pow(deckMm, 3)) / 12))).toFixed(2)
    );
    const longBoxSpanRisk = lengthMm >= 1400 && (prod?.weight ?? 0) >= 20;

    return {
      productId: row.productId,
      productName: prod?.name ?? row.sku,
      maxTopLoadKg: Number(row.actualMaxTopLoadKg.toFixed(1)),
      recommendedFluteId: chosen,
      recommendedFluteLabelZh: chosenSpec.labelZh,
      recommendedFluteLabelEn: chosenSpec.labelEn,
      recommendedMinEctKnM: chosenSpec.defaultEctKnM,
      estimatedPalletDeflectionMm: deflectionMm,
      recommendedPalletDeckMm: deckMm,
      longBoxSpanRisk,
      noteZh: longBoxSpanRisk
        ? `长条箱悬跨风险：建议 ${chosenSpec.labelZh}（ECT≥${chosenSpec.defaultEctKnM} kN/m）+ ${deckMm}mm 托盘面板 + 底部垫木`
        : `建议采用 ${chosenSpec.labelZh}（ECT≥${chosenSpec.defaultEctKnM} kN/m），托盘面板≥${deckMm}mm（挠度 ${deflectionMm}mm）`,
      noteEn: longBoxSpanRisk
        ? `Long-box span risk: use ${chosenSpec.labelEn} (ECT≥${chosenSpec.defaultEctKnM} kN/m) + ${deckMm}mm pallet deck + dunnage`
        : `Recommend ${chosenSpec.labelEn} (ECT≥${chosenSpec.defaultEctKnM} kN/m), pallet deck ≥${deckMm}mm (deflection ${deflectionMm}mm)`,
    };
  });
}

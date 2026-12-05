import type { ContainerSpec, ProductInput } from "./types";

export type PalletLayerPattern = "column" | "interlock" | "brick" | "pinwheel";

export interface PalletLoadRatings {
  staticLoadKg: number;
  dynamicLoadKg: number;
  rackLoadKg: number;
  maxOverhangMm: number;
}

export interface PalletSpecCandidate {
  id: string;
  name: string;
  lengthMm: number;
  widthMm: number;
  deckHeightMm: number;
  tareKg: number;
  unitCostUsd: number;
  material: "wood" | "plastic" | "plywood" | "steel";
  ratings: PalletLoadRatings;
}

export interface LayerPatternResult {
  pattern: PalletLayerPattern;
  cartonsPerLayer: number;
  usedLengthMm: number;
  usedWidthMm: number;
  overhangLengthMm: number;
  overhangWidthMm: number;
  areaUtilization: number;
  stabilityScore: number; // 0..100
  interlocked: boolean;
}

export interface EconomicPalletOption {
  spec: PalletSpecCandidate;
  bestPattern: LayerPatternResult;
  layersPerPallet: number;
  cartonsPerPallet: number;
  palletGrossWeightKg: number;
  palletHeightMm: number;
  palletsPerContainer: number;
  totalCartonsPerContainer: number;
  palletMaterialVolumeM3: number;
  totalPalletCostUsd: number;
  costPerCartonUsd: number;
  ratingChecks: {
    dynamicOk: boolean;
    staticOk: boolean;
    rackOk: boolean;
    overhangOk: boolean;
  };
  allChecksPassed: boolean;
}

export const STANDARD_PALLET_CANDIDATES: readonly PalletSpecCandidate[] = [
  { id: "eur1", name: "EUR 1 (1200×800)", lengthMm: 1200, widthMm: 800, deckHeightMm: 144, tareKg: 25, unitCostUsd: 16, material: "wood", ratings: { staticLoadKg: 4000, dynamicLoadKg: 1500, rackLoadKg: 1000, maxOverhangMm: 25 } },
  { id: "eur2", name: "EUR 2 (1200×1000)", lengthMm: 1200, widthMm: 1000, deckHeightMm: 144, tareKg: 28, unitCostUsd: 19, material: "wood", ratings: { staticLoadKg: 4500, dynamicLoadKg: 1500, rackLoadKg: 1000, maxOverhangMm: 25 } },
  { id: "gma", name: "US GMA (1219×1016)", lengthMm: 1219, widthMm: 1016, deckHeightMm: 144, tareKg: 26, unitCostUsd: 18, material: "wood", ratings: { staticLoadKg: 4500, dynamicLoadKg: 1500, rackLoadKg: 1000, maxOverhangMm: 25 } },
  { id: "asia", name: "Asia Standard (1100×1100)", lengthMm: 1100, widthMm: 1100, deckHeightMm: 144, tareKg: 24, unitCostUsd: 17, material: "wood", ratings: { staticLoadKg: 4000, dynamicLoadKg: 1200, rackLoadKg: 800, maxOverhangMm: 20 } },
  { id: "iso", name: "ISO Square (1067×1067)", lengthMm: 1067, widthMm: 1067, deckHeightMm: 144, tareKg: 23, unitCostUsd: 17, material: "wood", ratings: { staticLoadKg: 4000, dynamicLoadKg: 1200, rackLoadKg: 800, maxOverhangMm: 20 } },
];

export function generatePalletLayerPatterns(
  carton: Pick<ProductInput, "length" | "width" | "height">,
  palletLengthMm: number,
  palletWidthMm: number,
  maxOverhangMm = 0,
): LayerPatternResult[] {
  const effL = palletLengthMm + maxOverhangMm * 2;
  const effW = palletWidthMm + maxOverhangMm * 2;
  const l = carton.length;
  const w = carton.width;
  const palletArea = Math.max(1, palletLengthMm * palletWidthMm);

  const makeResult = (
    pattern: PalletLayerPattern,
    count: number,
    usedL: number,
    usedW: number,
    stabilityScore: number,
    interlocked: boolean,
  ): LayerPatternResult => ({
    pattern,
    cartonsPerLayer: count,
    usedLengthMm: Math.round(usedL),
    usedWidthMm: Math.round(usedW),
    overhangLengthMm: Math.max(0, Math.round((usedL - palletLengthMm) / 2)),
    overhangWidthMm: Math.max(0, Math.round((usedW - palletWidthMm) / 2)),
    areaUtilization: Number(Math.min(1.2, (count * l * w) / palletArea).toFixed(4)),
    stabilityScore,
    interlocked,
  });

  // 1. Column (aligned grid, best of 0° or 90°)
  const c1 = Math.floor(effL / l) * Math.floor(effW / w);
  const c2 = Math.floor(effL / w) * Math.floor(effW / l);
  const colRes = c1 >= c2
    ? makeResult("column", c1, Math.floor(effL / l) * l, Math.floor(effW / w) * w, 72, false)
    : makeResult("column", c2, Math.floor(effL / w) * w, Math.floor(effW / l) * l, 72, false);

  // 2. Interlock (mixed strips: k rows of L-along-X + remainder rows of W-along-X)
  let bestInterlock = makeResult("interlock", 0, 0, 0, 88, true);
  const maxRowsA = Math.floor(effW / w);
  for (let rowsA = 0; rowsA <= maxRowsA; rowsA++) {
    const remW = effW - rowsA * w;
    const rowsB = Math.floor(remW / l);
    const cntA = rowsA * Math.floor(effL / l);
    const cntB = rowsB * Math.floor(effL / w);
    const total = cntA + cntB;
    const usedL = Math.max(rowsA > 0 ? Math.floor(effL / l) * l : 0, rowsB > 0 ? Math.floor(effL / w) * w : 0);
    const usedW = rowsA * w + rowsB * l;
    if (total > bestInterlock.cartonsPerLayer) {
      bestInterlock = makeResult("interlock", total, usedL, usedW, rowsA > 0 && rowsB > 0 ? 92 : 84, rowsA > 0 && rowsB > 0);
    }
  }

  // 3. Brick (staggered cross-bond: alternating strips along X and Y)
  let bestBrick = makeResult("brick", 0, 0, 0, 94, true);
  const maxColsA = Math.floor(effL / l);
  for (let colsA = 0; colsA <= maxColsA; colsA++) {
    const remL = effL - colsA * l;
    const colsB = Math.floor(remL / w);
    const cntA = colsA * Math.floor(effW / w);
    const cntB = colsB * Math.floor(effW / l);
    const total = cntA + cntB;
    const usedL = colsA * l + colsB * w;
    const usedW = Math.max(colsA > 0 ? Math.floor(effW / w) * w : 0, colsB > 0 ? Math.floor(effW / l) * l : 0);
    if (total > bestBrick.cartonsPerLayer) {
      bestBrick = makeResult("brick", total, usedL, usedW, colsA > 0 && colsB > 0 ? 95 : 85, colsA > 0 && colsB > 0);
    }
  }

  // 4. Pinwheel (4-quadrant rotational lock when L + W fits within effL and effW)
  let pinwheelCount = 0;
  let pinUsedL = 0;
  let pinUsedW = 0;
  if (l + w <= effL + 1e-3 && l + w <= effW + 1e-3) {
    const ringSide = l + w;
    const nx = Math.floor(effL / ringSide);
    const ny = Math.floor(effW / ringSide);
    pinwheelCount = nx * ny * 4;
    pinUsedL = nx * ringSide;
    pinUsedW = ny * ringSide;
  }
  const pinRes = makeResult("pinwheel", pinwheelCount, pinUsedL, pinUsedW, pinwheelCount > 0 ? 98 : 0, pinwheelCount > 0);

  return [colRes, bestInterlock, bestBrick, pinRes]
    .filter(r => r.cartonsPerLayer > 0)
    .sort((a, b) => b.cartonsPerLayer - a.cartonsPerLayer || b.stabilityScore - a.stabilityScore);
}

export function suggestCustomEconomicPallet(
  carton: Pick<ProductInput, "length" | "width" | "height" | "weight">,
  container: ContainerSpec,
  clearanceMm = 10,
): PalletSpecCandidate {
  const usableW = Math.max(600, container.width - clearanceMm * 2);
  // Target 2-across inside container width (e.g., ~1150mm) or 1-across wide pallet
  const targetW = Math.min(1200, Math.floor(usableW / 2));
  const bestN = Math.max(1, Math.floor(targetW / Math.min(carton.length, carton.width)));
  const optW = Math.max(800, Math.min(targetW, Math.ceil(bestN * Math.min(carton.length, carton.width) / 10) * 10));
  const maxSide = Math.max(carton.length, carton.width);
  const optL = maxSide > 1250 ? Math.min(Math.max(800, container.length - clearanceMm * 2), Math.ceil(maxSide / 10) * 10) : Math.max(800, Math.min(1250, Math.ceil(Math.max(1, Math.floor(1200 / maxSide)) * maxSide / 10) * 10));
  const areaRatio = (optL * optW) / (1200 * 1000);
  return {
    id: "custom-optimal",
    name: `自动最优定制托盘 (${optL}×${optW})`,
    lengthMm: optL,
    widthMm: optW,
    deckHeightMm: 144,
    tareKg: Number((22 * areaRatio + 4).toFixed(1)),
    unitCostUsd: Number((15 * areaRatio + 5).toFixed(2)),
    material: "wood",
    ratings: { staticLoadKg: 4000, dynamicLoadKg: 1500, rackLoadKg: 1000, maxOverhangMm: 15 },
  };
}

export function compareEconomicPalletPlans(
  carton: ProductInput,
  container: ContainerSpec,
  options?: {
    clearanceMm?: number;
    maxCargoHeightMm?: number;
    containerFreightUsd?: number;
    requireRackSupport?: boolean;
    candidates?: readonly PalletSpecCandidate[];
  },
): EconomicPalletOption[] {
  const clearance = options?.clearanceMm ?? 10;
  const freightUsd = options?.containerFreightUsd ?? 3500;
  const usableL = Math.max(1, container.length - clearance * 2);
  const usableW = Math.max(1, container.width - clearance * 2);
  const doorH = container.loadingAccess === "open" ? container.height : Math.min(container.height, container.doorHeight);
  const usableH = Math.max(1, doorH - clearance);

  const specs = [...(options?.candidates ?? STANDARD_PALLET_CANDIDATES), suggestCustomEconomicPallet(carton, container, clearance)];
  const results: EconomicPalletOption[] = [];

  for (const spec of specs) {
    const patterns = generatePalletLayerPatterns(carton, spec.lengthMm, spec.widthMm, spec.ratings.maxOverhangMm);
    if (!patterns.length) continue;
    const bestPattern = patterns[0];
    const maxCargoH = options?.maxCargoHeightMm
      ? Math.min(options.maxCargoHeightMm, usableH - spec.deckHeightMm)
      : usableH - spec.deckHeightMm;
    if (maxCargoH < carton.height) continue;

    const maxLayersByHeight = Math.floor(maxCargoH / carton.height);
    const maxLayersByStack = carton.stackable === false ? 1 : carton.maxStackLayers > 0 ? Math.min(maxLayersByHeight, carton.maxStackLayers) : maxLayersByHeight;
    const layerWeight = bestPattern.cartonsPerLayer * carton.weight;
    const maxLayersByDynamic = layerWeight > 0 ? Math.floor(spec.ratings.dynamicLoadKg / layerWeight) : maxLayersByStack;
    const layersPerPallet = Math.max(1, Math.min(maxLayersByStack, maxLayersByDynamic));
    const cartonsPerPallet = bestPattern.cartonsPerLayer * layersPerPallet;
    const cargoWeight = cartonsPerPallet * carton.weight;
    const palletGrossWeightKg = Number((cargoWeight + spec.tareKg).toFixed(2));
    const palletHeightMm = spec.deckHeightMm + layersPerPallet * carton.height;

    // Pallets per container floor (best of 0° or 90° layout)
    const p1 = Math.floor(usableL / spec.lengthMm) * Math.floor(usableW / spec.widthMm);
    const p2 = Math.floor(usableL / spec.widthMm) * Math.floor(usableW / spec.lengthMm);
    const floorSpots = Math.max(p1, p2);
    const doubleStackTiers = palletHeightMm * 2 <= usableH && cargoWeight * 2 <= spec.ratings.staticLoadKg ? 2 : 1;
    const maxPalletsByWeight = palletGrossWeightKg > 0 ? Math.floor(container.maxWeight / palletGrossWeightKg) : floorSpots * doubleStackTiers;
    const palletsPerContainer = Math.min(floorSpots * doubleStackTiers, maxPalletsByWeight);
    if (palletsPerContainer <= 0) continue;

    const totalCartonsPerContainer = palletsPerContainer * cartonsPerPallet;
    const palletMaterialVolumeM3 = Number(((spec.lengthMm * spec.widthMm * spec.deckHeightMm * 0.38) / 1e9).toFixed(4));
    const totalPalletCostUsd = Number((palletsPerContainer * spec.unitCostUsd).toFixed(2));
    const costPerCartonUsd = totalCartonsPerContainer > 0 ? Number(((freightUsd + totalPalletCostUsd) / totalCartonsPerContainer).toFixed(3)) : Infinity;

    const ratingChecks = {
      dynamicOk: cargoWeight <= spec.ratings.dynamicLoadKg + 1e-6,
      staticOk: cargoWeight * doubleStackTiers <= spec.ratings.staticLoadKg + 1e-6,
      rackOk: !options?.requireRackSupport || cargoWeight <= spec.ratings.rackLoadKg + 1e-6,
      overhangOk: bestPattern.overhangLengthMm <= spec.ratings.maxOverhangMm && bestPattern.overhangWidthMm <= spec.ratings.maxOverhangMm,
    };

    results.push({
      spec,
      bestPattern,
      layersPerPallet,
      cartonsPerPallet,
      palletGrossWeightKg,
      palletHeightMm,
      palletsPerContainer,
      totalCartonsPerContainer,
      palletMaterialVolumeM3,
      totalPalletCostUsd,
      costPerCartonUsd,
      ratingChecks,
      allChecksPassed: Object.values(ratingChecks).every(Boolean),
    });
  }

  return results.sort((a, b) => Number(b.allChecksPassed) - Number(a.allChecksPassed) || a.costPerCartonUsd - b.costPerCartonUsd || b.totalCartonsPerContainer - a.totalCartonsPerContainer);
}

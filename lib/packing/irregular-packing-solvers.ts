import type { ContainerSpec } from "./types";

export interface CylinderPackingResult {
  layout: "hexagonal" | "rectangular";
  countPerLayer: number;
  layers: number;
  totalCount: number;
  positionsMm: Array<{ x: number; y: number; z: number }>;
  areaUtilization: number;
  gainOverGridPct: number;
}

export interface LShapeNestingResult {
  pairedBlockMm: { length: number; width: number; height: number };
  singleAabbVolumeMm3: number;
  pairedVolumePerUnitMm3: number;
  volumeSavedPct: number;
  maxUnitsInContainer: number;
}

export interface TubeNestingResult {
  outerCount: number;
  innerNestedCount: number;
  totalNestedUnits: number;
  spaceUtilizationGainPct: number;
}

/**
 * Compares staggered hexagonal close-packing vs. orthogonal grid packing for cylindrical drums/rolls
 * standing upright inside a container footprint, returning the higher-capacity layout and coordinates.
 */
export function solveCylinderClosePacking(
  diameterMm: number,
  heightMm: number,
  container: Pick<ContainerSpec, "length" | "width" | "height">,
  options?: { clearanceMm?: number; maxStackLayers?: number },
): CylinderPackingResult {
  const clr = Math.max(0, options?.clearanceMm ?? 10);
  const usableL = Math.max(0, container.length - clr * 2);
  const usableW = Math.max(0, container.width - clr * 2);
  const usableH = Math.max(0, container.height - clr);
  const d = Math.max(1, diameterMm);
  const h = Math.max(1, heightMm);

  const maxLayersRaw = Math.floor(usableH / h);
  const layers = options?.maxStackLayers && options.maxStackLayers > 0
    ? Math.min(maxLayersRaw, options.maxStackLayers)
    : maxLayersRaw;

  if (layers <= 0 || usableL < d || usableW < d) {
    return {
      layout: "rectangular",
      countPerLayer: 0,
      layers: 0,
      totalCount: 0,
      positionsMm: [],
      areaUtilization: 0,
      gainOverGridPct: 0,
    };
  }

  // Orthogonal grid
  const gridCols = Math.floor(usableL / d);
  const gridRows = Math.floor(usableW / d);
  const gridCount = gridCols * gridRows;

  // Hexagonal close packing (staggered rows along width, pitch = d * sqrt(3)/2)
  const hexPositions: Array<{ x: number; y: number }> = [];
  const rowPitch = d * (Math.sqrt(3) / 2);
  let rowIdx = 0;
  while (true) {
    const cy = d / 2 + rowIdx * rowPitch;
    if (cy + d / 2 > usableW + 1e-6) break;
    const xOffset = rowIdx % 2 === 1 ? d / 2 : 0;
    let colIdx = 0;
    while (true) {
      const cx = xOffset + d / 2 + colIdx * d;
      if (cx + d / 2 > usableL + 1e-6) break;
      hexPositions.push({ x: Math.round(cx - d / 2 + clr), y: Math.round(cy - d / 2 + clr) });
      colIdx++;
    }
    rowIdx++;
  }

  const useHex = hexPositions.length > gridCount;
  const layerPositions: Array<{ x: number; y: number }> = useHex
    ? hexPositions
    : Array.from({ length: gridRows }, (_, r) =>
        Array.from({ length: gridCols }, (_, c) => ({
          x: Math.round(clr + c * d),
          y: Math.round(clr + r * d),
        })),
      ).flat();

  const positionsMm: Array<{ x: number; y: number; z: number }> = [];
  for (let layer = 0; layer < layers; layer++) {
    const z = Math.round(layer * h);
    for (const pos of layerPositions) {
      positionsMm.push({ x: pos.x, y: pos.y, z });
    }
  }

  const circleArea = Math.PI * (d / 2) * (d / 2);
  const areaUtilization = Number(
    Math.min(1, (layerPositions.length * circleArea) / Math.max(1, usableL * usableW)).toFixed(4),
  );
  const gainOverGridPct =
    gridCount > 0 ? Number((((layerPositions.length - gridCount) / gridCount) * 100).toFixed(1)) : 0;

  return {
    layout: useHex ? "hexagonal" : "rectangular",
    countPerLayer: layerPositions.length,
    layers,
    totalCount: positionsMm.length,
    positionsMm,
    areaUtilization,
    gainOverGridPct: Math.max(0, gainOverGridPct),
  };
}

/**
 * Evaluates 180-degree rotated interlocking pairing of identical L-shaped cargo
 * (e.g. sofas, machinery frames, corner desks) to reclaim recessed void volume.
 */
export function solveLShapeInterlockPairing(
  dims: { lengthMm: number; widthMm: number; heightMm: number; legLengthMm: number; legWidthMm: number },
  container: Pick<ContainerSpec, "length" | "width" | "height">,
  clearanceMm = 10,
): LShapeNestingResult {
  const L = Math.max(1, dims.lengthMm);
  const W = Math.max(1, dims.widthMm);
  const H = Math.max(1, dims.heightMm);
  const legL = Math.min(L, Math.max(1, dims.legLengthMm));
  const legW = Math.min(W, Math.max(1, dims.legWidthMm));

  // Two L-shapes rotated 180° form a tight rectangle of (L + legL) × W × H or L × (W + legW) × H
  const optA = { length: L + legL, width: W, height: H };
  const optB = { length: L, width: W + legW, height: H };
  const paired = optA.length * optA.width <= optB.length * optB.width ? optA : optB;

  const singleAabb = L * W * H;
  const pairedPerUnit = (paired.length * paired.width * paired.height) / 2;
  const savedPct = Math.max(0, Number((((singleAabb - pairedPerUnit) / singleAabb) * 100).toFixed(1)));

  const usableL = Math.max(0, container.length - clearanceMm * 2);
  const usableW = Math.max(0, container.width - clearanceMm * 2);
  const usableH = Math.max(0, container.height - clearanceMm);
  const layers = Math.floor(usableH / paired.height);
  const pairsA = Math.floor(usableL / paired.length) * Math.floor(usableW / paired.width);
  const pairsB = Math.floor(usableL / paired.width) * Math.floor(usableW / paired.length);
  const maxUnitsInContainer = Math.max(pairsA, pairsB) * 2 * layers;

  return {
    pairedBlockMm: paired,
    singleAabbVolumeMm3: singleAabb,
    pairedVolumePerUnitMm3: Math.round(pairedPerUnit),
    volumeSavedPct: savedPct,
    maxUnitsInContainer,
  };
}

/**
 * Evaluates concentric nesting of smaller tubes/pipes inside larger hollow tubes.
 */
export function solveHollowTubeNesting(
  outerTube: { innerDiameterMm: number; lengthMm: number; count: number },
  innerTube: { outerDiameterMm: number; lengthMm: number; count: number },
  radialClearanceMm = 6,
): TubeNestingResult {
  const canNest =
    innerTube.outerDiameterMm + radialClearanceMm * 2 <= outerTube.innerDiameterMm &&
    innerTube.lengthMm <= outerTube.lengthMm;
  if (!canNest || outerTube.count <= 0 || innerTube.count <= 0) {
    return {
      outerCount: outerTube.count,
      innerNestedCount: 0,
      totalNestedUnits: outerTube.count,
      spaceUtilizationGainPct: 0,
    };
  }
  const nested = Math.min(outerTube.count, innerTube.count);
  const gainPct = Number(((nested / Math.max(1, outerTube.count)) * 100).toFixed(1));
  return {
    outerCount: outerTube.count,
    innerNestedCount: nested,
    totalNestedUnits: outerTube.count + nested,
    spaceUtilizationGainPct: gainPct,
  };
}

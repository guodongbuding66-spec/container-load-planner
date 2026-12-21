import { kitWallSearch, levelKitWalls } from "./kit-walls";
import { scanTransportGaps } from "./transport-gaps";
import { automaticGroups, placedQuantities, resolveKitQuantities, resolvePlacedQuantities } from "./automatic-quantities";
import { assertValidRequest, MAX_VISIBLE_PLACEMENTS, pack, recommendedPracticalTarget, rebuildPlacementLayers, restorePackingSnapshot } from "./engine";
import { normalizedSetCode, normalizedUnitsPerSet } from "./set-utils";
import { availablePackingVolume } from "./site-exclusions";
import type { PackingRequest, PackingResult, PlacedBox, ProductInput } from "./types";

const cartonsPerUnit = (p: ProductInput) => normalizedSetCode(p) ? normalizedUnitsPerSet(p) : 1;

function automaticStock(request: PackingRequest, products: ProductInput[]) {
  const groups = automaticGroups(products);
  const fixed = products.filter(product => !product.autoQuantity);
  // Space bounds from box dimensions apply only to full rectangular, non-nesting loads.
  const rectangular = products.every(p => (!p.cargoShape || p.cargoShape === "box") && !p.solidModel && !p.nestingDeltaHeightMm);
  const volumeOf = (p: ProductInput) => p.length * p.width * p.height;
  const remainingVolume = rectangular
    ? availablePackingVolume(request.container, request.clearance) - fixed.reduce((sum, p) => sum + p.quantity * volumeOf(p), 0)
    : Infinity;
  const remainingWeight = request.container.maxWeight - fixed.reduce((sum, p) => sum + p.quantity * p.weight, 0);
  const cartonBudget = MAX_VISIBLE_PLACEMENTS - fixed.reduce((sum, p) => sum + p.quantity, 0);
  const bounds = groups.map(group => {
    const cartons = group.reduce((sum, p) => sum + cartonsPerUnit(p), 0);
    const volume = group.reduce((sum, p) => sum + cartonsPerUnit(p) * volumeOf(p), 0);
    const weight = group.reduce((sum, p) => sum + cartonsPerUnit(p) * p.weight, 0);
    const units = Math.max(0, Math.floor(Math.min(
      cartonBudget / cartons,
      remainingVolume / volume + 1e-8,
      weight ? remainingWeight / weight + 1e-8 : Infinity,
    )));
    return { group, cartons, units };
  });
  return bounds;
}

function trialProducts(products: ProductInput[], bounds: ReturnType<typeof automaticStock>, fraction: number) {
  const stock = new Map<string, number>();
  const fixedCartons = products.reduce((sum, p) => sum + (p.autoQuantity ? 0 : p.quantity), 0);
  let remaining = Math.max(0, MAX_VISIBLE_PLACEMENTS - fixedCartons);
  const quantityFor = new Map(bounds.map(row => [row, Math.floor(row.units * fraction)]));
  const requestedCartons = bounds.reduce((sum, row) => sum + quantityFor.get(row)! * row.cartons, 0);
  const ratio = requestedCartons > 0 ? Math.min(1, remaining / requestedCartons) : 1;
  for (const row of bounds) {
    const units = Math.min(Math.floor(remaining / row.cartons), Math.floor(quantityFor.get(row)! * ratio));
    remaining -= units * row.cartons;
    for (const p of row.group) stock.set(p.id, units * cartonsPerUnit(p));
  }
  return products.map(p => p.autoQuantity
    ? { ...p, autoQuantity: undefined, quantity: stock.get(p.id) ?? 0, mustLoad: false }
    : { ...p, mustLoad: true });
}

function overlapsFootprint(a: PlacedBox, b: PlacedBox) {
  return a.x < b.x + b.dx - 1e-4 && b.x < a.x + a.dx - 1e-4
    && a.y < b.y + b.dy - 1e-4 && b.y < a.y + a.dy - 1e-4;
}

/**
 * A rectangular trial may arrange individual components in separate blocks.
 * Drop only unsupported tails, rebuild complete-kit tracing, then validate the entire layout.
 */
function trimToCompleteKits(boxes: readonly PlacedBox[], products: ProductInput[], unitCap = Infinity): PlacedBox[] | null {
  const counts = placedQuantities(boxes);
  const caps = new Map<string, number>();
  for (const group of automaticGroups(products)) {
    if (!normalizedSetCode(group[0]) && !Number.isFinite(unitCap)) continue;
    const kits = Math.min(unitCap, ...group.map(p => Math.floor((counts.get(p.id) ?? 0) / cartonsPerUnit(p))));
    for (const p of group) caps.set(p.id, kits * cartonsPerUnit(p));
  }

  const retained: PlacedBox[] = [];
  for (const box of [...boxes].sort((a, b) => b.z - a.z)) {
    const cap = caps.get(box.productId);
    if (cap !== undefined && counts.get(box.productId)! > cap
      && !retained.some(top => Math.abs(top.z - box.z - box.dz) <= 1e-4 && overlapsFootprint(box, top))) {
      counts.set(box.productId, counts.get(box.productId)! - 1);
    } else retained.push(box);
  }
  if ([...caps].some(([id, cap]) => (counts.get(id) ?? 0) !== cap)) return null;

  const byId = new Map(products.map(p => [p.id, p]));
  const nextNumber = new Map<string, number>();
  const itemOffsets = new Map<string, number>();
  const nextOffset = new Map<string, number>();
  for (const product of products) {
    const code = normalizedSetCode(product);
    if (!code) continue;
    const offset = nextOffset.get(code) ?? 0;
    itemOffsets.set(product.id, offset);
    nextOffset.set(code, offset + normalizedUnitsPerSet(product));
  }
  return retained.reverse().map(box => {
    const product = byId.get(box.productId)!;
    const code = normalizedSetCode(product);
    if (!code) return box;
    const index = nextNumber.get(box.productId) ?? 0;
    const units = normalizedUnitsPerSet(product);
    nextNumber.set(box.productId, index + 1);
    return { ...box, setCode: code, setNumber: Math.floor(index / units) + 1, setItemNumber: itemOffsets.get(box.productId)! + index % units + 1 };
  });
}

export function packAutomaticOrder(request: PackingRequest): PackingResult {
  const started = performance.now();
  assertValidRequest(request);
  const products = resolveKitQuantities(request.products);
  request = { ...request, products };
  const fixed = products.filter(p => !p.autoQuantity);
  const bounds = automaticStock(request, products);
  let best: PackingResult | undefined;
  let bestAutomatic = -1;
  let bestGap: ReturnType<typeof scanTransportGaps> | undefined;
  const consider = (placements: PlacedBox[], trial?: PackingResult) => {
    if (trial && (!trial.validation.valid || trial.metrics.loadedCount !== trial.placements.length)) return;
    const loaded = placedQuantities(placements);
    if (fixed.some(p => (loaded.get(p.id) ?? 0) !== p.quantity)) return;
    const count = products.reduce((sum, p) => sum + (p.autoQuantity ? loaded.get(p.id) ?? 0 : 0), 0);
    if (count < bestAutomatic) return;
    const gap = scanTransportGaps(placements, request.container, request.clearance, { internalOnly: true });
    if (count === bestAutomatic && bestGap) {
      if (bestGap.complete && !gap.complete) return;
      if (bestGap.complete === gap.complete) {
        const gapDelta = gap.largestClearTravelMm - bestGap.largestClearTravelMm
          || gap.largestInternalMm - bestGap.largestInternalMm
          || gap.internalExposedAreaMm2 - bestGap.internalExposedAreaMm2;
        if (gapDelta >= 0) return;
      }
    }
    const resolved = resolvePlacedQuantities(products, loaded);
    // Inferred stock and temporary trial priorities must never leak into the order or its audit.
    try {
      best = restorePackingSnapshot({ ...request, products: resolved }, { strategy: request.strategy ?? "maximum", ...trial, placements });
      best.warnings = trial?.warnings ?? ["分区排布已通过坐标校验，请复核现场堆码、承重及运输固定。 / Section layout validated. Review stacking, bearing and cargo securing before loading."];
      bestAutomatic = count;
      bestGap = gap;
    } catch {
      // A trial is only a search candidate; retain the independently checked candidate.
    }
  };

  if (bounds.some(row => row.units > 0)) {
    const geometryTrial = !request.floorPallets && !request.container.engineering && !request.container.exclusions?.length
      && products.length <= 12 && products.every(p => (!p.cargoShape || p.cargoShape === "box")
        && (!p.cargoType || p.cargoType === "carton") && !p.solidModel && !p.nestingDeltaHeightMm && !p.protectionGap)
      && (!request.loadingRules?.layout || request.loadingRules.layout === "auto")
      && (!request.loadingRules?.cargoOrder || request.loadingRules.cargoOrder === "auto");
    const triedStock = new Set<string>();
    let maxCartons = bounds.reduce((sum, row) => sum + row.cartons * row.units, 0);
    const hasKits = products.some(p => normalizedSetCode(p));
    // Try coherent walls before the individual-carton heuristic. Only one
    // independent auto group is varied, so all fixed demand stays intact.
    if (geometryTrial && hasKits && bounds.length === 1 && products.length <= 6
      && products.every(p => p.stackable && !p.bottomOnly && !p.longSupport)
      && fixed.reduce((n, p) => n + p.quantity, maxCartons) <= 650) {
      const { units, cartons, group } = bounds[0];
      const volume = (p: ProductInput) => p.length * p.width * p.height;
      const target = request.strategy === "practical"
        ? request.practicalTargetUtilization ?? recommendedPracticalTarget(request.container) : 1;
      const free = availablePackingVolume(request.container, request.clearance) * target
        - fixed.reduce((v, p) => v + p.quantity * volume(p), 0);
      const perUnit = group.reduce((v, p) => v + cartonsPerUnit(p) * volume(p), 0);
      const ceiling = Math.min(units, Math.floor(free / perUnit + 1e-8));
      const search = kitWallSearch(request);
      // Also trim a slightly denser wall layout to the field target. Removing
      // only exposed top cartons keeps the lower supporting layers intact.
      for (let q = Math.min(units, ceiling + 2); search && ceiling > 0 && q > Math.max(0, ceiling - 24); q--) {
        const layout = search(products.map(p => p.autoQuantity ? cartonsPerUnit(p) * q : p.quantity));
        if (!layout) continue;
        const numbered = trimToCompleteKits(layout, products, ceiling);
        if (!numbered) continue;
        const layered = rebuildPlacementLayers(numbered, [], products, request.loadingRules, request.container, request.clearance);
        consider(layered);
        consider(levelKitWalls(layered));
        if (bestAutomatic >= q * cartons) {
          maxCartons = ceiling * cartons;
          break;
        }
      }
    }
    const tryStock = (fraction: number, withAtomicTrial: boolean) => {
      if (bestAutomatic === maxCartons) return false;
      const stock = trialProducts(products, bounds, fraction);
      const stockKey = stock.map(p => p.quantity).join(",");
      if (triedStock.has(stockKey)) return false;
      triedStock.add(stockKey);
      const automaticCartons = stock.reduce((sum, p, i) => sum + (products[i].autoQuantity ? p.quantity : 0), 0);
      if (automaticCartons < bestAutomatic) return false;
      const before = bestAutomatic;
      if (withAtomicTrial) {
        const trial = pack({ ...request, products: stock });
        consider(trial.placements, trial);
      }
      if (geometryTrial && hasKits && stock.reduce((sum, p) => sum + p.quantity, 0) <= 650) {
        const trial = pack({ ...request, products: stock.map(p => ({ ...p, setCode: "", unitsPerSet: 1 })) });
        const trimmed = trimToCompleteKits(trial.placements, products);
        if (trimmed) consider(rebuildPlacementLayers(trimmed, [], products, request.loadingRules, request.container, request.clearance), trial);
      }
      return bestAutomatic > before;
    };

    let lower = 0;
    let upper = 1;
    let previousFraction = 1;
    for (const fraction of [1, 0.8, 0.6]) {
      if (tryStock(fraction, true)) {
        lower = fraction;
        upper = previousFraction;
      }
      previousFraction = fraction;
    }
    // Probe quotas between the stronger trial and the adjacent coarser trial.
    // This samples the heuristic; a miss does not rule out a larger arrangement.
    if (geometryTrial && hasKits && maxCartons <= 650 && lower > 0) {
      for (let i = 0; i < 4 && upper - lower > 1e-4 && bestAutomatic < maxCartons; i++) {
        const midpoint = (lower + upper) / 2;
        if (tryStock(midpoint, false)) lower = midpoint;
        else upper = midpoint;
      }
      if (bounds.length === 1) {
        const { cartons, units } = bounds[0];
        // A neighbouring stock count can change how the solver builds a wall.
        const placedUnits = Math.floor(bestAutomatic / cartons);
        for (const extra of [2, 4]) {
          if (placedUnits + extra <= units) tryStock(Math.min(1, (placedUnits + extra + 1e-6) / units), false);
        }
      }
    }

    // A blank-quantity order with one plain SKU can also use the same-policy
    // single-specification arrangement. Keep the existing mixed search, only
    // consider an improvement, and revalidate its coordinates in mixed mode.
    const only = products[0];
    if (request.strategy === "practical" && geometryTrial && !hasKits && fixed.length === 0
      && products.length === 1 && only.autoQuantity && !only.longSupport && !only.dimensionAllowance
      && bestAutomatic < maxCartons) {
      const single = pack({
        ...request,
        mode: "single",
        workflow: "single-capacity",
        products: [{ ...only, autoQuantity: undefined, quantity: 0, mustLoad: false }],
      });
      if (single.validation.valid && single.metrics.loadedCount === single.placements.length
        && single.metrics.loadedCount > bestAutomatic && single.metrics.loadedCount <= maxCartons) {
        consider(single.placements);
      }
    }
  }

  if (!best) {
    const fixedPlan = pack({ ...request, products: products.map(p => p.autoQuantity ? { ...p, quantity: 0, autoQuantity: undefined } : p) });
    best = fixedPlan;
    if (fixedPlan.summaries.some(row => row.unloaded > 0)) {
      best.warnings.unshift("指定数量未全部装下，自动补装已暂停。 / Fixed demand is incomplete; automatic filling was paused.");
    }
  }
  best.metrics.solveTimeMs = performance.now() - started;
  return best;
}

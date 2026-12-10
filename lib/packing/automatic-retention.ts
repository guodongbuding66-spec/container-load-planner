import { automaticGroups, placedQuantities, resolveKitQuantities } from "./automatic-quantities";
import { restorePackingSnapshot } from "./engine";
import { normalizedSetCode, normalizedUnitsPerSet } from "./set-utils";
import type { PackingRequest, PackingResult } from "./types";

export type AutomaticLayoutSeed = Pick<PackingResult, "strategy" | "placements" | "pallets">;

/** A search miss cannot erase a stronger compatible drawing. The seed is never
 * a capacity promise: all coordinates and complete-kit accounting are checked again. */
export function retainAutomaticLayout(request: PackingRequest, fresh: PackingResult, prior?: AutomaticLayoutSeed): PackingResult {
  if (!prior || request.workflow !== "direct" || request.mode !== "mixed" ||
      prior.strategy !== fresh.strategy || prior.strategy !== request.strategy ||
      (fresh.validation.valid && prior.placements.length <= fresh.placements.length)) return fresh;
  const products = resolveKitQuantities(request.products);
  if (!products.some(p => p.autoQuantity)) return fresh;
  const counts = placedQuantities(prior.placements);
  const loaded = (id: string) => counts.get(id) ?? 0;
  if (products.some(p => !p.autoQuantity && loaded(p.id) !== p.quantity)) return fresh;
  for (const group of automaticGroups(products)) {
    if (!normalizedSetCode(group[0])) continue;
    const sets = loaded(group[0].id) / normalizedUnitsPerSet(group[0]);
    if (!Number.isInteger(sets) || group.some(p => loaded(p.id) !== sets * normalizedUnitsPerSet(p))) return fresh;
  }
  try {
    // Pass only geometry; never import release/approval, access tasks, or stale audit metadata.
    const verified = restorePackingSnapshot(request, {
      workflow: "direct", strategy: prior.strategy, placements: prior.placements, pallets: prior.pallets,
    });
    return {
      ...verified, automaticRetainedLayout: true,
      metrics: { ...verified.metrics, solveTimeMs: fresh.metrics.solveTimeMs },
      warnings: ["本轮自动搜索未超过已重新校验的原摆位，保留原摆位。 / This search did not beat the revalidated previous layout; its coordinates were retained."],
    };
  } catch {
    return fresh;
  }
}

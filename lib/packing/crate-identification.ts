import type { PlacedBox, PlacedPallet } from "./types";

export function summarizeUnitCargo(cargo: readonly Pick<PlacedBox, "id" | "sku" | "productId">[]) {
  const rows = new Map<string, { sku: string; count: number }>();
  const seen = new Set<string>();
  for (const box of cargo) {
    if (seen.has(box.id)) continue;
    seen.add(box.id);
    const sku=box.sku.trim() || box.productId;
    const row = rows.get(sku);
    if (row) row.count++;
    else rows.set(sku, { sku, count: 1 });
  }
  return [...rows.values()].sort((a,b)=>a.sku.localeCompare(b.sku));
}

export function isOpaqueClosedCrate(pallet: PlacedPallet, overridePercent?: number | null) {
  const spec = pallet.packaging;
  return !!spec && spec.enclosure === "panel" && spec.lid === true
    && (pallet.enclosureHeight ?? 0) > pallet.dz
    && (overridePercent == null ? spec.opacity : overridePercent / 100) >= .75;
}

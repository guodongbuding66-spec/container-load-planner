import { palletLoadEnvelope } from "./unit-envelope";
import { scanTransportGaps } from "./transport-gaps";
import type { PackingResult, PlacedBox } from "./types";

/** Complete loaded units only. An envelope cannot stand in for a contact
 * surface or for the footprint of a loose carton beside the pallet. */
export function reviewPalletSpacing(plan: PackingResult) {
  const pallets = plan.pallets;
  if (!plan.validation.valid || !plan.palletization || plan.palletization.only ||
      plan.workflow === "pallet-only" || !pallets?.length || plan.container.exclusions?.length ||
      plan.dimensionScenario?.proxyProductIds.length) return;
  const groups = new Map<string, PlacedBox[]>();
  for (const p of pallets) groups.set(p.id, []);
  if (groups.size !== pallets.length) return;
  for (const b of plan.placements) {
    if (b.palletIds?.length !== 1) return;
    const group = groups.get(b.palletIds[0]);
    if (!group) return;
    group.push(b);
  }
  const units = [];
  const offsets = [];
  for (const p of pallets) {
    const cargo = groups.get(p.id)!;
    if (!cargo.length) return;
    let envelope;
    try { envelope = palletLoadEnvelope(p,cargo); }
    catch { return; }
    units.push({ ...envelope, id:p.id, sku:p.name });
    // Horizontal projection of cargo mass only, relative to the physical
    // deck. No assumption about the centre of mass of enclosure or tare.
    let kg = 0, mx = 0, my = 0;
    for (const b of cargo) {
      const meta = plan.cargoDetails?.[b.productId];
      if (meta?.solidModel || (meta?.cargoShape && meta.cargoShape !== "box") ||
          b.nestedDepth || !(b.weight > 0)) { kg = 0; break; }
      kg += b.weight;
      mx += b.weight*(b.x + b.dx/2 - p.x);
      my += b.weight*(b.y + b.dy/2 - p.y);
    }
    if (kg > 0) {
      const x = mx/kg, y = my/kg;
      offsets.push({id:p.id, x, y, insetMm:Math.min(x,p.dx-x,y,p.dy-y)});
    }
  }
  const gaps = scanTransportGaps(units, plan.container, plan.clearance);
  offsets.sort((a,b) => a.insetMm-b.insetMm);
  return { gaps, offsets, count:units.length, stacked:units.filter(u => u.z > 0).length };
}

import type { PackingResult, ProductInput } from "./types";

export interface LandedCostInput {
  currency: string;
  oceanFreight: number;
  truckingFee: number;
  customsAndPortFee: number; // THC + DOC + VGM + Customs
  insuranceFee: number;
  dutyRatePercent: number; // applied to unit FOB value if provided
  allocationBasis: "cbm" | "wm";
}

export interface LandedCostSkuRow {
  sku: string;
  cartons: number;
  cbm: number;
  weightKg: number;
  sharePct: number;
  allocatedLogistics: number;
  logisticsPerCarton: number;
  estimatedDutyPerCarton: number | null;
  landedUnitCost: number | null;
}

export interface LandedCostReport {
  currency: string;
  totalLogisticsCost: number;
  costPerCbm: number;
  totalCbm: number;
  totalWeightKg: number;
  estimatedDutyTotal: number | null;
  logisticsPlusDuty: number | null;
  rows: LandedCostSkuRow[];
}

export function computeLandedCostBreakdown(
  plan: PackingResult,
  products: readonly ProductInput[],
  input: LandedCostInput,
  fobBySku: Record<string, number> = {},
): LandedCostReport {
  void products;
  const totalLogisticsCost =
    Math.max(0, input.oceanFreight) +
    Math.max(0, input.truckingFee) +
    Math.max(0, input.customsAndPortFee) +
    Math.max(0, input.insuranceFee);

  const bySku = new Map<string, { sku: string; cartons: number; cbm: number; weightKg: number }>();
  for (const box of plan.placements) {
    const cur = bySku.get(box.sku) ?? { sku: box.sku, cartons: 0, cbm: 0, weightKg: 0 };
    cur.cartons += 1;
    cur.cbm += (box.dx * box.dy * box.dz) / 1e9;
    cur.weightKg += box.weight;
    bySku.set(box.sku, cur);
  }

  const items = Array.from(bySku.values());
  const totalCbm = items.reduce((s, r) => s + r.cbm, 0);
  const totalWeightKg = items.reduce((s, r) => s + r.weightKg, 0);
  const metricFor = (r: { cbm: number; weightKg: number }) =>
    input.allocationBasis === "wm" ? Math.max(r.cbm, r.weightKg / 1000) : r.cbm;
  const totalBasis = Math.max(1e-6, items.reduce((s, r) => s + metricFor(r), 0));
  const dutyRate = Math.max(0, input.dutyRatePercent) / 100;

  // Allocate integral cents by largest remainder, so displayed rows conserve the budget.
  const cents = Math.round(totalLogisticsCost * 100);
  const rawCents = items.map(r => cents * metricFor(r) / totalBasis);
  const allocatedCents = rawCents.map(Math.floor);
  const ranked = rawCents.map((v,i)=>({i,remainder:v-Math.floor(v)})).sort((a,b)=>b.remainder-a.remainder||a.i-b.i);
  for(let left=cents-allocatedCents.reduce((a,b)=>a+b,0),i=0;left>0&&ranked.length;left--,i++)allocatedCents[ranked[i%ranked.length].i]++;

  const rows: LandedCostSkuRow[] = items.map((r,index) => {
    const basis = metricFor(r);
    const share = basis / totalBasis;
    const allocatedLogistics = allocatedCents[index] / 100;
    const logisticsPerCarton = r.cartons > 0 ? allocatedLogistics / r.cartons : 0;
    const fob = fobBySku[r.sku];
    const hasFob = typeof fob === "number" && Number.isFinite(fob) && fob >= 0;
    const estimatedDutyPerCarton = hasFob ? (fob + logisticsPerCarton) * dutyRate : null;
    const landedUnitCost = hasFob ? Math.round((fob + logisticsPerCarton + (estimatedDutyPerCarton ?? 0)) * 100) / 100 : null;

    return {
      sku: r.sku,
      cartons: r.cartons,
      cbm: Math.round(r.cbm * 1000) / 1000,
      weightKg: Math.round(r.weightKg * 10) / 10,
      sharePct: Math.round(share * 1000) / 10,
      allocatedLogistics: Math.round(allocatedLogistics * 100) / 100,
      logisticsPerCarton: Math.round(logisticsPerCarton * 100) / 100,
      estimatedDutyPerCarton,
      landedUnitCost,
    };
  });

  const completeDuty = rows.length > 0 && rows.every(r=>r.estimatedDutyPerCarton !== null);
  const estimatedDutyTotal = completeDuty ? Math.round(rows.reduce((n,r)=>n+(r.estimatedDutyPerCarton ?? 0)*r.cartons,0)*100)/100 : null;
  return {
    estimatedDutyTotal,
    logisticsPlusDuty: estimatedDutyTotal === null ? null : Math.round((totalLogisticsCost+estimatedDutyTotal)*100)/100,
    currency: input.currency || "USD",
    totalLogisticsCost: Math.round(totalLogisticsCost * 100) / 100,
    costPerCbm: totalCbm > 0 ? Math.round((totalLogisticsCost / totalCbm) * 100) / 100 : 0,
    totalCbm: Math.round(totalCbm * 100) / 100,
    totalWeightKg: Math.round(totalWeightKg * 10) / 10,
    rows,
  };
}

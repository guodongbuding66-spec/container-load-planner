import type { PackingResult, ProductInput } from "./types";
type Placement = PackingResult["placements"][number];

export interface ExecutionStepItem {
  stepIndex: number;
  zoneLabel: string;
  tierIndex: number;
  sku: string;
  name: string;
  quantity: number;
  placementIds: string[];
  xRangeMm: [number, number];
  yRangeMm: [number, number];
  zRangeMm: [number, number];
  totalWeightKg: number;
  handlingMode: "manual" | "two-person" | "forklift";
  instructionZh: string;
  instructionEn: string;
  scanCode: string;
}

export interface WarehouseExecutionPlan {
  planId: string;
  containerName: string;
  totalCartons: number;
  totalPallets: number;
  totalGrossWeightKg: number;
  estimatedMinutes: number;
  forkliftTrips: number;
  manualLifts: number;
  twoPersonLifts: number;
  steps: ExecutionStepItem[];
  checklistZh: string[];
  checklistEn: string[];
}

function classifyHandling(unitWeightKg: number, isPalletized: boolean): "manual" | "two-person" | "forklift" {
  if (isPalletized || unitWeightKg >= 45) return "forklift";
  if (unitWeightKg >= 23) return "two-person";
  return "manual";
}

function buildZoneLabel(xMm: number, containerLengthMm: number): string {
  const ratio = containerLengthMm > 0 ? xMm / containerLengthMm : 0;
  if (ratio < 0.33) return "A-柜头区 / Nose";
  if (ratio < 0.67) return "B-中段区 / Mid";
  return "C-近门区 / Rear";
}

export function buildWarehouseExecutionPlan(
  plan: PackingResult,
  products?: readonly ProductInput[],
): WarehouseExecutionPlan {
  const productById = new Map((products ?? []).map((p) => [p.id, p]));
  const sorted = [...plan.placements].sort((a, b) => {
    const bayA = Math.floor(a.x / 600);
    const bayB = Math.floor(b.x / 600);
    if (bayA !== bayB) return bayA - bayB;
    const tierA = Math.floor(a.z / 300);
    const tierB = Math.floor(b.z / 300);
    if (tierA !== tierB) return tierA - tierB;
    if (Math.abs(a.y - b.y) > 10) return a.y - b.y;
    return a.sku.localeCompare(b.sku);
  });

  const groups: Array<{
    zoneLabel: string;
    tierIndex: number;
    sku: string;
    name: string;
    items: Placement[];
  }> = [];

  for (const box of sorted) {
    const zoneLabel = buildZoneLabel(box.x, plan.container.length);
    const tierIndex = Math.max(1, Math.floor(box.z / 450) + 1);
    const prev = groups[groups.length - 1];
    if (prev && prev.zoneLabel === zoneLabel && prev.tierIndex === tierIndex && prev.sku === box.sku) {
      prev.items.push(box);
    } else {
      groups.push({
        zoneLabel,
        tierIndex,
        sku: box.sku,
        name: box.name || productById.get(box.productId)?.name || box.sku,
        items: [box],
      });
    }
  }

  let forkliftTrips = plan.pallets?.length ?? 0;
  let manualLifts = 0;
  let twoPersonLifts = 0;

  const steps: ExecutionStepItem[] = groups.map((g, idx) => {
    const minX = Math.min(...g.items.map((b) => b.x));
    const maxX = Math.max(...g.items.map((b) => b.x + b.dx));
    const minY = Math.min(...g.items.map((b) => b.y));
    const maxY = Math.max(...g.items.map((b) => b.y + b.dy));
    const minZ = Math.min(...g.items.map((b) => b.z));
    const maxZ = Math.max(...g.items.map((b) => b.z + b.dz));
    const totalWeightKg = Number(g.items.reduce((s, b) => s + b.weight, 0).toFixed(2));
    const avgWeight = g.items.length > 0 ? totalWeightKg / g.items.length : 0;
    const isPalletized = g.items.some((b) => (b.palletIds?.length ?? 0) > 0);
    const handlingMode = classifyHandling(avgWeight, isPalletized);

    if (handlingMode === "forklift" && !isPalletized) {
      forkliftTrips += Math.max(1, Math.ceil(g.items.length / 4));
    } else if (handlingMode === "two-person") {
      twoPersonLifts += g.items.length;
    } else if (handlingMode === "manual") {
      manualLifts += g.items.length;
    }

    const stepNum = idx + 1;
    const handlingZh =
      handlingMode === "forklift" ? "叉车作业" : handlingMode === "two-person" ? "双人抬举" : "单人码放";
    const handlingEn =
      handlingMode === "forklift" ? "Forklift" : handlingMode === "two-person" ? "2-person lift" : "Manual";

    return {
      stepIndex: stepNum,
      zoneLabel: g.zoneLabel,
      tierIndex: g.tierIndex,
      sku: g.sku,
      name: g.name,
      quantity: g.items.length,
      placementIds: g.items.map((b) => b.id),
      xRangeMm: [Math.round(minX), Math.round(maxX)],
      yRangeMm: [Math.round(minY), Math.round(maxY)],
      zRangeMm: [Math.round(minZ), Math.round(maxZ)],
      totalWeightKg,
      handlingMode,
      instructionZh: `第 ${stepNum} 步 [${g.zoneLabel.split(" / ")[0]} · 第 ${g.tierIndex} 层]：${handlingZh}装入 ${g.sku} × ${g.items.length} 箱（共 ${totalWeightKg} kg），定位 X ${Math.round(minX)}–${Math.round(maxX)} mm。`,
      instructionEn: `Step ${stepNum} [${g.zoneLabel.split(" / ")[1] ?? g.zoneLabel} · Tier ${g.tierIndex}]: ${handlingEn} load ${g.sku} × ${g.items.length} cartons (${totalWeightKg} kg) at X ${Math.round(minX)}–${Math.round(maxX)} mm.`,
      scanCode: `CF-${plan.id.slice(0, 6).toUpperCase()}-S${String(stepNum).padStart(3, "0")}-${g.sku.replace(/[^A-Za-z0-9]/g, "").slice(0, 8)}`,
    };
  });

  const estimatedMinutes = Math.max(
    10,
    Math.round(forkliftTrips * 2.5 + twoPersonLifts * 0.65 + manualLifts * 0.25 + 12),
  );

  return {
    planId: plan.id,
    containerName: plan.container.name,
    totalCartons: plan.metrics.loadedCount,
    totalPallets: plan.pallets?.length ?? 0,
    totalGrossWeightKg: Number(plan.metrics.grossWeight.toFixed(2)),
    estimatedMinutes,
    forkliftTrips,
    manualLifts,
    twoPersonLifts,
    steps,
    checklistZh: [
      "装柜前检查集装箱底板干燥无破损、无异味、门封胶条完好（7点验箱）。",
      "核对首排贴紧柜头内壁，重货在下、轻货/易碎在上，逐批扫码确认。",
      "每完成一个区段复核横向偏载与缝隙，必要时放置防滑垫与气袋。",
      "尾排装完后加装尾门挡杆/捆扎绑带，拍摄半柜、满柜与关门封铅照片存档。",
    ],
    checklistEn: [
      "Complete 7-point container inspection: dry floor, intact door gaskets, clean walls.",
      "Flush-load nose row tight against front wall; keep heavy cargo low and scan each batch.",
      "Verify lateral weight balance and internal voids after each zone; insert anti-slip mats/airbags.",
      "Install rear cargo bars/lashing straps; capture half-loaded, full, and sealed-door photos.",
    ],
  };
}

export function exportWarehouseExecutionCsv(execPlan: WarehouseExecutionPlan): string {
  const header = "Step,Zone,Tier,SKU,Name,Quantity,WeightKg,Handling,X_mm,Y_mm,Z_mm,ScanCode";
  const rows = execPlan.steps.map((s) =>
    [
      s.stepIndex,
      `"${s.zoneLabel.replace(/"/g, '""')}"`,
      s.tierIndex,
      `"${s.sku.replace(/"/g, '""')}"`,
      `"${s.name.replace(/"/g, '""')}"`,
      s.quantity,
      s.totalWeightKg,
      s.handlingMode,
      `${s.xRangeMm[0]}-${s.xRangeMm[1]}`,
      `${s.yRangeMm[0]}-${s.yRangeMm[1]}`,
      `${s.zRangeMm[0]}-${s.zRangeMm[1]}`,
      s.scanCode,
    ].join(","),
  );
  return [header, ...rows].join("\n");
}

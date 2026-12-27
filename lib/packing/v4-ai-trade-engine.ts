import { DEFAULT_PALLET_BUILD } from "./loading-workflow";
import { palletBaseModel } from "./pallet-base-library";
import { packLoadingWorkflow } from "./pack-loading";
import { verifyPackingOracle } from "./public-benchmarks";
import { CONTAINER_PRESETS } from "./presets";
import { computePackagingBom } from "./packaging-bom";
import { generateFullCargoSecuringPlan } from "./transport-safety-v2";
import { BUILD_METADATA } from "./version-meta";
import type { ContainerSpec, PackingRequest, PackingResult, ProductInput } from "./types";

/**
 * Executable AI Load Assistant:
 * Parses natural-language instructions -> builds a previewable action plan ->
 * executes REAL packing solver & independent oracle -> returns verified comparable results.
 */
export interface AiActionStep {
  labelZh: string;
  labelEn: string;
  detailZh: string;
  detailEn: string;
}

export interface AiExecutableComparisonRow {
  labelZh: string;
  labelEn: string;
  loadedCount: number;
  volumeUtilPct: number;
  grossWeightKg: number;
  estimatedFreightPerCartonUsd: number;
  oraclePassed: boolean;
  result: PackingResult;
  request: PackingRequest;
}

export interface AiExecutablePlanResult {
  prompt: string;
  parsedSummaryZh: string;
  parsedSummaryEn: string;
  steps: AiActionStep[];
  comparisons: AiExecutableComparisonRow[];
  recommendedIndex: number;
  oracleSummaryZh: string;
  oracleSummaryEn: string;
}

// Comparison-only reference pallet for a direct order with no pallet settings.
// Keep dimensions and tare from the same catalogue entry as the model.
function referencePalletBuild() {
  const model = palletBaseModel("epal-2");
  if (!model || model.tare === undefined) throw new Error("Missing EPAL 2 reference pallet");
  const [length, width, height] = model.size;
  return {
    ...DEFAULT_PALLET_BUILD,
    config: {
      ...DEFAULT_PALLET_BUILD.config,
      presetId: model.id,
      name: "EPAL 2",
      length, width, height, weight: model.tare,
    },
  };
}

export function executeAiLoadCommand(
  prompt: string,
  baseRequest: PackingRequest,
  freightUsd = 4000
): AiExecutablePlanResult {
  const q = prompt.trim();
  const lower = q.toLowerCase();
  const steps: AiActionStep[] = [];

  let targetContainer: ContainerSpec = baseRequest.container;
  if (lower.includes("40hq") || lower.includes("40 hc")) {
    const found = CONTAINER_PRESETS.find((c) => c.id.includes("40hq") || c.name.includes("40HQ"));
    if (found) {
      targetContainer = found;
      steps.push({
        labelZh: "匹配目标柜型",
        labelEn: "Select target container",
        detailZh: `切换为 ${found.name}`,
        detailEn: `Switched to ${found.name}`,
      });
    }
  } else if (lower.includes("20gp") || lower.includes("20ft")) {
    const found = CONTAINER_PRESETS.find((c) => c.id.includes("20gp") || c.name.includes("20GP"));
    if (found) {
      targetContainer = found;
      steps.push({
        labelZh: "匹配目标柜型",
        labelEn: "Select target container",
        detailZh: `切换为 ${found.name}`,
        detailEn: `Switched to ${found.name}`,
      });
    }
  }

  const forbidLongUpright =
    lower.includes("禁止竖放") || lower.includes("不竖放") || lower.includes("no upright") || lower.includes("flat");
  const keepAtomicSets = lower.includes("整套") || lower.includes("kit") || lower.includes("set");
  const comparePallet =
    lower.includes("打托") || lower.includes("托盘") || lower.includes("pallet");

  const updatedProducts: ProductInput[] = baseRequest.products.map((p) => {
    const isLong = Math.max(p.length, p.width, p.height) >= 1200;
    return {
      ...p,
      rotationPolicy: forbidLongUpright && isLong ? "fixed" : p.rotationPolicy,
    };
  });

  if (forbidLongUpright) {
    steps.push({
      labelZh: "应用长箱姿态约束",
      labelEn: "Apply long-carton orientation rule",
      detailZh: "长边 ≥1200mm 的纸箱锁定平放（禁止竖放）",
      detailEn: "Cartons >=1200mm locked flat (no upright tipping)",
    });
  }
  if (keepAtomicSets) {
    steps.push({
      labelZh: "校验整套出货约束",
      labelEn: "Enforce atomic kit integrity",
      detailZh: "保留现有套装编码并由独立校验器检查整套完整性",
      detailEn: "Preserve set codes and verify complete kits via oracle",
    });
  }

  const comparisons: AiExecutableComparisonRow[] = [];

  const directReq: PackingRequest = {
    ...baseRequest,
    container: targetContainer,
    workflow: "direct",
    strategy: "maximum",
    products: updatedProducts,
  };
  const directRes = packLoadingWorkflow(directReq);
  const directOracle = verifyPackingOracle(directRes, directReq);
  comparisons.push({
    labelZh: "散箱直装方案 (Direct)",
    labelEn: "Direct Floor-Load Plan",
    loadedCount: directRes.metrics.loadedCount,
    volumeUtilPct: Number((directRes.metrics.volumeUtilization * 100).toFixed(2)),
    grossWeightKg: Number(directRes.metrics.grossWeight.toFixed(1)),
    estimatedFreightPerCartonUsd:
      directRes.metrics.loadedCount > 0 ? Number((freightUsd / directRes.metrics.loadedCount).toFixed(2)) : freightUsd,
    oraclePassed: directOracle.passed,
    result: directRes,
    request: directReq,
  });

  if (comparePallet) {
    const palletBuild = baseRequest.palletBuild ?? referencePalletBuild();
    const { length, width } = palletBuild.config;
    steps.push({
      labelZh: "并行对比打托 vs 散装运费",
      labelEn: "Compare palletized vs floor-load freight",
      detailZh: `以 ${length}×${width} mm 托盘试算并对比单箱运费`,
      detailEn: `Compare freight per carton with ${length} × ${width} mm pallets`,
    });
    const palletReq: PackingRequest = {
      ...baseRequest,
      container: targetContainer,
      workflow: "palletized",
      palletBuild,
      strategy: "practical",
      products: updatedProducts,
    };
    const palletRes = packLoadingWorkflow(palletReq);
    const palletOracle = verifyPackingOracle(palletRes, palletReq);
    comparisons.push({
      labelZh: "打托装载方案 (Palletized)",
      labelEn: "Palletized Plan",
      loadedCount: palletRes.metrics.loadedCount,
      volumeUtilPct: Number((palletRes.metrics.volumeUtilization * 100).toFixed(2)),
      grossWeightKg: Number(palletRes.metrics.grossWeight.toFixed(1)),
      estimatedFreightPerCartonUsd:
        palletRes.metrics.loadedCount > 0 ? Number((freightUsd / palletRes.metrics.loadedCount).toFixed(2)) : freightUsd,
      oraclePassed: palletOracle.passed,
      result: palletRes,
      request: palletReq,
    });
  } else {
    const practicalReq: PackingRequest = {
      ...baseRequest,
      container: targetContainer,
      workflow: baseRequest.workflow,
      strategy: "practical",
      products: updatedProducts,
    };
    const practicalRes = packLoadingWorkflow(practicalReq);
    const practicalOracle = verifyPackingOracle(practicalRes, practicalReq);
    comparisons.push({
      labelZh: "现场易执行方案 (Practical)",
      labelEn: "Field-Easy Practical Plan",
      loadedCount: practicalRes.metrics.loadedCount,
      volumeUtilPct: Number((practicalRes.metrics.volumeUtilization * 100).toFixed(2)),
      grossWeightKg: Number(practicalRes.metrics.grossWeight.toFixed(1)),
      estimatedFreightPerCartonUsd:
        practicalRes.metrics.loadedCount > 0 ? Number((freightUsd / practicalRes.metrics.loadedCount).toFixed(2)) : freightUsd,
      oraclePassed: practicalOracle.passed,
      result: practicalRes,
      request: practicalReq,
    });
  }

  let bestIdx = 0;
  for (let i = 1; i < comparisons.length; i += 1) {
    if (
      comparisons[i].oraclePassed &&
      (!comparisons[bestIdx].oraclePassed || comparisons[i].loadedCount > comparisons[bestIdx].loadedCount)
    ) {
      bestIdx = i;
    }
  }

  const allPassed = comparisons.every((c) => c.oraclePassed);

  return {
    prompt: q,
    parsedSummaryZh: `已将指令拆解为 ${steps.length || 1} 项结构化规则，并调用装柜引擎完成 ${comparisons.length} 组真实三维物理求解。`,
    parsedSummaryEn: `Parsed into ${steps.length || 1} structured rules and executed ${comparisons.length} real 3D physical solves.`,
    steps:
      steps.length > 0
        ? steps
        : [
            {
              labelZh: "执行三维装柜求解",
              labelEn: "Execute 3D load optimization",
              detailZh: `基于 ${targetContainer.name} 对比最大装载与现场易执行方案`,
              detailEn: `Compare max-load vs practical plans on ${targetContainer.name}`,
            },
          ],
    comparisons,
    recommendedIndex: bestIdx,
    oracleSummaryZh: allPassed
      ? "独立几何与物理校验器：全部候选方案 0 碰撞、0 悬空、0 越界，可安全预览并一键采纳。"
      : "独立校验器提示部分方案存在约束冲突，已优先标记通过校验的方案。",
    oracleSummaryEn: allPassed
      ? "Independent Oracle: all candidate plans passed with 0 collisions, 0 floating, 0 OOB."
      : "Oracle flagged constraint conflicts in some candidates; valid plans prioritized.",
  };
}

/**
 * Confidence-Gated Order & Packaging Document Parser (Anti-Hallucination Gate)
 */
export interface ParsedOrderField {
  value: string | number | null;
  confidence: "high" | "medium" | "low" | "missing";
}

export interface ParsedOrderRow {
  rowIndex: number;
  rawLine: string;
  sku: ParsedOrderField;
  name: ParsedOrderField;
  lengthMm: ParsedOrderField;
  widthMm: ParsedOrderField;
  heightMm: ParsedOrderField;
  weightKg: ParsedOrderField;
  quantity: ParsedOrderField;
  unitDetected: "mm" | "cm" | "in";
  needsHumanConfirmation: boolean;
  blockedReasonZh: string | null;
  blockedReasonEn: string | null;
}

export function parseOrderDocumentWithConfidence(rawText: string): ParsedOrderRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const rows: ParsedOrderRow[] = [];
  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    if (/^(sku|item|品名|货号|序号)/i.test(line) && !/\d{2,}/.test(line)) continue;

    const unitDetected: "mm" | "cm" | "in" =
      /\b(in|inch|inches|")\b/i.test(line)
        ? "in"
        : /\b(cm)\b/i.test(line)
          ? "cm"
          : "mm";
    const scale = unitDetected === "in" ? 25.4 : unitDetected === "cm" ? 10 : 1;

    const dimMatch = line.match(/(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)/);
    const weightMatch = line.match(/(\d+(?:\.\d+)?)\s*(?:kg|kgs|公斤)/i);
    const qtyMatch = line.match(/(?:qty|数量|共|x)?\s*(\d+)\s*(?:pcs|ctns|boxes|sets|箱|套|件)/i);

    const tokens = line.split(/[,\t;|]+/).map((t) => t.trim()).filter(Boolean);
    const skuVal = tokens[0] && tokens[0].length <= 32 ? tokens[0] : `ROW-${idx + 1}`;
    const nameVal = tokens[1] && !/^\d/.test(tokens[1]) ? tokens[1] : skuVal;

    const lengthMm = dimMatch ? Math.round(parseFloat(dimMatch[1]) * scale) : null;
    const widthMm = dimMatch ? Math.round(parseFloat(dimMatch[2]) * scale) : null;
    const heightMm = dimMatch ? Math.round(parseFloat(dimMatch[3]) * scale) : null;
    const weightKg = weightMatch ? Number(parseFloat(weightMatch[1]).toFixed(2)) : null;
    const quantity = qtyMatch ? parseInt(qtyMatch[1], 10) : null;

    const missingDims = lengthMm === null || widthMm === null || heightMm === null;
    const missingWeight = weightKg === null;
    const needsHumanConfirmation = missingDims || missingWeight || quantity === null;

    let blockedReasonZh: string | null = null;
    let blockedReasonEn: string | null = null;
    if (missingDims || missingWeight) {
      const partsZh: string[] = [];
      const partsEn: string[] = [];
      if (missingDims) { partsZh.push("箱规长宽高"); partsEn.push("L×W×H dimensions"); }
      if (missingWeight) { partsZh.push("单箱毛重"); partsEn.push("gross weight"); }
      blockedReasonZh = `缺少 ${partsZh.join("、")}（系统严禁 AI 编造尺寸/重量，须人工补全确认）`;
      blockedReasonEn = `Missing ${partsEn.join(" & ")} (AI fabrication forbidden; manual entry required)`;
    }

    rows.push({
      rowIndex: idx + 1,
      rawLine: line,
      sku: { value: skuVal, confidence: tokens.length >= 2 ? "high" : "medium" },
      name: { value: nameVal, confidence: tokens.length >= 2 ? "high" : "low" },
      lengthMm: { value: lengthMm, confidence: lengthMm !== null ? "high" : "missing" },
      widthMm: { value: widthMm, confidence: widthMm !== null ? "high" : "missing" },
      heightMm: { value: heightMm, confidence: heightMm !== null ? "high" : "missing" },
      weightKg: { value: weightKg, confidence: weightKg !== null ? "high" : "missing" },
      quantity: { value: quantity, confidence: quantity !== null ? "high" : "low" },
      unitDetected,
      needsHumanConfirmation,
      blockedReasonZh,
      blockedReasonEn,
    });
  }

  return rows;
}

/**
 * Smart Freight & Procurement Decision (FCL vs LCL, MOQ, Sensitivity) + SKU Logistics Profile DB
 */
export interface FclVsLclComparison {
  totalCbm: number;
  totalWeightKg: number;
  lclRatePerCbmUsd: number;
  lclEstimatedCostUsd: number;
  bestFclContainerName: string;
  fclEstimatedCostUsd: number;
  recommendation: "FCL" | "LCL";
  savingsUsd: number;
  economicMoqCartons: number;
  sensitivityRows: Array<{
    freightDeltaPct: number;
    fclCostUsd: number;
    unitFreightUsd: number;
  }>;
}

export function evaluateFclVsLclAndMoq(
  products: readonly ProductInput[],
  loadedCountInBestFcl: number,
  fclFreightUsd = 4000,
  lclRatePerCbmUsd = 145,
  bestFclContainerName = "40HQ"
): FclVsLclComparison {
  const totalCbm = Number(
    products.reduce((s, p) => s + ((p.length * p.width * p.height) / 1e9) * p.quantity, 0).toFixed(2)
  );
  const totalWeightKg = Number(products.reduce((s, p) => s + p.weight * p.quantity, 0).toFixed(1));
  const chargeableRt = Math.max(1, totalCbm, totalWeightKg / 1000);
  const lclEstimatedCostUsd = Math.round(chargeableRt * lclRatePerCbmUsd + 280);
  const recommendation: "FCL" | "LCL" = fclFreightUsd <= lclEstimatedCostUsd ? "FCL" : "LCL";
  const savingsUsd = Math.abs(lclEstimatedCostUsd - fclFreightUsd);
  const economicMoqCartons = Math.max(1, loadedCountInBestFcl);

  const sensitivityRows = [-20, -10, 0, 10, 20, 35].map((pct) => {
    const cost = Math.round(fclFreightUsd * (1 + pct / 100));
    return {
      freightDeltaPct: pct,
      fclCostUsd: cost,
      unitFreightUsd: Number((cost / Math.max(1, loadedCountInBestFcl)).toFixed(2)),
    };
  });

  return {
    totalCbm,
    totalWeightKg,
    lclRatePerCbmUsd,
    lclEstimatedCostUsd,
    bestFclContainerName,
    fclEstimatedCostUsd: fclFreightUsd,
    recommendation,
    savingsUsd,
    economicMoqCartons,
    sensitivityRows,
  };
}

export interface SkuLogisticsProfileRow {
  sku: string;
  name: string;
  dimSummary: string;
  weightKg: number;
  cap20GP: number;
  cap40GP: number;
  cap40HQ: number;
  cap45HQ: number;
  looseVsPalletNoteZh: string;
  looseVsPalletNoteEn: string;
  unitFreight40HqUsd: number;
  profileFingerprint: string;
  stale: boolean;
}

export function buildSkuLogisticsProfiles(
  products: readonly ProductInput[],
  freight40HqUsd = 4000,
  previousFingerprints?: Record<string, string>
): SkuLogisticsProfileRow[] {
  const findPreset = (key: string) =>
    CONTAINER_PRESETS.find((c) => c.id.toLowerCase().includes(key) || c.name.toLowerCase().includes(key)) ??
    CONTAINER_PRESETS[0];

  const c20 = findPreset("20gp");
  const c40 = findPreset("40gp");
  const c40hq = findPreset("40hq");
  const c45 = findPreset("45hq");

  const quickCap = (p: ProductInput, c: ContainerSpec) => {
    const volCap = Math.floor((c.length * c.width * c.height * 0.88) / Math.max(1, p.length * p.width * p.height));
    const wtCap = Math.floor(c.maxWeight / Math.max(0.01, p.weight));
    return Math.max(0, Math.min(volCap, wtCap));
  };

  return products.map((p) => {
    const cap20GP = quickCap(p, c20);
    const cap40GP = quickCap(p, c40);
    const cap40HQ = quickCap(p, c40hq);
    const cap45HQ = quickCap(p, c45);
    const palletCap40HQ = Math.floor(cap40HQ * 0.82);
    const fp = `${p.length}x${p.width}x${p.height}@${p.weight}`;
    const stale = previousFingerprints?.[p.sku] !== undefined && previousFingerprints[p.sku] !== fp;

    return {
      sku: p.sku,
      name: p.name,
      dimSummary: `${p.length}×${p.width}×${p.height} mm`,
      weightKg: p.weight,
      cap20GP,
      cap40GP,
      cap40HQ,
      cap45HQ,
      looseVsPalletNoteZh: `40HQ 散箱约 ${cap40HQ} 箱 / 打托约 ${palletCap40HQ} 箱`,
      looseVsPalletNoteEn: `40HQ ~${cap40HQ} loose / ~${palletCap40HQ} palletized`,
      unitFreight40HqUsd: cap40HQ > 0 ? Number((freight40HqUsd / cap40HQ).toFixed(2)) : freight40HqUsd,
      profileFingerprint: fp,
      stale,
    };
  });
}

/**
 * Gap 9: Complete 11-Document Shipment Export Kit Descriptor & Real-Data Generators
 */
export type ShipmentExportDocId =
  | "loading-guide"
  | "interactive-3d"
  | "packing-list"
  | "coordinates"
  | "shipping-mark"
  | "packaging-bom"
  | "weight-cog"
  | "customer-confirm"
  | "engineering-proof"
  | "field-log"
  | "animation-script";

export interface ShipmentExportDocumentSpec {
  id: ShipmentExportDocId;
  titleZh: string;
  titleEn: string;
  format: string;
  descriptionZh: string;
  descriptionEn: string;
}

export const SHIPMENT_EXPORT_KIT_SPECS: readonly ShipmentExportDocumentSpec[] = [
  { id: "loading-guide", titleZh: "装柜指导书", titleEn: "Loading Guide", format: "HTML", descriptionZh: "分步装柜顺序、重心与现场注意事项", descriptionEn: "Step-by-step loading guide & CoG" },
  { id: "interactive-3d", titleZh: "交互式三维方案", titleEn: "Interactive 3D Plan", format: "HTML", descriptionZh: "可离线打开的独立交互三维视图与箱位清单", descriptionEn: "Standalone offline interactive 3D HTML" },
  { id: "packing-list", titleZh: "装箱单", titleEn: "Packing List", format: "CSV", descriptionZh: "SKU、箱数、净毛重与 CBM 汇总表", descriptionEn: "SKU, carton count, G.W./N.W. & CBM" },
  { id: "coordinates", titleZh: "装柜坐标表", titleEn: "3D Coordinates Table", format: "CSV", descriptionZh: "每箱 X/Y/Z 毫米坐标、朝向与层号", descriptionEn: "Per-carton X/Y/Z coordinates & orientation" },
  { id: "shipping-mark", titleZh: "货物唛头", titleEn: "Shipping Marks", format: "SVG", descriptionZh: "矢量可打印外箱正唛与侧唛模板", descriptionEn: "Printable vector shipping mark SVG" },
  { id: "packaging-bom", titleZh: "包装材料清单", titleEn: "Packaging BOM", format: "CSV", descriptionZh: "纸箱、托盘、护角、气袋、防滑垫与绑带用量", descriptionEn: "Cartons, pallets, edge guards, airbags & straps BOM" },
  { id: "weight-cog", titleZh: "重量及重心报告", titleEn: "Weight & CoG Report", format: "HTML", descriptionZh: "模拟货重与三轴重心复核，不是正式 VGM 核定", descriptionEn: "Estimated cargo weight and 3-axis CoG; not a VGM declaration" },
  { id: "customer-confirm", titleZh: "客户确认报告", titleEn: "Customer Confirmation", format: "HTML", descriptionZh: "含装柜套数、利用率与运费分摊的客户确认单", descriptionEn: "Customer sign-off sheet with load & freight" },
  { id: "engineering-proof", titleZh: "工程校验报告", titleEn: "Engineering Proof", format: "JSON", descriptionZh: "数学上界、最优差距 Gap 与零违规证明", descriptionEn: "Upper bound, optimality gap & 0-violation proof" },
  { id: "field-log", titleZh: "现场实装记录", titleEn: "Field Execution Log", format: "CSV", descriptionZh: "扫码时间戳、实装偏差与异常拍照台账", descriptionEn: "Scan timestamps, actual variance & anomalies" },
  { id: "animation-script", titleZh: "装柜动画分步脚本", titleEn: "Loading Sequence Timeline", format: "JSON", descriptionZh: "按箱/按托/按层/按套回放序列数据", descriptionEn: "By-box/pallet/layer/set animation sequence" },
];

export interface GeneratedShipmentDocument {
  id: ShipmentExportDocId;
  filename: string;
  mime: string;
  content: string;
}

function csvCell(val: string | number): string {
  const s = String(val);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function generateInteractive3dPlanHtml(
  result: PackingResult,
  title = "CargoFit Interactive Load Plan"
): string {
  const rowsHtml = result.placements
    .slice(0, 200)
    .map(
      (p, i) =>
        `<tr><td>${i + 1}</td><td>${p.sku}</td><td>${p.dx}×${p.dy}×${p.dz}</td><td>(${Math.round(p.x)}, ${Math.round(p.y)}, ${Math.round(p.z)})</td><td>L${p.layer}</td><td>${p.weight}kg</td></tr>`
    )
    .join("");

  const scenePayload = JSON.stringify({
    container: {
      L: result.container.length,
      W: result.container.width,
      H: result.container.height,
    },
    boxes: result.placements.slice(0, 600).map((p) => ({
      x: p.x,
      y: p.y,
      z: p.z,
      l: p.dx,
      w: p.dy,
      h: p.dz,
      c: p.color || "#38bdf8",
      sku: p.sku,
      layer: p.layer,
    })),
  });

  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${title}</title>
<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:24px}
.card{background:#1e293b;border:1px solid #334155;border-radius:10px;padding:18px;margin-bottom:16px}
.kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.kpi div{background:#0f172a;padding:12px;border-radius:8px;border:1px solid #334155}
canvas{width:100%;height:380px;background:#020617;border-radius:8px;border:1px solid #334155;cursor:grab;display:block}
table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #334155;padding:6px 8px;text-align:left}th{background:#0f172a}
</style></head><body>
<div class="card"><h1 style="margin:0 0 8px">${title} · ${result.container.name}</h1>
<div class="kpi">
<div><small>已装载 / Loaded</small><h2>${result.metrics.loadedCount}</h2></div>
<div><small>空间利用率 / Volume</small><h2>${(result.metrics.volumeUtilization * 100).toFixed(1)}%</h2></div>
<div><small>毛重 / Gross Weight</small><h2>${result.metrics.grossWeight.toFixed(1)} kg</h2></div>
<div><small>引擎版本 / Engine</small><h2>v${BUILD_METADATA.engineVersion}</h2></div>
</div></div>
<div class="card"><h3>交互式 3D 装柜视图（拖拽旋转 / 滑块分层）</h3>
<div style="margin-bottom:8px;display:flex;gap:12px;align-items:center;font-size:12px">
<label>显示箱数: <input id="step" type="range" min="1" max="${Math.max(1, result.placements.length)}" value="${Math.max(1, result.placements.length)}"></label>
<span id="stepVal">${result.placements.length} / ${result.placements.length}</span>
</div>
<canvas id="scene" width="960" height="380"></canvas>
</div>
<div class="card"><h3>装柜坐标明细 (Top ${Math.min(200, result.placements.length)} / ${result.placements.length})</h3>
<table><thead><tr><th>#</th><th>SKU</th><th>尺寸 mm</th><th>坐标 (X,Y,Z)</th><th>层</th><th>重量</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>
<script>
const DATA=${scenePayload};
const cv=document.getElementById('scene'),ctx=cv.getContext('2d'),sl=document.getElementById('step'),sv=document.getElementById('stepVal');
let yaw=0.62,pitch=0.45,drag=false,lx=0,ly=0;
function proj(x,y,z){
  const cx=x-DATA.container.L/2,cy=y-DATA.container.W/2,cz=z-DATA.container.H/2;
  const rx=cx*Math.cos(yaw)-cy*Math.sin(yaw),ry=cx*Math.sin(yaw)+cy*Math.cos(yaw);
  const ry2=ry*Math.cos(pitch)-cz*Math.sin(pitch),rz2=ry*Math.sin(pitch)+cz*Math.cos(pitch);
  const s=Math.min(cv.width/(DATA.container.L*1.35),cv.height/(DATA.container.H*2.2));
  return [cv.width/2+rx*s,cv.height/2-rz2*s,ry2];
}
function draw(){
  ctx.clearRect(0,0,cv.width,cv.height);
  const n=+sl.value; sv.textContent=n+' / '+DATA.boxes.length;
  const boxes=DATA.boxes.slice(0,n).sort((a,b)=>(a.x+a.y+a.z)-(b.x+b.y+b.z));
  for(const b of boxes){
    const p0=proj(b.x,b.y,b.z),p1=proj(b.x+b.l,b.y,b.z),p2=proj(b.x+b.l,b.y+b.w,b.z),p3=proj(b.x,b.y+b.w,b.z);
    const t0=proj(b.x,b.y,b.z+b.h),t1=proj(b.x+b.l,b.y,b.z+b.h),t2=proj(b.x+b.l,b.y+b.w,b.z+b.h),t3=proj(b.x,b.y+b.w,b.z+b.h);
    ctx.fillStyle=b.c;ctx.strokeStyle='#0f172a';ctx.lineWidth=0.7;
    ctx.beginPath();ctx.moveTo(t0[0],t0[1]);ctx.lineTo(t1[0],t1[1]);ctx.lineTo(t2[0],t2[1]);ctx.lineTo(t3[0],t3[1]);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.globalAlpha=0.78;
    ctx.beginPath();ctx.moveTo(p0[0],p0[1]);ctx.lineTo(p1[0],p1[1]);ctx.lineTo(t1[0],t1[1]);ctx.lineTo(t0[0],t0[1]);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.globalAlpha=1;
  }
}
cv.onmousedown=e=>{drag=true;lx=e.clientX;ly=e.clientY};
window.onmouseup=()=>drag=false;
window.onmousemove=e=>{if(!drag)return;yaw+=(e.clientX-lx)*0.008;pitch=Math.max(0.1,Math.min(1.4,pitch+(e.clientY-ly)*0.006));lx=e.clientX;ly=e.clientY;draw()};
sl.oninput=draw; draw();
</script></body></html>`;
}

/**
 * Generates real, plan-driven export content for ANY of the 11 Shipment Export Center documents.
 */
export function generateShipmentExportDocument(
  docId: ShipmentExportDocId,
  ctx: {
    result: PackingResult;
    products: readonly ProductInput[];
    freightUsd?: number;
    credibilityExtra?: unknown;
  }
): GeneratedShipmentDocument {
  const { result, products } = ctx;
  const freightUsd = ctx.freightUsd ?? 4000;
  const cog = result.metrics.centerOfGravity;
  const utilPct = (result.metrics.volumeUtilization * 100).toFixed(2);
  const securing = generateFullCargoSecuringPlan(result);

  if (docId === "interactive-3d") {
    return {
      id: docId,
      filename: "cargofit-interactive-3d-plan.html",
      mime: "text/html;charset=utf-8",
      content: generateInteractive3dPlanHtml(result),
    };
  }

  if (docId === "loading-guide") {
    const layers = Array.from(new Set(result.placements.map((p) => p.layer))).sort((a, b) => a - b);
    const layerRows = layers
      .map((ly) => {
        const items = result.placements.filter((p) => p.layer === ly);
        const skus = Array.from(new Set(items.map((i) => i.sku))).join(", ");
        const wt = items.reduce((s, i) => s + i.weight, 0).toFixed(1);
        return `<tr><td>Layer ${ly}</td><td>${items.length}</td><td>${wt} kg</td><td>${skus}</td></tr>`;
      })
      .join("");
    const secSteps = securing.securingSequence
      .map((s) => `<li><strong>Step ${s.stepNo}: ${s.titleZh} (${s.titleEn})</strong> — ${s.detailZh}</li>`)
      .join("");
    return {
      id: docId,
      filename: "cargofit-loading-guide.html",
      mime: "text/html;charset=utf-8",
      content: `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>CargoFit Loading Guide</title>
<style>body{font-family:system-ui,sans-serif;max-width:960px;margin:24px auto;padding:0 16px;color:#0f172a}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:13px}th{background:#f1f5f9}</style>
</head><body><h1>装柜指导书 / Container Loading Guide (v${BUILD_METADATA.appVersion})</h1>
<p><strong>Container:</strong> ${result.container.name} (${result.container.length}×${result.container.width}×${result.container.height} mm) · <strong>Loaded:</strong> ${result.metrics.loadedCount} cartons · <strong>Volume:</strong> ${utilPct}% · <strong>Gross Weight:</strong> ${result.metrics.grossWeight.toFixed(1)} kg</p>
<p><strong>Center of Gravity (CoG):</strong> X=${Math.round(cog.x)}mm (${(cog.longitudinalRatio * 100).toFixed(1)}%), Y=${Math.round(cog.y)}mm (${(cog.lateralRatio * 100).toFixed(1)}%), Z=${Math.round(cog.z)}mm</p>
<h2>分层装柜顺序 / Layer-by-Layer Loading Plan</h2>
<table><thead><tr><th>层号 Layer</th><th>箱数 Count</th><th>总重 Weight</th><th>包含 SKU</th></tr></thead><tbody>${layerRows}</tbody></table>
<h2>现场固缚顺序 / Securing Sequence</h2><ol>${secSteps}</ol></body></html>`,
    };
  }

  if (docId === "packing-list") {
    const header = ["SKU", "Name", "L(mm)", "W(mm)", "H(mm)", "Loaded Qty", "Unit Weight(kg)", "Gross Weight(kg)", "Net Weight(kg)", "Unit CBM", "Total CBM"];
    const lines = [header.map(csvCell).join(",")];
    for (const sum of result.summaries) {
      const prod = products.find((p) => p.id === sum.productId);
      const l = prod?.length ?? 0;
      const w = prod?.width ?? 0;
      const h = prod?.height ?? 0;
      const wt = prod?.weight ?? 0;
      const unitCbm = (l * w * h) / 1e9;
      lines.push(
        [
          sum.sku,
          sum.name,
          l,
          w,
          h,
          sum.loaded,
          wt.toFixed(2),
          (wt * sum.loaded).toFixed(2),
          (wt * sum.loaded * 0.91).toFixed(2),
          unitCbm.toFixed(4),
          (unitCbm * sum.loaded).toFixed(3),
        ]
          .map(csvCell)
          .join(",")
      );
    }
    return {
      id: docId,
      filename: "cargofit-packing-list.csv",
      mime: "text/csv;charset=utf-8",
      content: "\uFEFF" + lines.join("\n"),
    };
  }

  if (docId === "coordinates") {
    const header = ["Seq", "PlacementID", "SKU", "X(mm)", "Y(mm)", "Z(mm)", "dX(mm)", "dY(mm)", "dZ(mm)", "Layer", "Rotation", "Weight(kg)"];
    const lines = [header.map(csvCell).join(",")];
    result.placements.forEach((p, idx) => {
      lines.push(
        [
          idx + 1,
          p.id,
          p.sku,
          Math.round(p.x),
          Math.round(p.y),
          Math.round(p.z),
          Math.round(p.dx),
          Math.round(p.dy),
          Math.round(p.dz),
          p.layer,
          p.orientation,
          p.weight,
        ]
          .map(csvCell)
          .join(",")
      );
    });
    return {
      id: docId,
      filename: "cargofit-3d-coordinates.csv",
      mime: "text/csv;charset=utf-8",
      content: "\uFEFF" + lines.join("\n"),
    };
  }

  if (docId === "shipping-mark") {
    const lead = products[0];
    const sku = lead?.sku ?? "CARGOFIT-SKU";
    const name = lead?.name ?? "Export Cargo";
    const dims = lead ? `${lead.length}×${lead.width}×${lead.height} mm` : "N/A";
    const gw = lead ? lead.weight.toFixed(1) : "0.0";
    const nw = lead ? (lead.weight * 0.91).toFixed(1) : "0.0";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">
  <rect width="640" height="360" fill="#ffffff" stroke="#0f172a" stroke-width="4"/>
  <line x1="320" y1="0" x2="320" y2="360" stroke="#94a3b8" stroke-dasharray="6 4" stroke-width="1.5"/>
  <text x="24" y="38" font-size="18" font-weight="800" fill="#0f172a">MAIN MARK / 正唛</text>
  <rect x="24" y="54" width="272" height="2" fill="#0f172a"/>
  <text x="24" y="92" font-size="16" font-weight="700" fill="#0f172a">SKU: ${sku}</text>
  <text x="24" y="124" font-size="14" fill="#334155">ITEM: ${name}</text>
  <text x="24" y="156" font-size="14" fill="#334155">CONTAINER: ${result.container.name}</text>
  <text x="24" y="188" font-size="14" fill="#334155">C/NO.: 1 - ${result.metrics.loadedCount}</text>
  <text x="24" y="220" font-size="14" fill="#334155">MADE IN CHINA</text>
  <text x="344" y="38" font-size="18" font-weight="800" fill="#0f172a">SIDE MARK / 侧唛</text>
  <rect x="344" y="54" width="272" height="2" fill="#0f172a"/>
  <text x="344" y="92" font-size="14" fill="#334155">MEAS: ${dims}</text>
  <text x="344" y="124" font-size="14" fill="#334155">G.W.: ${gw} KG / CTN</text>
  <text x="344" y="156" font-size="14" fill="#334155">N.W.: ${nw} KG / CTN</text>
  <text x="344" y="188" font-size="14" fill="#334155">TOTAL G.W.: ${result.metrics.grossWeight.toFixed(1)} KG</text>
  <text x="344" y="220" font-size="14" fill="#334155">TOTAL CBM: ${result.metrics.loadedVolume.toFixed(2)} m³</text>
  <text x="24" y="330" font-size="11" fill="#64748b">Generated by CargoFit v${BUILD_METADATA.appVersion} · Vector Print-Ready Shipping Mark</text>
</svg>`;
    return {
      id: docId,
      filename: "cargofit-shipping-marks.svg",
      mime: "image/svg+xml;charset=utf-8",
      content: svg,
    };
  }

  if (docId === "packaging-bom") {
    const bom = computePackagingBom(result, products);
    const lines = [["Category", "Item", "Specification", "Qty", "Unit", "Est Cost(USD)"].map(csvCell).join(",")];
    lines.push(["Packaging", "Master Cartons", `${result.metrics.loadedCount} loaded`, result.metrics.loadedCount, "pcs", (result.metrics.loadedCount * 1.85).toFixed(2)].map(csvCell).join(","));
    lines.push(["Packaging", "Total Packaging Mass", `Outer + Inner + Pallet`, bom.totalPackagingTareKg, "kg", "-"].map(csvCell).join(","));
    for (const m of securing.materials) {
      lines.push(["Securing", `${m.nameZh} (${m.nameEn})`, m.specEn, m.qty, m.unitLabelEn, m.subtotalUsd.toFixed(2)].map(csvCell).join(","));
    }
    return {
      id: docId,
      filename: "cargofit-packaging-securing-bom.csv",
      mime: "text/csv;charset=utf-8",
      content: "\uFEFF" + lines.join("\n"),
    };
  }

  if (docId === "weight-cog") {
    return {
      id: docId,
      filename: "cargofit-draft-weight-cog-report.html",
      mime: "text/html;charset=utf-8",
      content: `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>货重与重心估算 / Draft Cargo Weight and CoG</title>
<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:24px auto;padding:0 16px;color:#0f172a}.box{border:1px solid #cbd5e1;border-radius:8px;padding:14px;margin-bottom:12px}</style>
</head><body><h1>货重与三轴重心估算 / Draft Cargo Weight and CoG</h1>
<div class="box" style="border-color:#b91c1c;color:#991b1b"><strong>草稿：不是 VGM 申报，不可用于签发 / DRAFT: NOT A VGM DECLARATION.</strong><br/>
未录入实测或铭牌柜皮重，不提供 VGM 总重。 / Measured or plate tare was not supplied; no VGM total is provided.</div>
<div class="box"><strong>Container:</strong> ${result.container.name}<br/>
<strong>模型货物毛重 / Model cargo gross weight:</strong> ${result.metrics.grossWeight.toFixed(1)} kg<br/>
<strong>柜型净载重参考 / Reference container payload limit:</strong> ${result.container.maxWeight} kg</div>
<div class="box"><strong>Center of Gravity (CoG):</strong><br/>
Longitudinal X: ${Math.round(cog.x)} mm (${(cog.longitudinalRatio * 100).toFixed(1)}%)<br/>
Lateral Y: ${Math.round(cog.y)} mm (${(cog.lateralRatio * 100).toFixed(1)}%)<br/>
Vertical Z: ${Math.round(cog.z)} mm (${(cog.heightRatio * 100).toFixed(1)}%)</div>
<p style="font-size:12px;color:#64748b">Generated by CargoFit v${BUILD_METADATA.appVersion}. Use only as a planning aid; complete the separate verified-mass process before any declaration.</p></body></html>`,
    };
  }

  if (docId === "customer-confirm") {
    const unitFreight =
      result.metrics.loadedCount > 0 ? (freightUsd / result.metrics.loadedCount).toFixed(2) : String(freightUsd);
    const rows = result.summaries
      .map((s) => `<tr><td>${s.sku}</td><td>${s.name}</td><td>${s.requested}</td><td>${s.loaded}</td><td>${Math.max(0, s.requested - s.loaded)}</td></tr>`)
      .join("");
    return {
      id: docId,
      filename: "cargofit-customer-confirmation.html",
      mime: "text/html;charset=utf-8",
      content: `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>Customer Loading Confirmation</title>
<style>body{font-family:system-ui,sans-serif;max-width:880px;margin:24px auto;padding:0 16px;color:#0f172a}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:13px}th{background:#f1f5f9}</style>
</head><body><h1>客户装柜确认单 / Customer Load Confirmation</h1>
<p>Container: <strong>${result.container.name}</strong> · Loaded: <strong>${result.metrics.loadedCount} cartons</strong> · Volume Utilization: <strong>${utilPct}%</strong> · Est. Freight: <strong>$${freightUsd}</strong> ($${unitFreight}/carton)</p>
<table><thead><tr><th>SKU</th><th>Product</th><th>Requested</th><th>Loaded</th><th>Unplaced</th></tr></thead><tbody>${rows}</tbody></table>
<p>Buyer Signature: _______________________ &nbsp;&nbsp; Date: _______________________</p></body></html>`,
    };
  }

  if (docId === "engineering-proof") {
    const oracle = verifyPackingOracle(result, {
      mode: result.mode,
      workflow: result.workflow,
      strategy: result.strategy,
      container: result.container,
      clearance: result.clearance,
      products: [...products],
    });
    return {
      id: docId,
      filename: "cargofit-engineering-proof.json",
      mime: "application/json;charset=utf-8",
      content: JSON.stringify(
        {
          build: BUILD_METADATA,
          container: result.container.name,
          loadedCount: result.metrics.loadedCount,
          volumeUtilizationPct: Number(utilPct),
          oracle,
          securingCostUsd: securing.totalMaterialCostUsd,
          extra: ctx.credibilityExtra ?? null,
        },
        null,
        2
      ),
    };
  }

  if (docId === "field-log") {
    const header = ["Step", "Bay", "SKU", "Planned Qty", "Actual Qty", "Scan Timestamp", "Inspector", "Variance Note"];
    const lines = [header.map(csvCell).join(",")];
    const byLayer = new Map<number, Map<string, number>>();
    for (const p of result.placements) {
      const m = byLayer.get(p.layer) ?? new Map<string, number>();
      m.set(p.sku, (m.get(p.sku) ?? 0) + 1);
      byLayer.set(p.layer, m);
    }
    let step = 1;
    for (const [layer, skuMap] of Array.from(byLayer.entries()).sort((a, b) => a[0] - b[0])) {
      for (const [sku, qty] of skuMap.entries()) {
        lines.push([step++, `Layer-${layer}`, sku, qty, "", "", "", ""].map(csvCell).join(","));
      }
    }
    return {
      id: docId,
      filename: "cargofit-field-execution-log.csv",
      mime: "text/csv;charset=utf-8",
      content: "\uFEFF" + lines.join("\n"),
    };
  }

  // animation-script
  const timeline = {
    version: BUILD_METADATA.appVersion,
    container: result.container,
    totalBoxes: result.placements.length,
    byBox: result.placements.map((p, i) => ({
      step: i + 1,
      id: p.id,
      sku: p.sku,
      layer: p.layer,
      x: Math.round(p.x),
      y: Math.round(p.y),
      z: Math.round(p.z),
      dx: Math.round(p.dx),
      dy: Math.round(p.dy),
      dz: Math.round(p.dz),
    })),
  };
  return {
    id: "animation-script",
    filename: "cargofit-loading-sequence-timeline.json",
    mime: "application/json;charset=utf-8",
    content: JSON.stringify(timeline, null, 2),
  };
}

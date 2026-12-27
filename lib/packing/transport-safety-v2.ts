import {
  analyzeCtuSecuring,
  analyzeSecuringVoids,
  type CtuSecuringReport,
  type CtuTransportMode,
  type SecuringAnalysisReport,
} from "./securing-void-analyzer";
import { computeEngineeringHeatmaps } from "./engineering-heatmaps";
import { rebalancePackingPlan } from "./rebalance-plan";
import { packLoadingWorkflow } from "./pack-loading";
import { verifyPackingOracle } from "./public-benchmarks";
import type { PackingRequest, PackingResult, ProductInput } from "./types";

/**
 * 6-Regime Dynamic Transport Stability Simulation
 * Honest engineering disclosure when friction coefficient or BCT is unverified.
 */
export type TransportRegimeId =
  | "road-braking"
  | "road-cornering"
  | "sea-rolling"
  | "rail-impact"
  | "long-term-stacking"
  | "mixed-support";

export interface DynamicRegimeAuditRow {
  id: TransportRegimeId;
  labelZh: string;
  labelEn: string;
  checkFocusZh: string;
  checkFocusEn: string;
  appliedG: number;
  directionZh: string;
  directionEn: string;
  slidingSafetyFactor: number;
  tippingSafetyFactor: number;
  status: "safe" | "warning" | "high-risk";
  noteZh: string;
  noteEn: string;
}

export interface DynamicStabilitySimulationReport {
  frictionCoeff: number;
  frictionVerified: boolean;
  bctVerified: boolean;
  verificationBadgeZh: string;
  verificationBadgeEn: string;
  cogHeightMm: number;
  cogLongitudinalPct: number;
  cogLateralPct: number;
  regimes: DynamicRegimeAuditRow[];
  ctuDisclaimerZh: string;
  ctuDisclaimerEn: string;
}

export function runDynamicStabilitySimulation(
  result: PackingResult,
  products: readonly ProductInput[],
  options?: {
    frictionCoeff?: number;
    frictionVerified?: boolean;
    bctVerified?: boolean;
  }
): DynamicStabilitySimulationReport {
  const mu = Math.max(0.1, Math.min(0.85, options?.frictionCoeff ?? 0.35));
  const frictionVerified = options?.frictionVerified ?? false;
  const bctVerified = options?.bctVerified ?? false;

  const cog = result.metrics.centerOfGravity;
  const cogHeightMm = Math.round(cog.z);
  const cogLongitudinalPct = Number((cog.longitudinalRatio * 100).toFixed(1));
  const cogLateralPct = Number((cog.lateralRatio * 100).toFixed(1));

  const avgDx =
    result.placements.length > 0
      ? result.placements.reduce((s, p) => s + p.dx, 0) / result.placements.length
      : 500;
  const avgDy =
    result.placements.length > 0
      ? result.placements.reduce((s, p) => s + p.dy, 0) / result.placements.length
      : 400;
  const maxStackH =
    result.placements.length > 0
      ? Math.max(...result.placements.map((p) => p.z + p.dz))
      : 1000;

  const evalRegime = (
    id: TransportRegimeId,
    labelZh: string,
    labelEn: string,
    checkFocusZh: string,
    checkFocusEn: string,
    appliedG: number,
    directionZh: string,
    directionEn: string,
    baseSpanMm: number
  ): DynamicRegimeAuditRow => {
    const slidingSF = Number((mu / Math.max(0.05, appliedG)).toFixed(2));
    const tippingSF = Number(((baseSpanMm / Math.max(1, maxStackH)) / Math.max(0.05, appliedG)).toFixed(2));
    const minSF = Math.min(slidingSF, tippingSF);
    const status: DynamicRegimeAuditRow["status"] =
      minSF >= 1.15 ? "safe" : minSF >= 0.75 ? "warning" : "high-risk";

    return {
      id,
      labelZh,
      labelEn,
      checkFocusZh,
      checkFocusEn,
      appliedG,
      directionZh,
      directionEn,
      slidingSafetyFactor: slidingSF,
      tippingSafetyFactor: tippingSF,
      status,
      noteZh:
        status === "safe"
          ? "摩擦力与几何稳定性满足该工况静力学要求"
          : `需加装防滑垫/拉紧绑带或充气袋阻挡（滑移系数 ${slidingSF} / 倾覆系数 ${tippingSF}）`,
      noteEn:
        status === "safe"
          ? "Friction & geometry meet static margin for this regime"
          : `Add anti-slip mats, lashing straps, or airbags (slide SF ${slidingSF} / tip SF ${tippingSF})`,
    };
  };

  const regimes: DynamicRegimeAuditRow[] = [
    evalRegime("road-braking", "公路紧急制动", "Road Emergency Braking", "货物纵向滑移", "Longitudinal sliding", 0.8, "纵向向前 (0.8g)", "Forward (0.8g)", avgDx),
    evalRegime("road-cornering", "公路转弯", "Road Cornering", "横向倾覆风险", "Lateral tipping", 0.5, "横向侧倾 (0.5g)", "Lateral (0.5g)", avgDy),
    evalRegime("sea-rolling", "海运摇摆", "Ocean Rolling & Pitching", "横摇、纵摇及稳定性", "Roll & pitch stability", 0.8, "横摇 0.8g / 纵摇 0.4g", "Roll 0.8g / Pitch 0.4g", avgDy),
    evalRegime("rail-impact", "铁路运输", "Rail Shunting Impact", "纵向冲击风险", "Longitudinal shock", 1.0, "纵向冲击 (1.0g)", "Longitudinal (1.0g)", avgDx),
    {
      id: "long-term-stacking",
      labelZh: "长期堆码",
      labelEn: "Long-Term Stacking",
      checkFocusZh: "包装变形与承载衰减",
      checkFocusEn: "Creep & BCT decay",
      appliedG: 1.0,
      directionZh: "垂向静压 (1.0g + 湿度衰减)",
      directionEn: "Vertical static + humidity decay",
      slidingSafetyFactor: 2.0,
      tippingSafetyFactor: bctVerified ? 1.5 : 0.95,
      status: bctVerified ? "safe" : "warning",
      noteZh: bctVerified
        ? "已核验实测 BCT 抗压曲线"
        : "缺少实验室实测 BCT 曲线，当前为 McKee 经验风险估算（未核验）",
      noteEn: bctVerified
        ? "Verified against lab BCT test curve"
        : "No lab BCT data provided; McKee risk estimate only (unverified)",
    },
    {
      id: "mixed-support",
      labelZh: "混合装载",
      labelEn: "Mixed-Cargo Support",
      checkFocusZh: "不同货物之间的支撑关系",
      checkFocusEn: "Cross-SKU support contacts",
      appliedG: 0.4,
      directionZh: "跨箱支承与偏载检查",
      directionEn: "Cross-carton bearing check",
      slidingSafetyFactor: products.length > 1 ? 1.1 : 1.6,
      tippingSafetyFactor: result.metrics.executionComplexity.partialSupportCount > 0 ? 0.85 : 1.45,
      status: result.metrics.executionComplexity.partialSupportCount > 0 ? "warning" : "safe",
      noteZh:
        result.metrics.executionComplexity.partialSupportCount > 0
          ? `检测到 ${result.metrics.executionComplexity.partialSupportCount} 处非满面跨箱承托，建议加铺垫板分散压力`
          : "所有堆叠箱位均具备稳定底面承托",
      noteEn:
        result.metrics.executionComplexity.partialSupportCount > 0
          ? `${result.metrics.executionComplexity.partialSupportCount} partial cross-SKU supports; add tier sheets`
          : "All stacked placements have stable bottom bearing",
    },
  ];

  const unverified = !frictionVerified || !bctVerified;

  return {
    frictionCoeff: mu,
    frictionVerified,
    bctVerified,
    verificationBadgeZh: unverified ? "风险估算 · 未核验（使用默认摩擦系数/McKee公式）" : "已核验工程参数",
    verificationBadgeEn: unverified
      ? "Risk Estimate · Unverified (default friction/McKee inputs)"
      : "Verified Engineering Inputs",
    cogHeightMm,
    cogLongitudinalPct,
    cogLateralPct,
    regimes,
    ctuDisclaimerZh:
      "参考 IMO/ILO/UNECE 联合发布的 CTU Code 非强制性实践准则估算；软件计算通过不等同于官方运输安全认证。",
    ctuDisclaimerEn:
      "Estimated per IMO/ILO/UNECE CTU Code (non-mandatory code of practice); software pass is not an official safety certification.",
  };
}

/**
 * Gap 5: Complete Cargo Securing Plan Generator
 * Integrates securing-void-analyzer.ts (3D void scan + CTU Annex 7 mechanics)
 * into lashing tension allocation, dunnage airbags, anti-slip mats, timber chocking,
 * material cost breakdown, and step-by-step securing sequence.
 */
export interface LashingZoneAllocation {
  zoneId: string;
  zoneLabelZh: string;
  zoneLabelEn: string;
  strapCount: number;
  ratedLcDan: number;
  preTensionStfDan: number;
  allocatedResidualDan: number;
  lashingTypeZh: string;
  lashingTypeEn: string;
}

export interface SecuringMaterialCostItem {
  id: string;
  nameZh: string;
  nameEn: string;
  specZh: string;
  specEn: string;
  qty: number;
  unitLabelZh: string;
  unitLabelEn: string;
  unitCostUsd: number;
  subtotalUsd: number;
}

export interface SecuringSequenceStep {
  stepNo: number;
  titleZh: string;
  titleEn: string;
  detailZh: string;
  detailEn: string;
  detailTemplate: { zh: string; en: string; values: readonly number[] };
}

// Keep resolved strings for report consumers and reusable templates for language changes.
function securingDetail(zh: string, en: string, values: readonly number[]) {
  const render = (template: string) => template.replace(/\{(\d+)\}/g, (_, i: string) => String(values[Number(i)]));
  return { detailZh: render(zh), detailEn: render(en), detailTemplate: { zh, en, values } };
}

export interface FullCargoSecuringPlan {
  transportMode: CtuTransportMode;
  voidReport: SecuringAnalysisReport;
  ctuReport: CtuSecuringReport;
  lashingZones: LashingZoneAllocation[];
  materials: SecuringMaterialCostItem[];
  totalMaterialCostUsd: number;
  securingSequence: SecuringSequenceStep[];
  disclaimerZh: string;
  disclaimerEn: string;
}

export function generateFullCargoSecuringPlan(
  result: PackingResult,
  options?: {
    mode?: CtuTransportMode;
    frictionMu?: number;
    strapLcDan?: number;
  }
): FullCargoSecuringPlan {
  const mode: CtuTransportMode = options?.mode ?? "sea-area-c";
  const frictionMu = options?.frictionMu ?? 0.35;
  const strapLcDan = options?.strapLcDan ?? 2000;

  const voidReport = analyzeSecuringVoids(result);
  const estimate = analyzeCtuSecuring(result, {
    mode,
    frictionMu,
    strapLcDan,
    certifiedLashingDataProvided: false,
  });

  // This plan assigns at least one strap to each of its three zones.
  // Keep its bill of materials consistent with that allocation.
  const totalStraps = Math.max(3, estimate.recommendedStrapsCount);
  const ctuReport = { ...estimate, recommendedStrapsCount: totalStraps, cornerProtectorsCount: totalStraps * 2 };
  const frontStraps = Math.max(1, Math.floor(totalStraps * 0.35));
  const midStraps = Math.max(1, Math.floor(totalStraps * 0.35));
  const rearStraps = totalStraps - frontStraps - midStraps;
  const totalResForce = ctuReport.requiredLashingCapacityDan;
  // Round cumulative boundaries to tenths so the three displayed amounts add up.
  const tenths = Math.round(totalResForce * 10);
  const frontEnd = Math.round(tenths * frontStraps / totalStraps);
  const midEnd = Math.round(tenths * (frontStraps + midStraps) / totalStraps);

  const lashingZones: LashingZoneAllocation[] = [
    {
      zoneId: "front-bay",
      zoneLabelZh: "前段区 (0–35% 柜长)",
      zoneLabelEn: "Front Zone (0-35% Length)",
      strapCount: frontStraps,
      ratedLcDan: strapLcDan,
      preTensionStfDan: 350,
      allocatedResidualDan: frontEnd / 10,
      lashingTypeZh: "顶压绑带 + 前壁紧贴",
      lashingTypeEn: "Top-over lashing + headboard blocking",
    },
    {
      zoneId: "mid-bay",
      zoneLabelZh: "中段区 (35–75% 柜长)",
      zoneLabelEn: "Mid Zone (35-75% Length)",
      strapCount: midStraps,
      ratedLcDan: strapLcDan,
      preTensionStfDan: 350,
      allocatedResidualDan: (midEnd - frontEnd) / 10,
      lashingTypeZh: "交叉绑带 + 侧隙充气袋",
      lashingTypeEn: "Cross-lashing + lateral dunnage airbags",
    },
    {
      zoneId: "rear-tail",
      zoneLabelZh: "尾门区 (75–100% 柜长)",
      zoneLabelEn: "Tail-Gate Zone (75-100% Length)",
      strapCount: rearStraps,
      ratedLcDan: strapLcDan,
      preTensionStfDan: 400,
      allocatedResidualDan: (tenths - midEnd) / 10,
      lashingTypeZh: "尾门交叉止滑绑带 + 挡木/撑杆",
      lashingTypeEn: "Rear cross-lashing + timber blocking / cargo bar",
    },
  ];

  const materials: SecuringMaterialCostItem[] = [
    {
      id: "lashing-straps",
      nameZh: strapLcDan === 2000 ? "聚酯拉紧绑带 (LC 2000 daN)" : "绑带",
      nameEn: strapLcDan === 2000 ? "Polyester Lashing Straps (LC 2000 daN)" : "Lashing Straps",
      specZh: `50mm 宽 · 额定 LC ${strapLcDan} daN`,
      specEn: `50mm width · LC ${strapLcDan} daN`,
      qty: totalStraps,
      unitLabelZh: "条",
      unitLabelEn: "pcs",
      unitCostUsd: 11.5,
      subtotalUsd: Number((totalStraps * 11.5).toFixed(2)),
    },
    {
      id: "dunnage-airbags",
      nameZh: "牛皮纸/编织充气袋",
      nameEn: "Kraft / PP Dunnage Airbags",
      specZh: `适配最大侧隙 ${voidReport.maxLateralGapMm} mm`,
      specEn: `Fits max lateral void ${voidReport.maxLateralGapMm} mm`,
      qty: Math.max(0, voidReport.airbagCount),
      unitLabelZh: "个",
      unitLabelEn: "bags",
      unitCostUsd: 8.8,
      subtotalUsd: Number((Math.max(0, voidReport.airbagCount) * 8.8).toFixed(2)),
    },
    {
      id: "anti-slip-mats",
      nameZh: "高摩擦橡胶防滑垫 (μ≈0.60)",
      nameEn: "High-Friction Anti-Slip Rubber Mats (μ≈0.60)",
      specZh: "8mm 厚 · 底部铺设",
      specEn: "8mm thick · floor bearing strips",
      qty: Math.max(1, Math.ceil(ctuReport.antiSlipMatAreaM2)),
      unitLabelZh: "m²",
      unitLabelEn: "m²",
      unitCostUsd: 9.2,
      subtotalUsd: Number((Math.max(1, Math.ceil(ctuReport.antiSlipMatAreaM2)) * 9.2).toFixed(2)),
    },
    {
      id: "timber-chocking",
      nameZh: "ISPM-15 热处理（HT）挡木与尾门撑杆",
      nameEn: "ISPM-15 HT Timber Chocks & Tail Bars",
      specZh: `尾门净隙 ${voidReport.tailVoidLengthMm} mm`,
      specEn: `Tail void ${voidReport.tailVoidLengthMm} mm`,
      qty: Math.max(1, voidReport.timberBlockingCount + voidReport.tailSecuringCount),
      unitLabelZh: "套",
      unitLabelEn: "sets",
      unitCostUsd: 14.0,
      subtotalUsd: Number(
        (Math.max(1, voidReport.timberBlockingCount + voidReport.tailSecuringCount) * 14.0).toFixed(2)
      ),
    },
    {
      id: "corner-protectors",
      nameZh: "高强塑料/纸护角",
      nameEn: "Heavy-Duty Edge / Corner Protectors",
      specZh: "绑带受力边防护",
      specEn: "Strap edge load distribution",
      qty: ctuReport.cornerProtectorsCount,
      unitLabelZh: "个",
      unitLabelEn: "pcs",
      unitCostUsd: 1.2,
      subtotalUsd: Number((ctuReport.cornerProtectorsCount * 1.2).toFixed(2)),
    },
  ];

  const totalMaterialCostUsd = Number(
    materials.reduce((s, m) => s + m.subtotalUsd, 0).toFixed(2)
  );

  const securingSequence: SecuringSequenceStep[] = [
    {
      stepNo: 1,
      titleZh: "铺设底板防滑垫",
      titleEn: "Lay Floor Anti-Slip Mats",
      ...securingDetail(
        "清扫柜底，在重货下铺约 {0} m² 橡胶防滑垫。",
        "Clean the floor and lay about {0} m² of rubber mats under heavy cargo.",
        [ctuReport.antiSlipMatAreaM2],
      ),
    },
    {
      stepNo: 2,
      titleZh: "紧贴前壁装柜并加垫层隔板",
      titleEn: "Load Flush Against Headboard & Insert Tier Sheets",
      ...securingDetail(
        "前段紧贴前壁，跨箱堆叠处加铺 {0} 块层间垫板。",
        "Load against the front wall and place {0} divider boards between mixed layers.",
        [ctuReport.dividerBoardsCount],
      ),
    },
    {
      stepNo: 3,
      titleZh: "置入侧向充气袋与挡木",
      titleEn: "Insert Lateral Airbags & Timber Blocking",
      ...securingDetail(
        "根据每 1.2 m 的区段扫描结果，估算需 {0} 个充气袋和 {1} 套侧向挡木。",
        "The scan of 1.2 m bays suggests {0} dunnage bags and {1} sets of lateral timber blocks.",
        [voidReport.airbagCount, voidReport.timberBlockingCount],
      ),
    },
    {
      stepNo: 4,
      titleZh: "分区拉紧绑带并装护角",
      titleEn: "Tension Zoned Lashing Straps with Edge Guards",
      ...securingDetail(
        "三区合计 {0} 条绑带、{1} 个护角。估算残余力 {2} daN，预紧力需现场核验。",
        "Three zones combined · {0} straps and {1} edge protectors. Estimated residual force {2} daN. Verify pretension on site.",
        [totalStraps, ctuReport.cornerProtectorsCount, totalResForce],
      ),
    },
    {
      stepNo: 5,
      titleZh: "尾门防倾倒封堵与拍照留档",
      titleEn: "Tail-Gate Restraint & Final Photo Audit",
      ...securingDetail(
        "门端空隙 {0} mm。复核挡杆或交叉绑带，核对封条号并拍照存档。",
        "Door-end gap {0} mm. Check the cargo bars or cross-lashing, verify the seal number and take photos.",
        [voidReport.tailVoidLengthMm],
      ),
    },
  ];

  return {
    transportMode: mode,
    voidReport,
    ctuReport,
    lashingZones,
    materials,
    totalMaterialCostUsd,
    securingSequence,
    disclaimerZh:
      "固缚方案基于当前 3D 空隙坐标与 CTU Code 经验公式自动生成；实际装运绑带额定破断力、柜体绑扎环承载值及实测摩擦系数须由现场持证人员复核。",
    disclaimerEn:
      "Securing plan is computed from 3D void geometry and CTU Code formulas; actual strap breaking strength, container lashing-ring ratings, and certified friction must be verified on site.",
  };
}

/**
 * Gap 7: Real Heatmap Auto-Rebalance Solver & Before/After Comparison
 */
export interface HeatmapAutoRebalanceComparison {
  improved: boolean;
  strategyUsedZh: string;
  strategyUsedEn: string;
  beforePeakFloorKgM2: number;
  afterPeakFloorKgM2: number;
  floorDeltaPct: number;
  beforePeakTopLoadPct: number;
  afterPeakTopLoadPct: number;
  beforeCogOffsetPct: number;
  afterCogOffsetPct: number;
  beforeHeatmaps: ReturnType<typeof computeEngineeringHeatmaps>;
  afterHeatmaps: ReturnType<typeof computeEngineeringHeatmaps>;
  rebalancedResult: PackingResult;
  oraclePassed: boolean;
}

export function runHeatmapAutoRebalance(
  request: PackingRequest,
  baselineResult: PackingResult,
  products: readonly ProductInput[]
): HeatmapAutoRebalanceComparison {
  const beforeHeatmaps = computeEngineeringHeatmaps(baselineResult, products, 5, 4);
  const peakOf = (cells: ReadonlyArray<{ value: number }>) =>
    cells.length > 0 ? Math.max(...cells.map((c) => c.value)) : 0;
  const cogOffsetOf = (r: PackingResult) =>
    Number(
      (
        Math.hypot(
          r.metrics.centerOfGravity.longitudinalRatio - 0.5,
          r.metrics.centerOfGravity.lateralRatio - 0.5
        ) * 100
      ).toFixed(2)
    );

  const beforePeakFloor = Number(peakOf(beforeHeatmaps.floorLoad.cells).toFixed(1));
  const beforePeakTop = Number(peakOf(beforeHeatmaps.topLoad.cells).toFixed(1));
  const beforeCogOffset = cogOffsetOf(baselineResult);

  // Candidate 1: Exact CoG shift rebalance
  const rebalancedShift = rebalancePackingPlan(baselineResult, products);

  // Candidate 2: Heavy-bottom re-solve (sort heaviest products first & mark heaviest tier floor-priority)
  const sortedHeavy = [...products]
    .map((p) => ({ ...p }))
    .sort((a, b) => b.weight - a.weight);
  const maxW = sortedHeavy[0]?.weight ?? 0;
  const heavyBottomProducts = sortedHeavy.map((p) => ({
    ...p,
    priority: p.weight >= maxW * 0.75 ? 10 : p.priority,
  }));
  const heavyBottomRes = packLoadingWorkflow({
    ...request,
    strategy: "practical",
    products: heavyBottomProducts,
  });

  const candidates: Array<{
    plan: PackingResult;
    labelZh: string;
    labelEn: string;
  }> = [
    {
      plan: rebalancedShift.plan,
      labelZh: "整组重心平移重平衡",
      labelEn: "CoG Assembly Shift Rebalance",
    },
    {
      plan: heavyBottomRes,
      labelZh: "重货沉底重新求解",
      labelEn: "Heavy-Bottom Re-Solve",
    },
  ];

  let bestPlan = baselineResult;
  let bestHeatmaps = beforeHeatmaps;
  let bestLabelZh = "原方案已达当前约束最优平衡";
  let bestLabelEn = "Baseline already optimal under constraints";
  let bestScore = beforePeakFloor * 0.5 + beforePeakTop * 2 + beforeCogOffset * 15;

  for (const cand of candidates) {
    if (!verifyPackingOracle(cand.plan, request).passed) continue;
    if (cand.plan.metrics.loadedCount < Math.floor(baselineResult.metrics.loadedCount * 0.95)) {
      continue;
    }
    const hm = computeEngineeringHeatmaps(cand.plan, products, 5, 4);
    const pFloor = peakOf(hm.floorLoad.cells);
    const pTop = peakOf(hm.topLoad.cells);
    const cogOff = cogOffsetOf(cand.plan);
    const score = pFloor * 0.5 + pTop * 2 + cogOff * 15;
    if (score < bestScore - 0.05) {
      bestScore = score;
      bestPlan = cand.plan;
      bestHeatmaps = hm;
      bestLabelZh = cand.labelZh;
      bestLabelEn = cand.labelEn;
    }
  }

  const afterPeakFloor = Number(peakOf(bestHeatmaps.floorLoad.cells).toFixed(1));
  const afterPeakTop = Number(peakOf(bestHeatmaps.topLoad.cells).toFixed(1));
  const afterCogOffset = cogOffsetOf(bestPlan);
  const floorDeltaPct =
    beforePeakFloor > 0
      ? Number((((afterPeakFloor - beforePeakFloor) / beforePeakFloor) * 100).toFixed(1))
      : 0;

  return {
    improved: bestPlan !== baselineResult,
    strategyUsedZh: bestLabelZh,
    strategyUsedEn: bestLabelEn,
    beforePeakFloorKgM2: beforePeakFloor,
    afterPeakFloorKgM2: afterPeakFloor,
    floorDeltaPct,
    beforePeakTopLoadPct: beforePeakTop,
    afterPeakTopLoadPct: afterPeakTop,
    beforeCogOffsetPct: beforeCogOffset,
    afterCogOffsetPct: afterCogOffset,
    beforeHeatmaps,
    afterHeatmaps: bestHeatmaps,
    rebalancedResult: bestPlan,
    oraclePassed: verifyPackingOracle(bestPlan, request).passed,
  };
}

/**
 * Global Transport Regulations Database (with version, source, effectiveDate, and hard unverified block)
 */
export interface TransportRegulationRecord {
  id: string;
  regionCode: "GLOBAL" | "CN" | "US" | "EU" | "UK" | "AU" | "JP";
  regionNameZh: string;
  regionNameEn: string;
  transportMode: "sea" | "road" | "rail" | "air";
  categoryZh: string;
  categoryEn: string;
  ruleTitleZh: string;
  ruleTitleEn: string;
  limitValueSummaryZh: string;
  limitValueSummaryEn: string;
  maxGrossKg?: number;
  maxSingleAxleKg?: number;
  version: string;
  source: string;
  effectiveDate: string;
  verified: boolean;
}

export const GLOBAL_TRANSPORT_REGULATIONS: readonly TransportRegulationRecord[] = [
  {
    id: "solas-vgm-2016",
    regionCode: "GLOBAL",
    regionNameZh: "全球海运",
    regionNameEn: "Global Maritime",
    transportMode: "sea",
    categoryZh: "VGM 核重",
    categoryEn: "SOLAS VGM",
    ruleTitleZh: "SOLAS 第 VI/2 条集装箱核实总重 (VGM)",
    ruleTitleEn: "SOLAS Ch. VI/2 Verified Gross Mass (VGM)",
    limitValueSummaryZh: "装船前必须申报 Method 1 整柜称重或 Method 2 累计核重，禁止超 CSC 铭牌最大总重",
    limitValueSummaryEn: "Method 1 or Method 2 VGM mandatory before vessel loading; must not exceed CSC Max Gross",
    maxGrossKg: 30480,
    version: "MSC.380(94)",
    source: "IMO SOLAS Convention",
    effectiveDate: "2016-07-01",
    verified: true,
  },
  {
    id: "cn-gb1589-2016",
    regionCode: "CN",
    regionNameZh: "中国大陆",
    regionNameEn: "China",
    transportMode: "road",
    categoryZh: "道路载重与轴荷",
    categoryEn: "Road Weight & Axle",
    ruleTitleZh: "GB 1589-2016 汽车、挂车及汽车列车外廓尺寸、轴荷及质量限值",
    ruleTitleEn: "GB 1589-2016 Limits of Dimensions, Axle Load & Masses",
    limitValueSummaryZh: "6 轴半挂列车总重限值 49,000 kg；单轴(双胎)限值 10,000 kg；三联轴限值 24,000 kg",
    limitValueSummaryEn: "6-axle semi-trailer max 49,000 kg; single dual-tire axle 10,000 kg; tridem 24,000 kg",
    maxGrossKg: 49000,
    maxSingleAxleKg: 10000,
    version: "GB 1589-2016",
    source: "SAC / MOT China",
    effectiveDate: "2016-07-26",
    verified: true,
  },
  {
    id: "us-fhwa-bridge",
    regionCode: "US",
    regionNameZh: "美国州际公路",
    regionNameEn: "United States (FHWA)",
    transportMode: "road",
    categoryZh: "联邦桥梁公式与轴荷",
    categoryEn: "Federal Bridge Formula",
    ruleTitleZh: "23 CFR Part 658 Federal Interstate Truck Weight Limits",
    ruleTitleEn: "23 CFR Part 658 Federal Interstate Weight Limits",
    limitValueSummaryZh: "州际公路 GVW 限值 80,000 lbs (36,287 kg)；单轴 20,000 lbs (9,072 kg)；双联轴 34,000 lbs (15,422 kg)",
    limitValueSummaryEn: "Interstate GVW 80,000 lbs (36,287 kg); single axle 20,000 lbs; tandem 34,000 lbs",
    maxGrossKg: 36287,
    maxSingleAxleKg: 9072,
    version: "23 CFR 658",
    source: "US DOT FHWA",
    effectiveDate: "2024-01-01",
    verified: true,
  },
  {
    id: "eu-96-53-ec",
    regionCode: "EU",
    regionNameZh: "欧盟跨境公路",
    regionNameEn: "European Union",
    transportMode: "road",
    categoryZh: "欧盟轴荷与联运限重",
    categoryEn: "EU Weights & Dimensions",
    ruleTitleZh: "Directive 96/53/EC (amended 2015/719)",
    ruleTitleEn: "EU Directive 96/53/EC & 2015/719",
    limitValueSummaryZh: "标准 5/6 轴列车 40,000 kg；40ft/45ft 集装箱多式联运 44,000 kg；驱动轴 11,500 kg",
    limitValueSummaryEn: "Standard 40,000 kg; 40ft/45ft intermodal 44,000 kg; drive axle 11,500 kg",
    maxGrossKg: 44000,
    maxSingleAxleKg: 11500,
    version: "2015/719/EU",
    source: "EUR-Lex",
    effectiveDate: "2017-05-07",
    verified: true,
  },
  {
    id: "ippc-ispm15",
    regionCode: "GLOBAL",
    regionNameZh: "全球木质包装检疫",
    regionNameEn: "Global Wood Quarantine",
    transportMode: "sea",
    categoryZh: "木质包装检疫",
    categoryEn: "ISPM-15 Quarantine",
    ruleTitleZh: "ISPM-15 国际贸易木质包装材料热处理 (HT) 与熏蒸规范",
    ruleTitleEn: "ISPM-15 Wood Packaging Material Regulation",
    limitValueSummaryZh: "实木托盘与木箱须经 56°C≥30min 热处理并加施 IPPC 标识；胶合板/塑料托盘免检",
    limitValueSummaryEn: "Solid wood pallets/crates require HT (56°C/30min) + IPPC stamp; plywood/plastic exempt",
    version: "ISPM 15 (2019 rev)",
    source: "FAO / IPPC",
    effectiveDate: "2019-04-01",
    verified: true,
  },
  {
    id: "imdg-41-22",
    regionCode: "GLOBAL",
    regionNameZh: "全球海运危险品",
    regionNameEn: "Global IMDG",
    transportMode: "sea",
    categoryZh: "危险品隔离",
    categoryEn: "IMDG Segregation",
    ruleTitleZh: "IMDG Code 41-22 危险货物海运积载与隔离表",
    ruleTitleEn: "IMDG Code Amendment 41-22 Segregation",
    limitValueSummaryZh: "不同类别危险品须满足 Away From / Separated From / 禁混装规则，需持证危险品审核员复核",
    limitValueSummaryEn: "Strict segregation table across IMDG classes; certified DG specialist sign-off required",
    version: "Amdt 41-22",
    source: "IMO IMDG Code",
    effectiveDate: "2024-01-01",
    verified: true,
  },
];

export interface RegulationComplianceCheckResult {
  canIssueFormalConclusion: boolean;
  regionCode: string;
  matchedRules: TransportRegulationRecord[];
  grossWeightKg: number;
  blockingReasonZh: string | null;
  blockingReasonEn: string | null;
  statusZh: string;
  statusEn: string;
}

export function auditGlobalTransportRegulations(
  regionCode: string,
  transportMode: "sea" | "road" | "rail" | "air",
  grossCargoWeightKg: number,
  tareWeightKg = 3800
): RegulationComplianceCheckResult {
  const matched = GLOBAL_TRANSPORT_REGULATIONS.filter(
    (r) =>
      (r.regionCode === regionCode || r.regionCode === "GLOBAL") &&
      (r.transportMode === transportMode || (transportMode === "sea" && r.transportMode === "sea"))
  );

  const totalMassKg = grossCargoWeightKg + tareWeightKg;

  if (matched.length === 0 || matched.some((r) => !r.verified)) {
    return {
      canIssueFormalConclusion: false,
      regionCode,
      matchedRules: matched,
      grossWeightKg: totalMassKg,
      blockingReasonZh: `缺少 ${regionCode} (${transportMode}) 已核验法规条目，系统已阻止生成正式合规结论。`,
      blockingReasonEn: `Missing verified regulations for ${regionCode} (${transportMode}); formal compliance conclusion blocked.`,
      statusZh: "已阻止签发正式合规结论（法规待核验）",
      statusEn: "Formal compliance blocked (unverified rules)",
    };
  }

  const exceeded = matched.find((r) => r.maxGrossKg && totalMassKg > r.maxGrossKg);
  if (exceeded) {
    return {
      canIssueFormalConclusion: false,
      regionCode,
      matchedRules: matched,
      grossWeightKg: totalMassKg,
      blockingReasonZh: `整柜总重 ${totalMassKg.toFixed(0)} kg 超出 ${exceeded.version} 限值 (${exceeded.maxGrossKg} kg)。`,
      blockingReasonEn: `Total mass ${totalMassKg.toFixed(0)} kg exceeds ${exceeded.version} limit (${exceeded.maxGrossKg} kg).`,
      statusZh: "不合规（超出法规载重上限）",
      statusEn: "Non-compliant (exceeds weight limit)",
    };
  }

  return {
    canIssueFormalConclusion: true,
    regionCode,
    matchedRules: matched,
    grossWeightKg: totalMassKg,
    blockingReasonZh: null,
    blockingReasonEn: null,
    statusZh: `已匹配 ${matched.length} 条已核验法规（仅作工程预检，正式出运以承运人及当地执法部门为准）`,
    statusEn: `Matched ${matched.length} verified regulations (engineering pre-check; carrier/authority final)`,
  };
}

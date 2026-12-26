import { parseCsvRecords } from "./csv";
import { crewRecordKind } from "./crew-report-locales";
import { estimateAxleLoad } from "./axle-load-estimator";
import { analyzeSecuringVoids } from "./securing-void-analyzer";
import type { PackingResult } from "./types";

export interface FieldFeedbackRecord {
  id: string;
  recordedAt: string;
  containerName: string;
  containerNo: string;
  plannedCartons: number;
  actualCartons: number;
  plannedWeightKg: number;
  actualWeighedKg: number | null;
  plannedTailVoidMm: number;
  actualTailVoidMm: number | null;
  discrepancyCount: number;
  note: string;
  /** Optional product category / family for segmented error modeling (v2.0). */
  category?: string;
  /** Optional packaging revision tag (e.g. 'V2-5ply') (v2.0). */
  packagingVersion?: string;
  /** Optional factory or loading crew site identifier (v2.0). */
  factorySite?: string;
}

export interface CalibrationSummary {
  sampleCount: number;
  meanFillAchievementPct: number | null;
  meanWeightBiasPct: number | null;
  meanTailVoidDeltaMm: number | null;
  recommendedClearanceDeltaMm: number;
  recommendedPracticalCapPct: number;
  guidanceZh: string;
  guidanceEn: string;
}

export interface ParsedCrewCsvSummary {
  containerNo: string;
  plannedCartons: number;
  actualCartons: number;
  discrepancyCount: number;
}

export interface PlanSnapshotEntry {
  containerId?: string;
  autoIndex?: number;
  id: string;
  savedAt: string;
  label: string;
  containerName: string;
  strategy: "practical" | "maximum";
  loadedCount: number;
  volumeUtilPct: number;
  payloadKg: number;
  palletCount: number;
  lateralOffsetPct: number;
  airbagCount: number;
}

export const FIELD_CALIBRATION_STORAGE_KEY = "cargofit-field-calibration-v1";
export const PLAN_SNAPSHOTS_STORAGE_KEY = "cargofit-plan-snapshots-v1";

/** A recorded zero is meaningful. A missing count must never become a zero. */
export function fieldReading(cartons:string, weight:string) {
  const count=Number(cartons), mass=weight.trim()?Number(weight):null;
  if(!/^\d+$/.test(cartons.trim())||!Number.isSafeInteger(count)||
      (mass!==null&&(!Number.isFinite(mass)||mass<=0)))return;
  return {actualCartons:count,actualWeighedKg:mass};
}

export function validFieldReading(row:FieldFeedbackRecord) {
  return !!row && typeof row.id==="string" && Number.isFinite(Date.parse(row.recordedAt)) &&
    Number.isSafeInteger(row.plannedCartons) && row.plannedCartons>0 &&
    Number.isSafeInteger(row.actualCartons) && row.actualCartons>=0 &&
    (row.actualWeighedKg===null || Number.isFinite(row.actualWeighedKg)&&row.actualWeighedKg>0) &&
    Number.isFinite(row.plannedWeightKg) && row.plannedWeightKg>=0 &&
    (row.category===undefined||typeof row.category==="string") &&
    (row.packagingVersion===undefined||typeof row.packagingVersion==="string");
}

/** Parses CSV exported by /crew (buildCrewAuditCsv) into aggregated actuals. */
export function parseCrewAuditCsv(csvText: string): ParsedCrewCsvSummary {
  const lines = parseCsvRecords(csvText.replace(/^\uFEFF/, ""));
  let containerNo = "";
  let plannedCartons = 0;
  let actualCartons = 0;
  let discrepancyCount = 0;
  const skus=new Set<string>();
  if(lines[0]?.[3]!=="SKU" || lines.length<2)throw Error("crew-header");
  const [,container,seal]=lines[1];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i];
    const recType = crewRecordKind(cols[0]);
    if(!recType||cols[1]!==container||cols[2]!==seal)throw Error("crew-container");
    if (!containerNo && cols[1] && cols[1] !== "TBD") containerNo = cols[1];
    if (recType === "scan") {
      const sku=cols[3]?.trim();
      const p=fieldReading(cols[4]??"", "")?.actualCartons;
      const a=fieldReading(cols[5]??"", "")?.actualCartons;
      if(!sku||skus.has(sku)||!p||a===undefined||
         !Number.isSafeInteger(plannedCartons+p)||!Number.isSafeInteger(actualCartons+a))throw Error("crew-count");
      skus.add(sku);
      plannedCartons+=p;
      actualCartons+=a;
    } else if (recType === "exception") {
      discrepancyCount += 1;
    }
  }

  if(!plannedCartons)throw Error("crew-empty");
  return { containerNo, plannedCartons, actualCartons, discrepancyCount };
}

export function summarizeFieldCalibration(records: readonly FieldFeedbackRecord[]): CalibrationSummary {
  if (!records.length) {
    return {
      sampleCount: 0,
      meanFillAchievementPct: null,
      meanWeightBiasPct: null,
      meanTailVoidDeltaMm: null,
      recommendedClearanceDeltaMm: 0,
      recommendedPracticalCapPct: 95,
      guidanceZh: "尚无实装回传样本。导入 /crew 核验 CSV 或手工登记实装数据后，系统将自动计算装量达成率与安全间隙补偿建议。",
      guidanceEn: "No field feedback samples yet. Import a /crew scan-audit CSV or log actual load results to compute clearance calibration guidance.",
    };
  }

  const fillPcts = records
    .filter((r) => r.plannedCartons > 0)
    .map((r) => (r.actualCartons / r.plannedCartons) * 100);
  const meanFillAchievementPct = fillPcts.length
    ? Number((fillPcts.reduce((a, b) => a + b, 0) / fillPcts.length).toFixed(1))
    : null;

  const weightBiases = records
    .filter((r) => r.actualWeighedKg !== null && r.plannedWeightKg > 0)
    .map((r) => (((r.actualWeighedKg! - r.plannedWeightKg) / r.plannedWeightKg) * 100));
  const meanWeightBiasPct = weightBiases.length
    ? Number((weightBiases.reduce((a, b) => a + b, 0) / weightBiases.length).toFixed(2))
    : null;

  const voidDeltas = records
    .filter((r) => r.actualTailVoidMm !== null)
    .map((r) => r.actualTailVoidMm! - r.plannedTailVoidMm);
  const meanTailVoidDeltaMm = voidDeltas.length
    ? Number((voidDeltas.reduce((a, b) => a + b, 0) / voidDeltas.length).toFixed(0))
    : null;

  // Conservative engineering heuristic: if actual cartons fall short (<98%) or actual tail void shrinks significantly (boxes bulged), suggest adding clearance
  let recommendedClearanceDeltaMm = 0;
  if (meanFillAchievementPct !== null && meanFillAchievementPct < 95) recommendedClearanceDeltaMm = 6;
  else if (meanFillAchievementPct !== null && meanFillAchievementPct < 98) recommendedClearanceDeltaMm = 3;
  else if (meanTailVoidDeltaMm !== null && meanTailVoidDeltaMm < -120) recommendedClearanceDeltaMm = 4;

  const recommendedPracticalCapPct = Math.min(
    96,
    Math.max(85, Math.round(95 * Math.min(1, (meanFillAchievementPct ?? 100) / 100))),
  );

  const guidanceZh =
    recommendedClearanceDeltaMm > 0
      ? `基于 ${records.length} 柜实装样本（平均达成率 ${meanFillAchievementPct !== null ? `${meanFillAchievementPct}%` : "未评估"}），建议下柜将安全间隙调增 +${recommendedClearanceDeltaMm} mm，现场实用利用率上限参考 ${recommendedPracticalCapPct}%。`
      : `基于 ${records.length} 柜实装样本（平均达成率 ${meanFillAchievementPct !== null ? `${meanFillAchievementPct}%` : "未评估"}），当前装柜间隙模型与现场实装吻合度良好，可维持现有参数。`;
  const guidanceEn =
    recommendedClearanceDeltaMm > 0
      ? `Based on ${records.length} field sample(s) (mean fill ${meanFillAchievementPct !== null ? `${meanFillAchievementPct}%` : "N/A"}), consider increasing clearance by +${recommendedClearanceDeltaMm} mm and setting practical cap near ${recommendedPracticalCapPct}%.`
      : `Based on ${records.length} field sample(s) (mean fill ${meanFillAchievementPct !== null ? `${meanFillAchievementPct}%` : "N/A"}), current clearance aligns well with on-site execution.`;

  return {
    sampleCount: records.length,
    meanFillAchievementPct,
    meanWeightBiasPct,
    meanTailVoidDeltaMm,
    recommendedClearanceDeltaMm,
    recommendedPracticalCapPct,
    guidanceZh,
    guidanceEn,
  };
}

export function buildPlanSnapshot(plan: PackingResult, label?: string): PlanSnapshotEntry {
  const axle = estimateAxleLoad(plan, "container-chassis");
  const sec = analyzeSecuringVoids(plan);
  return {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    savedAt: new Date().toISOString(),
    label: label?.trim() || `${plan.container.name} · ${plan.strategy === "practical" ? "现场" : "高密度"}`,
    containerName: plan.container.name,
    containerId: plan.container.id,
    strategy: plan.strategy,
    loadedCount: plan.metrics.loadedCount,
    volumeUtilPct: Number((plan.metrics.volumeUtilization * 100).toFixed(2)),
    payloadKg: Number(axle.cargoWeightKg.toFixed(1)),
    palletCount: plan.pallets?.length ?? 0,
    lateralOffsetPct: axle.lateralOffsetPct,
    airbagCount: sec.airbagCount,
  };
}


/* ==================== Pillar 5 (v2.0): Isolated Calibration vs Validation Loop ==================== */

export interface CategoryErrorProfile {
  key: string;
  sampleCount: number;
  meanFillRatioPct: number;
  meanAbsErrorPct: number;
  recommendedClearanceDeltaMm: number;
}

export interface FactoryCalibrationV2Report {
  totalRawSamples: number;
  outlierIds: string[];
  cleanSampleCount: number;
  calibrationSetCount: number;
  validationSetCount: number;
  /** Learned scale factor from calibration set only (e.g. 0.975 means actuals average 97.5% of planned). */
  learnedFillScaleFactor: number;
  /** 95% confidence interval for mean fill achievement on calibration set (%). */
  confidenceInterval95Pct: [number, number];
  /** Unbiased error metrics evaluated strictly on the HELD-OUT 30% validation set. */
  holdoutMaePct: number | null;
  holdoutP90ErrorPct: number | null;
  holdoutMaxErrorPct: number | null;
  meets3PctTarget: boolean | null;
  byCategory: CategoryErrorProfile[];
  byPackagingVersion: CategoryErrorProfile[];
  status: "insufficient-data" | "calibrating" | "verified-within-3pct" | "needs-tuning";
  guidanceZh: string;
  guidanceEn: string;
}

function quantile(sorted: readonly number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function buildGroupProfiles(
  records: readonly FieldFeedbackRecord[],
  keyFn: (r: FieldFeedbackRecord) => string,
): CategoryErrorProfile[] {
  const groups = new Map<string, FieldFeedbackRecord[]>();
  for (const r of records) {
    const k = keyFn(r);
    const list = groups.get(k);
    if (list) list.push(r);
    else groups.set(k, [r]);
  }
  return [...groups.entries()]
    .map(([key, list]) => {
      const ratios = list.map((r) => (r.plannedCartons > 0 ? r.actualCartons / r.plannedCartons : 1));
      const meanRatio = ratios.reduce((s, v) => s + v, 0) / ratios.length;
      const mae = (ratios.reduce((s, v) => s + Math.abs(v - 1), 0) / ratios.length) * 100;
      const deltaMm = meanRatio < 0.96 ? 4 : meanRatio < 0.985 ? 2 : meanRatio > 1.01 ? -1 : 0;
      return {
        key,
        sampleCount: list.length,
        meanFillRatioPct: Number((meanRatio * 100).toFixed(2)),
        meanAbsErrorPct: Number(mae.toFixed(2)),
        recommendedClearanceDeltaMm: deltaMm,
      };
    })
    .sort((a, b) => b.sampleCount - a.sampleCount);
}

/**
 * Scientifically Isolated Factory Calibration & Holdout Backtest Engine (Pillar 5 / D23).
 * Order by recorded date, since the field history displays newest first.
 * The older 70% alone determine the outlier fences and scale factor.
 * Keep even unexpected results in the newer validation set.
 */
export function analyzeFactoryCalibrationV2(records: readonly FieldFeedbackRecord[]): FactoryCalibrationV2Report {
  const valid = records.filter(validFieldReading).sort((a,b)=>Date.parse(a.recordedAt)-Date.parse(b.recordedAt));
  if (valid.length < 4) {
    return {
      totalRawSamples: valid.length,
      outlierIds: [],
      cleanSampleCount: valid.length,
      calibrationSetCount: valid.length,
      validationSetCount: 0,
      learnedFillScaleFactor: 1,
      confidenceInterval95Pct: [0, 0],
      holdoutMaePct: null,
      holdoutP90ErrorPct: null,
      holdoutMaxErrorPct: null,
      meets3PctTarget: null,
      byCategory: buildGroupProfiles(valid, (r) => r.category?.trim() || "未分类 / General"),
      byPackagingVersion: buildGroupProfiles(valid, (r) => r.packagingVersion?.trim() || "默认版本 / Default"),
      status: "insufficient-data",
      guidanceZh: `当前仅 ${valid.length} 条实装样本，至少需 ≥4 条（推荐 ≥30 条、独立工厂验证 ≥100 条）才能启动 70%/30% 隔离校准与独立回测。`,
      guidanceEn: `Only ${valid.length} field record(s) present. At least 4 records (30+ recommended, 100+ for factory certification) are required for isolated 70/30 calibration & holdout backtesting.`,
    };
  }

  const splitIdx = Math.max(2, Math.min(valid.length - 1, Math.floor(valid.length * 0.7)));
  const train = valid.slice(0, splitIdx);
  const valSet = valid.slice(splitIdx);
  const sortedRatios = train.map((r) => r.actualCartons / r.plannedCartons).sort((a, b) => a - b);
  const q1 = quantile(sortedRatios, 0.25);
  const q3 = quantile(sortedRatios, 0.75);
  const iqr = Math.max(0.02, q3 - q1);
  const lowFence = q1 - 1.5 * iqr;
  const highFence = q3 + 1.5 * iqr;

  const outlierIds: string[] = [];
  const clean: FieldFeedbackRecord[] = [];
  for (const r of train) {
    const ratio = r.actualCartons / r.plannedCartons;
    if (ratio < lowFence || ratio > highFence) {
      outlierIds.push(r.id);
    } else {
      clean.push(r);
    }
  }
  const calSet = clean.length>=2 ? clean : train;
  if(calSet===train)outlierIds.length=0;
  const effective = [...calSet,...valSet];

  const calRatios = calSet.map((r) => r.actualCartons / r.plannedCartons);
  const meanCal = calRatios.reduce((s, v) => s + v, 0) / calRatios.length;
  const variance =
    calRatios.length > 1
      ? calRatios.reduce((s, v) => s + (v - meanCal) ** 2, 0) / (calRatios.length - 1)
      : 0;
  const se = Math.sqrt(variance / Math.max(1, calRatios.length));
  const halfWidth = 1.96 * se;
  const ci95: [number, number] = [
    Number(Math.max(0, (meanCal - halfWidth) * 100).toFixed(2)),
    Number(Math.min(120, (meanCal + halfWidth) * 100).toFixed(2)),
  ];

  // Step 3: Evaluate calibrated predictions strictly on the held-out 30% validation set
  const holdoutErrorsPct = valSet.map((r) => {
    const calibratedPred = r.plannedCartons * meanCal;
    return (Math.abs(calibratedPred - r.actualCartons) / Math.max(1, r.actualCartons)) * 100;
  });
  const sortedErrs = [...holdoutErrorsPct].sort((a, b) => a - b);
  const holdoutMaePct = Number(
    (holdoutErrorsPct.reduce((s, v) => s + v, 0) / Math.max(1, holdoutErrorsPct.length)).toFixed(2),
  );
  const holdoutP90ErrorPct = Number(quantile(sortedErrs, 0.9).toFixed(2));
  const holdoutMaxErrorPct = Number((sortedErrs.at(-1) ?? 0).toFixed(2));
  const meets3PctTarget = effective.length >= 10 ? holdoutMaePct <= 3.0 : null;

  const status: FactoryCalibrationV2Report["status"] =
    effective.length < 10
      ? "calibrating"
      : holdoutMaePct <= 3.0
        ? "verified-within-3pct"
        : "needs-tuning";

  const guidanceZh =
    status === "verified-within-3pct"
      ? `独立 30% 验收集回测 MAE 为 ${holdoutMaePct}%（≤3% 目标达成），校准系数 ${meanCal.toFixed(3)}（95% CI: ${ci95[0]}%–${ci95[1]}%），已隔离 ${outlierIds.length} 条异常样本。`
      : status === "calibrating"
        ? `当前已完成 70%/30% 隔离试算（独立回测 MAE ${holdoutMaePct}%），但有效样本仅 ${effective.length} 条（<10），暂不宣称满足 ≤3% 工业精度认证。`
        : `独立 30% 验收集回测 MAE 为 ${holdoutMaePct}%（高于 3% 目标），建议按产品类别与包装版本细分余隙并复核现场装柜工艺。`;

  const guidanceEn =
    status === "verified-within-3pct"
      ? `Held-out 30% validation MAE is ${holdoutMaePct}% (within <=3% target), scale factor ${meanCal.toFixed(3)} (95% CI: ${ci95[0]}%–${ci95[1]}%), ${outlierIds.length} outlier(s) isolated.`
      : status === "calibrating"
        ? `Isolated 70/30 trial complete (holdout MAE ${holdoutMaePct}%), but only ${effective.length} clean samples (<10)—insufficient to certify <=3% industrial precision.`
        : `Held-out 30% validation MAE is ${holdoutMaePct}% (above 3% target). Segment clearance by product category and packaging revision.`;

  return {
    totalRawSamples: valid.length,
    outlierIds,
    cleanSampleCount: effective.length,
    calibrationSetCount: calSet.length,
    validationSetCount: valSet.length,
    learnedFillScaleFactor: Number(meanCal.toFixed(4)),
    confidenceInterval95Pct: ci95,
    holdoutMaePct,
    holdoutP90ErrorPct,
    holdoutMaxErrorPct,
    meets3PctTarget,
    byCategory: buildGroupProfiles(calSet, (r) => r.category?.trim() || "未分类 / General"),
    byPackagingVersion: buildGroupProfiles(calSet, (r) => r.packagingVersion?.trim() || "默认版本 / Default"),
    status,
    guidanceZh,
    guidanceEn,
  };
}

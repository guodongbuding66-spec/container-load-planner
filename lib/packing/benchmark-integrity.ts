import { verifyPackingOracle, makeSupportLookup, type OracleCheckResult } from "./benchmark-oracle";
import type { ContainerSpec, PackingRequest, PlacedBox, ProductInput } from "./types";

/**
 * Industry-Grade 12-Metric Competitor Benchmark Harness:
 * Standardizes identical input packets (container, SKU dimensions, weight, quantity,
 * orientation, load-bearing, safety rules & time budget) for head-to-head comparison
 * across CargoFit, EasyCargo, Goodloading, CargoWiz, and Cargo-Planner.
 */
export type CompetitorSoftwareId =
  | "CargoFit"
  | "EasyCargo"
  | "Goodloading"
  | "CargoWiz"
  | "Cargo-Planner"
  | "Custom";

export interface CompetitorBenchmarkScenario {
  scenarioId: string;
  title: string;
  timeBudgetMs: number;
  container: ContainerSpec;
  products: ProductInput[];
  clearanceMm: number;
  notes?: string;
}

export interface CompetitorSubmission {
  software: CompetitorSoftwareId;
  softwareVersion: string;
  scenarioId: string;
  elapsedMs: number;
  placements: PlacedBox[];
  fieldExecutabilityScore?: number; // 1–5 operator review score when field-tested
  recordedBy?: string;
  recordedAt?: string;
}

export interface TwelveMetricScorecard {
  software: CompetitorSoftwareId;
  softwareVersion: string;
  scenarioId: string;
  /** 1. 重叠/穿模 (验收目标: 0) */
  overlapCount: number;
  /** 2. 越界 (验收目标: 0) */
  outOfBoundsCount: number;
  /** 3. 数量守恒错误 (验收目标: 0) */
  quantityConservationErrors: number;
  /** 4. 悬空/支撑违规 (验收目标: 0) */
  unsupportedViolations: number;
  /** 5. 已知工程规则违反 (验收目标: 0) */
  engineeringRuleViolations: number;
  /** 6. 空间利用率 (%) */
  volumeUtilizationPct: number;
  /** 7. 实装误差说明（独立验证样本目标 ±3%，不作未验证普遍承诺） */
  fieldErrorCalibrationStatus: string;
  /** 8. 算法稳定性（多次重复运行利用率最大波动 %，0 = 完全确定无退化） */
  stabilityVariancePct: number | null;
  /** 9. 计算耗时 P50 / P95 / P99 (ms) */
  latencyP50Ms: number;
  latencyP95Ms: number | null;
  latencyP99Ms: number | null;
  /** 10. 装载体积 / min(订单总体积, 柜体体积)，不是最优性证明 */
  theoreticalUpperBoundRatioPct: number;
  /** 11. 大规模鲁棒性状态：单个场景不构成大规模验证，null 表示未验证 */
  largeScaleRobustnessPassed: boolean | null;
  timingBudgetPassed: boolean;
  repeatCount: number;
  loadedCount: number;
  requestedCount: number;
  coverage: "aabb-and-basic-support";
  /** 12. 现场可执行性复核状态 */
  fieldExecutabilityStatus: string;
  hardConstraintsPassed: boolean;
}

/** Retain the worst violation count, never just the last run. */
export function summarizeBenchmarkChecks(checks: readonly OracleCheckResult[]) {
  if (!checks.length) throw new Error("No benchmark checks");
  return {
    collisions: Math.max(...checks.map(o=>o.collisions)),
    oobCount: Math.max(...checks.map(o=>o.oobCount)),
    conservationErrors: Math.max(...checks.map(o=>o.conservationErrors)),
    floatingCount: Math.max(...checks.map(o=>o.floatingCount)),
    weightOverLimit: checks.some(o=>o.weightOverLimit),
    kitIntegrityErrors: Math.max(...checks.map(o=>o.kitIntegrityErrors)),
    passed: checks.every(o=>o.passed),
  };
}

const finite = (n: number) => Number.isFinite(n);
export function validateBenchmarkScenario(s: CompetitorBenchmarkScenario) {
  const c = s.container;
  if (!s.scenarioId || !finite(s.timeBudgetMs) || s.timeBudgetMs <= 0 || !finite(s.clearanceMm) || s.clearanceMm < 0 || ![c.length,c.width,c.height,c.maxWeight,c.doorWidth,c.doorHeight].every(n => finite(n) && n > 0)) throw new Error("Invalid benchmark scenario");
  const ids = new Set<string>();
  for (const p of s.products) {
    if (!p.id || ids.has(p.id) || ![p.length,p.width,p.height].every(n => finite(n) && n > 0) || !finite(p.weight) || p.weight < 0 || !Number.isSafeInteger(p.quantity) || p.quantity < 0) throw new Error("Invalid benchmark product");
    ids.add(p.id);
  }
}
export function volumeUpperBoundRatio(s: CompetitorBenchmarkScenario, loadedVolumeMm3: number) {
  const upper = Math.min(s.container.length*s.container.width*s.container.height, s.products.reduce((sum,p)=>sum+p.length*p.width*p.height*p.quantity,0));
  return upper > 0 ? Number((loadedVolumeMm3/upper*100).toFixed(1)) : 0;
}
/** Only direct rectangular cartons can be compared via this limited external contract. */
export function evaluateCompetitorSubmission(scenario: CompetitorBenchmarkScenario, submission: CompetitorSubmission): TwelveMetricScorecard {
  validateBenchmarkScenario(scenario);
  if (submission.scenarioId !== scenario.scenarioId || !finite(submission.elapsedMs) || submission.elapsedMs < 0) throw new Error("Invalid benchmark submission identity or timing");
  if (submission.fieldExecutabilityScore !== undefined && (!finite(submission.fieldExecutabilityScore) || submission.fieldExecutabilityScore < 1 || submission.fieldExecutabilityScore > 5)) throw new Error("Invalid field score");
  const products = new Map(scenario.products.map(p=>[p.id,p]));
  const ids = new Set<string>();
  if (scenario.container.exclusions?.length) throw new Error("External benchmark does not yet validate site exclusions");
  if (scenario.products.some(p => (p.cargoShape && p.cargoShape !== "box") || p.solidModel || p.nestingDeltaHeightMm || p.palletBaseHeight)) throw new Error("External benchmark currently supports direct rectangular cartons only");
  let engineering = 0;
  const doorWidth=(scenario.container.loadingAccess==="open"?scenario.container.width:scenario.container.doorWidth)-2*scenario.clearanceMm;
  const doorHeight=(scenario.container.loadingAccess==="open"?scenario.container.height:scenario.container.doorHeight)-scenario.clearanceMm;
  for (const b of submission.placements) {
    const p = products.get(b.productId);
    if (!p || typeof b.id !== "string" || !b.id.trim() || ids.has(b.id) || b.supportOnly || b.palletIds?.length || ![b.x,b.y,b.z,b.dx,b.dy,b.dz,b.weight].every(finite) || b.dx<=0 || b.dy<=0 || b.dz<=0 || b.weight<0) throw new Error("Invalid or unsupported benchmark placement");
    ids.add(b.id);
    const codes = p.allowedOrientations ?? (p.rotationPolicy === "fixed" ? ["LWH"] : p.rotationPolicy === "upright" ? ["LWH","WLH"] : ["LWH","LHW","WLH","WHL","HLW","HWL"]);
    const dims: Record<string,number> = {L:p.length,W:p.width,H:p.height};
    const validDimensions = codes.some(code => Math.abs(dims[code[0]]-b.dx)<=0.01 && Math.abs(dims[code[1]]-b.dy)<=0.01 && Math.abs(dims[code[2]]-b.dz)<=0.01);
    if (!validDimensions || Math.abs(b.weight-p.weight)>0.001 || b.dy>doorWidth+0.01 || b.dz>doorHeight+0.01 || (p.bottomOnly && b.z>0.5)) engineering++;
  }
  const supportLookup=makeSupportLookup(submission.placements.map(b=>({...b,topZ:b.z+b.dz})),0.5);
  for (const b of submission.placements) {
    if (b.z <= 0.5) continue;
    const p = products.get(b.productId)!;
    let support = 0;
    for (const lower of supportLookup(b.z,b.x,b.dx)) {
      if (lower.id === b.id) continue;
      const area = Math.max(0,Math.min(b.x+b.dx,lower.x+lower.dx)-Math.max(b.x,lower.x))*Math.max(0,Math.min(b.y+b.dy,lower.y+lower.dy)-Math.max(b.y,lower.y));
      if (area<=0) continue;
      support+=area;
      const lp=products.get(lower.productId)!;
      if (!lp.stackable || lp.maxTopLoadKg===0 || (lp.allowedAboveSkus && !lp.allowedAboveSkus.includes(p.sku))) engineering++;
    }
    if (support/(b.dx*b.dy)+1e-9 < Math.max(0.25,p.minimumSupportRatio??0)) engineering++;
  }
  const req: PackingRequest = {container:scenario.container,products:scenario.products,mode:"mixed",strategy:"maximum",clearance:scenario.clearanceMm};
  const loadedVol=submission.placements.reduce((s,p)=>s+p.dx*p.dy*p.dz,0);
  const weight=submission.placements.reduce((s,p)=>s+(products.get(p.productId)?.weight??p.weight),0);
  const count=submission.placements.length;
  const requested=scenario.products.reduce((s,p)=>s+p.quantity,0);
  const cVol=scenario.container.length*scenario.container.width*scenario.container.height;
  const summaries=scenario.products.map(p=>{const b=submission.placements.filter(x=>x.productId===p.id);return {productId:p.id,sku:p.sku,name:p.name,color:p.color,requested:p.quantity,loaded:b.length,unloaded:Math.max(0,p.quantity-b.length),loadedWeight:b.length*p.weight,loadedVolume:b.reduce((s,x)=>s+x.dx*x.dy*x.dz,0)};});
  // Oracle only reads grossWeight; avoid fabricating unrelated metrics.
  const oracle=verifyPackingOracle({container:scenario.container,placements:submission.placements,summaries,metrics:{grossWeight:weight}},req);
  engineering+=(oracle.weightOverLimit?1:0)+oracle.kitIntegrityErrors;
  const ms=Number(submission.elapsedMs.toFixed(2));
  return {software:submission.software,softwareVersion:submission.softwareVersion,scenarioId:scenario.scenarioId,
    overlapCount:oracle.collisions,outOfBoundsCount:oracle.oobCount,quantityConservationErrors:oracle.conservationErrors,unsupportedViolations:oracle.floatingCount,engineeringRuleViolations:engineering,
    volumeUtilizationPct:Number((loadedVol/cVol*100).toFixed(2)),fieldErrorCalibrationStatus:"待独立实装复核 / Field verification pending",
    stabilityVariancePct:null,latencyP50Ms:ms,latencyP95Ms:null,latencyP99Ms:null,theoreticalUpperBoundRatioPct:volumeUpperBoundRatio(scenario,loadedVol),largeScaleRobustnessPassed:null,
    timingBudgetPassed:submission.elapsedMs<=scenario.timeBudgetMs,repeatCount:1,loadedCount:count,requestedCount:requested,coverage:"aabb-and-basic-support",
    fieldExecutabilityStatus:submission.fieldExecutabilityScore===undefined?"待现场复核 / Field review pending":`现场评分 ${submission.fieldExecutabilityScore}/5`,hardConstraintsPassed:oracle.passed&&engineering===0};
}

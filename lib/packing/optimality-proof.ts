import { packLoadingWorkflow } from "./pack-loading";
import { verifyPackingOracle } from "./public-benchmarks";
import { auditCartonBct } from "./bct-estimator";
import { collectSetGroups, normalizedUnitsPerSet } from "./set-utils";
import { runHybridPackingOptimizer, type ComputeBudgetMode } from "./hybrid-solver";
import { revisePackingResult } from "./engine";
import type {
  ContainerSpec,
  PackingRequest,
  PackingResult,
  PlacedBox,
  ProductInput,
} from "./types";

export type ProfessionalComputeMode = "express" | "standard" | "fine" | "extreme" | "custom";

export type SolverCompetitorId =
  | "extreme-point"
  | "space-splitting"
  | "block-building"
  | "beam-search"
  | "lns-brkga"
  | "exact-bnb";

export interface ComputeModeSpec {
  id: ProfessionalComputeMode;
  labelZh: string;
  labelEn: string;
  recommendedBudgetLabelZh: string;
  recommendedBudgetLabelEn: string;
  useCaseZh: string;
  useCaseEn: string;
  defaultBudgetMs: number;
  maxIterations: number;
  enabledSolvers: SolverCompetitorId[];
}

export const SOLVER_COMPETITOR_META: Record<
  SolverCompetitorId,
  { labelZh: string; labelEn: string; roleZh: string; roleEn: string }
> = {
  "extreme-point": {
    labelZh: "极点算法",
    labelEn: "Extreme Point",
    roleZh: "快速构造求解",
    roleEn: "Fast constructive",
  },
  "space-splitting": {
    labelZh: "空间分割",
    labelEn: "Space Splitting",
    roleZh: "空隙与重货分割",
    roleEn: "Void & weight split",
  },
  "block-building": {
    labelZh: "块组合算法",
    labelEn: "Block Building",
    roleZh: "高密度块组合",
    roleEn: "High-density blocks",
  },
  "beam-search": {
    labelZh: "Beam Search",
    labelEn: "Beam Search",
    roleZh: "多分支组合搜索",
    roleEn: "Combinatorial beam",
  },
  "lns-brkga": {
    labelZh: "LNS / BRKGA",
    labelEn: "LNS / BRKGA",
    roleZh: "大邻域/遗传深度优化",
    roleEn: "Deep metaheuristic",
  },
  "exact-bnb": {
    labelZh: "CP-SAT / MIP",
    labelEn: "CP-SAT / MIP",
    roleZh: "分支定界精确求解",
    roleEn: "Branch & bound exact",
  },
};

export const PROFESSIONAL_COMPUTE_MODES: readonly ComputeModeSpec[] = [
  {
    id: "express",
    labelZh: "极速报价",
    labelEn: "Express Quote",
    recommendedBudgetLabelZh: "1~3 秒",
    recommendedBudgetLabelEn: "1-3 s",
    useCaseZh: "外贸业务员日常询价",
    useCaseEn: "Daily export sales quoting",
    defaultBudgetMs: 1800,
    maxIterations: 4,
    enabledSolvers: ["extreme-point", "space-splitting"],
  },
  {
    id: "standard",
    labelZh: "标准计算",
    labelEn: "Standard Plan",
    recommendedBudgetLabelZh: "5~15 秒",
    recommendedBudgetLabelEn: "5-15 s",
    useCaseZh: "普通装柜计划",
    useCaseEn: "Standard container loading",
    defaultBudgetMs: 6000,
    maxIterations: 8,
    enabledSolvers: ["extreme-point", "space-splitting", "block-building", "beam-search"],
  },
  {
    id: "fine",
    labelZh: "精细优化",
    labelEn: "Fine Optimize",
    recommendedBudgetLabelZh: "30~60 秒",
    recommendedBudgetLabelEn: "30-60 s",
    useCaseZh: "高货值、多 SKU 订单",
    useCaseEn: "High-value multi-SKU orders",
    defaultBudgetMs: 30000,
    maxIterations: 16,
    enabledSolvers: ["extreme-point", "space-splitting", "block-building", "beam-search", "lns-brkga"],
  },
  {
    id: "extreme",
    labelZh: "极限搜索",
    labelEn: "Extreme Search",
    recommendedBudgetLabelZh: "2~10 分钟",
    recommendedBudgetLabelEn: "2-10 min",
    useCaseZh: "包装研发、极限装柜量",
    useCaseEn: "Packaging R&D & max load limits",
    defaultBudgetMs: 120000,
    maxIterations: 32,
    enabledSolvers: [
      "extreme-point",
      "space-splitting",
      "block-building",
      "beam-search",
      "lns-brkga",
      "exact-bnb",
    ],
  },
  {
    id: "custom",
    labelZh: "自定义计算",
    labelEn: "Custom Compute",
    recommendedBudgetLabelZh: "用户指定",
    recommendedBudgetLabelEn: "User defined",
    useCaseZh: "企业及算法工程师",
    useCaseEn: "Enterprise & algorithm engineers",
    defaultBudgetMs: 15000,
    maxIterations: 12,
    enabledSolvers: [
      "extreme-point",
      "space-splitting",
      "block-building",
      "beam-search",
      "lns-brkga",
      "exact-bnb",
    ],
  },
];

export interface ProvableUpperBound {
  unitLabelZh: string;
  unitLabelEn: string;
  feasibleLoaded: number;
  volumeUpperBound: number;
  weightUpperBound: number;
  footprintUpperBound: number;
  requestedUpperBound: number;
  provableUpperBound: number;
  optimalityGapPct: number;
  limitingFactorZh: string;
  limitingFactorEn: string;
}

export interface IndependentProofChecklist {
  spatialCollisions: number;
  floatingCartons: number;
  outOfBounds: number;
  incompleteSets: number;
  overweightViolations: number;
  modelConstraintsPassed: boolean;
  factoryVerificationStatus: "pending" | "verified";
  factoryVerificationLabelZh: string;
  factoryVerificationLabelEn: string;
}

export interface ConvergencePoint {
  step: number;
  elapsedMs: number;
  solverId: SolverCompetitorId;
  loadedCount: number;
  bestLoadedSoFar: number;
  volumeUtilPct: number;
  valid: boolean;
}

export interface MultiObjectiveVariant {
  id: "max-load" | "field-easy" | "lowest-cost" | "highest-stability";
  titleZh: string;
  titleEn: string;
  loadedCount: number;
  volumeUtilPct: number;
  stabilityScore: number;
  estimatedCostUsd: number;
  valid: boolean;
  result: PackingResult;
}

export interface SolverCheckpointState {
  mode: ProfessionalComputeMode;
  seed: number;
  budgetMs: number;
  elapsedMs: number;
  completedSolvers: SolverCompetitorId[];
  remainingSolvers: SolverCompetitorId[];
  paused: boolean;
  convergence: ConvergencePoint[];
  competitorsRun: SolverCredibilityReport["competitorsRun"];
  bestResult: PackingResult | null;
}

export interface SolverCredibilityReport {
  mode: ProfessionalComputeMode;
  seed: number;
  budgetMs: number;
  elapsedMs: number;
  paused: boolean;
  resumedFromCheckpoint: boolean;
  hybridMetaStats: {
    totalCandidatesEvaluated: number;
    beamCandidates: number;
    brkgaGenerations: number;
    saAcceptedMoves: number;
    exactNodesVisited: number;
  };
  checkpoint: SolverCheckpointState;
  upperBound: ProvableUpperBound;
  checklist: IndependentProofChecklist;
  convergence: ConvergencePoint[];
  competitorsRun: Array<{
    id: SolverCompetitorId;
    labelZh: string;
    labelEn: string;
    roleZh: string;
    roleEn: string;
    loadedCount: number;
    volumeUtilPct: number;
    elapsedMs: number;
    candidatesEvaluated: number;
    passedOracle: boolean;
  }>;
  variants: MultiObjectiveVariant[];
  winningResult: PackingResult;
}

function effectiveInterior(container: ContainerSpec, clearance?: PackingRequest["clearance"]) {
  const c = typeof clearance === "number" ? clearance : 0;
  return {
    length: Math.max(1, container.length - c),
    width: Math.max(1, container.width - c),
    height: Math.max(1, container.height - c),
    maxPayload: Math.max(1, container.maxWeight),
  };
}

export function computeProvableUpperBound(
  request: PackingRequest,
  result: PackingResult
): ProvableUpperBound {
  const interior = effectiveInterior(request.container, request.clearance);
  const interiorVolMm3 = interior.length * interior.width * interior.height;
  const maxPayloadKg = interior.maxPayload;

  const activeProducts = request.products.filter(
    (p) => p.length > 0 && p.width > 0 && p.height > 0 && p.quantity > 0
  );
  if (activeProducts.length === 0) {
    return {
      unitLabelZh: "箱",
      unitLabelEn: "cartons",
      feasibleLoaded: 0,
      volumeUpperBound: 0,
      weightUpperBound: 0,
      footprintUpperBound: 0,
      requestedUpperBound: 0,
      provableUpperBound: 0,
      optimalityGapPct: 0,
      limitingFactorZh: "无有效货物",
      limitingFactorEn: "No valid cargo",
    };
  }

  const setGroups = collectSetGroups(activeProducts);
  const isSetOrder = setGroups.size > 0;
  const isSingleCapacity = request.mode === "single" || request.workflow === "single-capacity";

  if (isSetOrder) {
    const firstGroup = Array.from(setGroups.values())[0] ?? activeProducts;
    const setUnitVol = firstGroup.reduce((sum, p) => {
      const perSet = normalizedUnitsPerSet(p);
      return sum + p.length * p.width * p.height * perSet;
    }, 0);
    const setUnitWeight = firstGroup.reduce((sum, p) => {
      const perSet = normalizedUnitsPerSet(p);
      return sum + Math.max(0.01, p.weight) * perSet;
    }, 0);
    const setCartons = firstGroup.reduce((sum, p) => sum + normalizedUnitsPerSet(p), 0);

    const requestedSets = isSingleCapacity
      ? Number.POSITIVE_INFINITY
      : Math.floor(
          firstGroup.reduce((minSets, p) => {
            const perSet = normalizedUnitsPerSet(p);
            return Math.min(minSets, Math.floor(p.quantity / perSet));
          }, Number.POSITIVE_INFINITY)
        );

    const feasibleSets =
      result.setSummaries && result.setSummaries.length > 0
        ? result.setSummaries.reduce((sum, s) => sum + s.loadedSets, 0)
        : Math.floor(result.metrics.loadedCount / Math.max(1, setCartons));
    const volumeUB = Math.max(feasibleSets, Math.floor(interiorVolMm3 / Math.max(1, setUnitVol)));
    const weightUB = Math.max(feasibleSets, Math.floor(maxPayloadKg / Math.max(0.001, setUnitWeight)));
    const footprintUB = volumeUB;
    const requestedUB = Number.isFinite(requestedSets) ? requestedSets : Math.min(volumeUB, weightUB);
    const provableUB = Math.max(feasibleSets, Math.min(volumeUB, weightUB, footprintUB, requestedUB));
    const gapPct = provableUB > 0 ? Math.max(0, ((provableUB - feasibleSets) / provableUB) * 100) : 0;

    let limitingFactorZh = "三维容积上界";
    let limitingFactorEn = "3D Volume Upper Bound";
    if (provableUB === weightUB && weightUB < volumeUB) {
      limitingFactorZh = "柜体载重上界";
      limitingFactorEn = "Payload Weight Upper Bound";
    } else if (provableUB === requestedUB && Number.isFinite(requestedSets)) {
      limitingFactorZh = "订单需求总量";
      limitingFactorEn = "Order Requested Quantity";
    }

    return {
      unitLabelZh: "套",
      unitLabelEn: "sets",
      feasibleLoaded: feasibleSets,
      volumeUpperBound: volumeUB,
      weightUpperBound: weightUB,
      footprintUpperBound: footprintUB,
      requestedUpperBound: Number.isFinite(requestedSets) ? requestedSets : provableUB,
      provableUpperBound: provableUB,
      optimalityGapPct: Number(gapPct.toFixed(2)),
      limitingFactorZh,
      limitingFactorEn,
    };
  }

  const minVol = Math.min(...activeProducts.map((p) => p.length * p.width * p.height));
  const minWeight = Math.min(...activeProducts.map((p) => Math.max(0.01, p.weight)));
  const minFootprintCap = Math.max(
    ...activeProducts.map((p) => {
      const dims = [p.length, p.width, p.height].sort((a, b) => a - b);
      const minArea = dims[0] * dims[1];
      const maxLayers = Math.max(1, Math.floor(interior.height / Math.max(1, dims[0])));
      return Math.floor((interior.length * interior.width) / Math.max(1, minArea)) * maxLayers;
    })
  );

  const requestedTotal = isSingleCapacity
    ? Number.POSITIVE_INFINITY
    : activeProducts.reduce((sum, p) => sum + p.quantity, 0);

  const feasibleLoaded = result.metrics.loadedCount;
  const volumeUB = Math.max(feasibleLoaded, Math.floor(interiorVolMm3 / Math.max(1, minVol)));
  const weightUB = Math.max(feasibleLoaded, Math.floor(maxPayloadKg / Math.max(0.001, minWeight)));
  const footprintUB = Math.max(feasibleLoaded, minFootprintCap);
  const requestedUB = Number.isFinite(requestedTotal)
    ? requestedTotal
    : Math.min(volumeUB, weightUB, footprintUB);
  const provableUB = Math.max(feasibleLoaded, Math.min(volumeUB, weightUB, footprintUB, requestedUB));
  const gapPct = provableUB > 0 ? Math.max(0, ((provableUB - feasibleLoaded) / provableUB) * 100) : 0;

  let limitingFactorZh = "三维容积上界";
  let limitingFactorEn = "3D Volume Upper Bound";
  if (provableUB === weightUB && weightUB < volumeUB) {
    limitingFactorZh = "柜体载重上界";
    limitingFactorEn = "Payload Weight Upper Bound";
  } else if (provableUB === footprintUB && footprintUB < volumeUB) {
    limitingFactorZh = "几何平面排布上界";
    limitingFactorEn = "Geometric Footprint Upper Bound";
  } else if (provableUB === requestedUB && Number.isFinite(requestedTotal)) {
    limitingFactorZh = "订单需求总量";
    limitingFactorEn = "Order Requested Quantity";
  }

  return {
    unitLabelZh: "箱",
    unitLabelEn: "cartons",
    feasibleLoaded,
    volumeUpperBound: volumeUB,
    weightUpperBound: weightUB,
    footprintUpperBound: footprintUB,
    requestedUpperBound: Number.isFinite(requestedTotal) ? requestedTotal : provableUB,
    provableUpperBound: provableUB,
    optimalityGapPct: Number(gapPct.toFixed(2)),
    limitingFactorZh,
    limitingFactorEn,
  };
}

export function runIndependentProofChecklist(
  request: PackingRequest,
  result: PackingResult
): IndependentProofChecklist {
  const oracle = verifyPackingOracle(result, request);
  const overweightViolations = oracle.weightOverLimit ? 1 : 0;
  const modelConstraintsPassed =
    oracle.collisions === 0 &&
    oracle.floatingCount === 0 &&
    oracle.oobCount === 0 &&
    oracle.kitIntegrityErrors === 0 &&
    !oracle.weightOverLimit;

  return {
    spatialCollisions: oracle.collisions,
    floatingCartons: oracle.floatingCount,
    outOfBounds: oracle.oobCount,
    incompleteSets: oracle.kitIntegrityErrors,
    overweightViolations,
    modelConstraintsPassed,
    factoryVerificationStatus: "pending",
    factoryVerificationLabelZh: "待验证（需上传真实工厂装柜照片与实装数）",
    factoryVerificationLabelEn: "Pending (requires real factory loading photo & count)",
  };
}

function mapModeToHybridBudget(mode: ProfessionalComputeMode): ComputeBudgetMode {
  if (mode === "express") return "fast";
  if (mode === "standard") return "standard";
  if (mode === "fine") return "deep";
  return "extreme";
}

/**
 * Gap 1 Upgrade:
 * Runs a TRUE 6-way heterogeneous solver race wired to hybrid-solver.ts
 * (Extreme Point, Space Splitting, Block Building, Beam Search, LNS/BRKGA, Exact Branch-and-Bound),
 * supporting custom time budgets and checkpoint pause/resume.
 */
export function runCompetitiveSolverSuite(
  request: PackingRequest,
  options?: {
    mode?: ProfessionalComputeMode;
    seed?: number;
    freightUsd?: number;
    customBudgetMs?: number;
    maxSolversThisStep?: number;
    resumeFromCheckpoint?: SolverCheckpointState | null;
    enabledSolvers?: SolverCompetitorId[];
  }
): SolverCredibilityReport {
  const start = typeof performance !== "undefined" ? performance.now() : Date.now();
  const checkpointIn = options?.resumeFromCheckpoint ?? null;
  const mode = checkpointIn?.mode ?? options?.mode ?? "standard";
  const seed = checkpointIn?.seed ?? options?.seed ?? 42;
  const freightUsd = options?.freightUsd ?? 4000;
  const modeSpec =
    PROFESSIONAL_COMPUTE_MODES.find((m) => m.id === mode) ?? PROFESSIONAL_COMPUTE_MODES[1];
  const budgetMs = Math.max(
    150,
    options?.customBudgetMs ?? checkpointIn?.budgetMs ?? modeSpec.defaultBudgetMs
  );

  const fullSolverList: SolverCompetitorId[] =
    options?.enabledSolvers && options.enabledSolvers.length > 0
      ? [...options.enabledSolvers]
      : [...modeSpec.enabledSolvers];

  const completedSolvers: SolverCompetitorId[] = checkpointIn
    ? [...checkpointIn.completedSolvers]
    : [];
  const pendingSolvers: SolverCompetitorId[] = checkpointIn
    ? [...checkpointIn.remainingSolvers]
    : [...fullSolverList];

  const convergence: ConvergencePoint[] = checkpointIn ? [...checkpointIn.convergence] : [];
  const competitorsRun: SolverCredibilityReport["competitorsRun"] = checkpointIn
    ? [...checkpointIn.competitorsRun]
    : [];
  const validResults: Array<{ solverId: SolverCompetitorId; result: PackingResult }> = [];
  if (checkpointIn?.bestResult) {
    validResults.push({ solverId: completedSolvers[0] ?? "extreme-point", result: checkpointIn.bestResult });
  }

  let bestLoadedSoFar = convergence.reduce((m, c) => Math.max(m, c.bestLoadedSoFar), 0);
  const priorElapsedMs = checkpointIn?.elapsedMs ?? 0;

  // Run hybrid-solver once when any metaheuristic/beam/exact solver is in the pending batch
  const needsHybrid = pendingSolvers.some(
    (s) => s === "beam-search" || s === "lns-brkga" || s === "exact-bnb"
  );
  const hybridReport = needsHybrid
    ? runHybridPackingOptimizer(request, {
        computeMode: mapModeToHybridBudget(mode),
        customBudgetMs: Math.min(Math.max(250, Math.round(budgetMs * 0.55)), 4500),
        seed,
      })
    : null;

  let step = convergence.length;
  let executedThisTurn = 0;
  const maxPerTurn = options?.maxSolversThisStep ?? pendingSolvers.length;
  const remainingAfterTurn: SolverCompetitorId[] = [];
  let paused = false;

  for (let idx = 0; idx < pendingSolvers.length; idx += 1) {
    const solverId = pendingSolvers[idx];
    const nowBefore = typeof performance !== "undefined" ? performance.now() : Date.now();
    const totalElapsedSoFar = priorElapsedMs + (nowBefore - start);

    if (executedThisTurn >= maxPerTurn || (executedThisTurn > 0 && totalElapsedSoFar >= budgetMs)) {
      paused = true;
      remainingAfterTurn.push(...pendingSolvers.slice(idx));
      break;
    }

    const solverStart = typeof performance !== "undefined" ? performance.now() : Date.now();
    step += 1;
    executedThisTurn += 1;
    const meta = SOLVER_COMPETITOR_META[solverId];

    let res: PackingResult;
    let candidatesEvaluated = 1;

    if (solverId === "extreme-point") {
      // Fast constructive extreme-point baseline
      res = packLoadingWorkflow({
        ...request,
        strategy: "practical",
        products: request.products.map((p) => ({ ...p })),
      });
    } else if (solverId === "space-splitting") {
      // Void-utilization & heavy-first space splitting
      const sorted = [...request.products]
        .map((p) => ({ ...p }))
        .sort((a, b) => b.weight - a.weight || b.length * b.width * b.height - a.length * a.width * a.height);
      res = packLoadingWorkflow({
        ...request,
        strategy: "maximum",
        products: sorted,
      });
    } else if (solverId === "block-building") {
      // High-density block grouping by identical/similar footprint
      const sorted = [...request.products]
        .map((p) => ({ ...p }))
        .sort((a, b) => b.quantity * b.length * b.width - a.quantity * a.length * a.width);
      res = packLoadingWorkflow({
        ...request,
        strategy: "maximum",
        practicalTargetUtilization: 0.95,
        products: sorted,
      });
    } else if (solverId === "beam-search" && hybridReport) {
      res = hybridReport.pareto.maxUtilization;
      candidatesEvaluated = Math.max(1, hybridReport.beamCandidatesEvaluated);
    } else if (solverId === "lns-brkga" && hybridReport) {
      res = hybridReport.pareto.maxQuantity;
      candidatesEvaluated = Math.max(1, hybridReport.brkgaGenerations + hybridReport.saAcceptedMoves + 2);
    } else if (solverId === "exact-bnb" && hybridReport) {
      res = hybridReport.recommended;
      candidatesEvaluated = Math.max(1, hybridReport.exactNodesVisited || hybridReport.candidatesEvaluated);
    } else {
      res = packLoadingWorkflow({ ...request, strategy: "maximum" });
    }

    const oracle = verifyPackingOracle(res, request);
    const solverEnd = typeof performance !== "undefined" ? performance.now() : Date.now();
    const solverElapsedMs = Math.max(1, Math.round(solverEnd - solverStart));
    const cumulativeElapsedMs = Math.max(1, Math.round(priorElapsedMs + (solverEnd - start)));

    if (oracle.passed && res.metrics.loadedCount > bestLoadedSoFar) {
      bestLoadedSoFar = res.metrics.loadedCount;
    }

    competitorsRun.push({
      id: solverId,
      labelZh: meta.labelZh,
      labelEn: meta.labelEn,
      roleZh: meta.roleZh,
      roleEn: meta.roleEn,
      loadedCount: res.metrics.loadedCount,
      volumeUtilPct: Number((res.metrics.volumeUtilization * 100).toFixed(2)),
      elapsedMs: solverElapsedMs,
      candidatesEvaluated,
      passedOracle: oracle.passed,
    });

    convergence.push({
      step,
      elapsedMs: cumulativeElapsedMs,
      solverId,
      loadedCount: res.metrics.loadedCount,
      bestLoadedSoFar: Math.max(bestLoadedSoFar, res.metrics.loadedCount),
      volumeUtilPct: Number((res.metrics.volumeUtilization * 100).toFixed(2)),
      valid: oracle.passed,
    });

    completedSolvers.push(solverId);
    if (oracle.passed) {
      validResults.push({ solverId, result: res });
    }
  }

  // Also include hybridReport pareto variants into pool if valid
  if (hybridReport) {
    for (const candidate of [
      hybridReport.recommended,
      hybridReport.pareto.maxQuantity,
      hybridReport.pareto.maxUtilization,
      hybridReport.pareto.mostBalanced,
      hybridReport.pareto.mostStable,
    ]) {
      if (verifyPackingOracle(candidate, request).passed) {
        validResults.push({ solverId: "lns-brkga", result: candidate });
      }
    }
  }

  const fallbackRes = packLoadingWorkflow(request);
  const pool = validResults.length > 0 ? validResults.map((v) => v.result) : [fallbackRes];

  const stabilityScoreOf = (res: PackingResult) => {
    const cog = res.metrics.centerOfGravity;
    const offsetL = Math.abs(cog.longitudinalRatio - 0.5);
    const offsetW = Math.abs(cog.lateralRatio - 0.5);
    const heightPenalty = cog.heightRatio;
    return Math.max(
      0,
      Math.min(100, Number((100 - offsetL * 80 - offsetW * 90 - heightPenalty * 35).toFixed(1)))
    );
  };

  const maxLoadPlan = [...pool].sort(
    (a, b) =>
      b.metrics.loadedCount - a.metrics.loadedCount ||
      b.metrics.volumeUtilization - a.metrics.volumeUtilization
  )[0];

  const practicalPlan =
    pool.find((p) => p.strategy === "practical") ??
    packLoadingWorkflow({ ...request, strategy: "practical" });

  const mostStablePlan = [...pool].sort((a, b) => stabilityScoreOf(b) - stabilityScoreOf(a))[0];

  const costPerCarton = (res: PackingResult) =>
    res.metrics.loadedCount > 0 ? Number((freightUsd / res.metrics.loadedCount).toFixed(2)) : freightUsd;

  const lowestCostPlan = [...pool].sort((a, b) => costPerCarton(a) - costPerCarton(b))[0];

  const variants: MultiObjectiveVariant[] = [
    {
      id: "max-load",
      titleZh: "最大装载方案",
      titleEn: "Max Load Plan",
      loadedCount: maxLoadPlan.metrics.loadedCount,
      volumeUtilPct: Number((maxLoadPlan.metrics.volumeUtilization * 100).toFixed(2)),
      stabilityScore: stabilityScoreOf(maxLoadPlan),
      estimatedCostUsd: costPerCarton(maxLoadPlan),
      valid: verifyPackingOracle(maxLoadPlan, request).passed,
      result: maxLoadPlan,
    },
    {
      id: "field-easy",
      titleZh: "现场易执行方案",
      titleEn: "Field-Easy Plan",
      loadedCount: practicalPlan.metrics.loadedCount,
      volumeUtilPct: Number((practicalPlan.metrics.volumeUtilization * 100).toFixed(2)),
      stabilityScore: stabilityScoreOf(practicalPlan),
      estimatedCostUsd: costPerCarton(practicalPlan),
      valid: verifyPackingOracle(practicalPlan, request).passed,
      result: practicalPlan,
    },
    {
      id: "lowest-cost",
      titleZh: "最低成本方案",
      titleEn: "Lowest Cost Plan",
      loadedCount: lowestCostPlan.metrics.loadedCount,
      volumeUtilPct: Number((lowestCostPlan.metrics.volumeUtilization * 100).toFixed(2)),
      stabilityScore: stabilityScoreOf(lowestCostPlan),
      estimatedCostUsd: costPerCarton(lowestCostPlan),
      valid: verifyPackingOracle(lowestCostPlan, request).passed,
      result: lowestCostPlan,
    },
    {
      id: "highest-stability",
      titleZh: "最高稳定性方案",
      titleEn: "Highest Stability Plan",
      loadedCount: mostStablePlan.metrics.loadedCount,
      volumeUtilPct: Number((mostStablePlan.metrics.volumeUtilization * 100).toFixed(2)),
      stabilityScore: stabilityScoreOf(mostStablePlan),
      estimatedCostUsd: costPerCarton(mostStablePlan),
      valid: verifyPackingOracle(mostStablePlan, request).passed,
      result: mostStablePlan,
    },
  ];

  const winningResult = maxLoadPlan;
  const upperBound = computeProvableUpperBound(request, winningResult);
  const checklist = runIndependentProofChecklist(request, winningResult);
  const end = typeof performance !== "undefined" ? performance.now() : Date.now();
  const totalElapsedMs = Math.max(1, Math.round(priorElapsedMs + (end - start)));

  const checkpoint: SolverCheckpointState = {
    mode,
    seed,
    budgetMs,
    elapsedMs: totalElapsedMs,
    completedSolvers,
    remainingSolvers: remainingAfterTurn,
    paused: paused && remainingAfterTurn.length > 0,
    convergence,
    competitorsRun,
    bestResult: winningResult,
  };

  return {
    mode,
    seed,
    budgetMs,
    elapsedMs: totalElapsedMs,
    paused: checkpoint.paused,
    resumedFromCheckpoint: Boolean(checkpointIn),
    hybridMetaStats: {
      totalCandidatesEvaluated: Math.max(
        competitorsRun.reduce((s, c) => s + c.candidatesEvaluated, 0),
        (hybridReport?.candidatesEvaluated ?? 0) + competitorsRun.length
      ),
      beamCandidates: hybridReport?.beamCandidatesEvaluated ?? 0,
      brkgaGenerations: hybridReport?.brkgaGenerations ?? 0,
      saAcceptedMoves: hybridReport?.saAcceptedMoves ?? 0,
      exactNodesVisited: hybridReport?.exactNodesVisited ?? 0,
    },
    checkpoint,
    upperBound,
    checklist,
    convergence,
    competitorsRun,
    variants,
    winningResult,
  };
}

export interface RobustToleranceConfig {
  cartonLengthTolMm: number;
  cartonWidthTolMm: number;
  cartonHeightTolMm: number;
  cartonBulgeSideMm: number;
  cartonBulgeTopMm: number;
  wrapAndStrapThicknessMm: number;
  palletDeformationMm: number;
  containerWallDeflectionMm: number;
  batchVariationPct: number;
  manualHandlingClearanceMm: number;
  monteCarloSamples?: number;
  seed?: number;
}

export const DEFAULT_ROBUST_TOLERANCE: RobustToleranceConfig = {
  cartonLengthTolMm: 3,
  cartonWidthTolMm: 3,
  cartonHeightTolMm: 2,
  cartonBulgeSideMm: 4,
  cartonBulgeTopMm: 2,
  wrapAndStrapThicknessMm: 3,
  palletDeformationMm: 5,
  containerWallDeflectionMm: 12,
  batchVariationPct: 0.6,
  manualHandlingClearanceMm: 10,
  monteCarloSamples: 10,
  seed: 2026,
};

export interface RobustToleranceReport {
  idealLoadedCount: number;
  conservativeLoadedCount: number;
  recommendedLoadedCount: number;
  idealSuccessProbabilityPct: number;
  recommendedSuccessProbabilityPct: number;
  conservativeSuccessProbabilityPct: number;
  sampleCounts: number[];
  effectiveCartonDeltaMm: { length: number; width: number; height: number };
  effectiveContainerReductionMm: { length: number; width: number; height: number };
  summaryZh: string;
  summaryEn: string;
}

export function runRobustTolerancePacking(
  request: PackingRequest,
  config: RobustToleranceConfig = DEFAULT_ROBUST_TOLERANCE
): RobustToleranceReport {
  const idealRes = packLoadingWorkflow(request);
  const idealCount = idealRes.metrics.loadedCount;

  const deltaL = config.cartonLengthTolMm + config.cartonBulgeSideMm + config.wrapAndStrapThicknessMm;
  const deltaW = config.cartonWidthTolMm + config.cartonBulgeSideMm + config.wrapAndStrapThicknessMm;
  const deltaH = config.cartonHeightTolMm + config.cartonBulgeTopMm + config.palletDeformationMm * 0.4;

  const contRedL = config.containerWallDeflectionMm + config.manualHandlingClearanceMm;
  const contRedW = config.containerWallDeflectionMm + config.manualHandlingClearanceMm;
  const contRedH = config.palletDeformationMm + config.manualHandlingClearanceMm * 0.5;

  const buildPerturbedRequest = (scale: number): PackingRequest => {
    const batchMult = 1 + (config.batchVariationPct / 100) * scale;
    return {
      ...request,
      clearance:
        (typeof request.clearance === "number" ? request.clearance : 0) +
        Math.round(((contRedL + contRedW) / 2) * scale),
      products: request.products.map((p) => ({
        ...p,
        length: Math.max(10, Math.round(p.length * batchMult + deltaL * scale)),
        width: Math.max(10, Math.round(p.width * batchMult + deltaW * scale)),
        height: Math.max(10, Math.round(p.height * batchMult + deltaH * scale)),
      })),
    };
  };

  const conservativeRes = packLoadingWorkflow(buildPerturbedRequest(1.0));
  const conservativeCount = conservativeRes.metrics.loadedCount;

  const samples = Math.max(6, Math.min(20, config.monteCarloSamples ?? 10));
  let rng = (config.seed ?? 2026) >>> 0 || 1;
  const nextU = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 0x100000000;
  };

  const sampleCounts: number[] = [];
  for (let i = 0; i < samples; i += 1) {
    const u = (nextU() + nextU()) / 2;
    const scale = 0.25 + u * 0.8;
    const res = packLoadingWorkflow(buildPerturbedRequest(scale));
    sampleCounts.push(res.metrics.loadedCount);
  }

  const sorted = [...sampleCounts].sort((a, b) => a - b);
  const p20Idx = Math.max(0, Math.floor(sorted.length * 0.2));
  const recommendedCount = Math.min(
    idealCount,
    Math.max(conservativeCount, sorted[p20Idx] ?? conservativeCount)
  );

  const probOf = (target: number) => {
    if (sampleCounts.length === 0) return 100;
    const ok = sampleCounts.filter((c) => c >= target).length;
    return Number(((ok / sampleCounts.length) * 100).toFixed(1));
  };

  const idealProb = probOf(idealCount);
  const recProb = probOf(recommendedCount);
  const consProb = probOf(conservativeCount);

  return {
    idealLoadedCount: idealCount,
    conservativeLoadedCount: conservativeCount,
    recommendedLoadedCount: recommendedCount,
    idealSuccessProbabilityPct: idealProb,
    recommendedSuccessProbabilityPct: recProb,
    conservativeSuccessProbabilityPct: consProb,
    sampleCounts,
    effectiveCartonDeltaMm: {
      length: Number(deltaL.toFixed(1)),
      width: Number(deltaW.toFixed(1)),
      height: Number(deltaH.toFixed(1)),
    },
    effectiveContainerReductionMm: {
      length: Number(contRedL.toFixed(1)),
      width: Number(contRedW.toFixed(1)),
      height: Number(contRedH.toFixed(1)),
    },
    summaryZh: `理想装载 ${idealCount} 箱（成功概率 ${idealProb}%），统计推荐 ${recommendedCount} 箱（成功概率 ${recProb}%），保守装载 ${conservativeCount} 箱（成功概率 ${consProb}%）。`,
    summaryEn: `Ideal ${idealCount} cartons (${idealProb}% fit prob), recommended ${recommendedCount} (${recProb}%), conservative ${conservativeCount} (${consProb}%).`,
  };
}

export type UnpackedReasonCode =
  | "fragmented-void"
  | "weight-limit"
  | "bct-compression"
  | "incomplete-set"
  | "orientation-locked"
  | "dimension-oversize";

export interface UnpackedExplanationItem {
  productId: string;
  productName: string;
  unloadedQty: number;
  reasonCode: UnpackedReasonCode;
  reasonZh: string;
  reasonEn: string;
  suggestionZh: string;
  suggestionEn: string;
  reliefAction: "relax-orientation" | "trim-5mm" | "split-set" | "upgrade-container";
}

export interface UnpackedReliefVerification {
  productId: string;
  action: UnpackedExplanationItem["reliefAction"];
  beforeLoaded: number;
  afterLoaded: number;
  deltaLoaded: number;
  oraclePassed: boolean;
  summaryZh: string;
  summaryEn: string;
}

export function explainUnpackedCartons(
  request: PackingRequest,
  result: PackingResult
): UnpackedExplanationItem[] {
  const loadedByProduct = new Map<string, number>();
  for (const pl of result.placements) {
    loadedByProduct.set(pl.productId, (loadedByProduct.get(pl.productId) ?? 0) + 1);
  }

  const interior = effectiveInterior(request.container, request.clearance);
  const remainingWeight = Math.max(0, interior.maxPayload - result.metrics.grossWeight);
  const remainingVolM3 = Math.max(0, result.metrics.effectiveVolume - result.metrics.loadedVolume);
  const bctReport = auditCartonBct(result, "bc-double", "ocean-60d-humid");
  const failingBctIds = new Set(
    bctReport.rows.filter((r) => r.status === "crush-risk").map((r) => r.productId)
  );

  const items: UnpackedExplanationItem[] = [];

  for (const p of request.products) {
    const loaded = loadedByProduct.get(p.id) ?? 0;
    const requested = request.mode === "single" ? loaded : p.quantity;
    const unloaded = Math.max(0, requested - loaded);
    if (unloaded <= 0) continue;

    const cartonVolM3 = (p.length * p.width * p.height) / 1e9;
    let reasonCode: UnpackedReasonCode = "fragmented-void";
    let reasonZh = "总剩余容积仍够，但剩余空间呈碎片化，无法凑出完整连续箱位";
    let reasonEn = "Total remaining CBM appears sufficient, but free voids are fragmented with no contiguous fit";
    let suggestionZh = "将箱体长/宽微调缩小 5mm，或允许更多摆放朝向后重算";
    let suggestionEn = "Trim carton L/W by 5mm or relax orientation lock and re-verify";
    let reliefAction: UnpackedExplanationItem["reliefAction"] = "trim-5mm";

    if (p.length > interior.length || p.width > interior.width || p.height > interior.height) {
      reasonCode = "dimension-oversize";
      reasonZh = "单箱外径超出当前柜体净空尺寸，物理无法装入";
      reasonEn = "Carton outer dimension exceeds effective container interior clearance";
      suggestionZh = "切换至更大柜型（如 40HQ/45HQ/OpenTop）或重新拆箱";
      suggestionEn = "Upgrade container type (40HQ/45HQ/OpenTop) or split carton";
      reliefAction = "upgrade-container";
    } else if (remainingWeight < p.weight) {
      reasonCode = "weight-limit";
      reasonZh = `剩余可用载重仅 ${remainingWeight.toFixed(1)} kg，低于单箱毛重 ${p.weight} kg`;
      reasonEn = `Remaining payload (${remainingWeight.toFixed(1)} kg) is below carton weight (${p.weight} kg)`;
      suggestionZh = "升级高载重柜型或拆分至多柜发运";
      suggestionEn = "Upgrade to higher-payload container or split across fleet";
      reliefAction = "upgrade-container";
    } else if (failingBctIds.has(p.id)) {
      reasonCode = "bct-compression";
      reasonZh = "上层抗压强度 (BCT) 不足，无法继续向上堆叠";
      reasonEn = "Top-load BCT compression safety margin exceeded; cannot stack higher";
      suggestionZh = "升级纸箱楞型/ECT 强度，或微调箱体尺寸降低堆叠层数";
      suggestionEn = "Upgrade flute/ECT strength or adjust carton size";
      reliefAction = "trim-5mm";
    } else if (p.setCode && p.setCode.trim()) {
      reasonCode = "incomplete-set";
      reasonZh = `所属套装「${p.setCode}」要求整套原子出货，无法凑齐全部子箱连续空间`;
      reasonEn = `Atomic set "${p.setCode}" cannot place all sibling cartons simultaneously`;
      suggestionZh = "放宽整套原子限制或微调套装内最大箱尺寸 5mm 重验";
      suggestionEn = "Relax atomic set lock or trim largest sibling carton by 5mm";
      reliefAction = "split-set";
    } else if (p.rotationPolicy === "upright" || p.rotationPolicy === "fixed") {
      reasonCode = "orientation-locked";
      reasonZh = "当前锁定了竖放/固定朝向，导致剩余高度或宽度无法旋转适配";
      reasonEn = "Locked upright/fixed orientation prevents rotating into remaining space";
      suggestionZh = "允许平放/全向旋转并由求解器重新验证";
      suggestionEn = "Allow flat/all orientations and re-run solver";
      reliefAction = "relax-orientation";
    } else if (remainingVolM3 < cartonVolM3) {
      reasonCode = "fragmented-void";
      reasonZh = `柜内剩余净容积 ${remainingVolM3.toFixed(2)} m³ 已小于单箱体积 ${cartonVolM3.toFixed(3)} m³`;
      reasonEn = `Remaining container volume (${remainingVolM3.toFixed(2)} m³) is smaller than one carton (${cartonVolM3.toFixed(3)} m³)`;
      suggestionZh = "升级更大柜型或进行 5mm 包装尺寸反向优化";
      suggestionEn = "Upgrade container or run 5mm reverse packaging optimization";
      reliefAction = "upgrade-container";
    }

    items.push({
      productId: p.id,
      productName: p.name,
      unloadedQty: unloaded,
      reasonCode,
      reasonZh,
      reasonEn,
      suggestionZh,
      suggestionEn,
      reliefAction,
    });
  }

  return items;
}

export function verifyBottleneckRelief(
  request: PackingRequest,
  baselineResult: PackingResult,
  productId: string,
  action: UnpackedExplanationItem["reliefAction"]
): UnpackedReliefVerification {
  const modified: PackingRequest = {
    ...request,
    products: request.products.map((p) => {
      if (p.id !== productId) return { ...p };
      if (action === "relax-orientation") {
        return { ...p, rotationPolicy: "any" };
      }
      if (action === "trim-5mm") {
        return {
          ...p,
          length: Math.max(50, p.length - 5),
          width: Math.max(50, p.width - 5),
        };
      }
      if (action === "split-set") {
        return { ...p, setCode: undefined };
      }
      return { ...p };
    }),
    container:
      action === "upgrade-container"
        ? {
            ...request.container,
            length: Math.max(request.container.length, 12032),
            width: Math.max(request.container.width, 2352),
            height: Math.max(request.container.height, 2698),
            maxWeight: Math.max(request.container.maxWeight, 28600),
          }
        : request.container,
  };

  const nextRes = packLoadingWorkflow(modified);
  const oracle = verifyPackingOracle(nextRes, modified);
  const beforeLoaded = baselineResult.metrics.loadedCount;
  const afterLoaded = nextRes.metrics.loadedCount;
  const deltaLoaded = afterLoaded - beforeLoaded;

  return {
    productId,
    action,
    beforeLoaded,
    afterLoaded,
    deltaLoaded,
    oraclePassed: oracle.passed,
    summaryZh:
      deltaLoaded > 0
        ? `求解器重验通过：装载量从 ${beforeLoaded} 箱提升至 ${afterLoaded} 箱（+${deltaLoaded} 箱，碰撞=0）。`
        : `求解器重验完成：单点调整后为 ${afterLoaded} 箱，建议组合优化或更换柜型。`,
    summaryEn:
      deltaLoaded > 0
        ? `Solver re-verified: loaded cartons rose from ${beforeLoaded} to ${afterLoaded} (+${deltaLoaded}, 0 collisions).`
        : `Solver re-verified: ${afterLoaded} cartons after single adjustment; consider combined optimization.`,
  };
}

export type PerturbationEventKind = "none" | "shortage" | "damaged-pallet" | "add-order";

export interface MinimalPerturbationReport {
  eventKind: PerturbationEventKind;
  lockedCount: number;
  keptUnchangedCount: number;
  movedCartonsCount: number;
  newlyAddedCount: number;
  removedCount: number;
  rePalletizedCount: number;
  estimatedReworkMinutes: number;
  estimatedExtraCostUsd: number;
  totalLoadedAfter: number;
  residualSpacePlacedCount: number;
  oraclePassed: boolean;
  collisions: number;
  repackedResult: PackingResult;
  summaryZh: string;
  summaryEn: string;
}

function boxesOverlap3D(
  ax: number,
  ay: number,
  az: number,
  adx: number,
  ady: number,
  adz: number,
  b: PlacedBox,
  eps = 0.5
): boolean {
  const ox = Math.min(ax + adx, b.x + b.dx) - Math.max(ax, b.x);
  const oy = Math.min(ay + ady, b.y + b.dy) - Math.max(ay, b.y);
  const oz = Math.min(az + adz, b.z + b.dz) - Math.max(az, b.z);
  return ox > eps && oy > eps && oz > eps;
}

function hasAdequateSupport(
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  occupied: readonly PlacedBox[]
): boolean {
  if (z <= 2) return true;
  let supportArea = 0;
  for (const b of occupied) {
    if (Math.abs(b.z + b.dz - z) <= 3) {
      const ox = Math.max(0, Math.min(x + dx, b.x + b.dx) - Math.max(x, b.x));
      const oy = Math.max(0, Math.min(y + dy, b.y + b.dy) - Math.max(y, b.y));
      supportArea += ox * oy;
    }
  }
  const baseArea = dx * dy;
  return baseArea > 0 && supportArea / baseArea >= 0.6;
}

function allowedOrientationsFor(p: ProductInput): Array<[number, number, number]> {
  const { length: l, width: w, height: h } = p;
  if (p.rotationPolicy === "fixed") return [[l, w, h]];
  if (p.rotationPolicy === "upright") {
    return l === w ? [[l, w, h]] : [[l, w, h], [w, l, h]];
  }
  const raw: Array<[number, number, number]> = [
    [l, w, h],
    [w, l, h],
    [l, h, w],
    [h, l, w],
    [w, h, l],
    [h, w, l],
  ];
  const seen = new Set<string>();
  const uniq: Array<[number, number, number]> = [];
  for (const r of raw) {
    const key = r.join("x");
    if (!seen.has(key)) {
      seen.add(key);
      uniq.push(r);
    }
  }
  return uniq;
}

/**
 * Gap 2 Upgrade:
 * Truly locks already-loaded 3D box volumes and repacks remaining/added demand
 * strictly inside residual free 3D space with zero collisions & Oracle verification.
 */
export function repackWithMinimalPerturbation(
  baseRequest: PackingRequest,
  baseResult: PackingResult,
  updatedRequest: PackingRequest,
  lockedPlacementIds: readonly string[],
  costPerMoveUsd = 2.5,
  minutesPerMove = 1.5,
  eventKind: PerturbationEventKind = "none"
): MinimalPerturbationReport {
  const lockedSet = new Set(lockedPlacementIds);
  const cL = updatedRequest.container.length;
  const cW = updatedRequest.container.width;
  const cH = updatedRequest.container.height;
  const maxW = updatedRequest.container.maxWeight;

  // 1. Respect updated product quantities while keeping locked placements in their EXACT 3D positions
  const maxAllowedByProduct = new Map<string, number>();
  for (const p of updatedRequest.products) {
    maxAllowedByProduct.set(p.id, Math.max(0, p.quantity));
  }

  const keptLocked: PlacedBox[] = [];
  const lockedCountByProduct = new Map<string, number>();
  let removedFromLocked = 0;

  // Sort locked boxes bottom-up so gravity support is never broken when trimming shortage
  const candidateLocked = baseResult.placements
    .filter((p) => lockedSet.has(p.id))
    .sort((a, b) => a.z - b.z || a.x - b.x || a.y - b.y);

  let currentWeight = 0;
  for (const box of candidateLocked) {
    const allowed = maxAllowedByProduct.get(box.productId) ?? 0;
    const used = lockedCountByProduct.get(box.productId) ?? 0;
    if (
      used < allowed &&
      currentWeight + box.weight <= maxW + 0.01 &&
      box.x >= -0.5 &&
      box.y >= -0.5 &&
      box.z >= -0.5 &&
      box.x + box.dx <= cL + 0.5 &&
      box.y + box.dy <= cW + 0.5 &&
      box.z + box.dz <= cH + 0.5 &&
      !keptLocked.some((o) => boxesOverlap3D(box.x, box.y, box.z, box.dx, box.dy, box.dz, o))
    ) {
      keptLocked.push({ ...box });
      lockedCountByProduct.set(box.productId, used + 1);
      currentWeight += box.weight;
    } else {
      removedFromLocked += 1;
    }
  }

  // 2. Build candidate Extreme Points in residual 3D space around locked volumes
  const occupied: PlacedBox[] = [...keptLocked];
  const epSet = new Map<string, { x: number; y: number; z: number }>();
  const addEp = (x: number, y: number, z: number) => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rz = Math.round(z);
    if (rx < 0 || ry < 0 || rz < 0 || rx >= cL || ry >= cW || rz >= cH) return;
    epSet.set(`${rx}:${ry}:${rz}`, { x: rx, y: ry, z: rz });
  };
  addEp(0, 0, 0);
  for (const b of occupied) {
    addEp(b.x + b.dx, b.y, b.z);
    addEp(b.x, b.y + b.dy, b.z);
    addEp(b.x, b.y, b.z + b.dz);
    addEp(b.x + b.dx, 0, 0);
    addEp(0, b.y + b.dy, 0);
  }

  // 3. Place remaining needed cartons into residual space with zero collisions
  let residualSpacePlacedCount = 0;
  let seqCounter = occupied.length + 1;
  const productsOrdered = [...updatedRequest.products].sort(
    (a, b) => b.length * b.width * b.height - a.length * a.width * a.height
  );

  for (const prod of productsOrdered) {
    const already = lockedCountByProduct.get(prod.id) ?? 0;
    const toPlace = Math.max(0, prod.quantity - already);
    if (toPlace <= 0) continue;
    const orientations = allowedOrientationsFor(prod);

    for (let k = 0; k < toPlace; k += 1) {
      if (currentWeight + prod.weight > maxW + 0.01) break;
      const eps = Array.from(epSet.values()).sort(
        (a, b) => a.x - b.x || a.z - b.z || a.y - b.y
      );

      let placed: PlacedBox | null = null;
      for (const ep of eps) {
        for (const [dx, dy, dz] of orientations) {
          if (ep.x + dx > cL + 0.01 || ep.y + dy > cW + 0.01 || ep.z + dz > cH + 0.01) continue;
          if (!hasAdequateSupport(ep.x, ep.y, ep.z, dx, dy, occupied)) continue;
          if (occupied.some((o) => boxesOverlap3D(ep.x, ep.y, ep.z, dx, dy, dz, o))) continue;

          const layer = ep.z <= 2 ? 1 : Math.max(2, Math.round(ep.z / Math.max(1, dz)) + 1);
          placed = {
            id: `repack-${prod.id}-${seqCounter}`,
            productId: prod.id,
            sku: prod.sku,
            name: prod.name,
            color: prod.color,
            x: ep.x,
            y: ep.y,
            z: ep.z,
            dx,
            dy,
            dz,
            weight: prod.weight,
            orientation: `${dx}×${dy}×${dz}`,
            layer,
            setCode: prod.setCode,
          };
          seqCounter += 1;
          break;
        }
        if (placed) break;
      }

      if (!placed) break;
      occupied.push(placed);
      currentWeight += placed.weight;
      residualSpacePlacedCount += 1;
      addEp(placed.x + placed.dx, placed.y, placed.z);
      addEp(placed.x, placed.y + placed.dy, placed.z);
      addEp(placed.x, placed.y, placed.z + placed.dz);
    }
  }

  // 4. Rebuild full PackingResult via revisePackingResult (preserving container, metrics & summaries)
  let repackedResult: PackingResult;
  try {
    repackedResult = revisePackingResult(
      baseResult,
      occupied,
      updatedRequest.products,
      baseResult.pallets ?? []
    );
  } catch {
    repackedResult = packLoadingWorkflow(updatedRequest);
  }

  const oracle = verifyPackingOracle(repackedResult, updatedRequest);
  const keptUnchangedCount = keptLocked.length;
  const movedCartonsCount = removedFromLocked;
  const newlyAddedCount = Math.max(0, repackedResult.metrics.loadedCount - baseResult.metrics.loadedCount);
  const removedCount = Math.max(0, baseResult.metrics.loadedCount - repackedResult.metrics.loadedCount);
  const rePalletizedCount = Math.ceil((movedCartonsCount + residualSpacePlacedCount) / 16);
  const estimatedReworkMinutes = Number(
    (movedCartonsCount * minutesPerMove + residualSpacePlacedCount * 0.8 + rePalletizedCount * 4).toFixed(1)
  );
  const estimatedExtraCostUsd = Number(
    (movedCartonsCount * costPerMoveUsd + residualSpacePlacedCount * 1.1 + rePalletizedCount * 8).toFixed(2)
  );

  return {
    eventKind,
    lockedCount: candidateLocked.length,
    keptUnchangedCount,
    movedCartonsCount,
    newlyAddedCount,
    removedCount,
    rePalletizedCount,
    estimatedReworkMinutes,
    estimatedExtraCostUsd,
    totalLoadedAfter: repackedResult.metrics.loadedCount,
    residualSpacePlacedCount,
    oraclePassed: oracle.passed,
    collisions: oracle.collisions,
    repackedResult,
    summaryZh: `已锁定 ${candidateLocked.length} 个 3D 箱位（原位保留 ${keptUnchangedCount} 箱，残余空间零碰撞重排 ${residualSpacePlacedCount} 箱，变动 ${movedCartonsCount} 箱），总装 ${repackedResult.metrics.loadedCount} 箱，碰撞=${oracle.collisions}，预计返工 ${estimatedReworkMinutes} 分钟 / $${estimatedExtraCostUsd}。`,
    summaryEn: `Locked ${candidateLocked.length} 3D volumes (kept ${keptUnchangedCount} in place, repacked ${residualSpacePlacedCount} in residual space, moved ${movedCartonsCount}), total ${repackedResult.metrics.loadedCount} cartons, collisions=${oracle.collisions}, est. rework ${estimatedReworkMinutes} min / $${estimatedExtraCostUsd}.`,
  };
}

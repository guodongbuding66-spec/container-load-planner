"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { tr } from "./language";
import { CargoFitStudio } from "./cargofit-studio";
import type { RoleWorkbenchPreset } from "./v3-visual-suites";
import type { PackingRequest, PackingResult, ProductInput } from "../lib/packing/types";
import type { FluteGradeId } from "../lib/packing/bct-estimator";
import type { CtuTransportMode } from "../lib/packing/securing-void-analyzer";
import {
  BUILD_METADATA,
  isLocalPrivacyModeEnabled,
  setLocalPrivacyModeEnabled,
} from "../lib/packing/version-meta";
import {
  DEFAULT_ROBUST_TOLERANCE,
  explainUnpackedCartons,
  PROFESSIONAL_COMPUTE_MODES,
  repackWithMinimalPerturbation,
  runCompetitiveSolverSuite,
  runRobustTolerancePacking,
  verifyBottleneckRelief,
  type PerturbationEventKind,
  type ProfessionalComputeMode,
  type RobustToleranceConfig,
  type SolverCredibilityReport,
  type UnpackedReliefVerification,
} from "../lib/packing/optimality-proof";
import {
  buildIndustrialIrregularMesh,
  DEFAULT_SHED_KIT_PARTS,
  evaluateMultiCartonKitSplitStrategies,
  generatePackagingWorkstationPlan,
  recommendPackagingStrengthFromPlan,
  runThreeTierMeshCollisionCheck,
  simulatePackagingRoi,
  type FefcoCode,
  type IndustrialIrregularKind,
} from "../lib/packing/packaging-engineering-v2";
import {
  auditGlobalTransportRegulations,
  generateFullCargoSecuringPlan,
  runDynamicStabilitySimulation,
  runHeatmapAutoRebalance,
  type HeatmapAutoRebalanceComparison,
} from "../lib/packing/transport-safety-v2";
import { computeEngineeringHeatmaps } from "../lib/packing/engineering-heatmaps";
import {
  buildSkuLogisticsProfiles,
  evaluateFclVsLclAndMoq,
  executeAiLoadCommand,
  generateShipmentExportDocument,
  parseOrderDocumentWithConfidence,
  SHIPMENT_EXPORT_KIT_SPECS,
  type AiExecutablePlanResult,
  type ShipmentExportDocId,
} from "../lib/packing/v4-ai-trade-engine";
import { GLOBAL_SEO_TOOLS } from "../lib/packing/seo-tools-engine";

interface V4UpgradeSuitesProps {
  result: PackingResult;
  products: readonly ProductInput[];
  rolePreset: RoleWorkbenchPreset;
}

function downloadBlobFile(filename: string, content: string, mime: string) {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function V4UpgradeSuites({ result, products, rolePreset }: V4UpgradeSuitesProps) {
  const baseRequest: PackingRequest = useMemo(() => {
    const needsPallet = result.workflow === "palletized" || result.workflow === "pallet-only";
    return {
      mode: result.mode,
      workflow: needsPallet ? "direct" : result.workflow,
      strategy: result.strategy,
      container: result.container,
      clearance: 0,
      products: products.map((p) => ({ ...p })),
    };
  }, [result.mode, result.workflow, result.strategy, result.container, products]);

  // Gap 1: Multi-solver competition, custom budget & checkpoint pause/resume
  const [computeMode, setComputeMode] = useState<ProfessionalComputeMode>("standard");
  const [seed, setSeed] = useState(42);
  const [customBudgetMs, setCustomBudgetMs] = useState(8000);
  const [credibilityReport, setCredibilityReport] = useState<SolverCredibilityReport>(() =>
    runCompetitiveSolverSuite(baseRequest, { mode: "express", seed: 42 })
  );

  const handleRunCompetitiveSuite = () => {
    setCredibilityReport(
      runCompetitiveSolverSuite(baseRequest, {
        mode: computeMode,
        seed,
        customBudgetMs: computeMode === "custom" ? customBudgetMs : undefined,
      })
    );
  };

  const handleStepPauseSuite = () => {
    setCredibilityReport(
      runCompetitiveSolverSuite(baseRequest, {
        mode: computeMode === "express" ? "extreme" : computeMode,
        seed,
        customBudgetMs,
        maxSolversThisStep: 3,
      })
    );
  };

  const handleResumeCheckpoint = () => {
    if (!credibilityReport.checkpoint.paused) return;
    setCredibilityReport(
      runCompetitiveSolverSuite(baseRequest, {
        resumeFromCheckpoint: credibilityReport.checkpoint,
        customBudgetMs: credibilityReport.budgetMs + 6000,
      })
    );
  };

  // 7D Robust Tolerance state
  const [tolConfig, setTolConfig] = useState<RobustToleranceConfig>(DEFAULT_ROBUST_TOLERANCE);
  const [robustReport, setRobustReport] = useState(() =>
    runRobustTolerancePacking(baseRequest, { ...DEFAULT_ROBUST_TOLERANCE, monteCarloSamples: 6 })
  );

  // Unpacked explainer & relief verification
  const unpackedItems = useMemo(
    () => explainUnpackedCartons(baseRequest, result),
    [baseRequest, result]
  );
  const [reliefVerification, setReliefVerification] = useState<UnpackedReliefVerification | null>(null);

  // Gap 2: Interactive Minimal Perturbation Re-pack controls (shortage / damaged pallet / add-order)
  const [perturbEvent, setPerturbEvent] = useState<PerturbationEventKind>("add-order");
  const [perturbDeltaQty, setPerturbDeltaQty] = useState(6);
  const [perturbLockPct, setPerturbLockPct] = useState(60);

  const minPerturbPreview = useMemo(() => {
    const lockCount = Math.max(1, Math.floor((result.placements.length * perturbLockPct) / 100));
    const lockedIds = result.placements.slice(0, lockCount).map((p) => p.id);
    const updatedProducts = baseRequest.products.map((p, idx) => {
      if (idx !== 0) return { ...p };
      if (perturbEvent === "shortage") {
        return { ...p, quantity: Math.max(1, p.quantity - perturbDeltaQty) };
      }
      if (perturbEvent === "damaged-pallet") {
        return { ...p, quantity: Math.max(1, p.quantity - Math.max(2, perturbDeltaQty)) };
      }
      if (perturbEvent === "add-order") {
        return { ...p, quantity: p.quantity + perturbDeltaQty };
      }
      return { ...p };
    });
    const updatedRequest: PackingRequest = { ...baseRequest, products: updatedProducts };
    return repackWithMinimalPerturbation(
      baseRequest,
      result,
      updatedRequest,
      lockedIds,
      2.5,
      1.5,
      perturbEvent
    );
  }, [baseRequest, result, perturbEvent, perturbDeltaQty, perturbLockPct]);

  // Interactive Packaging ROI Simulator
  const [roiBaseSets, setRoiBaseSets] = useState(180);
  const [roiOptSets, setRoiOptSets] = useState(192);
  const [roiFreight, setRoiFreight] = useState(4000);
  const [roiAnnualSets, setRoiAnnualSets] = useState(36000);
  const roiSim = useMemo(
    () =>
      simulatePackagingRoi({
        baselineSetsPerContainer: roiBaseSets,
        optimizedSetsPerContainer: roiOptSets,
        freightPerContainerUsd: roiFreight,
        annualVolumeSets: roiAnnualSets,
      }),
    [roiBaseSets, roiOptSets, roiFreight, roiAnnualSets]
  );

  // Gap 3: Packaging Design Workstation state
  const leadProduct = products[0];
  const [fefcoCode, setFefcoCode] = useState<FefcoCode>("0201");
  const [pkgFlute, setPkgFlute] = useState<FluteGradeId>("bc-double");
  const [foldProgress, setFoldProgress] = useState(45);
  const workstationPlan = useMemo(
    () =>
      generatePackagingWorkstationPlan({
        fefcoCode,
        sku: leadProduct?.sku ?? "SKU-001",
        productName: leadProduct?.name ?? "Standard Carton",
        innerLengthMm: leadProduct?.length ?? 580,
        innerWidthMm: leadProduct?.width ?? 400,
        innerHeightMm: leadProduct?.height ?? 340,
        grossWeightKg: leadProduct?.weight ?? 18,
        orderQty: Math.max(1, result.metrics.loadedCount),
        fluteId: pkgFlute,
        foldProgressPct: foldProgress,
      }),
    [fefcoCode, leadProduct, result.metrics.loadedCount, pkgFlute, foldProgress]
  );

  // Multi-carton kit split strategies
  const kitSplitStrategies = useMemo(
    () => evaluateMultiCartonKitSplitStrategies(result.container, DEFAULT_SHED_KIT_PARTS, roiFreight),
    [result.container, roiFreight]
  );

  // Gap 4: 4-category Industrial Irregular Nesting real 3D meshes + BVH tree 3-tier collision
  const [irregularKind, setIrregularKind] = useState<IndustrialIrregularKind>("c-u-steel");
  const [nestGapMm, setNestGapMm] = useState(12);
  const meshCheckReport = useMemo(() => {
    const mA = buildIndustrialIrregularMesh(irregularKind, `${irregularKind}-A`, { x: 0, y: 0, z: 0 }, false);
    const offsetB =
      irregularKind === "c-u-steel"
        ? { x: 0, y: 0, z: nestGapMm }
        : irregularKind === "corrugated-sheet"
          ? { x: 0, y: 0, z: nestGapMm }
          : irregularKind === "tapered-plastic"
            ? { x: 0, y: 0, z: nestGapMm }
            : { x: 0, y: 12, z: nestGapMm };
    const mB = buildIndustrialIrregularMesh(
      irregularKind,
      `${irregularKind}-B`,
      offsetB,
      irregularKind === "c-u-steel" || irregularKind === "aluminum-profile"
    );
    return {
      report: runThreeTierMeshCollisionCheck(mA, mB),
      triCountA: mA.indices.length,
      triCountB: mB.indices.length,
    };
  }, [irregularKind, nestGapMm]);

  // Structural reverse packaging recommendations
  const structuralRecs = useMemo(
    () => recommendPackagingStrengthFromPlan(result, products),
    [result, products]
  );

  // Gap 5: Dynamic transport stability simulation, Full Cargo Securing Plan & Global Regulations DB
  const [frictionCoeff, setFrictionCoeff] = useState(0.35);
  const [securingMode, setSecuringMode] = useState<CtuTransportMode>("sea-area-c");
  const [regRegion, setRegRegion] = useState<"CN" | "US" | "EU" | "GLOBAL" | "UNVERIFIED_REGION">("CN");
  const [regMode, setRegMode] = useState<"sea" | "road" | "rail" | "air">("road");
  const stabilityReport = useMemo(
    () => runDynamicStabilitySimulation(result, products, { frictionCoeff, frictionVerified: false, bctVerified: false }),
    [result, products, frictionCoeff]
  );
  const securingPlan = useMemo(
    () => generateFullCargoSecuringPlan(result, { mode: securingMode, frictionMu: frictionCoeff }),
    [result, securingMode, frictionCoeff]
  );
  const regAudit = useMemo(
    () => auditGlobalTransportRegulations(regRegion, regMode, result.metrics.grossWeight),
    [regRegion, regMode, result.metrics.grossWeight]
  );

  // Gap 7: Real Industrial 2x2 Heatmap Matrix with real auto-rebalance solver & before/after comparison
  const heatmaps = useMemo(() => computeEngineeringHeatmaps(result, products, 5, 4), [result, products]);
  const [selectedHeatmapInfo, setSelectedHeatmapInfo] = useState<{
    title: string;
    row: number;
    col: number;
    value: number;
    unit: string;
    status: string;
  } | null>(null);
  const [rebalanceComparison, setRebalanceComparison] = useState<HeatmapAutoRebalanceComparison | null>(null);

  const activeHeatmaps = rebalanceComparison ? rebalanceComparison.afterHeatmaps : heatmaps;

  // Executable AI Command & Confidence-gated Order Parser
  const [aiCommand, setAiCommand] = useState("将当前订单装入 40HQ，工具房整套出货，长箱禁止竖放，对比打托与不打托运费差异");
  const [aiExecResult, setAiExecResult] = useState<AiExecutablePlanResult | null>(null);
  const [rawOrderText, setRawOrderText] = useState(
    "SHED-A1, 屋顶板箱, 1680x520x110mm, 28kg, 120箱\nSHED-A2, 五金配件箱, 480x340x180mm, 120箱"
  );
  const parsedOrderRows = useMemo(() => parseOrderDocumentWithConfidence(rawOrderText), [rawOrderText]);

  // FCL vs LCL + SKU Logistics Profile DB
  const fclLcl = useMemo(
    () => evaluateFclVsLclAndMoq(products, result.metrics.loadedCount, roiFreight, 145, result.container.name),
    [products, result.metrics.loadedCount, roiFreight, result.container.name]
  );
  const skuProfiles = useMemo(() => buildSkuLogisticsProfiles(products, roiFreight), [products, roiFreight]);

  // Gap 9: Download feedback for all 11 shipment docs
  const [lastExportedDocId, setLastExportedDocId] = useState<ShipmentExportDocId | null>(null);
  const handleExportShipmentDoc = (docId: ShipmentExportDocId) => {
    const generated = generateShipmentExportDocument(docId, {
      result,
      products,
      freightUsd: roiFreight,
      credibilityExtra: {
        upperBound: credibilityReport.upperBound,
        checklist: credibilityReport.checklist,
        regulations: regAudit,
      },
    });
    downloadBlobFile(generated.filename, generated.content, generated.mime);
    setLastExportedDocId(docId);
  };

  // Local privacy mode toggle
  const [localPrivacy, setLocalPrivacy] = useState(() => isLocalPrivacyModeEnabled());
  const togglePrivacy = () => {
    const next = !localPrivacy;
    setLocalPrivacy(next);
    setLocalPrivacyModeEnabled(next);
  };

  const showAlgo = rolePreset === "pro" || rolePreset === "quick" || rolePreset === "developer";
  const showStudio = rolePreset === "pro" || rolePreset === "packaging" || rolePreset === "field";
  const showPackaging = rolePreset === "packaging" || rolePreset === "pro";
  const showSafety = rolePreset === "pro" || rolePreset === "field" || rolePreset === "packaging";
  const showTradeAndAi = rolePreset === "quick" || rolePreset === "pro" || rolePreset === "enterprise";
  const showCommercial = rolePreset === "enterprise" || rolePreset === "developer" || rolePreset === "pro";

  const cardStyle: React.CSSProperties = {
    background: "var(--surface, #ffffff)",
    border: "1px solid var(--border, #e2e8f0)",
    borderRadius: 12,
    padding: 16,
    marginTop: 14,
    maxWidth: "100%",
    overflowX: "auto",
  };

  const cellColor = (status: string) =>
    status === "critical" || status === "high-risk"
      ? "#ef4444"
      : status === "warn" || status === "warning"
        ? "#f59e0b"
        : status === "moderate"
          ? "#eab308"
          : "#10b981";

  // Build SVG convergence curve points
  const convSvg = useMemo(() => {
    const pts = credibilityReport.convergence;
    const W = 520;
    const H = 135;
    const padL = 38;
    const padR = 16;
    const padT = 16;
    const padB = 24;
    const maxVal = Math.max(
      1,
      credibilityReport.upperBound.provableUpperBound,
      ...pts.map((p) => p.bestLoadedSoFar)
    );
    const minVal = Math.max(0, Math.min(...pts.map((p) => p.loadedCount), maxVal) * 0.85);
    const spanY = Math.max(1, maxVal - minVal);
    const mapX = (i: number) =>
      pts.length <= 1 ? padL + (W - padL - padR) / 2 : padL + (i / (pts.length - 1)) * (W - padL - padR);
    const mapY = (v: number) => padT + (1 - (v - minVal) / spanY) * (H - padT - padB);
    const polyline = pts.map((p, i) => `${mapX(i).toFixed(1)},${mapY(p.bestLoadedSoFar).toFixed(1)}`).join(" ");
    const ubY = mapY(credibilityReport.upperBound.provableUpperBound);
    return { W, H, padL, padR, padT, padB, pts, mapX, mapY, polyline, ubY };
  }, [credibilityReport]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: "100%" }}>
      {/* CargoFit Studio Industrial 3D CAD Workbench */}
      {showStudio && (
        <CargoFitStudio
          result={rebalanceComparison?.rebalancedResult ?? result}
          products={products}
          comparisonResult={credibilityReport.variants[1]?.result ?? null}
        />
      )}

      {/* Multi-Solver Competition & Credibility Proof Panel */}
      {showAlgo && (
        <section style={cardStyle} aria-label={tr("多求解器竞争与装柜可信度证明", "Multi-Solver Competition & Credibility Proof")}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
            <div>
              <h4 style={{ margin: 0, fontSize: 15 }}>
                {tr("多求解器竞争架构 · 数学上界与可信度证明", "Multi-Solver Competition · Provable Upper Bound & Proof")}
              </h4>
              <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--muted, #64748b)" }}>
                {tr(
                  "6 路异构求解器（极点/空间分割/块组合/Beam/LNS-BRKGA/精确分支定界）竞赛 + 独立校验器过滤",
                  "6 heterogeneous solvers (EP/SpaceSplit/Block/Beam/LNS-BRKGA/Exact) filtered by independent physics oracle"
                )}
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <select
                aria-label={tr("专业计算模式", "Compute Mode")}
                value={computeMode}
                onChange={(e) => setComputeMode(e.target.value as ProfessionalComputeMode)}
                style={{ padding: "5px 8px", borderRadius: 6, border: "1px solid var(--border, #cbd5e1)", fontSize: 12 }}
              >
                {PROFESSIONAL_COMPUTE_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {tr(`${m.labelZh} (${m.recommendedBudgetLabelZh})`, `${m.labelEn} (${m.recommendedBudgetLabelEn})`)}
                  </option>
                ))}
              </select>
              {computeMode === "custom" && (
                <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4 }}>
                  {tr("预算(ms)", "Budget(ms)")}
                  <input
                    type="number"
                    min={500}
                    max={120000}
                    step={500}
                    value={customBudgetMs}
                    onChange={(e) => setCustomBudgetMs(Number(e.target.value))}
                    style={{ width: 76, padding: "4px 6px", borderRadius: 6, border: "1px solid var(--border, #cbd5e1)", fontSize: 12 }}
                  />
                </label>
              )}
              <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4 }}>
                Seed
                <input
                  type="number"
                  value={seed}
                  onChange={(e) => setSeed(Number(e.target.value))}
                  style={{ width: 64, padding: "4px 6px", borderRadius: 6, border: "1px solid var(--border, #cbd5e1)", fontSize: 12 }}
                />
              </label>
              <button type="button" className="button small primary" onClick={handleRunCompetitiveSuite}>
                {tr("运行 6 路求解竞赛", "Run 6-Solver Race")}
              </button>
              <button type="button" className="button small" onClick={handleStepPauseSuite}>
                {tr("分段暂停求解", "Step & Pause")}
              </button>
              {credibilityReport.paused && (
                <button type="button" className="button small primary" onClick={handleResumeCheckpoint}>
                  {tr("从断点续算", "Resume Checkpoint")}
                </button>
              )}
            </div>
          </div>

          {/* 6-Solver Pipeline Matrix */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: 8, marginBottom: 12 }}>
            {credibilityReport.competitorsRun.map((c) => (
              <div
                key={c.id}
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: "1px solid var(--border, #e2e8f0)",
                  background: "var(--surface-subtle, #f8fafc)",
                  fontSize: 12,
                }}
              >
                <div style={{ fontWeight: 700 }}>{tr(c.labelZh, c.labelEn)}</div>
                <div style={{ fontSize: 11, color: "var(--muted, #64748b)" }}>
                  {tr(c.roleZh, c.roleEn)} · {c.elapsedMs}ms · {c.candidatesEvaluated} {tr("候选", "cand.")}
                </div>
                <div style={{ marginTop: 4, display: "flex", justifyContent: "space-between", fontSize: 11 }}>
                  <span>{c.loadedCount} {tr("箱", "pcs")} ({c.volumeUtilPct}%)</span>
                  <span style={{ color: c.passedOracle ? "#16a34a" : "#dc2626", fontWeight: 600 }}>
                    {c.passedOracle ? tr("校验通过", "Oracle OK") : tr("已过滤", "Filtered")}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Real SVG Convergence Curve (Gap 1) */}
          <div style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", marginBottom: 12, background: "var(--surface-subtle, #f8fafc)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 6, flexWrap: "wrap", gap: 6 }}>
              <strong>{tr("实时收敛曲线 (Loaded vs 上界)", "Solver Convergence Curve (Loaded vs Upper Bound)")}</strong>
              <span style={{ color: "var(--muted, #64748b)" }}>
                {tr(
                  `耗时 ${credibilityReport.elapsedMs}ms · 评估 ${credibilityReport.hybridMetaStats.totalCandidatesEvaluated} 候选 · BRKGA ${credibilityReport.hybridMetaStats.brkgaGenerations} 代${credibilityReport.paused ? " · 已暂停待续算" : ""}`,
                  `Elapsed ${credibilityReport.elapsedMs}ms · ${credibilityReport.hybridMetaStats.totalCandidatesEvaluated} candidates · BRKGA ${credibilityReport.hybridMetaStats.brkgaGenerations} gens${credibilityReport.paused ? " · Paused" : ""}`
                )}
              </span>
            </div>
            <svg viewBox={`0 0 ${convSvg.W} ${convSvg.H}`} style={{ width: "100%", height: "auto", maxHeight: 145, display: "block" }} role="img" aria-label={tr("求解器收敛曲线", "Solver convergence curve")}>
              <line x1={convSvg.padL} y1={convSvg.ubY} x2={convSvg.W - convSvg.padR} y2={convSvg.ubY} stroke="#f59e0b" strokeWidth="1.3" strokeDasharray="5 3" />
              <text x={convSvg.W - convSvg.padR} y={Math.max(12, convSvg.ubY - 4)} textAnchor="end" fontSize="9.5" fill="#b45309" fontWeight="600">
                UB {credibilityReport.upperBound.provableUpperBound}
              </text>
              <line x1={convSvg.padL} y1={convSvg.H - convSvg.padB} x2={convSvg.W - convSvg.padR} y2={convSvg.H - convSvg.padB} stroke="#cbd5e1" strokeWidth="1" />
              {convSvg.pts.length > 1 && (
                <polyline fill="none" stroke="#2563eb" strokeWidth="2.2" points={convSvg.polyline} />
              )}
              {convSvg.pts.map((p, i) => (
                <g key={`${p.solverId}-${i}`}>
                  <circle cx={convSvg.mapX(i)} cy={convSvg.mapY(p.bestLoadedSoFar)} r="4" fill={p.valid ? "#2563eb" : "#ef4444"} stroke="#fff" strokeWidth="1.2" />
                  <text x={convSvg.mapX(i)} y={convSvg.H - 7} textAnchor="middle" fontSize="8.5" fill="#475569">
                    S{p.step} ({p.elapsedMs}ms)
                  </text>
                </g>
              ))}
            </svg>
          </div>

          {/* 2x2 Credibility Proof KPI + 5-Row Checklist */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)" }}>
                <div style={{ fontSize: 11, color: "var(--muted, #64748b)" }}>{tr("已找到可行装载量", "Feasible Loaded")}</div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>
                  {credibilityReport.upperBound.feasibleLoaded}{" "}
                  <span style={{ fontSize: 12 }}>{tr(credibilityReport.upperBound.unitLabelZh, credibilityReport.upperBound.unitLabelEn)}</span>
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)" }}>
                <div style={{ fontSize: 11, color: "var(--muted, #64748b)" }}>{tr("已证明的数量上界", "Provable Upper Bound")}</div>
                <div style={{ fontSize: 22, fontWeight: 800 }}>
                  {credibilityReport.upperBound.provableUpperBound}{" "}
                  <span style={{ fontSize: 12 }}>{tr(credibilityReport.upperBound.unitLabelZh, credibilityReport.upperBound.unitLabelEn)}</span>
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)" }}>
                <div style={{ fontSize: 11, color: "var(--muted, #64748b)" }}>{tr("最大最优差距 (Gap)", "Max Optimality Gap")}</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: "#16a34a" }}>
                  {credibilityReport.upperBound.optimalityGapPct}%
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)" }}>
                <div style={{ fontSize: 11, color: "var(--muted, #64748b)" }}>{tr("模型约束检查", "Model Constraints")}</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: credibilityReport.checklist.modelConstraintsPassed ? "#16a34a" : "#dc2626" }}>
                  {credibilityReport.checklist.modelConstraintsPassed ? tr("通过", "Passed") : tr("存在违规", "Violated")}
                </div>
              </div>
            </div>

            <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", fontSize: 12, display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{tr("空间碰撞", "Spatial Collisions")}</span>
                <strong style={{ color: credibilityReport.checklist.spatialCollisions === 0 ? "#16a34a" : "#dc2626" }}>
                  {credibilityReport.checklist.spatialCollisions}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{tr("悬空货物", "Floating Cartons")}</span>
                <strong style={{ color: credibilityReport.checklist.floatingCartons === 0 ? "#16a34a" : "#dc2626" }}>
                  {credibilityReport.checklist.floatingCartons}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{tr("不完整套装", "Incomplete Kits")}</span>
                <strong style={{ color: credibilityReport.checklist.incompleteSets === 0 ? "#16a34a" : "#dc2626" }}>
                  {credibilityReport.checklist.incompleteSets}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{tr("重量超限", "Weight Over-limit")}</span>
                <strong style={{ color: credibilityReport.checklist.overweightViolations === 0 ? "#16a34a" : "#dc2626" }}>
                  {credibilityReport.checklist.overweightViolations}
                </strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px dashed var(--border, #e2e8f0)", paddingTop: 6 }}>
                <span>{tr("真实工厂实装", "Factory Live Loading")}</span>
                <span style={{ color: "#64748b", fontWeight: 600 }}>{tr("待验证", "Pending")}</span>
              </div>
            </div>
          </div>

          {/* 4-Objective Output Plans */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 8, marginTop: 12 }}>
            {credibilityReport.variants.map((v) => (
              <div key={v.id} style={{ padding: 10, borderRadius: 8, border: "1px solid var(--border, #e2e8f0)", fontSize: 12 }}>
                <strong>{tr(v.titleZh, v.titleEn)}</strong>
                <div style={{ marginTop: 4, color: "var(--muted, #475569)" }}>
                  {v.loadedCount} {tr("箱", "pcs")} · {v.volumeUtilPct}% · {tr("稳定", "Stab")} {v.stabilityScore}
                </div>
                <div style={{ fontSize: 11, color: "#16a34a" }}>${v.estimatedCostUsd} / {tr("箱", "box")}</div>
              </div>
            ))}
          </div>

          {/* 7D Robust Tolerance + Unpacked Root-Cause + Interactive Minimal Perturbation (Gap 2) */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 12, marginTop: 14 }}>
            <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", fontSize: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <strong>{tr("7 维尺寸公差与鲁棒性装柜", "7D Tolerance & Robust Packing")}</strong>
                <button
                  type="button"
                  className="button small"
                  onClick={() => setRobustReport(runRobustTolerancePacking(baseRequest, tolConfig))}
                >
                  {tr("重算概率", "Re-run")}
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 8 }}>
                <label style={{ fontSize: 11 }}>
                  {tr("纸箱鼓包 (mm)", "Bulge (mm)")}
                  <input
                    type="number"
                    value={tolConfig.cartonBulgeSideMm}
                    onChange={(e) => setTolConfig((c) => ({ ...c, cartonBulgeSideMm: Number(e.target.value) }))}
                    style={{ width: "100%", padding: 4, borderRadius: 4, border: "1px solid var(--border, #cbd5e1)" }}
                  />
                </label>
                <label style={{ fontSize: 11 }}>
                  {tr("人工操作余量 (mm)", "Handling Gap (mm)")}
                  <input
                    type="number"
                    value={tolConfig.manualHandlingClearanceMm}
                    onChange={(e) => setTolConfig((c) => ({ ...c, manualHandlingClearanceMm: Number(e.target.value) }))}
                    style={{ width: "100%", padding: 4, borderRadius: 4, border: "1px solid var(--border, #cbd5e1)" }}
                  />
                </label>
              </div>
              <div>{tr(robustReport.summaryZh, robustReport.summaryEn)}</div>
            </div>

            <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", fontSize: 12 }}>
              <strong>{tr("未装货物原因解释与重验", "Unpacked Root-Cause & Re-verify")}</strong>
              {unpackedItems.length === 0 ? (
                <p style={{ margin: "6px 0 0", color: "#16a34a" }}>
                  {tr("当前订单全部货物均已装入，无未装瓶颈。", "All requested cartons loaded; no unpacked bottleneck.")}
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                  {unpackedItems.slice(0, 3).map((u) => (
                    <div key={u.productId} style={{ padding: 6, background: "var(--surface-subtle, #f8fafc)", borderRadius: 6 }}>
                      <div>
                        <strong>{u.productName}</strong> ({tr(`未装 ${u.unloadedQty} 箱`, `${u.unloadedQty} unpacked`)})
                      </div>
                      <div style={{ fontSize: 11, color: "var(--muted, #475569)" }}>{tr(u.reasonZh, u.reasonEn)}</div>
                      <button
                        type="button"
                        className="button small"
                        style={{ marginTop: 4 }}
                        onClick={() =>
                          setReliefVerification(
                            verifyBottleneckRelief(baseRequest, result, u.productId, u.reliefAction)
                          )
                        }
                      >
                        {tr("求解器一键重验建议", "Re-verify Suggestion")}
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {reliefVerification && (
                <p style={{ margin: "6px 0 0", fontSize: 11, color: "#2563eb" }}>
                  {tr(reliefVerification.summaryZh, reliefVerification.summaryEn)}
                </p>
              )}
            </div>

            {/* Gap 2 Interactive Controls */}
            <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", fontSize: 12 }}>
              <strong>{tr("最小改动锁位重排 (缺箱/损托/加单)", "Minimal-Perturbation Locked Repack")}</strong>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", margin: "6px 0" }}>
                {(
                  [
                    ["shortage", "临时缺箱", "Shortage"],
                    ["damaged-pallet", "现场损托", "Damaged Pallet"],
                    ["add-order", "临时加单", "Add Order"],
                  ] as const
                ).map(([kind, zh, en]) => (
                  <button
                    key={kind}
                    type="button"
                    className={`button small ${perturbEvent === kind ? "primary" : ""}`}
                    onClick={() => setPerturbEvent(kind)}
                  >
                    {tr(zh, en)}
                  </button>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 6 }}>
                <label style={{ fontSize: 11 }}>
                  {tr("变动箱数", "Delta Qty")}: <strong>{perturbDeltaQty}</strong>
                  <input type="range" min={1} max={30} value={perturbDeltaQty} onChange={(e) => setPerturbDeltaQty(Number(e.target.value))} style={{ width: "100%" }} />
                </label>
                <label style={{ fontSize: 11 }}>
                  {tr("已装锁位比例", "Locked %")}: <strong>{perturbLockPct}%</strong>
                  <input type="range" min={10} max={95} step={5} value={perturbLockPct} onChange={(e) => setPerturbLockPct(Number(e.target.value))} style={{ width: "100%" }} />
                </label>
              </div>
              <p style={{ margin: 0, fontSize: 11, color: minPerturbPreview.collisions === 0 ? "#166534" : "#dc2626" }}>
                {tr(minPerturbPreview.summaryZh, minPerturbPreview.summaryEn)}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Packaging Engineering 2.0 + Gap 3 Dedicated Packaging Design Workstation + Gap 4 4-Type Irregular Meshes */}
      {showPackaging && (
        <section style={cardStyle} aria-label={tr("包装设计工作站与制造业工程升级", "Packaging Design Workstation & Engineering")}>
          <h4 style={{ margin: "0 0 12px", fontSize: 15 }}>
            {tr("包装设计工作站 · 收益 ROI 模拟 · 多箱拆箱 · 4 类异形 BVH 三级碰撞 · 纸箱/托盘强度反推", "Packaging Workstation · ROI Simulator · Kit Split · 4-Type Irregular BVH · Structural Strength")}
          </h4>

          {/* Gap 3: Dedicated FEFCO 0201 / 0203 / 0421 Packaging Design Workstation */}
          <div style={{ padding: 14, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", marginBottom: 14, background: "var(--surface-subtle, #f8fafc)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              <strong style={{ fontSize: 13 }}>{tr("包装设计工作站 (FEFCO 0201 / 0203 / 0421 刀版 · 开合预览 · 木箱 BOM · 唛头联动)", "Packaging Design Workstation (FEFCO 0201/0203/0421 Dieline · Fold Preview · Crate BOM · Shipping Mark)")}</strong>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                <select
                  aria-label={tr("FEFCO 箱型", "FEFCO Box Type")}
                  value={fefcoCode}
                  onChange={(e) => setFefcoCode(e.target.value as FefcoCode)}
                  style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid var(--border, #cbd5e1)", fontSize: 12 }}
                >
                  <option value="0201">FEFCO 0201 (RSC 对口箱)</option>
                  <option value="0203">FEFCO 0203 (FOL 全搭盖重型箱)</option>
                  <option value="0421">FEFCO 0421 (模切飞机盒)</option>
                </select>
                <select
                  aria-label={tr("瓦楞楞型", "Flute Grade")}
                  value={pkgFlute}
                  onChange={(e) => setPkgFlute(e.target.value as FluteGradeId)}
                  style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid var(--border, #cbd5e1)", fontSize: 12 }}
                >
                  <option value="c-single">{tr("单瓦楞 C 楞", "Single-Wall C")}</option>
                  <option value="bc-double">{tr("双瓦楞 BC 楞", "Double-Wall BC")}</option>
                  <option value="ab-double">{tr("加厚双瓦楞 AB 楞", "Heavy Double AB")}</option>
                  <option value="aaa-triple">{tr("重型三瓦楞 AAA", "Triple-Wall AAA")}</option>
                </select>
                <button
                  type="button"
                  className="button small primary"
                  onClick={() =>
                    downloadBlobFile(
                      `cargofit-fefco-${fefcoCode}-dieline.svg`,
                      workstationPlan.dielineSvg,
                      "image/svg+xml;charset=utf-8"
                    )
                  }
                >
                  {tr("导出刀版 SVG", "Export Dieline SVG")}
                </button>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12 }}>
              <div>
                <div
                  style={{ borderRadius: 8, overflow: "hidden", border: "1px solid var(--border, #cbd5e1)", background: "#fff" }}
                  dangerouslySetInnerHTML={{ __html: workstationPlan.dielineSvg }}
                />
                <label style={{ display: "block", marginTop: 8, fontSize: 11 }}>
                  {tr("纸箱开合折叠预览进度", "Box Fold / Unfold Preview")}: <strong>{foldProgress}%</strong>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={foldProgress}
                    onChange={(e) => setFoldProgress(Number(e.target.value))}
                    style={{ width: "100%" }}
                  />
                </label>
                {/* Interactive 2.5D Folding Preview SVG */}
                <svg viewBox="0 0 260 90" style={{ width: "100%", height: 84, background: "#fff", borderRadius: 6, border: "1px solid var(--border, #e2e8f0)" }} role="img" aria-label={tr("纸箱开合预览", "Carton fold preview")}>
                  {(() => {
                    const lift = (foldProgress / 100) * 26;
                    const flapAngle = ((100 - foldProgress) / 100) * 20;
                    return (
                      <g>
                        <rect x="85" y={52 - lift * 0.4} width="90" height={24 + lift * 0.4} fill="#d4a373" stroke="#78350f" strokeWidth="1.2" />
                        <polygon points={`85,${52 - lift * 0.4} 175,${52 - lift * 0.4} ${175 - flapAngle},${30 - lift * 0.2} ${85 + flapAngle},${30 - lift * 0.2}`} fill="#e6ccb2" stroke="#78350f" strokeWidth="1.1" />
                        <line x1="112" y1={52 - lift * 0.4} x2="112" y2="76" stroke="#2563eb" strokeWidth="2" strokeDasharray="3 2" />
                        <line x1="148" y1={52 - lift * 0.4} x2="148" y2="76" stroke="#2563eb" strokeWidth="2" strokeDasharray="3 2" />
                        <text x="10" y="16" fontSize="9.5" fill="#334155" fontWeight="600">
                          {tr(`外径 ${workstationPlan.outerLengthMm}×${workstationPlan.outerWidthMm}×${workstationPlan.outerHeightMm} mm · 蓝虚线=打包带`, `Outer ${workstationPlan.outerLengthMm}×${workstationPlan.outerWidthMm}×${workstationPlan.outerHeightMm} mm · Blue=Straps`)}
                        </text>
                      </g>
                    );
                  })()}
                </svg>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 12 }}>
                <div style={{ padding: 10, borderRadius: 8, background: "#fff", border: "1px solid var(--border, #e2e8f0)" }}>
                  <strong>{tr("纸板用量与成本", "Corrugated Board Usage & Cost")}</strong>
                  <div style={{ marginTop: 4, fontSize: 11, color: "var(--muted, #475569)" }}>
                    {tr("展平尺寸", "Blank")}: {workstationPlan.blankLengthMm}×{workstationPlan.blankWidthMm} mm ·{" "}
                    {tr("单箱面积", "Area/Box")}: <strong>{workstationPlan.boardAreaPerBoxM2} m²</strong> ({tr("修边损耗", "Waste")} {workstationPlan.trimWastePct}%)
                  </div>
                  <div style={{ marginTop: 2, fontSize: 11 }}>
                    {tr("单箱纸板成本", "Unit Cost")}: <strong>${workstationPlan.unitCartonCostUsd}</strong> ·{" "}
                    {tr("整单纸板总计", "Total Board")}: <strong style={{ color: "#16a34a" }}>{workstationPlan.totalBoardAreaM2} m² / ${workstationPlan.totalCartonCostUsd}</strong>
                  </div>
                </div>

                <div style={{ padding: 10, borderRadius: 8, background: "#fff", border: "1px solid var(--border, #e2e8f0)" }}>
                  <strong>{tr("护角 / 打包带与木箱 BOM", "Edge Protectors, Strapping & Wooden Crate BOM")}</strong>
                  <div style={{ marginTop: 4, fontSize: 11, color: "var(--muted, #475569)" }}>
                    {tr("护角", "Edge Guards")}: {workstationPlan.edgeProtectorCountPerBox}/{tr("箱", "box")} ({workstationPlan.edgeProtectorTotalMeters}m) ·{" "}
                    {tr("打包带", "Straps")}: {workstationPlan.strapCountPerBox}/{tr("箱", "box")} ({workstationPlan.strapTotalMeters}m) · ${workstationPlan.accessoriesCostUsd}
                  </div>
                  <div style={{ marginTop: 3, fontSize: 11, color: "var(--muted, #475569)" }}>
                    {tr("出口木箱 BOM", "Wooden Crate BOM")}: {workstationPlan.woodenCrateBom.outerLengthMm}×{workstationPlan.woodenCrateBom.outerWidthMm}×{workstationPlan.woodenCrateBom.outerHeightMm}mm ·{" "}
                    {tr("胶合板", "Plywood")} {workstationPlan.woodenCrateBom.plywoodAreaM2}m² · {tr("方木", "Lumber")} {workstationPlan.woodenCrateBom.lumberVolumeM3}m³ ·{" "}
                    <strong>${workstationPlan.woodenCrateBom.estimatedCrateCostUsd}/{tr("箱", "crate")}</strong>
                  </div>
                </div>

                <div style={{ padding: 10, borderRadius: 8, background: "#fff", border: "1px solid var(--border, #e2e8f0)" }}>
                  <strong>{tr("唛头数据实时联动", "Linked Shipping Mark Payload")}</strong>
                  <div style={{ marginTop: 4, fontSize: 11, fontFamily: "ui-monospace, monospace", color: "#0f172a" }}>
                    {workstationPlan.shippingMarkPayload.mainMark} | {workstationPlan.shippingMarkPayload.dimensionsText}
                    <br />
                    {workstationPlan.shippingMarkPayload.weightText} | {workstationPlan.shippingMarkPayload.cartonRangeText}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive ROI Simulator Card */}
          <div style={{ padding: 14, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>
              {tr("包装优化收益模拟 · 可调节示例", "Packaging Optimization ROI Simulation")}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, fontSize: 12 }}>
              <label>
                {tr("原方案每柜套数", "Baseline Sets/Ctr")}: <strong>{roiBaseSets}</strong>
                <input type="range" min={50} max={300} value={roiBaseSets} onChange={(e) => setRoiBaseSets(Number(e.target.value))} style={{ width: "100%" }} />
              </label>
              <label>
                {tr("优化后每柜套数", "Optimized Sets/Ctr")}: <strong>{roiOptSets}</strong>
                <input type="range" min={50} max={320} value={roiOptSets} onChange={(e) => setRoiOptSets(Number(e.target.value))} style={{ width: "100%" }} />
              </label>
              <label>
                {tr("单柜运费 (USD)", "Freight/Ctr (USD)")}: <strong>${roiFreight.toLocaleString()}</strong>
                <input type="range" min={1000} max={10000} step={200} value={roiFreight} onChange={(e) => setRoiFreight(Number(e.target.value))} style={{ width: "100%" }} />
              </label>
              <label>
                {tr("年度发货套数", "Annual Sets")}: <strong>{roiAnnualSets.toLocaleString()}</strong>
                <input type="range" min={5000} max={100000} step={1000} value={roiAnnualSets} onChange={(e) => setRoiAnnualSets(Number(e.target.value))} style={{ width: "100%" }} />
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10, marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--border, #e2e8f0)" }}>
              <div>
                <div style={{ fontSize: 11, color: "var(--muted, #64748b)" }}>{tr("装柜量变化", "Load Gain")}</div>
                <strong style={{ fontSize: 18, color: "#16a34a" }}>{roiSim.loadGainPct > 0 ? `+${roiSim.loadGainPct}%` : `${roiSim.loadGainPct}%`}</strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "var(--muted, #64748b)" }}>{tr("每年减少柜数", "Annual Containers Saved")}</div>
                <strong style={{ fontSize: 18, color: "#16a34a" }}>{roiSim.annualContainersSaved} {tr("柜", "ctrs")}</strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "var(--muted, #64748b)" }}>{tr("预计年度整柜运费节省", "Est. Annual Freight Savings")}</div>
                <strong style={{ fontSize: 18, color: "#16a34a" }}>${roiSim.annualFreightSavedUsd.toLocaleString()}</strong>
              </div>
            </div>
          </div>

          {/* Multi-Carton Kit Split Strategies */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10, marginBottom: 14 }}>
            {kitSplitStrategies.map((st) => (
              <div key={st.cartonsPerSet} style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", fontSize: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong>{tr(st.labelZh, st.labelEn)}</strong>
                  <span style={{ fontSize: 11, color: st.maxCartonWeightKg <= 32 ? "#16a34a" : "#d97706" }}>
                    {tr(`最重 ${st.maxCartonWeightKg}kg`, `Max ${st.maxCartonWeightKg}kg`)}
                  </span>
                </div>
                <div>{tr("整柜最大装量", "Max Sets/Ctr")}: <strong>{st.maxSetsInContainer}</strong></div>
                <div>{tr("纸箱材料/套", "Carton Cost/Set")}: <strong>${st.cartonMaterialCostPerSetUsd}</strong></div>
                <div>{tr("单套运费+纸箱", "Freight+Pkg/Set")}: <strong style={{ color: "#2563eb" }}>${st.totalLogisticsPlusPkgPerSetUsd}</strong></div>
              </div>
            ))}
          </div>

          {/* Gap 4: 4-Type Industrial Irregular Nesting Real 3D Mesh + BVH Tree + Structural Strength */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 10 }}>
            <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", fontSize: 12 }}>
              <strong>{tr("工业异形 4 类真实 3D 网格 + BVH 树三级碰撞", "4-Category Industrial Irregular 3D Mesh + BVH Collision")}</strong>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", margin: "8px 0" }}>
                {(
                  [
                    ["c-u-steel", "C/U 型钢", "C/U Steel"],
                    ["corrugated-sheet", "波纹板", "Corrugated"],
                    ["tapered-plastic", "锥形塑料", "Tapered Plastic"],
                    ["aluminum-profile", "铝型材", "Alum. Profile"],
                  ] as const
                ).map(([k, zh, en]) => (
                  <button
                    key={k}
                    type="button"
                    className={`button small ${irregularKind === k ? "primary" : ""}`}
                    onClick={() => setIrregularKind(k)}
                  >
                    {tr(zh, en)}
                  </button>
                ))}
              </div>
              <label style={{ fontSize: 11, display: "block", marginBottom: 6 }}>
                {tr("嵌套垂向间距 (mm)", "Nesting Z-Offset (mm)")}: <strong>{nestGapMm} mm</strong> (
                {tr(`网格 ${meshCheckReport.triCountA}+${meshCheckReport.triCountB} 三角面`, `${meshCheckReport.triCountA}+${meshCheckReport.triCountB} tris`)})
                <input type="range" min={0} max={70} value={nestGapMm} onChange={(e) => setNestGapMm(Number(e.target.value))} style={{ width: "100%" }} />
              </label>
              <div style={{ color: meshCheckReport.report.colliding ? "#dc2626" : "#16a34a", fontWeight: 600, fontSize: 11 }}>
                {tr(meshCheckReport.report.pipelineSummaryZh, meshCheckReport.report.pipelineSummaryEn)}
              </div>
            </div>

            <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", fontSize: 12 }}>
              <strong>{tr("从装柜反推包装强度要求 (ECT / 托盘板厚)", "Reverse Packaging Strength Recommendation")}</strong>
              <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                {structuralRecs.slice(0, 3).map((rec) => (
                  <div key={rec.productId} style={{ fontSize: 11, padding: 6, background: "var(--surface-subtle, #f8fafc)", borderRadius: 6 }}>
                    <strong>{rec.productName}</strong> ({tr("上压", "Top")} {rec.maxTopLoadKg}kg): {tr(rec.noteZh, rec.noteEn)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Transport Safety Dynamic Simulation + Gap 5 Full Cargo Securing Plan + Regulations DB + Gap 7 Real Rebalance Heatmap */}
      {showSafety && (
        <section style={cardStyle} aria-label={tr("运输安全动态仿真、自动固缚方案、全球法规与热力图重平衡", "Transport Safety, Securing Plan, Regulations & Rebalance Heatmaps")}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
            <h4 style={{ margin: 0, fontSize: 15 }}>
              {tr("运输安全动态仿真 · 自动固缚方案 · 全球法规库 · 热力图重平衡闭环", "Dynamic Transport Stability · Auto Securing Plan · Global Regulations · Rebalance Heatmaps")}
            </h4>
            <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 99, background: "#fef3c7", color: "#92400e", fontWeight: 600 }}>
              {tr(stabilityReport.verificationBadgeZh, stabilityReport.verificationBadgeEn)}
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14, marginBottom: 14 }}>
            <div style={{ border: "1px solid var(--border, #e2e8f0)", borderRadius: 10, padding: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                {tr("运输加速度与重心分析示意 (CoG)", "Transport Acceleration & CoG Analysis")}
              </div>
              <svg viewBox="0 0 360 155" style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label={tr("运输加速度与重心分析示意", "Transport acceleration and CoG diagram")}>
                <rect x="45" y="25" width="270" height="90" fill="#f1f5f9" stroke="#475569" strokeWidth="2" rx="3" />
                <circle cx="95" cy="127" r="11" fill="#334155" />
                <circle cx="122" cy="127" r="11" fill="#334155" />
                <circle cx="265" cy="127" r="11" fill="#334155" />
                <circle cx="292" cy="127" r="11" fill="#334155" />
                {[0, 1, 2, 3].map((i) => (
                  <rect key={`r1-${i}`} x={52 + i * 64} y="88" width="60" height="24" fill="#d4a373" stroke="#78350f" strokeWidth="1" />
                ))}
                {[0, 1, 2, 3].map((i) => (
                  <rect key={`r2-${i}`} x={52 + i * 64} y="62" width="60" height="24" fill="#c49a6c" stroke="#78350f" strokeWidth="1" />
                ))}
                <line x1="42" y1="68" x2="8" y2="68" stroke="#dc2626" strokeWidth="2.5" />
                <polygon points="8,68 16,63 16,73" fill="#dc2626" />
                <text x="6" y="58" fill="#dc2626" fontSize="10" fontWeight="700">{tr("制动 0.8g", "Brake 0.8g")}</text>
                <circle
                  cx={45 + (stabilityReport.cogLongitudinalPct / 100) * 270}
                  cy={115 - Math.min(80, (stabilityReport.cogHeightMm / Math.max(1, result.container.height)) * 85)}
                  r="5.5"
                  fill="#2563eb"
                  stroke="#fff"
                  strokeWidth="1.5"
                />
                <text x={52 + (stabilityReport.cogLongitudinalPct / 100) * 270} y="75" fill="#1d4ed8" fontSize="10" fontWeight="700">
                  CoG ({stabilityReport.cogLongitudinalPct}%)
                </text>
              </svg>
              <label style={{ fontSize: 11, display: "block", marginTop: 6 }}>
                {tr("摩擦系数 μ", "Friction μ")}: <strong>{frictionCoeff}</strong>
                <input type="range" min={0.15} max={0.65} step={0.05} value={frictionCoeff} onChange={(e) => setFrictionCoeff(Number(e.target.value))} style={{ width: "100%" }} />
              </label>
              <p style={{ margin: "4px 0 0", fontSize: 11, color: "var(--muted, #64748b)" }}>
                {tr(stabilityReport.ctuDisclaimerZh, stabilityReport.ctuDisclaimerEn)}
              </p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ border: "1px solid var(--border, #e2e8f0)", borderRadius: 10, padding: 10, fontSize: 11 }}>
                <strong style={{ fontSize: 12 }}>{tr("6 大动态工况风险表", "6 Dynamic Transport Regimes")}</strong>
                <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                  {stabilityReport.regimes.map((r) => (
                    <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "3px 0", borderBottom: "1px solid var(--border, #f1f5f9)" }}>
                      <span><strong>{tr(r.labelZh, r.labelEn)}</strong> · {tr(r.checkFocusZh, r.checkFocusEn)}</span>
                      <span style={{ color: cellColor(r.status), fontWeight: 700, whiteSpace: "nowrap" }}>
                        {r.status === "safe" ? tr("通过", "Safe") : r.status === "warning" ? tr("注意", "Warn") : tr("需固缚", "Secure")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ border: "1px solid var(--border, #e2e8f0)", borderRadius: 10, padding: 10, fontSize: 11 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 12 }}>{tr("全球运输法规数据库", "Global Transport Regulations DB")}</strong>
                  <div style={{ display: "flex", gap: 4 }}>
                    <select value={regRegion} onChange={(e) => setRegRegion(e.target.value as typeof regRegion)} style={{ fontSize: 11, padding: "2px 4px" }}>
                      <option value="CN">中国 GB1589</option>
                      <option value="US">美国 FHWA</option>
                      <option value="EU">欧盟 96/53/EC</option>
                      <option value="GLOBAL">海运 SOLAS/IMDG</option>
                      <option value="UNVERIFIED_REGION">{tr("未收录地区(阻断)", "Unverified Region")}</option>
                    </select>
                    <select value={regMode} onChange={(e) => setRegMode(e.target.value as typeof regMode)} style={{ fontSize: 11, padding: "2px 4px" }}>
                      <option value="road">{tr("公路", "Road")}</option>
                      <option value="sea">{tr("海运", "Sea")}</option>
                      <option value="rail">{tr("铁路", "Rail")}</option>
                    </select>
                  </div>
                </div>
                <div style={{ color: regAudit.canIssueFormalConclusion ? "#16a34a" : "#dc2626", fontWeight: 700, marginBottom: 4 }}>
                  {tr(regAudit.statusZh, regAudit.statusEn)}
                </div>
                {regAudit.matchedRules.slice(0, 2).map((rule) => (
                  <div key={rule.id} style={{ color: "var(--muted, #475569)", marginTop: 2 }}>
                    • [{rule.version} · {rule.source} · {rule.effectiveDate}] {tr(rule.limitValueSummaryZh, rule.limitValueSummaryEn)}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Gap 5: Full Auto-Generated Cargo Securing Plan */}
          <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", background: "var(--surface-subtle, #f8fafc)", marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
              <strong style={{ fontSize: 13 }}>
                {tr("完整货物固缚方案自动生成 (绑带拉力分配 · 气袋 · 防滑垫 · 挡木 · 成本 · 固定顺序)", "Auto-Generated Cargo Securing Plan (Lashing Allocation · Airbags · Mats · Chocks · Cost · Sequence)")}
              </strong>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <select
                  aria-label={tr("固缚工况模式", "Securing Transport Mode")}
                  value={securingMode}
                  onChange={(e) => setSecuringMode(e.target.value as CtuTransportMode)}
                  style={{ fontSize: 11, padding: "3px 6px", borderRadius: 5, border: "1px solid var(--border, #cbd5e1)" }}
                >
                  <option value="sea-area-c">{tr("远洋海运 CTU Area C", "Ocean CTU Area C")}</option>
                  <option value="sea-area-b">{tr("近海海运 CTU Area B", "Coastal CTU Area B")}</option>
                  <option value="road">{tr("公路运输 CTU Road", "Road CTU")}</option>
                  <option value="rail">{tr("铁路运输 CTU Rail", "Rail CTU")}</option>
                </select>
                <strong style={{ fontSize: 12, color: "#16a34a" }}>
                  {tr("固缚耗材总计", "Total Securing Cost")}: ${securingPlan.totalMaterialCostUsd}
                </strong>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 10, fontSize: 11 }}>
              <div style={{ background: "#fff", padding: 10, borderRadius: 8, border: "1px solid var(--border, #e2e8f0)" }}>
                <strong>{tr("分区绑带拉力分配", "Zoned Lashing Tension Allocation")}</strong>
                {securingPlan.lashingZones.map((z) => (
                  <div key={z.zoneId} style={{ marginTop: 4, paddingBottom: 4, borderBottom: "1px solid #f1f5f9" }}>
                    <strong>{tr(z.zoneLabelZh, z.zoneLabelEn)}</strong>: {z.strapCount} {tr("条", "straps")} · {z.allocatedResidualDan} daN ({tr(z.lashingTypeZh, z.lashingTypeEn)})
                  </div>
                ))}
              </div>
              <div style={{ background: "#fff", padding: 10, borderRadius: 8, border: "1px solid var(--border, #e2e8f0)" }}>
                <strong>{tr("固缚材料与成本清单", "Securing Materials & Cost BOM")}</strong>
                {securingPlan.materials.map((m) => (
                  <div key={m.id} style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
                    <span>{tr(m.nameZh, m.nameEn)} × {m.qty}{tr(m.unitLabelZh, m.unitLabelEn)}</span>
                    <strong>${m.subtotalUsd}</strong>
                  </div>
                ))}
              </div>
              <div style={{ background: "#fff", padding: 10, borderRadius: 8, border: "1px solid var(--border, #e2e8f0)" }}>
                <strong>{tr("现场 5 步固定顺序", "5-Step Field Securing Sequence")}</strong>
                {securingPlan.securingSequence.map((st) => (
                  <div key={st.stepNo} style={{ marginTop: 3, color: "var(--muted, #475569)" }}>
                    {st.stepNo}. <strong>{tr(st.titleZh, st.titleEn)}</strong> — {tr(st.detailZh, st.detailEn)}
                  </div>
                ))}
              </div>
            </div>
            <p style={{ margin: "6px 0 0", fontSize: 11, color: "var(--muted, #64748b)" }}>
              {tr(securingPlan.disclaimerZh, securingPlan.disclaimerEn)}
            </p>
          </div>

          {/* Gap 7: Real Industrial 2x2 Heatmap Matrix with Real Rebalance Solver & Before/After Comparison */}
          <div style={{ borderTop: "1px solid var(--border, #e2e8f0)", paddingTop: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
              <strong style={{ fontSize: 13 }}>{tr("工业热力图 2×2 矩阵（点击色块定位与真实重平衡对比）", "Industrial 2x2 Heatmap Matrix (Inspect & Real Rebalance Compare)")}</strong>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="button small primary"
                  onClick={() =>
                    setRebalanceComparison(runHeatmapAutoRebalance(baseRequest, result, products))
                  }
                >
                  {tr("执行真实重平衡求解对比", "Run Real Rebalance & Compare")}
                </button>
                {rebalanceComparison && (
                  <button
                    type="button"
                    className="button small"
                    onClick={() => setRebalanceComparison(null)}
                  >
                    {tr("恢复原方案热力图", "Reset Baseline")}
                  </button>
                )}
              </div>
            </div>

            {rebalanceComparison && (
              <div style={{ padding: 10, borderRadius: 8, background: "#eff6ff", border: "1px solid #bfdbfe", fontSize: 12, marginBottom: 10 }}>
                <strong>{tr("重平衡前后实测对比：", "Real Rebalance Before vs After: ")}</strong>
                {tr(rebalanceComparison.strategyUsedZh, rebalanceComparison.strategyUsedEn)} ·{" "}
                {tr("地板峰值压力", "Peak Floor")}: {rebalanceComparison.beforePeakFloorKgM2} → <strong>{rebalanceComparison.afterPeakFloorKgM2} kg/m²</strong> ({rebalanceComparison.floorDeltaPct}%) ·{" "}
                {tr("重心偏移", "CoG Offset")}: {rebalanceComparison.beforeCogOffsetPct}% → <strong>{rebalanceComparison.afterCogOffsetPct}%</strong> ·{" "}
                <span style={{ color: rebalanceComparison.oraclePassed ? "#16a34a" : "#dc2626", fontWeight: 700 }}>
                  {rebalanceComparison.oraclePassed ? tr("Oracle 0 碰撞通过", "Oracle 0-Collision OK") : tr("未通过", "Failed")}
                </span>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
              {(
                [
                  { id: "floor", titleZh: "地板压力", titleEn: "Floor Pressure", unit: "kg/m²", grid: activeHeatmaps.floorLoad },
                  { id: "top", titleZh: "纸箱上压", titleEn: "Carton Top-Load", unit: "BCT %", grid: activeHeatmaps.topLoad },
                  { id: "stab", titleZh: "货物稳定性风险", titleEn: "Stability Risk", unit: "Risk", grid: activeHeatmaps.stability },
                  { id: "void", titleZh: "剩余空间", titleEn: "Remaining Space", unit: "%", grid: activeHeatmaps.supportArea },
                ] as const
              ).map((hm) => (
                <div key={hm.id} style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                    <strong>{tr(hm.titleZh, hm.titleEn)}</strong>
                    <span style={{ fontSize: 11, color: "var(--muted, #64748b)" }}>{hm.unit}</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${hm.grid.cols}, 1fr)`, gap: 4 }}>
                    {hm.grid.cells.map((cell, idx) => (
                      <button
                        key={idx}
                        type="button"
                        title={`${cell.value.toFixed(1)} ${hm.unit}`}
                        onClick={() => {
                          setSelectedHeatmapInfo({
                            title: tr(hm.titleZh, hm.titleEn),
                            row: cell.row + 1,
                            col: cell.col + 1,
                            value: Number(cell.value.toFixed(1)),
                            unit: hm.unit,
                            status: cell.status,
                          });
                        }}
                        style={{
                          height: 22,
                          borderRadius: 4,
                          border: "none",
                          background: cellColor(cell.status),
                          opacity: 0.9,
                          cursor: "pointer",
                        }}
                        aria-label={`${hm.titleEn} R${cell.row + 1}C${cell.col + 1} ${cell.value.toFixed(1)}`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {selectedHeatmapInfo && (
              <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: "var(--surface-subtle, #f8fafc)", border: "1px solid var(--border, #cbd5e1)", fontSize: 12 }}>
                <strong>{selectedHeatmapInfo.title}</strong> · {tr(`区域 R${selectedHeatmapInfo.row}C${selectedHeatmapInfo.col}`, `Zone R${selectedHeatmapInfo.row}C${selectedHeatmapInfo.col}`)} ·{" "}
                <strong>{selectedHeatmapInfo.value} {selectedHeatmapInfo.unit}</strong> ·{" "}
                {tr("建议：点击上方「执行真实重平衡求解对比」由重平衡引擎重新排布重货沉底并复核热力图。", "Suggestion: click 'Run Real Rebalance & Compare' above to re-solve heavy-bottom placement.")}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Executable AI Assistant, Anti-Hallucination Order Parser, FCL/LCL, SKU Profiles & Gap 9 All-11 Shipment Export Center */}
      {showTradeAndAi && (
        <section style={cardStyle} aria-label={tr("可执行 AI 助手、外贸成本决策与整套出货资料", "Executable AI, Trade Decisions & Shipment Kit")}>
          <h4 style={{ margin: "0 0 12px", fontSize: 15 }}>
            {tr("可执行 AI 装柜助手 · 防幻觉订单解析 · FCL/LCL 与 SKU 档案 · 11 类出货资料中心", "Executable AI · Order Parser · FCL/LCL & SKU DB · 11-Document Export Center")}
          </h4>

          <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", marginBottom: 12 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                type="text"
                value={aiCommand}
                onChange={(e) => setAiCommand(e.target.value)}
                aria-label={tr("AI 装柜指令", "AI Load Instruction")}
                style={{ flex: 1, minWidth: 200, padding: "7px 10px", borderRadius: 6, border: "1px solid var(--border, #cbd5e1)", fontSize: 12 }}
              />
              <button
                type="button"
                className="button small primary"
                onClick={() => setAiExecResult(executeAiLoadCommand(aiCommand, baseRequest, roiFreight))}
              >
                {tr("解析 → 真实求解 → 独立校验", "Parse → Solve → Verify")}
              </button>
            </div>
            {aiExecResult && (
              <div style={{ marginTop: 10, fontSize: 12 }}>
                <div style={{ fontWeight: 600 }}>{tr(aiExecResult.parsedSummaryZh, aiExecResult.parsedSummaryEn)}</div>
                <div style={{ color: "#16a34a", fontSize: 11, margin: "4px 0 8px" }}>
                  {tr(aiExecResult.oracleSummaryZh, aiExecResult.oracleSummaryEn)}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8 }}>
                  {aiExecResult.comparisons.map((row, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: 8,
                        borderRadius: 8,
                        border: idx === aiExecResult.recommendedIndex ? "1px solid #2563eb" : "1px solid var(--border, #e2e8f0)",
                        background: "var(--surface-subtle, #f8fafc)",
                      }}
                    >
                      <strong>{tr(row.labelZh, row.labelEn)}</strong>
                      <div>{row.loadedCount} {tr("箱", "pcs")} · {row.volumeUtilPct}% · {row.grossWeightKg}kg</div>
                      <div style={{ color: "#16a34a" }}>${row.estimatedFreightPerCartonUsd} / {tr("箱", "box")}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 12, marginBottom: 12 }}>
            <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", fontSize: 12 }}>
              <strong>{tr("订单资料识别与防幻觉门控", "Order Parser & Anti-Hallucination Gate")}</strong>
              <textarea
                rows={3}
                value={rawOrderText}
                onChange={(e) => setRawOrderText(e.target.value)}
                aria-label={tr("粘贴订单或装箱单文本", "Paste order or packing list text")}
                style={{ width: "100%", marginTop: 6, padding: 6, borderRadius: 6, border: "1px solid var(--border, #cbd5e1)", fontSize: 11, fontFamily: "ui-monospace, monospace" }}
              />
              <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                {parsedOrderRows.map((r) => (
                  <div key={r.rowIndex} style={{ fontSize: 11, padding: 6, borderRadius: 6, background: r.blockedReasonZh ? "#fef2f2" : "#f0fdf4", color: r.blockedReasonZh ? "#991b1b" : "#166534" }}>
                    <strong>{String(r.sku.value)}</strong>: {r.lengthMm.value ?? "?"}×{r.widthMm.value ?? "?"}×{r.heightMm.value ?? "?"}mm · {r.weightKg.value ?? "?"}kg · Qty {r.quantity.value ?? "?"}
                    {r.blockedReasonZh && <div>⚠ {tr(r.blockedReasonZh, r.blockedReasonEn ?? "")}</div>}
                  </div>
                ))}
              </div>
            </div>

            <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", fontSize: 12 }}>
              <strong>{tr("FCL vs LCL 决策与 SKU 物流档案", "FCL vs LCL Decision & SKU Profiles")}</strong>
              <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                <div>
                  {tr("推荐方式", "Recommended")}: <strong style={{ color: "#2563eb" }}>{fclLcl.recommendation}</strong> (
                  {tr(`预计省 $${fclLcl.savingsUsd}`, `Est. save $${fclLcl.savingsUsd}`)}) · MOQ: <strong>{fclLcl.economicMoqCartons} {tr("箱", "pcs")}</strong>
                </div>
                <div style={{ fontSize: 11, color: "var(--muted, #475569)" }}>
                  LCL ({fclLcl.totalCbm} m³): ${fclLcl.lclEstimatedCostUsd} vs FCL ({fclLcl.bestFclContainerName}): ${fclLcl.fclEstimatedCostUsd}
                </div>
                <div style={{ marginTop: 6, maxHeight: 110, overflowY: "auto" }}>
                  {skuProfiles.slice(0, 4).map((sp) => (
                    <div key={sp.sku} style={{ fontSize: 11, padding: "3px 0", borderBottom: "1px solid var(--border, #f1f5f9)" }}>
                      <strong>{sp.sku}</strong> ({sp.dimSummary}): 20GP={sp.cap20GP} / 40HQ={sp.cap40HQ} / 45HQ={sp.cap45HQ} · ${sp.unitFreight40HqUsd}/{tr("箱", "box")}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Gap 9: Complete 11-Document Shipment Export Center — ALL 11 ITEMS WIRED */}
          <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
              <strong style={{ fontSize: 13 }}>{tr("整套出货资料中心 (11 类标准文件全部真实导出)", "Complete 11-Document Shipment Export Center (All 11 Real Exports)")}</strong>
              {lastExportedDocId && (
                <span style={{ fontSize: 11, color: "#16a34a", fontWeight: 600 }}>
                  ✓ {tr(`已触发下载：${lastExportedDocId}`, `Downloaded: ${lastExportedDocId}`)}
                </span>
              )}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(185px, 1fr))", gap: 8 }}>
              {SHIPMENT_EXPORT_KIT_SPECS.map((doc) => (
                <div key={doc.id} style={{ padding: 10, borderRadius: 8, background: "var(--surface-subtle, #f8fafc)", border: "1px solid var(--border, #e2e8f0)", fontSize: 11, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 6 }}>
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, gap: 4 }}>
                      <span>{tr(doc.titleZh, doc.titleEn)}</span>
                      <span style={{ color: "#2563eb" }}>{doc.format}</span>
                    </div>
                    <div style={{ color: "var(--muted, #64748b)", marginTop: 3 }}>{tr(doc.descriptionZh, doc.descriptionEn)}</div>
                  </div>
                  <button
                    type="button"
                    className="button small"
                    onClick={() => handleExportShipmentDoc(doc.id)}
                    style={{ width: "100%", fontSize: 11 }}
                  >
                    {tr(`导出 ${doc.format}`, `Export ${doc.format}`)}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Commercial Pricing (Fully Localized for 14 Languages), Privacy Mode, 12 SEO Tools, /benchmarks Link & Honest Ledger */}
      {showCommercial && (
        <section style={cardStyle} aria-label={tr("商业化定价、隐私模式、基准中心与版本透明台账", "Pricing, Privacy Mode, Benchmarks & Ledger")}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            <h4 style={{ margin: 0, fontSize: 15 }}>
              {tr("商业化版本阶梯 · 纯本地隐私模式 · 12 免费工具矩阵与公开基准中心", "SaaS Pricing Tiers · Local Privacy Mode · 12 SEO Tools & Public Benchmarks")}
            </h4>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <Link href="/benchmarks" className="button small primary" style={{ textDecoration: "none" }}>
                {tr("打开公开基准中心 (/benchmarks) →", "Open Benchmark Center (/benchmarks) →")}
              </Link>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 99, border: "1px solid var(--border, #cbd5e1)" }}>
                <input type="checkbox" checked={localPrivacy} onChange={togglePrivacy} />
                {tr("纯本地隐私模式（禁止上传订单数据）", "Local-Only Privacy Mode (No Cloud Upload)")}
              </label>
            </div>
          </div>

          {/* 4-Tier SaaS Pricing Cards — Fully Localized across all 14 languages */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))", gap: 10, marginBottom: 14 }}>
            {[
              {
                tier: tr("FREE 免费版", "FREE"),
                price: "$0",
                items: [
                  tr("基础装柜计算", "Core container loading"),
                  tr("标准 3D 预览", "Standard 3D preview"),
                  tr("本地项目保存", "Local project saving"),
                  tr("基础导出", "Basic exports"),
                ],
              },
              {
                tier: tr("PRO 专业版", "PRO"),
                price: tr("$19 / 月", "$19 / mo"),
                items: [
                  tr("6 路异构高级引擎", "6-solver hybrid engine"),
                  tr("多箱套装与打托", "Multi-box kits & pallets"),
                  tr("11 类专业出货报告", "11 shipment reports"),
                  tr("云端项目管理", "Cloud project sync"),
                ],
              },
              {
                tier: tr("BUSINESS 企业团队版", "BUSINESS"),
                price: tr("$79 / 月起", "From $79 / mo"),
                items: [
                  tr("团队共享工作区", "Shared team workspace"),
                  tr("产品与包装数据库", "SKU & packaging DB"),
                  tr("审批与版本管理", "Approvals & versioning"),
                  tr("高级成本优化", "Advanced freight ROI"),
                ],
              },
              {
                tier: tr("ENTERPRISE 企业定制版", "ENTERPRISE"),
                price: tr("定制报价", "Custom Quote"),
                items: [
                  tr("ERP / WMS / TMS 对接", "ERP / WMS / TMS integration"),
                  tr("私有化部署", "Private deployment"),
                  tr("API 与 SDK / MCP", "API, SDK & MCP"),
                  tr("企业级技术支持", "Dedicated SLA support"),
                ],
              },
            ].map((p) => (
              <div key={p.tier} style={{ padding: 14, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)" }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b" }}>{p.tier}</div>
                <div style={{ fontSize: 22, fontWeight: 800, margin: "4px 0 8px" }}>{p.price}</div>
                <ul style={{ margin: 0, paddingInlineStart: 16, fontSize: 12, color: "var(--muted, #475569)" }}>
                  {p.items.map((it) => (
                    <li key={it}>{it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p style={{ margin: "0 0 14px", fontSize: 11, color: "var(--muted, #64748b)" }}>
            {tr("说明：以上为建议测试的初始商业化定价阶梯，并非当前已强制扣费的上线标准。", "Note: Indicative SaaS pricing tiers for commercial evaluation; no live payment is charged in local mode.")}
          </p>

          {/* 12 Free SEO Tools Matrix Link Strip */}
          <div style={{ padding: 12, borderRadius: 10, background: "var(--surface-subtle, #f8fafc)", border: "1px solid var(--border, #e2e8f0)", marginBottom: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
              <strong style={{ fontSize: 13 }}>{tr("全球装柜 12 个独立 SEO 免费工具矩阵", "Global 12-Tool Free SEO Matrix")}</strong>
              <Link href="/tools" style={{ fontSize: 12, color: "#2563eb", fontWeight: 600 }}>
                {tr("打开全部 12 工具 →", "Open All 12 Tools →")}
              </Link>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 6 }}>
              {GLOBAL_SEO_TOOLS.map((tool) => (
                <Link
                  key={tool.slug}
                  href={`/tools/${tool.slug}`}
                  style={{
                    padding: "6px 8px",
                    borderRadius: 6,
                    border: "1px solid var(--border, #e2e8f0)",
                    background: "var(--surface, #fff)",
                    color: "inherit",
                    textDecoration: "none",
                    fontSize: 11,
                    fontWeight: 500,
                  }}
                >
                  {tr(tool.titleZh, tool.titleEn)}
                </Link>
              ))}
            </div>
          </div>

          {/* Honest Release & Ledger Transparency Card */}
          <div style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border, #e2e8f0)", fontSize: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, flexWrap: "wrap", gap: 6 }}>
              <strong>{tr("功能落地与外部边界透明台账", "Transparent Implementation & External Boundary Ledger")}</strong>
              <span style={{ fontSize: 11, color: "var(--muted, #64748b)" }}>
                v{BUILD_METADATA.appVersion} · {BUILD_METADATA.gitCommitRef}
              </span>
            </div>
            <div style={{ display: "flex", height: 10, borderRadius: 99, overflow: "hidden", marginBottom: 8 }}>
              <div style={{ width: `${(BUILD_METADATA.ledgerSummary.coreVerifiedCount / BUILD_METADATA.ledgerSummary.totalDirections) * 100}%`, background: "#10b981" }} />
              <div style={{ width: `${(BUILD_METADATA.ledgerSummary.partialExternalCount / BUILD_METADATA.ledgerSummary.totalDirections) * 100}%`, background: "#f59e0b" }} />
            </div>
            <div style={{ display: "flex", gap: 16, fontSize: 11, marginBottom: 6, flexWrap: "wrap" }}>
              <span><strong style={{ color: "#10b981" }}>●</strong> {tr(`软件内核已完成 ${BUILD_METADATA.ledgerSummary.coreVerifiedCount}`, `Core Verified ${BUILD_METADATA.ledgerSummary.coreVerifiedCount}`)}</span>
              <span><strong style={{ color: "#f59e0b" }}>●</strong> {tr(`外部硬件/实厂/商用凭据边界 ${BUILD_METADATA.ledgerSummary.partialExternalCount}`, `External Hardware/Live Boundaries ${BUILD_METADATA.ledgerSummary.partialExternalCount}`)}</span>
            </div>
            <div style={{ fontSize: 11, color: "var(--muted, #64748b)" }}>
              {tr(BUILD_METADATA.ledgerSummary.noteZh, BUILD_METADATA.ledgerSummary.noteEn)}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

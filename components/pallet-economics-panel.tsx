"use client";
import { useMemo, useState } from "react";
import {
  compareEconomicPalletPlans,
  type EconomicPalletOption,
} from "../lib/packing/pallet-economics-optimizer";
import {
  buildCtuSecuringPlan,
  type TransportMode,
} from "../lib/packing/ctu-securing-planner";
import {
  buildWarehouseExecutionPlan,
  exportWarehouseExecutionCsv,
} from "../lib/packing/warehouse-execution";
import type { ContainerSpec, PackingResult, ProductInput } from "../lib/packing/types";
import { tr, useLanguage } from "./language";

export interface PalletEconomicsPanelProps {
  plan: PackingResult;
  products: readonly ProductInput[];
  container: ContainerSpec;
  clearanceMm?: number;
}

const PATTERN_LABEL: Record<string, [string, string]> = {
  column: ["齐列码放", "Column"],
  interlock: ["交错互锁", "Interlock"],
  brick: ["砖砌咬合", "Brick"],
  pinwheel: ["风车互锁", "Pinwheel"],
};

export function PalletEconomicsPanel({
  plan,
  products,
  container,
  clearanceMm = 10,
}: PalletEconomicsPanelProps) {
  useLanguage();
  const [activeTab, setActiveTab] = useState<"economics" | "ctu" | "sop">("economics");
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id ?? "");
  const [freightUsd, setFreightUsd] = useState<number>(3500);
  const [transportMode, setTransportMode] = useState<TransportMode>("sea");

  const targetProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? products[0],
    [products, selectedProductId],
  );

  const palletOptions: EconomicPalletOption[] = useMemo(() => {
    if (!targetProduct) return [];
    return compareEconomicPalletPlans(targetProduct, container, {
      clearanceMm,
      containerFreightUsd: freightUsd,
    });
  }, [targetProduct, container, clearanceMm, freightUsd]);

  const ctuPlan = useMemo(
    () => buildCtuSecuringPlan(plan, { mode: transportMode }),
    [plan, transportMode],
  );

  const sopPlan = useMemo(
    () => buildWarehouseExecutionPlan(plan, products),
    [plan, products],
  );

  const downloadSopCsv = () => {
    const csv = "\uFEFF" + exportWarehouseExecutionCsv(sopPlan);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cargofit-warehouse-sop-${plan.id.slice(0, 8)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section
      className="panel pallet-economics-panel"
      data-testid="pallet-economics-panel"
      style={{ display: "grid", gap: 10, padding: "12px 14px", borderRadius: 10 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div>
          <h4 style={{ margin: 0, fontSize: 14 }}>
            {tr("托盘经济性、CTU Code 固定与仓库执行 SOP", "Pallet Economics, CTU Securing & Warehouse SOP")}
          </h4>
          <p style={{ margin: "2px 0 0", fontSize: 12, opacity: 0.78 }}>
            {tr("对比多规格托盘与码放花型，生成固定辅材清单与分步装柜作业单。", "Compare pallet standards & patterns, CTU Code securing BOM, and step-by-step warehouse SOP.")}
          </p>
        </div>
        <div role="tablist" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "economics"}
            className={`button small ${activeTab === "economics" ? "primary" : "ghost"}`}
            onClick={() => setActiveTab("economics")}
          >
            {tr("托盘经济性", "Pallet Economics")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "ctu"}
            className={`button small ${activeTab === "ctu" ? "primary" : "ghost"}`}
            onClick={() => setActiveTab("ctu")}
          >
            {tr("CTU 固定辅材", "CTU Securing")} ({ctuPlan.materials.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "sop"}
            className={`button small ${activeTab === "sop" ? "primary" : "ghost"}`}
            onClick={() => setActiveTab("sop")}
          >
            {tr("仓库执行 SOP", "Warehouse SOP")} ({sopPlan.steps.length})
          </button>
        </div>
      </div>

      {activeTab === "economics" && (
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", fontSize: 12 }}>
            {products.length > 1 && (
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span>{tr("评估 SKU", "SKU")}</span>
                <select
                  value={targetProduct?.id ?? ""}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  style={{ height: 28, fontSize: 12 }}
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} ({p.length}×{p.width}×{p.height} mm)
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span>{tr("整柜海运费 (USD)", "Container Freight (USD)")}</span>
              <input
                type="number"
                min={100}
                step={100}
                value={freightUsd}
                onChange={(e) => setFreightUsd(Math.max(100, Number(e.target.value) || 3500))}
                style={{ width: 92, height: 28, fontSize: 12, padding: "0 6px" }}
              />
            </label>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--line, #dce5ec)", textAlign: "left" }}>
                  <th style={{ padding: "6px 8px" }}>{tr("托盘规格", "Pallet Spec")}</th>
                  <th style={{ padding: "6px 8px" }}>{tr("最优花型", "Best Pattern")}</th>
                  <th style={{ padding: "6px 8px" }}>{tr("每托箱数", "Cartons/Pallet")}</th>
                  <th style={{ padding: "6px 8px" }}>{tr("整柜托数", "Pallets/Ctr")}</th>
                  <th style={{ padding: "6px 8px" }}>{tr("整柜总箱数", "Total Cartons")}</th>
                  <th style={{ padding: "6px 8px" }}>{tr("单箱综合成本", "Cost/Carton")}</th>
                  <th style={{ padding: "6px 8px" }}>{tr("载重校核", "Ratings")}</th>
                </tr>
              </thead>
              <tbody>
                {palletOptions.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ padding: "10px 8px", opacity: 0.8 }}>
                      {tr("当前 SKU 尺寸超出常规标准托盘，建议采用定制托盘或散箱直装。", "Current SKU exceeds standard pallet footprint; consider custom pallets or direct loading.")}
                    </td>
                  </tr>
                )}
                {palletOptions.map((opt) => {
                  const pat = PATTERN_LABEL[opt.bestPattern.pattern] ?? [opt.bestPattern.pattern, opt.bestPattern.pattern];
                  return (
                    <tr key={opt.spec.id} style={{ borderBottom: "1px solid rgba(148,163,184,0.2)" }}>
                      <td style={{ padding: "6px 8px", fontWeight: 600 }}>{opt.spec.name}</td>
                      <td style={{ padding: "6px 8px" }}>{tr(pat[0], pat[1])} ({opt.bestPattern.stabilityScore})</td>
                      <td style={{ padding: "6px 8px" }}>{opt.cartonsPerPallet} ({opt.layersPerPallet}{tr("层", "L")})</td>
                      <td style={{ padding: "6px 8px" }}>{opt.palletsPerContainer}</td>
                      <td style={{ padding: "6px 8px", fontWeight: 600 }}>{opt.totalCartonsPerContainer}</td>
                      <td style={{ padding: "6px 8px" }}>${opt.costPerCartonUsd.toFixed(2)}</td>
                      <td style={{ padding: "6px 8px", color: opt.allChecksPassed ? "#0f766e" : "#b45309" }}>
                        {opt.allChecksPassed ? tr("通过", "Pass") : tr("需复核", "Check")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "ctu" && (
        <div style={{ display: "grid", gap: 8, fontSize: 12 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span>{tr("运输方式", "Transport mode")}:</span>
            {(["sea", "road", "rail"] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`button small ${transportMode === m ? "primary" : "ghost"}`}
                onClick={() => setTransportMode(m)}
              >
                {m === "sea" ? tr("海运 (CTU Sea)", "Sea") : m === "road" ? tr("公路 (Road)", "Road") : tr("铁路 (Rail)", "Rail")}
              </button>
            ))}
            <span style={{ opacity: 0.85 }}>
              {tr("纵向约束需求", "Longitudinal")}: <strong>{ctuPlan.requiredLongitudinalRestraintKn} kN</strong> ·{" "}
              {tr("横向约束需求", "Transverse")}: <strong>{ctuPlan.requiredTransverseRestraintKn} kN</strong>
            </span>
          </div>
          <p style={{ margin: 0, padding: "6px 8px", borderRadius: 6, background: "rgba(254,243,199,0.55)", color: "#78350f" }}>
            {ctuPlan.complianceNoticeZh}
          </p>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--line, #dce5ec)", textAlign: "left" }}>
                  <th style={{ padding: "6px 8px" }}>{tr("辅材名称", "Material")}</th>
                  <th style={{ padding: "6px 8px" }}>{tr("推荐规格", "Spec")}</th>
                  <th style={{ padding: "6px 8px" }}>{tr("建议用量", "Qty")}</th>
                  <th style={{ padding: "6px 8px" }}>{tr("工程依据", "Engineering Reason")}</th>
                </tr>
              </thead>
              <tbody>
                {ctuPlan.materials.map((item) => (
                  <tr key={item.id} style={{ borderBottom: "1px solid rgba(148,163,184,0.2)" }}>
                    <td style={{ padding: "6px 8px", fontWeight: 600 }}>{tr(item.nameZh, item.nameEn)}</td>
                    <td style={{ padding: "6px 8px" }}>{item.spec}</td>
                    <td style={{ padding: "6px 8px", fontWeight: 600 }}>{item.quantity} {item.unit}</td>
                    <td style={{ padding: "6px 8px" }}>{item.reasonZh}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "sop" && (
        <div style={{ display: "grid", gap: 8, fontSize: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span>
              {tr("预计装柜耗时", "Est. duration")}: <strong>{sopPlan.estimatedMinutes} min</strong> ·{" "}
              {tr("叉车作业", "Forklift trips")}: <strong>{sopPlan.forkliftTrips}</strong> ·{" "}
              {tr("双人抬举", "2-person lifts")}: <strong>{sopPlan.twoPersonLifts}</strong> ·{" "}
              {tr("单人码放", "Manual lifts")}: <strong>{sopPlan.manualLifts}</strong>
            </span>
            <button type="button" className="button small" onClick={downloadSopCsv}>
              {tr("导出仓库执行 CSV", "Export SOP CSV")}
            </button>
          </div>
          <ol style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>
            {sopPlan.steps.slice(0, 12).map((step) => (
              <li key={step.scanCode}>
                {tr(step.instructionZh, step.instructionEn)}{" "}
                <code style={{ fontSize: 11, opacity: 0.78 }}>{step.scanCode}</code>
              </li>
            ))}
          </ol>
          {sopPlan.steps.length > 12 && (
            <p style={{ margin: 0, opacity: 0.75 }}>
              {tr(`共 ${sopPlan.steps.length} 个执行批次，完整明细请点击上方「导出仓库执行 CSV」。`, `${sopPlan.steps.length} total steps; export CSV for full list.`)}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

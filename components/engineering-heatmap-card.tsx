"use client";
import { useMemo, useState } from "react";
import { useLanguage } from "./language";
import { heatmapCellDisplay } from "../lib/packing/ui-heatmap-cell";
import {
  computeEngineeringHeatmaps,
  type EngineeringHeatmapKind,
  type HeatmapCell,
} from "../lib/packing/engineering-heatmaps";
import type { PackingResult, ProductInput } from "../lib/packing/types";

const HEATMAP_TABS: Array<{
  id: EngineeringHeatmapKind;
  zh: string;
  en: string;
  descZh: string;
  descEn: string;
}> = [
  {
    id: "floorLoad",
    zh: "地板载荷分布",
    en: "Floor Load",
    descZh: "按柜内真实箱位与重量统计每格地板面载 (kg/m²)。",
    descEn: "Floor pressure (kg/m²) computed directly from placed box weights.",
  },
  {
    id: "topLoad",
    zh: "顶面承压比",
    en: "Top-Load Ratio",
    descZh: "检验底层箱体实际承载与纸箱最大承压比；缺承压数据时灰色标示未核验。",
    descEn: "Actual stack load vs carton bearing limit; gray cells denote unverified limits.",
  },
  {
    id: "supportArea",
    zh: "底面承托率",
    en: "Support Area",
    descZh: "核查各区域箱体底面实际承托百分比，定位悬空或弱承托风险。",
    descEn: "Bottom support percentage across zones to locate overhang risk.",
  },
  {
    id: "stability",
    zh: "高宽稳定性",
    en: "Stability",
    descZh: "统计堆叠高宽比与重心倾覆风险，红色表示高长细比区域。",
    descEn: "Stack slenderness & tipping risk across container zones.",
  },
];

export function EngineeringHeatmapCard({
  plan,
  products,
  tr,
}: {
  plan: PackingResult;
  products: readonly ProductInput[];
  tr: (zh: string, en?: string) => string;
}) {
  const language = useLanguage();
  const [kind, setKind] = useState<EngineeringHeatmapKind>("floorLoad");
  const [selectedCell, setSelectedCell] = useState<HeatmapCell | null>(null);

  const bundle = useMemo(() => computeEngineeringHeatmaps(plan, products, 10, 4), [plan, products]);
  const grid = bundle[kind];
  const meta = HEATMAP_TABS.find((t) => t.id === kind) ?? HEATMAP_TABS[0];

  return (
    <section
      className="v1-panel"
      id="review-heatmap"
      data-testid="engineering-heatmap-card"
      aria-label={tr("工程热力图", "Engineering Heatmap")}
      style={{ marginTop: 0 }}
    >
      <div className="v1-panel-head" style={{ flexWrap: "wrap", gap: 8 }}>
        <div>
          <h3 style={{ margin: 0 }}>{tr("工程热力图（真实坐标与重量驱动）", "Engineering Heatmap (Coordinate & Weight Driven)")}</h3>
          <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--text-muted, #64748b)" }}>
            {tr(meta.descZh, meta.descEn)}
          </p>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {HEATMAP_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`heatmap-tab-${t.id}`}
              className={`button small ${kind === t.id ? "primary" : "ghost"}`}
              onClick={() => {
                setKind(t.id);
                setSelectedCell(null);
              }}
            >
              {tr(t.zh, t.en)}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12, marginBottom: 10, fontVariantNumeric: "tabular-nums" }}>
        <span>{tr("峰值", "Peak")}: <strong>{grid.maxValue.toFixed(1)} {grid.unit}</strong></span>
        <span>{tr("高风险格", "High Risk")}: <strong style={{ color: grid.highRiskCount > 0 ? "#dc2626" : "#15803d" }}>{grid.highRiskCount}</strong></span>
        <span>{tr("未核验格", "Unverified")}: <strong style={{ color: grid.unverifiedCount > 0 ? "#64748b" : "#15803d" }}>{grid.unverifiedCount}</strong></span>
        <span style={{ opacity: 0.78 }}>
          <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: "#2b8d83", marginRight: 4 }} />{tr("正常", "Safe")}
          <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: "#e4b649", margin: "0 4px 0 10px" }} />{tr("预警", "Caution")}
          <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: "#dc2626", margin: "0 4px 0 10px" }} />{tr("高风险", "High")}
          <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: "#64748b", margin: "0 4px 0 10px" }} />{tr("未核验", "Unverified")}
        </span>
      </div>

      <div
        data-testid="engineering-heatmap-grid"
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))`,
          gap: 4,
          padding: 8,
          borderRadius: 8,
          background: "rgba(15,23,42,0.04)",
          border: "1px solid rgba(148,163,184,0.28)",
        }}
      >
        {grid.cells.map((cell) => {
          const isSelected = selectedCell?.col === cell.col && selectedCell?.row === cell.row;
          return (
            <button
              key={`${cell.row}-${cell.col}`}
              type="button"
              onClick={() => setSelectedCell(cell)}
              title={heatmapCellDisplay(cell,language)}
              aria-label={heatmapCellDisplay(cell,language)}
              aria-pressed={isSelected}
              style={{
                height: 36,
                borderRadius: 5,
                border: isSelected ? "2px solid #0f172a" : "1px solid rgba(255,255,255,0.25)",
                background: cell.color,
                color: cell.status === "empty" ? "#475569" : "#ffffff",
                fontSize: 10,
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
                cursor: "pointer",
                padding: 2,
              }}
            >
              {cell.status === "empty" ? "—" : cell.value.toFixed(0)}
            </button>
          );
        })}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-muted, #64748b)", marginTop: 6 }}>
        <span>← {tr("柜头 (X=0)", "Nose (X=0)")}</span>
        <span>
          {selectedCell
            ? <bdi>{heatmapCellDisplay(selectedCell,language)}</bdi>
            : tr("点击任意热力格查看该区数值与核验状态", "Click any cell to inspect zone value & verification status")}
        </span>
        <span>{tr("柜门 (X=L)", "Door (X=L)")} →</span>
      </div>
    </section>
  );
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { GLOBAL_SEO_TOOLS, type SeoToolDefinition } from "../lib/packing/seo-tools-engine";
import { PublicSiteFooter, PublicSiteHeader } from "./public-site-chrome";
import { tr, useLanguage } from "./language";

export { SeoToolInteractiveClient } from "./seo-tool-calculator";

type CategoryFilter = "all" | "container" | "pallet" | "packaging" | "cost" | "compliance";

const CATEGORY_TABS: Array<{ id: CategoryFilter; zh: string; en: string }> = [
  { id: "all", zh: "全部 12 工具", en: "All 12 Tools" },
  { id: "container", zh: "装柜空间", en: "Container" },
  { id: "pallet", zh: "托盘码垛", en: "Pallet" },
  { id: "packaging", zh: "包装 / 唛头 / 刀模", en: "Packaging & Marks" },
  { id: "cost", zh: "CBM / 运费 / 单位", en: "CBM & Cost" },
  { id: "compliance", zh: "VGM / 轴荷合规", en: "Compliance" },
];

function ToolMiniGraphic({ iconName }: { iconName: SeoToolDefinition["iconName"] }) {
  const stroke = "#0f766e";
  const soft = "#ccfbf1";
  switch (iconName) {
    case "box":
      return (
        <svg viewBox="0 0 80 42" width="80" height="42" aria-hidden="true">
          <rect x="6" y="6" width="68" height="30" rx="3" fill="#f0fdfa" stroke={stroke} strokeWidth="1.6" />
          <rect x="11" y="11" width="16" height="10" fill={soft} stroke={stroke} strokeWidth="1" />
          <rect x="29" y="11" width="16" height="10" fill={soft} stroke={stroke} strokeWidth="1" />
          <rect x="47" y="11" width="16" height="10" fill={soft} stroke={stroke} strokeWidth="1" />
          <rect x="11" y="23" width="16" height="9" fill="#99f6e4" stroke={stroke} strokeWidth="1" />
          <rect x="29" y="23" width="16" height="9" fill="#99f6e4" stroke={stroke} strokeWidth="1" />
        </svg>
      );
    case "layers":
      return (
        <svg viewBox="0 0 80 42" width="80" height="42" aria-hidden="true">
          <rect x="12" y="31" width="56" height="5" rx="1" fill="#b45309" />
          <rect x="16" y="20" width="22" height="10" fill={soft} stroke={stroke} strokeWidth="1.2" />
          <rect x="40" y="20" width="24" height="10" fill={soft} stroke={stroke} strokeWidth="1.2" />
          <rect x="16" y="9" width="22" height="10" fill="#99f6e4" stroke={stroke} strokeWidth="1.2" />
          <rect x="40" y="9" width="24" height="10" fill="#99f6e4" stroke={stroke} strokeWidth="1.2" />
        </svg>
      );
    case "truck":
      return (
        <svg viewBox="0 0 80 42" width="80" height="42" aria-hidden="true">
          <rect x="6" y="15" width="16" height="14" rx="2" fill="#334155" />
          <rect x="24" y="8" width="48" height="21" rx="2" fill="#f0fdfa" stroke={stroke} strokeWidth="1.5" />
          <circle cx="14" cy="32" r="4" fill="#0f172a" />
          <circle cx="32" cy="32" r="4" fill="#0f172a" />
          <circle cx="62" cy="32" r="4" fill="#0f172a" />
          <line x1="48" y1="6" x2="48" y2="30" stroke="#dc2626" strokeDasharray="2 2" strokeWidth="1.4" />
        </svg>
      );
    case "scissors":
      return (
        <svg viewBox="0 0 80 42" width="80" height="42" aria-hidden="true">
          <rect x="14" y="12" width="52" height="18" fill="#fef3c7" stroke="#b45309" strokeWidth="1.2" />
          <line x1="27" y1="6" x2="27" y2="36" stroke="#2563eb" strokeDasharray="3 2" strokeWidth="1.2" />
          <line x1="40" y1="6" x2="40" y2="36" stroke="#2563eb" strokeDasharray="3 2" strokeWidth="1.2" />
          <line x1="53" y1="6" x2="53" y2="36" stroke="#2563eb" strokeDasharray="3 2" strokeWidth="1.2" />
          <rect x="14" y="6" width="52" height="6" fill="none" stroke="#dc2626" strokeWidth="1.2" />
          <rect x="14" y="30" width="52" height="6" fill="none" stroke="#dc2626" strokeWidth="1.2" />
        </svg>
      );
    case "tag":
      return (
        <svg viewBox="0 0 80 42" width="80" height="42" aria-hidden="true">
          <rect x="10" y="6" width="60" height="30" rx="3" fill="#ffffff" stroke={stroke} strokeWidth="1.5" />
          <rect x="16" y="12" width="22" height="4" fill="#0f172a" />
          <rect x="16" y="19" width="30" height="3" fill="#64748b" />
          <rect x="52" y="12" width="12" height="12" fill="#0f172a" />
          <rect x="16" y="26" width="48" height="4" fill={soft} />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 80 42" width="80" height="42" aria-hidden="true">
          <rect x="10" y="8" width="60" height="26" rx="4" fill="#f0fdfa" stroke={stroke} strokeWidth="1.4" />
          <rect x="16" y="22" width="12" height="8" fill={stroke} />
          <rect x="33" y="16" width="12" height="14" fill="#14b8a6" />
          <rect x="50" y="12" width="14" height="18" fill="#0284c7" />
        </svg>
      );
  }
}

export function SeoToolsDirectoryClient() {
  useLanguage();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOBAL_SEO_TOOLS.filter((tool) => {
      if (category !== "all" && tool.category !== category) return false;
      if (!q) return true;
      return (
        tool.titleZh.toLowerCase().includes(q) ||
        tool.titleEn.toLowerCase().includes(q) ||
        tool.shortDescZh.toLowerCase().includes(q) ||
        tool.shortDescEn.toLowerCase().includes(q) ||
        tool.slug.includes(q)
      );
    });
  }, [query, category]);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f8fafc", color: "#0f172a" }}>
      <PublicSiteHeader />

      <main style={{ flex: 1, maxWidth: 1200, width: "100%", margin: "0 auto", padding: "40px 20px 72px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16, marginBottom: 24 }}>
          <div style={{ maxWidth: 680 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#0f766e", letterSpacing: "0.08em", textTransform: "uppercase" }}>
              CARGOFIT TOOLS MATRIX · 12 FREE ENGINEERING CALCULATORS
            </span>
            <h1 style={{ margin: "6px 0 10px", fontSize: "clamp(26px, 4vw, 38px)", letterSpacing: "-0.02em" }}>
              {tr("全球外贸装柜免费工具矩阵", "Global Export & Container Free Calculators")}
            </h1>
            <p style={{ margin: 0, color: "#475569", fontSize: 15, lineHeight: 1.6 }}>
              {tr(
                "12 个独立领域计算与制版工具，均内置门洞/负值边界保护、交互示意图与 CSV/SVG/DXF 导出，支持带参数一键导入 3D 装柜工作台。",
                "12 dedicated logistics & packaging calculators with door/bound guards, live diagrams, CSV/SVG/DXF export, and real parameter transfer to the 3D workbench.",
              )}
            </p>
          </div>
          <Link
            href="/app"
            style={{
              background: "#0f766e",
              color: "#ffffff",
              padding: "11px 20px",
              borderRadius: 9,
              textDecoration: "none",
              fontWeight: 700,
              fontSize: 14,
              whiteSpace: "nowrap",
            }}
          >
            {tr("进入 CargoFit 3D 工作台 →", "Open CargoFit 3D Workbench →")}
          </Link>
        </div>

        {/* Search & Category Filter Bar */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            alignItems: "center",
            justifyContent: "space-between",
            padding: 14,
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: 12,
            marginBottom: 24,
          }}
        >
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={tr("搜索免费工具", "Search free tools")}
            placeholder={tr("搜索工具名称或关键词（如 CBM、托盘、轴荷、唛头、刀模…）", "Search calculators (e.g. CBM, pallet, axle, mark, FEFCO)...")}
            style={{
              flex: "1 1 240px",
              minWidth: 0,
              padding: "9px 12px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 14,
            }}
          />
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} role="tablist" aria-label={tr("工具分类", "Tool categories")}>
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(tab.id)}
                  style={{
                    padding: "7px 12px",
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: active ? 700 : 500,
                    cursor: "pointer",
                    border: active ? "1px solid #0f766e" : "1px solid #e2e8f0",
                    background: active ? "#e6f4f0" : "#ffffff",
                    color: active ? "#0f766e" : "#475569",
                  }}
                >
                  {tr(tab.zh, tab.en)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tool Cards Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 275px), 1fr))", gap: 16 }}>
          {filtered.map((tool) => {
            const globalIndex = GLOBAL_SEO_TOOLS.findIndex((t) => t.slug === tool.slug) + 1;
            return (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  padding: 20,
                  borderRadius: 14,
                  border: "1px solid #e2e8f0",
                  background: "#ffffff",
                  color: "#0f172a",
                  textDecoration: "none",
                  boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span
                    style={{
                      padding: "3px 8px",
                      borderRadius: 6,
                      background: "#e6f4f0",
                      color: "#0f766e",
                      fontWeight: 800,
                      fontSize: 12,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    T{String(globalIndex).padStart(2, "0")}
                  </span>
                  <ToolMiniGraphic iconName={tool.iconName} />
                </div>
                <div>
                  <strong style={{ fontSize: 16, display: "block" }}>{tr(tool.titleZh, tool.titleEn)}</strong>
                  <span style={{ fontSize: 12, color: "#0f766e", fontWeight: 600 }}>{tool.titleEn}</span>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: "#475569", lineHeight: 1.55, flex: 1 }}>
                  {tr(tool.shortDescZh, tool.shortDescEn)}
                </p>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#0f766e", paddingTop: 6, borderTop: "1px solid #f1f5f9" }}>
                  {tr("打开工具并测算 →", "Open calculator →")}
                </div>
              </Link>
            );
          })}
        </div>

        {filtered.length === 0 && (
          <div style={{ textAlign: "center", padding: 48, color: "#64748b" }}>
            {tr("未找到匹配工具，请尝试清空搜索词或切换分类。", "No matching calculators found. Try clearing your search.")}
          </div>
        )}
      </main>

      <PublicSiteFooter />
    </div>
  );
}

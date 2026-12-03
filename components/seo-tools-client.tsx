"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { GLOBAL_SEO_TOOLS, type SeoToolDefinition } from "../lib/packing/seo-tools-engine";
import { PublicSiteFooter, PublicSiteHeader } from "./public-site-chrome";
import { tr, useLanguage } from "./language";

export { SeoToolInteractiveClient } from "./seo-tool-calculator";

type CategoryFilter = "all" | "packaging" | "loading" | "cost" | "compliance";

const CATEGORY_TABS: Array<{ id: CategoryFilter; zh: string; en: string }> = [
  { id: "all", zh: "全部 12 项任务工具", en: "All 12 Task Tools" },
  { id: "packaging", zh: "专业包装工作室 (T06/T10/T11)", en: "Packaging Studios (T06/T10/T11)" },
  { id: "loading", zh: "装柜与码托", en: "Loading & Pallets" },
  { id: "cost", zh: "成本、体积与换算", en: "Cost, CBM & Units" },
  { id: "compliance", zh: "VGM 与轴荷合规", en: "VGM & Axle Compliance" },
];

const FEATURED_SLUGS = new Set([
  "carton-box-designer",
  "shipping-mark-generator",
  "packaging-size-optimizer",
]);

function taskGroupOf(tool: SeoToolDefinition): Exclude<CategoryFilter, "all"> {
  if (FEATURED_SLUGS.has(tool.slug)) return "packaging";
  if (
    tool.slug === "container-load-calculator" ||
    tool.slug === "pallet-stacking-calculator" ||
    tool.slug === "multi-carton-kit-calculator"
  ) {
    return "loading";
  }
  if (tool.slug === "vgm-weight-calculator" || tool.slug === "truck-axle-load-calculator") {
    return "compliance";
  }
  return "cost";
}

const STUDIO_HIGHLIGHTS: Record<
  string,
  { badgeZh: string; badgeEn: string; specsZh: string[]; specsEn: string[] }
> = {
  "carton-box-designer": {
    badgeZh: "已移植 Carton Artwork Studio v2.0.0",
    badgeEn: "Migrated Carton Artwork Studio v2.0.0",
    specsZh: ["FEFCO 0201 / 0203 / 0427 + 美线侧封箱", "实时 3D 折叠动画 + 拓扑零断线校验", "导出 SVG / CAD DXF / 1:1 mm Proof PDF"],
    specsEn: ["FEFCO 0201 / 0203 / 0427 + US Side-Seal", "Live 3D folding + 0 odd-degree topology check", "Export SVG / CAD DXF / 1:1 mm Proof PDF"],
  },
  "shipping-mark-generator": {
    badgeZh: "六面 3D 实时联动 · Worker 批量制版",
    badgeEn: "6-Face Live 3D · Worker Batch Export",
    specsZh: ["真实毫米六面画板与 Three.js 箱体同步", "Code 128-B / ITF-14 / GS1-128 / QR 矢量编码", "CSV/TSV 严格预检、错误阻断与 ZIP 批量导出"],
    specsEn: ["Physical mm 6-face boards synced with Three.js", "Vector Code 128-B / ITF-14 / GS1-128 / QR", "Strict CSV preflight, error blocking & ZIP export"],
  },
  "packaging-size-optimizer": {
    badgeZh: "多轴工程比选 · 真实 3D 求解",
    badgeEn: "Multi-Axis 3D Engineering Trade-Off",
    specsZh: ["净尺寸 + 保护间隙 + 纸板厚硬性下限约束", "多轴独立步长自动比选 ≥3 个可制造候选", "整数柜数海运费 + 纸板成本综合年省核算"],
    specsEn: ["Hard manufacturable floor (net + guard + wall)", "Multi-axis step search across 3+ candidates", "Integer-container freight + corrugated board cost"],
  },
};

export function SeoToolsDirectoryClient() {
  useLanguage();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOBAL_SEO_TOOLS.filter((tool) => {
      if (category !== "all" && taskGroupOf(tool) !== category) return false;
      if (!q) return true;
      const hay = `${tool.category} ${tool.titleZh} ${tool.titleEn} ${tool.shortDescZh} ${tool.shortDescEn} ${tool.slug}`.toLowerCase();
      return hay.includes(q);
    });
  }, [query, category]);

  const studios = filtered.filter((t) => FEATURED_SLUGS.has(t.slug));
  const quickTools = filtered.filter((t) => !FEATURED_SLUGS.has(t.slug));

  const taskGroups: Array<{ id: Exclude<CategoryFilter, "all" | "packaging">; titleZh: string; titleEn: string }> = [
    { id: "loading", titleZh: "装柜与码托速算", titleEn: "Container & Pallet Calculators" },
    { id: "cost", titleZh: "体积、运费与单位换算", titleEn: "CBM, Freight & Unit Converters" },
    { id: "compliance", titleZh: "重量与轴荷合规复核", titleEn: "VGM & Axle Load Compliance" },
  ];

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f8fafc", color: "#0f172a" }}>
      <PublicSiteHeader />
      <main style={{ flex: 1, maxWidth: 1180, width: "100%", margin: "0 auto", padding: "32px 20px 64px" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap", marginBottom: 24 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", color: "#0f766e", marginBottom: 6 }}>
              CARGOFIT ENGINEERING WORKBENCHES &amp; 12 TASK TOOLS
            </div>
            <h1 style={{ margin: "0 0 8px", fontSize: "clamp(26px, 3.6vw, 38px)", letterSpacing: "-0.02em" }}>
              {tr("外贸包装工作室与装柜任务工具目录", "Export Packaging Studios & Load Planning Tools")}
            </h1>
            <p style={{ margin: 0, color: "#475569", fontSize: 15, maxWidth: 720 }}>
              {tr(
                "3 个独立专业包装工程工作室（纸箱刀模、六面唛头、多轴尺寸优化）与 9 项外贸速算工具，全部支持独立 schema 校验与带参数一键进入 3D 装柜工作台。",
                "3 dedicated packaging engineering studios (Carton Dieline, 6-Face Shipping Marks, Multi-Axis Optimizer) plus 9 export calculators with strict schemas and 3D planner handoff.",
              )}
            </p>
          </div>
          <Link href="/app" className="button primary" data-testid="tools-open-app-btn">
            {tr("进入 CargoFit 3D 工作台 →", "Open CargoFit 3D Planner →")}
          </Link>
        </div>

        {/* Search & Task Category Filter */}
        <div
          style={{
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
            alignItems: "center",
            padding: 12,
            borderRadius: 12,
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            marginBottom: 24,
          }}
        >
          <input
            type="search"
            data-testid="tools-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr("搜索工具任务或关键词（如 刀模、唛头、CBM、VGM、轴荷...）", "Search by task or keyword (dieline, mark, CBM, VGM, axle...)")}
            aria-label={tr("搜索工具", "Search tools")}
            style={{
              flex: "1 1 260px",
              height: 36,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 13,
            }}
          />
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} role="tablist" aria-label={tr("按任务筛选工具", "Filter tools by task")}>
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={category === tab.id}
                className={`button small ${category === tab.id ? "primary" : "ghost"}`}
                onClick={() => setCategory(tab.id)}
              >
                {tr(tab.zh, tab.en)}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 && (
          <div
            data-testid="tools-empty-state"
            style={{
              padding: 32,
              textAlign: "center",
              borderRadius: 12,
              background: "#ffffff",
              border: "1px dashed #cbd5e1",
            }}
          >
            <p style={{ margin: "0 0 12px", fontSize: 14, color: "#475569" }}>
              {tr(`未找到与「${query}」匹配的工具。`, `No tools matched "${query}".`)}
            </p>
            <button
              type="button"
              className="button small primary"
              onClick={() => {
                setQuery("");
                setCategory("all");
              }}
            >
              {tr("清除筛选并查看全部 12 项工具", "Reset filter & show all 12 tools")}
            </button>
          </div>
        )}

        {/* Section 1: 3 Featured Professional Packaging Studios (CF-181, CF-182, CF-183, CF-184, CF-186) */}
        {studios.length > 0 && (
          <section aria-label={tr("专业包装工程工作室", "Professional Packaging Studios")} style={{ marginBottom: 32 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>
                {tr("专业包装工程工作室（独立完整工作台）", "Professional Packaging Engineering Studios")}
              </h2>
              <span style={{ fontSize: 12, color: "#0f766e", fontWeight: 600 }}>T11 · T10 · T06</span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))", gap: 16 }}>
              {studios.map((tool) => {
                const hi = STUDIO_HIGHLIGHTS[tool.slug];
                return (
                  <article
                    key={tool.slug}
                    data-testid={`studio-card-${tool.slug}`}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      gap: 14,
                      padding: 20,
                      borderRadius: 14,
                      background: "linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)",
                      border: "1.5px solid rgba(15, 118, 110, 0.32)",
                      boxShadow: "0 4px 16px rgba(15, 23, 42, 0.05)",
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: 999,
                            background: "#0f766e",
                            color: "#ffffff",
                          }}
                        >
                          {`T${String(GLOBAL_SEO_TOOLS.findIndex((x) => x.slug === tool.slug) + 1).padStart(2, "0")}`}
                        </span>
                        {hi && (
                          <span style={{ fontSize: 11, fontWeight: 600, color: "#0f766e" }}>
                            {tr(hi.badgeZh, hi.badgeEn)}
                          </span>
                        )}
                      </div>
                      <h3 style={{ margin: "0 0 6px", fontSize: 18 }}>{tr(tool.titleZh, tool.titleEn)}</h3>
                      <p style={{ margin: "0 0 12px", fontSize: 13, color: "#475569", lineHeight: 1.5 }}>
                        {tr(tool.shortDescZh, tool.shortDescEn)}
                      </p>
                      {hi && (
                        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: "#334155", display: "grid", gap: 4 }}>
                          {(tr("zh", "en") === "zh" ? hi.specsZh : hi.specsEn).map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <Link
                      href={`/tools/${tool.slug}`}
                      className="button primary"
                      style={{ textAlign: "center", justifyContent: "center" }}
                    >
                      {tr("打开专业工作台 →", "Launch Studio →")}
                    </Link>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Section 2: Task-Grouped Quick Calculators (T01-T05, T07-T09, T12) */}
        {quickTools.length > 0 && (
          <section aria-label={tr("外贸装柜与合规速算工具", "Quick Engineering Calculators")} style={{ display: "grid", gap: 24 }}>
            {taskGroups.map((group) => {
              const items = quickTools.filter((t) => taskGroupOf(t) === group.id);
              if (!items.length) return null;
              return (
                <div key={group.id}>
                  <h2 style={{ margin: "0 0 12px", fontSize: 17, color: "#1e293b" }}>{tr(group.titleZh, group.titleEn)}</h2>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
                    {items.map((tool) => (
                      <Link
                        key={tool.slug}
                        href={`/tools/${tool.slug}`}
                        data-testid={`tool-card-${tool.slug}`}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "space-between",
                          gap: 10,
                          padding: 16,
                          borderRadius: 12,
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          textDecoration: "none",
                          color: "inherit",
                        }}
                      >
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: "#0f766e", background: "#f0fdfa", padding: "2px 7px", borderRadius: 6 }}>
                              {`T${String(GLOBAL_SEO_TOOLS.findIndex((x) => x.slug === tool.slug) + 1).padStart(2, "0")}`}
                            </span>
                            <span style={{ fontSize: 11, color: "#64748b" }}>{tool.titleEn}</span>
                          </div>
                          <strong style={{ display: "block", fontSize: 15, marginBottom: 4 }}>{tr(tool.titleZh, tool.titleEn)}</strong>
                          <p style={{ margin: 0, fontSize: 12, color: "#475569", lineHeight: 1.5 }}>
                            {tr(tool.shortDescZh, tool.shortDescEn)}
                          </p>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 600, color: "#0f766e" }}>
                          {tr("打开计算并传参至工作台 →", "Calculate & Handoff →")}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </main>
      <PublicSiteFooter />
    </div>
  );
}

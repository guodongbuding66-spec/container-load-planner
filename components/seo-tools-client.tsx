"use client";

import { useState } from "react";
import Link from "next/link";
import { GLOBAL_SEO_TOOLS, type SeoToolDefinition } from "../lib/packing/seo-tools-engine";
import { PublicSiteFooter, PublicSiteHeader } from "./public-site-chrome";
import { tr, useLanguage } from "./language";

export { SeoToolInteractiveClient } from "./seo-tool-calculator";

type CategoryFilter = "all" | "packaging" | "loading" | "cost" | "compliance";

const CATEGORY_TABS: Array<{ id: CategoryFilter; zh: string; en: string }> = [
  { id: "all", zh: "全部 12 项任务工具", en: "All 12 Task Tools" },
  { id: "packaging", zh: "包装工程", en: "Packaging engineering" },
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

export function SeoToolsDirectoryClient() {
  useLanguage();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");

  const q = query.trim().toLocaleLowerCase();
  const filtered = GLOBAL_SEO_TOOLS.filter((tool) => {
    if (category !== "all" && taskGroupOf(tool) !== category) return false;
    if (!q) return true;
    const localizedTitle = tr(tool.titleZh,tool.titleEn);
    const localizedDescription = tr(tool.shortDescZh,tool.shortDescEn);
    const hay = `${tool.category} ${tool.titleZh} ${tool.titleEn} ${tool.shortDescZh} ${tool.shortDescEn} ${tool.slug} ${localizedTitle} ${localizedDescription}`.toLocaleLowerCase();
    return hay.includes(q);
  });

  const sections = [
    { id:"packaging", zh:"包装工程", en:"Packaging engineering" },
    { id:"loading", zh:"装柜与码托", en:"Loading and pallets" },
    { id:"cost", zh:"体积、运费与单位换算", en:"CBM, freight and units" },
    { id:"compliance", zh:"重量与轴荷复核", en:"Weight and axle-load review" },
  ] as const;

  return <div className="public-tools-surface">
    <PublicSiteHeader/>
    <main className="public-tools-main">
      <header className="public-tools-heading">
        <div>
          <h1>{tr("外贸装柜工具","Export loading tools")}</h1>
          <p>{tr("从包装制版、打托和装柜测算，到体积、运费和重量复核。","Design a package, plan a load, or verify volume, freight and weight.")}</p>
        </div>
        <Link href="/app" className="button primary" data-testid="tools-open-app-btn">{tr("打开装柜工作台","Open load planner")}</Link>
      </header>
      <div className="public-tools-filters">
        <input type="search" data-testid="tools-search-input" aria-label={tr("搜索工具","Search tools")}
          placeholder={tr("搜索刀模、唛头、CBM、VGM 或轴荷","Search dielines, marks, CBM, VGM, or axle load")}
          value={query} onChange={event=>setQuery(event.target.value)}/>
        <div className="public-tools-filter-options" role="group" aria-label={tr("按任务筛选工具","Filter tools by task")}>
          {CATEGORY_TABS.map(tab=><button key={tab.id} type="button" aria-pressed={category===tab.id}
            className={category===tab.id?"button small primary":"button small"}
            onClick={()=>setCategory(tab.id)}>{tr(tab.zh,tab.en)}</button>)}
        </div>
      </div>
      {!filtered.length&&<div className="public-tool-panel" data-testid="tools-empty-state">
        <p>{tr("没有找到匹配的工具。","No matching tools.")}</p>
        <button type="button" className="button small" onClick={()=>{setQuery("");setCategory("all");}}>
          {tr("清除筛选","Clear filters")}
        </button>
      </div>}
      {sections.map(section=>{
        const tools=filtered.filter(tool=>taskGroupOf(tool)===section.id);
        if(!tools.length)return null;
        return <section className="public-tools-category" key={section.id} aria-labelledby={"tools-"+section.id}>
          <h2 id={"tools-"+section.id}>{tr(section.zh,section.en)}</h2>
          <div className="public-tools-grid">
            {tools.map(tool=>{
              const studio=FEATURED_SLUGS.has(tool.slug);
              return <article className="public-tool-card" key={tool.slug} data-testid={studio?"studio-card-"+tool.slug:undefined}>
                <h3>{tr(tool.titleZh,tool.titleEn)}</h3>
                <p>{tr(tool.shortDescZh,tool.shortDescEn)}</p>
                <Link href={"/tools/"+tool.slug} className="button small" data-testid={studio?undefined:"tool-card-"+tool.slug}
                  aria-label={`${tr("打开工具","Open tool")}: ${tr(tool.titleZh,tool.titleEn)}`}>
                  {tr("打开工具","Open tool")} <span aria-hidden="true">↗</span>
                </Link>
              </article>;
            })}
          </div>
        </section>;
      })}
    </main>
    <PublicSiteFooter/>
  </div>;
}

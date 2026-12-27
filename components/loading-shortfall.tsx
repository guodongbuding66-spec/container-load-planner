"use client";

import { useMemo } from "react";
import { BookOpen } from "lucide-react";
import { inspectLoadShortfall } from "../lib/packing/load-shortfall";
import type { PackingResult, ProductInput } from "../lib/packing/types";
import {catalogName, tr, trText, useLanguage } from "./language";

export function LoadingShortfall({plan, products, onDetails, onGuide}: {
  plan: PackingResult;
  products: ProductInput[];
  onDetails: () => void;
  onGuide: (topic: "stack-pallets" | "capacity") => void;
}) {
  const language = useLanguage();
  const report = useMemo(() => inspectLoadShortfall(plan, products), [plan, products]);
  if (!report) return null;
  const number = (value: number) => value.toLocaleString(language === "zh" ? "zh-CN" : "en-US", {maximumFractionDigits: 3});
  const {remaining, only, prepared, waiting, loadedPallets, totalLimit, usedStock, floorOnly, ceiling, weightBlocked, fitBlocked} = report;
  const facts = [
    prepared !== undefined && waiting > 0 && tr(
      "已备 {0} 托 · 入柜 {1} 托 · 待入柜 {2} 托", "{0} pallets prepared · {1} loaded · {2} awaiting loading", [number(prepared), number(loadedPallets), number(waiting)],
    ),
    totalLimit !== undefined && tr("已达到总备托上限 {0} 托", "Total preparation limit reached ({0} pallets)", [number(totalLimit)]),
    !!usedStock && tr("{0} · 已用完 {1} 托备货数量", "{0} · all {1} units of packaging allocated", [catalogName(usedStock.config), number(usedStock.maxPallets)]),
    !!floorOnly && tr("{0} · 当前整托规则仅允许底置", "{0} · current rules keep loaded units at floor level", [catalogName(floorOnly.config)]),
    !!ceiling && tr("{0} · 托内净高 {1} mm，{2} 只够一层纸箱", "{0} · {1} mm allows one layer of {2}", [catalogName(ceiling), number(ceiling.current), ceiling.sku]),
    !!weightBlocked && tr("{0} 单箱 {1} kg，剩余载重 {2} kg", "{0} weighs {1} kg per carton with {2} kg of payload remaining", [weightBlocked.sku, number(weightBlocked.weight), number(report.remainingKg)]),
    !!fitBlocked && `${fitBlocked.sku} · ${trText(fitBlocked.reason)}`,
    report.limitedSearch && tr("已达到打托搜索数量上限", "The pallet preparation search reached its quantity limit"),
  ].filter((entry): entry is string => typeof entry === "string");
  return <section className="loading-shortfall" aria-label={tr("未装原因","Unloaded cargo diagnosis")}>
    <div className="loading-shortfall-head">
      <h3>{only ? tr(`${number(remaining)} 箱待打托`, `${number(remaining)} ${remaining===1?"carton":"cartons"} awaiting palletizing`) : tr(`${number(remaining)} 箱未装柜`, `${number(remaining)} ${remaining===1?"carton":"cartons"} still to load`)}</h3>
      <div className="loading-shortfall-actions">
        <button type="button" className="button small" onClick={onDetails}>{tr("查看详细诊断","View detailed diagnosis")}</button>
        <button type="button" className="button ghost small" onClick={() => onGuide(floorOnly || ceiling ? "stack-pallets" : "capacity")}><BookOpen size={15} aria-hidden="true"/>{tr("排查教程","Troubleshooting guide")}</button>
      </div>
    </div>
    <ul>{plan.summaries.filter(row=>row.unloaded>0).map(row=>{
      const item=products.find(p=>p.id===row.productId);
      return <li key={row.productId}><strong>{row.sku} × {number(row.unloaded)}</strong>{item && <span> · {item.length} × {item.width} × {item.height} mm · {number(item.weight)} kg/{tr("箱","carton")}</span>}</li>;
    })}</ul>
    {report.geometry && <p data-testid="supported-strip">
      <strong>{tr("固定原箱位 · 100% 箱底支撑","Fixed positions · full base support")}</strong>
      {" · "}{tr(`已查 ${number(report.geometry.planes)} 个高度`,`Checked ${number(report.geometry.planes)} base ${report.geometry.planes===1?"level":"levels"}`)}
      {report.geometry.strips.map(s=><span key={s.width}><br/>
        {tr("宽 {0} mm，可用连续长度 {1} mm，需 {2} mm", "Width {0} mm · continuous length {1} mm · needs {2} mm", [number(s.width), number(s.length), number(s.need)])}
        {s.length<s.need && <b> · {tr("差 {0} mm", "{0} mm short", [number(s.need-s.length)])}</b>}
      </span>)}
      <br/>{report.geometry.hasSpace ?
        tr("存在几何候选位，仍需核对承载、堆叠和装入路径。","A geometric candidate exists. Check bearing, stacking and access.") :
        tr("原位没有足够的连续支撑面。请重新计算整柜方案。","No continuous footprint fits with these positions. Recalculate the full load.")}
    </p>}
    {facts.length > 0 ? <ul>{facts.map(fact => <li key={fact}>{fact}</li>)}</ul>
      : !report.geometry && <p>{tr("本次搜索未安置余货。请在详细诊断中核对货物尺寸、连续空间和装载约束。","The search left some cargo unplaced. Check dimensions, contiguous space and loading constraints in the detailed diagnosis.")}</p>}
  </section>;
}

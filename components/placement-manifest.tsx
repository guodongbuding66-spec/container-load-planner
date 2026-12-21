"use client";
import {useWorkbenchUnits} from "./workbench-units";
import {reportMeasures} from "../lib/packing/report-units";

import {useMemo,useState,type ReactNode} from "react";
import {RecordPageControls,useRecordPage} from "./record-page";
import {readablePlacementScope} from "../lib/packing/readable-placement-scope";
import {tr,tt,useLanguage} from "./language";
import type {PackingResult} from "../lib/packing/types";

const number=(value:number)=>value.toLocaleString("en-US",{maximumFractionDigits:1});

export function PlacementManifest({result,actions,printing=false}:{result:PackingResult;actions:ReactNode;printing?:boolean}) {
  const language=useLanguage();
  const u=reportMeasures(useWorkbenchUnits());
  const records=useMemo(()=>result.placements.map((box,index)=>{
    const row=index+1,batch=result.cargoDetails?.[box.productId]?.orderLine?.batch??"";
    return {box,row,batch,search:[`#${row}`,box.sku,box.productId,box.id,box.setCode,box.setNumber,...(box.palletIds??[]),batch].join(" ")};
  }),[result]);
  const kitSizes=useMemo(()=>new Map(result.setSummaries.map(set=>[set.setCode,set.cartonsPerSet])),[result.setSummaries]);
  const page=useRecordPage(records,15,undefined,result.id,true);
  const [scope,setScope]=useState<"all"|"filtered">("all");
  const filtered=scope==="filtered"&&!!page.query.trim();
  const printRows=filtered?page.matches:records;
  const table=(rows:typeof records,interactive:boolean)=>rows.length>0?<div className="coordinate-wrap record-table" role="region" aria-label={tr("箱位坐标表","Carton coordinates table")} tabIndex={interactive?0:undefined}>
        <table className="coordinate-table">
          <thead><tr><th>#</th><th>SKU</th><th>{tr("整托","Pallet")}</th><th>{tr("套装 / 套号")}</th><th>X ({u.lengthUnit})</th><th>Y ({u.lengthUnit})</th><th>Z ({u.lengthUnit})</th><th>{tr("摆放尺寸（长×宽×高）")}</th><th>{tr("方向")}</th><th>{tr("层级")}</th><th>{tr("重量")}</th><th>{tr("订单行 ID","Order-line ID")}</th><th>{tr("批次","Batch")}</th></tr></thead>
          <tbody>{rows.map(({box,row,batch})=><tr key={box.id}><td>{row}</td><td><i style={{background:box.color}}/>{box.sku}</td><td>{box.palletIds?.join(", ")||"—"}</td><td>{box.setCode?tt`${box.setCode} · 第 ${box.setNumber} 套 · ${box.setItemNumber}/${kitSizes.get(box.setCode)??""}`:tr("散箱")}</td><td>{u.l(box.x)}</td><td>{u.l(box.y)}</td><td>{u.l(box.z)}</td><td>{u.lengths([box.dx,box.dy,box.dz]," × ")} {u.lengthUnit}</td><td>{box.orientation}</td><td>{tt`第 ${box.layer} 层`}</td><td>{u.w(box.weight)} {u.weightUnit}</td><td style={{overflowWrap:"anywhere"}}>{box.productId}</td><td>{batch}</td></tr>)}</tbody>
        </table>
      </div>:null;
  return <article id="coordinates" className="panel coordinate-panel record-panel" tabIndex={-1} aria-labelledby="coordinates-heading">
    <div className="panel-head"><div><h2 id="coordinates-heading">{tr("三维坐标与装载清单")}</h2><p>{number(records.length)} {tr("条箱位","carton positions")} · {readablePlacementScope[language].note} · {tr("坐标 CSV 与工作区 JSON 使用固定单位 mm / kg","Coordinate CSV and workspace JSON use fixed mm / kg")}</p></div>{actions}</div>
    <details className="record-disclosure record-screen-only">
      <summary>{tr("查看箱位明细","View carton positions")}</summary>
      <RecordPageControls page={page} label={tr("搜索箱位","Search carton positions")} placeholder={tr("序号、SKU、托号、套装或批次","Row, SKU, pallet, kit or batch")}/>
      {table(page.rows,true)}
      {page.query.trim()&&<label className="coordinate-print-options">
        {tr("打印箱位范围","Carton positions to print")}
        <select value={scope} onChange={e=>setScope(e.target.value==="filtered"?"filtered":"all")}>
          <option value="all">{tr("全部箱位","All carton positions")}</option>
          <option value="filtered">{tr("当前筛选","Current filter")} · {number(page.count)}</option>
        </select>
      </label>}
    </details>
    {printing&&<section className="record-print-only">
      {filtered&&<p>{tr("箱位筛选","Carton filter")} · {page.query} · {number(printRows.length)} {tr("条","records")}</p>}
      {printRows.length>80&&<p className="helper-text">{tr("打印所选范围的前 80 条箱位，完整清单可导出坐标 CSV。","Prints the first 80 positions in the selected scope. The full manifest is available as a CSV export.")}</p>}
      {printRows.length?table(printRows.slice(0,80),false):<p>{tr("没有匹配箱位","No matching carton positions")}</p>}
    </section>}
  </article>;
}

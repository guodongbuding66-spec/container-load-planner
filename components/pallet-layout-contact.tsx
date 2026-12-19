"use client";
import {useState,useMemo} from "react";
import type {PlacedBox,PlacedPallet} from "../lib/packing/types";
import {inspectPalletCartonContact} from "../lib/packing/pallet-layout-contact";
import {tr,useLanguage} from "./language";

export function PalletLayoutContact({pallet,rows}:{pallet:PlacedPallet;rows:PlacedBox[]}){
 useLanguage();const [open,setOpen]=useState(false),[selected,setSelected]=useState(0);
 const sameDeck=rows.every(b=>b.palletIds?.length===1);
 const report=useMemo(()=>open&&sameDeck?inspectPalletCartonContact(rows,pallet,pallet.z+pallet.dz):null,[open,pallet,rows,sameDeck]);
 const levels=useMemo(()=>open&&report?[...new Set(rows.map(r=>Math.round((r.z-pallet.z-pallet.dz)*1000)/1000))].sort((a,b)=>a-b):[],[open,report,rows,pallet]);
 const level=levels[Math.min(selected,levels.length-1)];
 const layer=report?rows.filter(r=>Math.abs(r.z-pallet.z-pallet.dz-level)<.0006):[];
 const contacts=new Map(report?.summary.map(r=>[r.id,r])??[]);
 return <details className="cf-pallet-catalog" onToggle={e=>setOpen(e.currentTarget.open)}>
   <summary>{tr("托内码放检查 · 列堆与错缝","Carton layout check · columns and offsets")}</summary>
   {report&&<div className="cf-pallet-catalog-data" aria-live="polite">
     <p>{tr("上层箱","Upper cartons")} {report.upper} / {tr("单箱直承且四角对齐","Single lower carton, four aligned corners")} {report.column} / {tr("错位、跨接或不完全接触","Offset, spanning or incomplete contact")} {report.offset}</p>
     <p>{tr("超托边界","Overhang")} {report.outside} · {tr("较重的上箱与较轻的下箱相接","Heavier carton above lighter contact")} {report.heavier} · {tr("最高层几何覆盖","Topmost geometric coverage")} {(report.topCoverage*100).toFixed(1)}%</p>
   </div>}
   {report&&levels.length>0&&<div className="cf-pallet-catalog-layer">
     <label>{tr("按箱底高度看层","Inspect by carton base height")}<select value={level} onChange={e=>setSelected(levels.indexOf(Number(e.target.value)))}>
       {levels.map((z,i)=><option key={z} value={z}>{i+1} · {z} mm</option>)}</select></label>
     <svg viewBox={`0 0 ${pallet.dx} ${pallet.dy}`} role="img" aria-label={tr("所选箱底层的实际箱位","Actual carton's positions at the selected level")}><rect width={pallet.dx} height={pallet.dy} fill="#e2ecee"/>
     {layer.map(r=>{const c=contacts.get(r.id);const warn=c&&(c.aligned<4||!c.sameBox||c.heavier||c.area<.99999);
        return <rect x={r.x-pallet.x} y={r.y-pallet.y} width={r.dx} height={r.dy} fill={warn?"#f1be77":"#75b8ae"} stroke="#26484d" strokeWidth={2} key={r.id}><title>{r.sku}{c?` · ${c.aligned}/4 · ${Math.round(c.area*100)}%`:""}</title></rect>;})}</svg>
     <small>{tr("橙色：部分接触、跨接／错位或上箱比相接下箱重。图中只显示箱底在同一高度的箱。","Amber: incomplete, spanning or offset contact, or a heavier upper carton. Only cartons starting at the selected height are shown.")}</small>
   </div>}
   {open&&!report&&<p>{tr("此检查仅用于单托、最多 400 件的普通矩形纸箱。","This check covers one pallet and up to 400 ordinary rectangular cartons.")}</p>}
   <p className="helper-text">{tr("普通纸箱优先查看竖向对齐；错缝适用于支撑条件已确认的货物。面积贴合不代表抗压合格，顶层覆盖也不代表可以叠托。","For ordinary cartons, check vertical alignment first. Consider an interlock only after verifying support conditions. Face contact does not establish compression strength, and top coverage does not authorize stacking.")}</p>
 </details>;
}

"use client";
import { downloadName } from "../lib/packing/download-name";
import { useMemo, useState } from "react";
import { CRATE_REASON_TEXT, crateStackEvidence, crateEvidence, planCrateUnits, proposeCrateColumn, reviewCrateStack, type CrateStackReview } from "../lib/packing/crate-bearing";
import type { PackingResult } from "../lib/packing/types";
import { deferredPanel } from "./deferred-panel";
import { NumericInput } from "./numeric-input";
import { ToolSummary } from "./workflow-tools";
import {catalogName, tr, useLanguage } from "./language";

const CrateStackPreview=deferredPanel(()=>import("./crate-stack-preview").then(m=>m.CrateStackPreview),{loading:()=> <p>{tr("正在加载结构预览…","Loading structural preview…")}</p>});

export const cratePreflightLabel=(state:CrateStackReview["state"])=>state==="passed"?tr("按录入额定值预检通过（未采用）","Passed entered-rating preflight (not adopted)"):state==="failed"?tr("不通过","Failed"):state==="prohibited"?tr("禁止叠放","Stacking prohibited"):tr("未核验","Unverified");
export function CrateStackReport({report}:{report:CrateStackReview}){
  useLanguage();return <section className="crate-stack-report"><p role="status"><strong>{cratePreflightLabel(report.state)}</strong></p>
    {report.issues.length>0&&<ul>{report.issues.map((i,n)=><li key={n}>{i.unitId}{i.corner?` / ${i.corner}`:""}: {tr(...CRATE_REASON_TEXT[i.code])}</li>)}</ul>}
    <div className="upgrade-table-wrap"><table><caption>{tr("逐箱累计负荷与路径上界","Accumulated mass and conservative path bounds")}</caption><thead><tr><th>{tr("木箱","Crate")}</th><th>{tr("本箱毛重 kg","Unit gross kg")}</th><th>{tr("上方累计 kg","Above kg")}</th><th>{tr("额定顶载 kg","Top rating kg")}</th><th>{tr("每条路径上界 kg","Bound for EACH path kg")}</th><th>{tr("四条路径额定值 kg","Four path ratings kg")}</th></tr></thead><tbody>{report.units.map(u=><tr key={u.id}><th>{u.id}</th><td>{u.grossKg.toFixed(2)}</td><td>{u.topLoadKg.toFixed(2)}</td><td>{u.topRatingKg}</td><td>{u.throughLoadBoundKg.toFixed(2)}</td><td>{u.columns.map(c=>`${c.id}: ${c.ratingKg}`).join(" · ")}</td></tr>)}</tbody></table></div>
    <p className="helper-text">{tr("支承区取自实际底脚与箱盖角部；底脚→底板接触片→立柱→箱盖逐段核对几何连续性，不核验连接件强度。","Zones come from physical feet and lid corners. Foot → deck patch → post → lid segments are checked for geometric continuity, not joint strength.")}</p>
    {report.contacts.length>0&&<p className="helper-text">{tr("浅蓝色为下箱许可区参考，绿色为完整覆盖，红色为错位；参考位置不用于放行。","Pale blue marks the lower permitted reference, green full coverage, and red misalignment. References never grant acceptance.")}</p>}
    {report.contacts.length>0&&<div className="crate-contact-maps">{[...new Set(report.contacts.map(c=>c.upperId))].map(id=>{const list=report.contacts.filter(c=>c.upperId===id),rects=list.flatMap(c=>(c.zone??c.referenceZone)?[c.foot,(c.zone??c.referenceZone)!]:[c.foot]),x=Math.min(...rects.map(r=>r.x))-20,y=Math.min(...rects.map(r=>r.y))-20,w=Math.max(...rects.map(r=>r.x+r.dx))-x+20,h=Math.max(...rects.map(r=>r.y+r.dy))-y+20;return <figure key={id}><figcaption>{id} → {list[0].lowerId}</figcaption><svg className="crate-support-map" role="img" aria-label={`${tr("支承接触投影","Bearing contact projection")} ${id}`} viewBox={`${x} ${y} ${w} ${h}`}>{list.map(c=><g key={c.foot.id}>{(c.zone??c.referenceZone)&&<rect x={(c.zone??c.referenceZone)!.x} y={(c.zone??c.referenceZone)!.y} width={(c.zone??c.referenceZone)!.dx} height={(c.zone??c.referenceZone)!.dy} fill="#a4c8cf"/>}<rect x={c.foot.x} y={c.foot.y} width={c.foot.dx} height={c.foot.dy} fill={c.covered?"#267e71":"#c23832"} fillOpacity={.7} stroke="#173b46" strokeWidth={1}><title>{`${c.foot.id} · ${c.covered?tr("完整覆盖","Fully covered"):tr("错位／缺少许可区","Misaligned / missing zone")}`}</title></rect></g>)}</svg></figure>;})}</div>}
    <p className="feature-note">{tr("上界对每条路径单独核对，不把四条上界相加当作货物重量。这里只核对垂直叠放与录入额定值，未核验车辆地板、转运设备、运输动态载荷、绑扎或实际材料强度。","Each path is checked separately; the four bounds are not summed as cargo mass. This only checks vertical stacking against entered ratings, not vehicle floors, handling equipment, transport dynamics, securing or actual material strength.")}</p>
  </section>;
}
export function CrateStackPreflight({plan,disabled}:{plan:PackingResult;disabled:boolean}){
  useLanguage();const units=useMemo(()=>planCrateUnits(plan),[plan]);
  const [resetEpoch,setResetEpoch]=useState(0),[previewOpen,setPreviewOpen]=useState(false);
  const [ids,setIds]=useState<string[]>(()=>units.slice(0,2).map(u=>u.pallet.id)),[offsets,setOffsets]=useState<Record<string,{x:number;y:number}>>({}),[invalid,setInvalid]=useState<Set<string>>(new Set()),[candidateId,setCandidateId]=useState("");
  const selected=useMemo(()=>ids.map(id=>units.find(u=>u.pallet.id===id)).filter((u):u is typeof units[number]=>!!u),[ids,units]),remaining=units.filter(u=>!ids.includes(u.pallet.id));
  const proposed=useMemo(()=>selected.length?proposeCrateColumn(selected,selected.slice(1).map(u=>offsets[u.pallet.id]??{x:0,y:0})):[],[selected,offsets]);
  const report=useMemo(()=>proposed.length&&!invalid.size?reviewCrateStack(proposed):null,[proposed,invalid]);
  if(!units.length)return null;
  const reset=()=>{setResetEpoch(n=>n+1);setIds(units.slice(0,2).map(u=>u.pallet.id));setOffsets({});setInvalid(new Set());};
  const save=()=>{if(!report||disabled||invalid.size)return;const snapshot=crateStackEvidence(plan,proposed);const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download=downloadName(tr("木箱叠放预检（独立试算）","Crate stack preflight (independent)"),"json");a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  return <details className="upgrade-panel crate-stack-preflight"><ToolSummary kind="bearing" title={tr("木箱叠放预检（独立试算）","Crate stack preflight (independent)")} description={tr("选取现有完整木箱，核对四角接触、额定来源与多层累计负荷。","Select existing complete crates to review corner contacts, rating sources and accumulated multi-tier mass.")}/><div className="upgrade-body">
    <p>{tr("本工具不改变当前箱位、订单或毛重，也不提供采用按钮；自动装柜的启用和当前实际静载复核另行显示。首版只支持四角脚与对应立柱，不核验跨梁、板件中部或多箱联合承托。","This tool changes no plan coordinates, quantities or mass and has no adoption action; automatic-stacking opt-in and the actual-plan static review are shown separately. Only four corner feet with coaxial posts are supported, not bridging beams, central panels or joint supports.")}</p>
    <fieldset disabled={disabled}><legend>{tr("从下到上的完整木箱顺序","Complete crates, bottom to top")}</legend>
      {selected.map((u,i)=>{const e=crateEvidence(u.config),p=u.config.crateBearing;return <article className="crate-preflight-unit" key={u.pallet.id}><strong>{i+1}. {u.pallet.id} · {catalogName(u.config)} · {u.pallet.orientation}</strong><p>{tr("结构版本／额定来源","Revision / source")}: {p?.revision||"—"} / {p?.source||"—"} · {e.state==="ready"?tr("资料已核对","Evidence reviewed"):e.state==="prohibited"?tr("禁止叠放","Stacking prohibited"):tr("未核验","Unverified")}</p><small>{p?.conditions||tr("支承条件未填写","Support conditions unspecified")}</small>
        {i>0&&<div className="crate-rating-grid">{(["x","y"] as const).map(axis=><label key={axis}>{tr("相对下箱偏移","Offset from lower crate")} {axis.toUpperCase()} mm<NumericInput key={`${u.pallet.id}-${axis}-${ids.join("/")}-${resetEpoch}`} ariaLabel={`${u.pallet.id} ${tr("叠放偏移","stack offset")} ${axis.toUpperCase()}`} value={offsets[u.pallet.id]?.[axis]??0} min={-100000} max={100000} onValueChange={n=>setOffsets(v=>({...v,[u.pallet.id]:{...v[u.pallet.id]??{x:0,y:0},[axis]:n}}))} onValidityChange={valid=>setInvalid(v=>{const next=new Set(v),key=`${u.pallet.id}-${axis}`;if(valid)next.delete(key);else next.add(key);return next;})}/></label>)}</div>}
        <button className="button small" disabled={!!invalid.size} onClick={()=>setIds(v=>v.filter(id=>id!==u.pallet.id))}>{tr("移出预检","Remove from preflight")}</button>
      </article>;})}
      <div className="upgrade-actions"><select aria-label={tr("加入预检的木箱","Crate to add to preflight")} disabled={!!invalid.size} value={remaining.some(u=>u.pallet.id===candidateId)?candidateId:remaining[0]?.pallet.id??""} onChange={e=>setCandidateId(e.target.value)}>{remaining.map(u=><option key={u.pallet.id} value={u.pallet.id}>{u.pallet.id} · {catalogName(u.config)}</option>)}</select><button className="button" disabled={!!invalid.size||!remaining.length||ids.length>=20} onClick={()=>{const id=remaining.find(u=>u.pallet.id===candidateId)?.pallet.id??remaining[0]?.pallet.id;if(id)setIds(v=>[...v,id]);}}>{tr("加入上层","Add upper tier")}</button><button className="button" onClick={reset}>{tr("重置预检","Reset preflight")}</button></div>
    </fieldset>
    {disabled||invalid.size>0?<p role="alert">{disabled?tr("主方案或输入尚未就绪，预检与导出已暂停。","The source plan or inputs are not ready; preflight and export are paused."):tr("请完成偏移数字；预检与导出已暂停。","Finish the offset values; preflight and export are paused.")}</p>:report?<CrateStackReport report={report}/>:<p>{tr("请选择完整木箱。","Select complete crates.")}</p>}
    <button type="button" className="button" disabled={disabled||!!invalid.size||!report} aria-expanded={previewOpen} onClick={()=>setPreviewOpen(v=>!v)}>{previewOpen?tr("收起结构预览","Hide structural preview"):tr("查看叠放结构与路径","Inspect stack structure and paths")}</button>
    {previewOpen&&!disabled&&!invalid.size&&report&&<CrateStackPreview units={proposed} report={report}/>}
    <button className="button" disabled={disabled||!!invalid.size||!report} onClick={save}>{tr("导出预检依据 JSON","Export preflight evidence JSON")}</button>
  </div></details>;
}

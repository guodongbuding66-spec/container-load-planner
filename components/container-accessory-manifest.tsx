"use client";
import { downloadName } from "../lib/packing/download-name";
import {useMemo} from "react";
import {inspectAccessorySupports,ACCESSORY_SUPPORT_STATES} from "../lib/packing/accessory-support";
import {accessoryInstallationPlan,containerAccessoryWeight,ACCESSORY_TYPE_TEXT} from "../lib/packing/container-accessories";
import {buildContainerAccessoryCsv} from "../lib/packing/csv";
import type {PackingResult,ProductInput} from "../lib/packing/types";
import {getAppLanguage,tr,useLanguage} from "./language";
import {readablePlacementLabels} from "../lib/packing/readable-placement-csv";
import {readablePlacementScope} from "../lib/packing/readable-placement-scope";
export function ContainerAccessoryManifest({result,products,disabled=false}:{result:PackingResult;products?:readonly ProductInput[];disabled?:boolean}){
  const supports=useMemo(()=>inspectAccessorySupports(result,products),[result,products]);
  useLanguage();
  const language=getAppLanguage();let rows:ReturnType<typeof accessoryInstallationPlan>=[];
  try{rows=accessoryInstallationPlan(result);}catch{return <article className="panel"><p role="alert">{tr("附件安装资料无效，请重新计算。","Accessory installation records are invalid; recalculate.")}</p></article>;}
  if(!rows.length)return null;
  const exportCsv=(fixed=false)=>{const url=URL.createObjectURL(new Blob(["\ufeff",buildContainerAccessoryCsv(result,language,products,fixed)],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download=downloadName(tr("整柜附件与安装清单","Container accessories and installation list"),"csv",fixed?"ID":"");a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  return <article className="panel accessory-manifest"><h2>{tr("整柜附件与安装清单","Container accessories and installation list")}</h2><p><strong>{tr("附件计划重量","Accessory planned mass")}: {containerAccessoryWeight(result.container).toLocaleString()} kg</strong> · {tr("与货物和托盘自重分列，各计一次。","Separate from cargo and pallet tare; each counted once.")}</p><p>{tr("安装顺序仅记录依赖。所有包络始终禁占；后装材料也参与静态路径检查，可能比实际分步施工更保守。固定强度、安装可达、拆除动作和实称未核验。","Ordering records dependencies only. All envelopes always remain clear; even after-cargo material constrains static access, which may be more conservative than staged field work. Securing strength, installation reach, removal and weighing remain unverified.")}</p>
    <div className="panel-actions">
      <button type="button" className="button small" data-testid="export-readable-accessory-csv" disabled={disabled||!result.validation.valid} onClick={()=>exportCsv()}>{readablePlacementScope[language].accessory}</button>
      <button type="button" className="button ghost small" disabled={disabled||!result.validation.valid} onClick={()=>exportCsv(true)}>{readablePlacementLabels(language)[1]}</button>
    </div>
    <div className="coordinate-wrap"><table className="coordinate-table"><thead><tr><th>{tr("顺序／附件","Order / accessory")}</th><th>{tr("材料／数量","Material / quantity")}</th><th>{tr("合计计划重量 kg","Planned row mass kg")}</th><th>{tr("安装参考","Installation reference")}</th><th>{tr("关联／前置","Cargo / prerequisites")}</th><th>{tr("资料来源／版本／备注","Source / revision / notes")}</th></tr></thead><tbody>{rows.map(({region:z,index,afterCargoStep,missingProductIds,weightKg})=>{const a=z.accessory;return <tr key={z.id}><td>{index}. {z.name}<small>{z.id} · {z.kind==="reserved"?tr("安装预留","Installation space"):tr("实体材料","Physical material")}</small><small>XYZ {z.x}/{z.y}/{z.z} · {z.dx}×{z.dy}×{z.dz} mm</small></td><td>{tr(...ACCESSORY_TYPE_TEXT[a.type])} × {a.quantity}</td><td>{a.unitWeightKg} × {a.quantity} = {weightKg}</td><td>{a.phase==="before-cargo"?tr("装货前","Before cargo"):tr("关联货物装完后","After associated cargo")}<small>{tr("最早在装箱步骤后","Earliest after carton step")} {afterCargoStep}</small>{missingProductIds.length>0&&<small role="status">{tr("关联货物未全部装入","Associated cargo not fully loaded")}: {missingProductIds.join(" / ")}</small>}</td><td>{a.relatedProductIds.map(id=>result.summaries.find(s=>s.productId===id)?.sku??id).join(" / ")||"—"}<small>{a.afterAccessoryIds.join(" / ")||"—"}</small></td><td>{a.source||tr("来源未填写","Source unspecified")} / {a.revision||"—"}<small>{a.note}</small></td></tr>;})}</tbody></table></div>
    {supports.length>0&&<section><h3>{tr("固定支承件静载检查","Fixed support static load check")}</h3><p>{tr("按实际接触面积累计上方货物重量；数值上限不含支承件自重。通过只代表符合输入静载，抗弯、刚度、局部地板压力和动态载荷未核验。","Upper cargo mass is accumulated by actual contact area; the limit excludes support tare. A pass meets entered static load only; bending, stiffness, local floor pressure and dynamics remain unverified.")}</p><table><thead><tr><th>{tr("支承件","Support")}</th><th>{tr("上方累计 kg","Cumulative upper kg")}</th><th>{tr("输入上限 kg","Entered limit kg")}</th><th>{tr("状态","State")}</th></tr></thead><tbody>{supports.map(r=><tr key={r.id}><td>{r.name} · {r.id}</td><td>{(r.loadKg?.toFixed(2)??"—")}</td><td>{r.limitKg??tr("未填写","Not entered")}</td><td>{tr(...ACCESSORY_SUPPORT_STATES[r.state])}</td></tr>)}</tbody></table></section>}
  </article>;
}

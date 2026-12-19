"use client";
import {useState} from "react";
import {activePalletBase,PALLET_BASE_LIBRARY,palletBaseModel} from "../lib/packing/pallet-base-library";
import {withCatalogPallet} from "../lib/packing/packaging-presets";
import type {FloorPalletConfig} from "../lib/packing/types";
import {tr,useLanguage} from "./language";
import {useDisplayMeasures} from "./workbench-units";
import "./pallet-catalog-picker.css";
const groups=[
 ["europe","欧洲木托","European wood"],
 ["north-america","北美木托","North American wood"],
 ["plastic","循环塑料托","Reusable plastic"],
] as const;
export function PalletCatalogPicker({value,onChange,disabled=false}:{value:FloorPalletConfig;onChange:(c:FloorPalletConfig)=>void;disabled?:boolean}){
 useLanguage();const units=useDisplayMeasures(),[selected,setSelected]=useState("");
 const model=palletBaseModel(selected||value.packaging?.baseProfile);
 const current=palletBaseModel(value.packaging?.baseProfile);
 const active=!value.packaging?.measurements&&!!activePalletBase(current?.id,value.length,value.width,value.height);
 return <section className="cf-pallet-catalog" aria-label={tr("实物参考托盘库","Reference pallet library")}>
  <div className="cf-pallet-catalog-select"><label>{tr("实物参考托盘","Reference pallets")}<select aria-label={tr("实物参考托盘","Reference pallets")} value={model?.id??""} disabled={disabled} onChange={e=>setSelected(e.target.value)}>
   <option value="">{tr("选择标准尺寸和实物结构","Choose dimensions and construction")}</option>
   {groups.map(([id,zh,en])=><optgroup key={id} label={tr(zh,en)}>{PALLET_BASE_LIBRARY.filter(x=>x.family===id).map(x=><option key={x.id} value={x.id}>{tr(...x.label)} · {units.dimensions(...x.size)}</option>)}</optgroup>)}
  </select></label>
  <button type="button" className="button small" disabled={!model||disabled||model.id===current?.id&&active} onClick={()=>model&&onChange(withCatalogPallet(value,model))}>{tr("应用到当前规格","Apply to this specification")}</button></div>
  {model&&<div className="cf-pallet-catalog-data"><strong>{tr(...model.label)}</strong><span>{units.dimensions(...model.size)}</span><p>{tr(...model.note)} <a href={model.source} target="_blank" rel="noreferrer">{tr("规格来源","Source")}</a></p>
   <small>{model.tare!==undefined?<>{model.tareBasis==="upper"?tr("参考自重上限","Reference upper tare"):tr("参考自重","Reference tare")}: {units.weight(model.tare)} {units.weightUnit}. </>:null}{model.basis==="drawing"?tr("按公开图纸建模，不含钉位和倒角公差。","Based on a public drawing; nail positions and chamfer tolerances are not modelled."):tr("外尺寸来自厂家，部件为可视参考，不能用于制造或进叉验收。","Manufacturer exterior; parts are visual references, not fabrication or fork verification.")}</small>
  </div>}
  {current&&<p className="helper-text" role="status">{active?tr("已应用。开放托盘使用参考自重，围护包装保留原总自重；出货前请复核实际自重、额定承重与进叉条件。","Applied. Open pallets use the reference tare; enclosures retain their existing overall tare. Check actual tare, ratings and fork access on site."):tr("当前尺寸或实测部件已修改，预览改用自定义结构。","Dimensions or measured parts were changed; preview uses the custom construction.")}</p>}
 </section>;
}

"use client";
import { useState } from "react";
import { Ruler } from "lucide-react";
import { NumericInput } from "./numeric-input";
import { WorkbenchMeasureInput,useWorkbenchUnits } from "./workbench-units";
import { useTransportAppearance } from "./transport-appearance";
import { tr, useLanguage } from "./language";
import type { DimensionStyle, DimensionUnit } from "../lib/packing/scene-dimensions";

export function DimensionControls({compact=false}:{compact?:boolean}) {
  const [expanded,setExpanded]=useState(false);
  useLanguage();
  const workspace=useWorkbenchUnits();
  const { updatePreferences, dimensionPrecision, dimensionRulerStep, dimensions, setDimensions, dimensionUnit, setDimensionUnit, dimensionFontSize, setDimensionFontSize,dimensionStyle,setDimensionStyle,dimensionLineColor,setDimensionLineColor,dimensionTextColor,setDimensionTextColor }=useTransportAppearance();
  return <div className="dimension-controls" role="group" aria-label={tr("三维尺寸标注", "3D dimension annotations")}>
    <button type="button" aria-pressed={dimensions} onClick={()=>setDimensions(!dimensions)} title={tr("统一显示或隐藏柜体、箱体和托盘的尺寸线与文字。", "Show or hide dimension lines and text for spaces, cartons and pallets.")}><Ruler size={14}/>{tr("尺寸", "Dimensions")}</button>
    {compact&&<button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?tr("收起标注设置","Hide annotation settings"):tr("标注设置","Annotation settings")}</button>}
    {(!compact||expanded)&&<>
    {workspace ? <span>{tr("单位跟随工作台","Workbench unit")} · {dimensionUnit}</span> : <label><span>{tr("单位", "Unit")}</span><select aria-label={tr("尺寸单位", "Dimension unit")} disabled={!dimensions} value={dimensionUnit} onChange={e=>setDimensionUnit(e.target.value as DimensionUnit)}>{["mm","cm","m","in","ft"].map(v=><option key={v} value={v}>{v}</option>)}</select></label>}
    <label><span>{tr("字号", "Text")}</span><select aria-label={tr("尺寸字号", "Dimension text size")} disabled={!dimensions} value={dimensionFontSize} onChange={e=>setDimensionFontSize(Number(e.target.value))}>{[14,18,22,26].map(v=><option key={v} value={v}>{v} px</option>)}</select></label>
    <label><span>{tr("样式", "Style")}</span><select aria-label={tr("标尺样式", "Ruler style")} disabled={!dimensions} value={dimensionStyle} onChange={e=>setDimensionStyle(e.target.value as DimensionStyle)}><option value="ruler">{tr("刻度标尺","Scale ruler")}</option><option value="dimensions">{tr("三边尺寸","Edge dimensions")}</option></select></label>
    <label><span>{tr("小数位","Decimals")}</span><select aria-label={tr("标尺精度","Ruler decimal precision")} disabled={!dimensions} value={dimensionPrecision} onChange={e=>updatePreferences({dimensionPrecision:Number(e.target.value)})}><option value={-1}>{tr("跟随单位","Match unit precision")}</option>{[0,1,2,3,4].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
    {dimensions && dimensionStyle==="ruler" && <label className="dimension-step"><span>{tr("刻度间距","Tick spacing")}</span>
      {workspace ? <WorkbenchMeasureInput unit="mm" canonicalPrecision={3} ariaLabel={tr("自定义刻度间距","Custom tick spacing")} value={dimensionRulerStep} onValueChange={dimensionRulerStep=>updatePreferences({dimensionRulerStep})} min={0} max={100000} showError/> : <NumericInput ariaLabel={tr("自定义刻度间距，毫米","Custom tick spacing in millimeters")} value={dimensionRulerStep} onValueChange={dimensionRulerStep=>updatePreferences({dimensionRulerStep})} min={0} max={100000} precision={3} showError/>}
      <small>{tr("0 = 自动","0 = auto")}</small>
    </label>}
    <label className="dimension-color"><span>{tr("线色","Lines")}</span><input type="color" aria-label={tr("标线颜色","Dimension line color")} disabled={!dimensions} value={dimensionLineColor} onInput={e=>setDimensionLineColor(e.currentTarget.value)} onChange={e=>setDimensionLineColor(e.target.value)}/></label>
    <label className="dimension-color"><span>{tr("字色","Text")}</span><input type="color" aria-label={tr("标尺文字颜色","Dimension text color")} disabled={!dimensions} value={dimensionTextColor} onInput={e=>setDimensionTextColor(e.currentTarget.value)} onChange={e=>setDimensionTextColor(e.target.value)}/></label>
    </>}
  </div>;
}

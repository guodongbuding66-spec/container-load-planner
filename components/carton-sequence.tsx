"use client";
import { useMemo, useState } from "react";
import type { ReviewCheck } from "../lib/packing/plan-review";
import type { PackingResult } from "../lib/packing/types";
import { cartonFootprints,footprintLabel } from "../lib/packing/carton-footprints";
import { NumericInput } from "./numeric-input";
import { tr, useLanguage } from "./language";

export function CartonSequence({check,plan,onLocate}:{
  check:ReviewCheck;plan:PackingResult;onLocate?:(id:string)=>void;
}){
  useLanguage();
  const [unload,setUnload]=useState(false);
  const [step,setStep]=useState(1);
  const [valid,setValid]=useState(true);
  const issues=check.pathIssues??[];
  const rows=plan.placements;
  const ids=check.cartonUnloadOrder;
  const {contacts,bridges}=useMemo(()=>cartonFootprints(ids?.length?rows:[]),[ids,rows]);
  if(!ids?.length||ids.length!==rows.length)return null;
  const index=unload?rows.findIndex(b=>b.id===ids[step-1]):step-1;
  const box=rows[index];
  if(!box)return null;
  const phase=unload?"unload":"load";
  const conflicts=issues.filter(i=>i.phase===phase&&i.reason!=="unassigned");
  const current=conflicts.filter(i=>i.id===box.id);
  const supporting=contacts[index];
  const rank=bridges.indexOf(index);
  const nextBridge=bridges[(rank+1)%bridges.length];
  const stopsMissing=issues.some(i=>i.reason==="unassigned");
  const problemSteps=conflicts.map(i=>unload?ids.indexOf(i.id)+1:rows.findIndex(b=>b.id===i.id)+1)
    .filter(n=>n>0).sort((a,b)=>a-b);
  const nextProblem=problemSteps.find(n=>n>step)??problemSteps[0];
  const link=(i:number,suffix="")=>{
    const b=rows[i],label=`#${i+1} · ${b.sku}${suffix}`;
    return onLocate?<button type="button" key={b.id} className="review-locate-button" onClick={()=>onLocate(b.id)}>{label}</button>
      :<span key={b.id}>{label}</span>;
  };
  return <section className="carton-sequence" data-testid="carton-sequence" aria-label={tr("逐箱复核","Carton sequence review")}>
    <div className="carton-sequence-row">
      <strong>{tr("逐箱复核","Carton sequence")}</strong>
      {[false,true].map(u=><button key={String(u)} type="button" className={u===unload?"button small primary":"button small ghost"}
        aria-pressed={u===unload} onClick={()=>{if(u===unload)return;setStep(1);setUnload(u);setValid(true)}}>
        {u?tr("卸出","Unload"):tr("装入","Load cargo")}</button>)}
      <label>{tr("步骤","Step")}
        <NumericInput key={phase} value={step} ariaLabel={tr("复核步骤","Review step")} min={1} max={ids.length}
          integer showError onValidityChange={setValid} onValueChange={setStep}/>
        <span>/ {ids.length}</span>
      </label>
      <button type="button" className="button small ghost" disabled={!valid||step===1} onClick={()=>setStep(step-1)}>{tr("上一步","Previous")}</button>
      <button type="button" className="button small ghost" disabled={!valid||step===ids.length} onClick={()=>setStep(step+1)}>{tr("下一步","Next")}</button>
      {bridges.length>0&&<button type="button" className="button small ghost" disabled={!valid||nextBridge===index}
        onClick={()=>setStep(unload?ids.indexOf(rows[nextBridge].id)+1:nextBridge+1)}>
        {rank<0?tr("查看最小跨箱接触面","Smallest shared contact"):tr("下一处跨箱承托","Next shared support")} · {rank<0?bridges.length:(rank+1)+"/"+bridges.length}
      </button>}
      {!!nextProblem&&<button type="button" className="button small ghost" disabled={!valid} onClick={()=>setStep(nextProblem)}>{tr("跳到冲突","Jump to conflict")}</button>}
    </div>
    {valid&&<div aria-live="polite">
      <div className="carton-sequence-row">{link(index)}
        {box.setNumber!=null&&<span>{tr("套号","Set")} {box.setNumber}</span>}
        <span>XYZ (mm)　{box.x}, {box.y}, {box.z}</span>
        <span>{tr("下方承托","Supported by")}</span>
        {box.z===0?tr("地板","Floor"):supporting.length?supporting.map(c=>link(c.index," · "+footprintLabel(c.percent))):tr("待检查","Check support")}
      </div>
      {supporting.length>0&&<p>{tr("百分比为各底箱与当前箱底面的重叠面积占比。承重能力需单独核实。","Each percentage shows overlap with the current carton’s entire base. Verify load ratings separately.")}</p>}
      {current.map(issue=><p key={issue.reason} role="alert">
        {issue.reason==="door"?tr("最终位置无法直线过门","Cannot pass straight through the door"):
         issue.reason==="blocked"?tr("通道受阻","Corridor blocked"):
         unload?tr("上方货物尚未卸下","Remove upper cartons first"):tr("下方承托箱尚未装入","Supporting cartons are not in place yet")}
        {"　"}{issue.obstacles.map(id=>rows.findIndex(b=>b.id===id)).filter(i=>i>=0).map(i=>link(i))}
      </p>)}
    </div>}
    <p>{tr("点选箱号可定位。坐标从有效区起点量起。","Select a carton to locate it. Coordinates start at the usable origin.")}
      {stopsMissing&&tr("站次未填全，卸出顺序仅供试算。"," Unloading order is provisional until all stops are assigned.")}</p>
  </section>;
}

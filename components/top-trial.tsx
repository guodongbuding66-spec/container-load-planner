"use client";

import {useEffect,useRef,useState} from "react";
import type {TopTrial} from "../lib/packing/top-trial";
import {tr,useLanguage} from "./language";

const fmt=(v:number)=>Number(v.toFixed(2)).toLocaleString();
type Variant=TopTrial["options"][number];
function Comparison({report,option}:{report:TopTrial;option:Variant}){
  const a=report.before,b=option.after;
  const rows=[
    [tr("最大局部侧隙","Largest side gap"),a.largestSideMm,b.largestSideMm,"mm"],
    [tr("超过 3 米的端隙截面合计","End sections over 3 m"),a.longEndAreaMm2/100,b.longEndAreaMm2/100,"cm²"],
    [tr("最长端隙","Longest end gap"),a.largestEndMm,b.largestEndMm,"mm"],
    [tr("最长端隙截面合计","Area at longest end gap"),a.longestEndAreaMm2/100,b.longestEndAreaMm2/100,"cm²"],
    [tr("最大箱间隙","Largest internal gap"),a.largestInternalMm,b.largestInternalMm,"mm"],
    [tr("门侧余量（已扣预留）","Door margin after reserves"),report.margin,option.margin,"mm"],
    [tr("重心高度","Centre of gravity height"),report.z,option.z,"mm"],
    [tr("空隙涉及箱数","Cartons exposed to gaps"),a.affectedCartons,b.affectedCartons,""],
    [tr("全柜估算上压峰值","Overall peak top load"),report.peak,option.peak,"kg"],
    [tr("缺额定值的受载箱","Loaded cartons without ratings"),report.unknown,option.unknown,""],
    ...option.increases.map(v=>[v.sku+" "+tr("估算上压峰值","peak top load"),v.was,v.now,"kg"] as const)
  ] as const;
  return <div className="row-metrics">
    {rows.map(([title,from,to,unit],i)=><div key={i}>
      <span>{title}</span>
      <b className={to>from?"trial-increase":undefined}>{fmt(from)} → {fmt(to)} {unit}</b>
    </div>)}
  </div>;
}

export function TopTrialPanel({backup,download}:{backup:string;download:(count:number,data:string)=>void}){
  useLanguage();
  const task=useRef<Worker|null>(null);
  const [busy,setBusy]=useState(false);
  const [showLoads,setShowLoads]=useState(false);
  const [index,select]=useState(0);
  const [state,setState]=useState<{source:string;report?:TopTrial}>();
  const report=state?.source===backup?state.report:undefined;
  const option=report?.options[index];
  useEffect(()=>()=>{task.current?.terminate();task.current=null;},[]);
  function stop(){
    task.current?.terminate();task.current=null;setBusy(false);
  }
  function run(){
    if(task.current)return;
    setState(undefined);select(0);setShowLoads(false);
    const fail=()=>{stop();setState({source:backup});};
    try{
      const worker=new Worker(new URL("../lib/packing/top-trial.worker.ts",import.meta.url),{type:"module"});
      task.current=worker;setBusy(true);
      worker.onmessage=({data})=>{
        if(task.current!==worker)return;
        stop();setState({source:backup,report:data.result});
      };
      worker.onerror=worker.onmessageerror=()=>{if(task.current===worker)fail();};
      worker.postMessage(backup);
    }catch{fail();}
  }
  return <div className="row-trial top-trial" data-testid="top-trial">
    <button type="button" className="button small" onClick={busy?stop:run}>
      {busy?tr("取消试算","Cancel search"):tr("试算顶层换位","Compare top moves")}
    </button>
    <span>{tr("将同一列的 1 或 2 个顶箱移到同规格箱顶。仅生成独立副本。","Move one or two top cartons from one stack to matching supports. Separate drafts only.")}</span>
    {state?.source===backup&&!report&&<p role="alert">{tr("无法完成试算，请核对箱重、坐标及原方案装卸路径。","Check carton weights, positions and access in the original plan.")}</p>}
    {report&&<div className="top-results">
      <div role="status">{tr("已比较","Trials")} {report.attempts}
        {!option&&tr(" · 本轮未找到通过复核的改善方案。原单保持不变。"," · No verified improvement in this search. Original unchanged.")}</div>
      {option&&<>
        <div className="top-picks">
          {report.options.map((v,i)=><button type="button" key={i} className="button small" aria-pressed={index===i}
            onClick={()=>select(i)}>{tr("移动","Move")} {v.moves.length} {tr("箱",v.moves.length===1?"carton":"cartons")}</button>)}
          <span>{tr("原方案 → 候选方案","Original → candidate")}</span>
        </div>
        <Comparison report={report} option={option}/>
        <div className="top-warning">
          {option.unverified>0&&<strong>{tr("上压增加且缺少额定值的箱数","Higher loads without ratings")} {option.unverified} · </strong>}
          {tr("上压是静态估算。请复核箱体额定值、重心、装卸及运输固定。","Static estimates only. Check ratings, balance, handling and restraints.")}</div>
        {option.moves.map(v=><div key={v.number} className="top-position">
          <b>{v.sku} {v.set!=null&&<>{tr("套号","Set")} {v.set}</>} · #{v.number} → #{v.newNumber}</b>
          <span>XYZ (mm) <span className="top-vector">{v.from.join(" / ")}</span> <span className="top-vector">→ {v.to.join(" / ")}</span></span>
          <span>{tr("新底箱","New base")} #{v.base}</span>
        </div>)}
        {option.changes.length>0&&<button type="button" className="button small" aria-expanded={showLoads}
          onClick={()=>setShowLoads(v=>!v)}>
          {showLoads?tr("隐藏上压明细","Hide load changes"):tr("查看上压增加的箱号","Show increased loads")} ({option.changes.length})
        </button>}
        {showLoads&&option.changes.length>0&&<div className="top-load-changes">
          {tr("副本箱号 · 原上压 → 新上压 · 额定上限","Draft carton · Old → new top load · Rating")}
          <div className="row-metrics">
            {option.changes.map(v=><div key={v.number}>
              <span>#{v.number} · {v.sku}</span>
              <b>{fmt(v.was)} → {fmt(v.now)} kg</b>
              <span>{tr("额定","Rated")} {v.limit===undefined?tr("待补","unknown"):fmt(v.limit)+" kg"}</span>
            </div>)}
          </div>
        </div>}
        <button type="button" className="button small" onClick={()=>download(option.moves.length,option.copy)}>
          {tr("下载顶层换位副本","Download top-move draft")}</button>
      </>}
    </div>}
  </div>;
}

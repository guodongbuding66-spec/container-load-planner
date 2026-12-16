"use client";

import {useEffect,useRef,useState} from "react";
import {TopSlices} from "./top-slices";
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
    [tr("全层整面至侧壁","Full face to side"),a.wholeSideMm,b.wholeSideMm,"mm"],
    [tr("全层整面至柜端","Full face to end"),a.wholeEndMm,b.wholeEndMm,"mm"],
    [tr("箱面无遮挡 ≥90% 至柜端","≥90% clear to end"),a.broadEndMm,b.broadEndMm,"mm"],
    [tr("箱面无遮挡 ≥90% 至侧壁","≥90% clear to side"),a.broadSideMm,b.broadSideMm,"mm"],
    [tr("侧隙 ≥ 150 mm 截面合计","Side sections ≥ 150 mm"),a.reviewSideAreaMm2/100,b.reviewSideAreaMm2/100,"cm²"],
    [tr("侧隙 > 1 m 截面合计","Side sections > 1 m"),a.wideSideAreaMm2/100,b.wideSideAreaMm2/100,"cm²"],
    [tr("重心高度","Centre of gravity height"),report.z,option.z,"mm"],
    [tr("空隙涉及箱数","Cartons exposed to gaps"),a.affectedCartons,b.affectedCartons,""],
    [tr("全柜估算上压峰值","Overall peak top load"),report.peak,option.peak,"kg"],
    [tr("跨箱承托","Multi-base cartons"),report.bridges,option.bridges,""],
    [tr("缺额定值的受载箱","Loaded cartons without ratings"),report.unknown,option.unknown,""],
    ...option.increases.map(v=>[v.sku+" "+tr("估算上压峰值","peak top load"),v.was,v.now,"kg"] as const)
  ] as const;
  return <div className="row-metrics">
    {rows.map(([title,from,to,unit],i)=><div key={i}>
      <span>{title}</span>
      <b className={(i===5?to<from:to>from)?"trial-increase":undefined}>{fmt(from)} → {fmt(to)} {unit}</b>
    </div>)}
  </div>;
}

export function TopTrialPanel({backup,download}:{backup:string;download:(count:number,data:string,joint:boolean,endComparison:boolean)=>void}){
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
  function run(strict=false,layers=false){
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
      worker.postMessage({backup,strict,layers});
    }catch{fail();}
  }
  return <div className="row-trial top-trial" data-testid="top-trial">
    <button type="button" className="button small" onClick={busy?stop:()=>run()}>
      {busy?tr("取消试算","Cancel search"):tr("试算顶层换位","Compare top moves")}
    </button>
    <button type="button" className="button small" disabled={busy} onClick={()=>run(true)}>
      {tr("严格试算","Strict search")}
    </button>
    <button type="button" className="button small" disabled={busy} onClick={()=>run(false,true)} data-testid="layer-search">
      {tr("多列多层试算","Multi-layer search")}
    </button>
    <span>{tr("仅生成副本。多层试算比较联动调位和可进一步缩短整面端隙的两箱方案，允许新增一处跨箱承托及一只缺额定值的受载箱。严格试算限制重心高度、空隙涉及箱数和各 SKU 上压峰值上升，且不允许缺额定值的箱子增加上压。","Drafts only. Multi-layer search compares combined moves with two-carton alternatives that further reduce full-face end clearance. It allows one additional multi-base carton and one more unrated load-bearing carton. Strict search disallows increases in centre height, exposed carton count, each SKU’s peak load and loads on unrated cartons.")}</span>
    {state?.source===backup&&!report&&<p role="alert">{tr("无法完成试算，请核对箱重、坐标及原方案装卸路径。","Check carton weights, positions and access in the original plan.")}</p>}
    {report&&<div className="top-results">
      <div role="status">{tr("已比较","Trials")} {report.attempts}
        {" · "}{tr("双列","Two stacks")} {report.jointAttempts}
        {report.layers&&<> · {tr("多层组合","Layer combinations")} {report.layerAttempts}</>}
        {report.strict&&<> · {tr("严格试算","Strict search")}{report.restricted>0&&<> · {tr("额外排除","Additional exclusions")} {report.restricted}</>}</>}
        {!option&&tr(" · 本轮未找到通过复核的改善方案。原单保持不变。"," · No verified improvement in this search. Original unchanged.")}</div>
      {option&&<>
        <div className="top-picks">
          {report.options.map((v,i)=><button type="button" key={i} className="button small" aria-pressed={index===i}
            onClick={()=>{select(i);setShowLoads(false);}}>{
              v.endComparison?tr("柜端对照 · 2 箱","End comparison · 2 cartons"):report.layers?(v.moves.length===3?tr("移动 3 箱","Move 3 cartons"):
                v.joint?tr("双列＋两层 · 4 箱","Two stacks + pair · 4"):tr("单列＋两层 · 4 箱","One stack + pair · 4")):
              v.joint?tr("双列移 2 箱","Two stacks · 2 cartons"):v.moves.length===1?tr("移动 1 箱","Move 1 carton"):tr("单列移 2 箱","One stack · 2 cartons")}</button>)}
          <span>{tr("原方案 → 候选方案","Original → candidate")}</span>
        </div>
        <Comparison report={report} option={option}/>
        <div className="top-warning">
          {option.after.broadEndMm>option.after.wholeEndMm&&
            <strong>{tr("部分箱面仍有至少 90% 直通柜端，最长 ","Some faces remain ≥90% clear to the end, up to ")}{fmt(option.after.broadEndMm)} mm{tr("。",". ")}</strong>}
          {option.after.broadSideMm>option.after.wholeSideMm&&
            <strong>{tr("部分箱面仍有至少 90% 直通侧壁，最长 ","Some faces remain ≥90% clear to the side, up to ")}{fmt(option.after.broadSideMm)} mm{tr("。",". ")}</strong>}
          {(option.after.wholeEndMm>report.before.wholeEndMm||option.after.wholeSideMm>report.before.wholeSideMm)&&
            <strong>{tr("整面无遮挡的最大距离增加。","Maximum full-face clearance increases. ")}</strong>}
          {option.after.reviewSideAreaMm2>report.before.reviewSideAreaMm2&&
            <strong>{tr("侧隙达到 150 mm 的截面合计增加。","Total side area at or above 150 mm increases. ")}</strong>}
          {option.unverified>0&&<strong>{tr("上压增加且缺少额定值的箱数","Higher loads without ratings")} {option.unverified} · </strong>}
          {option.unassigned&&<strong>{tr("卸货站次未填全。","Unload stops incomplete. ")}</strong>}
          {report.layers&&<strong>{tr("仅供比较，未按严格条件筛选。","Comparison only. Strict filters are off. ")}</strong>}
          {tr("上压是静态估算。请复核箱体额定值、重心、装卸及运输固定。","Static estimates only. Check ratings, balance, handling and restraints.")}</div>
        <TopSlices report={report} option={option} key={index}/>
        {option.moves.map(v=><div key={v.number} className="top-position">
          <b>{v.sku} {v.set!=null&&<>{tr("套号","Set")} {v.set}</>} · #{v.number} → #{v.newNumber}</b>
          <span>XYZ (mm) <span className="top-vector">{v.from.join(" / ")}</span> <span className="top-vector">→ {v.to.join(" / ")}</span></span>
          <span>{tr("新底箱","New base")} {v.bases.map(b=>"#"+b.number+" ("+fmt(b.percent)+"%)").join(" + ") }</span>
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
        <button type="button" className="button small" onClick={()=>download(option.moves.length,option.copy,option.joint,option.endComparison)}>
          {tr("下载顶层换位副本","Download top-move draft")}</button>
      </>}
    </div>}
  </div>;
}

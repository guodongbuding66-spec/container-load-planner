"use client";
import {useState} from "react";
import {rowTrial} from "../lib/packing/row-trial";
import {tr,useLanguage} from "./language";

const fmt=(n:number)=>Number(n.toFixed(2)).toLocaleString();
export function RowTrial({backup,download}:{backup:string;download:(data:string)=>void}){
  useLanguage();
  const [result,setResult]=useState<ReturnType<typeof rowTrial>>();
  const [error,setError]=useState(false);
  const [busy,setBusy]=useState(false);
  const run=()=>{
    setError(false);setBusy(true);setResult(undefined);
    setTimeout(()=>{
      try{setResult(rowTrial(backup));}catch{setError(true);}finally{setBusy(false);}
    },0);
  };
  const c=result?.change;
  return <div className="row-trial" data-testid="row-trial">
    <button type="button" className="button small" disabled={busy} onClick={run}>
      {busy?tr("正在比较…","Comparing…"):tr("试算整排调位","Compare row shifts")}</button>
    <span>{tr("仅横移整排，保留箱数、承托关系和锁定位置。","Move complete rows sideways. Keep counts, supports and locks.")}</span>
    {error&&<p role="alert">{tr("无法完成比较，请检查原方案的装卸路径和坐标。","Comparison unavailable. Check access and original positions.")}</p>}
    {result&&<div role="status">
      {tr("已试算","Trials")} {result.attempts}
      {!c?tr(" · 本轮未找到同时满足比较条件的改进。"," · No improvement met all criteria in this search."):<>
        <b className="row-shift-summary">
          <span>{tr("移动箱数","Moved cartons")} {c.moved}</span>
          <span>X {fmt(c.start)}–{fmt(c.end)} mm</span>
          <span>Y {c.dy>0?"+":""}{c.dy} mm</span>
        </b>
        <div className="row-metrics">
          {([
            [tr("最大箱间隙","Maximum internal gap"),c.before.largestInternalMm,c.after.largestInternalMm,"mm"],
            [tr("最长端隙","Longest end gap"),c.before.largestEndMm,c.after.largestEndMm,"mm"],
            [tr("全层整面至柜端","Full face to end"),c.before.wholeEndMm,c.after.wholeEndMm,"mm"],
            [tr("全层整面至侧壁","Full face to side"),c.before.wholeSideMm,c.after.wholeSideMm,"mm"],
            [tr("最长端隙截面合计","Area at longest gap"),c.before.longestEndAreaMm2/100,c.after.longestEndAreaMm2/100,"cm²"],
            [tr("超过 3 米截面合计","Area beyond 3 m"),c.before.longEndAreaMm2/100,c.after.longEndAreaMm2/100,"cm²"],
            [tr("最大侧隙","Largest side gap"),c.before.largestSideMm,c.after.largestSideMm,"mm"],
            [tr("侧隙 ≥ 150 mm 截面合计","Side sections ≥ 150 mm"),c.before.reviewSideAreaMm2/100,c.after.reviewSideAreaMm2/100,"cm²"],
            [tr("侧隙 > 1 m 截面合计","Side sections > 1 m"),c.before.wideSideAreaMm2/100,c.after.wideSideAreaMm2/100,"cm²"],
            [tr("横向偏心距","Lateral centre offset"),c.original,c.balance,"mm"],
            [tr("扣除预留后门侧最小余量","Minimum side margin at door after reserves"),c.originalMargin,c.margin,"mm"]
          ] as const).map(([title,a,b,unit])=><div key={title}><span>{title}</span><b>{fmt(a)} → {fmt(b)} {unit}</b></div>)}
        </div>
        {c.after.reviewSideAreaMm2>c.before.reviewSideAreaMm2&&<strong className="row-caution">{tr("侧隙达到 150 mm 的截面合计增加。","Side area at or above 150 mm increases.")}</strong>}
        {c.margin<c.originalMargin&&<strong className="row-caution">{tr("门侧余量减少，需实测确认。","Less room at the door. Confirm physical clearance.")}</strong>}
        <span>{tr(" 仅供比较，未应用。装卸、承重和固定需重新复核。"," Comparison only. Recheck access, ratings and restraints.")}</span>
        <button type="button" className="button small" onClick={()=>download(c.copy)}>{tr("下载调位副本","Download shifted draft")}</button>
      </>}
    </div>}
  </div>;
}

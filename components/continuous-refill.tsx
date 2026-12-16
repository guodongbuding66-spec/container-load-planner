"use client";

import {useEffect,useRef,useState} from "react";
import type {RefillResult} from "../lib/packing/continuous-refill";
import {refillProducts} from "../lib/packing/refill-products";
import type {TransportGap} from "../lib/packing/transport-gaps";
import type {PackingResult,ProductInput} from "../lib/packing/types";
import {tr,useLanguage} from "./language";

const fmt=(n:number)=>Number(n.toFixed(2)).toLocaleString();

function RefillSummary({r}:{r:RefillResult}){
  const a=r.before,b=r.after;
  const rows=[
    [tr("已装箱数","Cartons"),a.count,b.count,""],
    [tr("总重","Weight"),a.weight,b.weight,"kg"],
    [tr("最大箱间隙","Largest internal gap"),a.internal,b.internal,"mm"],
    [tr("最大局部侧隙","Largest side gap"),a.side,b.side,"mm"],
    [tr("侧隙 ≥ 150 mm 截面合计","Side sections ≥ 150 mm"),a.reviewSide,b.reviewSide,"cm²"],
    [tr("侧隙 > 1 m 截面合计","Side sections > 1 m"),a.wideSide,b.wideSide,"cm²"],
    [tr("最长端隙","Longest end gap"),a.end,b.end,"mm"],
    [tr("最长端隙截面合计","Area at longest end gap"),a.longest,b.longest,"cm²"],
    [tr("超过 3 米的端隙截面合计","End sections over 3 m"),a.area,b.area,"cm²"],
    [tr("空隙涉及箱数","Exposed cartons"),a.affected,b.affected,""],
    [tr("重心高度","Centre height"),a.z,b.z,"mm"],
    [tr("跨箱承托","Shared supports"),a.bridges,b.bridges,""],
    [tr("全柜上压峰值","Peak top load"),a.peak,b.peak,"kg"],
    [tr("缺额定值的受载箱","Unrated loaded cartons"),a.unknown,b.unknown,""],
    ...r.increases.map(v=>[v.sku+" "+tr("上压峰值","peak load"),v.was,v.now,"kg"] as const)
  ] as const;
  return <div className="row-metrics">{rows.map(([label,from,to,unit],i)=>
    <div key={i}><span>{label}</span><b className={i>=2&&to>from?"trial-increase":undefined}>
      {fmt(from)} → {fmt(to)} {unit}</b></div>)}</div>;
}

function RefillMap({r,plan,gap}:{r:RefillResult;plan:PackingResult;gap?:TransportGap}){
  const [index,select]=useState(0);
  const {site:s}=r.moves[index];
  const z=gap?(Math.max(s.z,gap.z)+Math.min(s.z+s.dz,gap.z+gap.dz))/2:s.z+s.dz/2;
  const {container:c,clearance:d}=plan;
  const stroke=Math.min(c.width,c.length)/180;
  return <>
    <div className="slice-choices">{r.moves.map(({number},i)=>
      <button key={number} type="button" className="button small" aria-pressed={i===index}
        onClick={()=>select(i)}>{tr("副本","Draft")} #{number}</button>)}</div>
    <div className="slice-pair">{[false,true].map(after=><figure key={String(after)}>
      <figcaption>{after?tr("补装后 · 深绿为选中箱","Draft · selected carton in teal"):gap?
        tr("原方案 · 橙色为局部空隙","Original · local gap in orange"):tr("原方案 · 虚线为拟补箱位","Original · proposed position outlined")} · Z {z} mm</figcaption>
      <svg role="img" aria-label={after?tr("补装后","After refill"):tr("补装前","Before refill")}
        viewBox={[-d,-d,c.length,c.width].join(" ")}>
        {plan.placements.map(b=>b.z<=z&&z<b.z+b.dz&&<rect key={b.id} x={b.x} y={b.y} width={b.dx} height={b.dy}
          fill="#a1bac9" stroke="#fff" strokeWidth={stroke}/>)}
        {!after&&gap&&<rect x={gap.x} y={gap.y} width={gap.dx} height={gap.dy} fill="#f6ac49"/>}
        {after&&r.moves.map(({number,site:b})=>b.z<=z&&z<b.z+b.dz&&<rect key={number}
          x={b.x} y={b.y} width={b.dx} height={b.dy} fill={s===b?"#005a53":"#59b7aa"} stroke="#fff" strokeWidth={stroke}/>)}
        {!after&&<rect x={s.x} y={s.y} width={s.dx} height={s.dy} stroke="#004e4c" strokeWidth={stroke*2} strokeDasharray={stroke*4} fill="none"/>}
      </svg>
    </figure>)}</div>
    <div>{tr("箱位","Position")} XYZ　{s.x} / {s.y} / {s.z} mm · {s.dx} × {s.dy} × {s.dz} mm</div>
    <div>{tr("同高连续承托长度","Supported run at this level")} {s.span} mm · {tr("底箱","Supports")} {r.moves[index].supports.map(n=>"#"+n).join(" / ")||tr("地板","Floor")}</div>
  </>;
}

type Props={backup:string;plan:PackingResult;products:ProductInput[];gaps:TransportGap[];download:(data:string)=>void};

export function ContinuousRefill({backup,plan,products,gaps,download}:Props){
  useLanguage();
  const lines=refillProducts(plan,products);
  const [line,setLine]=useState("");
  const [scope,setScope]=useState("");
  const [limit,setLimit]=useState(2);
  const [pending,setPending]=useState(false);
  const [state,setState]=useState<{source:string;backup:string;result?:RefillResult}>();
  const task=useRef<Worker|null>(null);
  useEffect(()=>()=>{task.current?.terminate();task.current=null;},[]);
  const product=lines.find(p=>p.id===line)??lines[0];
  if(!product)return null;
  const short=plan.metrics.loadedCount<plan.metrics.requestedCount;
  const gap=gaps.find(g=>g.id===scope);
  const key=JSON.stringify([product.id,scope,limit]);
  const matches=state?.source===key&&state.backup===backup;
  const r=matches?state.result:undefined;
  function stop(){
    task.current?.terminate();task.current=null;setPending(false);
  }
  function run(){
    setState(undefined);
    try{
      const w=new Worker(new URL("../lib/packing/continuous-refill.worker.ts",import.meta.url),{type:"module"});
      task.current=w;setPending(true);
      w.onmessage=({data})=>{
        if(task.current!==w)return;
        stop();setState({backup,source:key,result:data.result});
      };
      w.onerror=w.onmessageerror=()=>{if(task.current===w){stop();setState({backup,source:key});}};
      w.postMessage({backup,productId:product.id,gapId:scope,limit});
    }catch{stop();setState({backup,source:key});}
  }
  return <div className="row-trial continuous-refill" data-testid="continuous-refill">
    <strong>{short?tr("保留箱位补余货","Refill missing cartons"):tr("订单已装齐 · 额外补货试算","Order complete · trial extra cargo")}</strong>
    <div>{tr("原箱位不动，检查同一高度可连通的完整承托面。只试独立箱或一箱一套，副本会重排装入顺序。","Keep all positions and join fully supported areas at one level. Single-carton lines only. The draft recalculates loading order.")}</div>
    <div className="refill-controls">
      <label>{tr("箱规","Carton")}<select disabled={pending} value={product.id} onChange={e=>setLine(e.target.value)}>
        {lines.map((p,i)=><option key={p.id} value={p.id}>{i+1} · {p.sku} · {p.length}×{p.width}×{p.height}</option>)}</select></label>
      <label>{tr("搜索位置","Search area")}<select disabled={pending} value={scope} onChange={e=>setScope(e.target.value)}>
        <option value="">{tr("全柜","Entire container")}</option>
        {gaps.map((g,i)=><option key={g.id} value={g.id}>{i+1} · {g.kind==="container-end"?tr("端隙","End"):g.kind==="side-wall"?tr("侧隙","Side"):tr("箱间","Internal")} · {fmt(g.distanceMm)} mm</option>)}
      </select></label>
      <label>{tr("试算上限（箱）","Trial limit (cartons)")}<select value={limit} disabled={pending} onChange={e=>setLimit(Number(e.target.value))}>
        {Array.from({length:8},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label>
      <button type="button" className="button small" onClick={pending?stop:run}>{pending?tr("取消试算","Cancel search"):tr("检查连续空间","Check contiguous space")}</button>
    </div>
    {gap&&<div>{tr("局部范围","Local patch")} {gap.dx} × {gap.dy} × {gap.dz} mm · XYZ {gap.x} / {gap.y} / {gap.z} mm · {tr("允许跨出该段，每箱须与该段相交。","Cartons must intersect this patch but may extend beyond it.")}</div>}
    {matches&&!r&&<div role="alert">{tr("试算未完成，请检查原方案和箱规。","Unable to complete the trial. Check the original plan and carton.")}</div>}
    {r&&<>
      <div role="status"><b>{r.sku} · {r.moves.length?
        tr(`副本补入 ${r.moves.length} 箱`,`Draft adds ${r.moves.length} carton(s)`):
        tr("本轮未生成补装副本","No draft from this search")}</b> · {tr("复核位置","Positions tested")} {r.attempts}
        {short&&<> · {tr("订单还缺","Still missing")} {r.remaining-r.moves.length}</>}</div>
      {r.first&&<div>{tr("全柜搜索 · 补箱底面支撑要求 100%","Whole container · 100% base support required")} · {r.first.planes} {tr("个高度","levels")}
        {r.first.strips.map(t=><div key={t.width}>{tr("宽","Width")} {t.width} mm · {tr("可用长度 / 需要长度","Available / required")} {t.length} / {t.need} mm
          {t.length<t.need&&<b> · {tr("差","Short by")} {t.need-t.length} mm</b>}</div>)}</div>}
      {r.unavailable&&<div>{tr("当前形状、尺寸精度或数据量超出扫描范围。","Shape, precision or size exceeds scan limits.")}</div>}
      {r.pathBlocked&&<div role="alert">{tr("原方案存在装卸路径冲突，请先重排。","Resolve access conflicts in the original plan first.")}</div>}
      {!!gap&&r.first?.hasSpace&&!r.candidates&&<div>{tr("本轮未找到与该段相交的候选位，可切换全柜。","No sampled position intersects this patch. Try the entire container.")}</div>}
      {Object.values(r.failures).some(Boolean)&&<div>{tr("排除次数","Rejected")} · {tr("装卸","Access")} {r.failures.access} · {tr("承重或装载校验","Load validation")} {r.failures.validation} · {tr("空隙","Gaps")} {r.failures.gap} · {tr("目标或平衡","Limits or balance")} {r.failures.target}</div>}
      {r.copy&&<>
        <RefillSummary r={r}/>
        <div className="top-warning">{tr("仅供试算，须复核上压、跨箱承托和运输固定。下列箱号按副本顺序。","Trial only. Verify loads, shared supports and restraints. Numbers refer to the draft.")}
          {r.unassigned&&tr("卸货站次未填全。"," Delivery stops incomplete.")}
          {!!r.unverified.length&&<div>{tr("上压增加且缺额定值","Higher load without rating")} · {r.unverified.length} {tr("箱","cartons")} · {r.unverified.map(n=>"#"+n).join(" ")}</div>}</div>
        <RefillMap plan={plan} r={r} gap={gap}/>
        <button className="button small" type="button" onClick={()=>download(r.copy)}>{tr("下载待复核副本","Download review draft")}</button>
      </>}
      <div>{(r.clipped||r.limited)&&tr("已达本轮搜索限制。","Search limit reached. ")}{tr("有限试算，不代表最大容量。","Bounded search. Capacity may be higher.")}</div>
    </>}
  </div>;
}

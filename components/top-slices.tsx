"use client";

import {useState} from "react";
import type {TopTrial} from "../lib/packing/top-trial";
import {BROAD_FACE_RATIO,facePercent} from "../lib/packing/transport-gaps";
import {usablePatch} from "../lib/packing/usable-patch";
import {tr} from "./language";

type Variant=TopTrial["options"][number];
type Gap=TopTrial["before"]["examples"][number];

function Slice({report,boxes,caption,index,gap}:{report:TopTrial;boxes:TopTrial["geometry"];
  caption:string;index?:number;gap?:Gap}){
  const box=index===undefined?undefined:boxes[index-1];
  const z=gap?gap.z+gap.dz/2:box?box[2]+box[5]/2:0;
  const {length,width,clearance}=report;
  const stroke=Math.max(1,Math.min(length,width)/220);
  const dimensions=gap?[gap.dx,gap.dy,gap.dz]:box?.slice(3);
  const usable=gap?usablePatch(report,gap):undefined;
  const origin=gap?[gap.x,gap.y,gap.z]:box?.slice(0,3);
  return <figure>
    <figcaption><b>{caption} {index!==undefined?"#"+index:""}</b> · Z {Number(z.toFixed(2))} mm</figcaption>
    <svg viewBox={[-clearance,-clearance,length,width].join(" ")} role="img"
      aria-label={caption+" · Z "+z+" mm"}>
      {boxes.map(([x,y,h,l,w,d],i)=>z>=h&&z<h+d&&
        <rect key={i} x={x} y={y} width={l} height={w} stroke="#f8fafc" strokeWidth={stroke}
          fill={i+1===index?"#006259":"#a1bac9"} data-selected={i+1===index||undefined}/>)}
      {gap&&<rect x={gap.x} y={gap.y} width={gap.dx} height={gap.dy} fill="#f59e0b"
        stroke="#a44b09" strokeWidth={stroke} data-gap={gap.kind}/>}
    </svg>
    {dimensions?<span>{tr("长 × 宽 × 高","L × W × H")}　{dimensions.join(" × ")} mm<br/>
      XYZ　{origin?.join(" / ")} mm</span>:tr("没有对应空隙","No matching gap")}
    {gap?.faceFraction!==undefined&&<span>#{gap.cartonNumber} · {gap.sku} · {tr("箱面无遮挡","Unobstructed face")} {facePercent(gap.faceFraction)}</span>}
    {usable&&<div className="patch-fit">
      {tr("扣除预留","After reserves")}　{usable.map(n=>Number(n.toFixed(3))).join(" × ")} mm
      {Math.min(...usable)<report.minEdge-1e-5?
        <b>{tr("该段最短边","Shortest side")} {Number(Math.min(...usable).toFixed(3))} mm
          {tr("，小于已装箱最短边"," is below the shortest loaded carton edge of ")} {report.minEdge} mm
          {tr("。该段单独放不下同规格整箱。",". No loaded carton size fits this patch alone.")}</b>:
        <span>{tr("仅凭尺寸不能确认可补箱，仍需核对支撑与装卸。","Dimensions alone cannot establish fit. Check support and access.")}</span>}
    </div>}
  </figure>;
}

// The two maxima can be in different lanes. Slice through each actual
// patch, label both heights and never render the combined area as a cuboid.
export function TopSlices({report,option}:{report:TopTrial;option:Variant}){
  const [choice,setChoice]=useState(0);
  const cuts=[
    {kind:"side-wall",whole:true,label:tr("整面至侧壁","Full face to side")},
    {kind:"container-end",whole:true,label:tr("整面至柜端","Full face to end")},
    {kind:"side-wall",whole:false,broad:true,label:tr("≥90% 至侧壁","≥90% clear to side")},
    {kind:"container-end",whole:false,broad:true,label:tr("≥90% 至柜端","≥90% clear to end")},
    {kind:"side-wall",whole:false,label:tr("最大侧隙","Largest side gap")},
    {kind:"container-end",whole:false,label:tr("最长端隙","Longest end gap")},
    {kind:"between-cargo",whole:false,label:tr("最大箱间隙","Largest internal gap")},
  ].filter(c=>[report.before,option.after].some(r=>c.broad?
    (c.kind==="side-wall"?r.broadSideMm>r.wholeSideMm:r.broadEndMm>r.wholeEndMm):r.examples.some(e=>e.kind===c.kind&&(!c.whole||e.wholeFace))));
  const move=option.moves[choice],cut=cuts[choice-option.moves.length];
  const largest=(list:Gap[])=>cut?list.filter(e=>e.kind===cut.kind&&(!cut.whole||e.wholeFace)&&(!cut.broad||(e.faceFraction??0)>=BROAD_FACE_RATIO))
    .sort((a,b)=>b.distanceMm-a.distanceMm)[0]:undefined;
  const labels=[...option.moves.map(m=>tr("原箱 #","Carton #")+m.number),...cuts.map(c=>c.label)];
  return <div className="top-slices">
    <div className="slice-choices" role="group" aria-label={tr("剖面对照","Compare slices")}>
      {labels.map((label,i)=><button type="button" className="button small" key={i}
        aria-pressed={i===choice} onClick={()=>setChoice(i)}>{label}</button>)}
    </div>
    <div className="slice-pair">
      <Slice report={report} boxes={report.geometry} caption={tr("原方案","Original")}
        index={move?.number} gap={largest(report.before.examples)}/>
      <Slice report={report} boxes={option.geometry} caption={tr("副本","Draft")}
        index={move?.newNumber} gap={largest(option.after.examples)}/>
    </div>
    <span>{tr("俯视，右侧为柜门。","Top view, doors on the right. ")}
      {move?tr("深绿标出同一箱。两图各取箱体中间高度。","Teal marks the same carton at its mid-height in each plan."):
        cut.broad?tr("两图分别定位无遮挡比例至少 90% 的最远箱面。橙色只画出其中一段。","Each view locates the farthest face with ≥90% clear. Orange shows one patch only."):
        cut.whole?tr("橙色标出各方案整张箱面无遮挡的最大净空，距离含预留。","Orange marks the largest clearance across a full carton face, including reserves."):
        tr("橙色标出各方案最长的一处局部空隙，位置和高度可能不同。尺寸只对应这一处。","Orange marks one maximum gap per plan. Positions and heights can differ. Dimensions refer to that patch only.")}</span>
  </div>;
}

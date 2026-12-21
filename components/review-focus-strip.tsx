"use client";
import {facePercent} from "../lib/packing/transport-gaps";
import {tr,useLanguage} from "./language";
import {footprintLabel} from "../lib/packing/carton-footprints";
import type {ReviewFocus,ReviewPick} from "../lib/packing/review-focus";

const fmt=(n:number)=>Number(n.toFixed(2)).toLocaleString();
export function ReviewFocusStrip({focus,select}:{focus:ReviewFocus;select:(next:ReviewPick|null)=>void}){
  useLanguage();
  const {mark:m,ids,index,kind}=focus;
  const jump=(step:number)=>select({kind,id:ids[(index+step+ids.length)%ids.length]});
  const bridge=focus.bridge;
  const area=focus.gap?(focus.gap.axis==="x"?m.dy:m.dx)*m.dz:m.dx*m.dy;
  return <section className="review-focus-strip" data-testid="review-focus" aria-label={tr("标注复核","Marker review")}>
    <div className="focus-actions">
      <strong>{bridge?tr("跨箱承托","Shared support"):tr("空隙截面","Gap section")}　<bdi dir="ltr">{index+1} / {ids.length}</bdi></strong>
      {ids.length>1&&<>
        <button className="button small ghost" type="button" onClick={()=>jump(-1)}>{tr("上一处","Previous")}</button>
        <button className="button small ghost" type="button" onClick={()=>jump(1)}>{tr("下一处","Next")}</button>
      </>}
      <button className="button small ghost" type="button" onClick={()=>select(null)}>{tr("清除标注","Clear marker")}</button>
    </div>
    <div className="focus-body">
      {bridge&&<svg className="footprint-preview" viewBox={`${bridge.box.x} ${bridge.box.y} ${bridge.box.dx} ${bridge.box.dy}`} role="img" aria-label={tr("箱底重叠示意","Base overlap")}>
        <rect x={bridge.box.x} y={bridge.box.y} width={bridge.box.dx} height={bridge.box.dy} fill="#e1e7ec"/>
        {bridge.patches.map(({region:r})=><rect key={r.id} x={r.x} y={r.y} width={r.dx} height={r.dy}
          fill="#87c5c2" stroke="#174957" strokeWidth={.6} vectorEffect="non-scaling-stroke"/>)}
        <rect x={m.x} y={m.y} width={m.dx} height={m.dy} fill="#ff9c31"/>
        <circle cx={m.x+m.dx/2} cy={m.y+m.dy/2} r={Math.min(bridge.box.dx,bridge.box.dy)*.084}
          fill="none" stroke="#933b04" strokeWidth={2} vectorEffect="non-scaling-stroke"/>
      </svg>}
      <div className="focus-description">
        <div aria-live="polite">
          {focus.kind==="support"?<>
            <b>#{focus.bridge.number} {focus.bridge.box.sku}　{tr("底箱","Base")} #{focus.patch.number} {focus.patch.box.sku}</b>
            <span>{fmt(m.dx)} × {fmt(m.dy)} mm　·　{footprintLabel(focus.patch.percent)}</span>
          </>:<>
            <b>{focus.wholeMaximum?tr("全层整面最大值 · ","Full-face maximum across tiers · "):focus.broadMaximum?tr("箱面无遮挡 ≥90% 最大值 · ","Maximum with ≥90% clear · "):focus.maximum&&tr("当前方案 · 同类最大值 · ","Current plan · Maximum in category · ")}{focus.gap.cartonNumber&&"#"+focus.gap.cartonNumber+" "}{focus.gap.sku} {focus.gap.neighborSku&&" / "+focus.gap.neighborSku}　{m.caption}</b>
            {focus.complete&&focus.gap.faceFraction!==undefined&&<span>{tr("此箱面无遮挡","Unobstructed face")} {facePercent(focus.gap.faceFraction)}</span>}
            <span>{tr("截面","Section")} {fmt(focus.gap.axis==="x"?m.dy:m.dx)} × {fmt(m.dz)} mm</span>
          </>}
          <span>{fmt(area/100)} cm²</span><span>XYZ (mm)　<bdi dir="ltr">{[m.x,m.y,m.z].map(fmt).join(" / ")}</bdi></span>
        </div>
        {bridge&&<div className="contact-options">{bridge.patches.map(p=>
          <button type="button" key={p.box.id} aria-pressed={p.region===m} onClick={()=>select({kind:"support",id:bridge.box.id,lowerId:p.box.id})}>
            #{p.number} · {footprintLabel(p.percent)}
          </button>)}</div>}
        <p>{bridge?tr("圆圈定位所选重叠面，橙色显示实际范围，占比按上箱完整底面积计算。承重需另行核实。","The ring locates the orange overlap as a share of the full upper base. Check load ratings separately."):
          focus.wholeMaximum?tr("此箱整面至柜壁无遮挡，距离包含预留。请核对该层承托与固定。","This entire face is clear to the wall, including reserves. Review support and securing at this tier."):
          focus.broadMaximum?tr("红色只标出该面的一段净空。占比合计同一箱面朝该壁无遮挡的区域，分离区域不能拼成箱位。","Red shows one patch. The share sums visible areas on this face toward this wall. Separate patches cannot be joined into a slot."):
          focus.maximum?tr("红色标出当前方案中这一类空隙的最大值。请核对整箱尺寸、承托和进柜路径。","Red marks a maximum gap in this category. Check carton size, support and entry."):
          tr("橙色为这一处局部净空。可否补货仍需核对整箱尺寸、支撑和进柜路径。","Orange marks one local gap. Check dimensions, support and entry before adding cargo.")}</p>
      </div>
    </div>
  </section>;
}

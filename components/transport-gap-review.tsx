"use client";

import { gapCsv } from "../lib/packing/gap-csv";
import type { PackingResult } from "../lib/packing/types";
import {footprintLabel} from "../lib/packing/carton-footprints";
import type {Bridge,ReviewPick} from "../lib/packing/review-focus";
import { AlertTriangle, Focus } from "lucide-react";
import { tr, useLanguage } from "./language";
import { BROAD_FACE_RATIO, TRANSPORT_GAP_REVIEW_MM, screenedRearRecess, type TransportGap, type TransportGapReport } from "../lib/packing/transport-gaps";

const mm = (value: number) => `${Number(value.toFixed(1)).toLocaleString()} mm`;
const gapKind = (kind: TransportGap["kind"]) => {
  if (kind === "between-cargo") return tr("货物之间", "Between cartons");
  if (kind === "side-wall") return tr("货物与侧壁", "Carton to side wall");
  return tr("货物与柜端", "Carton to container end");
};

export function TransportGapReview({ auditError, plan, report, selected, onSelect, bridges, disabled, onRatings, trial }: {
  auditError: boolean;
  plan: PackingResult;
  report?: TransportGapReport;
  selected?: string;
  bridges:Bridge[];
  disabled:boolean;
  trial?: React.ReactNode;
  onRatings?:()=>void;
  onSelect: (gap: ReviewPick | null) => void;
}) {
  useLanguage();
  if (!report) return null;
  const support=report.supportReview;
  const rearProfile=report.endBoundaries?.heightProfile;
  const rearScreen=report.endBoundaries?screenedRearRecess(report.endBoundaries):null;
  function metric(kind:TransportGap["kind"],label:string,value:number,whole:boolean|"broad"=false){
    const target=report?.examples.find(g=>g.kind===kind&&g.distanceMm===value&&(whole==="broad"?(g.faceFraction??0)>=BROAD_FACE_RATIO:!whole||g.wholeFace));
    if(!target||!report?.complete)return <span>{label} <b>{mm(value)}</b></span>;
    return <button type="button" className="button small ghost" disabled={disabled} data-gap-focus={whole==="broad"?"broad-"+kind:whole?"whole-"+kind:kind}
      aria-pressed={selected===target.id} onClick={()=>onSelect(selected===target.id?null:{kind:"gap",id:target.id})}>
      <Focus size={14} aria-hidden="true"/>{label} <b>{mm(value)}</b>
    </button>;
  }
  return <details className="transport-gap-review" data-testid="transport-gap-review">
    <summary>
      <AlertTriangle size={16} aria-hidden="true"/>
      <strong>{tr("运输固定与空隙复核", "Transport securing and gap review")}</strong>
      {!report.complete && <strong>{tr("仅部分扫描", "Partial scan")}</strong>}
      {(report.complete||report.largestInternalMm>0)&&<span>{tr("最大货物间空隙", "Largest gap between cartons")} {mm(report.largestInternalMm)}</span>}
      {report.maxCumulativeMm>0 && <span>{tr("同向箱间累计最大", "Largest same-line sum")} {mm(report.maxCumulativeMm)}</span>}
      {report.closedWalls&&report.complete&&<span data-testid="whole-gap-summary">{tr("全层整面最大净空","Full-face maxima across tiers")} · {tr("侧壁","Side")} <b>{mm(report.wholeSideMm)}</b> · {tr("柜端","End")} <b>{mm(report.wholeEndMm)}</b></span>}
      {report.closedWalls&&report.complete&&report.broadEndMm>report.wholeEndMm&&
        <strong>{tr("箱面无遮挡 ≥90% 至柜端","≥90% clear to end")} {mm(report.broadEndMm)}</strong>}
      {report.closedWalls&&report.complete&&report.broadSideMm>report.wholeSideMm&&
        <strong>{tr("箱面无遮挡 ≥90% 至侧壁","≥90% clear to side")} {mm(report.broadSideMm)}</strong>}
      {report.closedWalls&&report.complete&&(report.openPatchSideMm>report.broadSideMm||report.openPatchEndMm>report.broadEndMm)&&
        <span>{tr("已定位的大截面净空","Detected wide opening")} · {tr("侧壁","Side")} <b>{mm(report.openPatchSideMm)}</b> · {tr("柜端","End")} <b>{mm(report.openPatchEndMm)}</b></span>}
      {report.closedWalls&&report.complete&&<span>{tr("底层整面至侧壁","Floor face to side wall")} {mm(report.floorSideMm)} · {tr("至柜端","To end")} {mm(report.floorEndMm)}</span>}
      {!!support?.spanning&&<span>{tr("跨箱承托","Multi-box support")} {support.spanning}</span>}
      {report.complete&&report.endBoundaries&&<span data-testid="rear-clear-suffix">
        {tr("货物最后端至柜门的整段余量","Clear rear suffix beyond all cargo")} <b>{mm(report.endBoundaries.clearRearMm)}</b>
      </span>}
      <span>{tr("运输固定需单独核验","Check restraints separately")}</span>
    </summary>
    {report.complete && <button type="button" className="button small ghost" disabled={disabled || auditError} onClick={() => {
      const csv = gapCsv(plan);
      if (!csv) return window.alert(tr("扫描未完成，未导出","Scan incomplete. No file exported."));
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "transport-gaps-" + Date.now() + ".csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    }}>{tr("导出全部空隙截面 CSV","Export all gap sections (CSV)")}</button>}
    <p>{tr(
      `箱间距离按同一水平线计算。全层整面统计各高度整张箱面至柜壁无遮挡的最大距离，包含预留。底层只计落地箱。局部截面可能很窄，不能代表整箱能移动的距离。XYZ 以有效区为原点，负值表示空隙延伸到柜壁预留区。列出各项最大值及部分 ≥ ${TRANSPORT_GAP_REVIEW_MM} mm 的壁端截面。`,
      `Internal gaps use one horizontal line. Full-face maxima use unobstructed faces across all tiers, including reserves. Floor values use floor cartons only. A narrow strip does not imply room to move a carton. XYZ marks the gap start relative to the usable origin. Negative coordinates are in the wall reserve. Maxima and selected wall or end sections ≥ ${TRANSPORT_GAP_REVIEW_MM} mm are shown.`,
    )}</p>
    {report.complete&&report.closedWalls&&<p>{tr("≥90% 统计同一箱面朝同一柜壁无遮挡的面积占比，包含整面。仅供比较。分开的区域不能拼成一个箱位，比例也不能判定运输安全。","≥90% sums clear areas of one face toward one wall, including full faces. For comparison only. Separate patches cannot form one slot. This percentage does not establish transport safety.")}</p>}
    {report.complete&&report.closedWalls&&<p>{tr("检出的开口尺寸用于定位和拦截，不代表已穷举最大开口。","Detected openings locate and block risky gaps. These measurements are not exhaustive maxima.")}</p>}
    {report.complete&&report.endBoundaries&&<p data-testid="rear-void-policy">
      {tr("柜端原始测量仍显示。门端按同一高程最靠门实货区分正常退台与凹空，未完成复核时保留全高保守判定；固定柜头和侧壁规则不变。现场固定与承重仍需核验。","Raw end readings remain visible. At each height, the rearmost cargo separates a normal door step from a recess. Incomplete data keep the more conservative full-height screen. The fixed head and side wall rules are unchanged. Restraints and bearing still require review.")}
      {" · "}{tr("固定柜头","Fixed head")} <b>{mm(Math.max(report.endBoundaries.fixedHead.broadMm,report.endBoundaries.fixedHead.floorMm,report.endBoundaries.fixedHead.openPatchMm))}</b>
      {" · "}{tr("伸入货区的门端凹空","Door recess inside cargo zone")} <b>{mm(rearScreen!.mm)}</b>
    </p>}
    {report.complete&&rearProfile?.complete&&!!rearProfile.bands?.length&&<p data-testid="rear-height-profile">
      {tr("同高程门端退台","Same-height rear profile")}
      {" · "}<b>{mm(Math.min(...rearProfile.bands.map(b=>b.clearRearMm)))}–{mm(Math.max(...rearProfile.bands.map(b=>b.clearRearMm)))}</b>
      {" · "}{tr("连续宽口相对深度","Relative depth of continuous opening")} <b>{mm(rearProfile.largestContinuousRelativeRecessMm??0)}</b>
      {" · "}{tr("只判断几何空隙，不替代现场固定、承重或签核。","Geometry only, not field securing, bearing, or sign-off.")}
    </p>}
    {report.complete&&rearProfile&&!rearProfile.complete&&<p>{tr("同高程门端复核未完成，继续按保守规则判定。","Same-height rear review is incomplete; the conservative screen remains in effect.")}</p>}
    {support&&support.peakKg>0&&<p>{tr("最大静态上压估算","Peak estimated static top load")} <b>{support.peakSku} · {Number(support.peakKg.toFixed(2))} kg</b>
      {support.unknown>0&&<> · {tr("缺少上压额定值的受载箱","Loaded cartons without ratings")} {support.unknown} {onRatings&&<button type="button" className="button small ghost" disabled={disabled} data-testid="open-ratings" onClick={onRatings}>
        {tr("批量录入承重","Enter ratings")}
      </button>}</>}
      {" · "}{tr("按接触面积分配，未验证抗倾覆能力。","Area-based estimate. Resistance to tipping is unverified.")}</p>}
    {support&&support.spanning>0&&<>
      <p>{tr("按最小重叠占比排序，点选查看接触面","Smallest overlaps first. Select to inspect contact.")} · <bdi dir="ltr">{Math.min(20,bridges.length)} / {bridges.length}</bdi></p>
      <p className="support-locations">{bridges.slice(0,20).map(b=><button type="button" className="button small ghost" key={b.box.id}
        disabled={disabled} aria-pressed={selected===b.box.id} onClick={()=>onSelect(selected===b.box.id?null:{kind:"support",id:b.box.id})}>
        #{b.number} · {b.box.sku} · {b.patches.length} {tr("个底箱","supports")} · {footprintLabel(b.patches[0].percent)}</button>)}</p>
    </>}
    {!report.complete && <p>{tr("当前为部分扫描。异形、附件和超出扫描预算的货物需要另行复核。", "Partial scan. Review non-rectangular shapes, accessories and cargo beyond the scan budget separately.")}</p>}
    {report.examples.length > 0 && <>
      <div className="transport-gap-metrics">
        {metric("between-cargo",tr("箱间", "Between cartons"),report.largestInternalMm)}
        <span>{tr("至邻箱的最大整面净空", "Maximum travel to a neighbor")} <b>{mm(report.largestClearTravelMm)}</b></span>
        {report.closedWalls&&report.complete&&<>
          {metric("side-wall",tr("全层整面至侧壁","Full face to side"),report.wholeSideMm,true)}
          {metric("container-end",tr("全层整面至柜端","Full face to end"),report.wholeEndMm,true)}
          {report.broadSideMm>report.wholeSideMm&&metric("side-wall",tr("≥90% 至侧壁","≥90% clear to side"),report.broadSideMm,"broad")}
          {report.broadEndMm>report.wholeEndMm&&metric("container-end",tr("≥90% 至柜端","≥90% clear to end"),report.broadEndMm,"broad")}
        </>}
        {report.closedWalls&&<>{metric("side-wall",tr("局部至侧壁", "Local strip to side wall"),report.largestSideMm)}
        {metric("container-end",tr("局部至柜端", "Local strip to end"),report.largestEndMm)}</>}
      </div>
      {report.complete && report.closedWalls && report.longestEndAreaMm2>0 &&
        <p data-testid="longest-end-area">
          {tr("最长柜端空隙对应的截面合计","Combined section at the longest end gap")} <b>{Number((report.longestEndAreaMm2/100).toFixed(2)).toLocaleString()} cm²</b>
          {report.longEndAreaMm2>0&&<> · {tr("距柜端超过 3 m 的截面合计","Combined sections over 3 m from an end")} <b data-testid="long-end-sections">{Number((report.longEndAreaMm2/100).toFixed(2)).toLocaleString()} cm²</b> · {tr("3 m 仅用于比较方案","3 m is for comparison only")}</>}
          {" · "}{tr("可能分布在不同位置，不能拼成一个箱位。","Separate patches cannot be combined into one carton position.")}
        </p>}
      {report.complete&&report.closedWalls&&report.reviewSideAreaMm2>0&&<p data-testid="side-sections">
        {tr("侧隙 ≥ 150 mm 截面合计","Side sections ≥ 150 mm")} <b>{Number((report.reviewSideAreaMm2/100).toFixed(2)).toLocaleString()} cm²</b>
        {" · "}{tr("其中 > 1 m","of which > 1 m")} <b>{Number((report.wideSideAreaMm2/100).toFixed(2)).toLocaleString()} cm²</b>
        {" · "}{tr("沿两侧柜壁分别累计。两档有重叠，仅用于比较。","Both sides combined. The larger gaps are a subset. For comparison only.")}
      </p>}
      {trial}
      {report.examples.length>8&&<p>{tr("下列为前 8 处。选中后用「下一处」查看全部样本。","First 8 shown. Select a section and use Next to inspect all samples.")} · {report.examples.length}</p>}
      <ol>{report.examples.slice(0, 8).map(gap => <li key={gap.id}>
        <button type="button" className="button small ghost" aria-pressed={selected === gap.id}
          disabled={disabled} onClick={() => onSelect(selected === gap.id ? null : {kind:"gap",id:gap.id})}>
          <Focus size={14} aria-hidden="true"/><b>{mm(gap.distanceMm)}</b>
          <span>{gap.endBoundary==="fixed-head"?tr("货物与固定柜头","Carton to fixed head"):gap.endBoundary==="rear-door"?tr("货物朝柜门","Carton toward rear door"):gapKind(gap.kind)}{gap.wholeFace&&report.complete&&tr(" · 整面"," · Full face")} · {gap.axis.toUpperCase()}</span>
          <small>{gap.sku}{gap.neighborSku && ` / ${gap.neighborSku}`}</small>
          <small>{tr("截面", "Section")} <b>{Number((gap.axis==="x" ? gap.dy : gap.dx).toFixed(2))} × {Number(gap.dz.toFixed(2))} mm</b></small>
          <small className="gap-position">
            <span>X {mm(gap.x)}</span><span>Y {mm(gap.y)}</span><span>Z {mm(gap.z)}</span>
          </small>
          {gap.clearTravelMm !== undefined && <small>{tr("整箱净空", "Carton travel")} <b>{mm(gap.clearTravelMm)}</b></small>}
        </button>
      </li>)}</ol>
    </>}
  </details>;
}

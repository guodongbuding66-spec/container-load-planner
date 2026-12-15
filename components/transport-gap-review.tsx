"use client";

import { AlertTriangle, Focus } from "lucide-react";
import { tr, useLanguage } from "./language";
import { TRANSPORT_GAP_REVIEW_MM, type TransportGap, type TransportGapReport } from "../lib/packing/transport-gaps";

const mm = (value: number) => `${Number(value.toFixed(1)).toLocaleString()} mm`;
const gapKind = (kind: TransportGap["kind"]) => {
  if (kind === "between-cargo") return tr("货物之间", "Between cartons");
  if (kind === "side-wall") return tr("货物与侧壁", "Carton to side wall");
  return tr("货物与柜端", "Carton to container end");
};

export function TransportGapReview({ report, selected, onSelect, onLocate }: {
  report?: TransportGapReport;
  selected?: string;
  onLocate?: (id:string)=>void;
  onSelect: (gap: TransportGap | null) => void;
}) {
  useLanguage();
  if (!report) return null;
  const support=report.supportReview;
  return <details className="transport-gap-review" data-testid="transport-gap-review">
    <summary>
      <AlertTriangle size={16} aria-hidden="true"/>
      <strong>{tr("运输固定与空隙复核", "Transport securing and gap review")}</strong>
      {!report.complete && <strong>{tr("仅部分扫描", "Partial scan")}</strong>}
      {(report.complete||report.largestInternalMm>0)&&<span>{tr("最大货物间空隙", "Largest gap between cartons")} {mm(report.largestInternalMm)}</span>}
      {report.maxCumulativeMm>0 && <span>{tr("同向箱间累计最大", "Largest same-line sum")} {mm(report.maxCumulativeMm)}</span>}
      {report.closedWalls&&report.complete&&<span>{tr("底层整面至侧壁","Floor face to side wall")} {mm(report.floorSideMm)} · {tr("至柜端","To end")} {mm(report.floorEndMm)}</span>}
      {!!support?.spanning&&<span>{tr("跨箱承托","Multi-box support")} {support.spanning}</span>}
      <span>{tr("运输固定需单独核验","Check restraints separately")}</span>
    </summary>
    <p>{tr(
      `箱间距离按同一水平线计算。底层整面距离含预留，仅统计整面无遮挡的箱子。局部截面可能很窄，不能代表整箱能移动的距离。XYZ 以有效区为原点，负值表示空隙延伸到柜壁预留区。列出各项最大值及部分 ≥ ${TRANSPORT_GAP_REVIEW_MM} mm 的壁端截面。`,
      `Internal gaps use one horizontal line. Floor distances include reserves and require a fully exposed face. A narrow strip does not imply room to move a carton. XYZ marks the gap start relative to the usable origin. Negative coordinates are in the wall reserve. Maxima and selected wall or end sections ≥ ${TRANSPORT_GAP_REVIEW_MM} mm are shown.`,
    )}</p>
    {support&&support.peakKg>0&&<p>{tr("最大静态上压估算","Peak estimated static top load")} <b>{support.peakSku} · {Number(support.peakKg.toFixed(2))} kg</b>
      {support.unknown>0&&<> · {tr("缺少上压额定值的受载箱","Loaded cartons without ratings")} {support.unknown}</>}
      {" · "}{tr("按接触面积分配，未验证抗倾覆能力。","Area-based estimate. Resistance to tipping is unverified.")}</p>}
    {support&&support.spanning>0&&<>
      <p>{tr("跨箱位置，点选定位。坐标从有效区起点量起","Multi-box supports. Select a carton to locate it. Coordinates use the usable origin")} · XYZ (mm) · {support.examples.length} / {support.spanning}</p>
      <p className="support-locations">{support.examples.map(b=><button type="button" className="button small ghost" key={b.id}
        disabled={!onLocate} onClick={()=>onLocate?.(b.id)}>{b.sku} · {b.x}, {b.y}, {b.z} · {b.supports} {tr("个底箱","supports")}</button>)}</p>
    </>}
    {!report.complete && <p>{tr("当前为部分扫描。异形、附件和超出扫描预算的货物需要另行复核。", "Partial scan. Review non-rectangular shapes, accessories and cargo beyond the scan budget separately.")}</p>}
    {report.examples.length > 0 && <>
      <div className="transport-gap-metrics">
        <span>{tr("箱间", "Between cartons")} <b>{mm(report.largestInternalMm)}</b></span>
        <span>{tr("至邻箱的最大整面净空", "Maximum travel to a neighbor")} <b>{mm(report.largestClearTravelMm)}</b></span>
        {report.closedWalls&&<><span>{tr("局部至侧壁", "Local strip to side wall")} <b>{mm(report.largestSideMm)}</b></span>
        <span>{tr("局部至柜端", "Local strip to end")} <b>{mm(report.largestEndMm)}</b></span></>}
      </div>
      {report.complete && report.closedWalls && report.longestEndAreaMm2>0 &&
        <p data-testid="longest-end-area">
          {tr("最长柜端空隙对应的截面合计","Combined section at the longest end gap")} <b>{Number((report.longestEndAreaMm2/100).toFixed(2)).toLocaleString()} cm²</b>
          {report.longEndAreaMm2>0&&<> · {tr("距柜端超过 3 m 的截面合计","Combined sections over 3 m from an end")} <b data-testid="long-end-sections">{Number((report.longEndAreaMm2/100).toFixed(2)).toLocaleString()} cm²</b> · {tr("3 m 仅用于比较方案","3 m is for comparison only")}</>}
          {" · "}{tr("可能分布在不同位置，不能拼成一个箱位。","Separate patches cannot be combined into one carton position.")}
        </p>}
      <ol>{report.examples.slice(0, 8).map(gap => <li key={gap.id}>
        <button type="button" className="button small ghost" aria-pressed={selected === gap.id}
          onClick={() => onSelect(selected === gap.id ? null : gap)}>
          <Focus size={14} aria-hidden="true"/><b>{mm(gap.distanceMm)}</b>
          <span>{gapKind(gap.kind)} · {gap.axis.toUpperCase()}</span>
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

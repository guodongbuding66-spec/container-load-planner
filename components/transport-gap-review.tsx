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

export function TransportGapReview({ report, selected, onSelect }: {
  report?: TransportGapReport;
  selected?: string;
  onSelect: (gap: TransportGap | null) => void;
}) {
  useLanguage();
  if (!report) return null;
  return <details className="transport-gap-review" data-testid="transport-gap-review">
    <summary>
      <AlertTriangle size={16} aria-hidden="true"/>
      <strong>{tr("运输固定与空隙复核", "Transport securing and gap review")}</strong>
      {!report.complete && <strong>{tr("仅部分扫描", "Partial scan")}</strong>}
      <span>{report.largestInternalMm
        ? `${tr("最大货物间空隙", "Largest gap between cartons")} ${mm(report.largestInternalMm)}`
        : report.examples.length ? tr("发现柜壁或柜端空隙", "Wall or end gaps detected")
          : report.complete ? tr("仍需复核固定方案", "Securing still needs review")
            : tr("仅完成部分空隙扫描", "Partial gap scan")}</span>
      {report.maxCumulativeMm>0 && <span>{tr("同向箱间累计最大", "Largest same-line sum")} {mm(report.maxCumulativeMm)}</span>}
      {report.largestInternalMm>0 && (report.largestSideMm>0||report.largestEndMm>0) && <span>{tr("另有柜壁或柜端空隙","Also check wall or end gaps")}</span>}
    </summary>
    <p>{tr(
      `按同高度箱面检查柜长和柜宽。同一水平线累计箱间空隙，不含壁端。侧壁、柜端仅列 ≥ ${TRANSPORT_GAP_REVIEW_MM} mm 的单段。整箱平移净空是沿一个方向移动到首次碰到邻箱的距离。固定方式及强度仍须复核。`,
      `Checks faces at the same elevation along length and width. Sums cover internal gaps along a single horizontal line. Wall and end examples start at ${TRANSPORT_GAP_REVIEW_MM} mm. Carton travel is the translation to first contact with another carton. Verify the restraint method and rated strength.`,
    )}</p>
    {!report.complete && <p>{tr("当前为部分扫描。异形、附件和超出扫描预算的货物需要另行复核。", "Partial scan. Review non-rectangular shapes, accessories and cargo beyond the scan budget separately.")}</p>}
    {report.examples.length > 0 && <>
      <div className="transport-gap-metrics">
        <span>{tr("箱间", "Between cartons")} <b>{mm(report.largestInternalMm)}</b></span>
        <span>{tr("最大整箱平移净空", "Maximum carton travel")} <b>{report.largestClearTravelMm ? mm(report.largestClearTravelMm) : tr("低于筛查阈值", "Below reporting threshold")}</b></span>
        <span>{tr("侧壁", "Side wall")} <b>{mm(report.largestSideMm)}</b></span>
        <span>{tr("柜端", "Container end")} <b>{mm(report.largestEndMm)}</b></span>
      </div>
      <ol>{report.examples.slice(0, 8).map(gap => <li key={gap.id}>
        <button type="button" className="button small ghost" aria-pressed={selected === gap.id}
          onClick={() => onSelect(selected === gap.id ? null : gap)}>
          <Focus size={14} aria-hidden="true"/><b>{mm(gap.distanceMm)}</b>
          <span>{gapKind(gap.kind)} · {gap.axis.toUpperCase()} · {gap.sku}{gap.neighborSku && ` / ${gap.neighborSku}`}</span>
          <small>{tr("空隙截面", "Cross section")} {gap.axis==="x" ? gap.dy : gap.dx} × {gap.dz} mm</small>
          {gap.clearTravelMm !== undefined && <small>{tr("整箱净空", "Carton travel")} {mm(gap.clearTravelMm)}</small>}
        </button>
      </li>)}</ol>
    </>}
  </details>;
}

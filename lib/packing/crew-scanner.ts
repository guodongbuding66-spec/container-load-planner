import type { CrewSlicePayload } from "./crew-payload";
import { crewReportLabels } from "./crew-report-locales";
import { translateUi, type UiLanguage } from "./translate-ui";

export type DiscrepancyKind = "damaged" | "shortage" | "relocated" | "dimension-mismatch" | "overweight";

export interface CrewDiscrepancy {
  id: string;
  timestamp: string;
  sku: string;
  kind: DiscrepancyKind;
  qtyDelta: number;
  note: string;
}

export interface CrewScanOutcome {
  ok: boolean;
  status: "matched" | "over-scan" | "unknown";
  matchedSku: string | null;
  scannedCount: number;
  plannedCount: number;
  nextCounts: Record<string, number>;
}

export const DISCREPANCY_LABELS: Record<DiscrepancyKind, readonly [string, string]> = {
  damaged: ["外箱破损", "Damaged carton"],
  shortage: ["少货／短装", "Shortage"],
  relocated: ["现场临时换位", "Relocated on site"],
  "dimension-mismatch": ["实测尺寸偏差", "Dimension mismatch"],
  overweight: ["单箱超重预警", "Overweight alert"],
};

export function aggregatePlannedSkus(payload: CrewSlicePayload): Record<string, number> {
  const totals: Record<string, number> = Object.create(null);
  for (const slice of payload.slices) {
    for (const item of slice.items) {
      totals[item.sku] = (totals[item.sku] ?? 0) + item.qty;
    }
  }
  return totals;
}

export function normalizeScanToken(raw: string): string {
  return raw
    .trim()
    .replace(/^(sku|item|barcode|code)\s*[:=#-]\s*/i, "")
    .trim();
}

/** A relocation with zero delta must not remove a carton. Never offset a shortage with another SKU. */
export function estimatedCrewDispatch(
  scanCounts: Readonly<Record<string, number>>,
  discrepancies: readonly CrewDiscrepancy[],
) {
  const net = new Map(Object.entries(scanCounts));
  for (const { sku, qtyDelta } of discrepancies) {
    if (Number.isSafeInteger(qtyDelta)) net.set(sku, (net.get(sku) ?? 0) + qtyDelta);
  }
  let total = 0;
  for (const qty of net.values()) total += Math.max(0, qty);
  return total;
}

export function applyCrewScan(
  currentCounts: Readonly<Record<string, number>>,
  plannedMap: Readonly<Record<string, number>>,
  rawToken: string,
): CrewScanOutcome {
  // SKU-001 may be the literal identifier, even when another item is named 001.
  const raw = rawToken.trim();
  const keys = Object.keys(plannedMap);
  const match = (id: string) => Object.hasOwn(plannedMap, id)
    ? id : keys.find(sku => sku.toLowerCase() === id.toLowerCase());
  const token = match(raw) ?? normalizeScanToken(raw);
  if (!token) {
    return {
      ok: false,
      status: "unknown",
      matchedSku: null,
      scannedCount: 0,
      plannedCount: 0,
      nextCounts: { ...currentCounts },
    };
  }

  const matchedSku = match(token) ?? null;
  if (!matchedSku) {
    return {
      ok: false,
      status: "unknown",
      matchedSku: null,
      scannedCount: 0,
      plannedCount: 0,
      nextCounts: { ...currentCounts },
    };
  }

  const plannedCount = plannedMap[matchedSku] ?? 0;
  const prev = Object.hasOwn(currentCounts, matchedSku) ? currentCounts[matchedSku] : 0;
  if (prev >= plannedCount) {
    return {
      ok: false,
      status: "over-scan",
      matchedSku,
      scannedCount: prev,
      plannedCount,
      nextCounts: { ...currentCounts },
    };
  }

  const nextVal = prev + 1;
  return {
    ok: true,
    status: "matched",
    matchedSku,
    scannedCount: nextVal,
    plannedCount,
    nextCounts: { ...currentCounts, [matchedSku]: nextVal },
  };
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function buildCrewAuditCsv(
  payload: CrewSlicePayload,
  containerNo: string,
  sealNo: string,
  scanCounts: Readonly<Record<string, number>>,
  discrepancies: readonly CrewDiscrepancy[],
  language?: UiLanguage,
): string {
  const plannedMap = aggregatePlannedSkus(payload);
  const labels = language ? crewReportLabels(language) : null;
  const cn = containerNo || (labels ? "" : "TBD");
  const seal = sealNo || (labels ? "" : "TBD");
  const lines: string[] = [
    labels
      ? [labels.record, labels.container, labels.seal, "SKU", labels.planned, labels.scanned, labels.delta, labels.kind, labels.note, labels.time].map(csvCell).join(",")
      : ["RecordType", "ContainerNo", "SealNo", "SKU", "PlannedQty", "ScannedQty", "Variance", "DiscrepancyType", "Note", "Timestamp"].join(","),
  ];

  for (const [sku, planned] of Object.entries(plannedMap)) {
    const scanned = Object.hasOwn(scanCounts, sku) ? scanCounts[sku] : 0;
    const variance = scanned - planned;
    lines.push(
      [labels?.audit ?? "SKU_SCAN", cn, seal, sku, planned, scanned, variance, "", "", ""].map(csvCell).join(","),
    );
  }

  for (const d of discrepancies) {
    const [zh, en] = DISCREPANCY_LABELS[d.kind];
    const kind = language ? translateUi(zh, language, en) : d.kind;
    lines.push(
      [labels?.exception ?? "DISCREPANCY", cn, seal, d.sku, "", "", d.qtyDelta, kind, d.note, d.timestamp].map(csvCell).join(","),
    );
  }

  return (labels ? "\uFEFF" : "") + lines.join("\n");
}

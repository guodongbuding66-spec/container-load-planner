"use client";

import { useMemo, useState } from "react";
import { Download, MapPin } from "lucide-react";
import { useLanguage } from "./language";
import { auditMultiStopLifo, multiStopReportToCsv, planStop, stopReviewLabels, validUnloadStop } from "../lib/packing/multi-stop-auditor";
import { LIFO_COPY } from "../lib/packing/multi-stop-labels";
import type { PlanReview } from "../lib/packing/plan-review";
import type { PackingResult } from "../lib/packing/types";

export function MultiStopReview({ plan, review, disabled, download }: {
  plan: PackingResult;
  review?: PlanReview;
  disabled: boolean;
  download: (content: string, mime: string, filename: string) => void;
}) {
  const language = useLanguage();
  const t = LIFO_COPY[language];
  const [trial, setTrial] = useState<{ plan: PackingResult; stops: Record<string, number> }>();
  const rows = useMemo(() => {
    const grouped = new Map<string, { id: string; sku: string; count: number; saved: number }>();
    for (const p of plan.placements) {
      const existing = grouped.get(p.productId);
      if (existing) existing.count++;
      else grouped.set(p.productId, { id: p.productId, sku: p.sku, count: 1, saved: planStop(plan, p.productId) });
    }
    return [...grouped.values()];
  }, [plan]);
  const overrides = trial?.plan === plan ? trial.stops : undefined;
  const report = useMemo(() => auditMultiStopLifo(plan, overrides &&
    Object.fromEntries(rows.map(r => [r.id, overrides[r.id] ?? r.saved]))), [plan, rows, overrides]);
  const { summary, mode, details, totals } = stopReviewLabels(report, language, review);
  const exportCsv = () => {
    if (disabled) return;
    const revision = report.revision.replace(/[^a-z0-9_.-]/gi, "_").slice(0, 64);
    const name = ["CargoFit", "LIFO", t.modes[0], details[0][1], mode, revision].join("_");
    download(multiStopReportToCsv(report, language, review), "text/csv;charset=utf-8", name + ".csv");
  };
  return (
    <section className="v1-panel" style={{ marginTop: 0, overflowWrap: "anywhere" }} aria-label={t.title} data-lifo-state={report.status}>
      <div className="v1-panel-head" style={{ flexWrap: "wrap", gap: 8 }}>
        <h3><MapPin size={16} aria-hidden="true" /> {t.title} · LIFO</h3>
        <button type="button" className="button small ghost" disabled={disabled} onClick={exportCsv}>
          <Download size={14} /> LIFO · CSV
        </button>
      </div>
      <p className="helper-text">{t.scope}</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <strong aria-live="polite">{t.modes[0]} · {mode} · {summary}</strong>
        {report.simulated && <button type="button" className="button small ghost" onClick={() => setTrial(undefined)}>{t.modes[3]}</button>}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBlock: 10, maxHeight: 200, overflowY: "auto" }}>
        {rows.map(r => (
          <label key={r.id} style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 6, fontSize: 12, padding: 4 }}>
            <bdi>{r.sku}</bdi> ({r.count}) · {t.fields[0]}
            <input type="number" min={1} max={999} step={1} placeholder="—" style={{ width: 76 }}
              value={(overrides?.[r.id] ?? r.saved) || ""}
              onChange={e => setTrial({ plan, stops: { ...overrides, [r.id]: validUnloadStop(e.currentTarget.valueAsNumber) } })} />
          </label>
        ))}
      </div>
      <div className="v1-kpi-row">
        {totals.map(([label, value]) => <div className="v1-kpi" key={label}><small>{label}</small><strong style={{ whiteSpace: "normal" }}>{value}</strong></div>)}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, fontSize: 13 }}>
        {details.map(([label, value]) => <span key={label}>{label} · <strong>{value}</strong></span>)}
      </div>
    </section>
  );
}

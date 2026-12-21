"use client";

import type { UiLanguage } from "./language";
import { auditHazmatSegregation, type HazmatClass } from "../lib/packing/trade-advisory";
import { TRADE_SAFETY_COPY } from "./trade-safety-copy";

const categories = ["foodstuffs", "class2_gas", "class3_flammable", "class5_oxidizer", "class6_toxic",
  "class8_corrosive", "class9_lithium"] as const satisfies readonly HazmatClass[];
export type TradeScreenCategory = (typeof categories)[number];

export function setTradeScreenCategory(previous: readonly TradeScreenCategory[], category: TradeScreenCategory, checked: boolean) {
  if (!checked) return previous.filter(item => item !== category);
  return previous.includes(category) ? [...previous] : [...previous, category];
}

export function TradeSafetyScreen({ language, selected, onChange, onClear }: {
  language: UiLanguage;
  selected: readonly TradeScreenCategory[];
  onChange: (category: TradeScreenCategory, checked: boolean) => void;
  onClear: () => void;
}) {
  const copy = TRADE_SAFETY_COPY[language];
  const labels = Object.fromEntries(categories.map((category, index) => [category, copy.categories[index]]));
  const distinct = [...new Set(selected)];
  // Reuse only finite category-pair signals, not the legacy claim of regulatory completeness.
  const conflicts = distinct.length < 2 ? [] : auditHazmatSegregation(distinct).conflicts;
  const state = !distinct.length ? "unprovided" : distinct.length === 1 ? "insufficient"
    : conflicts.length ? "review-needed" : "limited-none";
  const message = state === "unprovided" ? copy.empty : state === "insufficient" ? copy.one
    : state === "review-needed" ? copy.review : copy.none;

  return <section data-testid="trade-safety-screen" aria-label={copy.title}>
    <h4 style={{ margin: "14px 0 8px", fontSize: 14 }}>{copy.title}</h4>
    <p className="helper-text">{copy.scope}</p>
    <fieldset style={{ border: 0, margin: 0, padding: 0, minInlineSize: 0 }}>
      <legend>{copy.selection}</legend>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 12, marginBottom: 8 }}>
        {categories.map(category => <label key={category} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <input type="checkbox" checked={distinct.includes(category)}
            onChange={event => onChange(category, event.currentTarget.checked)} />{labels[category]}
        </label>)}
      </div>
      <button type="button" className="button small ghost" onClick={onClear} disabled={!distinct.length}>{copy.clear}</button>
    </fieldset>
    <p role="status" className="helper-text" data-trade-screen-state={state}>{message}</p>
    {conflicts.length > 0 && <ul aria-label={copy.review} style={{ margin: "4px 0", paddingInlineStart: 18 }}>
      {conflicts.map(({ pair }) => <li key={pair.join("/")}><bdi>{labels[pair[0]]}</bdi>{" / "}<bdi>{labels[pair[1]]}</bdi></li>)}
    </ul>}
    <p className="helper-text" data-testid="trade-packaging-unverified">{copy.packaging}</p>
  </section>;
}

"use client";

import { useId, useState } from "react";
import { useLanguage } from "./language";
import { normalizeNumericDraft } from "../lib/packing/numeric-draft";
import { NumericInput } from "./numeric-input";
import { freightLabel } from "../lib/packing/annual-freight-labels";
import {
  compareAnnualContainerFreight, formatFreightCents, FREIGHT_CURRENCIES,
  isFreightCurrency, MAX_COMPARISON_COUNT, parseFreightRate,
  type FreightCurrency, type ShipmentCountUnit,
} from "../lib/packing/annual-freight-comparison";

export function AnnualFreightComparison({ currentCartons }: { currentCartons: number | null }) {
  const locale = useLanguage();
  const text = (key: Parameters<typeof freightLabel>[1]) => freightLabel(locale, key);
  const id = useId();

  const [unit, setUnit] = useState<ShipmentCountUnit | null>(null);
  const [currency, setCurrency] = useState<FreightCurrency | null>(null);
  const [annualQuantity, setAnnualQuantity] = useState<number | null>(null);
  const [originalQuantity, setOriginalQuantity] = useState<number | null>(null);
  const [revisedQuantity, setRevisedQuantity] = useState<number | null>(null);
  const [annualValid, setAnnualValid] = useState(true);
  const [originalValid, setOriginalValid] = useState(true);
  const [revisedValid, setRevisedValid] = useState(true);
  const [revisedReset, setRevisedReset] = useState(0);
  const [originalRate, setOriginalRate] = useState("");
  const [revisedRate, setRevisedRate] = useState("");

  const originalRateCents = parseFreightRate(originalRate, locale);
  const revisedRateCents = parseFreightRate(revisedRate, locale);
  const estimate = compareAnnualContainerFreight({
    currency, unit,
    annualQuantity: annualValid ? annualQuantity : null,
    originalQuantityPerContainer: originalValid ? originalQuantity : null,
    revisedQuantityPerContainer: revisedValid ? revisedQuantity : null,
    originalRateCents, revisedRateCents,
  });
  const unitName = unit ? text(unit) : "";
  const quantityLabel = (label: string) => unitName ? `${label} (${unitName})` : label;
  const integer = new Intl.NumberFormat(locale);

  return (
    <section className="trade-form-card" aria-labelledby={id + "-title"} data-testid="annual-freight-comparison">
      <h4 id={id + "-title"}>{text("title")}</h4>
      <p className="helper-text">{text("scope")}</p>
      <div className="trade-form-grid">
        <label>
          <span>{text("unit")}</span>
          <select value={unit ?? ""} aria-describedby={id + "-unit-info"} onChange={event => {
            const next = event.target.value;
            setUnit(next === "cartons" || next === "sets" ? next : null);
            setAnnualQuantity(null);
            setOriginalQuantity(null);
            setRevisedQuantity(null);
            setAnnualValid(true);
            setOriginalValid(true);
            setRevisedValid(true);
          }}>
            <option value="">{text("choose")}</option>
            <option value="cartons">{text("cartons")}</option>
            <option value="sets">{text("sets")}</option>
          </select>
          <small id={id + "-unit-info"}>{text("unitReset")}</small>
        </label>
        <label>
          <span>{text("currency")}</span>
          <select value={currency ?? ""} aria-describedby={id + "-currency-info"} onChange={event => {
            const next = event.target.value;
            setCurrency(isFreightCurrency(next) ? next : null);
            setOriginalRate("");
            setRevisedRate("");
          }}>
            <option value="">{text("choose")}</option>
            {FREIGHT_CURRENCIES.map(code => <option key={code} value={code}>{code}</option>)}
          </select>
          <small id={id + "-currency-info"}>{text("currencyReset")}</small>
        </label>
        <label>
          <span>{quantityLabel(text("annual"))}</span>
          <NumericInput key={unit} ariaLabel={quantityLabel(text("annual"))} disabled={!unit} value={annualQuantity ?? 0}
            empty={annualQuantity === null} onEmpty={() => setAnnualQuantity(null)} onValueChange={setAnnualQuantity}
            onValidityChange={setAnnualValid} numberLocale={locale} integer min={1} max={MAX_COMPARISON_COUNT} showError />
        </label>
      </div>

      <div className="trade-form-grid">
        {(["original", "revised"] as const).map(side => {
          const original = side === "original";
          const quantity = original ? originalQuantity : revisedQuantity;
          const setQuantity = original ? setOriginalQuantity : setRevisedQuantity;
          const setValid = original ? setOriginalValid : setRevisedValid;
          const rate = original ? originalRate : revisedRate;
          const setRate = original ? setOriginalRate : setRevisedRate;
          const badRate = Boolean(rate.trim() && (original ? originalRateCents : revisedRateCents) === null);
          const rateLabel = currency ? `${text("rate")} (${currency})` : text("rate");
          return (
            <div key={side} className="trade-form-card" role="group" aria-labelledby={id + "-" + side}>
              <h5 id={id + "-" + side}>{text(side)}</h5>
              <label>
                <span>{quantityLabel(text("perContainer"))}</span>
                <NumericInput key={unit} ariaLabel={quantityLabel(text("perContainer"))} disabled={!unit} value={quantity ?? 0}
                  empty={quantity === null} onEmpty={() => setQuantity(null)} onValueChange={setQuantity}
                  onValidityChange={setValid} numberLocale={locale} integer min={1} max={MAX_COMPARISON_COUNT}
                  resetToken={original ? undefined : revisedReset} showError />
              </label>
              <label>
                <span>{rateLabel}</span>
                <input type="text" inputMode="decimal" aria-label={rateLabel} disabled={!currency} value={rate}
                  aria-invalid={badRate} aria-describedby={badRate ? id + "-bad-rate-" + side : undefined}
                  onChange={event => setRate(event.target.value)}
                  onBlur={() => { if (!badRate && rate.trim()) setRate(normalizeNumericDraft(rate, locale)); }} />
                {badRate && <small id={id + "-bad-rate-" + side} className="numeric-error">{text("badRate")}</small>}
              </label>
            </div>
          );
        })}
      </div>

      <div className="trade-document-actions">
        <button className="button small secondary" type="button" aria-describedby={id + "-copy"}
          disabled={unit !== "cartons" || currentCartons === null} onClick={() => {
            if (unit !== "cartons" || currentCartons === null) return;
            setRevisedQuantity(currentCartons);
            setRevisedValid(true);
            setRevisedReset(token => token + 1);
          }}>{text("useCurrent")}</button>
      </div>
      <p id={id + "-copy"} className="helper-text">{text("source")}</p>

      <div role="status" aria-live="polite">
        {estimate && currency ? (
          <div data-testid="annual-freight-result">
            <div className="trade-form-grid">
              {(["original", "revised"] as const).map(side => {
                const original = side === "original";
                return <div key={side} data-testid={`annual-freight-${side}-result`}>
                  <h5>{text(side)}</h5>
                  <dl>
                    <dt>{text("required")}</dt>
                    <dd><bdi>{integer.format(original ? estimate.originalContainers : estimate.revisedContainers)}</bdi></dd>
                    <dt>{text("cost")}</dt>
                    <dd><bdi style={{ overflowWrap: "anywhere" }}>{formatFreightCents(original ? estimate.originalCostCents : estimate.revisedCostCents, currency, locale)}</bdi></dd>
                  </dl>
                </div>;
              })}
            </div>
            <p><strong>{text("difference")}: <bdi data-testid="annual-freight-difference" style={{ overflowWrap: "anywhere" }}>{formatFreightCents(estimate.differenceCents, currency, locale)}</bdi></strong></p>
            <p>{text(estimate.differenceCents > BigInt(0) ? "lower" : estimate.differenceCents < BigInt(0) ? "higher" : "unchanged")}</p>
          </div>
        ) : <p className="helper-text" data-testid="annual-freight-missing">{text("missing")}</p>}
      </div>
    </section>
  );
}

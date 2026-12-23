"use client";

import { useId, useState } from "react";
import { canExpandCarton, expandedCartonSize, MAX_CARTON_EXPANSION_PERCENT } from "../lib/packing/carton-expansion";
import { cartonExpansionLabels } from "../lib/packing/carton-expansion-labels";
import { fromMillimeters, type LengthUnit } from "../lib/packing/units";
import type { ProductInput } from "../lib/packing/types";
import { getLanguageMeta } from "../lib/packing/ui-registry";
import { UnitInput } from "./ui/unit-input";
import { useLanguage } from "./language";
import styles from "./carton-expansion.module.css";

type Props = {
  products: ProductInput[];
  value: number;
  unit: LengthUnit;
  onChange?: (percent: number) => void;
  onValidity?: (valid: boolean) => void;
  resetToken?: number;
  invalid?: boolean;
  locked?: boolean;
};

export function CartonExpansion({ products, value, unit, onChange, onValidity, resetToken, invalid, locked }: Props) {
  const language = useLanguage();
  const labels = cartonExpansionLabels(language);
  const locale = getLanguageMeta(language).htmlLang;
  const [focusId, setFocusId] = useState("");
  const [reset, setReset] = useState(0);
  const info = useId();
  const eligible = products.filter(canExpandCarton);
  const selected = eligible.find(p => p.id === focusId) ?? eligible[0];
  const pct = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 12 }) + "%";
  const length = (mm: number) => fromMillimeters(mm, unit).toLocaleString(locale, { useGrouping: false, maximumFractionDigits: 6 });
  const size = ({ length: l, width: w, height: h }: Pick<ProductInput, "length" | "width" | "height">) =>
    <bdi dir="ltr">{[l, w, h].map(length).join(" × ")} {unit}</bdi>;
  const controls = !!onChange && (!!selected || value > 0 || !!invalid);

  return <section data-testid="carton-expansion" aria-label={labels.title} className={styles.panel}>
    <div className={styles.setting}>
      <div className={styles.heading}>
        <strong>{labels.title} {(!controls || value > 0) && <bdi dir="ltr">{invalid ? "—" : pct(value)}</bdi>}</strong>
        <span>{labels.eligible} <bdi dir="ltr">{eligible.length} / {products.length}</bdi></span>
      </div>
      {controls && <div className={styles.controls}>
        <div className={styles.presets} role="group" aria-label={labels.title}>
          {[0, 1.5, 3].map(n => <button key={n} type="button" className="button small" data-carton-percent={n}
            disabled={!selected && n > 0} aria-pressed={!invalid && value === n} onClick={() => {
              onValidity?.(true);
              setReset(v => v + 1);
              onChange(n);
            }}><bdi dir="ltr">{pct(n)}</bdi></button>)}
        </div>
        <label className={styles.custom}>
          <span>{labels.custom}</span>
          <UnitInput unit="%" key={reset} value={value} min={0} max={MAX_CARTON_EXPANSION_PERCENT}
            disabled={!selected} numberLocale={locale} precision="full" resetToken={resetToken}
            ariaLabel={labels.title + " (%)"} describedBy={info} onValidityChange={onValidity}
            onValueChange={onChange} showError />
        </label>
      </div>}
    </div>
    {selected && <div className={styles.sample}>
      <label className={styles.selector}>
        <span>{labels.preview}</span>
        {eligible.length > 1 ? <select value={selected.id} aria-label={labels.preview} onChange={e => setFocusId(e.target.value)}>
          {eligible.map((p, i) => <option key={p.id} value={p.id}>{i + 1} · {p.sku}</option>)}
        </select> : <strong><bdi>{selected.sku}</bdi></strong>}
      </label>
      <div className={styles.measures}>
        <div><span>{labels.original}</span>{size(selected)}</div>
        <div><span>{labels.calculated}</span><output data-testid="expanded-carton-size">{invalid ? "—" : size(expandedCartonSize(selected, value))}</output></div>
      </div>
    </div>}
    <div className={styles.hint} id={info}>
      {controls && <span>{labels.scope} </span>}
      <span>{labels.exports}</span>
      {locked && controls && <strong> {labels.locked}</strong>}
    </div>
  </section>;
}

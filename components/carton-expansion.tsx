"use client";

import { DIMENSION_AXES, type DimensionSize } from "../lib/packing/dimension-allowance";
import { cartonAxisCopy } from "../lib/packing/carton-axis-copy";
import { useId, useState } from "react";
import { isCartonBox, canExpandCarton, adjustedCarton, expansionFor, MAX_CARTON_EXPANSION_PERCENT } from "../lib/packing/carton-expansion";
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
  onAxisChange?: (id: string, values?: DimensionSize) => void;
  onChange?: (percent: number) => void;
  onValidity?: (valid: boolean) => void;
  resetToken?: number;
  invalid?: boolean;
  locked?: boolean;
};

export function CartonExpansion({ products, value, unit, onChange, onAxisChange, onValidity, resetToken, invalid, locked }: Props) {
  const language = useLanguage();
  const labels = cartonExpansionLabels(language);
  const locale = getLanguageMeta(language).htmlLang;
  const [focusId, setFocusId] = useState("");
  const [reset, setReset] = useState(0);
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const blocked = Object.values(bad).some(Boolean);
  const updateValidity = (key:string, ok:boolean) => {
    const state = {...bad, [key]: !ok};
    setBad(state);
    onValidity?.(!Object.values(state).some(Boolean));
  };
  const info = useId();
  const eligible = products.filter(isCartonBox);
  const selected = eligible.find(p => p.id === focusId) ?? eligible[0];
  const rates = selected && expansionFor(selected, value);
  const custom = selected?.dimensionAllowance?.axisPercent;
  const [label,priority] = cartonAxisCopy[language];
  const count = eligible.filter(p=>p.dimensionAllowance?.axisPercent).length;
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
              updateValidity("global", true);
              setReset(v => v + 1);
              onChange(n);
            }}><bdi dir="ltr">{pct(n)}</bdi></button>)}
        </div>
        <label className={styles.custom}>
          <span>{labels.custom}</span>
          <UnitInput unit="%" key={reset} value={value} min={0} max={MAX_CARTON_EXPANSION_PERCENT}
            disabled={!selected} numberLocale={locale} precision="full" resetToken={resetToken}
            ariaLabel={labels.title + " (%)"} describedBy={info} onValidityChange={ok => updateValidity("global",ok)}
            onValueChange={onChange} showError />
        </label>
      </div>}
    </div>
    {selected && <div className={styles.sample}>
      <label className={styles.selector}>
        <span>{labels.preview}</span>
        {eligible.length > 1 ? <select disabled={blocked} value={selected.id} aria-label={labels.preview} onChange={e => setFocusId(e.target.value)}>
          {eligible.map((p, i) => <option key={p.id} value={p.id}>{i + 1} · {p.sku}</option>)}
        </select> : <strong><bdi>{selected.sku}</bdi></strong>}
      </label>
      <div className={styles.measures}>
        <div><span>{labels.original}</span>{size(selected)}</div>
        <div><span>{labels.calculated}</span><output data-testid="expanded-carton-size">{invalid ? "—" : size(canExpandCarton(selected)?adjustedCarton(selected,value):selected)}</output></div>
      </div>
    </div>}
    {selected && (onAxisChange || custom) && <div className={styles.axes} key={selected.id} data-testid="sku-axes">
      <label>{onAxisChange && <input type="checkbox" checked={!!custom} disabled={blocked}
        onChange={e=>onAxisChange(selected.id,e.target.checked ? rates : undefined)}/>}
        {label} · <bdi>{selected.sku}</bdi> ({count})
      </label>
      {custom && DIMENSION_AXES.map((axis,i)=><label key={axis}>{"LWH"[i]}
        {onAxisChange?<UnitInput unit="%" min={0} max={100} numberLocale={locale} precision="full"
          ariaLabel={label+" "+"LWH"[i]} value={custom[axis]} resetToken={resetToken}
          onValidityChange={ok=>updateValidity(axis,ok)}
          onValueChange={n=>onAxisChange(selected.id,{...custom,[axis]:n})} showError />:pct(custom[axis])}
      </label>)}
    </div>}
    <div className={styles.hint} id={info}>
      {count>0?<strong>{priority} </strong>:controls&&<span>{labels.scope} </span>}
      <span>{labels.exports}</span>
      {locked && controls && <strong> {labels.locked}</strong>}
    </div>
  </section>;
}

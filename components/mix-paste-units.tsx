"use client";

import type { MixWords } from "../lib/packing/mix-copy";
import type { parsePool } from "../lib/packing/mix-import";
import type { SmartImportRow } from "../lib/packing/smart-import";
import {
  isLengthUnit, isWeightUnit, LENGTH_UNIT_OPTIONS, WEIGHT_UNIT_OPTIONS,
  type LengthUnit, type WeightUnit,
} from "../lib/packing/units";
import { tr } from "./language";
import { useDisplayMeasures } from "./workbench-units";
import css from "./load-mix.module.css";

type Props = {
  t: MixWords;
  parsed?: ReturnType<typeof parsePool>;
  length: LengthUnit;
  weight: WeightUnit;
  onUnits: (length: LengthUnit, weight: WeightUnit) => void;
  suspect?: SmartImportRow;
  accepted: boolean;
  onAccept: (checked: boolean) => void;
};

export function MixPasteUnits({t, parsed, length, weight, onUnits, suspect, accepted, onAccept}: Props) {
  const u = useDisplayMeasures();
  const first = suspect ?? parsed?.rows.find(row => !row.errors.length);
  return <div className={css.importUnits} data-testid="mix-units">
    <div className={css.actions} role="group" aria-label={t.pasteUnits}>
      <strong>{t.pasteUnits}</strong>
      <label>
        <bdi dir="ltr">L × W × H</bdi>
        <select data-testid="mix-source-length" disabled={parsed?.explicitLength}
          value={parsed?.detectedLengthUnit ?? length}
          onChange={e => {if (isLengthUnit(e.target.value)) onUnits(e.target.value, weight);}}>
          {LENGTH_UNIT_OPTIONS.map(({value}) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <label>
        {tr("毛重","Gross weight")}
        <select data-testid="mix-source-weight" disabled={parsed?.explicitWeight}
          value={parsed?.detectedWeightUnit ?? weight}
          onChange={e => {if (isWeightUnit(e.target.value)) onUnits(length, e.target.value);}}>
          {WEIGHT_UNIT_OPTIONS.map(({value}) => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <small>{t.units}</small>
    </div>
    {first && <output className={css.importPreview} data-testid="mix-import-preview">
      <bdi>#{first.rowIndex} · {first.sku}</bdi>
      <bdi>{u.dimensions(first.lengthMm,first.widthMm,first.heightMm)}</bdi>
      <bdi>{u.weight(first.weightKg)} {u.weightUnit} × {first.quantity}</bdi>
      {first.maxTopLoadKg!==undefined&&<bdi>{tr("通用额定上压","General top-load rating")} · {u.weight(first.maxTopLoadKg)} {u.weightUnit}</bdi>}
      <bdi>{parsed?.validCount} SKU</bdi>
    </output>}
    {suspect && <div className={css.importNotice}>
      <strong role="alert">{t.tooBig}</strong>
      <label className={css.check}>
        <input type="checkbox" data-testid="mix-keep-oversize" checked={accepted} onChange={e=>onAccept(e.target.checked)}/>
        {t.keepLarge}
      </label>
    </div>}
  </div>;
}

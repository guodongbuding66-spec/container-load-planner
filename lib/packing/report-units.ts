import {
  fromKilograms, fromMillimeters, isLengthUnit, isWeightUnit, lengthUnitPrecision,
  weightUnitPrecision, type LengthUnit, type WeightUnit,
} from "./units";

export type ReportUnitSelection = { lengthUnit: LengthUnit; weightUnit: WeightUnit };
type Value = number | null | undefined;

// Presentation only: never feed a rounded value back into a plan, solver, or machine export.
export function reportMeasures(selection?: Partial<ReportUnitSelection> | null) {
  const lengthUnit = isLengthUnit(selection?.lengthUnit) ? selection.lengthUnit : "mm";
  const weightUnit = isWeightUnit(selection?.weightUnit) ? selection.weightUnit : "kg";
  const format = (n: Value, precision: number, fixed?: number) =>
    n == null || !Number.isFinite(n) ? "—" : fixed === undefined
      ? String(Number(n.toFixed(precision))) : n.toFixed(fixed);
  const l = (n: Value, defaultDecimals?: number) => format(
    n == null ? null : fromMillimeters(n, lengthUnit), lengthUnitPrecision(lengthUnit),
    lengthUnit === "mm" ? defaultDecimals : undefined,
  );
  const w = (n: Value, defaultDecimals?: number) => format(
    n == null ? null : fromKilograms(n, weightUnit), weightUnitPrecision(weightUnit),
    weightUnit === "kg" ? defaultDecimals : undefined,
  );
  // Only use this for application-owned unit captions, never identifiers, names,
  // free text, saved evidence, or JSON. Engineering pressure uses a fixed kg/m² basis.
  const label = (text: string) => text.replace(/\b(?:mm|kg)(?!\s*\/\s*m²)\b/g, unit =>
    unit === "mm" ? lengthUnit : weightUnit);
  const lengths = (values: Value[], separator = " / ") => values.map(n => l(n)).join(separator);
  return { lengthUnit, weightUnit, l, w, label, lengths };
}

export const canonicalReportMeasures = reportMeasures();

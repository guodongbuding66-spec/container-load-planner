import type { DimensionSize } from "./dimension-allowance";
import type { ProductInput } from "./types";
import { fromMillimeters, toMillimeters } from "./units";
import { roundedCartonVolumeCbm } from "./volume";

export const MAX_CARTON_EXPANSION_PERCENT = 100;
export function isCartonExpansionPercent(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_CARTON_EXPANSION_PERCENT;
}

// Work from the decimal input so an exact fit (e.g. 600 × 1.015 = 609)
// never becomes 609.001 due to binary rounding. Round outwards once, at 1 µm.
function decimal(value: number) {
  const [digits, exp] = String(value).split("e");
  const fraction = digits.split(".")[1]?.length ?? 0;
  const scale = fraction - Number(exp ?? 0);
  return {
    n: BigInt(digits.replace(".", "")) * BigInt("1" + "0".repeat(Math.max(0, -scale))),
    d: BigInt("1" + "0".repeat(Math.max(0, scale))),
  };
}

// Exporting 1800 mm as inches and importing the decimal again can produce
// 1800.0000000000002 mm. Only snap a value if the same unit conversion
// reproduces it exactly. Keep the raw order and genuinely larger sizes intact.
function dimensionForExpansion(mm: number) {
  const candidate = Math.round(mm * 1e6) / 1e6;
  if (candidate === mm || Math.abs(mm - candidate) > 2 * Number.EPSILON * mm) return mm;
  for (const unit of ["in", "ft", "cm", "m"] as const) {
    if (toMillimeters(fromMillimeters(candidate, unit), unit) === mm) return candidate;
  }
  return mm;
}

/** Input and output are canonical millimetres. Percent applies separately to each axis. */
export function expandedCartonSize({ length, width, height }: DimensionSize, percent: number): DimensionSize {
  if (!isCartonExpansionPercent(percent)) throw new RangeError("cartonExpansionPercent");
  if (!percent) return { length, width, height };
  const factor = decimal(percent);
  const apply = (mm: number) => {
    if (!Number.isFinite(mm) || mm <= 0) return mm; // leave invalid dimensions for input validation
    const { n, d } = decimal(dimensionForExpansion(mm));
    const divisor = d * factor.d;
    const scaled = n * (BigInt(100) * factor.d + factor.n) * BigInt(10);
    return Number((scaled + divisor - BigInt(1)) / divisor) / 1000;
  };
  return { length: apply(length), width: apply(width), height: apply(height) };
}

export function isCartonBox(p: ProductInput) {
  return (p.cargoType ?? "carton") === "carton" && (p.cargoShape ?? "box") === "box" &&
    !p.palletBaseHeight && !p.solidModel && !p.nestingDeltaHeightMm;
}

export function canExpandCarton(p: ProductInput) {
  return isCartonBox(p) && (!p.dimensionAllowance?.measured || !!p.dimensionAllowance.axisPercent);
}

export function axisFactors(percent: number): DimensionSize {
  return { length: percent, width: percent, height: percent };
}

export function expansionFor(p: ProductInput, percent: number) {
  return p.dimensionAllowance?.axisPercent ?? axisFactors(percent);
}

export function expandedByAxis(size: DimensionSize, rates: DimensionSize) {
  if (rates.length === rates.width && rates.width === rates.height) return expandedCartonSize(size, rates.length);
  return {
    length: expandedCartonSize(size, rates.length).length,
    width: expandedCartonSize(size, rates.width).width,
    height: expandedCartonSize(size, rates.height).height,
  };
}

export function adjustedCarton(p: ProductInput, percent: number, size: DimensionSize = p) {
  const m=p.dimensionAllowance?.measured;
  const expanded=expandedByAxis(size, expansionFor(p,percent));
  if (m && p.dimensionAllowance?.axisPercent) return {
    length:Math.max(m.length,expanded.length),width:Math.max(m.width,expanded.width),height:Math.max(m.height,expanded.height),
  };
  return expanded;
}

export function hasCartonRates(products: ProductInput[], percent: number) {
  return percent !== 0 || products.some(p => canExpandCarton(p) && !!p.dimensionAllowance?.axisPercent);
}

/** This is the sole boundary from editable, nominal rows to solver dimensions. */
export function cartonsForCalculation(products: ProductInput[], percent = 0) {
  if (!hasCartonRates(products, percent)) return products;
  return products.map(p => {
    if (!canExpandCarton(p)) return p;
    const size = adjustedCarton(p, percent);
    return { ...p, ...size, declaredVolumeCbm: roundedCartonVolumeCbm(size) };
  });
}

/** A capacity trial changes order quantities. Never write solver sizes back to the original order. */
export function withNominalCartonSizes(rows: ProductInput[], originals: ProductInput[], percent?: number) {
  const byId = new Map(originals.map(p => [p.id, p]));
  return rows.map(row => {
    const source = byId.get(row.id);
    if (!source || !canExpandCarton(source)) return row;
    if (percent !== undefined && (percent || source.dimensionAllowance?.axisPercent)) {
      // A reverse-design trial may intentionally resize just one SKU.
      const rates = expansionFor(source, percent);
      const old = adjustedCarton(source, percent);
      if (row.length !== old.length || row.width !== old.width || row.height !== old.height) {
        const target = nominalForCartonTarget(row, rates);
        const size = {
          length: row.length === old.length ? source.length : target.length,
          width: row.width === old.width ? source.width : target.width,
          height: row.height === old.height ? source.height : target.height,
        };
        return { ...row, ...size, declaredVolumeCbm: roundedCartonVolumeCbm(size) };
      }
    }
    const { length, width, height, declaredVolumeCbm } = source;
    return { ...row, length, width, height, declaredVolumeCbm };
  });
}

export type CartonExpansionBackup = {
  percent: number;
  nominal: (DimensionSize & { id: string })[];
};

/** Archived rows have the physical envelope expected by existing snapshot and refill tools.
 * The separate nominal dimensions are only for reopening the order editor. */
export function cartonBackupRows(products: ProductInput[], percent: number) {
  if (!hasCartonRates(products, percent)) return { products };
  const nominal = products.filter(canExpandCarton).map(({ id, length, width, height }) => ({ id, length, width, height }));
  return { products: cartonsForCalculation(products, percent), cartonExpansion: { percent, nominal } };
}

export function readCartonExpansion(raw: unknown, products: ProductInput[]): CartonExpansionBackup {
  const data = raw as Partial<CartonExpansionBackup> | null;
  const invalid = () => new RangeError("cartonExpansion");
  if (!isCartonExpansionPercent(data?.percent) || !hasCartonRates(products, data.percent) || !Array.isArray(data.nominal)) throw invalid();
  const rows = new Map(products.filter(canExpandCarton).map(p => [p.id, p]));
  if (data.nominal.length !== rows.size) throw invalid();
  const percent = data.percent;
  const nominal = data.nominal.map(row => {
    const product = rows.get(row?.id);
    if (!product) throw invalid();
    const { id, length, width, height } = row;
    if (![length, width, height].every(v => Number.isFinite(v) && v > 0)) throw invalid();
    const size = adjustedCarton(product, percent, row);
    if (product.length !== size.length || product.width !== size.width || product.height !== size.height) throw invalid();
    rows.delete(id);
    return { id, length, width, height };
  });
  return { percent, nominal };
}

export function editableCartons({ products, cartonExpansion }: { products: ProductInput[]; cartonExpansion?: CartonExpansionBackup }) {
  if (!cartonExpansion) return products;
  const byId = new Map(cartonExpansion.nominal.map(p => [p.id, p]));
  return products.map(p => {
    const original = byId.get(p.id);
    return original ? { ...p, ...original, declaredVolumeCbm: roundedCartonVolumeCbm(original) } : p;
  });
}

/** The size optimiser proposes physical dimensions. Recover the corresponding
 * nominal input without applying the allowance twice when the trial is adopted. */
export function nominalForCartonTarget(target: DimensionSize, percent: number | DimensionSize): DimensionSize {
  if (typeof percent !== "number") return {
    length: nominalForCartonTarget(target, percent.length).length,
    width: nominalForCartonTarget(target, percent.width).width,
    height: nominalForCartonTarget(target, percent.height).height,
  };
  if (!percent) return target;
  const nominal = (mm: number) => Math.floor((mm * 1e6 * 100) / (100 + percent)) / 1e6;
  return { length: nominal(target.length), width: nominal(target.width), height: nominal(target.height) };
}

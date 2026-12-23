import {fromMillimeters,toMillimeters,lengthUnitPrecision,type LengthUnit as DimensionUnit} from "./units";

export function formatDimension(value: number, unit: DimensionUnit, precision?: number) {
  return `${fromMillimeters(value,unit).toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: precision !== undefined && precision >= 0 ? precision : lengthUnitPrecision(unit) })} ${unit}`;
}

/** Graduations remain exact multiples of the requested physical interval, at any zoom. */
export function rulerGraduations(range: number, screenLength: number, rulerStep = 0, unit: DimensionUnit = "mm") {
  const intervals = Math.floor(screenLength / 48);
  if (!Number.isFinite(screenLength) || intervals < 2 || range <= 0 || !Number.isFinite(range)) return [];
  const raw = fromMillimeters(range,unit) / intervals;
  const power = 10 ** Math.floor(Math.log10(raw));
  const autoMajor = ([1, 2, 5, 10].find(multiplier => multiplier * power >= raw) ?? 10) * power;
  const custom = rulerStep > 0 && Number.isFinite(rulerStep);
  const physicalStep = custom ? rulerStep : toMillimeters(autoMajor / 5,unit);
  const stride = Math.max(1, Math.ceil(range / physicalStep / Math.floor(screenLength / 5)));
  const visibleStep = physicalStep * stride;
  const labelStride = custom ? Math.max(1, Math.ceil(range / visibleStep / intervals)) : 5;
  const ticks: {value:number;major:boolean}[] = [];
  for (let i=1; i*visibleStep<range; i++) ticks.push({value:i*visibleStep,major:i%labelStride===0});
  return ticks;
}

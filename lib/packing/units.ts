export type LengthUnit = "mm" | "cm" | "m" | "in" | "ft";
export type WeightUnit = "kg" | "lb" | "t";

export const LENGTH_UNIT_OPTIONS: ReadonlyArray<{ value: LengthUnit; label: string }> = [
  { value: "mm", label: "毫米 (mm)" },
  { value: "cm", label: "厘米 (cm)" },
  { value: "m", label: "米 (m)" },
  { value: "in", label: "英寸 (in)" },
  { value: "ft", label: "英尺 (ft)" },
];

export const WEIGHT_UNIT_OPTIONS: ReadonlyArray<{ value: WeightUnit; label: string }> = [
  { value: "kg", label: "千克 (kg)" },
  { value: "lb", label: "磅 (lb)" },
  { value: "t", label: "公吨 (t)" },
];

const MILLIMETERS_PER_UNIT: Record<LengthUnit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  ft: 304.8,
};

const KILOGRAMS_PER_UNIT: Record<WeightUnit, number> = {
  kg: 1,
  lb: 0.45359237,
  t: 1000,
};

export function isLengthUnit(value: unknown): value is LengthUnit {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MILLIMETERS_PER_UNIT, value);
}

export function isWeightUnit(value: unknown): value is WeightUnit {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(KILOGRAMS_PER_UNIT, value);
}

/**
 * Unit-entry inputs are decimal quantities. Multiply their shortest decimal
 * representations exactly, then round once to a JS Number. Repeated binary
 * operations can push an exactly fitting item just outside a solver boundary.
 * e.g. 0.8 ft is 243.84 mm, not 243.84000000000003 mm.
 */
function scaleInput(value:number, factor:number) {
  if(!Number.isFinite(value)||value===0||factor===1)return value*factor;
  const parts=(n:number)=>{
    const [mantissa,exponent]=String(n).split("e");
    const dot=mantissa.indexOf(".");
    const digits=mantissa.replace(".","");
    return {integer:BigInt(digits), exponent:Number(exponent??0)-(dot<0?0:mantissa.length-dot-1)};
  };
  const a=parts(value),b=parts(factor);
  return Number(`${a.integer*b.integer}e${a.exponent+b.exponent}`);
}

export function toMillimeters(value: number, unit: LengthUnit) {
  return scaleInput(value,MILLIMETERS_PER_UNIT[unit]);
}

export function fromMillimeters(value: number, unit: LengthUnit) {
  return value / MILLIMETERS_PER_UNIT[unit];
}

export function toKilograms(value: number, unit: WeightUnit) {
  return scaleInput(value,KILOGRAMS_PER_UNIT[unit]);
}

export function fromKilograms(value: number, unit: WeightUnit) {
  return value / KILOGRAMS_PER_UNIT[unit];
}

// Prefer the less noisy display only when it round-trips to the identical
// canonical Number. Display conversion alone must never write to the model.
export function editableUnitValue(canonical:number, display:number, toCanonical:(n:number)=>number) {
  const compact = Number(display.toPrecision(15));
  return compact === display || toCanonical(compact) === canonical ? compact : display;
}

export function lengthUnitPrecision(unit: LengthUnit) {
  if (unit === "m" || unit === "ft") return 4;
  if (unit === "in") return 3;
  if (unit === "cm") return 2;
  return 1;
}

export function editableLengthPrecision(unit: LengthUnit) {
  // A 0.01 mm shortfall must remain visible in every display unit.
  if (unit === "m" || unit === "ft") return 5;
  if (unit === "in") return 4;
  if (unit === "cm") return 3;
  return 2;
}

export function weightUnitPrecision(unit: WeightUnit) {
  return unit === "t" ? 5 : unit === "lb" ? 3 : 2;
}

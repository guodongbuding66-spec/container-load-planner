import { toMillimeters, type LengthUnit } from "./units";

export type CbmLine = {
  length: number; width: number; height: number; unit: LengthUnit;
  cartons: number; weightPerCartonKg: number;
};

export function calculateCbmManifest(lines: readonly CbmLine[], divisorCm3PerKg: number) {
  if (!lines.length || lines.length > 100 || !Number.isFinite(divisorCm3PerKg) || divisorCm3PerKg < 1 || divisorCm3PerKg > 1e6) return null;
  const rows = [];
  let cartons = 0, volumeM3 = 0, actualKg = 0;
  for (const line of lines) {
    const { length, width, height, unit, cartons: count, weightPerCartonKg: weight } = line;
    if (!["mm", "cm", "in"].includes(unit) || !Number.isInteger(count) || count < 1 || count > 1e6 ||
      ![length, width, height].every(value => Number.isFinite(value) && value >= .01 && value <= 1e5) ||
      !Number.isFinite(weight) || weight < .01 || weight > 1e5) return null;
    const [l, w, h] = [length, width, height].map(value => toMillimeters(value, unit));
    const row = { volumeM3: l * w * h / 1e9 * count, actualKg: weight * count };
    rows.push(row);
    cartons += count;
    volumeM3 += row.volumeM3;
    actualKg += row.actualKg;
  }
  const dimensionalKg = volumeM3 * 1e6 / divisorCm3PerKg;
  return { rows, cartons, volumeM3, actualKg, dimensionalKg, chargeableKg: Math.max(actualKg, dimensionalKg) };
}

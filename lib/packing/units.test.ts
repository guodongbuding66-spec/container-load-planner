import { describe, expect, it } from "vitest";
import {
  editableUnitValue,
  fromKilograms,
  fromMillimeters,
  isLengthUnit,
  editableLengthPrecision,
  isWeightUnit,
  toKilograms,
  toMillimeters,
} from "./units";

describe("packing unit conversions", () => {
  it("keeps clearance differences of one hundredth of a millimeter visible", () => {
    for (const unit of ["mm", "cm", "m", "ft", "in"] as const) {
      const display = (n: number) => fromMillimeters(n, unit).toFixed(editableLengthPrecision(unit));
      expect(display(5999.99)).not.toBe(display(6000));
    }
  });
  it("keeps millimeters and kilograms as the canonical engine units", () => {
    expect(toMillimeters(127, "cm")).toBe(1270);
    expect(toMillimeters(1.8, "m")).toBe(1800);
    expect(toMillimeters(50, "in")).toBe(1270);
    expect(toKilograms(100, "lb")).toBeCloseTo(45.359237, 8);
  });

  it("round-trips display values without changing canonical geometry", () => {
    expect(toMillimeters(fromMillimeters(1270, "in"), "in")).toBeCloseTo(1270, 10);
    expect(toKilograms(fromKilograms(31, "lb"), "lb")).toBeCloseTo(31, 10);
  });

  it("preserves canonical dimension and load boundaries across editable units", () => {
    for (const [n,u,mm] of [[1000.04,"mm",1000.04],[1000.06,"mm",1000.06],[4.0001,"ft",1219.23048],[.8,"ft",243.84],[48.0005,"in",1219.2127],[1000.000000000001,"mm",1000.000000000001]] as const) {
      expect(toMillimeters(n,u)).toBe(mm);
      expect(editableUnitValue(mm,fromMillimeters(mm,u),v=>toMillimeters(v,u))).toBe(n);
    }
    for (const n of [177.599999,177.6,177.600001]) {
      expect(editableUnitValue(n,fromKilograms(n,"kg"),v=>toKilograms(v,"kg"))).toBe(n);
    }
  });
  it("accepts only supported persisted unit codes", () => {
    expect(isLengthUnit("cm")).toBe(true);
    expect(isLengthUnit("feet")).toBe(false);
    expect(isWeightUnit("lb")).toBe(true);
    expect(isWeightUnit("g")).toBe(false);
  });
});

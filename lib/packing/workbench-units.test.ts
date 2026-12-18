import {describe,expect,it} from "vitest";
import {LENGTH_UNIT_OPTIONS,WEIGHT_UNIT_OPTIONS,fromKilograms,fromMillimeters,toKilograms,toMillimeters} from "./units";
import {formatDimension} from "./scene-dimensions";
import {formatMeasure} from "./inspection";
describe("workbench display units",()=>{
 it("converts length and weight without changing canonical inputs",()=>{
  expect(toMillimeters(1,"ft")).toBe(304.8);
  expect(toMillimeters(.8,"ft")).toBe(243.84);
  expect(toMillimeters(-.8,"ft")).toBe(-243.84);
  expect(toKilograms(1e-7,"t")).toBe(.0001);
  expect(toKilograms(1.1,"lb")).toBe(.498951607);
  expect(toKilograms(1,"t")).toBe(1000);
  for(const {value} of LENGTH_UNIT_OPTIONS)expect(toMillimeters(fromMillimeters(12032.75,value),value)).toBeCloseTo(12032.75,9);
  for(const {value} of WEIGHT_UNIT_OPTIONS)expect(toKilograms(fromKilograms(27004.25,value),value)).toBeCloseTo(27004.25,9);
 });
 it("uses the same physical inch and foot scales for labels and measurement",()=>{
  expect(formatDimension(304.8,"in")).toBe("12 in");
  expect(formatDimension(304.8,"ft")).toBe("1 ft");
  expect(formatMeasure(304.8,"ft",2)).toBe("1.00 ft");
 });
});

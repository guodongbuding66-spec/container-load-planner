import { describe, expect, it } from "vitest";
import { formatDimension, rulerGraduations } from "./scene-dimensions";
import { DEFAULT_VIEW_PREFERENCES, parseViewPreferences } from "./view-preferences";
import { fromMillimeters, lengthUnitPrecision, type LengthUnit } from "./units";
import { SUPPORTED_LANGUAGES,translateUi } from "./translate-ui";

describe("ruler and workspace quantities", () => {
  it("matches default ruler precision to the topbar, retaining explicit and legacy overrides", () => {
    for (const unit of ["mm","cm","m","in","ft"] as LengthUnit[]) {
      const expected = fromMillimeters(12032.137,unit).toLocaleString("en-US",{useGrouping:false,maximumFractionDigits:lengthUnitPrecision(unit)});
      expect(formatDimension(12032.137,unit,DEFAULT_VIEW_PREFERENCES.dimensionPrecision)).toBe(expected+" "+unit);
    }
    expect(formatDimension(12032,"ft",-1)).toBe("39.4751 ft");
    expect(formatDimension(12032,"ft",parseViewPreferences({dimensionPrecision:3}).dimensionPrecision)).toBe("39.475 ft");
    expect(formatDimension(12032,"ft",0)).toBe("39 ft");
    expect(parseViewPreferences({dimensionPrecision:-1}).dimensionPrecision).toBe(-1);
  });
  it("uses native automatic graduations but exact physical multiples for custom spacing", () => {
    for (const dim of [12032,2350,2700]) for (const px of [160,360,720,1024]) {
      for (const u of ["in","ft"] as const){
        const ticks=rulerGraduations(dim,px,0,u);
        expect(ticks.length).toBeLessThan(px/5+1);
        expect(ticks.every(t=>t.value>0&&t.value<dim)).toBe(true);
        const majors=ticks.filter(t=>t.major);
        if(majors.length){
          const major=fromMillimeters(majors[0].value,u);
          const m=major/10**Math.floor(Math.log10(major)+1e-12);
          expect([1,2,5].some(v=>Math.abs(v-m)<1e-8)).toBe(true);
          majors.forEach((t,i)=>expect(fromMillimeters(t.value,u)).toBeCloseTo((i+1)*major,8));
        }
        for (const t of rulerGraduations(dim,px,250,u)) expect(t.value%250).toBe(0);
      }
    }
  });
  it("localizes the new capacity and precision notices for all non-English locales",()=>{
    for(const {code} of SUPPORTED_LANGUAGES.filter(lang=>!["zh","en"].includes(lang.code)))
      for(const en of ["Carton dimensions updated.","Match unit precision","Calculate capacity automatically","Capacity is calculated from carton specifications; no order quantity is needed."])
        expect(translateUi("测试",code,en)).not.toBe(en);
  });
});

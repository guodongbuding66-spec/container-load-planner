import {describe,expect,it} from "vitest";
import {interpolateUi} from "./translate-ui";
import {SUPPORTED_LANGUAGES,translateLocaleFromEnglish} from "./ui-locales";
import {translateUi} from "./translate-ui";
import {UNIT_TRANSLATIONS} from "./ui-unit-locales";
import {LENGTH_UNIT_OPTIONS,WEIGHT_UNIT_OPTIONS} from "./units";

// Independent anchor per language catches shifted translation columns (including Chinese variants).
const unitMenuNames = {
  zh:"全局单位制", "zh-TW":"全域單位制", en:"Global unit system", de:"Globales Einheitensystem",
  fr:"Système d’unités global", es:"Sistema global de unidades", pt:"Sistema global de unidades",
  ja:"全体の単位系", ko:"전체 단위 체계", ar:"نظام الوحدات العام", ru:"Общая система единиц",
  it:"Sistema di unità globale", pl:"Globalny układ jednostek", nl:"Algemeen eenhedenstelsel",
} as const;
describe("global units: localized presentation, invariant unit codes",()=>{
  it("covers every language registered by the actual workbench",()=>{
    expect(SUPPORTED_LANGUAGES.map(l=>l.code).sort()).toEqual(Object.keys(unitMenuNames).sort());
  });
  it.each(SUPPORTED_LANGUAGES)("has localized controls, complete captions and eight unambiguous unit choices for $code",({code})=>{
    expect(translateUi("全局单位制",code,"Global unit system")).toBe(unitMenuNames[code]);
    if (code!=="en" && code!=="zh") {
      for (const [key,labels] of Object.entries(UNIT_TRANSLATIONS)) {
        expect(labels[code].trim(),key).not.toBe("");
        expect(translateLocaleFromEnglish(key,code),key).toBe(labels[code]);
      }
      const guard="Complete numeric inputs before switching units.";
      expect(translateUi("请先完成数字输入，再切换单位。",code,"Finish editing numbers before changing the units.")).toBe(translateLocaleFromEnglish(guard,code));
    }
    const pos=interpolateUi(["坐标 "," / "," / "," "," · 第 "," 层"],["11.25","22.5","33.75","ft",9],code);
    for(const point of ["11.25","22.5","33.75","ft","9"]) expect(pos).toContain(point);
    expect(pos).not.toContain("mm");
    expect(interpolateUi(["使用托盘 ",""],["3 × 4 × 5 ft"],code)).toContain("3 × 4 × 5 ft");
    expect(pos).not.toMatch(/\{\d+\}/);
    const labels=[...LENGTH_UNIT_OPTIONS,...WEIGHT_UNIT_OPTIONS].map(({label,value})=>{
      const translation=translateUi(label,code);
      expect(translation.endsWith(" ("+value+")"),translation).toBe(true);
      if (!["zh","zh-TW","ja"].includes(code)) expect(translation).not.toMatch(/[\u3400-\u9fff]/u);
      return translation;
    });
    expect(new Set(labels).size).toBe(8);
    if(code==="en") {
      expect(labels).toContain("Feet (ft)");
      expect(labels).toContain("Metric tonnes (t)");
    }
  });
});

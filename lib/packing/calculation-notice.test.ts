import { describe, expect, it } from "vitest";
import { calculationQuantity, calculationStrategyLabel, renderCalculationNotice, type CalculationNotice } from "./calculation-notice";
import { SUPPORTED_LANGUAGES } from "./translate-ui";

const notices:CalculationNotice[]=[
  {code:"working",sequential:true,limit:{count:1200,unit:"carton"}},
  {code:"ready"},{code:"valid"},{code:"invalid"},{code:"empty"},{code:"retry"},{code:"failed"},
  {code:"retained",cause:{code:"timeout",seconds:35}},{code:"stopped"},{code:"unavailable"},
  {code:"selected",strategy:"practical",cartons:144,sets:72},
];
describe("live calculation messages",()=>{
  it("renders a single language-neutral outcome in each current locale",()=>{
    for (const notice of notices) {
      const en=renderCalculationNotice(notice,"en"), zh=renderCalculationNotice(notice,"zh");
      const outputs=SUPPORTED_LANGUAGES.map(({code})=>renderCalculationNotice(notice,code));
      expect(new Set(outputs).size).toBe(14);
      expect(renderCalculationNotice(notice,"en")).toBe(en);
      expect(renderCalculationNotice(notice,"zh")).toBe(zh);
      for(const {code} of SUPPORTED_LANGUAGES)if(!["zh","zh-TW","ja"].includes(code)){
        expect(renderCalculationNotice(notice,code)).not.toMatch(/[\u3400-\u9fff]/u);
      }
    }
  });
  it("formats local units, decimal grouping, Russian and Polish inflections, and Arabic bidi isolation",()=>{
    expect(calculationQuantity(1,"carton","en")).toBe("1 carton");
    expect(calculationQuantity(144,"carton","es")).toBe("144 cajas");
    expect(calculationQuantity(144,"carton","pt")).toBe("144 caixas");
    expect(calculationQuantity(12000,"carton","de")).toBe("12.000 Kartons");
    expect(calculationQuantity(22,"carton","ru")).toBe("22 коробки");
    expect(calculationQuantity(21,"carton","ru")).toBe("21 коробка");
    expect(calculationQuantity(23,"set","pl")).toBe("23 zestawy");
    expect(calculationStrategyLabel(144,72,"ar")).toMatch(/^\u2068[٠-٩]+\u2069 طقم \(\u2068[٠-٩]+\u2069 صندوق\)$/u);
  });
  it("reports a passed geometry check, not transport sign-off, and protects the original failure",()=>{
    expect(renderCalculationNotice({code:"valid"},"en")).toContain("geometry validation");
    expect(renderCalculationNotice({code:"invalid",detail:"计算线程加载或执行失败。"},"en")).toContain("Printing and export are blocked");
    expect(renderCalculationNotice({code:"retained",cause:{code:"timeout",seconds:35}},"es")).toMatch(/35.*revisión/u);
  });
});

import { describe, expect, it } from "vitest";
import { parseCombinedDimensions, parseSmartCargoText, smartRowsToProducts, suggestSmartCargoCorrection } from "./smart-import";
import { translateDiagnostic } from "./translate-ui";

describe("smart-import (M6)", () => {
  it("parses single-column combined dimensions with units", () => {
    expect(parseCombinedDimensions("0,6×0,4×0,35 m")).toEqual({l:0.6,w:0.4,h:0.35,unit:"m"});
    expect(parseCombinedDimensions("60,40,35")).toMatchObject({l:60,w:40,h:35});
    expect(parseCombinedDimensions("2×3×4 ft")).toEqual({l:2,w:3,h:4,unit:"ft"});
    expect(parseCombinedDimensions("60*40*35cm")).toEqual({ l: 60, w: 40, h: 35, unit: "cm" });
    expect(parseCombinedDimensions('24" x 18" x 12"')).toEqual({ l: 24, w: 18, h: 12, unit: "in" });
    expect(parseCombinedDimensions("600×400×350 mm")).toEqual({ l: 600, w: 400, h: 350, unit: "mm" });
  });

  it("parses bilingual Excel TSV paste with headers and combined dimensions", () => {
    const tsv = [
      "货号\t品名\t外箱尺寸\t毛重(kg)\t箱数\t客户\t卸货顺序",
      "SKU-A\tChair\t60x40x35cm\t12.5\t40\tBuyer A\t1",
      "SKU-B\tTable\t120*60*15cm\t24\t20\tBuyer B\t2",
    ].join("\n");
    const res = parseSmartCargoText(tsv);
    expect(res.headerMatched).toBe(true);
    expect(res.validCount).toBe(2);
    expect(res.errorCount).toBe(0);
    expect(res.rows[0]).toMatchObject({
      sku: "SKU-A",
      lengthMm: 600,
      widthMm: 400,
      heightMm: 350,
      weightKg: 12.5,
      quantity: 40,
      customer: "Buyer A",
      unloadStop: 1,
    });
    const products = smartRowsToProducts(res.rows);
    expect(products).toHaveLength(2);
    expect(products[0].orderLine?.stop).toBe(1);
  });

  it("flags invalid negative rows and detects possible cm values", () => {
    const csv = "SKU-1,50,40,30,10,20\nSKU-BAD,-5,40,30,10,-2";
    const res = parseSmartCargoText(csv);
    expect(res.validCount).toBe(1);
    expect(res.errorCount).toBe(1);
    expect(res.unitHint).toBe("possible_cm");
  });

  it("only offers corrections that turn a rejected row into a valid row", () => {
    const input = "SKU,Name,Size,Weight,Qty,Customer,Destination,Stop\r\n" +
      '-101,"Part, -6","-60x-40x35cm",-10,-5,Zone -3,-2,4\r\n' +
      "B,Part -8,0x20x30,-1,-2,-4,X,3\r\n" +
      "C,West -3,60x40x35cm,10,5,A,-5,2";
    const correction = suggestSmartCargoCorrection(input, parseSmartCargoText(input));
    expect(correction).toBe(input.replace('"-60x-40x35cm",-10,-5', '"60x40x35cm",10,5'));
    const next = parseSmartCargoText(correction!);
    expect(next.rows[0]).toMatchObject({sku:"-101",name:"Part, -6",lengthMm:600,widthMm:400,heightMm:350,
      weightKg:10,quantity:5,customer:"Zone -3",destination:"-2",unloadStop:4,errors:[]});
    expect(next.validCount).toBe(2);
    expect(suggestSmartCargoCorrection(correction!, next)).toBeUndefined();
  });

  it("keeps free text, invalid zeros, quoted multiline records and malformed rows manual", () => {
    for (const input of [
      "SKU,Size,Weight,Qty\nA,0x40x35cm,12,80",
      "SKU,Size,Weight,Qty\nA,60x40x35cm,10,-2.5",
      'SKU,Name,Size,Weight,Qty\nA,"Part -2\nunit",60x40x35cm,-5,10',
      "SKU,Size,Weight,Qty\nA,-60x40x35cm,12,80,-2",
      "SKU A, length -60cm, width 40cm, height 35cm, weight -4kg, qty 1",
    ]) {
      const parsed = parseSmartCargoText(input);
      expect(parsed.errorCount).toBeGreaterThan(0);
      expect(suggestSmartCargoCorrection(input, parsed)).toBeUndefined();
    }
  });

  it("preserves field separators, order references and unit overrides", () => {
    for (const [input,expected] of [
      ["SKU\tSize\tGross(kg)\tQty\tCustomer\nUI40-F\t-60x40x35cm\t-4\t80\t-999","SKU\tSize\tGross(kg)\tQty\tCustomer\nUI40-F\t60x40x35cm\t4\t80\t-999"],
      ["Q-02| -50 |40|30|10|-3", "Q-02| 50 |40|30|10|3"],
      ["-101,-50x40x30,-10,-2","-101,50x40x30,10,2"],
    ]) {
      const parsed = parseSmartCargoText(input,"cm","lb");
      expect(suggestSmartCargoCorrection(input,parsed,"cm","lb")).toBe(expected);
    }
  });

  it("never suggests converting explicit dimensions to centimetres, even for small parcels", () => {
    expect(parseSmartCargoText("SKU,Size,Weight,Qty\nA,60x40x35mm,2,4").unitHint).toBeUndefined();
    expect(parseSmartCargoText("SKU,L(mm),W(mm),H(mm),Weight,Qty\nA,60,40,35,2,4").unitHint).toBeUndefined();
    expect(parseSmartCargoText("SKU,Size,Weight,Qty\nA,60x40x35,2,4").unitHint).toBe("possible_cm");
  });

  it("localizes row diagnostics without displaying a second language", () => {
    const message = parseSmartCargoText("SKU,Size,Weight,Qty\nA,0x40x35cm,2,4").rows[0].errors[0];
    expect(translateDiagnostic(message,"en")).toBe("Invalid length");
    expect(translateDiagnostic(message,"zh")).toBe("外箱长无效");
  });
});

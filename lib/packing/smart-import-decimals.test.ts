import { describe, expect, it } from "vitest";
import { parseCombinedDimensions, parseSmartCargoText, suggestSmartCargoCorrection } from "./smart-import";

describe("localized measurements in smart paste", () => {
  it("keeps decimal commas in labeled German text", () => {
    expect(parseSmartCargoText("SKU A, Länge 220,5cm, Breite 62cm, Höhe 18,2cm, Bruttogewicht 42,5kg, Anzahl 30"))
      .toMatchObject({validCount:1, rows:[{lengthMm:2205, widthMm:620, heightMm:182, weightKg:42.5, quantity:30}]});
  });
  it("keeps French decimal measurements and integer grouping in separate cells", () => {
    expect(parseSmartCargoText("SKU\tDimensions\tPoids brut (kg)\tQuantité\nA\t60,5x40x35cm\t12,5kg\t1,234"))
      .toMatchObject({validCount:1, rows:[{lengthMm:605, widthMm:400, heightMm:350, weightKg:12.5, quantity:1234}]});
  });
  it("distinguishes CSV separators, quoted decimals and unambiguous grouping", () => {
    const parse = (mass: string) => parseSmartCargoText("SKU,Size,Gross(kg),Qty\nA,60x40x35cm," + mass + ",80");
    for (const value of ['"12,5"', '12.5', '"12,5 kg"']) expect(parse(value).rows[0].weightKg).toBe(12.5);
    for (const value of ['"1,234.50"', '"1.234,50"']) expect(parse(value).rows[0].weightKg).toBe(1234.5);
    expect(parse('"0,125"').rows[0].weightKg).toBe(0.125);
    expect(parse("12,5").errorCount).toBe(1);
    expect(parse('"1,234"').errorCount).toBe(1);
    expect(parse('"1,23,4"').errorCount).toBe(1);
    expect(parseSmartCargoText("SKU A, length 200cm, width 100cm, height 25cm, weight 1,234kg, qty 7").errorCount).toBe(1);
    expect(parseCombinedDimensions("1,234x20x30mm")).toBeNull();
    expect(parseCombinedDimensions("60,40,35")).toMatchObject({l:60,w:40,h:35});
  });
  it("respects per-cell units across a localized spreadsheet", () => {
    expect(parseSmartCargoText("SKU\tLänge\tBreite\tHöhe\tBruttogewicht\tAnzahl\nA\t12,5cm\t2in\t30mm\t2,5lb\t12"))
      .toMatchObject({validCount:1, rows:[{lengthMm:125, widthMm:50.8, heightMm:30, weightKg:1.134, quantity:12}]});
  });
  it("accepts semicolon tables and rejects shifted columns and incompatible suffixes", () => {
    expect(parseSmartCargoText("SKU;Dimensions;Poids brut (kg);Quantité\nA;60,5x40x35cm;12,5;80").rows[0])
      .toMatchObject({lengthMm:605, weightKg:12.5, quantity:80, errors:[]});
    for(const line of ["A,60x40x35cm,12,5,80", "A,600,400,350,12,5,80", "A,600kg,400,350,12,80", "A,600,400,350,12cm,80"]){
      expect(parseSmartCargoText(line).errorCount, line).toBe(1);
    }
  });
  it("keeps the semicolon separator when previewing a correction",()=>{
    const input="SKU;Dimensions;Weight;Qty\nA-1;60,5x40x35cm;-12,5;80";
    expect(suggestSmartCargoCorrection(input,parseSmartCargoText(input))).toBe(input.replace("-12,5","12,5"));
  });
});

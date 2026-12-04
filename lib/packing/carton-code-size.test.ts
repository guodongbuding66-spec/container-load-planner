import { describe, expect, it } from "vitest";
import { CartonCodes } from "../carton-studio";

describe("millimeter barcode artwork",()=>{
  for(const [kind,payload] of [["itf14Svg","10012345678902"],["code128Svg","CF-BOX-001"]] as const){
    it(`${kind} keeps human-readable text below the bars at every output scale`,()=>{
      const result=CartonCodes[kind](payload,{heightMm:24,fontSizeMm:3.4}) as {svg:string;totalHeightMm:number};
      const text=result.svg.match(/<text[^>]*y="([\d.]+)"[^>]*font-size="([\d.]+)"[^>]*>/);
      expect(text).not.toBeNull();
      expect(Number(text![2])).toBe(3.4);
      const barBottom=kind==="itf14Svg"?28.064:24;
      // The font's full em fits beneath the barcode/bearer, within the viewBox.
      expect(Number(text![1])-Number(text![2])).toBeGreaterThan(barBottom);
      expect(Number(text![1])+Number(text![2])*.4).toBeLessThan(result.totalHeightMm);
      expect(result.svg).toContain(`>${payload}</text>`);
      expect(result.svg).toMatch(/width="[\d.]+mm" height="[\d.]+mm"/);
    });
  }
});

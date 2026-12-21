import { describe, expect, it } from "vitest";
import { computeQuickContainerLoad } from "./seo-tools-engine";

describe("exact quick container boundaries", () => {
  it("counts a full 40HQ payload without losing a carton or exporting excess mass", () => {
    for (const [kg,count] of [[17.599999,1625],[17.6,1625],[17.600001,1624]]) {
      const result=computeQuickContainerLoad(400,300,260,kg,"40HQ");
      expect(result.geomMax).toBeGreaterThan(1625);
      expect(result.weightMax).toBe(count);
      expect(result.maxCartons).toBe(count);
      expect(result.grossKg).toBeLessThanOrEqual(28600);
      if(kg===17.6){expect(result.grossKg).toBe(28600);expect(result.weightUtilPct).toBe(100)}
    }
  });
  it("counts the exact decimal grid across 20GP width without rounding oversized boxes in", () => {
    for(const [width,count] of [[156.799,120],[156.8,120],[156.801,112]]) {
      const result=computeQuickContainerLoad(1300,width,1000,1,"20GP");
      expect(result.geomMax).toBe(count);
      expect(result.maxCartons).toBe(count);
    }
  });
  it("does not represent an out-of-range geometric ceiling as an integer", () => {
    const result=computeQuickContainerLoad(.01000001,.01000001,.01000001,.01,"45HQ");
    expect(result.geomMax).toBeNull();
    expect(result.weightMax).toBe(2770000);
    expect(result.maxCartons).toBe(2770000);
  });
  it("checks the actual upright door limit independently of the interior height", () => {
    for(const [height,count] of [[2291.999,60],[2292,60],[2292.001,0]]) {
      const result=computeQuickContainerLoad(1300,156.8,height,1,"20GP");
      expect(result.maxCartons).toBe(count);
    }
  });
});

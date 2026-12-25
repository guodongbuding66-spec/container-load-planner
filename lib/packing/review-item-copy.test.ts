import { expect, it } from "vitest";
import { SUPPORTED_LANGUAGES } from "./ui-registry";
import { reviewItemText } from "./review-item-copy";

for (const { code } of SUPPORTED_LANGUAGES) {
  it(code + " gives structured review values a readable label without altering SKU punctuation", () => {
    const missing = reviewItemText("mustLoadShortage:WH:3:4", "data", code);
    expect(missing).toMatch(/^WH:3 · .+ 4$/);
    const labels = ["largestInternal", "maxCumulative", "screen", "broadSide", "broadEnd",
      "floorSide", "floorEnd", "openPatchSide", "openPatchEnd", "screenedSide", "screenedEnd"];
    const values = labels.map(name => reviewItemText(name + "Mm:3300", "securing", code, {lengthUnit:"cm",weightUnit:"kg"}));
    expect(new Set(values).size).toBe(labels.length);
    for (const value of values) expect(value).toMatch(/ 330 cm$/);
    for (const key of ["scan-budget", "exclusions", "mixed-geometry", "rearScreenMethod:same-height", "rearScreenMethod:conservative"]) {
      const value = reviewItemText(key, "securing", code);
      expect(value).toBeTruthy();
      expect(value).not.toBe(key);
    }
    expect(reviewItemText("largestInternalMm:3300", "path", code)).toBeUndefined();
    expect(reviewItemText("mustLoadShortage:WH:3:4", "geometry", code)).toBeUndefined();
  });
}

import { expect, it } from "vitest";
import { downloadName } from "./download-name";

it("preserves accents, Arabic combining marks and a safe reference", () => {
  expect(downloadName("مُخطّط التحميل", "json", "AB:CD/v7")).toBe("CargoFit - مُخطّط التحميل - AB CD v7.json");
  expect(downloadName("Révision", "csv")).toBe("CargoFit - Révision.csv");
});

it("discards path separators and preserves the file extension", () => {
  expect(downloadName("   ", "xlsx", "../...")).toBe("CargoFit.xlsx");
  expect(downloadName("货物".repeat(200), "json", "BOX-v8")).toMatch(/ - BOX-v8\.json$/);
});

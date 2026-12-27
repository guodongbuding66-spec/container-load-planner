import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseSmartCargoText } from "./smart-import";
import { translateLocaleFromEnglish } from "./ui-locales";
import { SUPPORTED_LANGUAGES } from "./ui-registry";
import { prepareUiLanguage } from "./ui-supplement";

describe("smart paste examples shown in the workbench", () => {
  const source = readFileSync("components/smart-paste-importer.tsx", "utf8");
  const [zh, en] = [...source.matchAll(/^\s*("(?:文字示例|Text example).*"),$/gm)]
    .map((match) => JSON.parse(match[1]) as string);

  for (const { code } of SUPPORTED_LANGUAGES) {
    it("imports both the text and the seven spreadsheet columns in " + code, async () => {
      await prepareUiLanguage(code);
      const sample = code === "zh" ? zh : code === "en" ? en : translateLocaleFromEnglish(en, code);
      expect(sample).toBeTruthy();
      const [line, , , headers, detail] = sample!.split("\n");
      expect(parseSmartCargoText(line)).toMatchObject({
        validCount: 1, errorCount: 0,
        rows: [{ sku: "SHED-101", lengthMm: 2200, widthMm: 620, heightMm: 180, weightKg: 42.5, quantity: 30 }],
      });
      expect(headers.split("\t")).toHaveLength(7);
      const cells = detail.split("\t");
      expect(cells).toHaveLength(7);
      expect(parseSmartCargoText(headers + "\n" + detail)).toMatchObject({
        headerMatched: true, validCount: 1, errorCount: 0,
        rows: [{ sku: "SKU-01", name: cells[1], lengthMm: 600, widthMm: 400, heightMm: 350,
          weightKg: 12.5, quantity: 80, customer: cells[5], unloadStop: 1 }],
      });
    });
  }
});

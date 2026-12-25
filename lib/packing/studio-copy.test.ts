import { describe, expect, it } from "vitest";
import { studioCopy } from "./studio-copy";
import { SUPPORTED_LANGUAGES, type UiLanguage } from "./ui-registry";

const headings: Record<UiLanguage, string> = {
  zh: "自由摆放", "zh-TW": "自由擺放", en: "Free placement", de: "Freie Platzierung",
  fr: "Placement libre", es: "Colocación libre", pt: "Posicionamento livre", ja: "自由配置",
  ko: "자유 배치", ar: "ترتيب حر", ru: "Свободное размещение",
  it: "Posizionamento libero", pl: "Swobodne rozmieszczanie", nl: "Vrij plaatsen",
};

// Numeric badges and these homographs have the same spelling as English.
const shared: Partial<Record<UiLanguage, readonly string[]>> = {
  de: ["Minimum", "Maximum"], fr: ["Face", "Minimum", "Maximum", "Placement"],
  pt: ["Face"], pl: ["Minimum"], nl: ["Minimum", "Maximum"],
};

describe("free placement workspace", () => {
  for (const { code } of SUPPORTED_LANGUAGES) {
    it(code + " provides independent localized titles, instructions and results", () => {
      const labels = studioCopy(code);
      const english = studioCopy("en");
      const keys = Object.keys(labels) as (keyof typeof labels)[];
      expect(labels.title).toBe(headings[code]);
      expect(keys.sort()).toEqual(Object.keys(studioCopy("zh")).sort());
      for (const key of keys) {
        const value = labels[key];
        expect(value.trim(), key).toBeTruthy();
        expect(value.trim(), key).toBe(value);
        expect(value, key).not.toMatch(/\b(?:undefined|null)\b|\[object Object\]|\ufffd|\{\d+\}/u);
        if (code !== "en" && value !== "3D" && !shared[code]?.includes(value)) {
          expect(value, key).not.toBe(english[key]);
        }
        if (code !== "ar") expect(value, key).not.toMatch(/\p{Script=Arabic}/u);
        if (code !== "ru") expect(value, key).not.toMatch(/\p{Script=Cyrillic}/u);
        if (code !== "ko") expect(value, key).not.toMatch(/\p{Script=Hangul}/u);
        if (code !== "ja") expect(value, key).not.toMatch(/[\p{Script=Hiragana}\p{Script=Katakana}]/u);
        if (!["zh", "zh-TW", "ja"].includes(code)) expect(value, key).not.toMatch(/\p{Script=Han}/u);
        if (code === "zh") expect(value, key).not.toMatch(/[儲櫃擺軸貨選層圖盤種鎖體匯單復載撐臺]/u);
        if (code === "zh-TW") expect(value, key).not.toMatch(/[储柜摆轴货选层图盘种锁体汇单复载撑台]/u);
      }
    });
    it(code + " keeps reference steps, angle, staged stock and draft states distinct", () => {
      const c = studioCopy(code);
      expect(c.apply).toContain(code === "zh" ? "第七步" : "7");
      expect(c.applied).toContain(code === "zh" ? "第七步" : "7");
      expect(c.importError).toContain(code === "zh" ? "第三步" : "3");
      expect(c.rotate).toContain("90°");
      expect(c.stageHint).toContain(code === "zh" ? "放入" : c.put);
      for (const labels of [
        [c.access, c.kit, c.capacity, c.remain, c.invalid, c.short, c.validate],
        [c.save, c.saved, c.restore, c.failure, c.draft, c.applied],
        [c.direct, c.fixed, c.stock, c.short, c.stockLimit, c.arrayTip, c.palletHint],
        [c.group, c.ungroup, c.pallet, c.unpack, c.array, c.copies],
        [c.source, c.outside, c.return, c.put, c.bay, c.inside],
        [c.snap2, c.snap25, c.snap3, c.hitPoint, c.nearest],
        [c.warning, c.locked, c.invalid, c.validate, c.palletError],
        [c.replace, c.append, c.exit, c.confirm, c.cancel, c.confirmAction],
        [c.table, c.input, c.defaults, c.restore],
        [c.weight, c.tare, c.limit, c.quantity],
        [c.gap, c.spacing, c.layout, c.step, c.radius],
      ]) expect(new Set(labels).size).toBe(labels.length);
    });
  }
});

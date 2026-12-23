import { describe, expect, it } from "vitest";
import { TRANSPORT_PRESETS } from "./transport-library";
import { SUPPORTED_LANGUAGES, translateUi } from "./translate-ui";
import { translateLocaleFromEnglish } from "./ui-locales";
import { prepareUiLanguage } from "./ui-supplement";

describe("localized equipment labels", () => {
  it.each(SUPPORTED_LANGUAGES.map(({ code }) => code))("keeps each equipment code and balanced labels in %s", async language => {
    await prepareUiLanguage(language);
    expect(TRANSPORT_PRESETS.length).toBeGreaterThanOrEqual(37);
    const names = TRANSPORT_PRESETS.map(({ name }) => translateUi(name, language));
    for (const [i, label] of names.entries()) {
      const code = TRANSPORT_PRESETS[i].name.match(/^(?:[0-9]{2}[A-Z]{2,3}|[A-Z]{3})\b/)?.[0];
      if (code) expect(label).toContain(code);
      expect(label.match(/[（(]/g)?.length ?? 0).toEqual(label.match(/[）)]/g)?.length ?? 0);
      expect(label).not.toMatch(/あっ あっ|あの あの|Pojemnik na powietrze|空気容器|Luftbehälter für Luft|US 53Dry Van/u);
    }
    expect(new Set(names).size).toBe(names.length);
  });
  it.each([
    ["ru", "Вместимость для одного товара"],
    ["ar", "سعة التحميل لصنف واحد"],
    ["ja", "単品最大積載数"],
    ["zh-TW", "單品最大裝載量"],
  ] as const)("distinguishes loading capacity from production throughput in %s", async (language, label) => {
    await prepareUiLanguage(language);
    expect(translateLocaleFromEnglish("Single-product capacity", language)).toBe(label);
  });
  it("keeps Japanese dimension and sync prompts actionable", async () => {
    await prepareUiLanguage("ja");
    expect(translateLocaleFromEnglish("3 m truck", "ja")).toBe("3 m トラック");
    expect(translateLocaleFromEnglish("Compare Plan ({0} · Synced)", "ja")).toContain("同期済み");
    expect(translateLocaleFromEnglish("Support ratio must be greater than 0 and at most 100%.", "ja")).toContain("100%以下");
  });
});

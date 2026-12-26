import { describe, expect, it } from "vitest";
import { rotationCopy } from "./rotation-copy";
import { studioCopy } from "./studio-copy";
import { SUPPORTED_LANGUAGES, translateUi } from "./translate-ui";
import { prepareUiLanguage } from "./ui-supplement";

describe("localized three-axis placement controls", () => {
  it.each(SUPPORTED_LANGUAGES.map(({ code }) => code))("%s separates permissions, constraints and review", async code => {
    const labels = rotationCopy(code);
    await prepareUiLanguage(code);
    expect(translateUi(rotationCopy("zh").review, code, rotationCopy("en").review)).toBe(labels.review);
    const keys = Object.keys(labels) as (keyof typeof labels)[];
    expect(keys).toHaveLength(10);
    expect(new Set(Object.values(labels)).size).toBe(keys.length);
    expect(labels.order).toMatch(/X.*Y.*Z/u);
    expect(labels.angle).toContain("°");
    for (const plane of ["YZ", "ZX", "XY"]) expect(studioCopy(code).yawHint).toContain(plane);
    expect(labels.angle).not.toBe(studioCopy(code).yaw);
    expect(labels.upright).not.toBe(studioCopy(code).orientationBlocked);
    expect(labels.full).not.toBe(labels.tilted);
    for (const key of keys) {
      const value = labels[key];
      expect(value.trim(), key).toBe(value);
      expect(value, key).not.toMatch(/^$|\b(?:undefined|null)\b|\[object Object\]|\ufffd|\{\d+\}/u);
      if (code !== "en") expect(value, key).not.toBe(rotationCopy("en")[key]);
      if (!["zh", "zh-TW", "ja"].includes(code)) expect(value, key).not.toMatch(/\p{Script=Han}/u);
      if (code !== "ar") expect(value, key).not.toMatch(/\p{Script=Arabic}/u);
      if (code !== "ru") expect(value, key).not.toMatch(/\p{Script=Cyrillic}/u);
      if (code !== "ko") expect(value, key).not.toMatch(/\p{Script=Hangul}/u);
      if (code !== "ja") expect(value, key).not.toMatch(/[\p{Script=Hiragana}\p{Script=Katakana}]/u);
      if (code === "zh") expect(value, key).not.toMatch(/[軸貨選盤轉擺圖儲復動]/u);
      if (code === "zh-TW") expect(value, key).not.toMatch(/[轴货选盘转摆图储复动]/u);
    }
  });
  it("does not resolve inherited names as language dictionaries", () => {
    expect(rotationCopy("constructor")).toBe(rotationCopy("en"));
  });
});

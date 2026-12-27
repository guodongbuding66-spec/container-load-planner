import { describe, expect, it } from "vitest";
import { SHIPPING_MARK_SYMBOLS } from "./shipping-mark-symbols";
import { translateUi } from "./translate-ui";
import { SUPPORTED_LANGUAGES } from "./ui-registry";
import { prepareUiLanguage } from "./ui-supplement";

describe("shipping mark picker", () => {
  for (const { code } of SUPPORTED_LANGUAGES) {
    it("localizes each dynamic handling symbol in " + code, async () => {
      await prepareUiLanguage(code);
      for (const { zh, en } of SHIPPING_MARK_SYMBOLS) {
        const label = translateUi(zh, code, en);
        expect(label.trim(), en).toBeTruthy();
        if (code === "zh") expect(label).toBe(zh);
        else if (code === "en") expect(label).toBe(en);
        else {
          if (en !== "Fragile" || (code !== "fr" && code !== "it")) expect(label, en).not.toBe(en);
          if (code !== "zh-TW" && code !== "ja") expect(label, en).not.toMatch(/[\u3400-\u9fff]/u);
        }
      }
    });
  }
});

import { describe, expect, it } from "vitest";
import { SUPPORTED_LANGUAGES } from "../lib/packing/ui-locales";
import { PUBLIC_SITE_COPY } from "./public-site-copy";

describe("public header and footer copy", () => {
  it("defines complete copy for every available interface language", () => {
    expect(Object.keys(PUBLIC_SITE_COPY).sort()).toEqual(SUPPORTED_LANGUAGES.map(item => item.code).sort());
    for (const locale of SUPPORTED_LANGUAGES) {
      const row = PUBLIC_SITE_COPY[locale.code];
      expect(Object.keys(row)).toHaveLength(25);
      expect(Object.values(row).every(text => typeof text === "string" && text.trim().length > 0)).toBe(true);
      if (locale.code !== "en") {
        for (const key of ["overview", "navigation", "language", "open", "productName", "tagline", "privacy", "limits", "faq"] as const) {
          expect(row[key], locale.code + ":" + key).not.toBe(PUBLIC_SITE_COPY.en[key]);
        }
      }
    }
  });
  it("preserves locale idiom and keeps brands and protocol identifiers literal", () => {
    expect(PUBLIC_SITE_COPY.de.open).toBe("Arbeitsbereich öffnen");
    expect(PUBLIC_SITE_COPY["zh-TW"].open).toBe("免費開始裝櫃");
    expect(PUBLIC_SITE_COPY.ar.navigation).toBe("التنقل الرئيسي");
    expect(PUBLIC_SITE_COPY.ja.tagline).toContain("倉庫");
    expect(PUBLIC_SITE_COPY.zh.api).toContain("API / SDK / MCP");
  });
});

import { describe, expect, it } from "vitest";
import { crewPageLabel, type CrewPageLabel } from "./crew-page-locales";
import { SUPPORTED_LANGUAGES } from "./translate-ui";

describe("crew loading sheet header and share states", () => {
  const keys: CrewPageLabel[] = ["title", "language", "loading", "expired", "empty", "return", "draft", "progress", "autosave", "clear"];
  it.each(SUPPORTED_LANGUAGES)("uses reviewed labels for $code", ({ code }) => {
    for (const key of keys) {
      const text = crewPageLabel(code, key);
      expect(text.trim()).not.toBe("");
      if (code !== "en") expect(text).not.toBe(crewPageLabel("en", key));
    }
  });
  it("keeps the pre-loading review warning visible in right-to-left and traditional Chinese", () => {
    expect(crewPageLabel("ar", "draft")).toContain("قبل التحميل");
    expect(crewPageLabel("zh-TW", "draft")).toContain("作業前須複核");
  });
});

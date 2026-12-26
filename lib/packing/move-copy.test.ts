import { expect, it } from "vitest";
import { moveDiagnosticCopy, selectedCount } from "./move-copy";
import { prepareUiLanguage } from "./ui-supplement";
import { SUPPORTED_LANGUAGES } from "./ui-registry";

it.each(SUPPORTED_LANGUAGES.map(l => l.code))("localizes blocked moves, keeping dimensions and item numbers (%s)", async language => {
  await prepareUiLanguage(language);
  const detail = "GRID-01 的箱体 1 底面支撑不足 100.0%。";
  const base = { messageZh: detail, messageEn: "Invalid position.", conflictIds: ["GRID-01"] };
  const support = moveDiagnosticCopy({ ...base, type: "unsupported", detail }, language);
  const bounds = moveDiagnosticCopy({ ...base, type: "out-of-bounds", axis: "Z", overflowMm: 55 }, language);
  expect(support).toContain("GRID-01");
  expect(support).toMatch(/100\.0\s*%/);
  expect(support).not.toMatch(/카드|下の支援/);
  expect(selectedCount(language, 1, "carton")).toMatch(/ · 1$/);
  expect(selectedCount(language, 12, "pallet")).toMatch(/ · 12$/);
  expect(bounds).toMatch(/Z · 55 mm/);
  if (!["zh", "zh-TW"].includes(language)) expect(support + bounds).not.toMatch(/的箱体|底面支撑不足|越界/);
  if (language !== "en") expect(support + bounds).not.toMatch(/bottom support|Outside usable/);
  expect(moveDiagnosticCopy({ ...base, type: "collision" }, language)).toContain("GRID-01");
});

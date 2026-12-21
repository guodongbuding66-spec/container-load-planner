import { it, expect } from "vitest";
import { SUPPORTED_LANGUAGES, translateUi } from "./translate-ui";
const keys = [
  "Measured deck thickness",
  "Measured bottom board thickness",
  "Measured bearer thickness",
  "Measured deck board width",
  "Measured support length",
  "Block or runner width",
  "Block or runner height",
  "Base height and fork aperture",
  "Sum measured members for base height",
  "Base height used by solver",
  "Base measurement source",
  "Base geometry revision",
  "Separate load ratings (0 = missing)",
  "Static payload rating kg",
  "Dynamic payload rating kg",
  "Rack payload rating kg",
  "Rating source and conditions",
  "Record each rating under its stated conditions. Ratings do not automatically replace the packing payload limit; missing sources remain unverified.",
  "Uncustomized cargo uses each solver's default support threshold. Lower support area does not verify top-load strength.",
  "Fixed quantities are incomplete. Auto-fill is paused.",
  "Counts reflect a feasible layout found under the current constraints.",
  "Multi-carton kits",
  "Cartons / Kit",
  "Order fulfilled ≠ container full",
  "Leave one product or a whole kit blank to try additional full pallets after fixed cargo. Enter 0 to skip.",
  "Reviewer Name *",
  "Review tools",
  "Support Area",
  "Compare solver results",
  "Reset view",
  "View detailed diagnosis",
  "Loading views",
  "Review summary",
  "SKU load breakdown",
  "Shipment planning tools",
  "Carton sizing",
];
for (const { code } of SUPPORTED_LANGUAGES) it("resolves deep workbench labels without touching data (" + code + ")", () => {
  for (const key of keys) {
    const result = translateUi("源文", code, key);
    if (code === "zh" || code === "en") expect(result).toBe(code === "zh" ? "源文" : key);
    else {
      expect(result, key).not.toBe(key);
      expect(result.trim(), key).not.toBe("");
      if (key.includes("0")) expect(result, key).toContain("0");
      if (key.includes("≠")) expect(result, key).toContain("≠");
    }
  }
  expect(translateUi("SKU-A77.31/8", code)).toBe("SKU-A77.31/8");
});

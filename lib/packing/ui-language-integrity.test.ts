import { describe, expect, it } from "vitest";
import { prepareUiLanguage } from "./ui-supplement";
import { SUPPORTED_LANGUAGES, translateDiagnostic, translateUi } from "./translate-ui";
import { translateLocaleFromEnglish, type UiLanguage } from "./ui-locales";

// Supplements are split by language. The same key may already be defined by a
// higher-priority catalogue, so validate the effective value returned to the UI.
const locales = SUPPORTED_LANGUAGES.map(({ code }) => code).filter(code => code !== "zh" && code !== "en");
const allKeys = Promise.all(locales.map(async code => {
  const dictionary = await import(`./ui-supplement/${code}.ts`);
  return Object.keys(dictionary.default);
})).then(groups => new Set(groups.flat()));
const tokens = (text: string) => (text.match(/\{\d+\}|\{\{[A-Za-z0-9_]+\}\}/gu) ?? []).sort().join(" ");
function hasUnbalancedParentheses(value: string): boolean {
  let depth = 0;
  for (const c of value.normalize("NFKC")) {
    if (c === "(") depth += 1;
    if (c === ")") {
      depth -= 1;
      if (depth < 0) return true;
    }
  }
  return depth !== 0;
}

const foreignScript = (language: UiLanguage, value: string) =>
  (language !== "ar" && /[\u0600-\u06ff]/u.test(value)) ||
  (language !== "ru" && /[\u0400-\u04ff]/u.test(value)) ||
  (language !== "ko" && /[\uac00-\ud7a3]/u.test(value)) ||
  (language !== "ja" && /[\u3040-\u30ff]/u.test(value)) ||
  (!["ja","zh","zh-TW"].includes(language) && /[\u3400-\u9fff]/u.test(value));

describe("display text and round-trip file formats", () => {
  for (const code of locales) {
    it(code + " preserves pallet layer units, input limits and order update field names", async () => {
      await prepareUiLanguage(code);
      const t = (key: string) => translateLocaleFromEnglish(key, code) ?? "";
      const layerUnits = {
        "zh-TW": ["箱/層", "層"], de: ["Kartons/Lage", "Lagen"], fr: ["cartons/couche", "couches"],
        es: ["cajas/capa", "capas"], pt: ["caixas/camada", "camadas"], ja: ["箱/段", "段"],
        ko: ["상자/층", "층"], ar: ["صندوق/طبقة", "طبقات"], ru: ["кор. в ярусе", "ярусов"],
        it: ["scatole/strato", "strati"], pl: ["kartonów/warstwę", "warstw"], nl: ["dozen/laag", "lagen"],
      };
      expect([t("/lyr"), t("lyrs")]).toEqual(layerUnits[code as keyof typeof layerUnits]);
      const range = t("{0} layer limit must be an integer from 0 to 99.");
      expect(range.replace("{0}", "").match(/\d+/gu)).toEqual(["0", "99"]);
      const headers = t("Quantity updates require orderLineId and quantity headers and data");
      for (const field of ["orderLineId", "quantity"]) expect(headers).toContain(field);
      expect(t("Run 6-Solver Race")).toContain("6");
      expect(t("First 8 shown")).toContain("8");
      for (const label of [
        "FEFCO 0421 (die-cut mailer)", "6-Level Packaging BOM & Reusable Tare Rollup",
        "Account-Free Crew View (Scan on Any Phone)", "Run 6-Solver Race", "Run Real Rebalance & Compare",
        "1200×1000 pallets: Aligned {0} vs Pinwheel {1} (selectable in pallet layout settings).",
      ]) {
        const value = t(label);
        expect(value).not.toBe("");
        expect(value).not.toMatch(/die-cut mailer|tare rollup|crew view|solver race|real rebalance|pinwheel/iu);
      }
    });

    it(code + " localizes the full set of workbench guard and handoff messages", async () => {
      await prepareUiLanguage(code);
      for (const message of [
        "Select every carton type in the existing kit before grouping.",
        "Loaded the wide-pallet demo with bounded access search",
        "Importing order…",
        "Pallet layout applied. Calculation will use these carton positions.",
        "Cargo allocation or kit rule changed. Regenerate the pallet layout.",
        "Delivery version issued and download started. Confirm the file was saved, or show the version backup text. Issue a new revision after edits.",
        "Loaded positions locked. Edit the remaining cargo, issue the next revision, then explicitly carry over field records.",
        "Complete the steps in order.",
        "Start the calculation in Review.",
        "Correct the highlighted inputs to continue.",
        "Complete and check the pallet preview first.",
        "Correct the floor pallet settings to continue.",
        "Finish the current inputs or pallet preview before switching modes.",
        "Apply or cancel the pending pallet preview first.",
        "Current dimensions allow only one layer. Review the pallet preview below and apply it to recalculate.",
        "On-site securing review recorded and bound to current plan fingerprint.",
        "Site sign-off revoked; plan returned to draft status.",
        "Invalid position",
      ]) {
        const localized = translateUi("提示", code, message);
        expect(localized).not.toBe(message);
        expect(localized).not.toBe("提示");
        expect(foreignScript(code, localized)).toBe(false);
      }
    });

    it(code + " states actual trial limits and independent verification in the selected language", async () => {
      await prepareUiLanguage(code);
      const t = (key: string) => translateLocaleFromEnglish(key, code);
      const keys = [...await allKeys].filter(key => /^The (10-second search|30-second (?:recheck )?|4000-carton trial)\b/u.test(key));
      expect(keys.length).toBeGreaterThanOrEqual(6);
      for (const key of keys) {
        const label = t(key);
        expect(label).toContain(key.split(" ")[1].split("-")[0]);
        expect(label).not.toMatch(/\bThe\b|너희들|اللجنة|\d+-(?:[A-Z]|[а-я])/u);
      }
      const retained = t("{0} The {1} plan is retained and available in 2D, 3D and exports.");
      expect(retained).toContain("{0}");
      expect(retained).toContain("{1}");
      expect(retained).not.toMatch(/\bThe\b|너희들|اللجنة/u);
      for (const key of ["Oracle Pass", "Oracle 0-Collision OK", "Live Oracle Alert:"]) {
        expect(t(key)).toBeTruthy();
        expect(t(key)).not.toMatch(/Oracle|Orakel|오라클|أوراكل|Оракул|Wyrocznia|Zero.Trust/iu);
      }
      expect(t("Read Trade OS orders")).toContain("Trade OS");
    });

    it(code + " keeps example identifiers, load actions and CAD move values intact", async () => {
      await prepareUiLanguage(code);
      const translate = (key: string) => translateLocaleFromEnglish(key, code);
      const record = translate("Actual SLM-A64M record loaded: quote estimate repeats 396 sets; 3D calculates a physical plan without overlaps.");
      expect(record).toContain("SLM-A64M");
      expect(record).toContain("396");
      expect(translate("Three supplied dimension groups loaded in cm. CBM is calculated from dimensions to two decimal places.")).toContain("CBM");
      expect(translate("Load case")).not.toMatch(/^(?:Load case|Lastfall|Cas de charge|Caso de carga|Нагрузка|負荷事例)$/);
      expect(translate("Nudged {0} by {1}{2} mm.")).toContain("{1}{2}");
      expect(translate("Nudged {0} by {1}{2} mm.")).not.toMatch(/\bNudged\b/);
      expect(translate("Rotated {0}° and validated.")).not.toMatch(/\bRotated\b/);
    });

    it(code + " retains variables, example records, file extensions and script boundaries", async () => {
      const keys = await allKeys;
      await prepareUiLanguage(code);
      const defects: string[] = [];
      for (const key of keys) {
        const text = translateLocaleFromEnglish(key, code);
        if (!text?.trim() || tokens(key) !== tokens(text) || foreignScript(code, text) ||
            (!hasUnbalancedParentheses(key) && hasUnbalancedParentheses(text)) ||
            /&\s*(?:amp|apos|quot|lt|gt)\s*;|^-\s/iu.test(text) ||
            /second budget expired|second recheck budget|orders? of magnitude|trial cartons per candidate|invite code|cartons and four cancellable|EACH path is checked|days and can be revoked|fleet handoff backup|runner plank skid|clearance at the front bulkhead|Drop\/Find Free Spot|formal release is blocked/iu.test(text) ||
            /top-move draft|equal-delivery tail|one-item load|measured-unit repacking|kg payload left|committed-container context|source-row ledger|solid-template record|seconds per batch|multi-carton kits|general top-load rating|selected multi-container plan|１０００ｍＡ|ムービー/iu.test(text)) {
          defects.push(key);
          continue;
        }
        if (/^CargoFit_.*\.(json|html|csv|xlsx|zip|pdf)$/iu.test(key)) {
          expect(text).toMatch(/^CargoFit_[^\\/:*?"<>|]+$/u);
          expect(text.slice(text.lastIndexOf("."))).toBe(key.slice(key.lastIndexOf(".")));
        }
        if (key.startsWith("SET5-")) {
          // Only the sample name in column two may vary between languages.
          const machineFields = (row: string) => row.split(",").filter((_, i) => i !== 1);
          expect(machineFields(text)).toEqual(machineFields(key));
        }
      }
      expect(defects).toEqual([]);
    }, 25000);

    it(code + " preserves vertical axes, zero limits and load-bearing terminology", async () => {
      await prepareUiLanguage(code);
      const t = (key: string) => translateLocaleFromEnglish(key, code)?.normalize("NFKC") ?? "";
      const orientations = [
        ["Upright (H vertical)", "H"],
        ["Sideways (W vertical)", "W"],
        ["Standing (L vertical)", "L"],
      ] as const;
      for (const [key, axis] of orientations) {
        const value = t(key);
        expect(value.match(/(?<!\p{Script=Latin})[HWL](?!\p{Script=Latin})/gu), value).toEqual([axis]);
        expect(value, value).not.toMatch(/(?:poziom|غربا|horizontal)/iu);
      }
      for (const key of [
        "Packaging bearing rules", "Bearing rules submitted. Recalculating.",
        "Original bearing data was not provided.", "Bearing contact projection",
        "Draft carton · Old → new top load · Rating", "Cumulative carton top load",
        "Cumulative pallet top load", "Set cumulative top-load limit", "Overall peak top load",
        "Upper load / limit kg", "Allowed upper SKUs (comma-separated)",
        "{0} error(s) · {1} warning(s)", "{0} warning(s)",
      ]) {
        const value = t(key);
        expect(value.length, key).toBeGreaterThan(0);
        expect(value, key).not.toMatch(/\b(?:top[- ]?load|old|warning)\b|軸受|ベアリング|베어링|подшипни|łożysk|roulement|rodamiento|rolamento|cuscinetto|Verpackungslager/iu);
        expect(value.match(/\(/g)?.length ?? 0, value).toBe(value.match(/\)/g)?.length ?? 0);
      }
      expect(t("Allowed upper SKUs (comma-separated)")).toContain("SKU");
      expect(t("Upper load / limit kg")).toContain("/");
      expect(t("Enter upper static load limit; 0 prohibits load")).toContain("0");
      expect(t("Entered upper static load limit (0 prohibits load)")).toContain("0");
      if (code === "ja") {
        expect(t("Support must rest on the floor (Z=0).")).toContain("Z=0");
        expect(t("Practical utilization must be between 50% and 95%.").match(/\d+/g)).toEqual(["50", "95"]);
        expect(t("High-Friction Anti-Slip Rubber Mats (μ≈0.60)").match(/\d+(?:\.\d+)?/g)).toEqual(["0.60"]);
        expect(t("Original bearing data was not provided.")).toContain("耐荷重");
      }
    });

    it(code + " localizes carton and trial labels without English title-case fallbacks", async () => {
      await prepareUiLanguage(code);
      const t = (key: string) => translateLocaleFromEnglish(key, code) ?? "";
      for (const key of [
        "Loaded candidate", "Original order", "Custom base", "Loaded envelope", "Extreme (Custom)",
        "Layer limit: {0}", "Design canvas", "Import /crew CSV", "Download 3ds Max Bridge (.ms)",
        "Single-Wall C-Flute (Standard)", "Draft adds {0} carton(s)", "3D plan", "Flute Grade",
        "≥90% clear to end", "≥90% clear to side",
      ]) {
        const value = t(key);
        expect(value, key).not.toBe("");
        expect(value.toLowerCase(), key).not.toBe(key.toLowerCase());
        expect(tokens(value), key).toBe(tokens(key));
      }
      expect(t("Import /crew CSV")).toContain("/crew");
      expect(t("Download 3ds Max Bridge (.ms)")).toContain("3ds Max");
      for (const edge of ["end", "side"]) expect(t("≥90% clear to " + edge)).toContain("≥90%");
      for (const name of ["Loaded", "Reserved"]) expect(t(name + " before")).not.toBe(t(name + " candidate"));
    });

    it(code + " keeps mutually exclusive actions, weights and states distinct", async () => {
      await prepareUiLanguage(code);
      const t = (name: string) => translateLocaleFromEnglish(name, code);
      for (const group of [
        ["Payment pending", "Payment failed", "Reconciled", "Refunded", "Partially refunded", "Disputed", "Expired"],
        ["Trial", "Trials", "Team", "Pro"],
        ["Sign in with password", "Sign out here", "Sign out everywhere"],
        ["Shipper", "Consignee"], ["Quoted", "Not quoted"], ["Tare", "Gross Weight"],
        ["ctns", "pallets", "containers"], ["No top load", "No top load; rating unspecified", "Not applicable"],
      ]) {
        const values = group.map(t);
        expect(values.every(Boolean)).toBe(true);
        expect(new Set(values).size).toBe(group.length);
      }
      expect(t("Start {0}-day trial")).not.toMatch(/day trial|судебн|裁判|محاكم|procès|julgamento|juicio/iu);
      expect(t("8-digit email code")).toContain("8");
      const accountIntro = t("Manage private projects, revisions and organization members with a CargoFit account.");
      expect(accountIntro).toContain("CargoFit");
      expect(accountIntro).not.toMatch(/CargoFit (?:Ein Konto erstellen|Compte|Cuenta|A minha conta|счет|Il tuo account|Zaloguj się|Een account aanmaken)/iu);
      expect(t("Send password setup code")).not.toMatch(/setup[ -]code/iu);
      for (const key of [
        "Your first successful email-code sign-in creates the account.",
        "Test passes have a fixed term. Check payment and refund status after returning.",
      ]) {
        expect(t(key)).toBeTruthy();
        expect(t(key)).not.toBe(key);
      }
      expect(t("Rated top load kg (0 forbids load)")).toMatch(/0/u);
      expect(t("Run local API contract")).toContain("API");
      const inspector = ["Info", "Edit", "Gaps", "Loads", "Access"].map(t);
      expect(new Set(inspector).size).toBe(5);
      expect(inspector.join(" ")).not.toMatch(/Пробелы|Грузы|Spatie|Ladingen|ロード|로드|Caricamento/u);
      if (code === "ja") {
        expect(t("CSV / Excel files must not exceed {0} MB.")).toContain("{0} MB");
        const floorText = [...await allKeys].find(key => key.startsWith("This stage supports up to 60 unlocked floor units"));
        expect(t(floorText!)).toMatch(/60.*15秒/u);
        expect(t(floorText!)).not.toMatch(/電力|電圧|１０００|unlocked|budget/iu);
      }
      expect(t("Open Stripe test checkout")).toContain("Stripe");
      for (const key of ["Carton to side wall", "Carton to container end", "Export all gap sections (CSV)", "Download integration example"]) {
        expect(t(key)).not.toBe(key);
      }
    });
  }

  it("resolves slash-separated legacy diagnostics without shortening corrected translations or changing customer text", async () => {
    const chinese = "支承件必须为装货前安装的单件实心垫木、支架或其他实体";
    const english = "Support requires one physical timber / brace / other piece installed before cargo";
    const message = english + " / " + chinese;
    for (const {code} of SUPPORTED_LANGUAGES) {
      await prepareUiLanguage(code);
      const resolved = translateDiagnostic(message, code);
      expect(foreignScript(code,resolved)).toBe(false);
      if (code === "zh") expect(resolved).toBe(chinese);
      if (code === "en") expect(resolved).toBe(english + ".");
      if (code !== "en") expect(resolved).not.toContain("before cargo");
      expect(translateUi("SKU / Customer name / 客户", code)).toBe("SKU / Customer name / 客户");
    }
    expect(translateUi("导入 CSV / Excel","zh")).toBe("导入 CSV / Excel");
  });
});

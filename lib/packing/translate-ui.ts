import { translateLocaleFromEnglish } from "./ui-lookup";
import { diagnosticPair } from "./ui-diagnostic-pairs.ts";
import { ENGLISH } from "./ui-language";
import {
  getLanguageMeta,
  isUiLanguage,
  SUPPORTED_LANGUAGES,
  type LanguageOption,
  type UiLanguage,
} from "./ui-registry";

export { getLanguageMeta, isUiLanguage, SUPPORTED_LANGUAGES, type LanguageOption, type UiLanguage };

const transportModuleLabels: Readonly<Record<string, string>> = {
  "铁路货运棚车 (P70 / 60ft Boxcar 专业模块)": "Rail boxcar (P70 / 60 ft)",
  "散杂货船舱 (Breakbulk Hold 专业模块)": "Breakbulk cargo hold",
};

// Legacy preset names are also stored in customer backups. Localize only
// these exact built-in display labels without changing the stored values.
const simplifiedTransportNames: Readonly<Record<string, string>> = {
  "铁路货运棚车 (P70 / 60ft Boxcar 专业模块)": "铁路货运棚车（P70 / 60 英尺）",
  "散杂货船舱 (Breakbulk Hold 专业模块)": "散杂货船舱",
  "13.6 米阶梯式高低板挂车 (Step-Deck)": "13.6 米阶梯式高低板挂车",
  "北美 53 尺厢式挂车 (US 53' Dry Van)": "北美 53 英尺厢式挂车",
  "欧洲 13.6 米高容挂车 (EU Mega Trailer)": "欧洲 13.6 米大容积挂车",
  "标准仓储物流笼车 (Roll Cage 800×700)": "标准仓储物流笼车",
};

export function translateUi(value: string, language: UiLanguage, english?: string): string {
  const trimmed = value.trim();
  if (language==="zh" && Object.hasOwn(simplifiedTransportNames,trimmed))
    return value.replace(trimmed, () => simplifiedTransportNames[trimmed]);
  if (english === undefined && trimmed.includes(" / ")) {
    const pair = diagnosticPair(trimmed);
    if (pair) return value.replace(trimmed, () => translateUi(pair[0],language,pair[1]));
    // Some legacy diagnostics in ENGLISH include a longer, corrected English
    // sentence. Keep it intact, and strip its source half only for Chinese.
    // A customer label containing a slash must never be interpreted here.
    if (language === "zh" && Object.hasOwn(ENGLISH, trimmed)) {
      const parts = trimmed.split(" / ");
      const zh = parts.filter(part => /[\u3400-\u9fff]/u.test(part));
      if (zh.length === 1 && parts.some(part => !/[\u3400-\u9fff]/u.test(part) && /[a-z]{3,} [a-z]{3,}/i.test(part))) {
        return value.replace(trimmed, () => zh[0]);
      }
    }
  }
  if (language === "zh") return value;
  const englishResolved = english ?? (Object.hasOwn(ENGLISH, trimmed) ? ENGLISH[trimmed]
    : Object.hasOwn(transportModuleLabels, trimmed) ? transportModuleLabels[trimmed] : undefined);
  if (language === "en") {
    if (english !== undefined) return english;
    if (englishResolved === undefined) return value;
    return value.replace(trimmed, () => englishResolved);
  }
  const canonicalEn = (englishResolved ?? trimmed).trim();
  const localized = translateLocaleFromEnglish(canonicalEn, language);
  if (localized !== undefined) {
    return trimmed && value !== trimmed ? value.replace(trimmed, () => localized) : localized;
  }
  if (english !== undefined) return english;
  if (englishResolved !== undefined) return value.replace(trimmed, () => englishResolved);
  return value;
}

/** Translate the sentence, preserving interpolated numbers, SKUs and user data. */
export function interpolateUi(strings: readonly string[], values: readonly unknown[], language: UiLanguage): string {
  const key = strings.map((part, i) => part + (i < values.length ? `{${i}}` : "")).join("");
  const template = translateUi(key, language);
  return template.replace(/\{(\d+)\}/g, (token, index: string) => Number(index) < values.length ? String(values[Number(index)] ?? "") : token);
}

const diagnosticPatterns = Object.entries(ENGLISH)
  .filter(([key]) => /\{\d+\}/.test(key))
  .sort(([a], [b]) => b.replace(/\{\d+\}/g, "").length - a.replace(/\{\d+\}/g, "").length || a.length - b.length)
  .map(([key, english]) => {
    const indices: number[] = [];
    const escaped = key.split(/(\{\d+\})/).map(part => {
      const match = /^\{(\d+)\}$/.exec(part);
      if (match) { indices.push(Number(match[1])); return "([\\s\\S]*?)"; }
      return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("");
    // Import diagnostics contain user-provided headers, cells and units, not nested UI labels.
    return { pattern: new RegExp(`^${escaped}$`), english, indices, literalValues: key.startsWith("CSV ") };
  });

/** Solver messages stay language-neutral in saved plans; localize on display. */
export function translateDiagnostic(value: string, language: UiLanguage, depth = 0): string {
  if (language === "zh" && value === "Cargo exceeds its loose or palletized allocation / 箱数超过散装或打托分配") return "箱数超过散装或打托分配";
  const exact = translateUi(value, language);
  if (language === "zh" || exact !== value || !/[\u3400-\u9fff]/.test(value) || depth > 3) return exact;
  for (const { pattern, english, indices, literalValues } of diagnosticPatterns) {
    const match = pattern.exec(value);
    if (!match) continue;
    const values = new Map(indices.map((index, i) => [index, literalValues ? match[i + 1] : translateDiagnostic(match[i + 1], language, depth + 1)]));
    const localizedTemplate = translateLocaleFromEnglish(english, language) ?? english;
    return localizedTemplate.replace(/\{(\d+)\}/g, (token, index: string) => values.get(Number(index)) ?? token);
  }
  return value;
}

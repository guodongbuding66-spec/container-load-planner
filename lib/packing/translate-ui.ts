import { localizedReviewReason } from "./review-reason";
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
  if (trimmed.startsWith("工程复核存在 ") || trimmed.startsWith("Engineering review has ")) {
    const reason = localizedReviewReason(trimmed, language, translateUi);
    if (reason) return value.replace(trimmed, () => reason);
  }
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

const looseNotReserved: Record<UiLanguage,string> = {
  zh:"未预留散装箱", "zh-TW":"未預留散裝箱", en:"No cartons reserved for loose loading",
  de:"Keine Kartons für die lose Verladung reserviert", es:"No se reservaron cajas para carga suelta",
  fr:"Aucun carton réservé au chargement sans palette", it:"Nessun collo riservato al carico sfuso",
  nl:"Geen dozen gereserveerd voor losse belading", pt:"Nenhuma caixa reservada para carga avulsa",
  pl:"Nie zarezerwowano kartonów do załadunku luzem", ru:"Нет коробок, зарезервированных для загрузки без поддонов",
  ar:"لم تُحجز صناديق للتحميل دون منصات", ja:"ばら積み用の箱が確保されていません", ko:"낱개 적재용 상자를 배정하지 않았습니다",
};
const reservationError = ": loose cargo was not reserved / 未预留散装";
const boundaryError = ": cargo must remain within one complete pallet";

/** Solver messages stay language-neutral in saved plans; localize on display. */
export function translateDiagnostic(value: string, language: UiLanguage, depth = 0): string {
  // A customer SKU may itself contain slashes or translatable words.
  // Match only these solver-generated suffixes and leave the identifier intact.
  if (value.endsWith(reservationError)) return value.slice(0, -reservationError.length) + " · " + looseNotReserved[language];
  if (value.endsWith(boundaryError)) return value.slice(0, -boundaryError.length) + " · " + translateUi("箱体超出单托可用空间", language, "Carton exceeds a pallet's usable space");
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

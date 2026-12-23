export type UiLanguage =
  | "zh"
  | "zh-TW"
  | "en"
  | "de"
  | "fr"
  | "es"
  | "pt"
  | "ja"
  | "ko"
  | "ar"
  | "ru"
  | "it"
  | "pl"
  | "nl";

export interface LanguageOption {
  code: UiLanguage;
  label: string;
  htmlLang: string;
  dir: "ltr" | "rtl";
  title: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: "zh", label: "简体中文", htmlLang: "zh-CN", dir: "ltr", title: "外贸装柜智算 · CargoFit" },
  { code: "zh-TW", label: "繁體中文", htmlLang: "zh-TW", dir: "ltr", title: "外貿裝櫃智算 · CargoFit" },
  { code: "en", label: "English", htmlLang: "en", dir: "ltr", title: "CargoFit | Container Load Planner" },
  { code: "de", label: "Deutsch", htmlLang: "de", dir: "ltr", title: "CargoFit | Container-Ladeplaner" },
  { code: "fr", label: "Français", htmlLang: "fr", dir: "ltr", title: "CargoFit | Planificateur de Chargement" },
  { code: "es", label: "Español", htmlLang: "es", dir: "ltr", title: "CargoFit | Planificador de Carga" },
  { code: "pt", label: "Português", htmlLang: "pt", dir: "ltr", title: "CargoFit | Planejador de Carga" },
  { code: "ja", label: "日本語", htmlLang: "ja", dir: "ltr", title: "CargoFit | コンテナ積載プランナー" },
  { code: "ko", label: "한국어", htmlLang: "ko", dir: "ltr", title: "CargoFit | 컨테이너 적재 플래너" },
  { code: "ar", label: "العربية", htmlLang: "ar", dir: "rtl", title: "CargoFit | مخطط تحميل الحاويات" },
  { code: "ru", label: "Русский", htmlLang: "ru", dir: "ltr", title: "CargoFit | Планировщик загрузки контейнеров" },
  { code: "it", label: "Italiano", htmlLang: "it", dir: "ltr", title: "CargoFit | Pianificatore Carico Container" },
  { code: "pl", label: "Polski", htmlLang: "pl", dir: "ltr", title: "CargoFit | Planer Załadunku Kontenerów" },
  { code: "nl", label: "Nederlands", htmlLang: "nl", dir: "ltr", title: "CargoFit | Container Laadplanner" },
] as const;

const VALID_LANGS = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

export function isUiLanguage(value: string | null | undefined): value is UiLanguage {
  return typeof value === "string" && VALID_LANGS.has(value);
}

export function getLanguageMeta(language: UiLanguage): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0];
}

import type {UiLanguage} from "./ui-locales.ts";

type Language = Exclude<UiLanguage, "zh" | "en">;
type Labels = Readonly<Record<string,string>>;

// Load only the requested supplement. Existing hand-written domain strings
// always take precedence. Never translate arbitrary text from the DOM.
const loaders = {
  "zh-TW": () => import("./ui-supplement/zh-TW.ts"),
  "de": () => import("./ui-supplement/de.ts"),
  "fr": () => import("./ui-supplement/fr.ts"),
  "es": () => import("./ui-supplement/es.ts"),
  "pt": () => import("./ui-supplement/pt.ts"),
  "ja": () => import("./ui-supplement/ja.ts"),
  "ko": () => import("./ui-supplement/ko.ts"),
  "ar": () => import("./ui-supplement/ar.ts"),
  "ru": () => import("./ui-supplement/ru.ts"),
  "it": () => import("./ui-supplement/it.ts"),
  "pl": () => import("./ui-supplement/pl.ts"),
  "nl": () => import("./ui-supplement/nl.ts"),
} satisfies Record<Language, () => Promise<{default: Labels}>>;
const cache = new Map<UiLanguage,Labels>();
let dictionary: typeof import("./ui-locales.ts") | undefined;
export function preparedLocaleFromEnglish(text:string,language:UiLanguage) {
  return dictionary?.translateLocaleFromEnglish(text,language);
}

const pending = new Map<Language,Promise<void>>();

export function prepareUiLanguage(language: UiLanguage): Promise<void> | undefined {
  if (language==="zh" || language==="en" || cache.has(language)) return;
  const existing = pending.get(language);
  if (existing) return existing;
  // Start the common domain dictionary and the language-specific supplement
  // together. Neither is required for the native Chinese and English UI.
  const ready = Promise.all([loaders[language](),import("./ui-locales.ts")]).then(([module,shared]) => {
    dictionary=shared;
    cache.set(language,module.default);
  }).finally(() => pending.delete(language));
  pending.set(language,ready);
  return ready;
}

export function supplementalLabel(english: string, language: UiLanguage) {
  const labels = cache.get(language);
  return labels && Object.hasOwn(labels, english) ? labels[english] : undefined;
}

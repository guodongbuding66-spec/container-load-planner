import type {UiLanguage} from "./ui-locales.ts";

type Language = Exclude<UiLanguage, "zh" | "en">;
type Labels = Readonly<Record<string,string>>;

// Chunk names let the static build preload only the saved locale.
// Load only the requested supplement. Existing hand-written domain strings
// always take precedence. Never translate arbitrary text from the DOM.
const loaders = {
  "zh-TW": () => import(/* webpackChunkName: "locale-zh-TW" */ "./ui-supplement/zh-TW.ts"),
  "de": () => import(/* webpackChunkName: "locale-de" */ "./ui-supplement/de.ts"),
  "fr": () => import(/* webpackChunkName: "locale-fr" */ "./ui-supplement/fr.ts"),
  "es": () => import(/* webpackChunkName: "locale-es" */ "./ui-supplement/es.ts"),
  "pt": () => import(/* webpackChunkName: "locale-pt" */ "./ui-supplement/pt.ts"),
  "ja": () => import(/* webpackChunkName: "locale-ja" */ "./ui-supplement/ja.ts"),
  "ko": () => import(/* webpackChunkName: "locale-ko" */ "./ui-supplement/ko.ts"),
  "ar": () => import(/* webpackChunkName: "locale-ar" */ "./ui-supplement/ar.ts"),
  "ru": () => import(/* webpackChunkName: "locale-ru" */ "./ui-supplement/ru.ts"),
  "it": () => import(/* webpackChunkName: "locale-it" */ "./ui-supplement/it.ts"),
  "pl": () => import(/* webpackChunkName: "locale-pl" */ "./ui-supplement/pl.ts"),
  "nl": () => import(/* webpackChunkName: "locale-nl" */ "./ui-supplement/nl.ts"),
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
  const ready = Promise.all([loaders[language](),import(/* webpackChunkName: "locale-common" */ "./ui-locales.ts")]).then(([module,shared]) => {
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

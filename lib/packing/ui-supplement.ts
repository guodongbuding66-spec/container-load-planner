import type {UiLanguage} from "./ui-locales.ts";
import {installFeatureCopy, restoreBrowserLabels, sharedEnglishKeys} from "./browser-feature-copy.ts";
import {ENGLISH} from "./ui-language.ts";
import {stepLanguages,type StepLoaders} from "./step-language.ts";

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
let sharedKeys: string[] | undefined;
type BrowserPack = {tables: unknown[]; keys: string[]; values: string[]; indexed: (string | null)[]};
let dictionary: Pick<typeof import("./ui-locales.ts"),"translateLocaleFromEnglish"> | undefined;
export function preparedLocaleFromEnglish(text:string,language:UiLanguage) {
  return dictionary?.translateLocaleFromEnglish(text,language);
}

const pending = new Map<Language,Promise<void>>();

export function prepareUiLanguage(language: UiLanguage): Promise<void> | undefined {
  if (language==="zh" || language==="en") return;
  const existing = pending.get(language);
  if (existing) return existing;
  if (cache.has(language)) return stepLanguages.prepareActive(language);
  // Static Pages builds already merged domain strings with the selected
  // supplement. Keep normal synchronous lookup for other builds and audits.
  const lookup = process.env.NEXT_PUBLIC_PACKED_LOCALES === "1"
    ? {translateLocaleFromEnglish:supplementalLabel}
    : import(/* webpackChunkName: "locale-common" */ "./ui-locales.ts");
  const ready = Promise.all([loaders[language](),lookup]).then(([module,shared]) => {
    if (process.env.NEXT_PUBLIC_PACKED_LOCALES === "1") {
      const {packed:pack,sections} = module as {packed?:BrowserPack; sections?:StepLoaders};
      if (!pack || !sections) throw Error("Missing browser language pack");
      restoreBrowserLabels(module.default, pack.values, pack.keys);
      restoreBrowserLabels(module.default, pack.indexed, sharedKeys ??= sharedEnglishKeys(ENGLISH));
      installFeatureCopy(language, pack.tables);
      stepLanguages.install(language, sections, module.default, pack.tables);
    }
    dictionary=shared;
    cache.set(language,module.default);
    return stepLanguages.prepareActive(language);
  }).finally(() => pending.delete(language));
  pending.set(language,ready);
  return ready;
}

export function supplementalLabel(english: string, language: UiLanguage) {
  const labels = cache.get(language);
  return labels && Object.hasOwn(labels, english) ? labels[english] : undefined;
}

import { SUPPORTED_LANGUAGES, type UiLanguage } from "./ui-registry.ts";

// Only the static browser build splits the display tables. The node, worker,
// import and SSR paths continue to use the original multilingual literals.
const installed = new Map<UiLanguage, readonly unknown[]>();

export function installFeatureCopy(language: UiLanguage, tables: readonly unknown[]) {
  installed.set(language, tables);
}

export function featureCopy<T>(index: number, builtins: Partial<Record<UiLanguage, T>>) {
  for (const {code} of SUPPORTED_LANGUAGES) {
    if (code === "zh" || code === "en") continue;
    Object.defineProperty(builtins, code, {
      enumerable: true,
      get() {
        const value = installed.get(code)?.[index];
        if (value === undefined) throw Error("Unprepared feature language: " + code);
        return value;
      },
    });
  }
  return builtins as Record<UiLanguage,T>;
}

// Reuse only exact English keys already available to the browser. Both the
// compiler and client sort by UTF-16 code unit. No hash or fuzzy matching.
export function sharedEnglishKeys(english: Record<string,string>) {
  return [...new Set(Object.values(english))].sort();
}

export function restoreBrowserLabels(
  labels: Record<string,string>,
  values: readonly (string | null)[],
  keys: readonly string[],
) {
  if (values.length !== keys.length) throw Error("Inconsistent language pack");
  for (let i=0; i<values.length; i++) {
    const value = values[i];
    if (value !== null) labels[keys[i]] = value;
  }
  return labels;
}

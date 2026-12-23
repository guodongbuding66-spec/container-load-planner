import { getLanguageMeta, type UiLanguage } from "../packing/ui-registry";

// Locale is selected in the workbench. Browser defaults can be different
// (for example an English browser in a warehouse using the Arabic UI).
export function cloudFormats(language: UiLanguage) {
  const locale = getLanguageMeta(language).htmlLang;
  const number = (value: number, decimals = 0) =>
    value.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return {
    date: (value: string) => new Date(value).toLocaleString(locale),
    number,
    amount: (cents: number, currency: string) => (cents / 100).toLocaleString(locale, {
      style: "currency", currency: currency.toUpperCase(), currencyDisplay: "code",
    }),
    size: (bytes: number) => bytes < 1024 ? `${number(bytes)} B` : `${number(bytes / 1024, 1)} KiB`,
  };
}

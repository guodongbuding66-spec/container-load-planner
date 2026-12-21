import type { UiLanguage } from "./ui-locales";

type NumericErrorKind = "empty" | "minimum" | "maximum" | "nonnegative" | "integer" | "number";
const words: Record<UiLanguage, Record<NumericErrorKind, string>> = {
  "zh": {"empty": "请输入数值。", "minimum": "最小值为 {n}。", "maximum": "最大值为 {n}。", "nonnegative": "请输入 0 或正数。", "integer": "请输入整数。", "number": "请输入有效数字。"},
  "en": {"empty": "Enter a value.", "minimum": "Minimum: {n}.", "maximum": "Maximum: {n}.", "nonnegative": "Enter zero or a positive number.", "integer": "Enter a whole number.", "number": "Enter a valid number."},
  "zh-TW": {"empty": "請輸入數值。", "minimum": "最小值為 {n}。", "maximum": "最大值為 {n}。", "nonnegative": "請輸入 0 或正數。", "integer": "請輸入整數。", "number": "請輸入有效數字。"},
  "de": {"empty": "Geben Sie einen Wert ein.", "minimum": "Mindestwert: {n}.", "maximum": "Höchstwert: {n}.", "nonnegative": "Geben Sie null oder eine positive Zahl ein.", "integer": "Geben Sie eine ganze Zahl ein.", "number": "Geben Sie eine gültige Zahl ein."},
  "fr": {"empty": "Saisissez une valeur.", "minimum": "Valeur minimale : {n}.", "maximum": "Valeur maximale : {n}.", "nonnegative": "Saisissez zéro ou un nombre positif.", "integer": "Saisissez un nombre entier.", "number": "Saisissez un nombre valide."},
  "es": {"empty": "Introduzca un valor.", "minimum": "Valor mínimo: {n}.", "maximum": "Valor máximo: {n}.", "nonnegative": "Introduzca cero o un número positivo.", "integer": "Introduzca un número entero.", "number": "Introduzca un número válido."},
  "pt": {"empty": "Insira um valor.", "minimum": "Valor mínimo: {n}.", "maximum": "Valor máximo: {n}.", "nonnegative": "Insira zero ou um número positivo.", "integer": "Insira um número inteiro.", "number": "Insira um número válido."},
  "ja": {"empty": "数値を入力してください。", "minimum": "最小値は {n} です。", "maximum": "最大値は {n} です。", "nonnegative": "0 または正の数を入力してください。", "integer": "整数を入力してください。", "number": "有効な数値を入力してください。"},
  "ko": {"empty": "값을 입력하세요.", "minimum": "최솟값: {n}.", "maximum": "최댓값: {n}.", "nonnegative": "0 또는 양수를 입력하세요.", "integer": "정수를 입력하세요.", "number": "유효한 숫자를 입력하세요."},
  "ar": {"empty": "أدخل قيمة.", "minimum": "الحد الأدنى: {n}.", "maximum": "الحد الأقصى: {n}.", "nonnegative": "أدخل صفرًا أو عددًا موجبًا.", "integer": "أدخل عددًا صحيحًا.", "number": "أدخل عددًا صالحًا."},
  "ru": {"empty": "Введите значение.", "minimum": "Минимальное значение: {n}.", "maximum": "Максимальное значение: {n}.", "nonnegative": "Введите ноль или положительное число.", "integer": "Введите целое число.", "number": "Введите допустимое число."},
  "it": {"empty": "Inserisci un valore.", "minimum": "Valore minimo: {n}.", "maximum": "Valore massimo: {n}.", "nonnegative": "Inserisci zero o un numero positivo.", "integer": "Inserisci un numero intero.", "number": "Inserisci un numero valido."},
  "pl": {"empty": "Wpisz wartość.", "minimum": "Wartość minimalna: {n}.", "maximum": "Wartość maksymalna: {n}.", "nonnegative": "Wpisz zero lub liczbę dodatnią.", "integer": "Wpisz liczbę całkowitą.", "number": "Wpisz poprawną liczbę."},
  "nl": {"empty": "Voer een waarde in.", "minimum": "Minimumwaarde: {n}.", "maximum": "Maximumwaarde: {n}.", "nonnegative": "Voer nul of een positief getal in.", "integer": "Voer een geheel getal in.", "number": "Voer een geldig getal in."},
};

/** Localize the error before substituting its number. The input parser does not accept grouped values. */
export function numericErrorMessage(language: UiLanguage, error: NumericErrorKind, limit?: number, numberLocale?: string) {
  const template = words[language][error];
  if (limit === undefined) return template;
  const value = new Intl.NumberFormat(numberLocale ?? "en-US", { useGrouping:false, maximumSignificantDigits:17 }).format(limit);
  return template.replace("{n}", () => value);
}

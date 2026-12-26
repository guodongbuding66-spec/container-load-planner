import { CodeGenerationError, type CodeProblem } from "./code-generator";
import type { UiLanguage } from "./ui-registry";

// Only the lazy editor needs these strings. Workspace import and packing
// workers can keep validating codes without loading any display copy.
const errors: Record<UiLanguage, Record<CodeProblem, string>> = {
  zh: {
    type: "请选择有效的编码类型。", variable: "未定义变量 {0}。",
    content: "编码内容应为 1–2048 个字符。", digits: "输入 {0} 位数字自动补校验位，或输入完整的 {1} 位数字。",
    dimensions: "编码宽度和高度须在 8–1500 mm 之间。", invalid: "编码无效，请检查内容和校验位。",
    height: "请增加条码高度。", dense: "模块宽度为 {0} mm，至少需要 {1} mm。请增大尺寸或缩短内容。",
  },
  "zh-TW": {
    type: "請選擇有效的編碼類型。", variable: "未定義變數 {0}。",
    content: "編碼內容應為 1–2048 個字元。", digits: "輸入 {0} 位數字自動補上檢查碼，或輸入完整的 {1} 位數字。",
    dimensions: "編碼寬度和高度須介於 8–1500 mm。", invalid: "編碼無效，請檢查內容和檢查碼。",
    height: "請增加條碼高度。", dense: "模組寬度為 {0} mm，至少需要 {1} mm。請放大尺寸或縮短內容。",
  },
  en: {
    type: "Choose a valid code type.", variable: "Unknown variable {0}.",
    content: "Enter 1–2048 characters.", digits: "Enter {0} digits to calculate the check digit or all {1} digits.",
    dimensions: "Width and height must each be 8–1500 mm.", invalid: "Invalid code. Check the content and check digit.",
    height: "Increase the barcode height.", dense: "Module width is {0} mm. The minimum is {1} mm. Enlarge the code or shorten the content.",
  },
  de: {
    type: "Wählen Sie einen gültigen Codetyp.", variable: "Unbekannte Variable {0}.",
    content: "Geben Sie 1–2048 Zeichen ein.", digits: "Geben Sie {0} Ziffern zur Berechnung der Prüfziffer oder alle {1} Ziffern ein.",
    dimensions: "Breite und Höhe müssen jeweils zwischen 8 und 1500 mm liegen.", invalid: "Ungültiger Code. Prüfen Sie Inhalt und Prüfziffer.",
    height: "Erhöhen Sie die Höhe des Barcodes.", dense: "Modulbreite {0} mm, mindestens {1} mm erforderlich. Vergrößern Sie den Code oder kürzen Sie den Inhalt.",
  },
  fr: {
    type: "Choisissez un type de code valide.", variable: "Variable inconnue {0}.",
    content: "Saisissez entre 1 et 2048 caractères.", digits: "Saisissez {0} chiffres pour calculer le chiffre de contrôle ou les {1} chiffres du code complet.",
    dimensions: "La largeur et la hauteur doivent être comprises entre 8 et 1500 mm.", invalid: "Code non valide. Vérifiez le contenu et le chiffre de contrôle.",
    height: "Augmentez la hauteur du code-barres.", dense: "Largeur de module de {0} mm pour un minimum de {1} mm. Agrandissez le code ou raccourcissez le contenu.",
  },
  es: {
    type: "Selecciona un tipo de código válido.", variable: "Variable desconocida {0}.",
    content: "Introduce entre 1 y 2048 caracteres.", digits: "Introduce {0} dígitos para calcular el dígito de control o los {1} dígitos del código completo.",
    dimensions: "El ancho y el alto deben estar entre 8 y 1500 mm.", invalid: "Código no válido. Comprueba el contenido y el dígito de control.",
    height: "Aumenta la altura del código de barras.", dense: "Ancho de módulo de {0} mm, mínimo de {1} mm. Amplía el código o acorta el contenido.",
  },
  pt: {
    type: "Selecione um tipo de código válido.", variable: "Variável desconhecida {0}.",
    content: "Digite de 1 a 2048 caracteres.", digits: "Digite {0} dígitos para calcular o dígito verificador ou todos os {1} dígitos.",
    dimensions: "A largura e a altura devem estar entre 8 e 1500 mm.", invalid: "Código inválido. Confira o conteúdo e o dígito verificador.",
    height: "Aumente a altura do código de barras.", dense: "Largura do módulo de {0} mm, mínimo de {1} mm. Aumente o código ou reduza o conteúdo.",
  },
  ja: {
    type: "有効なコードの種類を選択してください。", variable: "変数 {0} が定義されていません。",
    content: "1～2048 文字で入力してください。", digits: "チェックデジットを自動計算する場合は {0} 桁、すべて入力する場合は {1} 桁の数字を入力してください。",
    dimensions: "幅と高さをそれぞれ 8～1500 mm に設定してください。", invalid: "コードが無効です。内容とチェックデジットを確認してください。",
    height: "バーコードの高さを大きくしてください。", dense: "モジュール幅は {0} mm です。必要な最小幅は {1} mm です。コードを大きくするか、内容を短くしてください。",
  },
  ko: {
    type: "유효한 코드 유형을 선택하세요.", variable: "정의되지 않은 변수 {0}입니다.",
    content: "1~2048자를 입력하세요.", digits: "검증 숫자를 자동으로 계산하려면 {0}자리, 전체 코드를 입력하려면 {1}자리를 입력하세요.",
    dimensions: "너비와 높이를 각각 8~1500 mm로 설정하세요.", invalid: "코드가 유효하지 않습니다. 내용과 검증 숫자를 확인하세요.",
    height: "바코드 높이를 늘리세요.", dense: "모듈 너비는 {0} mm이며 최소 {1} mm가 필요합니다. 코드 크기를 늘리거나 내용을 줄이세요.",
  },
  ar: {
    type: "اختر نوع رمز صالحًا.", variable: "المتغيّر {0} غير معرّف.",
    content: "أدخل من 1 إلى 2048 محرفًا.", digits: "أدخل {0} أرقام لحساب رقم التحقق أو أدخل الرمز الكامل المكوّن من {1} رقمًا.",
    dimensions: "يجب أن يكون كل من العرض والارتفاع بين 8 و1500 mm.", invalid: "الرمز غير صالح. راجع المحتوى ورقم التحقق.",
    height: "زد ارتفاع الرمز الشريطي.", dense: "عرض الوحدة {0} mm والحد الأدنى {1} mm. كبّر الرمز أو اختصر المحتوى.",
  },
  ru: {
    type: "Выберите допустимый тип кода.", variable: "Неизвестная переменная {0}.",
    content: "Введите от 1 до 2048 символов.", digits: "Для расчёта контрольной цифры введите {0} цифр или укажите полный код из {1} цифр.",
    dimensions: "Ширина и высота должны быть в пределах от 8 до 1500 мм.", invalid: "Недопустимый код. Проверьте данные и контрольную цифру.",
    height: "Увеличьте высоту штрихкода.", dense: "Ширина модуля {0} мм при минимуме {1} мм. Увеличьте размер кода или сократите данные.",
  },
  it: {
    type: "Seleziona un tipo di codice valido.", variable: "Variabile sconosciuta {0}.",
    content: "Inserisci da 1 a 2048 caratteri.", digits: "Inserisci {0} cifre per calcolare la cifra di controllo oppure tutte le {1} cifre.",
    dimensions: "Larghezza e altezza devono essere comprese fra 8 e 1500 mm.", invalid: "Codice non valido. Verifica il contenuto e la cifra di controllo.",
    height: "Aumenta l’altezza del codice a barre.", dense: "Larghezza del modulo di {0} mm, minimo richiesto di {1} mm. Ingrandisci il codice o riduci il contenuto.",
  },
  pl: {
    type: "Wybierz prawidłowy typ kodu.", variable: "Nieznana zmienna {0}.",
    content: "Wpisz od 1 do 2048 znaków.", digits: "Wpisz {0} cyfr, aby obliczyć cyfrę kontrolną, albo podaj pełny kod o długości {1} cyfr.",
    dimensions: "Szerokość i wysokość muszą wynosić od 8 do 1500 mm.", invalid: "Nieprawidłowy kod. Sprawdź treść i cyfrę kontrolną.",
    height: "Zwiększ wysokość kodu kreskowego.", dense: "Szerokość modułu wynosi {0} mm, wymagane minimum to {1} mm. Powiększ kod lub skróć treść.",
  },
  nl: {
    type: "Kies een geldig codetype.", variable: "Onbekende variabele {0}.",
    content: "Voer 1 tot 2048 tekens in.", digits: "Voer {0} cijfers in om het controlecijfer te berekenen of voer alle {1} cijfers in.",
    dimensions: "Breedte en hoogte moeten tussen 8 en 1500 mm liggen.", invalid: "Ongeldige code. Controleer de inhoud en het controlecijfer.",
    height: "Vergroot de hoogte van de streepjescode.", dense: "De modulebreedte is {0} mm, het minimum is {1} mm. Vergroot de code of verkort de inhoud.",
  },
};

export function markCodeMessage(error: unknown, language: UiLanguage) {
  const copy = errors[language];
  if (!(error instanceof CodeGenerationError)) return copy.invalid;
  return copy[error.problem].replace(/\{(\d+)\}/g, (_, index: string) => error.detail[Number(index)] ?? "");
}

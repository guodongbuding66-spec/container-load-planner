import type {UiLanguage} from "./ui-locales";

/** One order line must survive both workspace backup and reload unchanged. */
export const MAX_WORKSPACE_LINE_CARTONS=1_000_000;
export const fitsWorkspaceLine=(n:number)=>Number.isSafeInteger(n)&&n>=1&&n<=MAX_WORKSPACE_LINE_CARTONS;
const warning:Record<UiLanguage,string>={
  "zh": "每行最多可导入 {n} 箱。请调整数量后再导入；已填写的参数未更改。",
  "zh-TW": "每列最多可匯入 {n} 箱。請調整數量後再匯入；已填寫的參數未變更。",
  "en": "A workspace line can contain at most {n} cartons. Adjust the quantity to import. Your inputs have not changed.",
  "de": "Pro Position sind höchstens {n} Kartons möglich. Passen Sie die Menge vor dem Import an. Ihre Eingaben bleiben erhalten.",
  "fr": "Une ligne peut contenir au maximum {n} cartons. Ajustez la quantité avant l’importation. Vos saisies sont conservées.",
  "es": "Cada línea admite hasta {n} cajas. Ajuste la cantidad antes de importar. Se conservan sus datos.",
  "pt": "Cada linha comporta no máximo {n} caixas. Ajuste a quantidade antes de importar. Seus dados foram mantidos.",
  "ja": "1行に取り込める箱数は最大{n}箱です。数量を調整してから取り込んでください。入力内容は保持されています。",
  "ko": "한 행에 가져올 수 있는 상자는 최대 {n}개입니다. 수량을 조정한 후 다시 가져오세요. 입력값은 그대로 유지됩니다.",
  "ar": "الحد الأقصى لكل سطر هو {n} صندوق. عدّل الكمية قبل الاستيراد. لم تتغير بياناتك.",
  "ru": "В одной строке можно указать не более {n} коробок. Измените количество перед импортом. Введённые данные сохранены.",
  "it": "Ogni riga può contenere al massimo {n} cartoni. Modifica la quantità prima di importare. I dati inseriti non sono stati modificati.",
  "pl": "Jeden wiersz może zawierać maksymalnie {n} kartonów. Przed importem zmień ilość. Wprowadzone dane pozostają bez zmian.",
  "nl": "Per regel zijn maximaal {n} dozen toegestaan. Pas het aantal aan vóór het importeren. Je invoer is niet gewijzigd."
};
export function workspaceLineLimitWarning(lang:UiLanguage){
  return warning[lang].replace("{n}",new Intl.NumberFormat(lang).format(MAX_WORKSPACE_LINE_CARTONS));
}

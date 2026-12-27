import type {UiLanguage} from "./ui-locales";
import {workspaceLineLimitWarning} from "./order-quantity-limit";
import type {ToolTransferParseResult} from "./tool-transfer";

export type TransferFailure = Extract<ToolTransferParseResult,{ok:false}>["reason"] | "storage";
const messages:Record<UiLanguage,readonly [string,string]>={
  zh:["这次导入已失效或数据不完整。原草稿已保留，请从计算器重新导入。","无法在此浏览器中保存导入参数。请允许网站使用会话存储后重试。"],
  "zh-TW":["這次匯入已失效或資料不完整。原草稿已保留，請從計算機重新匯入。","此瀏覽器無法儲存匯入參數。請允許網站使用工作階段儲存空間後再試。"],
  en:["This import is no longer valid or is incomplete. Your draft is unchanged. Import again from the calculator.","The browser could not save the import. Allow session storage for this site and try again."],
  de:["Der Import ist nicht mehr gültig oder unvollständig. Ihr Entwurf blieb erhalten. Starten Sie den Import erneut im Rechner.","Der Browser konnte die Daten nicht speichern. Erlauben Sie dieser Website den Sitzungsspeicher und versuchen Sie es erneut."],
  es:["La importación ya no es válida o está incompleta. El borrador se conserva. Vuelve a importar desde la calculadora.","El navegador no pudo guardar los datos. Permite el almacenamiento de sesión para este sitio y vuelve a intentarlo."],
  fr:["Cet import est périmé ou incomplet. Votre brouillon est conservé. Relancez l’import depuis le calculateur.","Le navigateur n’a pas pu enregistrer les données. Autorisez le stockage de session pour ce site et réessayez."],
  pt:["A importação expirou ou está incompleta. O rascunho foi mantido. Importe novamente pela calculadora.","O navegador não conseguiu salvar os dados. Permita o armazenamento de sessão para este site e tente novamente."],
  ja:["このインポートは無効か、データが不足しています。下書きは保持されています。計算ツールから再度インポートしてください。","ブラウザーにデータを保存できません。このサイトでセッションストレージの使用を許可して、もう一度お試しください。"],
  ko:["가져올 데이터가 만료되었거나 불완전합니다. 초안은 그대로 유지됩니다. 계산기에서 다시 가져오세요.","브라우저에 데이터를 저장할 수 없습니다. 이 사이트의 세션 저장소 사용을 허용한 후 다시 시도하세요."],
  ar:["انتهت صلاحية الاستيراد أو أن البيانات غير مكتملة. بقيت المسودة كما هي. أعد الاستيراد من الحاسبة.","تعذّر على المتصفح حفظ البيانات. اسمح لهذا الموقع باستخدام مساحة تخزين الجلسة ثم أعد المحاولة."],
  ru:["Данные для импорта устарели или неполны. Черновик сохранён. Повторите импорт из калькулятора.","Браузер не смог сохранить данные. Разрешите этому сайту использовать хранилище сеанса и повторите попытку."],
  it:["L’importazione non è più valida o è incompleta. La bozza è invariata. Ripeti l’importazione dal calcolatore.","Il browser non ha potuto salvare i dati. Consenti a questo sito di usare la memoria di sessione e riprova."],
  nl:["De import is verlopen of onvolledig. Uw concept is behouden. Importeer opnieuw vanuit de rekenmodule.","De browser kon de gegevens niet opslaan. Sta sessieopslag voor deze site toe en probeer het opnieuw."],
  pl:["Dane do importu są nieaktualne lub niepełne. Szkic pozostał bez zmian. Powtórz import z kalkulatora.","Przeglądarka nie zapisała danych. Zezwól tej witrynie na korzystanie z pamięci sesji i spróbuj ponownie."],
};
export function transferWarning(reason:TransferFailure,lang:UiLanguage){
  return reason==="quantity_limit"?workspaceLineLimitWarning(lang):messages[lang][reason==="storage"?1:0];
}

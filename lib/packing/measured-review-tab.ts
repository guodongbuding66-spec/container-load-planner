import type {UiLanguage} from "./ui-registry";

const labels = {
  zh:["检查签发条件","新标签页复核草稿","无法打开独立工作区。请下载草稿。","独立草稿 · 仅此标签页，关闭前请备份","草稿链接已失效。请从原方案重新打开。"],
  "zh-TW":["檢查簽發條件","在新分頁複核草稿","無法開啟獨立工作區。請下載草稿。","獨立草稿 · 僅限此分頁，關閉前請備份","草稿連結已失效。請從原方案重新開啟。"],
  en:["Check release conditions","Review draft in a new tab","Could not open a separate workspace. Download the draft instead.","Separate draft · This tab only. Back up before closing.","Draft link expired. Reopen it from the original plan."],
  de:["Freigabebedingungen prüfen","Entwurf in neuem Tab prüfen","Separater Arbeitsbereich nicht verfügbar. Bitte den Entwurf herunterladen.","Entwurf nur in diesem Tab. Vor dem Schließen sichern.","Link abgelaufen. Bitte erneut im ursprünglichen Plan öffnen."],
  fr:["Vérifier les conditions de validation","Contrôler le brouillon dans un nouvel onglet","Impossible d’ouvrir un espace distinct. Téléchargez le brouillon.","Brouillon limité à cet onglet. Sauvegardez-le avant de fermer.","Lien expiré. Rouvrez le brouillon depuis le plan initial."],
  es:["Comprobar los requisitos de emisión","Revisar el borrador en otra pestaña","No se pudo abrir otro espacio de trabajo. Descargue el borrador.","Borrador solo en esta pestaña. Guárdelo antes de cerrar.","Enlace caducado. Vuelva a abrir el borrador desde el plan original."],
  pt:["Verificar condições de emissão","Revisar rascunho em nova aba","Não foi possível abrir outro espaço. Baixe o rascunho.","Rascunho apenas nesta aba. Salve antes de fechar.","Link expirado. Reabra o rascunho pelo plano original."],
  ja:["発行条件を確認","新しいタブで下書きを確認","別のワークスペースを開けません。下書きをダウンロードしてください。","このタブ専用の下書きです。閉じる前に保存してください。","リンクの有効期限が切れました。元の計画から開き直してください。"],
  ko:["발행 조건 확인","새 탭에서 초안 검토","별도 작업 공간을 열 수 없습니다. 초안을 다운로드하세요.","이 탭 전용 초안입니다. 닫기 전에 저장하세요.","링크가 만료되었습니다. 원래 계획에서 다시 여세요."],
  ar:["التحقق من شروط الإصدار","مراجعة المسودة في علامة تبويب جديدة","تعذر فتح مساحة عمل مستقلة. نزّل المسودة.","مسودة لهذه الصفحة فقط. احفظها قبل الإغلاق.","انتهت صلاحية الرابط. أعد فتح المسودة من الخطة الأصلية."],
  ru:["Проверить условия выпуска","Проверить черновик в новой вкладке","Не удалось открыть отдельную рабочую область. Скачайте черновик.","Черновик только в этой вкладке. Сохраните до закрытия.","Ссылка устарела. Откройте черновик из исходного плана."],
  it:["Verifica i requisiti di emissione","Verifica la bozza in una nuova scheda","Impossibile aprire un’area separata. Scarica la bozza.","Bozza solo in questa scheda. Salvala prima di chiudere.","Collegamento scaduto. Riapri la bozza dal piano originale."],
  pl:["Sprawdź warunki wydania","Sprawdź szkic w nowej karcie","Nie można otworzyć oddzielnego obszaru. Pobierz szkic.","Szkic tylko na tej karcie. Zapisz go przed zamknięciem.","Łącze wygasło. Otwórz szkic ponownie z pierwotnego planu."],
  nl:["Uitgiftevoorwaarden controleren","Concept in nieuw tabblad controleren","Kan geen aparte werkruimte openen. Download het concept.","Concept alleen op dit tabblad. Sla het op vóór het sluiten.","Link verlopen. Open het concept opnieuw vanuit het oorspronkelijke plan."],
} satisfies Record<UiLanguage,[string,string,string,string,string]>;

export function reviewTabText(language:UiLanguage) {
  const [check,open,unavailable,banner,expired] = labels[language];
  return {check,open,unavailable,banner,expired};
}
export const MEASURED_REVIEW_HASH = "#measured-review";
const KEY = "cargo-fit-measured-review-once-v1";

/** Transfer the draft only into the new same-origin tab. No order data in the URL
 * or shared storage, no opener in the destination, no network transport. */
export function openMeasuredReview(contents:string) {
  const child=window.open("about:blank","_blank");
  if(!child)throw Error("popup");
  try {
    child.opener=null;
    if(child.opener!==null)throw Error("opener");
    const destination=new URL(window.location.pathname,window.location.origin);
    destination.hash=MEASURED_REVIEW_HASH;
    child.sessionStorage.setItem(KEY,contents);
    child.location.replace(destination.href);
  } catch (error) {
    try {child.sessionStorage.removeItem(KEY);} catch { /* tab closing */ }
    child.close();
    throw error;
  }
}

export function consumeMeasuredReview(store:Storage) {
  const data=store.getItem(KEY);
  store.removeItem(KEY);
  return data;
}

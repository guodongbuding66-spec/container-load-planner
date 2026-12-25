import { getLanguageMeta, translateDiagnostic, type UiLanguage } from "./translate-ui";
import type { PackingResult, PackingStrategy } from "./types";

type NoticeCode = "working" | "sequential" | "ready" | "valid" | "invalid" | "empty" | "retry" | "failed" | "retained" | "stopped" | "unavailable";
export type CalculationNotice = {code:NoticeCode; detail?:string; sequential?:boolean; cause?:CalculationNotice; limit?:{count:number;unit:"set"|"carton"}}
  | {code:"timeout"; seconds:number} | {code:"selected"; strategy:PackingStrategy; cartons:number; sets?:number};
const CODES=["working","sequential","ready","valid","invalid","empty","retry","failed","retained","stopped","unavailable"] as const;
type Notices = Record<NoticeCode,string>;
const row=(working:string,sequential:string,ready:string,valid:string,invalid:string,empty:string,retry:string,failed:string,retained:string,stopped:string,unavailable:string):Notices =>
  Object.fromEntries(CODES.map((key,i)=>[key,[working,sequential,ready,valid,invalid,empty,retry,failed,retained,stopped,unavailable][i]])) as Notices;
const TEXT:Record<UiLanguage,Notices>={
  zh:row("正在计算摆放并校验边界、重叠与载重…","此设备先计算现场方案，再计算高密度参考。","已有试算方案可查看，后台仍在计算。","两种方案均已计算完成，所选方案通过几何校验。","方案几何校验未通过，已阻止打印与导出。","两种计算均已完成，但未装入货物。请查看未装原因。","计算线程异常，正在重试一次…","计算线程失败，无法完成本次计算。","后续计算已结束，已保留可查看的方案。","计算已停止，未完成的试算不会被采用。","无法启动计算线程，请刷新或更新浏览器。"),
  "zh-TW":row("正在計算擺放並檢查邊界、重疊與載重…","此裝置先計算現場方案，再計算高密度參考。","已有試算方案可查看，背景仍在計算。","兩種方案均已計算完成，所選方案通過幾何驗證。","方案未通過幾何驗證，已禁止列印與匯出。","兩種計算均已完成，但未裝入貨物。請查看未裝原因。","計算執行緒異常，正在重試一次…","計算執行緒失敗，無法完成這次計算。","後續計算已結束，已保留可查看的方案。","計算已停止，未完成的試算不會被採用。","無法啟動計算執行緒，請重新整理或更新瀏覽器。"),
  en:row("Calculating placements and checking bounds, overlaps and payload…","This device calculates the practical plan before the high-density reference.","A candidate is available to inspect; the calculation continues in the background.","Both solvers finished. The selected plan passed geometry validation.","Geometry validation failed. Printing and export are blocked.","Both solvers finished without loading cargo. Check why the cargo did not fit.","Calculation worker failed. Retrying once…","The calculation worker failed.","Further calculation stopped; the available candidate was retained for review.","Calculation stopped. Unfinished trials will not be used.","Cannot start calculation workers. Reload or update the browser."),
  de:row("Positionen werden berechnet; Grenzen, Überschneidungen und Nutzlast werden geprüft…","Dieses Gerät berechnet zuerst den Praxisplan, dann die Referenz mit hoher Dichte.","Ein Entwurf ist zur Prüfung verfügbar. Die Berechnung läuft im Hintergrund weiter.","Beide Berechnungen sind abgeschlossen. Der gewählte Plan hat die Geometrieprüfung bestanden.","Die Geometrieprüfung ist fehlgeschlagen. Drucken und Export sind gesperrt.","Beide Berechnungen sind abgeschlossen, ohne Fracht zu laden. Prüfen Sie die Gründe.","Berechnungsprozess fehlgeschlagen. Ein erneuter Versuch läuft…","Der Berechnungsprozess konnte nicht abgeschlossen werden.","Die weitere Berechnung wurde beendet. Der vorhandene Entwurf bleibt zur Prüfung erhalten.","Berechnung angehalten. Unvollständige Entwürfe werden nicht übernommen.","Der Berechnungsprozess konnte nicht gestartet werden. Laden Sie die Seite neu oder aktualisieren Sie den Browser."),
  fr:row("Calcul des positions et contrôle des limites, des chevauchements et de la charge utile…","Cet appareil calcule d’abord le plan pratique, puis la référence haute densité.","Une solution est disponible pour contrôle. Le calcul se poursuit en arrière-plan.","Les deux calculs sont terminés. Le plan sélectionné a passé le contrôle géométrique.","Le contrôle géométrique a échoué. L’impression et l’export sont bloqués.","Les deux calculs sont terminés sans charger de fret. Consultez les motifs.","Le processus de calcul a échoué. Nouvelle tentative en cours…","Le processus n’a pas pu terminer le calcul.","La suite du calcul a été arrêtée. La solution disponible reste consultable.","Calcul arrêté. Les essais inachevés ne seront pas utilisés.","Impossible de démarrer le calcul. Rechargez la page ou mettez à jour le navigateur."),
  es:row("Calculando posiciones y verificando límites, solapamientos y carga útil…","Este dispositivo calcula primero el plan práctico y después la referencia de alta densidad.","Hay una propuesta disponible para revisar. El cálculo sigue en segundo plano.","Ambos cálculos terminaron. El plan seleccionado superó la comprobación geométrica.","La comprobación geométrica falló. La impresión y la exportación están bloqueadas.","Ambos cálculos terminaron sin cargar mercancía. Consulta los motivos.","Falló el proceso de cálculo. Se reintenta una vez…","El proceso no pudo terminar el cálculo.","Se detuvo el cálculo restante; la propuesta disponible se conservó para revisión.","Cálculo detenido. No se usarán los ensayos incompletos.","No se puede iniciar el cálculo. Recarga la página o actualiza el navegador."),
  pt:row("Calculando posições e verificando limites, sobreposições e carga útil…","Este dispositivo calcula primeiro o plano prático e depois a referência de alta densidade.","Há uma proposta disponível para revisão. O cálculo continua em segundo plano.","Os dois cálculos terminaram. O plano selecionado passou na verificação geométrica.","A verificação geométrica falhou. A impressão e a exportação foram bloqueadas.","Os dois cálculos terminaram sem carregar mercadorias. Consulte os motivos.","Falha no processo de cálculo. Mais uma tentativa em andamento…","O processo não conseguiu concluir o cálculo.","O restante do cálculo foi interrompido. A proposta disponível foi mantida para revisão.","Cálculo interrompido. As tentativas incompletas não serão usadas.","Não foi possível iniciar o cálculo. Recarregue a página ou atualize o navegador."),
  ja:row("配置を計算し、境界・重なり・積載重量を確認中…","この端末では実用案を先に計算し、その後に高密度参考案を計算します。","候補案を確認できます。計算はバックグラウンドで継続中です。","両方式の計算が完了し、選択した案は形状検証に合格しました。","形状検証に不合格のため、印刷と書き出しはできません。","両方式の計算が完了しましたが、貨物を積載できませんでした。理由を確認してください。","計算処理に失敗しました。1回だけ再試行しています…","計算処理が失敗し、完了できませんでした。","追加計算を終了しました。確認できる案は保持しています。","計算を停止しました。未完了の試算は使用しません。","計算処理を起動できません。ページの再読み込みかブラウザーの更新をお試しください。"),
  ko:row("배치를 계산하고 경계, 겹침 및 적재 중량을 확인 중입니다…","이 기기는 실무용 계획을 먼저 계산한 후 고밀도 참고안을 계산합니다.","검토 가능한 후보가 있습니다. 계산은 백그라운드에서 계속됩니다.","두 계산이 완료되었습니다. 선택한 계획이 형상 검증을 통과했습니다.","형상 검증에 실패하여 인쇄와 내보내기가 차단되었습니다.","두 계산이 끝났지만 화물을 싣지 못했습니다. 미적재 사유를 확인하세요.","계산 작업이 실패했습니다. 한 번 다시 시도합니다…","계산 작업을 완료할 수 없었습니다.","추가 계산이 중지되었으며 확인 가능한 후보는 유지되었습니다.","계산을 중지했습니다. 미완료 후보는 사용하지 않습니다.","계산 작업을 시작할 수 없습니다. 새로고침하거나 브라우저를 업데이트하세요."),
  ar:row("جارٍ حساب المواضع والتحقق من الحدود والتداخل والحمولة…","يحسب هذا الجهاز الخطة العملية أولًا ثم مرجع الكثافة العالية.","يتوفر مخطط مرشح للمراجعة، ويستمر الحساب في الخلفية.","اكتملت العمليتان. اجتازت الخطة المختارة التحقق الهندسي للأبعاد والمواضع.","لم تجتز الخطة التحقق من الأبعاد والمواضع. الطباعة والتصدير محظوران.","اكتمل الحساب دون تحميل البضائع. راجع أسباب عدم التحميل.","تعطلت عملية الحساب. تُعاد المحاولة مرة واحدة…","تعذّر إكمال عملية الحساب.","توقف الحساب الإضافي واحتُفظ بالمخطط المتاح للمراجعة.","توقف الحساب. لن تُستخدم المحاولات غير المكتملة.","تعذّر بدء الحساب. أعد تحميل الصفحة أو حدّث المتصفح."),
  ru:row("Расчёт размещения и проверка границ, пересечений и грузоподъёмности…","Сначала устройство рассчитывает практический план, затем вариант повышенной плотности.","Вариант доступен для проверки. Расчёт продолжается в фоновом режиме.","Оба расчёта завершены. Выбранный план прошёл проверку геометрии.","Проверка геометрии не пройдена. Печать и экспорт заблокированы.","Оба расчёта завершены без загрузки груза. Проверьте причины.","Ошибка процесса расчёта. Выполняется повторная попытка…","Не удалось завершить расчёт.","Дальнейший расчёт остановлен. Доступный вариант сохранён для проверки.","Расчёт остановлен. Незавершённые варианты не используются.","Не удалось запустить расчёт. Перезагрузите страницу или обновите браузер."),
  it:row("Calcolo delle posizioni e verifica di limiti, sovrapposizioni e portata…","Il dispositivo calcola prima il piano pratico, poi il riferimento ad alta densità.","È disponibile una proposta da verificare. Il calcolo continua in background.","Entrambi i calcoli sono terminati. Il piano selezionato ha superato la verifica geometrica.","La verifica geometrica non è riuscita. Stampa ed esportazione sono bloccate.","Entrambi i calcoli sono terminati senza caricare merce. Controlla i motivi.","Il processo di calcolo non è riuscito. Nuovo tentativo in corso…","Non è stato possibile completare il calcolo.","Le elaborazioni successive sono state interrotte. La proposta disponibile resta consultabile.","Calcolo interrotto. Le prove incomplete non verranno usate.","Impossibile avviare il calcolo. Ricarica la pagina o aggiorna il browser."),
  pl:row("Obliczanie rozmieszczenia i sprawdzanie granic, kolizji oraz ładowności…","Urządzenie najpierw oblicza plan praktyczny, a następnie wariant o dużej gęstości.","Wariant jest dostępny do sprawdzenia. Obliczenia trwają w tle.","Oba obliczenia zakończono. Wybrany plan przeszedł weryfikację geometrii.","Weryfikacja geometrii nie powiodła się. Drukowanie i eksport są zablokowane.","Oba obliczenia zakończono bez załadunku towaru. Sprawdź przyczyny.","Błąd procesu obliczeń. Trwa ponowna próba…","Nie udało się ukończyć obliczeń.","Dalsze obliczenia zatrzymano. Dostępny wariant zachowano do sprawdzenia.","Obliczenia zatrzymano. Nieukończone warianty nie zostaną użyte.","Nie można uruchomić obliczeń. Odśwież stronę lub zaktualizuj przeglądarkę."),
  nl:row("Plaatsingen berekenen en grenzen, overlappingen en laadvermogen controleren…","Dit apparaat berekent eerst het praktische plan en daarna de referentie met hoge dichtheid.","Er is een optie die u kunt controleren. De berekening loopt op de achtergrond door.","Beide berekeningen zijn voltooid. Het gekozen plan heeft de geometrische controle doorstaan.","De geometrische controle is mislukt. Afdrukken en exporteren zijn geblokkeerd.","Beide berekeningen zijn voltooid zonder lading te plaatsen. Bekijk de redenen.","Het berekeningsproces is mislukt. Er volgt één nieuwe poging…","De berekening kon niet worden voltooid.","De verdere berekening is gestopt. De beschikbare optie blijft ter controle bewaard.","Berekening gestopt. Onvoltooide scenario’s worden niet gebruikt.","Het berekeningsproces kan niet starten. Herlaad de pagina of werk de browser bij."),
};

const GRAMMAR:Record<UiLanguage,readonly [string,string,string,string,string,string,string,string]> = {
  zh:["箱","箱","套","套","计划上限","秒","现场方案","高密度参考"], "zh-TW":["箱","箱","套","套","計畫上限","秒","現場方案","高密度參考"],
  en:["carton","cartons","set","sets","Planned limit","s","Practical plan","High-density reference"],
  de:["Karton","Kartons","Set","Sets","Geplantes Limit","s","Praxisplan","Hochdichte Referenz"],
  fr:["carton","cartons","lot","lots","Limite prévue","s","Plan pratique","Référence haute densité"],
  es:["caja","cajas","conjunto","conjuntos","Límite previsto","s","Plan práctico","Referencia de alta densidad"],
  pt:["caixa","caixas","conjunto","conjuntos","Limite planejado","s","Plano prático","Referência de alta densidade"],
  ja:["箱","箱","セット","セット","計画上限","秒","実用案","高密度参考案"], ko:["상자","상자","세트","세트","계획 한도","초","실무용 계획","고밀도 참고안"],
  ar:["صندوق","صناديق","طقم","أطقم","الحد المخطط","ث","الخطة العملية","مرجع الكثافة العالية"],
  ru:["коробка","коробок","комплект","комплектов","Плановый предел","с","Практический план","Вариант повышенной плотности"],
  it:["cartone","cartoni","set","set","Limite previsto","s","Piano pratico","Riferimento ad alta densità"],
  pl:["karton","kartonów","zestaw","zestawów","Planowany limit","s","Plan praktyczny","Wariant o dużej gęstości"],
  nl:["doos","dozen","set","sets","Geplande limiet","s","Praktisch plan","Referentie met hoge dichtheid"],
};
const TIMEOUT:Record<UiLanguage,string>={
  zh:"已达到设备计算时限（{0}）。", "zh-TW":"已達裝置計算時限（{0}）。", en:"The device time limit was reached ({0}).",
  de:"Das Zeitlimit des Geräts wurde erreicht ({0}).", fr:"La limite de temps de l’appareil est atteinte ({0}).",
  es:"Se alcanzó el límite de tiempo del dispositivo ({0}).", pt:"O limite de tempo do dispositivo foi atingido ({0}).",
  ja:"端末の計算制限時間に達しました（{0}）。", ko:"기기의 계산 제한 시간에 도달했습니다({0}).",
  ar:"تم بلوغ الحد الزمني للجهاز ({0}).", ru:"Достигнут предел времени вычисления ({0}).",
  it:"È stato raggiunto il limite di tempo del dispositivo ({0}).", pl:"Osiągnięto limit czasu obliczeń urządzenia ({0}).",
  nl:"De tijdslimiet van het apparaat is bereikt ({0}).",
};
const isolated=(s:string,lang:UiLanguage)=>lang==="ar"?"\u2068"+s+"\u2069":s;
const formatInt=(n:number,lang:UiLanguage)=>new Intl.NumberFormat(getLanguageMeta(lang).htmlLang,{maximumFractionDigits:0,...(lang==="ar"?{numberingSystem:"arab"}:{})}).format(n);
export function calculationDuration(seconds:number,language:UiLanguage){
 return isolated(new Intl.NumberFormat(getLanguageMeta(language).htmlLang,{
   style:"unit",unit:"second",unitDisplay:"long",...(language==="ar"?{numberingSystem:"arab"}:{})
 }).format(seconds),language);
}
// Legends update on every playback step. Reuse one formatter per interface language.
const quantityRules:Partial<Record<UiLanguage,Intl.PluralRules>>={};
export function quantityUnit(n:number,unit:"carton"|"set",lang:UiLanguage){
  const rules=quantityRules[lang]??=new Intl.PluralRules(getLanguageMeta(lang).htmlLang);
  const labels=GRAMMAR[lang],plural=rules.select(n);
  let suffix=labels[(unit==="set"?2:0)+Number(plural!=="one")];
  if(lang==="ru"&&plural==="few")suffix=unit==="set"?"комплекта":"коробки";
  if(lang==="pl"&&plural==="few")suffix=unit==="set"?"zestawy":"kartony";
  if(lang==="ar"&&plural!=="few")suffix=labels[unit==="set"?2:0];
  if(lang==="ar"&&plural==="two")suffix=unit==="set"?"طقمان":"صندوقان";
  return suffix;
}
export function calculationQuantity(n:number,unit:"carton"|"set",lang:UiLanguage){
  return isolated(formatInt(n,lang),lang)+" "+quantityUnit(n,unit,lang);
}
export function calculationStrategyLabel(cartons:number,sets:number|undefined,language:UiLanguage){
  const qty=calculationQuantity(cartons,"carton",language);
  return sets===undefined?qty:`${calculationQuantity(sets,"set",language)} (${qty})`;
}
export function strategyNoticeOf(plan:PackingResult):CalculationNotice {
  return {code:"selected",strategy:plan.strategy,cartons:plan.metrics.loadedCount,sets:plan.mode==="single"?plan.setSummaries[0]?.loadedSets:undefined};
}
export function renderCalculationNotice(notice:CalculationNotice,language:UiLanguage){
 const labels=GRAMMAR[language];
 if(notice.code==="selected")return `${labels[notice.strategy==="practical"?6:7]}: ${calculationStrategyLabel(notice.cartons,notice.sets,language)}`;
 if(notice.code==="timeout")return TIMEOUT[language].replace("{0}",isolated(`${formatInt(notice.seconds,language)} ${labels[5]}`,language));
 let text=TEXT[language][notice.code];
 if(notice.cause)text=renderCalculationNotice(notice.cause,language)+" "+text;
 if(notice.sequential)text+=" "+TEXT[language].sequential;
 if(notice.limit)text+=` ${labels[4]}: ${calculationQuantity(notice.limit.count,notice.limit.unit,language)}`;
 if(notice.detail)text+=` ${isolated(translateDiagnostic(notice.detail,language),language)}`;
 return text;
}

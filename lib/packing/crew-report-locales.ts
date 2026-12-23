import type { UiLanguage } from "./translate-ui";
import { spreadsheetExportLabels } from "./export-locales";

// Keep the ten-column schema stable. The reader also accepts the original machine codes.
const terms = {
  zh: ["记录类型","扫码核验","现场异常","计划数","已扫码","数量偏差","异常类型","备注","时间","待填","实装回执","装柜验货","发货标签","柜型","已完成排数","照片","草稿"],
  "zh-TW": ["記錄類型","掃碼核驗","現場異常","計畫數","已掃碼","數量偏差","異常類型","備註","時間","待填","實裝回執","裝櫃驗貨","出貨標籤","櫃型","已完成排數","照片","草稿"],
  en: ["Record type","Scan audit","Discrepancy","Planned quantity","Scanned","Variance","Discrepancy type","Note","Timestamp","Pending","Actual load receipt","Loading inspection","Dispatch label","Equipment","Completed rows","Photos","Draft"],
  de: ["Satzart","Scanprüfung","Abweichung","Sollmenge","Gescannt","Differenz","Abweichungsart","Notiz","Zeitstempel","Ausstehend","Verladebeleg","Verladekontrolle","Versandetikett","Containertyp","Fertige Reihen","Fotos","Entwurf"],
  fr: ["Type de ligne","Contrôle des scans","Anomalie","Quantité prévue","Scanné","Écart","Type d’anomalie","Note","Horodatage","En attente","Reçu de chargement réel","Contrôle du chargement","Étiquette d’expédition","Type de conteneur","Rangées terminées","Photos","Brouillon"],
  es: ["Tipo de registro","Control de escaneo","Incidencia","Cantidad prevista","Escaneado","Diferencia","Tipo de incidencia","Nota","Fecha y hora","Pendiente","Recibo de carga real","Inspección de carga","Etiqueta de envío","Tipo de contenedor","Filas completas","Fotos","Borrador"],
  pt: ["Tipo de registro","Auditoria de leitura","Ocorrência","Quantidade prevista","Lido","Diferença","Tipo de ocorrência","Observação","Data e hora","Pendente","Comprovante de carga real","Inspeção da carga","Etiqueta de envio","Tipo de contêiner","Fileiras concluídas","Fotos","Rascunho"],
  ja: ["記録種別","スキャン照合","異常","予定数量","スキャン済み","数量差","異常の種類","備考","記録日時","未入力","実積載受領書","積載検査","出荷ラベル","コンテナ種別","完了列数","写真","下書き"],
  ko: ["기록 유형","스캔 확인","이상","계획 수량","스캔 완료","수량 차이","이상 유형","비고","기록 시각","미입력","실제 적재 확인서","적재 검사","출하 라벨","컨테이너 종류","완료된 열","사진","초안"],
  ar: ["نوع السجل","تدقيق المسح","مخالفة","الكمية المخططة","تم المسح","الفرق","نوع المخالفة","ملاحظة","وقت التسجيل","قيد الانتظار","إيصال التحميل الفعلي","فحص التحميل","ملصق الشحن","نوع الحاوية","الصفوف المكتملة","الصور","مسودة"],
  ru: ["Тип записи","Сверка сканирования","Расхождение","План","Отсканировано","Разница","Тип расхождения","Примечание","Дата и время","Не указано","Квитанция о погрузке","Проверка погрузки","Этикетка отправления","Тип контейнера","Завершённые ряды","Фото","Черновик"],
  it: ["Tipo di voce","Verifica scansioni","Anomalia","Quantità prevista","Scansionato","Scostamento","Tipo di anomalia","Nota","Data e ora","In attesa","Ricevuta di carico effettivo","Ispezione del carico","Etichetta di spedizione","Tipo di container","File completate","Foto","Bozza"],
  pl: ["Typ wpisu","Kontrola skanów","Rozbieżność","Ilość planowana","Zeskanowano","Różnica","Rodzaj rozbieżności","Uwagi","Data i czas","Do wpisania","Potwierdzenie załadunku","Kontrola załadunku","Etykieta wysyłkowa","Typ kontenera","Ukończone rzędy","Zdjęcia","Wersja robocza"],
  nl: ["Recordtype","Scancontrole","Afwijking","Gepland aantal","Gescand","Verschil","Soort afwijking","Opmerking","Tijdstip","In afwachting","Laadbewijs","Laadinspectie","Verzendlabel","Containertype","Voltooide rijen","Foto’s","Concept"],
} as const;

export function crewReportLabels(language: UiLanguage) {
  const [record, audit, exception, planned, scanned, delta, kind, note, time, pending, receipt, inspection, dispatch, equipment, completed, photos, draft] = terms[language];
  const { container, seal, quantity } = spreadsheetExportLabels(language);
  return { record, audit, exception, planned, scanned, delta, kind, note, time, pending, receipt, inspection, dispatch, equipment, completed, photos, draft, container, seal, quantity };
}

export function crewRecordKind(value: string) {
  if (value === "SKU_SCAN" || Object.values(terms).some(row => row[1] === value)) return "scan";
  if (value === "DISCREPANCY" || Object.values(terms).some(row => row[2] === value)) return "exception";
}

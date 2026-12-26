import { translateUi, type UiLanguage } from "./translate-ui";
import { fieldCsvCopy } from "./field-csv-copy";

// These columns describe human-readable downloads only. Machine imports use
// versioned JSON and must keep the original keys, enum values and unit IDs.
type FleetTerms = readonly [
  vehicle: string, local: string, source: string, label: string, customer: string, batch: string, order: string, line: string, destination: string, stop: string, kit: string, kitNumber: string, pallet: string, carton: string, kind: string, pending: string, loaded: string, unissued: string, accepted: string, read: string, unit: string, cartons: string, condition: string, status: string,
];
const terms = {
  "zh": ["柜号", "本柜编号", "源行", "名称", "客户", "批次", "订单编号", "行号", "目的地", "站次", "套装", "套号", "托盘", "纸箱", "类型", "待确认", "已装", "未登记交付", "已核重量", "已称重", "实物", "箱数", "货况", "状态"],
  "zh-TW": ["櫃號", "本櫃編號", "來源列", "名稱", "客戶", "批次", "訂單編號", "列號", "目的地", "站次", "套組", "套號", "棧板", "紙箱", "類型", "待確認", "已裝", "未登記交付", "已核重量", "已秤重", "實物", "箱數", "貨況", "狀態"],
  "en": ["Container", "Local ID", "Source", "Name", "Customer", "Batch", "Order reference", "Line reference", "Destination", "Stop", "Kit", "Kit number", "Pallet", "Carton", "Type", "Pending", "Loaded", "Not issued", "Accepted weight", "Measured", "Unit", "Cartons", "Condition", "Status"],
  "de": ["Container", "Lokale ID", "Quelle", "Bezeichnung", "Kunde", "Charge", "Auftragsnummer", "Positionsnummer", "Zielort", "Stopp", "Set", "Setnummer", "Palette", "Karton", "Art", "Ausstehend", "Verladen", "Nicht ausgestellt", "Bestätigtes Gewicht", "Gewogen", "Einheit", "Kartonanzahl", "Warenzustand", "Status"],
  "fr": ["Conteneur", "ID local", "Source", "Nom", "Client", "Lot", "Référence de commande", "Référence de ligne", "Destination", "Arrêt", "Ensemble", "Numéro d’ensemble", "Palette", "Carton", "Type", "En attente", "Chargé", "Non délivré", "Poids validé", "Pesé", "Unité", "Nombre de cartons", "État de la marchandise", "Statut"],
  "es": ["Contenedor", "ID local", "Origen", "Nombre", "Cliente", "Lote", "Referencia del pedido", "Referencia de línea", "Destino", "Parada", "Conjunto", "Número de conjunto", "Palé", "Caja", "Tipo", "Pendiente", "Cargado", "Sin emitir", "Peso validado", "Pesado", "Unidad", "Número de cajas", "Estado de la mercancía", "Estado"],
  "pt": ["Contêiner", "ID local", "Origem", "Nome", "Cliente", "Lote", "Referência do pedido", "Referência da linha", "Destino", "Parada", "Conjunto", "Número do conjunto", "Palete", "Caixa", "Tipo", "Pendente", "Carregado", "Não emitido", "Peso validado", "Pesado", "Unidade", "Número de caixas", "Condição da carga", "Situação"],
  "it": ["Container", "ID locale", "Origine", "Nome", "Cliente", "Lotto", "Riferimento ordine", "Riferimento riga", "Destinazione", "Fermata", "Serie", "Numero serie", "Pallet", "Collo", "Tipo", "In attesa", "Caricato", "Non emesso", "Peso verificato", "Pesato", "Unità", "Numero di colli", "Condizioni della merce", "Stato"],
  "nl": ["Container", "Lokale ID", "Bron", "Naam", "Klant", "Partij", "Ordernummer", "Regelnummer", "Bestemming", "Stop", "Set", "Setnummer", "Pallet", "Doos", "Type", "In afwachting", "Geladen", "Niet uitgegeven", "Bevestigd gewicht", "Gewogen", "Eenheid", "Aantal dozen", "Toestand van de goederen", "Status"],
  "pl": ["Kontener", "Lokalny ID", "Źródło", "Nazwa", "Klient", "Partia", "Numer zamówienia", "Numer pozycji", "Miejsce docelowe", "Przystanek", "Zestaw", "Numer zestawu", "Paleta", "Karton", "Typ", "Oczekuje", "Załadowano", "Nie wydano", "Zatwierdzona masa", "Zważono", "Jednostka", "Liczba kartonów", "Stan towaru", "Status"],
  "ru": ["Контейнер", "Локальный номер", "Источник", "Наименование", "Клиент", "Партия", "Номер заказа", "Номер строки", "Пункт назначения", "Остановка", "Комплект", "Номер комплекта", "Поддон", "Коробка", "Тип", "Ожидает подтверждения", "Загружено", "Не выпущено", "Подтверждённая масса", "Взвешено", "Единица", "Число коробок", "Состояние груза", "Статус"],
  "ar": ["الحاوية", "المعرّف المحلي", "المصدر", "الاسم", "العميل", "الدفعة", "رقم الطلب", "رقم البند", "الوجهة", "المحطة", "الطقم", "رقم الطقم", "منصة", "صندوق", "النوع", "قيد الانتظار", "تم التحميل", "لم تصدر النسخة", "الوزن المعتمد", "تم الوزن", "الوحدة", "عدد الصناديق", "حالة البضاعة", "الحالة"],
  "ja": ["コンテナ番号", "コンテナ内番号", "参照元", "名称", "顧客", "ロット", "注文番号", "明細番号", "目的地", "停車順", "セット", "セット番号", "パレット", "箱", "種類", "確認待ち", "積載済み", "未発行", "確認重量", "計量済み", "荷姿単位", "箱数", "貨物の状態", "状況"],
  "ko": ["컨테이너 번호", "내부 식별자", "출처", "이름", "고객", "로트", "주문 번호", "행 번호", "목적지", "정차 순서", "세트", "세트 번호", "팔레트", "상자", "유형", "확인 대기", "적재 완료", "미발행", "확인 중량", "계량 완료", "적재 단위", "상자 수", "화물 상태", "상태"],
} as const satisfies Record<UiLanguage, FleetTerms>;

export function fleetCsvCopy(language: UiLanguage) {
  const [vehicle, local, source, label, customer, batch, order, line, destination, stop, kit, kitNumber, pallet, carton, kind, pending, loaded, unissued, accepted, read, unit, cartons, condition, status] = terms[language];
  const t = (zh: string, en: string) => translateUi(zh, language, en);
  const field = fieldCsvCopy(language);
  const [planId, revision, revisionId] = field.prefix;
  const conflict = field.status("conflict");
  const materials = t("固定材料合计", "Installed materials");
  const states: Readonly<Record<string, string>> = { ...field.condition, conflict, loaded, pending, measured: read, unissued };
  return {
    ledger: [vehicle, planId, revision, revisionId, unit+" ID", local, kind, source+" ID", label, customer, batch, order,
      line, destination, stop, kit, kitNumber, pallet+" ID", status, condition],
    weights: [vehicle, planId, revisionId, unit+" ID", kind, label, cartons, t("计划重量", "Planned weight")+" (kg)",
      accepted+" (kg)", t("有效读数", "Accepted readings")+" ID", t("实称时间", "Measurement time"),
      t("秤具或数据来源", "Scale or data source"), t("磅单或复核凭证号", "Ticket or evidence reference"), status],
    kinds: { carton, pallet, vehicle, materials,
      "pallet-gross": t("整托／木箱毛重", "Loaded pallet / crate gross"),
      "pallet-tare": t("底座自重", "Base tare") },
    state: (value: string) => Object.hasOwn(states, value) ? states[value] : value,
  };
}
export type FleetCsvCopy = ReturnType<typeof fleetCsvCopy>;

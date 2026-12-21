import type { UiLanguage } from "./ui-locales";

const keys = [
  "Pending dimensions", "No cargo loaded", "sets", "cartons", "Loaded cartons",
  "Current planned load", "Capacity found", "Order demand", "Complete kits",
  "Current coordinates · not proof of optimality", "Load result summary", "Volume utilization (estimated)",
  "Loaded gross weight", "Search in progress. This is a provisional layout.", "Order has unloaded cargo", "View SKU breakdown",
] as const;
type Key = typeof keys[number];
type Words<T extends readonly string[]> = { [Index in keyof T]: string };
type Row = Readonly<Record<Key,string>>;
const row = (...values: Words<typeof keys>): Row =>
  Object.fromEntries(keys.map((key, i) => [key, values[i]])) as Row;

const copy = {
  "zh-TW": row("尺寸待提交", "未裝入貨物", "套", "箱", "已裝箱數",
    "目前計畫裝載量", "目前找到的裝載量", "訂單需求", "完整套裝",
    "目前箱位方案，不代表最優解", "裝載結果摘要", "體積利用率（估算）",
    "已裝毛重", "仍在搜尋，目前為暫定配置。", "訂單仍有貨物未裝入", "查看 SKU 明細"),
  de: row("Maße noch nicht bestätigt", "Keine Ladung verladen", "Sätze", "Kartons", "Verladene Kartons",
    "Aktuell geplante Lademenge", "Gefundene Lademenge", "Bestellmenge", "Vollständige Sätze",
    "Aktuelle Positionen · kein Nachweis der Optimalität", "Zusammenfassung des Ladeergebnisses", "Volumenauslastung (geschätzt)",
    "Bruttogewicht der Ladung", "Die Suche läuft noch. Die Anordnung ist vorläufig.", "Ein Teil der Bestellung ist nicht verladen", "Aufschlüsselung nach SKU"),
  fr: row("Dimensions à confirmer", "Aucune marchandise chargée", "ensembles", "cartons", "Cartons chargés",
    "Quantité prévue au chargement", "Quantité trouvée", "Quantité commandée", "Ensembles complets",
    "Positions actuelles · sans garantie d’optimalité", "Résumé du chargement", "Utilisation du volume (estimée)",
    "Poids brut chargé", "Recherche en cours. Cette disposition est provisoire.", "Il reste des marchandises de la commande à charger", "Voir le détail par SKU"),
  es: row("Medidas pendientes de confirmar", "No se ha cargado mercancía", "conjuntos", "cajas", "Cajas cargadas",
    "Cantidad de carga prevista", "Cantidad encontrada", "Cantidad del pedido", "Conjuntos completos",
    "Posiciones actuales · no demuestran que sea la solución óptima", "Resumen de la carga", "Aprovechamiento del volumen (estimado)",
    "Peso bruto de la carga", "La búsqueda continúa. Esta distribución es provisional.", "Queda mercancía del pedido sin cargar", "Ver el desglose por SKU"),
  pt: row("Dimensões a confirmar", "Nenhuma carga foi colocada", "conjuntos", "caixas", "Caixas carregadas",
    "Quantidade de carga planejada", "Quantidade encontrada", "Quantidade do pedido", "Conjuntos completos",
    "Posições atuais · não comprovam a solução ideal", "Resumo do carregamento", "Aproveitamento do volume (estimado)",
    "Peso bruto carregado", "A busca continua. Esta disposição é provisória.", "Ainda há mercadoria do pedido por carregar", "Ver detalhamento por SKU"),
  ja: row("寸法が未確定", "貨物は未積載", "セット", "箱", "積載箱数",
    "現在の計画積載数", "探索で得られた積載数", "注文数量", "構成品がそろったセット",
    "現在の配置座標・最適性は未証明", "積載結果の概要", "容積使用率（推定）",
    "積載総重量", "探索中です。現在の配置は暫定です。", "注文に未積載の貨物があります", "SKU別の内訳を表示"),
  ko: row("치수 확정 대기", "적재된 화물 없음", "세트", "상자", "적재한 상자 수",
    "현재 계획 적재량", "탐색으로 찾은 적재량", "주문 수량", "완전한 세트",
    "현재 배치 좌표이며 최적성은 입증되지 않음", "적재 결과 요약", "부피 활용률(추정)",
    "적재 총중량", "탐색 중입니다. 현재 배치는 임시입니다.", "주문에 아직 적재하지 않은 화물이 있습니다", "SKU별 내역 보기"),
  ar: row("الأبعاد بانتظار التأكيد", "لم تُحمّل أي بضائع", "أطقم", "صناديق", "الصناديق المحمّلة",
    "كمية التحميل المخططة", "كمية التحميل المحسوبة", "كمية الطلب", "أطقم مكتملة",
    "المواضع الحالية لا تثبت أن الترتيب هو الأمثل", "ملخص نتائج التحميل", "استغلال الحجم (تقديري)",
    "الوزن الإجمالي للحمولة", "البحث جارٍ، وهذا ترتيب مؤقت.", "توجد بضائع في الطلب لم تُحمّل بعد", "اعرض التفاصيل حسب رمز الصنف"),
  ru: row("Размеры ещё не подтверждены", "Груз не загружен", "комплектов", "коробок", "Загруженные коробки",
    "Текущий план загрузки", "Найденное количество", "Количество в заказе", "Полные комплекты",
    "Текущие координаты · оптимальность не доказана", "Сводка загрузки", "Использование объёма (оценка)",
    "Масса брутто загруженного груза", "Поиск продолжается. Эта раскладка предварительная.", "В заказе остался незагруженный груз", "Показать разбивку по SKU"),
  it: row("Misure da confermare", "Nessuna merce caricata", "kit", "cartoni", "Cartoni caricati",
    "Quantità di carico prevista", "Quantità trovata", "Quantità ordinata", "Kit completi",
    "Posizioni attuali · non dimostrano l’ottimalità", "Riepilogo del carico", "Utilizzo del volume (stimato)",
    "Peso lordo della merce caricata", "Ricerca in corso. Questa disposizione è provvisoria.", "Parte della merce ordinata non è stata caricata", "Mostra il dettaglio per SKU"),
  pl: row("Wymiary do potwierdzenia", "Nie załadowano ładunku", "zestawy", "kartony", "Załadowane kartony",
    "Planowana liczba sztuk", "Znaleziona liczba sztuk", "Ilość w zamówieniu", "Kompletne zestawy",
    "Obecne współrzędne · bez dowodu optymalności", "Podsumowanie załadunku", "Wykorzystanie objętości (szacunkowe)",
    "Masa brutto załadowanego towaru", "Wyszukiwanie trwa. Ten układ jest tymczasowy.", "Część towaru z zamówienia pozostaje niezaładowana", "Pokaż szczegóły według SKU"),
  nl: row("Maten nog niet bevestigd", "Geen vracht geladen", "sets", "dozen", "Geladen dozen",
    "Geplande laadhoeveelheid", "Gevonden laadhoeveelheid", "Bestelde hoeveelheid", "Volledige sets",
    "Huidige posities · geen bewijs van optimaliteit", "Samenvatting van het laden", "Volumebenutting (geschat)",
    "Brutogewicht van de lading", "De zoekopdracht loopt nog. Deze indeling is voorlopig.", "Een deel van de bestelling is nog niet geladen", "Specificatie per SKU bekijken"),
} satisfies Record<Exclude<UiLanguage,"zh"|"en">, Row>;

export function translateResultOverview(english: string, language: Exclude<UiLanguage,"zh"|"en">) {
  return Object.hasOwn(copy[language], english) ? copy[language][english as Key] : undefined;
}

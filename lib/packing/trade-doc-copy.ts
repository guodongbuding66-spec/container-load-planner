import type { UiLanguage } from "./ui-locales";
import { exportLabels, spreadsheetExportLabels } from "./export-locales";

type TradeRow = readonly [
  invoice: string, dunnage: string, sku: string, unitPrice: string, amount: string,
  currency: string, containerType: string, loaded: string, loadedVolume: string,
  airbags: string, desiccants: string, straps: string, rearVoid: string,
  none: string, level: string, file: string,
];

const labels: Record<UiLanguage, TradeRow> = {
  zh: [
    "商业发票", "装柜与耗材", "货号", "单价", "金额",
    "币种", "柜型", "已装总箱数", "已装体积",
    "建议充气袋数量", "建议干燥棒数量", "建议绑扎带数量", "尾门预留净空",
    "无需充气袋", "等级 {0}", "商业发票与装箱单",
  ],
  "zh-TW": [
    "商業發票", "裝櫃與耗材", "貨號", "單價", "金額",
    "幣別", "櫃型", "已裝總箱數", "已裝體積",
    "建議充氣袋數量", "建議乾燥棒數量", "建議綑綁帶數量", "尾門預留淨空",
    "無需充氣袋", "等級 {0}", "商業發票與裝箱單",
  ],
  en: [
    "Commercial invoice", "Loading and dunnage", "SKU", "Unit price", "Amount",
    "Currency", "Container type", "Cartons loaded", "Loaded volume",
    "Recommended dunnage bags", "Recommended desiccant poles", "Recommended lashing straps", "Rear door clearance",
    "No dunnage bags needed", "Level {0}", "Invoice and packing list",
  ],
  de: [
    "Handelsrechnung", "Beladung und Material", "Artikelnummer", "Stückpreis", "Betrag",
    "Währung", "Containertyp", "Geladene Kartons", "Geladenes Volumen",
    "Empfohlene Staupolstersäcke", "Empfohlene Trockenmittelstäbe", "Empfohlene Zurrgurte", "Freiraum an der Hecktür",
    "Keine Staupolstersäcke erforderlich", "Stufe {0}", "Handelsrechnung und Packliste",
  ],
  fr: [
    "Facture commerciale", "Chargement et calage", "Référence", "Prix unitaire", "Montant",
    "Devise", "Type de conteneur", "Cartons chargés", "Volume chargé",
    "Coussins de calage recommandés", "Barres déshydratantes recommandées", "Sangles d’arrimage recommandées", "Dégagement devant la porte arrière",
    "Aucun coussin de calage nécessaire", "Niveau {0}", "Facture et liste de colisage",
  ],
  es: [
    "Factura comercial", "Carga y material de estiba", "Código de artículo", "Precio unitario", "Importe",
    "Moneda", "Tipo de contenedor", "Cajas cargadas", "Volumen cargado",
    "Bolsas de estiba recomendadas", "Barras desecantes recomendadas", "Correas de amarre recomendadas", "Espacio libre junto a la puerta trasera",
    "No se necesitan bolsas de estiba", "Nivel {0}", "Factura y lista de empaque",
  ],
  pt: [
    "Fatura comercial", "Carga e material de estiva", "Código do produto", "Preço unitário", "Valor",
    "Moeda", "Tipo de contêiner", "Caixas carregadas", "Volume carregado",
    "Bolsas infláveis recomendadas", "Barras dessecantes recomendadas", "Cintas de amarração recomendadas", "Espaço livre junto à porta traseira",
    "Dispensa bolsas infláveis", "Nível {0}", "Fatura e lista de embalagem",
  ],
  ja: [
    "商業送り状", "積載と固定資材", "品番", "単価", "金額",
    "通貨", "コンテナの種類", "積載箱数", "積載容積",
    "荷崩れ防止用エアバッグの推奨数", "棒状乾燥剤の推奨本数", "貨物固定ベルトの推奨本数", "後部扉との隙間",
    "荷崩れ防止用エアバッグは不要", "レベル {0}", "商業送り状と梱包明細書",
  ],
  ko: [
    "상업 송장", "적재 및 고정 자재", "품목 코드", "단가", "금액",
    "통화", "컨테이너 유형", "적재 상자 수", "적재 부피",
    "권장 완충 공기주머니 수", "권장 막대형 제습제 수", "권장 화물 고정 벨트 수", "후면 출입문 앞 여유 공간",
    "완충 공기주머니 불필요", "등급 {0}", "상업 송장 및 포장 명세서",
  ],
  ar: [
    "الفاتورة التجارية", "التحميل ومواد التثبيت", "رمز الصنف", "سعر الوحدة", "المبلغ",
    "العملة", "نوع الحاوية", "عدد الصناديق المحمّلة", "الحجم المحمّل",
    "عدد أكياس التثبيت الهوائية الموصى به", "عدد قضبان امتصاص الرطوبة الموصى به", "عدد أحزمة التثبيت الموصى به", "الخلوص عند الباب الخلفي",
    "لا حاجة إلى أكياس التثبيت الهوائية", "المستوى {0}", "الفاتورة وقائمة التعبئة",
  ],
  ru: [
    "Коммерческий инвойс", "Погрузка и материалы", "Артикул", "Цена за единицу", "Сумма",
    "Валюта", "Тип контейнера", "Загружено коробок", "Загруженный объём",
    "Пневмооболочки, рекомендовано", "Стержневые влагопоглотители, рекомендовано", "Стяжные ремни, рекомендовано", "Зазор у задних дверей",
    "Пневмооболочки не требуются", "Уровень {0}", "Инвойс и упаковочный лист",
  ],
  it: [
    "Fattura commerciale", "Carico e materiali di fissaggio", "Codice articolo", "Prezzo unitario", "Importo",
    "Valuta", "Tipo di container", "Colli caricati", "Volume caricato",
    "Sacchi gonfiabili consigliati", "Barre essiccanti consigliate", "Cinghie di ancoraggio consigliate", "Spazio libero alla porta posteriore",
    "Non occorrono sacchi gonfiabili", "Livello {0}", "Fattura e lista di imballaggio",
  ],
  pl: [
    "Faktura handlowa", "Załadunek i zabezpieczenia", "Kod towaru", "Cena jednostkowa", "Kwota",
    "Waluta", "Typ kontenera", "Liczba załadowanych kartonów", "Objętość ładunku",
    "Zalecana liczba poduszek powietrznych", "Zalecana liczba pochłaniaczy wilgoci", "Zalecana liczba pasów mocujących", "Odstęp przy tylnych drzwiach",
    "Poduszki powietrzne nie są potrzebne", "Poziom {0}", "Faktura i lista pakowa",
  ],
  nl: [
    "Handelsfactuur", "Belading en stuwmateriaal", "Artikelnummer", "Eenheidsprijs", "Bedrag",
    "Valuta", "Containertype", "Geladen dozen", "Geladen volume",
    "Aanbevolen aantal stuwzakken", "Aanbevolen aantal droogmiddelstaven", "Aanbevolen aantal spanbanden", "Vrije ruimte bij de achterdeur",
    "Geen stuwzakken nodig", "Niveau {0}", "Factuur en paklijst",
  ],
};

export function tradeDocCopy(locale: UiLanguage) {
  const s = spreadsheetExportLabels(locale);
  const [invoice, dunnage, sku, unitPrice, amount, currency, containerType, loaded, volumeLabel,
    airbags, desiccants, straps, rearVoid, none, level, file] = labels[locale];
  return {
    invoice, packing: exportLabels(locale).packingList, dunnage,
    sku, description: s.name, quantity: s.quantity, unitPrice, amount, invoiceNo: s.invoice,
    container: containerType, currency, total: s.total, cartonNo: s.carton,
    size: s.size + " (mm)", net: s.net + " (kg)", gross: s.gross + " (kg)", volume: s.volume + " (m³)",
    containerNo: s.container, sealNo: s.seal, containerType, item: s.item, value: s.value,
    loaded, loadedVolume: volumeLabel + " (m³)", airbags, desiccants, straps, rearVoid,
    netMissing: s.netNote, none, level, file,
  };
}

export function localizedAirbagSpec(bom: {airbagsRecommended:number;airbagSpec:string}, language:UiLanguage) {
  const copy=tradeDocCopy(language);
  return bom.airbagsRecommended ? bom.airbagSpec.replace(/Level (\d+)/,(_,n:string)=>copy.level.replace("{0}",n)) : copy.none;
}

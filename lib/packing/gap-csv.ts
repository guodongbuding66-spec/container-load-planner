import { scanTransportGaps, type TransportGap } from "./transport-gaps";
import type { UiLanguage } from "./ui-locales";

type GapCsvCopy = {
  filename: string;
  exportLabel: string;
  labels: [
    carton: string, neighbor: string, neighborSku: string, kind: string, axis: string,
    gap: string, wholeFace: string, faceFraction: string, clearTravel: string,
  ];
  kinds: Record<TransportGap["kind"], string>;
};

// Keep the field order, measurement units, identifiers and numeric representation stable
// when translating report text. The geometry scanner continues to use its internal keys.
const copy: Record<UiLanguage, GapCsvCopy> = {
  zh: {
    filename: "装柜空隙截面",
    exportLabel: "导出全部空隙截面 CSV",
    labels: ["箱号", "邻箱号", "邻箱 SKU", "类型", "轴", "空隙", "整面", "无遮挡面积占比", "净行程"],
    kinds: { "between-cargo": "货物之间", "side-wall": "货物与侧壁", "container-end": "货物与柜端" },
  },
  "zh-TW": {
    filename: "裝櫃間隙截面",
    exportLabel: "匯出所有間隙截面 CSV",
    labels: ["箱號", "鄰箱號", "鄰箱 SKU", "類型", "軸", "間隙", "整面", "無遮擋面積占比", "淨行程"],
    kinds: { "between-cargo": "貨物之間", "side-wall": "貨物與側壁", "container-end": "貨物與櫃端" },
  },
  en: {
    filename: "Load gap sections",
    exportLabel: "Export all gap sections (CSV)",
    labels: ["Carton number", "Adjacent carton number", "Adjacent SKU", "Type", "Axis", "Gap", "Whole face", "Unobstructed area fraction", "Clear travel"],
    kinds: { "between-cargo": "Between cartons", "side-wall": "Carton to side wall", "container-end": "Carton to container end" },
  },
  de: {
    filename: "Laderaumlücken",
    exportLabel: "Alle Lückenquerschnitte als CSV exportieren",
    labels: ["Kartonnummer", "Nummer des Nachbarkartons", "SKU des Nachbarkartons", "Art", "Achse", "Abstand", "Gesamte Fläche", "Freier Flächenanteil", "Freier Weg"],
    kinds: { "between-cargo": "Zwischen Kartons", "side-wall": "Karton zur Seitenwand", "container-end": "Karton zum Containerende" },
  },
  fr: {
    filename: "Sections des espaces libres",
    exportLabel: "Exporter toutes les sections des espaces libres (CSV)",
    labels: ["N° de colis", "N° du colis voisin", "SKU du colis voisin", "Type", "Axe", "Écart", "Face entière", "Part de surface dégagée", "Course libre"],
    kinds: { "between-cargo": "Entre colis", "side-wall": "Du colis à la paroi latérale", "container-end": "Du colis à l’extrémité du conteneur" },
  },
  es: {
    filename: "Secciones de espacios libres",
    exportLabel: "Exportar todas las secciones de espacios libres (CSV)",
    labels: ["N.º de caja", "N.º de caja contigua", "SKU de la caja contigua", "Tipo", "Eje", "Separación", "Cara completa", "Fracción de superficie libre", "Recorrido libre"],
    kinds: { "between-cargo": "Entre cajas", "side-wall": "De la caja a la pared lateral", "container-end": "De la caja al extremo del contenedor" },
  },
  pt: {
    filename: "Seções dos espaços livres",
    exportLabel: "Exportar todas as seções dos espaços livres (CSV)",
    labels: ["N.º da caixa", "N.º da caixa adjacente", "SKU da caixa adjacente", "Tipo", "Eixo", "Folga", "Face inteira", "Fração de área livre", "Curso livre"],
    kinds: { "between-cargo": "Entre caixas", "side-wall": "Da caixa à parede lateral", "container-end": "Da caixa à extremidade do contêiner" },
  },
  ja: {
    filename: "積載隙間の断面",
    exportLabel: "すべての隙間の断面を CSV で出力",
    labels: ["箱番号", "隣接する箱の番号", "隣接する箱の SKU", "種類", "軸", "隙間", "全面", "遮蔽物のない面積の割合", "移動可能距離"],
    kinds: { "between-cargo": "箱と箱の間", "side-wall": "箱から側壁まで", "container-end": "箱からコンテナ端部まで" },
  },
  ko: {
    filename: "적재 간격 단면",
    exportLabel: "모든 적재 간격 단면을 CSV로 내보내기",
    labels: ["상자 번호", "인접 상자 번호", "인접 상자 SKU", "유형", "축", "간격", "전체 면", "가리지 않은 면적 비율", "이동 가능 거리"],
    kinds: { "between-cargo": "상자 사이", "side-wall": "상자와 측벽 사이", "container-end": "상자와 컨테이너 끝 사이" },
  },
  ar: {
    filename: "مقاطع فراغات الحمولة",
    exportLabel: "تصدير جميع مقاطع الفراغات بصيغة CSV",
    labels: ["رقم الصندوق", "رقم الصندوق المجاور", "رمز صنف الصندوق المجاور", "النوع", "المحور", "الفجوة", "الوجه بالكامل", "نسبة المساحة الخالية من العوائق", "مسافة الحركة الحرة"],
    kinds: { "between-cargo": "بين الصناديق", "side-wall": "بين الصندوق والجدار الجانبي", "container-end": "بين الصندوق وطرف الحاوية" },
  },
  ru: {
    filename: "Сечения зазоров",
    exportLabel: "Экспортировать все сечения зазоров в CSV",
    labels: ["Номер коробки", "Номер соседней коробки", "Артикул соседней коробки", "Тип", "Ось", "Зазор", "Вся грань", "Доля свободной площади", "Свободный ход"],
    kinds: { "between-cargo": "Между коробками", "side-wall": "От коробки до боковой стенки", "container-end": "От коробки до торца контейнера" },
  },
  it: {
    filename: "Sezioni degli spazi liberi",
    exportLabel: "Esporta tutte le sezioni degli spazi liberi (CSV)",
    labels: ["Numero collo", "Numero collo adiacente", "SKU del collo adiacente", "Tipo", "Asse", "Distanza", "Faccia intera", "Frazione di superficie libera", "Corsa libera"],
    kinds: { "between-cargo": "Tra colli", "side-wall": "Dal collo alla parete laterale", "container-end": "Dal collo all’estremità del container" },
  },
  pl: {
    filename: "Przekroje wolnych przestrzeni",
    exportLabel: "Eksportuj wszystkie przekroje wolnych przestrzeni (CSV)",
    labels: ["Numer kartonu", "Numer sąsiedniego kartonu", "SKU sąsiedniego kartonu", "Rodzaj", "Oś", "Odstęp", "Cała powierzchnia", "Udział wolnej powierzchni", "Swobodny przesuw"],
    kinds: { "between-cargo": "Między kartonami", "side-wall": "Od kartonu do ściany bocznej", "container-end": "Od kartonu do końca kontenera" },
  },
  nl: {
    filename: "Doorsneden van vrije ruimten",
    exportLabel: "Alle doorsneden van vrije ruimten als CSV exporteren",
    labels: ["Doosnummer", "Nummer van aangrenzende doos", "SKU van aangrenzende doos", "Soort", "As", "Tussenruimte", "Volledig vlak", "Vrij deel van het oppervlak", "Vrije verplaatsing"],
    kinds: { "between-cargo": "Tussen dozen", "side-wall": "Van doos tot zijwand", "container-end": "Van doos tot uiteinde van de container" },
  },
};

export function gapReportLabels(language: UiLanguage) {
  const { exportLabel, kinds } = copy[language];
  return { exportLabel, kinds };
}

export function gapCsvFilename(language: UiLanguage) {
  return copy[language].filename + "-" + Date.now() + ".csv";
}

function cell(value: string | number | undefined) {
  if (typeof value !== "string") return value ?? "";
  const safe = /^[\s\uFEFF]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function gapCsv(plan: {
  placements: Parameters<typeof scanTransportGaps>[0];
  container: Parameters<typeof scanTransportGaps>[1];
  clearance: number;
}, language: UiLanguage = "zh") {
  const numbers = new Map(plan.placements.map((box, i) => [box.id, i + 1]));
  const { labels, kinds } = copy[language];
  const [carton, neighbor, neighborSku, kind, axis, gap, wholeFace, fraction, travel] = labels;
  const rows = [[carton, "SKU", neighbor, neighborSku, kind, axis, gap + " (mm)", wholeFace, fraction,
    travel + " (mm)", "X mm", "Y mm", "Z mm", "DX mm", "DY mm", "DZ mm"].map(cell).join(",")];
  const report = scanTransportGaps(plan.placements, plan.container, plan.clearance, {
    onGap(g) {
      rows.push([g.cartonNumber, g.sku, g.neighborId ? numbers.get(g.neighborId) : undefined,
        g.neighborSku, kinds[g.kind], g.axis, g.distanceMm, g.kind === "between-cargo" ? "" : Number(!!g.wholeFace),
        g.faceFraction, g.clearTravelMm, g.x, g.y, g.z, g.dx, g.dy, g.dz].map(cell).join(","));
    },
  });
  return report.complete ? "\uFEFF" + rows.join("\r\n") + "\r\n" : null;
}

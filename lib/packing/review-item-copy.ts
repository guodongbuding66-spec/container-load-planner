import { gapReportLabels } from "./gap-csv";
import { reportMeasures, type ReportUnitSelection } from "./report-units";
import type { UiLanguage } from "./ui-registry";

type Terms = [
  largest: string, cumulative: string, threshold: string, broad: string,
  floor: string, local: string, screened: string, sameHeight: string,
  conservative: string, missing: string, budget: string, exclusions: string, mixed: string,
];

const copy: Record<UiLanguage, Terms> = {
  "zh": ["最大内部空隙", "最大累计空隙", "拦截阈值", "大面积空隙", "底层空隙", "局部空隙", "筛查深度", "门端按同高度筛查", "门端按保守值筛查", "必装缺口", "超出扫描上限", "含禁占区", "混合形状"],
  "zh-TW": ["最大內部間隙", "最大累計間隙", "攔截門檻", "大面積間隙", "底層間隙", "局部間隙", "篩查深度", "櫃門端按相同高度篩查", "櫃門端按保守值篩查", "必裝缺口", "超過掃描上限", "含禁占區", "混合形狀"],
  "en": ["Largest internal gap", "Largest cumulative gap", "Blocking threshold", "Broad gap", "Floor gap", "Local gap", "Screened depth", "Door end checked at the same height", "Conservative door-end check", "Required units missing", "Scan limit exceeded", "Exclusion zones present", "Mixed shapes"],
  "de": ["Größte innere Lücke", "Größte Summe der Lücken", "Sperrgrenze", "Großflächige Lücke", "Lücke am Boden", "Lokale Lücke", "Geprüfte Tiefe", "Türseite auf gleicher Höhe geprüft", "Konservative Prüfung der Türseite", "Fehlende Pflichteinheiten", "Prüfgrenze überschritten", "Sperrbereiche vorhanden", "Gemischte Formen"],
  "fr": ["Écart intérieur maximal", "Écart cumulé maximal", "Seuil de blocage", "Vide étendu", "Vide au sol", "Vide local", "Profondeur vérifiée", "Contrôle côté porte à même hauteur", "Contrôle prudent côté porte", "Unités obligatoires manquantes", "Limite d’analyse dépassée", "Présence de zones interdites", "Formes mixtes"],
  "es": ["Hueco interior máximo", "Hueco acumulado máximo", "Umbral de bloqueo", "Hueco amplio", "Hueco a nivel del suelo", "Hueco local", "Profundidad revisada", "Control de la puerta a la misma altura", "Control conservador en la puerta", "Unidades obligatorias pendientes", "Límite de análisis superado", "Hay zonas excluidas", "Formas mixtas"],
  "pt": ["Maior vão interno", "Maior vão acumulado", "Limite de bloqueio", "Vão amplo", "Vão no piso", "Vão local", "Profundidade verificada", "Verificação na porta à mesma altura", "Verificação conservadora na porta", "Unidades obrigatórias em falta", "Limite de análise excedido", "Há áreas excluídas", "Formas mistas"],
  "ja": ["最大内部隙間", "隙間の最大累計", "判定しきい値", "広い範囲の隙間", "床面の隙間", "局所的な隙間", "判定対象の奥行き", "扉側を同じ高さで確認", "扉側を安全側の値で確認", "必須積載分の不足数", "走査上限を超過", "積載禁止区域あり", "形状が混在"],
  "ko": ["최대 내부 간격", "최대 누적 간격", "차단 기준값", "넓은 면의 간격", "바닥 간격", "국부 간격", "검토 깊이", "같은 높이에서 문 쪽 확인", "보수적인 기준으로 문 쪽 확인", "필수 적재 부족 수량", "검사 한도 초과", "적재 금지 구역 있음", "여러 형상 혼재"],
  "ar": ["أكبر فجوة داخلية", "أكبر فجوة تراكمية", "حد المنع", "فجوة واسعة", "فجوة عند الأرضية", "فجوة موضعية", "العمق المفحوص", "فحص جهة الباب على الارتفاع نفسه", "فحص تحفظي لجهة الباب", "عدد الوحدات الإلزامية الناقصة", "تم تجاوز حد المسح", "توجد مناطق ممنوعة", "أشكال مختلطة"],
  "ru": ["Наибольший внутренний зазор", "Наибольший суммарный зазор", "Порог блокировки", "Зазор по широкой поверхности", "Зазор у пола", "Локальный зазор", "Проверенная глубина", "Проверка у двери на той же высоте", "Консервативная проверка у двери", "Не хватает обязательных единиц", "Превышен предел сканирования", "Есть запретные зоны", "Разные формы"],
  "it": ["Spazio interno massimo", "Spazio cumulato massimo", "Soglia di blocco", "Spazio su ampia superficie", "Spazio al pavimento", "Spazio locale", "Profondità verificata", "Controllo lato porta alla stessa altezza", "Controllo prudenziale lato porta", "Unità obbligatorie mancanti", "Limite di analisi superato", "Presenza di zone escluse", "Forme miste"],
  "pl": ["Największa szczelina wewnętrzna", "Największa suma szczelin", "Próg blokady", "Rozległa szczelina", "Szczelina przy podłodze", "Szczelina miejscowa", "Sprawdzona głębokość", "Kontrola przy drzwiach na tej samej wysokości", "Ostrożna ocena przy drzwiach", "Brakujące jednostki obowiązkowe", "Przekroczono limit skanowania", "Strefy wyłączone z załadunku", "Różne kształty"],
  "nl": ["Grootste interne ruimte", "Grootste opgetelde ruimte", "Blokkeringsgrens", "Ruimte over een groot vlak", "Ruimte bij de vloer", "Plaatselijke ruimte", "Getoetste diepte", "Deurzijde op gelijke hoogte getoetst", "Voorzichtige toets aan de deurzijde", "Ontbrekende verplichte eenheden", "Scanlimiet overschreden", "Uitgesloten zones aanwezig", "Gemengde vormen"],
};

// Only parse typed checks. User references and the machine report retain their original IDs.
export function reviewItemText(
  key: string,
  check: string,
  language: UiLanguage,
  units?: ReportUnitSelection | null,
): string | undefined {
  const [largest, cumulative, threshold, broad, floor, local, screened, sameHeight,
    conservative, missing, budget, exclusions, mixed] = copy[language];
  if (check === "data") {
    const match = /^mustLoadShortage:(.+):(\d+)$/.exec(key);
    return match ? match[1] + " · " + missing + " " + match[2] : undefined;
  }
  if (check !== "securing") return;
  switch (key) {
    case "rearScreenMethod:same-height": return sameHeight;
    case "rearScreenMethod:conservative": return conservative;
    case "scan-budget": return budget;
    case "exclusions": return exclusions;
    case "mixed-geometry": return mixed;
  }
  const match = /^(largestInternalMm|maxCumulativeMm|screenMm|(?:broad|floor|openPatch|screened)(?:Side|End)Mm):(.+)$/.exec(key);
  if (!match || !Number.isFinite(Number(match[2]))) return;
  const measure = reportMeasures(units);
  const name = match[1];
  let label = largest;
  if (name === "maxCumulativeMm") label = cumulative;
  else if (name === "screenMm") label = threshold;
  else if (name !== "largestInternalMm") {
    const where = gapReportLabels(language).kinds[name.endsWith("SideMm") ? "side-wall" : "container-end"];
    const kind = name.startsWith("broad") ? broad : name.startsWith("floor") ? floor :
      name.startsWith("openPatch") ? local : screened;
    label = where + " · " + kind;
  }
  return label + " " + measure.l(Number(match[2])) + " " + measure.lengthUnit;
}

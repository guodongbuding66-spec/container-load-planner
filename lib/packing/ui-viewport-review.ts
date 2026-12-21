import type { UiLanguage } from "./ui-locales";

type Labels = readonly [geometry: string, engineering: string, skip: string];
const labels = {
  zh: ["几何布局", "工程复核", "跳到视图工具"],
  en: ["Geometric layout", "Engineering review", "Skip to view tools"],
  "zh-TW": ["幾何佈局", "工程複核", "跳到檢視工具"],
  de: ["Geometrische Anordnung", "Technische Prüfung", "Zu den Ansichtswerkzeugen springen"],
  fr: ["Disposition géométrique", "Vérification technique", "Aller aux outils de visualisation"],
  es: ["Disposición geométrica", "Revisión técnica", "Ir a las herramientas de vista"],
  pt: ["Disposição geométrica", "Revisão técnica", "Ir às ferramentas de visualização"],
  ja: ["配置の幾何検証", "技術確認", "表示ツールへ移動"],
  ko: ["배치 형상", "기술 검토", "보기 도구로 건너뛰기"],
  ar: ["التخطيط الهندسي المكاني", "المراجعة الهندسية", "الانتقال إلى أدوات العرض"],
  ru: ["Геометрическая раскладка", "Инженерная проверка", "Перейти к инструментам просмотра"],
  it: ["Disposizione geometrica", "Verifica tecnica", "Vai agli strumenti di visualizzazione"],
  pl: ["Rozmieszczenie geometryczne", "Weryfikacja techniczna", "Przejdź do narzędzi widoku"],
  nl: ["Geometrische indeling", "Technische controle", "Ga naar weergavegereedschap"],
} satisfies Record<UiLanguage, Labels>;

export const viewportReviewLabels = (language: UiLanguage): Labels => labels[language];

// Editing, empty result, valid layout, invalid layout, recalculation pending, no calculation.
type GeometryLabels = readonly [string, string, string, string, string, string];
const geometryStates = {
  zh: ["尺寸录入中 · 已暂停计算", "未装入货物，请查看原因", "布局校验通过", "发现异常", "待重新计算", "等待计算"],
  en: ["Entering dimensions · Calculation paused", "No cargo loaded; review the causes", "Layout validated", "Validation issues", "Recalculation pending", "Waiting for calculation"],
  "zh-TW": ["正在輸入尺寸 · 已暫停計算", "尚未裝入貨物，請查看原因", "佈局檢查通過", "發現異常", "等待重新計算", "等待計算"],
  de: ["Maßeingabe · Berechnung pausiert", "Keine Ladung verladen; Gründe prüfen", "Layoutprüfung bestanden", "Prüfprobleme", "Neuberechnung ausstehend", "Berechnung ausstehend"],
  fr: ["Saisie des dimensions · Calcul suspendu", "Aucune marchandise chargée ; vérifier les causes", "Disposition validée", "Anomalies de validation", "Recalcul en attente", "Calcul en attente"],
  es: ["Introducción de dimensiones · Cálculo en pausa", "No se ha cargado mercancía; revise las causas", "Disposición validada", "Problemas de validación", "Recálculo pendiente", "Cálculo pendiente"],
  pt: ["Inserção de dimensões · Cálculo em pausa", "Nenhuma carga carregada; verifique as causas", "Disposição validada", "Problemas de validação", "Novo cálculo pendente", "Cálculo pendente"],
  ja: ["寸法入力中 · 計算を一時停止", "積載なし。原因を確認してください", "配置検証に合格", "検証で異常を検出", "再計算待ち", "計算待ち"],
  ko: ["치수 입력 중 · 계산 일시 중지", "적재된 화물이 없습니다. 원인을 확인하세요", "배치 검증 통과", "검증 오류 발견", "재계산 대기", "계산 대기"],
  ar: ["إدخال الأبعاد · الحساب متوقف مؤقتًا", "لم تُحمّل أي بضائع؛ راجع الأسباب", "اجتاز الترتيب التحقق", "مشكلات في التحقق", "بانتظار إعادة الحساب", "بانتظار الحساب"],
  ru: ["Ввод размеров · Расчёт приостановлен", "Груз не загружен; проверьте причины", "Раскладка прошла проверку", "Ошибки проверки", "Ожидается пересчёт", "Ожидается расчёт"],
  it: ["Inserimento dimensioni · Calcolo in pausa", "Nessuna merce caricata; verificare le cause", "Disposizione verificata", "Problemi di verifica", "Ricalcolo in attesa", "Calcolo in attesa"],
  pl: ["Wprowadzanie wymiarów · Obliczenia wstrzymane", "Nie załadowano towaru; sprawdź przyczyny", "Układ przeszedł weryfikację", "Problemy z weryfikacją", "Oczekiwanie na ponowne obliczenie", "Oczekiwanie na obliczenie"],
  nl: ["Afmetingen invoeren · Berekening gepauzeerd", "Geen lading geladen; bekijk de oorzaken", "Indeling gecontroleerd", "Validatieproblemen", "Herberekening in afwachting", "Berekening in afwachting"],
} satisfies Record<UiLanguage, GeometryLabels>;

export function viewportGeometryText(language: UiLanguage, state: {
  editing: boolean;
  working: boolean;
  plan?: { loadedCount: number; valid: boolean };
}): string {
  const [editing, empty, valid, invalid, recalc, waiting] = geometryStates[language];
  const { plan } = state;
  const text = state.editing ? editing : plan ? plan.loadedCount === 0 ? empty : plan.valid ? valid : invalid : state.working ? recalc : waiting;
  return plan ? `${labels[language][0]} · ${text}` : text;
}

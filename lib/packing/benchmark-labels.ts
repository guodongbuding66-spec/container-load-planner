import type { BenchmarkRunRow, BenchmarkSuiteSummary } from "./public-benchmarks";
import type { CompetitorBenchmarkScenario } from "./benchmark-integrity";
import type { UiLanguage } from "./ui-registry";

const keys = [
  "BR-weak", "BR-strong", "extreme", "random", "types",
  "rods", "panels", "payload", "kits", "door",
  "passed", "failed", "caseName", "category", "loaded", "volume", "check", "run",
  "scenario", "upright", "display", "openingNote",
] as const;
type Labels = Readonly<Record<typeof keys[number], string>>;
type LabelRow<T extends readonly string[]> = { [I in keyof T]: string };
function labels(...words: LabelRow<typeof keys>): Labels {
  return Object.fromEntries(keys.map((key, i) => [key, words[i]])) as Labels;
}

export const BENCHMARK_LABELS = {
  zh: labels(
    "箱型差异小", "箱型差异大", "极端案例", "随机混装", "箱型数",
    "长杆与填充箱", "扁平大板堆叠", "重货限载测试", "成套完整性", "箱高超过门高",
    "通过", "未通过", "案例", "分类", "已装 / 需求", "容积利用率", "独立校验", "运行基准",
    "公开可复现的装柜基准", "电视与显示器，须直立", "显示器外箱",
    "原清单未提供门洞尺寸。此处假设门洞与柜内截面相同，请核对实际门洞。"),
  "zh-TW": labels(
    "箱型差異小", "箱型差異大", "極端案例", "隨機混裝", "箱型數",
    "長桿與填充箱", "大型薄板堆疊", "重貨載重上限測試", "套組完整性", "箱高超過門高",
    "通過", "未通過", "案例", "分類", "已裝 / 需求", "容積利用率", "獨立檢核", "執行基準測試",
    "可重現的公開裝櫃基準", "電視與顯示器，須直立", "顯示器外箱",
    "原清單未提供門洞尺寸。此處假設門洞與櫃內截面相同，請核對實際門洞。"),
  en: labels(
    "Low diversity", "High diversity", "Extreme cases", "Random mix", "Carton types",
    "Rods and filler cartons", "Stacked flat panels", "Payload stress test", "Kit integrity", "Carton taller than doorway",
    "Passed", "Failed", "Case", "Category", "Loaded / requested", "Volume utilization", "Independent check", "Run benchmarks",
    "Reproducible public loading benchmark", "TVs and monitors, upright only", "Display carton",
    "The source omitted door dimensions. The model assumes a full-width, full-height opening. Confirm the actual opening."),
  ja: labels(
    "箱の種類が少ない", "箱の種類が多い", "極端な条件", "ランダム混載", "箱の種類数",
    "長尺棒と隙間を埋める箱", "大型薄板の積み重ね", "積載重量の上限試験", "セットの完全性", "開口部より高い箱",
    "合格", "不合格", "試験例", "分類", "積載数 / 必要数", "容積利用率", "独立検証", "ベンチマークを実行",
    "再現可能な公開積載ベンチマーク", "テレビとモニター、縦積みのみ", "モニター用外箱",
    "元の明細に扉の寸法がないため、開口部の幅と高さをコンテナ内寸と同じと仮定しています。実際の寸法をご確認ください。"),
  ko: labels(
    "상자 유형이 적음", "상자 유형이 많음", "극한 조건", "무작위 혼재", "상자 유형 수",
    "긴 봉과 틈새를 채우는 상자", "얇은 대형 판재 적층", "최대 적재 중량 시험", "세트 구성 확인", "출입구보다 높은 상자",
    "통과", "실패", "시험 사례", "분류", "적재 수량 / 요청 수량", "부피 활용률", "독립 검증", "벤치마크 실행",
    "재현 가능한 공개 적재 벤치마크", "TV 및 모니터, 세워서만 적재", "모니터 포장 상자",
    "원본 명세서에 출입구 치수가 없어 컨테이너 내부 폭과 높이를 적용했습니다. 실제 출입구 치수를 확인하세요."),
  de: labels(
    "Geringe Vielfalt", "Hohe Vielfalt", "Extremfälle", "Zufallsmischung", "Kartontypen",
    "Stangen und Füllkartons", "Gestapelte Flachplatten", "Nutzlasttest", "Vollständigkeit der Sets", "Karton höher als Türöffnung",
    "Bestanden", "Nicht bestanden", "Testfall", "Kategorie", "Geladen / benötigt", "Volumenauslastung", "Unabhängige Prüfung", "Testreihe starten",
    "Öffentlich reproduzierbarer Beladungstest", "Fernseher und Monitore, nur aufrecht", "Monitorkarton",
    "Die Quelle nennt keine Türmaße. Das Modell nimmt die volle Innenbreite und Innenhöhe an. Tatsächliche Türöffnung prüfen."),
  fr: labels(
    "Faible diversité", "Forte diversité", "Cas extrêmes", "Mélange aléatoire", "Types de cartons",
    "Barres et cartons de remplissage", "Empilage de panneaux plats", "Essai de charge utile", "Intégrité des ensembles", "Carton plus haut que la porte",
    "Réussi", "Échec", "Cas", "Catégorie", "Chargé / demandé", "Utilisation du volume", "Vérification indépendante", "Lancer les essais",
    "Essai de chargement public et reproductible", "Téléviseurs et écrans, à la verticale uniquement", "Carton pour écran",
    "La source ne précise pas les dimensions de la porte. Le modèle reprend la largeur et la hauteur intérieures. Vérifiez l’ouverture réelle."),
  es: labels(
    "Poca diversidad", "Gran diversidad", "Casos extremos", "Mezcla aleatoria", "Tipos de cajas",
    "Barras y cajas de relleno", "Paneles planos apilados", "Prueba de carga útil", "Integridad de los juegos", "Caja más alta que la puerta",
    "Aprobado", "No aprobado", "Caso", "Categoría", "Cargadas / solicitadas", "Uso del volumen", "Verificación independiente", "Ejecutar pruebas",
    "Prueba pública de carga reproducible", "Televisores y monitores, solo en vertical", "Caja para monitor",
    "La fuente no indica las dimensiones de la puerta. Se usan el ancho y la altura interiores. Verifique la abertura real."),
  pt: labels(
    "Baixa diversidade", "Alta diversidade", "Casos extremos", "Mistura aleatória", "Tipos de caixas",
    "Barras e caixas de preenchimento", "Painéis planos empilhados", "Teste de carga útil", "Integridade dos conjuntos", "Caixa mais alta que a porta",
    "Aprovado", "Reprovado", "Caso", "Categoria", "Carregadas / solicitadas", "Aproveitamento do volume", "Verificação independente", "Executar testes",
    "Teste público de carregamento reproduzível", "Televisores e monitores, somente na vertical", "Caixa de monitor",
    "A fonte não informa as dimensões da porta. O modelo usa a largura e a altura internas. Confira a abertura real."),
  it: labels(
    "Bassa varietà", "Alta varietà", "Casi estremi", "Carico misto casuale", "Tipi di scatole",
    "Barre e scatole di riempimento", "Pannelli piatti impilati", "Prova del carico utile", "Completezza dei kit", "Scatola più alta della porta",
    "Superato", "Non superato", "Caso", "Categoria", "Caricate / richieste", "Utilizzo del volume", "Verifica indipendente", "Avvia prove",
    "Prova pubblica e riproducibile di carico", "Televisori e monitor, solo in verticale", "Scatola per monitor",
    "La fonte non indica le dimensioni della porta. Il modello usa la larghezza e l’altezza interne. Verificare l’apertura effettiva."),
  nl: labels(
    "Weinig variatie", "Veel variatie", "Extreme gevallen", "Willekeurige mix", "Soorten dozen",
    "Stangen en opvuldozen", "Gestapelde vlakke panelen", "Test van het laadvermogen", "Volledigheid van sets", "Doos hoger dan de deuropening",
    "Geslaagd", "Mislukt", "Testgeval", "Categorie", "Geladen / gevraagd", "Volumebenutting", "Onafhankelijke controle", "Tests uitvoeren",
    "Openbare reproduceerbare laadtest", "Televisies en monitoren, alleen rechtop", "Monitordoos",
    "De bron vermeldt geen deurmaten. Het model gebruikt de volledige binnenbreedte en binnenhoogte. Controleer de werkelijke deuropening."),
  pl: labels(
    "Mała różnorodność", "Duża różnorodność", "Przypadki skrajne", "Losowy ładunek mieszany", "Typy kartonów",
    "Pręty i kartony wypełniające", "Stos płaskich płyt", "Test ładowności", "Kompletność zestawów", "Karton wyższy niż otwór drzwiowy",
    "Zaliczono", "Nie zaliczono", "Przypadek", "Kategoria", "Załadowano / wymagane", "Wykorzystanie objętości", "Niezależna kontrola", "Uruchom testy",
    "Publiczny, powtarzalny test załadunku", "Telewizory i monitory, tylko pionowo", "Karton na monitor",
    "Źródło nie podaje wymiarów drzwi. Przyjęto wewnętrzną szerokość i wysokość kontenera. Sprawdź rzeczywiste wymiary otworu."),
  ru: labels(
    "Мало типоразмеров", "Много типоразмеров", "Предельные случаи", "Случайный смешанный груз", "Типы коробок",
    "Стержни и коробки для заполнения пустот", "Штабель плоских панелей", "Проверка грузоподъёмности", "Полнота комплектов", "Коробка выше дверного проёма",
    "Пройдено", "Не пройдено", "Пример", "Категория", "Загружено / требуется", "Использование объёма", "Независимая проверка", "Запустить тесты",
    "Публичный воспроизводимый тест загрузки", "Телевизоры и мониторы, только вертикально", "Коробка для монитора",
    "В источнике нет размеров двери. В модели приняты внутренняя ширина и высота контейнера. Уточните фактические размеры проёма."),
  ar: labels(
    "تنوع منخفض", "تنوع مرتفع", "حالات قصوى", "حمولة مختلطة عشوائية", "أنواع الصناديق",
    "قضبان وصناديق لملء الفراغات", "ألواح مسطحة مكدسة", "اختبار حد الحمولة", "اكتمال الأطقم", "صندوق أعلى من فتحة الباب",
    "اجتاز الاختبار", "لم يجتز الاختبار", "الحالة", "الفئة", "المحمّل / المطلوب", "استغلال الحجم", "تحقق مستقل", "تشغيل الاختبارات",
    "اختبار تحميل عام قابل للتكرار", "أجهزة تلفاز وشاشات، بوضع قائم فقط", "صندوق شاشة",
    "لم يحدد المصدر أبعاد الباب. يفترض النموذج أن عرض الفتحة وارتفاعها يساويان العرض والارتفاع الداخليين. تحقّق من أبعاد الفتحة الفعلية."),
} satisfies Record<UiLanguage, Labels>;

export function benchmarkTitle(row: Pick<BenchmarkRunRow, "id" | "suite" | "title">, language: UiLanguage) {
  const label = BENCHMARK_LABELS[language];
  const br = /^br(\d+)-(\d+)types$/.exec(row.id);
  if (br) return `BR${br[1]} · ${label.types} ${br[2]}`;
  const random = /^rnd-(\d+)$/.exec(row.id);
  if (random) {
    const types = /(\d+) SKU/.exec(row.title);
    return `${label.random} #${Number(random[1])}${types ? " · " + types[1] + " SKU" : ""}`;
  }
  switch (row.id) {
    case "ext-long-rods": return label.rods + " · 4800 mm";
    case "ext-flat-sheets": return label.panels + " · 2000 × 1100 × 45 mm";
    case "ext-heavy-payload": return label.payload + " · 950 kg × 40 > 28 t";
    case "ext-kit-atomic": return label.kits + " · 1:2:3";
    case "ext-door-clearance": return label.door + " · 2180 mm > 2100 mm";
    default: return label[row.suite] + " · " + row.id;
  }
}

// Keep the stable case, suite and strategy identifiers for downstream comparisons.
export function localizedBenchmarkSummary(summary: BenchmarkSuiteSummary, language: UiLanguage): BenchmarkSuiteSummary {
  return {...summary, rows: summary.rows.map(row => ({...row, title: benchmarkTitle(row, language)}))};
}

export function localizedPublicScenario(scenario: CompetitorBenchmarkScenario, language: UiLanguage, version: string) {
  if (scenario.scenarioId !== "cargofit-public-std-01" || scenario.container.id !== "custom-case-tv") return scenario;
  const label = BENCHMARK_LABELS[language];
  return {
    ...scenario,
    title: label.upright,
    notes: `${label.scenario} · CargoFit v${version}`,
    container: {...scenario.container, name: "40HQ", specificationNote: label.openingNote},
    products: scenario.products.map(product => ({
      ...product, name: product.name.replace(/^Display carton (\d+)$/, label.display + " $1"),
    })),
  };
}

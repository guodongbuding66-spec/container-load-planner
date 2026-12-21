import type { UiLanguage } from "./language";

const textKeys = [
  "overview", "cases", "tools", "integrations", "pricing", "benchmarks", "help", "menu", "navigation", "language", "open",
  "productName", "tagline", "product", "workbench", "calculators", "crew", "industry", "enterprise", "privacy", "api", "limits", "faq", "version", "engine",
] as const;
export type PublicSiteCopyKey = typeof textKeys[number];
type TextFor<Keys extends readonly string[]> = { [Index in keyof Keys]: string };
type PublicSiteRow = TextFor<typeof textKeys>;
type PublicSiteText = Readonly<Record<PublicSiteCopyKey, string>>;
function byKey(...values: PublicSiteRow): PublicSiteText {
  return Object.fromEntries(textKeys.map((key, index) => [key, values[index]])) as PublicSiteText;
}

export const PUBLIC_SITE_COPY = {
  zh: byKey(
    "产品首页", "行业案例", "免费工具", "企业集成", "服务方案", "公开基准", "教程帮助", "导航", "主导航", "界面语言", "免费开始装柜",
    "装柜智算", "面向外贸业务、跟单、包装工程与仓库现场的 3D 装柜、打托、CAD 自由调整与单证协同平台。",
    "产品与工作台", "3D 装柜工作台", "12 个免费外贸工具", "现场扫码装柜页", "行业可复算案例", "企业与验证", "服务方案与隐私模式",
    "企业集成 · API / SDK / MCP", "公开基准与边界说明", "新手教程与常见问题", "版本", "算法引擎"),
  "zh-TW": byKey(
    "產品首頁", "產業案例", "免費工具", "企業整合", "服務方案", "公開基準", "教學與說明", "選單", "主要導覽", "介面語言", "免費開始裝櫃",
    "裝櫃智算", "提供 3D 裝櫃規劃、棧板配置、CAD 手動調整與倉庫交接。",
    "產品與工作台", "3D 裝櫃工作台", "12 個免費外貿工具", "現場掃碼裝櫃頁", "可重算的產業案例", "企業與驗證", "服務方案與隱私模式",
    "企業整合 · API / SDK / MCP", "公開基準與適用限制", "入門教學與常見問題", "版本", "演算法引擎"),
  en: byKey(
    "Overview", "Cases", "Free Tools", "Integrations", "Pricing", "Benchmarks", "Help", "Menu", "Primary navigation", "Interface language", "Open Workbench",
    "Container Load Planner", "3D container load planning, pallet engineering, CAD manual layout, and warehouse handover.",
    "Product", "3D Loading Workbench", "12 Free Trade Calculators", "Field Crew Mobile", "Reproducible Industry Cases", "Enterprise & Verification", "Pricing & Local Privacy",
    "Enterprise Integrations", "Public Benchmarks & Limits", "Guides & FAQ", "Version", "Engine"),
  de: byKey(
    "Übersicht", "Praxisfälle", "Kostenlose Werkzeuge", "Integrationen", "Tarife", "Vergleichstests", "Hilfe", "Menü", "Hauptnavigation", "Oberflächensprache", "Arbeitsbereich öffnen",
    "Container-Ladeplaner", "3D-Containerplanung, Palettierung, manuelle CAD-Anordnung und Übergabe ans Lager.",
    "Produkt und Arbeitsbereich", "3D-Ladearbeitsbereich", "12 kostenlose Außenhandelsrechner", "Mobilansicht fürs Ladeteam", "Nachrechenbare Praxisfälle", "Unternehmen und Prüfung", "Tarife und lokaler Datenschutz",
    "Unternehmensintegrationen", "Öffentliche Vergleichstests und Grenzen", "Anleitungen und häufige Fragen", "Version", "Rechenkern"),
  fr: byKey(
    "Présentation", "Cas pratiques", "Outils gratuits", "Intégrations", "Tarifs", "Tests comparatifs", "Aide", "Menu", "Navigation principale", "Langue de l’interface", "Ouvrir l’espace de travail",
    "Planificateur de chargement", "Planification 3D du chargement, palettisation, disposition manuelle en CAO et transmission à l’entrepôt.",
    "Produit et espace de travail", "Espace de chargement 3D", "12 calculateurs gratuits pour l’export", "Vue mobile pour l’équipe de chargement", "Cas industriels reproductibles", "Entreprise et vérification", "Tarifs et confidentialité locale",
    "Intégrations d’entreprise", "Tests publics et limites", "Guides et questions fréquentes", "Version", "Moteur"),
  es: byKey(
    "Inicio", "Casos prácticos", "Herramientas gratuitas", "Integraciones", "Planes y precios", "Pruebas de referencia", "Ayuda", "Menú", "Navegación principal", "Idioma de la interfaz", "Abrir el planificador",
    "Planificador de carga", "Planificación 3D de contenedores, paletización, ajuste manual en CAD y entrega del plan al almacén.",
    "Producto y área de trabajo", "Área de carga 3D", "12 calculadoras gratuitas de comercio exterior", "Vista móvil para el equipo de carga", "Casos industriales reproducibles", "Empresas y verificación", "Planes y privacidad local",
    "Integraciones empresariales", "Pruebas públicas y límites", "Guías y preguntas frecuentes", "Versión", "Motor de cálculo"),
  pt: byKey(
    "Visão geral", "Casos práticos", "Ferramentas gratuitas", "Integrações", "Planos e preços", "Testes de referência", "Ajuda", "Menu", "Navegação principal", "Idioma da interface", "Abrir o planejador",
    "Planejador de carga", "Planejamento 3D de contêineres, paletização, arranjo manual em CAD e entrega do plano ao armazém.",
    "Produto e área de trabalho", "Área de carregamento 3D", "12 calculadoras gratuitas de comércio exterior", "Visualização móvel para a equipe de carga", "Casos industriais reproduzíveis", "Empresas e verificação", "Planos e privacidade local",
    "Integrações empresariais", "Testes públicos e limites", "Guias e perguntas frequentes", "Versão", "Motor de cálculo"),
  ja: byKey(
    "製品概要", "導入事例", "無料ツール", "システム連携", "料金プラン", "公開ベンチマーク", "ヘルプ", "メニュー", "メインナビゲーション", "表示言語", "作業画面を開く",
    "コンテナ積載プランナー", "コンテナの3D積載計画、パレット積み、CADでの手動配置、倉庫への作業引き継ぎを支援します。",
    "製品と作業画面", "3D積載作業画面", "無料の貿易計算ツール12種", "現場作業用モバイル画面", "再計算できる業界事例", "法人向け機能と検証", "料金プランとローカルプライバシー",
    "法人向けシステム連携", "公開ベンチマークと適用範囲", "ガイドとよくある質問", "バージョン", "計算エンジン"),
  ko: byKey(
    "제품 개요", "업종별 사례", "무료 도구", "시스템 연동", "요금제", "공개 성능 기준", "도움말", "메뉴", "기본 탐색 메뉴", "화면 언어", "작업 공간 열기",
    "컨테이너 적재 플래너", "3D 컨테이너 적재 계획, 팔레트 적재, CAD 수동 배치와 창고 인계를 지원합니다.",
    "제품 및 작업 공간", "3D 적재 작업 공간", "무료 무역 계산기 12종", "현장 작업자용 모바일 화면", "재계산 가능한 업종별 사례", "기업 기능 및 검증", "요금제 및 로컬 개인정보 보호",
    "기업 시스템 연동", "공개 성능 기준과 적용 범위", "사용 안내 및 자주 묻는 질문", "버전", "계산 엔진"),
  ar: byKey(
    "نظرة عامة", "دراسات حالة", "أدوات مجانية", "عمليات التكامل", "الخطط والأسعار", "اختبارات مرجعية", "المساعدة", "القائمة", "التنقل الرئيسي", "لغة الواجهة", "افتح مخطط التحميل",
    "مخطط تحميل الحاويات", "تخطيط ثلاثي الأبعاد لتحميل الحاويات، وترتيب البضائع على المنصات، وتعديل مواضعها يدويًا بأدوات التصميم، وتسليم الخطة للمستودع.",
    "المنتج ومساحة العمل", "مساحة عمل التحميل ثلاثي الأبعاد", "١٢ حاسبة مجانية للتجارة الخارجية", "عرض للهاتف لفريق التحميل", "حالات صناعية قابلة لإعادة الحساب", "المؤسسات والتحقق", "الخطط وحماية البيانات محليًا",
    "تكامل أنظمة المؤسسات", "الاختبارات المرجعية العامة وحدودها", "أدلة الاستخدام والأسئلة الشائعة", "الإصدار", "محرك الحساب"),
  ru: byKey(
    "Обзор", "Примеры", "Бесплатные инструменты", "Интеграции", "Тарифы", "Сравнительные тесты", "Помощь", "Меню", "Основная навигация", "Язык интерфейса", "Открыть планировщик",
    "Планировщик загрузки контейнеров", "Трёхмерное планирование загрузки контейнеров, укладка на паллеты, ручная раскладка в САПР и передача плана на склад.",
    "Продукт и рабочая область", "Трёхмерная рабочая область загрузки", "12 бесплатных калькуляторов для внешней торговли", "Мобильный экран для бригады", "Отраслевые примеры для повторного расчёта", "Для компаний и проверка", "Тарифы и локальная конфиденциальность",
    "Корпоративные интеграции", "Открытые тесты и ограничения", "Руководства и частые вопросы", "Версия", "Расчётный модуль"),
  it: byKey(
    "Panoramica", "Casi pratici", "Strumenti gratuiti", "Integrazioni", "Piani e prezzi", "Prove comparative", "Guida", "Menu", "Navigazione principale", "Lingua dell’interfaccia", "Apri il pianificatore",
    "Pianificatore di carico", "Pianificazione 3D dei container, pallettizzazione, disposizione manuale in CAD e consegna del piano al magazzino.",
    "Prodotto e area di lavoro", "Area di carico 3D", "12 calcolatori gratuiti per il commercio estero", "Vista mobile per la squadra di carico", "Casi industriali riproducibili", "Aziende e verifica", "Piani e riservatezza locale",
    "Integrazioni aziendali", "Prove pubbliche e limiti", "Guide e domande frequenti", "Versione", "Motore di calcolo"),
  pl: byKey(
    "Przegląd", "Przykłady", "Bezpłatne narzędzia", "Integracje", "Plany i ceny", "Testy porównawcze", "Pomoc", "Menu", "Nawigacja główna", "Język interfejsu", "Otwórz planer",
    "Planer załadunku kontenerów", "Planowanie załadunku 3D, układanie na paletach, ręczne ustawianie w CAD i przekazywanie planu do magazynu.",
    "Produkt i obszar roboczy", "Obszar załadunku 3D", "12 bezpłatnych kalkulatorów handlu zagranicznego", "Widok mobilny dla zespołu załadunku", "Przykłady branżowe do ponownego przeliczenia", "Firmy i weryfikacja", "Plany i lokalna ochrona danych",
    "Integracje firmowe", "Publiczne testy i ograniczenia", "Poradniki i częste pytania", "Wersja", "Silnik obliczeniowy"),
  nl: byKey(
    "Overzicht", "Praktijkvoorbeelden", "Gratis hulpmiddelen", "Integraties", "Abonnementen", "Vergelijkende tests", "Hulp", "Menu", "Hoofdnavigatie", "Interfacetaal", "Open de laadplanner",
    "Containerlaadplanner", "3D-containerplanning, palletisering, handmatige indeling in CAD en overdracht aan het magazijn.",
    "Product en werkruimte", "3D-laadwerkruimte", "12 gratis rekenhulpen voor buitenlandse handel", "Mobiele weergave voor het laadteam", "Herberekenbare praktijkvoorbeelden", "Bedrijven en verificatie", "Abonnementen en lokale privacy",
    "Bedrijfsintegraties", "Openbare tests en beperkingen", "Handleidingen en veelgestelde vragen", "Versie", "Rekenkern"),
} satisfies Record<UiLanguage, PublicSiteText>;

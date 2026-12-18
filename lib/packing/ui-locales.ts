import {UNIT_TRANSLATIONS} from "./ui-unit-locales.ts";

export type UiLanguage =
  | "zh"
  | "zh-TW"
  | "en"
  | "de"
  | "fr"
  | "es"
  | "pt"
  | "ja"
  | "ko"
  | "ar"
  | "ru"
  | "it"
  | "pl"
  | "nl";

export interface LanguageOption {
  code: UiLanguage;
  label: string;
  htmlLang: string;
  dir: "ltr" | "rtl";
  title: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: "zh", label: "简体中文", htmlLang: "zh-CN", dir: "ltr", title: "外贸装柜智算 · CargoFit" },
  { code: "zh-TW", label: "繁體中文", htmlLang: "zh-TW", dir: "ltr", title: "外貿裝櫃智算 · CargoFit" },
  { code: "en", label: "English", htmlLang: "en", dir: "ltr", title: "CargoFit | Container Load Planner" },
  { code: "de", label: "Deutsch", htmlLang: "de", dir: "ltr", title: "CargoFit | Container-Ladeplaner" },
  { code: "fr", label: "Français", htmlLang: "fr", dir: "ltr", title: "CargoFit | Planificateur de Chargement" },
  { code: "es", label: "Español", htmlLang: "es", dir: "ltr", title: "CargoFit | Planificador de Carga" },
  { code: "pt", label: "Português", htmlLang: "pt", dir: "ltr", title: "CargoFit | Planejador de Carga" },
  { code: "ja", label: "日本語", htmlLang: "ja", dir: "ltr", title: "CargoFit | コンテナ積載プランナー" },
  { code: "ko", label: "한국어", htmlLang: "ko", dir: "ltr", title: "CargoFit | 컨테이너 적재 플래너" },
  { code: "ar", label: "العربية", htmlLang: "ar", dir: "rtl", title: "CargoFit | مخطط تحميل الحاويات" },
  { code: "ru", label: "Русский", htmlLang: "ru", dir: "ltr", title: "CargoFit | Планировщик загрузки контейнеров" },
  { code: "it", label: "Italiano", htmlLang: "it", dir: "ltr", title: "CargoFit | Pianificatore Carico Container" },
  { code: "pl", label: "Polski", htmlLang: "pl", dir: "ltr", title: "CargoFit | Planer Załadunku Kontenerów" },
  { code: "nl", label: "Nederlands", htmlLang: "nl", dir: "ltr", title: "CargoFit | Container Laadplanner" },
] as const;

const VALID_LANGS = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

export function isUiLanguage(value: string | null | undefined): value is UiLanguage {
  return typeof value === "string" && VALID_LANGS.has(value);
}

export function getLanguageMeta(language: UiLanguage): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0];
}

type LegacySixLanguage = "es" | "de" | "fr" | "ja" | "ko" | "pt";
type ExtendedSixLanguage = "zh-TW" | "ar" | "ru" | "it" | "pl" | "nl";

/**
 * Multi-language dictionary keyed by canonical English UI strings.
 * Any string not explicitly listed here cleanly falls back to English (never leaks Chinese).
 */
const TRANSLATIONS: Record<string, Record<LegacySixLanguage, string>> = {
  // Pallet playback (v4.1.18)
  "{0} pallets": {"de": "{0} Paletten", "fr": "{0} palettes", "es": "{0} palés", "pt": "{0} paletes", "ja": "{0} パレット", "ko": "팔레트 {0}개"},
  "Full pallets {0} / {1}": {"de": "Vollpaletten {0} / {1}", "fr": "Palettes complètes {0} / {1}", "es": "Palés completos {0} / {1}", "pt": "Paletes completos {0} / {1}", "ja": "パレット単位 {0} / {1}", "ko": "전체 팔레트 {0} / {1}"},
  "Pallet loading · {0} / {1} cartons · {2}% · interior → door": {"de": "Palettenverladung · {0} / {1} Kartons · {2}% · Innenraum → Tür", "fr": "Chargement par palette · {0} / {1} cartons · {2}% · intérieur → porte", "es": "Carga por palés · {0} / {1} cajas · {2}% · interior → puerta", "pt": "Carga por paletes · {0} / {1} caixas · {2}% · interior → porta", "ja": "パレット積載 · {0} / {1} 箱 · {2}% · 奥 → ドア", "ko": "팔레트 적재 · {0} / {1} 상자 · {2}% · 내부 → 문"},
  "Current pallet {0} / {1}": {"de": "Aktuelle Palette {0} / {1}", "fr": "Palette actuelle {0} / {1}", "es": "Palé actual {0} / {1}", "pt": "Palete atual {0} / {1}", "ja": "現在のパレット {0} / {1}", "ko": "현재 팔레트 {0} / {1}"},
  "{0} cartons on this pallet": {"de": "{0} Kartons auf dieser Palette", "fr": "{0} cartons sur cette palette", "es": "{0} cajas en este palé", "pt": "{0} caixas neste palete", "ja": "このパレットに {0} 箱", "ko": "이 팔레트에 상자 {0}개"},
  "Pallet coordinates {0} / {1} / {2} mm · {3} cartons total": {"de": "Palettenkoordinaten {0} / {1} / {2} mm · {3} Kartons gesamt", "fr": "Coordonnées de la palette {0} / {1} / {2} mm · {3} cartons au total", "es": "Coordenadas del palé {0} / {1} / {2} mm · {3} cajas en total", "pt": "Coordenadas do palete {0} / {1} / {2} mm · {3} caixas no total", "ja": "パレット座標 {0} / {1} / {2} mm · 累計 {3} 箱", "ko": "팔레트 좌표 {0} / {1} / {2} mm · 누적 상자 {3}개"},
  "Loose carton loading · carton {0}": {"de": "Einzelkartonverladung · Karton {0}", "fr": "Chargement hors palette · carton {0}", "es": "Carga de cajas sueltas · caja {0}", "pt": "Carga de caixas soltas · caixa {0}", "ja": "バラ積み · 箱 {0}", "ko": "낱상자 적재 · 상자 {0}"},
  "Coordinates {0} / {1} / {2} mm": {"de": "Koordinaten {0} / {1} / {2} mm", "fr": "Coordonnées {0} / {1} / {2} mm", "es": "Coordenadas {0} / {1} / {2} mm", "pt": "Coordenadas {0} / {1} / {2} mm", "ja": "座標 {0} / {1} / {2} mm", "ko": "좌표 {0} / {1} / {2} mm"},
  // Command actions (v4.1.18)
  "Workbench": {"de": "Arbeitsbereich", "fr": "Espace de travail", "es": "Área de trabajo", "pt": "Área de trabalho", "ja": "ワークベンチ", "ko": "작업 공간"},
  "Quick": {"de": "Schnellaktionen", "fr": "Actions rapides", "es": "Acciones rápidas", "pt": "Ações rápidas", "ja": "クイック操作", "ko": "빠른 작업"},
  "Steps": {"de": "Schritte", "fr": "Étapes", "es": "Pasos", "pt": "Etapas", "ja": "手順", "ko": "단계"},
  "Tools": {"de": "Werkzeuge", "fr": "Outils", "es": "Herramientas", "pt": "Ferramentas", "ja": "ツール", "ko": "도구"},
  "Units": {"de": "Einheiten", "fr": "Unités", "es": "Unidades", "pt": "Unidades", "ja": "単位", "ko": "단위"},
  "Export": {"de": "Exportieren", "fr": "Exporter", "es": "Exportar", "pt": "Exportar", "ja": "エクスポート", "ko": "내보내기"},
  "Role: Quick Estimate (Simple 3-Step)": {"de": "Rolle: Schnellschätzung (3 Schritte)", "fr": "Rôle : estimation rapide (3 étapes)", "es": "Rol: estimación rápida (3 pasos)", "pt": "Perfil: estimativa rápida (3 etapas)", "ja": "役割：簡易見積もり（3 ステップ）", "ko": "역할: 빠른 견적(3단계)"},
  "Role: Pro Loading (Expert 7-Step)": {"de": "Rolle: Profi-Verladung (7 Schritte)", "fr": "Rôle : chargement expert (7 étapes)", "es": "Rol: carga profesional (7 pasos)", "pt": "Perfil: carregamento profissional (7 etapas)", "ja": "役割：専門積載（7 ステップ）", "ko": "역할: 전문 적재(7단계)"},
  "Role: Packaging Engineering (Step 2)": {"de": "Rolle: Verpackungstechnik (Schritt 2)", "fr": "Rôle : ingénierie d’emballage (étape 2)", "es": "Rol: ingeniería de embalaje (paso 2)", "pt": "Perfil: engenharia de embalagem (etapa 2)", "ja": "役割：梱包設計（ステップ 2）", "ko": "역할: 포장 설계(2단계)"},
  "Role: Field Execution (Step 7 Guide)": {"de": "Rolle: Lagerausführung (Anleitung Schritt 7)", "fr": "Rôle : exécution terrain (guide étape 7)", "es": "Rol: ejecución en almacén (guía paso 7)", "pt": "Perfil: operação no armazém (guia etapa 7)", "ja": "役割：現場作業（ステップ 7 ガイド）", "ko": "역할: 현장 작업(7단계 가이드)"},
  "Role: Enterprise Mgmt (ROI & Cost Audit)": {"de": "Rolle: Unternehmensverwaltung (ROI & Kostenprüfung)", "fr": "Rôle : gestion d’entreprise (ROI et audit des coûts)", "es": "Rol: gestión empresarial (ROI y auditoría de costes)", "pt": "Perfil: gestão empresarial (ROI e auditoria de custos)", "ja": "役割：企業管理（ROI・コスト監査）", "ko": "역할: 기업 관리(ROI 및 비용 감사)"},
  "Role: Developer Center (API / MCP / Integration)": {"de": "Rolle: Entwicklerzentrum (API / MCP / Integration)", "fr": "Rôle : espace développeur (API / MCP / intégration)", "es": "Rol: centro de desarrollo (API / MCP / integración)", "pt": "Perfil: centro de desenvolvimento (API / MCP / integração)", "ja": "役割：開発者センター（API / MCP / 統合）", "ko": "역할: 개발자 센터(API / MCP / 통합)"},
  "Go to Step 1: Container": {"de": "Zu Schritt 1: Container", "fr": "Aller à l’étape 1 : conteneur", "es": "Ir al paso 1: contenedor", "pt": "Ir à etapa 1: contêiner", "ja": "ステップ 1：コンテナへ", "ko": "1단계: 컨테이너로 이동"},
  "Go to Step 2: Packaging": {"de": "Zu Schritt 2: Verpackung", "fr": "Aller à l’étape 2 : emballage", "es": "Ir al paso 2: embalaje", "pt": "Ir à etapa 2: embalagem", "ja": "ステップ 2：梱包へ", "ko": "2단계: 포장으로 이동"},
  "Go to Step 3: Cargo": {"de": "Zu Schritt 3: Fracht", "fr": "Aller à l’étape 3 : marchandises", "es": "Ir al paso 3: mercancía", "pt": "Ir à etapa 3: carga", "ja": "ステップ 3：貨物へ", "ko": "3단계: 화물로 이동"},
  "Go to Step 7: Results": {"de": "Zu Schritt 7: Ergebnisse", "fr": "Aller à l’étape 7 : résultats", "es": "Ir al paso 7: resultados", "pt": "Ir à etapa 7: resultados", "ja": "ステップ 7：結果へ", "ko": "7단계: 결과로 이동"},
  "Open Space Library": {"de": "Laderaumbibliothek öffnen", "fr": "Ouvrir la bibliothèque de volumes de chargement", "es": "Abrir biblioteca de espacios de carga", "pt": "Abrir biblioteca de espaços de carga", "ja": "積載空間ライブラリを開く", "ko": "적재 공간 라이브러리 열기"},
  "Open Plan Tools & Benchmarks": {"de": "Planwerkzeuge und Benchmarks öffnen", "fr": "Ouvrir les outils de planification et les tests de référence", "es": "Abrir herramientas de planificación y pruebas de referencia", "pt": "Abrir ferramentas de planejamento e testes de referência", "ja": "プランツールとベンチマークを開く", "ko": "계획 도구 및 벤치마크 열기"},
  "Switch to Light Mode": {"de": "Zum hellen Modus wechseln", "fr": "Passer au mode clair", "es": "Cambiar al modo claro", "pt": "Mudar para o modo claro", "ja": "ライトモードに切り替え", "ko": "라이트 모드로 전환"},
  "Switch to Dark Mode": {"de": "Zum dunklen Modus wechseln", "fr": "Passer au mode sombre", "es": "Cambiar al modo oscuro", "pt": "Mudar para o modo escuro", "ja": "ダークモードに切り替え", "ko": "다크 모드로 전환"},
  "Switch to Expert 7-Step": {"de": "Zum Expertenmodus (7 Schritte) wechseln", "fr": "Passer au mode expert (7 étapes)", "es": "Cambiar al modo experto (7 pasos)", "pt": "Mudar para o modo especialista (7 etapas)", "ja": "専門モード（7 ステップ）に切り替え", "ko": "전문가 모드(7단계)로 전환"},
  "Switch to Simple 3-Step": {"de": "Zum einfachen Modus (3 Schritte) wechseln", "fr": "Passer au mode simple (3 étapes)", "es": "Cambiar al modo simple (3 pasos)", "pt": "Mudar para o modo simples (3 etapas)", "ja": "簡易モード（3 ステップ）に切り替え", "ko": "간편 모드(3단계)로 전환"},
  "Set Units: mm / kg": {"de": "Einheiten: mm / kg", "fr": "Unités : mm / kg", "es": "Unidades: mm / kg", "pt": "Unidades: mm / kg", "ja": "単位を設定：mm / kg", "ko": "단위 설정: mm / kg"},
  "Set Units: cm / kg": {"de": "Einheiten: cm / kg", "fr": "Unités : cm / kg", "es": "Unidades: cm / kg", "pt": "Unidades: cm / kg", "ja": "単位を設定：cm / kg", "ko": "단위 설정: cm / kg"},
  "Set Units: in / lb (Imperial)": {"de": "Imperiale Einheiten: in / lb", "fr": "Unités impériales : in / lb", "es": "Unidades imperiales: in / lb", "pt": "Unidades imperiais: in / lb", "ja": "ヤード・ポンド法：in / lb", "ko": "야드파운드법: in / lb"},
  "Export Plan JSON": {"de": "Plan als JSON exportieren", "fr": "Exporter le plan JSON", "es": "Exportar plan JSON", "pt": "Exportar plano JSON", "ja": "プランを JSON で出力", "ko": "계획 JSON 내보내기"},
  // Command palette shell (v4.1.15)
  "Command palette": {"es": "Paleta de comandos", "de": "Befehlspalette", "fr": "Palette de commandes", "ja": "コマンドパレット", "ko": "명령 팔레트", "pt": "Paleta de comandos"},
  "Search commands": {"es": "Buscar comandos", "de": "Befehle suchen", "fr": "Rechercher des commandes", "ja": "コマンドを検索", "ko": "명령 검색", "pt": "Pesquisar comandos"},
  "Search commands, steps, units, theme…": {"es": "Buscar comandos, pasos, unidades, tema…", "de": "Befehle, Schritte, Einheiten, Design suchen…", "fr": "Rechercher commandes, étapes, unités, thème…", "ja": "コマンド、手順、単位、テーマを検索…", "ko": "명령, 단계, 단위, 테마 검색…", "pt": "Pesquisar comandos, etapas, unidades, tema…"},
  "Close command palette": {"es": "Cerrar paleta de comandos", "de": "Befehlspalette schließen", "fr": "Fermer la palette de commandes", "ja": "コマンドパレットを閉じる", "ko": "명령 팔레트 닫기", "pt": "Fechar paleta de comandos"},
  "No matching commands.": {"es": "No hay comandos coincidentes.", "de": "Keine passenden Befehle.", "fr": "Aucune commande correspondante.", "ja": "一致するコマンドがありません。", "ko": "일치하는 명령이 없습니다.", "pt": "Nenhum comando correspondente."},
  "↑↓ Navigate · Enter Run · Esc Close": {"es": "↑↓ Navegar · Enter Ejecutar · Esc Cerrar", "de": "↑↓ Navigieren · Enter Ausführen · Esc Schließen", "fr": "↑↓ Naviguer · Entrée Exécuter · Échap Fermer", "ja": "↑↓ 選択 · Enter 実行 · Esc 閉じる", "ko": "↑↓ 이동 · Enter 실행 · Esc 닫기", "pt": "↑↓ Navegar · Enter Executar · Esc Fechar"},
  "Open command palette (Ctrl+K)": {"es": "Abrir paleta de comandos (Ctrl+K)", "de": "Befehlspalette öffnen (Ctrl+K)", "fr": "Ouvrir la palette de commandes (Ctrl+K)", "ja": "コマンドパレットを開く (Ctrl+K)", "ko": "명령 팔레트 열기 (Ctrl+K)", "pt": "Abrir paleta de comandos (Ctrl+K)"},
  // Brand & Topbar
  "CargoFit": { es: "CargoFit", de: "CargoFit", fr: "CargoFit", ja: "CargoFit", ko: "CargoFit", pt: "CargoFit" },
  "Draft saved locally": {
    es: "Borrador guardado", de: "Lokal gespeichert", fr: "Brouillon enregistré",
    ja: "ローカル保存済", ko: "로컬 저장됨", pt: "Rascunho salvo",
  },
  "Files & backups": {
    es: "Archivos", de: "Dateien", fr: "Fichiers",
    ja: "ファイル", ko: "파일/백업", pt: "Arquivos",
  },
  "Cloud account": {
    es: "Cuenta nube", de: "Cloud-Konto", fr: "Compte cloud",
    ja: "クラウド", ko: "클라우드", pt: "Conta nuvem",
  },
  "Plan tools": {
    es: "Herramientas", de: "Plan-Tools", fr: "Outils plan",
    ja: "プランツール", ko: "플랜 도구", pt: "Ferramentas",
  },
  "Other tools": {
    es: "Más", de: "Weitere", fr: "Autres",
    ja: "その他", ko: "기타 도구", pt: "Outros",
  },
  "Tutorials": {
    es: "Guías", de: "Anleitung", fr: "Tutoriels",
    ja: "ガイド", ko: "가이드", pt: "Tutoriais",
  },
  "Help": {
    es: "Ayuda", de: "Hilfe", fr: "Aide",
    ja: "ヘルプ", ko: "도움말", pt: "Ajuda",
  },
  "Help & contact": {
    es: "Ayuda y contacto", de: "Hilfe & Kontakt", fr: "Aide et contact",
    ja: "ヘルプ・連絡先", ko: "도움말 및 문의", pt: "Ajuda e contato",
  },
  "Display unit": {
    es: "Unidad de medida", de: "Maßeinheit", fr: "Unité d'affichage",
    ja: "表示単位", ko: "표시 단위", pt: "Unidade",
  },
  "Toggle dark mode": {
    es: "Cambiar modo oscuro", de: "Dunkelmodus umschalten", fr: "Basculer le mode sombre",
    ja: "ダークモード切替", ko: "다크 모드 전환", pt: "Alternar modo escuro",
  },

  // Wizard Steps (1-7)
  "Container": { es: "Contenedor", de: "Container", fr: "Conteneur", ja: "コンテナ", ko: "컨테이너", pt: "Contêiner" },
  "Packaging": { es: "Embalaje", de: "Paletten", fr: "Palettes", ja: "パレット", ko: "팔레트", pt: "Paletes" },
  "Cargo": { es: "Carga", de: "Fracht", fr: "Marchandise", ja: "貨物", ko: "화물", pt: "Carga" },
  "Layout": { es: "Disposición", de: "Layout", fr: "Disposition", ja: "配置", ko: "배치", pt: "Layout" },
  "Rules": { es: "Reglas", de: "Regeln", fr: "Règles", ja: "ルール", ko: "규칙", pt: "Regras" },
  "Review": { es: "Revisar", de: "Prüfen", fr: "Vérifier", ja: "確認", ko: "검토", pt: "Revisão" },
  "Results": { es: "Resultados", de: "Ergebnis", fr: "Résultats", ja: "結果", ko: "결과", pt: "Resultados" },
  "Inputs ready": {
    es: "Datos listos", de: "Eingaben bereit", fr: "Données prêtes",
    ja: "入力完了", ko: "입력 준비됨", pt: "Dados prontos",
  },
  "Back": { es: "Atrás", de: "Zurück", fr: "Retour", ja: "戻る", ko: "이전", pt: "Voltar" },
  "Next": { es: "Siguiente", de: "Weiter", fr: "Suivant", ja: "次へ", ko: "다음", pt: "Próximo" },
  "Close": { es: "Cerrar", de: "Schließen", fr: "Fermer", ja: "閉じる", ko: "닫기", pt: "Fechar" },
  "Cancel": { es: "Cancelar", de: "Abbrechen", fr: "Annuler", ja: "キャンセル", ko: "취소", pt: "Cancelar" },
  "Save": { es: "Guardar", de: "Speichern", fr: "Enregistrer", ja: "保存", ko: "저장", pt: "Salvar" },
  "Apply": { es: "Aplicar", de: "Anwenden", fr: "Appliquer", ja: "適用", ko: "적용", pt: "Aplicar" },
  "Delete": { es: "Eliminar", de: "Löschen", fr: "Supprimer", ja: "削除", ko: "삭제", pt: "Excluir" },
  "Calculate plan": {
    es: "Calcular carga", de: "Ladeplan berechnen", fr: "Calculer le plan",
    ja: "積載を計算", ko: "적재 계산", pt: "Calcular carga",
  },
  "Calculate loading": {
    es: "Calcular carga", de: "Beladung berechnen", fr: "Calculer le chargement",
    ja: "積載プランを計算", ko: "적재 계획 계산", pt: "Calcular carregamento",
  },
  "Calculate pallets": {
    es: "Calcular palets", de: "Paletten berechnen", fr: "Calculer les palettes",
    ja: "パレットを計算", ko: "팔레트 계산", pt: "Calcular paletes",
  },

  // Step 1: Container & Loading Method
  "Choose a container and loading method": {
    es: "Elige un contenedor y el método de carga",
    de: "Container und Beladungsmethode wählen",
    fr: "Choisissez un conteneur et une méthode de chargement",
    ja: "コンテナと積載方式を選択",
    ko: "컨테이너 및 적재 방식 선택",
    pt: "Escolha um contêiner e o método de carga",
  },
  "Select a container or vehicle and choose how to prepare the cargo.": {
    es: "Selecciona un contenedor o vehículo y define cómo preparar la carga.",
    de: "Wählen Sie einen Container oder ein Fahrzeug und die Vorbereitungsart.",
    fr: "Sélectionnez un conteneur ou véhicule et le mode de préparation.",
    ja: "コンテナまたは車両を選び、貨物の積載方法を指定します。",
    ko: "컨테이너 또는 차량을 선택하고 화물 적재 방식을 지정하세요.",
    pt: "Selecione um contêiner ou veículo e escolha como preparar a carga.",
  },
  "Container or vehicle": {
    es: "Contenedor o vehículo", de: "Container / Fahrzeug", fr: "Conteneur ou véhicule",
    ja: "コンテナ・車両", ko: "컨테이너 또는 차량", pt: "Contêiner ou veículo",
  },
  "Space library": {
    es: "Biblioteca", de: "Bibliothek", fr: "Bibliothèque",
    ja: "スペース一覧", ko: "규격 라이브러리", pt: "Biblioteca",
  },
  "Space preset": {
    es: "Tipo predefinido", de: "Standard-Typ", fr: "Modèle prédéfini",
    ja: "コンテナ規格", ko: "컨테이너 규격", pt: "Modelo padrão",
  },
  "Interior, door and payload": {
    es: "Interior, puerta y carga útil", de: "Innenmaße, Tür & Nutzlast", fr: "Intérieur, porte et charge utile",
    ja: "内寸・ドア・最大積載量", ko: "내부 치수, 도어 및 최대 하중", pt: "Interior, porta e carga útil",
  },
  "How will you load the cargo?": {
    es: "¿Cómo cargarás la mercancía?", de: "Wie wird die Fracht geladen?", fr: "Comment charger la marchandise ?",
    ja: "貨物の積載方式", ko: "화물 적재 방식 선택", pt: "Como carregar a mercadoria?",
  },
  "Palletize then load": {
    es: "Paletizar y cargar", de: "Palettieren & laden", fr: "Palettiser puis charger",
    ja: "パレット積載後にコンテナ投入", ko: "팔레트 적재 후 컨테이너 선적", pt: "Paletizar e carregar",
  },
  "Palletize all cargo or mix pallets with selected loose cartons": {
    es: "Paletiza toda la carga o mezcla palets con cajas sueltas seleccionadas",
    de: "Alles palettieren oder Paletten mit ausgewählten losen Kartons mischen",
    fr: "Palettisez tout ou mixez palettes et cartons en vrac",
    ja: "全貨物をパレット化、またはパレットとバラ積みを混載",
    ko: "전체 팔레트화 또는 팔레트와 일부 벌크 박스 혼적",
    pt: "Paletize toda a carga ou misture paletes com caixas soltas",
  },
  "Load loose cartons": {
    es: "Cargar cajas sueltas", de: "Lose Kartons laden", fr: "Charger en vrac",
    ja: "バラ積み（直接積載）", ko: "벌크 적재 (직접 선적)", pt: "Carregar caixas soltas",
  },
  "Place ordered cartons directly in the container": {
    es: "Coloca las cajas directamente en el contenedor",
    de: "Kartons direkt im Container platzieren",
    fr: "Placez les cartons directement dans le conteneur",
    ja: "カートンをコンテナへ直接配置します",
    ko: "주문 박스를 컨테이너에 직접 적재합니다",
    pt: "Coloque as caixas diretamente no contêiner",
  },
  "Palletize only": {
    es: "Solo paletizar", de: "Nur palettieren", fr: "Palettiser uniquement",
    ja: "パレット積載のみ", ko: "팔레트 적재만", pt: "Apenas paletizar",
  },
  "Plan pallet contents and total units": {
    es: "Planifica el contenido y total de palets",
    de: "Paletteninhalt und Gesamtanzahl planen",
    fr: "Planifiez le contenu et le nombre de palettes",
    ja: "パレット内の配置と総パレット数を計算",
    ko: "팔레트 구성 및 총 팔레트 수량 계획",
    pt: "Planeje o conteúdo e o total de paletes",
  },
  "Single-product capacity": {
    es: "Capacidad de un producto", de: "Einzelprodukt-Kapazität", fr: "Capacité mono-produit",
    ja: "単品最大積載数", ko: "단일 품목 최대 적재", pt: "Capacidade de produto único",
  },
  "Estimate capacity for one product": {
    es: "Calcula el máximo para un solo SKU",
    de: "Maximale Menge für ein Produkt schätzen",
    fr: "Estimez la capacité maximale pour un seul produit",
    ja: "1品目の最大積載可能数を試算",
    ko: "단일 품목의 최대 적재 수량 산출",
    pt: "Estime a capacidade máxima de um produto",
  },
  "Obstacles, accessories and weight distribution": {
    es: "Obstáculos, accesorios y reparto de peso",
    de: "Hindernisse, Zubehör & Gewichtsverteilung",
    fr: "Obstacles, accessoires et répartition du poids",
    ja: "障害物・付属品・重量配分",
    ko: "장애물, 부속품 및 하중 배분",
    pt: "Obstáculos, acessórios e distribuição de peso",
  },
  "Physical model": { es: "Modelo 3D", de: "3D-Modell", fr: "Modèle 3D", ja: "立体モデル", ko: "실물 모델", pt: "Modelo 3D" },
  "Wireframe": { es: "Alambre", de: "Drahtgitter", fr: "Filaire", ja: "ワイヤー", ko: "와이어프레임", pt: "Arame" },
  "Dimensions": { es: "Cotas", de: "Maße", fr: "Dimensions", ja: "寸法", ko: "치수", pt: "Dimensões" },
  "Transparency": { es: "Opacidad", de: "Transparenz", fr: "Transparence", ja: "透過", ko: "투명도", pt: "Transparência" },
  "Rear Door Safety Clearance (mm)": {
    es: "Holgura puerta trasera (mm)", de: "Tür-Sicherheitsabstand (mm)", fr: "Marge porte arrière (mm)",
    ja: "ドア側安全クリアランス (mm)", ko: "후면 도어 안전 여유 (mm)", pt: "Folga de porta traseira (mm)",
  },
  "Road Weight Limit Preset": {
    es: "Límite de peso en carretera", de: "Straßengewichtsgrenze", fr: "Limite de poids routier",
    ja: "道路重量制限プリセット", ko: "도로 중량 제한 프리셋", pt: "Limite de peso rodoviário",
  },

  // Step 2: Packaging
  "Choose pallet or packaging setup": {
    es: "Configura palets o embalaje", de: "Paletten- & Verpackungs-Setup", fr: "Configurer les palettes et emballages",
    ja: "パレット・梱包仕様の設定", ko: "팔레트 및 포장 설정", pt: "Configurar paletes ou embalagem",
  },
  "Pallet length": { es: "Largo palet", de: "Palettenlänge", fr: "Longueur palette", ja: "パレット長", ko: "팔레트 길이", pt: "Compr. palete" },
  "Pallet width": { es: "Ancho palet", de: "Palettenbreite", fr: "Largeur palette", ja: "パレット幅", ko: "팔레트 너비", pt: "Largura palete" },
  "Base height": { es: "Altura base", de: "Basishöhe", fr: "Hauteur base", ja: "ベース高", ko: "베이스 높이", pt: "Altura base" },
  "Pallet tare": { es: "Tara palet", de: "Palettentara", fr: "Tare palette", ja: "パレット自重", ko: "팔레트 자중", pt: "Tara palete" },
  "Payload per pallet": { es: "Carga por palet", de: "Traglast/Palette", fr: "Charge/palette", ja: "最大積載/パレット", ko: "팔레트당 하중", pt: "Carga por palete" },
  "Pallet count": { es: "Nº palets", de: "Palettenanzahl", fr: "Nb palettes", ja: "パレット数", ko: "팔레트 수량", pt: "Qtd. paletes" },
  "Pallet gap": { es: "Espacio palet", de: "Palettenabstand", fr: "Écart palette", ja: "パレット間隔", ko: "팔레트 간격", pt: "Espaço palete" },
  "Cargo height above deck": {
    es: "Altura carga sobre palet", de: "Ladehöhe über Palette", fr: "Hauteur charge sur palette",
    ja: "パレット上貨物高さ上限", ko: "팔레트 위 화물 높이 제한", pt: "Altura da carga no palete",
  },
  "Floor pallet pattern": {
    es: "Patrón de palets en suelo", de: "Boden-Palettenmuster", fr: "Disposition des palettes",
    ja: "床面パレット配置方式", ko: "바닥 팔레트 배치 패턴", pt: "Padrão de paletes no piso",
  },
  "Pinwheel (Interlocking 90°)": {
    es: "Molinete (90° entrelazado)", de: "Windrad (90° verzahnt)", fr: "Moulinet (90° imbriqué)",
    ja: "ピンホイール（90°交互配置）", ko: "핀휠 (90° 교차 배치)", pt: "Catavento (90° alternado)",
  },

  // Step 3: Cargo & Smart Paste
  "Enter cargo": { es: "Ingresar carga", de: "Fracht eingeben", fr: "Saisir la marchandise", ja: "貨物を入力", ko: "화물 입력", pt: "Inserir carga" },
  "Add SKU": { es: "Añadir SKU", de: "SKU hinzufügen", fr: "Ajouter SKU", ja: "SKU追加", ko: "SKU 추가", pt: "Adicionar SKU" },
  "Color": { es: "Color", de: "Farbe", fr: "Couleur", ja: "色", ko: "색상", pt: "Cor" },
  "Settings": { es: "Ajustes", de: "Optionen", fr: "Réglages", ja: "設定", ko: "설정", pt: "Ajustes" },
  "SKU / Name": { es: "SKU / Nombre", de: "SKU / Name", fr: "SKU / Nom", ja: "SKU / 品名", ko: "SKU / 품명", pt: "SKU / Nome" },
  "Length": { es: "Largo", de: "Länge", fr: "Longueur", ja: "長さ", ko: "길이", pt: "Compr." },
  "Width": { es: "Ancho", de: "Breite", fr: "Largeur", ja: "幅", ko: "너비", pt: "Largura" },
  "Height": { es: "Alto", de: "Höhe", fr: "Hauteur", ja: "高さ", ko: "높이", pt: "Altura" },
  "Weight": { es: "Peso", de: "Gewicht", fr: "Poids", ja: "重量", ko: "중량", pt: "Peso" },
  "Quantity": { es: "Cant.", de: "Menge", fr: "Qté", ja: "数量", ko: "수량", pt: "Qtd." },
  "Gross weight": { es: "Peso bruto", de: "Bruttogewicht", fr: "Poids brut", ja: "総重量", ko: "총중량", pt: "Peso bruto" },
  "Required boxes": { es: "Cajas requeridas", de: "Benötigte Kartons", fr: "Cartons requis", ja: "必要箱数", ko: "필요 박스", pt: "Caixas necessárias" },
  "Orientation": { es: "Orientación", de: "Ausrichtung", fr: "Orientation", ja: "向き", ko: "회전", pt: "Orientação" },
  "Priority": { es: "Prioridad", de: "Priorität", fr: "Priorité", ja: "優先度", ko: "우선순위", pt: "Prioridade" },
  "Floor only": { es: "Solo suelo", de: "Nur Boden", fr: "Sol uniquement", ja: "底面のみ", ko: "바닥 전용", pt: "Apenas piso" },
  "Import CSV / Excel": {
    es: "Importar CSV / Excel", de: "CSV / Excel importieren", fr: "Importer CSV / Excel",
    ja: "CSV / Excel 取込", ko: "CSV / Excel 가져오기", pt: "Importar CSV / Excel",
  },
  "Excel template": {
    es: "Plantilla Excel", de: "Excel-Vorlage", fr: "Modèle Excel",
    ja: "Excelテンプレート", ko: "Excel 템플릿", pt: "Modelo Excel",
  },
  "Smart Paste & File Import (Excel / CSV / WeChat)": {
    es: "Pegado Inteligente e Importación (Excel / CSV)",
    de: "Smart-Einfügen & Datei-Import (Excel / CSV)",
    fr: "Collage Intelligent & Import (Excel / CSV)",
    ja: "スマート貼付・ファイル取込 (Excel / CSV)",
    ko: "스마트 붙여넣기 및 파일 가져오기 (Excel / CSV)",
    pt: "Colagem Inteligente e Importação (Excel / CSV)",
  },
  "Drop .xlsx / .csv here, or click to select file": {
    es: "Arrastra .xlsx / .csv aquí o haz clic para seleccionar",
    de: ".xlsx / .csv hierher ziehen oder Datei auswählen",
    fr: "Déposez .xlsx / .csv ici ou cliquez pour choisir",
    ja: ".xlsx / .csv をドロップ、またはクリックして選択",
    ko: ".xlsx / .csv 파일을 드래그하거나 클릭하여 선택",
    pt: "Arraste .xlsx / .csv aqui ou clique para selecionar",
  },
  "Replace existing list": {
    es: "Reemplazar lista actual", de: "Aktuelle Liste ersetzen", fr: "Remplacer la liste",
    ja: "既存リストを置換", ko: "기존 목록 대체", pt: "Substituir lista atual",
  },
  "Append as new rows": {
    es: "Añadir como nuevas filas", de: "Als neue Zeilen anhängen", fr: "Ajouter à la suite",
    ja: "新規行として追加", ko: "새 행으로 추가", pt: "Adicionar como novas linhas",
  },
  "Confirm Import": {
    es: "Confirmar importación", de: "Import bestätigen", fr: "Confirmer l'import",
    ja: "インポート確定", ko: "가져오기 확인", pt: "Confirmar importação",
  },
  "Clear": { es: "Limpiar", de: "Leeren", fr: "Effacer", ja: "クリア", ko: "지우기", pt: "Limpar" },
  "Dimension unit": { es: "Unidad de dimensión", de: "Längeneinheit", fr: "Unité de dimension", ja: "寸法単位", ko: "치수 단위", pt: "Unidade de medida" },

  // Step 4, 5, 6
  "Layout and orientation": {
    es: "Disposición y orientación", de: "Layout und Ausrichtung", fr: "Disposition et orientation",
    ja: "配置と向きルール", ko: "배치 및 회전 규칙", pt: "Layout e orientação",
  },
  "Auto rotate (horiz.)": {
    es: "Rotación horiz.", de: "Horiz. drehen", fr: "Rotation horiz.",
    ja: "水平自動回転", ko: "수평 자동 회전", pt: "Rotação horiz.",
  },
  "Any rotation": {
    es: "Cualquier rotación", de: "Beliebig drehen", fr: "Toute rotation",
    ja: "6方向すべて可", ko: "모든 방향 허용", pt: "Qualquer rotação",
  },
  "Loading rules": {
    es: "Reglas de carga", de: "Laderegeln", fr: "Règles de chargement",
    ja: "積載ルール", ko: "적재 규칙", pt: "Regras de carga",
  },
  "Review and calculate": {
    es: "Revisar y calcular", de: "Prüfen und berechnen", fr: "Vérifier et calculer",
    ja: "入力確認と計算", ko: "검토 및 계산", pt: "Revisar e calcular",
  },
  "Automatic layout": { es: "Layout automático", de: "Automatisches Layout", fr: "Disposition auto", ja: "自動配置", ko: "자동 배치", pt: "Layout automático" },
  "Depth first": { es: "Profundidad primero", de: "Tiefe zuerst", fr: "Profondeur d'abord", ja: "奥行き優先", ko: "깊이 우선", pt: "Profundidade primeiro" },
  "Layer by layer": { es: "Capa por capa", de: "Schicht für Schicht", fr: "Couche par couche", ja: "層ごと積載", ko: "층별 적재", pt: "Camada por camada" },
  "Clearance": { es: "Holgura", de: "Abstand", fr: "Marge", ja: "クリアランス", ko: "여유 공간", pt: "Folga" },

  // Step 7: Results & Exports
  "Plan results": { es: "Resultados del plan", de: "Ladeplan-Ergebnisse", fr: "Résultats du plan", ja: "積載プラン結果", ko: "적재 계획 결과", pt: "Resultados do plano" },
  "Volume utilization": { es: "Uso de volumen", de: "Volumenauslastung", fr: "Taux de volume", ja: "容積利用率", ko: "부피 적재율", pt: "Uso de volume" },
  "Payload utilization": { es: "Uso de peso", de: "Gewichtsauslastung", fr: "Taux de poids", ja: "重量利用率", ko: "중량 적재율", pt: "Uso de peso" },
  "Loaded items": { es: "Cajas cargadas", de: "Geladene Kartons", fr: "Colis chargés", ja: "積載数", ko: "적재 수량", pt: "Itens carregados" },
  "Loaded volume": { es: "Volumen cargado", de: "Geladenes Volumen", fr: "Volume chargé", ja: "積載容積", ko: "적재 부피", pt: "Volume carregado" },
  "Loaded weight": { es: "Peso cargado", de: "Geladenes Gewicht", fr: "Poids chargé", ja: "積載重量", ko: "적재 중량", pt: "Peso carregado" },
  "Loaded gross weight": { es: "Peso bruto cargado", de: "Bruttogewicht", fr: "Poids brut chargé", ja: "積載総重量", ko: "적재 총중량", pt: "Peso bruto carregado" },
  "Remaining volume": { es: "Volumen libre", de: "Restvolumen", fr: "Volume restant", ja: "残余容積", ko: "잔여 부피", pt: "Volume restante" },
  "Remaining payload": { es: "Carga útil libre", de: "Restnutzlast", fr: "Charge restante", ja: "残余積載量", ko: "잔여 하중", pt: "Carga restante" },
  "Independent validation": { es: "Validación independiente", de: "Unabhängige Prüfung", fr: "Validation indépendante", ja: "独立検証", ko: "독립 검증", pt: "Validação independente" },
  "All checks passed": { es: "Todo verificado", de: "Alle Prüfungen bestanden", fr: "Tout est validé", ja: "全項目合格", ko: "모든 검증 통과", pt: "Tudo aprovado" },
  "Export plan": { es: "Exportar plan", de: "Plan exportieren", fr: "Exporter le plan", ja: "プラン出力", ko: "계획 내보내기", pt: "Exportar plano" },
  "Download PDF": { es: "Descargar PDF", de: "PDF herunterladen", fr: "Télécharger PDF", ja: "PDF保存", ko: "PDF 다운로드", pt: "Baixar PDF" },
  "Save image": { es: "Guardar imagen", de: "Bild speichern", fr: "Enregistrer image", ja: "画像保存", ko: "이미지 저장", pt: "Salvar imagem" },
  "Practical plan": { es: "Plan práctico", de: "Praxis-Plan", fr: "Plan pratique", ja: "現場実用プラン", ko: "현장 실용 플랜", pt: "Plano prático" },
  "High-density search": { es: "Alta densidad", de: "Hohe Dichte", fr: "Haute densité", ja: "高密度探索", ko: "고밀도 탐색", pt: "Alta densidade" },

  // Trade Pro Workbench (M1-M7)
  "Trade Pro Workbench (Gap-Fill · Carton Opt · Multi-Container · Compliance)": {
    es: "Mesa Pro Comercio Exterior (Relleno · Optimización · Multi-Contenedor · Cumplimiento)",
    de: "Außenhandels-Pro-Workbench (Nachfüllen · Karton-Opt · Multi-Container · Compliance)",
    fr: "Atelier Export Pro (Complément · Optim. Carton · Multi-Conteneurs · Conformité)",
    ja: "貿易プロ・ワークベンチ（隙間補填・外箱最適化・複数コンテナ・コンプライアンス）",
    ko: "무역 프로 워크벤치 (빈공간 채우기 · 박스 최적화 · 다중 컨테이너 · 규정 검토)",
    pt: "Painel Pro Comércio Exterior (Completar Carga · Otim. Caixa · Multi-Contêiner · Conformidade)",
  },
  "Gap-Fill Top-Up": { es: "Relleno de Huecos", de: "Restraum-Nachfüllen", fr: "Complément de Charge", ja: "隙間補填・追加発注", ko: "빈공간 추가 적재", pt: "Completar Carga" },
  "Carton Size Optimizer": { es: "Optimizador de Cajas", de: "Karton-Optimierer", fr: "Optimiseur de Cartons", ja: "外箱サイズ最適化", ko: "외박스 치수 최적화", pt: "Otimizador de Caixas" },
  "Multi-Container & Freight": { es: "Multi-Contenedor y Flete", de: "Multi-Container & Fracht", fr: "Multi-Conteneurs & Fret", ja: "複数コンテナ・運賃按分", ko: "다중 컨테이너 및 운임", pt: "Multi-Contêiner e Frete" },
  "Compliance & Dunnage": { es: "Cumplimiento y Estiba", de: "Compliance & Staumaterial", fr: "Conformité & Calage", ja: "法令・緩衝材BOM", ko: "규정 및 완충재 BOM", pt: "Conformidade e Peação" },
  "FCL vs LCL & Trade Advisory": { es: "FCL vs LCL y Asesoría", de: "FCL vs. LCL & Beratung", fr: "FCL vs LCL & Conseil", ja: "FCL/LCL比較・貿易助言", ko: "FCL/LCL 비교 및 자문", pt: "FCL vs LCL e Consultoria" },
  "Apply Quantities & Recalculate": {
    es: "Aplicar cantidades y recalcular", de: "Mengen übernehmen & neu berechnen", fr: "Appliquer et recalculer",
    ja: "数量を反映して再計算", ko: "수량 반영 및 재계산", pt: "Aplicar quantidades e recalcular",
  },
  "Export Standard Packing List (Excel)": {
    es: "Exportar Packing List (Excel)", de: "Packliste exportieren (Excel)", fr: "Exporter Packing List (Excel)",
    ja: "標準パッキングリスト出力 (Excel)", ko: "표준 패킹리스트 내보내기 (Excel)", pt: "Exportar Packing List (Excel)",
  },
  "Export Freight Split (Excel)": {
    es: "Exportar Reparto de Flete (Excel)", de: "Frachtaufteilung exportieren (Excel)", fr: "Exporter Répartition Fret (Excel)",
    ja: "運賃按分表出力 (Excel)", ko: "운임 배분표 내보내기 (Excel)", pt: "Exportar Rateio de Frete (Excel)",
  },
  "Export CI + PL + Dunnage Bundle (Excel)": {
    es: "Exportar Pack CI + PL + Estiba (Excel)", de: "CI + PL + Staumaterial Paket (Excel)", fr: "Exporter Pack CI + PL + Calage (Excel)",
    ja: "CI+PL+緩衝材3点セット出力 (Excel)", ko: "CI+PL+완충재 통합본 내보내기 (Excel)", pt: "Exportar Pacote CI + PL + Peação (Excel)",
  },
  "Account-Free Crew View (Scan on Any Phone)": {
    es: "Vista de Almacén sin Cuenta (Escanear en Móvil)",
    de: "Konto-freie Lageransicht (Per Handy scannen)",
    fr: "Vue Entrepôt sans Compte (Scanner sur Mobile)",
    ja: "ログイン不要・現場スマホ積載ガイド (Crew View)",
    ko: "로그인 없는 현장 모바일 적재 가이드 (Crew View)",
    pt: "Visão de Armazém sem Conta (Escanear no Celular)",
  },
  "Generate Warehouse QR & Link": {
    es: "Generar QR y enlace de almacén", de: "Lager-QR & Link erzeugen", fr: "Générer QR & lien entrepôt",
    ja: "現場QRコードとリンクを生成", ko: "현장 QR 및 링크 생성", pt: "Gerar QR e link do armazém",
  },
  "Open Crew View": {
    es: "Abrir vista de almacén", de: "Lageransicht öffnen", fr: "Ouvrir vue entrepôt",
    ja: "現場ガイドを開く", ko: "현장 가이드 열기", pt: "Abrir visão de armazém",
  },
  "Copy Link": { es: "Copiar enlace", de: "Link kopieren", fr: "Copier le lien", ja: "リンクをコピー", ko: "링크 복사", pt: "Copiar link" },
  "Copied!": { es: "¡Copiado!", de: "Kopiert!", fr: "Copié !", ja: "コピーしました", ko: "복사됨!", pt: "Copiado!" },
  "Recommended Option": { es: "Opción recomendada", de: "Empfohlene Option", fr: "Option recommandée", ja: "推奨プラン", ko: "추천 옵션", pt: "Opção recomendada" },
  "20GP Break-Even": { es: "Punto equilibrio 20GP", de: "20GP Break-Even", fr: "Seuil 20GP", ja: "20GP 損益分岐点", ko: "20GP 손익분기점", pt: "Equilíbrio 20GP" },
  "Client Confirmation Email": {
    es: "Correo de confirmación al cliente", de: "Kunden-Bestätigungs-E-Mail", fr: "E-mail de confirmation client",
    ja: "顧客向け確認メール文面", ko: "고객 확인 이메일 템플릿", pt: "E-mail de confirmação ao cliente",
  },
  "Copy Email": { es: "Copiar correo", de: "E-Mail kopieren", fr: "Copier l'e-mail", ja: "メールをコピー", ko: "이메일 복사", pt: "Copiar e-mail" },

  // Crew View (/crew)
  "CargoFit Crew Loading Sheet": {
    es: "Hoja de Carga de Almacén CargoFit", de: "CargoFit Lager-Verladeplan", fr: "Fiche de Chargement Entrepôt CargoFit",
    ja: "CargoFit 現場積載指示書", ko: "CargoFit 현장 적재 지시서", pt: "Folha de Carregamento CargoFit",
  },
  "Step-by-Step Row Loading Checklist (Deepest Wall → Door)": {
    es: "1. Lista paso a paso por fila (Fondo → Puerta)",
    de: "1. Reihen-Checkliste (Rückwand → Tür)",
    fr: "1. Liste de chargement par rangée (Fond → Porte)",
    ja: "1. 列ごとの積載チェックリスト（奥壁 → ドア側）",
    ko: "1. 열별 순차 적재 체크리스트 (안쪽 벽 → 도어)",
    pt: "1. Checklist passo a passo por fileira (Fundo → Porta)",
  },
  "Five-Photo Watermark Proof (Print Inspection Report)": {
    es: "2. 5 Fotos con Marca de Agua (Informe de Inspección)",
    de: "2. 5-Foto-Nachweis mit Wasserzeichen (Prüfbericht)",
    fr: "2. 5 Photos Horodatées (Rapport d'Inspection)",
    ja: "2. 5点写真スタンプ記録（検品レポート印刷）",
    ko: "2. 5단계 워터마크 사진 기록 (검수 보고서 인쇄)",
    pt: "2. 5 Fotos com Marca d'Água (Relatório de Inspeção)",
  },
  "Loaded": { es: "Cargado", de: "Verladen", fr: "Chargé", ja: "積込済", ko: "적재 완료", pt: "Carregado" },
  "Print / Save PDF Inspection Report": {
    es: "Imprimir / Guardar PDF de Inspección", de: "Prüfbericht drucken / als PDF speichern", fr: "Imprimer / Enregistrer le PDF",
    ja: "検品レポートを印刷 / PDF保存", ko: "검수 보고서 인쇄 / PDF 저장", pt: "Imprimir / Salvar Relatório PDF",
  },
  "Back to CargoFit Workspace": {
    es: "Volver al espacio de trabajo CargoFit", de: "Zurück zum CargoFit-Arbeitsbereich", fr: "Retour à l'espace CargoFit",
    ja: "CargoFit ワークスペースへ戻る", ko: "CargoFit 워크스페이스로 돌아가기", pt: "Voltar ao painel CargoFit",
  },
  "No valid shared loading plan detected. Generate a QR code from Step 7 in CargoFit first.": {
    es: "No se detectó ningún plan compartido válido. Genera un código QR desde el Paso 7 en CargoFit.",
    de: "Kein gültiger Ladeplan gefunden. Bitte erstellen Sie zuerst einen QR-Code in Schritt 7.",
    fr: "Aucun plan partagé valide détecté. Générez d'abord un QR code à l'étape 7 dans CargoFit.",
    ja: "有効な共有プランが見つかりません。CargoFit のステップ7からQRコードを生成してください。",
    ko: "유효한 공유 적재 데이터가 없습니다. CargoFit 7단계에서 QR 코드를 먼저 생성하세요.",
    pt: "Nenhum plano compartilhado válido detectado. Gere um QR code no Passo 7 do CargoFit.",
  },

  // Landing Page (/landing)
  "3D Container Loading & Trade Document Workspace for Exporters, Merchandisers & Warehouses": {
    es: "Plataforma 3D de Carga de Contenedores y Documentación para Comercio Exterior y Almacenes",
    de: "3D-Container-Ladeplanung & Export-Dokumentation für Handel, Einkauf und Lager",
    fr: "Plateforme 3D de Chargement Conteneur & Documents Export pour Négociants et Entrepôts",
    ja: "貿易営業・生産管理・倉庫現場のための3Dコンテナ積載＆書類連携プラットフォーム",
    ko: "무역 영업·머천다이저·물류 현장을 위한 3D 컨테이너 적재 및 서류 협업 플랫폼",
    pt: "Plataforma 3D de Carregamento de Contêineres e Documentos para Exportação e Armazéns",
  },
  "Paste Excel orders in 3 seconds. Mix pallets and loose cartons, auto-fill container gaps, optimize master cartons, enforce road weight limits, split LIFO freight, export formula Packing Lists, and scan Crew View on any phone.": {
    es: "Pega pedidos de Excel en 3 segundos. Mezcla palets y cajas sueltas, rellena huecos, optimiza cajas máster, controla peso en carretera, divide fletes LIFO, exporta Packing Lists y escanea Crew View en cualquier móvil.",
    de: "Excel-Bestellungen in 3 Sekunden einfügen. Paletten & lose Kartons mischen, Restraum füllen, Umkartons optimieren, Achslasten prüfen, LIFO-Fracht aufteilen, Packlisten exportieren & mobil im Lager scannen.",
    fr: "Collez vos commandes Excel en 3 secondes. Mixez palettes et vrac, comblez les vides, optimisez vos cartons, contrôlez le poids routier, répartissez le fret LIFO, exportez vos Packing Lists et scannez sur mobile.",
    ja: "Excel注文を3秒で貼付。パレットとバラ積みの混載、隙間補填、外箱最適化、道路重量制限、LIFO運賃按分、数式付きパッキングリスト出力、スマホ現場積載ガイドまで一貫対応。",
    ko: "엑셀 주문을 3초 만에 붙여넣기. 팔레트·벌크 혼적, 빈공간 추가 발주, 외박스 최적화, 도로 중량 제한, LIFO 운임 배분, 표준 패킹리스트 엑셀 및 모바일 현장 스캔까지 한 번에 해결하세요.",
    pt: "Cole pedidos do Excel em 3 segundos. Misture paletes e caixas soltas, complete espaços vazios, otimize caixas master, controle peso rodoviário, rateie frete LIFO, exporte Packing Lists e escaneie no celular.",
  },
  "Launch Free Load Planner →": {
    es: "Abrir Planificador Gratis →", de: "Kostenlos starten →", fr: "Ouvrir l'outil gratuit →",
    ja: "無料で積載計算を始める →", ko: "무료 적재 플래너 시작 →", pt: "Abrir Planejador Grátis →",
  },
  "Start Planning Free": {
    es: "Empezar gratis ahora", de: "Jetzt kostenlos planen", fr: "Commencer gratuitement",
    ja: "今すぐ無料で計算", ko: "지금 무료로 계산하기", pt: "Começar gratuitamente",
  },
  "Crew View": {
    es: "Vista Almacén", de: "Lageransicht", fr: "Vue Entrepôt",
    ja: "現場ガイド", ko: "현장 가이드", pt: "Visão Armazém",
  },
  "Export Sales: Fill Every Cubic Meter": {
    es: "Ventas Exportación: Aprovecha Cada m³", de: "Exportvertrieb: Jeden m³ auslasten", fr: "Ventes Export : Remplissez Chaque m³",
    ja: "貿易営業：隙間を埋めて受注単価アップ", ko: "무역 영업: 빈공간 채워 추가 수주", pt: "Vendas Exportação: Aproveite Cada m³",
  },
  "Calculate exact top-up cartons for unused space and generate multilingual client upsell emails plus landed freight breakdowns.": {
    es: "Calcula cajas adicionales exactas para el espacio libre y genera correos multilingües de reposición y desgloses de flete.",
    de: "Berechnet exakte Nachfüll-Kartons für freien Raum und erstellt mehrsprachige Kunden-E-Mails samt Frachtaufteilung.",
    fr: "Calcule les cartons complémentaires exacts et génère des e-mails clients multilingues avec répartition du fret.",
    ja: "余剰スペースに入る正確な追加箱数を自動算出し、多言語の顧客提案メールと運賃按分表を即作成。",
    ko: "남은 공간에 들어갈 정확한 추가 박스 수를 계산하고 다국어 고객 제안 메일과 운임 배분표를 즉시 생성합니다.",
    pt: "Calcula caixas extras exatas para o espaço livre e gera e-mails multilíngues e rateio de frete por SKU.",
  },
  "Merchandisers: 3-Second Import to Packing List": {
    es: "Operaciones: De Excel a Packing List en 3s", de: "Disposition: In 3s zur Packliste", fr: "ADV Export : De l'Excel à la Packing List en 3s",
    ja: "生産・出荷管理：3秒取込から書類出力まで", ko: "무역 서류: 3초 입력부터 패킹리스트까지", pt: "Operações: Do Excel ao Packing List em 3s",
  },
  "Ctrl+V any customer table, catch door-height blockers upfront, optimize carton sizes, and export formula-driven Packing Lists.": {
    es: "Pega cualquier tabla con Ctrl+V, detecta bloqueos de puerta antes de calcular, optimiza cajas y exporta Packing Lists con fórmulas.",
    de: "Beliebige Kundentabellen per Strg+V einfügen, Türhöhe vorab prüfen, Kartons optimieren und Excel-Packlisten mit Formeln exportieren.",
    fr: "Collez tout tableau client par Ctrl+V, anticipez les blocages de porte, optimisez vos cartons et exportez vos Packing Lists avec formules.",
    ja: "任意の顧客表を貼り付けるだけでドア高干渉を事前警告。外箱最適化と数式入りExcelパッキングリストを一括出力。",
    ko: "고객 엑셀표를 붙여넣기만 하면 도어 간섭 사전 경고, 박스 치수 최적화, 수식 포함 패킹리스트를 바로 출력합니다.",
    pt: "Cole qualquer tabela com Ctrl+V, detecte bloqueios de porta antes do cálculo, otimize caixas e exporte Packing Lists com fórmulas.",
  },
  "Warehouse Crew: Scan & Load Row by Row": {
    es: "Almacén: Escanea y Carga Fila por Fila", de: "Lagerteam: Scannen & Reihe für Reihe laden", fr: "Entrepôt : Scannez et Chargez Rangée par Rangée",
    ja: "工場・倉庫現場：QRスキャンで列ごとに積込", ko: "물류 현장: QR 스캔으로 열별 순차 적재", pt: "Armazém: Escaneie e Carregue Fileira por Fileira",
  },
  "Open large-print row slices on any phone without login, check off rows, stamp 5 inspection photos, and print the loading report.": {
    es: "Abre filas en letra grande en cualquier móvil sin registro, marca avances, sella 5 fotos de inspección e imprime el informe.",
    de: "Öffnet große Reihen-Karten ohne Login auf jedem Handy, hakt Reihen ab, stempelt 5 Prüffotos und druckt den Verladebericht.",
    fr: "Ouvrez des fiches grand format sur mobile sans compte, cochez les rangées, horodatez 5 photos et imprimez le rapport.",
    ja: "ログイン不要でスマホに大文字の列別手順を表示。チェック完了・5点写真スタンプ・検品レポート印刷まで完結。",
    ko: "로그인 없이 스마트폰에서 큰 글씨 열별 가이드를 열고, 5단계 워터마크 사진 촬영 및 검수 보고서 인쇄까지 완료하세요.",
    pt: "Abra instruções grandes no celular sem login, marque fileiras, carimbe 5 fotos de inspeção e imprima o relatório.",
  },
  // Secondary Step 3 / Mobile / Crew strings
  "Order cartons": { es: "Cajas del pedido", de: "Auftragskartons", fr: "Cartons de la commande", ja: "注文カートン", ko: "주문 박스 목록", pt: "Caixas do pedido" },
  "Spreadsheet options": { es: "Opciones de tabla", de: "Tabellenoptionen", fr: "Options tableau", ja: "表オプション", ko: "표 옵션", pt: "Opções da tabela" },
  "Examples and actual records": { es: "Ejemplos y registros", de: "Beispiele & Daten", fr: "Exemples et relevés", ja: "サンプル・実績", ko: "예시 및 실측 기록", pt: "Exemplos e registros" },
  "Show detailed rules": { es: "Ver reglas detalladas", de: "Detailregeln zeigen", fr: "Voir règles détaillées", ja: "詳細ルールを表示", ko: "상세 규칙 보기", pt: "Ver regras detalhadas" },
  "Packaging input units": { es: "Unidades de entrada", de: "Eingabeeinheiten", fr: "Unités de saisie", ja: "入力単位", ko: "입력 단위", pt: "Unidades de entrada" },
  "Millimeters (mm)": { es: "Milímetros (mm)", de: "Millimeter (mm)", fr: "Millimètres (mm)", ja: "ミリメートル (mm)", ko: "밀리미터 (mm)", pt: "Milímetros (mm)" },
  "Centimeters (cm)": { es: "Centímetros (cm)", de: "Zentimeter (cm)", fr: "Centimètres (cm)", ja: "センチメートル (cm)", ko: "센티미터 (cm)", pt: "Centímetros (cm)" },
  "Inches (in)": { es: "Pulgadas (in)", de: "Zoll (in)", fr: "Pouces (in)", ja: "インチ (in)", ko: "인치 (in)", pt: "Polegadas (in)" },
  "Kilograms (kg)": { es: "Kilogramos (kg)", de: "Kilogramm (kg)", fr: "Kilogrammes (kg)", ja: "キログラム (kg)", ko: "킬로그램 (kg)", pt: "Quilogramas (kg)" },
  "Pounds (lb)": { es: "Libras (lb)", de: "Pfund (lb)", fr: "Livres (lb)", ja: "ポンド (lb)", ko: "파운드 (lb)", pt: "Libras (lb)" },
  "Progress": { es: "Progreso", de: "Fortschritt", fr: "Progression", ja: "進捗", ko: "진행률", pt: "Progresso" },
  "Enter each carton's outside dimensions, gross weight and quantity.": {
    es: "Ingresa dimensiones exteriores, peso bruto y cantidad de cada caja.",
    de: "Außenmaße, Bruttogewicht und Menge je Karton eingeben.",
    fr: "Saisissez les dimensions extérieures, le poids brut et la quantité.",
    ja: "各カートンの外寸・総重量・注文箱数を入力してください。",
    ko: "각 박스의 외경 치수, 총중량 및 주문 수량을 입력하세요.",
    pt: "Insira as dimensões externas, peso bruto e quantidade de cada caixa.",
  },
  "This is a sample order. Edit the rows or import your own order with Excel or CSV.": {
    es: "Pedido de ejemplo. Edita las filas o importa tu pedido desde Excel o CSV.",
    de: "Beispielauftrag. Zeilen bearbeiten oder eigene Excel-/CSV-Datei importieren.",
    fr: "Commande exemple. Modifiez les lignes ou importez votre fichier Excel/CSV.",
    ja: "サンプル注文を表示中です。行を編集するか、Excel/CSVを取り込んでください。",
    ko: "샘플 주문입니다. 행을 편집하거나 Excel/CSV로 직접 주문서를 가져오세요.",
    pt: "Pedido de exemplo. Edite as linhas ou importe seu pedido em Excel ou CSV.",
  },
  // Beginner Quick-Start Strip, Live Capacity Gauge & Quick Calculate
  "Quick start": { es: "Inicio rápido", de: "Schnellstart", fr: "Démarrage rapide", ja: "クイックスタート", ko: "빠른 시작", pt: "Início rápido" },
  "40HQ Loose (Skip to Cargo)": {
    es: "40HQ Suelto (Ir a Carga)", de: "40HQ Lose (Direkt zu Fracht)", fr: "40HQ Vrac (Aller à Charge)",
    ja: "40HQ バラ積み（貨物入力へ）", ko: "40HQ 벌크 직적재 (화물 입력)", pt: "40HQ Solto (Ir para Carga)",
  },
  "20GP Loose (Skip to Cargo)": {
    es: "20GP Suelto (Ir a Carga)", de: "20GP Lose (Direkt zu Fracht)", fr: "20GP Vrac (Aller à Charge)",
    ja: "20GP バラ積み（貨物入力へ）", ko: "20GP 벌크 직적재 (화물 입력)", pt: "20GP Solto (Ir para Carga)",
  },
  "40HQ Palletized": {
    es: "40HQ Paletizado", de: "40HQ Palettiert", fr: "40HQ Palettisé",
    ja: "40HQ パレット積載", ko: "40HQ 팔레트 적재", pt: "40HQ Paletizado",
  },
  "1-Click Demo 3D Plan": {
    es: "Demo 3D en 1 clic", de: "1-Klick 3D-Demo", fr: "Démo 3D en 1 clic",
    ja: "ワンクリック3Dデモ", ko: "원클릭 3D 데모", pt: "Demo 3D em 1 clique",
  },
  "Quick calculate": {
    es: "Cálculo rápido", de: "Schnell berechnen", fr: "Calcul rapide",
    ja: "今すぐ計算", ko: "바로 계산", pt: "Cálculo rápido",
  },
  "Live capacity estimate": {
    es: "Capacidad estimada en vivo", de: "Live-Kapazitätsschätzung", fr: "Capacité estimée en direct",
    ja: "リアルタイム積載目安", ko: "실시간 적재량 예측", pt: "Estimativa de capacidade",
  },
  "Total cartons": { es: "Total cajas", de: "Kartons gesamt", fr: "Total cartons", ja: "合計箱数", ko: "총 박스 수", pt: "Total de caixas" },
  "Gross volume": { es: "Volumen total", de: "Gesamtvolumen", fr: "Volume total", ja: "合計容積", ko: "총 부피", pt: "Volume total" },
  "Fits 20GP well": { es: "Ideal para 20GP", de: "Passt gut in 20GP", fr: "Adapté au 20GP", ja: "20GP 推奨", ko: "20GP 적합", pt: "Ideal para 20GP" },
  "Fits 40HQ well": { es: "Ideal para 40HQ", de: "Passt gut in 40HQ", fr: "Adapté au 40HQ", ja: "40HQ 推奨", ko: "40HQ 적합", pt: "Ideal para 40HQ" },
  "May exceed single container": {
    es: "Puede exceder 1 contenedor", de: "Überschreitet ggf. 1 Container", fr: "Peut dépasser 1 conteneur",
    ja: "1本超過の可能性あり", ko: "단일 컨테이너 초과 예상", pt: "Pode exceder 1 contêiner",
  },
  // v1.1 Simple/Expert Mode, CoG/VGM, Shipping Marks & Landed Cost
  "Simple 3-Step": { es: "Simple 3 pasos", de: "Einfach 3 Schritte", fr: "Simple 3 étapes", ja: "かんたん3ステップ", ko: "간편 3단계", pt: "Simples 3 passos" },
  "Expert 7-Step": { es: "Experto 7 pasos", de: "Experte 7 Schritte", fr: "Expert 7 étapes", ja: "エキスパート7ステップ", ko: "전문가 7단계", pt: "Avançado 7 passos" },
  "CoG · VGM & Marks": { es: "CdG · VGM y Marcas", de: "Schwerpunkt · VGM", fr: "CdG · VGM & Marques", ja: "重心・VGM・ケースマーク", ko: "무게중심 · VGM · 쉬핑마크", pt: "CG · VGM e Marcas" },
  "Print / Export VGM Declaration": { es: "Imprimir / Exportar VGM", de: "VGM-Erklärung drucken", fr: "Imprimer / Exporter VGM", ja: "SOLAS VGM 申告書を印刷", ko: "SOLAS VGM 신고서 인쇄", pt: "Imprimir / Exportar VGM" },
  "Generate Batch Shipping Marks PDF": { es: "Generar Marcas de Envío PDF", de: "Versandmarken-PDF erstellen", fr: "Générer Marques d'Expédition PDF", ja: "ケースマークPDF一括作成", ko: "쉬핑마크 PDF 일괄 생성", pt: "Gerar Marcas de Envio PDF" },
};

const EXTENDED_TRANSLATIONS: Record<string, Record<ExtendedSixLanguage, string>> = {
  // Pallet playback (v4.1.18)
  "{0} pallets": {"zh-TW": "{0} 托", "ar": "{0} منصة نقالة", "ru": "Поддоны: {0}", "it": "{0} pallet", "pl": "Palety: {0}", "nl": "{0} pallets"},
  "Full pallets {0} / {1}": {"zh-TW": "整托 {0} / {1}", "ar": "المنصات الكاملة {0} / {1}", "ru": "Целые поддоны {0} / {1}", "it": "Pallet completi {0} / {1}", "pl": "Pełne palety {0} / {1}", "nl": "Volledige pallets {0} / {1}"},
  "Pallet loading · {0} / {1} cartons · {2}% · interior → door": {"zh-TW": "逐托裝櫃 · {0} / {1} 箱 · {2}% · 櫃內 → 箱門", "ar": "تحميل المنصات · {0} / {1} صندوقًا · {2}% · من الداخل إلى الباب", "ru": "Загрузка поддонов · {0} / {1} коробок · {2}% · из глубины к двери", "it": "Carico per pallet · {0} / {1} colli · {2}% · interno → porta", "pl": "Załadunek palet · {0} / {1} kartonów · {2}% · wnętrze → drzwi", "nl": "Palletbelading · {0} / {1} dozen · {2}% · binnenkant → deur"},
  "Current pallet {0} / {1}": {"zh-TW": "目前第 {0} / {1} 托", "ar": "المنصة الحالية {0} / {1}", "ru": "Текущий поддон {0} / {1}", "it": "Pallet corrente {0} / {1}", "pl": "Bieżąca paleta {0} / {1}", "nl": "Huidige pallet {0} / {1}"},
  "{0} cartons on this pallet": {"zh-TW": "本托 {0} 箱", "ar": "{0} صندوقًا على هذه المنصة", "ru": "Коробок на поддоне: {0}", "it": "{0} colli su questo pallet", "pl": "Kartony na tej palecie: {0}", "nl": "{0} dozen op deze pallet"},
  "Pallet coordinates {0} / {1} / {2} mm · {3} cartons total": {"zh-TW": "托盤座標 {0} / {1} / {2} mm · 累計 {3} 箱", "ar": "إحداثيات المنصة {0} / {1} / {2} mm · إجمالي {3} صندوقًا", "ru": "Координаты поддона {0} / {1} / {2} мм · всего {3} коробок", "it": "Coordinate pallet {0} / {1} / {2} mm · {3} colli totali", "pl": "Współrzędne palety {0} / {1} / {2} mm · razem {3} kartonów", "nl": "Palletcoördinaten {0} / {1} / {2} mm · totaal {3} dozen"},
  "Loose carton loading · carton {0}": {"zh-TW": "散箱補裝 · 第 {0} 箱", "ar": "تحميل الصناديق المفردة · الصندوق {0}", "ru": "Загрузка отдельных коробок · коробка {0}", "it": "Carico di colli sfusi · collo {0}", "pl": "Załadunek luźnych kartonów · karton {0}", "nl": "Losse dozen laden · doos {0}"},
  "Coordinates {0} / {1} / {2} mm": {"zh-TW": "座標 {0} / {1} / {2} mm", "ar": "الإحداثيات {0} / {1} / {2} mm", "ru": "Координаты {0} / {1} / {2} мм", "it": "Coordinate {0} / {1} / {2} mm", "pl": "Współrzędne {0} / {1} / {2} mm", "nl": "Coördinaten {0} / {1} / {2} mm"},
  // Command actions (v4.1.18)
  "Workbench": {"zh-TW": "工作台", "ar": "مساحة العمل", "ru": "Рабочая область", "it": "Area di lavoro", "pl": "Obszar roboczy", "nl": "Werkruimte"},
  "Quick": {"zh-TW": "快捷操作", "ar": "إجراءات سريعة", "ru": "Быстрые действия", "it": "Azioni rapide", "pl": "Szybkie akcje", "nl": "Snelle acties"},
  "Steps": {"zh-TW": "步驟", "ar": "الخطوات", "ru": "Шаги", "it": "Passaggi", "pl": "Kroki", "nl": "Stappen"},
  "Tools": {"zh-TW": "工具", "ar": "الأدوات", "ru": "Инструменты", "it": "Strumenti", "pl": "Narzędzia", "nl": "Gereedschap"},
  "Units": {"zh-TW": "單位", "ar": "الوحدات", "ru": "Единицы", "it": "Unità", "pl": "Jednostki", "nl": "Eenheden"},
  "Export": {"zh-TW": "匯出", "ar": "تصدير", "ru": "Экспорт", "it": "Esporta", "pl": "Eksport", "nl": "Exporteren"},
  "Role: Quick Estimate (Simple 3-Step)": {"zh-TW": "角色：快速估算（簡易 3 步）", "ar": "الدور: تقدير سريع (3 خطوات)", "ru": "Роль: быстрая оценка (3 шага)", "it": "Ruolo: stima rapida (3 passaggi)", "pl": "Rola: szybka wycena (3 kroki)", "nl": "Rol: snelle schatting (3 stappen)"},
  "Role: Pro Loading (Expert 7-Step)": {"zh-TW": "角色：專業裝櫃（專家 7 步）", "ar": "الدور: تحميل احترافي (7 خطوات)", "ru": "Роль: профессиональная загрузка (7 шагов)", "it": "Ruolo: carico professionale (7 passaggi)", "pl": "Rola: załadunek profesjonalny (7 kroków)", "nl": "Rol: professioneel laden (7 stappen)"},
  "Role: Packaging Engineering (Step 2)": {"zh-TW": "角色：包裝工程（步驟 2）", "ar": "الدور: هندسة التغليف (الخطوة 2)", "ru": "Роль: проектирование упаковки (шаг 2)", "it": "Ruolo: progettazione imballaggi (passaggio 2)", "pl": "Rola: projektowanie opakowań (krok 2)", "nl": "Rol: verpakkingsontwerp (stap 2)"},
  "Role: Field Execution (Step 7 Guide)": {"zh-TW": "角色：現場執行（步驟 7 指引）", "ar": "الدور: التنفيذ الميداني (دليل الخطوة 7)", "ru": "Роль: работа на складе (инструкция шага 7)", "it": "Ruolo: operazioni in magazzino (guida passaggio 7)", "pl": "Rola: realizacja w magazynie (instrukcja kroku 7)", "nl": "Rol: magazijnuitvoering (gids stap 7)"},
  "Role: Enterprise Mgmt (ROI & Cost Audit)": {"zh-TW": "角色：企業管理（ROI 與成本稽核）", "ar": "الدور: إدارة المؤسسة (العائد وتدقيق التكاليف)", "ru": "Роль: управление предприятием (ROI и аудит затрат)", "it": "Ruolo: gestione aziendale (ROI e audit dei costi)", "pl": "Rola: zarządzanie firmą (ROI i audyt kosztów)", "nl": "Rol: bedrijfsbeheer (ROI en kostencontrole)"},
  "Role: Developer Center (API / MCP / Integration)": {"zh-TW": "角色：開發者中心（API / MCP / 整合）", "ar": "الدور: مركز المطورين (API / MCP / التكامل)", "ru": "Роль: центр разработчика (API / MCP / интеграция)", "it": "Ruolo: centro sviluppatori (API / MCP / integrazione)", "pl": "Rola: centrum dewelopera (API / MCP / integracja)", "nl": "Rol: ontwikkelaarscentrum (API / MCP / integratie)"},
  "1-Click Demo 3D Plan": {"zh-TW": "一鍵產生 3D 示範方案", "ar": "خطة 3D تجريبية بنقرة واحدة", "ru": "Демонстрационный 3D-план в один клик", "it": "Piano 3D dimostrativo in un clic", "pl": "Plan pokazowy 3D jednym kliknięciem", "nl": "3D-demoplan met één klik"},
  "Go to Step 1: Container": {"zh-TW": "前往步驟 1：櫃型", "ar": "انتقل إلى الخطوة 1: الحاوية", "ru": "К шагу 1: контейнер", "it": "Vai al passaggio 1: container", "pl": "Przejdź do kroku 1: kontener", "nl": "Naar stap 1: container"},
  "Go to Step 2: Packaging": {"zh-TW": "前往步驟 2：包裝", "ar": "انتقل إلى الخطوة 2: التغليف", "ru": "К шагу 2: упаковка", "it": "Vai al passaggio 2: imballaggio", "pl": "Przejdź do kroku 2: opakowanie", "nl": "Naar stap 2: verpakking"},
  "Go to Step 3: Cargo": {"zh-TW": "前往步驟 3：貨物", "ar": "انتقل إلى الخطوة 3: البضائع", "ru": "К шагу 3: груз", "it": "Vai al passaggio 3: merce", "pl": "Przejdź do kroku 3: ładunek", "nl": "Naar stap 3: lading"},
  "Go to Step 7: Results": {"zh-TW": "前往步驟 7：結果", "ar": "انتقل إلى الخطوة 7: النتائج", "ru": "К шагу 7: результаты", "it": "Vai al passaggio 7: risultati", "pl": "Przejdź do kroku 7: wyniki", "nl": "Naar stap 7: resultaten"},
  "Open Space Library": {"zh-TW": "開啟裝載空間庫", "ar": "فتح مكتبة مساحات التحميل", "ru": "Открыть библиотеку грузовых пространств", "it": "Apri libreria spazi di carico", "pl": "Otwórz bibliotekę przestrzeni ładunkowych", "nl": "Bibliotheek laadruimten openen"},
  "Open Plan Tools & Benchmarks": {"zh-TW": "開啟方案工具與基準", "ar": "فتح أدوات التخطيط والاختبارات المعيارية", "ru": "Открыть инструменты плана и бенчмарки", "it": "Apri strumenti di pianificazione e benchmark", "pl": "Otwórz narzędzia planu i benchmarki", "nl": "Plantools en benchmarks openen"},
  "Switch to Light Mode": {"zh-TW": "切換淺色模式", "ar": "التبديل إلى الوضع الفاتح", "ru": "Переключить на светлую тему", "it": "Passa alla modalità chiara", "pl": "Przełącz na tryb jasny", "nl": "Naar lichte modus schakelen"},
  "Switch to Dark Mode": {"zh-TW": "切換深色模式", "ar": "التبديل إلى الوضع الداكن", "ru": "Переключить на тёмную тему", "it": "Passa alla modalità scura", "pl": "Przełącz na tryb ciemny", "nl": "Naar donkere modus schakelen"},
  "Switch to Expert 7-Step": {"zh-TW": "切換專家 7 步", "ar": "التبديل إلى وضع الخبير (7 خطوات)", "ru": "Переключить на экспертный режим (7 шагов)", "it": "Passa alla modalità esperto (7 passaggi)", "pl": "Przełącz na tryb eksperta (7 kroków)", "nl": "Naar expertmodus (7 stappen) schakelen"},
  "Switch to Simple 3-Step": {"zh-TW": "切換極簡 3 步", "ar": "التبديل إلى الوضع المبسط (3 خطوات)", "ru": "Переключить на простой режим (3 шага)", "it": "Passa alla modalità semplice (3 passaggi)", "pl": "Przełącz na tryb prosty (3 kroki)", "nl": "Naar eenvoudige modus (3 stappen) schakelen"},
  "Set Units: mm / kg": {"zh-TW": "設定單位：mm / kg", "ar": "ضبط الوحدات: mm / kg", "ru": "Единицы: мм / кг", "it": "Imposta unità: mm / kg", "pl": "Ustaw jednostki: mm / kg", "nl": "Eenheden: mm / kg"},
  "Set Units: cm / kg": {"zh-TW": "設定單位：cm / kg", "ar": "ضبط الوحدات: cm / kg", "ru": "Единицы: см / кг", "it": "Imposta unità: cm / kg", "pl": "Ustaw jednostki: cm / kg", "nl": "Eenheden: cm / kg"},
  "Set Units: in / lb (Imperial)": {"zh-TW": "設定英制單位：in / lb", "ar": "الوحدات الإمبراطورية: in / lb", "ru": "Британские единицы: in / lb", "it": "Unità imperiali: in / lb", "pl": "Jednostki imperialne: in / lb", "nl": "Imperiale eenheden: in / lb"},
  "Export Plan JSON": {"zh-TW": "匯出方案 JSON", "ar": "تصدير الخطة بصيغة JSON", "ru": "Экспорт плана в JSON", "it": "Esporta piano JSON", "pl": "Eksportuj plan JSON", "nl": "Plan als JSON exporteren"},
  // Command palette shell (v4.1.15)
  "Command palette": {"zh-TW": "全域命令搜尋", "ar": "لوحة الأوامر", "ru": "Палитра команд", "it": "Palette dei comandi", "pl": "Paleta poleceń", "nl": "Opdrachtenpalet"},
  "Search commands": {"zh-TW": "搜尋命令", "ar": "البحث عن الأوامر", "ru": "Поиск команд", "it": "Cerca comandi", "pl": "Szukaj poleceń", "nl": "Zoek opdrachten"},
  "Search commands, steps, units, theme…": {"zh-TW": "搜尋功能、步驟、單位、主題…", "ar": "ابحث عن الأوامر والخطوات والوحدات والمظهر…", "ru": "Поиск команд, шагов, единиц, темы…", "it": "Cerca comandi, passaggi, unità, tema…", "pl": "Szukaj poleceń, kroków, jednostek, motywu…", "nl": "Zoek opdrachten, stappen, eenheden, thema…"},
  "Close command palette": {"zh-TW": "關閉命令面板", "ar": "إغلاق لوحة الأوامر", "ru": "Закрыть палитру команд", "it": "Chiudi palette dei comandi", "pl": "Zamknij paletę poleceń", "nl": "Sluit opdrachtenpalet"},
  "No matching commands.": {"zh-TW": "找不到相符的命令。", "ar": "لا توجد أوامر مطابقة.", "ru": "Нет подходящих команд.", "it": "Nessun comando corrispondente.", "pl": "Brak pasujących poleceń.", "nl": "Geen passende opdrachten."},
  "↑↓ Navigate · Enter Run · Esc Close": {"zh-TW": "↑↓ 選擇 · Enter 執行 · Esc 關閉", "ar": "↑↓ تنقل · Enter تنفيذ · Esc إغلاق", "ru": "↑↓ Выбор · Enter Выполнить · Esc Закрыть", "it": "↑↓ Naviga · Enter Esegui · Esc Chiudi", "pl": "↑↓ Nawiguj · Enter Wykonaj · Esc Zamknij", "nl": "↑↓ Navigeren · Enter Uitvoeren · Esc Sluiten"},
  "Open command palette (Ctrl+K)": {"zh-TW": "開啟命令搜尋 (Ctrl+K)", "ar": "فتح لوحة الأوامر (Ctrl+K)", "ru": "Открыть палитру команд (Ctrl+K)", "it": "Apri palette dei comandi (Ctrl+K)", "pl": "Otwórz paletę poleceń (Ctrl+K)", "nl": "Open opdrachtenpalet (Ctrl+K)"},
  "CargoFit": { "zh-TW": "裝櫃智算", ar: "CargoFit", ru: "CargoFit", it: "CargoFit", pl: "CargoFit", nl: "CargoFit" },
  "Draft saved locally": { "zh-TW": "草稿已本機儲存", ar: "تم حفظ المسودة محلياً", ru: "Черновик сохранён", it: "Bozza salvata localmente", pl: "Szkic zapisany lokalnie", nl: "Concept lokaal opgeslagen" },
  "Files & backups": { "zh-TW": "檔案與備份", ar: "الملفات والنسخ الاحتياطي", ru: "Файлы и копии", it: "File e backup", pl: "Pliki i kopie", nl: "Bestanden en back-ups" },
  "Cloud account": { "zh-TW": "雲端帳號", ar: "الحساب السحابي", ru: "Облачный аккаунт", it: "Account cloud", pl: "Konto w chmurze", nl: "Cloud-account" },
  "Plan tools": { "zh-TW": "方案工具", ar: "أدوات الخطة", ru: "Инструменты плана", it: "Strumenti piano", pl: "Narzędzia planu", nl: "Plan-tools" },
  "Tutorials": { "zh-TW": "使用教學", ar: "الدروس التعليمية", ru: "Обучение", it: "Tutorial", pl: "Poradniki", nl: "Handleidingen" },
  "Calculate": { "zh-TW": "開始計算", ar: "احسب التحميل", ru: "Рассчитать", it: "Calcola", pl: "Oblicz", nl: "Berekenen" },
  "Quick calculate": { "zh-TW": "快速計算", ar: "حساب سريع", ru: "Быстрый расчёт", it: "Calcolo rapido", pl: "Szybkie obliczenie", nl: "Snel berekenen" },
  "Total cartons": { "zh-TW": "總箱數", ar: "إجمالي الكراتين", ru: "Всего коробов", it: "Totale cartoni", pl: "Łącznie kartonów", nl: "Totaal dozen" },
  "Gross volume": { "zh-TW": "總體積", ar: "الحجم الإجمالي", ru: "Общий объём", it: "Volume lordo", pl: "Objętość brutto", nl: "Bruto volume" },
  "Simple 3-Step": { "zh-TW": "極簡 3 步", ar: "3 خطوات بسيطة", ru: "Простые 3 шага", it: "3 passi semplici", pl: "Proste 3 kroki", nl: "Eenvoudige 3 stappen" },
  "Expert 7-Step": { "zh-TW": "專業 7 步", ar: "7 خطوات احترافية", ru: "Эксперт 7 шагов", it: "Esperto 7 passi", pl: "Ekspert 7 kroków", nl: "Expert 7 stappen" },
  "CargoFit Studio": { "zh-TW": "CargoFit 三維工作台", ar: "استوديو CargoFit ثلاثي الأبعاد", ru: "CargoFit 3D Студия", it: "CargoFit Studio 3D", pl: "CargoFit Studio 3D", nl: "CargoFit 3D Studio" },
  "Space Utilization": { "zh-TW": "空間利用率", ar: "استغلال المساحة", ru: "Использование объёма", it: "Utilizzo spazio", pl: "Wykorzystanie przestrzeni", nl: "Ruimtebenutting" },
  "Benchmarks": { "zh-TW": "公開基準中心", ar: "مركز المعايير", ru: "Бенчмарки", it: "Benchmark", pl: "Benchmarki", nl: "Benchmarks" },
  "Free Tools": { "zh-TW": "免費工具", ar: "أدوات مجانية", ru: "Инструменты", it: "Strumenti gratuiti", pl: "Darmowe narzędzia", nl: "Gratis tools" },
  "Crew View": { "zh-TW": "現場掃碼頁", ar: "عرض طاقم المستودع", ru: "Вид для склада", it: "Vista magazzino", pl: "Widok magazynu", nl: "Magazijnweergave" },
  "FREE": { "zh-TW": "免費版", ar: "مجاني", ru: "Бесплатно", it: "Gratuito", pl: "Darmowy", nl: "Gratis" },
  "PRO": { "zh-TW": "專業版", ar: "احترافي", ru: "Профи", it: "Pro", pl: "Pro", nl: "Pro" },
  "BUSINESS": { "zh-TW": "企業團隊版", ar: "للشركات", ru: "Бизнес", it: "Business", pl: "Biznes", nl: "Zakelijk" },
  "ENTERPRISE": { "zh-TW": "企業定制版", ar: "للمؤسسات", ru: "Корпоративный", it: "Enterprise", pl: "Enterprise", nl: "Enterprise" },
  "Custom Quote": { "zh-TW": "定制報價", ar: "عرض سعر مخصص", ru: "По запросу", it: "Preventivo", pl: "Wycena indywidualna", nl: "Op aanvraag" },
  "Run 6-Solver Race": { "zh-TW": "運行 6 路求解競賽", ar: "تشغيل سباق 6 محركات", ru: "Запустить 6 решателей", it: "Avvia gara 6 solver", pl: "Uruchom 6 solverów", nl: "Start 6-solver race" },
  "Export Dieline SVG": { "zh-TW": "匯出刀版 SVG", ar: "تصدير مخطط القص SVG", ru: "Экспорт выкройки SVG", it: "Esporta fustella SVG", pl: "Eksportuj wykrojnik SVG", nl: "Exporteer stanslijn SVG" },
  "Run Real Rebalance & Compare": { "zh-TW": "執行真實重平衡對比", ar: "إعادة توازن ومقارنة حقيقية", ru: "Ребалансировка и сравнение", it: "Ribilancia e confronta", pl: "Zrównoważ i porównaj", nl: "Herbalanceer & vergelijk" },
  "Validation Passed (0 Collisions)": { "zh-TW": "校驗通過 (0 碰撞)", ar: "تم التحقق (0 تصادم)", ru: "Проверка пройдена (0 коллизий)", it: "Verificato (0 collisioni)", pl: "Zaliczono (0 kolizji)", nl: "Geslaagd (0 botsingen)" },
  "Validation Passed": { "zh-TW": "校驗通過", ar: "تم التحقق بنجاح", ru: "Проверка пройдена", it: "Verifica superata", pl: "Walidacja zaliczona", nl: "Validatie geslaagd" },
};

// Reviewed-in-source workflow terminology; draft translations, not native-speaker certification.
const WORKFLOW_TRANSLATIONS: Record<string, Record<LegacySixLanguage | ExtendedSixLanguage, string>> = {
  "Container": {"de": "Container", "fr": "Conteneur", "es": "Contenedor", "pt": "Contêiner", "ja": "コンテナ", "ko": "컨테이너", "zh-TW": "貨櫃", "ar": "الحاوية", "ru": "Контейнер", "it": "Container", "pl": "Kontener", "nl": "Container"},
  "Packaging": {"de": "Verpackung", "fr": "Emballage", "es": "Embalaje", "pt": "Embalagem", "ja": "梱包", "ko": "포장", "zh-TW": "包裝", "ar": "التغليف", "ru": "Упаковка", "it": "Imballaggio", "pl": "Opakowanie", "nl": "Verpakking"},
  "Cargo": {"de": "Fracht", "fr": "Marchandises", "es": "Mercancía", "pt": "Carga", "ja": "貨物", "ko": "화물", "zh-TW": "貨物", "ar": "البضائع", "ru": "Груз", "it": "Merce", "pl": "Ładunek", "nl": "Lading"},
  "Layout": {"de": "Anordnung", "fr": "Disposition", "es": "Distribución", "pt": "Disposição", "ja": "配置", "ko": "배치", "zh-TW": "佈置", "ar": "التوزيع", "ru": "Размещение", "it": "Disposizione", "pl": "Rozmieszczenie", "nl": "Indeling"},
  "Rules": {"de": "Regeln", "fr": "Règles", "es": "Reglas", "pt": "Regras", "ja": "ルール", "ko": "규칙", "zh-TW": "規則", "ar": "القواعد", "ru": "Правила", "it": "Regole", "pl": "Zasady", "nl": "Regels"},
  "Review": {"de": "Prüfen", "fr": "Vérification", "es": "Revisión", "pt": "Revisão", "ja": "確認", "ko": "검토", "zh-TW": "核對", "ar": "المراجعة", "ru": "Проверка", "it": "Verifica", "pl": "Weryfikacja", "nl": "Controle"},
  "Results": {"de": "Ergebnisse", "fr": "Résultats", "es": "Resultados", "pt": "Resultados", "ja": "結果", "ko": "결과", "zh-TW": "結果", "ar": "النتائج", "ru": "Результаты", "it": "Risultati", "pl": "Wyniki", "nl": "Resultaten"},
  "Floor options": {"de": "Bodenoptionen", "fr": "Options de plancher", "es": "Opciones de suelo", "pt": "Opções de piso", "ja": "床面オプション", "ko": "바닥 옵션", "zh-TW": "底托選項", "ar": "خيارات الأرضية", "ru": "Настройки пола", "it": "Opzioni del pianale", "pl": "Opcje podłogi", "nl": "Vloeropties"},
  "Loose layout": {"de": "Anordnung loser Kartons", "fr": "Disposition des cartons en vrac", "es": "Distribución de cajas sueltas", "pt": "Disposição de caixas soltas", "ja": "バラ積み配置", "ko": "낱상자 배치", "zh-TW": "散箱佈置", "ar": "ترتيب الصناديق غير المكدسة على منصات", "ru": "Размещение коробок без паллет", "it": "Disposizione dei colli sfusi", "pl": "Rozmieszczenie kartonów luzem", "nl": "Indeling losse dozen"},
  "Workflow": {"de": "Arbeitsablauf", "fr": "Flux de travail", "es": "Flujo de trabajo", "pt": "Fluxo de trabalho", "ja": "作業手順", "ko": "작업 흐름", "zh-TW": "裝載流程", "ar": "سير العمل", "ru": "Рабочий процесс", "it": "Flusso di lavoro", "pl": "Przebieg pracy", "nl": "Werkstroom"},
  "Step {0} / {1}": {"de": "Schritt {0} / {1}", "fr": "Étape {0} / {1}", "es": "Paso {0} / {1}", "pt": "Etapa {0} / {1}", "ja": "ステップ {0} / {1}", "ko": "{0} / {1}단계", "zh-TW": "步驟 {0} / {1}", "ar": "الخطوة {0} من {1}", "ru": "Шаг {0} из {1}", "it": "Passaggio {0} / {1}", "pl": "Krok {0} / {1}", "nl": "Stap {0} / {1}"},
  "Loading workflow": {"de": "Verladeablauf", "fr": "Processus de chargement", "es": "Proceso de carga", "pt": "Processo de carregamento", "ja": "積載手順", "ko": "적재 절차", "zh-TW": "裝櫃流程", "ar": "سير عمل التحميل", "ru": "Процесс загрузки", "it": "Flusso di carico", "pl": "Proces załadunku", "nl": "Laadproces"},
  "Switch to full 7-step Expert Mode": {"de": "Zum Expertenmodus mit 7 Schritten wechseln", "fr": "Passer au mode expert en 7 étapes", "es": "Cambiar al modo experto de 7 pasos", "pt": "Mudar para o modo avançado de 7 etapas", "ja": "7 ステップのエキスパートモードに切替", "ko": "7단계 전문가 모드로 전환", "zh-TW": "切換至完整 7 步專家模式", "ar": "التبديل إلى وضع الخبير بسبع خطوات", "ru": "Перейти в экспертный режим из 7 шагов", "it": "Passa alla modalità esperto in 7 passaggi", "pl": "Przełącz na tryb eksperta z 7 krokami", "nl": "Schakel naar expertmodus met 7 stappen"},
  "Switch to 3-step Simple Mode": {"de": "Zum einfachen Modus mit 3 Schritten wechseln", "fr": "Passer au mode simple en 3 étapes", "es": "Cambiar al modo simple de 3 pasos", "pt": "Mudar para o modo simples de 3 etapas", "ja": "3 ステップの簡易モードに切替", "ko": "3단계 간편 모드로 전환", "zh-TW": "切換至極簡 3 步模式", "ar": "التبديل إلى الوضع البسيط بثلاث خطوات", "ru": "Перейти в простой режим из 3 шагов", "it": "Passa alla modalità semplice in 3 passaggi", "pl": "Przełącz na tryb prosty z 3 krokami", "nl": "Schakel naar eenvoudige modus met 3 stappen"},
  "Expert Mode": {"de":"Expertenmodus","fr":"Mode expert","es":"Modo experto","pt":"Modo avançado","ja":"エキスパートモード","ko":"전문가 모드","zh-TW":"7 步專家模式","ar":"وضع الخبير","ru":"Режим эксперта","it":"Modalità esperto","pl":"Tryb ekspercki","nl":"Expertmodus"},
  "3-step Simple Mode": {"de":"Einfacher Modus in 3 Schritten","fr":"Mode simple en 3 étapes","es":"Modo simple de 3 pasos","pt":"Modo simples em 3 etapas","ja":"3 ステップの簡易モード","ko":"3단계 간편 모드","zh-TW":"極簡 3 步新手模式","ar":"الوضع البسيط بثلاث خطوات","ru":"Простой режим из 3 шагов","it":"Modalità semplice in 3 passaggi","pl":"Tryb prosty w 3 krokach","nl":"Eenvoudige modus in 3 stappen"},
  "Back": {"de": "Zurück", "fr": "Retour", "es": "Atrás", "pt": "Voltar", "ja": "戻る", "ko": "이전", "zh-TW": "上一步", "ar": "السابق", "ru": "Назад", "it": "Indietro", "pl": "Wstecz", "nl": "Terug"},
  "Next": {"de": "Weiter", "fr": "Suivant", "es": "Siguiente", "pt": "Avançar", "ja": "次へ", "ko": "다음", "zh-TW": "下一步", "ar": "التالي", "ru": "Далее", "it": "Avanti", "pl": "Dalej", "nl": "Volgende"},
  "Cancel": {"de": "Abbrechen", "fr": "Annuler", "es": "Cancelar", "pt": "Cancelar", "ja": "キャンセル", "ko": "취소", "zh-TW": "取消", "ar": "إلغاء", "ru": "Отмена", "it": "Annulla", "pl": "Anuluj", "nl": "Annuleren"},
  "Next · Cargo": {"de": "Weiter · Fracht", "fr": "Suivant · Marchandises", "es": "Siguiente · Mercancía", "pt": "Avançar · Carga", "ja": "次へ · 貨物", "ko": "다음 · 화물", "zh-TW": "下一步 · 錄入貨物", "ar": "التالي · البضائع", "ru": "Далее · Груз", "it": "Avanti · Merce", "pl": "Dalej · Ładunek", "nl": "Volgende · Lading"},
  "Next · Calculate": {"de": "Weiter · Berechnen", "fr": "Suivant · Calculer", "es": "Siguiente · Calcular", "pt": "Avançar · Calcular", "ja": "次へ · 計算", "ko": "다음 · 계산", "zh-TW": "下一步 · 計算方案", "ar": "التالي · الحساب", "ru": "Далее · Расчёт", "it": "Avanti · Calcola", "pl": "Dalej · Oblicz", "nl": "Volgende · Berekenen"},
  "Next · Packaging": {"de": "Weiter · Verpackung", "fr": "Suivant · Emballage", "es": "Siguiente · Embalaje", "pt": "Avançar · Embalagem", "ja": "次へ · 梱包", "ko": "다음 · 포장", "zh-TW": "下一步 · 選包裝", "ar": "التالي · التغليف", "ru": "Далее · Упаковка", "it": "Avanti · Imballaggio", "pl": "Dalej · Opakowanie", "nl": "Volgende · Verpakking"},
  "Next · Floor options": {"de": "Weiter · Bodenoptionen", "fr": "Suivant · Options de plancher", "es": "Siguiente · Opciones de suelo", "pt": "Avançar · Opções de piso", "ja": "次へ · 床面オプション", "ko": "다음 · 바닥 옵션", "zh-TW": "下一步 · 底托選項", "ar": "التالي · خيارات الأرضية", "ru": "Далее · Настройки пола", "it": "Avanti · Opzioni del pianale", "pl": "Dalej · Opcje podłogi", "nl": "Volgende · Vloeropties"},
  "Next · Layout": {"de": "Weiter · Anordnung", "fr": "Suivant · Disposition", "es": "Siguiente · Distribución", "pt": "Avançar · Disposição", "ja": "次へ · 配置", "ko": "다음 · 배치", "zh-TW": "下一步 · 佈置預覽", "ar": "التالي · التوزيع", "ru": "Далее · Размещение", "it": "Avanti · Disposizione", "pl": "Dalej · Rozmieszczenie", "nl": "Volgende · Indeling"},
  "Next · Loose layout": {"de": "Weiter · Lose Kartons", "fr": "Suivant · Cartons en vrac", "es": "Siguiente · Cajas sueltas", "pt": "Avançar · Caixas soltas", "ja": "次へ · バラ積み配置", "ko": "다음 · 낱상자 배치", "zh-TW": "下一步 · 散箱佈置", "ar": "التالي · الصناديق دون منصات", "ru": "Далее · Коробки без паллет", "it": "Avanti · Colli sfusi", "pl": "Dalej · Kartony luzem", "nl": "Volgende · Losse dozen"},
  "Next · Rules": {"de": "Weiter · Regeln", "fr": "Suivant · Règles", "es": "Siguiente · Reglas", "pt": "Avançar · Regras", "ja": "次へ · ルール", "ko": "다음 · 규칙", "zh-TW": "下一步 · 裝載規則", "ar": "التالي · القواعد", "ru": "Далее · Правила", "it": "Avanti · Regole", "pl": "Dalej · Zasady", "nl": "Volgende · Regels"},
  "Next · Review": {"de": "Weiter · Prüfen", "fr": "Suivant · Vérification", "es": "Siguiente · Revisión", "pt": "Avançar · Revisão", "ja": "次へ · 確認", "ko": "다음 · 검토", "zh-TW": "下一步 · 核對計算", "ar": "التالي · المراجعة", "ru": "Далее · Проверка", "it": "Avanti · Verifica", "pl": "Dalej · Weryfikacja", "nl": "Volgende · Controle"},
  "Inner length": {"de": "Innenlänge", "fr": "Longueur intérieure", "es": "Longitud interior", "pt": "Comprimento interno", "ja": "内寸長さ", "ko": "내부 길이", "zh-TW": "內長", "ar": "الطول الداخلي", "ru": "Внутренняя длина", "it": "Lunghezza interna", "pl": "Długość wewnętrzna", "nl": "Binnenlengte"},
  "Inner width": {"de": "Innenbreite", "fr": "Largeur intérieure", "es": "Anchura interior", "pt": "Largura interna", "ja": "内寸幅", "ko": "내부 너비", "zh-TW": "內寬", "ar": "العرض الداخلي", "ru": "Внутренняя ширина", "it": "Larghezza interna", "pl": "Szerokość wewnętrzna", "nl": "Binnenbreedte"},
  "Inner height": {"de": "Innenhöhe", "fr": "Hauteur intérieure", "es": "Altura interior", "pt": "Altura interna", "ja": "内寸高さ", "ko": "내부 높이", "zh-TW": "內高", "ar": "الارتفاع الداخلي", "ru": "Внутренняя высота", "it": "Altezza interna", "pl": "Wysokość wewnętrzna", "nl": "Binnenhoogte"},
  "Door width": {"de": "Türbreite", "fr": "Largeur de porte", "es": "Anchura de puerta", "pt": "Largura da porta", "ja": "扉の幅", "ko": "문 너비", "zh-TW": "門寬", "ar": "عرض الباب", "ru": "Ширина двери", "it": "Larghezza porta", "pl": "Szerokość drzwi", "nl": "Deurbreedte"},
  "Door height": {"de": "Türhöhe", "fr": "Hauteur de porte", "es": "Altura de puerta", "pt": "Altura da porta", "ja": "扉の高さ", "ko": "문 높이", "zh-TW": "門高", "ar": "ارتفاع الباب", "ru": "Высота двери", "it": "Altezza porta", "pl": "Wysokość drzwi", "nl": "Deurhoogte"},
  "Maximum payload": {"de": "Maximale Nutzlast", "fr": "Charge utile maximale", "es": "Carga útil máxima", "pt": "Carga útil máxima", "ja": "最大積載重量", "ko": "최대 적재 중량", "zh-TW": "最大淨載重", "ar": "الحمولة الصافية القصوى", "ru": "Максимальная полезная нагрузка", "it": "Portata utile massima", "pl": "Maksymalna ładowność", "nl": "Maximaal laadvermogen"},
  "Rear door clearance": {"de": "Freiraum an der Hecktür", "fr": "Dégagement à la porte arrière", "es": "Espacio libre en la puerta trasera", "pt": "Folga na porta traseira", "ja": "後部ドアの余裕", "ko": "후면 도어 여유 공간", "zh-TW": "尾門預留淨空", "ar": "الخلوص عند الباب الخلفي", "ru": "Зазор у задней двери", "it": "Spazio libero alla porta posteriore", "pl": "Luz przy tylnych drzwiach", "nl": "Vrije ruimte bij achterdeur"},
  "Buffer for lashing & doors": {"de": "Reserve für Ladungssicherung und Türen", "fr": "Réserve pour l’arrimage et les portes", "es": "Reserva para amarre y puertas", "pt": "Reserva para amarração e portas", "ja": "固縛・扉用の余裕", "ko": "고정 및 문을 위한 여유 공간", "zh-TW": "用於綁帶與關門", "ar": "مساحة احتياطية للتثبيت والأبواب", "ru": "Резерв для крепления и дверей", "it": "Margine per ancoraggio e porte", "pl": "Rezerwa na mocowanie i drzwi", "nl": "Marge voor vastzetten en deuren"},
  "Payload covers cargo, packaging and accessories in the container. Verify the equipment plate and route limits for the shipment.": {"de": "Die Nutzlast umfasst Fracht, Verpackung und Zubehör im Container. Prüfen Sie das Typenschild und die Streckenlimits für den Transport.", "fr": "La charge utile comprend les marchandises, les emballages et les accessoires dans le conteneur. Vérifiez la plaque de l’équipement et les limites de l’itinéraire pour l’expédition.", "es": "La carga útil incluye mercancía, embalajes y accesorios dentro del contenedor. Compruebe la placa del equipo y los límites de la ruta para el envío.", "pt": "A carga útil inclui mercadorias, embalagens e acessórios no contêiner. Verifique a placa do equipamento e os limites da rota para o embarque.", "ja": "積載重量にはコンテナ内の貨物、梱包材、付属品が含まれます。出荷時は機器の銘板と輸送経路の制限を確認してください。", "ko": "적재 중량에는 컨테이너 내 화물, 포장재 및 부속품이 포함됩니다. 운송 전 장비 명판과 경로별 제한을 확인하세요.", "zh-TW": "淨載重包含櫃內貨物、包裝與附件。出貨時請核對設備銘牌及路線限重。", "ar": "تشمل الحمولة الصافية البضائع والتغليف والملحقات داخل الحاوية. تحقق من لوحة بيانات المعدات وحدود المسار للشحنة.", "ru": "Полезная нагрузка включает груз, упаковку и принадлежности в контейнере. Для отправки проверьте табличку оборудования и ограничения маршрута.", "it": "La portata utile comprende merce, imballaggi e accessori nel container. Verificare la targhetta dell’attrezzatura e i limiti del percorso per la spedizione.", "pl": "Ładowność obejmuje ładunek, opakowania i wyposażenie w kontenerze. Przed wysyłką sprawdź tabliczkę znamionową i ograniczenia trasy.", "nl": "Het laadvermogen omvat lading, verpakking en accessoires in de container. Controleer voor de zending het typeplaatje en de routebeperkingen."},
  "When disabled, other cargo cannot be stacked on this product.": {"de": "Wenn deaktiviert, darf keine andere Fracht auf diesem Produkt gestapelt werden.", "fr": "Si désactivé, aucune autre marchandise ne peut être empilée sur ce produit.", "es": "Si se desactiva, no se pueden apilar otras mercancías sobre este producto.", "pt": "Quando desativado, outras cargas não podem ser empilhadas sobre este produto.", "ja": "無効にすると、この製品の上に他の貨物を積めません。", "ko": "비활성화하면 이 제품 위에 다른 화물을 쌓을 수 없습니다.", "zh-TW": "關閉後，其他貨物不得堆疊在此產品上方。", "ar": "عند التعطيل لا يجوز تكديس بضائع أخرى فوق هذا المنتج.", "ru": "Если отключено, на этот товар нельзя укладывать другой груз.", "it": "Se disattivato, non è possibile impilare altre merci su questo prodotto.", "pl": "Po wyłączeniu nie wolno układać innego ładunku na tym produkcie.", "nl": "Indien uitgeschakeld mag geen andere lading op dit product worden gestapeld."},
  "When enabled, this product must stay on the vehicle floor.": {"de": "Wenn aktiviert, muss dieses Produkt auf dem Fahrzeugboden stehen.", "fr": "Si activé, ce produit doit rester sur le plancher du véhicule.", "es": "Si se activa, este producto debe permanecer en el suelo del vehículo.", "pt": "Quando ativado, este produto deve ficar no piso do veículo.", "ja": "有効にすると、この製品は車両の床面に配置する必要があります。", "ko": "활성화하면 이 제품은 운송 장비 바닥에 배치해야 합니다.", "zh-TW": "開啟後，此產品必須放置於載具地板上。", "ar": "عند التفعيل يجب وضع هذا المنتج على أرضية المركبة.", "ru": "Если включено, этот товар должен находиться на полу транспортного средства.", "it": "Se attivato, questo prodotto deve restare sul pianale del veicolo.", "pl": "Po włączeniu produkt musi znajdować się na podłodze pojazdu.", "nl": "Indien ingeschakeld moet dit product op de voertuigvloer staan."},
  "Maximum layers": {"de": "Maximale Lagenzahl", "fr": "Nombre maximal de couches", "es": "Máximo de capas", "pt": "Máximo de camadas", "ja": "最大段数", "ko": "최대 적재 단수", "zh-TW": "層數上限", "ar": "الحد الأقصى للطبقات", "ru": "Максимум ярусов", "it": "Numero massimo di strati", "pl": "Maksymalna liczba warstw", "nl": "Maximaal aantal lagen"},
  "0 = automatic by vehicle height": {"de": "0 = automatisch nach Fahrzeughöhe", "fr": "0 = automatique selon la hauteur du véhicule", "es": "0 = automático según la altura del vehículo", "pt": "0 = automático pela altura do veículo", "ja": "0 = 車両高さに応じて自動", "ko": "0 = 운송 장비 높이에 따라 자동", "zh-TW": "0 = 自動按載具高度", "ar": "0 = تلقائي وفق ارتفاع المركبة", "ru": "0 = автоматически по высоте ТС", "it": "0 = automatico in base all’altezza del veicolo", "pl": "0 = automatycznie według wysokości pojazdu", "nl": "0 = automatisch op basis van voertuighoogte"},
  "Loading rules": {"de": "Verladeregeln", "fr": "Règles de chargement", "es": "Reglas de carga", "pt": "Regras de carregamento", "ja": "積載ルール", "ko": "적재 규칙", "zh-TW": "裝載規則", "ar": "قواعد التحميل", "ru": "Правила загрузки", "it": "Regole di carico", "pl": "Zasady załadunku", "nl": "Laadregels"},
  "Projects and records": {"de": "Projekte und Unterlagen", "fr": "Projets et dossiers", "es": "Proyectos y registros", "pt": "Projetos e registros", "ja": "プロジェクトと記録", "ko": "프로젝트 및 기록", "zh-TW": "專案與資料", "ar": "المشاريع والسجلات", "ru": "Проекты и документы", "it": "Progetti e documenti", "pl": "Projekty i dokumentacja", "nl": "Projecten en dossiers"},
  "Save local plans, packaging revisions and field records": {"de": "Lokale Pläne, Verpackungsversionen und Einsatzprotokolle speichern", "fr": "Enregistrer les plans locaux, les révisions d’emballage et les relevés terrain", "es": "Guardar planes locales, revisiones de embalaje y registros de campo", "pt": "Salvar planos locais, revisões de embalagem e registros de campo", "ja": "ローカルプラン、梱包履歴、現場記録を保存", "ko": "로컬 계획, 포장 개정 및 현장 기록 저장", "zh-TW": "儲存本機方案、包裝版本及現場資料", "ar": "حفظ الخطط المحلية ومراجعات التغليف والسجلات الميدانية", "ru": "Сохранение локальных планов, версий упаковки и полевых записей", "it": "Salva piani locali, revisioni degli imballaggi e registri operativi", "pl": "Zapisuj lokalne plany, wersje opakowań i zapisy terenowe", "nl": "Lokale plannen, verpakkingsrevisies en praktijkgegevens opslaan"},
  "Loading optimization": {"de": "Verladeoptimierung", "fr": "Optimisation du chargement", "es": "Optimización de carga", "pt": "Otimização de carregamento", "ja": "積載最適化", "ko": "적재 최적화", "zh-TW": "裝載最佳化", "ar": "تحسين التحميل", "ru": "Оптимизация загрузки", "it": "Ottimizzazione del carico", "pl": "Optymalizacja załadunku", "nl": "Laadoptimalisatie"},
  "Set bearing limits, adjust positions and compare containers": {"de": "Traglastgrenzen festlegen, Positionen anpassen und Container vergleichen", "fr": "Définir les limites de portance, ajuster les positions et comparer les conteneurs", "es": "Establecer límites de carga soportada, ajustar posiciones y comparar contenedores", "pt": "Definir limites de sustentação, ajustar posições e comparar contêineres", "ja": "耐荷重制限の設定、位置調整、コンテナ比較", "ko": "지지 하중 제한 설정, 위치 조정 및 컨테이너 비교", "zh-TW": "設定承重限制、調整箱位及比較貨櫃", "ar": "ضبط حدود التحمل وتعديل المواضع ومقارنة الحاويات", "ru": "Настройка несущей нагрузки, корректировка позиций и сравнение контейнеров", "it": "Imposta limiti di portata, regola le posizioni e confronta i container", "pl": "Ustaw limity nośności, dostosuj pozycje i porównaj kontenery", "nl": "Draaglastlimieten instellen, posities aanpassen en containers vergelijken"},
  "Delivery and warehouse": {"de": "Übergabe und Lager", "fr": "Livraison et entrepôt", "es": "Entrega y almacén", "pt": "Entrega e armazém", "ja": "引き渡しと倉庫", "ko": "인도 및 창고", "zh-TW": "交付與倉儲", "ar": "التسليم والمستودع", "ru": "Передача и склад", "it": "Consegna e magazzino", "pl": "Przekazanie i magazyn", "nl": "Overdracht en magazijn"},
  "Generate customer reports and warehouse instructions": {"de": "Kundenberichte und Lageranweisungen erstellen", "fr": "Générer les rapports clients et les instructions d’entrepôt", "es": "Generar informes para clientes e instrucciones de almacén", "pt": "Gerar relatórios para clientes e instruções de armazém", "ja": "顧客向け報告書と倉庫作業指示書を生成", "ko": "고객 보고서 및 창고 작업 지침 생성", "zh-TW": "產生客戶報告與倉儲作業指引", "ar": "إنشاء تقارير العملاء وتعليمات المستودع", "ru": "Создание отчётов для клиентов и складских инструкций", "it": "Genera rapporti per i clienti e istruzioni di magazzino", "pl": "Generuj raporty dla klientów i instrukcje magazynowe", "nl": "Klantrapporten en magazijninstructies genereren"},
  "Plan management and advanced loading tools": {"de": "Planverwaltung und erweiterte Verladewerkzeuge", "fr": "Gestion des plans et outils de chargement avancés", "es": "Gestión de planes y herramientas avanzadas de carga", "pt": "Gestão de planos e ferramentas avançadas de carregamento", "ja": "プラン管理と高度な積載ツール", "ko": "계획 관리 및 고급 적재 도구", "zh-TW": "方案管理與進階裝載工具", "ar": "إدارة الخطط وأدوات التحميل المتقدمة", "ru": "Управление планами и расширенные инструменты загрузки", "it": "Gestione piani e strumenti di carico avanzati", "pl": "Zarządzanie planami i zaawansowane narzędzia załadunku", "nl": "Planbeheer en geavanceerde laadtools"},
  "Plan tool categories": {"de": "Kategorien der Planwerkzeuge", "fr": "Catégories des outils de planification", "es": "Categorías de herramientas de planificación", "pt": "Categorias de ferramentas de planejamento", "ja": "プランツールの分類", "ko": "계획 도구 분류", "zh-TW": "方案工具分類", "ar": "فئات أدوات التخطيط", "ru": "Категории инструментов планирования", "it": "Categorie degli strumenti di pianificazione", "pl": "Kategorie narzędzi planowania", "nl": "Categorieën van plangereedschappen"},
  "Vehicle inner length": {"de": "Fahrzeug-Innenlänge", "fr": "Longueur intérieure du véhicule", "es": "Longitud interior del vehículo", "pt": "Comprimento interno do veículo", "ja": "車両内寸長さ", "ko": "운송 장비 내부 길이", "zh-TW": "載具內長", "ar": "الطول الداخلي للمركبة", "ru": "Внутренняя длина транспортного средства", "it": "Lunghezza interna del veicolo", "pl": "Długość wewnętrzna pojazdu", "nl": "Binnenlengte voertuig"},
  "Vehicle inner width": {"de": "Fahrzeug-Innenbreite", "fr": "Largeur intérieure du véhicule", "es": "Anchura interior del vehículo", "pt": "Largura interna do veículo", "ja": "車両内寸幅", "ko": "운송 장비 내부 너비", "zh-TW": "載具內寬", "ar": "العرض الداخلي للمركبة", "ru": "Внутренняя ширина транспортного средства", "it": "Larghezza interna del veicolo", "pl": "Szerokość wewnętrzna pojazdu", "nl": "Binnenbreedte voertuig"},
  "Vehicle inner height": {"de": "Fahrzeug-Innenhöhe", "fr": "Hauteur intérieure du véhicule", "es": "Altura interior del vehículo", "pt": "Altura interna do veículo", "ja": "車両内寸高さ", "ko": "운송 장비 내부 높이", "zh-TW": "載具內高", "ar": "الارتفاع الداخلي للمركبة", "ru": "Внутренняя высота транспортного средства", "it": "Altezza interna del veicolo", "pl": "Wysokość wewnętrzna pojazdu", "nl": "Binnenhoogte voertuig"},
  "Door opening width": {"de": "Breite der Türöffnung", "fr": "Largeur d’ouverture de porte", "es": "Anchura de apertura de puerta", "pt": "Largura da abertura da porta", "ja": "ドア開口幅", "ko": "도어 개구부 너비", "zh-TW": "門洞寬度", "ar": "عرض فتحة الباب", "ru": "Ширина дверного проёма", "it": "Larghezza apertura porta", "pl": "Szerokość otworu drzwiowego", "nl": "Breedte deuropening"},
  "Door opening height": {"de": "Höhe der Türöffnung", "fr": "Hauteur d’ouverture de porte", "es": "Altura de apertura de puerta", "pt": "Altura da abertura da porta", "ja": "ドア開口高さ", "ko": "도어 개구부 높이", "zh-TW": "門洞高度", "ar": "ارتفاع فتحة الباب", "ru": "Высота дверного проёма", "it": "Altezza apertura porta", "pl": "Wysokość otworu drzwiowego", "nl": "Hoogte deuropening"},
  "Vehicle maximum payload": {"de": "Maximale Fahrzeugnutzlast", "fr": "Charge utile maximale du véhicule", "es": "Carga útil máxima del vehículo", "pt": "Carga útil máxima do veículo", "ja": "車両の最大積載重量", "ko": "운송 장비 최대 적재 중량", "zh-TW": "載具最大淨載重", "ar": "الحمولة الصافية القصوى للمركبة", "ru": "Максимальная грузоподъёмность транспортного средства", "it": "Portata utile massima del veicolo", "pl": "Maksymalna ładowność pojazdu", "nl": "Maximaal laadvermogen voertuig"},
  "Clearance": {"de": "Freiraum", "fr": "Jeu", "es": "Holgura", "pt": "Folga", "ja": "クリアランス", "ko": "여유 간격", "zh-TW": "安全間隙", "ar": "الخلوص", "ru": "Зазор", "it": "Gioco", "pl": "Luz", "nl": "Speling"},
  "Deducted from the usable interior space": {"de": "Wird vom nutzbaren Innenraum abgezogen", "fr": "Déduit de l’espace intérieur utilisable", "es": "Se resta del espacio interior utilizable", "pt": "Descontado do espaço interno utilizável", "ja": "有効な内部空間から差し引き", "ko": "유효 내부 공간에서 차감", "zh-TW": "從有效內部空間扣除", "ar": "يُخصم من الحيز الداخلي القابل للاستخدام", "ru": "Вычитается из полезного внутреннего пространства", "it": "Sottratto dallo spazio interno utilizzabile", "pl": "Odejmowane od użytecznej przestrzeni wewnętrznej", "nl": "Afgetrokken van de bruikbare binnenruimte"},
  "Calculate loading": {"de": "Verladung berechnen", "fr": "Calculer le chargement", "es": "Calcular la carga", "pt": "Calcular o carregamento", "ja": "積載を計算", "ko": "적재 계산", "zh-TW": "計算裝櫃", "ar": "حساب التحميل", "ru": "Рассчитать загрузку", "it": "Calcola il carico", "pl": "Oblicz załadunek", "nl": "Belading berekenen"},
  "Calculate pallets": {"de": "Palettierung berechnen", "fr": "Calculer la palettisation", "es": "Calcular la paletización", "pt": "Calcular a paletização", "ja": "パレット積みを計算", "ko": "팔레트 적재 계산", "zh-TW": "計算打托", "ar": "حساب ترتيب المنصات", "ru": "Рассчитать укладку на паллеты", "it": "Calcola la pallettizzazione", "pl": "Oblicz paletyzację", "nl": "Palletisering berekenen"},
  "Interior, door and payload": {"de": "Innenraum, Tür und Nutzlast", "fr": "Intérieur, porte et charge utile", "es": "Interior, puerta y carga útil", "pt": "Interior, porta e carga útil", "ja": "内寸・ドア・積載重量", "ko": "내부 공간, 도어 및 적재 중량", "zh-TW": "內部尺寸、門洞與淨載重", "ar": "الحيز الداخلي والباب والحمولة الصافية", "ru": "Внутренние размеры, дверь и полезная нагрузка", "it": "Interno, porta e portata utile", "pl": "Wnętrze, drzwi i ładowność", "nl": "Binnenruimte, deur en laadvermogen"},
  "Can support cargo": {"de": "Kann Fracht tragen", "fr": "Peut supporter une charge", "es": "Puede soportar carga", "pt": "Pode sustentar carga", "ja": "荷物を支持可能", "ko": "화물 지지 가능", "zh-TW": "可承托貨物", "ar": "يمكنه تحمل البضائع", "ru": "Может нести груз сверху", "it": "Può sostenere il carico", "pl": "Może podpierać ładunek", "nl": "Kan lading dragen"},
  "0 removes the manual layer cap. Vehicle height, door height, support and payload limits still apply.": {"de": "0 hebt die manuelle Lagenbegrenzung auf. Fahrzeughöhe, Türhöhe, Abstützung und Nutzlastgrenzen gelten weiterhin.", "fr": "0 supprime la limite manuelle de couches. Les limites de hauteur du véhicule et de la porte, de support et de charge utile restent applicables.", "es": "0 elimina el límite manual de capas. Siguen vigentes los límites de altura del vehículo, altura de puerta, soporte y carga útil.", "pt": "0 remove o limite manual de camadas. Os limites de altura do veículo e da porta, sustentação e carga útil continuam válidos.", "ja": "0 は手動の段数制限を解除します。車両高さ、ドア高さ、支持条件、積載重量の制限は引き続き適用されます。", "ko": "0은 수동 적재 단수 제한을 해제합니다. 운송 장비 높이, 도어 높이, 지지 조건 및 적재 중량 제한은 계속 적용됩니다.", "zh-TW": "0 取消手動層數上限。載具高度、門洞高度、承托及淨載重限制仍然適用。", "ar": "تزيل القيمة 0 الحد اليدوي للطبقات. تظل قيود ارتفاع المركبة والباب والدعم والحمولة الصافية سارية.", "ru": "0 снимает ручное ограничение числа ярусов. Ограничения высоты транспорта и дверей, опоры и полезной нагрузки сохраняются.", "it": "0 rimuove il limite manuale degli strati. Restano validi i limiti di altezza del veicolo e della porta, di supporto e di portata utile.", "pl": "0 usuwa ręczny limit warstw. Nadal obowiązują ograniczenia wysokości pojazdu i drzwi, podparcia oraz ładowności.", "nl": "0 verwijdert de handmatige laaglimiet. De beperkingen voor voertuig- en deurhoogte, ondersteuning en laadvermogen blijven gelden."},
  "Absolute": {"de": "Absolut", "fr": "Absolu", "es": "Absoluto", "pt": "Absoluto", "ja": "絶対座標", "ko": "절대 좌표", "zh-TW": "絕對座標", "ar": "مطلق", "ru": "Абсолютные", "it": "Assoluto", "pl": "Bezwzględne", "nl": "Absoluut"},
  "Action": {"de": "Aktion", "fr": "Action", "es": "Acción", "pt": "Ação", "ja": "操作", "ko": "작업", "zh-TW": "操作", "ar": "إجراء", "ru": "Действие", "it": "Azione", "pl": "Akcja", "nl": "Actie"},
  "Actions": {"de": "Aktionen", "fr": "Actions", "es": "Acciones", "pt": "Ações", "ja": "操作", "ko": "작업 목록", "zh-TW": "操作項目", "ar": "الإجراءات", "ru": "Действия", "it": "Azioni", "pl": "Akcje", "nl": "Acties"},
  "Active": {"de": "Aktiv", "fr": "Actif", "es": "Activo", "pt": "Ativo", "ja": "有効", "ko": "활성", "zh-TW": "使用中", "ar": "نشط", "ru": "Активно", "it": "Attivo", "pl": "Aktywny", "nl": "Actief"},
  "Active Role": {"de": "Aktive Rolle", "fr": "Rôle actif", "es": "Rol activo", "pt": "Função ativa", "ja": "現在のロール", "ko": "현재 역할", "zh-TW": "目前角色", "ar": "الدور النشط", "ru": "Активная роль", "it": "Ruolo attivo", "pl": "Aktywna rola", "nl": "Actieve rol"},
  "Active View": {"de": "Aktive Ansicht", "fr": "Vue active", "es": "Vista activa", "pt": "Visualização ativa", "ja": "現在のビュー", "ko": "현재 보기", "zh-TW": "目前檢視", "ar": "العرض النشط", "ru": "Активный вид", "it": "Vista attiva", "pl": "Aktywny widok", "nl": "Actieve weergave"},
  "Add": {"de": "Hinzufügen", "fr": "Ajouter", "es": "Añadir", "pt": "Adicionar", "ja": "追加", "ko": "추가", "zh-TW": "新增", "ar": "إضافة", "ru": "Добавить", "it": "Aggiungi", "pl": "Dodaj", "nl": "Toevoegen"},
  "Accessory": {"de": "Zubehör", "fr": "Accessoire", "es": "Accesorio", "pt": "Acessório", "ja": "付属品", "ko": "부속품", "zh-TW": "附件", "ar": "ملحق", "ru": "Принадлежность", "it": "Accessorio", "pl": "Akcesorium", "nl": "Accessoire"},
  "Accessory name": {"de": "Zubehörname", "fr": "Nom de l’accessoire", "es": "Nombre del accesorio", "pt": "Nome do acessório", "ja": "付属品名", "ko": "부속품 이름", "zh-TW": "附件名稱", "ar": "اسم الملحق", "ru": "Название принадлежности", "it": "Nome accessorio", "pl": "Nazwa akcesorium", "nl": "Naam accessoire"},
  "Accept invite": {"de": "Einladung annehmen", "fr": "Accepter l’invitation", "es": "Aceptar invitación", "pt": "Aceitar convite", "ja": "招待を承認", "ko": "초대 수락", "zh-TW": "接受邀請", "ar": "قبول الدعوة", "ru": "Принять приглашение", "it": "Accetta invito", "pl": "Zaakceptuj zaproszenie", "nl": "Uitnodiging accepteren"},
  "Account and cloud projects": {"de": "Konto und Cloud-Projekte", "fr": "Compte et projets cloud", "es": "Cuenta y proyectos en la nube", "pt": "Conta e projetos na nuvem", "ja": "アカウントとクラウドプロジェクト", "ko": "계정 및 클라우드 프로젝트", "zh-TW": "帳號與雲端專案", "ar": "الحساب والمشاريع السحابية", "ru": "Учётная запись и облачные проекты", "it": "Account e progetti cloud", "pl": "Konto i projekty w chmurze", "nl": "Account en cloudprojecten"},
  "Actual cargo": {"de": "Tatsächliche Fracht", "fr": "Marchandise réelle", "es": "Carga real", "pt": "Carga real", "ja": "実測貨物", "ko": "실제 화물", "zh-TW": "實際貨物", "ar": "البضاعة الفعلية", "ru": "Фактический груз", "it": "Merce effettiva", "pl": "Rzeczywisty ładunek", "nl": "Werkelijke lading"},
  "Actual Cartons": {"de": "Tatsächliche Kartons", "fr": "Cartons réels", "es": "Cajas reales", "pt": "Caixas reais", "ja": "実測箱数", "ko": "실제 박스 수", "zh-TW": "實際箱數", "ar": "الصناديق الفعلية", "ru": "Фактически коробок", "it": "Colli effettivi", "pl": "Rzeczywiste kartony", "nl": "Werkelijke dozen"},
  "Actual Field Log": {"de": "Tatsächliches Einsatzprotokoll", "fr": "Journal terrain réel", "es": "Registro de campo real", "pt": "Registro de campo real", "ja": "現場実績ログ", "ko": "실제 현장 기록", "zh-TW": "現場實測紀錄", "ar": "السجل الميداني الفعلي", "ru": "Фактический полевой журнал", "it": "Registro operativo effettivo", "pl": "Rzeczywisty dziennik terenowy", "nl": "Werkelijk praktijklogboek"},
  "Actual Gross kg": {"de": "Tatsächliches Bruttogewicht kg", "fr": "Poids brut réel kg", "es": "Peso bruto real kg", "pt": "Peso bruto real kg", "ja": "実測総重量 kg", "ko": "실제 총중량 kg", "zh-TW": "實際毛重 kg", "ar": "الوزن الإجمالي الفعلي كجم", "ru": "Фактический вес брутто, кг", "it": "Peso lordo effettivo kg", "pl": "Rzeczywista masa brutto kg", "nl": "Werkelijk brutogewicht kg"},
  "Actual loaded quantity": {"de": "Tatsächlich geladene Menge", "fr": "Quantité réellement chargée", "es": "Cantidad realmente cargada", "pt": "Quantidade realmente carregada", "ja": "実測積載数量", "ko": "실제 적재 수량", "zh-TW": "實際裝載數量", "ar": "الكمية المحملة فعلياً", "ru": "Фактически загружено", "it": "Quantità effettivamente caricata", "pl": "Rzeczywista załadowana ilość", "nl": "Werkelijk geladen aantal"},
  "Actual loose cartons": {"de": "Tatsächliche lose Kartons", "fr": "Cartons en vrac réels", "es": "Cajas sueltas reales", "pt": "Caixas soltas reais", "ja": "実測バラ積み箱数", "ko": "실제 낱상자 수", "zh-TW": "實際散箱數", "ar": "الصناديق المفردة الفعلية", "ru": "Фактически коробок без паллет", "it": "Colli sfusi effettivi", "pl": "Rzeczywiste kartony luzem", "nl": "Werkelijke losse dozen"},
  "Actual packaging": {"de": "Tatsächliche Verpackung", "fr": "Emballage réel", "es": "Embalaje real", "pt": "Embalagem real", "ja": "実測梱包", "ko": "실제 포장", "zh-TW": "實際包裝", "ar": "التغليف الفعلي", "ru": "Фактическая упаковка", "it": "Imballaggio effettivo", "pl": "Rzeczywiste opakowanie", "nl": "Werkelijke verpakking"},
  "Actual review": {"de": "Ist-Auswertung", "fr": "Revue des réalisations", "es": "Revisión real", "pt": "Revisão real", "ja": "実績レビュー", "ko": "실적 검토", "zh-TW": "實測覆核", "ar": "مراجعة النتائج الفعلية", "ru": "Фактический обзор", "it": "Verifica effettiva", "pl": "Przegląd rzeczywisty", "nl": "Werkelijke controle"},
  "Actual volume": {"de": "Tatsächliches Volumen", "fr": "Volume réel", "es": "Volumen real", "pt": "Volume real", "ja": "実測容積", "ko": "실제 부피", "zh-TW": "實際體積", "ar": "الحجم الفعلي", "ru": "Фактический объём", "it": "Volume effettivo", "pl": "Rzeczywista objętość", "nl": "Werkelijk volume"},
};

export function translateLocaleFromEnglish(englishText: string, language: UiLanguage): string | undefined {
  if (language === "zh" || language === "en") return undefined;
  const unitKey = englishText === "Finish editing numbers before changing the units." ? "Complete numeric inputs before switching units." : englishText;
  if (Object.hasOwn(UNIT_TRANSLATIONS, unitKey)) return UNIT_TRANSLATIONS[unitKey][language];
  if (Object.hasOwn(WORKFLOW_TRANSLATIONS, englishText)) return WORKFLOW_TRANSLATIONS[englishText][language];
  if (language === "es" || language === "de" || language === "fr" || language === "ja" || language === "ko" || language === "pt") {
    const entry = Object.hasOwn(TRANSLATIONS, englishText) ? TRANSLATIONS[englishText] : undefined;
    return entry ? entry[language] : undefined;
  }
  const ext = Object.hasOwn(EXTENDED_TRANSLATIONS, englishText) ? EXTENDED_TRANSLATIONS[englishText] : undefined;
  return ext ? ext[language] : undefined;
}

import { supplementalLabel } from "./ui-supplement.ts";
import { REAR_PATH_COPY } from "./rear-path-copy.ts";
import { gapFindingKindFromEnglish, gapFindingText } from "./gap-finding-copy.ts";
import { MIXED_GAP_COPY, mixedGapText } from "./mixed-gap-copy.ts";
import { translateWorkbenchMenu } from "./ui-workbench-menu-locales.ts";
import { translateLandingMarketing } from "./ui-landing-marketing.ts";
import { translateLandingJourney } from "./ui-landing-journey.ts";
import { translateFieldManual } from "./ui-field-manual.ts";
import { translateFieldJournal } from "./ui-field-journal.ts";
import { translateWorkbenchResidual } from "./ui-workbench-residual-locales.ts";
import { translateDeepWorkbench } from "./ui-workbench-deep-batch.ts";
import { translateWorkbenchResultTab } from "./ui-workbench-result-tabs.ts";
import { freightLabel } from "./annual-freight-labels.ts";
import { translateResultOverview } from "./ui-result-overview-locales.ts";
import { translatePublicRouteEntry } from "./ui-public-route-locales.ts";
import { translateWorkspaceLabel } from "./ui-workspace-labels.ts";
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
    fr: "Palettisez tout ou combinez palettes et cartons non palettisés",
    ja: "全貨物をパレットに積むか、一部の箱をバラ積みで混載",
    ko: "전량을 팔레트에 싣거나 일부 상자를 따로 혼적합니다",
    pt: "Paletize toda a carga ou misture paletes com caixas soltas",
  },
  "Load loose cartons": {
    es: "Cargar cajas sueltas", de: "Lose Kartons laden", fr: "Charger les cartons sans palette",
    ja: "バラ積み（直接積載）", ko: "상자 직접 적재", pt: "Carregar caixas soltas",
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
    es: "Capacidad de carga de un solo producto", de: "Ladekapazität für ein Produkt", fr: "Capacité de chargement par produit",
    ja: "単品最大積載数", ko: "단일 품목 최대 적재 수량", pt: "Capacidade de carga de um produto",
  },
  "Estimate capacity for one product": {
    es: "Calcula cuántas unidades de un producto caben",
    de: "Maximale Stückzahl eines Produkts abschätzen",
    fr: "Estimez le nombre maximal d’unités à charger",
    ja: "1品目の最大積載可能数を試算",
    ko: "단일 품목의 최대 적재 수량 산출",
    pt: "Estime quantas unidades de um produto cabem",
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
  "Total cartons": { es: "Total cajas", de: "Kartons gesamt", fr: "Nombre total de cartons", ja: "合計箱数", ko: "총 박스 수", pt: "Total de caixas" },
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
  "Save": {"zh-TW": "儲存", "ar": "حفظ", "ru": "Сохранить", "it": "Salva", "pl": "Zapisz", "nl": "Opslaan"},
  "Base height": {"zh-TW": "底座高度", "ar": "ارتفاع القاعدة", "ru": "Высота основания", "it": "Altezza della base", "pl": "Wysokość podstawy", "nl": "Hoogte van de basis"},
  "Choose a container and loading method": {"zh-TW": "選擇櫃型與裝載方式", "ar": "اختر الحاوية وطريقة التحميل", "ru": "Выберите контейнер и способ загрузки", "it": "Scegli il container e il metodo di carico", "pl": "Wybierz kontener i sposób załadunku", "nl": "Kies een container en laadwijze"},
  "Select a container or vehicle and choose how to prepare the cargo.": {"zh-TW": "請選擇貨櫃或車輛，並設定貨物的裝載準備方式。", "ar": "اختر حاوية أو مركبة وحدّد طريقة تجهيز البضائع.", "ru": "Выберите контейнер или автомобиль и способ подготовки груза.", "it": "Scegli un container o un veicolo e come preparare il carico.", "pl": "Wybierz kontener lub pojazd i sposób przygotowania ładunku.", "nl": "Kies een container of voertuig en bepaal hoe je de lading voorbereidt."},
  "Quick start": {"zh-TW": "快速開始", "ar": "بدء سريع", "ru": "Быстрый старт", "it": "Avvio rapido", "pl": "Szybki start", "nl": "Snel aan de slag"},
  "40HQ Loose (Skip to Cargo)": {"zh-TW": "40HQ 散箱直裝（跳至錄貨）", "ar": "40HQ تحميل دون منصات (الانتقال إلى إدخال البضائع)", "ru": "40HQ без поддонов (к вводу груза)", "it": "40HQ sfuso (passa all’inserimento del carico)", "pl": "40HQ bez palet (przejdź do ładunku)", "nl": "40HQ los laden (naar lading)"},
  "20GP Loose (Skip to Cargo)": {"zh-TW": "20GP 散箱直裝（跳至錄貨）", "ar": "20GP تحميل دون منصات (الانتقال إلى إدخال البضائع)", "ru": "20GP без поддонов (к вводу груза)", "it": "20GP sfuso (passa all’inserimento del carico)", "pl": "20GP bez palet (przejdź do ładunku)", "nl": "20GP los laden (naar lading)"},
  "40HQ Palletized": {"zh-TW": "40HQ 棧板裝載", "ar": "40HQ تحميل على منصات", "ru": "40HQ на поддонах", "it": "40HQ su pallet", "pl": "40HQ na paletach", "nl": "40HQ laden op pallets"},
  "Container or vehicle": {"zh-TW": "貨櫃或車輛", "ar": "الحاوية أو المركبة", "ru": "Контейнер или автомобиль", "it": "Container o veicolo", "pl": "Kontener lub pojazd", "nl": "Container of voertuig"},
  "Space library": {"zh-TW": "裝載空間庫", "ar": "مكتبة مساحات التحميل", "ru": "Библиотека грузовых отсеков", "it": "Libreria degli spazi di carico", "pl": "Biblioteka przestrzeni ładunkowych", "nl": "Bibliotheek laadruimtes"},
  "Space preset": {"zh-TW": "預設裝載空間", "ar": "نموذج مساحة التحميل", "ru": "Шаблон грузового отсека", "it": "Modello di spazio di carico", "pl": "Szablon przestrzeni ładunkowej", "nl": "Standaard laadruimte"},
  "How will you load the cargo?": {"zh-TW": "如何裝載貨物？", "ar": "كيف ستحمّل البضائع؟", "ru": "Как загрузить груз?", "it": "Come caricare la merce?", "pl": "Jak załadować ładunek?", "nl": "Hoe wil je de lading laden?"},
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
  "Loading diagnosis and replenishment trials": {"zh-TW":"裝載診斷與補貨試算",de:"Beladung prüfen und Zuladung testen",fr:"Diagnostic du chargement et essais de complément",es:"Diagnóstico de carga y prueba de carga adicional",pt:"Diagnóstico de carga e simulação de carga adicional",ja:"積載の診断と追加積載の試算",ko:"적재 진단 및 추가 적재 시뮬레이션",ar:"فحص التحميل وتجربة إضافة شحنة",ru:"Проверка загрузки и расчёт догрузки",it:"Verifica del carico e simulazione del carico aggiuntivo",pl:"Kontrola załadunku i symulacja doładunku",nl:"Belading controleren en bijladen simuleren"},
  "Select at least one valid orientation without duplicates.": {"zh-TW":"請至少選取一個有效且不重複的擺放方向。",de:"Mindestens eine gültige Ausrichtung ohne Wiederholungen wählen.",fr:"Sélectionnez au moins une orientation valide, sans doublon.",es:"Seleccione al menos una orientación válida sin repetirla.",pt:"Selecione pelo menos uma orientação válida, sem repetições.",ja:"有効な向きを重複なく一つ以上選択してください。",ko:"유효한 방향을 중복 없이 하나 이상 선택하세요.",ar:"اختر اتجاهًا صالحًا واحدًا على الأقل دون تكرار.",ru:"Выберите хотя бы одну допустимую ориентацию без повторов.",it:"Seleziona almeno un orientamento valido senza ripetizioni.",pl:"Wybierz co najmniej jedną dozwoloną orientację bez powtórzeń.",nl:"Selecteer ten minste één geldige richting zonder herhaling."},
  "Planning estimate shortcuts": {"zh-TW": "估算快捷入口", "de": "Kurzlinks zu den Planungsschätzungen", "fr": "Raccourcis vers les estimations", "es": "Accesos a las estimaciones", "pt": "Atalhos para estimativas", "ja": "試算ツールへのショートカット", "ko": "추정 도구 바로가기", "ar": "اختصارات أدوات التقدير", "ru": "Быстрый доступ к расчётам", "it": "Scorciatoie per le stime", "pl": "Skróty do szacunków", "nl": "Snelkoppelingen voor schattingen"},
  "Dunnage estimate": {"zh-TW": "耗材估算", "de": "Ladungssicherungsmittel schätzen", "fr": "Estimer le matériel de calage", "es": "Estimar material de estiba", "pt": "Estimar materiais de estiva", "ja": "固定・緩衝資材の概算", "ko": "고정·완충 자재 추정", "ar": "تقدير مواد التثبيت والحشو", "ru": "Расчёт крепёжных материалов", "it": "Stima dei materiali di fissaggio", "pl": "Szacunek materiałów zabezpieczających", "nl": "Stuwmateriaal schatten"},
  "Special container size screen": {"zh-TW": "特種櫃尺寸篩查", "de": "Maßprüfung für Spezialcontainer", "fr": "Vérification dimensionnelle des conteneurs spéciaux", "es": "Revisión dimensional de contenedores especiales", "pt": "Triagem dimensional de contêineres especiais", "ja": "特殊コンテナの寸法確認", "ko": "특수 컨테이너 치수 확인", "ar": "فحص أبعاد الحاويات الخاصة", "ru": "Проверка габаритов для специальных контейнеров", "it": "Verifica dimensionale dei container speciali", "pl": "Sprawdzenie wymiarów dla kontenerów specjalnych", "nl": "Maatcontrole voor speciale containers"},
  "Freight split": {"zh-TW": "運費分攤", "de": "Frachtkosten aufteilen", "fr": "Répartir le fret", "es": "Repartir el flete", "pt": "Repartir o frete", "ja": "運賃の按分", "ko": "운임 배분", "ar": "توزيع أجور الشحن", "ru": "Распределение фрахта", "it": "Ripartizione del nolo", "pl": "Podział kosztów frachtu", "nl": "Vrachtkosten verdelen"},
  "Planning estimates only; not a substitute for on-site verification or shipment approval.": {"zh-TW": "僅作規劃估算，不替代現場核驗或出貨放行。", "de": "Nur Planungsschätzungen. Kein Ersatz für die Prüfung vor Ort oder die Versandfreigabe.", "fr": "Estimations de planification uniquement. Ne remplacent ni le contrôle sur site ni l’autorisation d’expédition.", "es": "Solo estimaciones de planificación. No sustituyen la verificación en el lugar de carga ni la autorización de envío.", "pt": "Apenas estimativas de planejamento. Não substituem a verificação no local nem a liberação do embarque.", "ja": "計画用の概算です。現場確認や出荷承認に代わるものではありません。", "ko": "계획용 추정치입니다. 현장 검증이나 출하 승인을 대신하지 않습니다.", "ar": "هذه تقديرات للتخطيط فقط، ولا تغني عن التحقق في الموقع أو الموافقة على الشحن.", "ru": "Только оценки для планирования. Не заменяют проверку на месте или разрешение на отправку.", "it": "Solo stime per la pianificazione. Non sostituiscono la verifica in loco o l’autorizzazione alla spedizione.", "pl": "Tylko szacunki planistyczne. Nie zastępują weryfikacji na miejscu ani zgody na wysyłkę.", "nl": "Alleen planningsschattingen. Vervangt geen controle op locatie of verzendgoedkeuring."},
  "Replace the example charges with your quote. This is a cost allocation estimate, not a carrier quote or ROI calculation.": {"zh-TW": "請用實際報價取代示例費用。這是成本分攤估算，不是承運人報價或投資回報試算。", "de": "Ersetzen Sie die Beispielbeträge durch Ihr Angebot. Dies ist eine Kostenschätzung, kein Frachtangebot und keine Renditeberechnung.", "fr": "Remplacez les montants d’exemple par votre devis. C’est une estimation de répartition, pas un devis de transport ni un calcul de rentabilité.", "es": "Sustituya los importes de ejemplo por los de su cotización. Es una estimación del reparto, no una oferta de transporte ni un cálculo de rentabilidad.", "pt": "Substitua os valores de exemplo pela sua cotação. É uma estimativa de rateio, não uma cotação de transporte nem um cálculo de retorno.", "ja": "例の料金を実際の見積額に置き換えてください。運賃の按分概算であり、運送会社の見積もりや投資収益率の計算ではありません。", "ko": "예시 요금을 실제 견적 금액으로 바꾸세요. 비용 배분 추정치이며 운송사 견적이나 투자 수익률 계산이 아닙니다.", "ar": "استبدل الرسوم النموذجية بعرض السعر الفعلي. هذا تقدير لتوزيع التكاليف، وليس عرضًا من الناقل أو حسابًا للعائد على الاستثمار.", "ru": "Замените примерные суммы данными своего предложения. Это оценка распределения затрат, а не тариф перевозчика или расчёт окупаемости.", "it": "Sostituisci gli importi di esempio con il tuo preventivo. È una stima della ripartizione, non un’offerta del vettore o un calcolo del rendimento.", "pl": "Zastąp przykładowe kwoty danymi z oferty. To szacunkowy podział kosztów, nie oferta przewoźnika ani obliczenie zwrotu z inwestycji.", "nl": "Vervang de voorbeeldbedragen door uw offerte. Dit is een kostenraming, geen vervoerdersofferte of rendementsberekening."},
  "No excess found in this dimension screen": {"zh-TW": "本次尺寸篩查未發現超限", "de": "Bei dieser Maßprüfung keine Überschreitung festgestellt", "fr": "Aucun dépassement détecté par ce contrôle dimensionnel", "es": "No se detectaron excesos en esta revisión dimensional", "pt": "Nenhum excesso detectado nesta triagem dimensional", "ja": "今回の寸法確認では超過なし", "ko": "이번 치수 확인에서 초과 없음", "ar": "لم يكشف هذا الفحص عن تجاوز في الأبعاد", "ru": "Проверка не выявила превышения габаритов", "it": "Nessun superamento rilevato in questa verifica dimensionale", "pl": "Nie wykryto przekroczenia w tym sprawdzeniu wymiarów", "nl": "Geen overschrijding gevonden bij deze maatcontrole"},
  "Dimensional excess detected": {"zh-TW": "發現尺寸超限", "de": "Maßüberschreitung festgestellt", "fr": "Dépassement dimensionnel détecté", "es": "Se detectó un exceso dimensional", "pt": "Excesso dimensional detectado", "ja": "寸法の超過を検出", "ko": "치수 초과 감지", "ar": "تم رصد تجاوز في الأبعاد", "ru": "Обнаружено превышение габаритов", "it": "Rilevato superamento dimensionale", "pl": "Wykryto przekroczenie wymiarów", "nl": "Maatoverschrijding vastgesteld"},
  "Equipment to verify": {"zh-TW": "待核對櫃型", "de": "Zu prüfender Containertyp", "fr": "Type de conteneur à vérifier", "es": "Equipo por verificar", "pt": "Equipamento a verificar", "ja": "確認が必要な機材", "ko": "확인할 장비", "ar": "المعدات التي يجب التحقق منها", "ru": "Оборудование для проверки", "it": "Attrezzatura da verificare", "pl": "Sprzęt do sprawdzenia", "nl": "Te controleren materieel"},
  "Edit space": {"zh-TW": "編輯空間", "de": "Laderaum bearbeiten", "fr": "Modifier l’espace", "es": "Editar el espacio", "pt": "Editar espaço", "ja": "スペースを編集", "ko": "공간 편집", "ar": "تعديل المساحة", "ru": "Изменить пространство", "it": "Modifica lo spazio", "pl": "Edytuj przestrzeń", "nl": "Laadruimte bewerken"},
  "Name": {"zh-TW": "名稱", "de": "Name", "fr": "Nom", "es": "Nombre", "pt": "Nome", "ja": "名称", "ko": "이름", "ar": "الاسم", "ru": "Название", "it": "Nome", "pl": "Nazwa", "nl": "Naam"},
  "Category": {"zh-TW": "類別", "de": "Kategorie", "fr": "Catégorie", "es": "Categoría", "pt": "Categoria", "ja": "種類", "ko": "분류", "ar": "الفئة", "ru": "Категория", "it": "Categoria", "pl": "Kategoria", "nl": "Categorie"},
  "Loading access": {"zh-TW": "裝載入口", "de": "Zugang zum Beladen", "fr": "Accès pour le chargement", "es": "Acceso de carga", "pt": "Acesso para carregamento", "ja": "積み込み口", "ko": "적재 통로", "ar": "مدخل التحميل", "ru": "Доступ для загрузки", "it": "Accesso di carico", "pl": "Dostęp załadunkowy", "nl": "Toegang voor het laden"},
  "Rear door": {"zh-TW": "從後門裝入", "de": "Beladung durch Hecktür", "fr": "Chargement par l’arrière", "es": "Carga por la puerta trasera", "pt": "Carga pela porta traseira", "ja": "後部ドアから積載", "ko": "후면 도어로 적재", "ar": "التحميل من الباب الخلفي", "ru": "Загрузка через заднюю дверь", "it": "Carico dal portellone posteriore", "pl": "Załadunek przez tylne drzwi", "nl": "Laden via de achterdeur"},
  "Open loading": {"zh-TW": "開放式裝入", "de": "Offene Beladung", "fr": "Chargement ouvert", "es": "Carga en espacio abierto", "pt": "Carregamento aberto", "ja": "開放式積載", "ko": "개방형 적재", "ar": "تحميل مفتوح", "ru": "Открытая загрузка", "it": "Carico ad accesso aperto", "pl": "Załadunek otwarty", "nl": "Open belading"},
  "Space base is below cargo capacity. A cargo item's own pallet base is included in its outer height.": {"zh-TW": "空間底座位於可用貨物空間下方，不計入貨物容積。貨物本身的棧板底座則計入其外部總高。", "de": "Der Boden des Laderaums liegt unter dem nutzbaren Volumen und zählt nicht dazu. Der eigene Palettensockel der Ladung ist dagegen in ihrer Gesamthöhe enthalten.", "fr": "La base de l’espace se situe sous le volume utile et en est exclue. En revanche, la base de palette propre à la marchandise est comprise dans sa hauteur hors tout.", "es": "La base del espacio queda por debajo del volumen útil y no se incluye en él. La base del palé de la propia mercancía sí se incluye en su altura exterior total.", "pt": "A base do espaço fica abaixo do volume útil e não faz parte dele. Já a base do palete da própria carga faz parte de sua altura externa total.", "ja": "スペースの台座は有効積載空間の下にあり、積載容積には含まれません。貨物自体のパレット台座は外寸の総高さに含まれます。", "ko": "공간의 받침대는 사용 가능한 적재 공간 아래에 있어 적재 용적에 포함되지 않습니다. 화물 자체 팔레트의 받침대는 외부 전체 높이에 포함됩니다.", "ar": "تقع قاعدة المساحة أسفل حيز الشحن القابل للاستخدام ولا تُحتسب ضمن حجمه. أما قاعدة منصة البضاعة نفسها فتدخل ضمن ارتفاعها الخارجي الإجمالي.", "ru": "Основание пространства находится ниже полезного грузового объёма и в него не входит. Основание собственной палеты груза учитывается в его полной внешней высоте.", "it": "La base dello spazio è sotto il volume utile e non ne fa parte. La base del pallet del carico è invece compresa nella sua altezza esterna totale.", "pl": "Podstawa przestrzeni leży pod użytkową objętością ładunkową i nie jest do niej zaliczana. Podstawa palety użytej do ładunku wlicza się natomiast do jego całkowitej wysokości zewnętrznej.", "nl": "De basis van de laadruimte ligt onder het bruikbare laadvolume en telt niet mee. De eigen palletbasis van de lading telt wel mee in de totale buitenhoogte."},
  "Enter a name.": {"zh-TW": "請輸入名稱。", "de": "Geben Sie einen Namen ein.", "fr": "Saisissez un nom.", "es": "Introduce un nombre.", "pt": "Digite um nome.", "ja": "名称を入力してください。", "ko": "이름을 입력하세요.", "ar": "أدخل اسمًا.", "ru": "Введите название.", "it": "Inserisci un nome.", "pl": "Wpisz nazwę.", "nl": "Voer een naam in."},
  "Enter valid numbers.": {"zh-TW": "請輸入有效數字。", "de": "Geben Sie gültige Zahlen ein.", "fr": "Saisissez des nombres valides.", "es": "Introduce números válidos.", "pt": "Digite números válidos.", "ja": "有効な数値を入力してください。", "ko": "유효한 숫자를 입력하세요.", "ar": "أدخل أرقامًا صالحة.", "ru": "Введите допустимые числа.", "it": "Inserisci numeri validi.", "pl": "Wpisz prawidłowe liczby.", "nl": "Voer geldige getallen in."},
  "Vehicle dimensions, door opening and payload must be finite and positive.": {"zh-TW": "載具尺寸、門洞及淨載重必須是大於 0 的有限數值。", "de": "Fahrzeugabmessungen, Türöffnung und Nutzlast müssen endlich und größer als null sein.", "fr": "Les dimensions du véhicule, l’ouverture de porte et la charge utile doivent être des nombres finis et strictement positifs.", "es": "Las dimensiones del vehículo, la abertura de la puerta y la carga útil deben ser valores finitos y mayores que cero.", "pt": "As dimensões do veículo, a abertura da porta e a carga útil devem ser valores finitos e maiores que zero.", "ja": "車両の寸法、開口部寸法、積載重量は有限かつ 0 より大きくしてください。", "ko": "차량 치수, 출입구 치수 및 적재 한도는 0보다 큰 유한한 값이어야 합니다.", "ar": "يجب أن تكون أبعاد المركبة وفتحة الباب والحمولة الصافية قيمًا محدودة وأكبر من صفر.", "ru": "Размеры транспортного средства, дверного проёма и допустимая масса груза должны быть конечными и больше нуля.", "it": "Le dimensioni del veicolo, l’apertura della porta e la portata devono essere valori finiti e maggiori di zero.", "pl": "Wymiary pojazdu, otworu drzwiowego i ładowność muszą być liczbami skończonymi większymi od zera.", "nl": "Voertuigafmetingen, deuropening en laadvermogen moeten eindig en groter dan nul zijn."},
  "Door dimensions cannot exceed the interior width or height.": {"zh-TW": "門洞寬度和高度不可超過內部寬度和高度。", "de": "Die Türöffnung darf nicht breiter oder höher sein als der Innenraum.", "fr": "La largeur et la hauteur de l’ouverture ne peuvent dépasser celles de l’espace intérieur.", "es": "La abertura no puede ser más ancha ni más alta que el espacio interior.", "pt": "A abertura da porta não pode exceder a largura ou a altura interna.", "ja": "開口部の幅・高さは、内寸の幅・高さを超えられません。", "ko": "출입구의 너비나 높이는 내부 너비나 높이를 넘을 수 없습니다.", "ar": "لا يجوز أن يتجاوز عرض فتحة الباب أو ارتفاعها العرض أو الارتفاع الداخلي.", "ru": "Ширина и высота дверного проёма не могут превышать внутреннюю ширину и высоту.", "it": "La larghezza e l’altezza del vano porta non possono superare quelle interne.", "pl": "Szerokość i wysokość otworu drzwiowego nie mogą przekraczać szerokości i wysokości wewnętrznej.", "nl": "De deuropening mag niet breder of hoger zijn dan de binnenruimte."},
  "Base height must be finite and non-negative.": {"zh-TW": "底座高度必須為有限且不小於 0 的數值。", "de": "Die Sockelhöhe muss endlich und mindestens null sein.", "fr": "La hauteur de la base doit être un nombre fini et non négatif.", "es": "La altura de la base debe ser finita y no negativa.", "pt": "A altura da base deve ser um valor finito e não negativo.", "ja": "台座の高さは有限かつ 0 以上にしてください。", "ko": "받침대 높이는 0 이상인 유한한 값이어야 합니다.", "ar": "يجب أن يكون ارتفاع القاعدة قيمة محدودة وغير سالبة.", "ru": "Высота основания должна быть конечной и неотрицательной.", "it": "L’altezza della base deve essere finita e non negativa.", "pl": "Wysokość podstawy musi być liczbą skończoną i nieujemną.", "nl": "De basishoogte moet eindig en niet-negatief zijn."},
  "Maximum 100 custom spaces.": {"zh-TW": "最多可儲存 100 個自訂空間。", "de": "Sie können höchstens 100 eigene Laderäume speichern.", "fr": "Vous pouvez enregistrer au maximum 100 espaces personnalisés.", "es": "Puedes guardar un máximo de 100 espacios personalizados.", "pt": "Você pode salvar até 100 espaços personalizados.", "ja": "カスタムスペースは最大100件まで保存できます。", "ko": "사용자 지정 공간은 최대 100개까지 저장할 수 있습니다.", "ar": "يمكن حفظ ما يصل إلى 100 مساحة مخصصة.", "ru": "Можно сохранить не более 100 пользовательских пространств.", "it": "Puoi salvare al massimo 100 spazi personalizzati.", "pl": "Możesz zapisać maksymalnie 100 własnych przestrzeni.", "nl": "Je kunt maximaal 100 eigen laadruimten opslaan."},
  "Not a field safety approval": {"zh-TW": "不替代現場安全驗收", "de": "Kein Ersatz für die Sicherheitsfreigabe vor Ort", "fr": "Ne remplace pas la validation de sécurité sur site", "es": "No sustituye la aprobación de seguridad en el lugar de carga", "pt": "Não substitui a aprovação de segurança no local", "ja": "現場での安全承認に代わるものではありません", "ko": "현장 안전 승인을 대신하지 않습니다", "ar": "لا يُغني عن اعتماد السلامة في الموقع", "ru": "Не заменяет допуск по безопасности на месте", "it": "Non sostituisce l’approvazione di sicurezza in loco", "pl": "Nie zastępuje odbioru bezpieczeństwa na miejscu", "nl": "Vervangt geen veiligheidsgoedkeuring op locatie"},
  "Review required": {"zh-TW": "仍需複核", "de": "Prüfung erforderlich", "fr": "Vérification requise", "es": "Revisión necesaria", "pt": "Revisão necessária", "ja": "要確認", "ko": "검토 필요", "ar": "المراجعة مطلوبة", "ru": "Требуется проверка", "it": "Verifica necessaria", "pl": "Wymagana weryfikacja", "nl": "Controle vereist"},
  "Review has failures": {"zh-TW": "複核有未通過項目", "de": "Prüfung enthält nicht bestandene Punkte", "fr": "Des contrôles ont échoué", "es": "Hay comprobaciones no superadas", "pt": "Há verificações reprovadas", "ja": "不合格の確認項目があります", "ko": "검토에서 실패한 항목이 있습니다", "ar": "لم تجتز بعض البنود المراجعة", "ru": "Есть непройденные проверки", "it": "Alcune verifiche non sono state superate", "pl": "Niektóre kontrole nie zostały zaliczone", "nl": "Een of meer controles zijn niet geslaagd"},
  "Review unavailable": {"zh-TW": "尚未產生複核", "de": "Prüfung noch nicht verfügbar", "fr": "Vérification pas encore disponible", "es": "Revisión aún no disponible", "pt": "Revisão ainda indisponível", "ja": "確認結果はまだありません", "ko": "검토 결과가 아직 없습니다", "ar": "المراجعة غير متوفرة بعد", "ru": "Результатов проверки пока нет", "it": "Verifica non ancora disponibile", "pl": "Weryfikacja nie jest jeszcze dostępna", "nl": "Controle nog niet beschikbaar"},
  "No applicable checks": {"zh-TW": "沒有適用的檢查", "de": "Keine anwendbaren Prüfungen", "fr": "Aucun contrôle applicable", "es": "No hay comprobaciones aplicables", "pt": "Nenhuma verificação aplicável", "ja": "該当する確認項目なし", "ko": "적용 가능한 점검 항목 없음", "ar": "لا توجد فحوص منطبقة", "ru": "Нет применимых проверок", "it": "Nessuna verifica applicabile", "pl": "Brak mających zastosowanie kontroli", "nl": "Geen toepasselijke controles"},
  "Applicable model checks passed": {"zh-TW": "適用的模型檢查已通過", "de": "Anwendbare Modellprüfungen bestanden", "fr": "Contrôles applicables du modèle réussis", "es": "Comprobaciones aplicables del modelo superadas", "pt": "Verificações aplicáveis do modelo aprovadas", "ja": "該当するモデル確認項目に合格", "ko": "적용 가능한 모델 점검 통과", "ar": "اجتاز النموذج الفحوص المنطبقة", "ru": "Применимые проверки модели пройдены", "it": "Verifiche del modello applicabili superate", "pl": "Mające zastosowanie kontrole modelu zaliczone", "nl": "Toepasselijke modelcontroles geslaagd"},
  "Passed / applicable model checks": {"zh-TW": "通過／適用的模型檢查", "de": "Bestanden / anwendbare Modellprüfungen", "fr": "Contrôles du modèle réussis / applicables", "es": "Comprobaciones del modelo superadas / aplicables", "pt": "Verificações aprovadas / aplicáveis do modelo", "ja": "合格数／該当するモデル確認項目数", "ko": "통과한 모델 점검 / 적용 가능한 모델 점검", "ar": "الفحوص المجتازة / فحوص النموذج المنطبقة", "ru": "Пройдено / применимых проверок модели", "it": "Verifiche del modello superate / applicabili", "pl": "Zaliczone / mające zastosowanie kontrole modelu", "nl": "Geslaagd / toepasselijke modelcontroles"},
  "Plan review": {"zh-TW": "方案複核", "de": "Planprüfung", "fr": "Vérification du plan", "es": "Revisión del plan", "pt": "Revisão do plano", "ja": "計画の確認", "ko": "계획 검토", "ar": "مراجعة الخطة", "ru": "Проверка плана", "it": "Verifica del piano", "pl": "Weryfikacja planu", "nl": "Plancontrole"},
  "View review": {"zh-TW": "查看複核", "de": "Prüfung anzeigen", "fr": "Voir la vérification", "es": "Ver la revisión", "pt": "Ver revisão", "ja": "確認結果を見る", "ko": "검토 결과 보기", "ar": "عرض المراجعة", "ru": "Открыть результаты проверки", "it": "Mostra la verifica", "pl": "Zobacz weryfikację", "nl": "Controle bekijken"},
  "failed": {"zh-TW": "項未通過", "de": "nicht bestanden", "fr": "en échec", "es": "no superadas", "pt": "reprovadas", "ja": "件不合格", "ko": "개 실패", "ar": "لم تجتز", "ru": "не пройдено", "it": "non superate", "pl": "niezaliczonych", "nl": "niet geslaagd"},
  "unverified": {"zh-TW": "項未核驗", "de": "nicht überprüft", "fr": "non vérifiés", "es": "sin verificar", "pt": "não verificadas", "ja": "件未確認", "ko": "개 미검증", "ar": "غير متحقق منها", "ru": "не проверено", "it": "non verificate", "pl": "niezweryfikowanych", "nl": "niet geverifieerd"},
  "N/A": {"zh-TW": "項不適用", "de": "nicht anwendbar", "fr": "sans objet", "es": "no aplicables", "pt": "não aplicáveis", "ja": "件該当なし", "ko": "개 해당 없음", "ar": "غير منطبقة", "ru": "неприменимо", "it": "non applicabili", "pl": "nie dotyczy", "nl": "niet van toepassing"},
  "Calculation settings": {"zh-TW": "計算設定", "de": "Berechnungseinstellungen", "fr": "Paramètres de calcul", "es": "Ajustes de cálculo", "pt": "Configurações de cálculo", "ja": "計算設定", "ko": "계산 설정", "ar": "إعدادات الحساب", "ru": "Настройки расчёта", "it": "Impostazioni di calcolo", "pl": "Ustawienia obliczeń", "nl": "Rekeninstellingen"},
  "Recalculate plans": {"zh-TW": "重新計算方案", "de": "Pläne neu berechnen", "fr": "Recalculer les plans", "es": "Volver a calcular los planes", "pt": "Recalcular os planos", "ja": "計画を再計算", "ko": "계획 다시 계산", "ar": "إعادة حساب الخطط", "ru": "Пересчитать планы", "it": "Ricalcola i piani", "pl": "Przelicz plany", "nl": "Plannen opnieuw berekenen"},
  "Load the example?": {"zh-TW": "載入範例？", "de": "Beispiel laden?", "fr": "Charger l’exemple ?", "es": "¿Cargar el ejemplo?", "pt": "Carregar o exemplo?", "ja": "サンプルを読み込みますか？", "ko": "예제를 불러올까요?", "ar": "هل تريد تحميل المثال؟", "ru": "Загрузить пример?", "it": "Caricare l’esempio?", "pl": "Wczytać przykład?", "nl": "Voorbeeld laden?"},
  "Load example": {"zh-TW": "載入範例", "de": "Beispiel laden", "fr": "Charger l’exemple", "es": "Cargar el ejemplo", "pt": "Carregar o exemplo", "ja": "サンプルを読み込む", "ko": "예제 불러오기", "ar": "تحميل المثال", "ru": "Загрузить пример", "it": "Carica l’esempio", "pl": "Wczytaj przykład", "nl": "Voorbeeld laden"},
  "The demo replaces the current cargo, container, pallet settings and result, then calculates. Back up the workspace first to keep your current work.": {"zh-TW": "示範會取代目前貨物、貨櫃、棧板設定和結果，並立即計算。若要保留目前工作，請先備份工作區。", "de": "Die Demo ersetzt die aktuellen Frachtdaten, den Container, die Paletteneinstellungen und das Ergebnis und startet dann die Berechnung. Sichern Sie zuerst den Arbeitsbereich, wenn Sie Ihre aktuelle Arbeit behalten möchten.", "fr": "La démo remplace les données de chargement, le conteneur, les paramètres de palettisation et le résultat actuels, puis lance le calcul. Sauvegardez d’abord l’espace de travail pour conserver votre travail.", "es": "La demostración sustituye la carga, el contenedor, la configuración de palés y el resultado actuales, y luego inicia el cálculo. Haz antes una copia de seguridad del espacio de trabajo para conservar tu trabajo.", "pt": "A demonstração substitui a carga, o contêiner, as configurações de paletes e o resultado atuais, e depois inicia o cálculo. Faça primeiro um backup do espaço de trabalho para preservar seu trabalho.", "ja": "デモでは現在の貨物、コンテナ、パレット設定、計算結果が置き換わり、すぐに再計算されます。現在の作業を残すには、先に作業領域をバックアップしてください。", "ko": "데모는 현재 화물, 컨테이너, 팔레트 설정과 결과를 교체한 뒤 계산을 시작합니다. 현재 작업을 보존하려면 먼저 작업 공간을 백업하세요.", "ar": "يستبدل العرض التوضيحي بيانات الشحنة والحاوية وإعدادات المنصات والنتيجة الحالية، ثم يبدأ الحساب. احتفظ بنسخة احتياطية من مساحة العمل أولًا إذا أردت حفظ عملك الحالي.", "ru": "Демонстрация заменит текущий груз, контейнер, настройки палет и результат, а затем запустит расчёт. Чтобы сохранить свою работу, сначала создайте резервную копию рабочего пространства.", "it": "La demo sostituisce il carico, il container, le impostazioni dei pallet e il risultato attuali, poi avvia il calcolo. Per conservare il lavoro corrente, esegui prima un backup dell’area di lavoro.", "pl": "Demonstracja zastąpi bieżący ładunek, kontener, ustawienia palet i wynik, a następnie uruchomi obliczenia. Aby zachować dotychczasową pracę, najpierw utwórz kopię zapasową obszaru roboczego.", "nl": "De demo vervangt de huidige lading, container, palletinstellingen en uitkomst en start daarna de berekening. Maak eerst een back-up van de werkruimte als je je huidige werk wilt behouden."},
  "The example replaces the carton data, container, pallet settings and plan. Back up the workspace first if you want to keep your current work.": {"zh-TW": "範例會取代目前箱規、貨櫃、棧板設定和方案。若要保留目前工作，請先備份工作區。", "de": "Das Beispiel ersetzt die aktuellen Kartondaten, den Container, die Paletteneinstellungen und den Plan. Sichern Sie zuerst den Arbeitsbereich, wenn Sie Ihre aktuelle Arbeit behalten möchten.", "fr": "L’exemple remplace les données des cartons, le conteneur, les paramètres de palettisation et le plan actuels. Sauvegardez d’abord l’espace de travail pour conserver votre travail.", "es": "El ejemplo sustituye los datos de las cajas, el contenedor, la configuración de palés y el plan actuales. Haz antes una copia de seguridad del espacio de trabajo si quieres conservar tu trabajo.", "pt": "O exemplo substitui os dados das caixas, o contêiner, as configurações de paletes e o plano atuais. Faça primeiro um backup do espaço de trabalho se quiser preservar seu trabalho.", "ja": "サンプルを読み込むと、現在の箱データ、コンテナ、パレット設定、積み込み計画が置き換わります。現在の作業を残すには、先に作業領域をバックアップしてください。", "ko": "예제는 현재 상자 데이터, 컨테이너, 팔레트 설정과 적재 계획을 교체합니다. 현재 작업을 보존하려면 먼저 작업 공간을 백업하세요.", "ar": "يستبدل المثال بيانات الصناديق والحاوية وإعدادات المنصات وخطة التحميل الحالية. احتفظ بنسخة احتياطية من مساحة العمل أولًا إذا أردت حفظ عملك الحالي.", "ru": "Пример заменит текущие данные коробок, контейнер, настройки палет и план загрузки. Чтобы сохранить свою работу, сначала создайте резервную копию рабочего пространства.", "it": "L’esempio sostituisce i dati delle scatole, il container, le impostazioni dei pallet e il piano attuali. Per conservare il lavoro corrente, esegui prima un backup dell’area di lavoro.", "pl": "Przykład zastąpi bieżące dane kartonów, kontener, ustawienia palet i plan. Aby zachować dotychczasową pracę, najpierw utwórz kopię zapasową obszaru roboczego.", "nl": "Het voorbeeld vervangt de huidige doosgegevens, container, palletinstellingen en het laadplan. Maak eerst een back-up van de werkruimte als je je huidige werk wilt behouden."},
  "Use this space": {"zh-TW": "套用此空間", "de": "Diesen Laderaum verwenden", "fr": "Utiliser cet espace", "es": "Usar este espacio", "pt": "Usar este espaço", "ja": "この空間を使う", "ko": "이 공간 사용", "ar": "استخدام هذه المساحة", "ru": "Использовать это пространство", "it": "Usa questo spazio", "pl": "Użyj tej przestrzeni", "nl": "Deze ruimte gebruiken"},
  "Toggle topbar menu": {"zh-TW": "展開或收合頂部選單", "de": "Kopfmenü ein- oder ausblenden", "fr": "Ouvrir ou fermer le menu supérieur", "es": "Abrir o cerrar el menú superior", "pt": "Abrir ou fechar o menu superior", "ja": "上部メニューを開閉", "ko": "상단 메뉴 열기 또는 닫기", "ar": "فتح القائمة العلوية أو إغلاقها", "ru": "Открыть или закрыть верхнее меню", "it": "Apri o chiudi il menu superiore", "pl": "Otwórz lub zamknij górne menu", "nl": "Bovenmenu openen of sluiten"},
  "Transport library": {"zh-TW": "裝載空間庫", "de": "Laderaumbibliothek", "fr": "Bibliothèque des espaces de chargement", "es": "Biblioteca de espacios de carga", "pt": "Biblioteca de espaços de carga", "ja": "積載スペース一覧", "ko": "적재 공간 목록", "ar": "مكتبة مساحات التحميل", "ru": "Библиотека грузовых пространств", "it": "Libreria degli spazi di carico", "pl": "Biblioteka przestrzeni ładunkowych", "nl": "Bibliotheek met laadruimten"},
  "Containers, trucks, pallets and custom spaces.": {"zh-TW": "貨櫃、貨車、棧板與自訂空間。", "de": "Container, Lkw, Paletten und benutzerdefinierte Räume.", "fr": "Conteneurs, camions, palettes et espaces personnalisés.", "es": "Contenedores, camiones, palés y espacios personalizados.", "pt": "Contêineres, caminhões, paletes e espaços personalizados.", "ja": "コンテナ、トラック、パレット、カスタムスペース。", "ko": "컨테이너, 트럭, 팔레트 및 사용자 지정 공간입니다.", "ar": "حاويات وشاحنات ومنصات ومساحات مخصصة.", "ru": "Контейнеры, грузовики, палеты и пользовательские пространства.", "it": "Container, camion, pallet e spazi personalizzati.", "pl": "Kontenery, ciężarówki, palety i przestrzenie niestandardowe.", "nl": "Containers, vrachtwagens, pallets en aangepaste laadruimten."},
  "Containers": {"zh-TW": "貨櫃", "de": "Container", "fr": "Conteneurs", "es": "Contenedores", "pt": "Contêineres", "ja": "コンテナ", "ko": "컨테이너", "ar": "حاويات", "ru": "Контейнеры", "it": "Container", "pl": "Kontenery", "nl": "Containers"},
  "Trucks": {"zh-TW": "貨車", "de": "Lkw", "fr": "Camions", "es": "Camiones", "pt": "Caminhões", "ja": "トラック", "ko": "트럭", "ar": "شاحنات", "ru": "Грузовики", "it": "Camion", "pl": "Ciężarówki", "nl": "Vrachtwagens"},
  "Pallet": {"zh-TW": "棧板", "de": "Palette", "fr": "Palette", "es": "Palé", "pt": "Palete", "ja": "パレット", "ko": "팔레트", "ar": "منصة نقالة", "ru": "Палета", "it": "Pallet", "pl": "Paleta", "nl": "Pallet"},
  "Custom": {"zh-TW": "自訂", "de": "Benutzerdefiniert", "fr": "Personnalisé", "es": "Personalizado", "pt": "Personalizado", "ja": "カスタム", "ko": "사용자 지정", "ar": "مخصص", "ru": "Свои варианты", "it": "Personalizzato", "pl": "Niestandardowe", "nl": "Aangepast"},
  "Search spaces": {"zh-TW": "搜尋空間", "de": "Laderäume suchen", "fr": "Rechercher des espaces", "es": "Buscar espacios", "pt": "Pesquisar espaços", "ja": "スペースを検索", "ko": "공간 검색", "ar": "البحث عن المساحات", "ru": "Поиск грузового пространства", "it": "Cerca spazi", "pl": "Szukaj przestrzeni", "nl": "Laadruimten zoeken"},
  "Search by name or specification": {"zh-TW": "按名稱或規格搜尋", "de": "Nach Name oder Spezifikation suchen", "fr": "Rechercher par nom ou spécification", "es": "Buscar por nombre o especificación", "pt": "Pesquisar por nome ou especificação", "ja": "名称または仕様で検索", "ko": "이름 또는 사양으로 검색", "ar": "البحث بالاسم أو المواصفات", "ru": "Искать по названию или спецификации", "it": "Cerca per nome o specifica", "pl": "Szukaj według nazwy lub specyfikacji", "nl": "Zoeken op naam of specificatie"},
  "Create custom space": {"zh-TW": "新增自訂空間", "de": "Eigenen Laderaum erstellen", "fr": "Créer un espace personnalisé", "es": "Crear un espacio personalizado", "pt": "Criar espaço personalizado", "ja": "カスタムスペースを作成", "ko": "사용자 지정 공간 만들기", "ar": "إنشاء مساحة مخصصة", "ru": "Создать своё грузовое пространство", "it": "Crea spazio personalizzato", "pl": "Utwórz własną przestrzeń", "nl": "Eigen laadruimte maken"},
  "No matching spaces.": {"zh-TW": "找不到相符的空間。", "de": "Keine passenden Laderäume gefunden.", "fr": "Aucun espace correspondant.", "es": "No se encontraron espacios coincidentes.", "pt": "Nenhum espaço correspondente encontrado.", "ja": "条件に合うスペースがありません。", "ko": "일치하는 공간이 없습니다.", "ar": "لا توجد مساحات مطابقة.", "ru": "Подходящие грузовые пространства не найдены.", "it": "Nessuno spazio corrispondente.", "pl": "Nie znaleziono pasujących przestrzeni.", "nl": "Geen passende laadruimten gevonden."},
  "Dimensions are usable cargo space, in mm.": {"zh-TW": "數值為可用貨物空間尺寸，單位為 mm。", "de": "Die Abmessungen geben den nutzbaren Laderaum in mm an.", "fr": "Les dimensions indiquent l’espace utile de chargement, en mm.", "es": "Las dimensiones del espacio de carga útil se indican en mm.", "pt": "As dimensões correspondem ao espaço útil de carga, em mm.", "ja": "寸法は荷物を積める有効空間（mm）です。", "ko": "치수는 실제 사용할 수 있는 적재 공간을 mm로 표시합니다.", "ar": "الأبعاد هي أبعاد مساحة التحميل القابلة للاستخدام بالملليمتر.", "ru": "Размеры полезного грузового пространства указаны в мм.", "it": "Le dimensioni indicano lo spazio utile di carico, in mm.", "pl": "Wymiary podano w mm i dotyczą użytkowej przestrzeni ładunkowej.", "nl": "De afmetingen van de bruikbare laadruimte staan in mm."},
  "Space category": {"zh-TW": "裝載空間類別", "de": "Laderaumkategorie", "fr": "Catégorie d’espace de chargement", "es": "Categoría del espacio de carga", "pt": "Categoria do espaço de carga", "ja": "積載スペースの種類", "ko": "적재 공간 유형", "ar": "فئة مساحة التحميل", "ru": "Категория грузового пространства", "it": "Categoria dello spazio di carico", "pl": "Kategoria przestrzeni ładunkowej", "nl": "Categorie laadruimte"},
  "SPACE PREVIEW": {"zh-TW": "空間預覽", "de": "Laderaumvorschau", "fr": "Aperçu de l’espace de chargement", "es": "Vista previa del espacio", "pt": "Prévia do espaço", "ja": "スペースのプレビュー", "ko": "공간 미리보기", "ar": "معاينة المساحة", "ru": "Просмотр грузового пространства", "it": "Anteprima dello spazio", "pl": "Podgląd przestrzeni", "nl": "Voorbeeld van laadruimte"},
  "Usable volume": {"zh-TW": "可用容積", "de": "Nutzbares Volumen", "fr": "Volume utile", "es": "Volumen útil", "pt": "Volume útil", "ja": "有効容積", "ko": "사용 가능 부피", "ar": "الحجم القابل للاستخدام", "ru": "Полезный объём", "it": "Volume utile", "pl": "Objętość użytkowa", "nl": "Bruikbaar volume"},
  "Door opening": {"zh-TW": "門洞", "de": "Türöffnung", "fr": "Ouverture de porte", "es": "Abertura de puerta", "pt": "Abertura da porta", "ja": "開口部寸法", "ko": "출입구 치수", "ar": "فتحة الباب", "ru": "Дверной проём", "it": "Apertura porta", "pl": "Otwór drzwiowy", "nl": "Deuropening"},
  "Reference dimensions. Confirm actual clearance, door opening and rated payload.": {"zh-TW": "尺寸僅供參考。請核對實測淨空、門洞及額定載重。", "de": "Referenzmaße. Prüfen Sie die tatsächliche lichte Weite, die Türöffnung und die zulässige Nutzlast.", "fr": "Dimensions indicatives. Vérifiez le dégagement réel, l’ouverture de porte et la charge utile nominale.", "es": "Dimensiones de referencia. Comprueba el espacio libre real, la abertura de la puerta y la carga útil nominal.", "pt": "Dimensões de referência. Confirme o espaço livre real, a abertura da porta e a carga útil nominal.", "ja": "参考寸法です。実際の有効寸法、開口部、定格積載重量を確認してください。", "ko": "참고 치수입니다. 실제 여유 공간, 출입구 치수 및 정격 적재량을 확인하세요.", "ar": "هذه أبعاد مرجعية. تحقّق من الخلوص الفعلي وفتحة الباب والحمولة الاسمية.", "ru": "Размеры справочные. Проверьте фактический просвет, дверной проём и номинальную грузоподъёмность.", "it": "Dimensioni indicative. Verifica lo spazio libero effettivo, l’apertura della porta e la portata nominale.", "pl": "Wymiary orientacyjne. Sprawdź rzeczywisty prześwit, otwór drzwiowy i znamionową ładowność.", "nl": "Referentieafmetingen. Controleer de werkelijke vrije ruimte, de deuropening en het nominale laadvermogen."},
  "Close": {"zh-TW": "關閉", "de": "Schließen", "fr": "Fermer", "es": "Cerrar", "pt": "Fechar", "ja": "閉じる", "ko": "닫기", "ar": "إغلاق", "ru": "Закрыть", "it": "Chiudi", "pl": "Zamknij", "nl": "Sluiten"},
  "CARGOFIT WORKSPACE": {"zh-TW": "CARGOFIT 工作區", "de": "CARGOFIT ARBEITSBEREICH", "fr": "ESPACE DE TRAVAIL CARGOFIT", "es": "ESPACIO DE TRABAJO CARGOFIT", "pt": "ESPAÇO DE TRABALHO CARGOFIT", "ja": "CARGOFIT 作業領域", "ko": "CARGOFIT 작업 공간", "ar": "مساحة عمل CARGOFIT", "ru": "РАБОЧЕЕ ПРОСТРАНСТВО CARGOFIT", "it": "AREA DI LAVORO CARGOFIT", "pl": "OBSZAR ROBOCZY CARGOFIT", "nl": "CARGOFIT-WERKRUIMTE"},
  "Loading plan": {"zh-TW": "裝櫃方案", "de": "Verladeplan", "fr": "Plan de chargement", "es": "Plan de carga", "pt": "Plano de carregamento", "ja": "積み込み計画", "ko": "적재 계획", "ar": "خطة التحميل", "ru": "План загрузки", "it": "Piano di carico", "pl": "Plan załadunku", "nl": "Laadplan"},
  "Pallet plan": {"zh-TW": "棧板堆疊方案", "de": "Palettierplan", "fr": "Plan de palettisation", "es": "Plan de paletización", "pt": "Plano de paletização", "ja": "パレット積み付け計画", "ko": "팔레트 적재 계획", "ar": "خطة الرص على المنصات", "ru": "План укладки на палеты", "it": "Piano di pallettizzazione", "pl": "Plan paletyzacji", "nl": "Palletiseerplan"},
  "Independent pallet layout": {"zh-TW": "獨立棧板配置", "de": "Separate Palettenanordnung", "fr": "Disposition autonome des palettes", "es": "Distribución independiente en palés", "pt": "Disposição independente dos paletes", "ja": "独立したパレット配置", "ko": "독립 팔레트 배치", "ar": "ترتيب مستقل للمنصات", "ru": "Отдельная схема укладки на палеты", "it": "Disposizione indipendente dei pallet", "pl": "Niezależny układ palet", "nl": "Zelfstandige palletindeling"},
  "Palletize first, then load": {"zh-TW": "先打棧板，再裝櫃", "de": "Zuerst palettieren, dann verladen", "fr": "Palettiser avant le chargement", "es": "Paletizar antes de cargar", "pt": "Paletizar antes de carregar", "ja": "パレットに積み付けてから搬入", "ko": "팔레트에 적재한 뒤 선적", "ar": "الرص على المنصات أولًا ثم التحميل", "ru": "Сначала укладка на палеты, затем загрузка", "it": "Prima pallettizzare, poi caricare", "pl": "Najpierw paletyzacja, potem załadunek", "nl": "Eerst palletiseren, dan laden"},
  "Direct loading, no floor pallets": {"zh-TW": "直接裝櫃，不使用底層棧板", "de": "Direktverladung ohne Bodenpaletten", "fr": "Chargement direct sans palettes au sol", "es": "Carga directa sin palés en el suelo", "pt": "Carregamento direto sem paletes no piso", "ja": "床パレットなしの直積み", "ko": "바닥 팔레트 없이 직접 적재", "ar": "تحميل مباشر دون منصات أرضية", "ru": "Прямая загрузка без напольных палет", "it": "Carico diretto senza pallet sul fondo", "pl": "Załadunek bezpośredni bez palet podłogowych", "nl": "Direct laden, zonder bodempallets"},
  "Edit cargo or layout": {"zh-TW": "修改貨物或配置", "de": "Fracht oder Anordnung bearbeiten", "fr": "Modifier la cargaison ou la disposition", "es": "Editar la carga o la distribución", "pt": "Editar a carga ou a disposição", "ja": "貨物または配置を編集", "ko": "화물 또는 배치 수정", "ar": "تعديل الشحنة أو ترتيبها", "ru": "Изменить груз или схему укладки", "it": "Modifica il carico o la disposizione", "pl": "Edytuj ładunek lub układ", "nl": "Lading of indeling bewerken"},
  "High-density reference · same positions": {"zh-TW": "高密度參考 · 箱位相同", "de": "Hochdichte Referenz · gleiche Positionen", "fr": "Référence haute densité · mêmes positions", "es": "Referencia de alta densidad · mismas posiciones", "pt": "Referência de alta densidade · mesmas posições", "ja": "高密度参考 · 箱の位置は同じ", "ko": "고밀도 참고안 · 동일 위치", "ar": "مرجع الكثافة العالية · المواضع نفسها", "ru": "Вариант высокой плотности · те же позиции", "it": "Riferimento ad alta densità · stesse posizioni", "pl": "Wariant o dużej gęstości · te same pozycje", "nl": "Referentie hoge dichtheid · dezelfde posities"},
  "High-density reference · practical layout": {"zh-TW": "高密度參考 · 沿用現場方案", "de": "Hochdichte Referenz · übernimmt Praxisplan", "fr": "Référence haute densité · reprend le plan pratique", "es": "Referencia de alta densidad · usa el plan práctico", "pt": "Referência de alta densidade · adota o plano prático", "ja": "高密度参考 · 実用プランを採用", "ko": "고밀도 참고안 · 실용 배치 사용", "ar": "مرجع الكثافة العالية · يعتمد الترتيب العملي", "ru": "Вариант высокой плотности · используется практический план", "it": "Riferimento ad alta densità · usa il piano pratico", "pl": "Wariant o dużej gęstości · zachowuje układ praktyczny", "nl": "Referentie hoge dichtheid · neemt praktisch plan over"},
  "High-density trial · underperformed": {"zh-TW": "高密度試算 · 未達標", "de": "Hochdichte Testberechnung · Ziel nicht erreicht", "fr": "Essai haute densité · résultat insuffisant", "es": "Prueba de alta densidad · rendimiento insuficiente", "pt": "Teste de alta densidade · resultado insuficiente", "ja": "高密度試算 · 目標未達", "ko": "고밀도 시험 계산 · 목표 미달", "ar": "تجربة الكثافة العالية · لم تحقق الهدف", "ru": "Пробный расчёт высокой плотности · цель не достигнута", "it": "Prova ad alta densità · risultato insufficiente", "pl": "Próba dużej gęstości · nie osiągnięto celu", "nl": "Proef hoge dichtheid · doel niet gehaald"},
  "40HQ High Cube": {"zh-TW": "40HQ 加高貨櫃", "de": "40HQ Hochcontainer", "fr": "40HQ conteneur grande hauteur", "es": "40HQ contenedor de gran altura", "pt": "40HQ contêiner de altura extra", "ja": "40HQ ハイキューブコンテナ", "ko": "40HQ 하이큐브 컨테이너", "ar": "40HQ حاوية عالية", "ru": "40HQ контейнер увеличенной высоты", "it": "40HQ container ad altezza maggiorata", "pl": "40HQ kontener podwyższony", "nl": "40HQ extra hoge container"},
  "Practical plan": {"zh-TW": "現場易執行", "de": "Praxis-Plan", "fr": "Plan pratique", "es": "Plan práctico", "pt": "Plano prático", "ja": "現場実用プラン", "ko": "현장 실용 플랜", "ar": "خطة سهلة التنفيذ", "ru": "Практический план", "it": "Piano pratico", "pl": "Plan praktyczny", "nl": "Praktisch plan"},
  "High-density search": {"zh-TW": "高密度搜尋", "de": "Hohe Dichte", "fr": "Haute densité", "es": "Alta densidad", "pt": "Alta densidade", "ja": "高密度探索", "ko": "고밀도 탐색", "ar": "البحث عن كثافة عالية", "ru": "Поиск высокой плотности", "it": "Ricerca ad alta densità", "pl": "Wyszukiwanie ułożenia o dużej gęstości", "nl": "Zoeken naar hoge dichtheid"},
  "Menu": {"zh-TW": "選單", "de": "Menü", "fr": "Menu", "es": "Menú", "pt": "Menu", "ja": "メニュー", "ko": "메뉴", "ar": "القائمة", "ru": "Меню", "it": "Menu", "pl": "Menu", "nl": "Menu"},
  "Local draft restored": {"zh-TW": "已恢復本機草稿", "de": "Lokaler Entwurf wiederhergestellt", "fr": "Brouillon local restauré", "es": "Borrador local recuperado", "pt": "Rascunho local restaurado", "ja": "ローカルの下書きを復元しました", "ko": "로컬 초안을 복원했습니다", "ar": "تمت استعادة المسودة المحلية", "ru": "Локальный черновик восстановлен", "it": "Bozza locale ripristinata", "pl": "Przywrócono lokalny szkic", "nl": "Lokaal concept hersteld"},
  "Some inputs still need correction.": {"zh-TW": "請修正標記的輸入。", "de": "Korrigieren Sie die markierten Eingaben.", "fr": "Corrigez les champs signalés.", "es": "Corrija los campos señalados.", "pt": "Corrija os campos destacados.", "ja": "強調表示された入力を修正してください。", "ko": "강조 표시된 입력을 수정하세요.", "ar": "صحّح المدخلات المميّزة.", "ru": "Исправьте выделенные поля.", "it": "Correggi i campi evidenziati.", "pl": "Popraw wyróżnione pola.", "nl": "Corrigeer de gemarkeerde velden."},
  "Find input": {"zh-TW": "前往輸入欄位", "de": "Eingabe finden", "fr": "Accéder au champ", "es": "Ir al campo", "pt": "Ir para o campo", "ja": "入力欄に移動", "ko": "입력란으로 이동", "ar": "انتقل إلى حقل الإدخال", "ru": "Перейти к полю", "it": "Vai al campo", "pl": "Przejdź do pola", "nl": "Ga naar het invoerveld"},
  "Export order-row CSV": {"zh-TW": "匯出訂單列 CSV", "de": "Auftragspositionen als CSV exportieren", "fr": "Exporter les lignes de commande en CSV", "es": "Exportar líneas del pedido en CSV", "pt": "Exportar linhas do pedido em CSV", "ja": "受注明細をCSVに出力", "ko": "주문 행을 CSV로 내보내기", "ar": "تصدير بنود الطلب بصيغة CSV", "ru": "Экспорт строк заказа в CSV", "it": "Esporta le righe d’ordine in CSV", "pl": "Eksportuj pozycje zamówienia do CSV", "nl": "Orderregels exporteren als CSV"},
  "Finish entering numbers to back up.": {"zh-TW": "請完成數值輸入後再備份。", "de": "Schließen Sie die Zahleneingabe ab, um eine Sicherung zu erstellen.", "fr": "Terminez la saisie des nombres avant de sauvegarder.", "es": "Termine de introducir los valores antes de hacer la copia de seguridad.", "pt": "Conclua o preenchimento dos valores antes de fazer o backup.", "ja": "数値の入力を完了してからバックアップしてください。", "ko": "숫자 입력을 마친 뒤 백업하세요.", "ar": "أكمل إدخال الأرقام قبل إنشاء النسخة الاحتياطية.", "ru": "Завершите ввод чисел перед созданием резервной копии.", "it": "Completa l’inserimento dei valori prima di fare il backup.", "pl": "Zakończ wpisywanie liczb przed utworzeniem kopii zapasowej.", "nl": "Voltooi de getalinvoer voordat u een back-up maakt."},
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

// User-facing quick-tool CSV labels use the same terms as the results panel.
const QUICK_TOOL_REPORT_TRANSLATIONS: Record<string, Record<Exclude<UiLanguage, "zh" | "en">, string>> = {
  "1. Product Net Size & Min Guard (mm)": {"zh-TW": "1. 產品淨尺寸與最小保護間隙 (mm)", "de": "1. Produkt-Nettomaße und Mindestschutzabstand (mm)", "fr": "1. Dimensions nettes du produit et jeu de protection minimal (mm)", "es": "1. Medidas netas del producto y holgura mínima de protección (mm)", "pt": "1. Dimensões líquidas do produto e folga mínima de proteção (mm)", "ja": "1. 製品の正味寸法と最小保護すき間 (mm)", "ko": "1. 제품 순치수와 최소 보호 간격 (mm)", "ar": "1. أبعاد المنتج الصافية والخلوص الوقائي الأدنى (mm)", "ru": "1. Габариты изделия и минимальный защитный зазор (мм)", "it": "1. Dimensioni nette del prodotto e gioco minimo di protezione (mm)", "pl": "1. Wymiary netto produktu i minimalny luz ochronny (mm)", "nl": "1. Nettomaten van het product en minimale beschermruimte (mm)"},
  "Each kit has one carton per type. Uses the real packing engine to compute complete kits loaded.": {"zh-TW": "每套包含每種箱型各一箱。由裝載求解器估算可裝入的完整套數。", "de": "Ein Set enthält je einen Karton pro Typ. Der Ladealgorithmus berechnet, wie viele vollständige Sets hineinpassen.", "fr": "Un ensemble contient un carton de chaque type. Le moteur de chargement calcule combien d’ensembles complets tiennent.", "es": "Cada conjunto contiene una caja de cada tipo. El motor de carga calcula cuántos conjuntos completos caben.", "pt": "Cada conjunto contém uma caixa de cada tipo. O motor de carregamento calcula quantos conjuntos completos cabem.", "ja": "各セットには箱型ごとに1箱が入ります。積載エンジンが収まる完全なセット数を計算します。", "ko": "세트마다 각 유형의 상자가 하나씩 포함됩니다. 적재 엔진이 적재 가능한 완전한 세트 수를 계산합니다.", "ar": "يضم كل طقم صندوقًا واحدًا من كل نوع. يحسب محرك التحميل عدد الأطقم الكاملة التي تتسع لها الحاوية.", "ru": "В комплект входит по одной коробке каждого типа. Алгоритм укладки рассчитывает число полных комплектов, которые помещаются.", "it": "Ogni kit contiene un cartone per tipo. Il motore di carico calcola quanti kit completi entrano.", "pl": "Zestaw zawiera po jednym kartonie każdego typu. Algorytm załadunku oblicza, ile kompletnych zestawów się mieści.", "nl": "Een set bevat één doos van elk type. Het laadalgoritme berekent hoeveel complete sets passen."},
  "Design six-face marks": {"zh-TW": "設計六面嘜頭", "de": "Versandmarkierungen für sechs Seiten gestalten", "fr": "Créer les marques des six faces", "es": "Diseñar marcas para las seis caras", "pt": "Criar marcas para as seis faces", "ja": "6面の荷印をデザイン", "ko": "6면 화물 표지 디자인", "ar": "تصميم علامات الشحن للأوجه الستة", "ru": "Оформить маркировку шести сторон", "it": "Progetta i contrassegni delle sei facce", "pl": "Zaprojektuj oznaczenia sześciu ścian", "nl": "Ontwerp verzendmarkeringen voor zes zijden"},
  "Correct the highlighted values. The preview retains the last valid dimensions.": {"zh-TW": "請修正標記的數值。預覽保留上一次有效尺寸。", "de": "Korrigieren Sie die markierten Werte. Die Vorschau behält die zuletzt gültigen Maße bei.", "fr": "Corrigez les valeurs signalées. L’aperçu conserve les dernières dimensions valides.", "es": "Corrija los valores señalados. La vista previa mantiene las últimas dimensiones válidas.", "pt": "Corrija os valores destacados. A prévia mantém as últimas dimensões válidas.", "ja": "強調表示された値を修正してください。プレビューは直前の有効な寸法を保持します。", "ko": "강조 표시된 값을 수정하세요. 미리보기는 마지막 유효한 치수를 유지합니다.", "ar": "صحّح القيم المميّزة. تحتفظ المعاينة بآخر أبعاد صالحة.", "ru": "Исправьте выделенные значения. Предпросмотр сохраняет последние допустимые размеры.", "it": "Correggi i valori evidenziati. L’anteprima conserva le ultime dimensioni valide.", "pl": "Popraw wyróżnione wartości. Podgląd zachowuje ostatnie poprawne wymiary.", "nl": "Corrigeer de gemarkeerde waarden. Het voorbeeld behoudt de laatste geldige maten."},
  "Calculate complete kits": {"zh-TW": "計算完整套數", "de": "Vollständige Sets berechnen", "fr": "Calculer les ensembles complets", "es": "Calcular conjuntos completos", "pt": "Calcular conjuntos completos", "ja": "完全なセット数を計算", "ko": "완전한 세트 수 계산", "ar": "احسب الأطقم الكاملة", "ru": "Рассчитать полные комплекты", "it": "Calcola i kit completi", "pl": "Oblicz pełne zestawy", "nl": "Bereken complete sets"},
  "Carton faces display the SKU": {"zh-TW": "目前箱面顯示 SKU", "de": "Auf den Kartonseiten steht die SKU", "fr": "Les faces affichent la référence SKU", "es": "Las caras de la caja muestran el SKU", "pt": "As faces da caixa exibem o SKU", "ja": "箱の側面にSKUが表示されます", "ko": "상자 면에 SKU가 표시됩니다", "ar": "تعرض أوجه الصندوق رمز SKU", "ru": "На сторонах коробки отображается SKU", "it": "Le facce del cartone mostrano lo SKU", "pl": "Ściany kartonu pokazują SKU", "nl": "Op de dooszijden staat de SKU"},
  "Dimensions & Board Spec (mm)": {"zh-TW": "尺寸與瓦楞紙板規格 (mm)", "de": "Abmessungen und Wellpappen-Spezifikation (mm)", "fr": "Dimensions et caractéristiques du carton ondulé (mm)", "es": "Dimensiones y especificaciones del cartón ondulado (mm)", "pt": "Dimensões e especificações do papelão ondulado (mm)", "ja": "寸法と段ボール仕様 (mm)", "ko": "치수와 골판지 사양 (mm)", "ar": "الأبعاد ومواصفات الورق المقوّى المموّج (mm)", "ru": "Размеры и спецификация гофрокартона (мм)", "it": "Dimensioni e specifiche del cartone ondulato (mm)", "pl": "Wymiary i specyfikacja tektury falistej (mm)", "nl": "Afmetingen en specificatie van het golfkarton (mm)"},
  "Cargo center of gravity": {"zh-TW": "貨物重心", "de": "Ladungsschwerpunkt", "fr": "Centre de gravité de la charge", "es": "Centro de gravedad de la carga", "pt": "Centro de gravidade da carga", "ja": "貨物の重心", "ko": "화물 무게중심", "ar": "مركز ثقل الحمولة", "ru": "Центр масс груза", "it": "Baricentro del carico", "pl": "Środek ciężkości ładunku", "nl": "Zwaartepunt van de lading"},
  "Front axle group": {"zh-TW": "前軸組", "de": "Vordere Achsgruppe", "fr": "Groupe d’essieux avant", "es": "Grupo de ejes delantero", "pt": "Grupo de eixos dianteiro", "ja": "前軸群", "ko": "전방 축군", "ar": "مجموعة المحاور الأمامية", "ru": "Передняя группа осей", "it": "Gruppo di assi anteriore", "pl": "Przednia grupa osi", "nl": "Voorste asgroep"},
  "Rear axle group": {"zh-TW": "後軸組", "de": "Hintere Achsgruppe", "fr": "Groupe d’essieux arrière", "es": "Grupo de ejes trasero", "pt": "Grupo de eixos traseiro", "ja": "後軸群", "ko": "후방 축군", "ar": "مجموعة المحاور الخلفية", "ru": "Задняя группа осей", "it": "Gruppo di assi posteriore", "pl": "Tylna grupa osi", "nl": "Achterste asgroep"},
  "The cargo center lies behind the rear axle group and is not shown between the supports.": {"zh-TW": "貨物重心在後軸組後方，不應畫在兩支點之間。", "de": "Der Ladungsschwerpunkt liegt hinter der hinteren Achsgruppe und wird nicht zwischen den Auflagern dargestellt.", "fr": "Le centre de gravité est derrière le groupe d’essieux arrière. Il n’est pas représenté entre les deux appuis.", "es": "El centro de gravedad de la carga queda detrás del grupo trasero y no se dibuja entre los apoyos.", "pt": "O centro de gravidade fica atrás do grupo traseiro e não é desenhado entre os apoios.", "ja": "貨物重心が後軸群より後方にあるため、支点間には表示しません。", "ko": "화물 무게중심이 후방 축군 뒤에 있으므로 지지점 사이에 표시하지 않습니다.", "ar": "يقع مركز ثقل الحمولة خلف مجموعة المحاور الخلفية، لذلك لا يُعرض بين نقطتي الارتكاز.", "ru": "Центр масс груза находится за задней группой осей и не показан между опорами.", "it": "Il baricentro del carico è dietro il gruppo posteriore e non viene rappresentato tra gli appoggi.", "pl": "Środek ciężkości ładunku leży za tylną grupą osi i nie jest pokazywany między podporami.", "nl": "Het zwaartepunt van de lading ligt achter de achterste asgroep en wordt niet tussen de steunpunten getekend."},
  "Packaging Size Optimizer": {"zh-TW": "包裝尺寸最佳化工具", "de": "Optimierer für Verpackungsmaße", "fr": "Optimiseur de dimensions d’emballage", "es": "Optimizador de dimensiones de embalaje", "pt": "Otimizador de dimensões da embalagem", "ja": "梱包寸法の最適化", "ko": "포장 치수 최적화", "ar": "أداة تحسين أبعاد التغليف", "ru": "Оптимизатор размеров упаковки", "it": "Ottimizzatore delle dimensioni d’imballaggio", "pl": "Optymalizator wymiarów opakowania", "nl": "Optimalisatie van verpakkingsmaten"},
  "Tune carton L/W/H by ±20mm to unlock higher container fit & annual freight savings": {"zh-TW": "微調外箱長寬高，比較每櫃裝箱量與估算年度運費。", "de": "Variieren Sie Kartonlänge, -breite und -höhe und vergleichen Sie Beladung und geschätzte Jahresfrachtkosten.", "fr": "Faites varier les trois dimensions du carton et comparez le chargement ainsi que les frais de fret annuels estimés.", "es": "Ajuste las tres dimensiones de la caja y compare la carga y el flete anual estimado.", "pt": "Ajuste as três dimensões da caixa e compare a capacidade de carga e o frete anual estimado.", "ja": "外箱の長さ・幅・高さを調整し、積載数と年間運賃の概算を比較します。", "ko": "상자 길이·너비·높이를 조정해 적재량과 예상 연간 운임을 비교합니다.", "ar": "عدّل أبعاد الصندوق الثلاثة وقارن سعة التحميل وتكاليف الشحن السنوية المقدّرة.", "ru": "Меняйте три размера коробки и сравнивайте загрузку и расчётные годовые расходы на фрахт.", "it": "Regola le tre dimensioni del cartone e confronta carico e spesa annua di trasporto stimata.", "pl": "Zmień trzy wymiary kartonu i porównaj załadunek oraz szacowany roczny koszt frachtu.", "nl": "Varieer de drie doosmaten en vergelijk de belading en geschatte jaarlijkse vrachtkosten."},
  "Multi-Carton Kit Calculator": {"zh-TW": "多箱套裝計算器", "de": "Rechner für Sets aus mehreren Kartons", "fr": "Calculateur d’ensembles multi-cartons", "es": "Calculadora de conjuntos de varias cajas", "pt": "Calculadora de conjuntos com várias caixas", "ja": "複数箱セットの計算", "ko": "다중 상자 세트 계산기", "ar": "حاسبة الأطقم متعددة الصناديق", "ru": "Калькулятор комплектов из нескольких коробок", "it": "Calcolatore di kit in più cartoni", "pl": "Kalkulator zestawów wielokartonowych", "nl": "Calculator voor sets met meerdere dozen"},
  "Estimate full kits loaded from 2–5 carton types and an order quantity": {"zh-TW": "輸入 2～5 種箱型與訂單套數，估算可裝入的完整套數。", "de": "Schätzen Sie vollständige Sets aus 2–5 Kartontypen und der Bestellmenge.", "fr": "Estimez le nombre d’ensembles complets à charger à partir de 2 à 5 types de cartons et d’une quantité de commande.", "es": "Estime cuántos conjuntos completos caben a partir de 2 a 5 tipos de caja y una cantidad de pedido.", "pt": "Estime quantos conjuntos completos cabem usando 2 a 5 tipos de caixa e uma quantidade de pedido.", "ja": "2～5種類の箱と注文数から、積載できる完全なセット数を概算します。", "ko": "상자 유형 2~5개와 주문 수량으로 적재 가능한 완전한 세트 수를 추정합니다.", "ar": "قدّر عدد الأطقم الكاملة القابلة للتحميل من نوعين إلى خمسة أنواع من الصناديق ومن كمية الطلب.", "ru": "Оцените число загружаемых полных комплектов по 2–5 типам коробок и количеству заказа.", "it": "Stima quanti kit completi possono entrare da 2–5 tipi di cartoni e una quantità d’ordine.", "pl": "Oszacuj liczbę pełnych zestawów do załadowania na podstawie 2–5 typów kartonów i liczby zamówionych zestawów.", "nl": "Schat het aantal complete sets dat past met 2–5 doostypen en een bestelhoeveelheid."},
  "Shipping Mark Generator": {"zh-TW": "嘜頭標籤產生器", "de": "Generator für Versandmarkierungen", "fr": "Générateur de marques d’expédition", "es": "Generador de marcas de expedición", "pt": "Gerador de marcas de embarque", "ja": "荷印ジェネレーター", "ko": "화물 표지 생성기", "ar": "منشئ علامات الشحن", "ru": "Генератор транспортной маркировки", "it": "Generatore di contrassegni di spedizione", "pl": "Generator oznaczeń wysyłkowych", "nl": "Generator voor verzendmarkeringen"},
  "Design six faces, generate barcodes and QR codes, and export SVG, PNG or JSON": {"zh-TW": "設計六面嘜頭、產生條碼與 QR 碼，並匯出 SVG、PNG 或 JSON。", "de": "Gestalten Sie sechs Kartonseiten, erstellen Sie Bar- und QR-Codes und exportieren Sie SVG, PNG oder JSON.", "fr": "Créez les six faces, générez des codes-barres et QR, puis exportez au format SVG, PNG ou JSON.", "es": "Diseñe las seis caras, genere códigos de barras y QR y exporte en SVG, PNG o JSON.", "pt": "Projete as seis faces, gere códigos de barras e QR e exporte em SVG, PNG ou JSON.", "ja": "箱の6面をデザインし、バーコードやQRコードを作成してSVG、PNG、JSONで出力します。", "ko": "상자 여섯 면을 디자인하고 바코드와 QR 코드를 만든 뒤 SVG, PNG 또는 JSON으로 내보냅니다.", "ar": "صمّم الأوجه الستة وأنشئ الرموز الشريطية ورموز QR وصدّر إلى SVG أو PNG أو JSON.", "ru": "Оформите шесть сторон, создайте штрихкоды и QR-коды и экспортируйте SVG, PNG или JSON.", "it": "Progetta sei facce, genera codici a barre e QR ed esporta in SVG, PNG o JSON.", "pl": "Zaprojektuj sześć ścian, wygeneruj kody kreskowe i QR oraz eksportuj do SVG, PNG lub JSON.", "nl": "Ontwerp zes zijden, genereer barcodes en QR-codes en exporteer naar SVG, PNG of JSON."},
  "Carton Box Designer": {"zh-TW": "紙箱設計工具", "de": "Karton-Designer", "fr": "Concepteur de cartons", "es": "Diseñador de cajas de cartón", "pt": "Editor de caixas de papelão", "ja": "段ボール箱設計", "ko": "골판지 상자 설계 도구", "ar": "أداة تصميم الصناديق الكرتونية", "ru": "Конструктор картонных коробок", "it": "Progettista di scatole di cartone", "pl": "Projektant pudeł kartonowych", "nl": "Ontwerper voor kartonnen dozen"},
  "Choose from four box styles, edit dimensions and barcodes, and export millimeter dielines": {"zh-TW": "選擇四種紙箱盒型之一、調整尺寸和條碼，並匯出毫米刀模。", "de": "Wählen Sie eine von vier Kartonformen, bearbeiten Sie Maße und Barcodes und exportieren Sie Stanzkonturen in Millimetern.", "fr": "Choisissez parmi quatre modèles de carton, réglez les dimensions et codes-barres et exportez le tracé de découpe en millimètres.", "es": "Elija uno de cuatro tipos de caja, edite dimensiones y códigos de barras y exporte el troquel en milímetros.", "pt": "Escolha entre quatro modelos, ajuste dimensões e códigos de barras e exporte o traçado de corte em milímetros.", "ja": "4種類の箱から選び、寸法とバーコードを編集してミリ単位の抜き型を出力します。", "ko": "네 가지 상자 형식 중 하나를 선택하고 치수와 바코드를 편집해 밀리미터 단위의 칼선을 내보냅니다.", "ar": "اختر من أربعة تصاميم للصناديق، وعدّل الأبعاد والرموز الشريطية وصدّر مخطط القص بالمليمتر.", "ru": "Выберите один из четырёх типов коробок, измените размеры и штрихкоды и экспортируйте развёртку для вырубки в миллиметрах.", "it": "Scegli tra quattro modelli di scatola, modifica dimensioni e codici a barre ed esporta la fustella in millimetri.", "pl": "Wybierz jeden z czterech typów pudeł, zmień wymiary i kody kreskowe oraz eksportuj wykrojnik w milimetrach.", "nl": "Kies uit vier doosmodellen, pas afmetingen en barcodes aan en exporteer stanslijnen in millimeters."},
  "Estimate max cartons & payload utilization for 20GP, 40GP, 40HQ & 45HQ": {"zh-TW": "估算 20GP、40GP、40HQ、45HQ 的最大箱數及淨載重利用率。", "de": "Schätzen Sie maximale Kartonanzahl und Nutzlastauslastung für 20GP, 40GP, 40HQ und 45HQ.", "fr": "Estimez le nombre maximal de cartons et l’utilisation de la charge utile des conteneurs 20GP, 40GP, 40HQ et 45HQ.", "es": "Estime el máximo de cajas y el uso de la carga útil para 20GP, 40GP, 40HQ y 45HQ.", "pt": "Estime o máximo de caixas e o aproveitamento da carga útil para 20GP, 40GP, 40HQ e 45HQ.", "ja": "20GP・40GP・40HQ・45HQの積載箱数上限と積載重量利用率を概算します。", "ko": "20GP, 40GP, 40HQ, 45HQ의 최대 상자 수와 적재 중량 활용률을 추정합니다.", "ar": "قدّر العدد الأقصى للصناديق ونسبة استخدام الحمولة لحاويات 20GP و40GP و40HQ و45HQ.", "ru": "Оцените максимальное число коробок и использование грузоподъёмности для 20GP, 40GP, 40HQ и 45HQ.", "it": "Stima il numero massimo di cartoni e l’utilizzo della portata per 20GP, 40GP, 40HQ e 45HQ.", "pl": "Oszacuj maksymalną liczbę kartonów i wykorzystanie ładowności dla 20GP, 40GP, 40HQ i 45HQ.", "nl": "Schat het maximale aantal dozen en de benutting van het laadvermogen voor 20GP, 40GP, 40HQ en 45HQ."},
  "Compute cartons per layer, stack height & weight on EUR/US standard pallets": {"zh-TW": "依指定棧板尺寸計算每層箱數、碼放高度與重量。", "de": "Berechnen Sie Kartons je Lage, Stapelhöhe und Gesamtgewicht aus den eingegebenen Palettenmaßen.", "fr": "Calculez le nombre de cartons par couche, la hauteur et la masse à partir des dimensions de la palette.", "es": "Calcule cajas por capa, altura y masa con las dimensiones indicadas del palé.", "pt": "Calcule caixas por camada, altura e massa com as dimensões informadas do palete.", "ja": "入力したパレット寸法から、段当たりの箱数、全高、総重量を計算します。", "ko": "입력한 팔레트 치수로 단당 상자 수, 전체 높이와 중량을 계산합니다.", "ar": "احسب عدد الصناديق في الطبقة والارتفاع والوزن وفق أبعاد المنصة المدخلة.", "ru": "Рассчитайте число коробок в слое, высоту и массу по заданным размерам поддона.", "it": "Calcola cartoni per strato, altezza e massa con le dimensioni del pallet inserite.", "pl": "Oblicz liczbę kartonów w warstwie, wysokość i masę według podanych wymiarów palety.", "nl": "Bereken het aantal dozen per laag, de stapelhoogte en het gewicht op basis van de ingevoerde palletmaten."},
  "Estimate container gross mass using SOLAS Method 2; not a certified VGM filing": {"zh-TW": "依 SOLAS 方法 2 估算貨櫃總重，不作為正式 VGM 申報。", "de": "Schätzen Sie die Bruttomasse nach SOLAS-Methode 2. Keine zertifizierte VGM-Meldung.", "fr": "Estimez la masse brute du conteneur selon la méthode 2 de la SOLAS. Ce n’est pas une déclaration VGM certifiée.", "es": "Estime la masa bruta del contenedor según el método 2 de SOLAS. No es una declaración VGM certificada.", "pt": "Estime a massa bruta do contêiner pelo método 2 da SOLAS. Não é uma declaração VGM certificada.", "ja": "SOLAS方式2でコンテナの総重量を概算します。認証済みのVGM申告ではありません。", "ko": "SOLAS 방법 2로 컨테이너 총중량을 추정합니다. 인증된 VGM 신고가 아닙니다.", "ar": "قدّر الكتلة الإجمالية للحاوية وفق الطريقة الثانية لاتفاقية سولاس. لا يعدّ ذلك إقرار VGM معتمدًا.", "ru": "Оцените массу брутто контейнера по методу 2 СОЛАС. Это не сертифицированная декларация VGM.", "it": "Stima la massa lorda del container con il metodo 2 SOLAS. Non è una dichiarazione VGM certificata.", "pl": "Oszacuj masę brutto kontenera metodą 2 SOLAS. To nie jest certyfikowana deklaracja VGM.", "nl": "Schat de brutomassa van de container met SOLAS-methode 2. Dit is geen gecertificeerde VGM-aangifte."},
  "Estimate static front and rear axle group loads from wheelbase and cargo center": {"zh-TW": "依軸組中心距及貨物重心估算前後軸組靜載。", "de": "Schätzen Sie die statische Last der vorderen und hinteren Achsgruppe aus Achsgruppenabstand und Ladungsschwerpunkt.", "fr": "Estimez les charges statiques des groupes avant et arrière à partir de leur écartement et du centre de gravité de la charge.", "es": "Estime la carga estática de los grupos delantero y trasero con la distancia entre grupos y el centro de gravedad de la carga.", "pt": "Estime a carga estática dos grupos dianteiro e traseiro com a distância entre eles e o centro de gravidade da carga.", "ja": "軸群の中心間距離と貨物重心から前後軸群の静荷重を概算します。", "ko": "축군 중심 간 거리와 화물 무게중심을 바탕으로 전후 축군 정하중을 추정합니다.", "ar": "قدّر الحمل الساكن لمجموعتي المحاور الأمامية والخلفية من المسافة بينهما ومركز ثقل الحمولة.", "ru": "Оцените статическую нагрузку на переднюю и заднюю группы осей по расстоянию между ними и центру масс груза.", "it": "Stima il carico statico sui gruppi di assi anteriore e posteriore dalla distanza tra i gruppi e dal baricentro del carico.", "pl": "Oszacuj obciążenie statyczne przedniej i tylnej grupy osi z rozstawu grup i środka ciężkości ładunku.", "nl": "Schat de statische last op de voorste en achterste asgroep op basis van hun onderlinge afstand en het zwaartepunt van de lading."},
  "Measure container space efficiency, wasted void CBM & container upgrade threshold": {"zh-TW": "比較貨櫃內部容積與已裝容積，計算容積利用率及帳面剩餘量。", "de": "Vergleichen Sie Innenvolumen und geladenes Volumen, um Auslastung und rechnerische Reserve zu bestimmen.", "fr": "Comparez le volume intérieur et le volume chargé pour calculer le taux d’occupation et la marge théorique.", "es": "Compare el volumen interior y el volumen cargado para calcular el aprovechamiento y el margen teórico.", "pt": "Compare o volume interno com o volume carregado para calcular o aproveitamento e a margem teórica.", "ja": "コンテナの内寸容積と積載容積を比較し、利用率と計算上の残りを求めます。", "ko": "컨테이너 내부 용적과 적재 부피를 비교해 활용률과 계산상 여유를 구합니다.", "ar": "قارن الحجم الداخلي بالحجم المحمّل لحساب نسبة الاستغلال والهامش النظري المتبقي.", "ru": "Сравните внутренний объём и объём груза, чтобы определить использование пространства и расчётный остаток.", "it": "Confronta il volume interno con quello caricato per ricavare l’utilizzo e il margine teorico.", "pl": "Porównaj objętość wewnętrzną z objętością załadunku, aby obliczyć wykorzystanie i teoretyczny zapas.", "nl": "Vergelijk het binnenvolume met het geladen volume om benutting en de berekende marge te bepalen."},
  "Allocate container ocean freight & port fees down to per-unit landed cost": {"zh-TW": "將填入的海運費、港雜費及本地費用分攤至每箱或每套。", "de": "Verteilen Sie die eingegebenen Seefracht-, Hafen- und lokalen Gebühren auf Kartons oder Sets.", "fr": "Répartissez le fret maritime, les frais portuaires et les frais locaux saisis entre les cartons ou ensembles.", "es": "Reparta el flete marítimo, los gastos portuarios y locales introducidos entre las cajas o conjuntos.", "pt": "Distribua entre caixas ou conjuntos os valores informados de frete marítimo, taxas portuárias e locais.", "ja": "入力した海上運賃、港湾諸費用、現地費用を箱またはセットに按分します。", "ko": "입력한 해상 운임, 항만 비용과 현지 비용을 상자 또는 세트별로 나눕니다.", "ar": "وزّع أجرة الشحن البحري ورسوم الميناء والرسوم المحلية المدخلة على كل صندوق أو طقم.", "ru": "Распределите указанные расходы на морской фрахт, портовые и местные сборы по коробкам или комплектам.", "it": "Ripartisci il nolo marittimo e gli oneri portuali e locali inseriti per cartone o per kit.", "pl": "Podziel wpisane koszty frachtu morskiego, opłaty portowe i lokalne na kartony lub zestawy.", "nl": "Verdeel de opgegeven zeevracht-, haven- en lokale kosten over de dozen of sets."},
  "Convert mm/cm/in/ft, kg/lbs/MT, and CBM/CFT for international trade": {"zh-TW": "換算外貿常用的長度、重量及容積單位，包括 mm、cm、in、ft、kg、lb、t、m³ 和 ft³。", "de": "Rechnen Sie gebräuchliche Längen-, Gewichts- und Volumeneinheiten um, etwa mm, cm, in, ft, kg, lb, t, m³ und ft³.", "fr": "Convertissez les unités courantes de longueur, de masse et de volume : mm, cm, in, ft, kg, lb, t, m³ et ft³.", "es": "Convierta unidades habituales de longitud, masa y volumen: mm, cm, in, ft, kg, lb, t, m³ y ft³.", "pt": "Converta unidades comuns de comprimento, massa e volume: mm, cm, in, ft, kg, lb, t, m³ e ft³.", "ja": "貿易で使う長さ・質量・容積の単位（mm、cm、in、ft、kg、lb、t、m³、ft³）を換算します。", "ko": "무역에서 사용하는 길이·질량·부피 단위(mm, cm, in, ft, kg, lb, t, m³, ft³)를 변환합니다.", "ar": "حوّل وحدات الطول والكتلة والحجم المستخدمة في التجارة، مثل mm وcm وin وft وkg وlb وt وm³ وft³.", "ru": "Преобразуйте единицы длины, массы и объёма в логистике: мм, см, дюймы, футы, кг, фунты, тонны, м³ и фут³.", "it": "Converti le unità comuni di lunghezza, massa e volume: mm, cm, in, ft, kg, lb, t, m³ e ft³.", "pl": "Przelicz jednostki długości, masy i objętości: mm, cm, in, ft, kg, lb, t, m³ i ft³.", "nl": "Reken gangbare eenheden voor lengte, massa en volume om: mm, cm, in, ft, kg, lb, t, m³ en ft³."},
  "Geometry max (door-checked)": {"zh-TW": "幾何上限（含門洞檢查）", "de": "Geometrische Obergrenze (Tür geprüft)", "fr": "Maximum géométrique (porte vérifiée)", "es": "Máximo geométrico (comprobada la puerta)", "pt": "Máximo geométrico (porta verificada)", "ja": "幾何学上の上限（開口部を確認済み）", "ko": "기하학적 최대치(문 개구부 확인)", "ar": "الحد الهندسي (مع فحص فتحة الباب)", "ru": "Геометрический предел (с проверкой дверного проёма)", "it": "Massimo geometrico (porta verificata)", "pl": "Maksimum geometryczne (po sprawdzeniu drzwi)", "nl": "Geometrisch maximum (deuropening gecontroleerd)"},
  "Payload limit cartons": {"zh-TW": "載重上限箱數", "de": "Kartonanzahl nach Nutzlastgrenze", "fr": "Nombre de cartons selon la charge utile", "es": "Límite de cajas por carga útil", "pt": "Limite de caixas pela carga útil", "ja": "積載重量による箱数上限", "ko": "적재 중량 기준 상자 수 한도", "ar": "عدد الصناديق بحسب حد الحمولة", "ru": "Предел по числу коробок с учётом грузоподъёмности", "it": "Limite di cartoni in base alla portata", "pl": "Limit kartonów według ładowności", "nl": "Maximale aantal dozen op basis van laadvermogen"},
  "Volume utilization": {"zh-TW": "容積利用率", "de": "Volumenauslastung", "fr": "Taux d’utilisation du volume", "es": "Ocupación del volumen", "pt": "Aproveitamento do volume", "ja": "容積利用率", "ko": "부피 활용률", "ar": "نسبة استغلال الحجم", "ru": "Использование объёма", "it": "Utilizzo del volume", "pl": "Wykorzystanie objętości", "nl": "Volumebenutting"},
  "Payload utilization": {"zh-TW": "淨載重利用率", "de": "Nutzlastauslastung", "fr": "Taux d’utilisation de la charge utile", "es": "Uso de la carga útil", "pt": "Aproveitamento da carga útil", "ja": "積載重量利用率", "ko": "적재 중량 활용률", "ar": "نسبة استغلال الحمولة", "ru": "Использование грузоподъёмности", "it": "Utilizzo della portata utile", "pl": "Wykorzystanie ładowności", "nl": "Benutting van het laadvermogen"},
  "Estimates two upright grid layouts with door and payload limits. Review mixed layouts and handling in the workbench.": {"zh-TW": "估算兩種直立箱件的規則排列，並考慮門洞及淨載重限制。混排與裝卸須在工作台再次核對。", "de": "Schätzt zwei Raster für aufrechte Kartons unter Berücksichtigung von Türöffnung und Nutzlast. Prüfen Sie gemischte Anordnungen und die Handhabung im Arbeitsbereich.", "fr": "Estime deux dispositions régulières de cartons à la verticale en tenant compte de la porte et de la charge utile. Vérifiez les dispositions mixtes et la manutention dans l’espace de travail.", "es": "Estima dos disposiciones regulares de cajas en vertical con los límites de puerta y carga útil. Revise la carga mixta y la manipulación en el área de trabajo.", "pt": "Estima dois arranjos regulares de caixas na vertical, considerando a porta e a carga útil. Confira arranjos mistos e a movimentação na área de trabalho.", "ja": "箱を立てた2種類の整列配置を、開口部と積載重量の制約込みで概算します。混載配置と荷役は作業画面で確認してください。", "ko": "문 개구부와 적재 중량 한도를 고려해 직립 상자의 두 가지 격자 배치를 추정합니다. 혼합 배치와 하역은 작업 공간에서 검토하세요.", "ar": "يقدّر نمطين منتظمين لصناديق قائمة مع مراعاة فتحة الباب وحدّ الحمولة. راجع الترتيب المختلط والمناولة في مساحة العمل.", "ru": "Оценивает две рядовые схемы для вертикально стоящих коробок с учётом двери и грузоподъёмности. Смешанные схемы и погрузку проверьте в рабочей области.", "it": "Stima due schemi regolari di cartoni verticali tenendo conto della porta e della portata. Verifica gli schemi misti e la movimentazione nell’area di lavoro.", "pl": "Szacuje dwa regularne układy stojących kartonów z uwzględnieniem drzwi i ładowności. Układy mieszane i obsługę ładunku sprawdź w obszarze roboczym.", "nl": "Schat twee rasterindelingen voor rechtopstaande dozen, rekening houdend met de deuropening en het laadvermogen. Controleer gemengde indelingen en het laden in de werkruimte."},
  "Volume margin (negative = over)": {"zh-TW": "帳面剩餘容積（負值表示超出）", "de": "Volumenreserve (negativ = Überschreitung)", "fr": "Marge de volume (négatif = dépassement)", "es": "Margen de volumen (negativo = exceso)", "pt": "Margem de volume (negativo = excesso)", "ja": "計算上の残容積（負は超過）", "ko": "계산상 남은 부피(음수는 초과)", "ar": "الحجم المتبقي حسابيًا (السالب يعني التجاوز)", "ru": "Расчётный остаток объёма (минус = превышение)", "it": "Margine di volume (negativo = superamento)", "pl": "Obliczeniowy zapas objętości (ujemny = przekroczenie)", "nl": "Volumemarge (negatief = overschrijding)"},
  "Volume margin alone does not prove remaining cartons physically fit.": {"zh-TW": "剩餘容積僅是差額，不能證明其他紙箱實際放得下。", "de": "Eine Volumenreserve allein belegt nicht, dass weitere Kartons tatsächlich hineinpassen.", "fr": "Une marge de volume ne prouve pas à elle seule que d’autres cartons peuvent réellement entrer.", "es": "El margen de volumen no demuestra por sí solo que quepan físicamente más cajas.", "pt": "A margem de volume, por si só, não demonstra que ainda caibam mais caixas.", "ja": "残容積だけでは、追加の箱が実際に入るとは判断できません。", "ko": "부피 여유만으로는 나머지 상자가 실제로 들어가는지 알 수 없습니다.", "ar": "الحجم المتبقي وحده لا يثبت إمكانية وضع صناديق إضافية فعليًا.", "ru": "Сам по себе остаток объёма не доказывает, что в контейнер войдут дополнительные коробки.", "it": "Il solo margine di volume non dimostra che altri cartoni entrino fisicamente.", "pl": "Sam zapas objętości nie dowodzi, że dodatkowe kartony rzeczywiście się zmieszczą.", "nl": "Een volumemarge alleen bewijst niet dat er daadwerkelijk extra dozen passen."},
  "Port charges": {"zh-TW": "港口雜費", "de": "Hafengebühren", "fr": "Frais portuaires", "es": "Gastos portuarios", "pt": "Taxas portuárias", "ja": "港湾諸費用", "ko": "항만 비용", "ar": "رسوم الميناء", "ru": "Портовые сборы", "it": "Oneri portuali", "pl": "Opłaty portowe", "nl": "Havengelden"},
  "Local charges": {"zh-TW": "本地費用", "de": "Lokale Gebühren", "fr": "Frais locaux", "es": "Gastos locales", "pt": "Taxas locais", "ja": "現地費用", "ko": "현지 비용", "ar": "الرسوم المحلية", "ru": "Местные сборы", "it": "Oneri locali", "pl": "Opłaty lokalne", "nl": "Lokale kosten"},
  "Loaded cartons or sets": {"zh-TW": "裝入箱數或套數", "de": "Geladene Kartons oder Sets", "fr": "Cartons ou ensembles chargés", "es": "Cajas o conjuntos cargados", "pt": "Caixas ou conjuntos carregados", "ja": "積載した箱数またはセット数", "ko": "적재 상자 또는 세트 수", "ar": "عدد الصناديق أو الأطقم المحمّلة", "ru": "Загружено коробок или комплектов", "it": "Cartoni o kit caricati", "pl": "Załadowane kartony lub zestawy", "nl": "Geladen dozen of sets"},
  "Cost per carton or set": {"zh-TW": "每箱或每套分攤", "de": "Kosten je Karton oder Set", "fr": "Coût par carton ou ensemble", "es": "Coste por caja o conjunto", "pt": "Custo por caixa ou conjunto", "ja": "箱またはセット当たりの費用", "ko": "상자 또는 세트당 비용", "ar": "التكلفة لكل صندوق أو طقم", "ru": "Стоимость за коробку или комплект", "it": "Costo per cartone o kit", "pl": "Koszt na karton lub zestaw", "nl": "Kosten per doos of set"},
  "Enter all costs in one currency. Allocates freight/fees only, not full FOB/CIF cost.": {"zh-TW": "所有費用使用同一幣別。僅分攤運費及附加費，不代表完整的 FOB/CIF 成本。", "de": "Geben Sie alle Beträge in derselben Währung ein. Verteilt nur Fracht und Gebühren, nicht die gesamten FOB-/CIF-Kosten.", "fr": "Saisissez tous les montants dans la même devise. Répartit seulement le fret et les frais, pas le coût FOB/CIF complet.", "es": "Introduzca todos los importes en la misma moneda. Solo reparte flete y gastos, no el coste FOB/CIF total.", "pt": "Informe todos os valores na mesma moeda. Distribui apenas frete e taxas, não o custo FOB/CIF total.", "ja": "費用はすべて同じ通貨で入力してください。按分は運賃と諸費用のみで、FOB/CIFの総費用ではありません。", "ko": "모든 비용은 동일한 통화로 입력하세요. 운임과 수수료만 배분하며 전체 FOB/CIF 비용은 아닙니다.", "ar": "أدخل جميع التكاليف بعملة واحدة. توزّع الحاسبة أجرة الشحن والرسوم فقط، لا كامل تكلفة FOB أو CIF.", "ru": "Укажите все суммы в одной валюте. Распределяются только фрахт и сборы, а не полная стоимость FOB/CIF.", "it": "Inserisci tutti gli importi nella stessa valuta. Ripartisce solo il nolo e gli oneri, non il costo FOB/CIF complessivo.", "pl": "Wpisz wszystkie kwoty w jednej walucie. Kalkulator dzieli tylko fracht i opłaty, a nie pełne koszty FOB/CIF.", "nl": "Vul alle bedragen in dezelfde valuta in. Verdeelt alleen vrachtkosten en toeslagen, niet de volledige FOB/CIF-kosten."},
  "Mass (kg)": {"zh-TW": "重量 (kg)", "de": "Masse (kg)", "fr": "Masse (kg)", "es": "Masa (kg)", "pt": "Massa (kg)", "ja": "質量 (kg)", "ko": "질량 (kg)", "ar": "الكتلة (kg)", "ru": "Масса (кг)", "it": "Massa (kg)", "pl": "Masa (kg)", "nl": "Massa (kg)"},
  "Volume (m³)": {"zh-TW": "容積 (m³)", "de": "Volumen (m³)", "fr": "Volume (m³)", "es": "Volumen (m³)", "pt": "Volume (m³)", "ja": "容積 (m³)", "ko": "부피 (m³)", "ar": "الحجم (m³)", "ru": "Объём (м³)", "it": "Volume (m³)", "pl": "Objętość (m³)", "nl": "Volume (m³)"},
  "Meters": {"zh-TW": "公尺", "de": "Meter", "fr": "Mètres", "es": "Metros", "pt": "Metros", "ja": "メートル", "ko": "미터", "ar": "أمتار", "ru": "Метры", "it": "Metri", "pl": "Metry", "nl": "Meters"},
  "Inches": {"zh-TW": "英吋", "de": "Zoll", "fr": "Pouces", "es": "Pulgadas", "pt": "Polegadas", "ja": "インチ", "ko": "인치", "ar": "بوصات", "ru": "Дюймы", "it": "Pollici", "pl": "Cale", "nl": "Inch"},
  "Feet": {"zh-TW": "英尺", "de": "Fuß", "fr": "Pieds", "es": "Pies", "pt": "Pés", "ja": "フィート", "ko": "피트", "ar": "أقدام", "ru": "Футы", "it": "Piedi", "pl": "Stopy", "nl": "Voet"},
  "Pounds": {"zh-TW": "磅", "de": "Pfund", "fr": "Livres", "es": "Libras", "pt": "Libras", "ja": "ポンド", "ko": "파운드", "ar": "أرطال", "ru": "Фунты", "it": "Libbre", "pl": "Funty", "nl": "Pond"},
  "Metric tons": {"zh-TW": "公噸", "de": "Metrische Tonnen", "fr": "Tonnes métriques", "es": "Toneladas métricas", "pt": "Toneladas métricas", "ja": "メートルトン", "ko": "미터톤", "ar": "أطنان مترية", "ru": "Метрические тонны", "it": "Tonnellate metriche", "pl": "Tony metryczne", "nl": "Metrische tonnen"},
  "Pallet length (mm)": {"zh-TW": "棧板長度 (mm)", "de": "Palettenlänge (mm)", "fr": "Longueur de la palette (mm)", "es": "Largo del palé (mm)", "pt": "Comprimento do palete (mm)", "ja": "パレットの長さ (mm)", "ko": "팔레트 길이 (mm)", "ar": "طول المنصة (mm)", "ru": "Длина поддона (мм)", "it": "Lunghezza del pallet (mm)", "pl": "Długość palety (mm)", "nl": "Palletlengte (mm)"},
  "Pallet width (mm)": {"zh-TW": "棧板寬度 (mm)", "de": "Palettenbreite (mm)", "fr": "Largeur de la palette (mm)", "es": "Ancho del palé (mm)", "pt": "Largura do palete (mm)", "ja": "パレットの幅 (mm)", "ko": "팔레트 너비 (mm)", "ar": "عرض المنصة (mm)", "ru": "Ширина поддона (мм)", "it": "Larghezza del pallet (mm)", "pl": "Szerokość palety (mm)", "nl": "Palletbreedte (mm)"},
  "Pallet height (mm)": {"zh-TW": "棧板高度 (mm)", "de": "Palettenhöhe (mm)", "fr": "Hauteur de la palette (mm)", "es": "Altura del palé (mm)", "pt": "Altura do palete (mm)", "ja": "パレットの高さ (mm)", "ko": "팔레트 높이 (mm)", "ar": "ارتفاع المنصة (mm)", "ru": "Высота поддона (мм)", "it": "Altezza del pallet (mm)", "pl": "Wysokość palety (mm)", "nl": "Pallethoogte (mm)"},
  "Total height limit (mm)": {"zh-TW": "含棧板總高上限 (mm)", "de": "Maximale Gesamthöhe inkl. Palette (mm)", "fr": "Hauteur totale maximale, palette comprise (mm)", "es": "Altura total máxima con palé (mm)", "pt": "Altura total máxima com palete (mm)", "ja": "パレット込みの全高上限 (mm)", "ko": "팔레트 포함 전체 높이 한도 (mm)", "ar": "أقصى ارتفاع إجمالي مع المنصة (mm)", "ru": "Предельная высота с поддоном (мм)", "it": "Altezza totale massima con pallet (mm)", "pl": "Maks. wysokość z paletą (mm)", "nl": "Maximale totale hoogte incl. pallet (mm)"},
  "Pallet payload (kg)": {"zh-TW": "棧板淨載重上限 (kg)", "de": "Paletten-Nutzlast (kg)", "fr": "Charge utile de la palette (kg)", "es": "Carga útil del palé (kg)", "pt": "Carga útil do palete (kg)", "ja": "パレットの積載上限 (kg)", "ko": "팔레트 최대 적재 중량 (kg)", "ar": "الحد الأقصى لحمولة المنصة (kg)", "ru": "Допустимая нагрузка на поддон (кг)", "it": "Portata utile del pallet (kg)", "pl": "Dopuszczalne obciążenie palety (kg)", "nl": "Laadvermogen van de pallet (kg)"},
  "Pallet tare (kg)": {"zh-TW": "棧板自重 (kg)", "de": "Eigengewicht der Palette (kg)", "fr": "Tare de la palette (kg)", "es": "Tara del palé (kg)", "pt": "Tara do palete (kg)", "ja": "パレットの自重 (kg)", "ko": "팔레트 자체 중량 (kg)", "ar": "الوزن الفارغ للمنصة (kg)", "ru": "Масса пустого поддона (кг)", "it": "Tara del pallet (kg)", "pl": "Masa własna palety (kg)", "nl": "Eigen gewicht van de pallet (kg)"},
  "Layers used (Hi)": {"zh-TW": "實際層數（Hi）", "de": "Verwendete Lagen (Hi)", "fr": "Couches utilisées (Hi)", "es": "Capas utilizadas (Hi)", "pt": "Camadas utilizadas (Hi)", "ja": "実際の積み段数（Hi）", "ko": "실제 적층 단수(Hi)", "ar": "عدد الطبقات المستخدمة (Hi)", "ru": "Использовано слоёв (Hi)", "it": "Strati utilizzati (Hi)", "pl": "Liczba użytych warstw (Hi)", "nl": "Gebruikte lagen (Hi)"},
  "Cartons per pallet": {"zh-TW": "每棧板箱數", "de": "Kartons je Palette", "fr": "Cartons par palette", "es": "Cajas por palé", "pt": "Caixas por palete", "ja": "パレット1枚当たりの箱数", "ko": "팔레트당 상자 수", "ar": "عدد الصناديق لكل منصة", "ru": "Коробок на поддоне", "it": "Cartoni per pallet", "pl": "Kartony na paletę", "nl": "Dozen per pallet"},
  "Stack height incl. pallet": {"zh-TW": "含棧板總高", "de": "Stapelhöhe inkl. Palette", "fr": "Hauteur totale, palette comprise", "es": "Altura total con palé", "pt": "Altura total com palete", "ja": "パレットを含む全高", "ko": "팔레트 포함 전체 높이", "ar": "الارتفاع الإجمالي مع المنصة", "ru": "Общая высота с поддоном", "it": "Altezza complessiva con pallet", "pl": "Wysokość całkowita z paletą", "nl": "Totale stapelhoogte incl. pallet"},
  "Stack gross incl. pallet": {"zh-TW": "含棧板總重", "de": "Gesamtgewicht inkl. Palette", "fr": "Poids total, palette comprise", "es": "Masa total con palé", "pt": "Massa total com palete", "ja": "パレットを含む総重量", "ko": "팔레트 포함 총중량", "ar": "الوزن الإجمالي مع المنصة", "ru": "Общая масса с поддоном", "it": "Massa totale con pallet", "pl": "Masa całkowita z paletą", "nl": "Totaalgewicht incl. pallet"},
  "Additional pallets and dunnage (kg)": {"zh-TW": "另計棧板與墊料總重 (kg)", "de": "Zusätzliche Paletten und Staumaterial (kg)", "fr": "Palettes et fardage supplémentaires (kg)", "es": "Palés y material de estiba adicionales (kg)", "pt": "Paletes e materiais de estiva adicionais (kg)", "ja": "別計上のパレット・固縛緩衝材の重量 (kg)", "ko": "별도로 합산할 팔레트 및 완충재 중량 (kg)", "ar": "وزن المنصات ومواد الرص الإضافية (kg)", "ru": "Масса дополнительных поддонов и прокладочных материалов (кг)", "it": "Pallet e materiali di stivaggio aggiuntivi (kg)", "pl": "Dodatkowe palety i materiały sztauerskie (kg)", "nl": "Extra pallets en stuwmateriaal (kg)"},
  "Breadcrumb": {"zh-TW": "麵包屑導覽", "de": "Brotkrumennavigation", "fr": "Fil d’Ariane", "es": "Ruta de navegación", "pt": "Trilha de navegação", "ja": "パンくずリスト", "ko": "현재 위치 경로", "ar": "مسار التنقّل", "ru": "Путь навигации", "it": "Percorso di navigazione", "pl": "Ścieżka nawigacyjna", "nl": "Broodkruimelnavigatie"},
  "Export loading tools": {"zh-TW": "外貿裝櫃工具", "de": "Werkzeuge für die Exportverladung", "fr": "Outils de chargement pour l’export", "es": "Herramientas de carga para exportación", "pt": "Ferramentas de carregamento para exportação", "ja": "輸出向け積載ツール", "ko": "수출 적재 도구", "ar": "أدوات تحميل شحنات التصدير", "ru": "Инструменты экспортной загрузки", "it": "Strumenti di carico per l’esportazione", "pl": "Narzędzia załadunku eksportowego", "nl": "Ladingstools voor export"},
  "Design a package, plan a load, or verify volume, freight and weight.": {"zh-TW": "設計包裝、規劃裝櫃或核對材積、運費和重量。", "de": "Verpackungen entwerfen, Ladungen planen oder Volumen, Frachtkosten und Gewicht prüfen.", "fr": "Concevez un emballage, planifiez un chargement ou vérifiez le volume, le fret et le poids.", "es": "Diseñe embalajes, planifique cargas o verifique el volumen, el flete y el peso.", "pt": "Projete embalagens, planeje cargas ou confira volume, frete e peso.", "ja": "梱包設計、積載計画、容積・運賃・重量の確認ができます。", "ko": "포장을 설계하고 적재를 계획하거나 부피·운임·중량을 확인하세요.", "ar": "صمّم العبوة أو خطّط للتحميل أو تحقّق من الحجم وأجرة الشحن والوزن.", "ru": "Спроектируйте упаковку, запланируйте загрузку или проверьте объём, фрахт и вес.", "it": "Progetta un imballaggio, pianifica un carico o verifica volume, nolo e peso.", "pl": "Zaprojektuj opakowanie, zaplanuj załadunek lub sprawdź objętość, fracht i masę.", "nl": "Ontwerp een verpakking, plan een lading of controleer volume, vrachtkosten en gewicht."},
  "Open load planner": {"zh-TW": "開啟裝櫃工作台", "de": "Ladeplaner öffnen", "fr": "Ouvrir le planificateur de chargement", "es": "Abrir el planificador de carga", "pt": "Abrir o planejador de carga", "ja": "積載プランナーを開く", "ko": "적재 계획 열기", "ar": "افتح مخطّط التحميل", "ru": "Открыть планировщик загрузки", "it": "Apri il pianificatore di carico", "pl": "Otwórz planer załadunku", "nl": "Laadplanner openen"},
  "Search tools": {"zh-TW": "搜尋工具", "de": "Werkzeuge suchen", "fr": "Rechercher des outils", "es": "Buscar herramientas", "pt": "Pesquisar ferramentas", "ja": "ツールを検索", "ko": "도구 검색", "ar": "ابحث عن الأدوات", "ru": "Поиск инструментов", "it": "Cerca strumenti", "pl": "Szukaj narzędzi", "nl": "Tools zoeken"},
  "Search dielines, marks, CBM, VGM, or axle load": {"zh-TW": "搜尋刀模、嘜頭、CBM、VGM 或軸荷", "de": "Stanzformen, Versandmarkierungen, CBM, VGM oder Achslast suchen", "fr": "Rechercher gabarits de découpe, marquages, CBM, VGM ou charge par essieu", "es": "Buscar troqueles, marcas, CBM, VGM o carga por eje", "pt": "Pesquisar moldes de corte, marcas, CBM, VGM ou carga por eixo", "ja": "抜き型、荷印、CBM、VGM、軸重を検索", "ko": "전개도, 화물 표식, CBM, VGM 또는 축하중 검색", "ar": "ابحث عن قوالب القص أو علامات الشحن أو CBM أو VGM أو أحمال المحاور", "ru": "Поиск развёрток, маркировки, CBM, VGM или осевой нагрузки", "it": "Cerca fustelle, marcature, CBM, VGM o carico per asse", "pl": "Szukaj wykrojników, oznaczeń, CBM, VGM lub nacisku osi", "nl": "Zoek stansvormen, vrachtmarkeringen, CBM, VGM of aslast"},
  "Filter tools by task": {"zh-TW": "按任務篩選工具", "de": "Werkzeuge nach Aufgabe filtern", "fr": "Filtrer les outils par tâche", "es": "Filtrar herramientas por tarea", "pt": "Filtrar ferramentas por tarefa", "ja": "作業別にツールを絞り込む", "ko": "작업별 도구 필터", "ar": "رشّح الأدوات حسب المهمة", "ru": "Фильтр инструментов по задаче", "it": "Filtra gli strumenti per attività", "pl": "Filtruj narzędzia według zadania", "nl": "Filter tools op taak"},
  "All 12 Task Tools": {"zh-TW": "全部 12 項工具", "de": "Alle 12 Werkzeuge", "fr": "Les 12 outils", "es": "Las 12 herramientas", "pt": "As 12 ferramentas", "ja": "全12種類のツール", "ko": "도구 12개 모두 보기", "ar": "كل الأدوات الاثنتي عشرة", "ru": "Все 12 инструментов", "it": "Tutti i 12 strumenti", "pl": "Wszystkie 12 narzędzi", "nl": "Alle 12 tools"},
  "Packaging engineering": {"zh-TW": "包裝工程", "de": "Verpackungstechnik", "fr": "Ingénierie de l’emballage", "es": "Ingeniería de embalajes", "pt": "Engenharia de embalagens", "ja": "梱包設計", "ko": "포장 설계", "ar": "هندسة التغليف", "ru": "Проектирование упаковки", "it": "Ingegneria dell’imballaggio", "pl": "Inżynieria opakowań", "nl": "Verpakkingstechniek"},
  "Loading & Pallets": {"zh-TW": "裝櫃與碼托", "de": "Verladung und Paletten", "fr": "Chargement et palettes", "es": "Carga y palés", "pt": "Carregamento e paletes", "ja": "積載とパレット", "ko": "적재 및 팔레트", "ar": "التحميل والمنصات", "ru": "Загрузка и палеты", "it": "Carico e pallet", "pl": "Załadunek i palety", "nl": "Laden en pallets"},
  "Cost, CBM & Units": {"zh-TW": "費用、材積與換算", "de": "Kosten, CBM und Einheiten", "fr": "Coûts, CBM et unités", "es": "Costes, CBM y unidades", "pt": "Custos, CBM e unidades", "ja": "費用・CBM・単位", "ko": "비용·CBM·단위", "ar": "التكلفة وCBM والوحدات", "ru": "Затраты, CBM и единицы", "it": "Costi, CBM e unità", "pl": "Koszty, CBM i jednostki", "nl": "Kosten, CBM en eenheden"},
  "VGM & Axle-load Review": {"zh-TW": "VGM 與軸荷核對", "de": "VGM und Achslast prüfen", "fr": "Vérifier le VGM et la charge par essieu", "es": "Revisar el VGM y la carga por eje", "pt": "Conferir VGM e carga por eixo", "ja": "VGM・軸重の確認", "ko": "VGM·축하중 검토", "ar": "مراجعة VGM وأحمال المحاور", "ru": "Проверка VGM и осевой нагрузки", "it": "Verifica di VGM e carico per asse", "pl": "Weryfikacja VGM i nacisku osi", "nl": "VGM en aslast controleren"},
  "No matching tools.": {"zh-TW": "沒有符合條件的工具。", "de": "Keine passenden Werkzeuge gefunden.", "fr": "Aucun outil correspondant.", "es": "No hay herramientas que coincidan.", "pt": "Nenhuma ferramenta correspondente.", "ja": "条件に合うツールがありません。", "ko": "일치하는 도구가 없습니다.", "ar": "لا توجد أدوات مطابقة.", "ru": "Подходящие инструменты не найдены.", "it": "Nessuno strumento corrispondente.", "pl": "Nie znaleziono pasujących narzędzi.", "nl": "Geen passende tools gevonden."},
  "Clear filters": {"zh-TW": "清除篩選", "de": "Filter zurücksetzen", "fr": "Effacer les filtres", "es": "Borrar filtros", "pt": "Limpar filtros", "ja": "絞り込みを解除", "ko": "필터 지우기", "ar": "امسح عوامل التصفية", "ru": "Сбросить фильтры", "it": "Azzera filtri", "pl": "Wyczyść filtry", "nl": "Filters wissen"},
  "Loading and pallets": {"zh-TW": "裝櫃與碼托", "de": "Verladung und Paletten", "fr": "Chargement et palettes", "es": "Carga y palés", "pt": "Carregamento e paletes", "ja": "積載とパレット", "ko": "적재 및 팔레트", "ar": "التحميل والمنصات", "ru": "Загрузка и палеты", "it": "Carico e pallet", "pl": "Załadunek i palety", "nl": "Laden en pallets"},
  "CBM, freight and units": {"zh-TW": "材積、運費與單位換算", "de": "CBM, Frachtkosten und Einheiten", "fr": "CBM, fret et unités", "es": "CBM, flete y unidades", "pt": "CBM, frete e unidades", "ja": "CBM・運賃・単位", "ko": "CBM·운임·단위", "ar": "CBM وأجرة الشحن والوحدات", "ru": "CBM, фрахт и единицы", "it": "CBM, nolo e unità", "pl": "CBM, fracht i jednostki", "nl": "CBM, vrachtkosten en eenheden"},
  "Weight and axle-load review": {"zh-TW": "重量與軸荷核對", "de": "Gewicht und Achslast prüfen", "fr": "Vérification du poids et de la charge par essieu", "es": "Revisión del peso y la carga por eje", "pt": "Conferência de peso e carga por eixo", "ja": "重量と軸重の確認", "ko": "중량 및 축하중 검토", "ar": "مراجعة الوزن وأحمال المحاور", "ru": "Проверка веса и осевой нагрузки", "it": "Verifica del peso e del carico per asse", "pl": "Weryfikacja masy i nacisku osi", "nl": "Gewicht en aslast controleren"},
  "Open tool": {"zh-TW": "開啟工具", "de": "Werkzeug öffnen", "fr": "Ouvrir l’outil", "es": "Abrir herramienta", "pt": "Abrir ferramenta", "ja": "ツールを開く", "ko": "도구 열기", "ar": "افتح الأداة", "ru": "Открыть инструмент", "it": "Apri strumento", "pl": "Otwórz narzędzie", "nl": "Tool openen"},
  "Types per kit": {"zh-TW": "每套箱型數", "de": "Kartonarten je Set", "fr": "Types de cartons par ensemble", "es": "Tipos de caja por conjunto", "pt": "Tipos de caixa por conjunto", "ja": "1セットあたりの箱の種類数", "ko": "세트당 상자 유형 수", "ar": "عدد أنواع الصناديق لكل طقم", "ru": "Типы коробок на комплект", "it": "Tipi di scatole per set", "pl": "Typy kartonów w zestawie", "nl": "Doostypen per set"},
  "Ordered kits": {"zh-TW": "訂單套數", "de": "Bestellte Sets", "fr": "Ensembles commandés", "es": "Conjuntos pedidos", "pt": "Conjuntos encomendados", "ja": "注文セット数", "ko": "주문 세트 수", "ar": "عدد الأطقم المطلوبة", "ru": "Комплектов в заказе", "it": "Set ordinati", "pl": "Zamówione zestawy", "nl": "Bestelde sets"},
  "Carton type": {"zh-TW": "箱型", "de": "Kartonart", "fr": "Type de carton", "es": "Tipo de caja", "pt": "Tipo de caixa", "ja": "箱の種類", "ko": "상자 유형", "ar": "نوع الصندوق", "ru": "Тип коробки", "it": "Tipo di scatola", "pl": "Typ kartonu", "nl": "Doostype"},
  "Calculating…": {"zh-TW": "計算中…", "de": "Berechnung läuft…", "fr": "Calcul en cours…", "es": "Calculando…", "pt": "Calculando…", "ja": "計算中…", "ko": "계산 중…", "ar": "جارٍ الحساب…", "ru": "Идёт расчёт…", "it": "Calcolo in corso…", "pl": "Trwa obliczanie…", "nl": "Bezig met berekenen…"},
  "The calculation did not return a valid plan.": {"zh-TW": "本次計算未產生有效方案。", "de": "Die Berechnung lieferte keinen gültigen Ladeplan.", "fr": "Le calcul n’a produit aucun plan de chargement valide.", "es": "El cálculo no generó un plan de carga válido.", "pt": "O cálculo não gerou um plano de carregamento válido.", "ja": "有効な積載プランが得られませんでした。", "ko": "유효한 적재 계획을 계산하지 못했습니다.", "ar": "لم ينتج الحساب خطة تحميل صالحة.", "ru": "Не удалось получить допустимый план загрузки.", "it": "Il calcolo non ha restituito un piano di carico valido.", "pl": "Obliczenia nie zwróciły prawidłowego planu załadunku.", "nl": "De berekening leverde geen geldig laadplan op."},
  "Estimated complete kits loaded": {"zh-TW": "預計可裝完整套數", "de": "Voraussichtlich ladbare vollständige Sets", "fr": "Nombre estimé d’ensembles complets chargés", "es": "Número estimado de conjuntos completos cargados", "pt": "Quantidade estimada de conjuntos completos carregados", "ja": "積載可能な完全セット数（推定）", "ko": "적재 가능한 완전한 세트 수(추정)", "ar": "العدد التقديري للأطقم الكاملة القابلة للتحميل", "ru": "Оценка числа полных комплектов к загрузке", "it": "Stima dei set completi caricabili", "pl": "Szacowana liczba pełnych zestawów do załadunku", "nl": "Geschat aantal laadbare complete sets"},
  "Measured or plate container tare (kg)": {"zh-TW": "實測或銘牌貨櫃皮重 (kg)", "de": "Containertara laut Wägung oder Schild (kg)", "fr": "Tare du conteneur mesurée ou indiquée sur sa plaque (kg)", "es": "Tara del contenedor medida o de su placa (kg)", "pt": "Tara do contêiner medida ou indicada na placa (kg)", "ja": "実測または銘板のコンテナ風袋重量 (kg)", "ko": "실측 또는 명판의 컨테이너 자체 중량 (kg)", "ar": "الوزن الفارغ للحاوية المقاس أو المدوّن على لوحتها (kg)", "ru": "Масса тары по взвешиванию или табличке контейнера (кг)", "it": "Tara del container misurata o da targa (kg)", "pl": "Tara kontenera z ważenia lub tabliczki (kg)", "nl": "Containertara uit weging of van het plaatje (kg)"},
  "Plate maximum gross (kg)": {"zh-TW": "銘牌最大總重 (kg)", "de": "Maximale Bruttomasse laut Schild (kg)", "fr": "Masse brute maximale indiquée sur la plaque (kg)", "es": "Masa bruta máxima de la placa (kg)", "pt": "Massa bruta máxima da placa (kg)", "ja": "銘板上の最大総重量 (kg)", "ko": "명판 표기 최대 총중량 (kg)", "ar": "الحد الأقصى للكتلة الإجمالية على اللوحة (kg)", "ru": "Максимальная масса брутто по табличке (кг)", "it": "Massa lorda massima da targa (kg)", "pl": "Maksymalna masa brutto z tabliczki (kg)", "nl": "Maximale brutomassa op het plaatje (kg)"},
  "Cargo subtotal": {"zh-TW": "貨物毛重小計", "de": "Zwischensumme der Ladungsmasse", "fr": "Sous-total de masse de la marchandise", "es": "Subtotal de la masa de la carga", "pt": "Subtotal da massa da carga", "ja": "貨物重量の小計", "ko": "화물 중량 소계", "ar": "المجموع الفرعي لوزن البضائع", "ru": "Промежуточная масса груза", "it": "Massa parziale delle merci", "pl": "Suma częściowa masy ładunku", "nl": "Subtotaal ladingmassa"},
  "Estimated VGM gross mass": {"zh-TW": "估計驗證總重（VGM）", "de": "Geschätzte Bruttomasse (VGM)", "fr": "Masse brute estimée (VGM)", "es": "Masa bruta estimada (VGM)", "pt": "Massa bruta estimada (VGM)", "ja": "推定総重量（VGM）", "ko": "추정 총중량(VGM)", "ar": "الكتلة الإجمالية المقدّرة (VGM)", "ru": "Расчётная масса брутто (VGM)", "it": "Massa lorda stimata (VGM)", "pl": "Szacowana masa brutto (VGM)", "nl": "Geschatte brutomassa (VGM)"},
  "Gross mass margin (negative = over)": {"zh-TW": "距總重上限差額（負值表示超出）", "de": "Reserve zur Bruttomassengrenze (negativ = Überschreitung)", "fr": "Marge sous la masse brute maximale (négatif = dépassement)", "es": "Margen hasta la masa bruta máxima (negativo = exceso)", "pt": "Margem até a massa bruta máxima (negativo = excesso)", "ja": "最大総重量までの余裕（負は超過）", "ko": "최대 총중량까지의 여유(음수는 초과)", "ar": "الفرق عن الحد الأقصى للكتلة الإجمالية (السالب يعني التجاوز)", "ru": "Запас до максимальной массы брутто (минус = превышение)", "it": "Margine alla massa lorda massima (negativo = superamento)", "pl": "Zapas do maksymalnej masy brutto (ujemny = przekroczenie)", "nl": "Marge tot maximale brutomassa (negatief = overschrijding)"},
  "Container tare source": {"zh-TW": "貨櫃皮重來源", "de": "Quelle der Containertara", "fr": "Source de la tare du conteneur", "es": "Origen de la tara del contenedor", "pt": "Origem da tara do contêiner", "ja": "コンテナ風袋重量の出典", "ko": "컨테이너 자체 중량 출처", "ar": "مصدر الوزن الفارغ للحاوية", "ru": "Источник массы тары контейнера", "it": "Origine della tara del container", "pl": "Źródło tary kontenera", "nl": "Bron van de containertara"},
  "Select the tare source": {"zh-TW": "選擇皮重來源", "de": "Taraquelle auswählen", "fr": "Choisir la source de la tare", "es": "Seleccione el origen de la tara", "pt": "Selecione a origem da tara", "ja": "風袋重量の出典を選択", "ko": "자체 중량 출처 선택", "ar": "اختر مصدر الوزن الفارغ", "ru": "Выберите источник массы тары", "it": "Seleziona l’origine della tara", "pl": "Wybierz źródło tary", "nl": "Kies de bron van de tara"},
  "Container plate": {"zh-TW": "貨櫃銘牌", "de": "Containerschild", "fr": "Plaque du conteneur", "es": "Placa del contenedor", "pt": "Placa do contêiner", "ja": "コンテナ銘板", "ko": "컨테이너 명판", "ar": "لوحة الحاوية", "ru": "Табличка контейнера", "it": "Targa del container", "pl": "Tabliczka kontenera", "nl": "Containerplaatje"},
  "Measured by weighing": {"zh-TW": "實測稱重", "de": "Durch Wägung ermittelt", "fr": "Mesurée par pesée", "es": "Medida por pesaje", "pt": "Medida por pesagem", "ja": "実測による計量", "ko": "실제 계량", "ar": "مقاس بالوزن", "ru": "Определено взвешиванием", "it": "Misurata mediante pesatura", "pl": "Ustalona przez ważenie", "nl": "Bepaald door weging"},
  "Result status": {"zh-TW": "結果性質", "de": "Einordnung des Ergebnisses", "fr": "Statut du résultat", "es": "Carácter del resultado", "pt": "Natureza do resultado", "ja": "結果の位置付け", "ko": "결과의 성격", "ar": "صفة النتيجة", "ru": "Статус результата", "it": "Natura del risultato", "pl": "Status wyniku", "nl": "Status van het resultaat"},
  "Estimate, not a certified VGM filing": {"zh-TW": "估算，非正式 VGM 申報", "de": "Schätzung, keine zertifizierte VGM-Meldung", "fr": "Estimation, pas de déclaration VGM certifiée", "es": "Estimación, no declaración VGM certificada", "pt": "Estimativa, não é uma declaração VGM certificada", "ja": "概算（認証済みのVGM申告ではありません）", "ko": "추정치이며 인증된 VGM 신고가 아닙니다", "ar": "تقدير وليس إقرار VGM معتمدًا", "ru": "Оценка, не сертифицированная декларация VGM", "it": "Stima, non dichiarazione VGM certificata", "pl": "Szacunek, nie certyfikowana deklaracja VGM", "nl": "Schatting, geen gecertificeerde VGM-aangifte"},
  "Unladen rear axle group (kg)": {"zh-TW": "空載後軸組重量 (kg)", "de": "Last der hinteren Achsgruppe im Leerzustand (kg)", "fr": "Charge à vide du groupe d’essieux arrière (kg)", "es": "Carga en vacío del grupo de ejes trasero (kg)", "pt": "Carga do grupo de eixos traseiro em vazio (kg)", "ja": "空車時の後軸群荷重 (kg)", "ko": "공차 시 후방 축군 하중 (kg)", "ar": "حمل مجموعة المحاور الخلفية دون حمولة (kg)", "ru": "Нагрузка на заднюю группу осей без груза (кг)", "it": "Carico a vuoto del gruppo di assi posteriore (kg)", "pl": "Obciążenie tylnej grupy osi bez ładunku (kg)", "nl": "Onbelaste last op de achterste asgroep (kg)"},
  "Cargo mass (kg)": {"zh-TW": "貨物總重 (kg)", "de": "Ladungsmasse (kg)", "fr": "Masse de la marchandise (kg)", "es": "Masa de la carga (kg)", "pt": "Massa da carga (kg)", "ja": "貨物の総重量 (kg)", "ko": "화물 총중량 (kg)", "ar": "كتلة البضائع (kg)", "ru": "Масса груза (кг)", "it": "Massa delle merci (kg)", "pl": "Masa ładunku (kg)", "nl": "Ladingmassa (kg)"},
  "Distance between axle groups (mm)": {"zh-TW": "前後軸組中心距 (mm)", "de": "Abstand zwischen den Achsgruppen (mm)", "fr": "Distance entre les groupes d’essieux (mm)", "es": "Distancia entre grupos de ejes (mm)", "pt": "Distância entre grupos de eixos (mm)", "ja": "前後軸群の中心間距離 (mm)", "ko": "전후 축군 중심 간 거리 (mm)", "ar": "المسافة بين مجموعتي المحاور (mm)", "ru": "Расстояние между группами осей (мм)", "it": "Distanza tra i gruppi di assi (mm)", "pl": "Odległość między grupami osi (mm)", "nl": "Afstand tussen de asgroepen (mm)"},
  "Cargo center behind front group (mm)": {"zh-TW": "貨物重心在前軸組後方的距離 (mm)", "de": "Lastschwerpunkt hinter der vorderen Achsgruppe (mm)", "fr": "Centre de gravité de la charge derrière le groupe avant (mm)", "es": "Centro de gravedad de la carga detrás del grupo delantero (mm)", "pt": "Centro de gravidade da carga atrás do grupo dianteiro (mm)", "ja": "前軸群から貨物重心までの後方距離 (mm)", "ko": "전방 축군에서 화물 무게중심까지의 후방 거리 (mm)", "ar": "مسافة مركز ثقل الحمولة خلف مجموعة المحاور الأمامية (mm)", "ru": "Расстояние до центра масс груза позади передней группы осей (мм)", "it": "Baricentro del carico dietro il gruppo anteriore (mm)", "pl": "Odległość środka ciężkości ładunku za przednią grupą osi (mm)", "nl": "Zwaartepunt van de lading achter de voorste asgroep (mm)"},
  "Rear group static load": {"zh-TW": "後軸組靜態荷重", "de": "Statische Last der hinteren Achsgruppe", "fr": "Charge statique du groupe arrière", "es": "Carga estática del grupo trasero", "pt": "Carga estática do grupo traseiro", "ja": "後軸群の静荷重", "ko": "후방 축군 정하중", "ar": "الحمل الساكن لمجموعة المحاور الخلفية", "ru": "Статическая нагрузка на заднюю группу осей", "it": "Carico statico del gruppo posteriore", "pl": "Obciążenie statyczne tylnej grupy osi", "nl": "Statische belasting van de achterste asgroep"},
  "Total gross": {"zh-TW": "整車總重", "de": "Gesamtbruttomasse", "fr": "Masse brute du véhicule", "es": "Masa bruta del vehículo", "pt": "Massa bruta do veículo", "ja": "車両総重量", "ko": "차량 총중량", "ar": "الكتلة الإجمالية للمركبة", "ru": "Полная масса автомобиля", "it": "Massa lorda del veicolo", "pl": "Masa całkowita pojazdu", "nl": "Totale voertuigmassa"},
  "Two-Support Static Equilibrium Diagram": {"zh-TW": "雙支點靜力平衡示意圖", "de": "Skizze des statischen Gleichgewichts mit zwei Auflagern", "fr": "Schéma d’équilibre statique à deux appuis", "es": "Diagrama de equilibrio estático con dos apoyos", "pt": "Diagrama de equilíbrio estático com dois apoios", "ja": "2支点の静的つり合い図", "ko": "두 지점 정적 평형 도식", "ar": "رسم التوازن الساكن عند نقطتي ارتكاز", "ru": "Схема статического равновесия на двух опорах", "it": "Schema dell’equilibrio statico a due appoggi", "pl": "Schemat równowagi statycznej na dwóch podporach", "nl": "Schema van statisch evenwicht op twee steunpunten"},
  "Grid estimate without compression/overhang certification. Returns 0 when no carton fits.": {"zh-TW": "依規則排列估算，不驗證抗壓、外伸或運輸固定。若無法放入任何紙箱，回傳 0。", "de": "Schätzung anhand regelmäßiger Lagen. Druckfestigkeit, Überstand und Ladungssicherung werden nicht geprüft. Passt kein Karton, ist das Ergebnis 0.", "fr": "Estimation par couches régulières. La résistance à la compression, le débord et l’arrimage ne sont pas vérifiés. Si aucun carton ne tient, le résultat est 0.", "es": "Estimación con capas regulares. No verifica la resistencia a la compresión, el voladizo ni la sujeción para el transporte. Devuelve 0 si no cabe ninguna caja.", "pt": "Estimativa em camadas regulares. Não verifica resistência à compressão, saliências nem amarração para o transporte. Se nenhuma caixa couber, retorna 0.", "ja": "整列配置での概算です。圧縮強度、はみ出し、輸送時の固定は検証しません。箱が1個も収まらない場合は0です。", "ko": "정렬된 층을 기준으로 추정합니다. 압축 강도, 돌출과 운송 중 고정은 검증하지 않습니다. 들어가는 상자가 없으면 0입니다.", "ar": "تقدير وفق طبقات منتظمة. لا يتحقق من مقاومة الضغط أو بروز الصناديق خارج المنصة أو تثبيت الحمولة للنقل. إذا لم يتسع المكان لأي صندوق، فالنتيجة 0.", "ru": "Расчёт для рядовой укладки. Прочность на сжатие, свес и крепление груза при перевозке не проверяются. Если ни одна коробка не помещается, результат равен 0.", "it": "Stima per strati regolari. Non verifica la resistenza alla compressione, le sporgenze né il fissaggio durante il trasporto. Se non entra alcuna scatola, restituisce 0.", "pl": "Szacunek dla regularnego układu. Nie obejmuje wytrzymałości na ściskanie, wystawania poza paletę ani zabezpieczenia w transporcie. Jeśli żaden karton się nie mieści, wynik wynosi 0.", "nl": "Schatting op basis van regelmatige lagen. Druksterkte, overhang en ladingzekering worden niet gecontroleerd. Als geen enkele doos past, is het resultaat 0."},
  "SOLAS Method 2 estimate only; not a certified VGM filing. Enter the container plate or measured tare, and verify the plate maximum gross mass.": {"zh-TW": "僅為 SOLAS 方法 2 的估算，不是正式 VGM 申報。請輸入貨櫃銘牌皮重或實測皮重，並核對銘牌的最大總重。", "de": "Nur eine Schätzung nach SOLAS-Methode 2, keine zertifizierte VGM-Meldung. Geben Sie die Tara vom Containerschild oder aus einer Wägung ein und prüfen Sie die zulässige Bruttomasse auf dem Schild.", "fr": "Estimation selon la méthode 2 de la SOLAS, pas de déclaration VGM certifiée. Saisissez la tare indiquée sur la plaque du conteneur ou mesurée par pesée, puis vérifiez la masse brute maximale de la plaque.", "es": "Solo una estimación según el método 2 de SOLAS, no una declaración VGM certificada. Introduzca la tara de la placa del contenedor o la tara medida y compruebe la masa bruta máxima de la placa.", "pt": "Apenas uma estimativa conforme o método 2 da SOLAS, não uma declaração VGM certificada. Informe a tara indicada na placa do contêiner ou medida por pesagem e confira a massa bruta máxima da placa.", "ja": "SOLAS方式2に基づく概算であり、認証済みのVGM申告ではありません。コンテナ銘板または実測の風袋重量を入力し、銘板の最大総重量を確認してください。", "ko": "SOLAS 방법 2에 따른 추정치이며 인증된 VGM 신고가 아닙니다. 컨테이너 명판의 자체 중량이나 실측값을 입력하고 명판의 최대 총중량을 확인하세요.", "ar": "هذا تقدير وفق الطريقة الثانية لاتفاقية سولاس، وليس إقرارًا معتمدًا للكتلة الإجمالية المتحقق منها (VGM). أدخل الوزن الفارغ من لوحة الحاوية أو من القياس، وتحقق من الحد الأقصى للكتلة الإجمالية على اللوحة.", "ru": "Только оценка по методу 2 СОЛАС, не сертифицированная декларация VGM. Укажите массу тары по табличке контейнера или по результатам взвешивания и проверьте максимальную массу брутто на табличке.", "it": "È una stima con il metodo 2 SOLAS, non una dichiarazione VGM certificata. Inserisci la tara da targa o misurata e verifica la massa lorda massima riportata sulla targa del container.", "pl": "To szacunek według metody 2 SOLAS, a nie certyfikowana deklaracja VGM. Wpisz tarę z tabliczki kontenera lub z ważenia i sprawdź maksymalną masę brutto na tabliczce.", "nl": "Alleen een schatting volgens SOLAS-methode 2, geen gecertificeerde VGM-aangifte. Vul de tara van het containerplaatje of uit een weging in en controleer de maximale brutomassa op het plaatje."},
  "Enter a positive container tare and choose its source before estimating or exporting VGM.": {"zh-TW": "請輸入大於 0 的貨櫃皮重並選擇來源，才能估算或匯出 VGM。", "de": "Geben Sie eine positive Containertara ein und wählen Sie ihre Quelle, bevor Sie die VGM schätzen oder exportieren.", "fr": "Saisissez une tare de conteneur supérieure à 0 et choisissez sa source avant d’estimer ou d’exporter la VGM.", "es": "Introduzca una tara del contenedor superior a 0 y seleccione su origen antes de estimar o exportar la VGM.", "pt": "Informe uma tara do contêiner maior que 0 e selecione sua origem antes de estimar ou exportar a VGM.", "ja": "VGMを概算または出力するには、0より大きいコンテナの風袋重量を入力し、その出典を選んでください。", "ko": "VGM을 추정하거나 내보내기 전에 0보다 큰 컨테이너 자체 중량을 입력하고 출처를 선택하세요.", "ar": "أدخل وزنًا فارغًا للحاوية أكبر من 0 واختر مصدره قبل تقدير الكتلة الإجمالية المتحقق منها (VGM) أو تصديرها.", "ru": "Чтобы рассчитать или экспортировать VGM, введите массу тары контейнера больше 0 и укажите её источник.", "it": "Per stimare o esportare la VGM, inserisci una tara del container maggiore di 0 e selezionane l’origine.", "pl": "Przed oszacowaniem lub eksportem VGM wpisz tarę kontenera większą od 0 i wybierz jej źródło.", "nl": "Voer voor het schatten of exporteren van de VGM een containertara hoger dan 0 in en kies de bron."},
  "Static two-support equilibrium estimate. Check vehicle-specific ratings for multi-axle trailers.": {"zh-TW": "依兩支點靜力平衡估算。多軸半拖車、道路法規與車輛限制，仍須按實際車型及量測值核對。", "de": "Schätzung des statischen Gleichgewichts mit zwei Auflagern. Prüfen Sie bei mehrachsigen Sattelaufliegern die Fahrzeuggrenzen, Messwerte und geltenden Straßenverkehrsvorschriften.", "fr": "Estimation de l’équilibre statique à deux appuis. Pour les semi-remorques à plusieurs essieux, vérifiez les limites du véhicule, les mesures réelles et la réglementation routière.", "es": "Estimación de equilibrio estático con dos apoyos. En semirremolques de varios ejes, compruebe los límites del vehículo, las mediciones reales y la normativa vial.", "pt": "Estimativa de equilíbrio estático com dois apoios. Em semirreboques multieixo, confira os limites do veículo, as medições reais e as normas de trânsito.", "ja": "2支点の静的つり合いに基づく概算です。多軸セミトレーラーでは、実車の許容値、実測と道路規則を確認してください。", "ko": "두 지점의 정적 평형을 기준으로 추정합니다. 다축 세미트레일러는 실제 차량 한도, 실측값 및 도로 규정을 확인하세요.", "ar": "تقدير للتوازن الساكن عند نقطتي ارتكاز. تحقّق للمقطورات متعددة المحاور من حدود المركبة وقياساتها الفعلية ولوائح الطرق.", "ru": "Оценка статического равновесия на двух опорах. Для многоосных полуприцепов проверьте пределы конкретного ТС, фактические измерения и дорожные нормы.", "it": "Stima dell’equilibrio statico con due appoggi. Per i semirimorchi a più assi, verifica i limiti del veicolo, le misure reali e le norme stradali.", "pl": "Szacunek równowagi statycznej na dwóch podporach. Dla naczep wieloosiowych sprawdź limity pojazdu, pomiary i przepisy drogowe.", "nl": "Schatting van statisch evenwicht op twee steunpunten. Controleer voor meerassige opleggers de voertuiglimieten, werkelijke metingen en verkeersregels."},
  "A negative axle-group reaction means at least one group would lose support in this two-support model. This is not a usable load estimate and cannot be exported or used for dispatch.": {"zh-TW": "負的軸組支承反力表示，在此雙支點模型中至少一組會失去支撐。此估算不可用，不能匯出或用於發車。", "de": "Eine negative Auflagerkraft bedeutet in diesem Modell mit zwei Auflagern, dass mindestens eine Achsgruppe den Bodenkontakt verlieren würde. Das Ergebnis ist unbrauchbar und darf weder exportiert noch zur Abfahrtfreigabe genutzt werden.", "fr": "Une réaction d’appui négative signifie qu’au moins un groupe d’essieux perdrait son appui dans ce modèle à deux appuis. Cette estimation est inutilisable : ne l’exportez pas et ne l’utilisez pas pour autoriser le départ.", "es": "Una reacción negativa indica que al menos un grupo de ejes perdería el apoyo en este modelo de dos apoyos. La estimación no es válida y no puede exportarse ni usarse para autorizar la salida.", "pt": "Uma reação negativa indica que pelo menos um grupo de eixos perderia o apoio neste modelo de dois apoios. A estimativa é inválida e não pode ser exportada nem usada para liberar a saída.", "ja": "軸群の反力が負の場合、この2支点モデルでは少なくとも一方の軸群が支持を失います。この推定値は無効で、出力や出発の判断には使えません。", "ko": "축군 반력이 음수이면 이 두 지점 모델에서 적어도 한 축군이 지지를 잃습니다. 이 추정치는 유효하지 않으며 내보내거나 출발 여부 판단에 사용할 수 없습니다.", "ar": "يشير رد فعل الارتكاز السالب إلى أن مجموعة محاور واحدة على الأقل ستفقد الارتكاز في هذا النموذج ذي النقطتين. لا يصلح التقدير، ولا يمكن تصديره أو استخدامه للسماح بانطلاق المركبة.", "ru": "Отрицательная реакция опоры означает, что в этой двухопорной модели хотя бы одна группа осей потеряет опору. Оценка непригодна: её нельзя экспортировать или использовать для допуска к выезду.", "it": "Una reazione negativa indica che almeno un gruppo di assi perderebbe l’appoggio in questo modello a due appoggi. La stima non è valida: non si può esportare né usare per autorizzare la partenza.", "pl": "Ujemna reakcja podpory oznacza, że w tym modelu co najmniej jedna grupa osi straciłaby oparcie. Wynik jest nieprzydatny i nie można go eksportować ani używać do dopuszczenia pojazdu do wyjazdu.", "nl": "Een negatieve steunkracht betekent in dit model dat minstens één asgroep zijn steunpunt zou verliezen. De schatting is onbruikbaar en kan niet worden geëxporteerd of gebruikt om vertrek vrij te geven."},
  "Import calculator parameters?": {"zh-TW": "匯入計算器參數？", "de": "Rechnerparameter importieren?", "fr": "Importer les paramètres du calculateur ?", "es": "¿Importar los parámetros de la calculadora?", "pt": "Importar os parâmetros da calculadora?", "ja": "計算ツールの設定を取り込みますか？", "ko": "계산기 설정을 가져올까요?", "ar": "هل تريد استيراد إعدادات الحاسبة؟", "ru": "Импортировать параметры калькулятора?", "it": "Importare i parametri del calcolatore?", "pl": "Zaimportować parametry kalkulatora?", "nl": "Calculatorinstellingen importeren?"},
  "Import parameters": {"zh-TW": "匯入參數", "de": "Parameter importieren", "fr": "Importer les paramètres", "es": "Importar parámetros", "pt": "Importar parâmetros", "ja": "設定を取り込む", "ko": "설정 가져오기", "ar": "استيراد الإعدادات", "ru": "Импортировать параметры", "it": "Importa parametri", "pl": "Importuj parametry", "nl": "Instellingen importeren"},
  "Parameters imported. Review the carton data before calculating.": {"zh-TW": "已匯入參數。計算前請核對紙箱資料。", "de": "Parameter importiert. Prüfen Sie vor der Berechnung die Kartondaten.", "fr": "Paramètres importés. Vérifiez les données des cartons avant de lancer le calcul.", "es": "Parámetros importados. Revise los datos de las cajas antes de calcular.", "pt": "Parâmetros importados. Confira os dados das caixas antes de calcular.", "ja": "設定を取り込みました。計算前に箱のデータを確認してください。", "ko": "설정을 가져왔습니다. 계산 전에 상자 데이터를 확인하세요.", "ar": "تم استيراد الإعدادات. راجع بيانات الصناديق قبل الحساب.", "ru": "Параметры импортированы. Перед расчётом проверьте данные коробок.", "it": "Parametri importati. Verifica i dati dei cartoni prima del calcolo.", "pl": "Zaimportowano parametry. Sprawdź dane kartonów przed obliczeniem.", "nl": "Instellingen geïmporteerd. Controleer de doosgegevens vóór de berekening."},
  "Container Load Calculator": {"zh-TW": "貨櫃裝載計算器", "de": "Containerbeladungsrechner", "fr": "Calculateur de chargement de conteneur", "es": "Calculadora de carga de contenedores", "pt": "Calculadora de carga de contêineres", "ja": "コンテナ積載計算", "ko": "컨테이너 적재 계산기", "ar": "حاسبة تحميل الحاويات", "ru": "Калькулятор загрузки контейнера", "it": "Calcolatore del carico del container", "pl": "Kalkulator załadunku kontenera", "nl": "Calculator voor containerbelading"},
  "Pallet Stacking Calculator": {"zh-TW": "棧板堆疊計算器", "de": "Palettenstapelrechner", "fr": "Calculateur de palettisation", "es": "Calculadora de paletización", "pt": "Calculadora de paletização", "ja": "パレット積み付け計算", "ko": "팔레트 적재 계산기", "ar": "حاسبة رصّ المنصات", "ru": "Калькулятор укладки на поддон", "it": "Calcolatore di pallettizzazione", "pl": "Kalkulator układania na palecie", "nl": "Calculator voor palletstapeling"},
  "VGM Weight Calculator": {"zh-TW": "貨櫃驗證總重（VGM）計算器", "de": "Rechner für die verifizierte Bruttomasse (VGM)", "fr": "Calculateur de masse brute vérifiée (VGM)", "es": "Calculadora de masa bruta verificada (VGM)", "pt": "Calculadora de massa bruta verificada (VGM)", "ja": "コンテナ総重量（VGM）計算", "ko": "검증된 총중량(VGM) 계산기", "ar": "حاسبة الكتلة الإجمالية المتحقق منها (VGM)", "ru": "Калькулятор проверенной массы брутто (VGM)", "it": "Calcolatore della massa lorda verificata (VGM)", "pl": "Kalkulator zweryfikowanej masy brutto (VGM)", "nl": "Calculator voor geverifieerde brutomassa (VGM)"},
  "Truck Axle Load Calculator": {"zh-TW": "貨車軸重計算器", "de": "Lkw-Achslastrechner", "fr": "Calculateur de charge par essieu", "es": "Calculadora de carga por eje de camión", "pt": "Calculadora de carga por eixo de caminhão", "ja": "トラック軸重計算", "ko": "트럭 축하중 계산기", "ar": "حاسبة أحمال محاور الشاحنة", "ru": "Калькулятор нагрузки на оси грузовика", "it": "Calcolatore del carico sugli assi dell’autocarro", "pl": "Kalkulator nacisku na osie ciężarówki", "nl": "Calculator voor aslasten van vrachtwagens"},
  "Space Utilization Calculator": {"zh-TW": "空間利用率計算器", "de": "Raumauslastungsrechner", "fr": "Calculateur de taux d’occupation", "es": "Calculadora de aprovechamiento del espacio", "pt": "Calculadora de aproveitamento de espaço", "ja": "スペース利用率計算", "ko": "공간 활용률 계산기", "ar": "حاسبة الاستفادة من المساحة", "ru": "Калькулятор использования объёма", "it": "Calcolatore dell’utilizzo dello spazio", "pl": "Kalkulator wykorzystania przestrzeni", "nl": "Calculator voor ruimtebenutting"},
  "Unit Freight Calculator": {"zh-TW": "單位運費計算器", "de": "Frachtkostenrechner pro Einheit", "fr": "Calculateur de fret par unité", "es": "Calculadora de flete por unidad", "pt": "Calculadora de frete por unidade", "ja": "単位当たり運賃計算", "ko": "단위당 운임 계산기", "ar": "حاسبة تكلفة الشحن لكل وحدة", "ru": "Калькулятор стоимости перевозки на единицу", "it": "Calcolatore del nolo per unità", "pl": "Kalkulator kosztu frachtu na jednostkę", "nl": "Calculator voor vrachtkosten per eenheid"},
  "Logistics Unit Converter": {"zh-TW": "物流單位換算器", "de": "Einheitenumrechner für die Logistik", "fr": "Convertisseur d’unités logistiques", "es": "Conversor de unidades logísticas", "pt": "Conversor de unidades logísticas", "ja": "物流単位換算", "ko": "물류 단위 변환기", "ar": "محوّل وحدات النقل والشحن", "ru": "Конвертер логистических единиц", "it": "Convertitore di unità logistiche", "pl": "Przelicznik jednostek logistycznych", "nl": "Omrekentool voor logistieke eenheden"},
  "Estimated cartons": {"zh-TW": "預估箱數", "de": "Geschätzte Kartonanzahl", "fr": "Nombre estimé de cartons", "es": "Cantidad estimada de cajas", "pt": "Quantidade estimada de caixas", "ja": "推定箱数", "ko": "예상 상자 수", "ar": "العدد التقديري للصناديق", "ru": "Расчётное количество коробок", "it": "Numero stimato di cartoni", "pl": "Szacowana liczba kartonów", "nl": "Geschat aantal dozen"},
  "Cartons per layer (Ti)": {"zh-TW": "每層箱數（Ti）", "de": "Kartons je Lage (Ti)", "fr": "Cartons par couche (Ti)", "es": "Cajas por capa (Ti)", "pt": "Caixas por camada (Ti)", "ja": "1段当たりの箱数（Ti）", "ko": "층당 상자 수(Ti)", "ar": "عدد الصناديق في الطبقة (Ti)", "ru": "Коробок в слое (Ti)", "it": "Cartoni per strato (Ti)", "pl": "Kartony na warstwę (Ti)", "nl": "Dozen per laag (Ti)"},
  "Unladen front axle group (kg)": {"zh-TW": "空載前軸組重量 (kg)", "de": "Last der vorderen Achsgruppe im Leerzustand (kg)", "fr": "Charge à vide du groupe d’essieux avant (kg)", "es": "Carga en vacío del grupo de ejes delantero (kg)", "pt": "Carga do grupo de eixos dianteiro em vazio (kg)", "ja": "空車時の前軸群荷重 (kg)", "ko": "공차 시 전방 축군 하중 (kg)", "ar": "حمل مجموعة المحاور الأمامية دون حمولة (kg)", "ru": "Нагрузка на переднюю группу осей без груза (kg)", "it": "Carico a vuoto del gruppo di assi anteriore (kg)", "pl": "Obciążenie przedniej grupy osi bez ładunku (kg)", "nl": "Onbelaste last op de voorste asgroep (kg)"},
  "Front group static load": {"zh-TW": "前軸組靜態荷重", "de": "Statische Last der vorderen Achsgruppe", "fr": "Charge statique du groupe avant", "es": "Carga estática del grupo delantero", "pt": "Carga estática do grupo dianteiro", "ja": "前軸群の静荷重", "ko": "전방 축군 정하중", "ar": "الحمل الساكن لمجموعة المحاور الأمامية", "ru": "Статическая нагрузка на переднюю группу осей", "it": "Carico statico del gruppo anteriore", "pl": "Obciążenie statyczne przedniej grupy osi", "nl": "Statische belasting van de voorste asgroep"},
  "Loaded volume (m³)": {"zh-TW": "已裝載體積 (m³)", "de": "Geladenes Volumen (m³)", "fr": "Volume chargé (m³)", "es": "Volumen cargado (m³)", "pt": "Volume carregado (m³)", "ja": "積載済み容積 (m³)", "ko": "적재 부피 (m³)", "ar": "الحجم المحمّل (m³)", "ru": "Объём загруженного груза (m³)", "it": "Volume caricato (m³)", "pl": "Objętość załadunku (m³)", "nl": "Geladen volume (m³)"},
  "Interior volume": {"zh-TW": "內部容積", "de": "Innenvolumen", "fr": "Volume intérieur", "es": "Volumen interior", "pt": "Volume interno", "ja": "内部容積", "ko": "내부 용적", "ar": "الحجم الداخلي", "ru": "Внутренний объём", "it": "Volume interno", "pl": "Objętość wewnętrzna", "nl": "Binnenvolume"},
  "Ocean freight": {"zh-TW": "海運費", "de": "Seefrachtkosten", "fr": "Fret maritime", "es": "Flete marítimo", "pt": "Frete marítimo", "ja": "海上運賃", "ko": "해상 운임", "ar": "أجرة الشحن البحري", "ru": "Стоимость морского фрахта", "it": "Nolo marittimo", "pl": "Fracht morski", "nl": "Zeevrachtkosten"},
  "Total freight and charges": {"zh-TW": "運費及附加費總額", "de": "Fracht und Gebühren insgesamt", "fr": "Total du fret et des frais", "es": "Total de flete y cargos", "pt": "Total do frete e das taxas", "ja": "運賃・諸費用合計", "ko": "운임 및 제비용 합계", "ar": "إجمالي أجرة الشحن والرسوم", "ru": "Общая сумма фрахта и сборов", "it": "Totale nolo e oneri", "pl": "Łączny fracht i opłaty", "nl": "Totale vrachtkosten en toeslagen"},
  "Length (mm)": {"zh-TW": "長度 (mm)", "de": "Länge (mm)", "fr": "Longueur (mm)", "es": "Longitud (mm)", "pt": "Comprimento (mm)", "ja": "長さ (mm)", "ko": "길이 (mm)", "ar": "الطول (mm)", "ru": "Длина (mm)", "it": "Lunghezza (mm)", "pl": "Długość (mm)", "nl": "Lengte (mm)"},
  "Centimeters": {"zh-TW": "公分", "de": "Zentimeter", "fr": "Centimètres", "es": "Centímetros", "pt": "Centímetros", "ja": "センチメートル", "ko": "센티미터", "ar": "سنتيمترات", "ru": "Сантиметры", "it": "Centimetri", "pl": "Centymetry", "nl": "Centimeters (cm)"},
  "CBM Calculator": {"zh-TW": "CBM 材積計算器", "de": "CBM-Rechner", "fr": "Calculateur de volume (CBM)", "es": "Calculadora de volumen (CBM)", "pt": "Calculadora de cubagem (CBM)", "ja": "容積計算（CBM）", "ko": "CBM 부피 계산기", "ar": "حاسبة الحجم بالمتر المكعب", "ru": "Калькулятор объёма (CBM)", "it": "Calcolatore di volume (CBM)", "pl": "Kalkulator objętości (CBM)", "nl": "CBM-calculator"},
  "Convert mm/cm/in to sea CBM, air volumetric weight & chargeable weight": {"zh-TW": "以毫米、公分或英吋輸入，計算海運材積、空運材積重量及計費重量。", "de": "Aus Maßen in mm, cm oder Zoll das Seevolumen in m³ sowie Volumen- und Frachtgewicht für Luftfracht berechnen.", "fr": "Calculez le volume maritime en m³ ainsi que le poids volumétrique et le poids taxable aérien à partir de mesures en mm, cm ou pouces.", "es": "Introduzca medidas en mm, cm o pulgadas para calcular el volumen marítimo en m³ y los pesos volumétrico y facturable del envío aéreo.", "pt": "Informe as medidas em mm, cm ou polegadas para calcular a cubagem marítima e os pesos volumétrico e tarifável do frete aéreo.", "ja": "mm・cm・インチの寸法から、海上輸送の容積（m³）と航空輸送の容積重量・課金重量を算出します。", "ko": "mm, cm 또는 인치로 해상 운송 부피(m³)와 항공 운송의 부피 중량 및 운임 적용 중량을 계산합니다.", "ar": "أدخل الأبعاد بالملليمتر أو السنتيمتر أو البوصة لحساب حجم الشحنة البحرية بالمتر المكعب والوزن الحجمي والوزن المحتسب للشحن الجوي.", "ru": "Введите размеры в мм, см или дюймах для расчёта объёма морского груза в м³, а также объёмного и тарифицируемого веса авиагруза.", "it": "Inserisci le misure in mm, cm o pollici per calcolare il volume marittimo in m³ e il peso volumetrico e tassabile per la spedizione aerea.", "pl": "Wpisz wymiary w mm, cm lub calach, aby obliczyć objętość ładunku morskiego w m³ oraz wagę wolumetryczną i rozliczeniową w transporcie lotniczym.", "nl": "Bereken uit maten in mm, cm of inch het zeevrachtvolume in m³, het volumegewicht en het factureerbare gewicht voor luchtvracht."},
  "Carton length": {"zh-TW": "外箱長度", "de": "Kartonlänge", "fr": "Longueur du carton", "es": "Largo de la caja", "pt": "Comprimento da caixa", "ja": "外箱の長さ", "ko": "상자 길이", "ar": "طول الصندوق", "ru": "Длина коробки", "it": "Lunghezza del cartone", "pl": "Długość kartonu", "nl": "Dooslengte"},
  "Carton width": {"zh-TW": "外箱寬度", "de": "Kartonbreite", "fr": "Largeur du carton", "es": "Ancho de la caja", "pt": "Largura da caixa", "ja": "外箱の幅", "ko": "상자 너비", "ar": "عرض الصندوق", "ru": "Ширина коробки", "it": "Larghezza del cartone", "pl": "Szerokość kartonu", "nl": "Doosbreedte"},
  "Carton height": {"zh-TW": "外箱高度", "de": "Kartonhöhe", "fr": "Hauteur du carton", "es": "Alto de la caja", "pt": "Altura da caixa", "ja": "外箱の高さ", "ko": "상자 높이", "ar": "ارتفاع الصندوق", "ru": "Высота коробки", "it": "Altezza del cartone", "pl": "Wysokość kartonu", "nl": "Dooshoogte"},
  "Gross weight per carton (kg)": {"zh-TW": "每箱毛重 (kg)", "de": "Bruttogewicht je Karton (kg)", "fr": "Poids brut par carton (kg)", "es": "Peso bruto por caja (kg)", "pt": "Peso bruto por caixa (kg)", "ja": "1箱あたりの総重量 (kg)", "ko": "상자당 총중량 (kg)", "ar": "الوزن الإجمالي لكل صندوق (kg)", "ru": "Вес брутто одной коробки (кг)", "it": "Peso lordo per cartone (kg)", "pl": "Masa brutto kartonu (kg)", "nl": "Brutogewicht per doos (kg)"},
  "Cartons": {"zh-TW": "箱數", "de": "Kartons", "fr": "Cartons", "es": "Cajas", "pt": "Caixas", "ja": "箱数", "ko": "상자 수", "ar": "عدد الصناديق", "ru": "Количество коробок", "it": "Cartoni", "pl": "Liczba kartonów", "nl": "Dozen"},
  "Air divisor (cm³/kg)": {"zh-TW": "空運材積除數 (cm³/kg)", "de": "Volumendivisor für Luftfracht (cm³/kg)", "fr": "Diviseur volumétrique aérien (cm³/kg)", "es": "Divisor volumétrico aéreo (cm³/kg)", "pt": "Divisor volumétrico aéreo (cm³/kg)", "ja": "航空貨物の容積換算係数 (cm³/kg)", "ko": "항공 부피 중량 환산 계수 (cm³/kg)", "ar": "معامل حساب الوزن الحجمي الجوي (cm³/kg)", "ru": "Объёмный делитель для авиагрузов (см³/кг)", "it": "Divisore volumetrico aereo (cm³/kg)", "pl": "Dzielnik objętościowy frachtu lotniczego (cm³/kg)", "nl": "Volumedeler voor luchtvracht (cm³/kg)"},
  "Dimension unit": {"zh-TW": "尺寸單位", "de": "Maßeinheit", "fr": "Unité des dimensions", "es": "Unidad de longitud", "pt": "Unidade de comprimento", "ja": "寸法単位", "ko": "치수 단위", "ar": "وحدة الأبعاد", "ru": "Единица длины", "it": "Unità delle dimensioni", "pl": "Jednostka długości", "nl": "Lengte-eenheid"},
  "Transfer Parameters to 3D Workbench →": {"zh-TW": "帶入參數至 3D 裝櫃工作台 →", "de": "Daten in den 3D-Ladeplaner übernehmen →", "fr": "Transférer les paramètres vers le planificateur 3D →", "es": "Enviar los parámetros al planificador 3D →", "pt": "Transferir parâmetros para o planejador 3D →", "ja": "入力値を3D積載画面に反映 →", "ko": "입력값을 3D 적재 화면으로 보내기 →", "ar": "نقل المعلمات إلى مخطط التحميل ثلاثي الأبعاد →", "ru": "Перенести параметры в 3D-планировщик →", "it": "Trasferisci i parametri al pianificatore 3D →", "pl": "Przenieś parametry do planera 3D →", "nl": "Gegevens naar de 3D-laadplanner overbrengen →"},
  "Copy Summary": {"zh-TW": "複製摘要", "de": "Zusammenfassung kopieren", "fr": "Copier le récapitulatif", "es": "Copiar resumen", "pt": "Copiar resumo", "ja": "概要をコピー", "ko": "요약 복사", "ar": "نسخ الملخص", "ru": "Скопировать сводку", "it": "Copia riepilogo", "pl": "Kopiuj podsumowanie", "nl": "Samenvatting kopiëren"},
  "Copied": {"zh-TW": "已複製", "de": "Kopiert", "fr": "Copié", "es": "Copiado", "pt": "Copiado", "ja": "コピーしました", "ko": "복사됨", "ar": "تم النسخ", "ru": "Скопировано", "it": "Copiato", "pl": "Skopiowano", "nl": "Gekopieerd"},
  "Reset": {"zh-TW": "重設", "de": "Zurücksetzen", "fr": "Réinitialiser", "es": "Restablecer", "pt": "Redefinir", "ja": "リセット", "ko": "초기화", "ar": "إعادة ضبط", "ru": "Сбросить", "it": "Reimposta", "pl": "Resetuj", "nl": "Herstellen"},
  "Check each numeric value and allowed range (negative or invalid inputs are blocked).": {"zh-TW": "請檢查每個數值及其允許範圍；不接受負值或無效輸入。", "de": "Prüfen Sie alle Zahlen und zulässigen Bereiche. Negative oder ungültige Eingaben sind nicht erlaubt.", "fr": "Vérifiez les valeurs et les plages admises. Les valeurs négatives ou non valides sont refusées.", "es": "Revise cada valor y su intervalo permitido. No se admiten valores negativos ni entradas no válidas.", "pt": "Verifique os valores e os intervalos permitidos. Valores negativos ou inválidos não são aceitos.", "ja": "各数値と入力範囲を確認してください。負数や無効な値は使用できません。", "ko": "각 수치와 허용 범위를 확인하세요. 음수나 잘못된 값은 입력할 수 없습니다.", "ar": "تحقق من كل قيمة ومن نطاقها المسموح به. لا تُقبل القيم السالبة أو غير الصالحة.", "ru": "Проверьте числа и допустимые диапазоны. Отрицательные и недопустимые значения не принимаются.", "it": "Verifica i valori e gli intervalli consentiti. I valori negativi o non validi non sono accettati.", "pl": "Sprawdź wartości i dozwolone zakresy. Wartości ujemne lub nieprawidłowe nie są akceptowane.", "nl": "Controleer alle waarden en toegestane bereiken. Negatieve of ongeldige waarden zijn niet toegestaan."},
  "Calculation inputs": {"zh-TW": "計算參數", "de": "Eingabewerte", "fr": "Paramètres de calcul", "es": "Parámetros de cálculo", "pt": "Parâmetros de cálculo", "ja": "計算条件", "ko": "계산 입력값", "ar": "مدخلات الحساب", "ru": "Исходные данные", "it": "Parametri di calcolo", "pl": "Dane do obliczeń", "nl": "Invoerwaarden"},
  "Live results": {"zh-TW": "即時結果", "de": "Aktuelle Ergebnisse", "fr": "Résultats en direct", "es": "Resultados en tiempo real", "pt": "Resultados em tempo real", "ja": "計算結果", "ko": "실시간 결과", "ar": "النتائج الفورية", "ru": "Результаты расчёта", "it": "Risultati in tempo reale", "pl": "Wyniki na bieżąco", "nl": "Actuele resultaten"},
  "All tools": {"zh-TW": "全部工具", "de": "Alle Werkzeuge", "fr": "Tous les outils", "es": "Todas las herramientas", "pt": "Todas as ferramentas", "ja": "すべてのツール", "ko": "모든 도구", "ar": "جميع الأدوات", "ru": "Все инструменты", "it": "Tutti gli strumenti", "pl": "Wszystkie narzędzia", "nl": "Alle gereedschappen"},
  "The browser could not save the parameters for this import.": {"zh-TW": "瀏覽器無法儲存此次匯入的參數。", "de": "Der Browser konnte die Parameter für diesen Import nicht speichern.", "fr": "Le navigateur n’a pas pu enregistrer les paramètres de cet import.", "es": "El navegador no pudo guardar los parámetros de esta importación.", "pt": "O navegador não conseguiu salvar os parâmetros desta importação.", "ja": "この読み込みに必要な設定をブラウザに保存できませんでした。", "ko": "브라우저에 가져오기 매개변수를 저장할 수 없습니다.", "ar": "تعذّر على المتصفح حفظ معلمات هذا الاستيراد.", "ru": "Браузеру не удалось сохранить параметры для этого импорта.", "it": "Il browser non ha potuto salvare i parametri per questa importazione.", "pl": "Nie udało się zapisać parametrów tego importu w przeglądarce.", "nl": "De browser kon de instellingen voor deze import niet opslaan."},
  "Interface language": {
    "zh-TW": "介面語言",
    "de": "Oberflächensprache",
    "fr": "Langue de l’interface",
    "es": "Idioma de la interfaz",
    "pt": "Idioma da interface",
    "ja": "表示言語",
    "ko": "인터페이스 언어",
    "ar": "لغة الواجهة",
    "ru": "Язык интерфейса",
    "it": "Lingua dell’interfaccia",
    "pl": "Język interfejsu",
    "nl": "Interfacetaal"
  },
  "Total volume": {
    "zh-TW": "總容積",
    "de": "Gesamtvolumen",
    "fr": "Volume total",
    "es": "Volumen total",
    "pt": "Volume total",
    "ja": "総容積",
    "ko": "총부피",
    "ar": "الحجم الإجمالي",
    "ru": "Общий объём",
    "it": "Volume totale",
    "pl": "Objętość całkowita",
    "nl": "Totaal volume"
  },
  "Cubic feet": {
    "zh-TW": "立方英尺",
    "de": "Kubikfuß",
    "fr": "Pieds cubes",
    "es": "Pies cúbicos",
    "pt": "Pés cúbicos",
    "ja": "立方フィート",
    "ko": "세제곱피트",
    "ar": "قدم مكعبة",
    "ru": "Кубические футы",
    "it": "Piedi cubi",
    "pl": "Stopy sześcienne",
    "nl": "Kubieke voet"
  },
  "Actual gross weight": {
    "zh-TW": "實際毛重",
    "de": "Tatsächliches Bruttogewicht",
    "fr": "Poids brut réel",
    "es": "Peso bruto real",
    "pt": "Peso bruto real",
    "ja": "実際の総重量",
    "ko": "실제 총중량",
    "ar": "الوزن الإجمالي الفعلي",
    "ru": "Фактический вес брутто",
    "it": "Peso lordo effettivo",
    "pl": "Rzeczywista masa brutto",
    "nl": "Werkelijk brutogewicht"
  },
  "Volumetric weight": {
    "zh-TW": "材積重量",
    "de": "Volumengewicht",
    "fr": "Poids volumétrique",
    "es": "Peso volumétrico",
    "pt": "Peso volumétrico",
    "ja": "容積重量",
    "ko": "부피 중량",
    "ar": "الوزن الحجمي",
    "ru": "Объёмный вес",
    "it": "Peso volumetrico",
    "pl": "Waga wolumetryczna",
    "nl": "Volumegewicht"
  },
  "Chargeable weight before rounding": {
    "zh-TW": "計費重量（未進位）",
    "de": "Frachtpflichtiges Gewicht vor Rundung",
    "fr": "Poids taxable avant arrondi",
    "es": "Peso facturable antes del redondeo",
    "pt": "Peso tarifável antes do arredondamento",
    "ja": "課金重量（丸め前）",
    "ko": "운임 적용 중량(반올림 전)",
    "ar": "الوزن المحتسب قبل التقريب",
    "ru": "Тарифицируемый вес до округления",
    "it": "Peso tassabile prima dell’arrotondamento",
    "pl": "Waga rozliczeniowa przed zaokrągleniem",
    "nl": "Factureerbaar gewicht vóór afronding"
  },
  "Export CSV": {
    "zh-TW": "匯出 CSV",
    "de": "CSV exportieren",
    "fr": "Exporter en CSV",
    "es": "Exportar CSV",
    "pt": "Exportar CSV",
    "ja": "CSVをエクスポート",
    "ko": "CSV 내보내기",
    "ar": "تصدير CSV",
    "ru": "Экспорт CSV",
    "it": "Esporta CSV",
    "pl": "Eksportuj CSV",
    "nl": "CSV exporteren"
  },
  "Metric": {
    "zh-TW": "指標",
    "de": "Kennzahl",
    "fr": "Indicateur",
    "es": "Indicador",
    "pt": "Indicador",
    "ja": "項目",
    "ko": "항목",
    "ar": "المؤشر",
    "ru": "Показатель",
    "it": "Indicatore",
    "pl": "Wskaźnik",
    "nl": "Kengetal"
  },
  "Value": {
    "zh-TW": "數值",
    "de": "Wert",
    "fr": "Valeur",
    "es": "Valor",
    "pt": "Valor",
    "ja": "値",
    "ko": "값",
    "ar": "القيمة",
    "ru": "Значение",
    "it": "Valore",
    "pl": "Wartość",
    "nl": "Waarde"
  },
  "Unit": {
    "zh-TW": "單位",
    "de": "Einheit",
    "fr": "Unité",
    "es": "Unidad",
    "pt": "Unidade",
    "ja": "単位",
    "ko": "단위",
    "ar": "الوحدة",
    "ru": "Единица",
    "it": "Unità",
    "pl": "Jednostka",
    "nl": "Eenheid"
  }
};

export function translateLocaleFromEnglish(englishText: string, language: UiLanguage): string | undefined {
  if (language === "zh" || language === "en") return undefined;
  const workspaceLabel = translateWorkspaceLabel(englishText, language);
  if (workspaceLabel !== undefined) return workspaceLabel;
  if(englishText===REAR_PATH_COPY.en)return REAR_PATH_COPY[language];
  const gapFinding=gapFindingKindFromEnglish(englishText);
  if(gapFinding)return gapFindingText(language,gapFinding);
  if (englishText === MIXED_GAP_COPY.en) return mixedGapText(language);
  if (englishText === "Role: Enterprise Management") return freightLabel(language, "enterprise");
  const unitKey = englishText === "Finish editing numbers before changing the units." ? "Complete numeric inputs before switching units." : englishText;
  if (Object.hasOwn(UNIT_TRANSLATIONS, unitKey)) return UNIT_TRANSLATIONS[unitKey][language];
  if (Object.hasOwn(WORKFLOW_TRANSLATIONS, englishText)) return WORKFLOW_TRANSLATIONS[englishText][language];
  if (Object.hasOwn(QUICK_TOOL_REPORT_TRANSLATIONS, englishText)) return QUICK_TOOL_REPORT_TRANSLATIONS[englishText][language];
  const publicEntry = translatePublicRouteEntry(englishText, language);
  if (publicEntry !== undefined) return publicEntry;
  const deepWorkbench = translateDeepWorkbench(englishText, language);
  if (deepWorkbench !== undefined) return deepWorkbench;
  const menu = translateWorkbenchMenu(englishText, language);
  if (menu !== undefined) return menu;
  const marketing = translateLandingMarketing(englishText, language);
  if (marketing !== undefined) return marketing;
  const journey = translateLandingJourney(englishText, language);
  if (journey !== undefined) return journey;
  const manual = translateFieldManual(englishText, language);
  if (manual !== undefined) return manual;
  const journal=translateFieldJournal(englishText,language);
  if (journal !== undefined) return journal;
  const residual = translateWorkbenchResidual(englishText, language);
  if (residual !== undefined) return residual;
  const workbench = translateWorkbenchResultTab(englishText, language);
  if (workbench !== undefined) return workbench;
  const resultOverview = translateResultOverview(englishText, language);
  if (resultOverview !== undefined) return resultOverview;
  if (language === "es" || language === "de" || language === "fr" || language === "ja" || language === "ko" || language === "pt") {
    const entry = Object.hasOwn(TRANSLATIONS, englishText) ? TRANSLATIONS[englishText] : undefined;
    return entry?.[language] ?? supplementalLabel(englishText, language);
  }
  const ext = Object.hasOwn(EXTENDED_TRANSLATIONS, englishText) ? EXTENDED_TRANSLATIONS[englishText] : undefined;
  return ext?.[language] ?? supplementalLabel(englishText, language);
}

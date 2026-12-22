import type { UiLanguage } from "./translate-ui";

const keys = ["title", "language", "loading", "expired", "empty", "return", "draft", "progress", "autosave", "clear"] as const;
export type CrewPageLabel = typeof keys[number];

const copy = {
  zh: [
    "CargoFit 现场装柜指挥单", "语言", "正在读取云端装柜方案…", "该短链已过期或未找到，请让业务员重新生成分享链接。", "未检测到有效的装柜分享数据。请从装柜智算第 7 步点击“扫码分享给工厂”生成二维码后打开。", "返回装柜智算工作台", "装柜草案 · 作业前须复核", "装柜进度", "自动保存在本设备上", "清空本柜打卡缓存",
  ],
  "zh-TW": [
    "CargoFit 現場裝櫃作業單", "語言", "正在讀取雲端裝櫃方案…", "此短連結已過期或找不到。請聯絡負責人重新產生分享連結。", "找不到有效的裝櫃分享資料。請先在 CargoFit 第 7 步產生並掃描 QR 碼。", "返回 CargoFit 工作台", "裝櫃草案 · 作業前須複核", "裝櫃進度", "自動儲存在本機", "清除本櫃的本機草稿",
  ],
  en: [
    "CargoFit Crew Loading Sheet", "Language", "Loading shared loading plan…", "This short link has expired or was not found. Please request a fresh link.", "No valid shared loading plan detected. Generate a QR code from Step 7 in CargoFit first.", "Back to CargoFit Workspace", "Draft plan · review required before loading", "Progress", "Auto-saved locally", "Clear local draft",
  ],
  de: [
    "CargoFit Verladeblatt für das Lagerteam", "Sprache", "Der geteilte Verladeplan wird geladen…", "Dieser Kurzlink ist abgelaufen oder wurde nicht gefunden. Bitte fordern Sie einen neuen Link an.", "Kein gültiger geteilter Verladeplan gefunden. Erstellen Sie zunächst in Schritt 7 von CargoFit einen QR-Code.", "Zurück zum CargoFit-Arbeitsbereich", "Planentwurf · vor dem Verladen prüfen", "Verladefortschritt", "Automatisch auf diesem Gerät gespeichert", "Lokalen Entwurf löschen",
  ],
  fr: [
    "Fiche de chargement CargoFit", "Langue", "Chargement du plan de chargement partagé…", "Ce lien court a expiré ou est introuvable. Demandez un nouveau lien.", "Aucun plan partagé valide. Générez d’abord un code QR à l’étape 7 de CargoFit.", "Retour à l’espace de travail CargoFit", "Plan provisoire · vérification requise avant le chargement", "Progression du chargement", "Enregistré automatiquement sur cet appareil", "Effacer le brouillon local",
  ],
  es: [
    "Hoja de carga de CargoFit", "Idioma", "Cargando el plan de carga compartido…", "Este enlace corto ha caducado o no se encuentra. Solicite un enlace nuevo.", "No se encontró un plan compartido válido. Genere primero un código QR en el paso 7 de CargoFit.", "Volver al área de trabajo de CargoFit", "Plan provisional · revíselo antes de cargar", "Progreso de la carga", "Guardado automáticamente en este dispositivo", "Borrar el borrador local",
  ],
  pt: [
    "Folha de carregamento CargoFit", "Idioma", "A carregar o plano de carregamento partilhado…", "Esta ligação encurtada expirou ou não foi encontrada. Peça uma nova ligação.", "Não foi encontrado um plano partilhado válido. Gere primeiro um código QR no passo 7 do CargoFit.", "Voltar à área de trabalho do CargoFit", "Plano provisório · verificar antes do carregamento", "Progresso do carregamento", "Guardado automaticamente neste dispositivo", "Apagar o rascunho local",
  ],
  it: [
    "Scheda di carico CargoFit", "Lingua", "Caricamento del piano di carico condiviso…", "Questo link breve è scaduto o non è disponibile. Richiedi un nuovo link.", "Nessun piano condiviso valido. Genera prima un codice QR al passaggio 7 di CargoFit.", "Torna all’area di lavoro CargoFit", "Piano provvisorio · verificare prima del carico", "Avanzamento del carico", "Salvato automaticamente su questo dispositivo", "Elimina la bozza locale",
  ],
  ja: [
    "CargoFit 現場積載指示書", "言語", "共有された積載計画を読み込んでいます…", "この短縮リンクは期限切れか、見つかりません。新しいリンクを依頼してください。", "有効な共有積載計画が見つかりません。まず CargoFit のステップ7でQRコードを作成してください。", "CargoFit の作業画面に戻る", "積載計画の下書き · 作業開始前に要確認", "積載の進捗", "この端末に自動保存されます", "端末内の下書きを消去",
  ],
  ko: [
    "CargoFit 현장 적재 지시서", "언어", "공유 적재 계획을 불러오는 중…", "이 짧은 링크가 만료되었거나 찾을 수 없습니다. 새 링크를 요청하세요.", "유효한 공유 적재 계획이 없습니다. 먼저 CargoFit 7단계에서 QR 코드를 생성하세요.", "CargoFit 작업 화면으로 돌아가기", "적재 계획 초안 · 작업 전 검토 필요", "적재 진행률", "이 기기에 자동 저장됨", "로컬 초안 지우기",
  ],
  ar: [
    "ورقة تحميل الحاوية لفريق CargoFit", "اللغة", "جارٍ تحميل خطة التحميل المشتركة…", "انتهت صلاحية هذا الرابط المختصر أو تعذّر العثور عليه. اطلب رابطًا جديدًا.", "لم يُعثر على خطة تحميل مشتركة صالحة. أنشئ أولًا رمز QR في الخطوة السابعة من CargoFit.", "العودة إلى مساحة عمل CargoFit", "مسودة خطة · تجب المراجعة قبل التحميل", "تقدّم التحميل", "يُحفظ تلقائيًا على هذا الجهاز", "مسح المسودة المحلية",
  ],
  nl: [
    "CargoFit-laadblad voor het magazijnteam", "Taal", "Gedeeld laadplan wordt geladen…", "Deze korte link is verlopen of niet gevonden. Vraag om een nieuwe link.", "Geen geldig gedeeld laadplan gevonden. Maak eerst een QR-code in stap 7 van CargoFit.", "Terug naar de CargoFit-werkruimte", "Conceptplan · controleren vóór het laden", "Voortgang van het laden", "Automatisch opgeslagen op dit apparaat", "Lokaal concept wissen",
  ],
  pl: [
    "Karta załadunku CargoFit", "Język", "Wczytywanie udostępnionego planu załadunku…", "Ten skrócony link wygasł lub nie został znaleziony. Poproś o nowy link.", "Nie znaleziono poprawnego udostępnionego planu. Najpierw utwórz kod QR w kroku 7 CargoFit.", "Wróć do obszaru roboczego CargoFit", "Projekt planu · sprawdź przed rozpoczęciem załadunku", "Postęp załadunku", "Zapis automatyczny na tym urządzeniu", "Wyczyść lokalny szkic",
  ],
  ru: [
    "Лист погрузки CargoFit", "Язык", "Загружается общий план погрузки…", "Срок действия короткой ссылки истёк или она не найдена. Запросите новую ссылку.", "Действительный общий план не найден. Сначала создайте QR-код на шаге 7 в CargoFit.", "Вернуться в рабочую область CargoFit", "Черновик плана · проверьте перед погрузкой", "Ход погрузки", "Автосохранение на этом устройстве", "Очистить локальный черновик",
  ],
} as const satisfies Record<UiLanguage, readonly [string, string, string, string, string, string, string, string, string, string]>;

export function crewPageLabel(language: UiLanguage, key: CrewPageLabel): string {
  // The map is complete at compile time; no cross-language fallback.
  return copy[language][keys.indexOf(key)] as string;
}

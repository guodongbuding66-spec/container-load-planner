import type {UiLanguage} from "./ui-registry";

// These short labels are also valid filename segments on Windows.
export const workspaceKind:Record<UiLanguage,readonly [string,string,string]>={
  zh:["输入草稿（无箱位）","完整方案（含三维坐标）","只读预览"],
  "zh-TW":["輸入草稿（無箱位）","完整方案（含三維座標）","唯讀預覽"],
  en:["Inputs only (no positions)","Full plan (3D coordinates)","Read-only preview"],
  de:["Eingaben ohne Positionen","Vollständiger Plan mit 3D-Koordinaten","Schreibgeschützte Vorschau"],
  fr:["Saisie seule (sans positions)","Plan complet avec coordonnées 3D","Aperçu en lecture seule"],
  es:["Solo datos (sin posiciones)","Plan completo con coordenadas 3D","Vista previa de solo lectura"],
  pt:["Só dados (sem posições)","Plano completo com coordenadas 3D","Prévia somente para leitura"],
  ja:["入力のみ（配置なし）","完全なプラン（3D座標付き）","読み取り専用プレビュー"],
  ko:["입력 초안(위치 제외)","전체 계획(3D 좌표 포함)","읽기 전용 미리 보기"],
  ar:["مسودة المدخلات بلا مواضع","خطة كاملة بالإحداثيات ثلاثية الأبعاد","معاينة للقراءة فقط"],
  ru:["Ввод без позиций","Полный план с 3D-координатами","Просмотр без изменений"],
  it:["Solo dati (senza posizioni)","Piano completo con coordinate 3D","Anteprima in sola lettura"],
  pl:["Dane bez pozycji","Pełny plan ze współrzędnymi 3D","Podgląd tylko do odczytu"],
  nl:["Alleen invoer (geen posities)","Volledig plan met 3D-coördinaten","Alleen-lezenvoorbeeld"],
};

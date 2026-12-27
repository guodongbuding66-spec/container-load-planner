import type { UiLanguage } from "../lib/packing/ui-registry";

// Loaded with the model editor. Keep the internal JSON format identifier stable.
type EditorLabels = {
  template: string;
  invalid: string;
  writeError: string;
  position: string;
  weight: string;
};

export const modelEditorLabels: Record<UiLanguage, EditorLabels> = {
  zh: {
    template: "实体模型模板", invalid: "模型模板无效，请检查文件格式、版本和模型数据。",
    writeError: "未能保存模板库，请检查浏览器存储权限和剩余空间。", position: "位置", weight: "部件重量",
  },
  "zh-TW": {
    template: "實體模型範本", invalid: "模型範本無效，請檢查檔案格式、版本和模型資料。",
    writeError: "無法儲存範本庫，請檢查瀏覽器儲存權限和剩餘空間。", position: "位置", weight: "零件重量",
  },
  en: {
    template: "Solid model template", invalid: "Invalid model template. Check the file format, version and model data.",
    writeError: "Could not save the template library. Check browser storage permissions and available space.", position: "Position", weight: "Part weight",
  },
  de: {
    template: "Volumenmodellvorlage", invalid: "Ungültige Modellvorlage. Prüfen Sie Dateiformat, Version und Modelldaten.",
    writeError: "Die Vorlagenbibliothek konnte nicht gespeichert werden. Prüfen Sie die Speicherberechtigungen und den freien Speicherplatz im Browser.", position: "Position", weight: "Bauteilgewicht",
  },
  fr: {
    template: "Gabarit de modèle volumique", invalid: "Gabarit non valide. Vérifiez le format du fichier, la version et les données du modèle.",
    writeError: "Impossible d’enregistrer les gabarits. Vérifiez les autorisations de stockage et l’espace disponible dans le navigateur.", position: "Position", weight: "Poids de la pièce",
  },
  es: {
    template: "Plantilla de modelo sólido", invalid: "Plantilla de modelo no válida. Revise el formato del archivo, la versión y los datos del modelo.",
    writeError: "No se pudo guardar la biblioteca de plantillas. Revise los permisos de almacenamiento y el espacio disponible en el navegador.", position: "Posición", weight: "Peso de la pieza",
  },
  pt: {
    template: "Modelo de sólido", invalid: "Modelo inválido. Verifique o formato do arquivo, a versão e os dados do modelo.",
    writeError: "Não foi possível salvar a biblioteca de modelos. Verifique as permissões de armazenamento e o espaço disponível no navegador.", position: "Posição", weight: "Peso da peça",
  },
  ja: {
    template: "ソリッドモデルのテンプレート", invalid: "テンプレートが無効です。ファイル形式、バージョン、モデルデータを確認してください。",
    writeError: "テンプレート集を保存できませんでした。ブラウザーの保存権限と空き容量を確認してください。", position: "位置", weight: "部品重量",
  },
  ko: {
    template: "솔리드 모델 템플릿", invalid: "잘못된 모델 템플릿입니다. 파일 형식과 버전, 모델 데이터를 확인하세요.",
    writeError: "템플릿 라이브러리를 저장하지 못했습니다. 브라우저의 저장 권한과 여유 공간을 확인하세요.", position: "위치", weight: "부품 무게",
  },
  ar: {
    template: "قالب نموذج مجسّم", invalid: "قالب النموذج غير صالح. تحقّق من تنسيق الملف وإصداره وبيانات النموذج.",
    writeError: "تعذّر حفظ مكتبة القوالب. تحقّق من أذونات التخزين والمساحة المتاحة في المتصفح.", position: "الموضع", weight: "وزن الجزء",
  },
  ru: {
    template: "Шаблон твердотельной модели", invalid: "Некорректный шаблон модели. Проверьте формат файла, версию и данные модели.",
    writeError: "Не удалось сохранить библиотеку шаблонов. Проверьте разрешения на хранение данных и доступное место в браузере.", position: "Положение", weight: "Масса детали",
  },
  it: {
    template: "Modello di solido", invalid: "Modello non valido. Controllare il formato del file, la versione e i dati del modello.",
    writeError: "Impossibile salvare la libreria dei modelli. Controllare le autorizzazioni di archiviazione e lo spazio disponibile nel browser.", position: "Posizione", weight: "Peso del componente",
  },
  pl: {
    template: "Szablon modelu bryłowego", invalid: "Nieprawidłowy szablon modelu. Sprawdź format pliku, wersję i dane modelu.",
    writeError: "Nie udało się zapisać biblioteki szablonów. Sprawdź uprawnienia do zapisu i ilość wolnego miejsca w przeglądarce.", position: "Położenie", weight: "Masa części",
  },
  nl: {
    template: "Sjabloon voor een volumemodel", invalid: "Ongeldig modelsjabloon. Controleer de bestandsindeling, versie en modelgegevens.",
    writeError: "Kan de sjabloonbibliotheek niet opslaan. Controleer de opslagrechten en beschikbare ruimte in de browser.", position: "Positie", weight: "Gewicht van onderdeel",
  },
};

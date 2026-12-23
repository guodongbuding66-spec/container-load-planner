import type { UiLanguage } from "./ui-locales";

type HubLabels = [
  example: string, download: string, integration: string, team: string, custom: string, monthly: string, yearly: string,
];

const labels: Record<UiLanguage, HubLabels> = {
  zh: ["接口数据样例", "下载接口数据样例", "ERP 集成", "团队协作", "企业定制", "按月", "按年"],
  "zh-TW": ["介面資料範例", "下載介面資料範例", "ERP 整合", "團隊協作", "企業客製化", "按月", "按年"],
  en: ["Integration example", "Download integration example", "ERP integration", "Team collaboration", "Enterprise customization", "Monthly", "Yearly"],
  de: ["Integrationsbeispiel", "Integrationsbeispiel herunterladen", "ERP-Integration", "Zusammenarbeit im Team", "Individuelle Unternehmenslösung", "Monatlich", "Jährlich"],
  fr: ["Exemple d’intégration", "Télécharger l’exemple d’intégration", "Intégration ERP", "Collaboration en équipe", "Personnalisation pour les entreprises", "Mensuel", "Annuel"],
  es: ["Ejemplo de integración", "Descargar ejemplo de integración", "Integración con ERP", "Colaboración en equipo", "Personalización empresarial", "Mensual", "Anual"],
  pt: ["Exemplo de integração", "Baixar exemplo de integração", "Integração com ERP", "Colaboração em equipe", "Personalização empresarial", "Mensal", "Anual"],
  ja: ["連携データの例", "連携データの例をダウンロード", "ERP 連携", "チームでの共同作業", "企業向けカスタマイズ", "月額", "年額"],
  ko: ["연동 데이터 예시", "연동 데이터 예시 다운로드", "ERP 연동", "팀 협업", "기업 맞춤 설정", "월간", "연간"],
  ar: ["مثال لبيانات التكامل", "تنزيل مثال لبيانات التكامل", "التكامل مع نظام ERP", "تعاون الفريق", "تخصيص للمؤسسات", "شهري", "سنوي"],
  ru: ["Пример интеграции", "Скачать пример интеграции", "Интеграция с ERP", "Командная работа", "Настройка для предприятий", "Ежемесячно", "Ежегодно"],
  it: ["Esempio di integrazione", "Scarica esempio di integrazione", "Integrazione ERP", "Collaborazione in gruppo", "Personalizzazione aziendale", "Mensile", "Annuale"],
  pl: ["Przykład integracji", "Pobierz przykład integracji", "Integracja z ERP", "Współpraca zespołowa", "Dostosowanie dla firm", "Miesięcznie", "Rocznie"],
  nl: ["Integratievoorbeeld", "Integratievoorbeeld downloaden", "ERP-integratie", "Samenwerking in teams", "Maatwerk voor bedrijven", "Per maand", "Per jaar"],
};

const integrationDetails: Record<UiLanguage, [inputs: string, outputs: string]> = {
  "zh": ["SKU、包装版本、套内比例、订单数量", "已装及未装清单、坐标、容积、重量与校验结果"],
  "zh-TW": ["SKU、包裝版本、套內比例與訂單數量", "已裝與未裝清單、座標、容積、重量及驗證結果"],
  "en": ["SKU, packaging versions, kit ratios and order quantities", "Loaded and unloaded cargo, coordinates, volumes, weights and validation"],
  "de": ["SKU, Verpackungsversionen, Mengenverhältnisse im Set und Bestellmengen", "Verladene und übrige Ware, Koordinaten, Volumen, Gewichte und Prüfergebnisse"],
  "fr": ["SKU, versions des emballages, proportions des composants et quantités commandées", "Colis chargés et non chargés, coordonnées, volumes, poids et résultats des contrôles"],
  "es": ["SKU, versiones de embalaje, proporciones del conjunto y cantidades pedidas", "Carga incluida y pendiente, coordenadas, volúmenes, pesos y resultados de validación"],
  "pt": ["SKU, versões de embalagem, proporções do conjunto e quantidades pedidas", "Carga embarcada e pendente, coordenadas, volumes, pesos e resultados da validação"],
  "ja": ["SKU、梱包の版、セット内の数量比、注文数量", "積載済みと未積載の明細、座標、容積、重量、検証結果"],
  "ko": ["SKU, 포장 버전, 세트 구성 비율 및 주문 수량", "적재 및 미적재 화물 목록, 좌표, 부피, 무게 및 검증 결과"],
  "ar": ["رموز الأصناف وإصدارات التغليف ونسب مكونات المجموعة وكميات الطلب", "البضائع المحمّلة والمتبقية والإحداثيات والأحجام والأوزان ونتائج التحقق"],
  "ru": ["Артикулы, версии упаковки, пропорции компонентов комплекта и объёмы заказа", "Загруженные и оставшиеся грузы, координаты, объёмы, масса и результаты проверки"],
  "it": ["SKU, versioni degli imballaggi, proporzioni dei componenti e quantità ordinate", "Colli caricati e non caricati, coordinate, volumi, pesi e risultati della verifica"],
  "pl": ["SKU, wersje opakowań, proporcje elementów zestawu i zamówione ilości", "Ładunek załadowany i pozostały, współrzędne, objętości, masy i wyniki kontroli"],
  "nl": ["SKU, verpakkingsversies, onderlinge aantallen per set en bestelde aantallen", "Geladen en resterende goederen, coördinaten, volumes, gewichten en controleresultaten"],
};

export function learningHubLinks(language: UiLanguage, yearly: boolean) {
  const [example, download, integration, team, custom, monthly, annual] = labels[language];
  const [inputs, outputs] = integrationDetails[language];
  const period = yearly ? annual : monthly;
  const contact = (...parts: string[]) =>
    "mailto:1906761042@qq.com?subject=" + encodeURIComponent(["CargoFit", ...parts].join(" · "));
  return {
    inputs, outputs, download,
    filename: "CargoFit_" + example + ".json",
    integration: contact(integration),
    team: contact(team, period),
    custom: contact(custom, period),
  };
}

import type {UiLanguage} from "./ui-registry";
export const cartonAxisCopy:Record<UiLanguage,readonly [string,string]>={
  "zh":["按箱规设置长宽高偏差", "单独设置的箱规优先，其余纸箱使用整单比例。"],
  "zh-TW":["按箱規設定長寬高偏差", "個別設定優先，其餘紙箱套用整單比例。"],
  "en":["Adjust each carton’s length, width and height", "Individual settings override the default for that carton. Other cartons use the order rate."],
  "de":["Länge, Breite und Höhe je Karton anpassen", "Einzelwerte haben Vorrang. Für die übrigen Kartons gilt der Auftragssatz."],
  "fr":["Ajuster longueur, largeur et hauteur par carton", "Le réglage individuel prime. Les autres cartons utilisent le taux de la commande."],
  "es":["Ajustar largo, ancho y alto de cada caja", "Los ajustes individuales tienen prioridad. Las demás cajas usan el porcentaje del pedido."],
  "pt":["Ajustar comprimento, largura e altura por caixa", "Os ajustes individuais têm prioridade. As outras caixas usam a taxa do pedido."],
  "ja":["箱ごとに長さ・幅・高さの補正を設定", "個別設定を優先し、ほかの箱には注文全体の率を適用します。"],
  "ko":["상자별 길이·너비·높이 편차 설정", "개별 설정을 우선하고 나머지 상자에는 주문 공통 비율을 적용합니다."],
  "ar":["ضبط فروق الطول والعرض والارتفاع لكل صندوق", "تُعتمد القيم الفردية أولًا وتُطبّق نسبة الطلب على بقية الصناديق."],
  "ru":["Поправки длины, ширины и высоты по коробкам", "Индивидуальные значения имеют приоритет. Для остальных коробок действует процент заказа."],
  "it":["Regola lunghezza, larghezza e altezza per scatola", "Le impostazioni individuali hanno priorità. Alle altre scatole si applica la percentuale dell’ordine."],
  "pl":["Korekta długości, szerokości i wysokości kartonu", "Ustawienia indywidualne mają pierwszeństwo. Dla innych kartonów obowiązuje procent z zamówienia."],
  "nl":["Lengte, breedte en hoogte per doos aanpassen", "Individuele instellingen gaan voor. Andere dozen gebruiken het percentage van de bestelling."],
};

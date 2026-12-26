import type { MoveDiagnostic } from "./plan-edit";
import { translateDiagnostic } from "./translate-ui";
import type { UiLanguage } from "./ui-registry";

// Keep numeric and customer identifiers out of localization keys.
const kinds = ["none", "empty-selection", "locked", "out-of-bounds", "collision", "unsupported", "overweight", "forbidden-zone", "orientation", "invalid"] as const;
type Labels = readonly [string,string,string,string,string,string,string,string,string,string];
const labels: Record<UiLanguage, Labels> = {
  zh: ["位置有效","请先选择货箱或整托","请先解锁所选货物","超出柜内有效边界","与其他货物碰撞","承托不足或悬空","超过载重或承压限制","与障碍物或禁占区冲突","不允许此摆放方向","位置无效"],
  "zh-TW": ["位置有效","請先選擇貨箱或整棧板","請先解除所選貨物的鎖定","超出櫃內有效邊界","與其他貨物碰撞","支撐不足或懸空","超過載重或承壓限制","與障礙物或禁放區衝突","不允許此擺放方向","位置無效"],
  en: ["Valid position","Select a carton or pallet first","Unlock the selected cargo first","Outside usable container bounds","Collision with other cargo","Insufficient support or floating cargo","Payload or bearing limit exceeded","Obstacle or exclusion zone conflict","Orientation not allowed","Invalid position"],
  de: ["Gültige Position","Zuerst Karton oder Palette wählen","Ausgewählte Ladung zuerst entsperren","Außerhalb des nutzbaren Laderaums","Kollision mit anderer Ladung","Unzureichende oder fehlende Auflage","Nutzlast oder Tragfähigkeit überschritten","Hindernis oder Sperrzone im Weg","Ausrichtung unzulässig","Ungültige Position"],
  fr: ["Position valide","Sélectionnez un carton ou une palette","Déverrouillez d’abord la marchandise sélectionnée","Hors du volume utile","Collision avec une autre charge","Appui insuffisant ou charge suspendue","Charge utile ou résistance dépassée","Obstacle ou zone interdite","Orientation interdite","Position non valide"],
  es: ["Posición válida","Seleccione una caja o un palé","Desbloquee primero la carga seleccionada","Fuera del espacio útil del contenedor","Colisión con otra carga","Apoyo insuficiente o carga en el aire","Se excede la carga útil o la resistencia","Obstáculo o zona restringida","Orientación no permitida","Posición no válida"],
  pt: ["Posição válida","Selecione uma caixa ou um palete","Desbloqueie a carga selecionada","Fora do espaço útil do contêiner","Colisão com outra carga","Apoio insuficiente ou carga suspensa","Carga útil ou resistência excedida","Obstáculo ou área restrita","Orientação não permitida","Posição inválida"],
  it: ["Posizione valida","Seleziona una scatola o un pallet","Sblocca prima il carico selezionato","Fuori dallo spazio utile del container","Collisione con altro carico","Appoggio insufficiente o carico sospeso","Portata o resistenza superata","Ostacolo o zona vietata","Orientamento non consentito","Posizione non valida"],
  ru: ["Допустимое положение","Выберите коробку или поддон","Сначала разблокируйте выбранный груз","За пределами полезного объёма контейнера","Столкновение с другим грузом","Недостаточно опоры или груз не имеет опоры","Превышена грузоподъёмность или допустимая нагрузка","Препятствие или запретная зона","Ориентация недопустима","Недопустимое положение"],
  ja: ["有効な位置","箱またはパレットを選択してください","選択した貨物のロックを解除してください","コンテナの有効範囲外","他の貨物と干渉","支持不足または宙に浮いています","積載量または耐荷重を超過","障害物または配置禁止区域と干渉","許可されていない向き","無効な位置"],
  ko: ["유효한 위치","상자 또는 팔레트를 선택하세요","선택한 화물의 잠금을 먼저 해제하세요","컨테이너 적재 공간 초과","다른 화물과 충돌","지지력 부족 또는 공중에 뜬 화물","적재량 또는 허용 하중 초과","장애물 또는 적재 금지 구역과 충돌","허용되지 않는 방향","잘못된 위치"],
  ar: ["موضع صالح","اختر صندوقًا أو منصة نقالة أولًا","ألغِ قفل الحمولة المحددة أولًا","خارج المساحة المتاحة للحاوية","تصادم مع حمولة أخرى","دعم غير كافٍ أو حمولة معلقة","تجاوز الحمولة أو قدرة التحمل","تداخل مع عائق أو منطقة محظورة","اتجاه غير مسموح به","موضع غير صالح"],
  pl: ["Prawidłowa pozycja","Wybierz karton lub paletę","Najpierw odblokuj wybrany ładunek","Poza przestrzenią użytkową kontenera","Kolizja z innym ładunkiem","Niewystarczające podparcie lub brak podparcia","Przekroczona ładowność lub nośność","Przeszkoda lub strefa wyłączona","Niedozwolona orientacja","Nieprawidłowa pozycja"],
  nl: ["Geldige positie","Selecteer eerst een doos of pallet","Ontgrendel eerst de geselecteerde lading","Buiten de bruikbare laadruimte","Botsing met andere lading","Onvoldoende ondersteuning of zwevende lading","Laadvermogen of draagkracht overschreden","Obstakel of verboden zone","Oriëntatie niet toegestaan","Ongeldige positie"],
};

export function moveDiagnosticCopy(d: MoveDiagnostic, language: UiLanguage): string {
  const label = labels[language][kinds.indexOf(d.type)];
  if (d.type === "out-of-bounds") return [label, d.axis, d.overflowMm == null ? "" : d.overflowMm + " mm"].filter(Boolean).join(" · ");
  if (d.type === "collision" || d.type === "locked") return [label, d.conflictIds.length, ...d.conflictIds.slice(0, 3)].join(" · ");
  // The pallet viewer has already localized its own preview error.
  if (d.localized) return d.localized;
  if (!d.detail) return label;
  const text = translateDiagnostic(d.detail, language);
  if (language === "zh" || (text !== d.detail && (language === "en" || text !== translateDiagnostic(d.detail, "en")))) return text;
  const support = /^(.+) 的箱体 (\d+) 底面支撑不足 ([\d.]+)%/.exec(d.detail);
  return support ? [labels[language][5], support[1] + " #" + support[2], "< " + support[3] + "%"].join(" · ") : label;
}

const selectionLabels: Record<UiLanguage, [string, string]> = {
  zh: ["已选箱数","已选托数"], "zh-TW": ["已選箱數","已選棧板數"],
  en: ["Cartons selected","Pallets selected"], de: ["Ausgewählte Kartons","Ausgewählte Paletten"],
  fr: ["Cartons sélectionnés","Palettes sélectionnées"], es: ["Cajas seleccionadas","Palés seleccionados"],
  pt: ["Caixas selecionadas","Paletes selecionados"], it: ["Colli selezionati","Pallet selezionati"],
  ru: ["Выбрано коробок","Выбрано поддонов"], ja: ["選択した箱の数","選択したパレットの数"],
  ko: ["선택한 상자 수","선택한 팔레트 수"], ar: ["عدد الصناديق المحددة","عدد المنصات النقالة المحددة"],
  pl: ["Liczba wybranych kartonów","Liczba wybranych palet"], nl: ["Geselecteerde dozen","Geselecteerde pallets"],
};

export function selectedCount(language: UiLanguage, amount: number, kind: "carton" | "pallet") {
  return selectionLabels[language][kind === "carton" ? 0 : 1] + " · " + amount;
}

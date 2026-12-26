import type { UiLanguage } from "./ui-registry";

type RotationLabels = {
  xyz: string; axis: string; angle: string; reset: string; order: string;
  upright: string; level: string; review: string; full: string; tilted: string;
};

const labels: Record<UiLanguage, RotationLabels> = {
  zh: {
    xyz: "三轴旋转", axis: "旋转轴", angle: "目标角度 (°)", reset: "三轴归零",
    order: "绕物体中心，依次绕 X、Y、Z 轴旋转。",
    upright: "仅允许水平旋转。请先在货物设置中允许翻转。",
    level: "托盘底座需保持水平。请进入托内编辑旋转货物。",
    review: "斜放需复核支承、重心与固定方式。",
    full: "允许翻转", tilted: "倾斜摆放",
  },
  "zh-TW": {
    xyz: "三軸旋轉", axis: "旋轉軸", angle: "目標角度 (°)", reset: "三軸歸零",
    order: "以物件中心為基準，依序繞 X、Y、Z 軸旋轉。",
    upright: "僅允許水平旋轉。請先在貨物設定中允許翻轉。",
    level: "棧板底座須保持水平。請在棧板內自由擺放時旋轉貨物。",
    review: "傾斜擺放時，請複核支撐、重心與固定方式。",
    full: "允許翻轉", tilted: "傾斜擺放",
  },
  en: {
    xyz: "Three-axis rotation", axis: "Rotation axis", angle: "Target angle (°)", reset: "Reset all axes",
    order: "Rotate about the center of the object around X, then Y, then Z.",
    upright: "Only horizontal rotation is allowed. Enable tilting in the cargo settings first.",
    level: "The pallet base must stay level. Rotate the cargo in the pallet editor.",
    review: "For tilted loads, check support, center of gravity and securing method.",
    full: "Allow tilting", tilted: "Tilted placement",
  },
  de: {
    xyz: "Drehung um drei Achsen", axis: "Drehachse", angle: "Zielwinkel (°)", reset: "Alle Achsen nullen",
    order: "Drehung um den Objektmittelpunkt in der Reihenfolge X, Y, Z.",
    upright: "Nur horizontale Drehung möglich. Kippen zuerst in den Ladungseinstellungen erlauben.",
    level: "Die Palette muss waagerecht bleiben. Drehen Sie die Ladung im Paletteneditor.",
    review: "Bei geneigter Ladung Auflage, Schwerpunkt und Ladungssicherung prüfen.",
    full: "Kippen erlauben", tilted: "Geneigte Lage",
  },
  fr: {
    xyz: "Rotation sur trois axes", axis: "Axe de rotation", angle: "Angle cible (°)", reset: "Mettre les axes à zéro",
    order: "La rotation autour du centre de l’objet suit l’ordre des axes X, Y, puis Z.",
    upright: "Seule la rotation horizontale est permise. Autorisez d’abord le basculement dans les paramètres de la marchandise.",
    level: "La palette doit rester horizontale. Faites pivoter la marchandise dans l’éditeur de palette.",
    review: "En cas d’inclinaison, vérifiez les appuis, le centre de gravité et l’arrimage.",
    full: "Autoriser le basculement", tilted: "Position inclinée",
  },
  es: {
    xyz: "Giro en tres ejes", axis: "Eje de giro", angle: "Ángulo objetivo (°)", reset: "Poner los ejes a cero",
    order: "El objeto gira sobre su centro en el orden de los ejes X, Y y Z.",
    upright: "Solo se permite el giro horizontal. Active primero la inclinación en los ajustes de la carga.",
    level: "La base del palé debe quedar horizontal. Gire la carga en el editor de palés.",
    review: "Si inclina la carga, compruebe el apoyo, el centro de gravedad y la sujeción.",
    full: "Permitir inclinación", tilted: "Posición inclinada",
  },
  pt: {
    xyz: "Rotação em três eixos", axis: "Eixo de rotação", angle: "Ângulo pretendido (°)", reset: "Repor os eixos a zero",
    order: "O objeto roda sobre o seu centro pela ordem dos eixos X, Y e Z.",
    upright: "Só é permitida a rotação horizontal. Ative primeiro a inclinação nas definições da carga.",
    level: "A base da palete deve manter-se horizontal. Rode a carga no editor de paletes.",
    review: "Se inclinar a carga, verifique o apoio, o centro de gravidade e a amarração.",
    full: "Permitir inclinação", tilted: "Posição inclinada",
  },
  ja: {
    xyz: "3軸回転", axis: "回転軸", angle: "目標角度 (°)", reset: "全軸をゼロに戻す",
    order: "物体の中心を基準に、X 軸、Y 軸、Z 軸の順に回転します。",
    upright: "水平方向にのみ回転できます。先に貨物設定で傾斜を許可してください。",
    level: "パレットの底面は水平に保つ必要があります。パレット編集画面で貨物を回転させてください。",
    review: "傾けて配置する場合は、支持状態、重心、固定方法を確認してください。",
    full: "傾斜を許可", tilted: "傾斜配置",
  },
  ko: {
    xyz: "3축 회전", axis: "회전축", angle: "목표 각도 (°)", reset: "모든 축 초기화",
    order: "물체의 중심을 기준으로 X축, Y축, Z축 순서로 회전합니다.",
    upright: "수평 회전만 가능합니다. 먼저 화물 설정에서 기울이기를 허용하세요.",
    level: "팔레트 바닥은 수평을 유지해야 합니다. 팔레트 편집기에서 화물을 회전하세요.",
    review: "화물을 기울여 배치할 때는 지지 상태, 무게 중심 및 고정 방법을 확인하세요.",
    full: "기울이기 허용", tilted: "경사 배치",
  },
  ar: {
    xyz: "دوران حول ثلاثة محاور", axis: "محور الدوران", angle: "الزاوية المطلوبة (°)", reset: "تصفير المحاور الثلاثة",
    order: "يدور الجسم حول مركزه على المحور X ثم Y ثم Z.",
    upright: "يسمح بالدوران الأفقي فقط. فعّل خيار السماح بالإمالة في إعدادات البضاعة أولًا.",
    level: "يجب أن تبقى قاعدة المنصة أفقية. أدر البضاعة في محرر المنصة.",
    review: "عند إمالة الحمولة، تحقّق من الارتكاز ومركز الثقل وطريقة التثبيت.",
    full: "السماح بالإمالة", tilted: "وضع مائل",
  },
  ru: {
    xyz: "Поворот по трём осям", axis: "Ось поворота", angle: "Заданный угол (°)", reset: "Обнулить все оси",
    order: "Поворот относительно центра объекта выполняется последовательно вокруг осей X, Y и Z.",
    upright: "Разрешён только поворот в горизонтальной плоскости. Сначала разрешите наклон в настройках груза.",
    level: "Основание поддона должно оставаться горизонтальным. Поверните груз в редакторе поддона.",
    review: "При наклоне груза проверьте опору, центр тяжести и способ крепления.",
    full: "Разрешить наклон", tilted: "Размещение под углом",
  },
  it: {
    xyz: "Rotazione su tre assi", axis: "Asse di rotazione", angle: "Angolo desiderato (°)", reset: "Azzera tutti gli assi",
    order: "L’oggetto ruota attorno al proprio centro sugli assi X, Y e Z, in quest’ordine.",
    upright: "È consentita solo la rotazione orizzontale. Prima abilita l’inclinazione nelle impostazioni del carico.",
    level: "La base del pallet deve rimanere orizzontale. Ruota il carico nell’editor del pallet.",
    review: "Se inclini il carico, verifica l’appoggio, il baricentro e il metodo di fissaggio.",
    full: "Consenti inclinazione", tilted: "Posizione inclinata",
  },
  pl: {
    xyz: "Obrót wokół trzech osi", axis: "Oś obrotu", angle: "Kąt docelowy (°)", reset: "Wyzeruj wszystkie osie",
    order: "Obiekt obraca się względem swojego środka kolejno wokół osi X, Y i Z.",
    upright: "Dozwolony jest tylko obrót w poziomie. Najpierw zezwól na przechylanie w ustawieniach ładunku.",
    level: "Podstawa palety musi pozostać pozioma. Obróć ładunek w edytorze palety.",
    review: "Przy pochyleniu ładunku sprawdź podparcie, środek ciężkości i sposób mocowania.",
    full: "Zezwól na przechylanie", tilted: "Ułożenie pod kątem",
  },
  nl: {
    xyz: "Draaien om drie assen", axis: "Draaias", angle: "Doelhoek (°)", reset: "Alle assen op nul",
    order: "Het object draait om zijn middelpunt, eerst om de X-as, dan om de Y-as en daarna om de Z-as.",
    upright: "Alleen horizontaal draaien is toegestaan. Sta kantelen eerst toe in de ladinginstellingen.",
    level: "De palletbasis moet horizontaal blijven. Draai de lading in de palleteditor.",
    review: "Controleer bij een gekantelde lading de ondersteuning, het zwaartepunt en de bevestiging.",
    full: "Kantelen toestaan", tilted: "Gekantelde positie",
  },
};

export function rotationCopy(lang: string): RotationLabels {
  return Object.hasOwn(labels, lang) ? labels[lang as UiLanguage] : labels.en;
}

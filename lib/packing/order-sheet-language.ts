import type { UiLanguage } from "./ui-locales";

// The stable keys are shared by legacy files, localized templates and order exports.
// Keep units beside measurements. Never infer the unit from the importing workspace.
export const ORDER_COLUMNS = [
  "orderLineId", "sku", "name", "length", "width", "height", "lengthUnit", "weight", "weightUnit", "quantity",
  "priority", "setCode", "unitsPerSet", "rotationPolicy", "stackable", "maxStackLayers", "mustLoad", "bottomOnly", "color",
  "maxTopLoadKg", "topLoadLengthKg", "topLoadWidthKg", "topLoadHeightKg", "allowedAboveSkus", "cargoType", "allowedOrientations",
  "minimumSupportRatio", "palletBaseHeight", "cargoShape", "shapeAxis", "shapeTopRatio", "shapeWallRatio", "shapeWallHeightRatio",
  "shapeStepLengthRatio", "shapeStepHeightRatio", "solidModel", "protectionGap", "longSupport", "dimensionAllowance",
  "orderReference", "orderLineReference", "batch", "customer", "destination", "unloadStop",
] as const;
export type OrderColumn = typeof ORDER_COLUMNS[number];
export type SheetExample = "kit" | "batch" | "blank";

const headers: Record<UiLanguage,string> = {
  zh: "订单行编号|货号|品名|外箱长|外箱宽|外箱高|长度单位|单箱毛重|重量单位|箱数|优先级|套装编码|每套箱数|旋转规则|可堆叠|最多层数|必装|仅底层|颜色|上压限重 (kg)|长向上压 (kg)|宽向上压 (kg)|高向上压 (kg)|上方允许货号|货物类型|允许朝向|最低承托比例|托底高度|货物外形|形状轴向|顶部比例|壁厚比例|壁高比例|阶梯长度比例|阶梯高度比例|实体模型|保护间隙|长货支承|尺寸公差|订单号|业务行号|批次|客户|目的地|卸货站次",
  "zh-TW": "訂單列編號|貨號|品名|外箱長|外箱寬|外箱高|長度單位|單箱毛重|重量單位|箱數|優先順序|套裝編碼|每套箱數|旋轉規則|可堆疊|最多層數|必裝|僅底層|顏色|上壓限重 (kg)|長向上壓 (kg)|寬向上壓 (kg)|高向上壓 (kg)|上方允許貨號|貨物類型|允許朝向|最低承托比例|棧板底高|貨物外形|形狀軸向|頂部比例|壁厚比例|壁高比例|階梯長度比例|階梯高度比例|實體模型|保護間隙|長貨支承|尺寸公差|訂單號|業務列號|批次|客戶|目的地|卸貨順序",
  en: "Order line ID|SKU|Product name|Carton length|Carton width|Carton height|Length unit|Gross weight per carton|Weight unit|Carton quantity|Priority|Kit code|Cartons per kit|Rotation|Stackable|Maximum layers|Required|Floor only|Color|Top load (kg)|Length axis load (kg)|Width axis load (kg)|Height axis load (kg)|Allowed SKUs above|Cargo type|Allowed orientations|Minimum support ratio|Pallet base height|Cargo shape|Shape axis|Top ratio|Wall thickness ratio|Wall height ratio|Step length ratio|Step height ratio|Solid model|Protection gap|Long cargo support|Dimension allowance|Order number|Line reference|Batch|Customer|Destination|Unload stop",
  de: "Auftragspositions-ID|Artikelnummer|Artikelname|Kartonlänge|Kartonbreite|Kartonhöhe|Längeneinheit|Bruttogewicht je Karton|Gewichtseinheit|Kartonanzahl|Priorität|Satzcode|Kartons je Satz|Drehung|Stapelbar|Maximale Lagen|Pflichtladung|Nur Boden|Farbe|Auflast (kg)|Auflast Längsachse (kg)|Auflast Querachse (kg)|Auflast Hochachse (kg)|Zulässige Artikel darüber|Frachtart|Zulässige Ausrichtungen|Mindestauflageanteil|Palettenbodenhöhe|Frachtform|Formachse|Anteil Oberseite|Wanddickenanteil|Wandhöhenanteil|Stufenlängenanteil|Stufenhöhenanteil|Volumenmodell|Schutzabstand|Langgutauflage|Maßtoleranz|Auftragsnummer|Positionsnummer|Charge|Kunde|Zielort|Entladestopp",
  fr: "Identifiant de ligne|Référence article|Désignation|Longueur du colis|Largeur du colis|Hauteur du colis|Unité de longueur|Poids brut par colis|Unité de poids|Nombre de colis|Priorité|Code de lot composé|Colis par ensemble|Rotation autorisée|Empilable|Couches maximales|Obligatoire|Au sol uniquement|Couleur|Charge supérieure (kg)|Charge axe longueur (kg)|Charge axe largeur (kg)|Charge axe hauteur (kg)|Articles autorisés au-dessus|Type de marchandise|Orientations autorisées|Taux minimal d’appui|Hauteur de la palette|Forme de la marchandise|Axe de forme|Rapport du sommet|Rapport d’épaisseur|Rapport de hauteur de paroi|Rapport de longueur de marche|Rapport de hauteur de marche|Modèle solide|Écart de protection|Appui de charge longue|Tolérance de dimensions|Commande|Numéro de ligne|Lot|Client|Destination|Arrêt de déchargement",
  es: "ID de línea|Referencia|Producto|Largo de la caja|Ancho de la caja|Alto de la caja|Unidad de longitud|Peso bruto por caja|Unidad de peso|Cantidad de cajas|Prioridad|Código de conjunto|Cajas por conjunto|Giro|Apilable|Capas máximas|Obligatorio|Solo en el suelo|Color|Carga superior (kg)|Carga eje largo (kg)|Carga eje ancho (kg)|Carga eje alto (kg)|Artículos permitidos encima|Tipo de carga|Orientaciones permitidas|Apoyo mínimo|Altura de la base del palé|Forma de la carga|Eje de forma|Proporción superior|Proporción de espesor|Proporción de altura de pared|Proporción de largo del escalón|Proporción de alto del escalón|Modelo sólido|Separación de protección|Soporte de carga larga|Tolerancia dimensional|Pedido|Número de línea|Lote|Cliente|Destino|Parada de descarga",
  pt: "ID da linha|Referência|Produto|Comprimento da caixa|Largura da caixa|Altura da caixa|Unidade de comprimento|Peso bruto por caixa|Unidade de peso|Quantidade de caixas|Prioridade|Código do conjunto|Caixas por conjunto|Rotação|Empilhável|Máximo de camadas|Obrigatório|Apenas no piso|Cor|Carga superior (kg)|Carga eixo comprimento (kg)|Carga eixo largura (kg)|Carga eixo altura (kg)|Artigos permitidos acima|Tipo de carga|Orientações permitidas|Apoio mínimo|Altura da base do palete|Forma da carga|Eixo da forma|Proporção superior|Proporção de espessura|Proporção da altura da parede|Proporção do comprimento do degrau|Proporção da altura do degrau|Modelo sólido|Folga de proteção|Apoio de carga longa|Tolerância dimensional|Pedido|Número da linha|Lote|Cliente|Destino|Parada de descarga",
  ja: "注文明細ID|品番|品名|箱の長さ|箱の幅|箱の高さ|長さ単位|箱当たり総重量|重量単位|箱数|優先度|セット番号|セット当たり箱数|回転条件|積み重ね可|最大段数|必須積載|床置きのみ|色|上載荷重 (kg)|長さ方向の荷重 (kg)|幅方向の荷重 (kg)|高さ方向の荷重 (kg)|上に積める品番|貨物種別|許可方向|最小支持率|パレット台の高さ|貨物形状|形状軸|上面比率|壁厚比率|壁高比率|段長比率|段高比率|立体モデル|保護間隔|長尺物の支持|寸法公差|注文番号|明細番号|ロット|顧客|仕向地|荷降ろし順",
  ko: "주문 행 ID|품목 번호|품명|상자 길이|상자 너비|상자 높이|길이 단위|상자당 총중량|중량 단위|상자 수|우선순위|세트 코드|세트당 상자 수|회전 규칙|적층 가능|최대 층수|필수 적재|바닥 전용|색상|상부 하중 (kg)|길이축 하중 (kg)|너비축 하중 (kg)|높이축 하중 (kg)|위에 놓을 품목|화물 유형|허용 방향|최소 지지율|팔레트 받침 높이|화물 형상|형상 축|상단 비율|벽 두께 비율|벽 높이 비율|단 길이 비율|단 높이 비율|솔리드 모델|보호 간격|장척 화물 지지|치수 공차|주문 번호|행 번호|로트|고객|목적지|하역 순서",
  ar: "معرف سطر الطلب|رمز الصنف|اسم الصنف|طول الصندوق|عرض الصندوق|ارتفاع الصندوق|وحدة الطول|الوزن الإجمالي للصندوق|وحدة الوزن|عدد الصناديق|الأولوية|رمز المجموعة|صناديق لكل مجموعة|الدوران|قابل للتكديس|أقصى عدد للطبقات|تحميل إلزامي|على الأرض فقط|اللون|الحمل العلوي (kg)|حمل محور الطول (kg)|حمل محور العرض (kg)|حمل محور الارتفاع (kg)|الأصناف المسموحة فوقه|نوع الحمولة|الاتجاهات المسموحة|أدنى نسبة دعم|ارتفاع قاعدة المنصة|شكل الحمولة|محور الشكل|نسبة السطح العلوي|نسبة سمك الجدار|نسبة ارتفاع الجدار|نسبة طول الدرجة|نسبة ارتفاع الدرجة|النموذج المجسم|مسافة الحماية|دعم البضائع الطويلة|سماحية الأبعاد|رقم الطلب|رقم السطر|الدفعة|العميل|الوجهة|ترتيب التفريغ",
  ru: "Идентификатор позиции|Артикул|Название|Длина коробки|Ширина коробки|Высота коробки|Единица длины|Масса брутто короба|Единица массы|Количество коробок|Приоритет|Код комплекта|Коробок в комплекте|Поворот|Штабелирование|Максимум ярусов|Обязательная загрузка|Только на полу|Цвет|Верхняя нагрузка (kg)|Нагрузка по длине (kg)|Нагрузка по ширине (kg)|Нагрузка по высоте (kg)|Допустимые артикулы сверху|Тип груза|Допустимые ориентации|Минимальная доля опоры|Высота основания поддона|Форма груза|Ось формы|Доля верхней грани|Доля толщины стенки|Доля высоты стенки|Доля длины ступени|Доля высоты ступени|Твердотельная модель|Защитный зазор|Опора длинномера|Допуск размеров|Номер заказа|Номер позиции|Партия|Клиент|Назначение|Порядок выгрузки",
  it: "ID riga ordine|Codice articolo|Prodotto|Lunghezza collo|Larghezza collo|Altezza collo|Unità di lunghezza|Peso lordo per collo|Unità di peso|Numero di colli|Priorità|Codice gruppo|Colli per gruppo|Rotazione|Impilabile|Strati massimi|Obbligatorio|Solo a terra|Colore|Carico superiore (kg)|Carico asse lunghezza (kg)|Carico asse larghezza (kg)|Carico asse altezza (kg)|Articoli consentiti sopra|Tipo di carico|Orientamenti consentiti|Appoggio minimo|Altezza base bancale|Forma del carico|Asse della forma|Rapporto superiore|Rapporto spessore|Rapporto altezza parete|Rapporto lunghezza gradino|Rapporto altezza gradino|Modello solido|Distanza di protezione|Supporto carichi lunghi|Tolleranza dimensionale|Ordine|Numero riga|Lotto|Cliente|Destinazione|Tappa di scarico",
  pl: "ID pozycji zamówienia|Indeks towaru|Nazwa|Długość kartonu|Szerokość kartonu|Wysokość kartonu|Jednostka długości|Masa brutto kartonu|Jednostka masy|Liczba kartonów|Priorytet|Kod zestawu|Kartonów na zestaw|Obrót|Piętrowanie|Maksymalna liczba warstw|Załadunek obowiązkowy|Tylko na podłodze|Kolor|Obciążenie od góry (kg)|Obciążenie wzdłuż (kg)|Obciążenie wszerz (kg)|Obciążenie pionowe (kg)|Dozwolone towary na górze|Typ ładunku|Dozwolone orientacje|Minimalny udział podparcia|Wysokość podstawy palety|Kształt ładunku|Oś kształtu|Proporcja góry|Proporcja grubości ścianki|Proporcja wysokości ścianki|Proporcja długości stopnia|Proporcja wysokości stopnia|Model bryłowy|Odstęp ochronny|Podparcie długich towarów|Tolerancja wymiarów|Numer zamówienia|Numer pozycji|Partia|Klient|Miejsce dostawy|Kolejność rozładunku",
  nl: "Orderregel-ID|Artikelnummer|Productnaam|Dooslengte|Doosbreedte|Dooshoogte|Lengte-eenheid|Brutogewicht per doos|Gewichtseenheid|Aantal dozen|Prioriteit|Setcode|Dozen per set|Rotatie|Stapelbaar|Maximale lagen|Verplicht|Alleen op vloer|Kleur|Bovenbelasting (kg)|Belasting lengteas (kg)|Belasting breedteas (kg)|Belasting hoogteas (kg)|Toegestane artikelen erboven|Ladingtype|Toegestane oriëntaties|Minimale ondersteuning|Pallethoogte|Ladingvorm|Vormas|Bovenverhouding|Wanddikteverhouding|Wandhoogteverhouding|Tredeverhouding lengte|Tredeverhouding hoogte|Volumemodel|Beschermingsafstand|Ondersteuning lange lading|Maattolerantie|Ordernummer|Regelnummer|Partij|Klant|Bestemming|Losvolgorde",
};

const copy: Record<UiLanguage, string> = {
  zh: "货物|填写说明|下载 % 模板|模板示例|两箱套装|多订单连柜|空白表|主箱|面板箱|订单行|正在生成模板…|模板已生成。|模板生成失败。|每行填写一种箱型，保留表头，替换示例，粘贴数值。订单行编号必须唯一，货号可重复。直装时箱数留空表示自动填充，填 0 表示跳过。|不同订单的套装请分别编码。按卸货先后填写站次，导入后在多柜规划中核对余货与卸货顺序。",
  "zh-TW": "貨物|填寫說明|下載 % 範本|範本範例|兩箱套裝|多訂單連櫃|空白表|主箱|面板箱|訂單列|正在產生範本…|範本已產生。|無法產生範本。|各箱型分列填寫，保留欄名，取代範例，貼上數值。訂單列編號必須唯一，貨號可重複。直裝時箱數留白表示自動填滿，填 0 表示略過。|不同訂單的套裝請分別編碼。依卸貨順序填寫站次，匯入後在多櫃規劃中核對剩餘貨物與卸貨順序。",
  en: "Products|Instructions|Download % template|Template example|Two-carton kit|Multiple orders and containers|Blank|Main carton|Panel carton|Order rows|Creating template…|Template created.|Could not create the template.|Use one row per carton type. Keep headers, replace examples and paste values only. Line IDs must be unique. SKUs may repeat. For direct loading, a blank quantity means automatic filling and 0 skips the row.|Use separate kit codes for different orders. Number stops in unloading order. After import, check remaining cargo and stop order in the multi-container plan.",
  de: "Artikel|Anleitung|%-Vorlage herunterladen|Vorlagenbeispiel|Satz mit zwei Kartons|Mehrere Aufträge und Container|Leer|Hauptkarton|Plattenkarton|Auftragspositionen|Vorlage wird erstellt…|Vorlage erstellt.|Vorlage konnte nicht erstellt werden.|Je Kartonart eine Zeile. Kopfzeile beibehalten, Beispiele ersetzen und nur Werte einfügen. Positions-IDs müssen eindeutig sein, Artikelnummern dürfen sich wiederholen. Bei Direktbeladung bedeutet eine leere Menge automatisch auffüllen, 0 überspringen.|Für jeden Auftrag eigene Satzcodes verwenden. Stopps in Entladereihenfolge nummerieren. Nach dem Import Restladung und Reihenfolge im Mehrcontainerplan prüfen.",
  fr: "Articles|Instructions|Télécharger le modèle %|Exemple de modèle|Ensemble de deux colis|Plusieurs commandes et conteneurs|Vierge|Colis principal|Colis de panneaux|Lignes de commande|Création du modèle…|Modèle créé.|Impossible de créer le modèle.|Une ligne par type de colis. Conservez les en-têtes, remplacez les exemples et collez uniquement les valeurs. Chaque ligne a un identifiant unique. Les références peuvent se répéter. En chargement direct, laissez la quantité vide pour remplir automatiquement ou saisissez 0 pour ignorer la ligne.|Utilisez des codes d’ensemble distincts par commande. Numérotez les arrêts dans l’ordre du déchargement. Après l’importation, vérifiez le reliquat et l’ordre des arrêts dans le plan à plusieurs conteneurs.",
  es: "Productos|Instrucciones|Descargar plantilla de %|Ejemplo de plantilla|Conjunto de dos cajas|Varios pedidos y contenedores|En blanco|Caja principal|Caja de paneles|Líneas de pedido|Creando la plantilla…|Plantilla creada.|No se pudo crear la plantilla.|Una fila por tipo de caja. Conserve los encabezados, sustituya los ejemplos y pegue solo valores. El identificador de línea debe ser único. El artículo puede repetirse. En carga directa, deje la cantidad en blanco para el llenado automático o escriba 0 para omitir la fila.|Use códigos de conjunto distintos por pedido. Numere las paradas en orden de descarga. Tras importar, revise la carga pendiente y el orden de paradas en el plan de varios contenedores.",
  pt: "Produtos|Instruções|Baixar modelo %|Exemplo de modelo|Conjunto de duas caixas|Vários pedidos e contêineres|Em branco|Caixa principal|Caixa de painéis|Linhas de pedido|Criando modelo…|Modelo criado.|Não foi possível criar o modelo.|Use uma linha por tipo de caixa. Mantenha os cabeçalhos, substitua os exemplos e cole apenas valores. Use identificadores de linha exclusivos. O código do produto pode se repetir. Na carga direta, deixe a quantidade em branco para preenchimento automático ou digite 0 para ignorar a linha.|Use códigos de conjunto diferentes por pedido. Numere as paradas na ordem de descarga. Após a importação, confira a carga restante e a ordem das paradas no plano de vários contêineres.",
  ja: "商品|記入方法|% テンプレートをダウンロード|テンプレートの例|2箱セット|複数注文・複数コンテナ|空欄|本体箱|パネル箱|注文明細|テンプレートを作成中…|テンプレートを作成しました。|テンプレートを作成できませんでした。|箱の種類ごとに1行で入力します。見出しを残し、記入例を値のみで置き換えてください。明細番号は重複不可、品番は重複可能です。直積みでは数量が空欄なら自動充填、0なら対象外です。|注文ごとに別のセット番号を使い、荷降ろし順に停車番号を指定してください。取込後に複数コンテナ計画で積み残しと荷降ろし順を確認してください。",
  ko: "제품|작성 안내|% 양식 다운로드|양식 예시|두 상자 세트|여러 주문과 컨테이너|빈 양식|본체 상자|패널 상자|주문 항목|양식 생성 중…|양식이 생성되었습니다.|양식을 만들 수 없습니다.|상자 종류마다 한 행을 사용하세요. 머리글은 유지하고 예시를 값으로만 교체하세요. 주문 행 번호는 고유해야 하며 품번은 반복될 수 있습니다. 직접 적재 시 수량을 비우면 자동으로 채우고 0이면 건너뜁니다.|주문마다 다른 세트 코드를 사용하세요. 하차 순서대로 정차 번호를 입력하고 가져온 후 여러 컨테이너 계획에서 남은 화물과 하차 순서를 확인하세요.",
  ar: "المنتجات|التعليمات|تنزيل قالب %|مثال القالب|مجموعة من صندوقين|طلبات وحاويات متعددة|فارغ|الصندوق الرئيسي|صندوق الألواح|بنود الطلب|جارٍ إعداد القالب…|تم إعداد القالب.|تعذر إعداد القالب.|استخدم صفًا لكل نوع من الصناديق. احتفظ بالعناوين واستبدل الأمثلة والصق القيم فقط. يجب أن يكون معرّف كل بند فريدًا ويمكن تكرار رمز المنتج. في التحميل المباشر اترك الكمية فارغة للتعبئة التلقائية أو أدخل 0 لتخطي الصف.|استخدم رموز مجموعات مختلفة لكل طلب. رقّم المحطات بترتيب التفريغ. بعد الاستيراد راجع البضائع المتبقية وترتيب التفريغ في خطة الحاويات المتعددة.",
  ru: "Товары|Инструкция|Скачать шаблон %|Пример шаблона|Комплект из двух коробок|Несколько заказов и контейнеров|Пустой|Основная коробка|Коробка с панелями|Строки заказа|Создание шаблона…|Шаблон создан.|Не удалось создать шаблон.|По строке на каждый тип коробки. Сохраните заголовки, замените примеры и вставляйте только значения. Номера строк уникальны, артикулы могут повторяться. При прямой загрузке пустое количество означает автозаполнение, а 0 — пропуск строки.|Для разных заказов используйте разные коды комплектов. Пронумеруйте остановки в порядке выгрузки. После импорта проверьте остаток груза и порядок выгрузки в плане для нескольких контейнеров.",
  it: "Prodotti|Istruzioni|Scarica modello %|Esempio di modello|Gruppo di due colli|Più ordini e container|Vuoto|Collo principale|Collo pannelli|Righe ordine|Creazione modello…|Modello creato.|Impossibile creare il modello.|Una riga per tipo di collo. Conservare le intestazioni, sostituire gli esempi e incollare solo valori. Ogni riga richiede un identificativo univoco. Il codice articolo può ripetersi. Nel carico diretto lasciare vuota la quantità per il riempimento automatico o inserire 0 per saltare la riga.|Usare codici di gruppo distinti per ordine. Numerare le fermate in ordine di scarico. Dopo l’importazione verificare il carico residuo e l’ordine delle fermate nel piano per più container.",
  pl: "Produkty|Instrukcja|Pobierz szablon %|Przykład szablonu|Zestaw dwóch kartonów|Wiele zamówień i kontenerów|Pusty|Karton główny|Karton z panelami|Pozycje zamówienia|Tworzenie szablonu…|Utworzono szablon.|Nie udało się utworzyć szablonu.|Każdy typ kartonu wpisz w osobnym wierszu. Zachowaj nagłówki, zastąp przykłady i wklejaj tylko wartości. Identyfikatory pozycji muszą być unikatowe. Kody produktów mogą się powtarzać. Przy załadunku bezpośrednim pusta ilość oznacza automatyczne wypełnienie, a 0 pominięcie wiersza.|Użyj różnych kodów zestawów dla różnych zamówień. Ponumeruj przystanki w kolejności rozładunku. Po imporcie sprawdź pozostały ładunek i kolejność przystanków w planie wielu kontenerów.",
  nl: "Producten|Instructies|%-sjabloon downloaden|Voorbeeldsjabloon|Set van twee dozen|Meerdere orders en containers|Leeg|Hoofddoos|Doos met panelen|Orderregels|Sjabloon maken…|Sjabloon gemaakt.|Kan sjabloon niet maken.|Gebruik één rij per doostype. Behoud de kolomkoppen, vervang de voorbeelden en plak alleen waarden. Regelnummers moeten uniek zijn. Artikelnummers mogen terugkomen. Bij direct laden betekent een leeg aantal automatisch vullen en 0 overslaan.|Gebruik per order aparte setcodes. Nummer de stops in losvolgorde. Controleer na import de resterende lading en losvolgorde in het plan voor meerdere containers.",
};

export function orderSheetLabels(language: UiLanguage) {
  const [products, instructions, download, example, kit, batch, blank, main, panel, order, progress, done, error, guide, delivery] = copy[language].split("|");
  return { products, instructions, download, example, kit, batch, blank, main, panel, order, progress, done, error, guide, delivery };
}

export function orderHeaders(language?: UiLanguage) {
  return language ? headers[language].split("|") : [...ORDER_COLUMNS];
}

const columnAliases = new Map<string, OrderColumn>();
for (const row of Object.values(headers)) {
  row.split("|").forEach((label, i) => columnAliases.set(label, ORDER_COLUMNS[i]));
}

export function orderColumnKey(header: string) {
  return columnAliases.get(header.trim()) ?? header.trim();
}

// Localize only controlled lists. Never translate SKUs, customer data or JSON keys.
const choices = {
  boolean: ["true","false"],
  rotationPolicy: ["fixed","upright","any"],
  cargoType: ["carton","pallet","crate","drum","roll","loose"],
  cargoShape: ["box","cylinder","wedge","trapezoid","frustum","l-profile","u-profile","t-profile","step","irregular","polygon","tube","reel","bend","ellipsoid","capsule","custom-prism","compound","mesh"],
};
const names: Record<UiLanguage, string> = {
  zh: "是|否|固定|保持直立|任意|纸箱|托盘|木箱|圆桶|卷材|散件|长方体|圆柱|楔形|梯形|圆台|L型|U型|T型|阶梯|不规则|多边形|管材|线盘|弯管|椭球|胶囊|自定义棱柱|组合体|网格",
  "zh-TW": "是|否|固定|保持直立|任意|紙箱|棧板|木箱|圓桶|捲材|散件|長方體|圓柱|楔形|梯形|圓臺|L型|U型|T型|階梯|不規則|多邊形|管材|線盤|彎管|橢球|膠囊|自訂稜柱|組合體|網格",
  en: "Yes|No|Fixed|Upright|Any|Carton|Pallet|Crate|Drum|Roll|Loose|Box|Cylinder|Wedge|Trapezoid|Frustum|L-profile|U-profile|T-profile|Step|Irregular|Polygon|Tube|Reel|Bend|Ellipsoid|Capsule|Custom prism|Compound|Mesh",
  de: "Ja|Nein|Fest|Aufrecht|Beliebig|Karton|Palette|Kiste|Fass|Rolle|Lose|Quader|Zylinder|Keil|Trapez|Kegelstumpf|L-Profil|U-Profil|T-Profil|Stufe|Unregelmäßig|Vieleck|Rohr|Spule|Rohrbogen|Ellipsoid|Kapsel|Eigenes Prisma|Verbundkörper|Netz",
  fr: "Oui|Non|Fixe|Vertical|Libre|Carton|Palette|Caisse|Fût|Rouleau|Vrac|Pavé|Cylindre|Coin|Trapèze|Tronc de cône|Profilé en L|Profilé en U|Profilé en T|Marche|Irrégulier|Polygone|Tube|Bobine|Coude|Ellipsoïde|Capsule|Prisme personnalisé|Assemblage|Maillage",
  es: "Sí|No|Fija|Vertical|Libre|Caja de cartón|Palé|Cajón|Bidón|Rollo|Suelto|Prisma rectangular|Cilindro|Cuña|Trapecio|Tronco de cono|Perfil en L|Perfil en U|Perfil en T|Escalón|Irregular|Polígono|Tubo|Bobina|Codo|Elipsoide|Cápsula|Prisma personalizado|Compuesto|Malla",
  pt: "Sim|Não|Fixa|Vertical|Livre|Caixa de papelão|Palete|Caixote|Tambor|Rolo|Avulso|Paralelepípedo|Cilindro|Cunha|Trapézio|Tronco de cone|Perfil em L|Perfil em U|Perfil em T|Degrau|Irregular|Polígono|Tubo|Bobina|Cotovelo|Elipsoide|Cápsula|Prisma personalizado|Composto|Malha",
  ja: "はい|いいえ|固定|天地維持|自由|段ボール箱|パレット|木箱|ドラム缶|ロール|ばら物|直方体|円柱|くさび|台形|円すい台|L形|U形|T形|段差|不定形|多角形|管|リール|曲管|楕円体|カプセル|任意角柱|複合体|メッシュ",
  ko: "예|아니요|고정|직립|자유|종이 상자|팔레트|나무 상자|드럼통|롤|낱개|직육면체|원기둥|쐐기|사다리꼴|원뿔대|L형|U형|T형|계단|비정형|다각형|관|릴|곡관|타원체|캡슐|사용자 정의 각기둥|복합체|메시",
  ar: "نعم|لا|ثابت|قائم|حر|صندوق كرتوني|منصة|صندوق خشبي|برميل|لفة|قطع منفردة|متوازي مستطيلات|أسطوانة|إسفين|شبه منحرف|مخروط ناقص|مقطع L|مقطع U|مقطع T|درجة|غير منتظم|مضلع|أنبوب|بكرة|كوع|مجسم إهليلجي|كبسولة|منشور مخصص|مركب|شبكة",
  ru: "Да|Нет|Фиксировано|Вертикально|Свободно|Коробка|Поддон|Ящик|Бочка|Рулон|Поштучно|Параллелепипед|Цилиндр|Клин|Трапеция|Усечённый конус|Г-образный профиль|П-образный профиль|Т-образный профиль|Ступень|Нестандартная|Многоугольник|Труба|Катушка|Отвод|Эллипсоид|Капсула|Особая призма|Составная|Сетка",
  it: "Sì|No|Fissa|Verticale|Libera|Cartone|Pallet|Cassa|Fusto|Rotolo|Sfuso|Parallelepipedo|Cilindro|Cuneo|Trapezio|Tronco di cono|Profilo a L|Profilo a U|Profilo a T|Gradino|Irregolare|Poligono|Tubo|Bobina|Gomito|Ellissoide|Capsula|Prisma personalizzato|Composto|Maglia",
  pl: "Tak|Nie|Stała|Pionowo|Dowolna|Karton|Paleta|Skrzynia|Beczka|Rolka|Luzem|Prostopadłościan|Walec|Klin|Trapez|Stożek ścięty|Profil L|Profil U|Profil T|Stopień|Nieregularny|Wielokąt|Rura|Szpula|Kolano|Elipsoida|Kapsuła|Własny graniastosłup|Bryła złożona|Siatka",
  nl: "Ja|Nee|Vast|Rechtop|Vrij|Doos|Pallet|Kist|Vat|Rol|Los|Balk|Cilinder|Wig|Trapezium|Afgeknotte kegel|L-profiel|U-profiel|T-profiel|Trede|Onregelmatig|Veelhoek|Buis|Haspel|Bocht|Ellipsoïde|Capsule|Eigen prisma|Samengesteld|Raster",
};
type Choice = keyof typeof choices;
function choiceKey(key: string): Choice | undefined {
  if (key === "mustLoad" || key === "bottomOnly" || key === "stackable") return "boolean";
  if (key === "rotationPolicy" || key === "cargoType" || key === "cargoShape") return key;
}

const localized = new Map<UiLanguage, Map<string, string>>();
const aliases = new Map<string, string>();
for (const language of Object.keys(names) as UiLanguage[]) {
  const labels = names[language].split("|");
  const dictionary = new Map<string, string>();
  let i = 0;
  for (const [group, keys] of Object.entries(choices)) {
    for (const value of keys) {
      const label = labels[i++];
      dictionary.set(value, label);
      aliases.set(group + "/" + label.toLowerCase(), value);
    }
  }
  localized.set(language, dictionary);
}

export function orderCellLabel(key: string, value: string, language?: UiLanguage) {
  return language && choiceKey(key) ? localized.get(language)?.get(value) ?? value : value;
}

export function normalizeOrderCell(key: string, value: string) {
  const group = choiceKey(key);
  return group ? aliases.get(group + "/" + value.trim().toLowerCase()) ?? value : value;
}

export function orderCellChoices(key: OrderColumn, language: UiLanguage) {
  if (key === "lengthUnit") return ["mm","cm","m","in","ft"];
  if (key === "weightUnit") return ["kg","lb","t"];
  if (key === "shapeAxis") return ["L","W","H"];
  const group = choiceKey(key);
  return group ? choices[group].map(value => orderCellLabel(key, value, language)) : [];

}

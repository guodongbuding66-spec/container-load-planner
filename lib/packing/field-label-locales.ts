import type { UiLanguage } from "./ui-locales";
import type { BottomDeckKind } from "./packaging";

/** Offline documents cannot call the workbench translator after download. Every UI language
 * supplies complete print copy; user identifiers, measurement evidence and QR contents are not translated. */
type LabelCopy = readonly [
  title:string, heading:string, bottom:string, envelope:string, cartons:string,
  scanHelp:string, association:string, print:string, layer:string, orderRow:string,
  cartonId:string, size:string, weight:string,
  solid:string, feet:string, grid:string, none:string, runners:string,
];
const copy = {
  zh:["箱托交付标签","箱托交付标签与分层清单","底部结构","实测保守装载包络","箱数",
    "二维码只包含编号和版本。扫码后请在网站恢复匹配的工作区备份，再打开现场登记面板。文件可离线查看；此标签不代表已制作、装载或安全核验。",
    "底层支承托盘不会自动确认上方货箱已装载；预打托标签只列出唯一归属于本托的货箱。坐标为当前方案的绝对坐标。",
    "打印","层","订单行","箱号","尺寸","重量","实心底座","四角承压脚","网格底板","无底板（单面型）","底部纵板"],
  "zh-TW":["箱托交付標籤","箱托交付標籤與分層清單","底部結構","實測保守裝載包絡","箱數",
    "QR 碼僅包含編號和版本。掃碼後，請在網站還原相符的工作區備份，再開啟現場登記面板。本檔案可離線檢視；標籤不代表已製作、裝載或通過安全查核。",
    "底層支承棧板不會自動確認上方貨箱已裝載；預組棧板標籤只列出唯一歸屬於該棧板的貨箱。座標為目前方案的絕對座標。",
    "列印","層","訂單列","箱號","尺寸","重量","實心底座","四角承壓腳","網格底板","無底板（單面型）","底部縱板"],
  en:["Unit delivery label","Unit delivery label and layer manifest","Bottom construction","Measured conservative loading envelope","Cartons",
    "The QR contains IDs and revision only. Restore the matching workspace backup in the app, then open Field registration. This file can be viewed offline; the label does not certify manufacture, loading or safety.",
    "Floor support pallets do not automatically confirm cartons above them. Prebuilt pallet labels include their uniquely assigned cartons. Coordinates are absolute plan coordinates.",
    "Print","Layer","Order row","Carton ID","Size","weight","Solid base","Four corner feet","Grid bottom boards","No bottom boards (single-deck)","Bottom runner boards"],
  de:["Übergabeetikett für Ladeeinheiten","Übergabeetikett und Lagenliste","Bodenkonstruktion","Konservatives Lademaß aus Messwerten","Kartonanzahl",
    "Der QR-Code enthält nur Kennungen und Revisionsstand. Stellen Sie die passende Arbeitsbereichssicherung in der App wieder her und öffnen Sie die Vor-Ort-Erfassung. Diese Datei ist offline lesbar. Das Etikett bestätigt weder Herstellung noch Verladung noch Sicherheit.",
    "Eine Stützpalette am Boden bestätigt nicht automatisch die Verladung der darüberliegenden Kartons. Das Etikett einer vorkonfektionierten Palette enthält nur die ihr eindeutig zugeordneten Kartons. Die Koordinaten sind absolute Plankoordinaten.",
    "Drucken","Lage","Auftragsposition","Karton-ID","Maße","Gewicht","Geschlossener Sockel","Vier Eckfüße","Gitterförmige Bodenbretter","Keine Bodenbretter (Eindeckpalette)","Längs verlaufende Bodenbretter"],
  fr:["Étiquette de livraison de l’unité","Étiquette de livraison et manifeste par couche","Structure de la base","Encombrement de chargement prudent issu des mesures","Nombre de cartons",
    "Le code QR ne contient que les identifiants et la révision. Restaurez la sauvegarde correspondante de l’espace de travail dans l’application, puis ouvrez le registre de terrain. Ce fichier est consultable hors ligne. L’étiquette ne certifie ni la fabrication, ni le chargement, ni la sécurité.",
    "Une palette d’appui au sol ne confirme pas automatiquement le chargement des cartons posés dessus. L’étiquette d’une palette préparée ne comprend que les cartons qui lui sont exclusivement affectés. Les coordonnées sont les coordonnées absolues du plan.",
    "Imprimer","Couche","Ligne de commande","Nº de carton","Dimensions","poids","Base pleine","Quatre pieds d’angle","Semelles en grille","Sans semelles (simple plancher)","Semelles longitudinales"],
  es:["Etiqueta de entrega de la unidad","Etiqueta de entrega y lista por capas","Estructura de la base","Envolvente de carga conservadora según medición","Número de cajas",
    "El código QR solo contiene identificadores y la revisión. Restaure la copia correspondiente del espacio de trabajo en la aplicación y abra el registro de carga en campo. Este archivo se puede consultar sin conexión. La etiqueta no certifica la fabricación, la carga ni la seguridad.",
    "Un palé de apoyo en el suelo no confirma automáticamente la carga de las cajas situadas encima. La etiqueta de un palé preparado solo incluye las cajas asignadas exclusivamente a ese palé. Las coordenadas son absolutas dentro del plan.",
    "Imprimir","Capa","Línea de pedido","ID de caja","Dimensiones","peso","Base maciza","Cuatro patas de esquina","Tablas inferiores en rejilla","Sin tablas inferiores (una sola cubierta)","Tablas inferiores longitudinales"],
  pt:["Etiqueta de entrega da unidade","Etiqueta de entrega e lista por camada","Estrutura da base","Envoltória de carga conservadora a partir das medições","Número de caixas",
    "O código QR contém apenas os identificadores e a revisão. Restaure o backup correspondente da área de trabalho no aplicativo e abra o registro de carregamento em campo. Este arquivo pode ser consultado offline. A etiqueta não certifica a fabricação, o carregamento nem a segurança.",
    "Um palete de apoio no piso não confirma automaticamente o carregamento das caixas acima dele. A etiqueta de um palete pré-montado inclui apenas as caixas atribuídas exclusivamente a ele. As coordenadas são absolutas no plano.",
    "Imprimir","Camada","Linha do pedido","ID da caixa","Dimensões","peso","Base maciça","Quatro pés de canto","Tábuas inferiores em grade","Sem tábuas inferiores (face simples)","Tábuas inferiores longitudinais"],
  ja:["荷役単位の引渡しラベル","引渡しラベルと段別明細","底部構造","実測に基づく安全側の積載外形寸法","箱数",
    "QR コードには識別番号と版のみが含まれます。アプリで対応する作業スペースのバックアップを復元し、現場登録画面を開いてください。このファイルはオフラインで閲覧できます。ラベルは製作完了、積載完了、安全性を証明するものではありません。",
    "床面の支持パレットで、その上にある箱の積載まで自動的に確認されることはありません。事前に荷組みしたパレットのラベルには、そのパレットのみに割り当てた箱が記載されます。座標は計画上の絶対座標です。",
    "印刷","段","注文明細行","箱番号","寸法","重量","一体型の台座","四隅の支持脚","格子状の底板","底板なし（片面型）","縦方向の底板"],
  ko:["적재 단위 인계 라벨","적재 단위 인계 라벨 및 층별 명세","하부 구조","실측에 근거한 보수적 적재 외형 치수","상자 수",
    "QR 코드에는 식별 번호와 개정 버전만 들어 있습니다. 앱에서 해당 작업공간 백업을 복원한 뒤 현장 등록 패널을 여세요. 이 파일은 오프라인으로 열 수 있습니다. 라벨은 제작 완료, 적재 완료 또는 안전을 인증하지 않습니다.",
    "바닥 지지 팔레트로 그 위 상자의 적재까지 자동 확인되지는 않습니다. 사전 적재된 팔레트의 라벨에는 해당 팔레트에만 배정된 상자만 표시됩니다. 좌표는 계획의 절대 좌표입니다.",
    "인쇄","층","주문 행","상자 ID","치수","중량","통형 받침대","모서리 지지발 4개","격자형 바닥판","바닥판 없음(단면형)","세로 방향 바닥판"],
  ar:["ملصق تسليم وحدة الشحن","ملصق التسليم وقائمة الصناديق حسب الطبقة","بنية القاعدة","الأبعاد الخارجية التحفظية للتحميل وفق القياسات","عدد الصناديق",
    "لا يتضمن رمز QR إلا المعرّفات ورقم المراجعة. استعد النسخة الاحتياطية المطابقة لمساحة العمل في التطبيق، ثم افتح سجل التحميل الميداني. يمكن عرض هذا الملف دون اتصال. ولا يُعدّ الملصق إثباتًا للتصنيع أو التحميل أو السلامة.",
    "لا تؤكد منصة الدعم الأرضية تلقائيًا تحميل الصناديق التي فوقها. ويشمل ملصق المنصة المجهزة مسبقًا الصناديق المخصصة لها وحدها. الإحداثيات مطلقة ضمن المخطط.",
    "طباعة","الطبقة","بند الطلب","معرّف الصندوق","الأبعاد","الوزن","قاعدة مصمتة","أربع أرجل عند الزوايا","ألواح سفلية شبكية","بلا ألواح سفلية (سطح واحد)","ألواح سفلية طولية"],
  ru:["Этикетка передачи грузовой единицы","Этикетка передачи и перечень по ярусам","Конструкция основания","Консервативные габариты для погрузки по результатам замеров","Количество коробок",
    "QR-код содержит только идентификаторы и номер редакции. Восстановите соответствующую резервную копию рабочего пространства в приложении, затем откройте журнал фактической погрузки. Файл доступен без подключения к сети. Этикетка не подтверждает изготовление, погрузку или безопасность.",
    "Опорный поддон на полу не подтверждает автоматически погрузку стоящих на нём коробок. В этикетку заранее укомплектованного поддона входят только коробки, закреплённые исключительно за ним. Координаты указаны в абсолютной системе плана.",
    "Печать","Ярус","Строка заказа","Номер коробки","Габариты","масса","Сплошное основание","Четыре угловые опоры","Решётчатый нижний настил","Без нижнего настила (однонастильный поддон)","Продольные нижние доски"],
  it:["Etichetta di consegna dell’unità","Etichetta di consegna e distinta per strato","Struttura della base","Ingombro di carico prudenziale ricavato dalle misure","Numero di colli",
    "Il codice QR contiene solo gli identificativi e la revisione. Ripristina nell’app il backup corrispondente dell’area di lavoro e apri il registro di carico sul campo. Il file è consultabile offline. L’etichetta non certifica la fabbricazione, il carico o la sicurezza.",
    "Un pallet di appoggio a pavimento non conferma automaticamente il carico dei colli sovrastanti. L’etichetta di un pallet preallestito include solo i colli assegnati esclusivamente a quel pallet. Le coordinate sono assolute rispetto al piano.",
    "Stampa","Strato","Riga d’ordine","ID collo","Dimensioni","peso","Base piena","Quattro piedi angolari","Tavole inferiori a griglia","Senza tavole inferiori (piano singolo)","Tavole inferiori longitudinali"],
  pl:["Etykieta przekazania jednostki ładunkowej","Etykieta przekazania i wykaz według warstw","Konstrukcja podstawy","Zachowawcze gabaryty załadunkowe na podstawie pomiarów","Liczba kartonów",
    "Kod QR zawiera tylko identyfikatory i numer wersji. Przywróć odpowiednią kopię zapasową obszaru roboczego w aplikacji, a następnie otwórz rejestr załadunku. Plik można przeglądać bez połączenia z siecią. Etykieta nie potwierdza wykonania, załadunku ani bezpieczeństwa.",
    "Paleta podporowa na podłodze nie potwierdza automatycznie załadunku stojących na niej kartonów. Etykieta wcześniej przygotowanej palety zawiera tylko kartony przypisane wyłącznie do niej. Współrzędne są bezwzględne względem planu.",
    "Drukuj","Warstwa","Pozycja zamówienia","ID kartonu","Wymiary","masa","Pełna podstawa","Cztery narożne stopy","Dolne deski w układzie kratowym","Bez dolnych desek (paleta jednopłytowa)","Wzdłużne dolne deski"],
  nl:["Overdrachtslabel voor de laadeenheid","Overdrachtslabel en manifest per laag","Bodemconstructie","Conservatieve laadcontour op basis van metingen","Aantal dozen",
    "De QR-code bevat alleen identificatiecodes en de revisie. Herstel de bijbehorende back-up van de werkruimte in de app en open vervolgens de laadregistratie. Dit bestand is offline te bekijken. Het label bevestigt niet dat de eenheid is vervaardigd, is geladen of veilig is.",
    "Een steunpallet op de vloer bevestigt niet automatisch dat de dozen erboven geladen zijn. Op het label van een vooraf opgebouwde pallet staan alleen de dozen die uitsluitend aan die pallet zijn toegewezen. De coördinaten zijn absolute plancoördinaten.",
    "Afdrukken","Laag","Orderregel","Doos-ID","Afmetingen","gewicht","Massieve basis","Vier hoekpoten","Onderplanken in raster","Zonder onderplanken (enkeldeks)","Onderplanken in lengterichting"],
} as const satisfies Record<UiLanguage, LabelCopy>;

export function fieldLabelCopy(language:UiLanguage) {
  const [title,heading,bottom,envelope,cartons,scanHelp,association,print,layer,orderRow,cartonId,size,weight,solid,feet,grid,none,runners] = copy[language];
  const deck:Record<BottomDeckKind,string> = {solid,feet,grid,none,runners};
  return {title,heading,bottom,envelope,cartons,scanHelp,association,print,layer,orderRow,cartonId,size,weight,deck};
}

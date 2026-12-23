import type {DraftStamp} from "./release-policy";
import type {UiLanguage} from "./ui-locales";

const releaseText={
 zh:["可正式导出（已复核）","草稿：复核未通过","草稿：待复核"],
 "zh-TW":["可正式匯出（已複核）","草稿：複核未通過","草稿：待複核"],
 en:["Formal export (review passed)","Draft: review failed","Draft: review pending"],
 de:["Formaler Export (Prüfung bestanden)","Entwurf: Prüfung nicht bestanden","Entwurf: Prüfung ausstehend"],
 fr:["Export officiel (contrôle validé)","Brouillon : contrôle non validé","Brouillon : contrôle en attente"],
 es:["Exportación formal (revisión aprobada)","Borrador: revisión no aprobada","Borrador: revisión pendiente"],
 pt:["Exportação formal (revisão aprovada)","Rascunho: revisão reprovada","Rascunho: revisão pendente"],
 ja:["正式出力（レビュー済み）","下書き：レビュー不合格","下書き：レビュー待ち"],
 ko:["정식 내보내기 (검토 통과)","초안: 검토 미통과","초안: 검토 대기"],
 ar:["تصدير رسمي (اجتاز المراجعة)","مسودة: لم تجتز المراجعة","مسودة: بانتظار المراجعة"],
 ru:["Официальный экспорт (проверка пройдена)","Черновик: проверка не пройдена","Черновик: ожидает проверки"],
 it:["Esportazione formale (verifica superata)","Bozza: verifica non superata","Bozza: verifica in attesa"],
 pl:["Formalny eksport (weryfikacja zaliczona)","Szkic: weryfikacja niezaliczona","Szkic: oczekuje na weryfikację"],
 nl:["Formele export (controle geslaagd)","Concept: controle niet geslaagd","Concept: wacht op controle"],
} as const satisfies Record<UiLanguage,readonly [string,string,string]>;


/** Label for humans only. Never write localised text into JSON or fixed-schema CSV. */
export function draftStampLabel(stamp:DraftStamp, locale:UiLanguage) {
  return releaseText[locale][stamp==="FORMAL_VALIDATED"?0:stamp==="DRAFT_REVIEW_FAILED"?1:2];
}

const print={
 zh:["现场作业","集装箱装柜作业指导书","方案编号","柜型","生成时间","草稿，仅供复核。不得据此装柜或发运","装柜坐标","外贸装箱单","装柜指导书","导出标记","工程复核失败","未核验","已装","未装"],
 "zh-TW":["現場作業","貨櫃裝載作業指導書","方案編號","櫃型","產生時間","草稿，僅供複核。不得據此裝櫃或發運","裝櫃座標","外貿裝箱單","裝櫃指導書","匯出標記","工程複核未通過","未核驗","已裝","未裝"],
 en:["Field operations","Container loading instructions","Plan ID","Vehicle type","Generated","Draft only. Do not use for loading or shipping","Loading coordinates","Commercial packing list","Loading guide","Release status","Review failures","Unverified","Loaded","Not loaded"],
 de:["Vor Ort","Anleitung zur Containerbeladung","Plan-ID","Fahrzeugtyp","Erstellt","Entwurf. Nicht für Beladung oder Versand verwenden","Ladekoordinaten","Handelspackliste","Beladeanleitung","Freigabestatus","Nicht bestandene Prüfungen","Ungeprüft","Geladen","Ungeladen"],
 fr:["Sur le terrain","Instructions de chargement du conteneur","N° du plan","Type de véhicule","Créé le","Brouillon. Ne pas charger ni expédier sur cette base","Coordonnées de chargement","Liste de colisage","Guide de chargement","Statut de validation","Contrôles non validés","Non vérifiés","Chargés","Non chargés"],
 es:["Operación en campo","Instrucciones de carga del contenedor","ID del plan","Tipo de vehículo","Generado","Solo borrador. No usar para cargar ni enviar","Coordenadas de carga","Lista de empaque","Guía de carga","Estado de emisión","Revisiones no aprobadas","Sin verificar","Cargados","No cargados"],
 pt:["Operação em campo","Instruções de carga do contêiner","ID do plano","Tipo de veículo","Gerado","Apenas rascunho. Não usar para carregar nem expedir","Coordenadas de carga","Lista de embalagem","Guia de carga","Status de emissão","Revisões reprovadas","Não verificados","Carregados","Não carregados"],
 ja:["現場作業","コンテナ積載作業指示書","計画ID","車両種別","作成日時","下書きです。積載や出荷には使用しないでください","積載座標","梱包明細書","積載ガイド","発行状況","レビュー不合格","未確認","積載済み","未積載"],
 ko:["현장 작업","컨테이너 적재 작업 지침서","계획 ID","차량 유형","생성 시간","초안 전용. 적재 또는 출하에 사용하지 마십시오","적재 좌표","포장 명세서","적재 안내서","발행 상태","검토 미통과","미검증","적재 완료","미적재"],
 ar:["العمليات الميدانية","تعليمات تحميل الحاوية","معرّف الخطة","نوع المركبة","تاريخ الإنشاء","مسودة للمراجعة فقط. لا تستخدمها للتحميل أو الشحن","إحداثيات التحميل","قائمة التعبئة التجارية","دليل التحميل","حالة الإصدار","فشل المراجعة","لم يُتحقق منها","محمّلة","غير محمّلة"],
 ru:["Работа на площадке","Инструкция по загрузке контейнера","Идентификатор плана","Тип транспорта","Создано","Черновик. Не грузить и не отправлять по нему","Координаты загрузки","Упаковочный лист","Руководство по загрузке","Статус выпуска","Не пройдено проверок","Не проверено","Загружено","Не загружено"],
 it:["Operazioni sul campo","Istruzioni per il carico del container","ID del piano","Tipo di veicolo","Generato","Solo bozza. Non usare per il carico o la spedizione","Coordinate di carico","Lista di imballaggio","Guida di carico","Stato di emissione","Verifiche non superate","Non verificati","Caricati","Non caricati"],
 pl:["Praca na miejscu","Instrukcja załadunku kontenera","Identyfikator planu","Typ pojazdu","Utworzono","Tylko szkic. Nie używać do załadunku ani wysyłki","Współrzędne załadunku","Lista pakowa","Instrukcja załadunku","Stan wydania","Niezaliczone kontrole","Niezweryfikowane","Załadowano","Nie załadowano"],
 nl:["Werk op locatie","Instructies voor containerbelading","Plan-ID","Voertuigtype","Aangemaakt","Alleen concept. Niet gebruiken voor laden of verzenden","Laadcoördinaten","Paklijst","Laadgids","Vrijgavestatus","Mislukte controles","Niet geverifieerd","Geladen","Niet geladen"],
} as const satisfies Record<UiLanguage, readonly [string,string,string,string,string,string,string,string,string,string,string,string,string,string]>;

export function exportLabels(locale:UiLanguage){
  const [kicker,title,plan,vehicle,generated,warning,coordinates,packingList,guide,release,failed,unverified,loaded,unloaded] = print[locale];
  return {kicker,title,plan,vehicle,generated,warning,coordinates,packingList,guide,release,failed,unverified,loaded,unloaded};
}

/** Keep filenames portable. The explicit draft warning remains legible even when files are separated. */
export function humanExportFilename(locale:UiLanguage, kind:"coordinates"|"packingList"|"guide"|"plan", containerID:string, stamp:DraftStamp){
  const extension = kind==="plan"?"json":kind==="coordinates"?"csv":kind==="packingList"?"xlsx":"pdf";
  const draft = stamp==="FORMAL_VALIDATED"?"":draftStampLabel(stamp,locale)+" - ";
  const safe = (text:string)=>text.replace(/[<>:"/\\|?*\u0000-\u001f]/g,"_").slice(0,90);
  return `${safe(draft+exportLabels(locale)[kind])} - ${safe(containerID)}.${extension}`;
}

export function printDraftStyle(locale:UiLanguage) {
  // Locale data are static; the default, repeat-on-every-page bilingual safety net remains in CSS.
  return `@page cargofit-workbench-draft {@top-center {content:${JSON.stringify(exportLabels(locale).warning)};direction:${locale==="ar"?"rtl":"ltr"};}}`;
}

const spreadsheets={
 zh:["箱号","品名","箱数","外箱尺寸","净重","毛重","单箱","合计","柜号","封条号","发票号","净重未录入，签发前实测","外箱体积不含托盘与围护包络","其他已计入载重","托盘自重","实际托盘数","项目","数值","整票毛重","已装含包装包络","体积","客户","目的港"],
 "zh-TW":["箱號","品名","箱數","外箱尺寸","淨重","毛重","單箱","合計","櫃號","封條號","發票號","未填淨重，簽發前須實測","外箱體積不含棧板與圍護包絡","其他已計入載重","棧板自重","實際棧板數","項目","數值","整票毛重","已裝含包裝包絡","體積","客戶","目的港"],
 en:["Carton No.","Description","Cartons","Carton size","Net weight","Gross weight","Per carton","Total","Container No.","Seal No.","Invoice No.","Net weight is missing; measure before issuing","Carton volume excludes pallets and protective packaging","Other recorded loading mass","Pallet tare","Actual pallet count","Item","Value","Shipment gross weight","Loaded envelope including packaging","Volume","Customer","Destination"],
 de:["Karton-Nr.","Beschreibung","Kartons","Kartonmaße","Nettogewicht","Bruttogewicht","Je Karton","Summe","Container-Nr.","Plomben-Nr.","Rechnungs-Nr.","Nettogewicht fehlt; vor Freigabe wiegen","Kartonvolumen ohne Paletten und Schutzverpackung","Sonstige erfasste Ladungsmasse","Paletten-Eigengewicht","Tatsächliche Palettenzahl","Position","Wert","Bruttogewicht der Sendung","Beladenes Hüllvolumen mit Verpackung","Volumen","Kunde","Bestimmungsort"],
 fr:["N° de carton","Description","Cartons","Dimensions du carton","Poids net","Poids brut","Par carton","Total","N° du conteneur","N° de scellé","N° de facture","Poids net non renseigné : peser avant émission","Le volume des cartons exclut les palettes et les protections","Autre masse de chargement enregistrée","Tare des palettes","Nombre réel de palettes","Élément","Valeur","Poids brut de l’expédition","Volume chargé avec emballage","Volume","Client","Destination"],
 es:["N.º de caja","Descripción","Cajas","Dimensiones de la caja","Peso neto","Peso bruto","Por caja","Total","N.º de contenedor","N.º de precinto","N.º de factura","Falta el peso neto; pesar antes de emitir","El volumen de las cajas excluye palés y protecciones","Otra masa de carga registrada","Tara de los palés","Cantidad real de palés","Concepto","Valor","Peso bruto del envío","Volumen cargado con embalaje","Volumen","Cliente","Destino"],
 pt:["N.º da caixa","Descrição","Caixas","Dimensões da caixa","Peso líquido","Peso bruto","Por caixa","Total","N.º do contêiner","N.º do lacre","N.º da fatura","Peso líquido ausente; pese antes de emitir","O volume das caixas não inclui paletes nem proteções","Outra massa de carga registrada","Tara dos paletes","Quantidade real de paletes","Item","Valor","Peso bruto da remessa","Volume carregado com embalagem","Volume","Cliente","Destino"],
 ja:["箱番号","品名","箱数","外箱寸法","正味重量","総重量","1箱あたり","合計","コンテナ番号","封印番号","請求書番号","正味重量未入力。発行前に測定してください","外箱容積にパレットや保護材は含みません","その他の計上済み積載質量","パレット自重","実際のパレット数","項目","値","出荷総重量","包装を含む積載外形容積","容積","顧客","仕向地"],
 ko:["상자 번호","품명","상자 수","외부 상자 크기","순중량","총중량","상자당","합계","컨테이너 번호","봉인 번호","송장 번호","순중량 미입력: 발행 전에 측정하세요","상자 부피에는 팔레트와 보호 포장이 포함되지 않습니다","기타 기록된 적재 질량","팔레트 자체 중량","실제 팔레트 수","항목","값","선적 총중량","포장을 포함한 적재 외형 부피","부피","고객","목적지"],
 ar:["رقم الصندوق","الوصف","الصناديق","أبعاد الصندوق","الوزن الصافي","الوزن الإجمالي","لكل صندوق","المجموع","رقم الحاوية","رقم الختم","رقم الفاتورة","الوزن الصافي غير مسجل؛ زنه قبل الإصدار","حجم الصناديق لا يشمل المنصات ومواد الحماية","كتلة تحميل أخرى مسجلة","الوزن الفارغ للمنصات","عدد المنصات الفعلي","البند","القيمة","الوزن الإجمالي للشحنة","حجم التحميل مع التغليف","الحجم","العميل","الوجهة"],
 ru:["Номер коробки","Описание","Коробки","Размеры коробки","Масса нетто","Масса брутто","На коробку","Итого","Номер контейнера","Номер пломбы","Номер счёта","Масса нетто не указана; взвесьте перед выпуском","Объём коробок не включает поддоны и защитную упаковку","Другая учтённая масса груза","Масса пустых поддонов","Фактическое число поддонов","Позиция","Значение","Масса брутто отправления","Объём загрузки с упаковкой","Объём","Клиент","Пункт назначения"],
 it:["N. del collo","Descrizione","Colli","Dimensioni del collo","Peso netto","Peso lordo","Per collo","Totale","N. del container","N. del sigillo","N. della fattura","Peso netto mancante: pesare prima dell’emissione","Il volume dei colli esclude pallet e protezioni","Altra massa di carico registrata","Tara dei pallet","Numero effettivo di pallet","Voce","Valore","Peso lordo della spedizione","Volume caricato con imballaggio","Volume","Cliente","Destinazione"],
 pl:["Nr kartonu","Opis","Kartony","Wymiary kartonu","Masa netto","Masa brutto","Na karton","Suma","Nr kontenera","Nr plomby","Nr faktury","Nie podano masy netto; zważyć przed wydaniem","Objętość kartonów nie obejmuje palet ani zabezpieczeń","Inna zarejestrowana masa ładunku","Tara palet","Rzeczywista liczba palet","Pozycja","Wartość","Masa brutto przesyłki","Objętość ładunku z opakowaniem","Objętość","Klient","Miejsce docelowe"],
 nl:["Doosnummer","Omschrijving","Dozen","Doosafmetingen","Nettogewicht","Brutogewicht","Per doos","Totaal","Containernummer","Zegelnummer","Factuurnummer","Nettogewicht ontbreekt; weeg vóór vrijgave","Het doosvolume is exclusief pallets en beschermmateriaal","Andere geregistreerde ladingmassa","Eigen gewicht van pallets","Werkelijk aantal pallets","Item","Waarde","Brutogewicht van zending","Geladen volume inclusief verpakking","Volume","Klant","Bestemming"],
} as const;

const cartonGrossWeight:Record<UiLanguage,string>={
  zh:"外箱总毛重","zh-TW":"外箱總毛重",en:"Total gross weight of cartons",
  de:"Gesamtbruttogewicht der Kartons",fr:"Poids brut total des cartons",
  es:"Peso bruto total de las cajas",pt:"Peso bruto total das caixas",
  ja:"外装箱の総重量合計",ko:"외부 상자 총중량 합계",ar:"إجمالي الوزن القائم للصناديق",
  ru:"Суммарная масса брутто коробок",it:"Peso lordo totale dei colli",
  pl:"Łączna masa brutto kartonów",nl:"Totaal brutogewicht van de dozen",
};

export function spreadsheetExportLabels(locale:UiLanguage){
  const [carton,name,quantity,size,net,gross,unit,total,container,seal,invoice,netNote,volumeNote,other,palletTare,palletCount,item,value,shipment,envelope,volume,customer,destination]=spreadsheets[locale];
  return {carton,name,quantity,size,net,gross,cartonGross:cartonGrossWeight[locale],unit,total,container,seal,invoice,netNote,volumeNote,other,palletTare,palletCount,item,value,shipment,envelope,volume,customer,destination};
}

const guide={
 zh:["俯视图","侧视图","箱门图","页","仅打托，不装柜；XYZ 是三维查看坐标。","按完整托盘入柜；指定散箱按独立柜内坐标装入。","先装柜内，再向柜门推进；下层支撑先于上层箱。","尺寸、门洞、包装承重与现场操作请按当前输入核对。"],
 "zh-TW":["俯視圖","側視圖","櫃門視圖","頁","僅打托，不裝櫃；XYZ 是三維檢視座標。","以整托入櫃；指定散箱按獨立的櫃內座標裝入。","先裝櫃內，再向櫃門推進；先裝下層支撐，再裝上層箱。","請依目前輸入核對尺寸、門洞、包裝承重與現場操作。"],
 en:["Top view","Side view","Door view","Page","Pallets only; XYZ coordinates are for inspection, not vehicle loading.","Load complete units; reserved loose cargo follows its own vehicle coordinates.","Load the nose first, then advance toward the door. Load supports before upper cargo.","Confirm dimensions, door clearance, packaging strength and handling against entered rules."],
 de:["Draufsicht","Seitenansicht","Türansicht","Seite","Nur Palettierung; XYZ-Koordinaten dienen der Kontrolle, nicht der Fahrzeugbeladung.","Ladeeinheiten vollständig einladen. Vorgesehene lose Kartons haben eigene Fahrzeugkoordinaten.","Vorn im Laderaum beginnen und zur Tür vorarbeiten. Untere Stützen vor oberen Kartons laden.","Maße, Türöffnung, Verpackungsfestigkeit und Handhabung mit den Eingaben abgleichen."],
 fr:["Vue de dessus","Vue latérale","Vue côté porte","Page","Palettisation seule : les coordonnées XYZ servent au contrôle, pas au chargement du véhicule.","Charger les unités complètes. Les colis en vrac réservés ont leurs propres coordonnées dans le véhicule.","Commencer au fond, puis avancer vers la porte. Charger les supports avant les colis supérieurs.","Vérifier dimensions, passage de porte, résistance des emballages et manutention selon la saisie."],
 es:["Vista superior","Vista lateral","Vista desde la puerta","Página","Solo paletización: las coordenadas XYZ son para inspección, no para cargar el vehículo.","Cargar las unidades completas. Las cajas sueltas reservadas tienen sus propias coordenadas.","Empezar al fondo y avanzar hacia la puerta. Cargar los apoyos antes que las cajas superiores.","Comprobar dimensiones, abertura de puerta, resistencia del embalaje y manipulación según los datos ingresados."],
 pt:["Vista superior","Vista lateral","Vista da porta","Página","Somente paletização: as coordenadas XYZ servem para inspeção, não para carregar o veículo.","Carregue as unidades completas. As caixas soltas reservadas têm coordenadas próprias no veículo.","Comece no fundo e avance para a porta. Carregue os apoios antes das caixas superiores.","Confira dimensões, abertura da porta, resistência da embalagem e manuseio conforme os dados inseridos."],
 ja:["上面図","側面図","扉側の図","ページ","パレット組みのみ。XYZ座標は確認用で、車両への積載には使いません。","パレット単位で積載し、指定のバラ荷は車内の個別座標に従って積みます。","奥から扉へ順に積載し、下の支持物を上段の荷物より先に積みます。","入力した寸法、扉の有効開口、包装強度、荷役条件を現場で確認してください。"],
 ko:["평면도","측면도","도어 쪽 보기","페이지","팔레트 구성 전용입니다. XYZ 좌표는 검사에만 쓰고 차량 적재에는 사용하지 않습니다.","완성된 팔레트 단위로 적재하고, 지정된 낱상자는 차량 내부의 개별 좌표를 따릅니다.","안쪽부터 도어 방향으로 적재합니다. 아래쪽 지지물을 위쪽 상자보다 먼저 놓습니다.","치수, 도어 개구부, 포장 강도와 현장 취급을 입력 조건과 대조하세요."],
 ar:["منظر علوي","منظر جانبي","منظر من جهة الباب","صفحة","ترتيب منصات فقط. إحداثيات XYZ للفحص وليست لتحميل المركبة.","حمّل الوحدات كاملة. اتبع الإحداثيات الخاصة بالصناديق السائبة المخصصة.","ابدأ من العمق وتقدّم نحو الباب. حمّل الدعامات قبل الصناديق العلوية.","تحقق من الأبعاد وفتحة الباب وقوة التغليف وطريقة المناولة وفق البيانات المدخلة."],
 ru:["Вид сверху","Вид сбоку","Вид со стороны дверей","Страница","Только укладка на поддоны. Координаты XYZ предназначены для контроля, а не для загрузки транспорта.","Загружайте полные грузовые единицы. У отдельных коробок имеются свои координаты в транспорте.","Начинайте в глубине, продвигайтесь к дверям. Укладывайте опоры раньше верхних коробок.","Сверьте размеры, дверной проём, прочность упаковки и порядок работ с введёнными данными."],
 it:["Vista dall’alto","Vista laterale","Vista dalla porta","Pagina","Solo pallettizzazione. Le coordinate XYZ servono al controllo, non al carico del veicolo.","Caricare le unità complete. I colli sfusi riservati seguono le proprie coordinate nel veicolo.","Iniziare dal fondo e procedere verso la porta. Caricare i sostegni prima dei colli superiori.","Verificare dimensioni, luce della porta, resistenza degli imballaggi e movimentazione con i dati inseriti."],
 pl:["Widok z góry","Widok z boku","Widok od drzwi","Strona","Tylko paletyzacja. Współrzędne XYZ służą do sprawdzenia, nie do załadunku pojazdu.","Ładuj kompletne jednostki. Zarezerwowane luźne kartony mają osobne współrzędne w pojeździe.","Zacznij od głębi i posuwaj się w stronę drzwi. Wkładaj podpory przed górnymi kartonami.","Sprawdź wymiary, otwór drzwiowy, wytrzymałość opakowań i sposób obsługi według wprowadzonych danych."],
 nl:["Bovenaanzicht","Zijaanzicht","Aanzicht vanaf de deur","Pagina","Alleen palletiseren. XYZ-coördinaten zijn voor inspectie, niet voor voertuigbelading.","Laad complete eenheden. Aangewezen losse dozen hebben eigen coördinaten in het voertuig.","Begin diep in de laadruimte en werk naar de deur. Plaats steunen vóór de bovenste dozen.","Controleer maten, deuropening, sterkte van verpakkingen en werkwijze aan de hand van de invoer."],
} as const;

export function pdfGuideLabels(locale:UiLanguage){
  const [top,side,door,page,palletOnly,palletized,direct,checkInputs]=guide[locale];
  return {top,side,door,page,palletOnly,palletized,direct,checkInputs};
}

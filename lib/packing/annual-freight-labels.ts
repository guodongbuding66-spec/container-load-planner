import type { UiLanguage } from "./ui-locales";

const keys = [
  "tab", "title", "scope", "unit", "choose", "cartons", "sets", "currency", "annual", "original",
  "revised", "perContainer", "rate", "useCurrent", "source", "missing", "required", "cost", "difference",
  "higher", "lower", "unchanged", "badRate", "unitReset", "currencyReset", "enterprise",
] as const;
type Label = (typeof keys)[number];
type FixedLabels<K extends readonly unknown[]> = { [I in keyof K]: string };
const localeText: Record<UiLanguage, FixedLabels<typeof keys>> = {
  zh: [
    "年度运费对比", "年度整柜运费对比", "仅比较同一年度出货量的整柜运费，余量也按一整柜计。不含包材、投资或附加费；不是承运人报价、投资回报或出货放行。",
    "出货计量单位", "请选择", "箱", "完整套", "报价币种", "年度出货量", "原方案", "新方案", "每柜数量", "每柜运费",
    "将当前方案箱数填入新方案", "仅复制当前计算方案的已装箱数，不代表最大容量或现场确认。套数必须手动填写。",
    "填齐两方案、年度出货量、单位和币种才会计算。", "年度需柜数", "年度运费", "运费差额（原方案减新方案）", "新方案运费更高", "新方案运费更低", "两方案运费相同",
    "请输入非负金额，整数最多 12 位，小数最多 2 位，不用千位分隔符。", "切换箱／套会清空所有数量。", "切换币种会清空两项费率，不进行汇率换算。", "切换角色：企业管理",
  ],
  "zh-TW": [
    "年度運費比較", "年度整櫃運費比較", "僅比較同一年度出貨量的整櫃運費，剩餘數量也按一整櫃計。不含包材、投資或附加費；不是承運人報價、投資回報或出貨放行。",
    "出貨計量單位", "請選擇", "箱", "完整套", "報價幣別", "年度出貨量", "原方案", "新方案", "每櫃數量", "每櫃運費",
    "將目前方案箱數填入新方案", "只複製目前計算方案的已裝箱數，不代表最高容量或現場確認。套數須手動填寫。",
    "請填妥兩個方案、年度出貨量、單位及幣別後再計算。", "年度所需櫃數", "年度運費", "運費差額（原方案減新方案）", "新方案運費較高", "新方案運費較低", "兩方案運費相同",
    "請輸入非負金額，整數最多 12 位、小數最多 2 位，不使用千位分隔符號。", "切換箱／套會清除所有數量。", "更改幣別會清除兩項費率，不會換算匯率。", "切換角色：企業管理",
  ],
  en: [
    "Annual freight comparison", "Annual full-container freight comparison", "Compares freight for the same annual quantity. A partly filled container counts as a full one. Excludes packaging, investment and surcharges; not a carrier quote, ROI or shipping approval.",
    "Shipment count unit", "Select", "Cartons", "Complete sets", "Quote currency", "Annual shipment quantity", "Original plan", "Revised plan", "Quantity per container", "Freight per container",
    "Copy current carton count to revised plan", "Copies only the loaded cartons in the current calculated plan. It is not maximum capacity or field approval. Enter complete sets manually.",
    "Enter both plans, annual quantity, count unit and currency to calculate.", "Containers needed per year", "Annual freight", "Freight difference (original minus revised)", "Revised plan costs more", "Revised plan costs less", "Both plans cost the same",
    "Enter a non-negative amount: at most 12 digits before and 2 after the decimal separator, with no grouping.", "Switching cartons or sets clears all quantities.", "Changing currency clears both rates; no exchange rate is applied.", "Role: Enterprise Management",
  ],
  de: [
    "Jahresfracht vergleichen", "Jährliche Frachtkosten für volle Container vergleichen", "Vergleicht die Frachtkosten für dieselbe Jahresmenge. Auch ein teilweise gefüllter Container zählt als voller Container. Ohne Verpackung, Investitionen oder Zuschläge; kein Frachtangebot, keine Renditeberechnung und keine Versandfreigabe.",
    "Mengeneinheit", "Auswählen", "Kartons", "Vollständige Sets", "Angebotswährung", "Jährliche Versandmenge", "Bisheriger Plan", "Neuer Plan", "Menge je Container", "Fracht je Container",
    "Aktuelle Kartonanzahl in den neuen Plan übernehmen", "Übernimmt nur die Zahl der im berechneten Plan geladenen Kartons. Das ist keine Maximalkapazität oder Freigabe vor Ort. Vollständige Sets bitte manuell eingeben.",
    "Zum Berechnen beide Pläne, Jahresmenge, Mengeneinheit und Währung angeben.", "Containerbedarf pro Jahr", "Jährliche Frachtkosten", "Frachtdifferenz (bisheriger minus neuer Plan)", "Neuer Plan ist teurer", "Neuer Plan ist günstiger", "Beide Pläne kosten gleich viel",
    "Betrag ab null eingeben: maximal 12 Stellen vor und 2 nach dem Komma, ohne Tausendertrennzeichen.", "Beim Wechsel zwischen Kartons und Sets werden alle Mengen gelöscht.", "Ein Währungswechsel löscht beide Frachtraten; es erfolgt keine Umrechnung.", "Rolle: Unternehmensleitung",
  ],
  fr: [
    "Comparer le fret annuel", "Comparaison du fret annuel en conteneurs complets", "Compare le fret pour un même volume annuel. Un conteneur partiellement rempli compte pour un conteneur entier. Hors emballage, investissement et suppléments ; ni devis du transporteur, ni retour sur investissement, ni autorisation d’expédition.",
    "Unité de comptage", "Sélectionner", "Cartons", "Ensembles complets", "Devise du devis", "Quantité annuelle expédiée", "Plan initial", "Nouveau plan", "Quantité par conteneur", "Fret par conteneur",
    "Copier le nombre actuel de cartons dans le nouveau plan", "Copie uniquement les cartons chargés dans le plan calculé. Ce n’est ni la capacité maximale ni une validation sur site. Saisissez les ensembles complets manuellement.",
    "Renseignez les deux plans, la quantité annuelle, l’unité et la devise pour calculer.", "Conteneurs nécessaires par an", "Fret annuel", "Écart de fret (initial moins nouveau)", "Le nouveau plan coûte plus cher", "Le nouveau plan coûte moins cher", "Les deux plans ont le même coût",
    "Saisissez un montant positif ou nul : au plus 12 chiffres avant la virgule et 2 après, sans séparateur de milliers.", "Changer entre cartons et ensembles efface toutes les quantités.", "Changer de devise efface les deux tarifs, sans conversion.", "Rôle : direction d’entreprise",
  ],
  es: [
    "Comparar flete anual", "Comparación del flete anual por contenedores completos", "Compara el flete para la misma cantidad anual. Un contenedor parcialmente lleno cuenta como uno completo. No incluye embalaje, inversión ni recargos; no es una cotización del transportista, un cálculo de rentabilidad ni una autorización de envío.",
    "Unidad de recuento", "Seleccionar", "Cajas", "Juegos completos", "Moneda de la cotización", "Cantidad anual enviada", "Plan original", "Plan nuevo", "Cantidad por contenedor", "Flete por contenedor",
    "Copiar las cajas actuales al plan nuevo", "Solo copia las cajas cargadas del plan calculado. No representa capacidad máxima ni aprobación en sitio. Introduzca manualmente los juegos completos.",
    "Indique ambos planes, la cantidad anual, la unidad y la moneda para calcular.", "Contenedores necesarios al año", "Flete anual", "Diferencia de flete (original menos nuevo)", "El plan nuevo es más caro", "El plan nuevo es más barato", "Ambos planes cuestan lo mismo",
    "Introduzca un importe no negativo, con hasta 12 dígitos enteros y 2 decimales, sin separador de miles.", "Cambiar entre cajas y juegos borra todas las cantidades.", "Cambiar la moneda borra ambas tarifas; no se aplica conversión.", "Rol: dirección empresarial",
  ],
  pt: [
    "Comparar frete anual", "Comparação do frete anual por contêineres completos", "Compara o frete da mesma quantidade anual. Um contêiner parcialmente cheio conta como um contêiner inteiro. Exclui embalagem, investimento e sobretaxas; não é cotação da transportadora, retorno do investimento nem autorização de embarque.",
    "Unidade de contagem", "Selecionar", "Caixas", "Conjuntos completos", "Moeda da cotação", "Quantidade anual enviada", "Plano original", "Novo plano", "Quantidade por contêiner", "Frete por contêiner",
    "Copiar o total de caixas atual para o novo plano", "Copia apenas as caixas carregadas no plano calculado. Não indica capacidade máxima nem aprovação no local. Informe os conjuntos completos manualmente.",
    "Informe os dois planos, a quantidade anual, a unidade e a moeda para calcular.", "Contêineres necessários por ano", "Frete anual", "Diferença de frete (original menos novo)", "O novo plano custa mais", "O novo plano custa menos", "Os dois planos têm o mesmo custo",
    "Digite um valor não negativo, com até 12 dígitos inteiros e 2 decimais, sem separador de milhares.", "Alternar entre caixas e conjuntos apaga todas as quantidades.", "Alterar a moeda apaga as duas tarifas; não há conversão.", "Função: gestão empresarial",
  ],
  ja: [
    "年間運賃の比較", "年間のコンテナ単位運賃の比較", "同じ年間出荷数量の運賃を比較します。一部しか積まないコンテナも1本と数えます。梱包費・投資・追加料金は含まず、運送会社の見積もり、投資利益率、出荷承認ではありません。",
    "出荷数量の単位", "選択", "段ボール箱", "完全セット", "見積もり通貨", "年間出荷数量", "従来案", "新案", "コンテナ1本あたりの数量", "コンテナ1本あたりの運賃",
    "現行の箱数を新案に入力", "計算済みの現行案から積載箱数だけをコピーします。最大積載量や現場承認を示すものではありません。セット数は手入力してください。",
    "両案、年間数量、単位と通貨を入力すると計算します。", "年間必要コンテナ数", "年間運賃", "運賃差（従来案 − 新案）", "新案の運賃が高い", "新案の運賃が安い", "両案の運賃は同額",
    "0以上の金額を入力してください。整数部は12桁、小数部は2桁まで。桁区切りは使えません。", "箱とセットを切り替えると、数量がすべて消去されます。", "通貨を変えると両方の運賃が消去されます。為替換算は行いません。", "役割：企業経営",
  ],
  ko: [
    "연간 운임 비교", "연간 컨테이너 단위 운임 비교", "같은 연간 출하량의 운임을 비교합니다. 일부만 채운 컨테이너도 한 대로 계산합니다. 포장비, 투자비, 할증료는 제외하며 운송사 견적, 투자수익률 또는 출하 승인이 아닙니다.",
    "출하 수량 단위", "선택", "상자", "완전한 세트", "견적 통화", "연간 출하량", "기존 계획", "새 계획", "컨테이너당 수량", "컨테이너당 운임",
    "현재 상자 수를 새 계획에 복사", "현재 계산된 적재 계획의 상자 수만 복사합니다. 최대 용량 또는 현장 승인이 아닙니다. 세트 수는 직접 입력하세요.",
    "두 계획, 연간 수량, 단위와 통화를 입력하면 계산합니다.", "연간 필요 컨테이너 수", "연간 운임", "운임 차이(기존 − 새 계획)", "새 계획의 운임이 더 높습니다", "새 계획의 운임이 더 낮습니다", "두 계획의 운임이 같습니다",
    "0 이상의 금액을 입력하세요. 정수부 12자리, 소수부 2자리까지이며 천 단위 구분 기호는 사용할 수 없습니다.", "상자와 세트 간 전환 시 모든 수량을 지웁니다.", "통화를 바꾸면 두 운임이 지워지며 환율은 적용하지 않습니다.", "역할: 기업 관리",
  ],
  ar: [
    "مقارنة الشحن السنوي", "مقارنة أجرة الشحن السنوية بالحاويات الكاملة", "تقارن الأجرة لنفس الكمية السنوية. تُحسب الحاوية غير الممتلئة كحاوية كاملة. لا تشمل التغليف أو الاستثمار أو الرسوم الإضافية، وليست عرضًا من الناقل أو حسابًا للعائد على الاستثمار أو موافقة على الشحن.",
    "وحدة عدّ الشحنة", "اختر", "صناديق كرتونية", "مجموعات كاملة", "عملة عرض السعر", "الكمية السنوية المشحونة", "الخطة الأصلية", "الخطة الجديدة", "الكمية لكل حاوية", "أجرة شحن الحاوية",
    "انسخ عدد الصناديق الحالي إلى الخطة الجديدة", "ينسخ فقط الصناديق المحمّلة في الخطة المحسوبة حاليًا. لا يمثل السعة القصوى أو اعتمادًا ميدانيًا. أدخل عدد المجموعات الكاملة يدويًا.",
    "أدخل بيانات الخطتين والكمية السنوية والوحدة والعملة لبدء الحساب.", "الحاويات اللازمة سنويًا", "أجرة الشحن السنوية", "فرق الأجرة (الأصلية ناقص الجديدة)", "الخطة الجديدة أعلى تكلفة", "الخطة الجديدة أقل تكلفة", "التكلفة متساوية في الخطتين",
    "أدخل مبلغًا غير سالب، حتى ١٢ رقمًا قبل الفاصل العشري ورقمين بعده، من دون فاصل الآلاف.", "يؤدي التبديل بين الصناديق والمجموعات إلى مسح كل الكميات.", "يؤدي تغيير العملة إلى مسح الأجرتين، دون تحويل سعر الصرف.", "الدور: إدارة المؤسسة",
  ],
  ru: [
    "Сравнение годового фрахта", "Сравнение годового фрахта за целые контейнеры", "Сравнивается фрахт для одного и того же годового объёма. Неполный контейнер считается целым. Без упаковки, инвестиций и надбавок; это не предложение перевозчика, расчёт окупаемости или разрешение на отправку.",
    "Единица учёта", "Выберите", "Коробки", "Полные комплекты", "Валюта тарифа", "Годовой объём отправок", "Исходный план", "Новый план", "Количество на контейнер", "Фрахт за контейнер",
    "Скопировать текущее число коробок в новый план", "Копируется только число коробок, загруженных по текущему расчётному плану. Это не максимальная вместимость и не подтверждение на месте. Полные комплекты вводятся вручную.",
    "Для расчёта заполните оба плана, годовой объём, единицу и валюту.", "Контейнеров в год", "Годовая стоимость фрахта", "Разница во фрахте (исходный минус новый)", "Новый план дороже", "Новый план дешевле", "Стоимость двух планов одинакова",
    "Введите неотрицательную сумму: до 12 цифр до десятичной запятой и до 2 после неё, без разделителей тысяч.", "При смене коробок на комплекты или обратно все количества удаляются.", "Смена валюты очищает оба тарифа; конвертация не выполняется.", "Роль: управление предприятием",
  ],
  it: [
    "Confronta il nolo annuo", "Confronto del nolo annuo per container completi", "Confronta il nolo a parità di quantità annua. Un container caricato in parte conta come un container intero. Esclude imballaggi, investimenti e supplementi; non è un preventivo del vettore, un calcolo del rendimento o un’autorizzazione alla spedizione.",
    "Unità di conteggio", "Seleziona", "Scatole", "Set completi", "Valuta del preventivo", "Quantità annua spedita", "Piano originale", "Nuovo piano", "Quantità per container", "Nolo per container",
    "Copia il numero attuale di scatole nel nuovo piano", "Copia soltanto le scatole caricate nel piano calcolato. Non indica capacità massima o conferma sul posto. Inserisci a mano i set completi.",
    "Per il calcolo inserisci entrambi i piani, la quantità annua, l’unità e la valuta.", "Container necessari all’anno", "Nolo annuo", "Differenza di nolo (originale meno nuovo)", "Il nuovo piano costa di più", "Il nuovo piano costa di meno", "I due piani costano lo stesso",
    "Inserisci un importo non negativo: fino a 12 cifre intere e 2 decimali, senza separatore delle migliaia.", "Il passaggio tra scatole e set azzera tutte le quantità.", "Cambiando valuta si cancellano entrambe le tariffe; non si converte la valuta.", "Ruolo: direzione aziendale",
  ],
  pl: [
    "Porównanie rocznego frachtu", "Porównanie rocznego frachtu za pełne kontenery", "Porównanie kosztów przewozu tej samej rocznej ilości. Niepełny kontener liczy się jako cały. Bez opakowań, inwestycji i dopłat; nie jest to oferta przewoźnika, wyliczenie zwrotu z inwestycji ani zgoda na wysyłkę.",
    "Jednostka rozliczenia ilości", "Wybierz", "Kartony", "Kompletne zestawy", "Waluta wyceny", "Roczna wielkość wysyłek", "Plan pierwotny", "Nowy plan", "Ilość na kontener", "Fracht za kontener",
    "Skopiuj bieżącą liczbę kartonów do nowego planu", "Kopiowana jest tylko liczba kartonów z bieżącego, obliczonego planu załadunku. To nie jest maksymalna pojemność ani akceptacja na miejscu. Liczbę pełnych zestawów wpisz ręcznie.",
    "Aby obliczyć wynik, wpisz oba plany, roczną ilość, jednostkę i walutę.", "Liczba kontenerów potrzebnych rocznie", "Roczny fracht", "Różnica we frachcie (pierwotny minus nowy)", "Nowy plan jest droższy", "Nowy plan jest tańszy", "Oba plany kosztują tyle samo",
    "Wpisz kwotę nieujemną: maks. 12 cyfr przed i 2 po przecinku, bez separatora tysięcy.", "Zmiana między kartonami a zestawami usuwa wszystkie ilości.", "Zmiana waluty usuwa obie stawki; nie ma przeliczania kursu.", "Rola: zarządzanie przedsiębiorstwem",
  ],
  nl: [
    "Jaarlijkse vracht vergelijken", "Jaarlijkse vrachtkosten per volle container vergelijken", "Vergelijkt vrachtkosten bij dezelfde jaarhoeveelheid. Een deels gevulde container telt als een hele. Exclusief verpakking, investering en toeslagen; geen offerte van een vervoerder, rendementsberekening of toestemming voor verzending.",
    "Teleenheid", "Kiezen", "Dozen", "Complete sets", "Valuta van de offerte", "Jaarlijkse verzendhoeveelheid", "Oorspronkelijk plan", "Nieuw plan", "Hoeveelheid per container", "Vrachtprijs per container",
    "Kopieer het huidige aantal dozen naar het nieuwe plan", "Kopieert alleen de geladen dozen uit het berekende plan. Dit is geen maximale capaciteit of goedkeuring ter plaatse. Vul complete sets handmatig in.",
    "Vul beide plannen, de jaarhoeveelheid, de eenheid en valuta in om te rekenen.", "Benodigde containers per jaar", "Jaarlijkse vrachtkosten", "Vrachtverschil (oorspronkelijk min nieuw)", "Nieuw plan kost meer", "Nieuw plan kost minder", "Beide plannen kosten evenveel",
    "Voer een niet-negatief bedrag in: maximaal 12 cijfers vóór en 2 na de komma, zonder scheidingsteken voor duizendtallen.", "Bij wisselen tussen dozen en sets worden alle hoeveelheden gewist.", "Bij een valutawijziging worden beide tarieven gewist; er wordt niets omgerekend.", "Rol: bedrijfsleiding",
  ],
};

export function freightLabel(language: UiLanguage, key: Label) {
  return localeText[language][keys.indexOf(key)];
}

export const ANNUAL_FREIGHT_LABEL_KEYS = keys;

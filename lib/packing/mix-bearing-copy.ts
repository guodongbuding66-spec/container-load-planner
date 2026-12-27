import type {UiLanguage} from "./ui-locales";

// Only imported with the step 8 editor. A missing test result never means zero.
export const mixBearingHint:Record<UiLanguage,string>={
  zh:"每箱允许上压请填实测允许值。0 禁止上压，留空沿用原单，缺值待核验。原单限额只能调低。批量粘贴请加表头，单列上压限重 (kg)。",
  "zh-TW":"請填每箱實測容許上壓。0 禁止上壓，留空沿用原訂單，無資料時需確認。原限額只能調低。批次貼上請加標題列，另列上壓限重 (kg)。",
  en:"Enter the tested allowable load on each carton. Zero forbids loading on top. Blank keeps the order limit or leaves it unverified. Existing limits can only decrease. When pasting, include headers and a separate Top load (kg) column.",
  de:"Geprüfte zulässige Auflast je Karton eingeben. 0 verbietet Auflast. Leer übernimmt den Auftragswert oder bleibt ungeprüft. Bestehende Grenzwerte lassen sich nur senken. Beim Einfügen Kopfzeile und eigene Spalte Auflast (kg) verwenden.",
  fr:"Indiquez la charge admissible vérifiée par carton. 0 interdit toute charge dessus. Une case vide conserve la limite initiale ou reste à vérifier. La limite peut seulement être abaissée. Collez les en-têtes avec une colonne Charge supérieure (kg).",
  es:"Indique la carga superior admisible ensayada por caja. 0 impide cargar encima. En blanco se conserva el límite del pedido o queda sin verificar. Solo puede reducirse. Pegue los encabezados con una columna Carga superior (kg).",
  pt:"Informe a carga superior admissível testada por caixa. 0 proíbe carga sobre a caixa. Em branco, mantém o limite do pedido ou fica sem verificação. O limite só pode diminuir. Cole os cabeçalhos com uma coluna Carga superior (kg).",
  ja:"試験で確認した箱ごとの許容上載荷重を入力します。0 は上積み禁止、空欄は注文値を引き継ぎ、値がなければ未確認です。上限は引き下げのみ可能です。貼り付け時は見出し行に上載荷重 (kg) 列を追加してください。",
  ko:"상자별 시험으로 확인한 허용 상부 하중을 입력하세요. 0은 위에 적재 금지입니다. 비워 두면 주문 한도를 유지하고 값이 없으면 미검증으로 남습니다. 기존 한도는 낮출 수만 있습니다. 붙여넣을 때 머리글과 상부 하중 (kg) 열을 포함하세요.",
  ar:"أدخل الحمل العلوي المسموح به لكل صندوق وفق الاختبار. الصفر يمنع التحميل فوقه. اترك الحقل فارغًا لاعتماد حد الطلب أو إبقائه دون تحقق إن لم يُحدّد. يمكن خفض الحد فقط. عند اللصق أدرج صف العناوين وعمود الحمل العلوي (kg).",
  ru:"Укажите допустимую по испытаниям нагрузку сверху на коробку. 0 запрещает груз сверху. Пустое поле сохраняет лимит заказа, без данных нужна проверка. Лимит можно только снизить. Вставляйте таблицу с заголовками и столбцом «Верхняя нагрузка (kg)».",
  it:"Indicare il carico superiore ammissibile verificato per collo. 0 vieta carichi sopra. Lasciare vuoto per mantenere il limite dell’ordine o lo stato non verificato. Il limite può solo diminuire. Incollare le intestazioni con la colonna Carico superiore (kg).",
  pl:"Podaj potwierdzone w badaniu dopuszczalne obciążenie kartonu od góry. 0 zabrania obciążania. Puste pole zachowuje limit zamówienia lub oznacza brak weryfikacji. Limit można tylko obniżyć. Wklej nagłówki z kolumną Obciążenie od góry (kg).",
  nl:"Vul de geteste toelaatbare bovenbelasting per doos in. 0 verbiedt belasting van bovenaf. Leeg behoudt de orderlimiet of blijft ongecontroleerd. Een bestaande limiet kan alleen omlaag. Plak de kolomkoppen met een aparte kolom Bovenbelasting (kg).",
};

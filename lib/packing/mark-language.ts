import type { UiLanguage } from "./ui-registry";

type Labels = readonly [
  title: string, row: string, carton: string, order: string,
  header: string, empty: string, duplicate: string, columns: string,
  quotes: string, token: string, unknown: string, required: string,
  limit: string, failed: string,
];

// The worker and saved projects use stable field names. Translate only
// generated labels and diagnostics, never values supplied by the customer.
const copy: Record<UiLanguage, Labels> = {
  zh: [
    "运输唛头", "行", "箱号", "采购单号",
    "请提供表头和至少一行数据。", "列名不能为空。", "列名重复", "应有 {0} 列，实际 {1} 列。",
    "请检查字段的引号。", "请检查模板变量及其括号。", "表头中找不到变量", "缺少必填值",
    "超过上限，请拆分数据或缩短内容", "无法解析数据，请检查表格和模板。",
  ],
  "zh-TW": [
    "運輸嘜頭", "列", "箱號", "採購單號",
    "請提供標題列和至少一列資料。", "欄名不得空白。", "欄名重複", "應有 {0} 欄，實際有 {1} 欄。",
    "請檢查欄位的引號。", "請檢查範本變數及其括號。", "標題列中找不到變數", "缺少必填值",
    "超過上限，請分批處理或縮短內容", "無法解析資料，請檢查表格和範本。",
  ],
  en: [
    "Shipping marks", "Row", "Carton no.", "Purchase order",
    "Provide a header and at least one data row.", "A column name is empty.", "Duplicate column name", "Expected {0} columns, found {1}.",
    "Check the quotation marks in this field.", "Check template variables and braces.", "Variable missing from the header", "Required value missing",
    "Limit exceeded. Split the data or shorten the content", "Could not read the data. Check the table and template.",
  ],
  de: [
    "Versandmarkierungen", "Zeile", "Kartonnr.", "Bestellnummer",
    "Eine Kopfzeile und mindestens eine Datenzeile sind erforderlich.", "Ein Spaltenname fehlt.", "Doppelter Spaltenname", "Erwartet wurden {0} Spalten, gefunden wurden {1}.",
    "Prüfen Sie die Anführungszeichen im Feld.", "Prüfen Sie die Vorlagenvariablen und Klammern.", "Variable fehlt in der Kopfzeile", "Pflichtwert fehlt",
    "Grenze überschritten. Teilen Sie die Daten auf oder kürzen Sie den Inhalt", "Daten nicht lesbar. Prüfen Sie Tabelle und Vorlage.",
  ],
  fr: [
    "Marques d’expédition", "Ligne", "N° de colis", "N° de commande",
    "Ajoutez un en-tête et au moins une ligne de données.", "Un nom de colonne est vide.", "Nom de colonne en double", "{0} colonnes attendues, {1} trouvées.",
    "Vérifiez les guillemets du champ.", "Vérifiez les variables et les accolades du modèle.", "Variable absente de l’en-tête", "Valeur obligatoire manquante",
    "Limite dépassée. Scindez les données ou réduisez le contenu", "Lecture impossible. Vérifiez le tableau et le modèle.",
  ],
  es: [
    "Marcas de envío", "Fila", "N.º de caja", "N.º de pedido",
    "Incluya un encabezado y al menos una fila de datos.", "Falta un nombre de columna.", "Nombre de columna duplicado", "Se esperaban {0} columnas y se encontraron {1}.",
    "Revise las comillas del campo.", "Revise las variables y las llaves de la plantilla.", "Variable ausente del encabezado", "Falta un valor obligatorio",
    "Se supera el límite. Divida los datos o acorte el contenido", "No se pudieron leer los datos. Revise la tabla y la plantilla.",
  ],
  pt: [
    "Marcas de expedição", "Linha", "N.º da caixa", "N.º do pedido",
    "Inclua um cabeçalho e pelo menos uma linha de dados.", "Falta um nome de coluna.", "Nome de coluna duplicado", "Eram esperadas {0} colunas, mas foram encontradas {1}.",
    "Verifique as aspas do campo.", "Verifique as variáveis e as chaves do modelo.", "Variável ausente do cabeçalho", "Falta um valor obrigatório",
    "Limite excedido. Divida os dados ou reduza o conteúdo", "Não foi possível ler os dados. Verifique a tabela e o modelo.",
  ],
  ja: [
    "荷印", "行", "箱番号", "発注番号",
    "見出し行と少なくとも 1 行のデータが必要です。", "列名が空です。", "列名が重複しています", "{0} 列のはずが {1} 列あります。",
    "項目の引用符を確認してください。", "テンプレートの変数と波括弧を確認してください。", "見出しに変数がありません", "必須の値がありません",
    "上限を超えています。データを分割するか、内容を短くしてください", "データを読み取れません。表とテンプレートを確認してください。",
  ],
  ko: [
    "화인", "행", "상자 번호", "발주 번호",
    "머리글과 데이터 행이 하나 이상 필요합니다.", "열 이름이 비어 있습니다.", "중복된 열 이름", "{0}개 열이 필요하지만 실제로는 {1}개입니다.",
    "필드의 따옴표를 확인하세요.", "서식의 변수와 중괄호를 확인하세요.", "머리글에 없는 변수", "필수 값 누락",
    "한도를 초과했습니다. 데이터를 나누거나 내용을 줄이세요", "데이터를 읽을 수 없습니다. 표와 서식을 확인하세요.",
  ],
  ar: [
    "علامات الشحن", "الصف", "رقم الصندوق", "رقم أمر الشراء",
    "أضف صف العناوين وصف بيانات واحدًا على الأقل.", "اسم أحد الأعمدة فارغ.", "اسم عمود مكرر", "عدد الأعمدة المتوقع {0} والفعلي {1}.",
    "تحقق من علامات الاقتباس في الحقل.", "تحقق من متغيرات القالب والأقواس المعقوفة.", "متغير غير موجود في صف العناوين", "قيمة مطلوبة مفقودة",
    "تم تجاوز الحد. قسّم البيانات أو اختصر المحتوى", "تعذّرت قراءة البيانات. تحقق من الجدول والقالب.",
  ],
  ru: [
    "Транспортная маркировка", "Строка", "№ коробки", "№ заказа",
    "Добавьте заголовок и хотя бы одну строку данных.", "Не указано имя столбца.", "Повторяющееся имя столбца", "Ожидалось столбцов: {0}, найдено: {1}.",
    "Проверьте кавычки в поле.", "Проверьте переменные и фигурные скобки в шаблоне.", "В заголовке нет переменной", "Нет обязательного значения",
    "Превышен лимит. Разделите данные или сократите содержимое", "Не удалось прочитать данные. Проверьте таблицу и шаблон.",
  ],
  it: [
    "Contrassegni di spedizione", "Riga", "N. collo", "N. ordine",
    "Inserire l’intestazione e almeno una riga di dati.", "Manca il nome di una colonna.", "Nome di colonna duplicato", "Colonne previste: {0}, trovate: {1}.",
    "Verificare le virgolette nel campo.", "Verificare le variabili e le parentesi graffe del modello.", "Variabile assente dall’intestazione", "Valore obbligatorio mancante",
    "Limite superato. Dividere i dati o abbreviare il contenuto", "Impossibile leggere i dati. Verificare la tabella e il modello.",
  ],
  pl: [
    "Oznaczenia wysyłkowe", "Wiersz", "Nr kartonu", "Nr zamówienia",
    "Dodaj nagłówek i co najmniej jeden wiersz danych.", "Brak nazwy kolumny.", "Powtórzona nazwa kolumny", "Oczekiwano {0} kolumn, znaleziono {1}.",
    "Sprawdź cudzysłowy w polu.", "Sprawdź zmienne i nawiasy klamrowe w szablonie.", "Brak zmiennej w nagłówku", "Brak wymaganej wartości",
    "Przekroczono limit. Podziel dane lub skróć treść", "Nie można odczytać danych. Sprawdź tabelę i szablon.",
  ],
  nl: [
    "Verzendmarkeringen", "Rij", "Doosnr.", "Bestelnr.",
    "Voeg een kopregel en minstens één gegevensrij toe.", "Een kolomnaam ontbreekt.", "Dubbele kolomnaam", "{0} kolommen verwacht, {1} gevonden.",
    "Controleer de aanhalingstekens in het veld.", "Controleer de variabelen en accolades van de sjabloon.", "Variabele ontbreekt in de kopregel", "Verplichte waarde ontbreekt",
    "Limiet overschreden. Splits de gegevens of verkort de inhoud", "De gegevens kunnen niet worden gelezen. Controleer de tabel en sjabloon.",
  ],
};

export function markLanguage(language: UiLanguage) {
  const [title, row, carton, order, header, empty, duplicate, columns, quotes, token, unknown, required, limit, failed] = copy[language];
  function diagnostic(message: string) {
    const count = /^Expected (\d+) columns, got (\d+)/.exec(message);
    if (count) return columns.replace("{0}", count[1]).replace("{1}", count[2]);
    const name = /^Duplicate column header: "([\s\S]*)"$/.exec(message);
    if (name) return duplicate + " · " + name[1];
    const key = /^(Unknown template variable|Missing required value for) "(\{\{.*?\}\})"/.exec(message);
    if (key) return (key[1].startsWith("Unknown") ? unknown : required) + " · " + key[2];
    if (message.startsWith("Need a header")) return header;
    if (message.startsWith("Empty column")) return empty;
    if (/^(Invalid character|Unclosed quoted|Unescaped quote)/.test(message)) return quotes;
    if (/template token/.test(message)) return token;
    if (/exceed|limit/.test(message)) {
      const threshold = /[\d,.]+\s*(?:MiB|KiB)/.exec(message)?.[0]
        ?? /maximum limit of (\d+)/.exec(message)?.[1] ?? (/^(Column header|Column ")/.test(message) ? "64 KiB" : undefined);
      return threshold ? limit + " · " + threshold : limit;
    }
    return failed;
  }
  return { title, row, carton, order, diagnostic };
}

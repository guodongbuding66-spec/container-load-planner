import { toKilograms, toMillimeters, type LengthUnit, type WeightUnit } from "./units";
import type { ProductInput } from "./types";
import { EMPTY_ORDER_LINE } from "./order-lines";
import {parseCsvRecords, MAX_CSV_BYTES, MAX_CSV_ROWS} from "./csv";

export interface SmartImportRow {
  rowIndex: number;
  sku: string;
  name: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  weightKg: number;
  maxTopLoadKg?: number;
  quantity: number;
  autoQuantity?: boolean;
  customer?: string;
  destination?: string;
  unloadStop?: number;
  errors: string[];
}

export interface SmartImportResult {
  rows: SmartImportRow[];
  detectedLengthUnit: LengthUnit;
  detectedWeightUnit: WeightUnit;
  unitHint?: "possible_cm" | "possible_in";
  headerMatched: boolean;
  validCount: number;
  errorCount: number;
}

const PALETTE = ["#0F766E", "#2563EB", "#D97706", "#7C3AED", "#DC2626", "#059669", "#0284C7", "#9333EA"];

type FieldKey =
  | "sku"
  | "name"
  | "dims"
  | "length"
  | "width"
  | "height"
  | "weight"
  | "quantity"
  | "customer"
  | "destination"
  | "unloadStop";

// Localized field names are shared by the text and spreadsheet examples.
const aliases = {
  length: "長度|長さ|長|الطول|Länge|largo|longueur|lunghezza|길이|lengte|długość|comprimento|длина",
  width: "寬度|寬|幅|العرض|Breite|ancho|largeur|larghezza|너비|breedte|szerokość|largura|ширина",
  height: "高さ|الارتفاع|Höhe|alto|hauteur|altezza|높이|hoogte|wysokość|altura|высота",
  weight: "單箱毛重|الوزن الإجمالي|Bruttogewicht|peso bruto|poids brut|peso lordo|総重量|총중량|brutogewicht|masa brutto|масса брутто",
  quantity: "箱數|數量|الكمية|Anzahl|cantidad|quantité|quantità|수량|aantal|liczba sztuk|quantidade|количество",
};

const HEADER_RULES: Array<{ key: FieldKey; pattern: RegExp }> = [
  { key: "sku", pattern: /^(sku|item(\s*no\.?|\s*code)?|model|货号|型号|编码|品号|貨號|型號|編碼|品號)$/i },
  { key: "name", pattern: /^(name|product(\s*name)?|description|desc|品名|产品名称|货物名称|產品名稱|貨物名稱|الاسم|Bezeichnung|Nombre|Nom|Nome|품명|Naam|Nazwa|Название)$/i },
  { key: "dims", pattern: /^(size|dim(ension)?s?|l\s*[*x×]\s*w\s*[*x×]\s*h|外箱尺寸|箱规|尺寸|规格|箱規|規格|الأبعاد|Maße|Dimensiones|Dimensioni|寸法|규격|Afmetingen|Wymiary|Dimensões|Размеры)$/i },
  { key: "length", pattern: new RegExp(String.raw`^(l|len(gth)?|长|外箱长|${aliases.length})(\s*\([^)]+\))?$`, "i") },
  { key: "width", pattern: new RegExp(String.raw`^(w|wid(th)?|宽|外箱宽|${aliases.width})(\s*\([^)]+\))?$`, "i") },
  { key: "height", pattern: new RegExp(String.raw`^(h|hei(ght)?|高|外箱高|${aliases.height})(\s*\([^)]+\))?$`, "i") },
  { key: "weight", pattern: new RegExp(String.raw`^(g\.?w\.?|gross(\s*weight)?|wt|weight|毛重|单箱毛重|重量|${aliases.weight})(\s*\([^)]+\))?$`, "i") },
  { key: "quantity", pattern: new RegExp(String.raw`^(qty|quantity|ctns?|cartons?|pcs|boxes|箱数|数量|需求箱数|件数|${aliases.quantity})$`, "i") },
  { key: "customer", pattern: /^(customer|buyer|consignee|client|客户|收货人|买家|客戶|العميل|Kunde|Cliente|顧客|고객|Klant|Klient|Клиент)$/i },
  { key: "destination", pattern: /^(dest(ination)?|port|pod|目的港|目的地|站点)$/i },
  { key: "unloadStop", pattern: /^(stop|unload(\s*stop|\s*order)?|卸货顺序|卸货站点|顺序|卸貨順序|順序|ترتيب التفريغ|Entladereihenfolge|Orden de descarga|Ordre de déchargement|Ordine di scarico|荷下ろし順|하역 순서|Losvolgorde|Kolejność rozładunku|Ordem de descarga|Порядок разгрузки)$/i },
];

export function parseCombinedDimensions(raw: string): { l: number; w: number; h: number; unit?: LengthUnit } | null {
  // Delimit the axes before reading decimal commas in individual measurements.
  const tokens = raw.split((raw.match(/[*x×X\/]/g) ?? []).length === 2 ? /[*x×X\/]/ : /[*x×X\/,]/);
  if (tokens.length !== 3) return null;
  const axes = tokens.map(token => token.trim().match(/^([+-]?\d+(?:[.,]\d+)*)\s*(mm|cm|m|in|ft|"|″)?$/i));
  const [l,w,h] = axes.map(axis => parseNumber(axis?.[1]));
  if (![l,w,h].every(v => Number.isFinite(v) && v > 0)) return null;
  const explicit = axes.flatMap(axis => axis?.[2] ? [/["″]/.test(axis[2]) ? "in" : axis[2].toLowerCase()] : []);
  // Mixed unit axes must be split into explicit columns rather than silently using the last suffix.
  if (new Set(explicit).size > 1) return null;
  return {l,w,h,unit:explicit[0] as LengthUnit | undefined};
}

function detectUnitFromHeaders(headers: string[]): { length: LengthUnit; weight: WeightUnit } {
  const joined = headers.join(" ").toLowerCase();
  let length: LengthUnit = "mm";
  if (/\((in|inch|inches)\)|\binch\b/.test(joined)) length = "in";
  else if (/\(cm\)|\bcm\b/.test(joined)) length = "cm";
  else if (/\(m\)/.test(joined)) length = "m";

  let weight: WeightUnit = "kg";
  if (/\((lb|lbs)\)|\blbs?\b/.test(joined)) weight = "lb";
  return { length, weight };
}

function splitLine(line: string, delimiter: string, preserve = false): string[] {
  if (delimiter === "\t") return line.split("\t").map((c) => preserve ? c : c.trim());
  const result: string[] = [];
  let cur = "";
  let start = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(preserve ? line.slice(start, i) : cur.trim());
      start = i + 1;
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(preserve ? line.slice(start) : cur.trim());
  return result;
}

function smartDelimiter(first: string) {
  if (first.includes("\t")) return "\t";
  if (first.includes("|")) return "|";
  // A semicolon table may also contain decimal commas, including in its first row.
  return first.includes(";") && splitLine(first, ";").length >= 4 ? ";" : ",";
}

function mapSmartColumns(firstCells: string[]) {
  const colMap: Partial<Record<FieldKey, number>> = {};
  firstCells.forEach((cell, idx) => {
    const clean = cell.replace(/^["']|["']$/g, "").trim();
    for (const rule of HEADER_RULES) {
      if (rule.pattern.test(clean) && colMap[rule.key] === undefined) {
        colMap[rule.key] = idx;
        break;
      }
    }
  });
  return colMap;
}

// Parse one token only after CSV/tab/column splitting. For measurements, a single
// "1,234" can mean 1.234 or 1234. Require an unambiguous value instead of guessing.
export function parseNumber(val: string | undefined, integer = false): number {
  if (!val) return NaN;
  const value = val.trim().replace(/\s*(mm|cm|m|in|ft|kg|kgs|lb|lbs|ctns?|pcs|"|″)$/i, "");
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return Number(value);
  if (/^[+-]?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/.test(value)) {
    if (!integer && !value.includes(".") && value.indexOf(",") === value.lastIndexOf(",")) return NaN;
    return Number(value.replaceAll(",", ""));
  }
  if (/^[+-]?(?:\d+|[1-9]\d{0,2}(?:\.\d{3})+),\d+$/.test(value)) {
    return Number(value.replaceAll(".", "").replace(",", "."));
  }
  return NaN;
}

const messageWeight = new RegExp(String.raw`(?:单箱毛重|毛重|重量|gross\s*weight|weight|(?<![\w.-])g\.?w\.?|${aliases.weight})\s*[:：=]?\s*([+-]?\d+(?:[.,]\d+)*)\s*(kg|lbs?|kgs)?`, "i");
const messageQuantity = new RegExp(String.raw`(?:箱数|数量|qty|quantity|${aliases.quantity})\s*[:：=]?\s*([+-]?\d+(?:[.,]\d+)*)`, "i");
const messageDimensions = new RegExp(String.raw`(?:长|宽|高|\d\s*[x×*]\s*\d|\blength\b|${aliases.length})`, "i");

/** Labelled customer messages are deterministic inputs, not guessed table columns. */
function parseCustomerMessage(text: string, lengthOverride?: LengthUnit, weightOverride?: WeightUnit): SmartImportResult | null {
  const lines = text.split(/[\r\n；;]+/).map(s => s.trim()).filter(Boolean);
  if (!lines.some(s => messageWeight.test(s) && messageDimensions.test(s))) return null;
  const rows: SmartImportRow[] = lines.slice(0,MAX_CSV_ROWS+1).map((original, idx) => {
    const line = original.replace(/毫米/g,"mm").replace(/厘米|公分/g,"cm").replace(/英寸/g,"in").replace(/公斤|千克/g,"kg").replace(/磅/g,"lb");
    const sku = line.match(/(?:货号|型号|貨號|型號|SKU)\s*[:：=]?\s*([\w.-]+)/i)?.[1] ?? `TEXT-${idx + 1}`;
    const number = "([+-]?\\d+(?:[.,]\\d+)*)";
    const axis = (labels: string) => line.match(new RegExp(`(?:${labels})\\s*[:：=]?\\s*${number}\\s*(mm|cm|in|m)?`,"i"));
    const axes = [axis(`外箱长|长度|长|length|\\bL|${aliases.length}`),axis(`外箱宽|宽度|宽|width|\\bW|${aliases.width}`),axis(`外箱高|高度|高|height|\\bH|${aliases.height}`)];
    const combined = line.match(/[+-]?\d+(?:[.,]\d+)*\s*(?:mm|cm|in|m)?\s*[x×*]\s*[+-]?\d+(?:[.,]\d+)*\s*(?:mm|cm|in|m)?\s*[x×*]\s*[+-]?\d+(?:[.,]\d+)*\s*(?:mm|cm|in|m)?/i);
    const dims = combined ? parseCombinedDimensions(combined[0]) : null;
    const dimension = (i: number) => axes[i] ? toMillimeters(parseNumber(axes[i]![1]),lengthOverride ?? axes[i]![2]?.toLowerCase() as LengthUnit ?? "mm") : dims ? toMillimeters([dims.l,dims.w,dims.h][i],lengthOverride ?? dims.unit ?? "mm") : 0;
    const weight = line.match(messageWeight);
    const qty = line.match(messageQuantity) ?? line.match(/([+-]?\d+(?:[.,]\d+)*)\s*(?:箱|cartons?\b|ctns?\b)/i);
    const lengthMm=dimension(0),widthMm=dimension(1),heightMm=dimension(2);
    const weightKg=weight ? toKilograms(parseNumber(weight[1]),weightOverride ?? (/^lb/i.test(weight[2] ?? "") ? "lb" : "kg")) : 0;
    const quantity=qty ? parseNumber(qty[1], true) : 0;
    const errors:string[]=[];
    if (lines.length > MAX_CSV_ROWS) errors.push("订单行超过 10,000 行 / Order exceeds 10,000 rows");
    if (![lengthMm,widthMm,heightMm].every(n=>Number.isFinite(n)&&n>0)) errors.push("请补全正数长宽高及单位 / Enter positive dimensions and units");
    if (!weight || !Number.isFinite(weightKg) || weightKg<0) errors.push("请补全单箱毛重 / Enter carton gross weight");
    if (!qty || !Number.isInteger(quantity) || quantity<0) errors.push("请补全整数箱数 / Enter a whole carton quantity");
    return {rowIndex:idx+1,sku,name:original.match(/(?:品名|名称)\s*[:：=]?\s*([^，,;；]+)/)?.[1]?.trim()??sku,lengthMm,widthMm,heightMm,weightKg,quantity,errors};
  });
  const validCount=rows.filter(r=>!r.errors.length).length;
  return {rows,detectedLengthUnit:lengthOverride??"mm",detectedWeightUnit:weightOverride??"kg",headerMatched:false,validCount,errorCount:rows.length-validCount};
}

export function parseSmartCargoText(
  text: string,
  overrideLengthUnit?: LengthUnit,
  overrideWeightUnit?: WeightUnit,
): SmartImportResult {
  const rawLines = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (!rawLines.length) {
    return {
      rows: [],
      detectedLengthUnit: overrideLengthUnit ?? "mm",
      detectedWeightUnit: overrideWeightUnit ?? "kg",
      headerMatched: false,
      validCount: 0,
      errorCount: 0,
    };
  }

  const firstLine = rawLines[0];
  const invalidResult = (message: string): SmartImportResult => ({
    rows:[{rowIndex:1,sku:"CSV",name:"CSV",lengthMm:0,widthMm:0,heightMm:0,weightKg:0,quantity:0,errors:[message]}],
    detectedLengthUnit:overrideLengthUnit??"mm",detectedWeightUnit:overrideWeightUnit??"kg",headerMatched:false,validCount:0,errorCount:1,
  });
  if (new TextEncoder().encode(text).byteLength > MAX_CSV_BYTES) return invalidResult("导入文件超过 5 MB / Import exceeds 5 MB");
  const message = parseCustomerMessage(text, overrideLengthUnit, overrideWeightUnit);
  if (message) return message;
  const delimiter = smartDelimiter(firstLine);
  let records: string[][];
  try { records = delimiter === "," ? parseCsvRecords(text) : rawLines.map(line => splitLine(line, delimiter)); }
  catch { return invalidResult("CSV 引号或分隔格式无效 / Invalid CSV quotes or delimiters"); }
  if (records.length > MAX_CSV_ROWS + 1) return invalidResult("订单行超过 10,000 行 / Order exceeds 10,000 rows");
  const firstCells = records[0] ?? [];


  const colMap = mapSmartColumns(firstCells);
  const headerMatched = Object.keys(colMap).length >= 2;
  const headerUnits = headerMatched ? detectUnitFromHeaders(firstCells) : { length: "mm" as LengthUnit, weight: "kg" as WeightUnit };
  const lengthUnit = overrideLengthUnit ?? headerUnits.length;
  const weightUnit = overrideWeightUnit ?? headerUnits.weight;

  const dataRecords = headerMatched ? records.slice(1) : records;
  const rows: SmartImportRow[] = [];
  const rawDimSamples: number[] = [];
  let explicitDimensions = headerMatched && firstCells.some(cell => /\b(?:mm|cm|in|inch|inches|m)\b/i.test(cell));

  dataRecords.forEach((cells, idx) => {
    const errors: string[] = [];
    if (headerMatched && cells.length > firstCells.length && cells.slice(firstCells.length).some(cell => cell.trim())) errors.push("数据列数超过表头 / Extra data columns");

    let sku = "";
    let name = "";
    let l = NaN;
    let w = NaN;
    let h = NaN;
    let rowLenUnit: LengthUnit = lengthUnit;
    let weight = NaN;
    let rowWeightUnit = weightUnit;
    const readWeight = (cell: string | undefined) => {
      if (cell && /(?:mm|cm|in|ft|m|"|″|ctns?|pcs)$/i.test(cell.trim())) return NaN;
      const unit = cell?.trim().match(/(kgs?|lbs?)$/i)?.[1];
      if (unit && !overrideWeightUnit) rowWeightUnit = /^lb/i.test(unit) ? "lb" : "kg";
      return parseNumber(cell);
    };
    const readAxis = (cell: string | undefined) => {
      if (cell && /(?:kgs?|lbs?|ctns?|pcs)$/i.test(cell.trim())) return NaN;
      const suffix = cell?.trim().match(/(mm|cm|in|ft|m|"|″)$/i)?.[1]?.toLowerCase();
      const value = parseNumber(cell);
      if (!suffix || overrideLengthUnit) return value;
      explicitDimensions = true;
      const unit = /["″]/.test(suffix) ? "in" : suffix as LengthUnit;
      return toMillimeters(value, unit) / toMillimeters(1, rowLenUnit);
    };
    let qty = NaN;
    let autoQuantity = false;
    let customer: string | undefined;
    let destination: string | undefined;
    let unloadStop: number | undefined;

    if (headerMatched) {
      sku = (colMap.sku !== undefined ? cells[colMap.sku] : "") || `SKU-${idx + 1}`;
      name = (colMap.name !== undefined ? cells[colMap.name] : "") || sku;
      if (colMap.dims !== undefined && cells[colMap.dims]) {
        const parsed = parseCombinedDimensions(cells[colMap.dims]);
        if (parsed) {
          if (parsed.unit) explicitDimensions = true;
          l = parsed.l;
          w = parsed.w;
          h = parsed.h;
          if (parsed.unit && !overrideLengthUnit) rowLenUnit = parsed.unit;
        }
      }
      if (!Number.isFinite(l) && colMap.length !== undefined) l = readAxis(cells[colMap.length]);
      if (!Number.isFinite(w) && colMap.width !== undefined) w = readAxis(cells[colMap.width]);
      if (!Number.isFinite(h) && colMap.height !== undefined) h = readAxis(cells[colMap.height]);
      if (colMap.weight !== undefined) weight = readWeight(cells[colMap.weight]);
      if (colMap.quantity !== undefined) {
        const value = cells[colMap.quantity]?.trim() ?? "";
        autoQuantity = value === "";
        qty = autoQuantity ? 0 : parseNumber(value, true);
      }
      if (colMap.customer !== undefined && cells[colMap.customer]) customer = cells[colMap.customer];
      if (colMap.destination !== undefined && cells[colMap.destination]) destination = cells[colMap.destination];
      if (colMap.unloadStop !== undefined && cells[colMap.unloadStop]) {
        const st = parseNumber(cells[colMap.unloadStop], true);
        if (Number.isInteger(st) && st > 0) unloadStop = st;
      }
    } else {
      // Heuristic positional fallback:
      // Format A: SKU, L*W*H, Weight, Qty
      // Format B: SKU, L, W, H, Weight, Qty
      sku = cells[0] || `SKU-${idx + 1}`;
      name = sku;
      const combined = cells[1] ? parseCombinedDimensions(cells[1]) : null;
      if (cells.slice(combined ? 4 : 6).some(c => c.trim())) errors.push("数据列数超过表头 / Extra data columns");
      if (combined) {
        if (combined.unit) explicitDimensions = true;
        l = combined.l;
        w = combined.w;
        h = combined.h;
        if (combined.unit && !overrideLengthUnit) rowLenUnit = combined.unit;
        weight = readWeight(cells[2]);
        qty = parseNumber(cells[3], true);
      } else {
        l = readAxis(cells[1]);
        w = readAxis(cells[2]);
        h = readAxis(cells[3]);
        weight = readWeight(cells[4]);
        qty = parseNumber(cells[5], true);
      }
    }

    if (!Number.isFinite(l) || l <= 0) errors.push("外箱长无效 / Invalid length");
    if (!Number.isFinite(w) || w <= 0) errors.push("外箱宽无效 / Invalid width");
    if (!Number.isFinite(h) || h <= 0) errors.push("外箱高无效 / Invalid height");
    if (!Number.isFinite(weight) || weight < 0) errors.push("毛重无效 / Invalid weight");
    if (!Number.isFinite(qty) || qty < 0 || !Number.isInteger(qty)) errors.push("箱数需为非负整数 / Invalid integer qty");

    if (Number.isFinite(l) && Number.isFinite(w) && Number.isFinite(h)) {
      rawDimSamples.push(l, w, h);
    }

    rows.push({
      rowIndex: idx + (headerMatched ? 2 : 1),
      sku,
      name,
      lengthMm: Number.isFinite(l) ? Number(toMillimeters(l, rowLenUnit).toFixed(2)) : 0,
      widthMm: Number.isFinite(w) ? Number(toMillimeters(w, rowLenUnit).toFixed(2)) : 0,
      heightMm: Number.isFinite(h) ? Number(toMillimeters(h, rowLenUnit).toFixed(2)) : 0,
      weightKg: Number.isFinite(weight) ? Number(toKilograms(weight, rowWeightUnit).toFixed(3)) : 0,
      quantity: Number.isFinite(qty) ? qty : 0,
      ...(autoQuantity ? { autoQuantity: true } : {}),
      customer,
      destination,
      unloadStop,
      errors,
    });
  });

  let unitHint: "possible_cm" | "possible_in" | undefined;
  if (!overrideLengthUnit && !explicitDimensions && lengthUnit === "mm" && rawDimSamples.length >= 3) {
    const maxDim = Math.max(...rawDimSamples);
    if (maxDim <= 180 && maxDim >= 10) unitHint = "possible_cm";
  }

  const validCount = rows.filter((r) => r.errors.length === 0).length;
  return {
    rows,
    detectedLengthUnit: lengthUnit,
    detectedWeightUnit: weightUnit,
    unitHint,
    headerMatched,
    validCount,
    errorCount: rows.length - validCount,
  };
}

/** Offer a user-triggered correction only when a previously rejected row
 * becomes valid. Keep identifiers, descriptions, stops and valid rows verbatim. */
export function suggestSmartCargoCorrection(
  text: string, parsed: SmartImportResult, length?: LengthUnit, weight?: WeightUnit,
): string | undefined {
  if (!parsed.errorCount || !text.includes("-") || new TextEncoder().encode(text).byteLength > MAX_CSV_BYTES) return;
  const lines = text.split(/(\r\n|\r|\n)/);
  const records = lines.flatMap((line, index) => line.trim() ? [index] : []);
  // Quoted multiline records and free-form customer messages require manual review.
  if (!records.length || records.length !== parsed.rows.length + Number(parsed.headerMatched)) return;
  const first = lines[records[0]].trim();
  const sep = smartDelimiter(first);
  const mapped = parsed.headerMatched ? mapSmartColumns(splitLine(first, sep)) : undefined;
  const candidate = lines.slice();
  const changed: number[] = [];
  for (const [i, row] of parsed.rows.entries()) {
    if (!row.errors.length) continue;
    const index = records[row.rowIndex - 1];
    if (index === undefined) continue;
    const cells = splitLine(lines[index], sep, true);
    if (!mapped && cells[0]?.trim().replace(/^"|"$/g, "") !== row.sku) continue;
    const columns: Partial<Record<FieldKey, number>> | undefined = mapped ??
      (cells.length === 4 ? {dims:1,weight:2,quantity:3} :
       cells.length === 6 ? {length:1,width:2,height:3,weight:4,quantity:5} : undefined);
    if (!columns) continue;
    for (const key of ["dims","length","width","height","weight","quantity"] as const) {
      const col = columns[key];
      if (col === undefined || !cells[col]) continue;
      const sign = key === "dims" ? /(^\s*(?:"\s*)?|[*x×X/,]\s*)-(?=\d)/g : /^(\s*(?:"\s*)?)-(?=\d)/;
      cells[col] = cells[col].replace(sign, "$1");
    }
    candidate[index] = cells.join(sep);
    if (candidate[index] !== lines[index]) changed.push(i);
  }
  if (!changed.length) return;
  const preview = parseSmartCargoText(candidate.join(""), length, weight);
  if (preview.rows.length !== parsed.rows.length || preview.headerMatched !== parsed.headerMatched) return;
  let repaired = 0;
  for (const i of changed) {
    const before = parsed.rows[i], after = preview.rows[i];
    if (after.errors.length || before.sku !== after.sku || before.name !== after.name ||
        before.customer !== after.customer || before.destination !== after.destination || before.unloadStop !== after.unloadStop) continue;
    const index = records[before.rowIndex - 1];
    lines[index] = candidate[index];
    repaired++;
  }
  return repaired ? lines.join("") : undefined;
}

export function smartRowsToProducts(rows: readonly SmartImportRow[], startColorIndex = 0): ProductInput[] {
  return rows
    .filter((r) => r.errors.length === 0)
    .map((r, i) => ({
      id: `imp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      sku: r.sku,
      name: r.name || r.sku,
      length: r.lengthMm,
      width: r.widthMm,
      height: r.heightMm,
      weight: r.weightKg,
      ...(r.maxTopLoadKg!==undefined ? {maxTopLoadKg:r.maxTopLoadKg} : {}),
      quantity: r.quantity,
      ...(r.autoQuantity ? { autoQuantity: true } : {}),
      priority: r.unloadStop ? Math.max(1, 100 - r.unloadStop * 5) : 50,
      rotationPolicy: "upright",
      stackable: true,
      maxStackLayers: 0,
      mustLoad: true,
      color: PALETTE[(startColorIndex + i) % PALETTE.length],
      ...(r.customer || r.destination || r.unloadStop
        ? {
            orderLine: {
              ...EMPTY_ORDER_LINE,
              lineReference: `line-${i + 1}`,
              customer: r.customer ?? "",
              destination: r.destination ?? "",
              stop: r.unloadStop ?? 0,
            },
          }
        : {}),
    }));
}

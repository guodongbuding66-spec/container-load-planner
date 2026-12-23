import ExcelJS from "exceljs";
import { MAX_CSV_BYTES, MAX_CSV_ROWS, buildOrderRowsCsv, buildOrderTemplateCsv, parseCsvRecords, parseProductsCsv, parseOrderQuantityCsv, toCsvCell } from "./csv";
import { ORDER_COLUMNS, orderCellChoices, orderSheetLabels, type OrderColumn, type SheetExample } from "./order-sheet-language";
import type { UiLanguage } from "./ui-locales";
import type { LengthUnit, WeightUnit } from "./units";
import type { ProductInput } from "./types";
export const SPREADSHEET_COLUMNS = ORDER_COLUMNS;

/** Validate ZIP directory sizes before ExcelJS inflates any entry. */
export function validateSpreadsheetZip(buffer: ArrayBuffer) {
  if (buffer.byteLength > MAX_CSV_BYTES) throw new Error("Excel 文件不能超过 5 MB。");
  const view = new DataView(buffer); let end = -1;
  for (let p = buffer.byteLength - 22; p >= Math.max(0, buffer.byteLength - 65557); p--) if (view.getUint32(p, true) === 0x06054b50 && p + 22 + view.getUint16(p + 20, true) === buffer.byteLength) { end = p; break; }
  if (end < 0) throw new Error("Excel 文件不是完整的 XLSX 文件。");
  const count = view.getUint16(end + 10, true), size = view.getUint32(end + 12, true), offset = view.getUint32(end + 16, true);
  if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true) || view.getUint16(end + 8, true) !== count || count > 500 || offset + size > end || offset === 0xffffffff) throw new Error("不支持分卷、ZIP64 或过多条目的 Excel 文件。");
  let cursor = offset, total = 0;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) throw new Error("Excel 压缩目录损坏。");
    const flags = view.getUint16(cursor + 8, true), method = view.getUint16(cursor + 10, true), expanded = view.getUint32(cursor + 24, true);
    total += expanded;
    if (flags & 1 || ![0, 8].includes(method) || expanded > 16 * 1024 * 1024 || total > 64 * 1024 * 1024) throw new Error("Excel 文件加密或解压后过大，请使用精简清单。");
    cursor += 46 + view.getUint16(cursor + 28, true) + view.getUint16(cursor + 30, true) + view.getUint16(cursor + 32, true);
    if (cursor > offset + size) throw new Error("Excel 压缩目录越界。");
  }
}
const numeric = new Set<OrderColumn>([
  "length","width","height","weight","quantity","priority","unitsPerSet","maxStackLayers","maxTopLoadKg",
  "topLoadLengthKg","topLoadWidthKg","topLoadHeightKg","minimumSupportRatio","palletBaseHeight","shapeTopRatio",
  "shapeWallRatio","shapeWallHeightRatio","shapeStepLengthRatio","shapeStepHeightRatio","protectionGap","unloadStop",
]);

const hints: Partial<Record<OrderColumn, string>> = {
  allowedOrientations: '["LWH","LHW","WLH","WHL","HLW","HWL"]',
  allowedAboveSkus: '["A-01","A-02"]',
  minimumSupportRatio: "0 < x ≤ 1",
  quantity: "0 – 1 000 000",
  unitsPerSet: "1 – 99",
  maxStackLayers: "0 – 99",
  priority: "0 – 100",
  unloadStop: "0 – 999",
  shapeWallRatio: "0 < x < 1  (U < 0.5)",
  shapeWallHeightRatio: "0 < x < 1",
  shapeStepLengthRatio: "0 < x < 1",
  shapeStepHeightRatio: "0 < x < 1",
  solidModel: "JSON · mm", longSupport: "JSON · mm", dimensionAllowance: "JSON",
  color: "#2f7f89",
};

function styleHeading(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF116E73" } };
  row.alignment = { vertical: "middle", wrapText: true };
  row.height = 36;
}

async function orderWorkbook(csv: string, language: UiLanguage, example?: SheetExample) {
  const labels = orderSheetLabels(language);
  const [headers, ...records] = parseCsvRecords(csv);
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(labels.products);
  const rightToLeft = language === "ar";
  sheet.views = [{ state: "frozen", xSplit: 2, ySplit: 1, rightToLeft }];
  sheet.addRow(headers);
  styleHeading(sheet.getRow(1));
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, records.length + 1), column: headers.length } };
  ORDER_COLUMNS.forEach((key, i) => {
    const column = sheet.getColumn(i + 1);
    column.width = Math.max(key === "name" ? 26 : 17, Math.min(34, headers[i].length + 5));
    if (!numeric.has(key)) column.numFmt = "@";
  });
  for (const row of records) {
    sheet.addRow(row.map((v, i) => v !== "" && numeric.has(ORDER_COLUMNS[i]) ? Number(v) : v));
  }

  const help = book.addWorksheet(labels.instructions);
  help.views = [{ state: "frozen", ySplit: 1, rightToLeft }];
  help.getColumn(1).width = 34;
  help.getColumn(2).width = 72;
  styleHeading(help.addRow([labels.products, example ? labels[example] : labels.order + " · mm · kg"]));
  for (const text of [labels.guide, labels.delivery]) {
    const row = help.addRow([text]);
    help.mergeCells(row.number, 1, row.number, 2);
    row.height = 64;
    row.getCell(1).alignment = { wrapText: true, vertical: "middle" };
  }
  ORDER_COLUMNS.forEach((key, i) => {
    const text = hints[key] ?? orderCellChoices(key, language).join(" · ");
    if (!text) return;
    const row = help.addRow([headers[i], text]);
    row.alignment = { wrapText: true, vertical: "middle" };
    row.height = 28 + 16 * Math.floor(text.length / 50);
    row.getCell(1).font = { bold: true, color: { argb: "FF116E73" } };
  });
  return new Uint8Array(await book.xlsx.writeBuffer());
}

export async function createSpreadsheetTemplate(language: UiLanguage = "en", example: SheetExample = "kit", lengthUnit: LengthUnit = "mm", weightUnit: WeightUnit = "kg") {
  return orderWorkbook(buildOrderTemplateCsv(language, example, lengthUnit, weightUnit), language, example);
}
async function spreadsheetText(source: ArrayBuffer | Uint8Array) {
  const buffer = source instanceof ArrayBuffer ? source : source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength) as ArrayBuffer;
  validateSpreadsheetZip(buffer); const book = new ExcelJS.Workbook();
  await book.xlsx.load(buffer);
  const sheet = book.getWorksheet("Products") ?? book.worksheets[0];
  if (!sheet || sheet.rowCount > MAX_CSV_ROWS + 1 || sheet.columnCount > 100) throw new Error("Excel 数据数量无效，最多支持 10,000 行和 100 列。");
  const rows: string[][] = [];
  sheet.eachRow(row => { const cells: string[] = []; for (let col = 1; col <= sheet.columnCount; col++) {
    const value = row.getCell(col).value;
    if (value && typeof value === "object") {
      if ("formula" in value || "sharedFormula" in value) throw new Error("Excel 不能包含公式，请粘贴为数值后再导入。");
      if ("richText" in value) cells.push(value.richText.map(v => v.text).join("")); else if ("text" in value) cells.push(String(value.text)); else throw new Error("Excel 含不支持的单元格类型。");
    } else cells.push(value == null ? "" : String(value));
  } rows.push(cells); });
  return rows.map(row => row.map(toCsvCell).join(",")).join("\n");
}

export async function parseSpreadsheet(source:ArrayBuffer|Uint8Array,colors:readonly string[]){return parseProductsCsv(await spreadsheetText(source),colors);}
export async function parseSpreadsheetQuantities(source:ArrayBuffer|Uint8Array){return parseOrderQuantityCsv(await spreadsheetText(source));}

/** The data sheet always contains canonical mm and kg, independent of display units. */
export async function createOrderSpreadsheet(products: readonly ProductInput[], language: UiLanguage = "en") {
  return orderWorkbook(buildOrderRowsCsv(products, language), language);
}

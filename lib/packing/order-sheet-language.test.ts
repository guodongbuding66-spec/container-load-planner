import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildOrderRowsCsv, buildOrderTemplateCsv, parseCsvRecords, parseOrderQuantityCsv, parseProductsCsv } from "./csv";
import { ORDER_COLUMNS, normalizeOrderCell, orderCellChoices, orderCellLabel, orderColumnKey, orderHeaders, orderSheetLabels } from "./order-sheet-language";
import { createOrderSpreadsheet, createSpreadsheetTemplate, parseSpreadsheet, parseSpreadsheetQuantities } from "./spreadsheet";
import { SUPPORTED_LANGUAGES } from "./ui-locales";
import { LENGTH_UNIT_OPTIONS, WEIGHT_UNIT_OPTIONS } from "./units";

async function open(bytes: Uint8Array) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes as never);
  return book.worksheets;
}

describe.each(SUPPORTED_LANGUAGES)("Localized order files in $code", ({ code, dir }) => {
  it("has unambiguous headers and reversible controlled values across the entire language set", () => {
    const labels = orderSheetLabels(code);
    expect(Object.values(labels).every(Boolean)).toBe(true);
    expect(labels.download).toContain("%");
    expect(orderHeaders(code).map(orderColumnKey)).toEqual(ORDER_COLUMNS);
    for (const key of ORDER_COLUMNS) {
      const options = orderCellChoices(key, code);
      const keys = options.map(label => normalizeOrderCell(key, label));
      expect(keys).toEqual(orderCellChoices(key, "en").map(label => normalizeOrderCell(key, label)));
      expect(keys.map(value => orderCellLabel(key, value, code))).toEqual(options);
    }
  });

  it("exports a localized multi-order example, preserving kits and repeated SKUs through both import paths", async () => {
    const csv = buildOrderTemplateCsv(code, "batch", "cm", "lb");
    const labels = orderSheetLabels(code);
    const bytes = await createSpreadsheetTemplate(code, "batch", "cm", "lb");
    const [products, instructions] = await open(bytes);
    expect(products.name).toBe(labels.products);
    expect(instructions.name).toBe(labels.instructions);
    expect(instructions.getCell("A2").value).toBe(labels.guide);
    expect(instructions.getCell("A3").value).toBe(labels.delivery);
    expect(products.views[0].rightToLeft).toBe(dir === "rtl");
    expect(products.getCell("D2").value).toBe(180);
    expect(products.getCell("G2").value).toBe("cm");
    expect(products.getCell("I2").value).toBe("lb");
    expect(products.getCell("C2").value).toBe(labels.main);
    expect(products.getCell("C3").value).toBe(labels.panel);
    expect(parseCsvRecords(csv).every(row => row.length === ORDER_COLUMNS.length)).toBe(true);
    if (code !== "en") {
      expect(csv).not.toMatch(/Main carton|Panel carton|Order line ID|Carton quantity|,upright,|,true,|,false,/i);
      expect(labels.guide).not.toMatch(/each carton|paste values/i);
    }
    if (code !== "zh" && code !== "zh-TW") expect(csv).not.toMatch(/主箱|面板箱|订单行编号|訂單列編號/);
    const rows = parseProductsCsv("\uFEFF" + csv, []);
    expect(await parseSpreadsheet(bytes, [])).toEqual(rows);
    expect(await parseSpreadsheetQuantities(bytes)).toEqual(parseOrderQuantityCsv(csv));
    expect(rows.map(row => row.orderLine?.stop)).toEqual([1,1,2,2]);
    expect(new Set(rows.map(row => row.orderLine?.orderReference)).size).toBe(2);
    expect(new Set(rows.map(row => row.setCode)).size).toBe(2);
    expect(new Set(rows.map(row => row.sku)).size).toBe(2);
    expect(new Set(rows.map(row => row.id)).size).toBe(4);
    expect(rows.reduce((sum, p) => sum + p.quantity * p.width * p.height * p.length / 1e9, 0)).toBeGreaterThan(80);
  });

  it("leaves the blank template empty and does not add example rows to user orders", async () => {
    expect(parseCsvRecords(buildOrderTemplateCsv(code, "blank"))).toEqual([orderHeaders(code)]);
    const [sheet] = await open(await createSpreadsheetTemplate(code, "blank"));
    expect(sheet.rowCount).toBe(1);
    expect(sheet.columnCount).toBe(ORDER_COLUMNS.length);
    const [sample] = parseProductsCsv(buildOrderTemplateCsv(code, "kit"), []);
    const row = { ...sample, id: "=1001", name: "Yes, 箱", sku: "000001", weight: 0.123456789, length: 100.0000001, bottomOnly: true, stackable: false, maxTopLoadKg: 0 };
    const bytes = await createOrderSpreadsheet([row], code);
    const [data] = await open(bytes);
    expect(data.getCell("G2").value).toBe("mm");
    expect(data.getCell("I2").value).toBe("kg");
    const [restored] = await parseSpreadsheet(bytes, []);
    expect(restored).toMatchObject({ id: row.id, sku: row.sku, name: row.name, weight: row.weight, length: row.length, bottomOnly: true, stackable: false, maxTopLoadKg: 0 });
    expect(parseProductsCsv(buildOrderRowsCsv([row], code), [])).toEqual([restored]);
  });
});

it("keeps mixed localized and legacy duplicates invalid, including quantity updates", () => {
  expect(() => parseProductsCsv("sku,货号,name,length,width,height,weight,quantity\nA,B,C,1,1,1,1,2", [])).toThrow(/重复/);
  expect(() => parseOrderQuantityCsv("orderLineId,订单行编号,quantity\n1,2,3")).toThrow();
});

it("interprets each pair of selected units exactly once", () => {
  for (const { value: length } of LENGTH_UNIT_OPTIONS) {
    for (const { value: weight } of WEIGHT_UNIT_OPTIONS) {
      const csv = buildOrderTemplateCsv("zh", "kit", length, weight);
      const [a, b] = parseProductsCsv(csv, []);
      expect(a.length).toBeCloseTo(1800, 10);
      expect(b.height).toBeCloseTo(290, 10);
      expect(a.weight).toBeCloseTo(15, 10);
      expect(b.weight).toBeCloseTo(31, 10);
    }
  }
});

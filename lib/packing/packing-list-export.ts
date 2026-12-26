import {tradeDocCopy, localizedAirbagSpec} from "./trade-doc-copy";
import {hasYaw,poseColumns,poseValues} from "./pose-export";
import {physicalSize} from "./pose-frame";
import {mixedGapDocument} from "./mixed-gap-document";
import type { PackingResult, ProductInput } from "./types";
import { estimateDunnageBom } from "./trade-compliance";
import { calculateConsigneeFreightSplit, type FreightSplitMethod } from "./trade-optimizers";
import { auditPackingResult } from "./result-audit";
import { reviewPlan } from "./plan-review";
import {draftStampLabel,exportLabels,spreadsheetExportLabels} from "./export-locales";
import {jointCopy} from "./joint-load-copy";
import {displayContainer,displayDemoField,displayExample} from "./display-examples";
import type {UiLanguage} from "./ui-locales";
import { evaluateReleasePolicy, formatReleaseStampLabel, type DraftStamp } from "./release-policy";

export interface PackingListLine {
  productId: string;
  cartonNoRange: string;
  sku: string;
  productName: string;
  cartons: number;
  unitNetWeightKg: number | null;
  unitGrossWeightKg: number;
  totalNetWeightKg: number | null;
  totalGrossWeightKg: number;
  dimensionsMm: string;
  totalCbm: number;
  customer: string;
  destination: string;
}

export function buildPackingListLines(plan: PackingResult, products: readonly ProductInput[]): PackingListLine[] {
  const prodMap = new Map(products.map((p) => [p.id, p]));
  const grouped = new Map<
    string,
    {
      sku: string;
      name: string;
      cartons: number;
      unitGross: number;
      length: number;
      width: number;
      height: number;
      totalCbm: number;
      customer: string;
      destination: string;
    }
  >();

  for (const box of plan.placements) {
    const prod = prodMap.get(box.productId);
    const key = box.productId;
    const [dx,dy,dz]=physicalSize(box);
    const vol = dx*dy*dz/1e9;
    const prev = grouped.get(key);
    if (prev) {
      prev.cartons += 1;
      prev.totalCbm += vol;
    } else {
      grouped.set(key, {
        sku: box.sku,
        name: prod?.name || box.sku,
        cartons: 1,
        unitGross: box.weight,
        length: prod?.length ?? dx,
        width: prod?.width ?? dy,
        height: prod?.height ?? dz,
        totalCbm: vol,
        customer: prod?.orderLine?.customer ?? "",
        destination: prod?.orderLine?.destination ?? "",
      });
    }
  }

  let cursor = 1;
  const lines: PackingListLine[] = [];
  for (const [productId, g] of grouped) {
    const start = cursor;
    const end = cursor + g.cartons - 1;
    cursor = end + 1;
    // Net cargo weight is not part of the recorded product schema. Unknown stays blank.
    lines.push({
      productId,
      cartonNoRange: start === end ? `${start}` : `${start}-${end}`,
      sku: g.sku,
      productName: g.name,
      cartons: g.cartons,
      unitNetWeightKg: null,
      unitGrossWeightKg: Number(g.unitGross.toFixed(2)),
      totalNetWeightKg: null,
      totalGrossWeightKg: Number((g.unitGross * g.cartons).toFixed(2)),
      dimensionsMm: `${Math.round(g.length)} × ${Math.round(g.width)} × ${Math.round(g.height)}`,
      totalCbm: Number(g.totalCbm.toFixed(4)),
      customer: g.customer,
      destination: g.destination,
    });
  }
  return lines;
}

export async function createPackingListWorkbook(
  plan: PackingResult,
  products: readonly ProductInput[],
  meta: { invoiceNo?: string; containerNo?: string; sealNo?: string; draftStamp?: DraftStamp; releaseNote?: string; locale?:UiLanguage; localizedSheetNames?:boolean } = {},
): Promise<Uint8Array> {
  const ExcelJS = (await import("exceljs")).default;
  const derivedPolicy = evaluateReleasePolicy({
    result: plan,
    resultAudit: auditPackingResult(plan, products),
    planReview: reviewPlan(plan, products),
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  const mixed=mixedGapDocument(plan,derivedPolicy,meta.draftStamp,meta.locale??"zh");
  const resolvedStamp: DraftStamp = mixed?.stamp ?? meta.draftStamp ?? derivedPolicy.draftStamp;
  const l = meta.locale ? spreadsheetExportLabels(meta.locale) : undefined;
  const labels = meta.locale ? exportLabels(meta.locale) : undefined;
  const localizedStamp = meta.locale ? draftStampLabel(resolvedStamp,meta.locale) : undefined;
  // Retain the legacy bilingual contract unless a human-facing locale is requested.
  const releaseReason = mixed ? (mixed.reason ?? (meta.locale ? "" : derivedPolicy.formalBlockReasonZh ?? "")) : meta.releaseNote ?? (meta.locale ? "" : derivedPolicy.formalBlockReasonZh ?? "");

  const wb = new ExcelJS.Workbook();
  wb.creator = "CargoFit";
  wb.subject = `Release Status: ${resolvedStamp}`;
  wb.keywords = resolvedStamp;
  wb.created = new Date();

  const localized = meta.localizedSheetNames && meta.locale;
  const vehicle = localized ? displayContainer(plan.container,localized) : plan.container.name;
  const ws = wb.addWorksheet(localized && labels ? labels.packingList.replace(/[\\/:*?\[\]]/g," ").trim().slice(0,31) : "PACKING LIST");
  ws.columns = [
    { header: l?.carton ?? "Carton No. / 箱号", key: "cartonNoRange", width: 16 },
    { header: l ? "SKU" : "SKU / 货号", key: "sku", width: 18 },
    { header: l?.name ?? "Description / 品名", key: "productName", width: 24 },
    { header: l?.quantity ?? "Qty (CTNS) / 箱数", key: "cartons", width: 14 },
    { header: l ? `${l.size} (mm)` : "Size (mm) / 外箱尺寸", key: "dimensionsMm", width: 22 },
    { header: l ? `${l.net} · ${l.unit} (kg)` : "Unit N.W. (kg)", key: "unitNetWeightKg", width: 14 },
    { header: l ? `${l.gross} · ${l.unit} (kg)` : "Unit G.W. (kg)", key: "unitGrossWeightKg", width: 14 },
    { header: l ? `${l.net} · ${l.total} (kg)` : "Total N.W. (kg)", key: "totalNetWeightKg", width: 16 },
    { header: l ? `${l.gross} · ${l.total} (kg)` : "Total G.W. (kg)", key: "totalGrossWeightKg", width: 16 },
    { header: l ? `${l.volume} · ${l.total} (m³)` : "Total CBM (m³)", key: "totalCbm", width: 15 },
    { header: l?.customer ?? "Customer / 客户", key: "customer", width: 16 },
    { header: l?.destination ?? "Destination / 目的港", key: "destination", width: 16 },
  ];

  // Insert trade header block above table (with V10 P0-02 release status stamp row)
  ws.spliceRows(1, 0,
    [labels ? (resolvedStamp==="FORMAL_VALIDATED" ? labels.packingList : `${labels.packingList} (${localizedStamp})`) : resolvedStamp === "FORMAL_VALIDATED" ? "COMMERCIAL PACKING LIST / 外贸装箱单" : `COMMERCIAL PACKING LIST / 外贸装箱单 [${resolvedStamp}]`],
    [`${labels?.vehicle??"Container Type"}: ${vehicle}`, "", `${l?.container??"Container No."}: ${meta.containerNo || "____________"}`, "", `${l?.seal??"Seal No."}: ${meta.sealNo || "____________"}`, "", `${l?.invoice??"Invoice No."}: ${meta.invoiceNo || "____________"}`],
    labels ? [`${labels.release}: ${localizedStamp}`, "", "", "", "", "", releaseReason || (resolvedStamp==="FORMAL_VALIDATED" ? "" : labels.warning)] : [`Release Status / 签发状态: ${resolvedStamp}`, formatReleaseStampLabel(resolvedStamp, "zh"), "", "", formatReleaseStampLabel(resolvedStamp, "en"), "", releaseReason],
  );

  const titleRow = ws.getRow(1);
  titleRow.font = { bold: true, size: 15, color: { argb: resolvedStamp === "FORMAL_VALIDATED" ? "FF0F766E" : "FF991B1B" } };
  const stampRow = ws.getRow(3);
  stampRow.font = { bold: true, size: 10, color: { argb: resolvedStamp === "FORMAL_VALIDATED" ? "FF065F46" : "FF991B1B" } };
  stampRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: resolvedStamp === "FORMAL_VALIDATED" ? "FFECFDF5" : resolvedStamp === "DRAFT_REVIEW_FAILED" ? "FFFEF2F2" : "FFFFFBEB" },
  };
  if(mixed?.reason){
    ws.mergeCells("G3:L3");
    ws.getCell("G3").alignment={wrapText:true,vertical:"top",readingOrder:meta.locale==="ar"?"rtl":"ltr"};
    stampRow.height=140;
  }
  const headerRow = ws.getRow(4);
  headerRow.font = { bold: true, size: 11 };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF2F6" } };

  const lines = buildPackingListLines(plan, products);
  const dataStartRow = 5;
  for (const line of lines) {
    const demo=localized && products.find(p=>p.id===line.productId)?.orderLine?.orderReference==="DEMO";
    ws.addRow(localized?{...line,productName:displayExample(line.productId,line.sku,line.productName,localized),
      customer:demo?displayDemoField(line.productId,line.customer,localized):line.customer,
      destination:demo?displayDemoField(line.productId,line.destination,localized):line.destination}:line);
  }
  const dataEndRow = dataStartRow + lines.length - 1;

  if (lines.length > 0) {
    const totalRow = ws.addRow({
      cartonNoRange: l?.total ?? "TOTAL / 合计",
      cartons: { formula: `SUM(D${dataStartRow}:D${dataEndRow})`, result: lines.reduce((n,l)=>n+l.cartons,0) },
      totalNetWeightKg: null,
      totalGrossWeightKg: { formula: `SUM(I${dataStartRow}:I${dataEndRow})`, result: lines.reduce((n,l)=>n+l.totalGrossWeightKg,0) },
      totalCbm: { formula: `SUM(J${dataStartRow}:J${dataEndRow})`, result: lines.reduce((n,l)=>n+l.totalCbm,0) },
    });
    totalRow.font = { bold: true };
  }

  ws.addRow([l?.netNote ?? "N.W. not recorded / 未录入净重，留空待实测"]);
  ws.addRow([l?.volumeNote ?? "Carton CBM excludes transport packaging / 外箱体积不含托盘与围护包络"]);
  appendShipmentMassSummary(wb, plan, lines, meta.locale, meta.localizedSheetNames);

  if(hasYaw(plan)){
    const sheet=wb.addWorksheet("XYZ · Rz",{views:[{state:"frozen",ySplit:1}]});
    const header=["#","ID","SKU","↳ ID","XYZ","X (mm)","Y (mm)","Z (mm)","ΔX (mm)","ΔY (mm)","ΔZ (mm)",...poseColumns];
    sheet.addRow(header).font={bold:true};
    sheet.columns.forEach((col,i)=>{col.width=i===0?7:i<4?26:19;});
    for(const b of [...(plan.pallets??[]),...plan.placements]){
      const cargo="productId" in b;
      sheet.addRow([cargo?sheet.rowCount-(plan.pallets?.length??0):0,b.id,cargo?b.sku:"",cargo?b.palletIds?.join("/")??"":"",b.orientation,b.x,b.y,b.z,b.dx,b.dy,b.dz,...poseValues(b)]);
    }
    sheet.autoFilter={from:{row:1,column:1},to:{row:sheet.rowCount,column:header.length}};
  }
  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}


export async function createFreightSplitWorkbook(
  plan: PackingResult,
  products: readonly ProductInput[],
  totalFreight: number,
  currency = "USD",
  method: FreightSplitMethod = "cbm",
): Promise<Uint8Array> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "CargoFit";
  wb.created = new Date();

  const report = calculateConsigneeFreightSplit(plan, products, totalFreight, currency, method);

  // Sheet 1: Consignee / Stop Freight Split
  const ws1 = wb.addWorksheet("CONSIGNEE FREIGHT SPLIT");
  ws1.columns = [
    { header: "Unload Stop / 卸货站", key: "unloadStop", width: 16 },
    { header: "Consignee / 客户", key: "customer", width: 22 },
    { header: "Destination / 目的港", key: "destination", width: 20 },
    { header: "Cartons / 箱数", key: "cartons", width: 14 },
    { header: "Volume (CBM)", key: "volumeCbm", width: 15 },
    { header: "Gross Weight (kg)", key: "weightKg", width: 17 },
    { header: "LDM (m)", key: "ldmMeters", width: 12 },
    { header: "Share (%)", key: "sharePercent", width: 12 },
    { header: `Allocated (${currency})`, key: "allocatedFreight", width: 18 },
  ];
  ws1.getRow(1).font = { bold: true };
  for (const r of report.rows) ws1.addRow(r);
  if (report.rows.length > 0) {
    const end = report.rows.length + 1;
    const tot = ws1.addRow({
      unloadStop: "TOTAL",
      cartons: { formula: `SUM(D2:D${end})` },
      volumeCbm: { formula: `SUM(E2:E${end})` },
      weightKg: { formula: `SUM(F2:F${end})` },
      allocatedFreight: { formula: `SUM(I2:I${end})` },
    });
    tot.font = { bold: true };
  }

  // Sheet 2: Per-SKU Unit Freight Cost Allocation (for CIF/DDP quoting)
  const ws2 = wb.addWorksheet("SKU UNIT FREIGHT COST");
  ws2.columns = [
    { header: "SKU / 货号", key: "sku", width: 18 },
    { header: "Product / 品名", key: "productName", width: 24 },
    { header: "Cartons / 箱数", key: "cartons", width: 14 },
    { header: "Total CBM", key: "totalCbm", width: 14 },
    { header: "Total G.W. (kg)", key: "totalGrossWeightKg", width: 16 },
    { header: `SKU Freight (${currency})`, key: "skuFreight", width: 18 },
    { header: `Freight / Carton (${currency})`, key: "freightPerCarton", width: 22 },
  ];
  ws2.getRow(1).font = { bold: true };
  const plLines = buildPackingListLines(plan, products);
  const sumBasis = plLines.reduce(
    (sum, l) => sum + (method === "wm" ? Math.max(l.totalCbm, l.totalGrossWeightKg / 1000) : l.totalCbm),
    0,
  );
  for (const l of plLines) {
    const basis = method === "wm" ? Math.max(l.totalCbm, l.totalGrossWeightKg / 1000) : l.totalCbm;
    const skuFreight = sumBasis > 0 ? Number(((totalFreight * basis) / sumBasis).toFixed(2)) : 0;
    const freightPerCarton = l.cartons > 0 ? Number((skuFreight / l.cartons).toFixed(2)) : 0;
    ws2.addRow({
      sku: l.sku,
      productName: l.productName,
      cartons: l.cartons,
      totalCbm: l.totalCbm,
      totalGrossWeightKg: l.totalGrossWeightKg,
      skuFreight,
      freightPerCarton,
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

export async function createTradeDocBundleWorkbook(
  plan: PackingResult,
  products: readonly ProductInput[],
  options: { locale?: UiLanguage; unit?: "metric"|"imperial"; invoiceNo?: string; containerNo?: string; sealNo?: string; currency?: string; unitPrices?: Record<string, number> } = {},
): Promise<Uint8Array> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "CargoFit";
  wb.created = new Date();
  const cur = options.currency || "USD";
  const locale = options.locale ?? "en";
  const copy = tradeDocCopy(locale);
  const vehicle = displayContainer(plan.container,locale);
  const imperial = options.unit === "imperial";
  const massFactor = imperial ? 1 / 0.45359237 : 1;
  const volumeFactor = imperial ? 1 / 0.3048 ** 3 : 1;
  const labels = exportLabels(locale);
  const policy = evaluateReleasePolicy({result:plan, resultAudit:auditPackingResult(plan,products),
    planReview:reviewPlan(plan,products),dirty:false,hasPendingDimensionChanges:false,importingOrder:false});
  const stamp = mixedGapDocument(plan,policy,undefined,locale)?.stamp ?? policy.draftStamp;
  const status = labels.release + " · " + draftStampLabel(stamp,locale);
  wb.subject = status;
  const lines = buildPackingListLines(plan, products).map(l => ({
    ...l, productName:displayExample(l.productId,l.sku,l.productName,locale),
  }));
  const prodById = new Map(products.map((pr) => [pr.id, pr]));

  // Sheet 1: Commercial Invoice (CI)
  const ci = wb.addWorksheet(options.locale ? copy.invoice.slice(0,31) : "COMMERCIAL INVOICE");
  ci.columns = [
    { header: copy.sku, key: "sku", width: 18 },
    { header: copy.description, key: "productName", width: 26 },
    { header: copy.quantity, key: "cartons", width: 14 },
    { header: `${copy.unitPrice} (${cur})`, key: "unitPrice", width: 16 },
    { header: `${copy.amount} (${cur})`, key: "amount", width: 18 },
  ];
  ci.spliceRows(1, 0,
    [copy.invoice],
    [`${copy.invoiceNo} · ${options.invoiceNo || "____________"}`, "", `${copy.container} · ${vehicle}`, `${copy.currency} · ${cur}`],
    [status],
  );
  ci.getRow(1).font = { bold: true, size: 15, color: { argb: "FF0F766E" } };
  ci.getRow(4).font = { bold: true };
  const ciStart = 5;
  let invoiceTotal=0;
  lines.forEach((l, idx) => {
    const r = ciStart + idx;
    const prod = prodById.get(l.productId);
    const price = prod ? (options.unitPrices?.[prod.id] ?? 0) : 0;
    invoiceTotal+=price*l.cartons;
    ci.addRow({
      sku: l.sku,
      productName: l.productName,
      cartons: l.cartons,
      unitPrice: price,
      amount: { formula: `C${r}*D${r}`, result:price*l.cartons },
    });
  });
  if (lines.length > 0) {
    const ciEnd = ciStart + lines.length - 1;
    const tot = ci.addRow({
      sku: copy.total,
      cartons: { formula: `SUM(C${ciStart}:C${ciEnd})`, result:lines.reduce((n,l)=>n+l.cartons,0) },
      amount: { formula: `SUM(E${ciStart}:E${ciEnd})`, result:invoiceTotal },
    });
    tot.font = { bold: true };
  }

  // Sheet 2: Packing List (PL)
  const pl = wb.addWorksheet(options.locale ? copy.packing.slice(0,31) : "PACKING LIST");
  pl.columns = [
    { header: copy.cartonNo, key: "cartonNoRange", width: 16 },
    { header: copy.sku, key: "sku", width: 18 },
    { header: copy.description, key: "productName", width: 24 },
    { header: copy.quantity, key: "cartons", width: 14 },
    { header: copy.size, key: "dimensionsMm", width: 22 },
    { header: unitLabel(copy.net, imperial), key: "totalNetWeightKg", width: 16 },
    { header: unitLabel(copy.gross, imperial), key: "totalGrossWeightKg", width: 16 },
    { header: unitLabel(copy.volume, imperial), key: "totalCbm", width: 15 },
  ];
  pl.spliceRows(1, 0,
    [copy.packing],
    [`${copy.containerNo} · ${options.containerNo || "____________"}`, "", `${copy.sealNo} · ${options.sealNo || "____________"}`, "", `${copy.containerType} · ${vehicle}`],
    [status],
  );
  pl.getRow(1).font = { bold: true, size: 15, color: { argb: "FF0F766E" } };
  pl.getRow(4).font = { bold: true };
  const plStart = 5;
  for (const l of lines) pl.addRow({...l, totalGrossWeightKg:l.totalGrossWeightKg*massFactor, totalCbm:l.totalCbm*volumeFactor});
  if (lines.length > 0) {
    const plEnd = plStart + lines.length - 1;
    const tot = pl.addRow({
      cartonNoRange: copy.total,
      cartons: { formula: `SUM(D${plStart}:D${plEnd})`, result: lines.reduce((n,l)=>n+l.cartons,0) },
      totalNetWeightKg: null,
      totalGrossWeightKg: { formula: `SUM(G${plStart}:G${plEnd})`, result: lines.reduce((n,l)=>n+l.totalGrossWeightKg,0)*massFactor },
      totalCbm: { formula: `SUM(H${plStart}:H${plEnd})`, result: lines.reduce((n,l)=>n+l.totalCbm,0)*volumeFactor },
    });
    tot.font = { bold: true };
  }

  // Sheet 3: Loading & Dunnage Summary
  const sm = wb.addWorksheet(options.locale ? copy.dunnage.slice(0,31) : "LOADING & DUNNAGE");
  const bom = estimateDunnageBom(plan, plan.container.rearDoorClearanceMm ?? 100);
  sm.columns = [
    { header: copy.item, key: "item", width: 32 },
    { header: copy.value, key: "val", width: 30 },
  ];
  sm.getRow(1).font = { bold: true };
  sm.addRows([
    { item: copy.containerType, val: vehicle },
    { item: copy.loaded, val: plan.metrics.loadedCount },
    { item: unitLabel(copy.loadedVolume, imperial), val: plan.metrics.loadedVolume / 1e9 * volumeFactor },
    { item: unitLabel(copy.gross, imperial), val: plan.metrics.grossWeight * massFactor },
    { item: copy.airbags, val: bom.airbagsRecommended + " · " + localizedAirbagSpec(bom,locale) },
    { item: copy.desiccants, val: bom.desiccantPoles },
    { item: copy.straps, val: bom.lashingStraps },
    { item: copy.rearVoid, val: `${bom.rearVoidMm} mm` },
  ]);

  pl.addRow([copy.netMissing]);
  appendShipmentMassSummary(wb, plan, lines,locale,!!options.locale,imperial);
  for (const sheet of [ci,pl]) {
    sheet.mergeCells(1,1,1,sheet.columnCount);
    sheet.mergeCells(3,1,3,sheet.columnCount);
    sheet.getRow(3).font={bold:true,color:{argb:stamp==="FORMAL_VALIDATED"?"FF065F46":"FF991B1B"}};
  }
  pl.mergeCells(pl.rowCount,1,pl.rowCount,pl.columnCount);
  for(const sheet of wb.worksheets){
    sheet.views=[{rightToLeft:locale==="ar"}];
    sheet.columns.forEach(c=>{ c.width=Math.max(20,c.width??20); });
    sheet.eachRow(row=>{
      row.alignment={vertical:"middle",wrapText:true};
      let height=36;
      row.eachCell(cell=>{if(typeof cell.value==="string")height=Math.max(height,Math.ceil(cell.value.length/16)*16);});
      row.height=Math.min(height,400);
    });
  }
  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

function unitLabel(text:string,imperial:boolean) {
  return imperial ? text.replace(/kg/gi,"lb").replace(/m³|m3|CBM/gi,"ft³") : text;
}

function appendShipmentMassSummary(wb: import("exceljs").Workbook, plan: PackingResult, lines: PackingListLine[],locale?:UiLanguage,localizedSheetNames?:boolean,imperial=false): void {
  const l=locale?spreadsheetExportLabels(locale):undefined;
  const labels=locale?exportLabels(locale):undefined;
  const ws = wb.addWorksheet(localizedSheetNames && locale ? jointCopy(locale).mass.slice(0,31) : "SHIPMENT MASS");
  ws.columns = [{header:l?.item??"Item / 项目",key:"item",width:62},{header:l?.value??"Value / 数值",key:"value",width:24}];
  const cartonGross = lines.reduce((n,l)=>n+l.totalGrossWeightKg,0);
  const palletTare = (plan.pallets ?? []).reduce((n,p)=>n+p.weight,0);
  ws.addRows([
    {item:l&&labels?`${labels.loaded} · ${l.quantity}`:"Loaded cartons / 已装外箱数",value:plan.metrics.loadedCount},
    {item:l?`${l.cartonGross} (kg)`:"Carton gross weight / 外箱毛重 (kg)",value:cartonGross},
    {item:l?.palletCount??"Actual pallets / 实际已装托盘数",value:plan.pallets?.length ?? 0},
    {item:l?`${l.palletTare} (kg)`:"Pallet tare / 实际托盘自重 (kg)",value:palletTare},
    {item:l?`${l.other} (kg)`:"Other recorded loading mass / 其他已计入载重 (kg)",value:Math.round((plan.metrics.grossWeight-cartonGross-palletTare)*1e6)/1e6},
    {item:l?`${l.shipment} (kg)`:"SHIPMENT GROSS / 整票毛重 (kg)",value:plan.metrics.grossWeight},
    {item:l?`${l.envelope} (m³)`:"Loaded envelope / 已装含包装包络 (CBM)",value:plan.metrics.loadedVolume/1e9},
    {item:l?.net??"Net weight / 净重",value:l?.netNote??"Not recorded; measure before issuing / 未录入，正式签发前实测"},
  ]);
  if(imperial){
    for (const index of [3,5,6,7,8]) {
      const row=ws.getRow(index);
      row.getCell(1).value=unitLabel(String(row.getCell(1).value),true);
      row.getCell(2).value=Number(row.getCell(2).value)/(index===8?0.3048**3:0.45359237);
    }
  }
  ws.getRow(1).font={bold:true};
}

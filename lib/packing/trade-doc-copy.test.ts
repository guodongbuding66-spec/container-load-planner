import ExcelJS from "exceljs";
import { expect, it } from "vitest";
import { packLoadingWorkflow } from "./pack-loading";
import { CONTAINER_PRESETS, SAMPLE_PRODUCTS } from "./presets";
import { DEFAULT_PALLET_BUILD } from "./loading-workflow";
import { createTradeDocBundleWorkbook } from "./packing-list-export";
import { localizedAirbagSpec, tradeDocCopy } from "./trade-doc-copy";
import { SUPPORTED_LANGUAGES } from "./ui-registry";

const products=[{...SAMPLE_PRODUCTS[0],name:"Client part",sku:"ORDER-1",length:600,width:400,height:300,weight:10,quantity:6}];
const plan=packLoadingWorkflow({container:CONTAINER_PRESETS[2],clearance:10,mode:"mixed",workflow:"palletized",strategy:"maximum",products,palletBuild:{...DEFAULT_PALLET_BUILD,config:{...DEFAULT_PALLET_BUILD.config,length:1200,width:800,weight:37,maxCargoHeight:1200}}});

it.each(SUPPORTED_LANGUAGES.map(t=>t.code))("exports matching localized trade worksheets with cached totals in kg and lb (%s)",async locale=>{
  const copy=tradeDocCopy(locale);
  expect(localizedAirbagSpec({airbagsRecommended:0,airbagSpec:"无需充气袋 / None needed"},locale)).toBe(copy.none);
  for(const level of [1,2]){
    expect(localizedAirbagSpec({airbagsRecommended:2,airbagSpec:"900 × 1200 mm (Level "+level+")"},locale))
      .toBe("900 × 1200 mm ("+copy.level.replace("{0}",String(level))+")");
  }
  for(const unit of ["metric","imperial"] as const){
    const bytes=await createTradeDocBundleWorkbook(plan,products,{locale,unit,unitPrices:{[products[0].id]:2.5}});
    const wb=new ExcelJS.Workbook();
    await wb.xlsx.load(bytes as never);
    const [ci,pl,bom,mass]=wb.worksheets;
    expect([ci.name,pl.name,bom.name]).toEqual([copy.invoice,copy.packing,copy.dunnage]);
    expect(ci.getCell("E6").result).toBe(15);
    expect(pl.getCell("B5").value).toBe("ORDER-1");
    expect(pl.getCell("C5").value).toBe("Client part");
    expect(pl.getCell("F5").value).toBeNull();
    const factor=unit==="metric"?1:1/0.45359237;
    expect(pl.getCell("G6").result).toBeCloseTo(60*factor,8);
    expect(pl.getCell("G4").value).toContain(unit==="metric"?"kg":"lb");
    expect(pl.getCell("H6").result).toBeCloseTo(0.432*(unit==="metric"?1:1/0.3048**3),8);
    expect(pl.getCell("H4").value).toContain(unit==="metric"?"m³":"ft³");
    expect(bom.getCell("B5").value).toBeCloseTo(plan.metrics.grossWeight*factor,8);
    expect(mass.getCell("B7").value).toBeCloseTo(plan.metrics.grossWeight*factor,8);
    for(const sheet of wb.worksheets)sheet.eachRow(row=>row.eachCell(cell=>{
      if(typeof cell.value!=="string")return;
      expect(cell.value).not.toMatch(/无需充气袋 \/ None needed|文件 \/|\/ 合计|\/ 品名|\{\d\}/);
      if(!["zh","zh-TW","ja"].includes(locale))expect(cell.value).not.toMatch(/\p{Script=Han}/u);
    }));
  }
});
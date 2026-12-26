import { describe, expect, it, vi } from "vitest";
import {createPackingListWorkbook} from "./packing-list-export";
import {downloadPdfGuide} from "./pdf-guide";
import {draftStampLabel,exportLabels,humanExportFilename,pdfGuideLabels,printDraftStyle,spreadsheetExportLabels} from "./export-locales";
import {pack} from "./engine";
import {SUPPORTED_LANGUAGES} from "./ui-locales";
import type {PackingRequest} from "./types";

const request:PackingRequest={
  mode:"mixed",workflow:"direct",strategy:"practical",clearance:0,
  container:{id:"QA-container",name:"QA physical name",category:"container",loadingAccess:"rear",length:900,width:600,height:450,doorWidth:600,doorHeight:450,maxWeight:1000},
  products:[{id:"row-1",sku:"QA-fixture",name:"Private product label",length:150,width:150,height:100,quantity:2,weight:8.125,
    priority:50,rotationPolicy:"upright",stackable:true,maxStackLayers:3,mustLoad:true,color:"#2b5d7d"}],
};
const result=pack(request);
const stamp="DRAFT_UNVERIFIED";

describe("human-facing release documents",()=>{
  it("uses localized visible safety wording, without putting status-code text in readable names",()=>{
    for(const {code} of SUPPORTED_LANGUAGES){
      expect(exportLabels(code).title).toBeTruthy();
      expect(printDraftStyle(code)).toContain(exportLabels(code).warning);
      expect(printDraftStyle(code)).toContain("@top-center");
      expect(draftStampLabel(stamp,code)).not.toContain("DRAFT_UNVERIFIED");
      for(const kind of ["packingList","coordinates","guide"] as const){
        const name=humanExportFilename(code,kind,"QA:a/b\\c",stamp);
        expect(name).not.toContain("DRAFT_UNVERIFIED");
        expect(name).not.toMatch(/[<>:"/\\|?*\u0000-\u001f]/);
        expect(name).toContain(exportLabels(code)[kind]);
      }
    }
    expect(printDraftStyle("ar")).toContain("direction:rtl");
  });

  it("retains stable Excel names, formula cells, numeric values and canonical machine status metadata",async()=>{
    const Excel=(await import("exceljs")).default;
    for(const locale of ["en","es","ar","zh-TW"] as const){
      const wb=new Excel.Workbook();
      await wb.xlsx.load(await createPackingListWorkbook(result,request.products,{draftStamp:stamp,locale}) as never);
      const ws=wb.getWorksheet("PACKING LIST")!;
      expect(wb.subject).toBe("Release Status: "+stamp);
      expect(wb.keywords).toBe(stamp);
      expect(ws.getCell("A1").text).toContain(exportLabels(locale).packingList);
      expect(ws.getCell("A3").text).toContain(draftStampLabel(stamp,locale));
      expect(ws.getCell("A3").text).not.toContain(stamp);
      expect(ws.getCell("G3").text).toBe(exportLabels(locale).warning);
      expect(ws.getCell("A4").text).toBe(spreadsheetExportLabels(locale).carton);
      expect(ws.getCell("C5").value).toBe("Private product label");
      expect(ws.getCell("G5").value).toBe(8.13);
      expect(ws.getCell("I6").value).toMatchObject({formula:"SUM(I5:I5)",result:16.25});
      expect(wb.getWorksheet("SHIPMENT MASS")!.getCell("A1").text).toBe(spreadsheetExportLabels(locale).item);
    }
    const legacy = new Excel.Workbook();
    await legacy.xlsx.load(await createPackingListWorkbook(result,request.products,{draftStamp:stamp}) as never);
    expect(legacy.getWorksheet("PACKING LIST")!.getCell("A1").text).toContain(stamp);
  });

  it("rasterizes the basic guide and per-page warnings in the selected language; preserves PDF bytes",async()=>{
    const strings:string[]=[];
    let pdf:Blob|undefined;
    const ctx={fillText:(v:string)=>strings.push(v),measureText:(v:string)=>({width:v.length*8}),fillRect:vi.fn(),strokeRect:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),closePath:vi.fn(),stroke:vi.fn(),fill:vi.fn()};
    vi.stubGlobal("document",{fonts:{ready:Promise.resolve()},createElement:(tag:string)=>tag==="canvas"?{
      getContext:()=>ctx,toBlob:(cb:(b:Blob)=>void)=>cb(new Blob([new Uint8Array([255,216,255,217])]))
    }:{click:vi.fn()}});
    vi.stubGlobal("URL",{createObjectURL:(v:Blob)=>{pdf=v;return "blob:test";},revokeObjectURL:vi.fn()});
    vi.stubGlobal("setTimeout",vi.fn());
    try{
      await downloadPdfGuide(result,"es",request.products,{draftStamp:stamp});
      for(const label of [exportLabels("es").title,exportLabels("es").warning,pdfGuideLabels("es").top,pdfGuideLabels("es").side,pdfGuideLabels("es").door])expect(strings).toContain(label);
      expect(strings.some(text=>text.startsWith("Página 1"))).toBe(true);
      expect(strings.filter(v=>v===exportLabels("es").warning)).toHaveLength(strings.filter(v=>v.startsWith("Página ")).length);
      expect(strings.join(" ")).not.toMatch(/LOADING GUIDE|Top view|Side view|Door view|DRAFT_UNVERIFIED/);
      expect(pdf?.type).toBe("application/pdf");
      expect(await pdf?.slice(0,8).text()).toBe("%PDF-1.4");
    }finally{vi.unstubAllGlobals();}
  });
});
